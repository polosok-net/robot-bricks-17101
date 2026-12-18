import { signal } from '@preact/signals'
import { beforeEach, expect, test, vi } from 'vitest'
import type { Program } from '../../program/types'
import { EditHistory } from './history'
import {
  addStrip,
  createBlock,
  deleteStrip,
  insertBlock,
  moveBlock,
  moveStrip,
  raiseStrip,
  removeBlock,
  starterProgram,
  updateParams,
} from './model'

const program = signal<Program>(starterProgram())
let h: EditHistory
const save = vi.fn()

/** A strip with a start block, a wait and a motor. */
const strip = () => program.value.strips[0]!
const at = (index: number) => ({ stripId: strip().id, parentId: null, index })

beforeEach(() => {
  let p = starterProgram()
  const slot = { stripId: p.strips[0]!.id, parentId: null }
  p = insertBlock(p, { ...slot, index: 1 }, createBlock('wait'))
  p = insertBlock(p, { ...slot, index: 2 }, createBlock('motorRun'))
  program.value = p
  h = new EditHistory(program)
  h.onEdit = save
  save.mockClear()
})

const edits: [string, () => Program][] = [
  ['adding a block', () => insertBlock(program.value, at(1), createBlock('led'))],
  ['adding a strip', () => addStrip(program.value, 10, 200, createBlock('start'))],
  ['moving a block', () => moveBlock(program.value, strip().blocks[1]!.id, at(2))],
  ['moving a strip', () => moveStrip(program.value, strip().id, 300, 40)],
  ['deleting a block', () => removeBlock(program.value, strip().blocks[2]!.id).program],
  ['deleting a whole strip', () => deleteStrip(program.value, strip().id)],
  ['a setting', () => updateParams(program.value, strip().blocks[1]!.id, { seconds: 4 })],
]
test.each(edits)('takes back %s, and the result is saved', (_, make) => {
  const before = program.value
  expect(h.canUndo.value).toBe(false)
  h.edit(make())
  expect(program.value).not.toEqual(before)
  expect(h.canUndo.value).toBe(true)
  h.undo()
  expect(program.value).toBe(before)
  expect(h.canUndo.value).toBe(false)
  expect(save).toHaveBeenLastCalledWith(before)
})

test('goes several steps back, over a deleted strip too, and then does nothing more', () => {
  const states = [program.value]
  for (const [, make] of edits.filter(([name]) => !name.startsWith('deleting a whole'))) {
    h.edit(make())
    states.push(program.value)
  }
  h.edit(deleteStrip(program.value, strip().id))
  for (const s of states.reverse()) {
    h.undo()
    expect(program.value).toBe(s)
  }
  h.undo()
  expect(program.value).toBe(states[states.length - 1])
})

test('one drag of a slider is one step; the next drag is another', () => {
  const id = strip().blocks[1]!.id
  const before = program.value
  const drag = (...values: number[]) => {
    for (const seconds of values) h.edit(updateParams(program.value, id, { seconds }), id)
    h.seal()
  }
  drag(2, 3, 4)
  const after = program.value
  drag(5, 6)
  h.undo()
  expect(program.value).toBe(after)
  h.undo()
  expect(program.value).toBe(before)
})

test('dragging a strip is one step, though it comes to the front first', () => {
  h.edit(addStrip(program.value, 10, 200, createBlock('start')))
  const before = program.value
  const id = strip().id
  h.hold(raiseStrip(program.value, id))
  h.undo() // not in the middle of a drag
  expect(program.value.strips[1]!.id).toBe(id)
  h.edit(moveStrip(program.value, id, 50, 60))
  h.undo()
  expect(program.value).toBe(before)

  h.hold(raiseStrip(program.value, id))
  h.release()
  expect(program.value).toBe(before)
  h.undo()
  expect(program.value.strips).toHaveLength(1)
})

test('an edit that changes nothing is no step', () => {
  h.edit(program.value)
  expect(h.canUndo.value).toBe(false)
  expect(save).not.toHaveBeenCalled()
})

test('keeps enough steps for a long session', () => {
  for (let i = 0; i < 300; i++) h.edit(insertBlock(program.value, at(1), createBlock('led')))
  let n = 0
  while (h.canUndo.value) {
    h.undo()
    n++
  }
  expect(n).toBe(100)
})
