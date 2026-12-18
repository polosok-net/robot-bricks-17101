// What the runtime needs from the browser: sounds, speech, the microphone level and "page hidden".
import { micLevel, startMic, stopMic } from '../../audio/micLevel'
import { playSoundById } from '../../audio/playSound'
import { stopAll } from '../../audio/player'
import { speak, stopSpeech } from '../../audio/speech'
import type { RuntimeEnv } from '../../program/runtime'

export function createEditorEnv(): RuntimeEnv {
  return {
    playSound: (id, fx) => playSoundById(id, fx).catch(() => undefined),
    stopSounds: () => {
      stopAll()
      stopSpeech()
    },
    speak: (text) => speak(text),
    micLevel,
    startMic,
    stopMic,
    onHidden(cb) {
      const f = () => {
        if (document.visibilityState === 'hidden') cb()
      }
      document.addEventListener('visibilitychange', f)
      return () => document.removeEventListener('visibilitychange', f)
    },
  }
}
