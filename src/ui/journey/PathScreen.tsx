// A model's path: one yellow card with what to do next, and the rest of the stops on a dotted
// trail. First steps is the same screen for the little car, and comes first until it is done.
import type { ComponentChildren } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import { t } from '../../i18n'
import { deleteActivityPrograms } from '../../journey/activityStore'
import { needsFirstSteps, nextStep } from '../../journey/current'
import { requiredPack } from '../../journey/packs'
import {
  firstToDo,
  milestoneState,
  nextMilestone,
  packComplete,
  progressOf,
  resetProgress,
  toggleAllOpen,
  updateProgress,
  type MilestoneState,
} from '../../journey/progress'
import type { Milestone, ModelPack } from '../../journey/types'
import { BlockGlyph } from '../editor/blockIcons'
import { CheckIcon, LockIcon, PlayIcon, ResetIcon, StepsIcon } from '../icons'
import { askConfirm, Button, ModelPicture, ScreenHeader } from '../kit'
import { COMPACT_QUERY, useMedia } from '../media'
import { go } from '../nav'
import { ModelGlyph } from './glyphs'
import { openMilestone, route } from './nav'
import './path.css'

/** The models are on Home. */
export function toModels() {
  route.value = { at: 'chooser' }
  go('home')
}

/** How long a stop points out that it is locked, and what to do first. */
const POINT_MS = 1800

export function PathScreen({ pack }: { pack: ModelPack }) {
  const stage = requiredPack(pack)
  const required = !!stage && needsFirstSteps(pack)
  const [again, setAgain] = useState(false)
  if (stage && (required || again))
    return (
      <FirstSteps
        stage={stage}
        home={pack}
        onBack={required ? toModels : () => setAgain(false)}
        backLabel={required ? t('code.backToModels') : undefined}
      />
    )
  return <ModelPath pack={pack} onFirstSteps={stage ? () => setAgain(true) : undefined} />
}

function ModelPath({ pack, onFirstSteps }: { pack: ModelPack; onFirstSteps?: () => void }) {
  const compact = useMedia(COMPACT_QUERY)
  const p = progressOf(pack.id).value
  const next = nextStep(pack)
  const name = t(pack.nameKey)
  const finished = packComplete(pack, p)

  const reset = async () => {
    const yes = await askConfirm({
      title: t('journey.resetConfirm', { name }),
      yes: t('journey.reset'),
      danger: true,
    })
    if (!yes) return
    resetProgress(pack.id)
    void deleteActivityPrograms(pack.id).catch(() => undefined)
  }
  const built = (
    <Button
      class="jr-built"
      label={
        compact ? t('journey.builtShort') : t('journey.built', { name: name.toLocaleLowerCase() })
      }
      icon={<CheckIcon />}
      size={compact ? 'm' : 'l'}
      pressed={p.allOpen === true}
      onClick={() => updateProgress(pack.id, toggleAllOpen)}
    />
  )
  const anyLocked = pack.milestones.some((m) => milestoneState(pack, p, m.id) === 'locked')
  return (
    <>
      <ScreenHeader title={name} onBack={toModels} backLabel={t('code.backToModels')}>
        {compact && built}
        {onFirstSteps && (
          <Button
            label={t('journey.firstSteps')}
            icon={<StepsIcon />}
            iconOnPhone
            onClick={onFirstSteps}
          />
        )}
        <Button
          label={t('journey.reset')}
          icon={<ResetIcon />}
          iconOnPhone
          onClick={() => void reset()}
        />
      </ScreenHeader>
      <div class="jr-path-screen">
        <div class="jr-left">
          {next && (
            <NextCard
              picture={<ModelPicture id={pack.id} />}
              line={t(finished ? 'journey.allDone' : 'journey.nextUp')}
              title={t(next.titleKey)}
              onGo={() => openMilestone(pack, next, pack.id)}
            />
          )}
          {!compact && built}
        </div>
        <Trail
          pack={pack}
          home={pack}
          next={next}
          compact={compact}
          hint={anyLocked ? t('journey.builtHint') : undefined}
        />
      </div>
    </>
  )
}

/** First steps: the little car every model starts with. */
function FirstSteps(props: {
  stage: ModelPack
  home: ModelPack
  onBack: () => void
  backLabel?: string
}) {
  const { stage, home } = props
  const compact = useMedia(COMPACT_QUERY)
  const p = progressOf(stage.id).value
  const complete = packComplete(stage, p)
  const next = nextMilestone(stage, p)
  const skip = async () => {
    const yes = await askConfirm({
      title: t('journey.skipConfirm', { name: t(stage.nameKey) }),
      yes: t('journey.skipYes'),
    })
    if (yes) updateProgress(stage.id, (x) => ({ ...x, skipped: true }))
  }
  return (
    <>
      <ScreenHeader title={t(stage.nameKey)} onBack={props.onBack} backLabel={props.backLabel}>
        {!complete && (
          <Button label={t('journey.skipStage')} icon={<CheckIcon />} onClick={() => void skip()} />
        )}
      </ScreenHeader>
      <div class="jr-path-screen is-steps">
        <div class="jr-left">
          <NextCard
            picture={<ModelPicture id={stage.id} />}
            line={t(
              !next ? 'journey.stepsDone' : p.done.length ? 'journey.nextUp' : 'journey.start',
            )}
            title={t(next ? next.titleKey : stage.nameKey)}
            onGo={next ? () => openMilestone(stage, next, home.id) : props.onBack}
          />
        </div>
        <div class="jr-right">
          <Trail pack={stage} home={home} next={next} compact={compact} goals />
          <div class="rb-card jr-then">
            <div>
              <h2>{t('journey.thenBuild', { name: t(home.nameKey).toLocaleLowerCase() })}</h2>
              <p>{t('journey.once')}</p>
            </div>
            <span class="jr-then-pic">
              <ModelPicture id={home.id} />
            </span>
          </div>
        </div>
      </div>
    </>
  )
}

