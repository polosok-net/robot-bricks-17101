// Journey pictures: abstract model glyphs, tutorial pictograms and small UI glyphs.
// All drawn for Robot Bricks (own work, see ASSETS-LICENSES.md).
import type { ComponentChildren } from 'preact'
import { getBlockDef } from '../../program/blocks'
import type { Pictogram } from '../../journey/types'
import { BlockGlyph } from '../editor/blockIcons'

const stroke = {
  fill: 'none',
  stroke: 'currentColor',
  'stroke-linecap': 'round',
  'stroke-linejoin': 'round',
  'aria-hidden': true,
} as const

/** A 48×48 model glyph. */
const model = (children: ComponentChildren) =>
  function ModelSvg({ size = 72 }: { size?: number }) {
    return (
      <svg viewBox="0 0 48 48" width={size} height={size} stroke-width={2.6} {...stroke}>
        {children}
      </svg>
    )
  }

const MODEL_GLYPHS: Record<string, ReturnType<typeof model>> = {
  factory: model(
    <>
      <rect x="4" y="34" width="40" height="9" rx="4.5" />
      <circle cx="9" cy="38.5" r="1.6" fill="currentColor" />
      <circle cx="39" cy="38.5" r="1.6" fill="currentColor" />
      <path d="M8 34V7h9v27" />
      <path d="M17 11h16v6" />
      <path d="M27 17h12M29 17v5.5L32 26M37 17v5.5L34 26" />
      <rect x="29" y="28.5" width="8" height="5.5" rx="1.5" />
    </>,
  ),
  cat: model(
    <>
      <circle cx="21" cy="17" r="9" />
      <path d="M13.5 12.5L12 4l7 4.5M28.5 12.5L30 4l-7 4.5" />
      <circle cx="17.5" cy="17" r="1.4" fill="currentColor" />
      <circle cx="24.5" cy="17" r="1.4" fill="currentColor" />
      <path d="M13 26c-3.5 4-4.5 10-3.5 17h23c1-7 0-13-3.5-17" />
      <path d="M32.5 41c6 1 9-3 7-9" />
    </>,
  ),
  guitar: model(
    <>
      <path d="M20.5 22.5c-1.5-4.5-8-5-10.5-.5-1 1.8-.6 3.6-2 5-3 3-3 8.5 1 12s9 3.5 12 .5c1.4-1.4 3.2-1 5-2 4.5-2.5 4-9-.5-10.5" />
      <circle cx="17.5" cy="30.5" r="3" />
      <path d="M21 27l17-17" />
      <path d="M35.5 6.5l6 6-3.5 3.5-6-6z" />
      <path d="M12 35l4 4" />
    </>,
  ),
  rover: model(
    <>
      <rect x="4" y="31" width="40" height="12" rx="6" />
      <circle cx="10" cy="37" r="2.5" />
      <circle cx="24" cy="37" r="2.5" />
      <circle cx="38" cy="37" r="2.5" />
      <path d="M9 31v-9h30v9" />
      <path d="M31 22V12M26 12h10" />
      <path d="M15 26.5h8" />
    </>,
  ),
  robot: model(
    <>
      <rect x="14" y="6" width="20" height="13" rx="4" />
      <circle cx="20" cy="12.5" r="2" fill="currentColor" />
      <circle cx="28" cy="12.5" r="2" fill="currentColor" />
      <path d="M24 6V2.5" />
      <rect x="13" y="21" width="22" height="12" rx="3" />
      <path d="M13 25H7v7M35 25h6v7" />
      <rect x="10" y="35" width="28" height="9" rx="4.5" />
    </>,
  ),
  starter: model(
    <>
      <path d="M6 31V24l5-7h17l5 7v7z" />
      <circle cx="13" cy="34" r="5" />
      <circle cx="28" cy="34" r="5" />
      <path d="M36 21h6M39 18v6" />
      <path d="M20 17v-6M16 11h8" />
    </>,
  ),
  free: model(
    <>
      <rect x="4" y="9" width="17" height="13" rx="4" />
      <rect x="27" y="9" width="17" height="13" rx="4" />
      <rect x="15" y="27" width="17" height="13" rx="4" />
      <path d="M21 15.5h6M24 22v5" />
    </>,
  ),
}

export function ModelGlyph({ id, size }: { id: string; size?: number }) {
  const G = MODEL_GLYPHS[id] ?? MODEL_GLYPHS.free!
  return <G size={size} />
}

