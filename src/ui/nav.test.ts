import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** Loads the app's state again, as a reload does. */
async function reload() {
  vi.resetModules()
  return {
    ...(await import('./nav')),
    ...(await import('./journey/nav')),
    ...(await import('../state')),
  }
}

const clear = () => {
  localStorage.clear()
  sessionStorage.clear()
}
beforeEach(clear)
afterEach(clear)

describe('after a reload', () => {
  it('starts at Connect and the model chooser the first time', async () => {
    const app = await reload()
    expect(app.place.value).toBe('connect')
    expect(app.route.value).toEqual({ at: 'chooser' })
  })

  it('comes back to every screen', async () => {
    for (const p of ['connect', 'home', 'hub', 'sounds', 'grownups', 'code'] as const) {
      ;(await reload()).go(p)
      expect((await reload()).place.value).toBe(p)
    }
  })

  it('comes back to the same activity', async () => {
    const route = { at: 'activity', model: 'cat', milestone: 'bottle', home: 'cat' } as const
    const app = await reload()
    app.go('code')
    app.route.value = route
    const again = await reload()
    expect(again.place.value).toBe('code')
    expect(again.route.value).toEqual(route)
  })

  it('starts afresh when the stored place is damaged', async () => {
    for (const bad of [
      '',
      '{',
      'null',
      '7',
      '[]',
      '{"at":"moon"}',
      '{"at":"build","model":"cat"}',
    ]) {
      localStorage.setItem('motorblock.place', bad)
      localStorage.setItem('motorblock.codeRoute', bad)
      const app = await reload()
      expect(app.place.value).toBe('connect')
      expect(app.route.value).toEqual({ at: 'chooser' })
    }
  })
})

describe('connecting', () => {
  it('goes home from Connect, and back to the code that asked for a hub', async () => {
    const app = await reload()
    const stop = app.watchConnection()
    app.hub.status.value = 'connected'
    expect(app.place.value).toBe('home')

    app.hub.status.value = 'lost'
    app.go('code')
    app.goConnect()
    app.goGrownUps() // a look at the help on the way
    app.leaveGrownUps()
    expect(app.place.value).toBe('connect')
    app.hub.status.value = 'connected'
    expect(app.place.value).toBe('code')
    stop()
  })

  it('still knows the way back after a reload', async () => {
    let app = await reload()
    app.go('code')
    app.goConnect()
    app.goGrownUps()
    app = await reload()
    app.leaveGrownUps()
    expect(app.place.value).toBe('connect')
    app = await reload()
    const stop = app.watchConnection()
    app.hub.status.value = 'connected'
    expect(app.place.value).toBe('code')
    stop()
  })

  it('goes home when the stored way back is damaged', async () => {
    const app = await reload()
    sessionStorage.setItem('motorblock.beforeGrownUps', 'moon')
    app.leaveGrownUps()
    expect(app.place.value).toBe('home')
  })

  it('never moves another screen when the hub comes or goes', async () => {
    const app = await reload()
    const stop = app.watchConnection()
    for (const p of ['home', 'hub', 'sounds', 'grownups', 'code'] as const) {
      app.go(p)
      for (const s of ['connecting', 'connected', 'lost', 'idle'] as const) {
        app.hub.status.value = s
        expect(app.place.value).toBe(p)
      }
    }
    stop()
  })
})
