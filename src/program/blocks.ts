// The block registry: every block type, its parameters and what it does. Pure, no DOM.
import type { MoveHub } from '../hub/moveHub'
import { Color, EndState, Port, SENSOR_COLORS, sensorColor, type ColorId } from '../lwp3/constants'
import type { Block, ParamRef, Params } from './types'

export type Category = 'trigger' | 'motor' | 'light' | 'sound' | 'control' | 'model'

export type ParamKind =
  | 'speed' // -100..100
  | 'power' // 1..100: how fast, for a move whose direction is fixed
  | 'position' // a place between two ends, on a slider drawn the way the part moves
  | 'degrees'
  | 'rotations'
  | 'seconds'
  | 'count'
  | 'pick' // one of a few numbered things (a tune, a stroke)
  | 'color' // LWP3 colour index
  | 'sound' // built-in sound id or recording id
  | 'port' // 'A' | 'B' | 'AB' | 'C' | 'D'
  | 'level' // 0..100
  | 'distance' // centimetres
  | 'direction' // tilt direction
  | 'toggle' // 0 or 1
  | 'phrase' // a spoken line id from the param's options (labels `say.<id>`)
  | 'pitch' // semitones up (+) or down (-)
  | 'recording' // a recording id: the child records it on the block itself

export interface ParamDef {
  name: string
  kind: ParamKind
  default: number | string
  min?: number
  max?: number
  step?: number
  /** Allowed values for text params (a sound param with options offers only those sounds). */
  options?: readonly string[]
  /** For a colour param: the colours its picker offers (default: every colour). */
  choices?: readonly number[]
  /** For a position param: which way the part moves (a vertical slider has its maximum on top). */
  axis?: 'vertical' | 'horizontal'
  /**
   * What a param measures, for its picture and its name. For a position the default is its axis;
   * `belt` is for a count that says how far a belt moves, not how many times.
   */
  measures?: 'near' | 'far' | 'loud' | 'belt'
}

export type ResolvedParams = Record<string, number | string>

/** What the sensor triggers can see, built by the runtime from hub signals. */
export interface SensorSnapshot {
  tilt: { x: number; y: number } | null
  /** Colour index from a colour/distance sensor in colour mode, 255 = nothing. */
  color: number | null
  distanceMm: number | null
  /** Microphone level 0..10, null if no level provider. */
  micLevel: number | null
  /** Encoder positions (degrees) of the motors on A to D, for motors used as dials or levers. */
  motorDeg?: Partial<Record<'A' | 'B' | 'C' | 'D', number>>
  /**
   * How fast the motors on A to D turn, in % of a motor's full speed (signed), measured from
   * their recent positions (so a lever turned by hand has a speed too). 0 once a motor has
   * not moved for a moment.
   */
  motorSpeed?: Partial<Record<'A' | 'B' | 'C' | 'D', number>>
  /**
   * The hub's tap count while a program that listens for taps runs, else null. Only its
   * increase means something (a new tap); the first value is just where the count stood.
   */
  taps?: number | null
  /** Which side of the hub is up (see `Orientation`), null when the program does not ask. */
  orientation?: number | null
}

/**
 * An on-screen control a running block shows in Play mode (see Runtime.control):
 * - `slider`: a wide slider (0..100) and an action button
 * - `race`: a steering slider (0..100, 50 is straight ahead) and a hold-to-go pedal
 * - `button`: one big action button
 * `presses` counts how often the action button was pressed.
 */
export type PlayControl =
  | { kind: 'slider'; value: number; presses: number }
  | { kind: 'race'; steer: number; gas: boolean }
  | { kind: 'button'; presses: number }

/** A countdown shown on the screen, next to any control: the number and where it started. */
export interface Counter {
  value: number
  from: number
}

/**
 * How far away the nearest thing is, in the sensor's own steps: 0 touches
 * it, 10 means nothing seen. Null without a reading.
 */
