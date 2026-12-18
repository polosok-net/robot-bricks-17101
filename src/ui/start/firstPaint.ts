// Runs in the head of index.html, before anything is drawn, so nobody sees the wrong screen flash
// by. build.tsx copies its source into the page: it may use nothing from outside itself.

/**
 * Start page or app? `data-page` on <html> is "app" or "try"; without it the start page shows,
 * as it does with JavaScript off. The address decides: / is the start page for everybody, /app is
 * the app. An installed app and the simulated hub (`?sim`) open the app from / too.
 *
 * "motorblock.start" is "pending" until Start is pressed, then "done". Somebody who used the app
 * before there was a start page has other "motorblock." keys, and counts as "done".
 */
export function firstPaint() {
  const KEY = 'motorblock.start'
  const query = new URLSearchParams(location.search)
  try {
    if (!localStorage.getItem(KEY)) {
      const used = Object.keys(localStorage).some((k) => k.startsWith('motorblock.'))
      localStorage.setItem(KEY, used ? 'done' : 'pending')
    }
  } catch {
    // Storage is blocked: every visit is a first one.
  }
  const installed =
    matchMedia('(display-mode: standalone)').matches ||
    (navigator as { standalone?: boolean }).standalone === true
  // The start page opened from inside an installed app or the simulated hub, and then reloaded.
  const onStart = (history.state as { page?: string } | null)?.page === 'start'
  const inApp = /^\/app\/?$/.test(location.pathname) || query.has('sim') || installed
  const page = query.has('try') ? 'try' : inApp && !onStart ? 'app' : 'start'
  if (page !== 'start') document.documentElement.dataset.page = page
  // A tap on Start before the app has loaded is kept for it.
  addEventListener('click', (e) => {
    const button = e.target instanceof Element ? e.target.closest('[data-go]') : null
    if (button) document.documentElement.dataset.go = button.getAttribute('data-go') ?? ''
  })
}
