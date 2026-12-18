// Small controls: a slider, a choice of two or three, and the hub's colours with their shapes.
import { COLOR_CSS, COLOR_SHAPES, colorName } from '../colors'
import { Color } from '../../lwp3/constants'
import { CheckIcon } from '../icons'

/** A slider with its name in front and, with `show`, its value behind. */
export function Slider(props: {
  label: string
  min: number
  max: number
  step?: number
  /** Leave out for a slider that keeps its own value. */
  value?: number
  start?: number
  show?: string
  onInput: (v: number) => void
}) {
  return (
    <label class="rb-slider">
      <span>{props.label}</span>
      <input
        type="range"
        min={props.min}
        max={props.max}
        step={props.step ?? 1}
        value={props.value}
        defaultValue={props.start?.toString()}
        aria-label={props.label}
        onInput={(e) => props.onInput(Number(e.currentTarget.value))}
      />
      {props.show !== undefined && <output>{props.show}</output>}
    </label>
  )
}

/** A few choices in a row; the chosen one is white with a tick. */
export function Choice<T extends string>(props: {
  label: string
  options: readonly { value: T; label: string }[]
  /** Nothing is marked when it is none of the options. */
  value: string
  onPick: (v: T) => void
}) {
  return (
    <div class="rb-choice" role="group" aria-label={props.label}>
      {props.options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={props.value === o.value}
          onClick={() => props.onPick(o.value)}
        >
          {props.value === o.value && <CheckIcon />}
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** A hub colour with its shape, so it can be told apart without seeing the colour. */
export function ColorChip({ color }: { color: number }) {
  return (
    <span
      class={`rb-color ${color === Color.None ? 'is-none' : ''}`}
      style={{ background: COLOR_CSS[color] }}
      aria-hidden="true"
    >
      <Shape color={color} />
    </span>
  )
}

/** The same as a button. */
export function ColorButton(props: { color: number; pressed?: boolean; onClick: () => void }) {
  const name = colorName(props.color)
  return (
    <button
      type="button"
      class={`rb-color ${props.color === Color.None ? 'is-none' : ''}`}
      style={{ background: COLOR_CSS[props.color] }}
      aria-label={name}
      title={name}
      aria-pressed={props.pressed}
      onClick={props.onClick}
    >
      <Shape color={props.color} />
    </button>
  )
}

const Shape = ({ color }: { color: number }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path
      d={COLOR_SHAPES[color] ?? ''}
      fill={color === Color.Black ? 'var(--card)' : 'var(--on-tone)'}
      fill-rule="evenodd"
    />
  </svg>
)
