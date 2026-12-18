// The Rover model pack (set 17101, building instructions: the "M.T.R. 4" manual).
//
// Port map, read from the PDF's cable steps: A and B = the hub's own motors, one rear wheel each (A
// left, B right); C = colour & distance sensor at the front, looking forward; D = external motor
// that swings the lift arm (a 12-tooth gear on the motor drives a 20-tooth gear on the arm's axle,
// so the arm turns about 0.6× the motor).
//
// Arm positions are motor degrees above the floor, counted from the calibration, which drives the
// arm down into its stop.
import type { MoveHub } from '../../hub/moveHub'
import type { MessageKey } from '../../i18n'
import {
  nearSteps,
  START_TIMEOUT_MS,
  stepsParam,
  type BlockDef,
  type CompositeDef,
  type Counter,
  type ParamDef,
  type RunContext,
  type SensorSnapshot,
} from '../../program/blocks'
import { PROGRAM_VERSION, type Block, type Program } from '../../program/types'
import { withLimits } from '../palette'
import type { AutoCalibration, AutoMove, Milestone, ModelPack, TutorialStep } from '../types'
import { motorZero } from '../zero'
import { tankDegrees } from './drive'
import { brakeMotor, moveForTime, moveToPosition, type ModelMotor } from './move'
import { waitColorBlock } from './waits'

// --- values ----------------------------------------------------------------------

/** 1: forward is the motor's own positive direction. // not yet checked on a hub */
export const LEFT_DIRECTION = 1
/** 1: as on the left. // not yet checked on a hub */
export const RIGHT_DIRECTION = 1
/** 1: up is the motor's own positive direction. // not yet checked on a hub */
export const ARM_UP_DIRECTION = 1

export const LEFT_WHEEL: ModelMotor = { letter: 'A', dir: LEFT_DIRECTION }
export const RIGHT_WHEEL: ModelMotor = { letter: 'B', dir: RIGHT_DIRECTION }
export const ARM: ModelMotor = { letter: 'D', dir: ARM_UP_DIRECTION }

/** Wheel speed for moves forward and back, in %, and motor degrees for one step. */
export const DRIVE_SPEED = 50
export const BACK_SPEED = 40
export const DEG_PER_STEP = 760
export const BACK_DEG_PER_STEP = 640
export const TURBO_SPEED = 100

/** Motor degrees per degree the rover turns on the spot. */
export const TURN_DEG_PER_DEG = 4.81
/** Wheel speeds of a turn, a turn-around and a full spin, in %. */
export const TURN_SPEED = 40
export const TURN_AROUND_SPEED = 20
export const SPIN_SPEED = 100

/** Curves: speed of the outer wheel, steering, and motor degrees per degree of the curve. */
export const ARC_SPEED = 50
export const ARC_STEERING = 28
export const ARC_DEG_PER_DEG = 13.3

/** Arm heights in motor degrees above the floor. */
export const ARM_UP_DEG = 120
export const ARM_FAST_DEG = 255
export const ARM_TOP_DEG = 285
/** Where the hammer waits, ready for the next bonk. */
export const ARM_READY_DEG = 174
/** Speeds of lift up and lift down, in %. */
export const ARM_UP_SPEED = 50
export const ARM_DOWN_SPEED = 30
/** A bonk: full speed down for this long. */
export const BONK_S = 0.4

/** "At the wall" and "something is close" are nearer than this many sensor steps. */
export const WALL_STEPS = 6
export const WALL_SPEED = 50
export const CLOSE_STEPS = 5
/** The trophy has to come closer than other things. */
export const TROPHY_STEPS = 3

/** Aiming: wheel speed in %, and motor degrees of the first sweep and of all later ones. */
export const AIM_SPEED = 7
export const AIM_FIRST_DEG = 100
export const AIM_SWEEP_DEG = 190

/**
 * Sneaking up: wheel speed in %, and how near a figure must be to lie on the fork. It
 * drives straight ahead until the button is pressed, and also stops by itself.
 */
export const CREEP_SPEED = 10
export const CREEP_STOP_STEPS = 2

/** Race: the speed grows by 1 % per tick from its start, and is divided by this without gas. */
export const RACE_TICK_MS = 50
export const RACE_START_SPEED = 10
export const RACE_SLOWDOWN = 1.2
/** Race: slower than this is standing still. */
const RACE_MIN_SPEED = 7
/** Race: steering per slider step away from the middle. */
export const RACE_STEERING = 0.8
/** Race: too long at top speed, and the pedal does nothing for a while. */
const RACE_HOT_SPEED = 110
const RACE_HOT_MS = 1600
export const RACE_COOL_MS = 2000

/** Fuel timer: seconds in the tank, and the seconds left when it starts to beep. */
export const FUEL_S = 10
const FUEL_LOW_S = 3.1
const FUEL_QUIET_S = 0.3
/** Fuel timer: beeps before it starts, and the time each takes. // the time is our own */
export const FUEL_READY_BEEPS = 3
export const FUEL_READY_BEEP_MS = 1000

/** How often blocks read the sensor and the screen controls, in ms. */
const POLL_MS = 50

// --- block types -------------------------------------------------------------------

