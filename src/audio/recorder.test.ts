import { afterEach, expect, it, vi } from 'vitest'
import { startRecording } from './recorder'

afterEach(() => vi.unstubAllGlobals())

it.each(['making the recorder', 'starting it'])(
  'closes the microphone when %s fails',
  async (step) => {
    const closed: string[] = []
    const track = { stop: () => void closed.push('track') }
    vi.stubGlobal('navigator', {
      mediaDevices: { getUserMedia: () => Promise.resolve({ getTracks: () => [track] }) },
    })
    vi.stubGlobal(
      'AudioContext',
      class {
        createAnalyser = () => ({ fftSize: 0 })
        createMediaStreamSource = () => ({ connect() {} })
        close = () => Promise.resolve(void closed.push('context'))
      },
    )
    vi.stubGlobal(
      'MediaRecorder',
      class {
        state = 'inactive'
        constructor() {
          if (step === 'making the recorder') throw new Error('broken')
        }
        start() {
          throw new Error('broken')
        }
      },
    )
    await expect(startRecording()).rejects.toThrow('broken')
    expect(closed).toContain('track')
    if (step === 'starting it') expect(closed).toContain('context')
  },
)
