// The big pictures: the hub, the building book, the tablet and the five models. Our own simple
// drawings, coloured from the tokens in app.css. Decorative unless given a label.
import type { ComponentChildren } from 'preact'

type Pic = {
  /** Read aloud by screen readers. Without it the picture is hidden from them. */
  label?: string
  class?: string
}

const svgProps = ({ label, class: cls }: Pic, viewBox: string, strokeWidth: number) =>
  ({
    class: `rb-pic ${cls ?? ''}`,
    viewBox,
    fill: 'none',
    stroke: 'var(--text)',
    'stroke-width': strokeWidth,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    role: label ? 'img' : undefined,
    'aria-label': label,
    'aria-hidden': label ? undefined : true,
  }) as const

/**
 * The hub from above, with its green button, its light and two sockets.
 * `finger`: a hand presses the button. `blinking`: rays around the light.
 * `pressed`: the button is down.
 * `lamp`: the light's colour (any CSS colour); off when absent.
 */
export function HubPicture(
  props: Pic & { finger?: boolean; blinking?: boolean; lamp?: string; pressed?: boolean },
) {
  const lamp = props.lamp ?? (props.blinking ? 'var(--draw-lamp)' : 'var(--draw-side)')
  return (
    <svg {...svgProps(props, '0 0 440 300', 5)}>
      <path d="M20 96v96a30 30 0 0 0 30 30h320a30 30 0 0 0 30-30V96" fill="var(--draw-side)" />
      <rect x="20" y="50" width="380" height="120" rx="30" fill="var(--draw-body)" />
      <rect x="64" y="186" width="66" height="22" rx="6" fill="var(--draw-port)" />
      <rect x="290" y="186" width="66" height="22" rx="6" fill="var(--draw-port)" />
      <path d="M290 50v120M130 50v120" stroke-opacity=".35" />
      <circle
        cx="210"
        cy="112"
        r={props.pressed ? 34 : 38}
        fill={props.pressed ? 'var(--go-edge)' : 'var(--go)'}
      />
      <rect x="318" y="98" width="52" height="26" rx="13" fill={lamp} />
      {props.blinking && (
        <path
          class="rb-pic-rays"
          d="M344 36V12M306 42L292 20M382 42l14-22M412 78l22-12"
          stroke="var(--draw-lamp)"
          stroke-width="8"
        />
      )}
      {props.finger && (
        <g transform="translate(150 92) scale(8.4)" stroke-width="0.9" stroke="var(--on-tone)">
          <path
            d="M5.6 16V4.2a1.9 1.9 0 0 1 3.8 0V10l5 1.2a3.2 3.2 0 0 1 2.5 3.6L15.8 25H7L1 16.6a1.9 1.9 0 0 1 2.9-2.5z"
            fill="var(--card)"
          />
        </g>
      )}
    </svg>
  )
}

/** The hub and the tablet have lost each other. */
export function LostPicture(props: Pic) {
  return (
    <svg {...svgProps(props, '0 0 560 170', 5)}>
      <rect x="14" y="46" width="190" height="62" rx="18" fill="var(--draw-body)" />
      <path d="M14 84v26a18 18 0 0 0 18 18h154a18 18 0 0 0 18-18V84" />
      <circle cx="109" cy="77" r="19" fill="var(--go)" />
      <rect x="156" y="70" width="28" height="14" rx="7" fill="var(--draw-side)" />
      <path d="M228 66a30 30 0 0 1 0 42M332 66a30 30 0 0 0 0 42" />
      <path d="M262 69l36 36M298 69l-36 36" stroke="var(--draw-cross)" stroke-width="10" />
      <rect x="376" y="20" width="170" height="128" rx="18" fill="var(--text)" />
      <rect x="392" y="36" width="138" height="96" rx="6" fill="var(--draw-screen)" />
    </svg>
  )
}

