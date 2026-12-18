// The Cat model pack (set 17101, building instructions: the "Frankie the Cat" manual).
//
// Port map, read from the PDF's cable steps: C = colour & distance sensor low in the head, at the
// nose, looking forward; D = external motor in the head that moves the face (eyes and ears); A =
// the hub motor that swings the tail through a 40-tooth gear and a bevel pair; B = the hub motor
// that turns the hind-leg cranks (sit and stand, 12:24 gears). The hub is the cat's body, so its
// tilt sensor feels how the cat is held, and a pat on the back is a tap the hub feels.
//
// Places count from the calibration, which drives each motor into its end stop. The cat grows in
// three builds: the first has only the face motor, the second adds the tail, the third the legs. A
// mood that moves all of them has a version for the smaller builds, under its own type.
import { withLimits } from '../palette'
import type { MessageKey } from '../../i18n'
import { Color, Orientation } from '../../lwp3/constants'
import {
  BASIC_BLOCK_TYPES,
  type BlockDef,
  type ParamDef,
  type RunContext,
  type SensorSnapshot,
} from '../../program/blocks'
import { PROGRAM_VERSION, type Block, type Program } from '../../program/types'
import type { AutoCalibration, AutoMove, Milestone, ModelPack, TutorialStep } from '../types'
import { moveToPosition, type ModelMotor } from './move'
import { waitNearBlock } from './waits'

// --- values ----------------------------------------------------------------------

/** 1: positive places are the motor's own positive degrees. // not yet checked on a hub */
export const EYES_DIRECTION = 1
/** As EYES_DIRECTION. // not yet checked on a hub */
export const TAIL_DIRECTION = 1
/** As EYES_DIRECTION. // not yet checked on a hub */
export const LEGS_DIRECTION = 1

export const EYES: ModelMotor = { letter: 'D', dir: EYES_DIRECTION }
export const TAIL: ModelMotor = { letter: 'A', dir: TAIL_DIRECTION, maxPower: 50 }
export const LEGS: ModelMotor = { letter: 'B', dir: LEGS_DIRECTION }

/** Motor degrees of a place of the eyes, 0 (left) to 100. */
export const eyesDeg = (place: number) => place * 2.4
/** Motor degrees of a place of the tail, -100 to 100; 0 is the middle. */
export const tailDeg = (place: number) => place * 1.2
/** Motor degrees of a height of the legs, 0 (sits) to 100 (stands). */
export const legsDeg = (height: number) => (100 - height) * 1.5 + 30

/** Places of the eyes. Left and right are both on one side of straight ahead. */
export const LOOK_LEFT = 0
export const LOOK_RIGHT = 40
export const LOOK_AHEAD = 90
/** Where the eyes wait after the calibration. */
export const EYES_REST = 20
export const SIT = 0
export const STAND = 100
/** Default speed of every move, in %. */
export const MOVE_SPEED = 50

/** Seconds without a moving motor before the cat feels left alone. */
export const IDLE_S = 4

export const BOTTLE_COLORS: readonly number[] = [Color.Red]
export const CANDLE_COLORS: readonly number[] = [Color.Yellow]
/** A white brick is the cat's fish. */
export const FOOD_COLORS: readonly number[] = [Color.White]

/** Party song: seconds from one tail swing to the next. */
export const SONG_BEAT_S = 0.47

/** How often the wait blocks read the sensors, in ms. */
const POLL_MS = 100
/** A step of a loop shorter than this was not a real move (no motor): wait instead of spinning. */
const MIN_STEP_MS = 50

// --- block types -------------------------------------------------------------------

export const T = {
  lookLeft: 'catLookLeft',
  lookRight: 'catLookRight',
  lookAhead: 'catLookAhead',
  twitch: 'catTwitch',
  tailWag: 'catTailWag',
  tailFlick: 'catTailFlick',
  sitDown: 'catSitDown',
  standUp: 'catStandUp',
  onBottle: 'catOnBottle',
  onCandle: 'catOnCandle',
  onHeadUp: 'catOnHeadUp',
  onTailUp: 'catOnTailUp',
  onBack: 'catOnBack',
  onPet: 'catOnPet',
  onIdle: 'catOnIdle',
  // first build: only the face moves
  smile: 'catSmile',
  grumble: 'catGrumble',
  sip: 'catSip',
  tootFace: 'catTootFace',
  // second build: face and tail
  happyTail: 'catHappyTail',
  hissTail: 'catHissTail',
  purrTail: 'catPurrTail',
  napTail: 'catNapTail',
  tootTail: 'catTootTail',
  // moods of the whole cat (grumpy, drink, eat and blow do not move the legs)
  toot: 'catToot',
  happy: 'catHappy',
  grumpy: 'catGrumpy',
  cross: 'catCross',
  hiss: 'catHiss',
  purr: 'catPurr',
  nap: 'catNap',
  drink: 'catDrink',
  blow: 'catBlow',
  song: 'catSong',
  // later themes
  surprised: 'catSurprised',
  sad: 'catSad',
  lookAround: 'catLookAround',
  eat: 'catEat',
  waitFood: 'catWaitFood',
  waitCuddle: 'catWaitCuddle',
  harp: 'catHarp',
  bandIntro: 'catBandIntro',
  bandLoop: 'catBandLoop',
  solo: 'catSolo',
  sing: 'catSing',
  jam: 'catJam',
  // look after your cat
  excited: 'catExcited',
  waitBottle: 'catWaitBottle',
  waitSleepy: 'catWaitSleepy',
  waitNear: 'catWaitNear',
} as const

// --- steps -----------------------------------------------------------------------

let bid = 0
/** A premade block with a stable id. */
const b = (type: string, params: Block['params'] = {}, children?: Block[]): Block => ({
  id: `cb${++bid}`,
  type,
  params,
  ...(children ? { children } : {}),
})

/** One step of a part of the cat. Steps of one list run in turn, lists run side by side. */
type Step = (ctx: RunContext) => Promise<void>

const eyes =
  (place: number, speed: number): Step =>
  (ctx) =>
    moveToPosition(ctx, EYES, eyesDeg(place), speed)
const tail =
  (place: number, speed: number): Step =>
  (ctx) =>
    moveToPosition(ctx, TAIL, tailDeg(place), speed)
const legs =
  (height: number, speed: number): Step =>
  (ctx) =>
    moveToPosition(ctx, LEGS, legsDeg(height), speed)
