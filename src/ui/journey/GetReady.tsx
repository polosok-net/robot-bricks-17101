// Get ready: the model finds its start positions by itself. A picture of what moves, then Start
// or Skip; while it moves there is one button, Stop. Leaving the screen stops the motors too.
import { useSignalEffect } from '@preact/signals'
import type { ComponentChildren } from 'preact'
import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { t, type MessageKey } from '../../i18n'
import { autoCalibrate } from '../../journey/autoCalibrate'
import type { AutoCalibration, AutoMove, ModelPack, PortLetter } from '../../journey/types'
import { PORT_IDS } from '../../program/blocks'
import { hub } from '../../state'
import { ArrowIcon, LinkIcon, PlayIcon, StopIcon } from '../icons'
import { Button, HubPicture, ModelPicture, NoHandsPicture, ScreenHeader, SpeakButton } from '../kit'
import { goConnect } from '../nav'
import { portraitBlocked } from '../orientation'
import './ready.css'

type Dir = 'up' | 'down' | 'left' | 'right'
type Axis = 'vertical' | 'horizontal'
/** A moving part: its name, which way its arrows go, and what its two directions are called. */
interface Part {
  name: MessageKey
  axis: Axis
  minus?: [Dir, MessageKey]
  plus?: [Dir, MessageKey]
}
const UP: [Dir, MessageKey] = ['up', 'calibrate.up']
const DOWN: [Dir, MessageKey] = ['down', 'calibrate.down']

/** What moves in each model. Directions only where the model's data says which way is which. */
const PARTS: Record<string, Partial<Record<PortLetter, Part>>> = {
  factory: {
    D: { name: 'calibrate.part.gripper', axis: 'vertical', minus: UP, plus: DOWN },
    B: { name: 'calibrate.part.belt', axis: 'horizontal' },
  },
  rover: { D: { name: 'calibrate.part.arm', axis: 'vertical', minus: DOWN, plus: UP } },
  robot: {
    D: {
      name: 'calibrate.part.head',
      axis: 'horizontal',
      minus: ['left', 'calibrate.left'],
      plus: ['up', 'calibrate.ahead'],
    },
  },
  cat: {
    D: { name: 'calibrate.part.eyes', axis: 'horizontal' },
    A: { name: 'calibrate.part.tail', axis: 'horizontal' },
    B: { name: 'calibrate.part.legs', axis: 'vertical' },
  },
  guitar: { D: { name: 'calibrate.part.bar', axis: 'horizontal' } },
}
/** A shorter move than this is only the motor leaving its stop. */
const VISIBLE_DEG = 25

/** The directions a part goes, one after another: into its stop, to the check, to its rest. */
function ways(m: AutoMove, part: Part): [Dir, MessageKey][] {
  const { minus, plus } = part
  if (!minus || !plus) return []
  const list = [m.speed < 0 ? minus : plus]
  let at = m.stopIs
  for (const to of [m.check?.goTo, m.rest?.goTo]) {
    if (to === undefined || Math.abs(to - at) < VISIBLE_DEG) continue
    list.push(to < at ? minus : plus)
    at = to
  }
  return list
}

type State = 'ready' | 'moving' | 'stopping' | 'blocked'

