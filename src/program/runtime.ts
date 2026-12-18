// Runs a program against the hub: one async task per triggered strip. Pure, no DOM.
import { untracked, batch, effect, signal, type ReadonlySignal } from '@preact/signals'
import type { MoveHub, SensorMode, TiltMode } from '../hub/moveHub'
import { t } from '../i18n'
import { Port } from '../lwp3/constants'
import {
  BAR_STEPS,
  BEAT_STEP_MS,
  type Counter,
  getBlockDef,
  NO_FX,
  SIGNAL_COLORS,
  getComposite,
  PORT_IDS,
  QUICK_TIMEOUT_MS,
  resolveParams,
  type BlockDef,
  type PlayControl,
  type ResolvedParams,
  type RunContext,
  type SensorSnapshot,
  type SoundFx,
} from './blocks'
import { PROGRAM_VERSION, type Block, type Program, type Strip } from './types'

export interface Timers {
  setTimeout(cb: () => void, ms: number): unknown
  clearTimeout(handle: unknown): void
}

/** Everything environmental the runtime needs, injected so it stays testable and DOM-free. */
export interface RuntimeEnv {
  /**
   * Plays a built-in sound or recording by id; resolves when it ends. `fx` is passed only
   * when an effect block changed the sound effects.
   */
  playSound?(id: string, fx?: SoundFx): Promise<void>
  stopSounds?(): void
  /** Speaks a line of text; resolves when it ends. stopSounds also stops speech. */
  speak?(text: string): Promise<void>
  /** Microphone level 0..100, for the loud-sound trigger. */
  micLevel?: ReadonlySignal<number>
  /** Called when a program with a loud-sound trigger starts / stops. */
  startMic?(): void | Promise<void>
  stopMic?(): void
  /** Subscribes to "page hidden"; returns an unsubscribe function. */
  onHidden?(cb: () => void): () => void
  timers?: Timers
  /** Random numbers in [0, 1); Math.random by default. */
  random?(): number
}

const defaultTimers: Timers = {
  setTimeout: (cb, ms) => setTimeout(cb, ms),
  clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
}

/** Thrown inside a task when it is cancelled. Not an error. */
class Cancelled extends Error {
  constructor() {
    super('cancelled')
  }
}

class CancelToken {
  cancelled = false
  private cbs = new Set<() => void>()
  cancel() {
    if (this.cancelled) return
    this.cancelled = true
    for (const cb of [...this.cbs]) cb()
    this.cbs.clear()
  }
  onCancel(cb: () => void): () => void {
    this.cbs.add(cb)
    return () => this.cbs.delete(cb)
  }
  check() {
    if (this.cancelled) throw new Cancelled()
  }
}

interface Task {
  stripId: string
  token: CancelToken
  ports: Set<number>
  /** Block id -> how many times it is executing in this task. */
  active: Map<string, number>
}

interface Armed {
  strip: Strip
  def: BlockDef
  params: ResolvedParams
  prev: boolean
  test: (s: SensorSnapshot, p: ResolvedParams) => boolean
}

interface IdleArmed {
  strip: Strip
  ms: number
}

interface SignalArmed {
  strip: Strip
  signal: number
}

interface BeatArmed {
  strip: Strip
  steps: readonly number[]
}

/** A motor's last position change: where, when, and the speed it showed (% of full speed). */
interface Motion {
  deg: number
  t: number
  v: number
}

/**
 * A motor's full speed in degrees per second, to turn measured motion into the hub's own speed
 * unit (% of full speed). // tune on hub
 */
export const MOTOR_FULL_SPEED_DEG_S = 1400
/**
 * Speed from two position reports: a gap shorter than the first counts as the first (reports
 * come in bursts), a longer gap than the second as the second (a lever pushed after resting
 * moved just before its report). A motor with no report for the third has speed 0.
 */
const MOTION_MIN_DT_MS = 20
const MOTION_MAX_DT_MS = 100
const MOTION_HOLD_MS = 150

/** A motor that moved less than this still counts as still. */
const STILL_DEG = 5

const motorsMoved = (a: SensorSnapshot, b: SensorSnapshot) =>
  (['A', 'B', 'C', 'D'] as const).some(
    (p) => Math.abs((a.motorDeg?.[p] ?? 0) - (b.motorDeg?.[p] ?? 0)) >= STILL_DEG,
  )

