// The hub went away while the child was coding: over the canvas, with one way back. The program
// stays as it was, and nothing starts by itself once the hub is back.
import { useEffect, useRef, useState } from 'preact/hooks'
import { t } from '../../i18n'
import { choosing, connectError, hub, reconnect } from '../../state'
import { CloseIcon, LinkIcon } from '../icons'
import { Button, LostPicture, SpeakButton, useModal } from '../kit'

export function HubLost({ onClose }: { onClose(): void }) {
  const ref = useRef<HTMLDivElement>(null)
  useModal(ref, onClose)
  const [tried, setTried] = useState(false)
  useEffect(() => () => void (connectError.value = null), [])

  const busy = choosing.value || hub.status.value === 'connecting'
  const problem = connectError.value
  const title = t(
    busy ? 'connect.looking.title' : problem ? 'connect.failed.title' : 'connect.lost.title',
  )
  const text = t(
    busy
      ? choosing.value
        ? 'connect.looking.pick'
        : 'connect.looking.wait'
      : problem
        ? problem === 'none'
          ? 'connect.none.do'
          : 'connect.failed.do'
        : 'lost.do',
  )
  return (
    <div class="ed-over" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} class="rb-card ed-lost" role="dialog" aria-modal="true" aria-label={title}>
        <div class="rb-picture bg-pink">
          <LostPicture />
        </div>
        <div class="ed-lost-say" aria-live="polite">
          <h2>{title}</h2>
          <p>{text}</p>
        </div>
        <div class="ed-lost-row">
          <SpeakButton text={`${title} ${text}`} iconOnly />
          {/* Not `disabled` while busy: that would drop the keyboard focus. */}
          <button
            type="button"
            class={`rb-btn is-go is-l ${busy ? 'is-busy' : ''}`}
            aria-disabled={busy || undefined}
            data-autofocus
            onClick={() => {
              // The hub that was there first; when that fails, any hub in the browser's list.
              setTried(true)
              void reconnect(tried)
            }}
          >
            <LinkIcon />
            <span class="rb-btn-label">{t(busy ? 'connect.looking' : 'lost.again')}</span>
          </button>
        </div>
        <Button
          class="ed-lost-x"
          label={t('editor.dismiss')}
          icon={<CloseIcon />}
          iconOnly
          onClick={onClose}
        />
      </div>
    </div>
  )
}
