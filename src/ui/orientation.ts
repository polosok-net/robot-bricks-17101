import { signal } from '@preact/signals'

// Robot Bricks is landscape only on phones. On a phone-sized screen
// (short side under 600 px, touch first) held upright, a cover asks to turn the phone
// sideways. Tablets and desktop windows are never covered.

/** A phone-sized touch screen held upright. */
export const PHONE_PORTRAIT_QUERY =
  '(orientation: portrait) and (max-width: 599.98px) and (pointer: coarse)'

/** True while the "turn your phone sideways" cover is shown. */
export const portraitBlocked = signal(false)

let watching = false
export function watchOrientation() {
  if (watching || typeof matchMedia === 'undefined') return
  watching = true
  const m = matchMedia(PHONE_PORTRAIT_QUERY)
  const update = () => (portraitBlocked.value = m.matches)
  m.addEventListener('change', update)
  update()
}

type LockableOrientation = ScreenOrientation & { lock?: (o: string) => Promise<void> }

/** Locks the screen to landscape where the browser allows it (mostly in full screen). */
export function lockLandscape(): void {
  try {
    const o = (typeof screen !== 'undefined' ? screen.orientation : undefined) as
      LockableOrientation | undefined
    const p = o?.lock?.('landscape')
    if (p && typeof p.catch === 'function') p.catch(() => undefined)
  } catch {
    // Not supported here (desktop, iPhone): the cover still asks to turn the phone.
  }
}
