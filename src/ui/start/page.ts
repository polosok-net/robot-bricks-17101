// The start page (/), the app (/app), or trying it without a hub (/?try): which of them shows.
// firstPaint.ts makes the first choice from the address, and every entry of the browser's history
// keeps its own, so Back and reload work.
import { effect, signal } from '@preact/signals'
import { t } from '../../i18n'
import { dismissDialog } from '../kit/Dialog'
import { goGrownUps, leaveGrownUps, place, startAtConnect } from '../nav'

export type Page = 'start' | 'app' | 'try'
interface Entry {
  page?: Page
  /** For grown-ups was opened from the start page: its Back goes there. */
  from?: 'start'
}

export const START_KEY = 'motorblock.start'

const root = document.documentElement
const asPage = (p: string | undefined): Page => (p === 'app' || p === 'try' ? p : 'start')
const entry = () => (history.state ?? {}) as Entry

export const page = signal<Page>(asPage(root.dataset.page))

/** The address of the start page or the app. A question such as `?sim` stays. */
function address(to: 'start' | 'app') {
  const query = new URLSearchParams(location.search)
  query.delete('about')
  const rest = query.toString()
  return (to === 'app' ? '/app' : '/') + (rest && `?${rest}`)
}

const isPending = () => {
  try {
    return localStorage.getItem(START_KEY) !== 'done'
  } catch {
    return false
  }
}
function setDone() {
  try {
    localStorage.setItem(START_KEY, 'done')
  } catch {
    // Storage is blocked: the next visit counts as a first one.
  }
}

/** Where a button of the start page leads. */
export type StartAction = 'start' | 'grownups' | 'privacy'
/** The part of For grown-ups to show first. */
export const grownUpsAt = signal<'privacy' | null>(null)

let scrolled = 0

export function leaveStart(to: StartAction) {
  scrolled = scrollY
  const inGrownUps = place.peek() === 'grownups'
  if (to === 'start') {
    // The place that For grown-ups left behind is not where anybody wants to start.
    if (inGrownUps && isPending()) startAtConnect()
    else if (inGrownUps) leaveGrownUps()
    setDone()
    history.pushState({ page: 'app' } satisfies Entry, '', address('app'))
  } else {
    grownUpsAt.value = to === 'privacy' ? 'privacy' : null
    if (!inGrownUps) goGrownUps()
    history.pushState({ page: 'app', from: 'start' } satisfies Entry, '', address('app'))
  }
  page.value = 'app'
}

/** From For grown-ups. The hub stays connected. */
export function openStart() {
  scrolled = 0
  history.pushState({ page: 'start' } satisfies Entry, '', address('start'))
  page.value = 'start'
}

/** Back on For grown-ups. */
export const backFromGrownUps = () => (entry().from === 'start' ? history.back() : leaveGrownUps())

// Trying has a page load of its own (`?try`), so the pretend hub and a real one never meet.
export const leaveTry = () => location.replace('/')
export function connectForReal() {
  setDone()
  startAtConnect()
  location.assign('/app')
}

/** Shows what `page` says. The start page leaves the document while the app shows. */
export function watchPage() {
  const start = document.getElementById('start')
  const title = document.title
  history.replaceState({ ...entry(), page: page.peek() } satisfies Entry, '')
  effect(() => {
    const now = page.value
    dismissDialog() // its screen is going away
    if (now === 'start') {
      delete root.dataset.page
      if (start && !start.isConnected) document.body.prepend(start)
      document.title = title
      scrollTo(0, scrolled)
    } else {
      root.dataset.page = now
      start?.remove()
      document.title = t('appName')
    }
  })
  addEventListener('popstate', () => {
    const p = entry().page
    if (p) page.value = p // else only the #part of the address changed
  })
  const pressed = (name: string | null | undefined) => {
    if (name === 'start' || name === 'grownups' || name === 'privacy') leaveStart(name)
  }
  start?.addEventListener('click', (e) => {
    const button = e.target instanceof Element ? e.target.closest('[data-go]') : null
    pressed(button?.getAttribute('data-go'))
  })
  // Pressed while the app was still loading.
  if (page.peek() === 'start') pressed(root.dataset.go)
}
