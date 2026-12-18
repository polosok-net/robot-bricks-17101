// The Move Hub model: turns LWP3 messages into reactive state and offers typed commands.
import { batch, signal, type Signal } from '@preact/signals'
import { decode, decodeVersion, encode, parse, type Message } from '../lwp3/codec'
import {
  Color,
  EndState,
  Feedback,
  HubAction,
  HubProperty,
  IoType,
  MessageType,
  Mode,
  Port,
  PortInfoType,
  POWER_BRAKE,
  POWER_FLOAT,
  type ColorId,
  type EndStateId,
} from '../lwp3/constants'
import { Reassembler } from '../lwp3/reassembler'
import type { Transport } from '../transport/types'

export type HubStatus = 'idle' | 'connecting' | 'connected' | 'lost'

/** Colour & distance sensor modes: one reading, or both at once (LWP3 mode 8). */
export type SensorMode = 'color' | 'distance' | 'both'

const SENSOR_MODE_ID: Record<SensorMode, number> = {
  color: Mode.ColorDistanceColor,
  distance: Mode.ColorDistanceDistance,
  both: Mode.ColorDistanceCombined,
}

/**
 * What the hub's tilt sensor reports: its angles (the default), its tap count, or both at once
 * through LWP3 combined mode (when the hub offers that mode combination).
 */
export type TiltMode = 'angle' | 'impact' | 'both'

/**
 * The tilt readings asked for together, in this order: orientation, angle, tap count and
 * acceleration, with how many values each has and how many bytes a value takes.
 */
const TILT_COMBO_MODES = [
  { mode: Mode.TiltOrientation, values: 1, bytes: 1 },
  { mode: Mode.TiltAngle, values: 2, bytes: 1 },
  { mode: Mode.TiltImpactCount, values: 1, bytes: 4 },
  { mode: Mode.TiltAcceleration, values: 3, bytes: 1 },
]
/** The modes as bits, the way the hub lists its combinations. */
const TILT_COMBO_MASK = TILT_COMBO_MODES.reduce((m, x) => m | (1 << x.mode), 0)
/**
 * The combined entries: each mode's first value goes to the front, its other values to the end.
 */
const TILT_COMBO_ENTRIES = (() => {
  const out: { id: number; bytes: number }[] = []
  for (const { mode, values, bytes } of TILT_COMBO_MODES)
    for (let i = 0; i < values; i++) {
      const e = { id: (mode << 4) | i, bytes }
      if (i === 0) out.unshift(e)
      else out.push(e)
    }
  return out
})()
/** Tap sensitivity levels and the hub's threshold for each; levels between are interpolated. */
const TAP_THRESHOLDS: readonly (readonly [level: number, threshold: number])[] = [
  [1, 9],
  [2, 20],
  [5, 69],
  [7, 102],
  [10, 127],
]
const TAP_HOLDOFF = 30

/** A hub that says nothing this long after the combined setup did not take it. */
const TILT_COMBO_WAIT_MS = 1500

export type PortDevice =
  | { kind: 'motor'; ioType: number; position: number }
  | { kind: 'colorDistance'; mode: SensorMode; color: number; distanceMm: number | null }
  /** `taps` is the hub's tap count, null until the first count after a switch to tap mode. */
  | {
      kind: 'tilt'
      x: number
      y: number
      taps: number | null
      /** Which side is up, null outside combined mode. */
      orientation: number | null
      mode: TiltMode
    }
  | { kind: 'led' }
  | { kind: 'other'; ioType: number }

export interface HubError {
  at: number
  message: string
}

/** Ports the hub must announce before we consider the handshake done. */
const REQUIRED_PORTS = [Port.A, Port.B, Port.Led, Port.Tilt]
const QUIET_MS = 150
/** "Completed" this soon after a command was sent may still be about the one it replaced. */
const LATE_ANSWER_MS = 100
const HANDSHAKE_TIMEOUT_MS = 5000
/** Disconnecting waits this long for the motors to be told to stop. */
const LAST_WORDS_MS = 500
/**
 * A brake or stop that could not be sent is tried again after these pauses, for about ten seconds:
 * the program has ended by then, so nobody else would stop the motor.
 */
