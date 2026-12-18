// The Robot model pack (set 17101, building instructions: the "Vernie the Robot" manual).
//
// Port map, read from the PDF's cable and drive-base steps (C and D are a best guess): A and B =
// the hub's own motors, one track each (tank steering); C = colour & distance sensor on the torso,
// looking forward; D = external motor that turns the head on its turntable. The arms have no motor.
//
// A handshake is a tap the hub feels, and the robot gets dizzy from spinning, not from tipping. It
// speaks our own lines with the browser's speech synthesis (see src/audio/speech.ts) and moves its
// head while it speaks.
import { t, type MessageKey } from '../../i18n'
import { Color, type ColorId } from '../../lwp3/constants'
import {
  modelMoveTimeoutMs,
  nearSteps,
  QUICK_TIMEOUT_MS,
  START_TIMEOUT_MS,
  type BlockDef,
  type CompositeDef,
  type ParamDef,
  type RunContext,
  type SensorSnapshot,
} from '../../program/blocks'
import { PROGRAM_VERSION, type Block, type Program } from '../../program/types'
import { withLimits } from '../palette'
import type { AutoCalibration, Milestone, ModelPack, TutorialStep } from '../types'
import { motorZero, setMotorZero } from '../zero'
import { spinBy, tankDegrees, type SpinSpec } from './drive'
import { brakeMotor, moveForTime, moveToPosition, type ModelMotor } from './move'
import { waitLoudBlock } from './waits'

// --- values ----------------------------------------------------------------------

/** 1: forward is the track motors' own positive direction. // not yet checked on a hub */
export const DRIVE_DIRECTION = 1
/** 1: positive head degrees are the motor's own positive ones. // not yet checked on a hub */
export const HEAD_DIRECTION = 1

/** Track speed for moves forward and back, in %. */
export const DRIVE_SPEED = 50
export const BACK_SPEED = 30
/** Motor degrees for one step forward and back. */
export const DEG_PER_STEP = 457
export const BACK_DEG_PER_STEP = 426
/** Motor degrees per degree the robot turns on the spot. */
export const TURN_DEG_PER_DEG = 2.75
/** Track speeds of a turn, a turn-around and a full spin, in %. */
export const TURN_SPEED = 30
export const TURN_AROUND_SPEED = 15
export const SPIN_SPEED = 60
/**
 * Curves: the outer and the inner track's speed in % and motor degrees per degree of the curve.
 * The difference of the tracks fits the turns on the spot.
 */
export const ARC_OUTER = { speed: 40, deg: 10.39 }
export const ARC_INNER = { speed: 19, deg: 4.89 }
export const TURBO_SPEED = 100

/** The head motor. */
export const HEAD: ModelMotor = { letter: 'D', dir: HEAD_DIRECTION }
/** The head against its left stop, in motor degrees. */
export const HEAD_STOP_DEG = -50
/** Motor degrees of a look: 100 is all the way left, 0 straight ahead, -100 right. */
export const headDeg = (look: number) => Math.round(-0.4 * look - 10)
export const HEAD_SPEED = 50

/** Race: every tick the pedal adds 1 % (from RACE_FIRST on), or the speed is divided. */
export const RACE_TICK_MS = 50
export const RACE_FIRST = 10
export const RACE_SLOW_DOWN = 1.2
/** Race: below this the robot stands still; above RACE_HOT for too long the pedal stops working. */
export const RACE_LOWEST = 7
export const RACE_HOT = 110
export const RACE_HOT_TICKS = 32
export const RACE_COOL_MS = 2000
/** Race: steering for the slider (0..100, 50 is straight ahead). */
export const raceSteering = (slider: number) => (slider - 50) * 0.8

/** Surprise turn: it starts this slow (in %), gets 1 % faster every step, for 2.5 to 16.5 s. */
export const RANDOM_TURN_SPEED = 10
export const RANDOM_TURN_STEP_MS = 200
export const RANDOM_TURN_TENTHS: [number, number] = [25, 165]

/** ID check: closer than this many sensor steps is a card; asked again and given up after these. */
export const ID_STEPS = 5
export const ID_ASK_AGAIN_MS = 5000
export const ID_GIVE_UP_MS = 10000

/**
 * Dizzy: a counter goes up by one every DIZZY_UP_S while the tracks turn opposite ways
 * (spinning), and down by one every DIZZY_DOWN_S otherwise. Above DIZZY_LIMIT the robot is
 * dizzy for DIZZY_HOLD_S, and the counter starts again.
 */
export const DIZZY_UP_S = 0.1
export const DIZZY_DOWN_S = 0.2
export const DIZZY_LIMIT = 10
export const DIZZY_HOLD_S = 1
/**
 * Tired: the same kind of counter, up while the tracks together drive faster than
 * TIRED_SPEED % of full speed; above TIRED_LIMIT the robot is tired for TIRED_HOLD_S.
 */
export const TIRED_SPEED = 20
export const TIRED_UP_S = 0.1
export const TIRED_DOWN_S = 0.2
export const TIRED_LIMIT = 15
export const TIRED_HOLD_S = 1
/** Seconds without a moving motor until the robot gets bored. */
export const INACTIVE_S = 10
/** A motor speed counts for at most this long after its last reading. */
const READING_HOLD_MS = 150
/** How often the wait blocks read the sensors, in ms. */
const POLL_MS = 100

// --- block types -------------------------------------------------------------------

export const T = {
  forward: 'robotForward',
  back: 'robotBack',
  turnLeft: 'robotTurnLeft',
  turnRight: 'robotTurnRight',
  turnAround: 'robotTurnAround',
  spin: 'robotSpin',
  spinSway: 'robotSpinSway',
  tryDrive: 'robotTryDrive',
  wakeUp: 'robotWakeUp',
  headLeft: 'robotHeadLeft',
  headRight: 'robotHeadRight',
  headStraight: 'robotHeadStraight',
  talk: 'robotTalk',
  cheer: 'robotCheer',
  ask: 'robotAsk',
  say: 'robotSay',
  onHandshake: 'robotOnHandshake',
  waitHandshake: 'robotWaitHandshake',
  waitLoud: 'robotWaitLoud',
  // later themes
  policeAsk: 'robotPoliceAsk',
  policeSay: 'robotPoliceSay',
  siren: 'robotSiren',
  idCheck: 'robotIdCheck',
  turnRandom: 'robotTurnRandom',
  dance1: 'robotDanceWiggle',
  dance2: 'robotDanceShuffle',
  disco: 'robotDisco',
  music: 'robotMusic',
  race: 'robotRace',
  turbo: 'robotTurbo',
  arcLeft: 'robotArcLeft',
  arcRight: 'robotArcRight',
  countdown: 'robotCountdown',
  crowd: 'robotCrowd',
  happy: 'robotHappy',
  grumpy: 'robotGrumpy',
  headShake: 'robotHeadShake',
  onTipped: 'robotOnTipped',
  feelBad: 'robotFeelBad',
  onTired: 'robotOnTired',
  onInactive: 'robotOnInactive',
  basic: 'robotBasic',
  sad: 'robotSad',
  excited: 'robotExcited',
} as const

