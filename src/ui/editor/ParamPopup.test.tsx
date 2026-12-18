import { render } from 'preact'
import { useState } from 'preact/hooks'
import { act } from 'preact/test-utils'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { allBlockDefs } from '../../program/blocks'
import type { Params } from '../../program/types'
import { createBlock } from './model'
import { ParamPopup } from './ParamPopup'

let root: HTMLElement
const onChange = vi.fn<(p: Params) => void>()
const onClose = vi.fn()

function Host({ type, params }: { type: string; params: Params }) {
  const [p, setP] = useState(params)
  return (
    <ParamPopup
      block={{ ...createBlock(type), params: p }}
      anchor={null}
      bounds={{ w: 800, h: 600 }}
      sheet
      onChange={(next) => {
        onChange(next)
        setP({ ...p, ...next })
      }}
      onDelete={() => undefined}
      onClose={onClose}
    />
  )
}
const show = (type: string, params: Params) =>
  act(() => render(<Host key={type} type={type} params={params} />, root))
const named = (name: string) => root.querySelector<HTMLElement>(`[aria-label="${name}"]`)!
const tap = (name: string) => act(async () => named(name).click())
const slide = (v: number) =>
  act(async () => {
    const el = root.querySelector<HTMLInputElement>('input[type="range"]')!
    el.value = String(v)
    el.dispatchEvent(new InputEvent('input', { bubbles: true }))
  })
const last = () => onChange.mock.lastCall?.[0]

beforeEach(() => {
  vi.clearAllMocks()
  root = document.body.appendChild(document.createElement('div'))
})
afterEach(() => {
  act(() => render(null, root))
  root.remove()
})

test('opening and closing the settings of any block changes nothing in it', () => {
  for (const def of allBlockDefs()) {
    show(def.type, createBlock(def.type).params)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(onClose).toHaveBeenCalled()
    act(() => render(null, root))
  }
  expect(onChange).not.toHaveBeenCalled()
})

test.each([0, 37, -5, -100])('a saved speed of %i shows as it is, and stays', async (speed) => {
  await show('motorRun', { port: 'A', speed })
  expect(root.querySelector('.pop-value')!.textContent).toBe(String(Math.abs(speed)))
  expect(named('Backward').getAttribute('aria-checked')).toBe(String(speed < 0))
  expect(onChange).not.toHaveBeenCalled()
})

test('the way and the speed make the one signed number a program has', async () => {
  await show('motorRun', { port: 'A', speed: 37 })
  await tap('Backward')
  expect(last()).toEqual({ speed: -37 })
  await slide(80)
  expect(last()).toEqual({ speed: -80 })
  await slide(0)
  expect(Object.is(last()!.speed, 0)).toBe(true) // not a minus zero
  // The way is kept at 0.
  expect(named('Backward').getAttribute('aria-checked')).toBe('true')
  await slide(20)
  expect(last()).toEqual({ speed: -20 })
  await tap('Forward')
  expect(last()).toEqual({ speed: 20 })
})

test('steps stay between the ends', async () => {
  await show('repeat', { count: 1 })
  await tap('Less')
  expect(last()).toEqual({ count: 1 })
  await tap('More')
  await tap('More')
  expect(last()).toEqual({ count: 3 })
})

test('the focus starts on what is set now, never on Remove', async () => {
  await show('onTilt', { direction: 'left' })
  expect(document.activeElement).toBe(named('Tilt left'))
  await show('onTap', {})
  expect(document.activeElement).toBe(named('Done'))
})
