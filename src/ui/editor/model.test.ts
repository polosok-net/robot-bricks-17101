import { describe, expect, it } from 'vitest'
import { parseProgram, serializeProgram, type Block, type Program } from '../../program/types'
import {
  BADGE_H,
  EMPTY_BODY,
  findDropTarget,
  layoutStrip,
  LOOP_L,
  LOOP_R,
  PILL_W,
  TILE,
  withGap,
} from './layout'
import {
  addStrip,
  blocksLeft,
  changeStrip,
  cloneWithFreshIds,
  countTypes,
  createBlock,
  deleteStrip,
  findBlock,
  fitsLimits,
  insertBlock,
  moveBlock,
  moveStrip,
  removeBlock,
  starterProgram,
  stepBlock,
  updateParams,
} from './model'

const blk = (id: string, type: string, children?: Block[]): Block => ({
  id,
  type,
  params: {},
  ...(children ? { children } : {}),
})

function sample(): Program {
  return {
    version: 1,
    strips: [
      {
        id: 's1',
        x: 100,
        y: 100,
        blocks: [
          blk('t1', 'start'),
          blk('m1', 'motorRun'),
          blk('r1', 'repeat', [blk('w1', 'wait')]),
          blk('l1', 'led'),
        ],
      },
      { id: 's2', x: 100, y: 400, blocks: [blk('t2', 'onTilt'), blk('w2', 'wait')] },
    ],
  }
}

/** Every edit must still pass the loader's checks. */
const valid = (p: Program) => {
  const r = parseProgram(serializeProgram(p))
  expect(r.ok, r.ok ? '' : r.error).toBe(true)
}

const ids = (blocks: Block[]) => blocks.map((b) => b.id)

describe('program edits', () => {
  it('creates blocks with default params and loop bodies', () => {
    const m = createBlock('motorTime')
    expect(m.params).toEqual({ port: 'A', seconds: 1, speed: 50 })
    expect(createBlock('repeat').children).toEqual([])
    expect(createBlock('wait').children).toBeUndefined()
  })

  it('inserts at the top level, never before the trigger', () => {
    const p = insertBlock(sample(), { stripId: 's1', parentId: null, index: 0 }, blk('n', 'wait'))
    expect(ids(p.strips[0]!.blocks)).toEqual(['t1', 'n', 'm1', 'r1', 'l1'])
    valid(p)
  })

  it('inserts into a loop body', () => {
    const p = insertBlock(sample(), { stripId: 's1', parentId: 'r1', index: 1 }, blk('n', 'led'))
    expect(ids(findBlock(p, 'r1')!.block.children!)).toEqual(['w1', 'n'])
    valid(p)
  })

  it('refuses triggers inside strips and loops into themselves', () => {
    const s = sample()
    expect(insertBlock(s, { stripId: 's1', parentId: null, index: 2 }, blk('x', 'onTilt'))).toBe(s)
    const loop = findBlock(s, 'r1')!.block
    const { program: without } = removeBlock(s, 'r1')
    expect(insertBlock(without, { stripId: 's1', parentId: 'r1', index: 0 }, loop)).toBe(without)
    expect(insertBlock(s, { stripId: 's1', parentId: 'm1', index: 0 }, blk('x', 'wait'))).toBe(s)
  })

  it('moves blocks within and between strips and in and out of loops', () => {
    let p = moveBlock(sample(), 'l1', { stripId: 's1', parentId: null, index: 1 })
    expect(ids(p.strips[0]!.blocks)).toEqual(['t1', 'l1', 'm1', 'r1'])
    p = moveBlock(p, 'm1', { stripId: 's2', parentId: null, index: 2 })
    expect(ids(p.strips[1]!.blocks)).toEqual(['t2', 'w2', 'm1'])
    p = moveBlock(p, 'w1', { stripId: 's2', parentId: null, index: 1 })
    expect(findBlock(p, 'r1')!.block.children).toEqual([])
    p = moveBlock(p, 'l1', { stripId: 's1', parentId: 'r1', index: 0 })
    expect(ids(findBlock(p, 'r1')!.block.children!)).toEqual(['l1'])
    valid(p)
  })

  it('removing a trigger removes its strip', () => {
    const { program, block } = removeBlock(sample(), 't2')
    expect(block?.id).toBe('t2')
    expect(program.strips.map((s) => s.id)).toEqual(['s1'])
    valid(program)
  })

  it('removes a nested block', () => {
    const { program, block } = removeBlock(sample(), 'w1')
    expect(block?.id).toBe('w1')
    expect(findBlock(program, 'r1')!.block.children).toEqual([])
    expect(removeBlock(program, 'nope').block).toBeNull()
  })

  it('adds, moves and deletes strips', () => {
    let p = addStrip(sample(), 10.4, 20.6, createBlock('onColor'))
    expect(p.strips).toHaveLength(3)
    expect(p.strips[2]).toMatchObject({ x: 10, y: 21 })
    expect(addStrip(p, 0, 0, createBlock('wait'))).toBe(p)
    p = moveStrip(p, 's1', 5, 6)
    expect(p.strips[0]).toMatchObject({ x: 5, y: 6 })
    p = deleteStrip(p, 's2')
    expect(p.strips.map((s) => s.id)).not.toContain('s2')
    valid(p)
  })

  it('updates and clamps params', () => {
    const p = updateParams(sample(), 'm1', { speed: 500 })
    expect(findBlock(p, 'm1')!.block.params.speed).toBe(100)
    expect(updateParams(p, 'm1', { port: 'Z' })).toBe(p)
  })

  it('a param that stays as it is changes nothing, so there is nothing to undo', () => {
    const p = updateParams(sample(), 'm1', { speed: 100 })
    expect(updateParams(p, 'm1', { speed: 100 })).toBe(p)
    expect(updateParams(p, 'm1', { speed: 500 })).toBe(p) // past the end of the slider
    expect(updateParams(p, 'm1', { speed: 90 })).not.toBe(p)
  })

  it('clones with fresh ids', () => {
    const loop = findBlock(sample(), 'r1')!.block
    const c = cloneWithFreshIds(loop)
    expect(c.id).not.toBe('r1')
    expect(c.children![0]!.id).not.toBe('w1')
    expect(c.children![0]!.type).toBe('wait')
  })

  it('makes a valid starter program', () => valid(starterProgram()))
})

