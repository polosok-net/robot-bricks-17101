// Glyphs for the Cat model blocks. Drawn for Robot Bricks (own work, see ASSETS-LICENSES.md):
// 24×24 grid, round strokes in the tile's ink colour, like the basic block glyphs. Most are a
// round cat face with pointed ears; the eyes and mouth change with the mood.
import type { ComponentChildren } from 'preact'
import { svg, type Glyph } from '../../ui/editor/blockIcons'

type Eyes = 'dots' | 'left' | 'right' | 'happy' | 'shut' | 'cross' | 'wide' | 'sad'
type Mouth = 'smile' | 'grin' | 'frown' | 'flat' | 'o' | 'tongue' | 'none'

const EYES: Record<Eyes, ComponentChildren> = {
  dots: (
    <>
      <circle cx="9.3" cy="13" r="1.1" fill="currentColor" />
      <circle cx="14.7" cy="13" r="1.1" fill="currentColor" />
    </>
  ),
  left: (
    <>
      <circle cx="8.3" cy="13" r="1.1" fill="currentColor" />
      <circle cx="13.7" cy="13" r="1.1" fill="currentColor" />
    </>
  ),
  right: (
    <>
      <circle cx="10.3" cy="13" r="1.1" fill="currentColor" />
      <circle cx="15.7" cy="13" r="1.1" fill="currentColor" />
    </>
  ),
  happy: <path d="M7.8 13.5q1.5-1.8 3 0M13.2 13.5q1.5-1.8 3 0" />,
  shut: <path d="M7.8 13h3M13.2 13h3" />,
  cross: (
    <>
      <path d="M7.6 11.2l3 1.4M16.4 11.2l-3 1.4" />
      <circle cx="9.4" cy="14" r="0.9" fill="currentColor" />
      <circle cx="14.6" cy="14" r="0.9" fill="currentColor" />
    </>
  ),
  wide: (
    <>
      <circle cx="9.3" cy="13" r="1.7" />
      <circle cx="14.7" cy="13" r="1.7" />
    </>
  ),
  sad: <path d="M7.8 12.4q1.5 1.6 3 0.6M13.2 13q1.5 1 3-0.6" />,
}

const MOUTH: Record<Mouth, ComponentChildren> = {
  smile: <path d="M10.2 16.6q1.8 1.6 3.6 0" />,
  grin: <path d="M9.4 16.2q2.6 3 5.2 0z" />,
  frown: <path d="M10.2 18q1.8-1.6 3.6 0" />,
  flat: <path d="M10.4 17h3.2" />,
  o: <circle cx="12" cy="17.2" r="1.3" />,
  tongue: <path d="M10.2 16.4h3.6M11.2 16.4v1.2a0.8 0.8 0 0 0 1.6 0v-1.2" />,
  none: null,
}

/** The head: a round face with two pointed ears. */
const head = (
  <path d="M5.2 10.2L5.5 3.8l4.3 3.1a7.6 7.6 0 0 1 4.4 0l4.3-3.1.3 6.4A7.6 7.6 0 1 1 5.2 10.2z" />
)

/** A cat face, optionally moved and scaled to leave room for a small sign beside it. */
function face(eyes: Eyes, mouth: Mouth, at?: { x: number; y: number; s: number }) {
  const inner = (
    <>
      {head}
      {EYES[eyes]}
      {MOUTH[mouth]}
    </>
  )
  return at ? (
    <g transform={`translate(${at.x} ${at.y}) scale(${at.s})`} stroke-width={2.2 / at.s}>
      {inner}
    </g>
  ) : (
    inner
  )
}

/** The face, smaller, on the left (signs go on the right). */
const leftFace = (eyes: Eyes, mouth: Mouth) => face(eyes, mouth, { x: -1, y: 4, s: 0.72 })
/** The face, smaller, on the right (signs go on the left). */
const rightFace = (eyes: Eyes, mouth: Mouth) => face(eyes, mouth, { x: 7.5, y: 4, s: 0.72 })