const MOTOR_PORTS = [Port.A, Port.B, Port.C, Port.D]
const PORT_LETTERS: Record<number, 'A' | 'B' | 'C' | 'D'> = {
  [Port.A]: 'A',
  [Port.B]: 'B',
  [Port.C]: 'C',
  [Port.D]: 'D',
}
const MAX_COMPOSITE_DEPTH = 8
/** How often a program with nothing left to do checks that its motors stand still. */
const END_CHECK_MS = 300
/** The pause before a strip whose start block is still true runs again. */
const RECHECK_MS = 20

/** The list that holds a block (a strip's blocks or a loop's children), or null. */
function siblingsOf(blocks: readonly Block[], id: string): readonly Block[] | null {
  if (blocks.some((b) => b.id === id)) return blocks
  for (const b of blocks) {
    const hit = b.children && siblingsOf(b.children, id)
    if (hit) return hit
  }
  return null
}

/** Changes when the program listens for something else, so its start blocks are set up anew. */
const armKey = (p: Program) =>
  JSON.stringify([
    p.strips.map((s) => [s.id, s.blocks[0]?.type, s.blocks[0]?.params]),
    sensorNeeds(p),
  ])

export class Runtime {
  /** True from Play until Stop (or disconnect / page hidden / a fatal error). */
  readonly running = signal(false)
  /** Program block ids executing right now, for the editor glow. */
  readonly activeBlockIds = signal<ReadonlySet<string>>(new Set())
  /** Strip ids with a running task. */
  readonly activeStrips = signal<ReadonlySet<string>>(new Set())
  readonly error = signal<string | null>(null)
  /**
   * An on-screen control a running block shows (the UI draws it while this is set and writes
   * the child's moves back into it). Null when no block shows one.
   */
  readonly control = signal<PlayControl | null>(null)

  /** A countdown on the screen, set by blocks; shown next to the control. */
  readonly counter = signal<Counter | null>(null)

  private readonly hub: MoveHub
  private readonly env: RuntimeEnv
  private readonly timers: Timers
  private tasks = new Map<string, Task>()
  private usedPorts = new Set<number>()
  private cleanups: (() => void)[] = []
  /** The program as it is now, with the edits made since Play. */
  private program: Program = { version: PROGRAM_VERSION, strips: [] }
  /** Strip ids when only some strips were started (a tap on their start block), else null. */
  private only: Set<string> | null = null
  /** Undo for everything `arm` set up. */
  private armCleanups: (() => void)[] = []
  /** Some start block can still start a strip by itself. */
  private listening = false
  private endTimer: unknown = null
  /** Looks at every sensor start block now; null when none listens. */
  private checkSensors: (() => void) | null = null
  private micStarted = false
  private micTurn = 0
  private idleTimers = new Map<string, unknown>()
  /** Strips that start on a signal, armed from Play until Stop. */
  private signalStrips: SignalArmed[] = []
  /** Signal deliveries waiting for their timer turn. */
  private pendingSignals = new Set<unknown>()
  /** The tilt mode this program switched the hub to (restored to angles at Stop). */
  private tiltMode: TiltMode = 'angle'
  /** The task that shows the current play control. */
  private controlOwner: Task | null = null
  /** The task that put the countdown on the screen. */
  private counterOwner: Task | null = null
  /** Sound effects set by effect blocks since Play. */
  private fx: SoundFx = NO_FX
  /** Last position change of each motor port, for `SensorSnapshot.motorSpeed`. */
  private motion = new Map<number, Motion>()

  constructor(hub: MoveHub, env: RuntimeEnv = {}) {
    this.hub = hub
    this.env = env
    this.timers = env.timers ?? defaultTimers
  }

  /**
   * Starts a program, or with `only` just that strip. A program already running is stopped
   * first. Edits made while it runs go to `update`.
   */
  start(program: Program, only?: string): void {
    if (this.running.value) void this.stop()
    if (this.hub.status.value !== 'connected') {
      this.error.value = t('runtime.notConnected')
      return
    }
    this.error.value = null
    this.usedPorts.clear()
    this.fx = NO_FX
    this.only = only === undefined ? null : new Set([only])
    this.program = this.scoped(program)
    this.running.value = true
    this.trackMotion()

    this.cleanups.push(
      this.hub.status.subscribe((s) => {
        if (s !== 'connected') void this.stop()
      }),
    )
    if (this.env.onHidden) this.cleanups.push(this.env.onHidden(() => void this.stop()))

    const starters = this.arm(this.program)
    for (const strip of starters) if (this.running.value) this.launch(strip)
    if (!starters.length) this.endWhenDone()
  }