export const T = {
  liftUp: 'roverLiftUp',
  liftDown: 'roverLiftDown',
  liftFast: 'roverLiftFast',
  workout: 'roverWorkout',
  proud: 'roverProud',
  onNear: 'roverOnNear',
  onDistance: 'roverOnDistance',
  forward: 'roverForward',
  back: 'roverBack',
  turnLeft: 'roverTurnLeft',
  turnRight: 'roverTurnRight',
  scoop: 'roverScoop',
  dance: 'roverDance',
  waitNear: 'roverWaitNear',
  waitColor: 'roverWaitColor',
  creep: 'roverCreep',
  toWall: 'roverToWall',
  aim: 'roverAim',
  // later themes
  bonk: 'roverBonk',
  bonkBonk: 'roverBonkBonk',
  whirl: 'roverWhirl',
  victorySpin: 'roverVictorySpin',
  snooze: 'roverSnooze',
  crowd: 'roverCrowd',
  turnAround: 'roverTurnAround',
  spin: 'roverSpin',
  race: 'roverRace',
  turbo: 'roverTurbo',
  arcLeft: 'roverArcLeft',
  arcRight: 'roverArcRight',
  /** The fuel timer (the id is from when it was a plain countdown). */
  countdown: 'roverCountdown',
  pitStop: 'roverPitStop',
  music: 'roverMusic',
  honk: 'roverHonk',
} as const

// --- helpers ---------------------------------------------------------------------

let bid = 0
/** A body or premade block with a stable id. */
const b = (type: string, params: Block['params'] = {}, children?: Block[]): Block => ({
  id: `vb${++bid}`,
  type,
  params,
  ...(children ? { children } : {}),
})

/** A model block that runs its own moves. */
const own = (
  type: string,
  iconId: string,
  params: readonly ParamDef[],
  run: (ctx: RunContext, num: (name: string) => number) => Promise<unknown>,
  more: Partial<BlockDef> = {},
): BlockDef => ({
  type,
  category: 'model',
  iconId,
  params,
  isTrigger: false,
  run: async (ctx, p) => {
    await run(ctx, (name) => Number(p[name] ?? 0))
  },
  ...more,
})

/** A block that only plays sounds. */
const sounds = (type: string, iconId: string, ...ids: string[]): CompositeDef => ({
  type,
  iconId,
  category: 'model',
  params: [],
  body: ids.map((id) => b('playSound', { sound: id, wait: 1 })),
})

/** How far to drive. */
const distanceParam: ParamDef = {
  name: 'steps',
  kind: 'position',
  axis: 'horizontal',
  measures: 'far',
  default: 1,
  min: 0.1,
  max: 10,
  step: 0.1,
}
const angleParam = (def: number, min = 1): ParamDef => ({
  name: 'degrees',
  kind: 'degrees',
  default: def,
  min,
  max: 360,
  step: 1,
})

const nearer = (s: SensorSnapshot, steps: number) => (nearSteps(s) ?? Infinity) < steps

// --- wheels ------------------------------------------------------------------------

/** How many move blocks drive the wheels right now: a race leaves them alone meanwhile. */
const moving = new WeakMap<MoveHub, number>()
const wheelsBusy = (ctx: RunContext) => (moving.get(ctx.hub) ?? 0) > 0

async function withWheels(ctx: RunContext, move: () => Promise<unknown>): Promise<void> {
  moving.set(ctx.hub, (moving.get(ctx.hub) ?? 0) + 1)
  try {
    await move()
  } finally {
    moving.set(ctx.hub, (moving.get(ctx.hub) ?? 1) - 1)
  }
}

/**
 * The left and right wheel's share of the speed. Steering 0 is straight ahead, 50 stops the
 * inner wheel, 100 turns right on the spot and -100 left.
 */
export function wheelShares(steering: number): { left: number; right: number } {
  const inner = 1 - Math.abs(steering) / 50
  return steering < 0 ? { left: inner, right: 1 } : { left: 1, right: inner }
}

/**
 * Drives by motor degrees, then brakes. In a curve the degrees are the mean of both wheels.
 * // the mean is inferred (it fits the turns on the spot); tune curves on hub
 */
const steerDegrees = (ctx: RunContext, speed: number, steering: number, degrees: number) =>
  withWheels(ctx, () => {
    const { left, right } = wheelShares(steering)
    const outer = degrees / ((Math.abs(left) + Math.abs(right)) / 2)
    const leg = (share: number, dir: number) => ({
      speed: Math.round(speed * share) * dir,
      degrees: Math.abs(share) * outer,
    })
    return tankDegrees(ctx, leg(left, LEFT_DIRECTION), leg(right, RIGHT_DIRECTION))
  })

/** Turns on the spot: to the right, or to the left for a negative angle. */
const turn = (ctx: RunContext, angle: number, speed: number) =>
  steerDegrees(ctx, speed, angle < 0 ? -100 : 100, Math.abs(angle) * TURN_DEG_PER_DEG)

/** Starts the wheels and lets them run. */
async function startWheels(ctx: RunContext, left: number, right: number): Promise<void> {
  if (ctx.motorPort('AB') === null) return
  ctx.check()
  await ctx.command(ctx.hub.drive(left * LEFT_DIRECTION, right * RIGHT_DIRECTION), START_TIMEOUT_MS)
}

const brakeWheels = (ctx: RunContext) =>
  Promise.all([brakeMotor(ctx, LEFT_WHEEL), brakeMotor(ctx, RIGHT_WHEEL)])

// --- arm ----------------------------------------------------------------------------