export function nearSteps(s: SensorSnapshot): number | null {
  if (s.distanceMm === null) return null
  return s.distanceMm <= 0 ? 0 : Math.min(10, Math.round((s.distanceMm + 20) / 2.54) / 10)
}

/** Loud: louder than the level, or as loud as it gets. */
export const isLoud = (s: SensorSnapshot, level: number) =>
  s.micLevel !== null && (s.micLevel > level || s.micLevel >= 10)

/** The distance setting of a sensor block, in sensor steps. */
export const stepsParam = (def = 5, min = 0, max = 10): ParamDef => ({
  name: 'steps',
  kind: 'position',
  axis: 'horizontal',
  measures: 'near',
  default: def,
  min,
  max,
  step: 1,
})
/** The loudness setting of a microphone block. */
export const loudParam = (def = 5): ParamDef => ({
  name: 'loud',
  kind: 'position',
  axis: 'horizontal',
  measures: 'loud',
  default: def,
  min: 0,
  max: 10,
  step: 1,
})

/** Sound effects for the sounds a program plays from now on (see the effect blocks). */
export interface SoundFx {
  /** Semitones up (+) or down (-). */
  pitch: number
  /** Echo, 0 (none) to 100 (long). */
  echo: number
}
export const NO_FX: SoundFx = { pitch: 0, echo: 0 }

export type TriggerDef =
  | { kind: 'play' }
  /**
   * Fires when no motor has moved for a while: `seconds`, or else the block's own `seconds`
   * param. Fires again after every further quiet stretch.
   */
  | { kind: 'idle'; seconds?: number }
  /**
   * Fires on these steps (0..BAR_STEPS - 1) of a bar that repeats from Play on, one step every
   * BEAT_STEP_MS. A strip that still runs starts over.
   */
  | { kind: 'beat'; steps: readonly number[] }
  /**
   * Fires when a send-signal block sends this block's signal. A strip that still runs is
   * started again from its first block (see the runtime).
   */
  | { kind: 'signal' }
  /**
   * Fires on every tap on the hub (its tilt sensor's impact count goes up). A strip that still
   * runs is left alone, or starts over with `restart`.
   */
  | { kind: 'tap'; restart?: boolean }
  | {
      kind: 'sensor'
      /** The colour/distance sensor mode this trigger needs, if any. */
      sensorMode?: 'color' | 'distance'
      usesMic?: boolean
      /** Reads the tilt angles (so a program with taps too asks for both). */
      usesTilt?: boolean
      /** Reads which side of the hub is up. */
      usesOrientation?: boolean
      test(s: SensorSnapshot, p: ResolvedParams): boolean
      /**
       * A test that keeps state between readings (for example a time counter). Called once per
       * Play; the runtime uses its result instead of `test`.
       */
      makeTest?: () => (s: SensorSnapshot, p: ResolvedParams) => boolean
      /**
       * By default the strip starts whenever the test is true and the strip is not running, so
       * it runs again and again while the test stays true. With `onEdge` it starts only when
       * the test turns true (not if it already was at Play), and then starts over even while it
       * still runs.
       */
      onEdge?: boolean
    }

