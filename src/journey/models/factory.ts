// The Factory model pack (set 17101, building instructions: the "AutoBuilder" manual).
//
// Port map, from the PDF's cable steps: A = spinner (1:1 bevel gears), B = conveyor belt,
// C = colour & distance sensor at the belt's output end, D = external motor that moves the
// gripper up and down through a gear and rack.
//
// Positions count from the calibration, which drives the gripper into its top stop and the belt
// into the stop that the brick tray hits (the tray is part of the third build step and holds all
// five bricks, each on its own spot). At the start the gripper is above the tray's end away from
// the sensor, where the base brick lies; the robot is built on the other end.
import { Color } from '../../lwp3/constants'
import {
  nearSteps,
  type BlockDef,
  type CompositeDef,
  type ParamDef,
  type RunContext,
} from '../../program/blocks'
import { PROGRAM_VERSION, type Block, type Program } from '../../program/types'
import { withLimits } from '../palette'
import type { AutoCalibration, AutoMove, ModelPack, TutorialStep } from '../types'
import {
  brakeMotor,
  motorPosition,
  moveForTime,
  moveToPosition,
  pushUntilBlocked,
  runMotor,
  type ModelMotor,
} from './move'
import { waitColorBlock, waitLoudBlock, waitNearBlock } from './waits'

// --- values ----------------------------------------------------------------------

/** Motor degrees the belt turns for one belt unit. */
export const BELT_DEG_PER_UNIT = 600
/** 1: positive motor degrees move the belt away from the sensor. */
export const BELT_DIRECTION = 1
/** 1: the gripper motor's positive degrees lower the gripper. */
export const GRIP_DOWN_DIRECTION = 1

export const BELT: ModelMotor = { letter: 'B', dir: BELT_DIRECTION }
export const GRIP: ModelMotor = { letter: 'D', dir: GRIP_DOWN_DIRECTION, maxPower: 65 }
export const SPINNER: ModelMotor = { letter: 'A', dir: 1 }

/** Gripper down and up: motor degrees below the top. */
export const GRIP_DOWN_POS = 530
export const GRIP_UP_POS = 10
export const GRIP_SPEED = 50
/** Gripper to a height: 100 is the top, 0 is the belt. */
export const gripDeg = (height: number) => (100 - height) * 5
/** The height the gripper carries and waits at. */
export const CARRY_HEIGHT = 85

/** Belt to a spot: 0 is the sensor end, 18 is where the belt starts. */
export const BELT_SPOTS = 18
export const beltDeg = (spot: number) => Math.round((BELT_SPOTS - spot) * 40.2)
/** Belt speed while it lines a brick up, in %. */
export const BRICK_BELT_SPEED = 25

/** Motor degrees of one spinner turn. */
export const SPIN_DEG = 360

/** Hand control: slider 0..100 divided by this is the belt spot. */
export const HAND_SLIDER_PER_SPOT = 5.556

/** Grab game: seconds until the gripper grabs, and how far the belt may travel. */
export const CLAW_SECONDS = 15
export const CLAW_BELT_MAX_DEG = 720
/** Grab game: belt speed in % for a hand this many sensor steps (0 near .. 10 far) away. */
export const clawBeltSpeed = (steps: number) => steps * 5 - 30
/** Grab game: a gripper that gets lower than this came down on an empty belt. */
export const CLAW_EMPTY_DEG = 360

/** Countdown: seconds between the lights. // our own */
export const COUNTDOWN_STEP_S = 1
/** How often the game blocks read the sensor and the slider, in ms. */
const POLL_MS = 100

// --- blocks ----------------------------------------------------------------------

