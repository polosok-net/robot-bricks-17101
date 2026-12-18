// The page for someone who has just found Robot Bricks: what it is, and whether it works with
// their set and device. It is turned into plain HTML while building (see build.tsx), so it has no
// state and no handlers. `data-go` buttons are handled in ./page.ts.
import type { ComponentChildren } from 'preact'
import { listOf, t, tStart, type StartKey } from '../../i18n'
import { MODEL_PACKS, modelsThatAre } from '../../journey/packs'
import type { Readiness } from '../../journey/types'
import { CodeIcon, DeviceIcon, EyeIcon, PlayIcon, StarIcon } from '../icons'
import type { PictureBackground } from '../kit/Card'
import { CoffeeLink, StarLink } from '../kit/LinkButtons'
import { BookPicture, HubPicture, ModelPicture } from '../kit/pictures'
import { ReadyTag, TestingMark } from '../kit/ReadyTag'
import { Logo } from '../kit/ScreenHeader'
import type { Links } from '../links'

const STEPS = [
  { title: 'build', text: 'buildText', tone: 'st-next', picture: <BookPicture page={178} /> },
  {
    title: 'code',
    text: 'codeText',
    tone: 'bg-green',
    picture: <Strip blocks={['play', 'belt']} />,
  },
  { title: 'play', text: 'playText', tone: 'bg-blue', picture: <HubPicture blinking /> },
] as const satisfies readonly {
  title: StartKey
  text: StartKey
  tone: string
  picture: ComponentChildren
}[]

const DEVICES = [
  { icon: 'tablet', name: 'apple', use: 'appleUse', text: 'appleText' },
  { icon: 'phone', name: 'android', use: 'androidUse', text: 'androidText' },
  { icon: 'laptop', name: 'computer', use: 'computerUse', text: 'computerText' },
] as const

const QUESTIONS = [
  ['madeQ', 'madeA'],
  ['legoAppQ', 'legoAppA'],
  ['changeQ', 'changeA'],
  ['collectQ', 'collectA'],
  ['offlineQ', 'offlineA'],
] as const

const BACKGROUNDS: Record<string, PictureBackground | 'cream'> = {
  factory: 'cream',
  cat: 'pink',
  guitar: 'green',
  rover: 'lilac',
  robot: 'blue',
}

/** A sentence about the models that are ready or being tested, for none, one or more of them. */
function about(is: Readiness, none: StartKey | null, one: StartKey, many: StartKey): string {
  const names = modelsThatAre(is).map((p) => t(p.nameKey))
  const key = names.length > 1 ? many : names.length ? one : none
  return key ? tStart(key, { names: listOf(names) }) : ''
}