/** Lines each speech block offers (text in `say.<id>`). */
export const LINES = {
  talk: ['hiFriend', 'theBest', 'greatTeam', 'beepBoop', 'remember', 'headTurns', 'seeYou'],
  cheer: ['zoom', 'moreMore', 'wooHoo', 'yippee', 'hereIGo'],
  ask: ['favAnimal', 'colour', 'game', 'ready'],
  policeAsk: ['missingSock', 'sawSomething', 'cookies'],
  policeSay: ['interesting', 'writeDown', 'moveAlong', 'caseClosed'],
  happy: ['likeDancing', 'lovelyDay', 'feelGreat'],
  grumpy: ['hmph', 'noFun', 'leaveMe'],
  feelBad: ['dizzy', 'sleepy', 'bored'],
  basic: ['yes', 'no', 'hello', 'bye', 'okay', 'thankYou', 'uhOh'],
  /** Lines only the model blocks use. */
  inner: [
    'systemCheck',
    'goNowhere',
    'whoaSway',
    'showId',
    'idOk',
    'idBad',
    'three',
    'two',
    'one',
    'go',
    'neverMind',
    'bestDay',
  ],
} as const

const ALL_LINES = Object.values(LINES).flat()
type Line = (typeof ALL_LINES)[number]

// --- helpers ---------------------------------------------------------------------

let bid = 0
/** A body or premade block with a stable id. */
const b = (type: string, params: Block['params'] = {}): Block => ({
  id: `rb${++bid}`,
  type,
  params,
})

const composite = (type: string, iconId: string, body: Block[]): CompositeDef => ({
  type,
  iconId,
  category: 'model',
  body,
})

const powerParam: ParamDef = {
  name: 'speed',
  kind: 'power',
  default: HEAD_SPEED,
  min: 1,
  max: 100,
  step: 1,
}
const stepsParam: ParamDef = {
  name: 'steps',
  kind: 'position',
  axis: 'horizontal',
  measures: 'far',
  default: 1,
  min: 0.1,
  max: 10,
  step: 0.1,
}
const angleParam = (def: number, min = 1, max = 360): ParamDef => ({
  name: 'degrees',
  kind: 'degrees',
  default: def,
  min,
  max,
  step: 1,
})

const phraseParam = (lines: readonly string[]): ParamDef => ({
  name: 'phrase',
  kind: 'phrase',
  default: lines[0] ?? '',
  options: lines,
})
/** A block that runs its own moves. */
const own = (
  type: string,
  iconId: string,
  params: readonly ParamDef[],
  run: (ctx: RunContext, num: (name: string) => number) => Promise<void>,
  more: Partial<BlockDef> = {},
): BlockDef => ({
  type,
  category: 'model',
  iconId,
  params,
  isTrigger: false,
  run: (ctx, p) => run(ctx, (name) => Number(p[name] ?? 0)),
  ...more,
})

/** A whole random number from lo to hi. */
const pick = (ctx: RunContext, lo: number, hi: number) =>
  lo + Math.floor(ctx.random() * (hi - lo + 1))

// --- tracks ----------------------------------------------------------------------------

/** What the strips on one hub share. */
interface Shared {
  /** Blocks that move the tracks right now; a race lets them go first. */
  moves: number
  /** The side the swing dance goes to next. */
  side: 1 | -1
}
const sharedOf = new WeakMap<object, Shared>()
function shared(ctx: RunContext): Shared {
  let s = sharedOf.get(ctx.hub)
  if (!s) sharedOf.set(ctx.hub, (s = { moves: 0, side: 1 }))
  return s
}

/** Runs a move of the tracks that a race in another strip waits for. */
async function ownTracks(ctx: RunContext, move: () => Promise<void>) {
  const s = shared(ctx)
  s.moves++
  try {
    await move()
  } finally {
    s.moves--
  }
}

const SPIN: SpinSpec = { motorDegPerDeg: TURN_DEG_PER_DEG, swapped: false }

/** Turns on the spot; a positive angle is to the right. */
const turn = (ctx: RunContext, angle: number, speed: number) =>
  ownTracks(ctx, () =>
    spinBy(ctx, SPIN, angle < 0 ? -1 : 1, Math.abs(angle), speed, DRIVE_DIRECTION),
  )

const straight = (ctx: RunContext, degrees: number, speed: number) => {
  const leg = { speed: speed * DRIVE_DIRECTION, degrees }
  return tankDegrees(ctx, leg, leg)
}
const steps = (ctx: RunContext, n: number, back = false) =>
  ownTracks(ctx, () =>
    back
      ? straight(ctx, n * BACK_DEG_PER_STEP, -BACK_SPEED)
      : straight(ctx, n * DEG_PER_STEP, DRIVE_SPEED),
  )

const arc = (ctx: RunContext, angle: number, right: boolean) => {
  const leg = (l: typeof ARC_OUTER) => ({
    speed: l.speed * DRIVE_DIRECTION,
    degrees: l.deg * angle,
  })
  const [left, other] = right ? [ARC_OUTER, ARC_INNER] : [ARC_INNER, ARC_OUTER]
  return ownTracks(ctx, () => tankDegrees(ctx, leg(left), leg(other)))
}

/** Lets the tracks run at these speeds. */
async function runTracks(ctx: RunContext, left: number, right: number) {
  if (ctx.motorPort('AB') === null) return
  ctx.check()
  await ctx.command(
    ctx.hub.drive(Math.round(left * DRIVE_DIRECTION), Math.round(right * DRIVE_DIRECTION)),
    START_TIMEOUT_MS,
  )
}
async function brakeTracks(ctx: RunContext) {
  const ab = ctx.motorPort('AB')
  if (ab === null) return
  ctx.check()
  await ctx.command(ctx.hub.brake(ab), QUICK_TIMEOUT_MS)
}
async function tracksForTime(ctx: RunContext, left: number, right: number, seconds: number) {
  const end = Date.now() + seconds * 1000
  await runTracks(ctx, left, right)
  await ctx.sleep(end - Date.now())
  await brakeTracks(ctx)
}

// --- head ------------------------------------------------------------------------------

/** Turns the head to a look (100 left .. -100 right) and brakes it there. */
const lookAt = (ctx: RunContext, look: number, speed: number) =>
  moveToPosition(ctx, HEAD, headDeg(look), speed)

/** Starts a look without a brake at its end, so that the next look can take over at any time. */
async function startLook(ctx: RunContext, look: number, speed: number) {
  const port = ctx.motorPort(HEAD.letter)
  if (port === null) return ctx.sleep(POLL_MS)
  const dev = ctx.hub.ports.value.get(port)
  const from = dev?.kind === 'motor' ? dev.position : 0
  const target = motorZero(HEAD.letter) + headDeg(look) * HEAD.dir
  ctx.check()
  await ctx.command(ctx.hub.goTo(port, target, speed), modelMoveTimeoutMs(target - from, speed))
}