  /** Starts one more strip of the running program, from its first block. */
  startStrip(program: Program, id: string): void {
    if (!this.running.value) return this.start(program, id)
    this.only?.add(id)
    this.update(program)
    const strip = this.program.strips.find((s) => s.id === id)
    if (!strip) return
    const old = this.tasks.get(id)
    if (old) this.interrupt(old)
    this.launch(strip)
  }

  /**
   * Takes over an edited program while it runs: every strip goes on and
   * reads the next block (and its values) from the new program when it gets there. Only a strip
   * whose running block is gone stops. A changed start block is listened for at once; a new
   * Play strip waits for the next Play.
   */
  update(program: Program): void {
    const old = this.program
    const next = this.scoped(program)
    if (!this.running.value || next === old) return
    this.program = next
    for (const task of [...this.tasks.values()]) {
      const strip = next.strips.find((s) => s.id === task.stripId)
      if (!strip || [...task.active.keys()].some((id) => !siblingsOf(strip.blocks, id)))
        this.interrupt(task)
    }
    if (armKey(next) !== armKey(old)) {
      this.disarm()
      this.arm(next)
    }
    this.endWhenDone()
  }

  /** The child picked up these blocks: a strip that is running one of them stops. */
  interruptBlocks(ids: readonly string[]): void {
    for (const task of [...this.tasks.values()])
      if (ids.some((id) => task.active.has(id))) this.interrupt(task)
  }

  private scoped(program: Program): Program {
    const only = this.only
    return only ? { ...program, strips: program.strips.filter((s) => only.has(s.id)) } : program
  }

  /** Takes a strip's countdown off the screen when the strip is cut short. */
  private clearCounter(task: Task) {
    if (this.counterOwner !== task) return
    this.counterOwner = null
    this.counter.value = null
  }

  /** Cancels one strip and brakes the motors no other strip uses. */
  private interrupt(task: Task) {
    task.token.cancel()
    this.clearCounter(task)
    if (this.tasks.get(task.stripId) === task) this.tasks.delete(task.stripId)
    if (this.controlOwner === task) {
      this.controlOwner = null
      this.control.value = null
    }
    const ports = new Set(task.ports)
    for (const t of this.tasks.values()) t.ports.forEach((p) => ports.delete(p))
    this.activeStrips.value = new Set(this.tasks.keys())
    this.publishActive()
    void this.brakePorts([...ports])
    this.endWhenDone()
  }

  /**
   * Ends the program once nothing is left to do: no strip runs, no start block listens and no
   * motor turns (a strip may leave a motor running). A motor told to run counts as turning also
   * while a hand holds it still: it goes on when let go, so Stop has to stay. Sounds play to
   * their end.
   */
  private endWhenDone() {
    if (this.endTimer !== null || !this.running.value) return
    const look = () => {
      this.endTimer = null
      if (!this.running.value || this.tasks.size || this.listening || this.pendingSignals.size)
        return
      const still =
        Object.values(this.snapshot().motorSpeed ?? {}).every((v) => !v) &&
        ![...this.usedPorts].some((p) => this.hub.motorLoad(p) === 'run')
      if (still) void this.stop({ ended: true })
      else this.endTimer = this.timers.setTimeout(look, END_CHECK_MS)
    }
    this.endTimer = this.timers.setTimeout(look, END_CHECK_MS)
  }

  private disarm() {
    for (const c of this.armCleanups.splice(0)) {
      try {
        c()
      } catch {
        // ignore
      }
    }
  }

  /** Lets a motor hold a lever at its home until Stop (see `BlockDef.spring`). */
  private holdSpring(spring: NonNullable<BlockDef['spring']>) {
    const port = PORT_IDS[spring.letter]
    if (port === undefined || this.usedPorts.has(port)) return
    if (this.hub.ports.value.get(port)?.kind !== 'motor') return
    this.usedPorts.add(port)
    void this.hub.goTo(port, spring.home(), spring.speed, spring.maxPower).catch(() => false)
  }

