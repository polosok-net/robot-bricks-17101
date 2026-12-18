// For grown-ups: what is needed, what to do when something goes wrong, privacy, who makes this,
// and where LEGO keeps the building books.
import type { ComponentChildren } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { listOf, t, type MessageKey } from '../i18n'
import { BOOK_COUNT, BOOKS_URL } from '../journey/books'
import { MODEL_PACKS, modelsThatAre } from '../journey/packs'
import { activeWriteMode, preferredWriteMode } from '../state'
import './grownups.css'
import {
  ArrowIcon,
  BookIcon,
  CheckIcon,
  FlaskIcon,
  GrownUpIcon,
  HeartIcon,
  LinkIcon,
  LockIcon,
} from './icons'
import { Button, ButtonLink, Choice, ModelPicture, ReadyTag, ScreenHeader } from './kit'
import { CoffeeLink, StarLink } from './kit/LinkButtons'
import type { Links } from './links'
import { backFromGrownUps, grownUpsAt, openStart } from './start/page'

const NEEDS = ['grownups.needSet', 'grownups.needBrowser', 'grownups.needBook'] as const
const HELP = [
  { q: 'grownups.blinkQ', a: 'grownups.blinkA' },
  { q: 'grownups.blockedQ', a: 'grownups.blockedA' },
  { q: 'grownups.offlineQ', a: 'grownups.offlineA' },
] as const satisfies readonly { q: MessageKey; a: MessageKey }[]

/** `links` is for tests; the app shows what src/site.ts turns on. */
export function GrownUpsScreen({ links = __LINKS__ }: { links?: Links | null }) {
  const privacy = useRef<HTMLElement>(null)
  useEffect(() => {
    if (grownUpsAt.peek() === 'privacy') privacy.current?.scrollIntoView?.({ block: 'start' })
    grownUpsAt.value = null
  }, [])
  return (
    <>
      <ScreenHeader title={t('place.grownups')} onBack={backFromGrownUps}>
        <Button label={t('grownups.startPage')} tone="quiet" onClick={openStart} />
        <span class="grownups-version">{t('grownups.version', { v: __APP_VERSION__ })}</span>
      </ScreenHeader>
      <div class="screen-scroll grownups">
        <section class="rb-card">
          <Title icon={<CheckIcon />} text={t('grownups.need')} />
          <ul>
            {NEEDS.map((key) => (
              <li key={key}>
                <CheckIcon />
                <span>{t(key)}</span>
              </li>
            ))}
          </ul>
          <p>{t('grownups.direct')}</p>
        </section>

        <section class="rb-card">
          <Title icon={<LinkIcon />} text={t('grownups.help')} />
          {HELP.map(({ q, a }) => (
            <p key={q}>
              <strong>{t(q)}</strong>
              <br />
              {t(a)}
            </p>
          ))}
          <ConnectionTrouble />
        </section>

        <section class="rb-card" ref={privacy}>
          <Title icon={<LockIcon />} text={t('grownups.privacyTitle')} />
          <p>{t('grownups.privacy')}</p>
          <Title icon={<GrownUpIcon />} text={t('grownups.who')} />
          <p>
            {t('grownups.notOfficial')} {t('grownups.credits')}{' '}
            <a href="https://kenney.nl" target="_blank" rel="noreferrer noopener">
              Kenney (kenney.nl)
            </a>
            <br />
            <a href="/licences.txt" target="_blank" rel="noreferrer noopener">
              {t('grownups.licences')}
            </a>
          </p>
        </section>

        <section class="rb-card">
          <Title icon={<BookIcon />} text={t('grownups.books')} />
          <ul class="grownups-books">
            {MODEL_PACKS.map((p) => (
              <li key={p.id}>
                <ModelPicture id={p.id} />
                <strong>{t(p.nameKey)}</strong>
                <span>{t('grownups.bookNumber', { n: p.book, all: BOOK_COUNT })}</span>
              </li>
            ))}
          </ul>
          <p>{t('grownups.wifi')}</p>
          <ButtonLink label={t('grownups.openBooks')} href={BOOKS_URL} icon={<BookIcon />} />
        </section>

        {modelsThatAre('testing').length > 0 && <WhichAreReady />}
        {links && <Like {...links} />}
      </div>
    </>
  )
}

function WhichAreReady() {
  return (
    <section class="rb-card">
      <Title icon={<FlaskIcon />} text={t('ready.title')} />
      <ul class="grownups-ready">
        {(['ready', 'testing'] as const)
          .map((is) => ({ is, names: modelsThatAre(is).map((p) => t(p.nameKey)) }))
          .filter(({ names }) => names.length > 0)
          .map(({ is, names }) => (
            <li key={is}>
              <strong>{listOf(names)}</strong>
              <ReadyTag is={is} />
            </li>
          ))}
      </ul>
      <p>{t('ready.text')}</p>
    </section>
  )
}

function Like({ title, free, helps, star, report, coffee }: Links) {
  return (
    <section class="rb-card">
      <Title icon={<HeartIcon />} text={title} />
      <p>
        {free} {helps}
      </p>
      {report && (
        <p>
          {report.question}{' '}
          <a href={report.href} target="_blank" rel="noreferrer noopener">
            {report.label}
          </a>
        </p>
      )}
      <div class="grownups-links">
        {star && <StarLink {...star} />}
        {coffee && <CoffeeLink {...coffee} />}
      </div>
    </section>
  )
}

const Title = (props: { icon: ComponentChildren; text: string }) => (
  <h2>
    {props.icon}
    {props.text}
  </h2>
)

const IN_USE: Record<string, MessageKey> = {
  withResponse: 'grownups.safe',
  withoutResponse: 'grownups.faster',
  legacy: 'grownups.older',
}

/** The two ways to send commands. Closed at first: hardly anyone needs it. */
function ConnectionTrouble() {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (open) box.current?.scrollIntoView?.({ block: 'nearest' })
  }, [open])
  // The simulated hub has none.
  const active = IN_USE[activeWriteMode.value]
  return (
    <div class="grownups-trouble" ref={box}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls="connection-trouble"
        onClick={() => setOpen(!open)}
      >
        {t('grownups.trouble')}
        <ArrowIcon dir={open ? 'up' : 'down'} />
      </button>
      {open && (
        <div id="connection-trouble">
          <p>{t('grownups.troubleText')}</p>
          <Choice
            label={t('grownups.writeMode')}
            options={[
              { value: 'withResponse', label: t('grownups.safe') },
              { value: 'withoutResponse', label: t('grownups.faster') },
            ]}
            value={preferredWriteMode.value}
            onPick={(m) => (preferredWriteMode.value = m)}
          />
          <p>
            {active && `${t('grownups.inUse', { mode: t(active) })} `}
            {t('grownups.nextTime')}
          </p>
        </div>
      )}
    </div>
  )
}
