// Glyphs for the Factory model blocks. Drawn for Robot Bricks (own work, see ASSETS-LICENSES.md):
// 24×24 grid, round strokes in the tile's ink colour, like the basic block glyphs.
import { svg, type Glyph } from '../../ui/editor/blockIcons'

/** A gripper: rod from the rail, a cross bar and two jaws. */
const claw = (x: number, y: number) => (
  <path
    d={`M${x} 3v${y - 3}M${x - 5} ${y}h10M${x - 3.5} ${y}v4.5L${x - 1} ${y + 8}M${x + 3.5} ${y}v4.5L${x + 1} ${y + 8}`}
  />
)

/**
 * The little robot as five layers, feet at the bottom. A brick block fills its own layer, so
 * the glyph says where the brick goes (shape, not colour, tells them apart).
 */
const LAYERS = [
  'M5 18.5h14v3H5z', // feet
  'M8 14.5h8v3H8z', // body
  'M6 11h12.5l-1.5 2.5H6z', // arm
  'M9 8.5h6v1.5H9z', // neck
  'M7 2.5h10v5H7z', // head
]
const robot = (filled: number) =>
  svg(
    <>
      {LAYERS.map((d, i) =>
        i === filled ? (
          <path key={i} d={d} fill="currentColor" />
        ) : (
          <path key={i} d={d} stroke-width={1.4} opacity={0.55} />
        ),
      )}
      {filled === 4 && <path d="M10 5h.01M14 5h.01" stroke="var(--cat)" stroke-width={2.4} />}
    </>,
  )

