import { afterEach, beforeEach, expect, it, vi } from 'vitest'

let started = 0
beforeEach(() => {
  started = 0
  vi.resetModules()
  vi.stubGlobal(
    'AudioContext',
    class {
      state = 'running'
      destination = {}
      sampleRate = 8000
      decodeAudioData = () => Promise.resolve({ duration: 0.01 })
      createBufferSource = () => ({
        playbackRate: { value: 1 },
        connect() {},
        stop() {},
        start: () => void started++,
      })
    },
  )
})
afterEach(() => vi.unstubAllGlobals())

it('a sound still loading at Stop does not play afterwards, and a later one does', async () => {
  const { play, stopAll } = await import('./player')
  let loaded: (data: ArrayBuffer) => void = () => {}
  const first = play('a', () => new Promise((done) => (loaded = done)))
  await new Promise((r) => setTimeout(r, 5))
  stopAll()
  loaded(new ArrayBuffer(1))
  await first
  expect(started).toBe(0)
  await play('a', () => Promise.reject(new Error('it is stored already')))
  expect(started).toBe(1)
})

it('a recording still being read at Stop does not play afterwards', async () => {
  let found: (r: unknown) => void = () => {}
  vi.doMock('./store', () => ({ getRecording: () => new Promise((done) => (found = done)) }))
  try {
    const { playSoundById } = await import('./playSound')
    const { stopAll } = await import('./player')
    const blob = { arrayBuffer: () => Promise.resolve(new ArrayBuffer(1)) }
    const first = playSoundById('rec-1')
    stopAll()
    found({ id: 'rec-1', blob })
    await first
    expect(started).toBe(0)
    const second = playSoundById('rec-1')
    found({ id: 'rec-1', blob })
    await Promise.race([second, new Promise((r) => setTimeout(r, 20))])
    expect(started).toBe(1)
  } finally {
    vi.doUnmock('./store')
  }
})
