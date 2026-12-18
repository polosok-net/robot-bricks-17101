import { signal } from '@preact/signals'
import { lockLandscape } from './orientation'

// Fullscreen with the standard API and the webkit-prefixed one (older iPad Safari, some
// WKWebView-based browsers). Where neither exists (iPhone, some in-app browsers) the button
// stays hidden; installing the app to the home screen is the way to lose the browser bars there.

type WebkitDocument = Document & {
  webkitFullscreenElement?: Element | null
  webkitFullscreenEnabled?: boolean
  webkitExitFullscreen?: () => Promise<void> | void
}
type WebkitElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void
}

const doc = () => document as WebkitDocument

export function isFullscreenSupported(): boolean {
  const d = doc()
  const el = document.documentElement as WebkitElement
  return Boolean(
    (d.fullscreenEnabled && el.requestFullscreen) ||
    (d.webkitFullscreenEnabled && el.webkitRequestFullscreen),
  )
}

const current = () => doc().fullscreenElement ?? doc().webkitFullscreenElement ?? null

export const isFullscreen = signal(false)

let listening = false
export function watchFullscreen() {
  if (listening) return
  listening = true
  const update = () => (isFullscreen.value = current() !== null)
  document.addEventListener('fullscreenchange', update)
  document.addEventListener('webkitfullscreenchange', update)
  update()
}

export async function toggleFullscreen(): Promise<void> {
  const d = doc()
  const el = document.documentElement as WebkitElement
  try {
    if (current()) {
      if (d.exitFullscreen) await d.exitFullscreen()
      else await d.webkitExitFullscreen?.()
    } else {
      if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: 'hide' })
      else await el.webkitRequestFullscreen?.()
      // Full screen is where browsers allow an orientation lock; landscape, like the app.
      lockLandscape()
    }
  } catch {
    // Refused (no user gesture, or blocked by the browser): stay as we are.
  }
}