export const T = {
  belt: 'factoryBelt',
  gripDown: 'factoryGripDown',
  gripUp: 'factoryGripUp',
  spin: 'factorySpin',
  brickBase: 'factoryBrickBase',
  brickBody: 'factoryBrickBody',
  brickArm: 'factoryBrickArm',
  brickNeck: 'factoryBrickNeck',
  brickHead: 'factoryBrickHead',
  rollOut: 'factoryRollOut',
  randomize: 'factoryRandomize',
  eject: 'factoryEject',
  win: 'factoryWin',
  lose: 'factoryLose',
  music: 'factoryMusic',
  hand: 'factoryHandControl',
  claw: 'factoryGrabGame',
  gripTo: 'factoryGripTo',
  beltTo: 'factoryBeltTo',
  countdown: 'factoryCountdown',
  waitColor: 'factoryWaitColor',
  waitLoud: 'factoryWaitLoud',
  waitNear: 'factoryWaitNear',
} as const

/** The five bricks, bottom to top of the little robot. */
export const BRICKS = [T.brickBase, T.brickBody, T.brickArm, T.brickNeck, T.brickHead] as const

const speedParam = (def: number, min = -100): ParamDef => ({
  name: 'speed',
  kind: 'speed',
  default: def,
  min,
  max: 100,
  step: 5,
})
/** How fast a move goes whose direction is fixed. */
const powerParam: ParamDef = {
  name: 'speed',
  kind: 'power',
  default: GRIP_SPEED,
  min: 1,
  max: 100,
  step: 1,
}

let bid = 0
/** A body or premade block with a stable id. */
const b = (type: string, params: Block['params'] = {}, children?: Block[]): Block => ({
  id: `fx${++bid}`,
  type,
  params,
  ...(children ? { children } : {}),
})

const composite = (
  type: string,
  iconId: string,
  body: Block[],
  params: ParamDef[] = [],
): CompositeDef => ({ type, iconId, category: 'model', params, body })

/** A model block that runs its own moves. */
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

const gripTo = (ctx: RunContext, height: number, speed = GRIP_SPEED) =>
  moveToPosition(ctx, GRIP, gripDeg(height), speed)
const beltTo = (ctx: RunContext, spot: number, speed = BRICK_BELT_SPEED) =>
  moveToPosition(ctx, BELT, beltDeg(spot), speed)

const gripDownBlock = own(T.gripDown, 'factory-grip-down', [powerParam], (ctx, n) =>
  moveToPosition(ctx, GRIP, GRIP_DOWN_POS, n('speed')),
)
const gripUpBlock = own(T.gripUp, 'factory-grip-up', [powerParam], (ctx, n) =>
  moveToPosition(ctx, GRIP, GRIP_UP_POS, n('speed')),
)
const gripToBlock = own(
  T.gripTo,
  'factory-grip-to',
  [
    { name: 'height', kind: 'position', axis: 'vertical', default: 50, min: 0, max: 100, step: 1 },
    powerParam,
  ],
  (ctx, n) => gripTo(ctx, n('height'), n('speed')),
)
const beltToBlock = own(
  T.beltTo,
  'factory-belt-to',
  [
    {
      name: 'spot',
      kind: 'position',
      axis: 'horizontal',
      default: 9,
      min: 0,
      max: BELT_SPOTS,
      step: 0.5,
    },
    powerParam,
  ],
  (ctx, n) => beltTo(ctx, n('spot'), n('speed')),
)

/** Presses the gripper onto the brick under it and lifts it to the carry height. */
async function pickUp(ctx: RunContext) {
  await moveForTime(ctx, GRIP, 1.7, 75)
  await runMotor(ctx, GRIP, -10)
  await ctx.sleep(1600)
  await gripTo(ctx, CARRY_HEIGHT)
}

/** Brings the robot's spot under the gripper, presses the brick on and shakes it off. */
async function place(ctx: RunContext) {
  await gripTo(ctx, CARRY_HEIGHT)
  await beltTo(ctx, 0.2)
  await beltTo(ctx, 1.25)
  await pushUntilBlocked(ctx, GRIP, 100, 1.5, 4)
  await moveForTime(ctx, BELT, 0.1, 100)
  await moveForTime(ctx, BELT, 0.2, -100)
  await moveForTime(ctx, BELT, 0.1, 100)
  await gripTo(ctx, CARRY_HEIGHT)
}

