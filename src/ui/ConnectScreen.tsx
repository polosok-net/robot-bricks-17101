// Connect: wake the hub, then one big button. While it looks, and when it did not work, one big
// picture says the one thing to do; the button keeps its place.
import type { JSX } from 'preact'
import { useEffect } from 'preact/hooks'
import { t, type MessageKey } from '../i18n'
import {
  choosing,
  connectBluetooth,
  connectError,
  connectSim,
  hub,
  isSimRequested,
  lastDevice,
} from '../state'
import './connect.css'
import { GrownUpIcon, LinkIcon } from './icons'
import { Button, HubPicture, PictureCard, ScreenHeader, SpeakButton } from './kit'
import type { PictureBackground } from './kit/Card'
import { goGrownUps, leaveConnect } from './nav'

type State = 'ready' | 'choosing' | 'connecting' | 'none' | 'failed' | 'lost'

function connectState(): State {
  if (choosing.value) return 'choosing'
  if (hub.status.value === 'connecting') return 'connecting'
  return connectError.value ?? (hub.status.value === 'lost' ? 'lost' : 'ready')
}

/** Every state but "ready": a title, one picture and the one thing to do. */
const STATES: Record<
  Exclude<State, 'ready'>,
  {
    title: MessageKey
    text: MessageKey
    button: MessageKey
    background: PictureBackground
    picture: () => JSX.Element
    hint?: MessageKey
  }
> = {
  choosing: {
    title: 'connect.looking.title',
    text: 'connect.looking.pick',
    button: 'connect.looking',
    background: 'blue',
    picture: () => <HubPicture blinking />,
  },
  connecting: {
    title: 'connect.looking.title',
    text: 'connect.looking.wait',
    button: 'connect.looking',
    background: 'blue',
    picture: () => <HubPicture blinking />,
  },
  none: {
    title: 'connect.none.title',
    text: 'connect.none.do',
    button: 'connect.again',
    background: 'yellow',
    picture: () => <HubPicture blinking />,
    hint: 'connect.batteries',
  },
  failed: {
    title: 'connect.failed.title',
    text: 'connect.failed.do',
    button: 'connect.again',
    background: 'pink',
    picture: () => <HubPicture finger />,
    hint: 'connect.askGrownUp',
  },
  lost: {
    title: 'connect.lost.title',
    text: 'connect.lost.do',
    button: 'connect.button',
    background: 'pink',
    picture: () => <HubPicture finger />,
    hint: 'connect.batteries',
  },
}

/** `onBack`: shown inside another screen (My hub) that needs a hub. */
export function ConnectScreen({ onBack }: { onBack?: () => void }) {
  const state = connectState()
  const s = state === 'ready' ? null : STATES[state]
  const busy = state === 'choosing' || state === 'connecting'
  const known = lastDevice.value
  const label = t(s?.button ?? 'connect.button')
  const hint = s ? s.hint : 'connect.batteries'
  const more = !busy && (known || isSimRequested())

  // A problem is over once the child has left: next time starts with the pictures again.
  useEffect(() => () => void (connectError.value = null), [])

  return (
    <>
      <ScreenHeader
        logo={!onBack}
        centred={!onBack}
        title={t(s?.title ?? 'connect.title')}
        onBack={onBack}
      >
        {!onBack && (
          <>
            <Button label={t('connect.notNow')} tone="quiet" onClick={leaveConnect} />
            <Button label={t('place.grownups')} icon={<GrownUpIcon />} onClick={goGrownUps} />
          </>
        )}
      </ScreenHeader>
      <p class="rb-visually-hidden" role="status">
        {s && `${t(s.title)}. ${t(s.text)}`}
      </p>
      <div class="connect-cards" data-state={state}>
        {s ? (
          <PictureCard
            class="is-wide"
            caption={t(s.text)}
            picture={s.picture()}
            background={s.background}
          />
        ) : (
          <>
            <PictureCard
              number={1}
              caption={t('connect.press')}
              picture={<HubPicture finger />}
              background="blue"
            />
            <PictureCard
              number={2}
              caption={t('connect.blinks')}
              picture={<HubPicture blinking />}
              background="yellow"
            />
          </>
        )}
        {/* Not `disabled` while busy: that would drop the keyboard focus. */}
        <button
          type="button"
          class={`connect-go ${busy ? 'is-busy' : ''}`}
          aria-label={label}
          aria-disabled={busy || undefined}
          onClick={() => void connectBluetooth()}
        >
          <span class="connect-waves">
            <LinkIcon />
          </span>
          <span class="rb-caption">
            {!s && (
              <span class="rb-number" aria-hidden="true">
                3
              </span>
            )}
            <span>{label}</span>
          </span>
        </button>
      </div>
      <div class="connect-row">
        <SpeakButton text={s ? `${t(s.title)} ${t(s.text)}` : t('connect.read')} />
        {!busy && known && (
          <Button
            label={t('connect.reconnect', { name: known.name || t('connect.hubName') })}
            icon={<LinkIcon />}
            onClick={() => void connectBluetooth(known)}
          />
        )}
        {!busy && isSimRequested() && (
          <Button label={t('connect.sim')} onClick={() => void connectSim()} />
        )}
        {hint && <span class={more ? 'connect-hint may-go' : 'connect-hint'}>{t(hint)}</span>}
      </div>
    </>
  )
}
