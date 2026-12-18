// "Get started": the small starter vehicle every 17101 journey begins with (PDF pages 6–24 of
// each model's building instructions), and three activities that teach the code canvas:
// one strip that starts on Play, a strip that starts on a sensor, two strips at once.
//
// Port map: the hub sits in the vehicle so that motor A drives the RIGHT wheel and motor B the left
// one; the external motor on D turns the propeller, the colour & distance sensor on C looks
// forward.
import { EndState } from '../../lwp3/constants'
import {
  degreesTimeoutMs,
  nearSteps,
  type BlockDef,
  type CompositeDef,
  type RunContext,
} from '../../program/blocks'
import { PROGRAM_VERSION, type Block, type Program } from '../../program/types'
import { withLimits } from '../palette'
import type { ModelPack, TutorialStep } from '../types'
import { tankDegrees } from './drive'
import { moveForTime, type ModelMotor } from './move'

/**
 * The motors. 1: the model's positive degrees are the motor's own positive ones. Positive in
 * the model's sign drives this vehicle BACKWARD. // not yet checked on a hub
 */
export const WHEEL_RIGHT: ModelMotor = { letter: 'A', dir: 1 }
export const WHEEL_LEFT: ModelMotor = { letter: 'B', dir: 1 }
export const PROPELLER: ModelMotor = { letter: 'D', dir: 1 }

/** Forward and back: speed in % and motor degrees of each wheel. */
export const DRIVE_SPEED = 50
export const DRIVE_DEG = 600
/** Spinning on the spot: speed in % and motor degrees of each wheel for a full turn. */
export const SPIN_SPEED = 100
export const SPIN_DEG = 950
/** A half turn on the spot: motor degrees of each wheel at SPIN_SPEED. */
export const TURN_DEG = 450
/**
 * Curves: speed in % and motor degrees of the outer and the inner wheel. // tune on hub
 */
export const ARC_OUTER = { speed: 50, degrees: 805 }
export const ARC_INNER = { speed: 35, degrees: 555 }
/** Propeller: seconds and speed. */
export const PROP_S = 2
export const PROP_SPEED = 50
/** Propeller start-up: [seconds, speed %] steps; speed 0 is a pause with the motor stopped. */
export const PROP_RAMP: readonly (readonly [number, number])[] = [
  [0.1, 50],
  [0.2, 0],
  [0.2, 50],
  [0.2, 50],
  [0.1, 50],
  [0.1, 60],
  [2, 100],
]
/** Turbo: both wheels at full speed for these motor degrees. */
export const TURBO_DEG = 2400
/** Run away: a backward curve, each wheel by these motor degrees at its own speed. */
export const ESCAPE_DEG = 600
export const ESCAPE_SPEEDS = { right: 100, left: 70 }
/** Toot: the propeller jerks one way and back, each by a random number of degrees. */
export const TOOT_DEG: readonly [number, number] = [50, 100]
export const TOOT_SPEED = 100
/** The short wait between two blocks, in seconds. */
export const WAIT_S = 0.7
/** Something is near: the sensor sees anything at all (10 steps is nothing seen). */
export const NEAR_STEPS = 10

export const S = {
  onNear: 'starterOnNear',
  forward: 'starterForward',
  back: 'starterBack',
  arcLeft: 'starterArcLeft',
  arcRight: 'starterArcRight',
  spinLeft: 'starterSpinLeft',
  turnRight: 'starterTurnRight',
  escape: 'starterEscape',
  propeller: 'starterPropeller',
  propStart: 'starterPropStart',
  turbo: 'starterTurbo',
  wait: 'starterWait',
  hello: 'starterHello',
  toot: 'starterToot',
  beepBeep: 'starterBeepBeep',
} as const

let bid = 0
const b = (type: string, params: Block['params'] = {}): Block => ({
  id: `st${++bid}`,
  type,
  params,
})

const c = (type: string, iconId: string, body: Block[]): CompositeDef => ({
  type,
  iconId,
  category: 'model',
  params: [],
  body,
})

const action = (type: string, iconId: string, run: BlockDef['run']): BlockDef => ({
  type,
  category: 'model',
  iconId,
  params: [],
  isTrigger: false,
  run,
})

