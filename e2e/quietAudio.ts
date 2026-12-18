// Audio that never reaches the device, for the tests. Even muted, each Chromium that plays, records
// or speaks makes macOS take dozens of power assertions. After hours of test runs macOS has refused
// new ones, and then the display did not wake. E2E_REAL_AUDIO=1 runs the tests with the real thing.

/**
 * Runs in the page before its own scripts, so it can use nothing from outside this function.
 * Sounds are still decoded for real, and they, speech and recordings still take their time.
 */
export function quietAudio() {
  const RATE = 48_000
  /** What the pretend microphone hears: a short beep each second. */
  const heard = () => (Date.now() % 1000 < 150 ? 0.5 : 0)

  const param = (value: number) => ({ value })
  const node = (more: object = {}) => ({ connect: (to: unknown) => to, disconnect() {}, ...more })

  function microphone() {
    const track = {
      kind: 'audio',
      readyState: 'live',
      stop() {
        track.readyState = 'ended'
      },
    }
    return { getTracks: () => [track], getAudioTracks: () => [track] }
  }

  class QuietAudioContext {
    state = 'running'
    sampleRate = RATE
    destination = node()
    /** Decodes and makes buffers without a device. */
    private offline = new OfflineAudioContext(1, 1, RATE)

    async resume() {
      this.state = 'running'
    }
    async close() {
      this.state = 'closed'
    }
    decodeAudioData(data: ArrayBuffer) {
      return this.offline.decodeAudioData(data)
    }
    createBuffer(channels: number, length: number, rate: number) {
      return this.offline.createBuffer(channels, length, rate)
    }
    createBufferSource() {
      let timer: ReturnType<typeof setTimeout> | undefined
      const source = node({
        buffer: null,
        playbackRate: param(1),
        onended: null,
        start() {
          const ms = ((source.buffer?.duration ?? 0) / source.playbackRate.value) * 1000
          timer = setTimeout(() => source.onended?.(), ms)
        },
        stop() {
          clearTimeout(timer)
          timer = setTimeout(() => source.onended?.(), 0)
        },
      }) as unknown as {
        buffer: AudioBuffer | null
        playbackRate: { value: number }
        onended: (() => void) | null
      }
      return source
    }
    createDelay() {
      return node({ delayTime: param(0) })
    }
    createGain() {
      return node({ gain: param(1) })
    }
    createOscillator() {
      return node({ frequency: param(440), start() {}, stop() {} })
    }
    createMediaStreamSource() {
      return node()
    }
    createMediaStreamDestination() {
      return node({ stream: microphone() })
    }
    createAnalyser() {
      return node({
        fftSize: 2048,
        getByteTimeDomainData: (to: Uint8Array) => to.fill(128 + 127 * heard()),
        getFloatTimeDomainData: (to: Float32Array) => to.fill(heard()),
      })
    }
  }

  /** Records silence as a WAV file, as long as the recording took. */
  class QuietMediaRecorder {
    static isTypeSupported = (mime: string) => mime === 'audio/wav'
    state = 'inactive'
    mimeType = 'audio/wav'
    ondataavailable: ((e: { data: Blob }) => void) | null = null
    onstop: (() => void) | null = null
    onerror: ((e: unknown) => void) | null = null
    private started = 0

    start() {
      this.state = 'recording'
      this.started = performance.now()
    }
    stop() {
      if (this.state === 'inactive') return
      this.state = 'inactive'
      const rate = 8000
      const n = Math.max(1, Math.round(((performance.now() - this.started) / 1000) * rate))
      const v = new DataView(new ArrayBuffer(44 + n))
      const text = (at: number, s: string) =>
        [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)))
      text(0, 'RIFF')
      v.setUint32(4, 36 + n, true)
      text(8, 'WAVEfmt ')
      v.setUint32(16, 16, true)
      v.setUint16(20, 1, true)
      v.setUint16(22, 1, true)
      v.setUint32(24, rate, true)
      v.setUint32(28, rate, true)
      v.setUint16(32, 1, true)
      v.setUint16(34, 8, true)
      text(36, 'data')
      v.setUint32(40, n, true)
      for (let i = 0; i < n; i++) v.setUint8(44 + i, 128)
      setTimeout(() => {
        this.ondataavailable?.({ data: new Blob([v.buffer], { type: this.mimeType }) })
        this.onstop?.()
      }, 0)
    }
  }

  let speaking: ReturnType<typeof setTimeout> | undefined
  const quietSpeech = {
    speak(u: SpeechSynthesisUtterance) {
      speaking = setTimeout(
        () => u.onend?.(new Event('end') as SpeechSynthesisEvent),
        (u.text.length * 60) / u.rate,
      )
    },
    cancel: () => clearTimeout(speaking),
    getVoices: () => [],
  }

  const put = (on: object, name: string, value: unknown) =>
    Object.defineProperty(on, name, { value, configurable: true, writable: true })
  put(window, 'AudioContext', QuietAudioContext)
  put(window, 'webkitAudioContext', QuietAudioContext)
  put(window, 'MediaRecorder', QuietMediaRecorder)
  put(window, 'speechSynthesis', quietSpeech)
  // Only a secure address has mediaDevices.
  if (navigator.mediaDevices) put(navigator.mediaDevices, 'getUserMedia', async () => microphone())
}
