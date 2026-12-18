// A model that is still being tested opens only after a grown-up has said OK. There is one gate,
// in App.tsx: whatever asks for a model sets the place and the route, and `toCheck` looks only at
// those. So a new way into a model is guarded too.
import { computed, effect, signal } from '@preact/signals'
import { getPack, isTesting, modelsThatAre } from '../journey/packs'
import { allBlocks } from '../journey/tutorial'
import type { ModelPack } from '../journey/types'
import type { Program } from '../program/types'
import { route, type Route } from './journey/nav'
import { place } from './nav'
import { page } from './start/page'

/** "Don't ask again", one key for each model. */
export const REMEMBER_KEY = 'motorblock.testingOk.'
/** The models open now, kept for a reload. */
export const OPEN_KEY = 'motorblock.testingOpen'

/** The models a code screen shows: First steps on the way to the cat belongs to the cat too. */
const modelsOf = (r: Route): string[] =>
  'home' in r ? [r.home, r.model] : 'model' in r ? [r.model] : []

/**
 * Only a reload goes on where it was. A new tab, the address typed again or Back from another site
 * opens the model from outside.
 */
export function stillOpen(how: string | undefined): string[] {
  if (how !== 'reload') return []
  try {
    const ids: unknown = JSON.parse(sessionStorage.getItem(OPEN_KEY) ?? '[]')
    return Array.isArray(ids) ? ids.filter((x) => typeof x === 'string') : []
  } catch {
    return []
  }
}
const navigation = performance.getEntriesByType?.('navigation')[0] as
  PerformanceNavigationTiming | undefined

/** The models a grown-up has opened, until the child leaves them. */
const opened = signal<readonly string[]>(stillOpen(navigation?.type))
opened.subscribe((ids) => {
  try {
    sessionStorage.setItem(OPEN_KEY, JSON.stringify(ids))
  } catch {
    // Storage is blocked: a reload asks again.
  }
})

/** For when storage is blocked: lasts for this visit. */
const remembered = new Set<string>()
function neverAsk(id: string): boolean {
  if (remembered.has(id)) return true
  try {
    return localStorage.getItem(REMEMBER_KEY + id) === 'yes'
  } catch {
    return false
  }
}

/** The model that a grown-up has to open first, if any. Nothing of it may show or run before. */
export const toCheck = computed<ModelPack | null>(() => {
  const ok = opened.value
  if (place.value !== 'code') return null
  for (const id of modelsOf(route.value)) {
    const pack = getPack(id)
    if (pack && isTesting(pack) && !ok.includes(id) && !neverAsk(id)) return pack
  }
  return null
})

/**
 * The model in a program of one's own, such as an imported file, that a grown-up has to open for
 * good first ("Don't ask again"). Free play itself offers no model blocks.
 */
export function needsGrownUp(program: Program): ModelPack | null {
  const types = new Set(allBlocks(program).map((b) => b.type))
  const uses = (pack: ModelPack) =>
    [...(pack.blocks ?? []), ...pack.composites].some((b) => types.has(b.type))
  return modelsThatAre('testing').find((p) => uses(p) && !neverAsk(p.id)) ?? null
}

/** The sum was right. */
export function openTesting(id: string, remember: boolean) {
  if (remember) {
    remembered.add(id)
    try {
      localStorage.setItem(REMEMBER_KEY + id, 'yes')
    } catch {
      // Storage full or blocked: remembered for this visit only.
    }
  }
  if (!opened.peek().includes(id)) opened.value = [...opened.peek(), id]
}

// Leaving a model closes it. Connect, and the help behind it, are part of playing: they lead back.
effect(() => {
  const at = place.value
  const here = modelsOf(route.value)
  let keep: readonly string[] = []
  if (page.value === 'app') {
    if (at === 'code') keep = opened.peek().filter((id) => here.includes(id))
    else if (at === 'connect' || at === 'grownups') keep = opened.peek()
  }
  if (keep.length !== opened.peek().length) opened.value = keep
})
// The browser can bring the whole page back as it was: that is coming from outside too.
addEventListener('pageshow', (e) => {
  if (e.persisted) opened.value = []
})
