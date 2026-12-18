// The rows of a block's settings: one big, touch-friendly control for each kind of setting.
import type { ComponentChildren } from 'preact'
import { useEffect, useRef } from 'preact/hooks'
import { t, type MessageKey } from '../../i18n'
import { clampParam, type ParamDef } from '../../program/blocks'
import { COLOR_CSS, COLOR_SHAPES, colorName, LED_COLORS } from '../colors'
import { ArrowIcon, MinusIcon, PlugIcon, PlusIcon, TiltIcon } from '../icons'
import { DIRECTION_ARROW, fmtNum, MINI, MiniIcon } from './BlockView'
import { PhrasePicker, SoundGrid, Takes } from './SoundControls'

/** A picture and one word in front of a control. Screen readers hear the control's own name. */
export function Row(props: {
  icon: ComponentChildren
  word: string
  class?: string
  children: ComponentChildren
}) {
  return (
    <div class={`pop-row ${props.class ?? ''}`}>
      <span class="pop-word" aria-hidden="true">
        {props.icon}
        <span>{props.word}</span>
      </span>
      {props.children}
    </div>
  )
}

interface NumberProps {
  pd: ParamDef
  value: number
  onSet(v: number): void
}

export function ParamControl(props: {
  pd: ParamDef
  value: number | string
  onSet(v: number | string): void
}) {
  const { pd, value, onSet } = props
  const n = typeof value === 'number' ? value : Number(value)
  // `+ 0` turns a minus zero into a plain one.
  const num = {
    pd,
    value: n,
    onSet: (v: number) => onSet(clampParam(pd, Math.round(v * 100) / 100) + 0),
  }
  const text = { value: String(value), onSet }
  switch (pd.kind) {
    case 'port':
      return (
        <Row icon={<PlugIcon />} word={t('param.word.port')}>
          <div class="pop-chips" role="radiogroup" aria-label={t('param.port')}>
            {(pd.options ?? []).map((o) => (
              <Chip
                key={o}
                label={t(`param.port.${o}` as MessageKey)}
                on={value === o}
                onPick={() => onSet(o)}
              >
                {o === 'AB' ? 'A+B' : o}
              </Chip>
            ))}
          </div>
        </Row>
      )
    case 'speed':
      return <Speed {...num} />
    case 'power':
      return (
        <Row icon={MINI.fast()} word={t('param.word.speed')}>
          <Magnitude label={t('param.power')} {...num} min={pd.min ?? 1} step={1} />
        </Row>
      )
    case 'position':
      return <Position {...num} />
    case 'degrees':
      return <Dial {...num} />
    case 'seconds':
      return (
        <Stepper
          {...num}
          label={t('param.seconds')}
          icon={MINI.clock()}
          word={t('param.word.time')}
          step={0.5}
        />
      )
    case 'rotations':
      return (
        <Stepper
          {...num}
          label={t('param.rotations')}
          icon={MINI.turns()}
          word={t('param.word.turns')}
          step={0.5}
        />
      )
    case 'count':
      return pd.measures === 'belt' ? (
        <Stepper {...num} label={t('param.belt')} icon={MINI.belt()} word={t('param.word.far')} />
      ) : (
        <Stepper
          {...num}
          label={t('param.count')}
          icon={MINI.times()}
          word={t('param.word.times')}
        />
      )
    case 'distance':
      return (
        <Stepper
          {...num}
          label={t('param.distance')}
          icon={MINI.ruler()}
          word={t('param.word.near')}
        />
      )
    case 'pitch':
      return (
        <Stepper
          {...num}
          label={t('param.pitch')}
          icon={MINI.pitch()}
          word={t('param.word.pitch')}
          signed
        />
      )
    case 'pick': {
      const min = pd.min ?? 0
      return (
        <Row icon={MINI.note()} word={t('param.word.pick')}>
          <div class="pop-chips" role="radiogroup" aria-label={t('param.pick')}>
            {Array.from({ length: (pd.max ?? 5) - min + 1 }, (_, i) => min + i).map((i) => (
              <Chip key={i} label={String(i)} on={n === i} onPick={() => num.onSet(i)}>
                {i}
              </Chip>
            ))}
          </div>
        </Row>
      )
    }
    case 'level':
      return (
        <Row
          icon={pd.name === 'echo' ? MINI.echo() : MINI.volume()}
          word={t(pd.name === 'echo' ? 'param.word.echo' : 'param.word.loud')}
        >
          <Range
            {...num}
            label={t(pd.name === 'echo' ? 'param.echo' : 'param.level')}
            min={pd.min ?? 0}
            max={pd.max ?? 100}
          />
          <Value>{fmtNum(n)}</Value>
        </Row>
      )
    case 'recording':
      return <Takes {...text} own />
    case 'color':
      return <Swatches value={n} choices={pd.choices} onSet={onSet} />
    case 'sound':
      return pd.options ? (
        <SoundGrid {...text} options={pd.options} />
      ) : (
        <>
          <SoundGrid {...text} />
          <Takes {...text} />
        </>
      )
    case 'direction':
      return (
        <Row icon={<TiltIcon />} word={t('param.word.tilt')}>
          <div class="pop-chips" role="radiogroup" aria-label={t('param.direction')}>
            {(pd.options ?? []).map((o) => (
              <Chip
                key={o}
                label={t(`param.direction.${o}` as MessageKey)}
                on={value === o}
                onPick={() => onSet(o)}
              >
                <MiniIcon d={DIRECTION_ARROW[o] ?? ''} />
              </Chip>
            ))}
          </div>
        </Row>
      )
    case 'phrase':
      return <PhrasePicker {...text} pd={pd} />
    case 'toggle':
      return (
        <Row icon={MINI.clock()} word={t('param.word.wait')}>
          <button
            type="button"
            role="switch"
            class="pop-switch"
            aria-checked={n !== 0}
            aria-label={t('param.wait')}
            title={t('param.wait')}
            onClick={() => onSet(n !== 0 ? 0 : 1)}
          >
            <span />
          </button>
        </Row>
      )
    default: {
      const never: never = pd.kind
      return <span>{String(never)}</span>
    }
  }
}

