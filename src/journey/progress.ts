// Journey progress per model, kept in localStorage (`motorblock.journey.<model>`). Pure logic
// plus a small signal store; no DOM beyond localStorage.
import { signal, type Signal } from '@preact/signals'
import type { Milestone, ModelPack } from './types'

export interface Progress {
  /** Milestones whose build card was confirmed. */
  built: string[]
  /** Milestones whose activity goal was reached. */
  done: string[]
  /** The whole stage was skipped (for Getting started, by a child who already did it). */
  skipped?: boolean
  /** The model was built before: every stage that can be played is open. Nothing counts as done. */
  allOpen?: boolean
}

export type MilestoneState = 'done' | 'open' | 'locked' | 'later'

export const progressKey = (modelId: string) => `motorblock.journey.${modelId}`

export const emptyProgress = (): Progress => ({ built: [], done: [] })

const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []

/** Reads stored progress. Missing or damaged data counts as a fresh start. */
export function loadProgress(modelId: string): Progress {
  try {
    const raw = localStorage.getItem(progressKey(modelId))
    if (!raw) return emptyProgress()
    const data = JSON.parse(raw) as Record<keyof Progress, unknown>
    const p: Progress = { built: strings(data.built), done: strings(data.done) }
    if (data.skipped === true) p.skipped = true
    if (data.allOpen === true) p.allOpen = true
    return p
  } catch {
    return emptyProgress()
  }
}

function store(modelId: string, p: Progress) {
  try {
    localStorage.setItem(progressKey(modelId), JSON.stringify(p))
  } catch {
    // Storage full or blocked: progress lasts for this visit only.
  }
}

/** The milestone that must be done before this one, or null if it is open from the start. */
export function prerequisite(pack: ModelPack, m: Milestone): string | null {
  if (m.unlockAfter !== undefined) return m.unlockAfter
  const i = pack.milestones.indexOf(m)
  return i > 0 ? (pack.milestones[i - 1]?.id ?? null) : null
}

/**
 * A milestone's state. `gateOpen` is false while a required stage (Getting started) is
 * neither done nor skipped; it keeps the pack's first milestones locked.
 */
export function milestoneState(
  pack: ModelPack,
  p: Progress,
  id: string,
  gateOpen = true,
): MilestoneState {
  const m = pack.milestones.find((x) => x.id === id)
  if (!m) return 'locked'
  if (m.comingLater) return 'later'
  if (p.done.includes(id)) return 'done'
  // A skipped stage stays open for anyone who wants to do it after all.
  if (p.skipped || p.allOpen) return 'open'
  const before = prerequisite(pack, m)
  if (before === null) return gateOpen ? 'open' : 'locked'
  return p.done.includes(before) ? 'open' : 'locked'
}

export const isUnlocked = (pack: ModelPack, p: Progress, id: string, gateOpen = true) => {
  const s = milestoneState(pack, p, id, gateOpen)
  return s === 'open' || s === 'done'
}

/** Every milestone that counts (not free play, not coming later) is done, or it was skipped. */
export function packComplete(pack: ModelPack, p: Progress): boolean {
  if (p.skipped) return true
  return pack.milestones.every((m) => m.freePlay || m.comingLater || p.done.includes(m.id))
}

/** The first open milestone that is not done yet (what the path suggests next). */
export function nextMilestone(pack: ModelPack, p: Progress, gateOpen = true): Milestone | null {
  const open = (m: Milestone) => milestoneState(pack, p, m.id, gateOpen) === 'open'
  return (
    pack.milestones.find((m) => open(m) && !m.freePlay) ??
    pack.milestones.find((m) => open(m)) ??
    null
  )
}

/** What to do first to open a locked milestone: the earliest one before it that can be played. */
export function firstToDo(pack: ModelPack, p: Progress, id: string): Milestone | null {
  let m = pack.milestones.find((x) => x.id === id)
  for (const seen = new Set<string>(); m && !seen.has(m.id);) {
    if (milestoneState(pack, p, m.id) === 'open') return m
    seen.add(m.id)
    const before = prerequisite(pack, m)
    m = pack.milestones.find((x) => x.id === before)
  }
  return nextMilestone(pack, p)
}

const withItem = (list: string[], id: string) => (list.includes(id) ? list : [...list, id])

/** "Mine is already built": opens every stage and marks none of them. Tapped again, it is undone. */
export function toggleAllOpen({ allOpen, ...p }: Progress): Progress {
  return allOpen ? p : { ...p, allOpen: true }
}

export const markBuilt = (p: Progress, id: string): Progress => ({
  ...p,
  built: withItem(p.built, id),
})
export const markDone = (p: Progress, id: string): Progress => ({
  ...p,
  built: withItem(p.built, id),
  done: withItem(p.done, id),
})

// --- signal store -------------------------------------------------------------

const cache = new Map<string, Signal<Progress>>()

/** Live progress for a model; writes go to localStorage. */
export function progressOf(modelId: string): Signal<Progress> {
  let s = cache.get(modelId)
  if (!s) {
    s = signal(loadProgress(modelId))
    cache.set(modelId, s)
  }
  return s
}

export function updateProgress(modelId: string, f: (p: Progress) => Progress) {
  const s = progressOf(modelId)
  const next = f(s.value)
  if (next === s.value) return
  s.value = next
  store(modelId, next)
}

export function resetProgress(modelId: string) {
  const s = progressOf(modelId)
  s.value = emptyProgress()
  try {
    localStorage.removeItem(progressKey(modelId))
  } catch {
    // ignore
  }
}

/** For tests: forget cached signals. */
export function clearProgressCache() {
  cache.clear()
}
