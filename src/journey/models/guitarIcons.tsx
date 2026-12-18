// Glyphs for the Guitar model blocks. Drawn for Robot Bricks (own work, see ASSETS-LICENSES.md):
// 24×24 grid, round strokes in the tile's ink colour, like the basic block glyphs. Instrument
// blocks are a guitar (or a banjo, ukulele or horn) with a mark for the instrument at the top
// left and a mark for how it is played at the bottom right. Chord blocks swap the guitar for a
// chord chart. Fret blocks show the neck with the fret marked by its place and its colour.
import { Fragment, h, type ComponentChildren } from 'preact'
import { Color } from '../../lwp3/constants'
import { COLOR_CSS } from '../../ui/colors'
import { svg, type Glyph } from '../../ui/editor/blockIcons'

const guitarShape = (
  <>
    <path d="M10.3 11.3c-.8-2.3-4-2.5-5.3-.3-.5.9-.3 1.8-1 2.5-1.5 1.5-1.5 4.3.5 6s4.5 1.8 6 .3c.7-.7 1.6-.5 2.5-1 2.3-1.3 2-4.5-.3-5.3" />
    <circle cx="8.8" cy="15.3" r="1.4" />
    <path d="M10.5 13.5L19 5" />
    <path d="M17.8 3.3l2.9 2.9-1.8 1.8-2.9-2.9z" />
  </>
)
const ukeShape = <g transform="translate(2.4 2.6) scale(0.82)">{guitarShape}</g>
const banjoShape = (
  <>
    <circle cx="8" cy="16" r="5.2" />
    <circle cx="8" cy="16" r="2" />
    <path d="M11.7 12.3L19 5" />
    <path d="M17.8 3.3l2.9 2.9-1.8 1.8-2.9-2.9z" />
  </>
)
const hornShape = (
  <>
    <path d="M2.5 9.5h5l7.5-5.5v15l-7.5-5.5h-5z" />
    <path d="M5 14v3.5" />
  </>
)
/** A violin standing up: a waisted body, its neck and the scroll. */
const violinShape = (
  <>
    <path d="M9 8.5c-2 0-3 1.5-2.5 3-.4 1-1.5 1.5-1.5 3 0 2 2 3 3.5 2.5 1.5.5 3.5-.5 3.5-2.5 0-1.5-1.1-2-1.5-3 .5-1.5-.5-3-1.5-3z" />
    <path d="M9 8.5V3.5" />
    <circle cx="9" cy="2.8" r="0.9" />
    <path d="M8 13h2" />
  </>
)
/** A bow drawn across the bottom right. */
const bowMark = <path d="M13.5 21.5l8-8M13 19.5l2 2M20 12.5l2 2" />
/** A chord chart: strings, frets and two fingers. */
const chartShape = (
  <>
    <rect x="3" y="3" width="10.5" height="12" rx="1.5" />
    <path d="M6.5 3v12M10 3v12M3 7h10.5M3 11h10.5" />
    <circle cx="6.5" cy="9" r="1.4" fill="currentColor" />
    <circle cx="10" cy="13" r="1.4" fill="currentColor" />
  </>
)

type Mark = ComponentChildren
/** How it is played (bottom right). */
const STYLE: Record<string, Mark> = {
  strum: <path d="M18.5 13.5v8M16 19l2.5 2.5L21 19" />,
  pattern: <path d="M14.5 15l2 5 2-5 2 5 1.5-3.5" />,
  pick: <path d="M15.5 15h6l-3 6.5z" />,
  gallop: (
    <>
      <circle cx="15.3" cy="19.5" r="1" fill="currentColor" />
      <circle cx="18.1" cy="19.5" r="1" fill="currentColor" />
      <circle cx="21.2" cy="19.5" r="1.7" fill="currentColor" />
    </>
  ),
  up: <path d="M15 21.5l6-6M17 15.5h4v4" />,
  down: <path d="M15 15.5l6 6M21 17.5v4h-4" />,
  surprise: (
    <text
      x="18.5"
      y="22"
      font-size="9.5"
      font-weight="800"
      text-anchor="middle"
      fill="currentColor"
      stroke="none"
    >
      ?
    </text>
  ),
}
/** Which instrument (top left for a guitar, top right for a chord chart). */
const low = (x: number) => <path d={`M${x} 3l2.5 2.5L${x + 5} 3M${x} 6.5L${x + 2.5} 9l2.5-2.5`} />
const bolt = (x: number) => <path d={`M${x + 3.5} 2l-3 4.5h3.5l-3 4.5`} />
const waves = (x: number) => <path d={`M${x} 4a3 3 0 0 1 0 5M${x + 3} 2.5a6 6 0 0 1 0 8`} />

