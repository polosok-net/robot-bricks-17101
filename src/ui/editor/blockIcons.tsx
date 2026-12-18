// Block glyphs, drawn for Robot Bricks (own work, see ASSETS-LICENSES.md). 24×24 grid, round
// strokes in the tile's ink colour. Model packs add their own glyphs with registerBlockIcon.
import type { ComponentChildren, JSX } from 'preact'
import { getBlockDef, type Category } from '../../program/blocks'
import { en, type MessageKey } from '../../i18n/en'
import { t } from '../../i18n'

export interface GlyphProps {
  size?: number
  class?: string
  /** Mirror the glyph, for example a motor turning backwards. */
  flip?: boolean
}

export type Glyph = (p: GlyphProps) => JSX.Element

/** Wraps 24×24 stroke paths as a glyph (also used by model packs for their own icons). */
export const svg = (children: ComponentChildren) =>
  function GlyphSvg({ size = 40, class: cls, flip }: GlyphProps) {
    return (
      <svg
        viewBox="0 0 24 24"
        width={size}
        height={size}
        class={cls}
        fill="none"
        stroke="currentColor"
        stroke-width={2.2}
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
        style={flip ? { transform: 'scaleX(-1)' } : undefined}
      >
        {children}
      </svg>
    )
  }

/** A motor output: a round hub with a cross-shaped axle hole. */
const axle = (cx: number, cy: number, r = 5) => (
  <>
    <circle cx={cx} cy={cy} r={r} />
    <path d={`M${cx - r * 0.45} ${cy}h${r * 0.9}M${cx} ${cy - r * 0.45}v${r * 0.9}`} />
  </>
)