const pause =
  (seconds: number): Step =>
  (ctx) =>
    ctx.sleep(seconds * 1000)
const say =
  (sound: string): Step =>
  (ctx) =>
    ctx.playSound(sound, true)
const times = (n: number, ...steps: Step[]): Step[] => Array.from({ length: n }, () => steps).flat()

async function inTurn(ctx: RunContext, steps: readonly Step[], ended = () => false) {
  for (const step of steps) {
    if (ended()) return
    await step(ctx)
  }
}

const together = async (ctx: RunContext, ...parts: readonly Step[][]) => {
  await Promise.all(parts.map((steps) => inTurn(ctx, steps)))
}

/** Repeats the steps until `ended`, but runs them once at least. */
async function loopUntil(ctx: RunContext, ended: () => boolean, steps: readonly Step[]) {
  for (let first = true; first || !ended(); first = false)
    for (const step of steps) {
      if (!first && ended()) return
      const t0 = Date.now()
      await step(ctx)
      if (Date.now() - t0 < MIN_STEP_MS) await ctx.sleep(MIN_STEP_MS)
    }
}

/** A sound, with loops that go on as long as it plays, and steps that run once beside it. */
async function whileSound(ctx: RunContext, sound: string, loops: Step[][], once: Step[] = []) {
  let done = false
  await Promise.all([
    ctx.playSound(sound, true).then(() => {
      done = true
    }),
    inTurn(ctx, once),
    ...loops.map((steps) => loopUntil(ctx, () => done, steps)),
  ])
}

/** A whole number from min to max. */
const pick = (ctx: RunContext, min: number, max: number) =>
  min + Math.min(max - min, Math.floor(ctx.random() * (max - min + 1)))

// --- blocks ------------------------------------------------------------------------

const powerParam: ParamDef = {
  name: 'speed',
  kind: 'power',
  default: MOVE_SPEED,
  min: 1,
  max: 100,
  step: 1,
}
const tuneParam = (min: number, max: number): ParamDef => ({
  name: 'tune',
  kind: 'pick',
  default: min,
  min,
  max,
  step: 1,
})

/** A model block that runs its own moves. */
const own = (
  type: string,
  iconId: string,
  run: (ctx: RunContext, num: (name: string) => number) => Promise<void>,
  more: Partial<BlockDef> = {},
): BlockDef => ({
  type,
  category: 'model',
  iconId,
  params: [],
  isTrigger: false,
  run: (ctx, p) => run(ctx, (name) => Number(p[name] ?? 0)),
  ...more,
})

/** A mood: every list of steps runs side by side. */
const mood = (type: string, iconId: string, ...parts: Step[][]) =>
  own(type, iconId, (ctx) => together(ctx, ...parts))

const lookBlock = (type: string, iconId: string, place: number) =>
  own(type, iconId, (ctx, n) => eyes(place, n('speed'))(ctx), { params: [powerParam] })

const trigger = (
  type: string,
  iconId: string,
  def: NonNullable<BlockDef['trigger']>,
): BlockDef => ({
  type,
  category: 'trigger',
  iconId,
  params: [],
  isTrigger: true,
  trigger: def,
  run: async () => undefined,
})

type Test = (s: SensorSnapshot) => boolean
const sees =
  (colors: readonly number[]): Test =>
  (s) =>
    s.color !== null && colors.includes(s.color)
export const seesBottle = sees(BOTTLE_COLORS)
export const seesCandle = sees(CANDLE_COLORS)
export const seesFood = sees(FOOD_COLORS)
export const headUp: Test = (s) => s.orientation === Orientation.Forward
export const tailUp: Test = (s) => s.orientation === Orientation.Backward
export const onItsBack: Test = (s) => s.orientation === Orientation.UpsideDown

const onColors = (type: string, iconId: string, test: Test) =>
  trigger(type, iconId, { kind: 'sensor', sensorMode: 'color', test })
const onPose = (type: string, iconId: string, test: Test) =>
  trigger(type, iconId, { kind: 'sensor', usesOrientation: true, test })

/**
 * Asks for something (a sound and moves, again and again after a random gap) until the test on
 * the sensors passes; then it stops after the move it is in.
 */
const askBlock = (
  type: string,
  iconId: string,
  test: Test,
  reads: Pick<BlockDef, 'sensorMode' | 'usesOrientation'>,
  /** The gap between two rounds, in tenths of a second. */
  gap: readonly [min: number, max: number],
  sound: Step[],
  ...parts: Step[][]
) =>
  own(
    type,
    iconId,
    async (ctx) => {
      let seen = false
      const ended = () => seen
      const watch = (async () => {
        while (!test(ctx.sensor())) await ctx.sleep(POLL_MS)
        seen = true
      })()
      const ask = async () => {
        while (!seen) {
          await Promise.all([
            Promise.race([inTurn(ctx, sound, ended), watch]),
            ...parts.map((steps) => inTurn(ctx, steps, ended)),
          ])
          if (!seen) await Promise.race([ctx.sleep(pick(ctx, ...gap) * 100), watch])
        }
      }
      await Promise.all([watch, ask()])
    },
    reads,
  )

// --- moods --------------------------------------------------------------------------

const smileEyes = [eyes(20, 50), eyes(60, 50), eyes(40, 50)]
const happyTail = [tail(-100, 50), tail(100, 50)]
const grumpyEyes = [eyes(80, 50), pause(0.2), eyes(40, 50)]
const sipEyes = times(3, eyes(60, 20), eyes(90, 30))
const laps = times(3, say('lap'))
const tootEyes = [pause(0.1), eyes(20, 50), pause(0.5), eyes(50, 50)]
const tootTail = [tail(-40, 100), tail(40, 100), tail(0, 100)]
const purrs = times(2, say('purr'))
const purrTail = [...times(2, tail(100, 20), tail(-100, 20)), tail(100, 20), tail(0, 20)]
const purrEyes = [...times(3, eyes(95, 15), eyes(75, 15)), eyes(50, 20)]
const snores = times(2, say('snore'))
const napTail = [pause(0.2), ...times(2, tail(-40, 15), pause(0.5), tail(40, 15), pause(0.5))]
const napEyes = times(2, eyes(100, 10), pause(0.5), eyes(80, 10), pause(0.5))

