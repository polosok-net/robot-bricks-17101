import { render } from 'preact'
import { act } from 'preact/test-utils'
import { beforeEach, describe, expect, it } from 'vitest'
import { MODEL_PACKS } from '../../journey/packs'
import {
  clearProgressCache,
  milestoneState,
  nextMilestone,
  packComplete,
  progressKey,
  progressOf,
} from '../../journey/progress'
import { nextStep } from '../../journey/current'
import type { ModelPack } from '../../journey/types'
import { DialogHost } from '../kit'
import { route } from './nav'
import { PathScreen } from './PathScreen'

let root: HTMLElement
const stops = () => [...root.querySelectorAll<HTMLElement>('[data-milestone]')]
const stop = (id: string) => root.querySelector<HTMLElement>(`[data-milestone="${id}"]`)!
const states = () => stops().map((e) => e.dataset.state)
const button = (name: string | RegExp) =>
  [...document.querySelectorAll('button')].find((b) =>
    b.getAttribute('aria-label')?.match(name),
  ) as HTMLButtonElement
const save = (id: string, p: object) => localStorage.setItem(progressKey(id), JSON.stringify(p))
const show = (pack: ModelPack) => {
  clearProgressCache()
  act(() =>
    render(
      <>
        <PathScreen key={pack.id} pack={pack} />
        <DialogHost />
      </>,
      root,
    ),
  )
}
const playable = (pack: ModelPack) => pack.milestones.filter((m) => !m.comingLater)
const SKIPPED = { built: [], done: [], skipped: true }

beforeEach(() => {
  localStorage.clear()
  clearProgressCache()
  document.body.innerHTML = '<div id="root"></div>'
  root = document.getElementById('root')!
  route.value = { at: 'chooser' }
})

describe('First steps', () => {
  it('comes first on every model, and names the model that follows', () => {
    for (const pack of MODEL_PACKS) {
      show(pack)
      expect(stops().map((e) => e.dataset.milestone)).toEqual(['drive', 'sensor', 'strips'])
      expect(states()).toEqual(['open', 'locked', 'locked'])
      expect(root.textContent).toContain(`Then build your ${pack.id}`)
    }
  })

  it('opens its first stage from Go, and comes back to this model', () => {
    show(MODEL_PACKS[1]!)
    act(() => button(/^Go$/).click())
    expect(route.value).toEqual({
      at: 'build',
      model: 'gettingStarted',
      milestone: 'drive',
      home: 'cat',
    })
  })

  it('"We did this already" asks first, then opens the model', async () => {
    show(MODEL_PACKS[0]!)
    await act(async () => button('We did this already').click())
    expect(progressOf('gettingStarted').value.skipped).toBeUndefined()
    await act(async () => button('Skip it').click())
    expect(progressOf('gettingStarted').value.skipped).toBe(true)
    await act(async () => undefined)
    expect(stop('belt').dataset.state).toBe('open')
  })

  it('can be opened again from the path later', () => {
    save('gettingStarted', SKIPPED)
    show(MODEL_PACKS[0]!)
    act(() => button('First steps').click())
    expect(states()).toEqual(['open', 'open', 'open'])
    act(() => button('Back').click())
    expect(stop('belt')).not.toBeNull()
  })
})

describe.each(MODEL_PACKS.map((p) => [p.id, p] as const))('the path of %s', (_, pack) => {
  beforeEach(() => save('gettingStarted', SKIPPED))

  it('shows the stages that can be played, one open and the rest locked', () => {
    show(pack)
    expect(stops().map((e) => e.dataset.milestone)).toEqual(playable(pack).map((m) => m.id))
    expect(states()).toEqual(playable(pack).map((_, i) => (i === 0 ? 'open' : 'locked')))
    expect(stops()[0]!.className).toContain('is-next')
    expect(stops()[1]!.getAttribute('aria-disabled')).toBe('true')
  })

  it('loads progress saved before "already built" existed', () => {
    const [first, second] = playable(pack)
    save(pack.id, { built: [first!.id], done: [first!.id] })
    show(pack)
    expect(stop(first!.id).dataset.state).toBe('done')
    expect(stop(second!.id).dataset.state).toBe('open')
    expect(progressOf(pack.id).value).toEqual({ built: [first!.id], done: [first!.id] })
  })

  it('"already built" opens every stage, marks none and keeps what comes later shut', () => {
    const first = playable(pack)[0]!
    save(pack.id, { built: [first.id], done: [first.id] })
    show(pack)
    act(() => button(/^My .* is already built$/).click())
    expect(states()).toEqual(playable(pack).map((_, i) => (i === 0 ? 'done' : 'open')))
    // Kept over a reload.
    show(pack)
    const p = progressOf(pack.id).value
    expect(p).toEqual({ built: [first.id], done: [first.id], allOpen: true })
    expect(packComplete(pack, p)).toBe(false)
    for (const m of pack.milestones.filter((m) => m.comingLater))
      expect(milestoneState(pack, p, m.id)).toBe('later')
    // Straight to the activity: there is nothing to build.
    const building = playable(pack).find((m) => m.build && m !== first)!
    act(() => stop(building.id).click())
    expect(route.value).toMatchObject({ at: 'activity', milestone: building.id })

    show(pack)
    act(() => button(/^My .* is already built$/).click())
    expect(progressOf(pack.id).value).toEqual({ built: [first.id], done: [first.id] })
  })

  it('opens without First steps once it is already built', () => {
    localStorage.removeItem(progressKey('gettingStarted'))
    save(pack.id, { built: [], done: [], allOpen: true })
    show(pack)
    expect(stops().length).toBe(playable(pack).length)
    expect(nextStep(pack)).toBe(nextMilestone(pack, progressOf(pack.id).value))
  })

  it('a tap on a locked stage points at the one to do first', () => {
    show(pack)
    const [first] = playable(pack)
    const last = stops().at(-1)!
    act(() => last.click())
    expect(route.value.at).toBe('chooser')
    expect(last.className).toContain('is-tapped')
    expect(stop(first!.id).className).toContain('is-first')
    expect(root.querySelector('[role=status]')!.textContent).toMatch(/^Finish “.*” first\.$/)
  })

  it('"Start again" asks first and forgets everything', async () => {
    save(pack.id, { built: ['x'], done: ['x'], allOpen: true })
    show(pack)
    await act(async () => button(/^Start again$/).click())
    expect(progressOf(pack.id).value.allOpen).toBe(true)
    const dialog = document.querySelector('[role=dialog]')!
    await act(async () =>
      [...dialog.querySelectorAll('button')].find((b) => b.textContent === 'Start again')!.click(),
    )
    expect(progressOf(pack.id).value).toEqual({ built: [], done: [] })
    expect(localStorage.getItem(progressKey(pack.id))).toBeNull()
  })
})
