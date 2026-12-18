// The model in progress: which one to go on with, and what comes next there.
import { signal } from '@preact/signals'
import { gateOpen, MODEL_PACKS, requiredPack } from './packs'
import { nextMilestone, packComplete, progressOf } from './progress'
import type { Milestone, ModelPack } from './types'

export const LAST_MODEL_KEY = 'motorblock.lastModel'

function stored(): string | null {
  try {
    return localStorage.getItem(LAST_MODEL_KEY)
  } catch {
    return null
  }
}

/** The model whose activity was opened last. */
export const lastModel = signal<string | null>(stored())

export function rememberModel(id: string) {
  if (lastModel.peek() === id) return
  lastModel.value = id
  try {
    localStorage.setItem(LAST_MODEL_KEY, id)
  } catch {
    // Storage full or blocked: remembered for this visit only.
  }
}

/** First steps come before this model: not done, not skipped, and the model is not built yet. */
export const needsFirstSteps = (pack: ModelPack): boolean =>
  !gateOpen(pack) && !progressOf(pack.id).value.allOpen

/** What to do next in a model; a required stage (First steps) comes first. Reads signals. */
export function nextStep(pack: ModelPack): Milestone | null {
  const stage = requiredPack(pack)
  return stage && needsFirstSteps(pack)
    ? nextMilestone(stage, progressOf(stage.id).value)
    : nextMilestone(pack, progressOf(pack.id).value)
}

/** How far a model is. Free play and activities that come later do not count. */
export function countDone(pack: ModelPack): { done: number; total: number } {
  const p = progressOf(pack.id).value
  const counted = pack.milestones.filter((m) => !m.freePlay && !m.comingLater)
  return { done: counted.filter((m) => p.done.includes(m.id)).length, total: counted.length }
}

export type Stage = 'new' | 'started' | 'finished'

function stageOf(pack: ModelPack): Stage {
  const p = progressOf(pack.id).value
  if (packComplete(pack, p)) return 'finished'
  return p.built.length || p.done.length || pack.id === lastModel.value ? 'started' : 'new'
}

/**
 * The model to go on with: the one opened last if it is not finished, else another one that was
 * started, else the finished one; the first model when nothing was started. Reads signals.
 */
export function currentModel(): { pack: ModelPack; stage: Stage } {
  const all = MODEL_PACKS.map((pack) => ({ pack, stage: stageOf(pack) }))
  const last = all.filter((x) => x.pack.id === lastModel.value)
  const byAge = [...last, ...all]
  return (
    byAge.find((x) => x.stage === 'started') ?? byAge.find((x) => x.stage === 'finished') ?? all[0]!
  )
}