/** Two ways to hiss, picked at random: a pounce, or a shivering tail. */
const hissBlock = (type: string, iconId: string, withLegs: boolean) =>
  own(type, iconId, (ctx) =>
    pick(ctx, 1, 4) <= 2
      ? together(
          ctx,
          [say('hiss')],
          [eyes(10, 100), pause(0.4), eyes(50, 100)],
          [tail(100, 100), tail(-100, 100)],
          withLegs ? [legs(100, 100), legs(0, 50), legs(50, 100)] : [],
        )
      : together(
          ctx,
          [say('growl')],
          [eyes(90, 100), pause(0.4), eyes(50, 100)],
          times(3, tail(20, 100), tail(-20, 100)),
          withLegs ? [legs(100, 100)] : [],
        ),
  )

/** One or two rounds of small random moves, sometimes with a sound. */
async function lookAround(ctx: RunContext) {
  const r = (min: number, max: number) => pick(ctx, min, max)
  const sound = ['meow', 'meow-low', 'meow-high', 'meow'][r(0, 6)]
  const eyesPart = () => {
    const way = r(1, 3)
    if (way === 1)
      return [eyes(r(20, 50), r(10, 60)), pause(r(1, 10) / 10), eyes(r(50, 70), r(10, 60))]
    if (way === 2)
      return Array.from({ length: r(2, 3) }, () => [
        eyes(r(0, 100), r(10, 60)),
        pause(r(1, 10) / 10),
      ]).flat()
    return []
  }
  const tailPart = () =>
    r(1, 2) === 1
      ? Array.from({ length: r(2, 5) }, () => tail(r(-100, 100), r(10, 80)))
      : [tail(r(-100, 0), r(20, 30)), tail(r(0, 100), r(20, 30))]
  const legsPart = () => {
    const way = r(1, 5)
    if (way === 1) return [legs(r(0, 100), r(20, 50))]
    if (way === 2)
      return Array.from({ length: r(1, 2) }, () => [
        legs(r(0, 100), r(20, 50)),
        pause(r(1, 10) / 10),
      ]).flat()
    return []
  }
  const moves = async () => {
    for (let i = r(1, 2); i > 0; i--) {
      await together(ctx, eyesPart(), tailPart(), legsPart())
      await ctx.sleep(200)
    }
  }
  await Promise.all([sound ? ctx.playSound(sound, true) : undefined, moves()])
}

/** The party song: the tail keeps the beat, the eyes dance and the cat jumps up at the end. */
async function partySong(ctx: RunContext) {
  await eyes(30, 25)(ctx)
  await tail(0, 50)(ctx)
  await legs(SIT, 50)(ctx)
  await ctx.sleep(200)
  const t0 = Date.now()
  const at = (seconds: number): Step => {
    return (c) => c.sleep(Math.max(0, t0 + seconds * 1000 - Date.now()))
  }
  const dance = [eyes(55, 100), eyes(35, 100), eyes(100, 25), eyes(60, 25), eyes(15, 60)]
  // The eyes start on the 1st, 4th, 7th and 10th swing to the right.
  const swing = (n: number) => (n - 1) * 2 * SONG_BEAT_S
  let done = false
  const keepBeat = async () => {
    for (let n = 0; !done; n++) {
      await at(n * SONG_BEAT_S)(ctx)
      const t = Date.now()
      await tail(n % 2 ? -100 : 100, 50)(ctx)
      if (Date.now() - t < MIN_STEP_MS) await ctx.sleep(MIN_STEP_MS)
    }
  }
  const show = together(
    ctx,
    // Our tune is half as long as the dance.
    times(2, say('party-tune')),
    [
      ...dance,
      eyes(50, 25),
      at(swing(4)),
      ...dance,
      eyes(50, 25),
      at(swing(7)),
      ...dance,
      eyes(100, 20),
      eyes(40, 20),
      at(swing(10) + 0.4),
      ...dance,
      ...times(3, eyes(15, 100), eyes(45, 100)),
    ],
    [at(swing(10) + 2), ...times(3, legs(STAND, 50), legs(SIT, 50))],
  ).then(() => {
    done = true
  })
  await Promise.all([show, keepBeat()])
}

// --- music ----------------------------------------------------------------------------

/** A mouth-organ tune: what it plays (our own riffs, one after another) and how the cat sways. */
interface Tune {
  sounds: readonly string[]
  eyes: readonly Step[]
  tail: readonly Step[]
}

/** The short tunes, 0 to 5. */
export const TUNES: readonly Tune[] = [
  {
    sounds: ['harp-1'],
    eyes: [eyes(100, 10), pause(0.1), eyes(50, 10)],
    tail: [tail(100, 10), pause(0.1), tail(0, 10)],
  },
  {
    sounds: ['harp-2'],
    eyes: [eyes(10, 60), eyes(90, 20), eyes(50, 50)],
    tail: [tail(100, 100), tail(-100, 50), tail(0, 20)],
  },
  {
    sounds: ['harp-3'],
    eyes: [eyes(0, 70), eyes(70, 20), eyes(50, 50)],
    tail: [tail(-100, 100), tail(100, 50), tail(0, 20)],
  },
  {
    sounds: ['harp-1', 'harp-2'],
    eyes: [eyes(10, 100), pause(0.1), eyes(70, 15), eyes(50, 50)],
    tail: [...times(2, tail(25, 100), tail(-25, 100)), tail(0, 100)],
  },
  {
    sounds: ['harp-2', 'harp-3'],
    eyes: [eyes(0, 50), pause(0.5), eyes(80, 30), eyes(50, 30)],
    tail: [tail(100, 100), pause(0.5), tail(-40, 25), tail(0, 25)],
  },
  {
    sounds: ['harp-3', 'harp-1'],
    eyes: [eyes(0, 50), ...times(2, eyes(30, 100), eyes(10, 100)), eyes(50, 30)],
    tail: [tail(100, 100), pause(0.3), tail(-100, 100), pause(0.3), tail(0, 100)],
  },
]

