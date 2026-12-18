// Used only while building (see vite.config.ts): the start page and the head of index.html as
// text, from the same words and drawings as the app. So search engines, link previews and
// browsers without JavaScript can read the page, and it can never drift from src/i18n/en.ts.
import { JSDOM } from 'jsdom'
import { render } from 'preact'
import { t, tStart } from '../../i18n'
import { SITE_URL } from '../../site'
import type { Links } from '../links'
import { firstPaint } from './firstPaint'
import { StartPage } from './StartPage'

export const SHARE_PICTURE = `${SITE_URL}/share.png`

const escape = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** What goes in the place of `<!--start-page-->`. */
export function startPageHtml(links: Links | null = null): string {
  const { document } = new JSDOM().window
  const before = Object.getOwnPropertyDescriptor(globalThis, 'document')
  Object.defineProperty(globalThis, 'document', { value: document, configurable: true })
  try {
    render(<StartPage links={links} />, document.body)
    return document.body.innerHTML
  } finally {
    if (before) Object.defineProperty(globalThis, 'document', before)
    else Reflect.deleteProperty(globalThis, 'document')
  }
}

/** What goes in the place of `<!--start-head-->`. */
export function headHtml(links: Links | null = null): string {
  const title = tStart('title')
  const description = tStart(links?.star ? 'descriptionOpen' : 'description')
  const url = `${SITE_URL}/`
  const meta = (kind: 'name' | 'property', key: string, value: string) =>
    `<meta ${kind}="${key}" content="${escape(value)}" />`
  // Only facts: no ratings, reviews or numbers of users.
  const data = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: t('appName'),
    url,
    description,
    image: SHARE_PICTURE,
    applicationCategory: 'EducationalApplication',
    browserRequirements: 'Needs JavaScript and Web Bluetooth: Chrome, Edge or Bluefy',
    operatingSystem: 'macOS, Windows, Android, iPadOS, iOS',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
  }
  return [
    `<title>${escape(title)}</title>`,
    meta('name', 'description', description),
    `<link rel="canonical" href="${url}" />`,
    meta('property', 'og:type', 'website'),
    meta('property', 'og:site_name', t('appName')),
    meta('property', 'og:title', title),
    meta('property', 'og:description', description),
    meta('property', 'og:url', url),
    meta('property', 'og:image', SHARE_PICTURE),
    meta('property', 'og:image:width', '1200'),
    meta('property', 'og:image:height', '630'),
    meta('property', 'og:image:alt', tStart('shareAlt')),
    meta('name', 'twitter:card', 'summary_large_image'),
    `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`,
    `<script>(${firstPaint.toString()})()</script>`,
  ].join('\n    ')
}

export const fillIndexHtml = (html: string, links: Links | null = null) =>
  html
    .replace('<!--start-head-->', () => headHtml(links))
    .replace('<!--start-page-->', () => startPageHtml(links))