/** Head moves that run beside something else and stop when it ends. */
interface HeadMoves {
  to(look: number, speed: number): Promise<void>
  wait(ms: number): Promise<void>
  /** A random look to each side and back to the middle, with a pause now and then. */
  shake(): Promise<void>
}
class WorkOver extends Error {}

/** Waits for `work` and moves the head meanwhile. When the work ends, the head stops too. */
async function headDuring<R>(
  ctx: RunContext,
  work: Promise<R>,
  script: (head: HeadMoves) => Promise<void>,
): Promise<R> {
  let over = false
  const end = work.then(() => {
    over = true
  })
  end.catch(() => undefined)
  const step = async (start: () => Promise<void>) => {
    await Promise.race([start(), end])
    if (over) throw new WorkOver()
  }
  const to = (look: number, speed: number) => step(() => startLook(ctx, look, speed))
  const wait = (ms: number) => step(() => ctx.sleep(ms))
  const shake = async () => {
    const pause = () => wait((pick(ctx, 30, 70) / 120) * 1000)
    await to(pick(ctx, -90, 20), pick(ctx, 20, 60))
    if (pick(ctx, 0, 1) === 1) await pause()
    await to(pick(ctx, 20, 90), pick(ctx, 20, 60))
    if (pick(ctx, 0, 3) === 1) await pause()
    await to(0, pick(ctx, 20, 60))
  }
  const moves = script({ to, wait, shake }).catch((e: unknown) => {
    if (!(e instanceof WorkOver)) throw e
  })
  const [result] = await Promise.all([work, moves])
  await brakeMotor(ctx, HEAD)
  return result
}

const keepShaking = async (head: HeadMoves) => {
  for (;;) await head.shake()
}

const sayLine = (ctx: RunContext, id: Line) => ctx.say(t(`say.${id}`), true)
/** Says a line; the head moves along until it ends. */
const speak = (ctx: RunContext, id: Line) => headDuring(ctx, sayLine(ctx, id), keepShaking)

const headBlock = (type: string, iconId: string, look: number) =>
  own(type, iconId, [powerParam], (ctx, n) => lookAt(ctx, look, n('speed')))

const speech = (type: string, iconId: string, lines: readonly string[]): BlockDef => ({
  type,
  category: 'model',
  iconId,
  params: [phraseParam(lines)],
  isTrigger: false,
  run: (ctx, p) => speak(ctx, String(p.phrase) as Line),
})

/** A turn: the head looks where the robot goes, then a little back past the middle. */
const turnBlock = (type: string, iconId: string, side: 1 | -1) =>
  own(type, iconId, [angleParam(90)], async (ctx, n) => {
    const angle = n('degrees')
    await Promise.all([
      (async () => {
        await ctx.sleep(100)
        await turn(ctx, side * angle, TURN_SPEED)
      })(),
      (async () => {
        await lookAt(ctx, side < 0 ? 100 : -90, 30)
        await ctx.sleep((angle * 0.003 - 0.1) * 1000)
        await lookAt(ctx, side * 15, 30)
      })(),
    ])
  })

// --- start blocks and waits --------------------------------------------------------------

/** Starts a strip when someone shakes the robot's hand: the hub feels the tap. */
const onHandshake: BlockDef = {
  type: T.onHandshake,
  category: 'trigger',
  iconId: 'robot-handshake',
  params: [],
  isTrigger: true,
  trigger: { kind: 'tap' },
  run: async () => undefined,
}

/** Starts a strip when no motor has moved for INACTIVE_S. */
const onInactive: BlockDef = {
  type: T.onInactive,
  category: 'trigger',
  iconId: 'robot-inactive',
  params: [],
  isTrigger: true,
  trigger: { kind: 'idle', seconds: INACTIVE_S },
  run: async () => undefined,
}

const trackSpeeds = (s: SensorSnapshot) => [s.motorSpeed?.A ?? 0, s.motorSpeed?.B ?? 0] as const

/**
 * A fresh dizziness meter: fed the sensor readings, it is true for DIZZY_HOLD_S once the robot
 * has spun long enough (the tracks turning opposite ways), counted as in DIZZY_UP_S.
 */
export const dizzyMeter = (now: () => number = Date.now) =>
  trackMeter((a, b) => a * b < 0, [DIZZY_UP_S, DIZZY_DOWN_S, DIZZY_LIMIT, DIZZY_HOLD_S], now)

/** A fresh tiredness meter: true for TIRED_HOLD_S once the robot has driven long enough. */
export const tiredMeter = (now: () => number = Date.now) =>
  trackMeter(
    (a, b) => Math.abs((a + b) / 2) > TIRED_SPEED,
    [TIRED_UP_S, TIRED_DOWN_S, TIRED_LIMIT, TIRED_HOLD_S],
    now,
  )

/**
 * A counter fed by the tracks' speeds: it goes up by one every `upS` while `busy` holds and down
 * by one every `downS` otherwise; above `limit` it is true for `holdS` and starts again. Readings
 * only come when something changes, so after a busy one the robot may have stood still since.
 */
function trackMeter(
  busy: (a: number, b: number) => boolean,
  [upS, downS, limit, holdS]: [number, number, number, number],
  now: () => number,
): (s: SensorSnapshot) => boolean {
  let level = 0
  let last = now()
  let wasBusy = false
  let until = 0
  return (s) => {
    const at = now()
    const up = wasBusy ? Math.min(at - last, READING_HOLD_MS) : 0
    level += up / (upS * 1000)
    level = Math.max(0, level - (at - last - up) / (downS * 1000))
    last = at
    wasBusy = busy(...trackSpeeds(s))
    if (level > limit) {
      until = at + holdS * 1000
      level = 0
    }
    return at < until
  }
}

/** Starts a strip when the robot has driven about so much that it feels tired. */
const onTired: BlockDef = {
  type: T.onTired,
  category: 'trigger',
  iconId: 'robot-tired',
  params: [],
  isTrigger: true,
  trigger: { kind: 'sensor', test: () => false, makeTest: () => tiredMeter() },
  run: async () => undefined,
}

/** Starts a strip when the robot has spun round so much that it feels dizzy. */
const onTipped: BlockDef = {
  type: T.onTipped,
  category: 'trigger',
  iconId: 'robot-dizzy',
  params: [],
  isTrigger: true,
  trigger: { kind: 'sensor', test: () => false, makeTest: () => dizzyMeter() },
  run: async () => undefined,
}

/** Waits for a handshake: a new tap on the hub after the block started. */
const waitHandshake = own(
  T.waitHandshake,
  'robot-wait-handshake',
  [],
  async (ctx) => {
    // The first count may still be on its way after the tilt sensor switched modes.
    let start = ctx.sensor().taps ?? null
    while (start === null) {
      await ctx.sleep(POLL_MS)
      start = ctx.sensor().taps ?? null
    }
    while ((ctx.sensor().taps ?? start) <= start) await ctx.sleep(POLL_MS)
  },
  { usesTap: true },
)

