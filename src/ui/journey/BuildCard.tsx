// The build card: which pages of the building book to follow, as pictures, and which cable goes
// where. The pages come from the model's data.
import type { ComponentChildren } from 'preact'
import { t } from '../../i18n'
import { BOOK_COUNT, BOOKS_URL } from '../../journey/books'
import { markBuilt, updateProgress } from '../../journey/progress'
import type { BuildRange, Milestone, ModelPack, PortLetter } from '../../journey/types'
import { BlockGlyph } from '../editor/blockIcons'
import { CheckIcon, EyeIcon, GetIcon, PlugIcon, SpinIcon } from '../icons'
import {
  BookPicture,
  Button,
  ButtonLink,
  ModelPicture,
  ScreenHeader,
  SpeakButton,
  TabletPicture,
} from '../kit'
import { COMPACT_QUERY, useMedia } from '../media'
import { goHome, route } from './nav'
import './build.css'

const glyph = (iconId: string) => () => <BlockGlyph iconId={iconId} size={36} />
const Plug = () => <PlugIcon />
const Wheel = () => <SpinIcon dir="right" />

/** What is on each cable. C is the sensor in every model. */
const ON_CABLE: Record<string, Partial<Record<PortLetter, () => ComponentChildren>>> = {
  gettingStarted: { A: Wheel, B: Wheel, D: glyph('starter-propeller') },
  factory: { A: glyph('factory-spin'), B: glyph('factory-belt'), D: glyph('factory-grip-down') },
  cat: { A: glyph('cat-tail-wag'), B: glyph('cat-stand'), D: glyph('cat-look-ahead') },
  guitar: { A: Plug, B: Plug, D: glyph('gtr-strum-bar') },
  rover: { A: Wheel, B: Wheel, D: glyph('rover-lift-up') },
  robot: { A: Wheel, B: Wheel, D: glyph('robot-head-straight') },
}

/** The text the speaker button reads. */
export function buildSpeech(b: BuildRange, manual: string): string {
  return [
    t('build.sayOpen', { manual, page: firstPage(b) }),
    b.before && t('build.sayBefore', { what: t(b.before.textKey), to: b.before.pdfPages[1] }),
    t('build.sayTo', { page: b.pdfPages[1] }),
    b.noteKey && t(b.noteKey),
    t('build.sayStop', { page: b.checkpointPages[0] }),
  ]
    .filter(Boolean)
    .join(' ')
}

const firstPage = (b: BuildRange) => (b.before ?? b).pdfPages[0]

export function BuildCard({ pack, m, home }: { pack: ModelPack; m: Milestone; home: ModelPack }) {
  const compact = useMedia(COMPACT_QUERY)
  const b = m.build
  const back = () => goHome(home.id)
  const done = () => {
    updateProgress(pack.id, (p) => markBuilt(p, m.id))
    route.value = { at: 'activity', model: pack.id, milestone: m.id, home: home.id }
  }
  if (!b) {
    queueMicrotask(done)
    return null
  }
  // First steps is in every model's book: name the book of the model being built.
  const { manual } = home
  const book = (
    <ButtonLink
      label={t('build.get', { n: home.book, all: BOOK_COUNT })}
      href={BOOKS_URL}
      icon={<GetIcon />}
    />
  )
  let n = 1
  return (
    <>
      <ScreenHeader title={t('build.title', { name: t(m.titleKey) })} onBack={back}>
        {compact && book}
        <SpeakButton text={buildSpeech(b, manual)} iconOnPhone />
      </ScreenHeader>
      <div class={`jr-build ${b.before ? 'has-before' : ''}`}>
        <section class="rb-card jr-build-book" data-step="open">
          <h2>
            <span class="rb-number">{n++}</span>
            {t('build.open')}
          </h2>
          <span class="jr-build-manual">{t('build.manual', { manual })}</span>
          <span class="rb-picture">
            <BookPicture page={firstPage(b)} />
          </span>
          {!compact && book}
        </section>
        {b.before && (
          <Step
            id="before"
            n={n++}
            background="lilac"
            picture={<ModelPicture id={pack === home ? 'gettingStarted' : 'robot'} />}
            caption={t(b.before.textKey)}
            sub={t(
              b.before.pdfPages[0] === b.before.pdfPages[1] ? 'build.beforeOne' : 'build.before',
              {
                from: b.before.pdfPages[0],
                to: b.before.pdfPages[1],
              },
            )}
          />
        )}
        <Step
          id="build"
          n={n++}
          background="blue"
          picture={<ModelPicture id={pack.id} />}
          caption={t('build.to', { page: b.pdfPages[1] })}
          sub={t('build.steps', { from: b.steps[0], to: b.steps[1] })}
        />
        <Step
          id="stop"
          n={n}
          background="green"
          picture={<TabletPicture />}
          caption={t('build.stop', { page: b.checkpointPages[0] })}
        />
        {b.noteKey && <p class="jr-build-note">{t(b.noteKey)}</p>}
        <Cables pack={pack} added={b.newPorts} />
        <div class="jr-build-actions">
          <Button label={t('build.back')} size="l" onClick={back} />
          <Button
            label={t('build.done')}
            icon={<CheckIcon />}
            tone="go"
            size="l"
            class="jr-built-it"
            onClick={done}
          />
        </div>
      </div>
    </>
  )
}

function Step(props: {
  id: string
  n: number
  background: string
  picture: ComponentChildren
  caption: string
  sub?: string
}) {
  return (
    <div class={`rb-card rb-picture-card jr-build-step is-${props.id}`} data-step={props.id}>
      <span class={`rb-picture bg-${props.background}`}>{props.picture}</span>
      <span class="rb-caption">
        <span class="rb-number">{props.n}</span>
        <span>
          {props.caption}
          {props.sub && <small>{props.sub}</small>}
        </span>
      </span>
    </div>
  )
}

function Cables({ pack, added = [] }: { pack: ModelPack; added?: readonly PortLetter[] }) {
  return (
    <ul class="rb-card jr-cables" aria-label={t('journey.ports')}>
      {(Object.keys(pack.portMap) as PortLetter[]).map((port) => {
        const what = t(pack.portMap[port]!)
        const isNew = added.includes(port)
        const Icon = ON_CABLE[pack.id]?.[port] ?? (() => <EyeIcon />)
        return (
          <li
            key={port}
            class={isNew ? 'is-new' : ''}
            data-port={port}
            aria-label={t(isNew ? 'build.portNew' : 'build.port', { port, what })}
          >
            <span class="jr-cable" aria-hidden="true">
              <b>{port}</b>
              <span class="jr-cable-end">
                <Icon />
                {isNew && <em>{t('build.new')}</em>}
              </span>
            </span>
            <small aria-hidden="true">{what}</small>
          </li>
        )
      })}
    </ul>
  )
}