const glyph = (...parts: Mark[]): Glyph => svg(h(Fragment, null, ...parts))
const instrument = (shape: Mark, style: string, mod?: Mark) => glyph(shape, STYLE[style], mod)
const chordChart = (style: string, mod?: Mark) => glyph(chartShape, STYLE[style], mod)

/** A metronome with the number of beats. */
const beat = (n: number) =>
  glyph(
    <path d="M3.5 21l2.5-16h4l2.5 16z" />,
    <path d="M8 16l5-10" />,
    <circle cx="13" cy="6" r="1.2" fill="currentColor" />,
    <text
      x={n > 9 ? 18 : 18.5}
      y="21.5"
      font-size={n > 9 ? 8.5 : 10}
      font-weight="800"
      text-anchor="middle"
      fill="currentColor"
      stroke="none"
    >
      {n}
    </text>,
  )

const FRET_FILL = [Color.White, Color.Blue, Color.Red, Color.Green, Color.Yellow]
/** The neck from the body (left) to the head; an arrow and a coloured dot mark the fret. */
const fret = (i: number) => {
  const cx = 6.7 + i * 3.4
  return glyph(
    <path d="M5 7.5c-3 0-3.5 9 0 9" />,
    <rect x="5" y="9" width="17" height="6" rx="1.2" />,
    <path d="M8.4 9v6M11.8 9v6M15.2 9v6M18.6 9v6" stroke-width="1.2" />,
    <circle cx={cx} cy="12" r="1.9" fill={COLOR_CSS[FRET_FILL[i]!]} stroke-width="1.4" />,
    <path d={`M${cx} 2.5v4M${cx - 2} 4.6l2 2 2-2`} />,
    <path d={`M${cx} 21.5v-4M${cx - 2} 19.4l2-2 2 2`} />,
  )
}

