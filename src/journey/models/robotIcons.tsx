// Glyphs for the Robot model blocks. Drawn for Robot Bricks (own work, see ASSETS-LICENSES.md):
// 24×24 grid, round strokes in the tile's ink colour, like the basic block glyphs.
import { svg, type Glyph } from '../../ui/editor/blockIcons'

/** A round-cornered robot head; the eyes look left (-1), ahead (0) or right (1). */
const head = (look: -1 | 0 | 1, x = 0) => (
  <>
    <rect x={x + 5} y="7" width="14" height="11" rx="3.5" />
    <path d={`M${x + 12} 7V4.5`} />
    <circle cx={x + 9.5 + look * 1.6} cy="12.5" r="1.6" fill="currentColor" />
    <circle cx={x + 14.5 + look * 1.6} cy="12.5" r="1.6" fill="currentColor" />
  </>
)

/** A speech bubble with its tail at the bottom left. */
const bubble = (
  <path d="M5 4h14a2.5 2.5 0 0 1 2.5 2.5v7A2.5 2.5 0 0 1 19 16h-8l-4.5 4v-4H5a2.5 2.5 0 0 1-2.5-2.5v-7A2.5 2.5 0 0 1 5 4z" />
)

/** A track seen from the side (a long rounded loop with two wheels). */
const track = (y: number) => (
  <>
    <rect x="3" y={y} width="18" height="6" rx="3" />
    <circle cx="6" cy={y + 3} r="1.2" fill="currentColor" />
    <circle cx="18" cy={y + 3} r="1.2" fill="currentColor" />
  </>
)

/** An open hand, palm forward. */
const hand = (
  <path d="M7 21v-9a1.5 1.5 0 0 1 3 0v3M10 11V5.5a1.5 1.5 0 0 1 3 0V15M13 7a1.5 1.5 0 0 1 3 0v8.5A5.5 5.5 0 0 1 10.5 21H7" />
)

/** A small hourglass in the top-right corner (a "wait for" block). */
const hourglass = <path d="M17 2.5h5M17 9.5h5M17.5 2.5c0 2 3.5 1.5 3.5 3.5s-3.5 1.5-3.5 3.5" />