const STOP_RETRY_MS = [100, 200, 300, 400, 1000, 1000, 1000, 2000, 2000, 2000]
const MOTOR_PORTS = [Port.A, Port.B, Port.C, Port.D]
/** The motors behind a port: AB drives two. */
const membersOf = (port: number): number[] => (port === Port.AB ? [Port.A, Port.B] : [port])

const LINK_LOST = 'The connection to the hub was lost'

/** What a motor was last told: `run` goes on until it is stopped, a `move` ends by itself. */
export type MotorLoad = 'run' | 'move'

/** A command waiting for the hub's answer. */
interface Waiter {
  resolve: (ok: boolean) => void
  /** When it was written to the hub; null while it still waits its turn. */
  sentAt: number | null
  /** A move takes a while; run, brake and stop are answered at once. */
  move: boolean
  /** The hub said it is carrying it out. */
  started: boolean
  /** Replaced commands the hub has not answered for yet. Their answers come first. */
  replaced: number
}

export class MoveHub {
  readonly status: Signal<HubStatus> = signal('idle')
  readonly name = signal('')
  readonly firmware = signal('')
  readonly battery = signal<number | null>(null)
  readonly button = signal(false)
  readonly led = signal<ColorId>(Color.Blue)
  readonly ports = signal<ReadonlyMap<number, PortDevice>>(new Map())
  readonly lastError = signal<HubError | null>(null)

  private reasm = new Reassembler()
  private transport: Transport | null = null
  /** At most one per port: a new command replaces the one before. */
  private waiters = new Map<number, Waiter>()
  private loads = new Map<number, MotorLoad>()
  /** The newest command of each motor, also when it was given through AB. */
  private latest = new Map<number, Waiter>()
  /** Ends the wait for the ports when the link is gone. */
  private stopWaiting: (() => void) | null = null
  /** The last disconnect, until its link is down. */
  private closing: Promise<void> = Promise.resolve()
  /** What the colour & distance sensor should read, also when it is plugged in later. */
  private sensorMode: SensorMode = 'color'
  /** Tilt setups take several messages: one is finished before the next begins. */
  private tiltQueue: Promise<void> = Promise.resolve()
  private tiltSetups = 0
  private announceListeners: (() => void)[] = []
  /** The tilt sensor's mode combinations (masks), once the hub answered; null before. */
  private tiltCombos: number[] | null = null
  private mounting = 0

  /** Connects over the given transport and runs the startup handshake. */
  async connect(transport: Transport): Promise<void> {
    // Only one hub at a time: the one before is stopped and let go first.
    if (this.transport && this.transport !== transport) void this.disconnect()
    this.reset()
    this.transport = transport
    this.status.value = 'connecting'
    // A link that was replaced or lost has no say any more, also not its unfinished handshake.
    const check = () => {
      if (this.transport !== transport) throw new Error(LINK_LOST)
    }
    transport.onData((chunk) => {
      if (this.transport === transport) this.onChunk(chunk)
    })
    try {
      // Both may be the same Bluetooth device: closing the old link must not close this one.
      await this.closing
      check()
      await transport.connect()
      // Not earlier: the same device may still report the end of its old link. A link that fails
      // while it is being made says so itself.
      transport.onDisconnect(() => this.onTransportDisconnect(transport))
      check()
      this.name.value = transport.name
      await this.waitForPorts()
      await this.send(encode.hubPropertyRequest(HubProperty.FirmwareVersion))
      await this.send(encode.hubPropertyEnableUpdates(HubProperty.BatteryVoltage))
      await this.send(encode.hubPropertyEnableUpdates(HubProperty.Button))
      // Enabling updates does not guarantee an immediate value, so ask once explicitly.
      await this.send(encode.hubPropertyRequest(HubProperty.BatteryVoltage))
      await this.send(encode.hubPropertyRequest(HubProperty.Button))
      await this.send(encode.portInputFormatSetup(Port.Tilt, Mode.TiltAngle, 1))
      // Which modes the tilt sensor can report together (angle + taps needs combined mode).
      await this.send(encode.portInfoRequest(Port.Tilt, PortInfoType.ModeCombinations))
      for (const [port, dev] of this.ports.value) {
        check()
        await this.subscribeDefault(port, dev)
      }
      check()
      // A motor may still turn since the link was lost, or since the page was closed.
      for (const port of this.motorPorts()) void this.stop(port)
      this.status.value = 'connected'
    } catch (err) {
      // With a newer connection going on, nothing of it may be touched.
      if (this.transport && this.transport !== transport) throw err
      this.fail(err)
      this.transport = null
      this.settleAll()
      this.status.value = 'idle'
      await transport.disconnect().catch(() => undefined)
      throw err
    }
  }

