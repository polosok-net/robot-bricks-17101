// Plays any sound of the app by its id.
import { isMadeSound, renderMadeSound } from './instruments'
import { play, playBlob, playRendered, stopWatch, type Effects } from './player'
import { BUILT_IN_SOUNDS, soundUrl, type BuiltInSound } from './sounds'
import { getRecording } from './store'
import { isSynthSound, renderSynth } from './synth'

const isBuiltIn = (id: string): id is BuiltInSound =>
  (BUILT_IN_SOUNDS as readonly string[]).includes(id)

/**
 * Plays a built-in sound, a sound made in code or a recording by id, with the program's sound
 * effects if any. A missing one is silent.
 */
export async function playSoundById(id: string, fx?: Effects): Promise<void> {
  if (isBuiltIn(id)) {
    const url = soundUrl(id)
    return play(url, () => fetch(url).then((r) => r.arrayBuffer()), fx)
  }
  if (isSynthSound(id)) return playRendered(`synth:${id}`, (rate) => renderSynth(id, rate), fx)
  if (isMadeSound(id))
    return playRendered(
      `made:${id}`,
      (rate) => renderMadeSound(id, rate) ?? new Float32Array(1),
      fx,
    )
  const stopped = stopWatch()
  const r = await getRecording(id).catch(() => undefined)
  if (r && !stopped()) await playBlob(r.id, r.blob, fx)
}