function NextCard(props: {
  picture: ComponentChildren
  line: string
  title: string
  onGo: () => void
}) {
  return (
    <section class="rb-card jr-next-card">
      <span class="rb-picture">{props.picture}</span>
      <div class="jr-next-text">
        <p>{props.line}</p>
        <h2>{props.title}</h2>
      </div>
      <Button
        label={t('journey.go')}
        icon={<PlayIcon />}
        tone="go"
        size="l"
        class="jr-go"
        onClick={props.onGo}
      />
    </section>
  )
}

/** How many stops fit beside each other. */
function columns(stops: number, compact: boolean): number {
  if (compact) return stops <= 3 ? 3 : stops <= 8 ? 4 : stops <= 10 ? 5 : 6
  return stops <= 9 ? 3 : 4
}

/** The stops in order, snaking row by row: to the right, down, back to the left. */
function Trail(props: {
  pack: ModelPack
  home: ModelPack
  next: Milestone | null
  compact: boolean
  /** Say under each stop what to do there. */
  goals?: boolean
  hint?: string
}) {
  const { pack, home, next } = props
  const p = progressOf(pack.id).value
  // What comes later cannot be played: it is not on the trail.
  const stops = pack.milestones.filter((m) => !m.comingLater)
  const cols = columns(stops.length, props.compact)
  const [locked, setLocked] = useState<{ id: string; first: string | undefined } | null>(null)
  useEffect(() => {
    if (!locked) return
    const id = setTimeout(() => setLocked(null), POINT_MS)
    return () => clearTimeout(id)
  }, [locked])

  const tap = (m: Milestone, state: MilestoneState) => {
    if (state === 'locked') setLocked({ id: m.id, first: firstToDo(pack, p, m.id)?.id })
    else openMilestone(pack, m, home.id)
  }
  const first = locked && stops.find((m) => m.id === locked.first)
  return (
    <div class="jr-trail-box">
      <ol
        class={`jr-trail ${props.goals ? 'with-goals' : ''}`}
        style={{ '--cols': cols, '--rows': Math.ceil(stops.length / cols) }}
      >
        {stops.map((m, i) => {
          const row = Math.floor(i / cols)
          const inRow = i % cols
          const back = row % 2 === 1
          const turn = inRow === cols - 1
          const state = milestoneState(pack, p, m.id)
          const isNext = next?.id === m.id
          const way = i === stops.length - 1 ? '' : turn ? 'down' : back ? 'left' : 'right'
          return (
            <li
              key={m.id}
              class={way}
              style={{ gridRow: row + 1, gridColumn: back ? cols - inRow : inRow + 1 }}
            >
              <button
                type="button"
                class={[
                  'jr-stop',
                  isNext ? 'is-next' : `is-${state}`,
                  locked?.id === m.id ? 'is-tapped' : '',
                  locked?.first === m.id ? 'is-first' : '',
                ].join(' ')}
                data-milestone={m.id}
                data-state={state}
                aria-disabled={state === 'locked' || undefined}
                aria-label={t('journey.stop', {
                  name: t(m.titleKey),
                  state: t(isNext ? 'journey.state.next' : `journey.state.${state}`),
                })}
                onClick={() => tap(m, state)}
              >
                <span class="jr-stop-ring" aria-hidden="true">
                  {m.freePlay ? (
                    <ModelGlyph id="free" size={50} />
                  ) : (
                    <BlockGlyph iconId={m.glyph} size={50} />
                  )}
                  {(state === 'done' || state === 'locked') && (
                    <span class="jr-badge">{state === 'done' ? <CheckIcon /> : <LockIcon />}</span>
                  )}
                </span>
                <span class="jr-stop-name" aria-hidden="true">
                  {t(m.titleKey)}
                </span>
                {props.goals && <span class="jr-stop-goal">{t(m.activity.goalKey)}</span>}
              </button>
            </li>
          )
        })}
      </ol>
      <p class={`jr-hint ${first ? 'is-message' : ''}`} role="status">
        {first ? t('journey.lockedHint', { name: t(first.titleKey) }) : props.hint}
      </p>
    </div>
  )
}