  /** Stops the motors and ends the connection. The hub itself would let them turn on. */
  disconnect(): Promise<void> {
    const t = this.transport
    if (!t) return this.closing
    const stops = this.motorPorts().map((p) => t.write(encode.startPower(p, POWER_BRAKE)))
    this.transport = null
    this.stopWaiting?.()
    this.settleAll()
    this.status.value = 'idle'
    const close = async () => {
      let timer: ReturnType<typeof setTimeout> | undefined
      await Promise.race([
        Promise.allSettled(stops),
        new Promise((r) => (timer = setTimeout(r, LAST_WORDS_MS))),
      ])
      clearTimeout(timer)
      await t.disconnect()
    }
    const closed = close()
    this.closing = closed.catch(() => undefined)
    return closed
  }

  /** The ports with a motor of its own, so not AB. */
  private motorPorts(): number[] {
    return MOTOR_PORTS.filter((p) => this.ports.value.get(p)?.kind === 'motor')
  }

  get transportKind() {
    return this.transport?.kind ?? null
  }

  /**
   * Whether a motor still has a command to turn, and which kind. A motor that is held still or
   * stuck has one too: it goes on as soon as it can.
   */
  motorLoad(port: number): MotorLoad | null {
    return this.loads.get(port) ?? null
  }

  // --- commands -----------------------------------------------------------

  /** Runs a motor (or AB) at a speed, -100..100. 0 holds its position. */
  run(port: number, speed: number, maxPower = 100) {
    this.load(port, speed ? 'run' : null)
    return this.command(port, encode.startSpeed(port, speed, maxPower))
  }

  /** Drives the A and B motors together with separate speeds. */
  drive(left: number, right: number) {
    this.load(Port.A, left ? 'run' : null)
    this.load(Port.B, right ? 'run' : null)
    return this.command(Port.AB, encode.startSpeed2(Port.AB, left, right))
  }

  /** Stops with an active brake. */
  brake(port: number) {
    this.load(port, null)
    return this.command(port, encode.startPower(port, POWER_BRAKE), STOP_RETRY_MS)
  }

  /** Stops by letting the motor coast. */
  stop(port: number) {
    this.load(port, null)
    return this.command(port, encode.startPower(port, POWER_FLOAT), STOP_RETRY_MS)
  }

  /** `maxPower` (0..100) limits how hard the motor pushes, for moves against an end stop. */
  runForTime(
    port: number,
    ms: number,
    speed: number,
    end: EndStateId = EndState.Brake,
    maxPower = 100,
  ) {
    this.load(port, 'move')
    return this.command(port, encode.startSpeedForTime(port, ms, speed, end, maxPower))
  }

  runForDegrees(port: number, degrees: number, speed: number, end: EndStateId = EndState.Brake) {
    this.load(port, 'move')
    return this.command(port, encode.startSpeedForDegrees(port, degrees, speed, end))
  }

  goTo(port: number, position: number, speed: number, maxPower = 100) {
    this.load(port, 'move')
    return this.command(
      port,
      encode.gotoAbsolutePosition(port, position, speed, EndState.Hold, maxPower),
    )
  }

  setLed(color: ColorId) {
    this.led.value = color
    return this.command(Port.Led, encode.writeDirectModeData(Port.Led, Mode.LedColor, [color]))
  }