/** Services the runtime hands to a running block. Every await goes through it. */
export interface RunContext {
  readonly hub: MoveHub
  /** Throws the cancel sentinel if the task was cancelled. */
  check(): void
  /** Cancellable sleep. */
  sleep(ms: number): Promise<void>
  /** Gives other tasks and timers a turn (one macrotask). */
  yield(): Promise<void>
  /**
   * Awaits a hub command result, racing cancel and a timeout.
   * Resolves the command's result, or false on timeout.
   */
  command(p: Promise<boolean>, timeoutMs: number): Promise<boolean>
  /** Resolves a port param to a hub port id with a motor, recording it for the final brake. */
  motorPort(letter: string): number | null
  playSound(id: string, wait: boolean): Promise<void>
  /** Speaks a line of text (the robot's voice). Silent without a speech provider. */
  say(text: string, wait: boolean): Promise<void>
  /** Runs blocks in sequence in the current parameter scope (loop bodies). */
  runBlocks(blocks: readonly Block[]): Promise<void>
  /** Runs a composite body with its own parameter scope. */
  runComposite(body: readonly Block[], params: ResolvedParams): Promise<void>
  /**
   * Cancels every other running strip and brakes their motors. Resolves once the brakes are
   * sent, so the next block's command on the same motor is not undone by a late brake.
   */
  stopOthers(): Promise<void>
  /**
   * Ends the whole program, like pressing Stop: cancels every strip (this one too) and brakes
   * every motor the program used. Never resolves normally: it throws the cancel sentinel.
   */
  endProgram(): Promise<void>
  /** Starts every strip whose trigger listens for this signal (a colour index). */
  sendSignal(signal: number): void
  /** The signals some strip of the program listens for, in the order of `SIGNAL_COLORS`. */
  listenedSignals(): number[]
  /**
   * Changes the sound effects for every sound the program plays from now on (all strips),
   * until Stop. Unset fields keep their value.
   */
  setSoundFx(fx: Partial<SoundFx>): void
  /** What the sensors see right now. */
  sensor(): SensorSnapshot
  /** A random number in [0, 1) (injectable for tests). */
  random(): number
  /**
   * Shows an on-screen control in Play mode while the block runs. Read it through `control()`;
   * call `hideControl()` when done (Stop hides it too).
   */
  showControl(initial: PlayControl): void
  control(): PlayControl | null
  hideControl(): void
  /** The countdown on the screen (shared by every strip), or null. Null hides it. */
  counter(): Counter | null
  setCounter(c: Counter | null): void
}

export interface BlockDef {
  type: string
  category: Category
  iconId: string
  params: readonly ParamDef[]
  isTrigger: boolean
  trigger?: TriggerDef
  /** Loops enclose child blocks. */
  hasChildren?: boolean
  /** A non-trigger block that reads the colour & distance sensor while it runs. */
  sensorMode?: 'color' | 'distance' | 'both'
  usesMic?: boolean
  /** A non-trigger block that counts taps on the hub while it runs. */
  usesTap?: boolean
  /** A non-trigger block that reads the tilt angles while it runs. */
  usesTilt?: boolean
  /** A non-trigger block that reads which side of the hub is up while it runs. */
  usesOrientation?: boolean
  /**
   * A start block for a lever that springs back: from Play on, this motor gently holds the
   * lever at its home, so it returns there after each push by hand.
   */
  spring?: { letter: 'A' | 'B' | 'C' | 'D'; speed: number; maxPower: number; home(): number }
  run(ctx: RunContext, params: ResolvedParams, block: Block): Promise<void>
}

/** A model block defined as data: a sequence of other blocks. */
export interface CompositeDef {
  type: string
  iconId: string
  category: 'model'
  params?: readonly ParamDef[]
  /** Params inside may use `{ $ref: 'name', mul?: n }` to read this block's params. */
  body: Block[]
}

// --- timing ---------------------------------------------------------------

/** Cap for commands that should settle at once (speed, brake, LED). */
export const QUICK_TIMEOUT_MS = 500
/**
 * Cap for starting a motor that keeps running. A real hub may report such a command as
 * "in progress" rather than completed, so never wait long for it. // tune on hub
 */
export const START_TIMEOUT_MS = 150
/** The beat triggers: a bar of 16 steps, one step every this many ms. */
export const BEAT_STEP_MS = 124
export const BAR_STEPS = 16
/** Slowest expected motor speed at 100%, in degrees per second (the simulated hub). */
const SLOWEST_DEG_PER_S = 160

export const degreesTimeoutMs = (degrees: number, speed: number) =>
  Math.round(
    (Math.abs(degrees) / ((SLOWEST_DEG_PER_S * Math.max(1, Math.abs(speed))) / 100)) * 1500,
  ) + 2000

/**
 * Cap for a model's own move against an end stop (gripper, lift arm, head, face): the move at
 * the slowest expected speed, plus a fifth and half a second. A stalled model motor pushes
 * this long at most before its block brakes it (140° at 50 %: 2.6 s, not 4.6 s). // tune on hub
 */