/** Each brick's spot on the tray. The belt comes from one side, so it goes a little past it. */
export const BRICK_SPOTS = {
  [T.brickBase]: [18],
  [T.brickBody]: [9.5, 9],
  [T.brickArm]: [12.5, 12.05],
  [T.brickNeck]: [5.7, 5.2],
  [T.brickHead]: [15.5, 15],
} as const

const brick = (type: keyof typeof BRICK_SPOTS, iconId: string) =>
  own(type, iconId, [], async (ctx) => {
    await gripTo(ctx, CARRY_HEIGHT)
    for (const spot of BRICK_SPOTS[type]) await beltTo(ctx, spot)
    // The first brick sits at the very start of the belt: press the tray against its stop.
    if (type === T.brickBase) await moveForTime(ctx, BELT, 0.2, -25)
    await pickUp(ctx)
    await place(ctx)
  })

/** Rolls the finished robot out: gripper up, belt to its start, the spinner turns. */
async function deliver(ctx: RunContext) {
  await moveToPosition(ctx, GRIP, 5, 50)
  await runMotor(ctx, SPINNER, 100)
  await moveToPosition(ctx, BELT, 5, 35)
  await ctx.sleep(1000)
  await brakeMotor(ctx, SPINNER)
}

/** Knocks the robot off: the gripper comes down on it and the belt pulls it away. */
async function throwOut(ctx: RunContext) {
  await runMotor(ctx, SPINNER, 10)
  await moveToPosition(ctx, GRIP, 5, 50)
  await moveToPosition(ctx, BELT, 500, 20)
  await runMotor(ctx, SPINNER, 20)
  await moveToPosition(ctx, GRIP, 200, 23)
  await moveToPosition(ctx, BELT, 695, 100)
  await runMotor(ctx, SPINNER, 100)
  await moveToPosition(ctx, GRIP, 5, 50)
  await moveToPosition(ctx, BELT, 220, 30)
  await moveToPosition(ctx, BELT, 700, 50)
  await brakeMotor(ctx, SPINNER)
}

const waitColor = waitColorBlock(T.waitColor, 'factory-wait-color')
const waitLoud = waitLoudBlock(T.waitLoud, 'factory-wait-loud')
const waitNear = waitNearBlock(T.waitNear, 'factory-wait-near')

const sound = (type: string, iconId: string, id: string) =>
  composite(type, iconId, [b('playSound', { sound: id, wait: 1 })])

const composites: CompositeDef[] = [
  composite(
    T.belt,
    'factory-belt',
    [
      b('motorDegrees', {
        port: 'B',
        degrees: { $ref: 'units', mul: BELT_DEG_PER_UNIT },
        speed: { $ref: 'speed', mul: BELT_DIRECTION },
      }),
    ],
    [
      speedParam(50),
      { name: 'units', kind: 'count', measures: 'belt', default: 1, min: 1, max: 10, step: 1 },
    ],
  ),
  composite(
    T.spin,
    'factory-spin',
    [
      b('motorDegrees', {
        port: 'A',
        degrees: { $ref: 'turns', mul: SPIN_DEG },
        speed: { $ref: 'speed' },
      }),
    ],
    [speedParam(50), { name: 'turns', kind: 'count', default: 1, min: 1, max: 10, step: 1 }],
  ),
  composite(T.randomize, 'factory-randomize', [
    b(
      'randomOrder',
      {},
      BRICKS.map((x) => b(x)),
    ),
  ]),
  sound(T.win, 'factory-win', 'yay'),
  sound(T.lose, 'factory-lose', 'oops'),
  composite(T.countdown, 'factory-countdown', [
    b('led', { color: Color.Red }),
    b('playSound', { sound: 'beep', wait: 1 }),
    b('wait', { seconds: COUNTDOWN_STEP_S }),
    b('led', { color: Color.Yellow }),
    b('playSound', { sound: 'beep', wait: 1 }),
    b('wait', { seconds: COUNTDOWN_STEP_S }),
    b('led', { color: Color.Green }),
    b('playSound', { sound: 'bell', wait: 1 }),
  ]),
  composite(T.music, 'factory-music', [
    b('playSound', { sound: 'power-up', wait: 1 }),
    b('playSound', { sound: 'robot', wait: 1 }),
  ]),
]