/** The solos, 1 to 6. */
export const SOLOS: readonly Tune[] = [
  {
    sounds: ['harp-solo'],
    eyes: [
      eyes(100, 20),
      eyes(65, 20),
      eyes(40, 10),
      ...times(3, eyes(70, 100), eyes(60, 100)),
      eyes(90, 20),
      eyes(50, 50),
    ],
    tail: [pause(3), tail(100, 100), tail(-100, 100), tail(0, 100)],
  },
  {
    sounds: ['harp-2', 'harp-1'],
    eyes: [eyes(100, 20), eyes(0, 10), pause(0.3), eyes(100, 100), eyes(50, 50)],
    tail: [tail(100, 10), tail(-100, 10), tail(100, 10), tail(0, 10)],
  },
  {
    sounds: ['harp-3', 'harp-2'],
    eyes: [pause(0.25), eyes(80, 100), eyes(50, 100), eyes(100, 100), eyes(0, 10), eyes(50, 10)],
    tail: [pause(0.2), tail(50, 25), tail(-50, 25), tail(50, 25), tail(0, 25)],
  },
  {
    sounds: ['harp-1', 'harp-3'],
    eyes: [
      eyes(30, 100),
      eyes(100, 16),
      eyes(60, 50),
      pause(0.1),
      eyes(100, 50),
      eyes(50, 15),
      eyes(100, 10),
      eyes(40, 100),
      eyes(60, 100),
      eyes(50, 100),
    ],
    tail: [],
  },
  {
    sounds: ['harp-1', 'harp-2', 'harp-3'],
    eyes: [
      eyes(0, 50),
      eyes(70, 15),
      eyes(35, 100),
      pause(0.1),
      eyes(100, 15),
      eyes(0, 100),
      eyes(50, 50),
    ],
    tail: [
      ...times(2, tail(50, 25), tail(-50, 25)),
      pause(0.1),
      tail(100, 10),
      tail(-100, 30),
      tail(0, 50),
    ],
  },
  {
    sounds: ['harp-3', 'harp-2', 'harp-1'],
    eyes: [
      eyes(100, 100),
      eyes(60, 50),
      eyes(80, 50),
      eyes(20, 20),
      pause(0.4),
      eyes(50, 40),
      eyes(0, 100),
      eyes(100, 20),
      eyes(50, 20),
    ],
    tail: [
      tail(50, 20),
      tail(-50, 20),
      tail(50, 20),
      tail(-100, 10),
      pause(0.1),
      tail(100, 15),
      tail(-50, 10),
      tail(0, 50),
    ],
  },
]

const playTune = async (ctx: RunContext, tune: Tune | undefined) => {
  if (tune) await together(ctx, tune.sounds.map(say), [...tune.eyes], [...tune.tail])
}

/** The solo for the colour at the nose (jam along). */
export const soloForColor = (color: number | null) =>
  color === Color.Red
    ? 1
    : color === Color.Green
      ? 2
      : color === Color.Blue
        ? 3
        : color === Color.Yellow
          ? 6
          : 5

// --- the blocks ------------------------------------------------------------------------

const blocks: BlockDef[] = [
  lookBlock(T.lookLeft, 'cat-look-left', LOOK_LEFT),
  lookBlock(T.lookRight, 'cat-look-right', LOOK_RIGHT),
  lookBlock(T.lookAhead, 'cat-look-ahead', LOOK_AHEAD),
  // The twitch and the flick are our own.
  mood(T.twitch, 'cat-twitch', [eyes(60, 30), eyes(LOOK_AHEAD, 30)]),
  own(
    T.tailWag,
    'cat-tail-wag',
    (ctx, n) => inTurn(ctx, [tail(100, n('speed')), tail(-100, n('speed'))]),
    { params: [powerParam] },
  ),
  mood(T.tailFlick, 'cat-tail-flick', [tail(50, 100), tail(0, 100)]),
  mood(T.sitDown, 'cat-sit', [legs(SIT, MOVE_SPEED)]),
  mood(T.standUp, 'cat-stand', [legs(STAND, MOVE_SPEED)]),
  onColors(T.onBottle, 'cat-bottle', seesBottle),
  onColors(T.onCandle, 'cat-candle', seesCandle),
  onPose(T.onHeadUp, 'cat-head-up', headUp),
  onPose(T.onTailUp, 'cat-tail-up', tailUp),
  onPose(T.onBack, 'cat-on-back', onItsBack),
  trigger(T.onPet, 'cat-pet', { kind: 'tap' }),
  trigger(T.onIdle, 'cat-idle', { kind: 'idle', seconds: IDLE_S }),

  // first build
  own(T.smile, 'cat-smile', (ctx) => whileSound(ctx, 'meow', [smileEyes])),
  mood(T.grumble, 'cat-grumble', [say('growl')], grumpyEyes),
  mood(T.sip, 'cat-sip', laps, sipEyes),
  mood(T.tootFace, 'cat-toot', [say('toot')], tootEyes),

  // second build
  own(T.happyTail, 'cat-happy', (ctx) => whileSound(ctx, 'meow', [smileEyes, happyTail])),
  hissBlock(T.hissTail, 'cat-hiss', false),
  mood(T.purrTail, 'cat-purr', purrs, purrTail, purrEyes),
  mood(T.napTail, 'cat-nap', snores, napTail, napEyes),
  mood(T.tootTail, 'cat-toot', [say('toot')], tootTail, tootEyes),

  // the whole cat
  mood(T.toot, 'cat-toot', [say('toot')], tootTail, tootEyes, [
    legs(SIT, 75),
    pause(0.6),
    legs(STAND, 50),
  ]),
  own(T.happy, 'cat-happy', (ctx) =>
    whileSound(ctx, 'meow', [smileEyes, happyTail], [legs(SIT, 50)]),
  ),
  mood(T.grumpy, 'cat-grumpy', [say('growl')], grumpyEyes, [
    tail(50, 100),
    tail(-50, 100),
    tail(0, 50),
  ]),
  mood(
    T.cross,
    'cat-cross',
    [say('hiss')],
    [eyes(90, 100), eyes(70, 100), eyes(90, 100)],
    times(2, legs(50, 100), legs(SIT, 100)),
  ),
  hissBlock(T.hiss, 'cat-hiss', true),
  mood(T.purr, 'cat-purr', purrs, purrTail, purrEyes, [legs(STAND, 40)]),
  own(T.nap, 'cat-nap', (ctx) =>
    together(ctx, snores, napTail, napEyes, [
      legs(SIT, 20),
      pause(1.5),
      // Now and then a leg twitches in a dream.
      ...(pick(ctx, 1, 10) === 1 ? [legs(50, 75), legs(SIT, 75)] : []),
    ]),
  ),
  mood(T.drink, 'cat-drink', laps, sipEyes, times(2, tail(100, 30), tail(-100, 30))),
  mood(
    T.blow,
    'cat-blow',
    [say('blow')],
    [eyes(80, 100), eyes(90, 30), eyes(80, 30)],
    [tail(-30, 30), tail(30, 30), tail(-30, 30)],
  ),
  own(T.song, 'cat-song', partySong),

  // later themes
  mood(
    T.surprised,
    'cat-surprised',
    [say('meow-high')],
    [eyes(0, 100), pause(0.1), eyes(50, 30), pause(0.1), eyes(20, 30)],
    times(2, legs(SIT, 100), legs(30, 100)),
    [tail(100, 100), pause(0.6), tail(0, 20)],
  ),
  mood(
    T.sad,
    'cat-sad',
    [say('meow-low')],
    [eyes(20, 15), pause(0.2), eyes(50, 20)],
    [legs(50, 10), legs(SIT, 10)],
  ),
  own(T.lookAround, 'cat-look-around', lookAround),
  mood(
    T.eat,
    'cat-eat',
    times(3, say('munch')),
    times(3, eyes(60, 20), eyes(90, 50)),
    times(2, tail(100, 50), tail(-100, 50)),
  ),
  mood(
    T.excited,
    'cat-excited',
    [pause(0.2), say('meow-high')],
    [...times(2, eyes(30, 100), eyes(50, 100)), eyes(30, 100)],
    [tail(50, 100), tail(-50, 100), tail(50, 50), tail(0, 100)],
    times(2, legs(STAND, 100), legs(SIT, 100)),
  ),

  // music
  own(T.harp, 'cat-harp', (ctx, n) => playTune(ctx, TUNES[Math.round(n('tune'))]), {
    params: [tuneParam(0, TUNES.length - 1)],
  }),
  own(T.solo, 'cat-solo', (ctx, n) => playTune(ctx, SOLOS[Math.round(n('tune')) - 1]), {
    params: [tuneParam(1, SOLOS.length)],
  }),
  own(T.jam, 'cat-jam', (ctx) => playTune(ctx, SOLOS[soloForColor(ctx.sensor().color) - 1]), {
    sensorMode: 'color',
  }),
  mood(T.bandIntro, 'cat-band-intro', [say('band-intro')]),
  mood(T.bandLoop, 'cat-band', [say('band-loop')]),
  own(T.sing, 'cat-sing', (ctx) => {
    const speed = () => pick(ctx, 10, 100)
    return whileSound(ctx, 'blues-song', [
      [(c) => eyes(pick(c, 0, 100), speed())(c)],
      [(c) => tail(pick(c, -100, 0), speed())(c), (c) => tail(pick(c, 0, 100), speed())(c)],
    ])
  }),

  // waiting for you
  askBlock(
    T.waitFood,
    'cat-wait-food',
    seesFood,
    { sensorMode: 'color' },
    [1, 40],
    [say('meow-high')],
    [eyes(50, 100), eyes(0, 100)],
    [legs(40, 30), legs(SIT, 30)],
  ),
  askBlock(
    T.waitCuddle,
    'cat-wait-cuddle',
    headUp,
    { usesOrientation: true },
    [1, 35],
    [say('meow')],
    [eyes(30, 20), pause(0.2), ...times(2, eyes(50, 100), eyes(30, 100))],
    times(3, legs(40, 80), legs(SIT, 80)),
    [tail(-100, 100), tail(100, 100), tail(0, 100)],
  ),
  askBlock(
    T.waitBottle,
    'cat-wait-bottle',
    seesBottle,
    { sensorMode: 'color' },
    [1, 40],
    [say('meow-low')],
    [tail(-50, 100), tail(50, 100), tail(0, 100)],
    [legs(50, 50)],
  ),
  askBlock(
    T.waitSleepy,
    'cat-wait-sleepy',
    onItsBack,
    { usesOrientation: true },
    [10, 60],
    [pause(0.2), say('snore')],
    [eyes(40, 5), eyes(85, 100)],
    [legs(SIT, 50)],
  ),
  waitNearBlock(T.waitNear, 'cat-wait-near'),
]

