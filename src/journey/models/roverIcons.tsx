// Glyphs for the Rover model blocks. Drawn for Robot Bricks (own work, see ASSETS-LICENSES.md):
// 24×24 grid, round strokes in the tile's ink colour, like the basic block glyphs.
import { svg, type Glyph } from '../../ui/editor/blockIcons'

/** The rover from the side: a low body on two wheels, facing right. */
const rover = (
  <>
    <rect x="2" y="12" width="11" height="5" rx="1.5" />
    <circle cx="5" cy="19.5" r="1.8" />
    <circle cx="10.5" cy="19.5" r="1.8" />
  </>
)
/** The lift arm down: the fork reaches forward to the floor. */
const armDown = <path d="M13 13.5l5.5 4.5h3.5" />
/** The lift arm up. */
const armUp = <path d="M13 13l5-6.5h3.5" />

/** A small arrow in the top-left corner, pointing up (1) or down (-1). */
const vArrow = (dir: 1 | -1, x = 5) =>
  dir === 1 ? (
    <path d={`M${x} 9V2.5M${x - 2.5} 5l2.5-2.5 2.5 2.5`} />
  ) : (
    <path d={`M${x} 2.5V9M${x - 2.5} 6.5l2.5 2.5 2.5-2.5`} />
  )

/** The sensor seen from the front: a box with two round eyes. */
const sensor = (
  <>
    <rect x="1.5" y="8" width="8" height="8" rx="2" />
    <circle cx="4" cy="12" r="1" fill="currentColor" />
    <circle cx="7" cy="12" r="1" fill="currentColor" />
  </>
)
/** A small trophy cup on the right. */
const cup = <path d="M15 6h6v2.5a3 3 0 0 1-6 0zM18 11.5V15M15.5 16.5h5" />

/** A small hourglass in the top-right corner (a "wait for" block). */
const hourglass = <path d="M17 2.5h5M17 9.5h5M17.5 2.5c0 2 3.5 1.5 3.5 3.5s-3.5 1.5-3.5 3.5" />

/** A curved arrow over the rover for a turn to the left (-1) or right (1). */
const turnArrow = (dir: 1 | -1) =>
  dir === 1 ? (
    <path d="M4 8.5a7 5 0 0 1 13-1.5M17.5 3v4h-4" />
  ) : (
    <path d="M17 8.5a7 5 0 0 0-13-1.5M3.5 3v4h4" />
  )

