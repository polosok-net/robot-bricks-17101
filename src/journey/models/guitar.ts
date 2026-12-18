// The Guitar model pack (set 17101, building instructions: the "Guitar4000" manual).
//
// Port map, read from the PDF's cable steps: C = colour & distance sensor on the neck's root,
// looking along the neck at the slider; D = external motor at the tail with the strum bar on its
// shaft (second build); A and B = the hub's own motors, each turning a long axle that ends at a
// stub in the body's wings (nothing is fixed on them in this PDF). The guitar is an instrument you
// play: no block drives a motor, only the calibration moves the strum bar to find its middle. The
// motor and the sensor are read as a strum bar and a neck slider.
//
// Values that may need tuning are marked `// tune on hub` or `// tune by ear`.
import { withLimits } from '../palette'
import type { MessageKey } from '../../i18n'
import { BOW_STROKES, instrumentId, type Instrument, type Style } from '../../audio/instruments'
import { Color, Orientation } from '../../lwp3/constants'
import {
  nearSteps,
  type BlockDef,
  type CompositeDef,
  type ParamDef,
  type RunContext,
  type SensorSnapshot,
} from '../../program/blocks'
import { PROGRAM_VERSION, type Block, type Program } from '../../program/types'
import type { AutoCalibration, Milestone, ModelPack, TutorialStep } from '../types'
import { motorZero } from '../zero'
import { motorPosition, type ModelMotor } from './move'

// --- values to tune on the real model -------------------------------------------

/**
 * How the sensor reads the neck slider: by its distance (the sensor looks along the neck at the
 * slider) or by the colour it sees. // tune on hub
 */
export const FRET_SENSING: 'distance' | 'color' = 'distance'
/**
 * Distance mode: where one fret ends and the next begins, in mm from the sensor (fret 0 is nearest
 * the body). The bands, in sensor steps, are 0 | 1 | 2–3 | 4–5 | 6 and up; these are the step edges
 * (1, 2, 4, 6) in mm. Everything far away, even nothing seen, is the last fret: there is no open
 * band, so the open strings play only before the sensor reports at all.
 */
export const FRET_EDGES_MM: readonly number[] = [5, 30, 81, 132]
export const FRET_MAX_MM = Number.POSITIVE_INFINITY
/** The fret colours from the body to the head, as on the neck's tiles. // tune on hub */
export const FRET_COLORS: readonly number[] = [
  Color.White,
  Color.Blue,
  Color.Red,
  Color.Green,
  Color.Yellow,
]
/** The strum bar's motor. 1: positive places are its own positive degrees. // not yet checked on a hub */
export const STRUM_BAR: ModelMotor = { letter: 'D', dir: 1, maxPower: 40 }
/** A strum: the bar turned more than this many degrees away from its rest, either way. */
export const STRUM_DEG = 9
/**
 * Bowing: the strum bar moving faster than this (in % of a motor's full speed, either way)
 * starts the bow strips. The speed is measured from the bar's positions (see
 * `SensorSnapshot.motorSpeed`). // tune on hub
 */
export const BOW_MIN_SPEED = 2
/**
 * The violin's stroke follows the bow speed: faster than the first is a loud stroke, faster
 * than the second a middle one, else a soft one. // tune on hub
 */
export const BOW_LOUD_SPEED = 20
export const BOW_MID_SPEED = 7
/**
 * The pitch-from-the-neck block: at this sensor step sounds play at their own pitch; nearer the
 * body is higher, further away lower.
 */
export const NECK_PITCH_MIDDLE = 3
/** Semitones for each sensor step away from the middle. // tune by ear */
export const NECK_PITCH_PER_STEP = 1.2
/** How long the pitch-from-the-neck block listens before it lets its loop go on. */
const PITCH_NECK_MS = 100
/**
 * How long a note block glows; the note rings on after it. A strip that still runs misses its
 * next beat, so this is shorter than the two beat steps between the hits of the 7-hit block.
 */
export const NOTE_HOLD_MS = 200
/** How long a drum block glows: shorter than one beat step, for the 12-hit block. */
const DRUM_HOLD_S = 0.1

// --- block types -------------------------------------------------------------------

