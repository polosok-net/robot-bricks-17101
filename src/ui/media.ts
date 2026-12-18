import { useEffect, useState } from 'preact/hooks'

/** Phones held sideways, and small windows: the compact layouts. */
export const COMPACT_QUERY = '(max-width: 700px), (max-height: 520px)'

/** Does this media query match now? Follows changes. */
export function useMedia(query: string): boolean {
  const [on, setOn] = useState(() => matchMedia(query).matches)
  useEffect(() => {
    const m = matchMedia(query)
    const f = () => setOn(m.matches)
    m.addEventListener('change', f)
    f()
    return () => m.removeEventListener('change', f)
  }, [query])
  return on
}
