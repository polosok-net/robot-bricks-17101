// A button that does something for as long as it is held, such as running a motor.
import type { ComponentChildren } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'

/**
 * `onStart` runs when the button goes down, `onStop` exactly once when the hold ends, whatever
 * ends it: the finger lifts anywhere on the screen, the system takes the touch away, the button
 * or the page loses the focus, the page is hidden, or the button itself goes away. A finger that
 * drifts off the button still holds it.
 */
export function HoldButton(props: {
  label: string
  onStart: () => void
  onStop: () => void
  class?: string
  children: ComponentChildren
}) {
  const [down, setDown] = useState(false)
  /** Ends the hold that is going on; null when there is none. */
  const end = useRef<(() => void) | null>(null)

  /** `pointer`: the finger that holds the button; null for a key. */
  const start = (pointer: number | null) => {
    if (end.current) return
    const { onStop } = props
    const lifted = (e: PointerEvent) => e.pointerId === pointer && stop()
    const hidden = () => document.visibilityState === 'hidden' && stop()
    const stop = () => {
      if (end.current !== stop) return
      end.current = null
      window.removeEventListener('pointerup', lifted, true)
      window.removeEventListener('pointercancel', lifted, true)
      window.removeEventListener('blur', stop)
      window.removeEventListener('pagehide', stop)
      document.removeEventListener('visibilitychange', hidden)
      setDown(false)
      onStop()
    }
    end.current = stop
    // On the window: they arrive even where the browser did not give us the pointer.
    window.addEventListener('pointerup', lifted, true)
    window.addEventListener('pointercancel', lifted, true)
    window.addEventListener('blur', stop)
    window.addEventListener('pagehide', stop)
    document.addEventListener('visibilitychange', hidden)
    setDown(true)
    props.onStart()
  }
  const stop = () => end.current?.()
  useEffect(() => stop, [])

  const isKey = (e: KeyboardEvent) => e.key === ' ' || e.key === 'Enter'
  return (
    <button
      type="button"
      class={`rb-btn rb-hold is-motor ${down ? 'is-down' : ''} ${props.class ?? ''}`}
      aria-label={props.label}
      title={props.label}
      aria-pressed={down}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        try {
          e.currentTarget.setPointerCapture(e.pointerId)
        } catch {
          // The listeners on the window still see the finger lift.
        }
        start(e.pointerId)
      }}
      onKeyDown={(e) => {
        if (!isKey(e)) return
        e.preventDefault()
        if (!e.repeat) start(null)
      }}
      onKeyUp={(e) => isKey(e) && stop()}
      onBlur={stop}
      onContextMenu={(e) => e.preventDefault()}
    >
      {props.children}
    </button>
  )
}
