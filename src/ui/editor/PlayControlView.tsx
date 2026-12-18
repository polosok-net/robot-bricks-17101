// The on-screen control a running block can show in Play mode: the factory's hand control (a
// wide slider with a big thumb and a round action button), the race's steering slider and pedal,
// or one big button. Own design.
import type { JSX } from 'preact'
import type { Runtime } from '../../program/runtime'
import type { PlayControl } from '../../program/blocks'
import { t } from '../../i18n'
import { HoldButton } from '../kit'

const glyph = (children: JSX.Element) => (
  <svg
    viewBox="0 0 24 24"
    width="36"
    height="36"
    fill="none"
    stroke="currentColor"
    stroke-width="2.4"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
)

/** A gripper over a box, pointing down: the action button's glyph. */
const GrabGlyph = () =>
  glyph(
    <>
      <path d="M12 2.5v5M7 7.5h10M8 7.5l-1.5 5M16 7.5l1.5 5" />
      <path d="M12 10v3.5M10 12l2 2 2-2" />
      <rect x="6.5" y="16" width="11" height="5" rx="1.2" />
    </>,
  )

/** Three arrow heads in a row: the pedal's glyph. */
const GoGlyph = () => glyph(<path d="M4 5l6 7-6 7M10 5l6 7-6 7M16 5l6 7-6 7" />)

/** Cross hairs in a ring: the glyph of the one big button. */
const ReadyGlyph = () =>
  glyph(
    <>
      <circle cx="12" cy="12" r="7.5" />
      <circle cx="12" cy="12" r="2" />
      <path d="M12 1.5v4M12 18.5v4M1.5 12h4M18.5 12h4" />
    </>,
  )

/** Writes a change into the runtime's control, if it is still the same kind. */
function update<K extends PlayControl['kind']>(
  runtime: Runtime,
  kind: K,
  f: (c: Extract<PlayControl, { kind: K }>) => PlayControl,
) {
  const cur = runtime.control.value
  if (cur?.kind === kind) runtime.control.value = f(cur as Extract<PlayControl, { kind: K }>)
}

export function PlayControlView({ runtime }: { runtime: Runtime }) {
  const c = runtime.control.value
  if (!c) return null
  if (c.kind === 'button')
    return (
      <div
        class="ed-control single"
        data-testid="play-control"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <button
          class="ed-control-action"
          aria-label={t('control.go')}
          title={t('control.go')}
          onClick={() => update(runtime, 'button', (x) => ({ ...x, presses: x.presses + 1 }))}
        >
          <ReadyGlyph />
        </button>
      </div>
    )
  if (c.kind === 'race')
    return (
      <div class="ed-control" data-testid="play-control" onPointerDown={(e) => e.stopPropagation()}>
        <input
          class="ed-control-slider"
          type="range"
          min={0}
          max={100}
          step={1}
          value={c.steer}
          aria-label={t('control.steer')}
          onInput={(e) => {
            const steer = Number((e.target as HTMLInputElement).value)
            update(runtime, 'race', (x) => ({ ...x, steer }))
          }}
        />
        <HoldButton
          class="ed-control-hold"
          label={t('control.gas')}
          onStart={() => update(runtime, 'race', (x) => ({ ...x, gas: true }))}
          onStop={() => update(runtime, 'race', (x) => ({ ...x, gas: false }))}
        >
          <GoGlyph />
        </HoldButton>
      </div>
    )
  return (
    <div class="ed-control" data-testid="play-control" onPointerDown={(e) => e.stopPropagation()}>
      <input
        class="ed-control-slider"
        type="range"
        min={0}
        max={100}
        step={1}
        value={c.value}
        aria-label={t('control.slider')}
        onInput={(e) => {
          const v = Number((e.target as HTMLInputElement).value)
          update(runtime, 'slider', (x) => ({ ...x, value: v }))
        }}
      />
      <button
        class="ed-control-action"
        aria-label={t('control.grab')}
        title={t('control.grab')}
        onClick={() => update(runtime, 'slider', (x) => ({ ...x, presses: x.presses + 1 }))}
      >
        <GrabGlyph />
      </button>
    </div>
  )
}

/** The countdown of a game or a race, above the control. */
export function CounterView({ runtime }: { runtime: Runtime }) {
  const c = runtime.counter.value
  if (!c) return null
  return (
    <div
      class="ed-counter"
      data-testid="play-counter"
      role="timer"
      aria-label={t('control.counter', { n: c.value })}
    >
      {c.value}
    </div>
  )
}