const ICONS: Record<string, Glyph> = {
  start: svg(<path d="M8 5.5l11 6.5-11 6.5z" fill="currentColor" />),
  idle: svg(
    <>
      <circle cx="10" cy="13" r="7.5" />
      <path d="M10 9v4.5l2.5 1.5" />
      <path d="M16.5 2.5h4l-4 4h4" />
    </>,
  ),
  tilt: svg(
    <>
      <rect x="5" y="9" width="12" height="7" rx="2" transform="rotate(-18 11 12.5)" />
      <path d="M4 20.5h16" />
      <path d="M17.5 3.5a6 6 0 0 1 3 4.5M20.5 8l-.2-2.6-2.4.8" />
    </>,
  ),
  // A fingertip knocking on the hub, with two short impact lines.
  tap: svg(
    <>
      <rect x="3.5" y="14" width="17" height="6.5" rx="2" />
      <path d="M12 3.5v7M9.5 8.5l2.5 2.5 2.5-2.5" />
      <path d="M5.5 8.5l1.8 2M18.5 8.5l-1.8 2" />
    </>,
  ),
  'eye-color': svg(
    <>
      <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z" />
      <circle cx="12" cy="12" r="3" fill="currentColor" />
      <path d="M19 2.5l1 2M22 5l-2 .5M16.5 2l.3 2" />
    </>,
  ),
  'eye-distance': svg(
    <>
      <path d="M2 12s2.7-4.5 7-4.5S16 12 16 12s-2.7 4.5-7 4.5S2 12 2 12z" />
      <circle cx="9" cy="12" r="2" fill="currentColor" />
      <path d="M18.5 8.5a5 5 0 0 1 0 7M21 6a8.5 8.5 0 0 1 0 12" />
    </>,
  ),
  loud: svg(
    <>
      <path d="M3 9.5v5h3.5l4.5 4v-13l-4.5 4z" />
      <path d="M14.5 9a4 4 0 0 1 0 6M17 6.5a7.5 7.5 0 0 1 0 11M19.5 4a11 11 0 0 1 0 16" />
    </>,
  ),
  'motor-run': svg(
    <>
      {axle(10, 13)}
      <path d="M17.5 13a7.5 7.5 0 1 1-4.2-6.8" />
      <path d="M13.8 3.6l-.5 2.8 2.8.7" />
      <path d="M20 6.5h3M20.5 9.5h2.5" />
    </>,
  ),
  'motor-time': svg(
    <>
      {axle(8.5, 15.5, 4.5)}
      <path d="M14 15.5a5.5 5.5 0 1 1-3.4-5.1" />
      <circle cx="17.5" cy="6.5" r="4.5" />
      <path d="M17.5 4.3v2.2l1.6 1" />
    </>,
  ),
  'motor-degrees': svg(
    <>
      {axle(8, 16, 3.8)}
      <path d="M8 16h13M8 16L16.5 4.5" />
      <path d="M15.5 16a7.5 7.5 0 0 0-2.6-5.7" />
    </>,
  ),
  'motor-rotations': svg(
    <>
      {axle(12, 12, 4)}
      <path d="M20 12a8 8 0 1 1-2.3-5.6" />
      <path d="M18.4 2.8l-.7 3.6 3.6.6" />
    </>,
  ),
  'motor-stop': svg(
    <>
      {axle(9, 12)}
      <path d="M15.5 12a6.5 6.5 0 1 1-2.6-5.2" />
      <rect x="15.5" y="3.5" width="6" height="6" rx="1.2" fill="currentColor" />
    </>,
  ),
  drive: svg(
    <>
      <circle cx="6.5" cy="17" r="3.5" />
      <circle cx="17.5" cy="17" r="3.5" />
      <path d="M3.5 12.5h17" />
      <path d="M8 8h10M15 5l3 3-3 3" />
    </>,
  ),
  led: svg(
    <>
      <path d="M8.5 15.5a6 6 0 1 1 7 0V18h-7z" />
      <path d="M9.5 21h5" />
      <path d="M12 1.5v1.5M3 10h1.5M19.5 10H21M5.5 3.5l1 1M18.5 3.5l-1 1" />
    </>,
  ),
  sound: svg(
    <>
      <path d="M9 18V5.5l10-2V16" />
      <circle cx="6.5" cy="18" r="2.5" fill="currentColor" />
      <circle cx="16.5" cy="16" r="2.5" fill="currentColor" />
    </>,
  ),
  // A microphone with a record dot: record your own sound.
  'record-sound': svg(
    <>
      <rect x="5" y="2.5" width="7" height="11" rx="3.5" />
      <path d="M2.5 10.5a6 6 0 0 0 12 0M8.5 16.5v4.5M5.5 21h6" />
      <circle cx="19" cy="17" r="3" fill="currentColor" />
    </>,
  ),
  // A note with arrows up and down beside it: higher or lower.
  'sound-pitch': svg(
    <>
      <path d="M8 18V5l7-1.5" />
      <circle cx="5.5" cy="18" r="2.5" fill="currentColor" />
      <path d="M19 3.5v7M16.5 6l2.5-2.5L21.5 6M19 13.5v7M16.5 18l2.5 2.5 2.5-2.5" />
    </>,
  ),
  // A sound wave that repeats, smaller and smaller: echo.
  'sound-echo': svg(
    <>
      <path d="M3 9v6M6 6v12" />
      <path d="M10.5 8.5v7M13.5 10v4" />
      <path d="M17.5 10.5v3M20 11.3v1.4" />
    </>,
  ),
  // The send mast with a dice beside it: send a surprise signal.
  'signal-random': svg(
    <>
      <path d="M5 21l3-9 3 9M6.2 17.5h3.6" />
      <circle cx="8" cy="10" r="1.6" fill="currentColor" />
      <path d="M4.3 6.5a5 5 0 0 0 0 7M11.7 6.5a5 5 0 0 1 0 7" />
      <rect x="14.5" y="3" width="7" height="7" rx="1.5" />
      <circle cx="16.8" cy="5.3" r="0.6" fill="currentColor" />
      <circle cx="19.2" cy="7.7" r="0.6" fill="currentColor" />
    </>,
  ),
  wait: svg(
    <>
      <path d="M6.5 3h11M6.5 21h11" />
      <path d="M7.5 3c0 5 9 5 9 9s-9 4-9 9M16.5 3c0 5-9 5-9 9s9 4 9 9" />
      <path d="M10 18.5h4" />
    </>,
  ),
  repeat: svg(
    <>
      <path d="M4 11V9.5A3.5 3.5 0 0 1 7.5 6H19M16 3l3 3-3 3" />
      <path d="M20 13v1.5a3.5 3.5 0 0 1-3.5 3.5H5M8 21l-3-3 3-3" />
    </>,
  ),
  forever: svg(
    <path d="M12 12c-2-2.8-3.6-4-5.5-4a4 4 0 0 0 0 8c1.9 0 3.5-1.2 5.5-4zm0 0c2 2.8 3.6 4 5.5 4a4 4 0 0 0 0-8c-1.9 0-3.5 1.2-5.5 4z" />,
  ),
  'wait-random': svg(
    <>
      <path d="M3.5 3h9M3.5 21h9" />
      <path d="M4.5 3c0 5 7 5 7 9s-7 4-7 9M11.5 3c0 5-7 5-7 9s7 4 7 9" />
      <rect x="14.5" y="9" width="7" height="7" rx="1.5" />
      <circle cx="16.8" cy="11.3" r="0.6" fill="currentColor" />
      <circle cx="19.2" cy="13.7" r="0.6" fill="currentColor" />
    </>,
  ),
  'random-order': svg(
    <>
      <path d="M3 7h3c4.5 0 6.5 10 11 10h3.5M18 14l3 3-3 3" />
      <path d="M3 17h3c1.8 0 3.1-1.6 4.3-3.6M13.7 9.6C14.9 8 16 7 17.5 7h3M18 4l3 3-3 3" />
    </>,
  ),
  'stop-others': svg(
    <>
      <path d="M3 6h6M3 12h6M3 18h6" />
      <rect x="13" y="7" width="9" height="10" rx="2" fill="currentColor" />
    </>,
  ),
  // A flag on a pole with a stop bar under it: the program ends here.
  end: svg(
    <>
      <path d="M6 20V4M6 4h11l-2.5 3.5L17 11H6" />
      <path d="M3 20.5h12" />
      <rect x="15.5" y="15" width="6" height="6" rx="1.2" fill="currentColor" />
    </>,
  ),
  // A little mast sending waves outwards: send a signal.
  'signal-out': svg(
    <>
      <path d="M8 21l3-9 3 9M9.2 17.5h3.6" />
      <circle cx="11" cy="10" r="1.6" fill="currentColor" />
      <path d="M7.3 6.5a5 5 0 0 0 0 7M14.7 6.5a5 5 0 0 1 0 7M4.6 4a8.5 8.5 0 0 0 0 12M17.4 4a8.5 8.5 0 0 1 0 12" />
    </>,
  ),
  // Waves arriving at an ear-like dish: when a signal comes in.
  'signal-in': svg(
    <>
      <path d="M3 8a8 8 0 0 1 0 8M6 10a4 4 0 0 1 0 4" />
      <path d="M21 5.5v13a6.5 6.5 0 0 1-9-6.5 6.5 6.5 0 0 1 9-6.5z" />
      <circle cx="16.5" cy="12" r="1.6" fill="currentColor" />
    </>,
  ),
  model: svg(
    <path d="M5 8h3.2a2.3 2.3 0 1 1 4.6 0H16v3.2a2.3 2.3 0 1 1 0 4.6V19h-3.2a2.3 2.3 0 1 0-4.6 0H5v-3.2a2.3 2.3 0 1 0 0-4.6z" />,
  ),
}