// --- game blocks (their own behaviour) ---------------------------------------------

/** The belt spot for a hand-control slider value 0..100. */
export const handSpot = (slider: number) =>
  Math.max(1, Math.min(BELT_SPOTS, slider / HAND_SLIDER_PER_SPOT))

/**
 * Hand control: until the program stops, an on-screen slider moves the belt to a spot and a
 * button dips the gripper, which waits at its carry height.
 */
const handControl = own(T.hand, 'factory-hand', [], async (ctx) => {
  await gripTo(ctx, CARRY_HEIGHT)
  ctx.showControl({ kind: 'slider', value: 50, presses: 0 })
  const belt = async () => {
    for (let shown = NaN; ; await ctx.sleep(POLL_MS)) {
      const c = ctx.control()
      if (c?.kind !== 'slider' || c.value === shown) continue
      shown = c.value
      await beltTo(ctx, handSpot(shown))
    }
  }
  const grab = async () => {
    for (let presses = 0; ; await ctx.sleep(POLL_MS)) {
      const c = ctx.control()
      if (c?.kind !== 'slider' || c.presses === presses) continue
      presses = c.presses
      await moveForTime(ctx, GRIP, 0.8, 50)
      await ctx.sleep(400)
      await gripTo(ctx, CARRY_HEIGHT)
    }
  }
  try {
    await Promise.all([belt(), grab()])
  } finally {
    ctx.hideControl()
  }
})

/**
 * Grab game: for 15 seconds a hand in front of the sensor drives the belt (near: one way, far:
 * the other). Then the gripper grabs whatever is under it. You win if it holds a brick, which
 * shows when it comes down again at the sensor end: on a brick it stops early.
 */
const grabGame = own(
  T.claw,
  'factory-claw',
  [],
  async (ctx) => {
    await gripTo(ctx, 100)
    await ctx.playSound('power-up', false)
    const end = Date.now() + CLAW_SECONDS * 1000
    const count = (value: number) => ctx.setCounter({ value, from: CLAW_SECONDS })
    count(CLAW_SECONDS)
    try {
      let shown = CLAW_SECONDS
      for (let left = end - Date.now(); left > 0; left = end - Date.now()) {
        const s = Math.ceil(left / 1000)
        if (s !== shown) {
          shown = s
          count(s)
          if (s <= 4 && s > 1) await ctx.playSound('beep', false)
        }
        const at = motorPosition(ctx, BELT)
        if (at <= -5) await moveToPosition(ctx, BELT, 0, 50)
        else if (at >= CLAW_BELT_MAX_DEG) await moveToPosition(ctx, BELT, CLAW_BELT_MAX_DEG - 5, 50)
        else {
          await runMotor(ctx, BELT, clawBeltSpeed(nearSteps(ctx.sensor()) ?? 10))
        }
        await ctx.sleep(POLL_MS)
      }
      count(0)
      await brakeMotor(ctx, BELT)
      await ctx.sleep(500)
      await moveForTime(ctx, GRIP, 1.7, 50)
      await runMotor(ctx, GRIP, -10)
      await ctx.sleep(1400)
      await gripTo(ctx, 100)
      await beltTo(ctx, 1)
      await pushUntilBlocked(ctx, GRIP, 75, 0.6, 4)
      const won = motorPosition(ctx, GRIP) <= CLAW_EMPTY_DEG
      await gripTo(ctx, CARRY_HEIGHT)
      await ctx.playSound(won ? 'yay' : 'oops', false)
      if (won) await deliver(ctx)
      else for (const sp of [30, -30, 30]) await moveForTime(ctx, SPINNER, 0.3, sp)
    } finally {
      ctx.setCounter(null)
    }
  },
  { sensorMode: 'distance' },
)

// --- activities ------------------------------------------------------------------

/** A premade program: one start strip with the given blocks after it. */
const premade = (...blocks: Block[]): Program => ({
  version: PROGRAM_VERSION,
  strips: [{ id: 'fx-strip', x: 0, y: 0, blocks: [b('start'), ...blocks] }],
})