  /** Listens for every start block of the program. Returns the strips that start with Play. */
  private arm(program: Program): Strip[] {
    const armed: Armed[] = []
    const idle: IdleArmed[] = []
    const beats: BeatArmed[] = []
    const signals: SignalArmed[] = []
    const taps: { strip: Strip; restart: boolean }[] = []
    const starters: Strip[] = []
    const needs = sensorNeeds(program)
    let wantsMic = needs.mic
    for (const strip of program.strips) {
      const first = strip.blocks[0]
      const def = first && getBlockDef(first.type)
      if (!first || !def?.isTrigger || !def.trigger) continue
      if (def.spring) this.holdSpring(def.spring)
      if (def.trigger.kind === 'play') {
        starters.push(strip)
        continue
      }
      if (def.trigger.kind === 'idle') {
        const p = resolveParams(def, first.params, {})
        idle.push({ strip, ms: Math.max(0, def.trigger.seconds ?? Number(p.seconds ?? 5)) * 1000 })
        continue
      }
      if (def.trigger.kind === 'beat') {
        beats.push({ strip, steps: def.trigger.steps })
        continue
      }
      if (def.trigger.kind === 'signal') {
        const p = resolveParams(def, first.params, {})
        signals.push({ strip, signal: Number(p.signal) })
        continue
      }
      if (def.trigger.kind === 'tap') {
        taps.push({ strip, restart: def.trigger.restart === true })
        continue
      }
      const test = def.trigger.makeTest?.() ?? def.trigger.test
      armed.push({ strip, def, params: resolveParams(def, first.params, {}), prev: true, test })
      if (def.trigger.usesMic) wantsMic = true
    }

    // One reading when the program needs one; the combined mode when it needs both.
    if (needs.color || needs.distance)
      this.setSensorMode(
        needs.color && needs.distance ? 'both' : needs.color ? 'color' : 'distance',
      )
    // Taps need the tilt sensor's tap count; with tilt blocks too, both at once.
    this.setTiltMode(
      needs.orientation || (needs.tap && needs.tilt) ? 'both' : needs.tap ? 'impact' : 'angle',
    )
    if (wantsMic && this.env.startMic && !this.micStarted) {
      this.micStarted = true
      const turn = ++this.micTurn
      void Promise.resolve()
        .then(() => {
          // The program may have ended already, or ended and begun again.
          if (this.micStarted && turn === this.micTurn) return this.env.startMic?.()
        })
        .catch(() => {
          if (this.running.value) this.error.value = t('runtime.noMic')
        })
    }

    this.signalStrips = signals
    this.armCleanups.push(() => {
      this.signalStrips = []
      for (const h of this.pendingSignals) this.timers.clearTimeout(h)
      this.pendingSignals.clear()
    })
    this.listening = armed.length + idle.length + beats.length + taps.length > 0
    if (armed.length) this.armSensors(armed)
    if (idle.length) this.armIdle(idle)
    if (beats.length) this.armBeats(beats)
    if (taps.length) this.armTaps(taps)
    return starters
  }

  /**
   * Cancels every task and brakes every motor port the program used. Never throws. `ended`: the
   * program finished by itself, so its sounds may play on and its motors stand still already.
   * Only one whose move got stuck is braked then, or it would go on once it is free.
   */
  async stop(opts: { ended?: boolean } = {}): Promise<void> {
    const ports = [...this.usedPorts].filter((p) => !opts.ended || this.hub.motorLoad(p))
    this.usedPorts.clear()
    const wasRunning = this.running.value || this.tasks.size > 0
    for (const task of this.tasks.values()) task.token.cancel()
    this.tasks.clear()
    if (this.endTimer !== null) this.timers.clearTimeout(this.endTimer)
    this.endTimer = null
    this.disarm()
    this.listening = false
    for (const c of this.cleanups.splice(0)) {
      try {
        c()
      } catch {
        // ignore
      }
    }
    if (this.micStarted) {
      this.micStarted = false
      try {
        this.env.stopMic?.()
      } catch {
        // ignore
      }
    }
    if (wasRunning && !opts.ended) {
      try {
        this.env.stopSounds?.()
      } catch {
        // ignore
      }
    }
    batch(() => {
      this.running.value = false
      this.activeBlockIds.value = new Set()
      this.activeStrips.value = new Set()
      this.control.value = null
      this.counter.value = null
    })
    this.controlOwner = null
    this.counterOwner = null
    this.fx = NO_FX
    if (this.tiltMode !== 'angle') this.setTiltMode('angle')
    await this.brakePorts(ports)
  }

  // --- tasks ----------------------------------------------------------------

