// Shown instead of Connect where the browser has no Web Bluetooth: which browser to get, and the
// address to take there.
import type { ComponentChildren } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { t } from '../i18n'
import { connectSim, isSimRequested } from '../state'
import { browserSupport } from './browser'
import './connect.css'
import { copyText } from './copy'
import { CheckIcon, CopyIcon, GetIcon, GrownUpIcon, PasteIcon } from './icons'
import { Button, ButtonLink, ScreenHeader } from './kit'
import type { PictureBackground } from './kit/Card'
import { goGrownUps, leaveConnect } from './nav'

export const BLUEFY_URL = 'https://apps.apple.com/app/id1492822055'

export function WrongBrowserScreen({ onBack }: { onBack?: () => void }) {
  const { ios, secure } = browserSupport()
  const os = ios ? 'ios' : 'other'
  const address = location.origin
  const addressRef = useRef<HTMLElement>(null)
  const [copied, setCopied] = useState<'yes' | 'no' | null>(null)

  useEffect(() => {
    if (copied !== 'yes') return
    const id = setTimeout(() => setCopied(null), 4000)
    return () => clearTimeout(id)
  }, [copied])

  const copy = async () => setCopied((await copyText(address, addressRef.current)) ? 'yes' : 'no')

  return (
    <>
      <ScreenHeader
        logo={!onBack}
        centred={!onBack}
        title={t(`browser.${os}.title`)}
        onBack={onBack}
      >
        {!onBack && (
          <>
            <Button label={t('connect.notNow')} tone="quiet" onClick={leaveConnect} />
            <Button
              label={t('place.grownups')}
              icon={<GrownUpIcon />}
              iconOnPhone
              onClick={goGrownUps}
            />
          </>
        )}
      </ScreenHeader>
      <p class="browser-why">{t(`browser.${os}.why`)}</p>
      <div class="browser-steps">
        <Step
          n={1}
          title={t(`browser.${os}.get`)}
          text={t(`browser.${os}.getText`)}
          icon={<GetIcon />}
          background="blue"
        >
          {ios && (
            <ButtonLink
              label={t('browser.ios.store')}
              href={BLUEFY_URL}
              icon={<GetIcon />}
              tone="go"
            />
          )}
        </Step>
        <Step
          n={2}
          title={t('browser.copyTitle')}
          text={copied === 'no' ? t('browser.copyFailed') : t(`browser.${os}.copyText`)}
          icon={<CopyIcon />}
          background="yellow"
        >
          <Button
            label={t(copied === 'yes' ? 'browser.copied' : 'browser.copy')}
            icon={copied === 'yes' ? <CheckIcon /> : <CopyIcon />}
            tone={copied === 'yes' || !ios ? 'go' : 'plain'}
            onClick={() => void copy()}
          />
        </Step>
        <Step
          n={3}
          title={t(`browser.${os}.paste`)}
          text={t(`browser.${os}.pasteText`)}
          icon={<PasteIcon />}
          background="green"
        >
          <span class="browser-address" ref={addressRef} data-testid="address">
            {address}
          </span>
        </Step>
      </div>
      <p class="rb-visually-hidden" role="status">
        {copied && t(copied === 'yes' ? 'browser.copied' : 'browser.copyFailed')}
      </p>
      <div class="connect-row">
        <span>
          {secure ? (
            <>
              <strong>{t(`browser.${os}.others`)}</strong> {t(`browser.${os}.othersText`)}
            </>
          ) : (
            <strong>{t('browser.https')}</strong>
          )}
        </span>
        {isSimRequested() && <Button label={t('connect.sim')} onClick={() => void connectSim()} />}
      </div>
    </>
  )
}

/** A step for a grown-up: picture, number, title, a line of text, and what to tap. */
function Step(props: {
  n: number
  title: string
  text: string
  icon: ComponentChildren
  background: PictureBackground
  children?: ComponentChildren
}) {
  return (
    <section class="rb-card browser-step">
      <span class={`browser-picture bg-${props.background}`} aria-hidden="true">
        <span>{props.icon}</span>
      </span>
      <h2>
        <span class="rb-number">{props.n}</span>
        {props.title}
      </h2>
      <p>{props.text}</p>
      {props.children}
    </section>
  )
}