const armTo = (ctx: RunContext, position: number, speed: number) =>
  moveToPosition(ctx, ARM, position, speed)

/** Keeps the arm where it is against its own weight. */
async function holdArm(ctx: RunContext): Promise<void> {
  const port = ctx.motorPort(ARM.letter)
  if (port === null) return
  ctx.check()
  await ctx.command(ctx.hub.run(port, 0), START_TIMEOUT_MS)
}

/** Swings the arm down onto whatever is there. */
const hit = (ctx: RunContext) => moveForTime(ctx, ARM, BONK_S, -100)

/** The sound of a bonk, when the arm is on its way. */
async function thud(ctx: RunContext): Promise<void> {
  await ctx.sleep(100)
  await ctx.playSound('bump', false)
}

// --- lift and drive blocks ------------------------------------------------------------

const liftBlocks: BlockDef[] = [
  own(T.liftUp, 'rover-lift-up', [], (ctx) => armTo(ctx, ARM_UP_DEG, ARM_UP_SPEED)),
  own(T.liftDown, 'rover-lift-down', [], (ctx) => armTo(ctx, 0, ARM_DOWN_SPEED)),
  own(T.liftFast, 'rover-lift-fast', [], async (ctx) => {
    await armTo(ctx, ARM_FAST_DEG, 100)
    await ctx.sleep(600)
    await armTo(ctx, 0, 50)
  }),
  // A few small, slow lifts (it is so heavy!), then all the way up.
  own(T.workout, 'rover-workout', [], async (ctx) => {
    await armTo(ctx, 0, 25)
    for (let left = 2 + Math.floor(ctx.random() * 3); left > 0; left--) {
      await armTo(ctx, 30, 10)
      await ctx.sleep(500)
      await armTo(ctx, 0, 10)
      await ctx.sleep(400 + ctx.random() * 800)
    }
    await ctx.sleep(200)
    await armTo(ctx, ARM_UP_DEG, 25)
  }),
  own(T.proud, 'rover-proud', [], async (ctx) => {
    await ctx.playSound('yay', false)
    await armTo(ctx, 150, 50)
    for (let i = 0; i < 2; i++) {
      await armTo(ctx, 90, 62)
      await armTo(ctx, 135, 100)
    }
    await armTo(ctx, 0, 100)
  }),
  // Up and over the top; a small shake there lets the figure slide off the fork.
  own(T.scoop, 'rover-scoop', [], async (ctx) => {
    await ctx.sleep(200)
    await armTo(ctx, ARM_TOP_DEG, 30)
    await armTo(ctx, 255, 50)
    await armTo(ctx, 270, 50)
    await ctx.sleep(300)
    await armTo(ctx, 0, 50)
  }),
]

const driveBlocks: BlockDef[] = [
  own(T.forward, 'rover-forward', [distanceParam], (ctx, n) =>
    steerDegrees(ctx, DRIVE_SPEED, 0, n('steps') * DEG_PER_STEP),
  ),
  own(T.back, 'rover-back', [distanceParam], (ctx, n) =>
    steerDegrees(ctx, -BACK_SPEED, 0, n('steps') * BACK_DEG_PER_STEP),
  ),
  own(T.turbo, 'rover-turbo', [distanceParam], async (ctx, n) => {
    await ctx.playSound('zap', false)
    await steerDegrees(ctx, TURBO_SPEED, 0, n('steps') * DEG_PER_STEP)
  }),
  own(T.turnLeft, 'rover-turn-left', [angleParam(90)], (ctx, n) =>
    turn(ctx, -n('degrees'), TURN_SPEED),
  ),
  own(T.turnRight, 'rover-turn-right', [angleParam(90)], (ctx, n) =>
    turn(ctx, n('degrees'), TURN_SPEED),
  ),
  // A negative angle turns these two the other way.
  own(T.turnAround, 'rover-turn-around', [angleParam(180, -360)], (ctx, n) =>
    turn(ctx, -n('degrees'), TURN_AROUND_SPEED),
  ),
  own(T.spin, 'rover-spin', [angleParam(360, -360)], (ctx, n) =>
    turn(ctx, n('degrees'), SPIN_SPEED),
  ),
  own(T.arcLeft, 'rover-arc-left', [angleParam(45)], (ctx, n) =>
    steerDegrees(ctx, ARC_SPEED, -ARC_STEERING, n('degrees') * ARC_DEG_PER_DEG),
  ),
  own(T.arcRight, 'rover-arc-right', [angleParam(45)], (ctx, n) =>
    steerDegrees(ctx, ARC_SPEED, ARC_STEERING, n('degrees') * ARC_DEG_PER_DEG),
  ),
]

// --- action blocks ----------------------------------------------------------------------

const bonk = own(T.bonk, 'rover-bonk', [], (ctx) =>
  Promise.all([
    thud(ctx),
    (async () => {
      await hit(ctx)
      await armTo(ctx, ARM_READY_DEG, 50)
      await holdArm(ctx)
    })(),
  ]),
)

/** Four bonks; between them the rover whips round while the arm goes up again. */
const bonkBonk = own(T.bonkBonk, 'rover-bonk-bonk', [], async (ctx) => {
  const bonkDown = () => Promise.all([thud(ctx), hit(ctx)])
  await bonkDown()
  for (const { steering, degrees, up } of [
    { steering: -100, degrees: 200, up: 180 },
    { steering: 100, degrees: 350, up: 180 },
    { steering: -100, degrees: 150, up: 150 },
  ])
    await Promise.all([
      steerDegrees(ctx, 100, steering, degrees),
      (async () => {
        await armTo(ctx, up, 100)
        await bonkDown()
      })(),
    ])
  await armTo(ctx, ARM_READY_DEG, 40)
  await holdArm(ctx)
})

