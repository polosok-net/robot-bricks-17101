import { afterEach, describe, expect, it, vi } from 'vitest'
import { problemOf } from '../state'
import { copyText } from './copy'

describe('what went wrong with connecting', () => {
  it('a closed list is not a failure; everything else is', () => {
    const named = (name: string, message = '') => Object.assign(new Error(message), { name })
    expect(problemOf(named('NotFoundError', 'User cancelled the chooser.'))).toBe('none')
    expect(problemOf(new Error('User canceled'))).toBe('none')
    expect(problemOf(named('NotFoundError', 'Bluetooth adapter not available.'))).toBe('failed')
    expect(problemOf(named('SecurityError'))).toBe('failed')
    expect(problemOf(undefined)).toBe('failed')
  })
})

describe('copying the address', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    document.body.innerHTML = ''
  })
  const address = () => {
    document.body.innerHTML = '<span id="a">https://example.test</span>'
    return document.getElementById('a')!
  }
  const clipboard = (writeText: () => Promise<void>) =>
    vi.stubGlobal('navigator', { clipboard: { writeText } })

  it('uses the clipboard', async () => {
    const write = vi.fn(() => Promise.resolve())
    clipboard(write)
    expect(await copyText('x', null)).toBe(true)
    expect(write).toHaveBeenCalledWith('x')
  })

  it('leaves the address selected when the clipboard refuses and the old way fails too', async () => {
    clipboard(() => Promise.reject(new Error('no')))
    document.execCommand = () => false
    expect(await copyText('https://example.test', address())).toBe(false)
    expect(getSelection()?.toString()).toBe('https://example.test')
    document.execCommand = () => true
    expect(await copyText('https://example.test', address())).toBe(true)
  })

  it('says no, and does not throw, where there is nothing to copy with', async () => {
    vi.stubGlobal('navigator', {})
    document.execCommand = () => {
      throw new Error('gone')
    }
    expect(await copyText('x', address())).toBe(false)
    expect(await copyText('x', null)).toBe(false)
  })
})
