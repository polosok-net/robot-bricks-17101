// How one block looks: an interlocking tile (or start pill, or stretchable loop frame) with its
// glyph, a port chip and a value badge underneath. Shared by strips, the drag ghost and the tray.
import { isMadeSound } from '../../audio/instruments'
import { BUILT_IN_SOUNDS } from '../../audio/sounds'
import { PICKER_SYNTH } from '../../audio/synth'
import { getBlockDef, type BlockDef, type ParamDef } from '../../program/blocks'
import type { Block } from '../../program/types'
import { COLOR_SHAPES, COLOR_CSS, colorName } from '../colors'
import { recordings } from '../recording'
import { soundDrawing, SoundPicture } from '../soundIcons'
import { StampPicture } from '../stamps'
import { BlockGlyph, blockLabel } from './blockIcons'
import { LOOP_L, LOOP_PAD, LOOP_R, TILE, type BoxKind } from './layout'
import { t, type MessageKey } from '../../i18n'

const R = 14 // corner radius
const TAB = 8 // how far the connector sticks out

/** The right-hand connector, drawn downwards along x = w. */
const bump = (w: number, cy: number) =>
  `L${w} ${cy - 12} L${w + TAB} ${cy - 7} Q${w + TAB + 1.5} ${cy} ${w + TAB} ${cy + 7} L${w} ${cy + 12}`
/** The left-hand socket, drawn upwards along x = x0. */
const notch = (x0: number, cy: number) =>
  `L${x0} ${cy + 12} L${x0 + TAB} ${cy + 7} Q${x0 + TAB + 1.5} ${cy} ${x0 + TAB} ${cy - 7} L${x0} ${cy - 12}`

function tilePath(w: number, h: number) {
  const cy = h / 2
  return (
    `M${R} 0 H${w - R} Q${w} 0 ${w} ${R} ${bump(w, cy)} V${h - R} Q${w} ${h} ${w - R} ${h}` +
    ` H${R} Q0 ${h} 0 ${h - R} ${notch(0, cy)} V${R} Q0 0 ${R} 0 Z`
  )
}

function pillPath(w: number, h: number) {
  const r = h / 2
  return `M${r} 0 H${w - R} Q${w} 0 ${w} ${R} ${bump(w, r)} V${h - R} Q${w} ${h} ${w - R} ${h} H${r} A${r} ${r} 0 0 1 ${r} 0 Z`
}

function loopPath(w: number, h: number) {
  const cy = h / 2
  const outer =
    `M${R} 0 H${w - R} Q${w} 0 ${w} ${R} ${bump(w, cy)} V${h - R} Q${w} ${h} ${w - R} ${h}` +
    ` H${R} Q0 ${h} 0 ${h - R} ${notch(0, cy)} V${R} Q0 0 ${R} 0 Z`
  const x0 = LOOP_L - 4
  const x1 = w - LOOP_R + 4
  const y0 = LOOP_PAD
  const y1 = h - LOOP_PAD
  const r = 8
  const hole = `M${x0 + r} ${y0} H${x1 - r} Q${x1} ${y0} ${x1} ${y0 + r} V${y1 - r} Q${x1} ${y1} ${x1 - r} ${y1} H${x0 + r} Q${x0} ${y1} ${x0} ${y1 - r} V${y0 + r} Q${x0} ${y0} ${x0 + r} ${y0} Z`
  return outer + hole
}

export function shapePath(kind: BoxKind, w: number, h: number): string {
  if (kind === 'trigger') return pillPath(w, h)
  if (kind === 'loop') return loopPath(w, h)
  return tilePath(w, h)
}

/** The tile itself, without position or badge. */
export function BlockFace(props: { block: Block; kind: BoxKind; w: number; h: number }) {
  const { block, kind, w, h } = props
  const def = getBlockDef(block.type)
  const d = shapePath(kind, w, h)
  const port = typeof block.params.port === 'string' ? block.params.port : null
  const speed = typeof block.params.speed === 'number' ? block.params.speed : 0
  const isModel = def?.category === 'model'
  const glyphSize = kind === 'loop' ? 40 : kind === 'trigger' ? 40 : 44
  const glyphX = kind === 'loop' ? LOOP_L / 2 - 2 : kind === 'trigger' ? w / 2 - 4 : w / 2
  const glyphY = kind === 'loop' ? h / 2 : h / 2
  return (
    <>
      <svg class="blk-shape" width={w} height={h} overflow="visible" aria-hidden="true">
        <path class="blk-depth" d={d} transform="translate(0 4)" fill-rule="evenodd" />
        <path class="blk-fill" d={d} fill-rule="evenodd" />
        {kind === 'loop' && (
          // The whole left cap takes taps and drags, not only its painted frame.
          <rect class="blk-hit" x={0} y={0} width={LOOP_L} height={h} fill="transparent" />
        )}
        {kind === 'loop' && (
          <rect
            class="blk-body"
            x={LOOP_L - 4}
            y={LOOP_PAD}
            width={w - LOOP_L - LOOP_R + 8}
            height={h - 2 * LOOP_PAD}
            rx={8}
          />
        )}
        {isModel && (
          <rect class="blk-model-frame" x={6} y={6} width={w - 12} height={h - 12} rx={9} />
        )}
        {kind === 'trigger' && block.type !== 'start' && (
          <path class="blk-mini-play" d={`M${w - 30} ${h - 22} l9 5.5 -9 5.5z`} />
        )}
      </svg>
      <span
        class="blk-glyph"
        style={{ left: `${glyphX - glyphSize / 2}px`, top: `${glyphY - glyphSize / 2}px` }}
      >
        <BlockGlyph
          iconId={def?.iconId ?? 'model'}
          size={glyphSize}
          flip={speed < 0 && def?.category === 'motor'}
        />
      </span>
      {port && kind !== 'loop' && (
        <span class={`blk-port ${port.length > 1 ? 'wide' : ''}`} aria-hidden="true">
          {port}
        </span>
      )}
    </>
  )
}