/** A full spin on the spot with the arm pumping up and down. */
const whirl = own(T.whirl, 'rover-whirl', [], (ctx) =>
  Promise.all([
    steerDegrees(ctx, 100, 100, 1800),
    (async () => {
      for (const last of [false, false, true])
        await Promise.all([
          thud(ctx),
          (async () => {
            await armTo(ctx, 45, 100)
            await armTo(ctx, last ? ARM_READY_DEG : 150, last ? 50 : 100)
          })(),
        ])
      await holdArm(ctx)
    })(),
  ]),
)

/** Once round to the left, and the arm nods at the start and again near the end. */
const victorySpin = own(T.victorySpin, 'rover-victory-spin', [], async (ctx) => {
  const nod = async () => {
    for (const position of [165, 135, 150]) await armTo(ctx, position, 50)
    await holdArm(ctx)
  }
  await ctx.playSound('yay', false)
  const t0 = Date.now()
  await Promise.all([
    (async () => {
      await ctx.sleep(200)
      await steerDegrees(ctx, 100, -100, 1725)
    })(),
    (async () => {
      await nod()
      await ctx.sleep(1500 - (Date.now() - t0))
      await nod()
    })(),
  ])
})

/** A hop back, a turn, then slowly back while the arm waves. */
const dance = own(T.dance, 'rover-dance', [], async (ctx) => {
  await ctx.playSound('bell', false)
  await withWheels(ctx, async () => {
    await Promise.all([
      armTo(ctx, 150, 100),
      (async () => {
        await steerDegrees(ctx, -100, 0, 80)
        await ctx.sleep(200)
        await steerDegrees(ctx, 50, -100, 420)
      })(),
    ])
    await Promise.all([
      steerDegrees(ctx, -20, 0, 650),
      (async () => {
        for (let i = 0; i < 2; i++) {
          await armTo(ctx, 165, 100)
          await ctx.sleep(80)
          await armTo(ctx, 210, 100)
          await ctx.sleep(100)
        }
        await armTo(ctx, 0, 100)
      })(),
    ])
  })
})

/** Breathes in and out, twice: the arm floats up and down and the rover rocks a little. */
const snooze = own(T.snooze, 'rover-snooze', [], async (ctx) => {
  // Each breath takes its time, whether or not the slow arm has arrived.
  const breath = async (position: number, speed: number) => {
    const port = ctx.motorPort(ARM.letter)
    await Promise.all([
      port !== null &&
        ctx.command(
          ctx.hub.goTo(port, Math.round(motorZero(ARM.letter) + position * ARM.dir), 5),
          1800,
        ),
      steerDegrees(ctx, speed, 0, 50),
      ctx.sleep(1800),
    ])
  }
  await ctx.playSound('power-down', false)
  for (let i = 0; i < 2; i++) {
    await breath(180, 10)
    await breath(210, -20)
  }
})

// --- sensor blocks ------------------------------------------------------------------------

/** Starts a strip when something comes nearer than the chosen number of sensor steps. */
const distanceTrigger = (type: string, iconId: string, def: number): BlockDef => ({
  type,
  category: 'trigger',
  iconId,
  params: [stepsParam(def, 1, 9)],
  isTrigger: true,
  trigger: {
    kind: 'sensor',
    sensorMode: 'distance',
    test: (s, p) => nearer(s, Number(p.steps ?? def)),
  },
  run: async () => undefined,
})

const waitNear = own(
  T.waitNear,
  'rover-wait-near',
  [stepsParam(CLOSE_STEPS, 1, 9)],
  async (ctx, n) => {
    while (!nearer(ctx.sensor(), n('steps'))) await ctx.sleep(POLL_MS)
  },
  { sensorMode: 'distance' },
)

/** Drives straight ahead until the sensor sees a wall. */
const toWall = own(
  T.toWall,
  'rover-to-wall',
  [],
  (ctx) =>
    withWheels(ctx, async () => {
      const atWall = () => nearer(ctx.sensor(), WALL_STEPS)
      if (!atWall()) await startWheels(ctx, WALL_SPEED, WALL_SPEED)
      while (!atWall()) await ctx.sleep(POLL_MS)
      await brakeWheels(ctx)
    }),
  { sensorMode: 'distance' },
)

// --- blocks with a control on the screen -----------------------------------------------------

const pressed = (ctx: RunContext) => {
  const c = ctx.control()
  return c?.kind === 'button' && c.presses > 0
}

/** Turns slowly left and right by itself until the button on the screen is pressed. */
const aim = own(T.aim, 'rover-aim', [], (ctx) =>
  withWheels(ctx, async () => {
    ctx.showControl({ kind: 'button', presses: 0 })
    let aimed = false
    const sweep = async () => {
      let steering = 100
      for (let degrees = AIM_FIRST_DEG; !aimed; degrees = AIM_SWEEP_DEG) {
        await steerDegrees(ctx, AIM_SPEED, steering, degrees)
        steering = -steering
        await ctx.yield()
      }
    }
    const button = async () => {
      while (!pressed(ctx)) await ctx.sleep(POLL_MS)
      aimed = true
      // Braking each wheel also ends the sweep's own commands.
      await brakeWheels(ctx)
    }
    try {
      await Promise.all([sweep(), button()])
    } finally {
      ctx.hideControl()
    }
  }),
)

