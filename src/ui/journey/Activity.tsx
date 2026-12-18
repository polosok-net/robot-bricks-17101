// A milestone's coding activity: the block editor with the milestone's palette and premade
// program, an optional calibration step, a tutorial overlay and a celebration on the goal.
import { useSignal, useSignalEffect } from '@preact/signals'
import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { t } from '../../i18n'
import { loadActivityProgram, saveActivityProgram } from '../../journey/activityStore'
import { packPalette } from '../../journey/packs'
import { paletteLimits, paletteTypes } from '../../journey/palette'
import { markDone, updateProgress } from '../../journey/progress'
import { allBlocks, goalMet, stepDone, type TutorialSnapshot } from '../../journey/tutorial'
import type { Calibration, Milestone, ModelPack } from '../../journey/types'
import { Runtime } from '../../program/runtime'
import { emptyProgram, parseProgram, type Program } from '../../program/types'
import { hub } from '../../state'
import { Editor } from '../editor/Editor'
import { playSoundById } from '../../audio/playSound'
import { createEditorEnv } from '../editor/env'
import { EditHistory } from '../editor/history'
import { UndoButton } from '../editor/UndoButton'
import { BackIcon, HelpIcon } from '../icons'
import { Button } from '../kit'
import { COMPACT_QUERY, useMedia } from '../media'
import { goConnect } from '../nav'
import { useSaver } from '../saver'
import { HelpPanel, TipRing } from './HelpPanel'
import { GetReady } from './GetReady'
import { JogCard } from './JogCard'
import { useMoving } from './moving'
import { goHome } from './nav'
import { Win } from './Win'

/** After a winning Play, wait for the strips to finish, but never longer than this. */
const WIN_MAX_WAIT_MS = 8000
const WIN_MIN_WAIT_MS = 600
const WIN_SOUND = 'yay'
/** Activity palettes up to this size show in one row. */
const FLAT_PALETTE_MAX = 12

