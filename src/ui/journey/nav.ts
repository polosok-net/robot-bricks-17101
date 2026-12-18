// Where the code screens are: nowhere yet (Home has the models), free play, a model's path, a build card or an activity.
import { signal } from '@preact/signals'
import { rememberModel } from '../../journey/current'
import { progressOf } from '../../journey/progress'
import type { Milestone, ModelPack } from '../../journey/types'

/**
 * `home` is the model path to go back to. A Getting started milestone opens from a model's
 * path, so its pack differs from the path it returns to.
 */
export type Route =
  | { at: 'chooser' }
  | { at: 'free' }
  | { at: 'path'; model: string }
  | { at: 'build'; model: string; milestone: string; home: string }
  | { at: 'activity'; model: string; milestone: string; home: string }

export const ROUTE_KEY = 'motorblock.codeRoute'

/**
 * The stored route. Anything missing or damaged means the chooser; a model or milestone that no
 * longer exists is sorted out by JourneyScreen.
 */
export function parseRoute(raw: string | null): Route {
  try {
    const r = JSON.parse(raw ?? '') as Record<string, unknown> | null
    const { at, model, milestone, home } = r ?? {}
    if (at === 'free') return { at }
    if (typeof model === 'string') {
      if (at === 'path') return { at, model }
      if ((at === 'build' || at === 'activity') && typeof milestone === 'string')
        return { at, model, milestone, home: typeof home === 'string' ? home : model }
    }
  } catch {
    // not ours, or damaged
  }
  return { at: 'chooser' }
}

function stored(): string | null {
  try {
    return localStorage.getItem(ROUTE_KEY)
  } catch {
    return null
  }
}

/** Kept while other screens are open, and across reloads. */
export const route = signal<Route>(parseRoute(stored()))
route.subscribe((r) => {
  try {
    localStorage.setItem(ROUTE_KEY, JSON.stringify(r))
  } catch {
    // Storage full or blocked: the place lasts for this visit only.
  }
})

/** Opens a milestone: its build card first if it has one that is not confirmed yet. A model that was
 * built before has nothing left to confirm. */
export function openMilestone(pack: ModelPack, m: Milestone, home = pack.id) {
  rememberModel(home)
  const p = progressOf(pack.id).value
  route.value = {
    at: m.build && !p.allOpen && !p.built.includes(m.id) ? 'build' : 'activity',
    model: pack.id,
    milestone: m.id,
    home,
  }
}

export const goHome = (home: string) => (route.value = { at: 'path', model: home })
