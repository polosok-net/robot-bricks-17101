import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Route } from './journey/nav'

/** The app's state as it starts. `how`: the way the browser opened the page. */
async function load(how: 'navigate' | 'reload' | 'back_forward' = 'navigate') {
  vi.resetModules()
  vi.spyOn(performance, 'getEntriesByType').mockReturnValue([{ type: how } as never])
  document.documentElement.dataset.page = 'app'
  const app = {
    ...(await import('./gate')),
    ...(await import('./nav')),
    ...(await import('./journey/nav')),
    ...(await import('./start/page')),
    ...(await import('../journey/packs')),
    ...(await import('../journey/progress')),
  }
  return {
    ...app,
    asks: () => app.toCheck.value?.id ?? null,
    show: (r: Route) => {
      app.route.value = r
      app.go('code')
    },
  }
}
const path = (model: string): Route => ({ at: 'path', model })

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('what is asked about', () => {
  it('every testing model, and no other', async () => {
    const app = await load()
    for (const p of app.MODEL_PACKS) {
      app.show(path(p.id))
      expect(app.asks()).toBe(p.readiness === 'testing' ? p.id : null)
    }
    for (const r of [{ at: 'free' }, { at: 'chooser' }, path('dragon')] as Route[]) {
      app.show(r)
      expect(app.asks()).toBeNull()
    }
  })

  it('every screen of a testing model, First steps on the way to it included', async () => {
    const app = await load()
    for (const at of ['build', 'activity'] as const) {
      app.show({ at, model: 'cat', milestone: 'bottle', home: 'cat' })
      expect(app.asks()).toBe('cat')
      app.show({ at, model: 'gettingStarted', milestone: 'drive', home: 'cat' })
      expect(app.asks()).toBe('cat')
      app.show({ at, model: 'cat', milestone: 'bottle', home: 'factory' })
      expect(app.asks()).toBe('cat')
      app.show({ at, model: 'gettingStarted', milestone: 'drive', home: 'factory' })
      expect(app.asks()).toBeNull()
    }
  })

  it('nothing on the other screens, whatever the route says', async () => {
    const app = await load()
    app.show(path('cat'))
    for (const p of ['home', 'hub', 'sounds', 'connect', 'grownups'] as const) {
      app.go(p)
      expect(app.asks()).toBeNull()
    }
  })
})

describe('once opened', () => {
  it('stays open while moving inside the model, through Connect and its help too', async () => {
    const app = await load()
    app.show(path('cat'))
    app.openTesting('cat', false)
    const cat = app.getPack('cat')!
    app.openMilestone(app.getPack('gettingStarted')!, app.STAGE_PACKS[0]!.milestones[0]!, 'cat')
    expect(app.asks()).toBeNull()
    app.openMilestone(cat, cat.milestones[0]!)
    expect(app.asks()).toBeNull()
    app.goConnect()
    app.goGrownUps()
    app.leaveGrownUps()
    app.leaveConnect()
    expect([app.place.value, app.asks()]).toEqual(['code', null])
    app.goHome('cat')
    expect(app.asks()).toBeNull()
  })

  it.each(['home', 'hub', 'sounds'] as const)('asks again after a visit to %s', async (place) => {
    const app = await load()
    app.show(path('cat'))
    app.openTesting('cat', false)
    app.go(place)
    app.go('code')
    expect(app.asks()).toBe('cat')
  })

  it('asks when a win or a link leads from another model into a testing one', async () => {
    const app = await load()
    app.show(path('factory'))
    const cat = app.getPack('cat')!
    app.openMilestone(app.getPack('factory')!, app.getPack('factory')!.milestones[0]!)
    expect(app.asks()).toBeNull()
    app.openMilestone(cat, cat.milestones[0]!)
    expect(app.asks()).toBe('cat')
    app.openTesting('cat', false)
    const rover = app.getPack('rover')!
    app.openMilestone(rover, rover.milestones[0]!)
    expect(app.asks()).toBe('rover')
  })

  it('asks again after another model, free play or the start page', async () => {
    const app = await load()
    for (const away of [
      () => app.show(path('factory')),
      () => app.show(path('rover')),
      () => app.show({ at: 'free' }),
      () => {
        app.page.value = 'start'
        app.page.value = 'app'
      },
    ]) {
      app.show(path('cat'))
      app.openTesting('cat', false)
      expect(app.asks()).toBeNull()
      away()
      app.show(path('cat'))
      expect(app.asks()).toBe('cat')
    }
  })

  it('goes on after a reload, but not in a page opened anew', async () => {
    let app = await load()
    app.show(path('cat'))
    app.openTesting('cat', false)
    app = await load('reload')
    expect(app.asks()).toBeNull()
    app = await load('back_forward')
    expect(app.asks()).toBe('cat')
    app.openTesting('cat', false)
    app = await load('navigate')
    expect(app.asks()).toBe('cat')
  })

  it('asks again when the browser brings the old page back', async () => {
    const app = await load()
    app.show(path('cat'))
    app.openTesting('cat', false)
    dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
    expect(app.asks()).toBe('cat')
  })

  it('copes with damaged storage', async () => {
    for (const bad of ['{', 'null', '7', '"cat"', '[1]']) {
      sessionStorage.setItem('motorblock.testingOpen', bad)
      const app = await load('reload')
      app.show(path('cat'))
      expect(app.asks()).toBe('cat')
    }
  })
})

