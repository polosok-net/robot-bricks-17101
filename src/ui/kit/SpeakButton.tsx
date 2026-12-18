import { useEffect, useRef, useState } from 'preact/hooks'
import { canSpeak, speak, stopSpeech } from '../../audio/speech'
import { t } from '../../i18n'
import { SoundIcon, StopIcon } from '../icons'
import { Button, type Tone } from './Button'

/** Reads a text aloud in a normal voice; a second tap stops it. Absent where nothing can speak. */
export function SpeakButton({
  text,
  iconOnly,
  iconOnPhone,
  tone,
}: {
  text: string
  iconOnly?: boolean
  iconOnPhone?: boolean
  tone?: Tone
}) {
  const [speaking, setSpeaking] = useState(false)
  // Which reading is going on; 0 when none. An old one that ends late changes nothing.
  const turn = useRef(0)
  const turns = useRef(0)

  const stop = () => {
    if (!turn.current) return
    turn.current = 0
    stopSpeech()
    setSpeaking(false)
  }
  // Another text, or another screen: be quiet.
  useEffect(() => stop, [text])

  if (!canSpeak()) return null

  const start = () => {
    const mine = ++turns.current
    turn.current = mine
    setSpeaking(true)
    stopSpeech()
    void speak(text, 'plain').then(() => {
      if (turn.current !== mine) return
      turn.current = 0
      setSpeaking(false)
    })
  }

  return (
    <Button
      label={t(speaking ? 'speak.stop' : 'speak.read')}
      icon={speaking ? <StopIcon /> : <SoundIcon />}
      tone={tone}
      iconOnly={iconOnly}
      iconOnPhone={iconOnPhone}
      onClick={speaking ? stop : start}
    />
  )
}