export function GetReady(props: {
  pack: ModelPack
  cal: AutoCalibration
  onDone(): void
  onBack(): void
}) {
  const { pack, cal, onDone } = props
  const connected = hub.status.value === 'connected'
  const [state, setState] = useState<State>('ready')
  /** The run in progress; `alive` turns false to end it for good. */
  const run = useRef<{ alive: boolean } | null>(null)
  const mounted = useRef(true)

  /** Ends the run and brakes every motor it uses. Nothing it does later moves a motor. */
  const halt = () => {
    if (!run.current?.alive) return
    run.current.alive = false
    if (mounted.current) setState('stopping')
    if (hub.status.peek() !== 'connected') return
    for (const m of cal.auto) void hub.brake(PORT_IDS[m.port] ?? 0).catch(() => false)
  }
  useEffect(() => {
    const hide = () => document.visibilityState === 'hidden' && halt()
    document.addEventListener('visibilitychange', hide)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      mounted.current = false
      halt()
    }
  }, [])
  // The "turn your phone" cover hides Stop.
  useSignalEffect(() => {
    if (portraitBlocked.value) halt()
  })

  const start = async () => {
    if (run.current) return
    const mine = { alive: true }
    run.current = mine
    setState('moving')
    if (cal.tapSensitivity !== undefined)
      await hub.setTapSensitivity(cal.tapSensitivity).catch(() => undefined)
    await hub.setMounting(cal.mountedAs ?? 0).catch(() => undefined)
    const result = await autoCalibrate(hub, cal.auto, () => mine.alive)
    // Only now can a new run start: the old one brakes its motors at its very end.
    const stopped = !mine.alive
    mine.alive = false
    run.current = null
    if (!mounted.current) return
    if (result === 'ok' && !stopped) return onDone()
    // Not stopped by anyone and still connected: a motor did not get there, or is missing.
    setState(!stopped && hub.status.peek() === 'connected' ? 'blocked' : 'ready')
  }

  const shown = !connected ? 'nohub' : state === 'stopping' ? 'ready' : state
  const parts = cal.auto.map((m) => ({ m, part: PARTS[pack.id]?.[m.port] }))
  const axes = new Set(parts.map(({ part }) => part?.axis ?? 'vertical'))
  const ports = useMemo(() => new Set<string>(cal.auto.map((m) => m.port)), [cal])
  const text = {
    ready: ['calibrate.away', cal.textKey],
    moving: ['calibrate.movingTitle', 'calibrate.away'],
    blocked: ['calibrate.blockedTitle', 'calibrate.blocked'],
    nohub: ['calibrate.noHubTitle', 'calibrate.connectAuto'],
  } as const
  const [head, body] = text[shown]

  const Skip = <Button label={t('calibrate.skip')} size="l" class="jr-skip" onClick={onDone} />
  return (
    <div
      class="screen-inside jr-ready"
      role="region"
      aria-label={t(cal.titleKey)}
      data-ready={shown}
    >
      <ScreenHeader title={t(cal.titleKey)} onBack={props.onBack}>
        <SpeakButton text={`${t(head)}. ${t(body)}`} iconOnPhone />
      </ScreenHeader>
      <div class="jr-ready-cols">
        <div class="rb-card jr-ready-pic">
          <span class={`rb-picture bg-blue ${shown === 'moving' ? 'is-moving' : ''}`}>
            {shown === 'nohub' ? (
              <HubPicture finger />
            ) : (
              <>
                <ModelPicture id={pack.id} moving={shown === 'moving' ? ports : undefined} />
                {axes.has('vertical') && <TwoWay axis="vertical" />}
                {axes.has('horizontal') && <TwoWay axis="horizontal" />}
              </>
            )}
          </span>
        </div>
        <div class="jr-ready-side">
          <div class="rb-card jr-ready-say">
            {shown === 'blocked' ? (
              <span class="rb-picture bg-yellow">
                <StuckPicture />
              </span>
            ) : shown === 'nohub' ? (
              <span class="rb-picture bg-green">
                <LinkIcon class="rb-pic" />
              </span>
            ) : (
              <span class="rb-picture bg-pink">
                <NoHandsPicture />
              </span>
            )}
            <div class="jr-ready-text" role="status">
              <h2>{t(head)}</h2>
              <p>{t(body)}</p>
            </div>
            {(shown === 'ready' || shown === 'moving') && (
              <ul class="jr-ways">
                {parts.length === 1 && parts[0]!.part && ways(parts[0]!.m, parts[0]!.part).length
                  ? ways(parts[0]!.m, parts[0]!.part).map(([dir, key], i) => (
                      <Way key={i} icon={<ArrowIcon dir={dir} />} label={t(key)} />
                    ))
                  : parts.map(
                      ({ m, part }) =>
                        part && (
                          <Way
                            key={m.port}
                            icon={<TwoWayIcon axis={part.axis} />}
                            label={t(part.name)}
                          />
                        ),
                    )}
              </ul>
            )}
          </div>
          <div class="jr-ready-actions">
            {shown === 'moving' ? (
              <Button
                label={t('calibrate.stop')}
                icon={<StopIcon />}
                tone="stop"
                size="l"
                class="jr-big"
                onClick={halt}
              />
            ) : shown === 'nohub' ? (
              <>
                {Skip}
                <Button
                  label={t('calibrate.goConnect')}
                  icon={<LinkIcon />}
                  tone="go"
                  size="l"
                  class="jr-big"
                  onClick={goConnect}
                />
              </>
            ) : (
              <>
                {Skip}
                <Button
                  label={t(shown === 'blocked' ? 'calibrate.again' : 'calibrate.start')}
                  icon={<PlayIcon />}
                  tone="go"
                  size="l"
                  class="jr-big"
                  disabled={state === 'stopping'}
                  onClick={() => void start()}
                />
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function Way({ icon, label }: { icon: ComponentChildren; label: string }) {
  return (
    <li>
      {icon}
      <span>{label}</span>
    </li>
  )
}

/** The big arrow beside (or under) the model: it goes both ways. */
const TwoWay = ({ axis }: { axis: Axis }) => (
  <svg
    class={`jr-two-way is-${axis}`}
    viewBox={axis === 'vertical' ? '0 0 60 200' : '0 0 200 60'}
    fill="none"
    stroke="var(--text)"
    stroke-width="9"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path
      d={
        axis === 'vertical'
          ? 'M30 12v176M10 34l20-22 20 22M10 166l20 22 20-22'
          : 'M12 30h176M34 10L12 30l22 20M166 10l22 20-22 20'
      }
    />
  </svg>
)

const TwoWayIcon = ({ axis }: { axis: Axis }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2.4"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path
      d={
        axis === 'vertical'
          ? 'M12 3v18M7 8l5-5 5 5M7 16l5 5 5-5'
          : 'M3 12h18M8 7l-5 5 5 5M16 7l5 5-5 5'
      }
    />
  </svg>
)

/** Something is in the way. */
const StuckPicture = () => (
  <svg
    class="rb-pic"
    viewBox="0 0 100 100"
    fill="none"
    stroke="var(--text)"
    stroke-width="6"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path d="M50 12L92 86H8z" fill="var(--look)" />
    <path d="M50 38v22M50 73v1" stroke-width="9" />
  </svg>
)
