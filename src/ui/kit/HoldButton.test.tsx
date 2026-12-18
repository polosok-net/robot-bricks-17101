import { render } from 'preact'
import { act } from 'preact/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HoldButton } from './HoldButton'

let root: HTMLElement
const onStart = vi.fn()
const onStop = vi.fn()
const button = () => root.querySelector('button')!

const pointer = (el: EventTarget, type: string, id = 1) =>
  act(() => {
    el.dispatchEvent(
      Object.assign(new Event(type, { bubbles: true, cancelable: true }), {
        pointerId: id,
        button: 0,
      }),
    )
  })
const key = (type: string, name = ' ', repeat = false) =>
  act(() => {
    button().dispatchEvent(new KeyboardEvent(type, { key: name, repeat, bubbles: true }))
  })
const calls = () => [onStart.mock.calls.length, onStop.mock.calls.length]

let hidden = false
beforeEach(() => {
  document.body.innerHTML = '<div id="root"></div>'
  root = document.getElementById('root')!
  onStart.mockReset()
  onStop.mockReset()
  hidden = false
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() =>
    hidden ? 'hidden' : 'visible',
  )
  act(() =>
    render(
      <HoldButton label="Go" onStart={onStart} onStop={onStop}>
        go
      </HoldButton>,
      root,
    ),
  )
})
afterEach(() => {
  act(() => render(null, root))
  vi.restoreAllMocks()
})

describe('HoldButton', () => {
  it('runs while held, also when the finger drifts off the button', () => {
    pointer(button(), 'pointerdown')
    expect(calls()).toEqual([1, 0])
    pointer(button(), 'pointermove')
    pointer(button(), 'pointerleave')
    pointer(document.body, 'pointermove')
    expect(calls()).toEqual([1, 0])
    // Lifted somewhere else on the screen.
    pointer(document.body, 'pointerup')
    expect(calls()).toEqual([1, 1])
  })

  const ends: [string, () => void][] = [
    ['the finger lifts', () => pointer(button(), 'pointerup')],
    ['the system takes the touch away', () => pointer(button(), 'pointercancel')],
    ['the window loses the focus', () => act(() => void window.dispatchEvent(new Event('blur')))],
    ['the button loses the focus', () => act(() => void button().dispatchEvent(new Event('blur')))],
    ['the page goes away', () => act(() => void window.dispatchEvent(new Event('pagehide')))],
    [
      'the page is hidden',
      () =>
        act(() => {
          hidden = true
          document.dispatchEvent(new Event('visibilitychange'))
        }),
    ],
    ['the button goes away', () => act(() => render(null, root))],
  ]
  for (const [name, end] of ends)
    it(`stops exactly once when ${name}`, () => {
      pointer(button(), 'pointerdown')
      end()
      expect(calls()).toEqual([1, 1])
      pointer(window, 'pointerup')
      pointer(window, 'pointercancel')
      act(() => void window.dispatchEvent(new Event('blur')))
      expect(calls()).toEqual([1, 1])
    })

  it('works with a key: starts once while it repeats, stops on release or lost focus', () => {
    key('keydown')
    key('keydown', ' ', true)
    key('keyup')
    expect(calls()).toEqual([1, 1])
    key('keydown', 'Enter')
    act(() => void button().dispatchEvent(new Event('blur')))
    expect(calls()).toEqual([2, 2])
    key('keyup', 'Enter')
    expect(calls()).toEqual([2, 2])
  })

  it('a second finger neither starts it again nor stops it', () => {
    pointer(button(), 'pointerdown', 1)
    pointer(button(), 'pointerdown', 2)
    pointer(window, 'pointerup', 2)
    expect(calls()).toEqual([1, 0])
    pointer(window, 'pointerup', 1)
    expect(calls()).toEqual([1, 1])
  })

  it('stops the motor it started, whatever it would stop by then', () => {
    pointer(button(), 'pointerdown')
    const other = vi.fn()
    act(() =>
      render(
        <HoldButton label="Go" onStart={onStart} onStop={other}>
          go
        </HoldButton>,
        root,
      ),
    )
    pointer(window, 'pointerup')
    expect(calls()).toEqual([1, 1])
    expect(other).not.toHaveBeenCalled()
  })
})