  private armSensors(armed: Armed[]) {
    const check = () => {
      const snap = this.snapshot()
      for (const a of armed) {
        if (a.def.trigger?.kind !== 'sensor') continue
        const now = a.test(snap, a.params)
        // Untracked: the strips this starts must not make the check run again.
        if (a.def.trigger.onEdge) {
          if (now && !a.prev) untracked(() => this.launchAgain(a.strip))
        } else if (now && !this.tasks.has(a.strip.id) && a.strip.blocks.length > 1)
          untracked(() => this.launch(a.strip))
        a.prev = now
      }
    }
    this.checkSensors = check
    this.armCleanups.push(effect(check), () => (this.checkSensors = null))
  }

  /**
   * Idle triggers: each counts its quiet time from Play or the last time a motor moved. When it runs
   * out, the strip starts (unless it still runs) and the count starts again.
   */
  private armIdle(list: IdleArmed[]) {
    const schedule = (it: IdleArmed) => {
      const old = this.idleTimers.get(it.strip.id)
      if (old !== undefined) this.timers.clearTimeout(old)
      this.idleTimers.set(
        it.strip.id,
        this.timers.setTimeout(() => {
          this.idleTimers.delete(it.strip.id)
          if (!this.running.value) return
          if (!this.tasks.has(it.strip.id)) this.launch(it.strip)
          schedule(it)
        }, it.ms),
      )
    }
    let ref: SensorSnapshot | null = null
    const dispose = effect(() => {
      const snap = this.snapshot()
      if (ref && !motorsMoved(ref, snap)) return
      ref = snap
      list.forEach(schedule)
    })
    this.armCleanups.push(dispose, () => {
      for (const h of this.idleTimers.values()) this.timers.clearTimeout(h)
      this.idleTimers.clear()
    })
  }

  /**
   * Beat triggers share one bar of steps that repeats from Play: on each of its steps a strip
   * starts (over). Each step is timed from Play, so beats do not drift.
   */
  private armBeats(list: BeatArmed[]) {
    const t0 = Date.now()
    let n = 0
    let handle: unknown = null
    const beat = () => {
      handle = null
      if (!this.running.value) return
      for (const it of list) if (it.steps.includes(n % BAR_STEPS)) this.launchAgain(it.strip)
      n++
      handle = this.timers.setTimeout(beat, Math.max(0, t0 + n * BEAT_STEP_MS - Date.now()))
    }
    beat()
    this.armCleanups.push(() => {
      if (handle !== null) this.timers.clearTimeout(handle)
      handle = null
    })
  }

  /**
   * Tap triggers: every rise of the hub's tap count starts each tap strip.
   * The first count only sets where the count stands.
   */
  private armTaps(list: { strip: Strip; restart: boolean }[]) {
    let last: number | null = null
    const dispose = effect(() => {
      const n = this.snapshot().taps ?? null
      if (n === null) return
      if (last !== null && n > last)
        untracked(() => {
          for (const { strip, restart } of list)
            if (restart) this.launchAgain(strip)
            else if (!this.tasks.has(strip.id)) this.launch(strip)
        })
      last = n
    })
    this.armCleanups.push(dispose)
  }

  /**
   * Notes each motor's position changes while the program runs, so `snapshot()` can tell how
   * fast a motor (or a lever on it) is turning.
   */
  private trackMotion() {
    this.motion.clear()
    const dispose = effect(() => {
      this.updateMotion()
    })
    this.cleanups.push(dispose, () => this.motion.clear())
  }

  private updateMotion() {
    const now = Date.now()
    for (const [port, dev] of this.hub.ports.value) {
      if (dev.kind !== 'motor') continue
      const m = this.motion.get(port)
      if (!m) {
        this.motion.set(port, { deg: dev.position, t: now, v: 0 })
        continue
      }
      if (dev.position === m.deg) continue
      const dt = Math.min(MOTION_MAX_DT_MS, Math.max(MOTION_MIN_DT_MS, now - m.t))
      const degPerS = ((dev.position - m.deg) / dt) * 1000
      this.motion.set(port, {
        deg: dev.position,
        t: now,
        v: (degPerS / MOTOR_FULL_SPEED_DEG_S) * 100,
      })
    }
  }