/** Category tab glyphs. */
const CATEGORY_ICONS: Record<Category, Glyph> = {
  trigger: svg(
    <>
      <path d="M5 21V4M5 4h11l-2.5 4L16 12H5" />
    </>,
  ),
  motor: svg(
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" />
    </>,
  ),
  light: ICONS.led!,
  sound: ICONS.sound!,
  control: ICONS.repeat!,
  model: ICONS.model!,
}

/** Lets a model pack add glyphs for its composite blocks. */
export function registerBlockIcon(iconId: string, glyph: Glyph): void {
  ICONS[iconId] = glyph
}

export const hasBlockIcon = (iconId: string) => iconId in ICONS

export function BlockGlyph({ iconId, ...p }: GlyphProps & { iconId: string }) {
  const G = ICONS[iconId] ?? ICONS.model!
  return <G {...p} />
}

export function CategoryGlyph({ category, ...p }: GlyphProps & { category: Category }) {
  const G = CATEGORY_ICONS[category]
  return <G {...p} />
}

const labels: Record<string, string> = {}

/** Lets a model pack name its composite blocks (used for aria labels and titles). */
export function registerBlockLabel(type: string, label: string): void {
  labels[type] = label
}

/** The spoken / tooltip name of a block type. Never undefined. */
export function blockLabel(type: string): string {
  const key = `block.${type}`
  if (key in en) return t(key as MessageKey)
  if (labels[type]) return labels[type]
  const def = getBlockDef(type)
  if (def?.category === 'model') return t('block.model')
  return type
}