export const modelMoveTimeoutMs = (degrees: number, speed: number) =>
  Math.round(
    (Math.abs(degrees) / ((SLOWEST_DEG_PER_S * Math.max(1, Math.abs(speed))) / 100)) * 1200,
  ) + 500

// --- params ---------------------------------------------------------------

export const PORT_OPTIONS = ['A', 'B', 'AB', 'C', 'D'] as const
export const PORT_IDS: Record<string, number> = {
  A: Port.A,
  B: Port.B,
  AB: Port.AB,
  C: Port.C,
  D: Port.D,
}
export const TILT_DIRECTIONS = ['forward', 'back', 'left', 'right', 'any'] as const
/** Degrees of tilt that count as tilted. // tune on hub */
export const TILT_THRESHOLD = 20

const speed = (name = 'speed', def = 50): ParamDef => ({
  name,
  kind: 'speed',
  default: def,
  min: -100,
  max: 100,
  step: 5,
})
const port = (def = 'A'): ParamDef => ({
  name: 'port',
  kind: 'port',
  default: def,
  options: PORT_OPTIONS,
})
const seconds = (def = 1): ParamDef => ({
  name: 'seconds',
  kind: 'seconds',
  default: def,
  min: 0,
  max: 60,
  step: 0.1,
})
const color = (def: number): ParamDef => ({
  name: 'color',
  kind: 'color',
  default: def,
  min: 0,
  max: 10,
  step: 1,
})

/** The signals a send-signal block can send: four colours, each with its own shape. */
export const SIGNAL_COLORS: readonly number[] = [Color.Red, Color.Yellow, Color.Green, Color.Blue]
const signalParam = (): ParamDef => ({
  name: 'signal',
  kind: 'color',
  default: Color.Red,
  min: 0,
  max: 10,
  step: 1,
  choices: SIGNAL_COLORS,
})

const num = (p: ResolvedParams, name: string) => Number(p[name] ?? 0)
const str = (p: ResolvedParams, name: string) => String(p[name] ?? '')

/**
 * Fills missing params with defaults, clamps numbers and checks text options.
 * Returns an error message for a value of the wrong kind.
 */
export function normalizeParams(def: BlockDef, params: Params): Params | string {
  const out: Params = { ...params }
  for (const pd of def.params) {
    const v = params[pd.name]
    if (v === undefined) {
      out[pd.name] = pd.default
      continue
    }
    if (typeof v === 'object') continue // a $ref inside a composite body
    if (typeof pd.default === 'number') {
      if (typeof v !== 'number') return `param ${pd.name} must be a number`
      out[pd.name] = clampParam(pd, v)
    } else {
      if (typeof v !== 'string') return `param ${pd.name} must be text`
      if (pd.options && !pd.options.includes(v)) return `param ${pd.name} has unknown value ${v}`
    }
  }
  return out
}

export function clampParam(pd: ParamDef, v: number): number {
  // Programs saved before 'power' existed may hold a signed speed here.
  let n = pd.kind === 'power' ? Math.abs(v) : v
  if (pd.min !== undefined) n = Math.max(pd.min, n)
  if (pd.max !== undefined) n = Math.min(pd.max, n)
  return n
}

const isRef = (v: unknown): v is ParamRef =>
  typeof v === 'object' && v !== null && typeof (v as ParamRef).$ref === 'string'

/** Resolves a block's params against its definition and the enclosing composite's params. */
export function resolveParams(
  def: BlockDef,
  params: Params,
  scope: ResolvedParams,
): ResolvedParams {
  const out: ResolvedParams = {}
  for (const pd of def.params) {
    let v: ParamValueResolved | undefined
    // The distance a model block works out has that block's own range: ten belt units are more
    // than the plain motor block offers.
    let free = false
    const raw = params[pd.name]
    if (isRef(raw)) {
      const s = scope[raw.$ref]
      v = typeof s === 'number' && raw.mul !== undefined ? s * raw.mul : s
      free = pd.kind === 'degrees' && raw.mul !== undefined
    } else {
      v = raw
    }
    if (v === undefined || typeof v !== typeof pd.default) v = pd.default
    out[pd.name] = typeof v === 'number' && !free ? clampParam(pd, v) : v
  }
  return out
}
type ParamValueResolved = number | string