  private snapshot(): SensorSnapshot {
    const snap: SensorSnapshot = { tilt: null, color: null, distanceMm: null, micLevel: null }
    if (this.running.value) this.updateMotion()
    const now = Date.now()
    for (const [port, dev] of this.hub.ports.value) {
      if (dev.kind === 'tilt' && port === Port.Tilt) {
        snap.tilt = { x: dev.x, y: dev.y }
        snap.orientation = dev.mode === 'both' ? dev.orientation : null
        snap.taps = dev.mode === 'angle' ? null : dev.taps
      }
      if (dev.kind === 'motor') {
        const letter = PORT_LETTERS[port]
        if (letter) {
          ;(snap.motorDeg ??= {})[letter] = dev.position
          const m = this.motion.get(port)
          ;(snap.motorSpeed ??= {})[letter] = m && now - m.t < MOTION_HOLD_MS ? m.v : 0
        }
      }
      if (dev.kind === 'colorDistance') {
        if (dev.mode !== 'distance' && snap.color === null) snap.color = dev.color
        if (dev.mode !== 'color' && snap.distanceMm === null) snap.distanceMm = dev.distanceMm
      }
    }
    if (this.env.micLevel) snap.micLevel = this.env.micLevel.value
    return snap
  }

  private launch(strip: Strip): Task {
    const task: Task = {
      stripId: strip.id,
      token: new CancelToken(),
      ports: new Set(),
      active: new Map(),
    }
    this.tasks.set(strip.id, task)
    this.activeStrips.value = new Set([...this.activeStrips.value, strip.id])
    const live = this.program.strips.find((s) => s.id === strip.id) ?? strip
    void this.runTask(task, live.blocks.slice(1))
    return task
  }

  private async runTask(task: Task, blocks: Block[]) {
    try {
      await this.runBlocks(task, blocks, {}, 0)
    } catch (err) {
      if (!(err instanceof Cancelled)) {
        this.error.value = err instanceof Error ? err.message : String(err)
        void this.stop()
      }
    } finally {
      if (this.tasks.get(task.stripId) === task) {
        this.tasks.delete(task.stripId)
        const next = new Set(this.activeStrips.value)
        next.delete(task.stripId)
        this.activeStrips.value = next
        this.publishActive()
        this.endWhenDone()
        // A sensor start block that is still true starts its strip again.
        if (this.checkSensors)
          this.timers.setTimeout(() => this.running.value && this.checkSensors?.(), RECHECK_MS)
      }
    }
  }

  private async runBlocks(
    task: Task,
    blocks: readonly Block[],
    scope: ResolvedParams,
    depth: number,
  ): Promise<void> {
    // Composite bodies are fixed; the child's own blocks may change while they run. A caller
    // that runs a single child (a random pick) gets just that one.
    const strip = () => this.program.strips.find((x) => x.id === task.stripId)
    const list = (id: string) =>
      (siblingsOf(strip()?.blocks ?? [], id) ?? []).filter((x) => !getBlockDef(x.type)?.isTrigger)
    const live = depth === 0 && !!blocks[0] && list(blocks[0].id).length === blocks.length
    let at = 0
    let block = blocks[0]
    while (block) {
      task.token.check()
      const id = block.id
      await this.runBlock(task, block, scope, depth)
      at++
      const now: readonly Block[] = live ? list(id) : blocks
      const i = live ? now.findIndex((x) => x.id === id) : at - 1
      block = i < 0 ? undefined : now[i + 1]
    }
  }

  private async runBlock(task: Task, block: Block, scope: ResolvedParams, depth: number) {
    const def = getBlockDef(block.type)
    if (!def) throw new Error(t('runtime.unknownBlock', { type: block.type }))
    if (def.isTrigger) return
    const params = resolveParams(def, block.params, scope)
    const top = depth === 0
    if (top) this.setActive(task, block.id, 1)
    // A loop reads its children before every round, so it sees edits too.
    const current = () => {
      const strip = this.program.strips.find((x) => x.id === task.stripId)
      return siblingsOf(strip?.blocks ?? [], block.id)?.find((x) => x.id === block.id) ?? block
    }
    const shown: Block =
      top && block.children
        ? Object.defineProperty({ ...block }, 'children', { get: () => current().children ?? [] })
        : block
    try {
      await def.run(this.context(task, scope, depth), params, shown)
    } finally {
      if (top && !task.token.cancelled) this.setActive(task, block.id, -1)
    }
  }