/** The gripper runs gently into its top stop. */
const gripperMove: AutoMove = {
  port: 'D',
  dir: GRIP_DOWN_DIRECTION,
  speed: -100,
  seconds: 1.2,
  maxPower: 50,
  stopIs: 0,
}
/** The belt runs gently until the brick tray hits its stop, then waits at its start. */
const beltMove: AutoMove = {
  port: 'B',
  dir: BELT_DIRECTION,
  speed: -75,
  seconds: 2.5,
  maxPower: 25,
  stopIs: -20,
  rest: { goTo: 0, speed: 50 },
}

/** The gripper alone, before the tray is built: also checks that it moves all the way down. */
export const gripperCalibration: AutoCalibration = {
  titleKey: 'factory.cal.title',
  textKey: 'factory.cal.gripper',
  auto: [
    {
      ...gripperMove,
      speed: -50,
      seconds: 1.5,
      check: { goTo: 500, speed: 50, atLeast: 400 },
      rest: { goTo: 0, speed: 50 },
    },
  ],
}
/** The first time with the finished factory: the belt may have far to go. */
const firstCalibration: AutoCalibration = {
  titleKey: 'factory.cal.title',
  textKey: 'factory.cal.text',
  auto: [
    { ...gripperMove, speed: -50, seconds: 2.5 },
    { ...beltMove, seconds: 7.5 },
  ],
}
/** Gripper and belt, for every activity on the finished factory. */
export const factoryCalibration: AutoCalibration = {
  titleKey: 'factory.cal.title',
  textKey: 'factory.cal.text',
  auto: [gripperMove, beltMove],
}

const drag = (textKey: TutorialStep['textKey'], block: string): TutorialStep => ({
  textKey,
  pictogram: { kind: 'drag', block },
  highlight: `palette:${block}`,
  advanceWhen: `blockPlaced:${block}`,
})
const play = (textKey: TutorialStep['textKey']): TutorialStep => ({
  textKey,
  pictogram: { kind: 'play' },
  highlight: 'play',
  advanceWhen: 'played',
})

/** Palettes of the finished-model activities. Lose and the music stay in free play only. */
const MIX_PALETTE = [
  'start',
  'onSignal',
  ...BRICKS,
  T.randomize,
  T.rollOut,
  T.eject,
  T.spin,
  'sendSignal',
  'forever',
  'stopOthers',
  'randomOrder',
]
const HAND_PALETTE = [
  'start',
  'onColor',
  'onSignal',
  ...BRICKS,
  T.randomize,
  T.rollOut,
  T.eject,
  T.hand,
  T.spin,
  T.waitColor,
  T.countdown,
  T.win,
  'sendSignal',
  'wait',
  'forever',
  'stopOthers',
  'randomOrder',
]
const CLAW_PALETTE = [
  'start',
  'onColor',
  'onDistance',
  'onLoud',
  'onSignal',
  ...BRICKS,
  T.randomize,
  T.rollOut,
  T.eject,
  T.claw,
  T.hand,
  T.beltTo,
  T.spin,
  T.gripDown,
  T.gripUp,
  T.waitColor,
  T.waitLoud,
  T.waitNear,
  T.countdown,
  T.music,
  T.win,
  'playSound',
  'sendSignal',
  'wait',
  'repeat',
  'forever',
  'stopOthers',
  'randomOrder',
  'end',
]

