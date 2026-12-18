// Records short sounds from the microphone with MediaRecorder.
export const MAX_RECORDING_MS = 10_000

const MIME_CANDIDATES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4',
  'audio/aac',
  'audio/ogg',
]

export function recordingSupported() {
  return typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia
}

export function pickMime(): string {
  for (const m of MIME_CANDIDATES) {
    if (MediaRecorder.isTypeSupported?.(m)) return m
  }
  return ''
}

export interface ActiveRecording {
  /** Stops early. The result promise then resolves. */
  stop(): void
  /** 0..1 input level, for a meter. */
  level(): number
  result: Promise<{ blob: Blob; mime: string; durationMs: number }>
}

export class MicDeniedError extends Error {}

export async function startRecording(): Promise<ActiveRecording> {
  let stream: MediaStream
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  } catch (err) {
    const name = (err as { name?: string }).name
    if (name === 'NotAllowedError' || name === 'SecurityError') throw new MicDeniedError()
    throw err
  }

  try {
    return record(stream)
  } catch (err) {
    stream.getTracks().forEach((tr) => tr.stop())
    throw err
  }
}

function record(stream: MediaStream): ActiveRecording {
  const mime = pickMime()
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined)
  const chunks: Blob[] = []
  const started = performance.now()

  // Level meter.
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
  const ctx = new Ctor()
  const analyser = ctx.createAnalyser()
  analyser.fftSize = 512
  ctx.createMediaStreamSource(stream).connect(analyser)
  const samples = new Uint8Array(analyser.fftSize)

  const result = new Promise<{ blob: Blob; mime: string; durationMs: number }>(
    (resolve, reject) => {
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data)
      rec.onerror = (e) =>
        reject((e as unknown as { error?: Error }).error ?? new Error('Recording failed'))
      rec.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop())
        void ctx.close()
        const type = rec.mimeType || mime || 'audio/webm'
        resolve({
          blob: new Blob(chunks, { type }),
          mime: type,
          durationMs: Math.round(performance.now() - started),
        })
      }
    },
  )

  const timer = setTimeout(() => stop(), MAX_RECORDING_MS)
  const stop = () => {
    clearTimeout(timer)
    if (rec.state !== 'inactive') rec.stop()
  }
  try {
    rec.start()
  } catch (err) {
    clearTimeout(timer)
    void ctx.close()
    throw err
  }

  return {
    stop,
    result,
    level() {
      analyser.getByteTimeDomainData(samples)
      let peak = 0
      for (const s of samples) peak = Math.max(peak, Math.abs(s - 128))
      return Math.min(1, peak / 100)
    },
  }
}
