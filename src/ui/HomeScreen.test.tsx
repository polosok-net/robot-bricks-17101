import { render } from 'preact'
import { act } from 'preact/test-utils'
import { afterEach, expect, it } from 'vitest'
import { MODEL_PACKS } from '../journey/packs'
import { HomeScreen } from './HomeScreen'

const before = MODEL_PACKS.map((p) => p.readiness)
let root: HTMLElement
const show = () => {
  root = document.body.appendChild(document.createElement('div'))
  act(() => render(<HomeScreen />, root))
  return root.textContent
}
afterEach(() => {
  act(() => render(null, root))
  root.remove()
  MODEL_PACKS.forEach((p, i) => (p.readiness = before[i]!))
})

it('marks the models that are being tested, and says what that means', () => {
  for (const p of MODEL_PACKS) p.readiness = p.id === 'factory' ? 'ready' : 'testing'
  expect(show()).toContain('Models marked Testing may have bugs')
  expect(root.querySelectorAll('.rb-tag')).toHaveLength(4)
})

it('says nothing about testing once every model is ready', () => {
  for (const p of MODEL_PACKS) p.readiness = 'ready'
  expect(show()).not.toMatch(/testing|bugs/i)
  expect(root.querySelector('.rb-tag')).toBeNull()
})
