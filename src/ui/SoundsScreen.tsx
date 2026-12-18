// Sounds: a picture for every built-in sound, and the child's own recordings with their stamps.
import { useEffect, useRef, useState } from 'preact/hooks'
import { forget, playBlob, stopAll } from '../audio/player'
import { playSoundById } from '../audio/playSound'
import { recordingSupported } from '../audio/recorder'
import {
  addRecording,
  deleteRecording,
  listRecordings,
  renameRecording,
  type Recording,
} from '../audio/store'
import { t } from '../i18n'
import { MicIcon, PenIcon, PlayIcon, StopIcon, TrashIcon } from './icons'
import { askConfirm, askText, Button, PictureCard, ScreenHeader, SpeakButton } from './kit'
import { go } from './nav'
import { RecordMeter, useRecorder } from './recording'
import { SoundPicture, SOUNDS } from './soundIcons'
import './sounds.css'
import { recordingName, StampPicture } from './stamps'

export function SoundsScreen() {
  const [playing, setPlaying] = useState<string | null>(null)
  const [recordings, setRecordings] = useState<Recording[]>([])
  const [problem, setProblem] = useState<string | null>(null)
  const { active, record } = useRecorder({
    onTake: async (take) => {
      await addRecording(take, recordingName)
      await refresh()
    },
    onProblem: setProblem,
  })

  const refresh = () =>
    listRecordings()
      .then(setRecordings)
      .catch(() => undefined) // No storage here: there are no recordings to show.
  useEffect(() => {
    void refresh()
    return () => stopAll()
  }, [])

  /** Which tap plays now: the same card may be tapped again while it still plays. */
  const turn = useRef(0)
  const play = async (id: string, run: () => Promise<void>) => {
    if (active) return // It would be in the recording.
    const mine = ++turn.current
    stopAll()
    setProblem(null)
    setPlaying(id)
    try {
      await run()
    } catch {
      setProblem(t('sounds.playFailed'))
    }
    if (mine === turn.current) setPlaying(null)
  }

  const rename = async (r: Recording) => {
    const name = await askText({ title: t('sounds.renamePrompt'), value: r.name, maxLength: 60 })
    if (!name) return
    await renameRecording(r.id, name)
    await refresh()
  }

  const remove = async (r: Recording) => {
    const yes = await askConfirm({
      title: t('sounds.deleteConfirm', { name: r.name }),
      yes: t('sounds.delete'),
      danger: true,
    })
    if (!yes) return
    if (playing === r.id) stopAll()
    forget(`blob:${r.id}`)
    await deleteRecording(r.id)
    await refresh()
  }

  return (
    <>
      <ScreenHeader title={t('place.sounds')} onBack={() => go('home')}>
        <SpeakButton text={`${t('sounds.speak')} ${t('sounds.note')}`} iconOnPhone />
      </ScreenHeader>
      <div class="screen-scroll sounds">
        <div class="sounds-grid">
          {SOUNDS.map((s) => (
            <PictureCard
              key={s.id}
              caption={t(s.label)}
              picture={<SoundPicture sound={s} />}
              background={s.background}
              active={playing === s.id}
              onClick={() => void play(s.id, () => playSoundById(s.id))}
            />
          ))}
        </div>

        <section class="rb-card sounds-mine">
          {recordingSupported() && (
            <button
              type="button"
              class={`rb-btn sounds-record ${active ? 'is-stop' : 'is-motor'}`}
              onClick={() => {
                setProblem(null)
                stopAll()
                record()
              }}
            >
              {active ? <StopIcon /> : <MicIcon />}
              <span>{t(active ? 'sounds.stop' : 'sounds.record')}</span>
            </button>
          )}
          <div class="sounds-list">
            <h2>{t('sounds.mine')}</h2>
            {problem && (
              <p class="sounds-problem" role="alert">
                {problem}
              </p>
            )}
            {active ? (
              <RecordMeter recording={active} />
            ) : recordings.length > 0 ? (
              <ul>
                {recordings.map((r) => (
                  <li key={r.id} class={playing === r.id ? 'is-active' : ''}>
                    <StampPicture stamp={r.stamp} />
                    <button
                      type="button"
                      class="sounds-name"
                      aria-label={t('sounds.rename', { name: r.name })}
                      title={t('sounds.rename', { name: r.name })}
                      onClick={() => void rename(r)}
                    >
                      <span>{r.name}</span>
                      <PenIcon />
                    </button>
                    <Button
                      label={t('sounds.play', { name: r.name })}
                      icon={<PlayIcon />}
                      tone="go"
                      iconOnly
                      onClick={() => void play(r.id, () => playBlob(r.id, r.blob))}
                    />
                    <Button
                      label={t('sounds.deleteOne', { name: r.name })}
                      icon={<TrashIcon />}
                      iconOnly
                      onClick={() => void remove(r)}
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <p>{t(recordingSupported() ? 'sounds.empty' : 'sounds.micUnsupported')}</p>
            )}
            <p class="sounds-note">{t('sounds.note')}</p>
          </div>
        </section>
      </div>
    </>
  )
}
