// One picture of our own for every sound a child can pick: the Sounds screen and the block
// editor share this list.
import type { JSX } from 'preact'
import type { BuiltInSound } from '../audio/sounds'
import type { SynthSound } from '../audio/synth'
import type { MessageKey } from '../i18n'
import type { PictureBackground } from './kit'

export type PickableSound = BuiltInSound | Extract<SynthSound, 'meow' | 'purr' | 'hiss' | 'toot'>

export interface SoundEntry {
  id: PickableSound
  label: MessageKey
  background: PictureBackground
  /** Drawn on a 24 by 24 tile. */
  drawing: JSX.Element
}

const CAT = 'M5 10L4.500 3.500 9 6.500a9 9 0 0 1 6 0l4.500-3L19 10'

export const SOUNDS: readonly SoundEntry[] = [
  {
    id: 'beep',
    label: 'sound.beep',
    background: 'blue',
    drawing: (
      <>
        <circle cx="12" cy="12" r="3.500" fill="currentColor" />
        <path d="M12 3v2.500M12 18.500V21M3 12h2.500M18.500 12H21" />
      </>
    ),
  },
  {
    id: 'robot',
    label: 'sound.robot',
    background: 'green',
    drawing: (
      <>
        <path d="M12 3v3" />
        <rect x="5" y="6" width="14" height="12" rx="3" />
        <path d="M9.500 10.500v1M14.500 10.500v1M9 15h6" />
      </>
    ),
  },
  {
    id: 'power-up',
    label: 'sound.power-up',
    background: 'yellow',
    drawing: <path d="M4 19h4v-4h4v-4h4V7h4M17 3.500L20.500 7 17 10.500" />,
  },
  {
    id: 'power-down',
    label: 'sound.power-down',
    background: 'lilac',
    drawing: <path d="M4 5h4v4h4v4h4v4h4M17 13.500l3.500 3.500-3.500 3.500" />,
  },
  {
    id: 'laser',
    label: 'sound.laser',
    background: 'pink',
    drawing: <path d="M3 20l4-4M9.500 13.500L14 9M16.500 6.500L20 3M17 12h4M12 3v4" />,
  },
  {
    id: 'zap',
    label: 'sound.zap',
    background: 'yellow',
    drawing: <path d="M13 2L5 14h6l-1 8 8-12h-6z" />,
  },
  {
    id: 'engine',
    label: 'sound.engine',
    background: 'green',
    drawing: <path d="M4 10h3l2-3h6l2 3h3v7h-3l-2 2H8l-2-2H4zM1.500 11v5M10 4h5" />,
  },
  {
    id: 'boom',
    label: 'sound.boom',
    background: 'pink',
    drawing: (
      <path d="M12 2l2.200 5 5-2-2 5 5 2-5 2.200 2 5-5-2L12 22l-2.200-4.800-5 2 2-5-5-2.200 5-2-2-5 5 2z" />
    ),
  },
  {
    id: 'bump',
    label: 'sound.bump',
    background: 'blue',
    drawing: (
      <>
        <circle cx="8" cy="13" r="5" />
        <path d="M19 4v17M15 8l1.500-2M15.500 18l1.500 2" />
      </>
    ),
  },
  {
    id: 'bell',
    label: 'sound.bell',
    background: 'yellow',
    drawing: (
      <path d="M6 17c1.500-1.500 1.500-3.500 1.500-6a4.500 4.500 0 0 1 9 0c0 2.500 0 4.500 1.500 6zM10.500 20.500h3M12 4V6" />
    ),
  },
  {
    id: 'yay',
    label: 'sound.yay',
    background: 'green',
    drawing: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M8 13.500a4 4 0 0 0 8 0zM8.500 9v.5M15.500 9v.5" />
      </>
    ),
  },
  {
    id: 'oops',
    label: 'sound.oops',
    background: 'lilac',
    drawing: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M8.500 9v.5M15.500 9v.5M8.500 16.500c2-2.500 5-2.500 7 0" />
      </>
    ),
  },
  {
    // A cat with its mouth open.
    id: 'meow',
    label: 'sound.meow',
    background: 'blue',
    drawing: (
      <>
        <path d={`${CAT}a8 8 0 1 1-14 0`} />
        <path d="M9 11v.5M15 11v.5" />
        <ellipse cx="12" cy="16" rx="2" ry="2.500" fill="currentColor" />
      </>
    ),
  },
  {
    // A cat asleep: closed eyes, and a soft wave under it.
    id: 'purr',
    label: 'sound.purr',
    background: 'lilac',
    drawing: (
      <>
        <path d="M5 8L4.500 2.500 9 5a9 9 0 0 1 6 0l4.500-2.500L19 8a7 7 0 1 1-14 0" />
        <path d="M8 9.500q1.200 1.200 2.400 0M13.600 9.500q1.200 1.200 2.400 0" />
        <path d="M3 20.500q2.250-2.500 4.500 0t4.500 0 4.500 0 4.500 0" />
      </>
    ),
  },
  {
    // Air out of a valve.
    id: 'hiss',
    label: 'sound.hiss',
    background: 'green',
    drawing: (
      <>
        <path d="M2.500 9H6l4-3v12l-4-3H2.500z" />
        <path d="M13.500 8q1.500-2 3 0t3 0 2 -1M13.500 12h8M13.500 16q1.500 2 3 0t3 0 2 1" />
      </>
    ),
  },
  {
    // A horn with a bulb.
    id: 'toot',
    label: 'sound.toot',
    background: 'pink',
    drawing: (
      <>
        <circle cx="5" cy="14" r="3" fill="currentColor" />
        <path d="M8 13l9-6v12l-9-4zM20 10.500v5" />
      </>
    ),
  },
]

