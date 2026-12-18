// Microphone loudness for the "when it gets loud" blocks, 0 (quiet) to 10 (very loud).
// The sound is only measured here: nothing is recorded or sent.
import { signal } from '@preact/signals'

export const micLevel = signal(0)

/** Loudness (dB below full scale) that reads as 0 and as 10. // tune on a real device */
const QUIET_DB = -50
const LOUD_DB = -10
const POLL_MS = 50

/** The level 0..10 of one stretch of samples (-1..1). */
export function loudness(samples: ArrayLike<number>): number {
  let sum = 0
  for (let i = 0; i < samples.length; i++) sum += samples[i]! * samples[i]!
  const db = 20 * Math.log10(Math.sqrt(sum / Math.max(1, samples.length)) || 1e-9)
  return Math.round(Math.min(10, Math.max(0, ((db - QUIET_DB) / (LOUD_DB - QUIET_DB)) * 10)))
}

let close: (() => void) | null = null
/** Counts starts and stops, so a microphone that opens after Stop is closed at once. */
let session = 0

/** Opens the microphone. Rejects when there is none or the user says no. */
export async function startMic(): Promise<void> {
  stopMic()
  const mine = ++session
  const stream = await navigator.mediaDevices.getUserMedia({
    // Keep the app's own sounds out, and real loudness in.
    audio: { echoCancellation: true, autoGainControl: false, noiseSuppression: false },
  })
  if (mine !== session) return stream.getTracks().forEach((tr) => tr.stop())
  const ctx = new AudioContext()
  const analyser = ctx.createAnalyser()
  analyser.fftSize = 1024
  ctx.createMediaStreamSource(stream).connect(analyser)
  const samples = new Float32Array(analyser.fftSize)
  const timer = setInterval(() => {
    analyser.getFloatTimeDomainData(samples)
    micLevel.value = loudness(samples)
  }, POLL_MS)
  close = () => {
    clearInterval(timer)
    stream.getTracks().forEach((tr) => tr.stop())
    void ctx.close()
  }
  await ctx.resume()
}

export function stopMic(): void {
  session++
  close?.()
  close = null
  micLevel.value = 0
}
