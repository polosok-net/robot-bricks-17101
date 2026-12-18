// The settings of the sound blocks: pictures to tap, and the child's own recordings as stamps.
// Tapping one picks it and plays it.
import { useState } from 'preact/hooks'
import { stopAll } from '../../audio/player'
import { playSoundById } from '../../audio/playSound'
import { recordingSupported } from '../../audio/recorder'
import { speak, stopSpeech } from '../../audio/speech'
import { addRecording } from '../../audio/store'
import { t, type MessageKey } from '../../i18n'
import type { ParamDef } from '../../program/blocks'
import { MicIcon, SoundIcon, StopIcon } from '../icons'
import { listening, loadRecordings, RecordMeter, recordings, useRecorder } from '../recording'
import { soundDrawing, SoundPicture, SOUNDS } from '../soundIcons'
import { recordingName, StampPicture } from '../stamps'

interface Props {
  value: string
  onSet(v: string): void
}

/** Plays a sound or a recording instead of what plays now. Not while the microphone listens. */
export function hear(id: string) {
  if (listening.peek()) return
  stopAll()
  void playSoundById(id).catch(() => undefined)
}

const soundName = (id: string) => t(`sound.${id}` as MessageKey)

/** What a sound block plays now, for the title of its pop-up. Null when that is gone or empty. */
export const pickedName = (id: string): string | null =>
  soundDrawing(id) ? soundName(id) : (recordings.value.find((r) => r.id === id)?.name ?? null)

/** `options`: a model block's own short list instead of every sound, with their names. */
export function SoundGrid({ value, onSet, options }: Props & { options?: readonly string[] }) {
  return (
    <div
      class={`pop-sounds ${options ? 'with-names' : ''}`}
      role="radiogroup"
      aria-label={t('param.sound')}
    >
      {(options ?? SOUNDS.map((s) => s.id)).map((id) => {
        const drawing = soundDrawing(id)
        return (
          <button
            key={id}
            type="button"
            role="radio"
            class="pop-chip pop-sound"
            aria-checked={value === id}
            aria-label={soundName(id)}
            title={soundName(id)}
            onClick={() => {
              onSet(id)
              hear(id)
            }}
          >
            {drawing ? <SoundPicture sound={{ drawing }} /> : <SoundIcon />}
            {options && <span>{soundName(id)}</span>}
          </button>
        )
      })}
    </div>
  )
}

/** The recordings, and the microphone to make another. A new one is picked at once. */
export function Takes({ value, onSet, own }: Props & { own?: boolean }) {
  const [problem, setProblem] = useState<string | null>(null)
  const { active, record } = useRecorder({
    onTake: async (take) => {
      const { id } = await addRecording(take, recordingName)
      await loadRecordings()
      onSet(id)
    },
    onProblem: setProblem,
  })
  const all = recordings.value
  const gone = !!value && !soundDrawing(value) && !all.some((r) => r.id === value)
  return (
    <div class={`pop-takes ${own ? 'is-own' : ''}`}>
      {active ? (
        <RecordMeter recording={active} />
      ) : (
        <div class="pop-stamps" role="radiogroup" aria-label={t('param.recordings')}>
          {all.map((r) => (
            <button
              key={r.id}
              type="button"
              role="radio"
              class="pop-chip pop-stamp"
              aria-checked={value === r.id}
              aria-label={r.name}
              title={r.name}
              onClick={() => {
                onSet(r.id)
                hear(r.id)
              }}
            >
              <StampPicture stamp={r.stamp} />
            </button>
          ))}
          {gone && (
            <button
              type="button"
              role="radio"
              class="pop-chip pop-stamp is-gone"
              aria-checked={true}
              disabled
            >
              <MicIcon />
              <span>{t('param.missingSound')}</span>
            </button>
          )}
          {own && !all.length && !gone && (
            <p class="pop-note">
              {t(recordingSupported() ? 'param.recordHint' : 'sounds.micUnsupported')}
            </p>
          )}
        </div>
      )}
      {recordingSupported() && (
        <button
          type="button"
          class={`rb-btn pop-record ${active ? 'is-stop' : 'is-motor'}`}
          onClick={() => {
            setProblem(null)
            stopAll()
            record()
          }}
        >
          {active ? <StopIcon /> : <MicIcon />}
          <span class="rb-btn-label">
            {t(
              active
                ? 'sounds.stop'
                : !own
                  ? 'param.newSound'
                  : value && !gone
                    ? 'param.recordAgain'
                    : 'sounds.record',
            )}
          </span>
        </button>
      )}
      {problem && (
        <p class="pop-note is-problem" role="alert">
          {problem}
        </p>
      )}
    </div>
  )
}

/** Lines a speech block can say. Tapping one also says it. */
export function PhrasePicker({ pd, value, onSet }: Props & { pd: ParamDef }) {
  return (
    <div class="pop-phrases" role="radiogroup" aria-label={t('param.phrase')}>
      {(pd.options ?? []).map((o, i) => {
        const text = t(`say.${o}` as MessageKey)
        return (
          <button
            key={o}
            type="button"
            role="radio"
            class="pop-chip pop-phrase"
            aria-checked={value === o}
            onClick={() => {
              onSet(o)
              stopAll()
              stopSpeech()
              void speak(text)
            }}
          >
            <b>{i + 1}</b>
            <span>{text}</span>
          </button>
        )
      })}
    </div>
  )
}
