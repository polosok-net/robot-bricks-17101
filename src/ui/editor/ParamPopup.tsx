// The settings of a block: a card beside it with one row for each setting. Every row starts with
// a picture and a word. What a setting saves in the program is described in program/blocks.ts.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { stopAll } from '../../audio/player'
import { stopSpeech } from '../../audio/speech'
import { t } from '../../i18n'
import { getBlockDef } from '../../program/blocks'
import type { Block, Params } from '../../program/types'
import { ArrowIcon, CheckIcon, CopyIcon, PlayIcon, TrashIcon } from '../icons'
import { Button, useModal } from '../kit'
import { BlockGlyph, blockLabel } from './blockIcons'
import { MINI } from './BlockView'
import { ParamControl, Row } from './ParamControls'
import { hear, pickedName } from './SoundControls'

export interface Anchor {
  /** The block's rectangle relative to the pop-ups' box, in screen pixels. */
  x: number
  y: number
  w: number
  h: number
}

/** Where the block can go without dragging; a way that is missing is closed. */
export type Moves = Partial<Record<'left' | 'right' | 'up' | 'down', (() => void) | undefined>>

interface Props {
  block: Block
  anchor: Anchor | null
  /** Size of the box the pop-up may use. */
  bounds: { w: number; h: number }
  /** On a phone: at the right edge, over the full height. */
  sheet: boolean
  /** Absent for a start block, which takes its strip along. */
  moves?: Moves
  onChange(params: Params): void
  onDelete(): void
  onDuplicate?: () => void
  onClose(): void
}

const WIDTH = 440
const WIDE = 770
const GAP = 24
const EDGE = 12
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))

/** Beside the block if there is room, else under or over it, and always inside the box. */
function placeAt(a: Anchor | null, B: Props['bounds'], w: number, h: number) {
  const left = (x: number) => clamp(x, EDGE, Math.max(EDGE, B.w - w - EDGE))
  const top = (y: number) => clamp(y, EDGE, Math.max(EDGE, B.h - h - EDGE))
  if (!a) return { left: left((B.w - w) / 2), top: top((B.h - h) / 2) }
  const right = a.x + a.w + GAP
  if (right + w <= B.w - EDGE) return { left: right, top: top(a.y) }
  if (a.x - GAP - w >= EDGE) return { left: a.x - GAP - w, top: top(a.y) }
  const middle = left(a.x + a.w / 2 - w / 2)
  const under = a.y + a.h + GAP
  if (under + h <= B.h - EDGE) return { left: middle, top: under }
  if (a.y - GAP - h >= EDGE) return { left: middle, top: a.y - GAP - h }
  // No room anywhere: keep to the side where less of the block is covered.
  return { left: left(a.x + a.w / 2 < B.w / 2 ? right : a.x - GAP - w), top: top(a.y) }
}

export function ParamPopup(props: Props) {
  const { block, onChange, moves } = props
  const def = getBlockDef(block.type)
  const params = def?.params ?? []
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)

  const picks = params.find((p) => p.kind === 'sound' || p.kind === 'recording')
  const picked = picks && String(block.params[picks.name] ?? picks.default)
  const wide = picks?.kind === 'sound' && !picks.options
  const width = Math.min(wide ? WIDE : WIDTH, props.bounds.w - 2 * EDGE)

  // It keeps its place while the block moves: the buttons must not run away from the finger.
  const anchor = useRef(props.anchor)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || props.sheet) return
    const place = () => setPos(placeAt(anchor.current, props.bounds, width, el.offsetHeight))
    place()
    const ro = new ResizeObserver(place)
    ro.observe(el)
    return () => ro.disconnect()
  }, [props.sheet, props.bounds.w, props.bounds.h])

  useModal(ref, props.onClose, {
    shown: props.sheet || pos !== null,
    // What the first setting has now. Never Copy or Remove: Enter would press them.
    first: [
      '.pop-body > :first-child [aria-checked="true"]:not([disabled])',
      '.pop-body > :not(.pop-move) :is(button:not([disabled]), input, [tabindex="0"])',
      '.pop-done',
    ],
  })
  // In a long list, start at what is picked.
  useLayoutEffect(() => {
    const body = ref.current?.querySelector<HTMLElement>('.pop-body')
    const now = body?.querySelector<HTMLElement>('[aria-checked="true"]')
    if (!body || !now) return
    const under = now.getBoundingClientRect().bottom - body.getBoundingClientRect().bottom
    if (under > 0) body.scrollTop += under + body.clientHeight / 2
  }, [])
  useEffect(
    () => () => {
      stopAll()
      stopSpeech()
    },
    [],
  )

  const label = blockLabel(block.type)
  const title = (picks && picked && pickedName(picked)) || label
  const move = (way: keyof Moves, text: string) => (
    <Button
      label={text}
      icon={<ArrowIcon dir={way} />}
      iconOnly
      disabled={!moves?.[way]}
      onClick={moves?.[way]}
    />
  )

  return (
    <>
      <div class="pop-backdrop" onPointerDown={() => props.onClose()} />
      <div
        ref={ref}
        class={`rb-card pop cat-${def?.category ?? 'model'} ${props.sheet ? 'sheet' : ''} ${wide ? 'is-wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        style={
          props.sheet
            ? undefined
            : {
                left: `${pos?.left ?? 0}px`,
                top: `${pos?.top ?? 0}px`,
                width: `${width}px`,
                visibility: pos ? undefined : 'hidden',
              }
        }
      >
        <div class="pop-head">
          <span class="pop-icon" aria-hidden="true">
            <BlockGlyph iconId={def?.iconId ?? 'model'} size={34} />
          </span>
          <h2 class={title.length > 17 ? 'is-long' : ''}>{title}</h2>
          {picked && pickedName(picked) && (
            <Button
              label={t('param.listen', { name: title })}
              icon={<PlayIcon />}
              iconOnly
              onClick={() => hear(picked)}
            />
          )}
          <Button
            label={t('param.delete')}
            icon={<TrashIcon />}
            iconOnly
            onClick={props.onDelete}
          />
          <Button
            class="pop-done"
            label={t('param.done')}
            icon={<CheckIcon />}
            iconOnly
            tone="go"
            onClick={props.onClose}
          />
        </div>
        <div class="pop-body">
          {params.map((pd) => {
            const raw = block.params[pd.name]
            const value = raw === undefined || typeof raw === 'object' ? pd.default : raw
            return (
              <ParamControl
                key={pd.name}
                pd={pd}
                value={value}
                onSet={(v) => onChange({ [pd.name]: v })}
              />
            )
          })}
          {moves && (
            <Row class="pop-move" icon={MINI.move()} word={t('param.word.move')}>
              <div class="pop-moves">
                {move('left', t('param.moveLeft'))}
                {move('right', t('param.moveRight'))}
                {(moves.up || moves.down) && (
                  <>
                    {move('up', t('param.moveUp'))}
                    {move('down', t('param.moveDown'))}
                  </>
                )}
                {props.onDuplicate && (
                  <Button
                    class="pop-copy"
                    label={t('param.duplicate')}
                    icon={<CopyIcon />}
                    iconOnly
                    onClick={props.onDuplicate}
                  />
                )}
              </div>
            </Row>
          )}
        </div>
      </div>
    </>
  )
}