const FLUFF = 'M8 9.500a3 3 0 0 1 .500-5 3.700 3.700 0 0 1 7 0 3 3 0 0 1 .500 5'

/** The sounds that only one model's block offers. */
const BLOCK_SOUNDS: Record<string, JSX.Element> = {
  // A dog with hanging ears.
  woof: (
    <>
      <path d="M7 7.500a7.500 7.500 0 0 1 10 0V14a5 5 0 0 1-10 0z" />
      <path d="M7 7.500C3.500 7 2.500 11 3.500 14.500 5.500 14.500 7 13 7 11M17 7.500c3.500-.500 4.500 3.500 3.500 7-2 0-3.500-1.500-3.500-3.500" />
      <path d="M10 10.500v.5M14 10.500v.5M12 14v2" />
    </>
  ),
  quack: (
    <>
      <path d="M13 4a4.500 4.500 0 0 0-4.500 4.500c0 2.500 1 3 .500 5H4c-1.500 0-1.500 7 4 7h6c4.500 0 6-3.500 5-6.500-.500-2-1.500-2.500-1.500-5.500A4.500 4.500 0 0 0 13 4z" />
      <path d="M17.500 7.500H22l-4.500 3M13 8v.5" />
    </>
  ),
  // A cow with horns.
  moo: (
    <>
      <path d="M7 8h10l-1 8.500a4 4 0 0 1-8 0zM7.500 8C5 8 4 6 4.500 3.500M16.500 8C19 8 20 6 19.500 3.500" />
      <path d="M10 11.500v.5M14 11.500v.5M8.200 15.500h7.600" />
    </>
  ),
  // A sheep with a woolly head.
  baa: (
    <>
      <path d={FLUFF} />
      <path d="M8 9.500h8V15a4 4 0 0 1-8 0zM8 11l-4.500 1.500M16 11l4.500 1.500" />
      <path d="M10.500 13v.5M13.500 13v.5" />
    </>
  ),
  // Two sticks, one note, two notes.
  'groove-1': <path d="M4 20L16 5M20 20L8 5" />,
  'groove-2': (
    <>
      <path d="M11 17V4l6 3" />
      <circle cx="8.500" cy="17" r="2.500" fill="currentColor" />
    </>
  ),
  'groove-3': (
    <>
      <path d="M8.500 18V5.500l11-2V16" />
      <circle cx="6" cy="18" r="2.500" fill="currentColor" />
      <circle cx="17" cy="16" r="2.500" fill="currentColor" />
    </>
  ),
}

/** The drawing of any built-in sound by its id; none for a recording. */
export const soundDrawing = (id: string): JSX.Element | undefined =>
  SOUNDS.find((s) => s.id === id)?.drawing ?? BLOCK_SOUNDS[id]

export const SoundPicture = ({ sound }: { sound: { drawing: JSX.Element } }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    {sound.drawing}
  </svg>
)
