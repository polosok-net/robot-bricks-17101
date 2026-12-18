// My hub: a drawing of the hub with its live parts around it. Motors run while their button is
// held. "More" opens the exact numbers and the less used controls.
import type { ComponentChildren } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import type { PortDevice } from '../hub/moveHub'
import { t, type MessageKey } from '../i18n'
import { Color, IoType, Port, type ColorId } from '../lwp3/constants'
import { hub, simHub } from '../state'
import { COLOR_CSS, colorName, LED_COLORS } from './colors'
import './hub.css'
import {
  ArrowIcon,
  EyeIcon,
  HubIcon,
  MoreIcon,
  PlugIcon,
  PowerIcon,
  SpinIcon,
  StarIcon,
  StopIcon,
  TiltIcon,
  TurnBackIcon,
  TurnIcon,
} from './icons'
import {
  Button,
  Card,
  Choice,
  ColorButton,
  ColorChip,
  HoldButton,
  HubPicture,
  HubStatus,
  ScreenHeader,
  Slider,
} from './kit'
import { go } from './nav'
import { SimPanel } from './SimPanel'

const PORTS = [
  { port: Port.A, name: 'A' },
  { port: Port.B, name: 'B' },
  { port: Port.C, name: 'C' },
  { port: Port.D, name: 'D' },
] as const

/** The colours on the screen; the others are under "More". */
const MAIN_COLORS: readonly ColorId[] = [
  Color.Red,
  Color.Yellow,
  Color.Green,
  Color.Blue,
  Color.Purple,
  Color.White,
]
const MORE_COLORS = LED_COLORS.filter((c) => !MAIN_COLORS.includes(c))

const START_SPEED = 60
const MIN_SPEED = 5

type Motor = Extract<PortDevice, { kind: 'motor' }>
type Sensor = Extract<PortDevice, { kind: 'colorDistance' }>

export function HubScreen() {
  const ports = hub.ports.value
  const tilt = ports.get(Port.Tilt)
  const [more, setMore] = useState(false)
  const [speeds, setSpeeds] = useState<Record<number, number>>({})
  const speedOf = (port: number) => speeds[port] ?? START_SPEED
  const setSpeed = (port: number, v: number) => setSpeeds((s) => ({ ...s, [port]: v }))
  const moreRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (more) moreRef.current?.scrollIntoView?.({ block: 'start' })
  }, [more])

  return (
    <>
      <ScreenHeader title={t('place.hub')} onBack={() => go('home')}>
        <HubStatus />
        <Button
          label={t(more ? 'hub.less' : 'hub.more')}
          icon={<MoreIcon />}
          iconOnPhone
          expanded={more}
          onClick={() => setMore(!more)}
        />
        <Button
          label={t('hub.switchOff')}
          icon={<PowerIcon />}
          iconOnPhone
          onClick={() => void hub.switchOff()}
        />
      </ScreenHeader>
      <div class="screen-scroll">
        <div class="hub-parts">
          {PORTS.map(({ port, name }) => {
            const dev = ports.get(port)
            return (
              <div key={port} class={`rb-card hub-part is-${name}`} data-port={name}>
                {dev?.kind === 'motor' ? (
                  <MotorPart port={port} name={name} dev={dev} speed={speedOf(port)} />
                ) : dev?.kind === 'colorDistance' ? (
                  <SensorPart name={name} dev={dev} />
                ) : (
                  <PartTitle
                    name={name}
                    icon={<PlugIcon />}
                    title={t(dev ? 'hub.unknown' : 'hub.empty')}
                  />
                )}
              </div>
            )
          })}
          <div class="hub-middle">
            <svg
              class="hub-wires"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <path
                d="M0 23H24V50M0 77H30V50M100 23H76V50M100 77H70V50"
                vector-effect="non-scaling-stroke"
              />
            </svg>
            <HubPicture lamp={COLOR_CSS[hub.led.value]} pressed={hub.button.value} />
          </div>
        </div>
        <div class="hub-bottom">
          <section class="rb-card hub-light">
            <h2>
              <StarIcon />
              {t('led.title')}
            </h2>
            <div class="hub-colors">
              <Colors colors={MAIN_COLORS} />
            </div>
            <p>{t('led.hint')}</p>
          </section>
          {tilt?.kind === 'tilt' && <TiltPart x={tilt.x} y={tilt.y} />}
        </div>
        {more && (
          <div class="hub-more" ref={moreRef} data-testid="hub-more">
            {PORTS.map(({ port, name }) => {
              const dev = ports.get(port)
              if (dev?.kind === 'motor')
                return (
                  <MotorMore
                    key={port}
                    port={port}
                    name={name}
                    dev={dev}
                    speed={speedOf(port)}
                    onSpeed={(v) => setSpeed(port, v)}
                  />
                )
              if (dev?.kind === 'colorDistance')
                return <SensorMore key={port} port={port} name={name} dev={dev} />
              return null
            })}
            <DriveMore speed={speedOf(Port.AB)} onSpeed={(v) => setSpeed(Port.AB, v)} />
            <Card title={t('led.more')}>
              <div class="hub-colors">
                <Colors colors={MORE_COLORS} />
              </div>
            </Card>
            {tilt?.kind === 'tilt' && (
              <Card title={t('tilt.more')}>
                <p>{t('tilt.values', { x: tilt.x, y: tilt.y })}</p>
              </Card>
            )}
            <HubMore />
          </div>
        )}
        {simHub.value && hub.transportKind === 'sim' && <SimPanel sim={simHub.value} />}
      </div>
    </>
  )
}