// --- block behaviour ------------------------------------------------------

async function runForTime(ctx: RunContext, letter: string, s: number, sp: number) {
  const p = ctx.motorPort(letter)
  if (p === null) return ctx.sleep(s * 1000)
  const ms = Math.round(s * 1000)
  if (ms <= 0) return
  if (sp === 0 || p === Port.AB) {
    // Zero speed would never complete; AB timed commands report per motor, so time it here.
    ctx.check()
    const t0 = Date.now()
    if (sp === 0) await ctx.command(ctx.hub.stop(p), START_TIMEOUT_MS)
    else await ctx.command(ctx.hub.run(p, sp), START_TIMEOUT_MS)
    await ctx.sleep(ms - (Date.now() - t0))
    ctx.check()
    if (sp !== 0) await ctx.command(ctx.hub.brake(p), QUICK_TIMEOUT_MS)
    return
  }
  ctx.check()
  await ctx.command(ctx.hub.runForTime(p, ms, sp, EndState.Brake), ms + 2000)
}

async function runForDegrees(ctx: RunContext, letter: string, degrees: number, sp: number) {
  const p = ctx.motorPort(letter)
  if (p === null || degrees === 0 || sp === 0) return
  // The hub takes unsigned degrees; the direction comes from the speed's sign.
  const s = Math.sign(degrees) * sp
  const deg = Math.abs(degrees)
  const timeout = degreesTimeoutMs(deg, s)
  ctx.check()
  if (p === Port.AB) {
    // Each motor of the pair reports its own completion.
    const a = ctx.motorPort('A')
    const b = ctx.motorPort('B')
    const parts = [a, b]
      .filter((x): x is number => x !== null)
      .map((x) => ctx.command(ctx.hub.runForDegrees(x, deg, s, EndState.Brake), timeout))
    await Promise.all(parts)
    return
  }
  await ctx.command(ctx.hub.runForDegrees(p, deg, s, EndState.Brake), timeout)
}

const noop = async () => undefined

