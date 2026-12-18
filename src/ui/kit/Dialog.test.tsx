import { render } from 'preact'
import { act } from 'preact/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { askConfirm, askText, Dialog, DialogHost, dismissDialog } from './Dialog'

let root: HTMLElement
let opener: HTMLButtonElement

const key = (k: string, shiftKey = false) => {
  const e = new KeyboardEvent('keydown', { key: k, shiftKey, bubbles: true, cancelable: true })
  act(() => void document.activeElement!.dispatchEvent(e))
  return e
}
const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]')
const button = (name: string) =>
  [...document.querySelectorAll('button')].find((b) => b.textContent === name)!
const focused = () => document.activeElement

beforeEach(() => {
  document.body.innerHTML = '<button id="opener">open</button><div id="root"></div>'
  root = document.getElementById('root')!
  opener = document.getElementById('opener') as HTMLButtonElement
  opener.focus()
})
afterEach(() => {
  act(() => {
    dismissDialog()
    render(null, root)
  })
})

describe('Dialog focus', () => {
  const show = (onClose = () => undefined as void) =>
    act(() =>
      render(
        <Dialog title="Title" onClose={onClose}>
          <button disabled>never</button>
          <button>one</button>
          <button>two</button>
          <button disabled>also never</button>
        </Dialog>,
        root,
      ),
    )

  it('takes the focus when it opens and is named by its title', () => {
    show()
    expect(focused()).toBe(button('one'))
    const d = dialog()!
    expect(d.getAttribute('aria-modal')).toBe('true')
    expect(document.getElementById(d.getAttribute('aria-labelledby')!)!.textContent).toBe('Title')
  })

  it('keeps Tab and Shift+Tab inside, skipping disabled buttons', () => {
    show()
    button('two').focus()
    expect(key('Tab').defaultPrevented).toBe(true)
    expect(focused()).toBe(button('one'))
    expect(key('Tab', true).defaultPrevented).toBe(true)
    expect(focused()).toBe(button('two'))
    // In between, the browser moves the focus by itself.
    button('one').focus()
    expect(key('Tab').defaultPrevented).toBe(false)
  })

  it('brings the focus back in when it got outside', () => {
    show()
    opener.focus()
    key('Tab')
    expect(focused()).toBe(button('one'))
    opener.focus()
    key('Tab', true)
    expect(focused()).toBe(button('two'))
  })

  it('closes on Escape, without closing what is below it', () => {
    const below = vi.fn()
    document.addEventListener('keydown', below)
    const close = vi.fn()
    show(close)
    key('Escape')
    expect(close).toHaveBeenCalledOnce()
    expect(below).not.toHaveBeenCalled()
    document.removeEventListener('keydown', below)
  })

  it('gives the focus back when it goes, if the opener is still there', () => {
    show()
    act(() => render(null, root))
    expect(focused()).toBe(opener)

    show()
    opener.remove()
    act(() => render(null, root))
    expect(focused()).toBe(document.body)
  })
})

describe('questions', () => {
  beforeEach(() => act(() => render(<DialogHost />, root)))
  const ask = <T,>(f: () => Promise<T>) => {
    let p!: Promise<T>
    act(() => {
      p = f()
    })
    return p
  }
  const press = (name: string) => act(() => button(name).click())

  it('answers yes, no and Escape', async () => {
    let p = ask(() => askConfirm({ title: 'Sure?', yes: 'Delete', danger: true }))
    // A stray Enter must not delete anything.
    expect(focused()).toBe(button('Cancel'))
    press('Delete')
    expect(await p).toBe(true)
    expect(dialog()).toBeNull()
    expect(focused()).toBe(opener)

    p = ask(() => askConfirm({ title: 'Sure?', yes: 'Delete' }))
    press('Cancel')
    expect(await p).toBe(false)

    p = ask(() => askConfirm({ title: 'Sure?', yes: 'Delete' }))
    key('Escape')
    expect(await p).toBe(false)
  })

  it('asks for a name: starts in the field, trims, and needs some text', async () => {
    const p = ask(() => askText({ title: 'Name', value: 'Old' }))
    const input = document.querySelector('input')!
    expect(focused()).toBe(input)
    expect(input.value).toBe('Old')
    const type = (v: string) =>
      act(() => {
        input.value = v
        input.dispatchEvent(new Event('input', { bubbles: true }))
      })
    type('   ')
    expect(button('Save').disabled).toBe(true)
    type('  New name ')
    press('Save')
    expect(await p).toBe('New name')

    const q = ask(() => askText({ title: 'Name', value: 'Old' }))
    press('Cancel')
    expect(await q).toBeNull()
  })

  it('a second question cancels the first', async () => {
    const a = ask(() => askConfirm({ title: 'A', yes: 'Yes' }))
    const b = ask(() => askConfirm({ title: 'B', yes: 'Yes' }))
    expect(await a).toBe(false)
    press('Yes')
    expect(await b).toBe(true)
  })
})