  /** Every colour & distance sensor reads this from now on, also one plugged in later. */
  async setSensorMode(mode: SensorMode): Promise<void> {
    this.sensorMode = mode
    for (const [port, dev] of this.ports.value)
      if (dev.kind === 'colorDistance' && dev.mode !== mode)
        await this.setColorDistanceMode(port, mode)
  }

  setColorDistanceMode(port: number, mode: SensorMode) {
    this.sensorMode = mode
    const dev = this.ports.value.get(port)
    if (dev?.kind !== 'colorDistance') return Promise.resolve()
    this.updatePort(port, { ...dev, mode })
    return this.send(encode.portInputFormatSetup(port, SENSOR_MODE_ID[mode], 1))
  }

  /**
   * Switches what the tilt sensor reports. 'both' uses combined mode when the hub lists angle and
   * tap count as a mode combination; otherwise it falls back to taps only (angles then freeze).
   */
  async setTiltMode(mode: TiltMode): Promise<void> {
    const dev = this.ports.value.get(Port.Tilt)
    if (dev?.kind !== 'tilt') return
    const combo = this.tiltComboIndex()
    const want: TiltMode = mode === 'both' && combo < 0 ? 'impact' : mode
    if (dev.mode === want) return
    const wasCombined = dev.mode === 'both'
    const setup = ++this.tiltSetups
    this.updatePort(Port.Tilt, {
      ...dev,
      mode: want,
      taps: want === 'angle' ? dev.taps : null,
      orientation: null,
    })
    await this.inTiltTurn(() => this.sendTiltMode(want, combo, wasCombined, setup))
  }

  /** Runs after every tilt setup asked for before. */
  private inTiltTurn(job: () => Promise<void>): Promise<void> {
    const turn = this.tiltQueue.then(job)
    this.tiltQueue = turn.catch(() => undefined)
    return turn
  }

  private async sendTiltMode(want: TiltMode, combo: number, wasCombined: boolean, setup: number) {
    if (wasCombined) await this.send(encode.combinedReset(Port.Tilt))
    if (want === 'angle') {
      await this.send(encode.portInputFormatSetup(Port.Tilt, Mode.TiltAngle, 1))
    } else if (want === 'impact') {
      await this.send(encode.portInputFormatSetup(Port.Tilt, Mode.TiltImpactCount, 1))
    } else {
      await this.send(encode.combinedLock(Port.Tilt))
      for (const { mode: m, values } of TILT_COMBO_MODES)
        for (let i = 0; i < values; i++)
          await this.send(encode.portInputFormatSetup(Port.Tilt, m, 1))
      await this.send(
        encode.combinedSetModes(
          Port.Tilt,
          combo,
          TILT_COMBO_ENTRIES.map((e) => e.id),
        ),
      )
      await this.send(encode.combinedUnlockStart(Port.Tilt))
      setTimeout(() => {
        const d = this.ports.value.get(Port.Tilt)
        if (setup !== this.tiltSetups) return // another one has come since
        if (d?.kind === 'tilt' && d.mode === 'both' && d.taps === null && d.orientation === null)
          this.combinedTiltFailed('no reading')
      }, TILT_COMBO_WAIT_MS)
    }
    // A hub may only report the tap count when it changes; ask for it once, so the first tap
    // is not taken as the starting count.
    if (want !== 'angle') await this.send(encode.portInfoRequest(Port.Tilt, PortInfoType.PortValue))
  }

  /**
   * How hard a knock must be to count as a tap: 1 (a light touch) to 10 (a hard one).
   */
  setTapSensitivity(level: number): Promise<void> {
    const at = TAP_THRESHOLDS.findIndex(([l]) => l >= level)
    const [l1, t1] = TAP_THRESHOLDS[at < 0 ? TAP_THRESHOLDS.length - 1 : at]!
    const [l0, t0] = TAP_THRESHOLDS[Math.max(0, at - 1)]!
    const threshold = at <= 0 ? t1 : Math.round(t0 + ((level - l0) / (l1 - l0)) * (t1 - t0))
    return this.send(
      encode.writeDirectModeData(Port.Tilt, Mode.TiltImpactConfig, [threshold, TAP_HOLDOFF]),
    )
  }