// --- little shows ----------------------------------------------------------------------

/** Finds the head's place again (against its left stop), then wakes up step by step. */
const wakeUp = own(T.wakeUp, 'robot-wake', [], async (ctx) => {
  await moveForTime(ctx, HEAD, 0.8, -50)
  await ctx.sleep(50)
  const at = ctx.sensor().motorDeg?.[HEAD.letter]
  if (at !== undefined) setMotorZero(HEAD.letter, at - HEAD_STOP_DEG * HEAD.dir)
  await lookAt(ctx, 0, 60)
  await headDuring(ctx, ctx.playSound('power-up', true), async (head) => {
    await head.to(-50, 50)
    await head.wait(100)
    await head.to(50, 50)
  })
  await headDuring(ctx, sayLine(ctx, 'systemCheck'), async (head) => {
    await head.to(80, 60)
    await head.to(-35, 65)
    await head.wait(100)
    for (const look of [30, -40, 30]) await head.to(look, 65)
    for (const look of [-50, 60, -20]) await head.to(look, 30)
  })
  await ctx.sleep(500)
  await headDuring(ctx, sayLine(ctx, 'hiFriend'), async (head) => {
    await head.to(60, 100)
    await head.wait(100)
    await head.to(-60, 50)
    await head.to(40, 60)
    await head.to(-30, 40)
    await head.to(20, 30)
    await head.wait(200)
    await keepShaking(head)
  })
})

/** Before the tracks are on: the motors run, but the robot stays where it is. */
const tryDrive = own(T.tryDrive, 'robot-try-drive', [], async (ctx) => {
  const drive = async () => {
    await sayLine(ctx, 'hereIGo')
    await tracksForTime(ctx, 100, 100, 2)
  }
  await headDuring(ctx, drive(), async (head) => {
    await head.to(-60, 80)
    await head.to(80, 50)
    await head.to(-35, 30)
    await head.to(50, 30)
    await head.to(0, 30)
  })
  await headDuring(ctx, sayLine(ctx, 'uhOh'), (head) => head.to(100, 40))
  await ctx.sleep(600)
  await headDuring(ctx, sayLine(ctx, 'goNowhere'), async (head) => {
    for (let i = 0; i < 2; i++) {
      await head.to(-60, 80)
      await head.to(60, 50)
    }
    await head.to(-35, 30)
    await head.wait(500)
    for (let i = 0; i < 3; i++) {
      await head.to(66, 56)
      await head.to(-55, 42)
    }
    await head.to(55, 20)
    await head.wait(300)
    await head.to(-69, 62)
    await head.to(12, 55)
    await head.wait(200)
    await keepShaking(head)
  })
})

/** A full spin, and then the head needs a while to come to rest. */
const spinSway = own(T.spinSway, 'robot-spin-sway', [], async (ctx) => {
  await spinBy(ctx, { ...SPIN, motorDegPerDeg: 2.7 }, 1, 360, SPIN_SPEED, DRIVE_DIRECTION)
  await ctx.sleep(200)
  await headDuring(ctx, sayLine(ctx, 'whoaSway'), async (head) => {
    for (const look of [-70, 40, -20, 30]) await head.to(look, 75)
    await head.to(-30, 50)
  })
  await ctx.sleep(400)
  await headDuring(ctx, sayLine(ctx, 'uhOh'), (head) => head.to(80, 20))
  await ctx.sleep(700)
  await headDuring(ctx, sayLine(ctx, 'moreMore'), async (head) => {
    await head.to(-20, 75)
    await head.to(20, 75)
    await head.to(-20, 60)
    await head.to(70, 25)
    await head.to(-15, 30)
    await head.wait(200)
    await keepShaking(head)
  })
})

const dance1 = own(T.dance1, 'robot-dance-wiggle', [], (ctx) =>
  ownTracks(ctx, async () => {
    await headDuring(ctx, tracksForTime(ctx, 100, -100, 0.15), (head) => head.to(-50, 100))
    await Promise.all([tracksForTime(ctx, -100, 100, 0.15), lookAt(ctx, 50, 100)])
  }),
)

/** Swings to one side, and the next time to the other. */
const dance2 = own(T.dance2, 'robot-dance-shuffle', [], async (ctx) => {
  const s = shared(ctx)
  const side = s.side
  s.side = side > 0 ? -1 : 1
  await Promise.all([
    ownTracks(ctx, () => tracksForTime(ctx, side * 40, -side * 40, 0.4)),
    lookAt(ctx, side * 70 + 20, 25),
  ])
})

/** Spins to the right, faster and faster, until a surprise moment. */
const turnRandom = own(T.turnRandom, 'robot-turn-random', [], (ctx) =>
  ownTracks(ctx, async () => {
    const start = Date.now()
    const end = start + pick(ctx, ...RANDOM_TURN_TENTHS) * 100
    let tickAt = start
    for (let i = 0; Date.now() < end; i++) {
      const speed = Math.min(100, RANDOM_TURN_SPEED + i)
      await runTracks(ctx, speed, -speed)
      if (Date.now() >= tickAt) {
        await ctx.playSound('beep', false)
        tickAt += 15000 / speed
      }
      await ctx.sleep(Math.min(end, start + (i + 1) * RANDOM_TURN_STEP_MS) - Date.now())
    }
    await brakeTracks(ctx)
  }),
)

const headShake = own(T.headShake, 'robot-head-shake', [], async (ctx) => {
  const look = (lo: number, hi: number) => lookAt(ctx, pick(ctx, lo, hi), pick(ctx, 20, 60))
  const pause = () => ctx.sleep((pick(ctx, 30, 70) / 120) * 1000)
  await look(-90, 20)
  if (pick(ctx, 0, 1) === 1) await pause()
  await look(20, 90)
  if (pick(ctx, 0, 3) === 1) await pause()
  await look(0, 0)
})

async function lights(ctx: RunContext, colours: readonly ColorId[], ms: number) {
  for (const c of colours) {
    const end = Date.now() + ms
    ctx.check()
    await ctx.command(ctx.hub.setLed(c), QUICK_TIMEOUT_MS)
    await ctx.sleep(end - Date.now())
  }
}
const DISCO = [Color.Red, Color.Yellow, Color.Orange, Color.Cyan, Color.Pink, Color.Blue]
const disco = own(T.disco, 'robot-disco', [], (ctx) =>
  lights(ctx, [...DISCO, ...DISCO, ...DISCO], 100),
)
const siren = own(T.siren, 'robot-siren', [], async (ctx) => {
  await Promise.all([ctx.playSound('beep', true), lights(ctx, [Color.Red, Color.Blue], 170)])
})

