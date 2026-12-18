// Speech from the browser's own speech synthesis (no audio files): the robot's voice in
// programs, and a plain voice that reads the screen's words. Where the browser cannot speak, the
// robot makes the built-in "robot" sound and the plain voice stays silent. Never rejects.
import { playUrl } from './player'
import { soundUrl } from './sounds'

export type Voice = 'robot' | 'plain'

/**
 * Robot: higher than a grown-up voice, a little slower. Plain: the device's normal voice, slow
 * enough for a child to follow. `maxMs`: speech that never reports its end is given up then.
 */
const VOICES: Record<Voice, { pitch: number; rate: number; maxMs: number }> = {
  robot: { pitch: 1.6, rate: 0.95, maxMs: 8000 },
  plain: { pitch: 1, rate: 0.9, maxMs: 60_000 },
}
/** The wait for a missing end: this, plus time per character. */
const BASE_MS = 1500
const MS_PER_CHAR = 90

const synth = (): SpeechSynthesis | null =>
  typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null

/** Can this browser read text aloud? */
export const canSpeak = (): boolean =>
  synth() !== null && typeof SpeechSynthesisUtterance !== 'undefined'

/** Speaks a line; resolves when it ends, fails or takes too long. */
export function speak(text: string, voice: Voice = 'robot'): Promise<void> {
  const s = synth()
  if (!s || !canSpeak())
    return voice === 'robot' ? playUrl(soundUrl('robot')).catch(() => undefined) : Promise.resolve()
  const { pitch, rate, maxMs } = VOICES[voice]
  return new Promise<void>((resolve) => {
    let timer: ReturnType<typeof setTimeout> | null = null
    const done = () => {
      if (timer) clearTimeout(timer)
      timer = null
      resolve()
    }
    try {
      const u = new SpeechSynthesisUtterance(text)
      // The lines are in the page's language; without this a device in another language
      // would read them with its own voice.
      u.lang = document.documentElement.lang || 'en'
      u.pitch = pitch
      u.rate = rate
      u.onend = done
      u.onerror = done
      timer = setTimeout(done, Math.min(maxMs, BASE_MS + text.length * MS_PER_CHAR))
      s.speak(u)
    } catch {
      done()
    }
  })
}

/** Stops any speech now. */
export function stopSpeech(): void {
  try {
    synth()?.cancel()
  } catch {
    // ignore
  }
}
