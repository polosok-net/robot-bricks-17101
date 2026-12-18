// Trying it without a hub: the first Factory activity with a pretend hub. The program lives only
// here: nothing is saved, no progress is made, and no Bluetooth is used.
import { useSignal, useSignalEffect } from '@preact/signals'
import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { t } from '../../i18n'
import { factory } from '../../journey/models/factory'
import { paletteLimits, paletteTypes } from '../../journey/palette'
import { stepDone, type TutorialSnapshot } from '../../journey/tutorial'
import { Runtime } from '../../program/runtime'
import { emptyProgram, parseProgram, type Program } from '../../program/types'
import { connectSim, hub } from '../../state'
import { Editor } from '../editor/Editor'
import { createEditorEnv } from '../editor/env'
import { EditHistory } from '../editor/history'
import { UndoButton } from '../editor/UndoButton'
import { watchFullscreen } from '../fullscreen'
import { BackIcon, HelpIcon, LinkIcon } from '../icons'
import { HelpPanel, TipRing } from '../journey/HelpPanel'
import { useMoving } from '../journey/moving'
import { setupJourneys } from '../journey/setup'
import { Button } from '../kit'
import { COMPACT_QUERY, useMedia } from '../media'
import { portraitBlocked, watchOrientation } from '../orientation'
import { RotateCover } from '../RotateCover'
import { connectForReal, leaveTry } from './page'

const belt = factory.milestones.find((m) => m.id === 'belt')!.activity
// Without the first tip, which is about the model the child has just built.
const TIPS = belt.tutorial.filter((s) => s.advanceWhen !== 'tap')

function firstProgram(): Program {
  const r = belt.premade && parseProgram(belt.premade)
  return r?.ok ? r.program : emptyProgram()
}

export function TryScreen() {
  useEffect(() => {
    setupJourneys()
    watchFullscreen()
    watchOrientation()
    void connectSim()
  }, [])
  return (
    <>
      <div class="app try" inert={portraitBlocked.value}>
        <header class="try-bar">
          <Button label={t('try.back')} icon={<BackIcon />} iconOnly onClick={leaveTry} />
          <div>
            <h1>{t('try.title')}</h1>
            <p>{t('try.text')}</p>
          </div>
          <Button label={t('try.connect')} icon={<LinkIcon />} tone="go" onClick={connectForReal} />
        </header>
        <main class="main-editor" data-place="try">
          {hub.status.value === 'connected' ? (
            <Belt />
          ) : (
            <p class="try-wait">{t('activity.loading')}</p>
          )}
        </main>
        <footer>
          <span class="disclaimer">{t('disclaimer')}</span>
        </footer>
      </div>
      <RotateCover />
    </>
  )
}

function Belt() {
  const program = useSignal<Program>(firstProgram())
  const plays = useSignal(0)
  const tip = useSignal<number | null>(0)
  const snap = useRef<TutorialSnapshot>({ program: program.peek(), plays: 0 })
  const runtime = useMemo(() => new Runtime(hub, createEditorEnv()), [])
  const history = useMemo(() => new EditHistory(program), [])
  const moving = useMoving(runtime)
  const compact = useMedia(COMPACT_QUERY)
  const [helpOpen, setHelpOpen] = useState(true)
  const palette = useMemo(() => paletteTypes(belt.palette ?? []), [])
  const limits = useMemo(() => paletteLimits(belt.palette ?? []), [])

  const showTip = (i: number) => {
    snap.current = { program: program.peek(), plays: plays.peek() }
    tip.value = i < TIPS.length ? i : null
  }
  useSignalEffect(() => {
    const now = { program: program.value, plays: plays.value }
    const i = tip.value
    const step = i === null ? undefined : TIPS[i]
    if (i !== null && step && stepDone(step, snap.current, now)) showTip(i + 1)
  })

  const step = tip.value === null ? undefined : TIPS[tip.value]
  const tools = (
    <>
      <UndoButton history={history} />
      {!helpOpen && (
        <Button
          class="jr-help"
          label={t('activity.help')}
          icon={<HelpIcon />}
          iconOnly
          tone="look"
          onClick={() => setHelpOpen(true)}
        />
      )}
    </>
  )
  return (
    <div class="code-screen jr-activity">
      <div class="jr-ed-wrap">
        <Editor
          program={program}
          history={history}
          palette={palette}
          limits={limits}
          flatPalette
          runtime={runtime}
          onRun={() => {
            plays.value += 1
            moving.restart()
          }}
          aside={
            helpOpen && (
              <HelpPanel
                pack={factory}
                moving={moving.now}
                steps={TIPS}
                index={tip.value}
                goal={t('try.goal')}
                noHub={false}
                onConnect={connectForReal}
                onNext={() => showTip((tip.value ?? 0) + 1)}
                onAgain={() => showTip(0)}
                onClose={() => setHelpOpen(false)}
              />
            )
          }
          toolbarStart={!compact && tools}
          toolbarEnd={compact && tools}
        />
      </div>
      {step && helpOpen && <TipRing key={tip.value} step={step} program={program} />}
    </div>
  )
}