/** `links`: the code and the coffee, as far as src/site.ts turns them on. */
export function StartPage({ links }: { links: Links | null }) {
  const star = links?.star
  const coffee = links?.coffee
  // Nothing about testing is left once every model is ready.
  const testing = about('testing', null, 'testingOne', 'testingMany')
  return (
    <div class="st-page">
      <header class="st-top">
        <Logo />
        {star && (
          <a class="st-link" href={star.href} aria-label={tStart('codeLink') + star.full}>
            <CodeIcon />
            <span class="st-wide">{tStart('codeLink')}</span>
            <span class="st-narrow">{tStart('codeShort')}</span>
            {star.stars && (
              <span class="st-stars">
                <StarIcon />
                {star.stars}
              </span>
            )}
          </a>
        )}
      </header>

      <main>
        <section class="st-hero">
          {testing && (
            <p class="st-early">
              <TestingMark />
              <span>
                {about('ready', 'earlyNone', 'earlyOne', 'earlyMany')} {testing}
              </span>
            </p>
          )}
          <h1>{tStart('heading')}</h1>
          <p class="st-lead">{tStart('lead')}</p>
          <div class="rb-card st-scene">
            <div class="rb-picture bg-blue">
              <ModelPicture id="factory" />
            </div>
            <div class="st-canvas">
              <Strip blocks={['play', 'belt', 'sound', 'loop']} count={2} />
            </div>
          </div>
          <div class="st-actions">
            <button type="button" class="rb-btn is-go is-l" data-go="start">
              <PlayIcon />
              <span>{tStart('start')}</span>
            </button>
            <a class="rb-btn is-plain is-l st-try" href="/?try">
              <EyeIcon />
              <span>{tStart('try')}</span>
            </a>
            <noscript>
              <p class="st-noscript">{tStart('noScript')}</p>
            </noscript>
          </div>
        </section>

        <section>
          <h2>{tStart('how')}</h2>
          <ol class="st-steps">
            {STEPS.map((s, i) => (
              <li key={s.title} class="rb-card">
                <div class={`rb-picture ${s.tone}`}>{s.picture}</div>
                <h3>
                  <span class="rb-number" aria-hidden="true">
                    {i + 1}
                  </span>
                  {tStart(s.title)}
                </h3>
                <p>{tStart(s.text)}</p>
              </li>
            ))}
          </ol>
        </section>

        <section>
          <h2>{tStart('models')}</h2>
          <ul class="st-models">
            {MODEL_PACKS.map((p) => (
              <li key={p.id} class="rb-card">
                <div class={`rb-picture bg-${BACKGROUNDS[p.id]}`}>
                  <ModelPicture id={p.id} />
                </div>
                <span class="st-model-name">
                  {t(p.nameKey)}
                  {testing && <ReadyTag is={p.readiness} />}
                </span>
              </li>
            ))}
          </ul>
          {testing && (
            <div class="st-testing">
              <TestingMark />
              <p>
                <strong>{testing}</strong> {about('testing', null, 'askOne', 'askMany')}{' '}
                {about('ready', null, 'readyOne', 'readyMany')}
              </p>
            </div>
          )}
          <p>{tStart('modelNames')}</p>
        </section>

        <section class="rb-card st-devices">
          <h2>{tStart('devices')}</h2>
          <ul>
            {DEVICES.map((d) => (
              <li key={d.name}>
                <DeviceIcon kind={d.icon} />
                <div>
                  <h3>{tStart(d.name)}</h3>
                  <p>
                    <strong>{tStart(d.use)}</strong>
                    <br />
                    {tStart(d.text)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
          <p>{tStart('notThese')}</p>
        </section>

        <section>
          <h2>{tStart('know')}</h2>
          <div class="st-questions">
            {QUESTIONS.map(([q, a]) => (
              <div key={q}>
                <h3>{tStart(q)}</h3>
                <p>{tStart(a)}</p>
              </div>
            ))}
          </div>
        </section>

        {links && (
          <section class="st-code">
            <div>
              <h2>{star ? tStart('openTitle') : links.title}</h2>
              {star && <p>{tStart('openText')}</p>}
              <p>
                {star ? <strong>{tStart('openLike')}</strong> : links.free} {links.helps}
              </p>
              {star && <p class="st-address">{star.href.replace('https://', '')}</p>}
            </div>
            <div class="st-code-links">
              {star && <StarLink {...star} />}
              {coffee && <CoffeeLink {...coffee} />}
              {star && (
                <a class="rb-btn is-plain" href={star.href}>
                  <CodeIcon />
                  <span>{tStart('openLink')}</span>
                </a>
              )}
            </div>
          </section>
        )}
      </main>

      <footer class="st-foot">
        <nav aria-label={tStart('foot')}>
          <button type="button" class="rb-btn is-quiet" data-go="privacy">
            {tStart('privacy')}
          </button>
          <button type="button" class="rb-btn is-quiet" data-go="grownups">
            {t('place.grownups')}
          </button>
          {coffee && (
            <a class="rb-btn is-quiet" href={coffee.href} target="_blank" rel="noreferrer noopener">
              {coffee.label}
            </a>
          )}
        </nav>
        <p>
          {t('disclaimer')}
          <br />
          {tStart('notOfficial')}
        </p>
      </footer>
    </div>
  )
}

/* --- a strip of blocks, drawn like those of the editor -------------------------------------- */

const PILL =
  'M40 0H90Q104 0 104 14V28L112 33Q113.6 40 112 47L104 52V66Q104 80 90 80H40A40 40 0 0 1 40 0Z'
const TILE =
  'M14 0H66Q80 0 80 14V28L88 33Q89.6 40 88 47L80 52V66Q80 80 66 80H14Q0 80 0 66V52L8 47Q9.6 40 8 33L0 28V14Q0 0 14 0Z'

const BLOCKS = {
  play: { cat: 'trigger', glyph: <path d="M8 5l11 7-11 7V5z" fill="currentColor" /> },
  belt: {
    cat: 'model',
    glyph: (
      <>
        <rect x="2.5" y="10" width="19" height="8.5" rx="4.25" />
        <circle cx="6.75" cy="14.25" r="1.5" fill="currentColor" />
        <circle cx="17.25" cy="14.25" r="1.5" fill="currentColor" />
        <path d="M7 5.5h9.5M14 3l2.5 2.5L14 8" />
      </>
    ),
  },
  sound: {
    cat: 'sound',
    glyph: <path d="M4 10v4h4l5 4V6L8 10H4zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />,
  },
  loop: {
    cat: 'control',
    glyph: <path d="M5 11V9a3 3 0 0 1 3-3h10M15 3l3 3-3 3M19 13v2a3 3 0 0 1-3 3H6M9 21l-3-3 3-3" />,
  },
} as const

/** `count`: the number under the belt block. */
function Strip({ blocks, count }: { blocks: readonly (keyof typeof BLOCKS)[]; count?: number }) {
  const width = 104 + 80 * (blocks.length - 1) + 10
  return (
    <svg
      class="st-strip"
      viewBox={`0 0 ${width} ${count ? 114 : 84}`}
      style={{ '--w': width }}
      aria-hidden="true"
    >
      {blocks
        .map((id, i) => ({ ...BLOCKS[id], id, x: i ? 24 + 80 * i : 0, first: i === 0 }))
        .map(({ id, cat, glyph, x, first }) => (
          <g key={id} class={`cat-${cat}`} transform={`translate(${x} 0)`}>
            <path class="blk-depth" d={first ? PILL : TILE} transform="translate(0 4)" />
            <path class="st-fill" d={first ? PILL : TILE} />
            {cat === 'model' && (
              <rect class="blk-model-frame" x="6" y="6" width="68" height="68" rx="9" />
            )}
            <g class="st-glyph" transform={`translate(${first ? 30 : 18} 18) scale(1.833)`}>
              {glyph}
            </g>
            {cat === 'model' && count && (
              <g class="st-count">
                <rect x="25" y="88" width="30" height="26" rx="13" />
                <text x="40" y="107" text-anchor="middle">
                  {count}
                </text>
              </g>
            )}
          </g>
        ))}
    </svg>
  )
}
