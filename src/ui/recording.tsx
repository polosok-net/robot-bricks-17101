// Recording from the microphone, for the Sounds screen and the block editor.
import { signal } from '@preact/signals'
import { useEffect, useRef, useState } from 'preact/hooks'
import {
  MAX_RECORDING_MS,
  MicDeniedError,
  startRecording,
  type ActiveRecording,
} from '../audio/recorder'
import { listRecordings, type Recording } from '../audio/store'
import { t } from '../i18n'

/** The recordings as the blocks show them. Read again with `loadRecordings`. */
export const recordings = signal<readonly Recording[]>([])

export const loadRecordings = () =>
  listRecordings()
    .then((r) => void (recordings.value = r))
    .catch(() => undefined) // No storage here: there are no recordings to show.

/** How loud it is and how long is left. */
export function RecordMeter({ recording }: { recording: ActiveRecording }) {
  const [now, setNow] = useState({ level: 0, left: MAX_RECORDING_MS })
  useEffect(() => {
    const started = performance.now()
    let frame = 0
    const loop = () => {
      const left = Math.max(0, MAX_RECORDING_MS - (performance.now() - started))
      setNow({ level: recording.level(), left })
      frame = requestAnimationFrame(loop)
    }
    loop()
    return () => cancelAnimationFrame(frame)
  }, [recording])
  return (
    <div class="rec-meter">
      <strong>{t('sounds.recording', { s: Math.ceil(now.left / 1000) })}</strong>
      <div aria-hidden="true">
        <div style={{ transform: `scaleX(${now.level})` }} />
      </div>
    </div>
  )
}

/** A take is going on: a sound played now would be in it. */
export const listening = signal(false)

/**
 * The microphone: `record` starts a take, or ends the one that is going on. Leaving the screen
 * drops it, also when the browser is still asking for the microphone.
 */
export function useRecorder(props: {
  onTake: (take: Awaited<ActiveRecording['result']>) => Promise<void>
  onProblem: (text: string) => void
}) {
  const [active, setActive] = useState<ActiveRecording | null>(null)
  const busy = useRef(false)
  const live = useRef<ActiveRecording | null>(null)
  const gone = useRef(false)
  useEffect(() => {
    gone.current = false
    return () => {
      gone.current = true
      live.current?.stop()
    }
  }, [])

  const start = async () => {
    busy.current = true
    try {
      const rec = await startRecording()
      if (gone.current) return rec.stop()
      live.current = rec
      listening.value = true
      setActive(rec)
      const take = await rec.result
      if (!gone.current && take.blob.size > 0) await props.onTake(take)
    } catch (err) {
      if (!gone.current)
        props.onProblem(
          t(err instanceof MicDeniedError ? 'sounds.micDenied' : 'param.recordFailed'),
        )
    } finally {
      busy.current = false
      listening.value = false
      live.current = null
      setActive(null)
    }
  }

  return {
    active,
    record: () => {
      if (live.current) live.current.stop()
      else if (!busy.current) void start()
    },
  }
}