function Chip(props: {
  label: string
  on: boolean
  class?: string
  onPick(): void
  children: ComponentChildren
}) {
  return (
    <button
      type="button"
      role="radio"
      class={`pop-chip ${props.class ?? ''}`}
      aria-checked={props.on}
      aria-label={props.label}
      title={props.label}
      onClick={props.onPick}
    >
      {props.children}
    </button>
  )
}

const Value = (p: { children: ComponentChildren }) => (
  <span class="pop-value" aria-hidden="true">
    {p.children}
  </span>
)

function Range(props: {
  label: string
  value: number
  min: number
  max: number
  step?: number
  valueText?: string
  vertical?: boolean
  onSet(v: number): void
}) {
  const { min, max, value } = props
  const part = Math.max(0, Math.min(1, (value - min) / (max - min || 1)))
  return (
    <input
      type="range"
      class="pop-range"
      min={min}
      max={max}
      step={props.step ?? 1}
      value={value}
      aria-label={props.label}
      aria-valuetext={props.valueText}
      aria-orientation={props.vertical ? 'vertical' : undefined}
      style={{ '--part': part } as Record<string, number>}
      onInput={(e) => props.onSet(Number(e.currentTarget.value))}
    />
  )
}

/** From slow to fast, without a direction. */
function Magnitude(props: {
  label: string
  value: number
  min?: number
  step: number
  onSet(v: number): void
}) {
  return (
    <>
      <span class="pop-end" aria-hidden="true">
        {MINI.slow()}
      </span>
      <Range
        label={props.label}
        value={props.value}
        min={props.min ?? 0}
        max={100}
        step={props.step}
        valueText={t('param.speedValue', { n: fmtNum(props.value) })}
        onSet={props.onSet}
      />
      <span class="pop-end" aria-hidden="true">
        {MINI.fast()}
      </span>
      <Value>{fmtNum(props.value)}</Value>
    </>
  )
}

/**
 * The program holds one number, minus for backwards; the child sets a way and how fast. Nothing
 * is written before something is touched, so a speed between the slider's steps stays as it is.
 */