/** The building book, open, with a page number. */
export function BookPicture(props: Pic & { page?: number }) {
  return (
    <svg {...svgProps(props, '0 0 250 180', 5)}>
      <path d="M6 30h238v140H6z" fill="var(--motor)" />
      <g fill="var(--card)">
        <path d="M125 34C100 12 50 12 18 20v136c34-8 82-6 107 14z" />
        <path d="M125 34c25-22 75-22 107-14v136c-34-8-82-6-107 14z" />
      </g>
      <path d="M40 52h58M40 72h58M40 92h36" stroke-opacity=".5" />
      {props.page !== undefined && (
        <text
          x="180"
          y="108"
          text-anchor="middle"
          stroke="none"
          fill="var(--text)"
          font-size="46"
          font-weight="700"
        >
          {props.page}
        </text>
      )}
    </svg>
  )
}

/** The tablet with two code blocks on its screen. */
export function TabletPicture(props: Pic) {
  return (
    <svg {...svgProps(props, '0 0 250 180', 5)}>
      <rect x="10" y="10" width="230" height="160" rx="22" fill="var(--text)" />
      <rect x="30" y="28" width="190" height="124" rx="8" fill="var(--draw-screen)" />
      <g transform="translate(62 62) scale(.62)" stroke="none">
        <path
          d="M45 0H90Q104 0 104 14V31.8L114 37.3Q116 45 114 52.7L104 58.2V76Q104 90 90 90H45A45 45 0 0 1 45 0Z"
          fill="var(--cat-trigger)"
        />
        <path
          transform="translate(104 0)"
          d="M14 0H76Q90 0 90 14V31.8L100 37.3Q102 45 100 52.7L90 58.2V76Q90 90 76 90H14Q0 90 0 76V58.2L10 52.7Q12 45 10 37.3L0 31.8V14Q0 0 14 0Z"
          fill="var(--cat-model)"
        />
        <path d="M44 28l28 17-28 17z" fill="var(--on-tone)" />
      </g>
    </svg>
  )
}

/** Adds the class that makes a part move when its motor (port A to D) does. */
type Part = (ports: string) => string
const FACTORY = (part: Part, moving: boolean) => (
  <>
    <rect x="14" y="150" width="222" height="38" rx="19" fill="var(--sensor)" />
    <circle cx="38" cy="169" r="7" />
    <circle cx="212" cy="169" r="7" />
    {moving && <path class={part('B')} d="M62 169h126" stroke-dasharray="14 14" />}
    <path d="M36 150V22h178v128h-20V42H56v108z" fill="var(--draw-body)" />
    <g class={part('D')}>
      <path d="M117 42h16v36h-16z" fill="var(--motor)" />
      <path d="M84 78h82v42l-16 12v-36h-50v36l-16-12z" fill="var(--motor)" />
    </g>
  </>
)

/** The little car of First steps, with its propeller. */
const CAR = (part: Part) => (
  <g class={part('AB')}>
    <path d="M46 74V50" />
    <g class={part('D')} fill="var(--light)">
      <ellipse cx="46" cy="28" rx="8" ry="22" transform="rotate(62 46 50)" />
      <ellipse cx="46" cy="28" rx="8" ry="22" transform="rotate(-118 46 50)" />
    </g>
    <circle cx="46" cy="50" r="7" fill="var(--card)" />
    <path d="M22 92a18 18 0 0 1 18-18h122l34 30h18a14 14 0 0 1 14 14v18H22z" fill="var(--sensor)" />
    <rect x="72" y="50" width="78" height="40" rx="10" fill="var(--draw-body)" />
    <circle cx="111" cy="70" r="10" fill="var(--go)" />
    <circle cx="212" cy="118" r="7" fill="var(--card)" />
    {[72, 178].map((cx) => (
      <g key={cx}>
        <circle cx={cx} cy="138" r="27" fill="var(--card)" />
        <circle cx={cx} cy="138" r="8" fill="var(--text)" />
      </g>
    ))}
  </g>
)