/** Blocks that only stand in for a bigger one while the cat is not finished. */
const SMALL_CAT: readonly string[] = [
  T.tootFace,
  T.happyTail,
  T.hissTail,
  T.purrTail,
  T.napTail,
  T.tootTail,
]

// --- activities ----------------------------------------------------------------------

const emptyPremade = (): Program => ({ version: PROGRAM_VERSION, strips: [] })

/** The face runs gently into its stop. */
const eyesMove: AutoMove = {
  port: 'D',
  dir: EYES_DIRECTION,
  speed: -25,
  seconds: 1,
  maxPower: 100,
  stopIs: -10,
  rest: { goTo: eyesDeg(EYES_REST), speed: 50 },
}
const tailMove: AutoMove = {
  port: 'A',
  dir: TAIL_DIRECTION,
  speed: -50,
  seconds: 1,
  maxPower: 30,
  stopIs: -200,
  rest: { goTo: tailDeg(0), speed: 50 },
}
const legsMove: AutoMove = {
  port: 'B',
  dir: LEGS_DIRECTION,
  speed: 35,
  seconds: 1,
  maxPower: 50,
  stopIs: 300,
  rest: { goTo: legsDeg(SIT), speed: 50 },
}

/** How light a pat counts as petting. */
const TAP_SENSITIVITY = 1

/** First build: the face alone; also checks that it turns all the way. */
export const eyesCalibration: AutoCalibration = {
  titleKey: 'cat.cal.title',
  textKey: 'cat.cal.face',
  auto: [{ ...eyesMove, check: { goTo: eyesDeg(100), speed: 50, atLeast: 200 } }],
}
/** Second build: the face, then the tail; also checks that the tail swings. */
export const tailCalibration: AutoCalibration = {
  titleKey: 'cat.cal.title',
  textKey: 'cat.cal.tail',
  tapSensitivity: TAP_SENSITIVITY,
  auto: [eyesMove, { ...tailMove, check: { goTo: tailDeg(100), speed: 50, atLeast: 100 } }],
}
/** The first time with legs: the cat ends standing. */
export const legsCalibration: AutoCalibration = {
  titleKey: 'cat.cal.title',
  textKey: 'cat.cal.text',
  tapSensitivity: TAP_SENSITIVITY,
  auto: [eyesMove, tailMove, { ...legsMove, rest: { goTo: legsDeg(STAND), speed: 50 } }],
}
/** Every activity with the finished cat. */
export const fullCalibration: AutoCalibration = {
  titleKey: 'cat.cal.title',
  textKey: 'cat.cal.text',
  tapSensitivity: TAP_SENSITIVITY,
  auto: [eyesMove, tailMove, legsMove],
}