/** One wheel's part of a move: signed speed (the model's sign) and motor degrees. */
type Wheel = readonly [speed: number, degrees: number]
const wheels = (type: string, iconId: string, left: Wheel, right: Wheel) =>
  action(type, iconId, (ctx) =>
    tankDegrees(
      ctx,
      { speed: right[0] * WHEEL_RIGHT.dir, degrees: right[1] },
      { speed: left[0] * WHEEL_LEFT.dir, degrees: left[1] },
    ),
  )

const outer: Wheel = [-ARC_OUTER.speed, ARC_OUTER.degrees]
const inner: Wheel = [-ARC_INNER.speed, ARC_INNER.degrees]
const ahead: Wheel = [-DRIVE_SPEED, DRIVE_DEG]
const behind: Wheel = [DRIVE_SPEED, DRIVE_DEG]
const boost: Wheel = [-100, TURBO_DEG]

/** Turns the propeller one way and back, each by a random number of degrees. */
async function jerkPropeller(ctx: RunContext) {
  const port = ctx.motorPort(PROPELLER.letter)
  if (port === null) return
  for (const speed of [TOOT_SPEED, -TOOT_SPEED]) {
    const [min, max] = TOOT_DEG
    const deg = Math.round(min + ctx.random() * (max - min))
    ctx.check()
    await ctx.command(
      ctx.hub.runForDegrees(port, deg, speed * PROPELLER.dir, EndState.Brake),
      degreesTimeoutMs(deg, speed),
    )
  }
}

const blocks: BlockDef[] = [
  {
    type: S.onNear,
    category: 'trigger',
    iconId: 'starter-near',
    params: [],
    isTrigger: true,
    trigger: {
      kind: 'sensor',
      sensorMode: 'distance',
      test: (s) => (nearSteps(s) ?? NEAR_STEPS) < NEAR_STEPS,
    },
    run: async () => undefined,
  },
  wheels(S.forward, 'starter-forward', ahead, ahead),
  wheels(S.back, 'starter-back', behind, behind),
  wheels(S.arcLeft, 'starter-arc-left', inner, outer),
  wheels(S.arcRight, 'starter-arc-right', outer, inner),
  wheels(S.spinLeft, 'starter-spin', [SPIN_SPEED, SPIN_DEG], [-SPIN_SPEED, SPIN_DEG]),
  wheels(S.turnRight, 'starter-turn', [-SPIN_SPEED, TURN_DEG], [SPIN_SPEED, TURN_DEG]),
  wheels(
    S.escape,
    'starter-escape',
    [ESCAPE_SPEEDS.left, ESCAPE_DEG],
    [ESCAPE_SPEEDS.right, ESCAPE_DEG],
  ),
  wheels(S.turbo, 'starter-turbo', boost, boost),
  action(S.propeller, 'starter-propeller', (ctx) =>
    moveForTime(ctx, PROPELLER, PROP_S, PROP_SPEED),
  ),
  action(S.propStart, 'starter-prop-start', async (ctx) => {
    for (const [seconds, speed] of PROP_RAMP)
      if (speed === 0) await ctx.sleep(seconds * 1000)
      else await moveForTime(ctx, PROPELLER, seconds, speed)
  }),
  action(S.toot, 'starter-toot', async (ctx) => {
    await Promise.all([ctx.playSound('toot', true), jerkPropeller(ctx)])
  }),
]

const composites: CompositeDef[] = [
  c(S.wait, 'starter-wait', [b('wait', { seconds: WAIT_S })]),
  // Ready-made sounds, so the two-strips activity offers four sound blocks with the general one.
  c(S.hello, 'starter-hello', [b('playSound', { sound: 'robot', wait: 1 })]),
  c(S.beepBeep, 'starter-beep-beep', [
    b('playSound', { sound: 'beep', wait: 1 }),
    b('playSound', { sound: 'beep', wait: 1 }),
  ]),
]

/** Every activity starts with an empty canvas. */
const emptyPremade = (): Program => ({ version: PROGRAM_VERSION, strips: [] })

const drag = (textKey: TutorialStep['textKey'], block: string): TutorialStep => ({
  textKey,
  pictogram: { kind: 'drag', block },
  highlight: `palette:${block}`,
  advanceWhen: `blockPlaced:${block}`,
})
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

const MOVES = [S.forward, S.back, S.arcLeft, S.arcRight, S.spinLeft]

