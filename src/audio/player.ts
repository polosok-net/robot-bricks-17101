// Plays built-in and recorded sounds through the Web Audio API, with a program's sound effects
// (pitch and echo) when it has set any.
let ctx: AudioContext | null = null
const cache = new Map<string, Promise<AudioBuffer>>()
const playing = new Set<AudioBufferSourceNode>()
/** Counts calls of stopAll, so a sound that was still loading then stays silent. */
let stops = 0
/** Echo nodes still ringing out, cut by stopAll. */
const echoes = new Set<AudioNode>()

/** Pitch in semitones (+ up, - down) and echo 0..100, as the effect blocks set them. */
export interface Effects {
  pitch: number
  echo: number
}

/** Seconds between echoes, and the feedback at full echo (each echo this much quieter). */
const ECHO_DELAY_S = 0.22
const ECHO_MAX_FEEDBACK = 0.7

function context(): AudioContext {
  if (!ctx) {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    ctx = new Ctor()
  }
  return ctx
}

/** iOS only starts audio after a user gesture; call this from a tap handler. */
export async function unlockAudio() {
  const c = context()
  if (c.state === 'suspended') await c.resume()
}

async function decode(key: string, load: () => Promise<ArrayBuffer>): Promise<AudioBuffer> {
  let p = cache.get(key)
  if (!p) {
    p = load().then((data) => context().decodeAudioData(data))
    cache.set(key, p)
    p.catch(() => cache.delete(key))
  }
  return p
}

/** Plays a sound. Resolves when it has finished (or was stopped). */
export async function play(
  key: string,
  load: () => Promise<ArrayBuffer>,
  fx?: Effects,
): Promise<void> {
  const before = stops
  await unlockAudio()
  const buffer = await decode(key, load)
  if (before === stops) await start(buffer, fx)
}

/**
 * Plays samples made in code (see synth.ts), rendered once at the device's sample rate.
 * Resolves when the sound has finished, was stopped, or (if the browser never reports its end)
 * shortly after it should have ended.
 */
export async function playRendered(
  key: string,
  render: (sampleRate: number) => Float32Array,
  fx?: Effects,
): Promise<void> {
  const before = stops
  await unlockAudio()
  let p = cache.get(key)
  if (!p) {
    const c = context()
    const data = render(c.sampleRate)
    const buffer = c.createBuffer(1, data.length, c.sampleRate)
    buffer.getChannelData(0).set(data)
    p = Promise.resolve(buffer)
    cache.set(key, p)
  }
  const buffer = await p
  if (before === stops) await start(buffer, fx)
}

/** Grace after a sound's length before giving up on its end event. */
const END_GRACE_MS = 500

/** The playback rate for a pitch shift (it changes the speed too, like a tape). */
export const pitchRate = (semitones: number) =>
  Math.pow(2, Math.max(-24, Math.min(24, semitones)) / 12)

/** The echo's feedback gain for an echo level 0..100. */
export const echoFeedback = (level: number) =>
  (Math.max(0, Math.min(100, level)) / 100) * ECHO_MAX_FEEDBACK

function start(buffer: AudioBuffer, fx?: Effects): Promise<void> {
  const c = context()
  const source = c.createBufferSource()
  source.buffer = buffer
  const rate = fx ? pitchRate(fx.pitch) : 1
  source.playbackRate.value = rate
  source.connect(c.destination)
  const feedback = fx ? echoFeedback(fx.echo) : 0
  if (feedback > 0) {
    // The dry sound plus a delay line that feeds back into itself.
    const delay = c.createDelay(1)
    delay.delayTime.value = ECHO_DELAY_S
    const gain = c.createGain()
    gain.gain.value = feedback
    source.connect(delay)
    delay.connect(gain)
    gain.connect(delay)
    delay.connect(c.destination)
    echoes.add(delay)
    echoes.add(gain)
    // Rings out until the echoes are about 1 % as loud, then lets go of the nodes.
    const tail = (Math.log(0.01) / Math.log(feedback)) * ECHO_DELAY_S
    const ms = ((buffer.duration / rate + Math.min(6, tail)) * 1000) | 0
    setTimeout(() => {
      for (const n of [delay, gain]) {
        n.disconnect()
        echoes.delete(n)
      }
    }, ms)
  }
  playing.add(source)
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer)
      playing.delete(source)
      resolve()
    }
    const timer = setTimeout(done, (buffer.duration / rate) * 1000 + END_GRACE_MS)
    source.onended = done
    source.start()
  })
}

export const playUrl = (url: string) => play(url, () => fetch(url).then((r) => r.arrayBuffer()))

export const playBlob = (id: string, blob: Blob, fx?: Effects) =>
  play(`blob:${id}`, () => blob.arrayBuffer(), fx)

/** Tells later whether sounds were stopped since now. */
export function stopWatch(): () => boolean {
  const before = stops
  return () => before !== stops
}

export function stopAll() {
  stops++
  for (const s of playing) {
    try {
      s.stop()
    } catch {
      // already stopped
    }
  }
  playing.clear()
  for (const n of echoes) n.disconnect()
  echoes.clear()
}

export function forget(key: string) {
  cache.delete(key)
}