const basics: BlockDef[] = [
  // triggers
  {
    type: 'start',
    category: 'trigger',
    iconId: 'start',
    params: [],
    isTrigger: true,
    trigger: { kind: 'play' },
    run: noop,
  },
  {
    type: 'onIdle',
    category: 'trigger',
    iconId: 'idle',
    params: [{ name: 'seconds', kind: 'seconds', default: 5, min: 1, max: 60, step: 0.5 }],
    isTrigger: true,
    trigger: { kind: 'idle' },
    run: noop,
  },
  {
    type: 'onTilt',
    category: 'trigger',
    iconId: 'tilt',
    params: [{ name: 'direction', kind: 'direction', default: 'any', options: TILT_DIRECTIONS }],
    isTrigger: true,
    trigger: {
      kind: 'sensor',
      usesTilt: true,
      test: (s, p) => (s.tilt ? tiltMatches(s.tilt, str(p, 'direction')) : false),
    },
    run: noop,
  },
  {
    type: 'onTap',
    category: 'trigger',
    iconId: 'tap',
    params: [],
    isTrigger: true,
    trigger: { kind: 'tap', restart: true },
    run: noop,
  },
  {
    type: 'onColor',
    category: 'trigger',
    iconId: 'eye-color',
    params: [{ ...color(Color.Red), choices: SENSOR_COLORS }],
    isTrigger: true,
    trigger: {
      kind: 'sensor',
      sensorMode: 'color',
      test: (s, p) => s.color === sensorColor(num(p, 'color')),
    },
    run: noop,
  },
  {
    type: 'onDistance',
    category: 'trigger',
    iconId: 'eye-distance',
    params: [stepsParam()],
    isTrigger: true,
    trigger: {
      kind: 'sensor',
      sensorMode: 'distance',
      test: (s, p) => (nearSteps(s) ?? Infinity) <= num(p, 'steps'),
    },
    run: noop,
  },
  {
    type: 'onSignal',
    category: 'trigger',
    iconId: 'signal-in',
    params: [signalParam()],
    isTrigger: true,
    trigger: { kind: 'signal' },
    run: noop,
  },
  {
    type: 'onLoud',
    category: 'trigger',
    iconId: 'loud',
    params: [loudParam()],
    isTrigger: true,
    trigger: {
      kind: 'sensor',
      usesMic: true,
      test: (s, p) => isLoud(s, num(p, 'loud')),
    },
    run: noop,
  },

  // motors
  {
    type: 'motorRun',
    category: 'motor',
    iconId: 'motor-run',
    params: [port(), speed()],
    isTrigger: false,
    run: async (ctx, p) => {
      const id = ctx.motorPort(str(p, 'port'))
      if (id === null) return
      ctx.check()
      await ctx.command(ctx.hub.run(id, num(p, 'speed')), START_TIMEOUT_MS)
    },
  },
  {
    type: 'motorTime',
    category: 'motor',
    iconId: 'motor-time',
    params: [port(), seconds(), speed()],
    isTrigger: false,
    run: (ctx, p) => runForTime(ctx, str(p, 'port'), num(p, 'seconds'), num(p, 'speed')),
  },
  {
    type: 'motorDegrees',
    category: 'motor',
    iconId: 'motor-degrees',
    params: [
      port(),
      { name: 'degrees', kind: 'degrees', default: 90, min: -3600, max: 3600, step: 1 },
      speed(),
    ],
    isTrigger: false,
    run: (ctx, p) => runForDegrees(ctx, str(p, 'port'), num(p, 'degrees'), num(p, 'speed')),
  },
  {
    type: 'motorRotations',
    category: 'motor',
    iconId: 'motor-rotations',
    params: [
      port(),
      { name: 'rotations', kind: 'rotations', default: 1, min: -20, max: 20, step: 0.1 },
      speed(),
    ],
    isTrigger: false,
    run: (ctx, p) =>
      runForDegrees(ctx, str(p, 'port'), Math.round(num(p, 'rotations') * 360), num(p, 'speed')),
  },
  {
    type: 'motorStop',
    category: 'motor',
    iconId: 'motor-stop',
    params: [port()],
    isTrigger: false,
    run: async (ctx, p) => {
      const id = ctx.motorPort(str(p, 'port'))
      if (id === null) return
      ctx.check()
      await ctx.command(ctx.hub.brake(id), QUICK_TIMEOUT_MS)
    },
  },
  {
    type: 'drive',
    category: 'motor',
    iconId: 'drive',
    params: [speed('left', 50), speed('right', 50), seconds()],
    isTrigger: false,
    run: async (ctx, p) => {
      const ab = ctx.motorPort('AB')
      if (ab === null) return
      ctx.check()
      const t0 = Date.now()
      await ctx.command(ctx.hub.drive(num(p, 'left'), num(p, 'right')), START_TIMEOUT_MS)
      await ctx.sleep(num(p, 'seconds') * 1000 - (Date.now() - t0))
      ctx.check()
      await ctx.command(ctx.hub.brake(ab), QUICK_TIMEOUT_MS)
    },
  },

  // light
  {
    type: 'led',
    category: 'light',
    iconId: 'led',
    params: [color(Color.Blue)],
    isTrigger: false,
    run: async (ctx, p) => {
      ctx.check()
      await ctx.command(ctx.hub.setLed(num(p, 'color') as ColorId), QUICK_TIMEOUT_MS)
    },
  },

  // sound
  {
    type: 'playSound',
    category: 'sound',
    iconId: 'sound',
    params: [
      { name: 'sound', kind: 'sound', default: 'beep' },
      { name: 'wait', kind: 'toggle', default: 1, min: 0, max: 1, step: 1 },
    ],
    isTrigger: false,
    run: (ctx, p) => ctx.playSound(str(p, 'sound'), num(p, 'wait') !== 0),
  },
  {
    // Plays a sound the child records on the block itself (its value pop-up has a record
    // button). An empty block, or one whose recording was deleted, is silent.
    type: 'playRecording',
    category: 'sound',
    iconId: 'record-sound',
    params: [{ name: 'recording', kind: 'recording', default: '' }],
    isTrigger: false,
    run: async (ctx, p) => {
      const id = str(p, 'recording')
      if (id) await ctx.playSound(id, true)
      else ctx.check()
    },
  },
  {
    type: 'soundPitch',
    category: 'sound',
    iconId: 'sound-pitch',
    params: [{ name: 'pitch', kind: 'pitch', default: 5, min: -12, max: 12, step: 1 }],
    isTrigger: false,
    run: async (ctx, p) => {
      ctx.check()
      ctx.setSoundFx({ pitch: num(p, 'pitch') })
    },
  },
  {
    type: 'soundEcho',
    category: 'sound',
    iconId: 'sound-echo',
    params: [{ name: 'echo', kind: 'level', default: 50, min: 0, max: 100, step: 1 }],
    isTrigger: false,
    run: async (ctx, p) => {
      ctx.check()
      ctx.setSoundFx({ echo: num(p, 'echo') })
    },
  },

  // control
  {
    type: 'wait',
    category: 'control',
    iconId: 'wait',
    params: [seconds()],
    isTrigger: false,
    run: (ctx, p) => ctx.sleep(num(p, 'seconds') * 1000),
  },
  {
    // A random wait between 1 s (or less, if the limit is lower) and the given number of seconds.
    type: 'waitRandom',
    category: 'control',
    iconId: 'wait-random',
    params: [{ name: 'seconds', kind: 'seconds', default: 5, min: 0.5, max: 60, step: 0.5 }],
    isTrigger: false,
    run: (ctx, p) => {
      const max = num(p, 'seconds')
      const min = Math.min(1, max)
      return ctx.sleep((min + ctx.random() * (max - min)) * 1000)
    },
  },
  {
    type: 'repeat',
    category: 'control',
    iconId: 'repeat',
    params: [{ name: 'count', kind: 'count', default: 2, min: 1, max: 99, step: 1 }],
    isTrigger: false,
    hasChildren: true,
    run: async (ctx, p, block) => {
      const n = Math.round(num(p, 'count'))
      for (let i = 0; i < n; i++) {
        await ctx.runBlocks(block.children ?? [])
        await ctx.yield()
      }
    },
  },
  {
    type: 'forever',
    category: 'control',
    iconId: 'forever',
    params: [],
    isTrigger: false,
    hasChildren: true,
    run: async (ctx, _p, block) => {
      for (;;) {
        await ctx.runBlocks(block.children ?? [])
        await ctx.yield()
      }
    },
  },
  {
    type: 'randomOrder',
    category: 'control',
    iconId: 'random-order',
    params: [],
    isTrigger: false,
    hasChildren: true,
    run: async (ctx, _p, block) => {
      // Fisher-Yates shuffle, then each child once.
      const list = [...(block.children ?? [])]
      for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(ctx.random() * (i + 1))
        ;[list[i], list[j]] = [list[j]!, list[i]!]
      }
      for (const child of list) await ctx.runBlocks([child])
    },
  },
  {
    type: 'stopOthers',
    category: 'control',
    iconId: 'stop-others',
    params: [],
    isTrigger: false,
    run: (ctx) => ctx.stopOthers(),
  },
  {
    type: 'sendSignal',
    category: 'control',
    iconId: 'signal-out',
    params: [signalParam()],
    isTrigger: false,
    run: async (ctx, p) => {
      ctx.check()
      ctx.sendSignal(num(p, 'signal'))
      // Lets the started strips begin before this one goes on.
      await ctx.yield()
    },
  },
  {
    // Sends one of the signals the program's strips listen for, picked at random.
    type: 'sendRandomSignal',
    category: 'control',
    iconId: 'signal-random',
    params: [],
    isTrigger: false,
    run: async (ctx) => {
      ctx.check()
      const list = ctx.listenedSignals()
      if (!list.length) return
      const i = Math.min(list.length - 1, Math.floor(ctx.random() * list.length))
      ctx.sendSignal(list[i]!)
      await ctx.yield()
    },
  },
  {
    type: 'end',
    category: 'control',
    iconId: 'end',
    params: [],
    isTrigger: false,
    run: (ctx) => ctx.endProgram(),
  },
]