const drag = (textKey: MessageKey, block: string): TutorialStep => ({
  textKey,
  pictogram: { kind: 'drag', block },
  highlight: `palette:${block}`,
  advanceWhen: `blockPlaced:${block}`,
})
const append = (textKey: MessageKey, block: string): TutorialStep => ({
  textKey,
  pictogram: { kind: 'drag', block },
  highlight: 'lastStripEnd',
  advanceWhen: `blockPlaced:${block}`,
})
const play = (textKey: MessageKey): TutorialStep => ({
  textKey,
  pictogram: { kind: 'play' },
  highlight: 'play',
  advanceWhen: 'played',
})
const note = (textKey: MessageKey, pictogram: TutorialStep['pictogram']): TutorialStep => ({
  textKey,
  ...(pictogram ? { pictogram } : {}),
  advanceWhen: 'tap',
})

const LOOKS = [T.lookLeft, T.lookRight, T.lookAhead]
const MOODS = [T.surprised, T.purr, T.grumpy, T.hiss, T.happy, T.nap, T.lookAround, T.sad]

/** A card for an activity that cannot be offered yet: shown, never unlocked. */
const later = (id: string, theme: string, titleKey: MessageKey, glyph: string, soon = false) =>
  ({
    id,
    theme,
    titleKey,
    glyph,
    comingLater: true,
    ...(soon ? { laterKey: 'cat.laterSoon.hint' as MessageKey } : {}),
    activity: { goalKey: soon ? 'cat.laterSoon.goal' : 'cat.later.goal', tutorial: [] },
  }) satisfies Milestone

const tapBlock = (textKey: MessageKey, block: string): TutorialStep => ({
  textKey,
  pictogram: { kind: 'tapBlock', block },
  highlight: `block:${block}`,
  advanceWhen: `paramSet:${block}`,
})
const POSES = [T.onTailUp, T.onHeadUp, T.onBack, T.onPet]

