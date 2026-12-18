import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enStart } from '../../i18n/en'
import { MODEL_PACKS } from '../../journey/packs'
import { CODE_URL, SITE_URL } from '../../site'
import { makeLinks } from '../links'
import { fillIndexHtml, headHtml, startPageHtml } from './build'
import { firstPaint } from './firstPaint'

const ABOUT_THE_CODE = [
  'descriptionOpen',
  'codeLink',
  'codeShort',
  'openTitle',
  'openText',
  'openLike',
  'openLink',
]
const IN_HEAD = ['title', 'description', 'shareAlt']
const LEAKS = /github|open.source|code is open|free and open/i
const COFFEE = /coffee/i

const code = CODE_URL
const coffee = 'https://example.com/coffee'

const read = (html: string) => new DOMParser().parseFromString(html, 'text/html')
/** The words of the page, those for browsers without JavaScript included. */
const words = (html: string) =>
  read(html.replace(/<\/?noscript>/g, '')).body.textContent + html.match(/aria-label="[^"]*"/g)
const texts = (html: string, selector: string) =>
  [...read(html).querySelectorAll(selector)].map((e) => e.textContent!.trim())

afterEach(() => {
  for (const p of MODEL_PACKS) p.readiness = p.id === 'factory' ? 'ready' : 'testing'
})
const nowReady = (...ids: string[]) => {
  for (const p of MODEL_PACKS) p.readiness = ids.includes(p.id) ? 'ready' : 'testing'
}

describe('the start page as text', () => {
  it('has every one of its words', () => {
    const text = words(startPageHtml())
    for (const [key, value] of Object.entries(enStart))
      if (![...ABOUT_THE_CODE, ...IN_HEAD].includes(key) && !/^(early|testing|ask|ready)/.test(key))
        expect(text, key).toContain(value)
  })

  it('says nothing about the code or a coffee until site.ts turns them on', () => {
    expect(startPageHtml() + headHtml()).not.toMatch(LEAKS)
    expect(startPageHtml() + headHtml()).not.toMatch(COFFEE)
    const html = startPageHtml(makeLinks({ code, coffee: null }))
    const open = read(html)
    expect(open.querySelectorAll(`a[href="${CODE_URL}"]`)).toHaveLength(3)
    expect(open.body.textContent).toContain(enStart.openTitle)
    expect(open.body.textContent).toContain('A star on GitHub helps other families')
    expect(html).not.toMatch(COFFEE)
    expect(headHtml(makeLinks({ code, coffee: null }))).toContain('open source')
  })

  it('offers a coffee without a word about the code', () => {
    const links = makeLinks({ code: null, coffee })
    const html = startPageHtml(links)
    expect(html + headHtml(links)).not.toMatch(LEAKS)
    expect(texts(html, `a[href="${coffee}"]`)).toEqual(['Buy me a coffee', 'Buy me a coffee'])
    expect(texts(html, '.st-code h2')).toEqual(['Like Robot Bricks?'])
    expect(words(html)).toContain('A coffee helps keep it going.')
  })

  it('has both, as plain links, with the number of stars only when it is known', () => {
    const html = startPageHtml(makeLinks({ code, coffee, stars: 1234 }))
    const page = read(html)
    expect(texts(html, '.rb-star-count, .st-stars')).toEqual(['1,234', '1,234'])
    expect(page.querySelector('.rb-star')!.getAttribute('aria-label')).toBe(
      'Star on GitHub, 1,234 stars so far',
    )
    for (const a of page.querySelectorAll(`a[href="${coffee}"], .rb-star`)) {
      expect(a.getAttribute('target')).toBe('_blank')
      expect(a.getAttribute('rel')).toBe('noreferrer noopener')
    }
    expect(page.querySelectorAll('script, iframe, img, link')).toHaveLength(0)
    for (const stars of [null, 0])
      expect(startPageHtml(makeLinks({ code, coffee, stars }))).not.toMatch(
        /rb-star-count|st-stars|so far/,
      )
  })

  it('says which models are ready and which are being tested', () => {
    const html = startPageHtml()
    expect(texts(html, '.st-early')).toEqual([
      'Early version: the Factory model is ready. Cat, Guitar, Rover and Robot are still being tested.',
    ])
    expect(texts(html, '.st-testing')).toEqual([
      'Cat, Guitar, Rover and Robot are still being tested. They may have bugs, so Robot Bricks asks a grown-up to say OK before a child opens one. Factory is ready to play.',
    ])
    expect(texts(html, '.st-models li')).toEqual([
      'FactoryReady',
      'CatTesting',
      'GuitarTesting',
      'RoverTesting',
      'RobotTesting',
    ])
  })

  it('keeps to the truth as the models become ready', () => {
    nowReady('factory', 'cat', 'guitar', 'rover')
    expect(texts(startPageHtml(), '.st-early, .st-testing')).toEqual([
      'Early version: the Factory, Cat, Guitar and Rover models are ready. Robot is still being tested.',
      'Robot is still being tested. It may have bugs, so Robot Bricks asks a grown-up to say OK before a child opens it. Factory, Cat, Guitar and Rover are ready to play.',
    ])
    nowReady()
    expect(texts(startPageHtml(), '.st-early')[0]).toMatch(/^Early version\. Factory, Cat,/)
    expect(words(startPageHtml())).not.toMatch(/is ready|are ready/)
    nowReady('factory', 'cat', 'guitar', 'rover', 'robot')
    expect(startPageHtml()).not.toMatch(/st-early|st-testing|rb-tag|early version|still being/i)
  })

  it('names LEGO’s models once, as their books do', () => {
    const squash = (s: string) => s.replace(/\s/g, '')
    for (const p of MODEL_PACKS) expect(squash(enStart.modelNames)).toContain(squash(p.manual))
    const others = Object.entries(enStart).filter(([key]) => key !== 'modelNames')
    for (const [key, value] of others)
      expect(value, key).not.toMatch(/AutoBuilder|Frankie|Guitar ?4000|M\.T\.R|Vernie/)
  })

  it('has one main heading, and headings in order', () => {
    const levels = [
      ...read(startPageHtml(makeLinks({ code, coffee }))).querySelectorAll('h1,h2,h3'),
    ].map((h) => Number(h.tagName[1]))
    expect(levels.filter((n) => n === 1)).toHaveLength(1)
    expect(levels[0]).toBe(1)
    levels.forEach((n, i) => expect(n - (levels[i - 1] ?? 0)).toBeLessThanOrEqual(1))
  })

  it('has a head for search engines with the public address only', () => {
    const head = read(fillIndexHtml('<head><!--start-head--></head>')).head
    const meta = (name: string) =>
      head.querySelector(`meta[name="${name}"], meta[property="${name}"]`)?.getAttribute('content')
    expect(head.querySelector('title')?.textContent).toBe(enStart.title)
    expect(meta('description')).toBe(enStart.description)
    expect(meta('description')!.length).toBeLessThanOrEqual(160)
    expect(head.querySelector('link[rel=canonical]')?.getAttribute('href')).toBe(`${SITE_URL}/`)
    expect(meta('og:image')).toBe(`${SITE_URL}/share.png`)
    const data = JSON.parse(
      head.querySelector('script[type="application/ld+json"]')!.textContent!,
    ) as Record<string, unknown>
    expect(data.name).toBe('Robot Bricks')
    for (const key of ['aggregateRating', 'review', 'author']) expect(data).not.toHaveProperty(key)
  })
})

