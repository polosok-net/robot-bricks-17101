import { render } from 'preact'
import { act } from 'preact/test-utils'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { getPack } from '../journey/packs'
import { toCheck } from './gate'
import { GrownUpCheck } from './GrownUpCheck'
import { route } from './journey/nav'
import { go, place } from './nav'
import { page } from './start/page'

let root: HTMLElement
const field = () => root.querySelector<HTMLInputElement>('input[type="text"]')!
const question = () => root.querySelector('label[for]')!.textContent!
const numbers = () => question().match(/\d+/g)!.map(Number) as [number, number]
const button = (name: string) =>
  [...root.querySelectorAll('button')].find((b) => b.textContent === name)!
const answer = (v: string) => {
  act(() => {
    field().value = v
    field().dispatchEvent(new Event('input', { bubbles: true }))
  })
  act(() => button('Open Cat').click())
}
const right = () => {
  const [a, b] = numbers()
  answer(String(a * b))
}

beforeEach(() => {
  localStorage.clear()
  document.body.innerHTML = '<button data-model="cat">Cat</button><div id="root"></div>'
  root = document.getElementById('root')!
  page.value = 'app'
  route.value = { at: 'path', model: 'cat' }
  go('code')
  document.querySelector('button')!.focus()
  act(() => render(<GrownUpCheck pack={getPack('cat')!} />, root))
})
afterEach(() => {
  act(() => render(null, root))
  go('home')
})

describe('the grown-up check', () => {
  it('says what testing means and asks for a number', () => {
    const dialog = root.querySelector('[role="dialog"]')!
    expect(dialog.textContent).toContain('Cat is still being tested')
    expect(dialog.textContent).toContain('Ask a grown-up to help.')
    expect(dialog.textContent).toContain('early testing (alpha)')
    expect(dialog.textContent).toContain('at your own risk')
    expect(field().inputMode).toBe('numeric')
    expect(root.querySelector<HTMLInputElement>('[type="checkbox"]')!.checked).toBe(false)
    // Not where a child would set off the keyboard.
    expect(document.activeElement).toBe(button('Go back'))
  })

  it('a wrong answer brings another sum, as often as it takes', () => {
    let said = ''
    for (let i = 0; i < 12; i++) {
      const [a, b] = numbers()
      answer(String(a * b + 1))
      // New words every time, or a screen reader stays silent.
      const status = root.querySelector('[role="status"]')!.textContent!
      expect(status).toBe(`Not quite. Here is a new one to try. ${question()}`)
      expect(status).not.toBe(said)
      said = status
      expect(numbers()[0] * numbers()[1]).not.toBe(a * b)
      expect(field().value).toBe('')
      expect(document.activeElement).toBe(field())
      expect(toCheck.value?.id).toBe('cat')
    }
    right()
    expect(toCheck.value).toBeNull()
    expect(localStorage.getItem('motorblock.testingOk.cat')).toBeNull()
  })

  it('an empty answer is not a wrong one', () => {
    const before = question()
    answer('  ')
    expect(question()).toBe(before)
    expect(root.querySelector('[role="status"]')!.textContent).toBe('')
    expect(toCheck.value?.id).toBe('cat')
  })

  it('remembers only when asked to', () => {
    act(() => root.querySelector<HTMLInputElement>('[type="checkbox"]')!.click())
    expect(localStorage.getItem('motorblock.testingOk.cat')).toBeNull()
    right()
    expect(localStorage.getItem('motorblock.testingOk.cat')).toBe('yes')
  })

  it.each(['Go back', 'Escape'])('%s leads to Home', (way) => {
    act(() => {
      if (way === 'Escape')
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      else button(way).click()
    })
    expect(place.value).toBe('home')
    expect(route.value).toEqual({ at: 'chooser' })
    expect(toCheck.value).toBeNull()
  })
})