function Speed({ pd, value, onSet }: NumberProps) {
  // At 0 the number has no direction any more, but the child's last choice still holds.
  const way = useRef(1)
  if (value !== 0) way.current = value < 0 ? -1 : 1
  const side = pd.name === 'left' || pd.name === 'right' ? pd.name : null
  const name = t(side ? `param.${side}` : 'param.power')
  const ways = (
    <div
      class="pop-ways"
      role="radiogroup"
      aria-label={side ? `${name}: ${t('param.word.way')}` : t('param.word.way')}
    >
      {([-1, 1] as const).map((w) => (
        <Chip
          key={w}
          label={t(w < 0 ? 'param.backward' : 'param.forward')}
          on={way.current === w}
          onPick={() => onSet(w * Math.abs(value || 50))}
        >
          <ArrowIcon dir={w < 0 ? 'left' : 'right'} />
        </Chip>
      ))}
    </div>
  )
  const speed = (
    <Magnitude
      label={name}
      value={Math.abs(value)}
      step={5}
      onSet={(v) => onSet(way.current * v)}
    />
  )
  // Two motors make two rows, so the arrows and the slider of each share one.
  if (side)
    return (
      <Row icon={MINI.fast()} word={t(`param.word.${side}`)}>
        <div class="pop-side">
          {ways}
          {speed}
        </div>
      </Row>
    )
  return (
    <>
      <Row icon={MINI.fwd()} word={t('param.word.way')}>
        {ways}
      </Row>
      <Row icon={MINI.fast()} word={t('param.word.speed')}>
        {speed}
      </Row>
    </>
  )
}

/**
 * Where a part goes between its two ends, drawn the way it moves: up and down, or left and
 * right. The vertical one is a horizontal range input turned on its side, which every browser
 * draws and drags the same way.
 */
function Position({ pd, value, onSet }: NumberProps) {
  const vertical = pd.axis === 'vertical'
  const [label, word, icon] =
    pd.measures === 'near'
      ? (['param.near', 'param.word.near', MINI.ruler()] as const)
      : pd.measures === 'loud'
        ? (['param.loud', 'param.word.loud', MINI.volume()] as const)
        : pd.measures === 'far'
          ? (['param.far', 'param.word.far', MINI.ruler()] as const)
          : vertical
            ? (['param.height', 'param.word.high', MINI.height()] as const)
            : (['param.place', 'param.word.place', MINI.ruler()] as const)
  const range = (
    <Range
      label={t(label)}
      value={value}
      min={pd.min ?? 0}
      max={pd.max ?? 100}
      step={pd.step}
      vertical={vertical}
      onSet={onSet}
    />
  )
  return (
    <Row icon={icon} word={t(word)}>
      {vertical ? <div class="pop-upright">{range}</div> : range}
      <Value>{fmtNum(value)}</Value>
    </Row>
  )
}

const REPEAT_AFTER_MS = 450
const REPEAT_EVERY_MS = 110

