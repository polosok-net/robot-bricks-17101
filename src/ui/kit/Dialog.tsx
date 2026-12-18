// The app's own yes/no and name dialogs, instead of the browser's confirm() and prompt().
import { signal } from '@preact/signals'
import type { ComponentChildren } from 'preact'
import { useId, useRef, useState } from 'preact/hooks'
import { t } from '../../i18n'
import { Button } from './Button'
import { useModal } from './useModal'

/**
 * A dialog over the whole app. It takes the focus when it opens (the element marked
 * `data-autofocus`, or the first control), keeps Tab inside, closes on Escape and gives the
 * focus back when it goes.
 */
export function Dialog(props: {
  title: string
  /** For the shade and everything in it. */
  class?: string
  onClose: () => void
  children: ComponentChildren
}) {
  const ref = useRef<HTMLDivElement>(null)
  const titleId = useId()
  useModal(ref, props.onClose)

  return (
    <div
      class={`rb-dialog-back ${props.class ?? ''}`}
      onPointerDown={(e) => {
        if (e.target !== e.currentTarget) return
        e.preventDefault() // keep the focus inside
        props.onClose()
      }}
    >
      <div
        ref={ref}
        class="rb-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <h2 id={titleId}>{props.title}</h2>
        {props.children}
      </div>
    </div>
  )
}

// --- questions ------------------------------------------------------------------

interface Confirm {
  kind: 'confirm'
  title: string
  yes: string
  /** Deletes something: the yes button is red. */
  danger?: boolean
}
interface Ask {
  kind: 'text'
  title: string
  value: string
  maxLength?: number
}
type Question = (Confirm | Ask) & { id: number; answer: (v: string | null) => void }

const open = signal<Question | null>(null)
let lastId = 0

const put = (q: Confirm | Ask) =>
  new Promise<string | null>((resolve) => {
    dismissDialog()
    open.value = { ...q, id: ++lastId, answer: resolve }
  })

const settle = (v: string | null) => {
  const q = open.peek()
  open.value = null
  q?.answer(v)
}

/** Closes an open question as if it was cancelled (the screen that asked is going away). */
export const dismissDialog = () => settle(null)

/** Asks a yes/no question; resolves to true for yes. Never rejects. */
export const askConfirm = (q: Omit<Confirm, 'kind'>): Promise<boolean> =>
  put({ kind: 'confirm', ...q }).then((v) => v !== null)

/** Asks for a short text; resolves to it, trimmed, or null when cancelled or empty. */
export const askText = (q: Omit<Ask, 'kind'>): Promise<string | null> =>
  put({ kind: 'text', ...q }).then((v) => v?.trim() || null)

/** Shows the open question. Placed once, in the app shell. */
export function DialogHost() {
  const q = open.value
  if (!q) return null
  return (
    <Dialog key={q.id} title={q.title} onClose={dismissDialog}>
      {q.kind === 'confirm' ? <ConfirmBody q={q} /> : <TextBody q={q} />}
    </Dialog>
  )
}

function ConfirmBody({ q }: { q: Confirm }) {
  return (
    <div class="rb-dialog-actions">
      <Button label={t('dialog.cancel')} onClick={dismissDialog} />
      <Button label={q.yes} tone={q.danger ? 'stop' : 'go'} onClick={() => settle('yes')} />
    </div>
  )
}

function TextBody({ q }: { q: Ask }) {
  const [value, setValue] = useState(q.value)
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (value.trim()) settle(value)
      }}
    >
      <input
        class="rb-input"
        type="text"
        aria-label={q.title}
        value={value}
        maxLength={q.maxLength}
        autocomplete="off"
        data-autofocus
        onInput={(e) => setValue(e.currentTarget.value)}
      />
      <div class="rb-dialog-actions">
        <Button label={t('dialog.cancel')} onClick={dismissDialog} />
        <Button type="submit" label={t('dialog.save')} tone="go" disabled={!value.trim()} />
      </div>
    </form>
  )
}
