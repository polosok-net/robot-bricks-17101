// Glyphs for the Getting started blocks. Drawn for Robot Bricks (own work, see
// ASSETS-LICENSES.md): 24×24 grid, round strokes in the tile's ink colour.
import { svg, type Glyph } from '../../ui/editor/blockIcons'

/** A small vehicle seen from the side. */
const car = (
  <>
    <path d="M3 15.5V12l2.5-3.5h7L15 12v3.5z" />
    <circle cx="6" cy="17" r="2" />
    <circle cx="12" cy="17" r="2" />
  </>
)

export const STARTER_ICONS: Record<string, Glyph> = {
  // The car sees something in front of it.
  'starter-near': svg(
    <>
      <g transform="translate(-2 0)">{car}</g>
      <path d="M15 11a3 3 0 0 1 0 4M17.5 9a6 6 0 0 1 0 8M21.5 7v12" />
    </>,
  ),
  // The car stands still for a moment: two pause bars above it.
  'starter-wait': svg(
    <>
      <g transform="translate(3 2)">{car}</g>
      <path d="M10 2.5v5M14 2.5v5" />
    </>,
  ),
  'starter-forward': svg(
    <>
      {car}
      <path d="M17 12h5M19.5 9.5L22 12l-2.5 2.5" />
    </>,
  ),
  'starter-back': svg(
    <>
      <g transform="translate(6 0)">{car}</g>
      <path d="M7 6H2M4.5 3.5L2 6l2.5 2.5" />
    </>,
  ),
  'starter-arc-left': svg(
    <>
      <path d="M17 21V13a6 6 0 0 0-6-6H5" />
      <path d="M8 4L5 7l3 3" />
    </>,
  ),
  'starter-arc-right': svg(
    <>
      <path d="M7 21V13a6 6 0 0 1 6-6h6" />
      <path d="M16 4l3 3-3 3" />
    </>,
  ),
  'starter-spin': svg(
    <>
      <path d="M20 12a8 8 0 1 1-2.3-5.6" />
      <path d="M18.4 2.8l-.7 3.6 3.6.6" />
      <rect x="9" y="9" width="6" height="6" rx="1.5" />
    </>,
  ),
  'starter-turn': svg(
    <>
      <path d="M6 20V10a5 5 0 0 1 10 0v4" />
      <path d="M13 11.5l3 3 3-3" />
    </>,
  ),
  'starter-escape': svg(
    <>
      <g transform="translate(6 0)">{car}</g>
      <path d="M1.5 10h3M1 13h4M1.5 16h3" />
      <path d="M16 4.5l2.5-2M19 7l3-1" />
    </>,
  ),
  // A speech bubble with a little wave in it: say hello.
  'starter-hello': svg(
    <>
      <path d="M4 4h16v11H11l-4 4v-4H4z" />
      <path d="M8 10c1-1.5 2-1.5 3 0s2 1.5 3 0 2-1.5 3 0" />
    </>,
  ),
  // A puff of air from the back of the car: toot.
  'starter-toot': svg(
    <>
      <g transform="translate(6 0)">{car}</g>
      <circle cx="4" cy="13" r="2" />
      <circle cx="2.5" cy="8.5" r="1.4" />
      <circle cx="6" cy="7" r="1" />
    </>,
  ),
  // Two short notes: beep beep.
  'starter-beep-beep': svg(
    <>
      <path d="M4 18V8M4 8h5M14 18V8M14 8h5" />
      <circle cx="4" cy="18" r="2" fill="currentColor" />
      <circle cx="14" cy="18" r="2" fill="currentColor" />
    </>,
  ),
  'starter-propeller': svg(
    <>
      <circle cx="12" cy="12" r="2" />
      <path d="M12 10c-1-3-1-6 0-7.5 1 1.5 1 4.5 0 7.5zM13.8 13c3 .8 5.5 2.4 6.3 4-1.8.2-4.4-1.2-6.3-4zM10.2 13c-3 .8-5.5 2.4-6.3 4 1.8.2 4.4-1.2 6.3-4z" />
    </>,
  ),
  'starter-prop-start': svg(
    <>
      <circle cx="9" cy="12" r="1.8" />
      <path d="M9 10.2c-.8-2.6-.8-5 0-6.2.8 1.2.8 3.6 0 6.2zM10.6 13c2.5.7 4.6 2 5.2 3.4-1.5.2-3.6-1-5.2-3.4zM7.4 13c-2.5.7-4.6 2-5.2 3.4 1.5.2 3.6-1 5.2-3.4z" />
      <path d="M17 20h1.5M19 16.5h2M20 13h2.5" />
    </>,
  ),
  'starter-turbo': svg(
    <>
      <path d="M13 2.5L6 13h5l-1.5 8.5L18 10h-5z" />
    </>,
  ),
}