const Colors = ({ colors }: { colors: readonly ColorId[] }) => (
  <>
    {colors.map((c) => (
      <ColorButton
        key={c}
        color={c}
        pressed={hub.led.value === c}
        onClick={() => void hub.setLed(c)}
      />
    ))}
  </>
)

// --- around the hub ---------------------------------------------------------------

/** The port's letter, a picture and a word. On phones the word is only read aloud. */
const PartTitle = (props: { name: string; icon: ComponentChildren; title: string }) => (
  <h2 class="hub-part-title">
    <span class="hub-port" aria-hidden="true">
      {props.name}
    </span>
    {props.icon}
    <span class="hub-part-name">
      {props.title}
      <span class="rb-visually-hidden"> {props.name}</span>
    </span>
  </h2>
)

/** Two buttons that turn the motor one way or the other while they are held. */
function MotorPart(props: { port: number; name: string; dev: Motor; speed: number }) {
  const { port, name, speed } = props
  const ways = [
    { label: 'motor.holdBack', speed: -speed, icon: <TurnBackIcon /> },
    { label: 'motor.hold', speed, icon: <TurnIcon /> },
  ] as const
  return (
    <>
      <PartTitle
        name={name}
        title={t('motor.name')}
        icon={
          // It turns as the motor does.
          <span class="hub-turning" style={{ transform: `rotate(${props.dev.position}deg)` }}>
            <SpinIcon dir="right" />
          </span>
        }
      />
      <div class="hub-part-row">
        {ways.map((w) => (
          <HoldButton
            key={w.label}
            label={t(w.label, { port: name })}
            onStart={() => void hub.run(port, w.speed)}
            onStop={() => void hub.brake(port)}
          >
            {w.icon}
          </HoldButton>
        ))}
      </div>
    </>
  )
}

const distance = (mm: number | null) =>
  mm === null ? t('sensor.far') : t('sensor.mm', { cm: Math.round(mm / 10) })

function SensorPart({ name, dev }: { name: string; dev: Sensor }) {
  return (
    <>
      <PartTitle name={name} icon={<EyeIcon />} title={t('sensor.name')} />
      <div class="hub-part-row hub-sees">
        {dev.mode !== 'distance' && <ColorChip color={dev.color} />}
        <span>
          {dev.mode !== 'distance' &&
            (dev.color === Color.None
              ? t('sensor.none')
              : t('sensor.sees', { color: colorName(dev.color) }))}
          {dev.mode === 'both' && <br />}
          {dev.mode !== 'color' && distance(dev.distanceMm)}
        </span>
      </div>
    </>
  )
}