/** Asks for a card in front of the sensor, asks once more, and in the end drives after you. */
const idCheck = own(
  T.idCheck,
  'robot-id-check',
  [],
  async (ctx) => {
    const start = Date.now()
    const card = async () => {
      await ctx.sleep(200)
      while (Date.now() - start < ID_GIVE_UP_MS + 200) {
        if ((nearSteps(ctx.sensor()) ?? Infinity) < ID_STEPS) return true
        await ctx.sleep(POLL_MS)
      }
      return false
    }
    const shown = await headDuring(ctx, card(), async (head) => {
      for (let asked = 0; asked < 2; asked++) {
        if (asked) await head.wait(start + ID_ASK_AGAIN_MS + 200 - Date.now())
        await ctx.say(t('say.showId'), false)
        for (let i = 0; i < 2; i++) {
          await head.to(-30, 71)
          await head.to(40, 66)
        }
        await head.to(-34, 34)
        await head.to(80, 20)
        await head.wait(100)
        await head.to(-11, 23)
      }
    })
    if (shown) {
      const nod = async () => {
        await lookAt(ctx, 80, 80)
        await lookAt(ctx, 0, 50)
      }
      await Promise.all([sayLine(ctx, 'idOk'), nod()])
      return
    }
    await Promise.all([
      straight(ctx, 100, 100),
      headDuring(ctx, sayLine(ctx, 'idBad'), async (head) => {
        await head.to(30, 100)
        await head.to(-70, 100)
        await head.wait(300)
        await head.to(45, 60)
        await head.wait(200)
        await head.to(-74, 30)
        await head.to(24, 30)
        await head.to(-74, 64)
        await head.to(-18, 78)
        await head.to(8, 33)
      }),
    ])
  },
  { sensorMode: 'distance' },
)

/**
 * A race on the screen: a steering slider and a pedal. Hold the pedal to go faster and faster.
 * It goes on until the program or another strip stops it, and waits while another strip's block
 * moves the tracks (so a turbo works during a race).
 */
const race = own(T.race, 'robot-race', [], async (ctx) => {
  ctx.showControl({ kind: 'race', steer: 50, gas: false })
  const start = Date.now()
  let ticks = 0
  let power = 0
  let hot = 0
  let coolUntil = 0
  let sent = '' // not '0,0': the run before this one may have left the tracks turning
  try {
    for (;;) {
      const now = Date.now()
      const c = ctx.control()
      const on = c?.kind === 'race' ? c : null
      const gas = !!on?.gas && now >= coolUntil
      for (; ticks * RACE_TICK_MS <= now - start; ticks++) {
        if (power <= RACE_LOWEST) power = gas ? RACE_FIRST : 0
        else power = gas ? power + 1 : Math.floor(power / RACE_SLOW_DOWN)
        if (power <= RACE_LOWEST) power = 0
        hot = power > RACE_HOT ? hot + 1 : 0
      }
      if (hot > RACE_HOT_TICKS) {
        hot = 0
        coolUntil = now + RACE_COOL_MS
        await ctx.playSound('oops', false)
      }
      if (shared(ctx).moves > 0) sent = ''
      else {
        const speed = Math.min(100, power)
        const steer = raceSteering(on?.steer ?? 50)
        const inner = Math.round(speed * (1 - Math.abs(steer) / 50))
        const [left, right] = steer < 0 ? [inner, speed] : [speed, inner]
        if (`${left},${right}` !== sent) await runTracks(ctx, left, right)
        sent = `${left},${right}`
      }
      await ctx.sleep(RACE_TICK_MS)
    }
  } finally {
    ctx.hideControl()
  }
})

/** Three beeps and a bell, then a clock on the screen runs down; it beeps in the last 3 s. */
const countdown = own(
  T.countdown,
  'robot-countdown',
  [{ name: 'seconds', kind: 'seconds', default: 10, min: 0, max: 999, step: 1 }],
  async (ctx, n) => {
    const from = n('seconds')
    ctx.setCounter({ value: from, from })
    try {
      for (let i = 0; i < 3; i++) {
        await ctx.playSound('beep', false)
        await ctx.sleep(1000) // our own pace
      }
      await ctx.playSound('bell', false)
      const end = Date.now() + from * 1000
      let shown = from
      let beepAt = 0
      for (let left = from; left > 0; left = (end - Date.now()) / 1000) {
        if (Math.ceil(left) !== shown) {
          shown = Math.ceil(left)
          ctx.setCounter({ value: shown, from })
        }
        if (left < 3.1 && left > 0.3 && Date.now() >= beepAt) {
          await ctx.playSound('beep', false)
          beepAt = Date.now() + 500 // our own pace
        }
        await ctx.sleep(Math.min(POLL_MS, left * 1000))
      }
      ctx.setCounter({ value: 0, from })
      await ctx.playSound('bell', true)
    } finally {
      ctx.setCounter(null)
    }
  },
)

const sad = own(T.sad, 'robot-sad', [], async (ctx) => {
  await Promise.all([
    (async () => {
      for (const angle of [15, -15, 15]) await turn(ctx, angle, SPIN_SPEED)
    })(),
    (async () => {
      await lookAt(ctx, 100, 50)
      await ctx.sleep(800)
      await lookAt(ctx, 0, 10)
    })(),
    sayLine(ctx, 'neverMind'),
  ])
})

const excited = own(T.excited, 'robot-excited', [], async (ctx) => {
  await Promise.all([
    speak(ctx, 'wooHoo'),
    (async () => {
      for (let i = 0; i < 2; i++) {
        await steps(ctx, 0.2, true)
        await steps(ctx, 0.2)
      }
      await turn(ctx, 360, SPIN_SPEED)
    })(),
  ])
  await speak(ctx, 'bestDay')
})

const blocks: BlockDef[] = [
  own(T.forward, 'robot-forward', [stepsParam], (ctx, n) => steps(ctx, n('steps'))),
  own(T.back, 'robot-back', [stepsParam], (ctx, n) => steps(ctx, n('steps'), true)),
  turnBlock(T.turnLeft, 'robot-turn-left', -1),
  turnBlock(T.turnRight, 'robot-turn-right', 1),
  own(T.turnAround, 'robot-turn-around', [angleParam(180, -3600, 3600)], (ctx, n) =>
    turn(ctx, -n('degrees'), TURN_AROUND_SPEED),
  ),
  own(T.spin, 'robot-spin', [angleParam(360, -3600, 3600)], (ctx, n) =>
    turn(ctx, n('degrees'), SPIN_SPEED),
  ),
  spinSway,
  tryDrive,
  wakeUp,
  headBlock(T.headLeft, 'robot-head-left', 100),
  headBlock(T.headRight, 'robot-head-right', -100),
  headBlock(T.headStraight, 'robot-head-straight', 0),
  speech(T.talk, 'robot-talk', LINES.talk),
  speech(T.cheer, 'robot-cheer', LINES.cheer),
  speech(T.ask, 'robot-ask', LINES.ask),
  speech(T.say, 'robot-say', ALL_LINES),
  speech(T.basic, 'robot-basic', LINES.basic),
  onTired,
  onInactive,
  onHandshake,
  onTipped,
  waitHandshake,
  waitLoudBlock(T.waitLoud, 'robot-wait-loud'),
  speech(T.policeAsk, 'robot-police-ask', LINES.policeAsk),
  speech(T.policeSay, 'robot-police-say', LINES.policeSay),
  siren,
  idCheck,
  turnRandom,
  dance1,
  dance2,
  headShake,
  disco,
  race,
  own(T.turbo, 'robot-turbo', [stepsParam], (ctx, n) =>
    ownTracks(ctx, () => straight(ctx, n('steps') * DEG_PER_STEP, TURBO_SPEED)),
  ),
  own(T.arcLeft, 'robot-arc-left', [angleParam(45)], (ctx, n) => arc(ctx, n('degrees'), false)),
  own(T.arcRight, 'robot-arc-right', [angleParam(45)], (ctx, n) => arc(ctx, n('degrees'), true)),
  countdown,
  speech(T.happy, 'robot-happy', LINES.happy),
  speech(T.grumpy, 'robot-grumpy', LINES.grumpy),
  speech(T.feelBad, 'robot-meh', LINES.feelBad),
  sad,
  excited,
]