/** Drives slowly until the button is pressed or something lies on the fork. */
const creep = own(
  T.creep,
  'rover-creep',
  [],
  async (ctx) => {
    ctx.showControl({ kind: 'button', presses: 0 })
    try {
      let rolling = false
      while (!pressed(ctx) && !nearer(ctx.sensor(), CREEP_STOP_STEPS)) {
        const free = !wheelsBusy(ctx)
        if (free && !rolling) await startWheels(ctx, CREEP_SPEED, CREEP_SPEED)
        rolling = free
        await ctx.sleep(POLL_MS)
      }
      await brakeWheels(ctx)
    } finally {
      ctx.hideControl()
    }
  },
  { sensorMode: 'distance' },
)

/**
 * Race: a slider steers and a pedal makes the rover faster while it is held. It goes on until
 * the program ends or another strip stops it. Other move blocks may take the wheels.
 */
const race = own(T.race, 'rover-race', [], async (ctx) => {
  ctx.showControl({ kind: 'race', steer: 50, gas: false })
  let speed = 0
  const engine = async () => {
    let hotSince: number | null = null
    let coldAt = 0
    for (; ; await ctx.sleep(RACE_TICK_MS)) {
      const c = ctx.control()
      if (c?.kind !== 'race') continue
      const now = Date.now()
      const cooling = now < coldAt
      // Let go of the pedal for the child: it has to be pressed again afterwards.
      if (cooling && c.gas) ctx.showControl({ ...c, gas: false })
      const gas = c.gas && !cooling
      if (speed <= RACE_MIN_SPEED) speed = gas ? RACE_START_SPEED : 0
      else speed = gas ? speed + 1 : Math.round(speed / RACE_SLOWDOWN)
      if (speed <= RACE_HOT_SPEED) hotSince = null
      else if (hotSince === null) hotSince = now
      else if (!cooling && now - hotSince >= RACE_HOT_MS) {
        coldAt = now + RACE_COOL_MS
        await ctx.playSound('oops', false)
      }
    }
  }
  const wheels = async () => {
    let sent = '' // not '0 0': the run before this one may have left the wheels turning
    for (; ; await ctx.sleep(RACE_TICK_MS)) {
      const c = ctx.control()
      if (c?.kind !== 'race') continue
      if (wheelsBusy(ctx)) {
        sent = ''
        continue
      }
      const share = wheelShares((c.steer - 50) * RACE_STEERING)
      const top = Math.min(speed, 100)
      const left = Math.round(top * share.left)
      const right = Math.round(top * share.right)
      if (`${left} ${right}` === sent) continue
      sent = `${left} ${right}`
      await startWheels(ctx, left, right)
    }
  }
  try {
    await Promise.all([engine(), wheels()])
  } finally {
    ctx.hideControl()
  }
})

/**
 * Fuel timer: after a few beeps the tank runs empty on the screen. It only counts: the block
 * after it says what happens then. A pit stop fills the tank again.
 */
const fuelTimer = own(
  T.countdown,
  'rover-fuel',
  [{ name: 'seconds', kind: 'seconds', default: FUEL_S, min: 0, max: 999, step: 0.5 }],
  async (ctx, n) => {
    const from = n('seconds')
    let left = from
    let shown: Counter | null = null
    const show = () => {
      const value = Math.max(0, Math.ceil(left))
      if (shown && shown === ctx.counter() && shown.value === value) return
      shown = { value, from }
      ctx.setCounter(shown)
    }
    const tank = async () => {
      for (let t = Date.now(); left > 0;) {
        await ctx.sleep(100)
        const now = Date.now()
        left -= (now - t) / 1000
        t = now
        // A pit stop has put its own counter there.
        const c = ctx.counter()
        if (c && c !== shown) left = c.value
        show()
      }
    }
    const warning = async () => {
      while (left > 0) {
        if (left < FUEL_LOW_S && left > FUEL_QUIET_S) {
          await ctx.playSound('beep', true)
          await ctx.sleep(300)
        } else await ctx.sleep(POLL_MS)
      }
    }
    try {
      if (left > 0) {
        show()
        for (let i = 0; i < FUEL_READY_BEEPS; i++)
          await Promise.all([ctx.playSound('beep', true), ctx.sleep(FUEL_READY_BEEP_MS)])
        await ctx.playSound('bell', false)
        await Promise.all([tank(), warning()])
      }
      left = 0
      show()
      await ctx.playSound('power-down', true)
    } finally {
      ctx.setCounter(null)
    }
  },
)

/** Fills the fuel timer's tank, at once. */
const pitStop = own(T.pitStop, 'rover-pit-stop', [], async (ctx) => {
  const c = ctx.counter()
  if (c) ctx.setCounter({ value: c.from, from: c.from })
  await ctx.playSound('power-up', false)
})

const blocks: BlockDef[] = [
  ...liftBlocks,
  ...driveBlocks,
  bonk,
  bonkBonk,
  whirl,
  victorySpin,
  dance,
  snooze,
  distanceTrigger(T.onNear, 'rover-near', TROPHY_STEPS),
  distanceTrigger(T.onDistance, 'rover-distance', CLOSE_STEPS),
  waitNear,
  toWall,
  aim,
  creep,
  race,
  fuelTimer,
  pitStop,
  waitColorBlock(T.waitColor, 'rover-wait-color'),
]