describe('layout', () => {
  it('lays a strip out left to right with a wider loop', () => {
    const l = layoutStrip(sample().strips[0]!)
    const at = (id: string) => l.boxes.find((b) => b.id === id)!
    expect(at('t1')).toMatchObject({ x: 0, w: PILL_W, kind: 'trigger' })
    expect(at('m1')).toMatchObject({ x: PILL_W, w: TILE })
    expect(at('r1')).toMatchObject({ x: PILL_W + TILE, kind: 'loop', w: LOOP_L + TILE + LOOP_R })
    expect(at('w1')).toMatchObject({ x: PILL_W + TILE + LOOP_L, depth: 1, parentId: 'r1' })
    expect(at('l1').x).toBe(PILL_W + TILE + LOOP_L + TILE + LOOP_R)
    expect(l.width).toBe(PILL_W + 3 * TILE + LOOP_L + LOOP_R)
    expect(l.top).toBeLessThan(0)
    expect(l.bottom).toBeGreaterThan(TILE + BADGE_H - 1)
  })

  it('draws a loop before its children', () => {
    const l = layoutStrip(sample().strips[0]!)
    const order = l.boxes.map((b) => b.id)
    expect(order.indexOf('r1')).toBeLessThan(order.indexOf('w1'))
  })

  it('gives an empty loop room for one block', () => {
    const l = layoutStrip({ blocks: [blk('t', 'start'), blk('r', 'forever', [])] })
    expect(l.boxes[1]!.w).toBe(LOOP_L + EMPTY_BODY + LOOP_R)
  })

  it('opens a gap at a slot', () => {
    const p = withGap(sample(), { stripId: 's1', parentId: null, index: 2 }, 80)
    expect(ids(p.strips[0]!.blocks)).toEqual(['t1', 'm1', '__gap', 'r1', 'l1'])
    const q = withGap(sample(), { stripId: 's1', parentId: 'r1', index: 0 }, 80)
    expect(ids(findBlock(q, 'r1')!.block.children!)).toEqual(['__gap', 'w1'])
  })
})

describe('drop target', () => {
  const p = sample()
  const cy = 100 + TILE / 2

  it('returns null on empty canvas', () => {
    expect(findDropTarget(p, { x: 1500, y: cy })).toBeNull()
    expect(findDropTarget(p, { x: 200, y: 260 })).toBeNull()
  })

  it('never drops before the trigger', () => {
    expect(findDropTarget(p, { x: 105, y: cy })).toEqual({
      stripId: 's1',
      parentId: null,
      index: 1,
    })
  })

  it('picks the slot by the nearest block midpoint', () => {
    const mStart = 100 + PILL_W
    expect(findDropTarget(p, { x: mStart + 30, y: cy })).toMatchObject({ index: 1 })
    expect(findDropTarget(p, { x: mStart + 50, y: cy })).toMatchObject({ index: 2 })
  })

  it('appends after the last block', () => {
    const l = layoutStrip(p.strips[0]!)
    expect(findDropTarget(p, { x: 100 + l.width + 30, y: cy })).toEqual({
      stripId: 's1',
      parentId: null,
      index: 4,
    })
  })

  it('drops into a loop body', () => {
    const bodyX = 100 + PILL_W + TILE + LOOP_L
    expect(findDropTarget(p, { x: bodyX + 10, y: cy })).toEqual({
      stripId: 's1',
      parentId: 'r1',
      index: 0,
    })
    expect(findDropTarget(p, { x: bodyX + 60, y: cy })).toEqual({
      stripId: 's1',
      parentId: 'r1',
      index: 1,
    })
  })

  it('chooses the nearer of two strips', () => {
    expect(findDropTarget(p, { x: 260, y: 400 + TILE / 2 })).toMatchObject({ stripId: 's2' })
  })
})

