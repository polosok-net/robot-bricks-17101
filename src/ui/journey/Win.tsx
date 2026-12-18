// The stage is done: what the model did, confetti, and the way on.
import { useMemo, useRef } from 'preact/hooks'
import { t } from '../../i18n'
import { gateOpen } from '../../journey/packs'
import { milestoneState, nextMilestone, progressOf } from '../../journey/progress'
import type { Milestone, ModelPack } from '../../journey/types'
import type { Runtime } from '../../program/runtime'
import { BlockGlyph } from '../editor/blockIcons'
import { ArrowIcon, PathIcon, ResetIcon, StopIcon } from '../icons'
import { Button, ModelPicture, SpeakButton, useModal } from '../kit'
import { ModelGlyph } from './glyphs'
import { openMilestone } from './nav'
import './win.css'

const CONFETTI = 28

/** The models that go somewhere, and the motors that take them there. */
const WHEELS: Record<string, string> = {
  factory: 'B', // its belt
  gettingStarted: 'AB',
  rover: 'AB',
  robot: 'AB',
}

/** The stage to open after this one, with the pack it is in. */
function whatNext(pack: ModelPack, m: Milestone, home: ModelPack) {
  const p = progressOf(pack.id).value
  const after = pack.milestones
    .slice(pack.milestones.indexOf(m) + 1)
    .find((x) => milestoneState(pack, p, x.id) === 'open' && !p.done.includes(x.id))
  if (after) return { pack, m: after }
  // After the last Getting started activity, carry on with the model's own first milestone.
  const first =
    home === pack ? null : nextMilestone(home, progressOf(home.id).value, gateOpen(home))
  return first && { pack: home, m: first }
}

export function Win(props: {
  pack: ModelPack
  m: Milestone
  home: ModelPack
  /** The ports whose motors turned in this run. */
  moved: ReadonlySet<string>
  runtime: Runtime
  onStay(): void
  onPath(): void
}) {
  const { pack, m, home, moved } = props
  const ref = useRef<HTMLDivElement>(null)
  useModal(ref, props.onStay)
  const next = whatNext(pack, m, home)
  const line = t(m.activity.winKey ?? 'celebrate.title')
  const rolls = [...(WHEELS[pack.id] ?? '')].some((p) => moved.has(p))
  const pieces = useMemo(
    () =>
      Array.from({ length: CONFETTI }, (_, k) => ({
        left: (k * 37) % 100,
        delay: ((k * 53) % 90) / 100,
        dur: 1.8 + ((k * 29) % 10) / 10,
        shape: k % 3,
        hue: k % 5,
        drift: ((k * 17) % 60) - 30,
      })),
    [],
  )
  return (
    <div
      ref={ref}
      class="jr-over jr-party"
      role="dialog"
      aria-modal="true"
      aria-label={t('celebrate.title')}
    >
      <div class="jr-confetti" aria-hidden="true">
        {pieces.map((c, k) => (
          <span
            key={k}
            class={`c${c.shape} h${c.hue}`}
            style={{
              left: `${c.left}%`,
              animationDelay: `${c.delay}s`,
              animationDuration: `${c.dur}s`,
              '--drift': `${c.drift}px`,
            }}
          />
        ))}
      </div>
      {/* A program may still run: its Stop stays where it was. */}
      {props.runtime.running.value && (
        <Button
          class="jr-win-stop"
          label={t('editor.stop')}
          icon={<StopIcon />}
          iconOnly
          tone="stop"
          onClick={() => void props.runtime.stop()}
        />
      )}
      <div class="jr-win">
        <div class="rb-card jr-win-card">
          <div class={`rb-picture bg-blue ${moved.size ? '' : 'is-still'}`}>
            <ModelPicture id={pack.id} moving={moved} />
            {rolls && (
              <svg class="jr-win-lines" viewBox="0 0 620 60" aria-hidden="true">
                <path d="M6 14h60M26 40h40M506 28h60M546 8l22 20-22 20" />
              </svg>
            )}
          </div>
          <div class="jr-win-say">
            <h2>{line}</h2>
            <SpeakButton text={line} iconOnly tone="look" />
          </div>
        </div>
        <Button
          class="jr-win-stay"
          label={t('celebrate.stay')}
          icon={<ResetIcon />}
          iconOnly
          onClick={props.onStay}
        />
        {next ? (
          <>
            <Button
              class="jr-win-path"
              label={t('celebrate.path')}
              icon={<PathIcon />}
              iconOnly
              onClick={props.onPath}
            />
            <button
              type="button"
              class="rb-btn is-go jr-win-next"
              aria-label={t('celebrate.next', { name: t(next.m.titleKey) })}
              data-autofocus
              onClick={() => openMilestone(next.pack, next.m, home.id)}
            >
              <span class="jr-win-tile">
                {next.m.freePlay ? (
                  <ModelGlyph id="free" size={56} />
                ) : (
                  <BlockGlyph iconId={next.m.glyph} size={56} />
                )}
              </span>
              <span>{t('tutorial.next')}</span>
              <ArrowIcon dir="right" />
            </button>
          </>
        ) : (
          <button
            type="button"
            class="rb-btn is-go jr-win-next"
            data-autofocus
            onClick={props.onPath}
          >
            <PathIcon />
            <span>{t('celebrate.path')}</span>
          </button>
        )}
      </div>
    </div>
  )
}