const composites: CompositeDef[] = [
  sounds(T.crowd, 'rover-crowd', 'yay'),
  sounds(T.music, 'rover-music', 'bell', 'beep', 'bell', 'power-up'),
  sounds(T.honk, 'rover-honk', 'engine'),
]

// --- activities ----------------------------------------------------------------------

/** A premade program with just a start block. */
const premade = (): Program => ({
  version: PROGRAM_VERSION,
  strips: [{ id: 'vb-strip', x: 0, y: 0, blocks: [b('start')] }],
})
const emptyPremade = (): Program => ({ version: PROGRAM_VERSION, strips: [] })

/** The arm runs gently down into its stop, a little below the floor. */
const armMove: AutoMove = {
  port: 'D',
  dir: ARM_UP_DIRECTION,
  speed: -100,
  seconds: 1.4,
  maxPower: 50,
  stopIs: -15,
}
/** The first time, before the wheels are on: also checks that the arm gets up. */
export const firstCalibration: AutoCalibration = {
  titleKey: 'rover.cal.title',
  textKey: 'rover.cal.text',
  auto: [
    {
      ...armMove,
      check: { goTo: 150, speed: 50, atLeast: 120 },
      rest: { goTo: 0, speed: 50 },
    },
  ],
}
export const liftCalibration: AutoCalibration = {
  titleKey: 'rover.cal.title',
  textKey: 'rover.cal.text',
  auto: [armMove],
}
/** With the tyre tool (pp. 265–278) on the fork as a hammer, which then waits up in the air. */
export const hammerCalibration: AutoCalibration = {
  titleKey: 'rover.cal.title',
  textKey: 'rover.calHammer.text',
  auto: [{ ...armMove, stopIs: -17, rest: { goTo: ARM_READY_DEG, speed: 30 } }],
}

const drag = (textKey: TutorialStep['textKey'], block: string): TutorialStep => ({
  textKey,
  pictogram: { kind: 'drag', block },
  highlight: `palette:${block}`,
  advanceWhen: `blockPlaced:${block}`,
})
/** The same, pointing at the end of the newest strip. */
const append = (textKey: TutorialStep['textKey'], block: string): TutorialStep => ({
  ...drag(textKey, block),
  highlight: 'lastStripEnd',
})
const play = (textKey: TutorialStep['textKey']): TutorialStep => ({
  textKey,
  pictogram: { kind: 'play' },
  highlight: 'play',
  advanceWhen: 'played',
})

const LIFT = [T.liftUp, T.liftDown, T.liftFast, T.workout, T.proud]
const MOVES = [T.forward, T.back, T.turnLeft, T.turnRight]

/** A card for an activity whose extra build is not in the PDFs: shown, never unlocked. */
const later = (id: string, theme: string, titleKey: MessageKey, glyph: string): Milestone => ({
  id,
  theme,
  titleKey,
  glyph,
  comingLater: true,
  activity: { goalKey: 'rover.later.goal', tutorial: [] },
})