export const cat: ModelPack = {
  id: 'cat',
  nameKey: 'model.cat',
  setNumber: '17101',
  readiness: 'testing',
  manual: 'Frankie the Cat',
  book: 2,
  glyph: 'cat',
  requires: 'gettingStarted',
  portMap: {
    A: 'cat.port.A',
    B: 'cat.port.B',
    C: 'cat.port.C',
    D: 'cat.port.D',
  },
  composites: [],
  blocks,
  labels: {
    [T.lookLeft]: 'block.catLookLeft',
    [T.lookRight]: 'block.catLookRight',
    [T.lookAhead]: 'block.catLookAhead',
    [T.twitch]: 'block.catTwitch',
    [T.tailWag]: 'block.catTailWag',
    [T.tailFlick]: 'block.catTailFlick',
    [T.sitDown]: 'block.catSitDown',
    [T.standUp]: 'block.catStandUp',
    [T.onBottle]: 'block.catOnBottle',
    [T.onCandle]: 'block.catOnCandle',
    [T.onHeadUp]: 'block.catOnHeadUp',
    [T.onTailUp]: 'block.catOnTailUp',
    [T.onBack]: 'block.catOnBack',
    [T.onPet]: 'block.catOnPet',
    [T.onIdle]: 'block.catOnIdle',
    [T.smile]: 'block.catSmile',
    [T.grumble]: 'block.catGrumble',
    [T.sip]: 'block.catSip',
    [T.toot]: 'block.catToot',
    [T.tootFace]: 'block.catToot',
    [T.tootTail]: 'block.catToot',
    [T.happyTail]: 'block.catHappy',
    [T.hissTail]: 'block.catHiss',
    [T.purrTail]: 'block.catPurr',
    [T.napTail]: 'block.catNap',
    [T.happy]: 'block.catHappy',
    [T.grumpy]: 'block.catGrumpy',
    [T.cross]: 'block.catCross',
    [T.hiss]: 'block.catHiss',
    [T.purr]: 'block.catPurr',
    [T.nap]: 'block.catNap',
    [T.drink]: 'block.catDrink',
    [T.blow]: 'block.catBlow',
    [T.song]: 'block.catSong',
    [T.surprised]: 'block.catSurprised',
    [T.sad]: 'block.catSad',
    [T.lookAround]: 'block.catLookAround',
    [T.eat]: 'block.catEat',
    [T.waitFood]: 'block.catWaitFood',
    [T.waitCuddle]: 'block.catWaitCuddle',
    [T.waitBottle]: 'block.catWaitBottle',
    [T.waitSleepy]: 'block.catWaitSleepy',
    [T.waitNear]: 'block.catWaitNear',
    [T.excited]: 'block.catExcited',
    [T.harp]: 'block.catHarp',
    [T.bandIntro]: 'block.catBandIntro',
    [T.bandLoop]: 'block.catBandLoop',
    [T.solo]: 'block.catSolo',
    [T.sing]: 'block.catSing',
    [T.jam]: 'block.catJam',
  },
  themes: [
    { id: 'build', titleKey: 'cat.theme.build' },
    { id: 'band', titleKey: 'cat.theme.band' },
    { id: 'play', titleKey: 'cat.theme.play' },
    { id: 'dress', titleKey: 'cat.theme.dress' },
    { id: 'vet', titleKey: 'cat.theme.vet' },
    { id: 'free', titleKey: 'cat.theme.free' },
  ],
  milestones: [
    {
      id: 'bottle',
      theme: 'build',
      titleKey: 'cat.bottle.title',
      glyph: 'cat-bottle',
      build: {
        pdfPages: [34, 212],
        steps: [1, 179],
        checkpointPages: [213, 217],
        newPorts: ['C', 'D'],
        before: { pdfPages: [33, 33], textKey: 'cat.bottle.before' },
        noteKey: 'cat.bottle.note',
      },
      activity: {
        palette: withLimits(
          ['start', T.onBottle, ...LOOKS, T.smile, T.grumble, T.sip, T.tootFace],
          {
            start: 1,
            [T.onBottle]: 1,
          },
        ),
        premade: emptyPremade(),
        goalKey: 'cat.bottle.goal',
        winKey: 'cat.bottle.win',
        goal: { requires: [T.onBottle, T.sip], mustRun: [T.sip] },
        calibration: eyesCalibration,
        tutorial: [
          note('cat.bottle.t1', { kind: 'model' }),
          drag('cat.bottle.t2', T.onBottle),
          append('cat.bottle.t3', T.sip),
          play('cat.bottle.t4'),
          note('cat.bottle.t5', { kind: 'hand' }),
          note('cat.bottle.t6', { kind: 'order', blocks: [T.onBottle, T.sip, T.smile] }),
        ],
      },
    },
    {
      id: 'cuddle',
      theme: 'build',
      titleKey: 'cat.cuddle.title',
      glyph: 'cat-purr',
      build: { pdfPages: [218, 294], steps: [1, 77], checkpointPages: [295, 299], newPorts: ['A'] },
      activity: {
        palette: withLimits(
          [
            'start',
            T.onBottle,
            ...POSES,
            ...LOOKS,
            T.tailWag,
            T.grumpy,
            T.drink,
            T.happyTail,
            T.hissTail,
            T.tootTail,
            T.napTail,
            T.purrTail,
          ],
          {
            start: 1,
            [T.onBottle]: 1,
            [T.onTailUp]: 1,
            [T.onHeadUp]: 1,
            [T.onBack]: 1,
            [T.onPet]: 1,
          },
        ),
        premade: emptyPremade(),
        goalKey: 'cat.cuddle.goal',
        winKey: 'cat.cuddle.win',
        goal: { requires: [T.onPet, T.purrTail], mustRun: [T.purrTail] },
        calibration: tailCalibration,
        tutorial: [
          note('cat.cuddle.t1', { kind: 'model' }),
          drag('cat.cuddle.t2', T.onPet),
          append('cat.cuddle.t3', T.purrTail),
          play('cat.cuddle.t4'),
          note('cat.cuddle.t5', { kind: 'hand' }),
          note('cat.cuddle.t6', { kind: 'order', blocks: [T.onBack, T.napTail] }),
        ],
      },
    },
    {
      id: 'party',
      theme: 'build',
      titleKey: 'cat.party.title',
      glyph: 'cat-song',
      build: {
        pdfPages: [300, 404],
        steps: [1, 105],
        checkpointPages: [405, 409],
        newPorts: ['B'],
        noteKey: 'cat.party.note',
      },
      activity: {
        palette: withLimits(
          [
            'start',
            T.onBottle,
            ...POSES,
            T.onCandle,
            ...LOOKS,
            T.tailWag,
            T.sitDown,
            T.standUp,
            T.grumpy,
            T.drink,
            T.song,
            T.purr,
            T.cross,
            T.hiss,
            T.happy,
            T.nap,
            T.blow,
            T.toot,
          ],
          {
            start: 1,
            [T.onBottle]: 1,
            [T.onTailUp]: 1,
            [T.onHeadUp]: 1,
            [T.onBack]: 1,
            [T.onCandle]: 1,
          },
        ),
        premade: emptyPremade(),
        goalKey: 'cat.party.goal',
        winKey: 'cat.party.win',
        goal: { requires: [T.onCandle, T.blow, T.song], mustRun: [T.song] },
        calibration: legsCalibration,
        tutorial: [
          note('cat.party.t1', { kind: 'model' }),
          drag('cat.party.t2', T.onCandle),
          append('cat.party.t3', T.blow),
          append('cat.party.t4', T.song),
          play('cat.party.t5'),
          note('cat.party.t6', { kind: 'hand' }),
          note('cat.party.t7', { kind: 'order', blocks: ['start', T.sitDown, T.standUp] }),
        ],
      },
    },
    {
      id: 'harp',
      theme: 'band',
      titleKey: 'cat.harp.title',
      glyph: 'cat-harp',
      unlockAfter: 'party',
      activity: {
        palette: ['onColor', T.harp],
        premade: emptyPremade(),
        goalKey: 'cat.harp.goal',
        winKey: 'cat.harp.win',
        goal: { requires: ['onColor', T.harp], mustRun: [T.harp] },
        calibration: fullCalibration,
        tutorial: [
          note('cat.harp.t1', { kind: 'model' }),
          drag('cat.harp.t2', 'onColor'),
          append('cat.harp.t3', T.harp),
          tapBlock('cat.harp.t4', T.harp),
          play('cat.harp.t5'),
          note('cat.harp.t6', { kind: 'hand' }),
          note('cat.harp.t7', { kind: 'order', blocks: ['onColor', T.harp] }),
        ],
      },
    },
    {
      id: 'band',
      theme: 'band',
      titleKey: 'cat.band.title',
      glyph: 'cat-band',
      unlockAfter: 'harp',
      activity: {
        palette: ['start', 'forever', T.bandIntro, T.bandLoop, 'onColor', T.harp, T.solo],
        premade: emptyPremade(),
        goalKey: 'cat.band.goal',
        winKey: 'cat.band.win',
        // A band that plays forever never ends, so the goal has no block that must finish.
        goal: { requires: [T.bandLoop, 'onColor', T.solo] },
        calibration: fullCalibration,
        tutorial: [
          drag('cat.band.t1', 'start'),
          append('cat.band.t2', T.bandIntro),
          append('cat.band.t3', 'forever'),
          drag('cat.band.t4', T.bandLoop),
          drag('cat.band.t5', 'onColor'),
          append('cat.band.t6', T.solo),
          play('cat.band.t7'),
          note('cat.band.t8', { kind: 'hand' }),
        ],
      },
    },
    {
      id: 'sing',
      theme: 'band',
      titleKey: 'cat.sing.title',
      glyph: 'cat-sing',
      unlockAfter: 'band',
      activity: {
        palette: [
          'start',
          'onColor',
          'onDistance',
          T.onHeadUp,
          T.sing,
          T.jam,
          T.solo,
          T.harp,
          T.bandIntro,
          T.bandLoop,
          'forever',
          'repeat',
          'wait',
        ],
        premade: emptyPremade(),
        goalKey: 'cat.sing.goal',
        winKey: 'cat.sing.win',
        goal: { requires: [T.onHeadUp, T.sing], mustRun: [T.sing] },
        calibration: fullCalibration,
        tutorial: [
          note('cat.sing.t1', { kind: 'model' }),
          drag('cat.sing.t2', T.onHeadUp),
          append('cat.sing.t3', T.sing),
          play('cat.sing.t4'),
          note('cat.sing.t5', { kind: 'hand' }),
          note('cat.sing.t6', { kind: 'order', blocks: ['onDistance', T.jam] }),
        ],
      },
    },
    {
      id: 'toy',
      theme: 'play',
      titleKey: 'cat.toy.title',
      glyph: 'cat-surprised',
      unlockAfter: 'sing',
      activity: {
        palette: ['start', 'forever', 'stopOthers', 'onLoud', 'onDistance', ...MOODS],
        premade: emptyPremade(),
        goalKey: 'cat.toy.goal',
        winKey: 'cat.toy.win',
        goal: { requires: ['onDistance', 'stopOthers', T.purr], mustRun: [T.purr] },
        calibration: fullCalibration,
        tutorial: [
          drag('cat.toy.t1', 'start'),
          append('cat.toy.t2', 'forever'),
          drag('cat.toy.t3', T.lookAround),
          drag('cat.toy.t4', 'onDistance'),
          append('cat.toy.t5', 'stopOthers'),
          append('cat.toy.t6', T.purr),
          play('cat.toy.t7'),
          note('cat.toy.t8', { kind: 'hand' }),
          note('cat.toy.t9', { kind: 'order', blocks: ['onLoud', 'stopOthers', T.surprised] }),
        ],
      },
    },
    {
      id: 'hungry',
      theme: 'play',
      titleKey: 'cat.hungry.title',
      glyph: 'cat-eat',
      unlockAfter: 'toy',
      activity: {
        palette: [
          'start',
          'forever',
          'stopOthers',
          'wait',
          'randomOrder',
          'onLoud',
          'onDistance',
          T.onIdle,
          T.onPet,
          T.waitFood,
          T.waitCuddle,
          T.eat,
          ...MOODS,
        ],
        premade: emptyPremade(),
        goalKey: 'cat.hungry.goal',
        winKey: 'cat.hungry.win',
        goal: { requires: [T.onIdle, T.waitFood, T.eat], mustRun: [T.eat] },
        calibration: fullCalibration,
        tutorial: [
          note('cat.hungry.t1', { kind: 'model' }),
          drag('cat.hungry.t2', T.onIdle),
          append('cat.hungry.t3', T.waitFood),
          append('cat.hungry.t4', T.eat),
          play('cat.hungry.t5'),
          note('cat.hungry.t6', { kind: 'hand' }),
          note('cat.hungry.t7', { kind: 'order', blocks: [T.onPet, T.waitCuddle, T.purr] }),
        ],
      },
    },
    {
      // Look after your cat: when nothing happens, the cat sends itself a surprise signal and
      // asks for food (yellow) or, once the child adds the strip, a drink (red).
      id: 'care',
      theme: 'play',
      titleKey: 'cat.care.title',
      glyph: 'cat-care',
      unlockAfter: 'hungry',
      activity: {
        palette: [
          'start',
          'forever',
          'stopOthers',
          'wait',
          T.onIdle,
          'onLoud',
          'onDistance',
          'onColor',
          T.onPet,
          'onSignal',
          'sendSignal',
          'sendRandomSignal',
          T.waitFood,
          T.waitBottle,
          T.waitCuddle,
          T.waitSleepy,
          T.waitNear,
          T.eat,
          T.drink,
          T.toot,
          T.excited,
          T.cross,
          ...MOODS,
        ],
        premade: {
          version: PROGRAM_VERSION,
          strips: [
            {
              id: 'cb-care-food',
              x: 0,
              y: 0,
              blocks: [b('onSignal', { signal: Color.Yellow }), b(T.waitFood), b(T.eat)],
            },
            {
              id: 'cb-care-idle',
              x: 0,
              y: 150,
              blocks: [b(T.onIdle), b('sendRandomSignal'), b('wait', { seconds: 1 })],
            },
          ],
        },
        goalKey: 'cat.care.goal',
        winKey: 'cat.care.win',
        goal: { requires: ['onSignal', T.waitBottle, T.drink], mustRun: [T.drink] },
        calibration: fullCalibration,
        tutorial: [
          note('cat.care.t1', { kind: 'order', blocks: [T.onIdle, 'sendRandomSignal'] }),
          drag('cat.care.t2', 'onSignal'),
          append('cat.care.t3', T.waitBottle),
          append('cat.care.t4', T.drink),
          play('cat.care.t5'),
          note('cat.care.t6', { kind: 'hand' }),
          note('cat.care.t7', { kind: 'order', blocks: ['onSignal', T.waitSleepy, T.nap] }),
        ],
      },
    },
    {
      id: 'pirate',
      theme: 'dress',
      titleKey: 'cat.pirate.title',
      glyph: 'cat-pirate',
      unlockAfter: 'hungry',
      activity: {
        palette: [
          'start',
          'forever',
          'playSound',
          'playRecording',
          ...LOOKS,
          T.sitDown,
          T.standUp,
          T.tailWag,
          'end',
        ],
        premade: emptyPremade(),
        goalKey: 'cat.pirate.goal',
        winKey: 'cat.pirate.win',
        goal: { requires: ['playSound', T.lookLeft], mustRun: [T.lookLeft] },
        calibration: fullCalibration,
        tutorial: [
          note('cat.pirate.t1', { kind: 'model' }),
          drag('cat.pirate.t2', 'playSound'),
          tapBlock('cat.pirate.t3', 'playSound'),
          append('cat.pirate.t4', T.lookLeft),
          append('cat.pirate.t5', T.lookRight),
          play('cat.pirate.t6'),
          note('cat.pirate.t7', { kind: 'order', blocks: ['start', T.sitDown, T.tailWag] }),
        ],
      },
    },
    later('cute', 'dress', 'cat.cute.title', 'cat-cute', true),
    later('royal', 'dress', 'cat.royal.title', 'cat-crown', true),
    later('cough', 'vet', 'cat.cough.title', 'cat-cough'),
    later('sneeze', 'vet', 'cat.sneeze.title', 'cat-sneeze'),
    later('fever', 'vet', 'cat.fever.title', 'cat-fever'),
    {
      id: 'free',
      theme: 'free',
      titleKey: 'cat.free.title',
      glyph: 'free',
      freePlay: true,
      unlockAfter: 'party',
      activity: {
        palette: [...BASIC_BLOCK_TYPES, ...blocks.map((x) => x.type)].filter(
          (type) => !SMALL_CAT.includes(type),
        ),
        premade: emptyPremade(),
        goalKey: 'cat.free.goal',
        calibration: fullCalibration,
        tutorial: [],
      },
    },
  ],
}