const sound = (id: string) => b('playSound', { sound: id, wait: 1 })
const composites: CompositeDef[] = [
  composite(T.music, 'robot-music', [sound('bell'), sound('beep'), sound('bell'), sound('robot')]),
  composite(T.crowd, 'robot-crowd', [sound('yay')]),
]

// --- activities ----------------------------------------------------------------------

/** A canvas with just the start block. */
const onlyStart = (): Program => ({
  version: PROGRAM_VERSION,
  strips: [{ id: 'rb-strip', x: 0, y: 0, blocks: [b('start')] }],
})
const emptyPremade = (): Program => ({ version: PROGRAM_VERSION, strips: [] })

/** The head runs into its left stop, then looks straight ahead. */
export const headCalibration: AutoCalibration = {
  titleKey: 'robot.cal.title',
  textKey: 'robot.cal.text',
  tapSensitivity: 2,
  auto: [
    {
      port: 'D',
      dir: HEAD_DIRECTION,
      speed: -50,
      seconds: 0.8,
      maxPower: 100,
      stopIs: HEAD_STOP_DEG,
      rest: { goTo: headDeg(0), speed: 60 },
    },
  ],
}

const drag = (textKey: TutorialStep['textKey'], block: string): TutorialStep => ({
  textKey,
  pictogram: { kind: 'drag', block },
  highlight: `palette:${block}`,
  advanceWhen: `blockPlaced:${block}`,
})
/** Drag a start block to an empty spot: the next blocks go to that strip. */
const newStrip = (textKey: TutorialStep['textKey']): TutorialStep => ({
  textKey,
  pictogram: { kind: 'drag', block: 'start' },
  highlight: 'palette:start',
  advanceWhen: 'stripAdded',
})
const play = (textKey: TutorialStep['textKey']): TutorialStep => ({
  textKey,
  pictogram: { kind: 'play' },
  highlight: 'play',
  advanceWhen: 'played',
})

const LOOKS = [T.headLeft, T.headRight, T.headStraight]
const MOVES = [T.forward, T.back, T.turnLeft, T.turnRight]

/** A card for an activity whose extra build is not in the PDFs: shown, never unlocked. */
const later = (
  id: string,
  theme: string,
  titleKey: MessageKey,
  goalKey: MessageKey,
  glyph: string,
): Milestone => ({
  id,
  theme,
  titleKey,
  glyph,
  comingLater: true,
  activity: { goalKey, tutorial: [] },
})