/** The little hub leans with the real one. */
function TiltPart({ x, y }: { x: number; y: number }) {
  const lean = Math.max(-45, Math.min(45, x))
  const slide = (Math.max(-45, Math.min(45, y)) / 45) * -100
  return (
    <section class="rb-card hub-tilt">
      <div>
        <h2>
          <TiltIcon />
          {t('tilt.title')}
        </h2>
        <p>{t('tilt.hint')}</p>
      </div>
      <div class="hub-tilt-view" aria-hidden="true" data-testid="tilt-view">
        <div style={{ transform: `translateY(${slide}%) rotate(${lean}deg)` }}>
          <span />
        </div>
      </div>
    </section>
  )
}

// --- "More" -------------------------------------------------------------------------

function MotorMore(props: {
  port: number
  name: string
  dev: Motor
  speed: number
  onSpeed: (v: number) => void
}) {
  const { port, name, dev, speed } = props
  const external = dev.ioType === IoType.ExternalMotor
  return (
    <Card title={t(external ? 'motor.external' : 'motor.title', { port: name })}>
      <div class="hub-turn">
        <span class="hub-dial" aria-hidden="true">
          <span style={{ transform: `rotate(${dev.position}deg)` }} />
        </span>
        <strong>{t('motor.position', { deg: Math.round(dev.position) })}</strong>
      </div>
      <Speed value={speed} onInput={props.onSpeed} />
      <div class="hub-buttons">
        <Button
          label={t('motor.turnBack')}
          icon={<TurnBackIcon />}
          onClick={() => void hub.runForDegrees(port, -360, speed)}
        />
        <Button
          label={t('motor.turn')}
          icon={<TurnIcon />}
          onClick={() => void hub.runForDegrees(port, 360, speed)}
        />
        <Button
          label={t('motor.stop')}
          icon={<StopIcon />}
          tone="stop"
          onClick={() => void hub.brake(port)}
        />
      </div>
    </Card>
  )
}

const Speed = (props: { value: number; onInput: (v: number) => void }) => (
  <Slider
    label={t('motor.speed')}
    min={MIN_SPEED}
    max={100}
    step={5}
    value={props.value}
    show={String(props.value)}
    onInput={props.onInput}
  />
)

function DriveMore({ speed, onSpeed }: { speed: number; onSpeed: (v: number) => void }) {
  const moves: { label: MessageKey; l: number; r: number; icon: ComponentChildren }[] = [
    { label: 'drive.forward', l: 1, r: 1, icon: <ArrowIcon dir="up" /> },
    { label: 'drive.back', l: -1, r: -1, icon: <ArrowIcon dir="down" /> },
    { label: 'drive.spinLeft', l: -1, r: 1, icon: <SpinIcon dir="left" /> },
    { label: 'drive.spinRight', l: 1, r: -1, icon: <SpinIcon dir="right" /> },
  ]
  return (
    <Card title={t('drive.title')}>
      <p>{t('drive.hint')}</p>
      <Speed value={speed} onInput={onSpeed} />
      <div class="hub-buttons">
        {moves.map((m) => (
          <HoldButton
            key={m.label}
            label={t(m.label)}
            onStart={() => void hub.drive(m.l * speed, m.r * speed)}
            onStop={() => void hub.brake(Port.AB)}
          >
            {m.icon}
          </HoldButton>
        ))}
      </div>
    </Card>
  )
}

function SensorMore({ port, name, dev }: { port: number; name: string; dev: Sensor }) {
  return (
    <Card title={t('sensor.title', { port: name })}>
      <p>{t('sensor.pick')}</p>
      <Choice
        label={t('sensor.pick')}
        options={[
          { value: 'color', label: t('sensor.color') },
          { value: 'distance', label: t('sensor.distance') },
        ]}
        value={dev.mode}
        onPick={(m) => void hub.setColorDistanceMode(port, m)}
      />
    </Card>
  )
}

function HubMore() {
  return (
    <Card title={hub.name.value || t('hub.title')}>
      <p>
        {t('hub.firmware', { version: hub.firmware.value || '…' })}
        <br />
        {t('hub.button')}:{' '}
        <strong>{t(hub.button.value ? 'hub.buttonDown' : 'hub.buttonUp')}</strong>
      </p>
      <div class="hub-buttons">
        <Button
          label={t('hub.disconnect')}
          icon={<HubIcon />}
          onClick={() => void hub.disconnect()}
        />
      </div>
    </Card>
  )
}