describe('block limits', () => {
  const limits = { start: 1, wait: 2, led: 1 }

  it('counts blocks by type, loop bodies included', () => {
    const counts = countTypes(sample().strips.flatMap((s) => s.blocks))
    expect(Object.fromEntries(counts)).toEqual({
      start: 1,
      motorRun: 1,
      repeat: 1,
      wait: 2,
      led: 1,
      onTilt: 1,
    })
  })

  it('says how many are left, never below zero, and only for limited types', () => {
    expect(blocksLeft(sample(), limits)).toEqual({ start: 0, wait: 0, led: 0 })
    expect(blocksLeft(sample(), { wait: 5, motorRun: 0 })).toEqual({ wait: 3, motorRun: 0 })
    expect(blocksLeft({ version: 1, strips: [] }, limits)).toEqual({ start: 1, wait: 2, led: 1 })
  })

  it('refuses a block over its limit and allows unlimited ones', () => {
    const p = sample()
    expect(fitsLimits(p, limits, [blk('x', 'start')])).toBe(false)
    expect(fitsLimits(p, limits, [blk('x', 'motorRun')])).toBe(true)
    expect(fitsLimits(p, {}, [blk('x', 'start')])).toBe(true)
  })

  it('counts the body of a duplicated loop', () => {
    const p = sample()
    const loop = findBlock(p, 'r1')!.block
    expect(fitsLimits(p, { wait: 3 }, [loop])).toBe(true)
    expect(fitsLimits(p, { wait: 2 }, [loop])).toBe(false)
    expect(fitsLimits(p, { repeat: 1 }, [cloneWithFreshIds(loop)])).toBe(false)
  })

  it('frees a place when a block is deleted', () => {
    const p = removeBlock(sample(), 'l1').program
    expect(blocksLeft(p, limits).led).toBe(1)
    expect(fitsLimits(p, limits, [blk('x', 'led')])).toBe(true)
    // Deleting a strip's trigger takes the whole strip, so its blocks free up too.
    const q = removeBlock(sample(), 't2').program
    expect(blocksLeft(q, limits).wait).toBe(1)
  })

  it('allows several blocks at once only if all of them fit', () => {
    const p: Program = { version: 1, strips: [] }
    expect(fitsLimits(p, limits, [blk('a', 'start'), blk('b', 'led')])).toBe(true)
    expect(fitsLimits(p, limits, [blk('a', 'led'), blk('b', 'led')])).toBe(false)
  })
})

describe('moving a block without dragging', () => {
  /** A strip as text, loops in brackets. */
  const show = (blocks: readonly Block[]): string =>
    blocks.map((b) => (b.children ? `${b.id}(${show(b.children)})` : b.id)).join(' ')
  const line = (p: Program, i = 0) => show(p.strips[i]!.blocks)

  it('goes through every place of the strip, into and out of a loop', () => {
    let p = sample()
    const seen = [line(p)]
    for (let i = 0; i < 5; i++) {
      p = stepBlock(p, 'm1', 1)
      valid(p)
      seen.push(line(p))
    }
    expect(seen).toEqual([
      't1 m1 r1(w1) l1',
      't1 r1(m1 w1) l1',
      't1 r1(w1 m1) l1',
      't1 r1(w1) m1 l1',
      't1 r1(w1) l1 m1',
      't1 r1(w1) l1 m1', // the end
    ])
    const back: string[] = []
    for (let i = 0; i < 5; i++) {
      p = stepBlock(p, 'm1', -1)
      valid(p)
      back.push(line(p))
    }
    expect(back).toEqual([...seen.slice(0, 4).reverse(), seen[0]])
  })

  it('never passes the start block, and moves a loop with what is in it', () => {
    const p = sample()
    expect(stepBlock(p, 't1', 1)).toBe(p)
    expect(stepBlock(p, 'm1', -1)).toBe(p)
    expect(line(stepBlock(p, 'r1', -1))).toBe('t1 r1(w1) m1 l1')
  })

  it('goes to the strip above or below', () => {
    const p = sample()
    const down = changeStrip(p, 'r1', 1)
    valid(down)
    expect(line(down)).toBe('t1 m1 l1')
    expect(line(down, 1)).toBe('t2 w2 r1(w1)')
    expect(changeStrip(p, 'r1', -1)).toBe(p)
    expect(changeStrip(p, 't2', -1)).toBe(p)
  })
})
