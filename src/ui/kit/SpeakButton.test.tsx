import { render } from 'preact'
import { act } from 'preact/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { speak } from '../../audio/speech'
import { SpeakButton } from './SpeakButton'

class FakeUtterance {
  pitch = 0
  rate = 0
  lang = ''
  onend: (() => void) | null = null
  onerror: (() => void) | null = null
  text: string
  constructor(text: string) {
    this.text = text
  }
}

let root: HTMLElement
let said: FakeUtterance[]
let cancel: ReturnType<typeof vi.fn>

const show = (text = 'Hello') => act(() => render(<SpeakButton text={text} />, root))
const button = () => root.querySelector('button')
const tap = () => act(() => button()!.click())
const last = () => said[said.length - 1]!

beforeEach(() => {
  document.body.innerHTML = '<div id="root"></div>'
  root = document.getElementById('root')!
  said = []
  cancel = vi.fn()
  vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance)
  vi.stubGlobal('speechSynthesis', { speak: (u: FakeUtterance) => said.push(u), cancel })
})
afterEach(() => {
  act(() => render(null, root))
  vi.unstubAllGlobals()
})

describe('SpeakButton', () => {
  it('is absent where the browser cannot speak', () => {
    vi.unstubAllGlobals() // jsdom has no speech
    expect('speechSynthesis' in window).toBe(false)
    show()
    expect(button()).toBeNull()
  })

  it('reads in a normal voice, while programs keep the robot voice', () => {
    show()
    tap()
    expect(last().text).toBe('Hello')
    expect(last().pitch).toBe(1)
    void speak('Beep')
    expect(last().pitch).toBe(1.6)
  })

  it('offers Stop while it reads, and goes back at the end', async () => {
    show()
    expect(button()!.textContent).toBe('Read to me')
    tap()
    expect(button()!.textContent).toBe('Stop reading')
    await act(async () => last().onend!())
    expect(button()!.textContent).toBe('Read to me')

    tap()
    cancel.mockClear()
    tap()
    expect(cancel).toHaveBeenCalledOnce()
    expect(button()!.textContent).toBe('Read to me')
  })

  it('stops when the screen goes, but leaves other speech alone', () => {
    show()
    act(() => render(null, root))
    expect(cancel).not.toHaveBeenCalled()
    show()
    tap()
    cancel.mockClear()
    act(() => render(null, root))
    expect(cancel).toHaveBeenCalledOnce()
  })
})
