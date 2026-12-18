import { render } from 'preact'
import { act } from 'preact/test-utils'
import { beforeEach, describe, expect, it } from 'vitest'
import { t } from '../../i18n'
import { BOOKS_URL } from '../../journey/books'
import { MODEL_PACKS, STAGE_PACKS } from '../../journey/packs'
import { clearProgressCache, progressOf } from '../../journey/progress'
import type { Milestone, ModelPack } from '../../journey/types'
import { BuildCard, buildSpeech } from './BuildCard'
import { route } from './nav'

let root: HTMLElement
const step = (id: string) => root.querySelector<HTMLElement>(`[data-step="${id}"]`)
const button = (name: string) =>
  root.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!
const show = (pack: ModelPack, m: Milestone, home = pack) =>
  act(() => render(<BuildCard pack={pack} m={m} home={home} />, root))

beforeEach(() => {
  localStorage.clear()
  clearProgressCache()
  document.body.innerHTML = '<div id="root"></div>'
  root = document.getElementById('root')!
})

const cards = [
  // First steps is in every model's book.
  ...STAGE_PACKS.flatMap((pack) => MODEL_PACKS.map((home) => ({ pack, home }))),
  ...MODEL_PACKS.map((pack) => ({ pack, home: pack })),
].flatMap(({ pack, home }) =>
  pack.milestones
    .filter((m) => m.build)
    .map((m) => ({ pack, home, m, name: `${home.id} ${m.id}` })),
)

describe('the build card', () => {
  it('covers every stage that has something to build', () => expect(cards).toHaveLength(5 + 14))

  it.each(cards)('$name: its own pages, book and cables', ({ pack, home, m }) => {
    show(pack, m, home)
    const b = m.build!
    const numbers = [...root.querySelectorAll('.rb-number')].map((e) => e.textContent)
    expect(numbers).toEqual(b.before ? ['1', '2', '3', '4'] : ['1', '2', '3'])

    const first = b.before ? b.before.pdfPages[0] : b.pdfPages[0]
    expect(step('open')!.querySelector('text')!.textContent).toBe(String(first))
    expect(step('open')!.textContent).toContain(`"${home.manual}"© manual`)
    if (b.before) {
      expect(step('before')!.textContent).toContain(t(b.before.textKey))
      const [from, to] = b.before.pdfPages
      expect(step('before')!.textContent).toContain(
        from === to ? `Page ${from}` : `Pages ${from} to ${to}`,
      )
      // It ends where the model's own pages start.
      expect(to + 1).toBe(b.pdfPages[0])
    } else expect(step('before')).toBeNull()
    expect(step('build')!.textContent).toContain(`Build to ${b.pdfPages[1]}`)
    expect(step('build')!.textContent).toContain(`Steps ${b.steps[0]} to ${b.steps[1]}`)
    expect(step('stop')!.textContent).toContain(`Stop at page ${b.checkpointPages[0]}`)
    expect(b.checkpointPages[0]).toBe(b.pdfPages[1] + 1)
    if (b.noteKey) expect(root.textContent).toContain(t(b.noteKey))

    const link = root.querySelector('a')!
    expect([link.href, link.target]).toEqual([BOOKS_URL, '_blank'])
    expect(link.textContent).toBe(`Get the book: ${home.book} of 5`)

    const cables = [...root.querySelectorAll<HTMLElement>('[data-port]')]
    expect(cables.map((c) => c.dataset.port)).toEqual(['A', 'B', 'C', 'D'])
    const added = cables.filter((c) => c.className === 'is-new').map((c) => c.dataset.port)
    expect(added).toEqual([...(b.newPorts ?? [])])

    const said = buildSpeech(b, home.manual)
    for (const n of [first, b.pdfPages[1], b.checkpointPages[0]]) expect(said).toContain(`${n}`)
  })

  it('a cable is new only once in each model', () => {
    for (const pack of MODEL_PACKS) {
      const all = pack.milestones.flatMap((m) => m.build?.newPorts ?? [])
      expect(new Set(all).size).toBe(all.length)
    }
  })

  it('"I built it" goes on to the activity; "Not yet" goes back and marks nothing', () => {
    const pack = MODEL_PACKS[0]!
    const m = pack.milestones[0]!
    show(pack, m)
    act(() => button('Not yet').click())
    expect(route.value).toEqual({ at: 'path', model: 'factory' })
    expect(progressOf('factory').value.built).toEqual([])
    act(() => button('I built it').click())
    expect(route.value).toMatchObject({ at: 'activity', milestone: 'belt' })
    expect(progressOf('factory').value.built).toEqual(['belt'])
  })
})