export const T = {
  beat1: 'gtrBeat1',
  beat2: 'gtrBeat2',
  beat3: 'gtrBeat3',
  beat4: 'gtrBeat4',
  beat5: 'gtrBeat5',
  beat7: 'gtrBeat7',
  beat12: 'gtrBeat12',
  onStrum: 'gtrOnStrum',
  fretWhite: 'gtrFretWhite',
  fretBlue: 'gtrFretBlue',
  fretRed: 'gtrFretRed',
  fretGreen: 'gtrFretGreen',
  fretYellow: 'gtrFretYellow',
  onNeckUp: 'gtrOnNeckUp',
  onBow: 'gtrOnBow',
  pitchNeck: 'gtrPitchNeck',
  // instruments: the chord comes from the neck
  guitar: 'gtrGuitar',
  rhythm: 'gtrRhythm',
  picked: 'gtrPicked',
  horn: 'gtrHorn',
  gallop: 'gtrGallop',
  power: 'gtrPower',
  bass: 'gtrBass',
  bassPicked: 'gtrBassPicked',
  electric: 'gtrElectric',
  banjo: 'gtrBanjo',
  uke: 'gtrUke',
  violin: 'gtrViolin',
  // chords: the chord is picked on the block
  chord: 'gtrChord',
  chordPicked: 'gtrChordPicked',
  chordRhythm: 'gtrChordRhythm',
  chordHorn: 'gtrChordHorn',
  chordGallop: 'gtrChordGallop',
  powerUp: 'gtrPowerUp',
  powerDown: 'gtrPowerDown',
  chordBass: 'gtrChordBass',
  chordBassPicked: 'gtrChordBassPicked',
  chordElectric: 'gtrChordElectric',
  chordBanjo: 'gtrChordBanjo',
  chordUke: 'gtrChordUke',
  chordViolin: 'gtrChordViolin',
  bassSurprise: 'gtrBassSurprise',
  // other sounds and lights
  animal: 'gtrAnimal',
  groove: 'gtrGroove',
  cheer: 'gtrCheer',
  disco: 'gtrDisco',
  scratch: 'gtrScratch',
  drumBig: 'gtrDrumBig',
  drumSnare: 'gtrDrumSnare',
  drumCymbal: 'gtrDrumCymbal',
  drumBuzz: 'gtrDrumBuzz',
} as const

export const FRETS = [T.fretWhite, T.fretBlue, T.fretRed, T.fretGreen, T.fretYellow] as const

export const ANIMALS = ['woof', 'quack', 'moo', 'baa', 'meow'] as const
export const GROOVES = ['groove-1', 'groove-2', 'groove-3'] as const

// --- sensing -----------------------------------------------------------------------

/** The fret the slider is on (0 nearest the body), or null when no fret is held. */
export function fretOf(s: SensorSnapshot): number | null {
  if (FRET_SENSING === 'color') return fretOfColor(s.color)
  const mm = s.distanceMm
  if (mm === null || mm >= FRET_MAX_MM) return null
  const i = FRET_EDGES_MM.findIndex((edge) => mm < edge)
  return i < 0 ? FRET_EDGES_MM.length : i
}

/** The fret of a colour, or null for a colour that is not on the neck. */
export const fretOfColor = (c: number | null): number | null => {
  const i = c === null ? -1 : FRET_COLORS.indexOf(c)
  return i < 0 ? null : i
}

/**
 * No distance has arrived yet (just after Play the sensor switches modes). Far away the sensor
 * reports its last step, not nothing, so this does not delay notes off the neck.
 */
const notReadingYet = (s: SensorSnapshot) => FRET_SENSING === 'distance' && s.distanceMm === null
const SENSOR_SETTLE_TRIES = 4

/** The strum bar is turned away from its rest (either way). */
export function strummed(s: SensorSnapshot): boolean {
  const pos = s.motorDeg?.[STRUM_BAR.letter]
  return pos !== undefined && Math.abs(pos - motorZero(STRUM_BAR.letter)) > STRUM_DEG
}

/** How fast the strum bar moves (% of a motor's full speed, either way). */
export const bowSpeed = (s: SensorSnapshot): number =>
  Math.abs(s.motorSpeed?.[STRUM_BAR.letter] ?? 0)

/** The violin's stroke for a bow speed. */
export const bowStroke = (speed: number): Style =>
  speed > BOW_LOUD_SPEED ? 'bowLoud' : speed > BOW_MID_SPEED ? 'bowMid' : 'bowSoft'

/** The neck points up. // not yet checked on a hub */
export const neckUp = (s: SensorSnapshot) => s.orientation === Orientation.Forward

/** How many semitones higher (or lower) sounds play for the place of the neck slider. */
export function neckPitch(s: SensorSnapshot): number {
  const steps = nearSteps(s)
  return steps === null ? 0 : (NECK_PITCH_MIDDLE - steps) * NECK_PITCH_PER_STEP
}

// --- helpers ---------------------------------------------------------------------