export const rover: ModelPack = {
  id: 'rover',
  nameKey: 'model.rover',
  setNumber: '17101',
  readiness: 'testing',
  manual: 'M.T.R. 4',
  book: 4,
  glyph: 'rover',
  requires: 'gettingStarted',
  portMap: {
    A: 'rover.port.A',
    B: 'rover.port.B',
    C: 'rover.port.C',
    D: 'rover.port.D',
  },
  composites,
  blocks,
  labels: {
    [T.liftUp]: 'block.roverLiftUp',
    [T.liftDown]: 'block.roverLiftDown',
    [T.liftFast]: 'block.roverLiftFast',
    [T.workout]: 'block.roverWorkout',
    [T.proud]: 'block.roverProud',
    [T.onNear]: 'block.roverOnNear',
    [T.onDistance]: 'block.roverOnDistance',
    [T.forward]: 'block.roverForward',
    [T.back]: 'block.roverBack',
    [T.turnLeft]: 'block.roverTurnLeft',
    [T.turnRight]: 'block.roverTurnRight',
    [T.scoop]: 'block.roverScoop',
    [T.dance]: 'block.roverDance',
    [T.waitNear]: 'block.roverWaitNear',
    [T.waitColor]: 'block.roverWaitColor',
    [T.creep]: 'block.roverCreep',
    [T.toWall]: 'block.roverToWall',
    [T.aim]: 'block.roverAim',
    [T.bonk]: 'block.roverBonk',
    [T.bonkBonk]: 'block.roverBonkBonk',
    [T.whirl]: 'block.roverWhirl',
    [T.victorySpin]: 'block.roverVictorySpin',
    [T.snooze]: 'block.roverSnooze',
    [T.crowd]: 'block.roverCrowd',
    [T.turnAround]: 'block.roverTurnAround',
    [T.spin]: 'block.roverSpin',
    [T.race]: 'block.roverRace',
    [T.turbo]: 'block.roverTurbo',
    [T.arcLeft]: 'block.roverArcLeft',
    [T.arcRight]: 'block.roverArcRight',
    [T.countdown]: 'block.roverCountdown',
    [T.pitStop]: 'block.roverPitStop',
    [T.music]: 'block.roverMusic',
    [T.honk]: 'block.roverHonk',
  },
  themes: [
    { id: 'build', titleKey: 'rover.theme.build' },
    { id: 'hammer', titleKey: 'rover.theme.hammer' },
    { id: 'race', titleKey: 'rover.theme.race' },
    { id: 'tidy', titleKey: 'rover.theme.tidy' },
    { id: 'course', titleKey: 'rover.theme.course' },
    { id: 'free', titleKey: 'rover.theme.free' },
  ],
  milestones: [
    {
      id: 'lift',
      theme: 'build',
      titleKey: 'rover.lift.title',
      glyph: 'rover-workout',
      build: {
        pdfPages: [34, 188],
        steps: [1, 154],
        checkpointPages: [189, 193],
        newPorts: ['C', 'D'],
        before: { pdfPages: [33, 33], textKey: 'rover.lift.before' },
      },
      activity: {
        palette: withLimits([T.onNear, ...LIFT], { [T.onNear]: 1 }),
        premade: emptyPremade(),
        goalKey: 'rover.lift.goal',
        winKey: 'rover.lift.win',
        goal: { requires: [T.onNear, T.workout, T.proud], mustRun: [T.proud] },
        calibration: firstCalibration,
        tutorial: [
          { textKey: 'rover.lift.t1', pictogram: { kind: 'model' }, advanceWhen: 'tap' },
          drag('rover.lift.t2', T.onNear),
          append('rover.lift.t3', T.workout),
          append('rover.lift.t4', T.proud),
          play('rover.lift.t5'),
          { textKey: 'rover.lift.t6', pictogram: { kind: 'hand' }, advanceWhen: 'tap' },
        ],
      },
    },
    {
      id: 'fetch',
      theme: 'build',
      titleKey: 'rover.drive.title',
      glyph: 'rover-forward',
      build: {
        pdfPages: [194, 228],
        steps: [1, 35],
        checkpointPages: [229, 232],
        newPorts: ['A', 'B'],
      },
      activity: {
        palette: withLimits(['start', ...MOVES, ...LIFT, T.onDistance], {
          start: 1,
          [T.onDistance]: 1,
        }),
        premade: premade(),
        goalKey: 'rover.drive.goal',
        winKey: 'rover.drive.win',
        goal: { requires: [T.forward, T.liftUp, T.back, T.liftDown], mustRun: [T.liftDown] },
        calibration: liftCalibration,
        tutorial: [
          { textKey: 'rover.drive.t1', pictogram: { kind: 'model' }, advanceWhen: 'tap' },
          drag('rover.drive.t2', T.forward),
          drag('rover.drive.t3', T.liftUp),
          drag('rover.drive.t4', T.back),
          drag('rover.drive.t5', T.liftDown),
          play('rover.drive.t6'),
          {
            textKey: 'rover.drive.t7',
            pictogram: { kind: 'tapBlock', block: T.forward },
            advanceWhen: 'tap',
          },
        ],
      },
    },
    {
      id: 'rescue',
      theme: 'build',
      titleKey: 'rover.rescue.title',
      glyph: 'rover-scoop',
      build: {
        pdfPages: [233, 288],
        steps: [1, 42],
        checkpointPages: [289, 292],
        noteKey: 'rover.rescue.note',
      },
      activity: {
        palette: withLimits(
          ['start', ...MOVES, ...LIFT, T.onDistance, T.creep, T.scoop, T.dance, T.waitNear],
          { start: 1, [T.onDistance]: 1 },
        ),
        premade: premade(),
        goalKey: 'rover.rescue.goal',
        winKey: 'rover.rescue.win',
        goal: { requires: [T.creep, T.scoop], mustRun: [T.scoop] },
        calibration: liftCalibration,
        tutorial: [
          { textKey: 'rover.rescue.t1', pictogram: { kind: 'model' }, advanceWhen: 'tap' },
          drag('rover.rescue.t2', T.creep),
          drag('rover.rescue.t3', T.scoop),
          play('rover.rescue.t4'),
          {
            textKey: 'rover.rescue.t5',
            pictogram: {
              kind: 'order',
              blocks: [T.forward, T.turnRight, T.creep, T.scoop, T.dance],
            },
            advanceWhen: 'tap',
          },
        ],
      },
    },
    {
      id: 'bonk',
      theme: 'hammer',
      titleKey: 'rover.bonk.title',
      glyph: 'rover-bonk',
      unlockAfter: 'rescue',
      activity: {
        palette: ['start', ...MOVES, T.onDistance, T.waitNear, T.bonk, T.victorySpin],
        premade: emptyPremade(),
        goalKey: 'rover.bonk.goal',
        winKey: 'rover.bonk.win',
        goal: { requires: [T.onDistance, T.bonk], mustRun: [T.bonk] },
        calibration: hammerCalibration,
        tutorial: [
          { textKey: 'rover.bonk.t1', pictogram: { kind: 'model' }, advanceWhen: 'tap' },
          drag('rover.bonk.t2', T.onDistance),
          append('rover.bonk.t3', T.bonk),
          play('rover.bonk.t4'),
          {
            textKey: 'rover.bonk.t5',
            pictogram: { kind: 'order', blocks: [T.waitNear, T.bonk, T.victorySpin] },
            advanceWhen: 'tap',
          },
        ],
      },
    },
    later('launcher', 'hammer', 'rover.launcher.title', 'rover-launcher'),
    {
      id: 'snooze',
      theme: 'hammer',
      titleKey: 'rover.snooze.title',
      glyph: 'rover-snooze',
      unlockAfter: 'bonk',
      activity: {
        palette: withLimits(
          [
            'start',
            'forever',
            'stopOthers',
            T.onDistance,
            T.waitNear,
            ...MOVES,
            T.creep,
            T.toWall,
            T.aim,
            T.bonk,
            T.bonkBonk,
            T.whirl,
            T.victorySpin,
            T.snooze,
            T.crowd,
          ],
          { [T.back]: 2 },
        ),
        premade: emptyPremade(),
        goalKey: 'rover.snooze.goal',
        winKey: 'rover.snooze.win',
        goal: {
          requires: [T.snooze, T.onDistance, 'stopOthers', T.bonkBonk],
          mustRun: [T.bonkBonk],
        },
        calibration: hammerCalibration,
        tutorial: [
          drag('rover.snooze.t1', 'start'),
          append('rover.snooze.t2', 'forever'),
          { ...drag('rover.snooze.t3', T.snooze), highlight: 'block:forever' },
          drag('rover.snooze.t4', T.onDistance),
          append('rover.snooze.t5', 'stopOthers'),
          append('rover.snooze.t6', T.bonkBonk),
          play('rover.snooze.t7'),
          { textKey: 'rover.snooze.t8', pictogram: { kind: 'hand' }, advanceWhen: 'tap' },
          {
            textKey: 'rover.snooze.t9',
            pictogram: { kind: 'order', blocks: ['start', T.aim, T.bonk] },
            advanceWhen: 'tap',
          },
        ],
      },
    },
    {
      id: 'race',
      theme: 'race',
      titleKey: 'rover.race.title',
      glyph: 'rover-race',
      unlockAfter: 'rescue',
      activity: {
        palette: [
          'start',
          T.race,
          T.countdown,
          T.pitStop,
          T.turbo,
          ...MOVES,
          T.arcLeft,
          T.arcRight,
          'onColor',
          T.dance,
          T.crowd,
          'stopOthers',
          'wait',
          'end',
        ],
        premade: emptyPremade(),
        goalKey: 'rover.race.goal',
        winKey: 'rover.race.win',
        goal: { requires: [T.race, T.countdown, 'end'], mustRun: [T.race, T.countdown] },
        calibration: liftCalibration,
        tutorial: [
          drag('rover.race.t1', 'start'),
          append('rover.race.t2', T.race),
          drag('rover.race.t3', 'start'),
          append('rover.race.t4', T.countdown),
          append('rover.race.t5', 'end'),
          play('rover.race.t6'),
          {
            textKey: 'rover.race.t7',
            pictogram: { kind: 'order', blocks: ['onColor', T.pitStop] },
            advanceWhen: 'tap',
          },
          {
            textKey: 'rover.race.t8',
            pictogram: { kind: 'order', blocks: ['onColor', T.turbo] },
            advanceWhen: 'tap',
          },
        ],
      },
    },
    later('target', 'race', 'rover.target.title', 'rover-target'),
    later('sharpshooter', 'race', 'rover.sharpshooter.title', 'rover-target'),
    later('plow', 'tidy', 'rover.plow.title', 'rover-plow'),
    later('ears', 'tidy', 'rover.ears.title', 'rover-ears'),
    {
      id: 'party',
      theme: 'tidy',
      titleKey: 'rover.party.title',
      glyph: 'rover-music',
      unlockAfter: 'rescue',
      activity: {
        palette: [
          'start',
          'onLoud',
          'onColor',
          ...MOVES,
          T.arcLeft,
          T.arcRight,
          T.turnAround,
          T.spin,
          T.liftUp,
          T.liftDown,
          T.dance,
          T.music,
          T.honk,
          'playSound',
          T.waitColor,
          'onSignal',
          'sendSignal',
          'forever',
          'repeat',
          'wait',
          'stopOthers',
          'randomOrder',
          'end',
        ],
        premade: premade(),
        goalKey: 'rover.party.goal',
        winKey: 'rover.party.win',
        goal: { requires: [T.turnAround, T.liftUp, T.spin, T.liftDown], mustRun: [T.liftDown] },
        calibration: liftCalibration,
        tutorial: [
          { textKey: 'rover.party.t1', pictogram: { kind: 'model' }, advanceWhen: 'tap' },
          drag('rover.party.t2', T.turnAround),
          drag('rover.party.t3', T.liftUp),
          drag('rover.party.t4', T.spin),
          drag('rover.party.t5', T.liftDown),
          play('rover.party.t6'),
          {
            textKey: 'rover.party.t7',
            pictogram: { kind: 'order', blocks: ['onLoud', T.music, T.dance] },
            advanceWhen: 'tap',
          },
        ],
      },
    },
    later('course1', 'course', 'rover.course1.title', 'rover-flag'),
    later('course2', 'course', 'rover.course2.title', 'rover-flag'),
    later('course3', 'course', 'rover.course3.title', 'rover-flag'),
    {
      id: 'free',
      theme: 'free',
      titleKey: 'rover.free.title',
      glyph: 'free',
      freePlay: true,
      unlockAfter: 'rescue',
      activity: {
        premade: premade(),
        goalKey: 'rover.free.goal',
        calibration: liftCalibration,
        tutorial: [],
      },
    },
  ],
}