  private context(task: Task, scope: ResolvedParams, depth: number): RunContext {
    const token = task.token
    return {
      hub: this.hub,
      check: () => token.check(),
      sleep: (ms) => this.sleep(token, ms),
      yield: () => this.sleep(token, 0),
      command: (p, timeoutMs) => this.guard(token, p, timeoutMs),
      motorPort: (letter) => this.motorPort(task, letter),
      playSound: (id, wait) => this.playSound(token, id, wait),
      say: (text, wait) => this.say(token, text, wait),
      runBlocks: (blocks) => this.runBlocks(task, blocks, scope, depth),
      runComposite: (body, params) => {
        if (depth >= MAX_COMPOSITE_DEPTH) throw new Error(t('runtime.tooDeep'))
        return this.runBlocks(task, body, params, depth + 1)
      },
      stopOthers: () => this.stopOthers(task),
      endProgram: async () => {
        await this.stop()
        token.check()
      },
      sendSignal: (signal) => this.sendSignal(signal),
      listenedSignals: () =>
        SIGNAL_COLORS.filter((c) => this.signalStrips.some((s) => s.signal === c)),
      setSoundFx: (fx) => {
        token.check()
        this.fx = { ...this.fx, ...fx }
      },
      sensor: () => this.snapshot(),
      random: () => (this.env.random ?? Math.random)(),
      showControl: (initial) => {
        token.check()
        this.controlOwner = task
        this.control.value = { ...initial }
      },
      control: () => this.control.value,
      hideControl: () => {
        if (this.controlOwner !== task) return
        this.controlOwner = null
        this.control.value = null
      },
      counter: () => this.counter.value,
      setCounter: (c) => {
        if (token.cancelled) return this.clearCounter(task)
        // The strip that shows the countdown owns it; others may change its number.
        if (!this.counter.value) this.counterOwner = task
        this.counter.value = c
      },
    }
  }

  private async stopOthers(current: Task): Promise<void> {
    // Also the motors that strips left on when they finished.
    const ports = new Set([...this.usedPorts].filter((p) => this.hub.motorLoad(p)))
    for (const [id, task] of this.tasks) {
      if (task === current) continue
      task.token.cancel()
      this.clearCounter(task)
      this.tasks.delete(id)
      task.ports.forEach((p) => ports.add(p))
    }
    current.ports.forEach((p) => ports.delete(p))
    this.activeStrips.value = new Set([current.stripId])
    this.publishActive()
    await this.guard(current.token, this.brakePorts([...ports]), Infinity)
  }

  /**
   * Starts every strip listening for the signal, on the next timer turn (so a strip that sends
   * its own signal loops instead of recursing). A listening strip that still runs is cancelled
   * and started again from its first block, like a fresh trigger; its motors are not braked: the
   * new run takes them over (and the old run's ports, for stop-others).
   */
  private sendSignal(signal: number) {
    const targets = this.signalStrips.filter((s) => s.signal === signal)
    if (!targets.length || !this.running.value) return
    const handle = this.timers.setTimeout(() => {
      this.pendingSignals.delete(handle)
      if (!this.running.value) return
      for (const { strip } of targets) this.launchAgain(strip)
    }, 0)
    this.pendingSignals.add(handle)
  }

  /**
   * Starts a strip, cutting short a run still going on. Its motors are not braked: the new run
   * takes them over (and their ports, so stop-others still brakes them).
   */
  private launchAgain(strip: Strip) {
    const old = this.tasks.get(strip.id)
    old?.token.cancel()
    if (old) this.clearCounter(old)
    const task = this.launch(strip)
    old?.ports.forEach((p) => task.ports.add(p))
    this.publishActive()
  }

  private setActive(task: Task, id: string, delta: number) {
    const n = (task.active.get(id) ?? 0) + delta
    if (n > 0) task.active.set(id, n)
    else task.active.delete(id)
    this.publishActive()
  }

  private publishActive() {
    const ids = new Set<string>()
    for (const task of this.tasks.values()) for (const id of task.active.keys()) ids.add(id)
    this.activeBlockIds.value = ids
  }

  private motorPort(task: Task, letter: string): number | null {
    const id = PORT_IDS[letter]
    if (id === undefined) return null
    const ports = this.hub.ports.value
    const members = id === Port.AB ? [Port.A, Port.B] : [id]
    if (!members.every((p) => ports.get(p)?.kind === 'motor')) {
      this.error.value = t('runtime.noMotor', { port: letter })
      return null
    }
    for (const p of members) {
      task.ports.add(p)
      this.usedPorts.add(p)
    }
    return id
  }