/**
 * Tilt directions. Positive y counts as forward, positive x as right, matching the
 * dashboard's level bubble. // tune on hub
 */
export function tiltMatches(t: { x: number; y: number }, direction: string): boolean {
  const T = TILT_THRESHOLD
  switch (direction) {
    case 'forward':
      return t.y >= T
    case 'back':
      return t.y <= -T
    case 'right':
      return t.x >= T
    case 'left':
      return t.x <= -T
    default:
      return Math.abs(t.x) >= T || Math.abs(t.y) >= T
  }
}

// --- registry -------------------------------------------------------------

const registry = new Map<string, BlockDef>(basics.map((d) => [d.type, d]))
const composites = new Map<string, CompositeDef>()

export const BASIC_BLOCK_TYPES: readonly string[] = basics.map((d) => d.type)

export const getBlockDef = (type: string): BlockDef | undefined => registry.get(type)

export const allBlockDefs = (): BlockDef[] => [...registry.values()]

export const getComposite = (type: string): CompositeDef | undefined => composites.get(type)

/**
 * Registers a model block made of other blocks. Throws on a programming error
 * (clash with a basic block, a trigger in the body, an unknown block or a cycle).
 */
export function registerComposite(def: CompositeDef): void {
  if (BASIC_BLOCK_TYPES.includes(def.type))
    throw new Error(`Composite ${def.type} clashes with a basic block`)
  const check = (blocks: readonly Block[]) => {
    for (const b of blocks) {
      if (b.type === def.type) throw new Error(`Composite ${def.type} uses itself`)
      const inner = registry.get(b.type)
      if (!inner) throw new Error(`Composite ${def.type} uses unknown block ${b.type}`)
      if (inner.isTrigger) throw new Error(`Composite ${def.type} contains a trigger`)
      const c = composites.get(b.type)
      if (c) check(c.body)
      if (b.children) check(b.children)
    }
  }
  check(def.body)
  composites.set(def.type, def)
  registry.set(def.type, {
    type: def.type,
    category: 'model',
    iconId: def.iconId,
    params: def.params ?? [],
    isTrigger: false,
    run: (ctx, params) => ctx.runComposite(def.body, params),
  })
}

export function unregisterComposite(type: string): void {
  if (!composites.delete(type)) return
  registry.delete(type)
}

/**
 * Registers a model block with its own behaviour, for blocks a fixed sequence cannot express
 * (randomness, reading the sensor). It must reach the hub only through its RunContext.
 * A model trigger may be anything but Play or a signal; it joins the trigger category so the tray
 * shows it with the other start blocks.
 */
export function registerModelBlock(def: BlockDef): void {
  if (BASIC_BLOCK_TYPES.includes(def.type))
    throw new Error(`Model block ${def.type} clashes with a basic block`)
  const kind = def.trigger?.kind
  if (def.isTrigger && (!kind || kind === 'play' || kind === 'signal'))
    throw new Error(`Model block ${def.type} cannot be a Play or signal trigger`)
  composites.delete(def.type)
  registry.set(def.type, { ...def, category: def.isTrigger ? 'trigger' : 'model' })
}

export function unregisterModelBlock(type: string): void {
  if (BASIC_BLOCK_TYPES.includes(type) || composites.has(type)) return
  registry.delete(type)
}