let bid = 0
/** A body or premade block with a stable id. */
const b = (type: string, params: Block['params'] = {}, children?: Block[]): Block => ({
  id: `gb${++bid}`,
  type,
  params,
  ...(children ? { children } : {}),
})

const trigger = (
  type: string,
  iconId: string,
  test: (s: SensorSnapshot) => boolean,
  sensorMode?: 'color' | 'distance',
): BlockDef => ({
  type,
  category: 'trigger',
  iconId,
  params: [],
  isTrigger: true,
  trigger: { kind: 'sensor', ...(sensorMode ? { sensorMode } : {}), test },
  run: async () => undefined,
})

/** On which steps of a 16-step bar each beat block starts its strip. */
export const BEAT_STEPS: Readonly<Record<number, readonly number[]>> = {
  1: [0],
  2: [4, 12],
  3: [6, 10, 14],
  4: [0, 4, 8, 12],
  5: [0, 3, 6, 9, 12],
  7: [0, 2, 4, 7, 9, 11, 14],
  12: [0, 1, 2, 4, 5, 6, 8, 9, 10, 12, 13, 14],
}

const beat = (hits: number): BlockDef => ({
  type: `gtrBeat${hits}`,
  category: 'trigger',
  iconId: `gtr-beat-${hits}`,
  params: [],
  isTrigger: true,
  trigger: { kind: 'beat', steps: BEAT_STEPS[hits] ?? [0] },
  run: async () => undefined,
})

/** Right after Play the sensor may still be switching to distance: give it a moment. */
async function settleSensor(ctx: RunContext) {
  const hasSensor = [...ctx.hub.ports.value.values()].some((d) => d.kind === 'colorDistance')
  for (let i = 0; hasSensor && i < SENSOR_SETTLE_TRIES && notReadingYet(ctx.sensor()); i++)
    await ctx.sleep(50)
}

/** The power chord steps up or down with the side the strum bar is on. */
const strumSide = (ctx: RunContext): Style =>
  motorPosition(ctx, STRUM_BAR) > 0 ? 'slideUp' : 'slideDown'

/** An instrument: plays the chord the neck slider is on, in its style. */
const instrument = (
  type: string,
  iconId: string,
  inst: Instrument,
  style: Style | ((ctx: RunContext) => Style),
): BlockDef => ({
  type,
  category: 'model',
  iconId,
  params: [],
  isTrigger: false,
  sensorMode: FRET_SENSING,
  run: async (ctx) => {
    // Read the bar first: it may be let go while the sensor settles.
    const how = typeof style === 'function' ? style(ctx) : style
    await settleSensor(ctx)
    await ctx.playSound(instrumentId(inst, how, fretOf(ctx.sensor())), false)
    await ctx.sleep(NOTE_HOLD_MS)
  },
})

/** The chord every violin stroke plays; the neck bends it through the pitch block. */
const VIOLIN_CHORD = 0

/**
 * Plays one violin stroke. Glows for most of it, so a bow strip that starts again and again
 * while the bar keeps moving does not pile strokes up.
 */
async function bow(ctx: RunContext, stroke: Style) {
  await ctx.playSound(instrumentId('violin', stroke, VIOLIN_CHORD), false)
  await ctx.sleep(BOW_STROKES[stroke as keyof typeof BOW_STROKES].dur * 800)
}

/** The violin: one bow stroke whose strength follows how fast the strum bar moves right now. */
const violin: BlockDef = {
  type: T.violin,
  category: 'model',
  iconId: 'gtr-violin',
  params: [],
  isTrigger: false,
  run: (ctx) => bow(ctx, bowStroke(bowSpeed(ctx.sensor()))),
}

/** The strokes of the violin stroke block, 1 (soft) to 3 (loud). */
export const VIOLIN_STROKES: readonly Style[] = ['bowSoft', 'bowMid', 'bowLoud']
const violinStroke: BlockDef = {
  type: T.chordViolin,
  category: 'model',
  iconId: 'gtr-chord-violin',
  params: [
    {
      name: 'stroke',
      kind: 'position',
      axis: 'horizontal',
      measures: 'loud',
      default: 1,
      min: 1,
      max: VIOLIN_STROKES.length,
      step: 1,
    },
  ],
  isTrigger: false,
  run: (ctx, p) => bow(ctx, VIOLIN_STROKES[Math.round(Number(p.stroke ?? 1)) - 1] ?? 'bowSoft'),
}

/**
 * Pitch from the neck: sets the program's pitch effect from the place of the slider (higher
 * nearer the body). In a forever loop the pitch follows the slider.
 */