// --- small UI glyphs ----------------------------------------------------------------

const ui = (d: string, extra?: ComponentChildren) =>
  function UiSvg({ size = 26 }: { size?: number }) {
    return (
      <svg viewBox="0 0 24 24" width={size} height={size} stroke-width={2.4} {...stroke}>
        <path d={d} />
        {extra}
      </svg>
    )
  }

export const GoGlyph = ui('M9 6l7 6-7 6', <path d="M9 6l7 6-7 6z" fill="currentColor" />)

// --- tutorial pictograms --------------------------------------------------------------

/** A block tile in its category colour, as in the tray. */
export function MiniTile({ type, size = 52 }: { type: string; size?: number }) {
  const cat = getBlockDef(type)?.category ?? 'model'
  const def = getBlockDef(type)
  return (
    <span
      class={`mini-tile cat-${cat} ${def?.isTrigger ? 'pill' : ''}`}
      style={{ width: `${size}px`, height: `${size}px` }}
    >
      <BlockGlyph iconId={def?.iconId ?? 'model'} size={Math.round(size * 0.68)} />
    </span>
  )
}

const Finger = () => (
  <svg class="pg-finger" viewBox="0 0 24 24" width="34" height="34" stroke-width={2} {...stroke}>
    <path
      d="M9 11.5V5a1.5 1.5 0 0 1 3 0v5.5m0-1a1.5 1.5 0 0 1 3 0v1m0 0a1.5 1.5 0 0 1 3 0v1.5m-9-1.5-1.3-1.2a1.6 1.6 0 0 0-2.3 2.2L9 18c1 1.5 2.4 3 5 3h1a5 5 0 0 0 5-5v-4"
      fill="var(--card)"
    />
  </svg>
)

export function PictogramView({ p, modelGlyph }: { p: Pictogram; modelGlyph: string }) {
  switch (p.kind) {
    case 'drag':
      return (
        <span class="pg pg-drag" aria-hidden="true">
          <MiniTile type={p.block} />
          <svg
            class="pg-arrow"
            viewBox="0 0 24 24"
            width="30"
            height="30"
            stroke-width={2.6}
            {...stroke}
          >
            <path d="M5 19C7 10 12 6 19 5M14 3l5 2-2 5" />
          </svg>
          <Finger />
        </span>
      )
    case 'tapBlock':
      return (
        <span class="pg pg-tap" aria-hidden="true">
          <MiniTile type={p.block} />
          <span class="pg-ring" />
          <Finger />
        </span>
      )
    case 'block':
      return (
        <span class="pg" aria-hidden="true">
          <MiniTile type={p.block} size={60} />
        </span>
      )
    case 'order':
      return (
        <span class="pg pg-order" aria-hidden="true">
          {p.blocks.map((type, i) => (
            <MiniTile key={`${type}${i}`} type={type} size={p.blocks.length > 3 ? 34 : 44} />
          ))}
        </span>
      )
    case 'play':
      return (
        <span class="pg pg-play" aria-hidden="true">
          <span class="pg-playbtn">
            <svg viewBox="0 0 24 24" width="34" height="34" aria-hidden="true">
              <path d="M8 5.5l11 6.5-11 6.5z" fill="currentColor" />
            </svg>
          </span>
          <Finger />
        </span>
      )
    case 'model':
      return (
        <span class="pg pg-model" aria-hidden="true">
          <ModelGlyph id={modelGlyph} size={64} />
        </span>
      )
    case 'hand':
      return (
        <span class="pg pg-hand" aria-hidden="true">
          <svg viewBox="0 0 48 48" width="64" height="64" stroke-width={2.6} {...stroke}>
            <rect x="3" y="18" width="10" height="12" rx="3" />
            <circle cx="8" cy="24" r="2.5" fill="currentColor" />
            <path d="M17 19a7 7 0 0 1 0 10M21 16a11 11 0 0 1 0 16" />
            <path d="M31 40V24a2.5 2.5 0 0 1 5 0v6M36 21a2.5 2.5 0 0 1 5 0v11c0 5-3 9-8 9h-2M31 30l-2.5-2.5a2.5 2.5 0 0 0-3.5 3.5L31 37" />
          </svg>
        </span>
      )
    case 'sound':
      return (
        <span class="pg" aria-hidden="true">
          <MiniTile type="playSound" size={60} />
        </span>
      )
    default: {
      const never: never = p
      return <span>{String(never)}</span>
    }
  }
}
