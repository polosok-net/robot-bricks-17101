// Guided build journeys: data types for model packs. Pure, no DOM.
//
// A model pack describes one of the five set 17101 models: its name, the building-instruction
// PDF the user downloads from LEGO, what each port drives, its model blocks and an ordered list
// of milestones. A milestone says which PDF pages to build and then opens a coding activity.
import type { MessageKey } from '../i18n/en'
import type { BlockDef, CompositeDef } from '../program/blocks'
import type { Program } from '../program/types'

/**
 * When a tutorial step moves on:
 * - `tap`: the Next button
 * - `played`: Play was pressed
 * - `blockPlaced:<type>`: a block of that type was added to the program
 * - `paramSet:<type>`: a value of a block of that type was changed
 * - `stripAdded`: a new strip was started
 */
export type AdvanceWhen =
  'tap' | 'played' | 'stripAdded' | `blockPlaced:${string}` | `paramSet:${string}`

/** A small picture beside the tutorial text. All drawn by Robot Bricks. */
export type Pictogram =
  | { kind: 'drag'; block: string }
  | { kind: 'tapBlock'; block: string }
  | { kind: 'block'; block: string }
  | { kind: 'play' }
  | { kind: 'model' }
  | { kind: 'hand' }
  | { kind: 'sound' }
  | { kind: 'order'; blocks: string[] }

/**
 * What a tutorial step points at. Either a literal data-tour id (`play`, `palette:<type>`,
 * `category:<cat>`) or a symbolic target resolved against the current program:
 * - `stripEnd`: the empty slot after the first strip's last block
 * - `lastStripEnd`: the same for the newest strip
 * - `block:<type>`: the first block of that type on the canvas
 */
export type Highlight = string

export interface TutorialStep {
  textKey: MessageKey
  pictogram?: Pictogram
  highlight?: Highlight
  advanceWhen: AdvanceWhen
}

/**
 * An activity is complete when Play is pressed while the program holds every required block,
 * and every `mustRun` block type has then actually run (for example after a sensor trigger).
 */
export interface Goal {
  requires: string[]
  mustRun?: string[]
}

/** Moves a motor to a known position by hand (hold-to-jog buttons) before an activity. */
export interface JogCalibration {
  titleKey: MessageKey
  textKey: MessageKey
  port: 'A' | 'B' | 'C' | 'D'
  /** Speed of the "up" jog button; "down" uses the opposite sign. */
  upSpeed: number
  upKey: MessageKey
  downKey: MessageKey
  /** Draw the jog buttons as left/right arrows (a turning head) instead of up/down. */
  arrows?: 'vertical' | 'horizontal'
  /** Done remembers the motor's position as its home (see zero.ts). */
  setsZero?: boolean
  /** A second card that follows this one (a model with two motors to set). */
  then?: Calibration
}

/**
 * One motor of a self-calibration: it runs into its end stop, and that place gets a known
 * position. Speeds and positions are in the model's direction; `dir` turns them.
 */
export interface AutoMove {
  port: 'A' | 'B' | 'C' | 'D'
  /** 1 if the model's positive direction is the motor's own, else -1. */
  dir: 1 | -1
  /** Towards the stop: signed speed, how long, and how hard it may push (0..100). */
  speed: number
  seconds: number
  maxPower: number
  /** The position (degrees) the end stop stands for. */
  stopIs: number
  /** Then go here and make sure the motor got at least this far, else something blocks it. */
  check?: { goTo: number; speed: number; atLeast: number }
  /** Where the motor waits afterwards. */
  rest?: { goTo: number; speed: number }
}

/** The model finds its start positions by itself. */
export interface AutoCalibration {
  titleKey: MessageKey
  textKey: MessageKey
  auto: readonly AutoMove[]
  /** How hard a knock on this model must be to count as a tap, 1 (light) to 10 (hard). */
  tapSensitivity?: number
  /** How the hub sits in this model (`Orientation`), if not upright. */
  mountedAs?: number
  then?: Calibration
}

export type Calibration = JogCalibration | AutoCalibration

/**
 * One tray entry: a block type, or a block type with a limit. A limited block can be on the canvas
 * at most `limit` times (premade blocks count too): only one start block, and so on. Free play has
 * no limits.
 */
export type PaletteEntry = string | { type: string; limit: number }

export interface Activity {
  /** Blocks in the tray. Undefined: every basic block plus the pack's blocks, unlimited. */
  palette?: PaletteEntry[]
  /** The program the activity starts with. */
  premade?: Program
  goalKey: MessageKey
  /**
   * What the model has done once the goal is reached, for the win. It claims no more than the
   * goal checks. Every activity with a goal has one.
   */
  winKey?: MessageKey
  /** No goal: free play, never "completed". */
  goal?: Goal
  tutorial: TutorialStep[]
  calibration?: Calibration
}

export interface BuildRange {
  /** First and last PDF page (1-based, as a PDF viewer counts them). */
  pdfPages: [number, number]
  /** First and last building step (the booklet restarts numbering per build). */
  steps: [number, number]
  /** The tablet pages where the booklet asks you to switch to coding. */
  checkpointPages: [number, number]
  /** A smaller job in the same PDF that comes first (for example taking a model apart). */
  before?: { pdfPages: [number, number]; steps?: [number, number]; textKey: MessageKey }
  /** One more line for the build card (for example where the step numbers restart). */
  noteKey?: MessageKey
  /**
   * The ports whose motor or sensor this build adds (see the port map at the top of each pack).
   * Left out when a build adds none, or all of them at once.
   */
  newPorts?: readonly PortLetter[]
}

export interface Milestone {
  id: string
  /** Theme id; milestones of one theme are shown together. */
  theme: string
  titleKey: MessageKey
  /** Block icon id shown on the milestone card. */
  glyph: string
  build?: BuildRange
  activity: Activity
  /** Milestone that must be done first. Default: the previous milestone in the list. */
  unlockAfter?: string
  /** Shown as "coming later" and never unlocks (for example a build not in the PDF). */
  comingLater?: boolean
  /** Why it is coming later, if not "its building steps are not in this PDF". */
  laterKey?: MessageKey
  /** Free play: no goal, no tutorial requirement. */
  freePlay?: boolean
}

export interface Theme {
  id: string
  titleKey: MessageKey
}

export type PortLetter = 'A' | 'B' | 'C' | 'D'

/**
 * How far we are with a model. `testing`: it may have bugs, so it carries a label and a grown-up is
 * asked before it opens. Change it in the model's own file in ./models; the labels, the sentences
 * and the question all follow.
 */
export type Readiness = 'ready' | 'testing'

export interface ModelPack {
  id: string
  readiness: Readiness
  /** Our own name for the model. */
  nameKey: MessageKey
  setNumber: '17101'
  /** The title of LEGO's building-instruction manual for this model. Never bundled. */
  manual: string
  /** The number of that manual on LEGO's page (see books.ts). */
  book: 1 | 2 | 3 | 4 | 5
  /** Model glyph id. */
  glyph: string
  /** What each port drives, as short UI text. */
  portMap: Partial<Record<PortLetter, MessageKey>>
  /** Model blocks defined as sequences of other blocks. */
  composites: CompositeDef[]
  /** Model blocks with their own behaviour (randomness, sensor reads). */
  blocks?: BlockDef[]
  /** UI label key for each model block type. */
  labels: Record<string, MessageKey>
  themes: Theme[]
  milestones: Milestone[]
  /** A pack (Getting started) that must be done or skipped before this one's first milestone. */
  requires?: string
}