const pitchNeck: BlockDef = {
  type: T.pitchNeck,
  category: 'model',
  iconId: 'gtr-pitch-neck',
  params: [],
  isTrigger: false,
  sensorMode: 'distance',
  run: async (ctx) => {
    await settleSensor(ctx)
    ctx.setSoundFx({ pitch: neckPitch(ctx.sensor()) })
    await ctx.sleep(PITCH_NECK_MS)
  },
}

const chordParam: ParamDef = {
  name: 'color',
  kind: 'color',
  default: Color.White,
  min: 0,
  max: 10,
  step: 1,
  choices: FRET_COLORS,
}

/** A chord: plays the chord of the fret colour picked on the block, in its style. */
const chord = (type: string, iconId: string, inst: Instrument, style: Style): BlockDef => ({
  type,
  category: 'model',
  iconId,
  params: [chordParam],
  isTrigger: false,
  run: async (ctx, p) => {
    const fret = fretOfColor(Number(p.color ?? Color.White)) ?? 0
    await ctx.playSound(instrumentId(inst, style, fret), false)
    await ctx.sleep(NOTE_HOLD_MS)
  },
})

const soundChoice = (
  type: string,
  iconId: string,
  options: readonly string[],
  def: string,
): BlockDef => ({
  type,
  category: 'model',
  iconId,
  params: [{ name: 'sound', kind: 'sound', default: def, options }],
  isTrigger: false,
  run: (ctx, p) => ctx.playSound(String(p.sound ?? def), true),
})

/** The bar springs back to its rest after each strum. */
const BAR_SPRING = {
  letter: STRUM_BAR.letter,
  speed: 50,
  maxPower: 40,
  home: () => motorZero(STRUM_BAR.letter),
}

const blocks: BlockDef[] = [
  ...[1, 2, 3, 4, 5, 7, 12].map(beat),
  {
    ...trigger(T.onStrum, 'gtr-strum-bar', strummed),
    trigger: { kind: 'sensor', onEdge: true, test: strummed },
    spring: BAR_SPRING,
  },
  // A fret is a place to strum on: the slider alone starts nothing.
  ...FRETS.map((type, i) => ({
    ...trigger(type, `gtr-fret-${i}`, strummed),
    trigger: {
      kind: 'sensor' as const,
      sensorMode: FRET_SENSING,
      onEdge: true,
      test: (s: SensorSnapshot) => strummed(s) && fretOf(s) === i,
    },
    spring: BAR_SPRING,
  })),
  {
    ...trigger(T.onNeckUp, 'gtr-neck-up', neckUp),
    trigger: { kind: 'sensor', usesOrientation: true, test: neckUp },
  },
  {
    ...trigger(T.onBow, 'gtr-bow-speed', (s) => bowSpeed(s) > BOW_MIN_SPEED),
    trigger: { kind: 'sensor', test: (s) => bowSpeed(s) > BOW_MIN_SPEED },
    spring: BAR_SPRING,
  },
  violin,
  violinStroke,
  pitchNeck,
  instrument(T.guitar, 'gtr-guitar', 'acoustic', 'strum'),
  instrument(T.rhythm, 'gtr-rhythm', 'acoustic', 'rhythm'),
  instrument(T.picked, 'gtr-picked', 'acoustic', 'pick'),
  instrument(T.horn, 'gtr-horn', 'horn', 'strum'),
  instrument(T.gallop, 'gtr-gallop', 'acoustic', 'gallop'),
  instrument(T.power, 'gtr-power', 'power', strumSide),
  instrument(T.bass, 'gtr-bass', 'bass', 'strum'),
  instrument(T.bassPicked, 'gtr-bass-picked', 'bass', 'pick'),
  instrument(T.electric, 'gtr-electric', 'electric', 'strum'),
  instrument(T.banjo, 'gtr-banjo', 'banjo', 'pick'),
  instrument(T.uke, 'gtr-uke', 'ukulele', 'rhythm'),
  chord(T.chord, 'gtr-chord', 'acoustic', 'strum'),
  chord(T.chordPicked, 'gtr-chord-picked', 'acoustic', 'pick'),
  chord(T.chordRhythm, 'gtr-chord-rhythm', 'acoustic', 'rhythm'),
  chord(T.chordHorn, 'gtr-chord-horn', 'horn', 'strum'),
  chord(T.chordGallop, 'gtr-chord-gallop', 'acoustic', 'gallop'),
  chord(T.powerUp, 'gtr-power-up', 'power', 'slideUp'),
  chord(T.powerDown, 'gtr-power-down', 'power', 'slideDown'),
  chord(T.chordBass, 'gtr-chord-bass', 'bass', 'strum'),
  chord(T.chordBassPicked, 'gtr-chord-bass-picked', 'bass', 'pick'),
  chord(T.chordElectric, 'gtr-chord-electric', 'electric', 'strum'),
  chord(T.chordBanjo, 'gtr-chord-banjo', 'banjo', 'strum'),
  chord(T.chordUke, 'gtr-chord-uke', 'ukulele', 'strum'),
  {
    type: T.bassSurprise,
    category: 'model',
    iconId: 'gtr-bass-surprise',
    params: [],
    isTrigger: false,
    run: async (ctx) => {
      const fret = Math.min(FRET_COLORS.length - 1, Math.floor(ctx.random() * FRET_COLORS.length))
      await ctx.playSound(instrumentId('bass', 'pick', fret), false)
      await ctx.sleep(NOTE_HOLD_MS)
    },
  },
  soundChoice(T.animal, 'gtr-animal', ANIMALS, 'woof'),
  soundChoice(T.groove, 'gtr-groove', GROOVES, 'groove-2'),
]