// --- value badge ------------------------------------------------------------

const MAIN_PARAM: Record<string, string> = {
  motorRun: 'speed',
  motorTime: 'seconds',
  motorDegrees: 'degrees',
  motorRotations: 'rotations',
  drive: 'seconds',
  led: 'color',
  playSound: 'sound',
  wait: 'seconds',
  repeat: 'count',
  onTilt: 'direction',
  onColor: 'color',
  onDistance: 'steps',
  onLoud: 'loud',
}

/** The param a block's badge shows, if any. */
export function mainParam(def: BlockDef | undefined): ParamDef | null {
  if (!def) return null
  const name = MAIN_PARAM[def.type]
  const byName = name ? def.params.find((p) => p.name === name) : undefined
  if (byName) return byName
  return def.params.find((p) => p.kind !== 'port' && p.kind !== 'toggle') ?? null
}

export const fmtNum = (n: number) =>
  Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10)

const mini = (d: string, extra?: string) => <MiniIcon d={d} extra={extra} />

/** A small line drawing; `extra` is its filled part. */
export const MiniIcon = ({ d, extra }: { d: string; extra?: string | undefined }) => (
  <svg
    viewBox="0 0 24 24"
    width="18"
    height="18"
    fill="none"
    stroke="currentColor"
    stroke-width="2.6"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path d={d} />
    {extra && <path d={extra} fill="currentColor" stroke="none" />}
  </svg>
)

export const MINI = {
  clock: () => mini('M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2'),
  turns: () => mini('M20 12a8 8 0 1 1-2.3-5.6M18.4 2.8l-.7 3.6 3.6.6'),
  times: () => mini('M7 7l10 10M17 7L7 17'),
  ruler: () => mini('M3 12h18M6 8l-3 4 3 4M18 8l3 4-3 4'),
  belt: () => mini('M7 12.5h10a4 4 0 0 1 0 8H7a4 4 0 0 1 0-8zM5 6h13M14.5 2.5L18 6l-3.5 3.5'),
  height: () => mini('M12 3v18M8 6l4-3 4 3M8 18l4 3 4-3'),
  gauge: () => mini('M4.5 17a8.5 8.5 0 1 1 15 0M12 14l4-5'),
  volume: () => mini('M3 9.5v5h3.5l4.5 4v-13l-4.5 4zM15 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11'),
  note: () =>
    mini(
      'M9 18V5.5l10-2V16',
      'M6.5 15.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zm10-2a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
    ),
  mic: () =>
    mini(
      'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21',
    ),
  fwd: () => mini('M4 12h15M14 6l6 6-6 6'),
  pitch: () => mini('M7 20V4M3.5 7.5L7 4l3.5 3.5M17 4v16M13.5 16.5L17 20l3.5-3.5'),
  slow: () => mini('M10 6l6 6-6 6'),
  fast: () => mini('M3 6l6 6-6 6M9.5 6l6 6-6 6M16 6l6 6-6 6'),
  echo: () => mini('M4 10v4M8 8.5a5 5 0 0 1 0 7M12 6a9 9 0 0 1 0 12M16 3.5a13 13 0 0 1 0 17'),
  move: () => mini(DIRECTION_ARROW.any!),
  back: () => mini('M20 12H5M10 6l-6 6 6 6'),
}

export const DIRECTION_ARROW: Record<string, string> = {
  forward: 'M12 20V5M6 10l6-6 6 6',
  back: 'M12 4v15M6 14l6 6 6-6',
  left: 'M20 12H5M10 6l-6 6 6 6',
  right: 'M4 12h15M14 6l6 6-6 6',
  any: 'M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3',
}

export function ColorMark({ color, size = 18 }: { color: number; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" class="color-mark">
      <path
        d={COLOR_SHAPES[color] ?? COLOR_SHAPES[6]!}
        fill={COLOR_CSS[color] ?? '#888'}
        fill-rule="evenodd"
        stroke="rgb(0 0 0 / 0.55)"
        stroke-width="1.5"
        stroke-linejoin="round"
      />
    </svg>
  )
}

