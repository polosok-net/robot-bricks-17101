// The help of an activity: the panel at the left with the tip and the moving model, and the
// yellow ring around what the tip is about.
import type { ReadonlySignal, Signal } from '@preact/signals'
import { useEffect, useRef, useState } from 'preact/hooks'
import { t } from '../../i18n'
import { highlightSelectors } from '../../journey/tutorial'
import type { ModelPack, TutorialStep } from '../../journey/types'
import type { Program } from '../../program/types'
import { CloseIcon, LinkIcon } from '../icons'
import { Button, HubPicture, ModelPicture, SpeakButton } from '../kit'
import { PictogramView } from './glyphs'
import './help.css'

/** "Press Play. Off it goes!": the first sentence is the thing to do, the rest is smaller. */
function parts(text: string): [string, string] {
  const m = /^(.+?[.!?])\s+(.+)$/s.exec(text)
  return m ? [m[1]!, m[2]!] : [text, '']
}

/** A phone has no room for more letters than this in the usual size. */
const LONG_TIP = 110

interface HelpProps {
  pack: ModelPack
  /** The ports whose motors turn now. */
  moving: ReadonlySignal<ReadonlySet<string>>
  steps: readonly TutorialStep[]
  /** The tip to show; null once all of them are done. */
  index: number | null
  /** What to do in this activity, for after the last tip. */
  goal: string
  /** Play was pressed without a hub: that comes first. */
  noHub: boolean
  onConnect(): void
  onNext(): void
  onAgain(): void
  onClose(): void
}

export function HelpPanel(props: HelpProps) {
  const { steps, index } = props
  const step = index === null ? undefined : steps[index]
  const total = steps.length
  const [title, more] = props.noHub
    ? [t('tutorial.connect'), t('tutorial.connectSub')]
    : step
      ? parts(t(step.textKey))
      : [t('tutorial.yourTurn'), props.goal]
  // The model itself is below, bigger and moving.
  const picture = step?.pictogram?.kind === 'model' ? undefined : step?.pictogram
  const long = title.length + more.length > LONG_TIP
  const hasButton = props.noHub || !step || step.advanceWhen === 'tap'
  return (
    <section
      class={`rb-card jr-panel ${props.noHub || picture ? 'has-tip' : ''} ${hasButton ? 'has-go' : ''} ${long ? 'is-long' : ''}`}
      aria-label={t('tutorial.panel')}
    >
      <div class="jr-panel-head">
        <span
          class="jr-dots"
          role="img"
          aria-label={t('tutorial.count', { n: (index ?? total - 1) + 1, total })}
        >
          {steps.map((_, i) => (
            <span key={i} class={i === index ? 'on' : index === null || i < index ? 'past' : ''} />
          ))}
        </span>
        <Button
          label={t('activity.closeHelp')}
          icon={<CloseIcon />}
          iconOnly
          onClick={props.onClose}
        />
      </div>
      {props.noHub ? (
        <div class="rb-picture bg-blue jr-panel-tip">
          <HubPicture finger blinking />
        </div>
      ) : (
        picture && (
          <div class="rb-picture bg-blue jr-panel-tip" key={index}>
            <PictogramView p={picture} modelGlyph={props.pack.glyph} />
          </div>
        )
      )}
      <div class="jr-panel-say">
        <div aria-live="polite">
          <h2>{title}</h2> {more && <p>{more}</p>}
        </div>
        <SpeakButton text={`${title} ${more}`} iconOnly tone="look" />
      </div>
      {props.noHub ? (
        <Button
          class="jr-panel-go"
          label={t('calibrate.goConnect')}
          icon={<LinkIcon />}
          tone="go"
          size="l"
          onClick={props.onConnect}
        />
      ) : step ? (
        step.advanceWhen === 'tap' && (
          <Button
            class="jr-panel-go"
            label={t('tutorial.next')}
            tone="look"
            size="l"
            onClick={props.onNext}
          />
        )
      ) : (
        <Button class="jr-panel-go" label={t('activity.again')} onClick={props.onAgain} />
      )}
      <MovingModel pack={props.pack} moving={props.moving} />
    </section>
  )
}

/** The model as a picture; what its motors turn while the blocks run moves there too. */
function MovingModel({ pack, moving }: Pick<HelpProps, 'pack' | 'moving'>) {
  return (
    <div class="rb-picture bg-blue jr-panel-model" data-moving={[...moving.value].join('')}>
      <ModelPicture id={pack.id} moving={moving.value} />
    </div>
  )
}

interface Spot {
  x: number
  y: number
  w: number
  h: number
}
const PAD = 8

/** What can be seen of an element: a block may be moved out of the canvas, or the tray. */
function visibleBox(el: Element): DOMRect | null {
  const r = el.getBoundingClientRect()
  const box = el.closest('.ed-canvas, .tray-items')?.getBoundingClientRect()
  if (!r.width || !r.height) return null
  if (!box) return r
  const x = Math.max(r.left, box.left)
  const y = Math.max(r.top, box.top)
  const w = Math.min(r.right, box.right) - x
  const h = Math.min(r.bottom, box.bottom) - y
  return w > r.width / 2 && h > r.height / 2 ? new DOMRect(x, y, w, h) : null
}

export function TipRing(props: { step: TutorialStep; program: Signal<Program> }) {
  const { step } = props
  const ref = useRef<HTMLDivElement>(null)
  const [spot, setSpot] = useState<Spot | null>(null)
  useEffect(() => {
    let id = 0
    let last = ''
    const tick = () => {
      id = requestAnimationFrame(tick)
      const root = ref.current?.parentElement
      if (!root) return
      const rr = root.getBoundingClientRect()
      let found: Spot | null = null
      for (const sel of highlightSelectors(step.highlight, props.program.value)) {
        const el = root.querySelector(sel)
        const r = el && visibleBox(el)
        if (r) {
          found = { x: r.left - rr.left, y: r.top - rr.top, w: r.width, h: r.height }
          break
        }
      }
      const key = found ? [found.x, found.y, found.w, found.h].map(Math.round).join() : 'none'
      if (key !== last) {
        last = key
        setSpot(found)
      }
    }
    tick()
    return () => cancelAnimationFrame(id)
  }, [step])
  return (
    <div ref={ref} class="jr-tour">
      {spot && (
        <div
          class="jr-spot"
          style={{
            left: `${spot.x - PAD}px`,
            top: `${spot.y - PAD}px`,
            width: `${spot.w + PAD * 2}px`,
            height: `${spot.h + PAD * 2}px`,
          }}
        />
      )}
    </div>
  )
}
