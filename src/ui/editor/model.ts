// Pure program edits for the block editor. Every function returns a new Program and keeps the
// invariants parseProgram checks: a strip starts with its trigger, triggers sit only there,
// loops hold no triggers and no strip is empty.
import { getBlockDef, normalizeParams } from '../../program/blocks'
import { newId, type Block, type Params, type Program, type Strip } from '../../program/types'

/** Where a block goes: a strip, the loop that holds it (null = the strip itself) and an index. */
export interface Slot {
  stripId: string
  parentId: string | null
  index: number
}

export interface Found {
  strip: Strip
  /** The loop block holding it, or null at the top of the strip. */
  parent: Block | null
  list: Block[]
  index: number
  block: Block
}

export const isTriggerType = (type: string) => getBlockDef(type)?.isTrigger === true
export const isLoopType = (type: string) => getBlockDef(type)?.hasChildren === true

/** A new block of a type with its default params (and an empty body for loops). */
export function createBlock(type: string): Block {
  const def = getBlockDef(type)
  let params: Params = {}
  if (def) {
    const p = normalizeParams(def, {})
    if (typeof p !== 'string') params = p
  }
  const block: Block = { id: newId('b'), type, params }
  if (def?.hasChildren) block.children = []
  return block
}

/** A deep copy with new ids, for duplicating. */
export function cloneWithFreshIds(block: Block): Block {
  const copy: Block = { id: newId('b'), type: block.type, params: { ...block.params } }
  if (block.children) copy.children = block.children.map(cloneWithFreshIds)
  return copy
}

export function findBlock(program: Program, id: string): Found | null {
  for (const strip of program.strips) {
    const hit = findIn(strip, strip.blocks, null, id)
    if (hit) return hit
  }
  return null
}

function findIn(strip: Strip, list: Block[], parent: Block | null, id: string): Found | null {
  for (let i = 0; i < list.length; i++) {
    const b = list[i]!
    if (b.id === id) return { strip, parent, list, index: i, block: b }
    if (b.children) {
      const hit = findIn(strip, b.children, b, id)
      if (hit) return hit
    }
  }
  return null
}

/** Maps every list in a block tree; `fn` gets each list (top first) and its parent loop. */
function mapLists(
  blocks: Block[],
  parent: Block | null,
  fn: (list: Block[], parent: Block | null) => Block[],
): Block[] {
  const mapped = fn(blocks, parent).map((b) =>
    b.children ? { ...b, children: mapLists(b.children, b, fn) } : b,
  )
  return mapped
}

const replaceStrip = (program: Program, id: string, f: (s: Strip) => Strip | null): Program => ({
  ...program,
  strips: program.strips.flatMap((s) => {
    if (s.id !== id) return [s]
    const next = f(s)
    return next ? [next] : []
  }),
})

/**
 * Takes a block out of the program. Taking a strip's trigger removes the whole strip.
 * Returns the program unchanged and `block: null` if the id is unknown.
 */
export function removeBlock(
  program: Program,
  id: string,
): { program: Program; block: Block | null } {
  const hit = findBlock(program, id)
  if (!hit) return { program, block: null }
  if (!hit.parent && hit.index === 0) {
    return { program: deleteStrip(program, hit.strip.id), block: hit.block }
  }
  const next = replaceStrip(program, hit.strip.id, (s) => ({
    ...s,
    blocks: mapLists(s.blocks, null, (list) => list.filter((b) => b.id !== id)),
  }))
  return { program: next, block: hit.block }
}

/** True if the slot can take this block: no triggers in strips, the parent must be a loop. */
export function canInsert(program: Program, slot: Slot, block: Block): boolean {
  if (isTriggerType(block.type)) return false
  const strip = program.strips.find((s) => s.id === slot.stripId)
  if (!strip) return false
  if (slot.parentId === null) return true
  if (slot.parentId === block.id || containsId(block, slot.parentId)) return false
  const hit = findBlock(program, slot.parentId)
  return !!hit && hit.strip.id === strip.id && isLoopType(hit.block.type)
}

const containsId = (b: Block, id: string): boolean =>
  !!b.children?.some((c) => c.id === id || containsId(c, id))

/** Inserts a block at a slot. Returns the program unchanged if the slot cannot take it. */
export function insertBlock(program: Program, slot: Slot, block: Block): Program {
  if (!canInsert(program, slot, block)) return program
  return replaceStrip(program, slot.stripId, (s) => {
    if (slot.parentId === null) {
      const index = clamp(slot.index, 1, s.blocks.length)
      const blocks = [...s.blocks]
      blocks.splice(index, 0, block)
      return { ...s, blocks }
    }
    return {
      ...s,
      blocks: mapLists(s.blocks, null, (list) =>
        list.map((b) => {
          if (b.id !== slot.parentId) return b
          const children = [...(b.children ?? [])]
          children.splice(clamp(slot.index, 0, children.length), 0, block)
          return { ...b, children }
        }),
      ),
    }
  })
}

/** Moves a block to a slot (indices refer to the program without the moved block). */
export function moveBlock(program: Program, id: string, slot: Slot): Program {
  const { program: without, block } = removeBlock(program, id)
  if (!block || isTriggerType(block.type)) return program
  const next = insertBlock(without, slot, block)
  return next === without ? program : next
}