  /** Tells the hub how it sits in the model, so it reports its orientation from there. */
  async setMounting(orientation: number): Promise<void> {
    // The hub starts upright: say nothing unless that changed.
    if (orientation === this.mounting) return
    this.mounting = orientation
    await this.send(
      encode.writeDirectModeData(Port.Tilt, Mode.TiltOrientationConfig, [orientation]),
    )
  }

  /** The hub did not take the combined setup: report taps alone instead. */
  private combinedTiltFailed(why: string) {
    const dev = this.ports.value.get(Port.Tilt)
    if (dev?.kind !== 'tilt' || dev.mode !== 'both') return
    this.fail(new Error(`Tilt and taps together: ${why}`))
    this.tiltCombos = []
    void this.inTiltTurn(() => this.send(encode.combinedReset(Port.Tilt))).catch(() => undefined)
    this.updatePort(Port.Tilt, { ...dev, mode: 'angle' })
    void this.setTiltMode('impact').catch(() => undefined)
  }

  /** Index of the first mode combination with all the tilt readings, or -1. */
  private tiltComboIndex(): number {
    return (this.tiltCombos ?? []).findIndex((m) => (m & TILT_COMBO_MASK) === TILT_COMBO_MASK)
  }

  switchOff() {
    return this.send(encode.hubAction(HubAction.SwitchOff))
  }

  // --- internals ----------------------------------------------------------

  /**
   * Sends a port output command. Resolves true when the hub reports it completed,
   * false if it was discarded (for example replaced by a newer command) or the link dropped.
   */
  private async command(
    port: number,
    bytes: Uint8Array,
    retries: readonly number[] = [],
  ): Promise<boolean> {
    // Commands execute immediately (startup byte 0x11), so a new command supersedes any
    // still-pending one on the same port, which ends here. The hub's answer about the old one
    // comes later and must not be taken for an answer about this one.
    const old = this.waiters.get(port)
    this.settle(port, false)
    let resolve: Waiter['resolve'] = () => {}
    const done = new Promise<boolean>((r) => (resolve = r))
    const waiter: Waiter = {
      resolve,
      sentAt: null,
      move: this.loads.get(port) === 'move',
      started: false,
      replaced: old ? old.replaced + 1 : 0,
    }
    this.waiters.set(port, waiter)
    const link = this.transport
    const motors = membersOf(port)
    for (const p of motors) this.latest.set(p, waiter)
    // Trying again must not undo a newer command.
    const stillWanted = () =>
      link !== null && this.transport === link && motors.every((p) => this.latest.get(p) === waiter)
    try {
      for (let i = 0; ; i++) {
        try {
          await this.send(bytes)
          break
        } catch (err) {
          const pause = retries[i]
          if (pause === undefined || !stillWanted()) throw err
          await new Promise((r) => setTimeout(r, pause))
          if (!stillWanted()) throw err
        }
      }
      waiter.sentAt ??= Date.now()
    } catch (err) {
      this.fail(err)
      if (this.waiters.get(port) === waiter) this.settle(port, false)
      else resolve(false)
    }
    return done
  }

  private async send(bytes: Uint8Array) {
    const t = this.transport
    if (!t) throw new Error('Not connected')
    await t.write(bytes)
  }

  private onChunk(chunk: Uint8Array) {
    for (const msg of this.reasm.push(chunk)) {
      try {
        this.handle(decode(msg))
      } catch (err) {
        this.fail(err)
      }
    }
  }