/** Less, the number, more. Holding a button down goes on counting. */
function Stepper(
  props: NumberProps & {
    label: string
    icon: ComponentChildren
    word: string
    step?: number
    /** Shows a plus in front of a number above 0. */
    signed?: boolean
  },
) {
  const { value, step = 1, pd } = props
  const now = useRef(value)
  now.current = value
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const repeated = useRef(false)
  const release = () => clearTimeout(timer.current)
  useEffect(() => release, [])

  const by = (dir: -1 | 1) => props.onSet(Math.round(now.current / step + dir) * step)
  const button = (dir: -1 | 1, label: string, end: number | undefined) => (
    <button
      type="button"
      class="pop-step"
      aria-label={label}
      title={label}
      // Not `disabled`: that would drop the keyboard focus.
      aria-disabled={value === end || undefined}
      onPointerDown={() => {
        repeated.current = false
        const again = () => {
          repeated.current = true
          by(dir)
          timer.current = setTimeout(again, REPEAT_EVERY_MS)
        }
        release()
        timer.current = setTimeout(again, REPEAT_AFTER_MS)
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onPointerLeave={release}
      onContextMenu={(e) => e.preventDefault()}
      onClick={() => {
        // The hold has counted already.
        if (repeated.current) repeated.current = false
        else by(dir)
      }}
    >
      {dir < 0 ? <MinusIcon /> : <PlusIcon />}
    </button>
  )
  return (
    <Row icon={props.icon} word={props.word}>
      <div class="pop-stepper" role="group" aria-label={props.label}>
        {button(-1, t('param.less'), pd.min)}
        <output class="pop-number" aria-live="polite">
          {props.signed && value > 0 ? '+' : ''}
          {fmtNum(value)}
        </output>
        {button(1, t('param.more'), pd.max)}
      </div>
    </Row>
  )
}

const DIAL = 190
const MID = DIAL / 2
const RAD = 70
/** A point on the dial, `deg` clockwise from the top. */
const on = (deg: number, r = RAD): [number, number] => {
  const a = (deg * Math.PI) / 180
  return [MID + r * Math.sin(a), MID - r * Math.cos(a)]
}

/** A rotation dial: drag the knob around; every turn adds 360°. */
function Dial({ pd, value: v, onSet }: NumberProps) {
  const ref = useRef<SVGSVGElement>(null)
  const drag = useRef<{ last: number; acc: number } | null>(null)
  const angleAt = (e: PointerEvent) => {
    const r = ref.current!.getBoundingClientRect()
    const x = e.clientX - (r.left + r.width / 2)
    const y = e.clientY - (r.top + r.height / 2)
    return (Math.atan2(x, -y) * 180) / Math.PI
  }
  const move = (e: PointerEvent) => {
    const d = drag.current
    if (!d) return
    const a = angleAt(e)
    let delta = a - d.last
    if (delta > 180) delta -= 360
    if (delta < -180) delta += 360
    d.last = a
    d.acc += delta
    const snapped = Math.round(d.acc / 15) * 15
    if (snapped !== v) onSet(snapped)
  }
  const up = () => (drag.current = null)
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') onSet(v + 15)
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') onSet(v - 15)
    else return
    e.preventDefault()
  }
  const [kx, ky] = on(v)
  const swept = Math.min(Math.abs(v), 359.9)
  const [ex, ey] = on(Math.sign(v) * swept)
  const turns = Math.trunc(Math.abs(v) / 360)
  return (
    <div class="pop-turn">
      <svg
        ref={ref}
        class="dial"
        viewBox={`0 0 ${DIAL} ${DIAL}`}
        role="slider"
        tabIndex={0}
        aria-label={t('param.degrees')}
        aria-valuemin={pd.min}
        aria-valuemax={pd.max}
        aria-valuenow={v}
        aria-valuetext={t('param.degreesValue', { n: v })}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          drag.current = { last: angleAt(e), acc: v }
        }}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onKeyDown={onKey}
      >
        <circle class="dial-track" cx={MID} cy={MID} r={RAD} />
        {Array.from({ length: 24 }, (_, i) => {
          const [x1, y1] = on(i * 15, i % 6 === 0 ? RAD - 22 : RAD - 16)
          const [x2, y2] = on(i * 15, RAD - 11)
          return <line key={i} class="dial-tick" x1={x1} y1={y1} x2={x2} y2={y2} />
        })}
        {v !== 0 && (
          <path
            class="dial-arc"
            d={`M${MID} ${MID - RAD} A${RAD} ${RAD} 0 ${swept > 180 ? 1 : 0} ${v > 0 ? 1 : 0} ${ex} ${ey}`}
          />
        )}
        <text class="dial-text" x={MID} y={MID + 10}>
          {fmtNum(v)}°
        </text>
        {turns > 0 && (
          <text class="dial-turns" x={MID} y={MID + 34}>
            {turns} ×
          </text>
        )}
        <circle class="dial-knob" cx={kx} cy={ky} r={18} />
      </svg>
      <div class="pop-angles" role="radiogroup" aria-label={t('param.degrees')}>
        {[-90, 90, 180, 360]
          .filter((p) => clampParam(pd, p) === p)
          .map((p) => (
            <Chip key={p} label={`${p}°`} on={p === v} onPick={() => onSet(p)}>
              {p}°
            </Chip>
          ))}
      </div>
    </div>
  )
}

/** Dark colours get a light shape on them. */
const DARK_COLORS = new Set<number>([0, 2, 3])

function Swatches(props: {
  value: number
  choices?: readonly number[] | undefined
  onSet(v: number): void
}) {
  return (
    <div class="pop-swatches" role="radiogroup" aria-label={t('param.color')}>
      {(props.choices ?? LED_COLORS).map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          class={`rb-color ${DARK_COLORS.has(c) ? 'is-dark' : ''}`}
          aria-checked={props.value === c}
          aria-label={colorName(c)}
          title={colorName(c)}
          style={{ background: COLOR_CSS[c] }}
          onClick={() => props.onSet(c)}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={COLOR_SHAPES[c] ?? ''} fill="currentColor" fill-rule="evenodd" />
          </svg>
        </button>
      ))}
    </div>
  )
}