/**
 * Moves a block one place along its strip, -1 to the left or 1 to the right, the way a child
 * reads it: a loop next to it takes it in, and at the end of a loop it comes out. Returns the
 * program unchanged where it can go no further.
 */
export function stepBlock(program: Program, id: string, dir: -1 | 1): Program {
  const hit = findBlock(program, id)
  if (!hit) return program
  const { strip, parent, list, index } = hit
  const stripId = strip.id
  const beside = list[index + dir]
  if (beside && isTriggerType(beside.type)) return program
  if (beside?.children)
    return moveBlock(program, id, {
      stripId,
      parentId: beside.id,
      index: dir > 0 ? 0 : beside.children.length,
    })
  if (beside)
    return moveBlock(program, id, { stripId, parentId: parent?.id ?? null, index: index + dir })
  const out = parent && findBlock(program, parent.id)
  if (!out) return program
  return moveBlock(program, id, {
    stripId,
    parentId: out.parent?.id ?? null,
    index: out.index + (dir > 0 ? 1 : 0),
  })
}

/** Moves a block to the end of the strip above (-1) or below (1), as they lie on the canvas. */
export function changeStrip(program: Program, id: string, dir: -1 | 1): Program {
  const hit = findBlock(program, id)
  if (!hit) return program
  const rows = [...program.strips].sort((a, b) => a.y - b.y || a.x - b.x)
  const to = rows[rows.indexOf(hit.strip) + dir]
  if (!to) return program
  return moveBlock(program, id, { stripId: to.id, parentId: null, index: to.blocks.length })
}

const sameParams = (a: Params, b: Params) => {
  const keys = Object.keys(a)
  return (
    keys.length === Object.keys(b).length &&
    keys.every((k) => k in b && JSON.stringify(a[k]) === JSON.stringify(b[k]))
  )
}

/** The same program when nothing changes, so there is nothing to undo or save. */
export function updateParams(program: Program, id: string, params: Params): Program {
  const hit = findBlock(program, id)
  if (!hit) return program
  const def = getBlockDef(hit.block.type)
  let merged: Params = { ...hit.block.params, ...params }
  if (def) {
    const n = normalizeParams(def, merged)
    if (typeof n === 'string') return program
    merged = n
  }
  if (sameParams(hit.block.params, merged)) return program
  return replaceStrip(program, hit.strip.id, (s) => ({
    ...s,
    blocks: mapLists(s.blocks, null, (list) =>
      list.map((b) => (b.id === id ? { ...b, params: merged } : b)),
    ),
  }))
}

/** Starts a new strip with a trigger block. Non-trigger blocks cannot start a strip. */
export function addStrip(program: Program, x: number, y: number, trigger: Block): Program {
  if (!isTriggerType(trigger.type)) return program
  const strip: Strip = { id: newId('s'), x: Math.round(x), y: Math.round(y), blocks: [trigger] }
  return { ...program, strips: [...program.strips, strip] }
}

export function moveStrip(program: Program, id: string, x: number, y: number): Program {
  return replaceStrip(program, id, (s) => ({ ...s, x: Math.round(x), y: Math.round(y) }))
}

export function deleteStrip(program: Program, id: string): Program {
  return replaceStrip(program, id, () => null)
}

/** Brings a strip to the end of the list so it draws on top. */
export function raiseStrip(program: Program, id: string): Program {
  const s = program.strips.find((x) => x.id === id)
  if (!s || program.strips[program.strips.length - 1] === s) return program
  return { ...program, strips: [...program.strips.filter((x) => x !== s), s] }
}

/** A program with one Play strip, for a fresh start. */
export function starterProgram(): Program {
  return {
    version: 1,
    strips: [{ id: newId('s'), x: 80, y: 80, blocks: [createBlock('start')] }],
  }
}

export const countBlocks = (blocks: readonly Block[]): number =>
  blocks.reduce((n, b) => n + 1 + (b.children ? countBlocks(b.children) : 0), 0)

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))

// --- block limits --------------------------------------------------------------

/** How many blocks of a type may be on the canvas, by type. Absent types are unlimited. */
export type Limits = Readonly<Record<string, number>>

/** How many blocks of each type the blocks hold, loop bodies included. */
export function countTypes(blocks: readonly Block[], into = new Map<string, number>()) {
  for (const b of blocks) {
    into.set(b.type, (into.get(b.type) ?? 0) + 1)
    if (b.children) countTypes(b.children, into)
  }
  return into
}

const programCounts = (program: Program) => {
  const counts = new Map<string, number>()
  for (const s of program.strips) countTypes(s.blocks, counts)
  return counts
}

/** How many more blocks of each limited type can be placed (never below 0). */
export function blocksLeft(program: Program, limits: Limits): Record<string, number> {
  const counts = programCounts(program)
  const out: Record<string, number> = {}
  for (const [type, limit] of Object.entries(limits))
    out[type] = Math.max(0, limit - (counts.get(type) ?? 0))
  return out
}

/** True when adding these blocks (and their loop bodies) keeps every limited type in its limit. */
export function fitsLimits(program: Program, limits: Limits, adding: readonly Block[]): boolean {
  const add = countTypes(adding)
  if (![...add.keys()].some((type) => type in limits)) return true
  const counts = programCounts(program)
  for (const [type, n] of add) {
    const limit = limits[type]
    if (limit !== undefined && (counts.get(type) ?? 0) + n > limit) return false
  }
  return true
}