const note = (x: number, y: number) => (
  <>
    <path d={`M${x} ${y}v-5l3 1`} />
    <circle cx={x - 1.1} cy={y} r="1.1" fill="currentColor" />
  </>
)
const heart = (x: number, y: number) => (
  <path
    d={`M${x} ${y + 2.4}l-2.3-2.3a1.4 1.4 0 0 1 2.3-1.6 1.4 1.4 0 0 1 2.3 1.6z`}
    fill="currentColor"
  />
)
const zz = <path d="M16 3h3.5L16 6.5h3.5M20 8h2.5L20 10.5h2.5" />
const drop = <path d="M20 4.5q-2 3-2 4.2a2 2 0 0 0 4 0q0-1.2-2-4.2z" />

/** The tail, seen from behind the cat: a curve that sweeps up. */
const tail = <path d="M6 21c5 0 6-3 6-7s2-7 6-7" />

/** A short arrow at (x, y) pointing left (-1) or right (1). */
const hArrow = (x: number, y: number, dir: 1 | -1) =>
  dir === 1 ? (
    <path d={`M${x - 3} ${y}h5M${x} ${y - 2}l2 2-2 2`} />
  ) : (
    <path d={`M${x + 3} ${y}h-5M${x} ${y - 2}l-2 2 2 2`} />
  )
const vArrow = (x: number, y: number, dir: 1 | -1) =>
  dir === 1 ? (
    <path d={`M${x} ${y + 3}v-5M${x - 2} ${y}l2-2 2 2`} />
  ) : (
    <path d={`M${x} ${y - 3}v5M${x - 2} ${y}l2 2 2-2`} />
  )

/** A small hourglass in the top-right corner (a "wait for" block). */
const hourglass = <path d="M17 2.5h5M17 9.5h5M17.5 2.5c0 2 3.5 1.5 3.5 3.5s-3.5 1.5-3.5 3.5" />
/** A mouth organ: a long bar with holes, held at the mouth. */
const harp = (x: number, y: number) => (
  <>
    <rect x={x} y={y} width="10" height="3.6" rx="1" />
    <path d={`M${x + 2.5} ${y + 1.8}h.01M${x + 5} ${y + 1.8}h.01M${x + 7.5} ${y + 1.8}h.01`} />
  </>
)
/** A drum seen from the side. */
const drum = (
  <>
    <ellipse cx="12" cy="9" rx="7" ry="2.5" />
    <path d="M5 9v7c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5V9M8 3.5l3 4M16 3.5l-3 4" />
  </>
)
/** A small fish. */
const fish = <path d="M15 19q3-3.5 6 0q-3 3.5-6 0zM15 19l-2-1.6v3.2z" />

const glyph = (children: ComponentChildren): Glyph => svg(children)