export const ROBOT_ICONS: Record<string, Glyph> = {
  'robot-head-left': svg(
    <>
      {head(-1, 1.5)}
      <path d="M4.5 20.5H1.5M3 19l-1.5 1.5L3 22" />
    </>,
  ),
  'robot-head-right': svg(
    <>
      {head(1, -1.5)}
      <path d="M19.5 20.5h3M21 19l1.5 1.5L21 22" />
    </>,
  ),
  'robot-head-straight': svg(
    <>
      {head(0)}
      <path d="M12 20.5v2" />
    </>,
  ),
  'robot-talk': svg(
    <>
      {bubble}
      <path d="M7 8.5h10M7 12h6" />
    </>,
  ),
  'robot-cheer': svg(
    <>
      {bubble}
      <path d="M12 7v4" />
      <path d="M12 13.4h.01" stroke-width={2.8} />
    </>,
  ),
  'robot-ask': svg(
    <>
      {bubble}
      <path d="M9.8 8.3a2.3 2.3 0 1 1 3.3 2c-.8.4-1.1.9-1.1 1.6" />
      <path d="M12 14h.01" stroke-width={2.8} />
    </>,
  ),
  'robot-say': svg(
    <>
      {bubble}
      <path d="M7 10h.01M12 10h.01M17 10h.01" stroke-width={2.8} />
    </>,
  ),
  'robot-wake': svg(
    <>
      {head(0, 0)}
      <path d="M2 9.5l2 1M22 9.5l-2 1M2.5 15h2M21.5 15h-2" />
      <path d="M8.5 21.5h7" />
    </>,
  ),
  'robot-try-drive': svg(
    <>
      {track(15)}
      <path d="M9.5 5.5a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1.9-1.1 1.6" />
      <path d="M12 11.8h.01" stroke-width={2.8} />
    </>,
  ),
  'robot-forward': svg(
    <>
      {track(15)}
      <path d="M12 12V3M8.5 6.5L12 3l3.5 3.5" />
    </>,
  ),
  'robot-back': svg(
    <>
      {track(3)}
      <path d="M12 12v9M8.5 17.5L12 21l3.5-3.5" />
    </>,
  ),
  'robot-turn-left': svg(
    <>
      <path d="M17 21v-7a6 6 0 0 0-6-6H5" />
      <path d="M8.5 4.5L5 8l3.5 3.5" />
    </>,
  ),
  'robot-turn-right': svg(
    <>
      <path d="M7 21v-7a6 6 0 0 1 6-6h6" />
      <path d="M15.5 4.5L19 8l-3.5 3.5" />
    </>,
  ),
  'robot-turn-around': svg(
    <>
      <path d="M16 21V10a5 5 0 0 0-10 0v4" />
      <path d="M3 11l3 3.5L9 11" />
    </>,
  ),
  'robot-spin': svg(
    <>
      <path d="M20 12a8 8 0 1 1-2.4-5.7" />
      <path d="M18.5 2.5v4.2h-4.2" />
      <circle cx="12" cy="12" r="2" fill="currentColor" />
    </>,
  ),
  'robot-spin-sway': svg(
    <>
      <path d="M15.5 19.2A8 8 0 1 1 17.6 6.3" />
      <path d="M18.5 2.5v4.2h-4.2" />
      <path d="M17 14.5l5 5M22 14.5l-5 5" />
    </>,
  ),
  'robot-handshake': svg(
    <>
      {hand}
      <path d="M18.5 3.5v6M16.5 5.5l2-2 2 2M16.5 7.5l2 2 2-2" />
    </>,
  ),
  'robot-wait-handshake': svg(
    <>
      {hand}
      {hourglass}
    </>,
  ),
  'robot-wait-loud': svg(
    <>
      <path d="M3 10v4h3l4.5 4V6L6 10z" />
      <path d="M13.5 9a4 4 0 0 1 0 6" />
      {hourglass}
    </>,
  ),
  // later themes
  'robot-turn-random': svg(
    <>
      <path d="M20 12a8 8 0 1 1-2.4-5.7" />
      <path d="M18.5 2.5v4.2h-4.2" />
      <path d="M10 9.8a2.2 2.2 0 1 1 3 2c-.6.3-1 .8-1 1.4" />
      <path d="M12 16h.01" stroke-width={2.8} />
    </>,
  ),
  'robot-head-shake': svg(
    <>
      {head(0)}
      <path d="M2 10.5l1.5 2-1.5 2M22 10.5l-1.5 2 1.5 2" />
    </>,
  ),
  'robot-disco': svg(
    <>
      <circle cx="12" cy="13" r="7" />
      <path d="M5 13h14M12 6v14M7 8.5c3 2 7 2 10 0M7 17.5c3-2 7-2 10 0" />
      <path d="M12 2v4" />
    </>,
  ),
  'robot-police-ask': svg(
    <>
      {bubble}
      <path d="M8.5 8l3.5-2 3.5 2v2.5c0 1.6-1.5 2.8-3.5 3.5-2-.7-3.5-1.9-3.5-3.5z" />
    </>,
  ),
  'robot-police-say': svg(
    <>
      {bubble}
      <path d="M8.5 7.5l3.5-2 3.5 2V10c0 1.6-1.5 2.8-3.5 3.5-2-.7-3.5-1.9-3.5-3.5z" />
      <path d="M10.5 9.6l1.2 1.2 2-2.2" />
    </>,
  ),
  'robot-siren': svg(
    <>
      <path d="M6 20v-6a6 6 0 0 1 12 0v6" />
      <path d="M3.5 20.5h17M12 11v3" />
      <path d="M12 2.5v2.5M4.5 5.5l1.8 1.8M19.5 5.5l-1.8 1.8" />
    </>,
  ),
  'robot-id-check': svg(
    <>
      <rect x="2.5" y="6" width="19" height="13" rx="2.5" />
      <circle cx="8" cy="11.5" r="2.2" />
      <path d="M4.8 16.5c.6-1.5 1.8-2.2 3.2-2.2s2.6.7 3.2 2.2M13.5 10h5M13.5 13.5h3.5" />
    </>,
  ),
  'robot-dance-wiggle': svg(
    <>
      {track(15)}
      <path d="M5 9.5c2-3 4 3 7 0s5 3 7 0" />
      <path d="M8 3.5l1 1.5M16 3.5l-1 1.5" />
    </>,
  ),
  'robot-dance-shuffle': svg(
    <>
      {track(15)}
      <path d="M4 7h7M7.5 4.5L4 7l3.5 2.5M20 11h-7M16.5 8.5L20 11l-3.5 2.5" />
    </>,
  ),
  'robot-music': svg(
    <>
      <path d="M9 18V6l10-2.5V16" />
      <circle cx="6.8" cy="18" r="2.2" fill="currentColor" />
      <circle cx="16.8" cy="16" r="2.2" fill="currentColor" />
      <path d="M9 9.5l10-2.5" />
    </>,
  ),
  'robot-race': svg(
    <>
      <path d="M5 21V3.5" />
      <path d="M5 4h14v9H5" />
      <path d="M5 8.5h14M9.7 4v9M14.3 4v9" />
      <path d="M5 4h4.7v4.5H5zM14.3 4H19v4.5h-4.7zM9.7 8.5h4.6V13H9.7z" fill="currentColor" />
    </>,
  ),
  'robot-turbo': svg(
    <>
      <path d="M13.5 2.5L6 13.5h5.5L10 21.5l8-11.5h-5.5z" />
      <path d="M2.5 9h2.5M2 13h2M3 17h2.5" />
    </>,
  ),
  'robot-arc-left': svg(
    <>
      <path d="M17 21c0-7-3-11.5-10-13" />
      <path d="M9.5 4.5L6.5 8l3.5 2.5" />
    </>,
  ),
  'robot-arc-right': svg(
    <>
      <path d="M7 21c0-7 3-11.5 10-13" />
      <path d="M14.5 4.5l3 3.5-3.5 2.5" />
    </>,
  ),
  'robot-countdown': svg(
    <>
      <circle cx="12" cy="13" r="8" />
      <path d="M12 13V8.5M12 13l3 2M9.5 2.5h5M12 2.5V5" />
    </>,
  ),
  'robot-crowd': svg(
    <>
      <circle cx="6" cy="9" r="2.2" />
      <circle cx="12" cy="7" r="2.2" />
      <circle cx="18" cy="9" r="2.2" />
      <path d="M2.5 20c0-3.5 1.5-6 3.5-6s3.5 2.5 3.5 6M8.5 18c0-4 1.5-7 3.5-7s3.5 3 3.5 7M14.5 20c0-3.5 1.5-6 3.5-6s3.5 2.5 3.5 6" />
      <path d="M12 1.5v1M3 4l1 1M21 4l-1 1" />
    </>,
  ),
  'robot-happy': svg(
    <>
      <rect x="4" y="5" width="16" height="15" rx="4" />
      <path d="M8.5 10.5h.01M15.5 10.5h.01" stroke-width={2.8} />
      <path d="M8 14c1 1.5 2.4 2.3 4 2.3s3-.8 4-2.3" />
      <path d="M12 5V2.5" />
    </>,
  ),
  'robot-meh': svg(
    <>
      <rect x="4" y="5" width="16" height="15" rx="4" />
      <path d="M7.5 11h3M13.5 11h3" />
      <path d="M8.5 16c1.2-.8 2.4.8 3.5 0s2.3-.8 3.5 0" />
      <path d="M12 5V2.5" />
    </>,
  ),
  'robot-grumpy': svg(
    <>
      <rect x="4" y="5" width="16" height="15" rx="4" />
      <path d="M7.5 9l2.5 1.2M16.5 9L14 10.2" />
      <path d="M8.5 11.5h.01M15.5 11.5h.01" stroke-width={2.8} />
      <path d="M8.5 16.5c1-1 2.2-1.5 3.5-1.5s2.5.5 3.5 1.5" />
      <path d="M12 5V2.5" />
    </>,
  ),
  // cards for activities still to come
  'robot-target': svg(
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1.5" fill="currentColor" />
    </>,
  ),
  'robot-hat': svg(
    <>
      <path d="M2.5 15.5c2 2 17 2 19 0" />
      <path d="M6.5 15.8L8 7.5c.3-1.5 1.5-2 2.5-1.2l1.5 1 1.5-1c1-.8 2.2-.3 2.5 1.2l1.5 8.3" />
    </>,
  ),
  'robot-mic': svg(
    <>
      <rect x="9" y="2.5" width="6" height="11" rx="3" />
      <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5v4M8.5 21.5h7" />
    </>,
  ),
  'robot-golf': svg(
    <>
      <path d="M8 2.5v17" />
      <path d="M8 3l8 3-8 3" />
      <circle cx="16.5" cy="18.5" r="2" />
      <path d="M3 21.5h18" />
    </>,
  ),
  'robot-glove': svg(
    <>
      <path d="M7 21v-4c-2-1-3-3-3-5.5V8a4 4 0 0 1 4-4h5a5 5 0 0 1 5 5v1.5a3 3 0 0 1-1.5 2.6L16 17v4z" />
      <path d="M7 17h9M8.5 10.5h6" />
    </>,
  ),
  // Half-closed eyes and a big yawn, with a little "z": tired.
  'robot-tired': svg(
    <>
      <rect x="4" y="5" width="16" height="15" rx="4" />
      <path d="M7.5 10.5c1 .8 2 .8 3 0M13.5 10.5c1 .8 2 .8 3 0" />
      <ellipse cx="12" cy="15.3" rx="2" ry="2.3" />
      <path d="M12 5V2.5M17.5 1.5h3l-3 3h3" />
    </>,
  ),
  // Closed eyes and a clock: nothing has moved for a while.
  'robot-inactive': svg(
    <>
      <rect x="2.5" y="9" width="13" height="12" rx="3.5" />
      <path d="M5.5 14.5h2.5M10.5 14.5h2.5M9 9V6.5M7 18h4" />
      <circle cx="17.5" cy="6.5" r="4.5" />
      <path d="M17.5 4v2.5l1.8 1.2" />
    </>,
  ),
  // A speech bubble with a tick and a cross: yes, no and other short words.
  'robot-basic': svg(
    <>
      {bubble}
      <path d="M5.5 10l1.8 1.8 3-3.3M14 8.5l3.5 3.5M17.5 8.5L14 12" />
    </>,
  ),
  // Drooping eyes, a downturned mouth and a tear.
  'robot-sad': svg(
    <>
      <rect x="4" y="5" width="16" height="15" rx="4" />
      <path d="M7.5 10l3 1M16.5 10l-3 1" />
      <path d="M8.5 16.5c1-1.2 2.2-1.8 3.5-1.8s2.5.6 3.5 1.8" />
      <path d="M8.5 13v1.5" />
      <path d="M12 5V2.5" />
    </>,
  ),
  // Wide eyes, a big open smile and bounce lines.
  'robot-excited': svg(
    <>
      <rect x="4" y="5" width="16" height="15" rx="4" />
      <circle cx="9" cy="10.5" r="1.6" />
      <circle cx="15" cy="10.5" r="1.6" />
      <path d="M8 14h8a4 4 0 0 1-8 0z" />
      <path d="M12 5V2.5M1.5 8.5l1.5 1M22.5 8.5l-1.5 1M1.5 14h1.5M22.5 14H21" />
    </>,
  ),
  'robot-dizzy': svg(
    <>
      {head(0)}
      <path d="M3.5 4.5l1 1.5M20.5 4.5l-1 1.5M7 2.5l.5 1.5M17 2.5l-.5 1.5" />
      <path d="M9 21h6" />
    </>,
  ),
  'robot-memory': svg(
    <>
      <rect x="3" y="3" width="8" height="8" rx="2" />
      <rect x="13" y="3" width="8" height="8" rx="2" />
      <rect x="3" y="13" width="8" height="8" rx="2" />
      <path d="M13 17h8M17 13v8" />
    </>,
  ),
  'robot-tray': svg(
    <>
      <path d="M2.5 15.5h19l-2 3.5h-15z" />
      <rect x="7" y="10.5" width="5" height="5" rx="1" />
      <rect x="9" y="5.5" width="5" height="5" rx="1" />
    </>,
  ),
}