export const factory: ModelPack = {
  id: 'factory',
  nameKey: 'model.factory',
  setNumber: '17101',
  readiness: 'ready',
  manual: 'AutoBuilder',
  book: 1,
  glyph: 'factory',
  requires: 'gettingStarted',
  portMap: {
    A: 'factory.port.A',
    B: 'factory.port.B',
    C: 'factory.port.C',
    D: 'factory.port.D',
  },
  composites,
  blocks: [
    gripDownBlock,
    gripUpBlock,
    gripToBlock,
    beltToBlock,
    brick(T.brickBase, 'factory-brick-base'),
    brick(T.brickBody, 'factory-brick-body'),
    brick(T.brickArm, 'factory-brick-arm'),
    brick(T.brickNeck, 'factory-brick-neck'),
    brick(T.brickHead, 'factory-brick-head'),
    own(T.rollOut, 'factory-roll-out', [], deliver),
    own(T.eject, 'factory-eject', [], throwOut),
    handControl,
    grabGame,
    waitColor,
    waitLoud,
    waitNear,
  ],
  labels: {
    [T.belt]: 'block.factoryBelt',
    [T.gripDown]: 'block.factoryGripDown',
    [T.gripUp]: 'block.factoryGripUp',
    [T.spin]: 'block.factorySpin',
    [T.brickBase]: 'block.factoryBrickBase',
    [T.brickBody]: 'block.factoryBrickBody',
    [T.brickArm]: 'block.factoryBrickArm',
    [T.brickNeck]: 'block.factoryBrickNeck',
    [T.brickHead]: 'block.factoryBrickHead',
    [T.rollOut]: 'block.factoryRollOut',
    [T.randomize]: 'block.factoryRandomize',
    [T.eject]: 'block.factoryEject',
    [T.win]: 'block.factoryWin',
    [T.lose]: 'block.factoryLose',
    [T.music]: 'block.factoryMusic',
    [T.hand]: 'block.factoryHandControl',
    [T.claw]: 'block.factoryGrabGame',
    [T.gripTo]: 'block.factoryGripTo',
    [T.beltTo]: 'block.factoryBeltTo',
    [T.countdown]: 'block.factoryCountdown',
    [T.waitColor]: 'block.factoryWaitColor',
    [T.waitLoud]: 'block.factoryWaitLoud',
    [T.waitNear]: 'block.factoryWaitNear',
  },
  themes: [
    { id: 'build', titleKey: 'factory.theme.build' },
    { id: 'games', titleKey: 'factory.theme.games' },
    { id: 'runner', titleKey: 'factory.theme.runner' },
    { id: 'free', titleKey: 'factory.theme.free' },
  ],
  milestones: [
    {
      id: 'belt',
      theme: 'build',
      titleKey: 'factory.belt.title',
      glyph: 'factory-belt',
      build: {
        pdfPages: [39, 172],
        steps: [1, 134],
        checkpointPages: [173, 177],
        newPorts: ['B'],
        before: { pdfPages: [33, 38], steps: [1, 5], textKey: 'factory.belt.before' },
      },
      activity: {
        palette: withLimits(['start', T.belt], { start: 1 }),
        premade: premade(),
        goalKey: 'factory.belt.goal',
        winKey: 'factory.belt.win',
        goal: { requires: [T.belt], mustRun: [T.belt] },
        tutorial: [
          { textKey: 'factory.belt.t1', pictogram: { kind: 'model' }, advanceWhen: 'tap' },
          drag('factory.belt.t2', T.belt),
          play('factory.belt.t3'),
          {
            textKey: 'factory.belt.t4',
            pictogram: { kind: 'tapBlock', block: T.belt },
            highlight: `block:${T.belt}`,
            advanceWhen: `paramSet:${T.belt}`,
          },
        ],
      },
    },
    {
      id: 'arm',
      theme: 'build',
      titleKey: 'factory.arm.title',
      glyph: 'factory-grip-down',
      build: { pdfPages: [178, 260], steps: [1, 83], checkpointPages: [261, 265], newPorts: ['D'] },
      activity: {
        palette: withLimits(['start', T.belt, T.gripDown, T.gripUp, T.gripTo], { start: 1 }),
        premade: premade(b(T.gripDown), b(T.gripUp)),
        goalKey: 'factory.arm.goal',
        winKey: 'factory.arm.win',
        goal: { requires: [T.belt, T.gripDown, T.gripUp], mustRun: [T.gripUp] },
        calibration: gripperCalibration,
        tutorial: [
          {
            textKey: 'factory.arm.t1',
            pictogram: { kind: 'order', blocks: [T.gripDown, T.gripUp] },
            advanceWhen: 'tap',
          },
          play('factory.arm.t2'),
          drag('factory.arm.t3', T.belt),
          play('factory.arm.t4'),
        ],
      },
    },
    {
      id: 'robot',
      theme: 'build',
      titleKey: 'factory.robot.title',
      glyph: 'factory-brick-head',
      build: {
        pdfPages: [266, 397],
        steps: [1, 132],
        checkpointPages: [398, 402],
        newPorts: ['A'],
      },
      activity: {
        palette: withLimits(
          ['start', T.belt, T.gripDown, T.gripUp, T.gripTo, T.spin, T.beltTo, ...BRICKS, T.rollOut],
          { start: 1 },
        ),
        premade: premade(),
        goalKey: 'factory.robot.goal',
        winKey: 'factory.robot.win',
        goal: { requires: [T.brickBase, T.brickBody], mustRun: [T.brickBody] },
        calibration: firstCalibration,
        tutorial: [
          {
            textKey: 'factory.robot.t1',
            pictogram: { kind: 'order', blocks: [...BRICKS] },
            advanceWhen: 'tap',
          },
          drag('factory.robot.t2', T.brickBase),
          drag('factory.robot.t3', T.brickBody),
          play('factory.robot.t4'),
          {
            textKey: 'factory.robot.t5',
            pictogram: { kind: 'order', blocks: [T.brickArm, T.brickNeck, T.brickHead, T.rollOut] },
            advanceWhen: 'tap',
          },
        ],
      },
    },
    {
      id: 'mix',
      theme: 'games',
      titleKey: 'factory.mix.title',
      glyph: 'factory-randomize',
      activity: {
        palette: MIX_PALETTE,
        premade: premade(b(T.randomize)),
        goalKey: 'factory.mix.goal',
        winKey: 'factory.mix.win',
        goal: { requires: [T.randomize], mustRun: [T.randomize] },
        calibration: factoryCalibration,
        tutorial: [
          {
            textKey: 'factory.mix.t1',
            pictogram: { kind: 'block', block: T.randomize },
            advanceWhen: 'tap',
          },
          play('factory.mix.t2'),
          drag('factory.mix.t3', T.rollOut),
        ],
      },
    },
    {
      id: 'hand',
      theme: 'games',
      titleKey: 'factory.hand.title',
      glyph: 'factory-hand',
      activity: {
        palette: HAND_PALETTE,
        premade: premade(),
        goalKey: 'factory.hand.goal',
        winKey: 'factory.hand.win',
        goal: { requires: [T.hand], mustRun: [T.hand] },
        calibration: factoryCalibration,
        tutorial: [
          drag('factory.hand.t1', T.hand),
          { textKey: 'factory.hand.t2', pictogram: { kind: 'play' }, advanceWhen: 'tap' },
          play('factory.hand.t3'),
        ],
      },
    },
    {
      id: 'claw',
      theme: 'games',
      titleKey: 'factory.claw.title',
      glyph: 'factory-claw',
      activity: {
        palette: CLAW_PALETTE,
        premade: premade(),
        goalKey: 'factory.claw.goal',
        winKey: 'factory.claw.win',
        goal: { requires: [T.claw], mustRun: [T.claw] },
        calibration: factoryCalibration,
        tutorial: [
          drag('factory.claw.t1', T.claw),
          {
            textKey: 'factory.claw.t2',
            pictogram: { kind: 'block', block: T.claw },
            advanceWhen: 'tap',
          },
          {
            textKey: 'factory.claw.t3',
            pictogram: { kind: 'block', block: T.gripDown },
            advanceWhen: 'tap',
          },
          play('factory.claw.t4'),
        ],
      },
    },
    {
      id: 'runner',
      theme: 'runner',
      titleKey: 'factory.runner.title',
      glyph: 'factory-runner',
      comingLater: true,
      activity: { goalKey: 'factory.runner.goal', tutorial: [] },
    },
    {
      id: 'free',
      theme: 'free',
      titleKey: 'factory.free.title',
      glyph: 'free',
      freePlay: true,
      unlockAfter: 'robot',
      activity: {
        premade: premade(),
        goalKey: 'factory.free.goal',
        calibration: factoryCalibration,
        tutorial: [],
      },
    },
  ],
}