  private handle(m: Message) {
    switch (m.type) {
      case 'hubProperty':
        if (m.property === HubProperty.BatteryVoltage) this.battery.value = parse.u8(m.payload)
        if (m.property === HubProperty.Button) this.button.value = parse.u8(m.payload) === 1
        if (m.property === HubProperty.FirmwareVersion)
          this.firmware.value = decodeVersion(parse.int32(m.payload))
        if (m.property === HubProperty.AdvertisingName) this.name.value = parse.ascii(m.payload)
        break
      case 'attached': {
        const dev = deviceFor(m.port, m.ioType, this.sensorMode)
        this.load(m.port, null)
        this.updatePort(m.port, dev)
        if (this.status.value === 'connected') void this.subscribeDefault(m.port, dev)
        this.announceListeners.forEach((l) => l())
        break
      }
      case 'attachedVirtual':
        this.updatePort(m.port, { kind: 'motor', ioType: m.ioType, position: 0 })
        break
      case 'detached': {
        const next = new Map(this.ports.value)
        next.delete(m.port)
        this.ports.value = next
        this.load(m.port, null)
        this.settle(m.port, false)
        break
      }
      case 'portValue':
        this.applyValue(m.port, m.payload)
        break
      case 'portValueCombined':
        this.applyCombined(m.port, m.pointer, m.payload)
        break
      case 'portInfo':
        if (m.port === Port.Tilt && m.infoType === PortInfoType.ModeCombinations)
          this.tiltCombos = parse.modeCombinations(m.payload)
        break
      case 'feedback':
        for (const e of m.entries) this.answer(e.port, e.flags)
        break
      case 'error':
        this.fail(new Error(`Hub error ${m.code} for command 0x${m.commandType.toString(16)}`))
        // The hub refused the combined tilt setup: report taps alone instead.
        if (m.commandType === MessageType.PortInputFormatSetupCombined)
          this.combinedTiltFailed('refused')
        break
    }
  }

  private applyValue(port: number, payload: Uint8Array) {
    const dev = this.ports.value.get(port)
    if (!dev) return
    switch (dev.kind) {
      case 'motor':
        this.updatePort(port, { ...dev, position: parse.motorPosition(payload) })
        break
      case 'tilt':
        // A 4-byte value is a tap count, a 2-byte one a pair of angles (whatever the mode).
        if (payload.length >= 4) this.updatePort(port, { ...dev, taps: parse.impactCount(payload) })
        else this.updatePort(port, { ...dev, ...parse.tilt(payload) })
        break
      case 'colorDistance':
        if (dev.mode === 'color') this.updatePort(port, { ...dev, color: parse.color(payload) })
        else if (dev.mode === 'distance')
          this.updatePort(port, { ...dev, distanceMm: parse.distanceMm(payload) })
        // A shorter value is a reading from before the switch to combined mode: ignore it.
        else if (payload.length >= 4)
          this.updatePort(port, { ...dev, ...parse.colorAndDistance(payload) })
        break
    }
  }

  /** A combined-mode value of the tilt sensor: angle x, angle y and tap count, as present. */
  private applyCombined(port: number, pointer: number, payload: Uint8Array) {
    const dev = this.ports.value.get(port)
    if (dev?.kind !== 'tilt' || port !== Port.Tilt) return
    const next = { ...dev }
    let at = 0
    TILT_COMBO_ENTRIES.forEach(({ id, bytes }, i) => {
      if (!(pointer & (1 << i)) || at + bytes > payload.length) return
      const part = payload.slice(at, at + bytes)
      at += bytes
      if (id === Mode.TiltAngle << 4) next.x = parse.tilt(new Uint8Array([part[0]!, 0])).x
      else if (id === ((Mode.TiltAngle << 4) | 1))
        next.y = parse.tilt(new Uint8Array([0, part[0]!])).y
      else if (id === Mode.TiltImpactCount << 4) next.taps = parse.impactCount(part)
      else if (id === Mode.TiltOrientation << 4) next.orientation = part[0]!
    })
    // The acceleration changes all the time and nobody reads it: no update for it alone.
    if (
      next.x !== dev.x ||
      next.y !== dev.y ||
      next.taps !== dev.taps ||
      next.orientation !== dev.orientation
    )
      this.updatePort(port, next)
  }

  private async subscribeDefault(port: number, dev: PortDevice) {
    if (port === Port.AB) return
    if (dev.kind === 'motor')
      await this.send(encode.portInputFormatSetup(port, Mode.MotorPosition, 2))
    if (dev.kind === 'colorDistance')
      await this.send(encode.portInputFormatSetup(port, SENSOR_MODE_ID[dev.mode], 1))
  }

  private updatePort(port: number, dev: PortDevice) {
    const next = new Map(this.ports.value)
    next.set(port, dev)
    this.ports.value = next
  }