export function ActivityScreen(props: { pack: ModelPack; m: Milestone; home: ModelPack }) {
  const { pack, m, home } = props
  const act = m.activity
  const program = useSignal<Program>(emptyProgram())
  const plays = useSignal(0)
  const tip = useSignal<number | null>(null)
  const snap = useRef<TutorialSnapshot>({ program: emptyProgram(), plays: 0 })
  const [loaded, setLoaded] = useState(false)
  const [calibration, setCalibration] = useState<Calibration | null>(act.calibration ?? null)
  const calibrating = calibration !== null
  /** The ports that moved in the winning run; null while there is no win. */
  const [celebrating, setCelebrating] = useState<ReadonlySet<string> | null>(null)
  const runtime = useMemo(() => new Runtime(hub, createEditorEnv()), [])
  const moving = useMoving(runtime)
  const compact = useMedia(COMPACT_QUERY)
  const [helpOpen, setHelpOpen] = useState(true)
  const popupOpen = useRef(false)
  const history = useMemo(() => new EditHistory(program), [])
  /** Play was pressed without a hub. */
  const [noHub, setNoHub] = useState(false)
  const winTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const palette = useMemo(
    () => (act.palette ? paletteTypes(act.palette) : packPalette(pack)),
    [act, pack],
  )
  // Free play has no limits; a guided activity caps some blocks.
  const limits = useMemo(
    () => (act.palette && !m.freePlay ? paletteLimits(act.palette) : undefined),
    [act, m],
  )

  const { save, flush } = useSaver<Program>((p) =>
    saveActivityProgram(pack.id, m.id, p).catch(() => undefined),
  )

  useEffect(() => {
    let alive = true
    loadActivityProgram(pack.id, m.id)
      .catch(() => null)
      .then((saved) => {
        if (!alive) return
        const fresh = act.premade ? parseProgram(act.premade) : null
        program.value = saved ?? (fresh?.ok ? fresh.program : emptyProgram())
        snap.current = { program: program.value, plays: plays.value }
        tip.value = act.tutorial.length ? 0 : null
        setLoaded(true)
      })
    return () => {
      alive = false
      if (winTimer.current) clearTimeout(winTimer.current)
    }
  }, [])

  // Tutorial: move on when the current step's condition is met.
  useSignalEffect(() => {
    const i = tip.value
    const now = { program: program.value, plays: plays.value }
    if (i === null) return
    const step = act.tutorial[i]
    if (!step) {
      tip.value = null
      return
    }
    if (stepDone(step, snap.current, now)) {
      snap.current = now
      tip.value = i + 1 < act.tutorial.length ? i + 1 : null
    }
  })

  const nextTip = () => {
    const i = tip.value
    if (i === null) return
    snap.current = { program: program.value, plays: plays.value }
    tip.value = i + 1 < act.tutorial.length ? i + 1 : null
  }
  const restartTips = () => {
    snap.current = { program: program.value, plays: plays.value }
    tip.value = act.tutorial.length ? 0 : null
  }

  const win = () => {
    updateProgress(pack.id, (p) => markDone(p, m.id))
    celebrate()
  }
  /** The child may be changing a value right now: the party waits until the pop-up is closed. */
  const celebrate = () => {
    winTimer.current = null
    if (popupOpen.current) {
      winTimer.current = setTimeout(celebrate, 200)
      return
    }
    void playSoundById(WIN_SOUND).catch(() => undefined)
    setCelebrating(moving.since())
  }

  // Block types that have run since the last Play, for goals that need a block to run.
  const ran = useRef(new Set<string>())
  // The same for blocks that ran to their end at least once.
  const finished = useRef(new Set<string>())
  useEffect(() => {
    let before: ReadonlySet<string> = new Set()
    return runtime.activeBlockIds.subscribe((ids) => {
      for (const b of allBlocks(program.value)) {
        if (ids.has(b.id)) ran.current.add(b.type)
        else if (before.has(b.id)) finished.current.add(b.type)
      }
      before = ids
    })
  }, [runtime])

  const onRun = () => {
    plays.value += 1
    moving.restart()
    // Count only blocks of this run: those running now (start ran before this call).
    const now = runtime.activeBlockIds.value
    ran.current = new Set(
      allBlocks(program.value)
        .filter((x) => now.has(x.id))
        .map((x) => x.type),
    )
    finished.current = new Set()
    if (celebrating || winTimer.current || !goalMet(act.goal, program.value)) return
    const mustRun = act.goal?.mustRun ?? []
    const t0 = Date.now()
    const wait = () => {
      winTimer.current = null
      const elapsed = Date.now() - t0
      const busy = runtime.activeStrips.value.size > 0
      const allRan = mustRun.every((x) => ran.current.has(x))
      if (allRan && !busy && elapsed >= WIN_MIN_WAIT_MS) return win()
      // A sensor strip may start again and again: celebrate once the goal's blocks had their turn.
      const allFinished = mustRun.length > 0 && mustRun.every((x) => finished.current.has(x))
      if (allFinished && elapsed >= WIN_MAX_WAIT_MS) return win()
      // Without blocks that must run, celebrate a long-running program after a while.
      if (!mustRun.length && elapsed >= WIN_MAX_WAIT_MS) return win()
      // Stopped before the goal's blocks ran: no win this time.
      if (!runtime.running.value && !allRan) return
      winTimer.current = setTimeout(wait, 200)
    }
    winTimer.current = setTimeout(wait, 200)
  }

  const back = () => {
    flush()
    goHome(home.id)
  }

  if (calibration && 'auto' in calibration)
    return (
      <GetReady
        key={calibration.textKey}
        pack={pack}
        cal={calibration}
        onDone={() => setCalibration(calibration.then ?? null)}
        onBack={back}
      />
    )

  const step = tip.value === null ? undefined : act.tutorial[tip.value]
  const hasHelp = act.tutorial.length > 0
  const connect = () => {
    flush()
    goConnect()
  }
  // Help is closed: the way back to it. On a phone it is the last button of the stack.
  const undo = <UndoButton history={history} />
  const helpButton = hasHelp && !helpOpen && (
    <Button
      class="jr-help"
      label={t('activity.help')}
      icon={<HelpIcon />}
      iconOnly
      tone="look"
      onClick={() => setHelpOpen(true)}
    />
  )

  return (
    <div class="code-screen jr-activity">
      {loaded ? (
        <div class="jr-ed-wrap" inert={calibrating || celebrating !== null}>
          <Editor
            program={program}
            history={history}
            palette={palette}
            limits={limits}
            flatPalette={palette.length <= FLAT_PALETTE_MAX}
            runtime={runtime}
            onEdit={save}
            onRun={onRun}
            onNoHub={setNoHub}
            onPopup={(open) => (popupOpen.current = open)}
            aside={
              hasHelp &&
              helpOpen && (
                <HelpPanel
                  pack={pack}
                  moving={moving.now}
                  steps={act.tutorial}
                  index={tip.value}
                  goal={t(act.goalKey)}
                  noHub={noHub}
                  onConnect={connect}
                  onNext={nextTip}
                  onAgain={restartTips}
                  onClose={() => setHelpOpen(false)}
                />
              )
            }
            toolbarStart={
              <>
                <Button label={t('activity.back')} icon={<BackIcon />} iconOnly onClick={back} />
                <Heading m={m} />
                {!compact && undo}
                {!compact && helpButton}
              </>
            }
            toolbarEnd={
              compact && (
                <>
                  {undo}
                  {helpButton}
                </>
              )
            }
          />
        </div>
      ) : (
        <div class="jr-loading">{t('activity.loading')}</div>
      )}
      {loaded && step && helpOpen && !noHub && !calibrating && !celebrating && (
        <TipRing key={tip.value} step={step} program={program} />
      )}
      {calibration && (
        <JogCard
          key={calibration.textKey}
          cal={calibration}
          onDone={() => setCalibration(calibration.then ?? null)}
        />
      )}
      {celebrating && (
        <Win
          pack={pack}
          m={m}
          home={home}
          moved={celebrating}
          runtime={runtime}
          onStay={() => setCelebrating(null)}
          onPath={back}
        />
      )}
    </div>
  )
}

/** Where the child is: the activity and what to do there. On a phone only read aloud. */
function Heading({ m }: { m: Milestone }) {
  return (
    <div class="jr-head">
      <h1>{t(m.titleKey)}</h1>
      <p>{t(m.activity.goalKey)}</p>
    </div>
  )
}
