// Before a model that is still being tested: a grown-up reads what that means and answers a sum.
// The child's side needs no reading: the model, a grown-up with a child, and a big way back.
import { useId, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { t } from '../i18n'
import type { ModelPack } from '../journey/types'
import './check.css'
import { BackIcon, GrownUpIcon } from './icons'
import { toModels } from './journey/PathScreen'
import { openTesting } from './gate'
import { Button, Dialog, ModelPicture, PICTURE_BACKGROUNDS, ReadyTag } from './kit'
import { isAnswer, newSum } from './sum'

export function GrownUpCheck({ pack }: { pack: ModelPack }) {
  const name = t(pack.nameKey)
  const [sum, setSum] = useState(() => newSum())
  const [answer, setAnswer] = useState('')
  const [wrong, setWrong] = useState(false)
  const [remember, setRemember] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const id = useId()

  // Home is behind it. Where the dialog has no button to give the focus back to, because the app
  // has just started, the model's own card takes it. A layout effect, so that this also holds for
  // a dialog that is closed at once.
  useLayoutEffect(
    () => () =>
      queueMicrotask(() => {
        const at = document.activeElement
        if (at && at !== document.body) return
        document.querySelector<HTMLElement>(`button[data-model="${pack.id}"]`)?.focus()
      }),
    [],
  )

  const submit = (e: Event) => {
    e.preventDefault()
    input.current?.focus()
    if (!answer.trim()) return
    if (isAnswer(sum, answer)) return openTesting(pack.id, remember)
    setWrong(true)
    setAnswer('')
    setSum(newSum(sum))
  }

  return (
    <Dialog class="gc" title={t('check.title', { name })} onClose={toModels}>
      <div class={`gc-picture bg-${PICTURE_BACKGROUNDS[pack.id] ?? 'blue'}`}>
        <ModelPicture id={pack.id} />
        <ReadyTag is="testing" />
      </div>
      <p class="gc-ask">
        <span>
          <GrownUpIcon />
        </span>
        {t('check.ask')}
      </p>
      {/* The focus starts here: no keyboard pops up for the child, and Enter is the way back. */}
      <Button
        class="gc-back"
        size="l"
        label={t('check.back')}
        icon={<BackIcon />}
        onClick={toModels}
      />
      <form class="gc-grown" onSubmit={submit} noValidate>
        <h3>{t('place.grownups')}</h3>
        <p>{t('check.text', { name })}</p>
        <p class="gc-wrong" role="status">
          {wrong && t('check.wrong')}
          {/* Another text each time, so a screen reader says it again, with the new sum. */}
          {wrong && (
            <span class="rb-visually-hidden"> {t('check.question', { a: sum.a, b: sum.b })}</span>
          )}
        </p>
        <label for={id}>{t('check.question', { a: sum.a, b: sum.b })}</label>
        <div class="gc-answer">
          <input
            ref={input}
            id={id}
            class="rb-input"
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={3}
            autocomplete="off"
            placeholder={t('check.answer')}
            value={answer}
            onInput={(e) => setAnswer(e.currentTarget.value)}
          />
          <Button type="submit" tone="ink" label={t('check.open', { name })} />
        </div>
        <label class="gc-remember">
          <input
            type="checkbox"
            checked={remember}
            onChange={(e) => setRemember(e.currentTarget.checked)}
          />
          <span>{t('check.remember', { name })}</span>
        </label>
      </form>
    </Dialog>
  )
}