  /** The hub's answer about a port. One answer can speak of the old command and the new one. */
  private answer(port: number, flags: number) {
    const w = this.waiters.get(port)
    if (flags & Feedback.Discarded) {
      if (w?.replaced) w.replaced--
      else this.settle(port, false)
    }
    if (flags & Feedback.BufferEmptyInProgress && w && w.sentAt !== null) w.started = true
    if (!(flags & Feedback.Completed)) return
    if (w && this.isLate(w)) {
      w.replaced = Math.max(0, w.replaced - 1)
      return
    }
    for (const p of membersOf(port)) if (this.loads.get(p) === 'move') this.loads.delete(p)
    this.settle(port, true)
  }

  /** "Completed" now is about a replaced command: this move is not sent, or only just. */
  private isLate(w: Waiter): boolean {
    if (!w.move || !w.replaced || w.started) return false
    return w.sentAt === null || Date.now() - w.sentAt < LATE_ANSWER_MS
  }

  private load(port: number, load: MotorLoad | null) {
    for (const p of membersOf(port))
      if (load) this.loads.set(p, load)
      else this.loads.delete(p)
  }

  /** Answers the command waiting on a port. */
  private settle(port: number, ok: boolean) {
    const w = this.waiters.get(port)
    this.waiters.delete(port)
    w?.resolve(ok)
  }

  private settleAll() {
    for (const port of [...this.waiters.keys()]) this.settle(port, false)
    this.loads.clear()
    this.latest.clear()
  }

  /** Waits until the required ports have been announced and announcements went quiet. */
  private waitForPorts(): Promise<void> {
    return new Promise((resolve, reject) => {
      let quiet: ReturnType<typeof setTimeout> | undefined
      const timeout = setTimeout(() => {
        cleanup()
        reject(new Error('The hub did not report its ports. Is it a BOOST Move Hub?'))
      }, HANDSHAKE_TIMEOUT_MS)
      const check = () => {
        if (!REQUIRED_PORTS.every((p) => this.ports.value.has(p))) return
        clearTimeout(quiet)
        quiet = setTimeout(() => {
          cleanup()
          resolve()
        }, QUIET_MS)
      }
      const cleanup = () => {
        clearTimeout(timeout)
        clearTimeout(quiet)
        this.announceListeners = this.announceListeners.filter((l) => l !== check)
        this.stopWaiting = null
      }
      this.stopWaiting = () => {
        cleanup()
        reject(new Error(LINK_LOST))
      }
      this.announceListeners.push(check)
      check()
    })
  }

  private onTransportDisconnect(t: Transport) {
    if (this.transport !== t) return
    this.transport = null
    this.stopWaiting?.()
    this.settleAll()
    this.status.value = this.status.value === 'connected' ? 'lost' : 'idle'
  }

  private fail(err: unknown) {
    const message = err instanceof Error ? err.message : String(err)
    this.lastError.value = { at: Date.now(), message }
  }

  private reset() {
    this.stopWaiting?.()
    this.mounting = 0
    this.reasm.reset()
    this.settleAll()
    this.sensorMode = 'color'
    this.tiltQueue = Promise.resolve()
    this.tiltSetups++
    this.tiltCombos = null
    batch(() => {
      this.name.value = ''
      this.firmware.value = ''
      this.battery.value = null
      this.button.value = false
      this.ports.value = new Map()
      this.lastError.value = null
    })
  }
}

function deviceFor(port: number, ioType: number, sensorMode: SensorMode): PortDevice {
  switch (ioType) {
    case IoType.InternalMotor:
    case IoType.ExternalMotor:
      return { kind: 'motor', ioType, position: 0 }
    case IoType.ColorDistanceSensor:
      return { kind: 'colorDistance', mode: sensorMode, color: Color.None, distanceMm: null }
    case IoType.InternalTilt:
      return { kind: 'tilt', x: 0, y: 0, taps: null, orientation: null, mode: 'angle' }
    case IoType.RgbLight:
      return { kind: 'led' }
    default:
      return port === Port.Led ? { kind: 'led' } : { kind: 'other', ioType }
  }
}
