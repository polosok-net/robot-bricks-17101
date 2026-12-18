import { afterEach, describe, expect, it } from 'vitest'
import { allBlockDefs, registerComposite, unregisterComposite } from '../../program/blocks'
import { blockLabel, hasBlockIcon, registerBlockIcon, registerBlockLabel } from './blockIcons'

describe('block icons and labels', () => {
  afterEach(() => unregisterComposite('testBelt'))

  it('has a glyph and a spoken name for every built-in block', () => {
    for (const def of allBlockDefs()) {
      expect(hasBlockIcon(def.iconId), def.iconId).toBe(true)
      expect(blockLabel(def.type)).not.toBe(def.type)
    }
  })

  it('lets a model pack add a glyph and a name for its block', () => {
    registerComposite({
      type: 'testBelt',
      iconId: 'test-belt',
      category: 'model',
      body: [{ id: 'w', type: 'wait', params: { seconds: 1 } }],
    })
    expect(hasBlockIcon('test-belt')).toBe(false)
    expect(blockLabel('testBelt')).toBe('Model block')
    registerBlockIcon('test-belt', () => <svg />)
    registerBlockLabel('testBelt', 'Belt forward')
    expect(hasBlockIcon('test-belt')).toBe(true)
    expect(blockLabel('testBelt')).toBe('Belt forward')
  })
})
