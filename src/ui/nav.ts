// Which screen is shown. The code screens keep their own place in ./journey/nav.ts. Nothing
// here touches the hub: a connection lasts while the screens change.
import { effect, signal } from '@preact/signals'
import { hub } from '../state'
import { dismissDialog } from './kit/Dialog'

export const PLACES = ['connect', 'home', 'hub', 'sounds', 'grownups', 'code'] as const
export type Place = (typeof PLACES)[number]

export const PLACE_KEY = 'motorblock.place'

/** The stored place. Anything missing or unknown means the start: Connect. */
export const parsePlace = (raw: string | null): Place => PLACES.find((p) => p === raw) ?? 'connect'

function stored(): string | null {
  try {
    return localStorage.getItem(PLACE_KEY)
  } catch {
    return null
  }
}

/** Kept across reloads. Change it with the functions below. */
export const place = signal<Place>(parsePlace(stored()))
place.subscribe((p) => {
  try {
    localStorage.setItem(PLACE_KEY, p)
  } catch {
    // Storage full or blocked: the place lasts for this visit only.
  }
})

/** A place to go back to, kept for a reload. Home when there is none. */
function wayBack(key: string) {
  let to: Place | null = null
  return {
    get: (): Place => {
      try {
        to ??= PLACES.find((p) => p === sessionStorage.getItem(key)) ?? null
      } catch {
        // Storage is blocked: a reload forgets it.
      }
      return to ?? 'home'
    },
    set: (p: Place) => {
      to = p
      try {
        sessionStorage.setItem(key, p)
      } catch {
        // As above.
      }
    },
  }
}
/** Where Connect leads: home, or back to the code that asked for a hub. */
const afterConnect = wayBack('motorblock.afterConnect')
/** The screen For grown-ups was opened from. */
const beforeGrownUps = wayBack('motorblock.beforeGrownUps')

export function go(to: Place) {
  dismissDialog() // a question belongs to the screen that asked it
  place.value = to
}

export function goConnect() {
  afterConnect.set(place.peek() === 'code' ? 'code' : 'home')
  go('connect')
}

/** To Connect, and home from there. */
export function startAtConnect() {
  afterConnect.set('home')
  go('connect')
}

/** Leaves Connect: "Not now", or a hub that has just connected. */
export const leaveConnect = () => go(afterConnect.get())

export function goGrownUps() {
  beforeGrownUps.set(place.peek() === 'connect' ? 'connect' : 'home')
  go('grownups')
}
export const leaveGrownUps = () => go(beforeGrownUps.get())

/** Moves on from Connect as soon as a hub is connected. Other screens stay as they are. */
export const watchConnection = () =>
  effect(() => {
    if (hub.status.value === 'connected' && place.peek() === 'connect') leaveConnect()
  })