const SMALL_MODELS: Record<string, (part: Part) => ComponentChildren> = {
  cat: (part) => (
    <g class={part('B')}>
      <path class={part('A')} d="M32.5 41c6 1 9-3 7-9" />
      <path d="M13 26c-3.5 4-4.5 10-3.5 17h23c1-7 0-13-3.5-17" fill="var(--motor)" />
      <path d="M13.5 12.5L12 4l7 4.5M28.5 12.5L30 4l-7 4.5" fill="var(--motor)" />
      <circle cx="21" cy="17" r="9" fill="var(--draw-body)" />
      <g class={part('D')}>
        <circle cx="17.5" cy="17" r="1" fill="var(--text)" />
        <circle cx="24.5" cy="17" r="1" fill="var(--text)" />
      </g>
    </g>
  ),
  guitar: (part) => (
    <>
      <path
        d="M20.5 22.5c-1.5-4.5-8-5-10.5-.5-1 1.8-.6 3.6-2 5-3 3-3 8.5 1 12s9 3.5 12 .5c1.4-1.4 3.2-1 5-2 4.5-2.5 4-9-.5-10.5z"
        fill="var(--sensor)"
      />
      <circle cx="17.5" cy="30.5" r="3" fill="var(--draw-body)" />
      <path d="M21 27l17-17" stroke-width="3.5" />
      <path d="M35.5 6.5l6 6-3.5 3.5-6-6z" fill="var(--light)" />
      <path class={part('D')} d="M12 35l4 4" />
    </>
  ),
  rover: (part) => (
    <g class={part('AB')}>
      <path d="M9 31v-9h30v9" fill="var(--cat-sound)" />
      <rect x="4" y="31" width="40" height="12" rx="6" fill="var(--draw-body)" />
      <circle cx="10" cy="37" r="2.5" />
      <circle cx="24" cy="37" r="2.5" />
      <circle cx="38" cy="37" r="2.5" />
      <path d="M15 26.5h8" />
      <path class={part('D')} d="M31 22V12M26 12h10" />
    </g>
  ),
  robot: (part) => (
    <g class={part('AB')}>
      <path d="M13 25H7v7M35 25h6v7" />
      <g class={part('D')}>
        <path d="M24 6V2.5" />
        <rect x="14" y="6" width="20" height="13" rx="4" fill="var(--draw-body)" />
        <circle cx="20" cy="12.5" r="1.2" fill="var(--text)" />
        <circle cx="28" cy="12.5" r="1.2" fill="var(--text)" />
      </g>
      <rect x="13" y="21" width="22" height="12" rx="3" fill="var(--cat-control)" />
      <rect x="10" y="35" width="28" height="9" rx="4.5" fill="var(--draw-body)" />
    </g>
  ),
}

/**
 * A model by its id: factory, cat, guitar, rover, robot, or gettingStarted for the little car.
 * `moving`: the ports whose motors turn now; their parts move in the picture too.
 */
export function ModelPicture(props: Pic & { id: string; moving?: ReadonlySet<string> }) {
  const { id, moving } = props
  const part: Part = (ports) =>
    [...ports].some((p) => moving?.has(p)) ? `rb-part is-${id}-${ports}` : 'rb-part'
  if (id === 'factory')
    return <svg {...svgProps(props, '0 0 250 200', 5)}>{FACTORY(part, moving !== undefined)}</svg>
  if (id === 'gettingStarted') return <svg {...svgProps(props, '0 0 250 175', 5)}>{CAR(part)}</svg>
  const drawing = SMALL_MODELS[id]
  return drawing ? <svg {...svgProps(props, '0 0 48 48', 1.8)}>{drawing(part)}</svg> : null
}

/** Keep your fingers away. */
export function NoHandsPicture(props: Pic) {
  return (
    <svg {...svgProps(props, '0 0 100 100', 5)}>
      <g transform="translate(16 13) scale(2.9)" stroke-width="1.5">
        <path
          d="M9 13V4.5a1.6 1.6 0 0 1 3.2 0V10l4.9 1.1a2.6 2.6 0 0 1 2 2.9L18.2 21H11l-5-6.3a1.6 1.6 0 0 1 2.4-2.1z"
          fill="var(--card)"
        />
      </g>
      <path
        d="M50 7a43 43 0 1 1 0 86a43 43 0 1 1 0-86M20 20l60 60"
        stroke="var(--stop-edge)"
        stroke-width="8"
      />
    </svg>
  )
}
