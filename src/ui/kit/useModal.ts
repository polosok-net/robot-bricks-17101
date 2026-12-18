import type { RefObject } from 'preact'
import { useLayoutEffect, useRef } from 'preact/hooks'

const FOCUSABLE =
  'button:not([disabled]), input:not([disabled]), a[href], select:not([disabled]), textarea:not([disabled]), [tabindex="0"]'

/** What is open now, the top one last: only that one listens to the keys. */
const open: object[] = []

/**
 * What a pop-up owes the keyboard: it takes the focus once it can be seen (`shown`), keeps Tab
 * inside, closes on Escape and gives the focus back when it goes. The focus goes to the element
 * marked `data-autofocus`, the first one that `first` selects, or the first control.
 */
export function useModal(
  ref: RefObject<HTMLElement | null>,
  onClose: (() => void) | undefined,
  { shown = true, first = [] }: { shown?: boolean; first?: readonly string[] } = {},
) {
  const close = useRef(onClose)
  close.current = onClose

  // Before it is painted, so no key press slips through to the screen below.
  useLayoutEffect(() => {
    const me = {}
    open.push(me)
    const before = document.activeElement as HTMLElement | null
    const onKey = (e: KeyboardEvent) => {
      const el = ref.current
      if (!el || open[open.length - 1] !== me) return
      if (e.key === 'Escape') {
        if (!close.current) return
        e.preventDefault()
        e.stopPropagation()
        close.current()
        return
      }
      if (e.key !== 'Tab') return
      e.stopPropagation()
      const list = [...el.querySelectorAll<HTMLElement>(FOCUSABLE)]
      const start = list[0]
      const end = list[list.length - 1]
      if (!start || !end) {
        e.preventDefault()
        return
      }
      const at = document.activeElement
      const outside = !el.contains(at) || at === el
      if (e.shiftKey ? outside || at === start : outside || at === end) {
        e.preventDefault()
        ;(e.shiftKey ? end : start).focus()
      }
    }
    document.addEventListener('keydown', onKey, true)
    return () => {
      open.splice(open.indexOf(me), 1)
      document.removeEventListener('keydown', onKey, true)
      if (before?.isConnected) before.focus({ preventScroll: true })
    }
  }, [])

  useLayoutEffect(() => {
    const el = ref.current
    if (!el || !shown) return
    const find = (selector: string) => el.querySelector<HTMLElement>(selector)
    const to = ['[data-autofocus]', ...first, FOCUSABLE].map(find).find((x) => x !== null) ?? el
    to.focus({ preventScroll: true })
    if (to instanceof HTMLInputElement && to.type === 'text') to.select()
  }, [shown])
}