export const CAT_ICONS: Record<string, Glyph> = {
  // movement
  'cat-look-left': glyph(
    <>
      {rightFace('left', 'none')}
      {hArrow(3, 14, -1)}
    </>,
  ),
  'cat-look-right': glyph(
    <>
      {leftFace('right', 'none')}
      {hArrow(20, 14, 1)}
    </>,
  ),
  'cat-look-ahead': glyph(face('dots', 'none')),
  'cat-twitch': glyph(
    <>
      {face('dots', 'flat')}
      <path d="M1.5 14.5h3M1.5 17.5l3-1M22.5 14.5h-3M22.5 17.5l-3-1" />
    </>,
  ),
  'cat-tail-wag': glyph(
    <>
      {tail}
      <path d="M4 8q2-4 6-5M20 13q1 4-2 7" />
    </>,
  ),
  'cat-tail-flick': glyph(
    <>
      {tail}
      <path d="M20.5 3.5l1.5-1.5M21.5 7h2M3 12l-1.5 1" />
    </>,
  ),
  'cat-sit': glyph(
    <>
      {rightFace('dots', 'smile')}
      {vArrow(4, 10, -1)}
      <path d="M2 21.5h20" />
    </>,
  ),
  'cat-stand': glyph(
    <>
      {rightFace('dots', 'smile')}
      {vArrow(4, 9, 1)}
      <path d="M2 21.5h20" />
    </>,
  ),

  // start blocks
  'cat-bottle': glyph(
    <>
      <path d="M10.5 2.5h3v3h-3z" fill="currentColor" />
      <path d="M8.5 7.5h7v12a2 2 0 0 1-2 2h-3a2 2 0 0 1-2-2z" />
      <path d="M10.5 5.5l-2 2M13.5 5.5l2 2M8.5 12h3M8.5 15.5h3" />
    </>,
  ),
  'cat-candle': glyph(
    <>
      <path d="M12 2.5q-2 2.6 0 4.3q2-1.7 0-4.3z" fill="currentColor" />
      <path d="M10.5 9h3v6h-3z" />
      <path d="M4 15h16v6H4zM4 18h16" />
    </>,
  ),
  'cat-head-up': glyph(
    <>
      {rightFace('happy', 'smile')}
      {vArrow(4, 9, 1)}
    </>,
  ),
  'cat-tail-up': glyph(
    <>
      <path d="M9 21c4 0 5-3 5-7s2-7 6-7" />
      {vArrow(4, 9, 1)}
    </>,
  ),
  'cat-on-back': glyph(<g transform="rotate(180 12 12)">{face('shut', 'smile')}</g>),
  'cat-pet': glyph(
    <>
      {face('happy', 'smile', { x: 3, y: 6, s: 0.75 })}
      <path d="M4 4.5c2-2 4 1.5 6 0s4 1.5 6 0 4 1.5 5 0" />
    </>,
  ),

  // Nobody plays: a bored face and three dots, one after another.
  'cat-idle': glyph(
    <>
      {leftFace('shut', 'flat')}
      <circle cx="16.5" cy="7" r="0.9" fill="currentColor" />
      <circle cx="19.3" cy="5" r="1.1" fill="currentColor" />
      <circle cx="22" cy="2.6" r="1.2" fill="currentColor" />
    </>,
  ),

  // first-build moods (the head only)
  'cat-smile': glyph(face('dots', 'smile')),
  'cat-grumble': glyph(face('cross', 'flat')),
  'cat-sip': glyph(
    <>
      {leftFace('shut', 'tongue')}
      {drop}
    </>,
  ),
  'cat-toot': glyph(
    <>
      {rightFace('wide', 'o')}
      <path d="M2 12a2 2 0 0 1 3.4-1.4 2 2 0 0 1 2.6 2.6A2 2 0 0 1 5 16.4 2 2 0 0 1 2 14z" />
    </>,
  ),

  // moods
  'cat-happy': glyph(face('happy', 'grin')),
  'cat-grumpy': glyph(face('cross', 'frown')),
  'cat-cross': glyph(
    <>
      {leftFace('cross', 'o')}
      <path d="M18 3l2 3-3 1 3 3" />
    </>,
  ),
  'cat-hiss': glyph(
    <>
      {leftFace('wide', 'o')}
      <path d="M18 7q2-1 4 0M18 11q2-1 4 0M18 15q2-1 4 0" />
    </>,
  ),
  'cat-purr': glyph(
    <>
      {leftFace('happy', 'smile')}
      {heart(19.5, 5)}
    </>,
  ),
  'cat-nap': glyph(
    <>
      {leftFace('shut', 'flat')}
      {zz}
    </>,
  ),
  'cat-drink': glyph(
    <>
      {leftFace('happy', 'tongue')}
      <path d="M16 18h7l-1 3h-5z" />
    </>,
  ),
  'cat-blow': glyph(
    <>
      {leftFace('dots', 'o')}
      <path d="M17 13h5M17.5 16.5h4M17 20h3" />
    </>,
  ),
  'cat-song': glyph(
    <>
      {leftFace('happy', 'o')}
      {note(19.5, 9)}
    </>,
  ),

  // later themes
  'cat-surprised': glyph(
    <>
      {leftFace('wide', 'o')}
      <path d="M20 3v7M20 13.5v.01" />
    </>,
  ),
  'cat-sad': glyph(
    <>
      {leftFace('sad', 'frown')}
      {drop}
    </>,
  ),
  'cat-look-around': glyph(
    <>
      {face('left', 'none', { x: 3, y: 6, s: 0.75 })}
      <path d="M3 6.5a10 10 0 0 1 18 0M3 6.5l-.5 2.5M21 6.5l.5 2.5" />
    </>,
  ),
  'cat-eat': glyph(
    <>
      {leftFace('happy', 'grin')}
      {fish}
    </>,
  ),
  'cat-wait-food': glyph(
    <>
      {leftFace('dots', 'o')}
      {hourglass}
      {fish}
    </>,
  ),
  // Waiting for the bottle: a meowing face, the hourglass and a small bottle.
  'cat-wait-bottle': glyph(
    <>
      {leftFace('dots', 'o')}
      {hourglass}
      <path d="M17.5 13.5h3v1.5h-3zM17 15h4v6a1 1 0 0 1-1 1h-2a1 1 0 0 1-1-1z" />
    </>,
  ),
  // Waiting to be laid down to sleep: shut eyes, the hourglass and "z z".
  'cat-wait-sleepy': glyph(
    <>
      {leftFace('shut', 'flat')}
      {hourglass}
      <path d="M16.5 14h3.5l-3.5 3.5H20M20.5 18.5h2l-2 2h2" />
    </>,
  ),
  // Waiting for something to come close: the hourglass and a hand nearing the face.
  'cat-wait-near': glyph(
    <>
      {leftFace('wide', 'o')}
      {hourglass}
      <path d="M23 17h-5M20 14.5L17.5 17l2.5 2.5" />
    </>,
  ),
  'cat-excited': glyph(
    <>
      {face('wide', 'grin')}
      <path d="M2 6.5l1.5 1M22 6.5l-1.5 1M1.5 12h1.5M22.5 12H21" />
    </>,
  ),
  'cat-wait-cuddle': glyph(
    <>
      {leftFace('happy', 'smile')}
      {hourglass}
      {heart(19.5, 15)}
    </>,
  ),
  'cat-harp': glyph(
    <>
      {face('happy', 'none', { x: 1.5, y: 0, s: 0.75 })}
      {harp(4.5, 16.5)}
    </>,
  ),
  'cat-band-intro': glyph(
    <>
      {drum}
      <path d="M2 20.5h3M19 20.5h3" />
    </>,
  ),
  'cat-band': glyph(
    <>
      {drum}
      <path d="M20 21a3 3 0 0 1-6 0M20 21l1.5-1.5M20 21l-1.6-1.2" />
    </>,
  ),
  'cat-solo': glyph(
    <>
      {face('happy', 'none', { x: -1, y: 0, s: 0.75 })}
      {harp(2, 16.5)}
      {note(19.5, 10)}
    </>,
  ),
  'cat-sing': glyph(
    <>
      {leftFace('happy', 'o')}
      {note(17.5, 8)}
      {note(21, 15)}
    </>,
  ),
  'cat-jam': glyph(
    <>
      {face('happy', 'none', { x: -1, y: 0, s: 0.75 })}
      {harp(2, 16.5)}
      <rect x="15.5" y="4" width="7" height="7" rx="1.5" />
      <circle cx="17.5" cy="6" r="0.6" fill="currentColor" />
      <circle cx="20.5" cy="9" r="0.6" fill="currentColor" />
    </>,
  ),
  'cat-pirate': glyph(
    <>
      {face('dots', 'smile')}
      <circle cx="14.7" cy="13" r="2.1" fill="currentColor" />
      <path d="M6.5 9.5l10.5 3" />
    </>,
  ),
  'cat-care': glyph(
    <>
      {leftFace('happy', 'smile')}
      {heart(19.5, 4)}
      <path d="M16 18h7l-1 3h-5z" />
    </>,
  ),
  'cat-cute': glyph(
    <>
      {head}
      <circle cx="9.3" cy="13" r="2.3" />
      <circle cx="14.7" cy="13" r="2.3" />
      <circle cx="9.8" cy="12.4" r="0.8" fill="currentColor" />
      <circle cx="15.2" cy="12.4" r="0.8" fill="currentColor" />
      {MOUTH.smile}
    </>,
  ),
  'cat-crown': glyph(
    <>
      {face('dots', 'smile', { x: 2, y: 5, s: 0.82 })}
      <path d="M7 5.5l1.5-4 3.5 3 3.5-3 1.5 4z" />
    </>,
  ),
  'cat-cough': glyph(
    <>
      {leftFace('shut', 'o')}
      <path d="M17 11q2-1 3 0t3 0M17 15q2-1 3 0t3 0" />
    </>,
  ),
  'cat-sneeze': glyph(
    <>
      {leftFace('shut', 'o')}
      <path d="M17.5 9l3-2M18 13h4M17.5 17l3 2" />
    </>,
  ),
  'cat-fever': glyph(
    <>
      {leftFace('sad', 'flat')}
      <path d="M19 3a1.5 1.5 0 0 1 3 0v10a2.6 2.6 0 1 1-3 0z" />
      <path d="M20.5 8v7" />
    </>,
  ),
}