export const FACTORY_ICONS: Record<string, Glyph> = {
  'factory-belt': svg(
    <>
      <rect x="2.5" y="10" width="19" height="8.5" rx="4.25" />
      <circle cx="6.75" cy="14.25" r="1.5" fill="currentColor" />
      <circle cx="17.25" cy="14.25" r="1.5" fill="currentColor" />
      <path d="M7 5.5h9.5M14 3l2.5 2.5L14 8" />
    </>,
  ),
  'factory-grip-down': svg(
    <>
      <path d="M3 3h13" />
      {claw(9.5, 10)}
      <path d="M20 11v9M17.5 17.5l2.5 2.5 2.5-2.5" />
    </>,
  ),
  'factory-grip-up': svg(
    <>
      <path d="M3 3h13" />
      {claw(9.5, 10)}
      <path d="M20 20v-9M17.5 13.5l2.5-2.5 2.5 2.5" />
    </>,
  ),
  // The gripper on its rail with a level mark beside it: gripper to a height.
  'factory-grip-to': svg(
    <>
      <path d="M3 3h13" />
      {claw(9.5, 10)}
      <path d="M17.5 13.5h5M20 6v15" />
    </>,
  ),
  // The belt with a pin on it: belt to a spot.
  'factory-belt-to': svg(
    <>
      <rect x="2.5" y="13" width="19" height="7.5" rx="3.75" />
      <circle cx="6.5" cy="16.75" r="1.3" fill="currentColor" />
      <circle cx="17.5" cy="16.75" r="1.3" fill="currentColor" />
      <path d="M12 11V8.5" />
      <circle cx="12" cy="5.5" r="3" />
    </>,
  ),
  // Three stacked lights in a frame: a countdown.
  'factory-countdown': svg(
    <>
      <rect x="7" y="2.5" width="10" height="19" rx="3" />
      <circle cx="12" cy="7" r="1.8" fill="currentColor" />
      <circle cx="12" cy="12" r="1.8" />
      <circle cx="12" cy="17" r="1.8" />
    </>,
  ),
  // An hourglass beside the sensor's eye: wait for a colour.
  'factory-wait-color': svg(
    <>
      <path d="M2.5 3h7M2.5 21h7M3.5 3c0 5 5 5 5 9s-5 4-5 9M8.5 3c0 5-5 5-5 9s5 4 5 9" />
      <path d="M12 12s2.2-4 5.5-4 5.5 4 5.5 4-2.2 4-5.5 4-5.5-4-5.5-4z" />
      <circle cx="17.5" cy="12" r="1.6" fill="currentColor" />
    </>,
  ),
  // An hourglass beside sound waves: wait until it gets loud.
  'factory-wait-loud': svg(
    <>
      <path d="M2.5 3h7M2.5 21h7M3.5 3c0 5 5 5 5 9s-5 4-5 9M8.5 3c0 5-5 5-5 9s5 4 5 9" />
      <path d="M13 9a4 4 0 0 1 0 6M16 6.5a7.5 7.5 0 0 1 0 11M19 4a11 11 0 0 1 0 16" />
    </>,
  ),
  // An hourglass beside a hand coming close: wait until something is close.
  'factory-wait-near': svg(
    <>
      <path d="M2.5 3h7M2.5 21h7M3.5 3c0 5 5 5 5 9s-5 4-5 9M8.5 3c0 5-5 5-5 9s5 4 5 9" />
      <path d="M21.5 12H13M16 9l-3 3 3 3" />
      <path d="M21.5 7v10" />
    </>,
  ),
  'factory-spin': svg(
    <>
      <path d="M12 21V9.5M8.5 9.5L12 3l3.5 6.5z" />
      <path d="M4.5 13.5c0 1.9 3.4 3.5 7.5 3.5s7.5-1.6 7.5-3.5" />
      <path d="M17 18.8l2.5-1.8-2.6-1.2" />
    </>,
  ),
  'factory-brick-base': robot(0),
  'factory-brick-body': robot(1),
  'factory-brick-arm': robot(2),
  'factory-brick-neck': robot(3),
  'factory-brick-head': robot(4),
  'factory-roll-out': svg(
    <>
      <rect x="2" y="17" width="15" height="4.5" rx="2.25" />
      <path d="M5.5 15.5v-4h4v4M6 10V6.5h3V10" />
      <path d="M13 9h8M18.5 6.5L21 9l-2.5 2.5" />
    </>,
  ),
  'factory-randomize': svg(
    <>
      <rect x="3.5" y="3.5" width="17" height="17" rx="4" />
      <circle cx="8.5" cy="8.5" r="1.4" fill="currentColor" />
      <circle cx="15.5" cy="8.5" r="1.4" fill="currentColor" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" />
      <circle cx="8.5" cy="15.5" r="1.4" fill="currentColor" />
      <circle cx="15.5" cy="15.5" r="1.4" fill="currentColor" />
    </>,
  ),
  'factory-eject': svg(
    <>
      <rect x="2" y="16.5" width="12" height="5" rx="2.5" />
      <path d="M15.5 4.5l5 1.8-1.8 5-5-1.8z" />
      <path d="M6 13c2-4 4.5-6.5 7.5-7.5" stroke-dasharray="1.5 3" />
      <path d="M20.5 14.5l1 1.5M18 17l.5 2" />
    </>,
  ),
  'factory-win': svg(
    <>
      <path d="M7 3.5h10v5a5 5 0 0 1-10 0z" />
      <path d="M7 5.5H4.5a2.8 2.8 0 0 0 2.8 4.2M17 5.5h2.5a2.8 2.8 0 0 1-2.8 4.2" />
      <path d="M12 13.5v3.5M8.5 21h7M9.5 17h5v4h-5z" />
    </>,
  ),
  'factory-lose': svg(
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M8 17c1.2-1.4 2.5-2 4-2s2.8.6 4 2" />
      <path d="M7.5 8l2.5 2.5M10 8l-2.5 2.5M14 8l2.5 2.5M16.5 8L14 10.5" />
    </>,
  ),
  'factory-music': svg(
    <>
      <path d="M8 18V7l9-2.5V16" />
      <circle cx="5.8" cy="18" r="2.2" fill="currentColor" />
      <circle cx="14.8" cy="16" r="2.2" fill="currentColor" />
      <path d="M20.5 2.5v4M18.5 4.5h4" />
    </>,
  ),
  'factory-hand': svg(
    <>
      <path d="M7 21v-9.5a1.6 1.6 0 0 1 3.2 0V15M10.2 11V6.5a1.6 1.6 0 0 1 3.2 0V15M13.4 8a1.6 1.6 0 0 1 3.2 0v7.5a5.5 5.5 0 0 1-5.5 5.5H7" />
      <path d="M19.5 6.5a4 4 0 0 1 0 5M21.8 4.3a7.5 7.5 0 0 1 0 9.4" />
    </>,
  ),
  'factory-claw': svg(
    <>
      {claw(9, 7.5)}
      <path d="M3.5 21h11" />
      <circle cx="19" cy="6" r="3.5" />
      <path d="M19 4.3V6l1.2.8" />
    </>,
  ),
  'factory-runner': svg(
    <>
      <circle cx="14" cy="4.5" r="2" />
      <path d="M9 9.5l4-1.5 2.5 3 3 1M13 8l-2 5 3.5 2.5-1 5M11 13l-3.5 3H4" />
    </>,
  ),
}
