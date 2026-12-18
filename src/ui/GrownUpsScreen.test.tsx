import { render } from 'preact'
import { act } from 'preact/test-utils'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { MODEL_PACKS } from '../journey/packs'
import { CODE_IS_PUBLIC, CODE_URL, COFFEE_URL } from '../site'
import { activeWriteMode, preferredWriteMode } from '../state'
import { GrownUpsScreen } from './GrownUpsScreen'
import { makeLinks, type Links } from './links'

let root: HTMLElement
const text = () => root.textContent!.replace(/\s+/g, ' ')
const trouble = () => root.querySelector<HTMLButtonElement>('[aria-expanded]')!

beforeEach(() => {
  document.body.innerHTML = '<div id="root"></div>'
  root = document.getElementById('root')!
  activeWriteMode.value = ''
  preferredWriteMode.value = 'withResponse'
  act(() => render(<GrownUpsScreen links={null} />, root))
})
afterEach(() => {
  act(() => render(null, root))
  for (const p of MODEL_PACKS) p.readiness = p.id === 'factory' ? 'ready' : 'testing'
})
const show = (links: Links | null = null) => {
  act(() => render(null, root))
  act(() => render(<GrownUpsScreen links={links} />, root))
}

describe('For grown-ups', () => {
  // Everything the old About page said.
  for (const fact of [
    'free hobby project',
    'not an official LEGO® product',
    'set 17101',
    'controls and codes the Move Hub from the web browser',
    'directly over Bluetooth',
    'No account is needed',
    'fine in Chrome and Edge: once the page has loaded, Robot Bricks works offline there',
    'LEGO’s own apps',
    'collects nothing: no accounts, cookies or analytics',
    'Recordings stay on this device',
    'server logs, such as IP addresses',
    'original or openly licensed (CC0)',
    `version ${__APP_VERSION__}`,
  ])
    it(`says: ${fact}`, () => expect(text()).toContain(fact))

  it('links to Kenney, the licences and LEGO’s page in a new tab', () => {
    const links = [...root.querySelectorAll('a')].map((a) => [a.href, a.target, a.rel])
    expect(links).toEqual([
      ['https://kenney.nl/', '_blank', 'noreferrer noopener'],
      [`${location.origin}/licences.txt`, '_blank', 'noreferrer noopener'],
      [
        'https://www.lego.com/en-us/service/building-instructions/17101',
        '_blank',
        'noreferrer noopener',
      ],
    ])
  })

  it('gives each model the number of its book', () => {
    const books = [...root.querySelectorAll('.grownups-books li')].map((li) => li.textContent)
    expect(books).toEqual([
      'Factory1 of 5',
      'Cat2 of 5',
      'Guitar3 of 5',
      'Rover4 of 5',
      'Robot5 of 5',
    ])
    expect(text()).toContain('125 to 190 MB each')
    expect(text()).toContain('Wi-Fi')
  })

  it('keeps the two ways of sending commands behind “Connection trouble?”', () => {
    expect(trouble().getAttribute('aria-expanded')).toBe('false')
    expect(text()).not.toContain('Faster')
    act(() => trouble().click())
    expect(text()).toContain(
      'Hub not responding well? Try the other way of sending commands, then connect again. If it doesn’t help, switch back to Safe.',
    )
    expect(text()).toContain('from the next connection')
    const pressed = () => root.querySelector('[aria-pressed="true"]')!.textContent
    expect(pressed()).toBe('Safe')
    const faster = [...root.querySelectorAll('button')].find((b) => b.textContent === 'Faster')!
    act(() => faster.click())
    expect(preferredWriteMode.value).toBe('withoutResponse')
    expect(pressed()).toBe('Faster')
    act(() => void (activeWriteMode.value = 'withResponse'))
    expect(text()).toContain('In use now: Safe.')
  })
})

describe('Which models are ready', () => {
  const rows = () => [...root.querySelectorAll('.grownups-ready li')].map((li) => li.textContent)

  it('lists them, and says what testing means', () => {
    expect(rows()).toEqual(['FactoryReady', 'Cat, Guitar, Rover and RobotTesting'])
    expect(text()).toContain('Models in testing (alpha) may have bugs')
    expect(text()).toContain('at your own risk')
  })

  it('follows the models, and is gone once all are ready', () => {
    for (const p of MODEL_PACKS) p.readiness = 'testing'
    show()
    expect(rows()).toEqual(['Factory, Cat, Guitar, Rover and RobotTesting'])
    for (const p of MODEL_PACKS) p.readiness = 'ready'
    show()
    expect(text()).not.toMatch(/testing|which models are ready|alpha/i)
  })
})

describe('Like Robot Bricks?', () => {
  const code = 'https://github.com/someone/something'
  const coffee = 'https://example.com/coffee'
  const links = () =>
    [...root.querySelectorAll<HTMLAnchorElement>('.grownups > :last-child a')].map((a) => [
      a.getAttribute('aria-label') ?? a.textContent,
      a.href,
      a.target,
      a.rel,
    ])
  const NEW = ['_blank', 'noreferrer noopener']

  it('shows only what site.ts turns on', () => {
    expect(__LINKS__?.star?.href ?? null).toBe(CODE_IS_PUBLIC ? CODE_URL : null)
    expect(__LINKS__?.coffee?.href ?? null).toBe(COFFEE_URL)
    if (!CODE_IS_PUBLIC) expect(text()).not.toMatch(/github|like robot bricks/i)
    if (!COFFEE_URL) expect(text()).not.toMatch(/coffee/i)
  })

  it('has the star, the number and the way to report a bug', () => {
    show(makeLinks({ code, coffee: null, stars: 1 }))
    expect(text()).toContain('Like Robot Bricks?')
    expect(text()).not.toMatch(/coffee/i)
    expect(links()).toEqual([
      ['Report it on GitHub', `${code}/issues`, ...NEW],
      ['Star on GitHub, 1 star so far', code, ...NEW],
    ])
  })

  it('has the coffee alone', () => {
    show(makeLinks({ code: null, coffee }))
    expect(text()).toContain('It’s free and made in spare time. A coffee helps keep it going.')
    expect(text()).not.toMatch(/github/i)
    expect(links()).toEqual([['Buy me a coffee', coffee, ...NEW]])
  })

  it('has both', () => {
    show(makeLinks({ code, coffee, stars: null }))
    expect(text()).toContain('and a coffee helps keep it going.')
    expect(links().map(([name]) => name)).toEqual([
      'Report it on GitHub',
      'Star on GitHub',
      'Buy me a coffee',
    ])
    expect(root.querySelector('.rb-star-count')).toBeNull()
  })
})