/** Sounds with a name of their own (not a recording). */
const isBuiltIn = (id: string) =>
  (BUILT_IN_SOUNDS as readonly string[]).includes(id) ||
  (PICKER_SYNTH as readonly string[]).includes(id) ||
  isMadeSound(id)

/** The picture of a sound: its own drawing, or the stamp of a recording. */
function SoundMark({ id }: { id: string }) {
  const drawing = soundDrawing(id)
  if (drawing) return <SoundPicture sound={{ drawing }} />
  if (isBuiltIn(id)) return MINI.note()
  const r = recordings.value.find((x) => x.id === id)
  return r ? <StampPicture stamp={r.stamp} /> : MINI.mic()
}

/** The badge content for a param value. */
export function BadgeContent({ pd, value }: { pd: ParamDef; value: number | string }) {
  const n = typeof value === 'number' ? value : Number(value)
  switch (pd.kind) {
    case 'speed':
      return (
        <>
          {n < 0 ? MINI.back() : MINI.fwd()}
          <b>{fmtNum(Math.abs(n))}</b>
        </>
      )
    case 'power':
      return (
        <>
          {MINI.gauge()}
          <b>{fmtNum(n)}</b>
        </>
      )
    case 'position':
      return (
        <>
          {pd.measures === 'loud'
            ? MINI.volume()
            : pd.axis === 'vertical'
              ? MINI.height()
              : MINI.ruler()}
          <b>{fmtNum(n)}</b>
        </>
      )
    case 'seconds':
      return (
        <>
          {MINI.clock()}
          <b>{fmtNum(n)}</b>
        </>
      )
    case 'degrees':
      return <b>{fmtNum(n)}°</b>
    case 'rotations':
      return (
        <>
          {MINI.turns()}
          <b>{fmtNum(n)}</b>
        </>
      )
    case 'pick':
      return (
        <>
          {MINI.note()}
          <b>{fmtNum(n)}</b>
        </>
      )
    case 'count':
      return (
        <>
          {pd.measures === 'belt' ? MINI.belt() : MINI.times()}
          <b>{fmtNum(n)}</b>
        </>
      )
    case 'distance':
      return (
        <>
          {MINI.ruler()}
          <b>{fmtNum(n)}</b>
        </>
      )
    case 'level':
      return (
        <>
          {MINI.volume()}
          <b>{fmtNum(n)}</b>
        </>
      )
    case 'color':
      return <ColorMark color={n} size={22} />
    case 'sound':
      return <SoundMark id={String(value)} />
    case 'direction':
      return mini(DIRECTION_ARROW[String(value)] ?? DIRECTION_ARROW.any!)
    case 'port':
      return <b>{String(value)}</b>
    case 'toggle':
      return null
    case 'phrase':
      // Which line, as a number (the text itself is too long for a tile).
      return <b>{Math.max(0, (pd.options ?? []).indexOf(String(value))) + 1}</b>
    case 'pitch':
      return (
        <>
          {MINI.pitch()}
          <b>
            {n > 0 ? '+' : ''}
            {fmtNum(n)}
          </b>
        </>
      )
    case 'recording':
      // Nothing yet on an empty block.
      return value ? <SoundMark id={String(value)} /> : null
    default: {
      const never: never = pd.kind
      return <b>{String(never)}</b>
    }
  }
}

/** Text for screen readers: the block name and its main value. */
export function blockAria(block: Block): string {
  const label = blockLabel(block.type)
  const pd = mainParam(getBlockDef(block.type))
  if (!pd) return label
  const v = block.params[pd.name]
  if (v === undefined || typeof v === 'object') return label
  return t('editor.blockValue', { label, value: valueText(pd, v) })
}

export function valueText(pd: ParamDef, v: number | string): string {
  const n = Number(v)
  switch (pd.kind) {
    case 'speed':
    case 'power':
      return t('param.speedValue', { n: fmtNum(n) })
    case 'seconds':
      return t('param.secondsValue', { n: fmtNum(n) })
    case 'degrees':
      return t('param.degreesValue', { n: fmtNum(n) })
    case 'distance':
      return t('param.distanceValue', { n: fmtNum(n) })
    case 'color':
      return colorName(n)
    case 'sound':
      return isBuiltIn(String(v)) ? t(`sound.${String(v)}` as MessageKey) : t('param.recordings')
    case 'direction':
      return t(`param.direction.${String(v)}` as MessageKey)
    case 'phrase':
      return t(`say.${String(v)}` as MessageKey)
    case 'pitch':
      return t('param.pitchValue', { n: (n > 0 ? '+' : '') + fmtNum(n) })
    case 'recording':
      return v ? t('param.recordings') : t('param.noRecording')
    default:
      return typeof v === 'number' ? fmtNum(v) : v
  }
}

export const TILE_SIZE = TILE