describe('what shows first', () => {
  const root = document.documentElement
  const at = (address: string, stored: Record<string, string> = {}, state: unknown = null) => {
    localStorage.clear()
    for (const [k, v] of Object.entries(stored)) localStorage.setItem(k, v)
    history.replaceState(state, '', address)
    delete root.dataset.page
    firstPaint()
    return root.dataset.page ?? 'start'
  }
  let installed = false
  beforeEach(() => {
    installed = false
    vi.stubGlobal('matchMedia', () => ({ matches: installed }))
  })
  afterEach(() => vi.unstubAllGlobals())

  it('is the start page at / for everybody, and the app at /app', () => {
    expect(at('/')).toBe('start')
    expect(localStorage.getItem('motorblock.start')).toBe('pending')
    expect(at('/', { 'motorblock.start': 'done', 'motorblock.place': 'home' })).toBe('start')
    expect(at('/', { 'motorblock.start': 'done' }, { page: 'app' })).toBe('start')
    expect(at('/?about', { 'motorblock.start': 'done' })).toBe('start')
    expect(at('/app')).toBe('app')
    expect(at('/app/', { 'motorblock.start': 'done' })).toBe('app')
  })

  it.each(['motorblock.place', 'motorblock.writeMode', 'motorblock.journey.cat'])(
    'remembers somebody who used the app before: %s',
    (key) => {
      at('/', { [key]: 'x' })
      expect(localStorage.getItem('motorblock.start')).toBe('done')
    },
  )

  it('opens the app from / with the simulated hub and when installed', () => {
    expect(at('/?sim=autoconnect')).toBe('app')
    expect(at('/?try')).toBe('try')
    expect(at('/?sim=autoconnect', {}, { page: 'start' })).toBe('start')
    installed = true
    expect(at('/')).toBe('app')
    expect(at('/', {}, { page: 'start' })).toBe('start')
  })

  it('is the start page when storage is blocked', () => {
    vi.stubGlobal('localStorage', {
      getItem() {
        throw new Error('blocked')
      },
    })
    history.replaceState(null, '', '/')
    delete root.dataset.page
    firstPaint()
    expect(root.dataset.page).toBeUndefined()
  })
})