/** Shared by every model; its PDF pages are the same in each model's booklet. */
export const starter: ModelPack = {
  id: 'gettingStarted',
  nameKey: 'starter.name',
  setNumber: '17101',
  readiness: 'ready',
  manual: 'AutoBuilder',
  book: 1,
  glyph: 'starter',
  portMap: {
    A: 'starter.port.A',
    B: 'starter.port.B',
    C: 'starter.port.C',
    D: 'starter.port.D',
  },
  composites,
  blocks,
  labels: {
    [S.onNear]: 'block.starterOnNear',
    [S.wait]: 'block.starterWait',
    [S.forward]: 'block.starterForward',
    [S.back]: 'block.starterBack',
    [S.arcLeft]: 'block.starterArcLeft',
    [S.arcRight]: 'block.starterArcRight',
    [S.spinLeft]: 'block.starterSpinLeft',
    [S.turnRight]: 'block.starterTurnRight',
    [S.escape]: 'block.starterEscape',
    [S.propeller]: 'block.starterPropeller',
    [S.propStart]: 'block.starterPropStart',
    [S.turbo]: 'block.starterTurbo',
    [S.hello]: 'block.starterHello',
    [S.toot]: 'block.starterToot',
    [S.beepBeep]: 'block.starterBeepBeep',
  },
  themes: [{ id: 'start', titleKey: 'starter.theme' }],
  milestones: [
    {
      id: 'drive',
      theme: 'start',
      titleKey: 'starter.drive.title',
      glyph: 'starter-forward',
      build: {
        pdfPages: [11, 24],
        steps: [1, 14],
        checkpointPages: [25, 29],
        before: { pdfPages: [6, 10], steps: [1, 5], textKey: 'starter.drive.before' },
      },
      activity: {
        palette: withLimits(['start', ...MOVES], { start: 1 }),
        premade: emptyPremade(),
        goalKey: 'starter.drive.goal',
        winKey: 'starter.drive.win',
        goal: { requires: [S.forward, S.arcRight], mustRun: [S.arcRight] },
        tutorial: [
          { textKey: 'starter.drive.t1', pictogram: { kind: 'model' }, advanceWhen: 'tap' },
          drag('starter.drive.start', 'start'),
          drag('starter.drive.t2', S.forward),
          play('starter.drive.t3'),
          drag('starter.drive.t4', S.arcRight),
          play('starter.drive.t5'),
        ],
      },
    },
    {
      id: 'sensor',
      theme: 'start',
      titleKey: 'starter.sensor.title',
      glyph: 'starter-escape',
      activity: {
        palette: withLimits([S.onNear, 'onColor', ...MOVES, S.escape, S.turnRight, 'playSound'], {
          [S.onNear]: 1,
          onColor: 1,
        }),
        premade: emptyPremade(),
        goalKey: 'starter.sensor.goal',
        winKey: 'starter.sensor.win',
        goal: { requires: [S.onNear, S.escape], mustRun: [S.escape] },
        tutorial: [
          drag('starter.sensor.t1', S.onNear),
          drag('starter.sensor.t2', S.escape),
          play('starter.sensor.t3'),
          { textKey: 'starter.sensor.t4', pictogram: { kind: 'hand' }, advanceWhen: 'tap' },
        ],
      },
    },
    {
      id: 'strips',
      theme: 'start',
      titleKey: 'starter.strips.title',
      glyph: 'starter-propeller',
      activity: {
        palette: [
          'start',
          ...MOVES,
          S.turnRight,
          S.escape,
          S.propeller,
          S.propStart,
          S.turbo,
          S.hello,
          S.toot,
          S.beepBeep,
          'playSound',
          S.wait,
          S.onNear,
        ],
        premade: emptyPremade(),
        goalKey: 'starter.strips.goal',
        winKey: 'starter.strips.win',
        goal: { requires: [S.propeller, S.forward], mustRun: [S.propeller, S.forward] },
        tutorial: [
          drag('starter.strips.t1', 'start'),
          append('starter.strips.t2', S.propeller),
          {
            textKey: 'starter.strips.t3',
            pictogram: { kind: 'drag', block: 'start' },
            highlight: 'palette:start',
            advanceWhen: 'stripAdded',
          },
          append('starter.strips.t4', S.forward),
          play('starter.strips.t5'),
          {
            textKey: 'starter.strips.t6',
            pictogram: { kind: 'block', block: 'start' },
            highlight: 'block:start',
            advanceWhen: 'tap',
          },
        ],
      },
    },
  ],
}
