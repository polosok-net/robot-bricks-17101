// Geometry of strips in canvas units (pixels at zoom 1), and the drop target for a dragged
// block. Pure: rendering and hit-testing both use these numbers, never the DOM.
import type { Block, Program, Strip } from '../../program/types'
import { isLoopType, isTriggerType, type Slot } from './model'

/** A standard block is a TILE × TILE square. */
export const TILE = 80
/** The start pill of a strip. */
export const PILL_W = 104
/**
 * A loop's left cap (with its icon, and the part a child grabs) and right cap. The left cap is
 * a tile wide, so it stays a 56 px touch target at the smallest fit zoom, like a tile.
 */
export const LOOP_L = TILE
export const LOOP_R = 22
/** Frame thickness above and below a loop's body. */
export const LOOP_PAD = 12
/** Width of an empty loop body: room for one block. */
export const EMPTY_BODY = 72
/** Room under a block for its value badge. */
export const BADGE_H = 32

/** A placeholder that opens a gap where the dragged block would land. */
export const GAP_TYPE = '__gap'

export type BoxKind = 'trigger' | 'block' | 'loop' | 'gap'

export interface Box {
  id: string
  type: string
  kind: BoxKind
  /** Relative to the strip's origin. The centre line of every strip is y = TILE / 2. */
  x: number
  y: number
  w: number
  h: number
  /** 0 at the top of the strip, 1 inside one loop, … */
  depth: number
  parentId: string | null
  index: number
  block: Block
}

export interface StripLayout {
  boxes: Box[]
  width: number
  top: number
  /** Bottom edge including the value badges. */
  bottom: number
}

export const gapBlock = (w: number): Block => ({ id: GAP_TYPE, type: GAP_TYPE, params: { w } })

function kindOf(b: Block): BoxKind {
  if (b.type === GAP_TYPE) return 'gap'
  if (isTriggerType(b.type)) return 'trigger'
  if (isLoopType(b.type) || b.children) return 'loop'
  return 'block'
}

/** Lays a list of blocks from x; returns the width used. */
function layoutList(
  list: readonly Block[],
  x0: number,
  depth: number,
  parentId: string | null,
  out: Box[],
): { width: number; height: number } {
  let x = x0
  let height = TILE
  list.forEach((block, index) => {
    const kind = kindOf(block)
    if (kind === 'loop') {
      const slot = out.length
      out.push(null as unknown as Box) // the loop draws before its children
      const inner = layoutList(block.children ?? [], x + LOOP_L, depth + 1, block.id, out)
      const bodyW = Math.max(inner.width, EMPTY_BODY)
      const w = LOOP_L + bodyW + LOOP_R
      const h = inner.height + 2 * LOOP_PAD
      out[slot] = {
        id: block.id,
        type: block.type,
        kind,
        x,
        y: TILE / 2 - h / 2,
        w,
        h,
        depth,
        parentId,
        index,
        block,
      }
      x += w
      height = Math.max(height, h)
      return
    }
    const w = kind === 'gap' ? Number(block.params.w) || TILE : kind === 'trigger' ? PILL_W : TILE
    out.push({
      id: block.id,
      type: block.type,
      kind,
      x,
      y: 0,
      w,
      h: TILE,
      depth,
      parentId,
      index,
      block,
    })
    x += w
  })
  return { width: x - x0, height }
}

export function layoutStrip(strip: Pick<Strip, 'blocks'>): StripLayout {
  const boxes: Box[] = []
  const { width, height } = layoutList(strip.blocks, 0, 0, null, boxes)
  const top = TILE / 2 - height / 2
  return { boxes, width, top, bottom: top + height + BADGE_H }
}

/** The width a block takes in a strip (loops grow with their contents). */
export function blockWidth(block: Block): number {
  return layoutList([block], 0, 0, null, []).width
}

/** Inserts a gap placeholder at a slot, for the insertion preview. */
export function withGap(program: Program, slot: Slot, w: number): Program {
  const gap = gapBlock(w)
  const put = (list: Block[], parentId: string | null): Block[] => {
    const out = list.map((b) => (b.children ? { ...b, children: put(b.children, b.id) } : b))
    if (parentId === slot.parentId) out.splice(Math.min(slot.index, out.length), 0, gap)
    return out
  }
  return {
    ...program,
    strips: program.strips.map((s) =>
      s.id === slot.stripId ? { ...s, blocks: put(s.blocks, null) } : s,
    ),
  }
}

/** How far around a strip a drop still counts as "into this strip". */
const REACH_X = 48
const REACH_Y = 40

/**
 * The slot a block dragged to `p` (canvas units, the centre of the dragged block) would drop
 * into, or null for empty canvas. `program` must not contain the dragged block.
 */
export function findDropTarget(
  program: Program,
  p: { x: number; y: number },
  layouts?: Map<string, StripLayout>,
): Slot | null {
  let best: { strip: Strip; layout: StripLayout; d: number } | null = null
  for (const strip of program.strips) {
    const layout = layouts?.get(strip.id) ?? layoutStrip(strip)
    const lx = p.x - strip.x
    const ly = p.y - strip.y
    if (lx < -REACH_X || lx > layout.width + TILE + REACH_X) continue
    if (ly < layout.top - REACH_Y || ly > layout.bottom + REACH_Y - BADGE_H / 2) continue
    const d = Math.abs(ly - TILE / 2)
    if (!best || d < best.d) best = { strip, layout, d }
  }
  if (!best) return null
  const lx = p.x - best.strip.x
  const ly = p.y - best.strip.y
  return slotIn(best.strip.id, best.layout.boxes, null, lx, ly)
}

function slotIn(
  stripId: string,
  boxes: readonly Box[],
  parentId: string | null,
  lx: number,
  ly: number,
): Slot {
  const level = boxes.filter((b) => b.parentId === parentId)
  const first = parentId === null ? 1 : 0
  for (const b of level) {
    if (b.kind === 'trigger') continue
    if (b.kind === 'loop') {
      const bodyX0 = b.x + LOOP_L - 10
      const bodyX1 = b.x + b.w - LOOP_R + 10
      if (lx >= bodyX0 && lx <= bodyX1 && ly >= b.y - 8 && ly <= b.y + b.h + 8) {
        return slotIn(stripId, boxes, b.id, lx, ly)
      }
    }
    if (lx < b.x + b.w / 2) return { stripId, parentId, index: Math.max(first, b.index) }
  }
  const last = level[level.length - 1]
  return { stripId, parentId, index: last ? Math.max(first, last.index + 1) : first }
}

/** The bounding box of the whole program, for "fit to screen". */
export function programBounds(
  program: Program,
): { x0: number; y0: number; x1: number; y1: number } | null {
  if (program.strips.length === 0) return null
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const s of program.strips) {
    const l = layoutStrip(s)
    x0 = Math.min(x0, s.x)
    y0 = Math.min(y0, s.y + l.top)
    x1 = Math.max(x1, s.x + l.width + 12)
    y1 = Math.max(y1, s.y + l.bottom)
  }
  return { x0, y0, x1, y1 }
}

/** A free spot under the existing strips for a new strip. */
export function nextStripPosition(program: Program): { x: number; y: number } {
  const b = programBounds(program)
  if (!b) return { x: 80, y: 80 }
  return { x: Math.max(40, b.x0), y: b.y1 + 40 }
}