export const ROVER_ICONS: Record<string, Glyph> = {
  'rover-lift-up': svg(
    <>
      {rover}
      {armUp}
      {vArrow(1)}
    </>,
  ),
  'rover-lift-down': svg(
    <>
      {rover}
      {armDown}
      {vArrow(-1)}
    </>,
  ),
  'rover-lift-fast': svg(
    <>
      {rover}
      {armUp}
      {vArrow(1, 8)}
      <path d="M2 4h2M1.5 7h2.5" />
    </>,
  ),
  'rover-workout': svg(
    <>
      <path d="M6 12h12" />
      <rect x="2.5" y="8" width="3.5" height="8" rx="1" />
      <rect x="18" y="8" width="3.5" height="8" rx="1" />
      <path d="M12 2.5V6.5M10.5 4L12 2.5 13.5 4M12 21.5V17.5M10.5 20L12 21.5l1.5-1.5" />
    </>,
  ),
  'rover-proud': svg(
    <>
      {rover}
      {armUp}
      <path d="M17 2.5h5v1.5a2.5 2.5 0 0 1-5 0z" />
      <path d="M3 4l1.5 1.5M8.5 2v2M6 7.5h.01" />
    </>,
  ),
  'rover-near': svg(
    <>
      {sensor}
      {cup}
      <path d="M11.5 12h2" />
    </>,
  ),
  // The sensor, a gap with a double arrow, and whatever is there.
  'rover-distance': svg(
    <>
      {sensor}
      <path d="M12 12h6M14 10l-2 2 2 2M16 10l2 2-2 2" />
      <path d="M21.5 5v14" />
    </>,
  ),
  'rover-wait-near': svg(
    <>
      {sensor}
      <path d="M14 13.5h3M15.5 12v3" />
      <path d="M13 19.5h8" />
      {hourglass}
    </>,
  ),
  // The sensor box with a filled spot and an hourglass: wait until it sees a colour.
  'rover-wait-color': svg(
    <>
      {sensor}
      <circle cx="16.5" cy="13.5" r="2" fill="currentColor" />
      <path d="M13 19.5h8" />
      {hourglass}
    </>,
  ),
  'rover-forward': svg(
    <>
      {rover}
      {armDown}
      <path d="M4 5.5h13M14 2.5l3 3-3 3" />
    </>,
  ),
  'rover-back': svg(
    <>
      {rover}
      {armDown}
      <path d="M17 5.5H4M7 2.5l-3 3 3 3" />
    </>,
  ),
  'rover-turn-left': svg(
    <>
      {rover}
      {armDown}
      {turnArrow(-1)}
    </>,
  ),
  'rover-turn-right': svg(
    <>
      {rover}
      {armDown}
      {turnArrow(1)}
    </>,
  ),
  'rover-scoop': svg(
    <>
      {rover}
      {armDown}
      <path d="M21 14.5C20 7 12 3.5 6 6.5M6 6.5l1-3M6 6.5l3 1" />
    </>,
  ),
  'rover-dance': svg(
    <>
      {rover}
      {armUp}
      <path d="M6 8V2.5l4-1V7" />
      <circle cx="4.8" cy="8.3" r="1.3" fill="currentColor" />
      <circle cx="8.8" cy="7.3" r="1.3" fill="currentColor" />
    </>,
  ),
  // Drive up to the wall: the rover, a fast arrow and a brick wall ahead.
  'rover-to-wall': svg(
    <>
      {rover}
      <path d="M3 6.5h11M11 3.5l3 3-3 3M3 3.5h3M3 9.5h3" />
      <path d="M17.5 4.5h4.5v16h-4.5zM17.5 9.5h4.5M17.5 14.5h4.5M19.8 4.5v5M19.8 14.5v6" />
    </>,
  ),
  // Aim: a cross-hair that sweeps left and right.
  'rover-aim': svg(
    <>
      <circle cx="12" cy="14" r="5.5" />
      <circle cx="12" cy="14" r="1.2" fill="currentColor" />
      <path d="M12 6.5v3M12 18.5v3M4.5 14h3M16.5 14h3" />
      <path d="M2.5 7a8 6 0 0 1 6-4.5M7 1l1.5 1.5L7 4.5" />
      <path d="M21.5 7a8 6 0 0 0-6-4.5M17 1l-1.5 1.5L17 4.5" />
    </>,
  ),
  'rover-creep': svg(
    <>
      {rover}
      <path d="M15 14.5h.01M18 14.5h.01" stroke-width={2.8} />
      <path d="M22 9v11" />
      <path d="M4 6.5h8M10 4l2 2.5-2 2.5" />
    </>,
  ),

  // later themes
  'rover-bonk': svg(
    <>
      {rover}
      {armDown}
      <path d="M17 7.5v3M14 9l1.5 1.5M20 9l-1.5 1.5" />
      <path d="M6 9V3M3.5 6.5L6 9l2.5-2.5" />
    </>,
  ),
  'rover-bonk-bonk': svg(
    <>
      {rover}
      {armDown}
      <path d="M4 3v5M2 6l2 2 2-2M10 3v5M8 6l2 2 2-2M16 3v5M14 6l2 2 2-2" />
    </>,
  ),
  'rover-whirl': svg(
    <>
      <path d="M4 7h14M6 11h12M8 15h8M10 19h4" />
      <path d="M18 7a2 2 0 1 1 2 2" />
    </>,
  ),
  'rover-victory-spin': svg(
    <>
      <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 3v4h-4" />
      <path d="M9 13.5c1.6 1.6 4.4 1.6 6 0" />
      <path d="M9.5 10h.01M14.5 10h.01" stroke-width={2.8} />
    </>,
  ),
  'rover-snooze': svg(
    <>
      {rover}
      {armDown}
      <path d="M3 3h4l-4 5h4M10 4.5h3l-3 3.5h3" />
    </>,
  ),
  'rover-crowd': svg(
    <>
      <circle cx="6" cy="9" r="2.5" />
      <circle cx="18" cy="9" r="2.5" />
      <circle cx="12" cy="7" r="2.5" />
      <path d="M2 20a4 4 0 0 1 8 0M14 20a4 4 0 0 1 8 0M8 17.5a4 4 0 0 1 8 0" />
    </>,
  ),
  'rover-turn-around': svg(
    <>
      <path d="M16 20V9a5 5 0 0 0-10 0v4M3 10.5L6 13.5 9 10.5" />
    </>,
  ),
  'rover-spin': svg(
    <>
      <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 3v4h-4" />
      <circle cx="12" cy="12" r="1.5" fill="currentColor" />
    </>,
  ),
  'rover-race': svg(
    <>
      <path d="M5 21.5V3" />
      <path d="M5 3.5h14v9H5" />
      <path d="M9.5 3.5v4.5H5M14 3.5v4.5h5M9.5 8v4.5M14 8v4.5" />
    </>,
  ),
  'rover-turbo': svg(
    <>
      {rover}
      {armDown}
      <path d="M14.5 2.5l-4 5.5h4l-4 5.5" />
      <path d="M2 5h5M3 8h4" />
    </>,
  ),
  'rover-arc-left': svg(
    <>
      {rover}
      {armDown}
      <path d="M18 9C16 4 9 3 5 5.5M5 5.5l.5-3M5 5.5l3 .8" />
    </>,
  ),
  'rover-arc-right': svg(
    <>
      {rover}
      {armDown}
      <path d="M4 9c2-5 9-6 13-3.5M17 5.5l-.5-3M17 5.5l-3 .8" />
    </>,
  ),
  // A fuel gauge: the needle is close to empty.
  'rover-fuel': svg(
    <>
      <path d="M3 17a9 9 0 0 1 18 0z" />
      <path d="M12 17L6.5 12.5" />
      <path d="M12 8v1.5M17.5 10.5l-1 1" />
      <circle cx="12" cy="17" r="1.2" fill="currentColor" />
    </>,
  ),
  'rover-pit-stop': svg(
    <>
      <path d="M4 21V6a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v15M2.5 21h13M6.5 8h5" />
      <path d="M14 10h2.5a1.5 1.5 0 0 1 1.5 1.5V16a1.5 1.5 0 0 0 3 0V8l-2.5-2.5" />
    </>,
  ),
  'rover-music': svg(
    <>
      <path d="M9 18V5l11-2v13" />
      <circle cx="6.5" cy="18" r="2.5" fill="currentColor" />
      <circle cx="17.5" cy="16" r="2.5" fill="currentColor" />
    </>,
  ),
  'rover-honk': svg(
    <>
      {rover}
      {armDown}
      <path d="M8 7.5c1.5-1 1.5-3 0-4M11 9c3-2 3-6 0-8" />
    </>,
  ),

  // cards for the activities that are coming later
  'rover-launcher': svg(
    <>
      {rover}
      <path d="M13 13l7-7" />
      <circle cx="20.5" cy="4" r="2" />
    </>,
  ),
  'rover-target': svg(
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1.3" fill="currentColor" />
    </>,
  ),
  'rover-plow': svg(
    <>
      {rover}
      <path d="M14 14.5h3M17.5 9l3-1v13l-3-1z" />
    </>,
  ),
  'rover-ears': svg(
    <>
      <circle cx="12" cy="14" r="6.5" />
      <circle cx="5.5" cy="6.5" r="3.5" />
      <circle cx="18.5" cy="6.5" r="3.5" />
      <path d="M9.5 16.5c1.5 1.3 3.5 1.3 5 0" />
    </>,
  ),
  'rover-flag': svg(
    <>
      <path d="M6 21.5V3" />
      <path d="M6 3.5h12l-3 4 3 4H6" />
    </>,
  ),
}