export const robot: ModelPack = {
  id: 'robot',
  nameKey: 'model.robot',
  setNumber: '17101',
  readiness: 'testing',
  manual: 'Vernie the Robot',
  book: 5,
  glyph: 'robot',
  requires: 'gettingStarted',
  portMap: {
    A: 'robot.port.A',
    B: 'robot.port.B',
    C: 'robot.port.C',
    D: 'robot.port.D',
  },
  composites,
  blocks,
  labels: {
    [T.forward]: 'block.robotForward',
    [T.back]: 'block.robotBack',
    [T.turnLeft]: 'block.robotTurnLeft',
    [T.turnRight]: 'block.robotTurnRight',
    [T.turnAround]: 'block.robotTurnAround',
    [T.spin]: 'block.robotSpin',
    [T.spinSway]: 'block.robotSpinSway',
    [T.tryDrive]: 'block.robotTryDrive',
    [T.wakeUp]: 'block.robotWakeUp',
    [T.headLeft]: 'block.robotHeadLeft',
    [T.headRight]: 'block.robotHeadRight',
    [T.headStraight]: 'block.robotHeadStraight',
    [T.talk]: 'block.robotTalk',
    [T.cheer]: 'block.robotCheer',
    [T.ask]: 'block.robotAsk',
    [T.say]: 'block.robotSay',
    [T.onHandshake]: 'block.robotOnHandshake',
    [T.waitHandshake]: 'block.robotWaitHandshake',
    [T.waitLoud]: 'block.robotWaitLoud',
    [T.policeAsk]: 'block.robotPoliceAsk',
    [T.policeSay]: 'block.robotPoliceSay',
    [T.siren]: 'block.robotSiren',
    [T.idCheck]: 'block.robotIdCheck',
    [T.turnRandom]: 'block.robotTurnRandom',
    [T.dance1]: 'block.robotDanceWiggle',
    [T.dance2]: 'block.robotDanceShuffle',
    [T.disco]: 'block.robotDisco',
    [T.music]: 'block.robotMusic',
    [T.race]: 'block.robotRace',
    [T.turbo]: 'block.robotTurbo',
    [T.arcLeft]: 'block.robotArcLeft',
    [T.arcRight]: 'block.robotArcRight',
    [T.countdown]: 'block.robotCountdown',
    [T.crowd]: 'block.robotCrowd',
    [T.happy]: 'block.robotHappy',
    [T.grumpy]: 'block.robotGrumpy',
    [T.headShake]: 'block.robotHeadShake',
    [T.onTipped]: 'block.robotOnTipped',
    [T.feelBad]: 'block.robotFeelBad',
    [T.onTired]: 'block.robotOnTired',
    [T.onInactive]: 'block.robotOnInactive',
    [T.basic]: 'block.robotBasic',
    [T.sad]: 'block.robotSad',
    [T.excited]: 'block.robotExcited',
  },
  themes: [
    { id: 'build', titleKey: 'robot.theme.build' },
    { id: 'action', titleKey: 'robot.theme.action' },
    { id: 'party', titleKey: 'robot.theme.party' },
    { id: 'sports', titleKey: 'robot.theme.sports' },
    { id: 'feelings', titleKey: 'robot.theme.feelings' },
    { id: 'stack', titleKey: 'robot.theme.stack' },
    { id: 'free', titleKey: 'robot.theme.free' },
  ],
  milestones: [
    {
      id: 'head',
      theme: 'build',
      titleKey: 'robot.head.title',
      glyph: 'robot-wake',
      build: {
        pdfPages: [34, 189],
        steps: [1, 156],
        checkpointPages: [190, 194],
        newPorts: ['C', 'D'],
        before: { pdfPages: [33, 33], textKey: 'robot.head.before' },
      },
      activity: {
        palette: withLimits(['start', ...LOOKS, T.talk, T.wakeUp, T.tryDrive], { start: 1 }),
        premade: onlyStart(),
        goalKey: 'robot.head.goal',
        winKey: 'robot.head.win',
        goal: { requires: [T.headRight, T.headLeft, T.talk], mustRun: [T.headLeft] },
        calibration: headCalibration,
        tutorial: [
          { textKey: 'robot.head.t1', pictogram: { kind: 'model' }, advanceWhen: 'tap' },
          drag('robot.head.t2', T.headRight),
          drag('robot.head.t3', T.headLeft),
          drag('robot.head.t4', T.talk),
          {
            textKey: 'robot.head.t5',
            pictogram: { kind: 'tapBlock', block: T.talk },
            highlight: `block:${T.talk}`,
            advanceWhen: `paramSet:${T.talk}`,
          },
          play('robot.head.t6'),
          {
            textKey: 'robot.head.t7',
            pictogram: { kind: 'order', blocks: [T.wakeUp, T.tryDrive] },
            advanceWhen: 'tap',
          },
        ],
      },
    },
    {
      id: 'tracks',
      theme: 'build',
      titleKey: 'robot.tracks.title',
      glyph: 'robot-forward',
      build: {
        pdfPages: [195, 311],
        steps: [1, 117],
        checkpointPages: [312, 316],
        newPorts: ['A', 'B'],
      },
      activity: {
        palette: withLimits(
          ['start', ...LOOKS, T.talk, ...MOVES, T.turnAround, T.spinSway, T.cheer],
          { start: 1 },
        ),
        premade: onlyStart(),
        goalKey: 'robot.tracks.goal',
        winKey: 'robot.tracks.win',
        goal: { requires: [T.forward], mustRun: [T.forward] },
        calibration: headCalibration,
        tutorial: [
          { textKey: 'robot.tracks.t1', pictogram: { kind: 'model' }, advanceWhen: 'tap' },
          drag('robot.tracks.t2', T.cheer),
          drag('robot.tracks.t3', T.forward),
          play('robot.tracks.t4'),
          {
            textKey: 'robot.tracks.t5',
            pictogram: {
              kind: 'order',
              blocks: [T.forward, T.turnRight, T.forward, T.turnLeft, T.forward],
            },
            advanceWhen: 'tap',
          },
        ],
      },
    },
    {
      id: 'arms',
      theme: 'build',
      titleKey: 'robot.arms.title',
      glyph: 'robot-handshake',
      build: { pdfPages: [317, 378], steps: [1, 62], checkpointPages: [379, 383] },
      activity: {
        palette: withLimits(
          [
            'start',
            T.onHandshake,
            ...LOOKS,
            ...MOVES,
            T.turnAround,
            T.spin,
            T.talk,
            T.cheer,
            T.ask,
            T.waitHandshake,
            T.waitLoud,
            'wait',
          ],
          { start: 1, [T.onHandshake]: 1 },
        ),
        premade: emptyPremade(),
        goalKey: 'robot.arms.goal',
        winKey: 'robot.arms.win',
        goal: { requires: [T.onHandshake, T.talk], mustRun: [T.talk] },
        calibration: headCalibration,
        tutorial: [
          drag('robot.arms.t1', T.onHandshake),
          {
            textKey: 'robot.arms.t2',
            pictogram: { kind: 'drag', block: T.talk },
            highlight: `palette:${T.talk}`,
            advanceWhen: `blockPlaced:${T.talk}`,
          },
          play('robot.arms.t3'),
          { textKey: 'robot.arms.t4', pictogram: { kind: 'hand' }, advanceWhen: 'tap' },
          {
            textKey: 'robot.arms.t5',
            pictogram: { kind: 'order', blocks: [T.ask, T.waitLoud, T.talk] },
            advanceWhen: 'tap',
          },
        ],
      },
    },
    later('shoot', 'action', 'robot.shoot.title', 'robot.later.goal', 'robot-target'),
    later('western', 'action', 'robot.western.title', 'robot.later.goal', 'robot-hat'),
    {
      id: 'patrol',
      theme: 'action',
      titleKey: 'robot.patrol.title',
      glyph: 'robot-siren',
      unlockAfter: 'arms',
      activity: {
        palette: [
          'start',
          'onDistance',
          'onLoud',
          ...MOVES,
          T.turnAround,
          T.spin,
          T.turnRandom,
          T.policeAsk,
          T.policeSay,
          T.talk,
          T.siren,
          T.idCheck,
          T.waitLoud,
          'wait',
          'forever',
          'stopOthers',
          'randomOrder',
        ],
        premade: emptyPremade(),
        goalKey: 'robot.patrol.goal',
        winKey: 'robot.patrol.win',
        goal: { requires: [T.siren, T.idCheck], mustRun: [T.siren] },
        calibration: headCalibration,
        tutorial: [
          newStrip('robot.patrol.t1'),
          drag('robot.patrol.t2', T.idCheck),
          newStrip('robot.patrol.t3'),
          {
            textKey: 'robot.patrol.t4',
            pictogram: { kind: 'drag', block: T.siren },
            highlight: 'lastStripEnd',
            advanceWhen: `blockPlaced:${T.siren}`,
          },
          play('robot.patrol.t5'),
          {
            textKey: 'robot.patrol.t6',
            pictogram: { kind: 'order', blocks: [T.policeAsk, T.waitLoud, T.policeSay] },
            advanceWhen: 'tap',
          },
        ],
      },
    },
    {
      id: 'dance',
      theme: 'party',
      titleKey: 'robot.dance.title',
      glyph: 'robot-dance-wiggle',
      unlockAfter: 'arms',
      activity: {
        palette: [
          'start',
          'onLoud',
          'forever',
          T.dance1,
          T.dance2,
          T.disco,
          T.music,
          ...MOVES,
          T.spin,
          ...LOOKS,
          'wait',
        ],
        premade: emptyPremade(),
        goalKey: 'robot.dance.goal',
        winKey: 'robot.dance.win',
        goal: { requires: ['onLoud', T.dance1], mustRun: [T.dance1] },
        calibration: headCalibration,
        tutorial: [
          drag('robot.dance.t1', 'onLoud'),
          {
            textKey: 'robot.dance.t2',
            pictogram: { kind: 'drag', block: T.dance1 },
            highlight: 'lastStripEnd',
            advanceWhen: `blockPlaced:${T.dance1}`,
          },
          play('robot.dance.t3'),
          {
            textKey: 'robot.dance.t4',
            pictogram: { kind: 'order', blocks: ['forever', T.disco] },
            advanceWhen: 'tap',
          },
        ],
      },
    },
    later('jokes', 'party', 'robot.jokes.title', 'robot.later.goal', 'robot-mic'),
    later('beatbox', 'party', 'robot.beatbox.title', 'robot.later.goal', 'robot-music'),
    {
      id: 'race',
      theme: 'sports',
      titleKey: 'robot.race.title',
      glyph: 'robot-race',
      unlockAfter: 'arms',
      activity: {
        palette: [
          'start',
          T.race,
          T.turbo,
          T.arcLeft,
          T.arcRight,
          T.countdown,
          T.crowd,
          T.cheer,
          ...MOVES,
          'stopOthers',
          'wait',
        ],
        premade: emptyPremade(),
        goalKey: 'robot.race.goal',
        winKey: 'robot.race.win',
        goal: { requires: [T.race, T.countdown, 'stopOthers'], mustRun: ['stopOthers'] },
        calibration: headCalibration,
        tutorial: [
          newStrip('robot.race.t1'),
          drag('robot.race.t2', T.race),
          newStrip('robot.race.t3'),
          {
            textKey: 'robot.race.t4',
            pictogram: { kind: 'drag', block: T.countdown },
            highlight: 'lastStripEnd',
            advanceWhen: `blockPlaced:${T.countdown}`,
          },
          {
            textKey: 'robot.race.t5',
            pictogram: { kind: 'drag', block: 'stopOthers' },
            highlight: 'lastStripEnd',
            advanceWhen: 'blockPlaced:stopOthers',
          },
          play('robot.race.t6'),
          {
            textKey: 'robot.race.t7',
            pictogram: { kind: 'order', blocks: [T.arcLeft, T.arcRight, T.turbo, T.crowd] },
            advanceWhen: 'tap',
          },
        ],
      },
    },
    later('golf', 'sports', 'robot.golf.title', 'robot.later.goal', 'robot-golf'),
    later('boxing', 'sports', 'robot.boxing.title', 'robot.later.goal', 'robot-glove'),
    {
      id: 'moods',
      theme: 'feelings',
      titleKey: 'robot.moods.title',
      glyph: 'robot-happy',
      unlockAfter: 'arms',
      activity: {
        palette: [
          'start',
          T.happy,
          T.grumpy,
          T.talk,
          T.basic,
          T.excited,
          ...MOVES,
          T.arcLeft,
          T.arcRight,
          T.turnAround,
          T.spin,
          ...LOOKS,
          T.headShake,
          'playSound',
          'playRecording',
          'end',
          'forever',
        ],
        premade: emptyPremade(),
        goalKey: 'robot.moods.goal',
        winKey: 'robot.moods.win',
        goal: { requires: [T.happy, T.arcLeft, T.arcRight], mustRun: [T.arcRight] },
        calibration: headCalibration,
        tutorial: [
          newStrip('robot.moods.t0'),
          drag('robot.moods.t1', T.happy),
          {
            textKey: 'robot.moods.t2',
            pictogram: { kind: 'tapBlock', block: T.happy },
            highlight: `block:${T.happy}`,
            advanceWhen: `paramSet:${T.happy}`,
          },
          drag('robot.moods.t3', T.arcLeft),
          drag('robot.moods.t4', T.arcRight),
          play('robot.moods.t5'),
          {
            textKey: 'robot.moods.t6',
            pictogram: { kind: 'block', block: T.grumpy },
            advanceWhen: 'tap',
          },
        ],
      },
    },
    {
      id: 'behaviours',
      theme: 'feelings',
      titleKey: 'robot.behaviours.title',
      glyph: 'robot-dizzy',
      unlockAfter: 'moods',
      activity: {
        palette: [
          'start',
          T.onTipped,
          T.onTired,
          T.onInactive,
          'onLoud',
          T.feelBad,
          T.sad,
          T.excited,
          T.happy,
          T.grumpy,
          T.talk,
          T.cheer,
          T.ask,
          T.basic,
          T.waitHandshake,
          ...MOVES,
          T.turnRandom,
          T.arcLeft,
          T.arcRight,
          T.spin,
          ...LOOKS,
          T.headShake,
          T.disco,
          T.dance2,
          T.music,
          'playSound',
          'playRecording',
          'wait',
          'repeat',
          'forever',
          'stopOthers',
          'onSignal',
          'sendSignal',
          'end',
        ],
        premade: emptyPremade(),
        goalKey: 'robot.behaviours.goal',
        winKey: 'robot.behaviours.win',
        goal: { requires: [T.onTipped, T.onInactive, T.feelBad], mustRun: [T.feelBad] },
        calibration: headCalibration,
        tutorial: [
          {
            textKey: 'robot.behaviours.t1',
            pictogram: { kind: 'block', block: T.feelBad },
            advanceWhen: 'tap',
          },
          drag('robot.behaviours.t2', T.onTipped),
          {
            textKey: 'robot.behaviours.t3',
            pictogram: { kind: 'drag', block: T.feelBad },
            highlight: 'lastStripEnd',
            advanceWhen: `blockPlaced:${T.feelBad}`,
          },
          drag('robot.behaviours.t4', T.onInactive),
          {
            textKey: 'robot.behaviours.t5',
            pictogram: { kind: 'drag', block: T.feelBad },
            highlight: 'lastStripEnd',
            advanceWhen: `blockPlaced:${T.feelBad}`,
          },
          {
            // Two of these blocks are on the canvas now, so nothing is highlighted.
            textKey: 'robot.behaviours.t6',
            pictogram: { kind: 'tapBlock', block: T.feelBad },
            advanceWhen: `paramSet:${T.feelBad}`,
          },
          play('robot.behaviours.t7'),
          {
            textKey: 'robot.behaviours.t8',
            pictogram: { kind: 'order', blocks: ['start', T.spin] },
            advanceWhen: 'tap',
          },
          {
            textKey: 'robot.behaviours.t9',
            pictogram: { kind: 'order', blocks: [T.onTired, T.sad] },
            advanceWhen: 'tap',
          },
        ],
      },
    },
    later('memory', 'feelings', 'robot.memory.title', 'robot.later.goal', 'robot-memory'),
    later('stackBuild', 'stack', 'robot.stackBuild.title', 'robot.later.goal', 'robot-tray'),
    later('stackTweak', 'stack', 'robot.stackTweak.title', 'robot.later.goal', 'robot-tray'),
    later('stackRemake', 'stack', 'robot.stackRemake.title', 'robot.later.goal', 'robot-tray'),
    {
      id: 'free',
      theme: 'free',
      titleKey: 'robot.free.title',
      glyph: 'free',
      freePlay: true,
      unlockAfter: 'arms',
      activity: {
        premade: onlyStart(),
        goalKey: 'robot.free.goal',
        calibration: headCalibration,
        tutorial: [],
      },
    },
  ],
}