  private async playSound(token: CancelToken, id: string, wait: boolean) {
    token.check()
    if (!this.env.playSound) return
    let p: Promise<void>
    const fx = this.fx
    try {
      p = (
        fx.pitch !== 0 || fx.echo !== 0 ? this.env.playSound(id, fx) : this.env.playSound(id)
      ).catch(() => undefined)
    } catch {
      return
    }
    if (wait) await this.guard(token, p, Infinity)
  }

  private async say(token: CancelToken, text: string, wait: boolean) {
    token.check()
    if (!this.env.speak) return
    let p: Promise<void>
    try {
      p = this.env.speak(text).catch(() => undefined)
    } catch {
      return
    }
    if (wait) await this.guard(token, p, Infinity)
  }

  private async brakePorts(ports: number[]) {
    if (this.hub.status.value !== 'connected') return
    const motors = ports.filter(
      (p) => MOTOR_PORTS.includes(p as never) && this.hub.ports.value.get(p)?.kind === 'motor',
    )
    await Promise.all(
      motors.map((p) =>
        this.guard(
          null,
          this.hub.brake(p).catch(() => false),
          QUICK_TIMEOUT_MS,
        ).catch(() => false),
      ),
    )
  }

  // --- awaiting -------------------------------------------------------------

  /** Races a promise against cancel (rejects Cancelled) and a timeout (resolves fallback). */
  private guard<T>(
    token: CancelToken | null,
    p: Promise<T>,
    timeoutMs: number,
  ): Promise<T | false> {
    return new Promise<T | false>((resolve, reject) => {
      if (token?.cancelled) {
        p.catch(() => undefined)
        reject(new Cancelled())
        return
      }
      let timer: unknown = null
      const off = token?.onCancel(() => {
        done()
        reject(new Cancelled())
      })
      const done = () => {
        off?.()
        if (timer !== null) this.timers.clearTimeout(timer)
      }
      if (Number.isFinite(timeoutMs))
        timer = this.timers.setTimeout(() => {
          done()
          resolve(false)
        }, timeoutMs)
      p.then(
        (v) => {
          done()
          resolve(v)
        },
        (err: unknown) => {
          done()
          reject(err instanceof Error ? err : new Error(String(err)))
        },
      )
    })
  }

  private sleep(token: CancelToken, ms: number): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      if (token.cancelled) {
        reject(new Cancelled())
        return
      }
      const off = token.onCancel(() => {
        this.timers.clearTimeout(timer)
        reject(new Cancelled())
      })
      const timer = this.timers.setTimeout(
        () => {
          off()
          resolve()
        },
        Math.max(0, ms),
      )
    })
  }

  private setTiltMode(mode: TiltMode) {
    if (mode === this.tiltMode) return
    this.tiltMode = mode
    void this.hub.setTiltMode(mode).catch(() => undefined)
  }

  private setSensorMode(mode: SensorMode) {
    void this.hub.setSensorMode(mode).catch(() => undefined)
  }
}

/**
 * What a program needs from the colour & distance sensor, the tilt sensor (angles, taps) and the
 * microphone: its sensor
 * triggers, and blocks (also inside loops and model blocks) that read the sensor as they run.
 */
export function sensorNeeds(program: Program): {
  color: boolean
  distance: boolean
  mic: boolean
  tap: boolean
  tilt: boolean
  orientation: boolean
} {
  const out = {
    color: false,
    distance: false,
    mic: false,
    tap: false,
    tilt: false,
    orientation: false,
  }
  const seen = new Set<string>()
  const visit = (blocks: readonly Block[]) => {
    for (const b of blocks) {
      const def = getBlockDef(b.type)
      const mode = def?.trigger?.kind === 'sensor' ? def.trigger.sensorMode : def?.sensorMode
      if (mode === 'color' || mode === 'both') out.color = true
      if (mode === 'distance' || mode === 'both') out.distance = true
      if (def?.usesMic || (def?.trigger?.kind === 'sensor' && def.trigger.usesMic)) out.mic = true
      if (def?.usesOrientation || (def?.trigger?.kind === 'sensor' && def.trigger.usesOrientation))
        out.orientation = true
      if (def?.usesTap || def?.trigger?.kind === 'tap') out.tap = true
      if (def?.usesTilt || (def?.trigger?.kind === 'sensor' && def.trigger.usesTilt))
        out.tilt = true
      if (b.children) visit(b.children)
      const c = getComposite(b.type)
      if (c && !seen.has(c.type)) {
        seen.add(c.type)
        visit(c.body)
      }
    }
  }
  for (const s of program.strips) visit(s.blocks)
  return out
}