// --- composite blocks ----------------------------------------------------------------

const composite = (type: string, iconId: string, body: Block[]): CompositeDef => ({
  type,
  iconId,
  category: 'model',
  params: [],
  body,
})
const sound = (id: string, wait = 0) => b('playSound', { sound: id, wait })
const drum = (type: string, iconId: string, id: string) =>
  composite(type, iconId, [sound(id), b('wait', { seconds: DRUM_HOLD_S })])

/** The hub light's disco: one round through these colours. */
export const DISCO_COLORS: readonly number[] = [
  Color.Red,
  Color.Yellow,
  Color.Green,
  Color.Cyan,
  Color.Blue,
  Color.Purple,
]
export const DISCO_STEP_S = 0.3

const composites: CompositeDef[] = [
  composite(T.cheer, 'gtr-cheer', [sound('cheer', 1)]),
  composite(
    T.disco,
    'gtr-disco',
    DISCO_COLORS.flatMap((c) => [b('led', { color: c }), b('wait', { seconds: DISCO_STEP_S })]),
  ),
  composite(T.scratch, 'gtr-scratch', [sound('scratch', 1)]),
  drum(T.drumBig, 'gtr-drum-big', 'drum-big'),
  drum(T.drumSnare, 'gtr-drum-snare', 'drum-snare'),
  drum(T.drumCymbal, 'gtr-drum-cymbal', 'drum-cymbal'),
  drum(T.drumBuzz, 'gtr-drum-buzz', 'drum-buzz'),
]

// --- activities ----------------------------------------------------------------------

const emptyPremade = (): Program => ({ version: PROGRAM_VERSION, strips: [] })
const strips = (...rows: Block[][]): Program => ({
  version: PROGRAM_VERSION,
  strips: rows.map((blocks, i) => ({ id: `gs${i + 1}`, x: 0, y: i * 150, blocks })),
})

/**
 * The bar runs gently into its stop; its rest is 30° back from there. Nothing moves motor A.
 */
