import { signal } from '@preact/signals'
import { render } from 'preact'
import { act } from 'preact/test-utils'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { t } from '../../i18n'
import { MODEL_PACKS } from '../../journey/packs'
import { HelpPanel } from './HelpPanel'

const pack = MODEL_PACKS.find((p) => p.id === 'factory')!
const steps = pack.milestones.find((m) => m.id === 'belt')!.activity.tutorial
const moving = signal<ReadonlySet<string>>(new Set())
const on = { onConnect: vi.fn(), onNext: vi.fn(), onAgain: vi.fn(), onClose: vi.fn() }
let root: HTMLElement

const show = (index: number | null, noHub = false) =>
  act(() =>
    render(<HelpPanel {...{ pack, moving, steps, index, noHub, ...on }} goal="Do it." />, root),
  )
const button = (label: string) =>
  root.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)

beforeEach(() => {
  vi.clearAllMocks()
  root = document.body.appendChild(document.createElement('div'))
})
afterEach(() => {
  act(() => render(null, root))
  root.remove()
})

test('a tip to read has Next; a tip to do has none, as doing it moves on', async () => {
  const tap = steps.findIndex((s) => s.advanceWhen === 'tap')
  const other = steps.findIndex((s) => s.advanceWhen !== 'tap')
  await show(tap)
  button(t('tutorial.next'))!.click()
  expect(on.onNext).toHaveBeenCalledOnce()
  await show(other)
  expect(button(t('tutorial.next'))).toBeNull()
  expect(root.querySelectorAll('.jr-dots span')).toHaveLength(steps.length)
  expect(root.querySelectorAll('.jr-dots span.on')).toHaveLength(1)
})

test('after the last tip it is the child’s turn, and the tips can start again', async () => {
  await show(null)
  expect(root.querySelector('h2')!.textContent).toBe(t('tutorial.yourTurn'))
  expect(root.textContent).toContain('Do it.')
  button(t('activity.again'))!.click()
  expect(on.onAgain).toHaveBeenCalledOnce()
})

test('without a hub the connect step comes before the tip', async () => {
  await show(0, true)
  expect(root.querySelector('h2')!.textContent).toBe(t('tutorial.connect'))
  expect(button(t('tutorial.next'))).toBeNull()
  button(t('calibrate.goConnect'))!.click()
  expect(on.onConnect).toHaveBeenCalledOnce()
})

test('the X closes it, and the still model is there', async () => {
  await show(0)
  expect(root.querySelector('.jr-panel-model svg')).not.toBeNull()
  button(t('activity.closeHelp'))!.click()
  expect(on.onClose).toHaveBeenCalledOnce()
})
