// Tutorial and goal checks: pure functions of the program and what happened. No DOM.
import { getBlockDef } from '../program/blocks'
import type { Block, Program } from '../program/types'
import type { Goal, Highlight, TutorialStep } from './types'

/** What the tutorial watches: the program and how many times Play was pressed. */
export interface TutorialSnapshot {
  program: Program
  plays: number
}

function walk(blocks: readonly Block[], f: (b: Block) => void) {
  for (const b of blocks) {
    f(b)
    if (b.children) walk(b.children, f)
  }
}

export function allBlocks(program: Program): Block[] {
  const out: Block[] = []
  for (const s of program.strips) walk(s.blocks, (b) => out.push(b))
  return out
}

export const countType = (program: Program, type: string) =>
  allBlocks(program).filter((b) => b.type === type).length

const sameParams = (a: Block['params'], b: Block['params']) => {
  const ka = Object.keys(a)
  if (ka.length !== Object.keys(b).length) return false
  return ka.every((k) => JSON.stringify(a[k]) === JSON.stringify(b[k]))
}

/**
 * True when the step's condition happened between `start` (when the step was shown) and `now`.
 * `tap` steps only move on with the Next button, so they are never done by themselves.
 */
export function stepDone(step: TutorialStep, start: TutorialSnapshot, now: TutorialSnapshot) {
  const w = step.advanceWhen
  if (w === 'tap') return false
  if (w === 'played') return now.plays > start.plays
  if (w === 'stripAdded') return now.program.strips.length > start.program.strips.length
  const [kind, type] = splitCondition(w)
  if (kind === 'blockPlaced') return countType(now.program, type) > countType(start.program, type)
  if (kind === 'paramSet') {
    const before = new Map(allBlocks(start.program).map((b) => [b.id, b]))
    return allBlocks(now.program).some((b) => {
      if (b.type !== type) return false
      const old = before.get(b.id)
      return !!old && !sameParams(old.params, b.params)
    })
  }
  return false
}

function splitCondition(w: string): [string, string] {
  const i = w.indexOf(':')
  return i < 0 ? [w, ''] : [w.slice(0, i), w.slice(i + 1)]
}

/** Every required block type is somewhere in the program. */
export function goalMet(goal: Goal | undefined, program: Program): boolean {
  if (!goal) return false
  const types = new Set(allBlocks(program).map((b) => b.type))
  return goal.requires.every((r) => types.has(r))
}

/**
 * CSS selectors for a highlight, best first. A palette block that is not in the open tray
 * category falls back to its category tab.
 */
export function highlightSelectors(h: Highlight | undefined, program: Program): string[] {
  if (!h) return []
  if (h === 'stripEnd' || h === 'lastStripEnd') {
    const s = h === 'stripEnd' ? program.strips[0] : program.strips[program.strips.length - 1]
    return s
      ? [`[data-tour="slot:${s.id}:${s.blocks.length}"]`]
      : ['[data-tour="category:trigger"]']
  }
  const [kind, type] = splitCondition(h)
  if (kind === 'block') return [`.ed-world [data-type="${type}"]`]
  if (kind === 'palette') {
    const cat = getBlockDef(type)?.category
    return [`[data-tour="${h}"]`, ...(cat ? [`[data-tour="category:${cat}"]`] : [])]
  }
  return [`[data-tour="${h}"]`]
}