describe('“Don’t ask again”', () => {
  it('is kept for that model only, and touches nothing else', async () => {
    localStorage.setItem('motorblock.journey.cat', '{"built":["tail"],"done":["tail"]}')
    let app = await load()
    app.show(path('cat'))
    const before = { ...localStorage }
    app.openTesting('cat', true)
    expect({ ...localStorage }).toEqual({ ...before, 'motorblock.testingOk.cat': 'yes' })
    app.go('home')
    app.show(path('cat'))
    expect(app.asks()).toBeNull()
    app = await load()
    expect(app.asks()).toBeNull()
    app.show(path('guitar'))
    expect(app.asks()).toBe('guitar')
  })

  it('works with storage blocked: asks, opens, and remembers for this visit', async () => {
    const blocked = {
      getItem() {
        throw new Error('blocked')
      },
      setItem() {
        throw new Error('blocked')
      },
    }
    vi.stubGlobal('localStorage', blocked)
    vi.stubGlobal('sessionStorage', blocked)
    const app = await load('reload')
    app.show(path('cat'))
    expect(app.asks()).toBe('cat')
    app.openTesting('cat', false)
    expect(app.asks()).toBeNull()
    app.go('home')
    app.show(path('cat'))
    expect(app.asks()).toBe('cat')
    app.openTesting('cat', true)
    app.go('home')
    app.show(path('cat'))
    expect(app.asks()).toBeNull()
  })
})

describe('a program of one’s own', () => {
  const program = (...types: string[]) => ({
    version: 1 as const,
    strips: [
      {
        id: 's',
        x: 0,
        y: 0,
        blocks: [
          {
            id: 'r',
            type: 'repeat',
            params: {},
            children: types.map((type, i) => ({ id: `b${i}`, type, params: {} })),
          },
        ],
      },
    ],
  })

  it('needs a grown-up for the blocks of a testing model, until one opened it for good', async () => {
    const app = await load()
    const needs = (...types: string[]) => app.needsGrownUp(program(...types))?.id ?? null
    expect(needs('wait', 'playSound')).toBeNull()
    for (const p of app.MODEL_PACKS) {
      const own = [...(p.blocks ?? []), ...p.composites].map((b) => b.type)
      for (const type of own) expect(needs('wait', type), type).toBe(app.isTesting(p) ? p.id : null)
    }
    app.openTesting('cat', false)
    expect(needs('catLookLeft')).toBe('cat')
    app.openTesting('cat', true)
    expect(needs('catLookLeft')).toBeNull()
    expect(needs('catLookLeft', app.getPack('robot')!.composites[0]!.type)).toBe('robot')
  })
})
