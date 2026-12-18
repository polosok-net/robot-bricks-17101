// Saves what a child makes while it changes. The first change is written at once, so a reload
// after it finds it (the browser needs a few milliseconds). Changes that come faster, such as a
// slider that is dragged, are written together.
import { useEffect, useRef } from 'preact/hooks'

const GAP_MS = 100

export interface Saver<T> {
  save(value: T): void
  /** Writes what still waits, now. */
  flush(): void
  /** Forgets what still waits. */
  drop(): void
}

/** `write` handles its own errors. */
export function createSaver<T>(write: (value: T) => unknown): Saver<T> {
  let waiting: { value: T } | null = null
  let gap: ReturnType<typeof setTimeout> | null = null
  const flush = () => {
    const next = waiting
    waiting = null
    if (next) write(next.value)
  }
  const afterGap = () => {
    gap = null
    if (!waiting) return
    flush()
    gap = setTimeout(afterGap, GAP_MS)
  }
  return {
    save(value) {
      waiting = { value }
      if (gap) return
      flush()
      gap = setTimeout(afterGap, GAP_MS)
    },
    flush,
    drop() {
      waiting = null
    },
  }
}

/** A saver that also writes when the page is hidden, closed or reloaded, and when the screen goes. */
export function useSaver<T>(write: (value: T) => unknown): Saver<T> {
  const latest = useRef(write)
  latest.current = write
  const saver = useRef<Saver<T> | null>(null)
  saver.current ??= createSaver<T>((v) => latest.current(v))
  useEffect(() => {
    const { flush } = saver.current!
    const hide = () => document.visibilityState === 'hidden' && flush()
    document.addEventListener('visibilitychange', hide)
    addEventListener('pagehide', flush)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      removeEventListener('pagehide', flush)
      flush()
    }
  }, [])
  return saver.current
}
