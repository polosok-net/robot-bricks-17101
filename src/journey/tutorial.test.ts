import { beforeAll, describe, expect, it } from 'vitest'
import { PROGRAM_VERSION, type Block, type Program } from '../program/types'
import { factory } from './models/factory'
import { installPack } from './packs'
import { countType, goalMet, highlightSelectors, stepDone } from './tutorial'
import type { TutorialStep } from './types'

let n = 0
const b = (type: string, params: Block['params'] = {}, children?: Block[]): Block => ({
  id: `${type}${++n}`,
  type,
  params,
  ...(children ? { children } : {}),
})
const prog = (...strips: Block[][]): Program => ({
  version: PROGRAM_VERSION,
  strips: strips.map((blocks, i) => ({ id: `s${i}`, x: 0, y: 0, blocks })),
})
const step = (advanceWhen: TutorialStep['advanceWhen']): TutorialStep => ({
  textKey: 'tutorial.next',
  advanceWhen,
})

beforeAll(() => installPack(factory))

describe('tutorial advance conditions', () => {
  const start = b('start')
  const base = prog([start])

  it('tap steps never advance by themselves', () => {
    expect(stepDone(step('tap'), { program: base, plays: 0 }, { program: base, plays: 3 })).toBe(
      false,
    )
  })

  it('played advances when Play was pressed since the step began', () => {
    const s = step('played')
    expect(stepDone(s, { program: base, plays: 1 }, { program: base, plays: 1 })).toBe(false)
    expect(stepDone(s, { program: base, plays: 1 }, { program: base, plays: 2 })).toBe(true)
  })

  it('blockPlaced counts blocks of the type, including inside loops', () => {
    const s = step('blockPlaced:factoryBelt')
    const before = prog([start, b('factoryBelt')])
    const same = prog([start, b('factoryBelt')])
    const more = prog([start, b('factoryBelt'), b('repeat', { count: 2 }, [b('factoryBelt')])])
    expect(stepDone(s, { program: before, plays: 0 }, { program: same, plays: 0 })).toBe(false)
    expect(stepDone(s, { program: before, plays: 0 }, { program: more, plays: 0 })).toBe(true)
    expect(countType(more, 'factoryBelt')).toBe(2)
  })

  it('paramSet needs a changed value on an existing block of the type', () => {
    const s = step('paramSet:factoryBelt')
    const belt = b('factoryBelt', { speed: 50, units: 1 })
    const before = prog([start, belt])
    const changed = prog([start, { ...belt, params: { speed: -75, units: 1 } }])
    const added = prog([start, belt, b('factoryBelt', { speed: 10, units: 1 })])
    expect(stepDone(s, { program: before, plays: 0 }, { program: before, plays: 0 })).toBe(false)
    expect(stepDone(s, { program: before, plays: 0 }, { program: added, plays: 0 })).toBe(false)
    expect(stepDone(s, { program: before, plays: 0 }, { program: changed, plays: 0 })).toBe(true)
  })

  it('stripAdded advances on a new strip', () => {
    const s = step('stripAdded')
    expect(
      stepDone(s, { program: base, plays: 0 }, { program: prog([start], [b('start')]), plays: 0 }),
    ).toBe(true)
  })
})

describe('goals and highlights', () => {
  it('a goal needs every required block', () => {
    const goal = { requires: ['factoryGripDown', 'factoryGripUp'] }
    expect(goalMet(goal, prog([b('start'), b('factoryGripDown')]))).toBe(false)
    expect(
      goalMet(goal, prog([b('start'), b('factoryGripDown')], [b('start'), b('factoryGripUp')])),
    ).toBe(true)
    expect(goalMet(undefined, prog([b('start')]))).toBe(false)
  })

  it('resolves symbolic highlights', () => {
    const p = prog([b('start'), b('factoryBelt')])
    expect(highlightSelectors('stripEnd', p)).toEqual(['[data-tour="slot:s0:2"]'])
    const two = prog([b('start'), b('factoryBelt')], [b('onLoud')])
    expect(highlightSelectors('lastStripEnd', two)).toEqual(['[data-tour="slot:s1:1"]'])
    expect(highlightSelectors('play', p)).toEqual(['[data-tour="play"]'])
    expect(highlightSelectors('block:factoryBelt', p)).toEqual([
      '.ed-world [data-type="factoryBelt"]',
    ])
    expect(highlightSelectors('palette:factoryBelt', p)).toEqual([
      '[data-tour="palette:factoryBelt"]',
      '[data-tour="category:model"]',
    ])
    expect(highlightSelectors(undefined, p)).toEqual([])
  })
})