export const GUITAR_ICONS: Record<string, Glyph> = {
  'gtr-beat-1': beat(1),
  'gtr-beat-2': beat(2),
  'gtr-beat-3': beat(3),
  'gtr-beat-4': beat(4),
  'gtr-beat-5': beat(5),
  'gtr-beat-7': beat(7),
  'gtr-beat-12': beat(12),
  'gtr-fret-0': fret(0),
  'gtr-fret-1': fret(1),
  'gtr-fret-2': fret(2),
  'gtr-fret-3': fret(3),
  'gtr-fret-4': fret(4),
  'gtr-strum-bar': glyph(
    <circle cx="8" cy="16" r="4.5" />,
    <circle cx="8" cy="16" r="1" fill="currentColor" />,
    <path d="M10.5 13l7-7.5" />,
    <path d="M14 2.8a8 8 0 0 1 6.5 5.5M19.6 4.6l.9 3.7-3.6.4" />,
  ),
  'gtr-neck-up': glyph(
    <g transform="rotate(-40 11 12) translate(-1 1)">{guitarShape}</g>,
    <path d="M20.5 21V13M18 15.5l2.5-2.5 2.5 2.5" />,
  ),
  'gtr-guitar': instrument(guitarShape, 'strum'),
  'gtr-violin': glyph(violinShape, bowMark),
  // Three bars, soft to loud: the stroke is picked on the block.
  'gtr-chord-violin': glyph(violinShape, <path d="M15 21v-2.5M18 21v-6M21 21v-10" />),
  // The strum bar with speed lines: start when it moves fast (the bow).
  'gtr-bow-speed': glyph(
    <circle cx="8" cy="16" r="4.5" />,
    <circle cx="8" cy="16" r="1" fill="currentColor" />,
    <path d="M10.5 13l7-7.5" />,
    <path d="M13 3.5h-4M15 7h-5M20.5 10.5h-4.5" />,
  ),
  // The neck with arrows up and down: the fret sets how high sounds play.
  'gtr-pitch-neck': glyph(
    <rect x="2" y="13" width="15" height="6" rx="1.2" />,
    <path d="M5.4 13v6M8.8 13v6M12.2 13v6" stroke-width="1.2" />,
    <path d="M20 2.5v8M17.5 5l2.5-2.5L22.5 5M20 13.5v8M17.5 19l2.5 2.5 2.5-2.5" />,
    <path d="M6 4.5v6l4-1V3.5z" />,
  ),
  'gtr-rhythm': instrument(guitarShape, 'pattern'),
  'gtr-picked': instrument(guitarShape, 'pick'),
  'gtr-gallop': instrument(guitarShape, 'gallop'),
  'gtr-horn': glyph(hornShape, <path d="M18 6.5a4 4 0 0 1 0 6M20.5 4a8 8 0 0 1 0 11" />),
  'gtr-power': instrument(guitarShape, 'strum', waves(3)),
  'gtr-bass': instrument(guitarShape, 'strum', low(2.5)),
  'gtr-bass-picked': instrument(guitarShape, 'pick', low(2.5)),
  'gtr-bass-surprise': instrument(guitarShape, 'surprise', low(2.5)),
  'gtr-electric': instrument(guitarShape, 'strum', bolt(2.5)),
  'gtr-banjo': instrument(banjoShape, 'pick'),
  'gtr-uke': instrument(ukeShape, 'pattern'),
  'gtr-chord': chordChart('strum'),
  'gtr-chord-picked': chordChart('pick'),
  'gtr-chord-rhythm': chordChart('pattern'),
  'gtr-chord-gallop': chordChart('gallop'),
  'gtr-chord-horn': glyph(chartShape, <path d="M15.5 17h2.5l3.5-2.5v7l-3.5-2.5h-2.5z" />),
  'gtr-power-up': chordChart('up', waves(16)),
  'gtr-power-down': chordChart('down', waves(16)),
  'gtr-chord-bass': chordChart('strum', low(16)),
  'gtr-chord-bass-picked': chordChart('pick', low(16)),
  'gtr-chord-electric': chordChart('strum', bolt(16)),
  'gtr-chord-banjo': chordChart('strum', <circle cx="18.5" cy="6" r="3" />),
  'gtr-chord-uke': chordChart('strum', <path d="M16 3.5v3a2.5 2.5 0 0 0 5 0v-3" />),
  'gtr-animal': glyph(
    <path d="M12 12.5c-3 0-6 4-6 6.5 0 1.6 1.4 2.5 3 2.5 1.2 0 2-.6 3-.6s1.8.6 3 .6c1.6 0 3-.9 3-2.5 0-2.5-3-6.5-6-6.5z" />,
    <circle cx="5" cy="10" r="1.8" />,
    <circle cx="9" cy="5.5" r="1.8" />,
    <circle cx="15" cy="5.5" r="1.8" />,
    <circle cx="19" cy="10" r="1.8" />,
  ),
  'gtr-groove': glyph(
    <rect x="2.5" y="3.5" width="10" height="17" rx="2" />,
    <circle cx="7.5" cy="14.5" r="3" />,
    <circle cx="7.5" cy="7.5" r="1.3" />,
    <path d="M16 18V8l5.5-1.5v9.5" />,
    <circle cx="15" cy="18.2" r="1.6" fill="currentColor" />,
    <circle cx="20.5" cy="16.2" r="1.6" fill="currentColor" />,
  ),
  'gtr-cheer': glyph(
    <circle cx="5" cy="14" r="2" />,
    <circle cx="12" cy="12" r="2" />,
    <circle cx="19" cy="14" r="2" />,
    <path d="M2 21.5a3 3 0 0 1 6 0M9 19.5a3 3 0 0 1 6 0M16 21.5a3 3 0 0 1 6 0" />,
    <path d="M12 3v4M6.5 4.5l1.5 3M17.5 4.5L16 7.5" />,
  ),
  'gtr-disco': glyph(
    <path d="M12 2v4" />,
    <circle cx="12" cy="13" r="7" />,
    <path d="M5 13h14M12 6v14M7 8.5c3 1.8 7 1.8 10 0M7 17.5c3-1.8 7-1.8 10 0" stroke-width="1.4" />,
    <path d="M20.5 3v3M19 4.5h3" />,
  ),
  'gtr-scratch': glyph(
    <circle cx="10.5" cy="13.5" r="8" />,
    <circle cx="10.5" cy="13.5" r="2" />,
    <path d="M15.5 3.5h6M19.5 1.5l2 2-2 2M21.5 8h-6M17.5 6l-2 2 2 2" />,
  ),
  'gtr-drum-big': glyph(
    <circle cx="12" cy="12" r="8" />,
    <circle cx="12" cy="12" r="3" />,
    <path d="M6 20l-2 2.5M18 20l2 2.5" />,
  ),
  'gtr-drum-snare': glyph(
    <ellipse cx="12" cy="11" rx="8" ry="2.5" />,
    <path d="M4 11v6.5c0 1.4 3.6 2.5 8 2.5s8-1.1 8-2.5V11" />,
    <path d="M7 3l4 5.5M17 3l-4 5.5" />,
  ),
  'gtr-drum-cymbal': glyph(
    <path d="M3 10c3-3 15-3 18 0-3 1.5-15 1.5-18 0z" />,
    <path d="M12 7.5v13.5M8 21h8" />,
    <path d="M4 4.5l2 2M20 4.5l-2 2" />,
  ),
  'gtr-drum-buzz': glyph(<path d="M2.5 12l3-6 3 12 3-12 3 12 3-12 3 6" />),
  // milestone cards that are coming later
  'gtr-star': glyph(
    <path d="M12 2.5l2.8 6 6.5.7-4.9 4.4 1.4 6.4L12 16.8 6.2 20l1.4-6.4-4.9-4.4 6.5-.7z" />,
  ),
  'gtr-bow': glyph(
    <path d="M3 21L20 4" />,
    <path d="M5 21.5L21.5 5M20 4l1.5 1" />,
    <path d="M9 8.5c-2 0-3 1.5-2.5 3-.4 1-1.5 1.5-1.5 3 0 2 2 3 3.5 2.5 1.5.5 3.5-.5 3.5-2.5 0-1.5-1.1-2-1.5-3 .5-1.5-.5-3-1.5-3z" />,
  ),
  'gtr-mic': glyph(
    <rect x="9" y="2.5" width="6" height="11" rx="3" />,
    <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7" />,
  ),
  'gtr-song': glyph(
    <path d="M7 18V6l9-2v12" />,
    <circle cx="5" cy="18" r="2" fill="currentColor" />,
    <circle cx="14" cy="16" r="2" fill="currentColor" />,
    <path d="M20 9v6M17 12h6" />,
  ),
  'gtr-copy': glyph(
    <path d="M5 14V5l5-1.5v9" />,
    <circle cx="3.8" cy="14" r="1.6" fill="currentColor" />,
    <circle cx="8.8" cy="12.5" r="1.6" fill="currentColor" />,
    <path d="M15 20v-9l5-1.5v9" />,
    <circle cx="13.8" cy="20" r="1.6" fill="currentColor" />,
    <circle cx="18.8" cy="18.5" r="1.6" fill="currentColor" />,
    <path d="M10.5 15.5h3M12.3 14l1.5 1.5-1.5 1.5" stroke-width="1.6" />,
  ),
  'gtr-duel': glyph(
    <circle cx="5.5" cy="7" r="2.5" />,
    <circle cx="18.5" cy="7" r="2.5" />,
    <path d="M1.5 19a4 4 0 0 1 8 0M14.5 19a4 4 0 0 1 8 0" />,
    <path d="M10.5 11l3 2.5M13.5 11l-3 2.5" />,
  ),
}