export const strumCalibration: AutoCalibration = {
  titleKey: 'guitar.cal.title',
  textKey: 'guitar.cal.text',
  auto: [
    {
      port: STRUM_BAR.letter,
      dir: STRUM_BAR.dir,
      speed: -20,
      seconds: 0.5,
      maxPower: 40,
      stopIs: -30,
      rest: { goTo: 0, speed: 50 },
    },
  ],
  tapSensitivity: 7,
  // The hub sits on its side in the guitar's body.
  mountedAs: Orientation.Left,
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
const tapBlock = (textKey: MessageKey, block: string): TutorialStep => ({
  textKey,
  pictogram: { kind: 'tapBlock', block },
  highlight: `block:${block}`,
  advanceWhen: `paramSet:${block}`,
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

/** A card for an activity that cannot be offered yet: shown, never unlocked. */
const later = (id: string, theme: string, glyph: string, laterKey?: MessageKey) =>
  ({
    id,
    theme,
    titleKey: `guitar.${id}.title` as MessageKey,
    glyph,
    comingLater: true,
    ...(laterKey ? { laterKey } : {}),
    activity: {
      goalKey: laterKey ? 'guitar.laterSoon.goal' : 'guitar.later.goal',
      tutorial: [],
    },
  }) satisfies Milestone

const NECK = [T.beat1, T.beat3, T.beat5, T.guitar, T.rhythm]
const STRUM = [...NECK, T.onStrum, T.picked]
const SWAP = [
  T.horn,
  T.beat1,
  T.beat3,
  T.beat5,
  ...FRETS,
  T.animal,
  T.guitar,
  T.rhythm,
  T.picked,
  T.onStrum,
  T.chord,
  T.chordPicked,
  T.chordRhythm,
  T.chordHorn,
]
const ROCK = [
  'start',
  T.onStrum,
  ...FRETS,
  T.guitar,
  T.rhythm,
  T.picked,
  T.chord,
  T.chordPicked,
  T.chordRhythm,
  'onTap',
  T.onNeckUp,
  T.cheer,
  T.gallop,
  T.chordGallop,
  T.drumSnare,
]
const BAND = [...ROCK, 'forever', T.groove, T.disco, T.power, T.powerUp, T.powerDown]
const MIX = [
  'start',
  'forever',
  T.groove,
  T.onStrum,
  T.guitar,
  T.chord,
  ...FRETS,
  T.animal,
  T.horn,
  T.chordHorn,
  T.disco,
  T.scratch,
  'playSound',
  T.onBow,
  T.violin,
  T.chordViolin,
  T.pitchNeck,
  'soundPitch',
  'soundEcho',
]
const DRUMS = [
  T.beat1,
  T.beat2,
  T.beat3,
  T.beat4,
  T.beat5,
  T.beat7,
  T.beat12,
  T.drumBig,
  T.drumSnare,
  T.drumBuzz,
  T.drumCymbal,
]
const BASS = [
  ...DRUMS,
  'start',
  T.onStrum,
  ...FRETS,
  T.bass,
  T.bassPicked,
  T.chordBass,
  T.chordBassPicked,
  T.electric,
  T.chordElectric,
  'randomOrder',
]
/** The five fret triggers, one of each at most (the guided activities' limit). */
const ONE_EACH_FRET = Object.fromEntries(FRETS.map((f) => [f, 1]))
const BANJO = [T.chordBanjo, T.chordUke, T.banjo, T.uke, ...FRETS, T.onStrum]

const labels: Record<string, MessageKey> = Object.fromEntries(
  Object.values(T).map((type) => [type, `block.${type}` as MessageKey]),
)

export const guitar: ModelPack = {
  id: 'guitar',
  nameKey: 'model.guitar',
  setNumber: '17101',
  readiness: 'testing',
  manual: 'Guitar4000',
  book: 3,
  glyph: 'guitar',
  requires: 'gettingStarted',
  portMap: {
    A: 'guitar.port.A',
    B: 'guitar.port.B',
    C: 'guitar.port.C',
    D: 'guitar.port.D',
  },
  composites,
  blocks,
  labels,
  themes: [
    { id: 'build', titleKey: 'guitar.theme.build' },
    { id: 'rock', titleKey: 'guitar.theme.rock' },
    { id: 'multi', titleKey: 'guitar.theme.multi' },
    { id: 'beats', titleKey: 'guitar.theme.beats' },
    { id: 'copy', titleKey: 'guitar.theme.copy' },
    { id: 'free', titleKey: 'guitar.theme.free' },
  ],
  milestones: [
    {
      id: 'neck',
      theme: 'build',
      titleKey: 'guitar.neck.title',
      glyph: 'gtr-rhythm',
      build: {
        pdfPages: [34, 196],
        steps: [1, 163],
        checkpointPages: [197, 201],
        newPorts: ['C'],
        before: { pdfPages: [33, 33], textKey: 'guitar.neck.before' },
      },
      activity: {
        palette: withLimits(NECK, { [T.beat1]: 1, [T.beat3]: 1, [T.beat5]: 1 }),
        premade: emptyPremade(),
        goalKey: 'guitar.neck.goal',
        winKey: 'guitar.neck.win',
        goal: { requires: [T.beat1, T.rhythm], mustRun: [T.rhythm] },
        tutorial: [
          note('guitar.neck.t1', { kind: 'model' }),
          drag('guitar.neck.t2', T.beat1),
          append('guitar.neck.t3', T.rhythm),
          play('guitar.neck.t4'),
          note('guitar.neck.t5', { kind: 'hand' }),
          note('guitar.neck.t6', { kind: 'order', blocks: [T.beat3, T.guitar] }),
        ],
      },
    },
    {
      id: 'strum',
      theme: 'build',
      titleKey: 'guitar.strum.title',
      glyph: 'gtr-strum-bar',
      build: { pdfPages: [202, 229], steps: [1, 28], checkpointPages: [230, 235], newPorts: ['D'] },
      activity: {
        palette: withLimits(STRUM, { [T.beat1]: 1, [T.beat3]: 1, [T.beat5]: 1, [T.onStrum]: 1 }),
        premade: emptyPremade(),
        goalKey: 'guitar.strum.goal',
        winKey: 'guitar.strum.win',
        goal: { requires: [T.onStrum, T.guitar], mustRun: [T.guitar] },
        calibration: strumCalibration,
        tutorial: [
          note('guitar.strum.t1', { kind: 'model' }),
          drag('guitar.strum.t2', T.onStrum),
          append('guitar.strum.t3', T.guitar),
          play('guitar.strum.t4'),
          note('guitar.strum.t5', { kind: 'hand' }),
          note('guitar.strum.t6', { kind: 'order', blocks: [T.onStrum, T.picked] }),
        ],
      },
    },
    {
      id: 'swap',
      theme: 'build',
      titleKey: 'guitar.swap.title',
      glyph: 'gtr-animal',
      activity: {
        palette: withLimits(SWAP, { [T.beat1]: 1, [T.beat5]: 1, ...ONE_EACH_FRET }),
        premade: strips(
          [b(T.fretYellow), b(T.chord, { color: Color.Yellow })],
          [b(T.fretGreen), b(T.chord, { color: Color.Green })],
          [b(T.fretRed), b(T.chord, { color: Color.Red })],
          [b(T.fretWhite), b(T.chord, { color: Color.White })],
        ),
        goalKey: 'guitar.swap.goal',
        winKey: 'guitar.swap.win',
        goal: { requires: [T.fretBlue, T.animal], mustRun: [T.animal] },
        calibration: strumCalibration,
        tutorial: [
          note('guitar.swap.t1', { kind: 'order', blocks: [T.fretYellow, T.chord] }),
          drag('guitar.swap.t2', T.fretBlue),
          append('guitar.swap.t3', T.animal),
          tapBlock('guitar.swap.t4', T.animal),
          play('guitar.swap.t5'),
          note('guitar.swap.t6', { kind: 'hand' }),
          note('guitar.swap.t7', { kind: 'order', blocks: [T.onStrum, T.horn] }),
        ],
      },
    },
    {
      id: 'rock',
      theme: 'rock',
      titleKey: 'guitar.rock.title',
      glyph: 'gtr-cheer',
      unlockAfter: 'swap',
      activity: {
        palette: ROCK,
        premade: emptyPremade(),
        goalKey: 'guitar.rock.goal',
        winKey: 'guitar.rock.win',
        goal: { requires: [T.onNeckUp, T.cheer], mustRun: [T.cheer] },
        calibration: strumCalibration,
        tutorial: [
          note('guitar.rock.t1', { kind: 'model' }),
          drag('guitar.rock.t2', T.onNeckUp),
          append('guitar.rock.t3', T.cheer),
          play('guitar.rock.t4'),
          note('guitar.rock.t5', { kind: 'hand' }),
          note('guitar.rock.t6', { kind: 'order', blocks: ['onTap', T.drumSnare] }),
        ],
      },
    },
    {
      id: 'band',
      theme: 'rock',
      titleKey: 'guitar.band.title',
      glyph: 'gtr-groove',
      unlockAfter: 'rock',
      activity: {
        palette: BAND,
        premade: strips([b('start'), b('forever', {}, [b(T.disco)])], [b(T.onStrum), b(T.power)]),
        goalKey: 'guitar.band.goal',
        winKey: 'guitar.band.win',
        // The lights party forever, so the goal has no block that must finish.
        goal: { requires: [T.groove, T.power] },
        calibration: strumCalibration,
        tutorial: [
          note('guitar.band.t1', { kind: 'order', blocks: ['start', 'forever', T.disco] }),
          {
            textKey: 'guitar.band.t2',
            pictogram: { kind: 'drag', block: 'start' },
            highlight: 'palette:start',
            advanceWhen: 'stripAdded',
          },
          append('guitar.band.t3', T.groove),
          tapBlock('guitar.band.t4', T.groove),
          play('guitar.band.t5'),
          note('guitar.band.t6', { kind: 'hand' }),
        ],
      },
    },
    later('star', 'rock', 'gtr-star'),
    later('bow', 'multi', 'gtr-bow'),
    {
      id: 'mix',
      theme: 'multi',
      titleKey: 'guitar.mix.title',
      glyph: 'gtr-scratch',
      unlockAfter: 'band',
      activity: {
        palette: MIX,
        premade: strips(
          [b(T.fretBlue), b(T.drumBig)],
          [b(T.fretRed), b(T.scratch)],
          [b(T.fretYellow), b(T.chord, { color: Color.Yellow })],
          [b(T.fretGreen), b(T.chordViolin, { stroke: 3 })],
        ),
        goalKey: 'guitar.mix.goal',
        winKey: 'guitar.mix.win',
        goal: { requires: [T.fretWhite, 'playSound'], mustRun: ['playSound'] },
        calibration: strumCalibration,
        tutorial: [
          note('guitar.mix.t1', { kind: 'order', blocks: [T.fretRed, T.scratch] }),
          drag('guitar.mix.t2', T.fretWhite),
          append('guitar.mix.t3', 'playSound'),
          tapBlock('guitar.mix.t4', 'playSound'),
          play('guitar.mix.t5'),
          note('guitar.mix.t6', { kind: 'hand' }),
          note('guitar.mix.t7', { kind: 'order', blocks: [T.onBow, T.violin] }),
        ],
      },
    },
    later('record', 'multi', 'gtr-mic', 'guitar.later.effects'),
    {
      id: 'drums',
      theme: 'beats',
      titleKey: 'guitar.drums.title',
      glyph: 'gtr-drum-snare',
      unlockAfter: 'mix',
      activity: {
        palette: DRUMS,
        premade: emptyPremade(),
        goalKey: 'guitar.drums.goal',
        winKey: 'guitar.drums.win',
        goal: {
          requires: [T.beat2, T.drumSnare, T.beat5, T.drumCymbal],
          mustRun: [T.drumSnare, T.drumCymbal],
        },
        calibration: strumCalibration,
        tutorial: [
          note('guitar.drums.t1', { kind: 'order', blocks: [T.beat2, T.drumSnare] }),
          drag('guitar.drums.t2', T.beat2),
          append('guitar.drums.t3', T.drumSnare),
          drag('guitar.drums.t4', T.beat5),
          append('guitar.drums.t5', T.drumCymbal),
          play('guitar.drums.t6'),
          note('guitar.drums.t7', { kind: 'order', blocks: [T.beat1, T.drumBig] }),
        ],
      },
    },
    {
      id: 'bass',
      theme: 'beats',
      titleKey: 'guitar.bass.title',
      glyph: 'gtr-bass',
      unlockAfter: 'drums',
      activity: {
        palette: BASS,
        premade: strips([b(T.onStrum), b(T.electric)]),
        goalKey: 'guitar.bass.goal',
        winKey: 'guitar.bass.win',
        goal: { requires: [T.beat2, T.bass], mustRun: [T.bass] },
        calibration: strumCalibration,
        tutorial: [
          note('guitar.bass.t1', { kind: 'order', blocks: [T.onStrum, T.electric] }),
          drag('guitar.bass.t2', T.beat2),
          append('guitar.bass.t3', T.bass),
          play('guitar.bass.t4'),
          note('guitar.bass.t5', { kind: 'hand' }),
          note('guitar.bass.t6', {
            kind: 'order',
            blocks: [T.beat4, 'randomOrder', T.bass, T.bassPicked],
          }),
        ],
      },
    },
    later('maker', 'beats', 'gtr-song', 'guitar.later.maker'),
    {
      id: 'banjo',
      theme: 'copy',
      titleKey: 'guitar.banjo.title',
      glyph: 'gtr-banjo',
      unlockAfter: 'bass',
      activity: {
        palette: withLimits(BANJO, {
          [T.chordBanjo]: 5,
          [T.chordUke]: 5,
          [T.banjo]: 1,
          [T.uke]: 1,
          ...ONE_EACH_FRET,
        }),
        premade: strips(
          ...FRETS.map((type, i) => [b(type), b(T.chordBanjo, { color: FRET_COLORS[i]! })]),
        ),
        goalKey: 'guitar.banjo.goal',
        winKey: 'guitar.banjo.win',
        goal: { requires: [T.chordBanjo], mustRun: [T.chordBanjo] },
        calibration: strumCalibration,
        tutorial: [
          note('guitar.banjo.t1', { kind: 'order', blocks: [T.fretWhite, T.chordBanjo] }),
          play('guitar.banjo.t2'),
          note('guitar.banjo.t3', { kind: 'hand' }),
          note('guitar.banjo.t4', { kind: 'order', blocks: [T.onStrum, T.uke] }),
        ],
      },
    },
    later('copyMe', 'copy', 'gtr-copy', 'guitar.later.game'),
    later('duel', 'copy', 'gtr-duel', 'guitar.later.game'),
    {
      id: 'free',
      theme: 'free',
      titleKey: 'guitar.free.title',
      glyph: 'free',
      freePlay: true,
      unlockAfter: 'swap',
      activity: {
        premade: emptyPremade(),
        goalKey: 'guitar.free.goal',
        calibration: strumCalibration,
        tutorial: [],
      },
    },
  ],
}
