import { beforeEach, describe, expect, it } from 'vitest'
import { factory } from './models/factory'
import {
  clearProgressCache,
  emptyProgress,
  isUnlocked,
  loadProgress,
  markBuilt,
  markDone,
  milestoneState,
  nextMilestone,
  packComplete,
  progressKey,
  progressOf,
  resetProgress,
  updateProgress,
} from './progress'
import type { Activity, ModelPack } from './types'

const activity: Activity = { goalKey: 'factory.belt.goal', tutorial: [] }
const pack: ModelPack = {
  ...factory,
  id: 'test',
  milestones: [
    { id: 'a', theme: 't', titleKey: 'model.cat', glyph: 'x', activity: { ...activity } },
    { id: 'b', theme: 't', titleKey: 'model.cat', glyph: 'x', activity: { ...activity } },
    {
      id: 'later',
      theme: 't',
      titleKey: 'model.cat',
      glyph: 'x',
      comingLater: true,
      activity: { ...activity },
    },
    {
      id: 'free',
      theme: 't',
      titleKey: 'model.cat',
      glyph: 'x',
      freePlay: true,
      unlockAfter: 'a',
      activity: { ...activity },
    },
  ],
}

beforeEach(() => {
  localStorage.clear()
  clearProgressCache()
})

describe('journey progress', () => {
  it('unlocks milestones in order', () => {
    let p = emptyProgress()
    expect(milestoneState(pack, p, 'a')).toBe('open')
    expect(milestoneState(pack, p, 'b')).toBe('locked')
    expect(milestoneState(pack, p, 'free')).toBe('locked')
    expect(nextMilestone(pack, p)?.id).toBe('a')

    p = markDone(p, 'a')
    expect(milestoneState(pack, p, 'a')).toBe('done')
    expect(milestoneState(pack, p, 'b')).toBe('open')
    expect(isUnlocked(pack, p, 'b')).toBe(true)
    expect(nextMilestone(pack, p)?.id).toBe('b')
  })

  it('honours unlockAfter and never opens a coming-later milestone', () => {
    const p = markDone(markDone(emptyProgress(), 'a'), 'b')
    expect(milestoneState(pack, p, 'later')).toBe('later')
    expect(isUnlocked(pack, p, 'later')).toBe(false)
    expect(milestoneState(pack, p, 'free')).toBe('open')
    expect(milestoneState(pack, p, 'nope')).toBe('locked')
  })

  it('marks built without duplicates, and done implies built', () => {
    let p = markBuilt(markBuilt(emptyProgress(), 'a'), 'a')
    expect(p.built).toEqual(['a'])
    p = markDone(p, 'b')
    expect(p).toEqual({ built: ['a', 'b'], done: ['b'] })
  })

  it('persists per model and resets', () => {
    updateProgress('test', (p) => markDone(p, 'a'))
    expect(JSON.parse(localStorage.getItem(progressKey('test'))!)).toEqual({
      built: ['a'],
      done: ['a'],
    })
    expect(loadProgress('other')).toEqual(emptyProgress())
    clearProgressCache()
    expect(progressOf('test').value.done).toEqual(['a'])
    resetProgress('test')
    expect(progressOf('test').value).toEqual(emptyProgress())
    expect(localStorage.getItem(progressKey('test'))).toBeNull()
  })

  it('keeps first milestones locked until the required stage is done or skipped', () => {
    const p = emptyProgress()
    expect(milestoneState(pack, p, 'a', false)).toBe('locked')
    expect(nextMilestone(pack, p, false)).toBeNull()
    expect(milestoneState(pack, markDone(p, 'a'), 'b', false)).toBe('open')
    expect(packComplete(pack, p)).toBe(false)
    expect(packComplete(pack, markDone(markDone(p, 'a'), 'b'))).toBe(true)
    const skipped = { ...p, skipped: true }
    expect(packComplete(pack, skipped)).toBe(true)
    // A skipped stage stays open to play after all.
    expect(milestoneState(pack, skipped, 'b')).toBe('open')
    expect(markDone(skipped, 'a').skipped).toBe(true)
  })

  it('keeps the skipped flag in storage', () => {
    updateProgress('test', (p) => ({ ...p, skipped: true }))
    clearProgressCache()
    expect(loadProgress('test')).toEqual({ built: [], done: [], skipped: true })
  })

  it('treats damaged storage as a fresh start', () => {
    localStorage.setItem(progressKey('test'), '{not json')
    expect(loadProgress('test')).toEqual(emptyProgress())
    localStorage.setItem(progressKey('test'), '{"built":"x","done":[1,"a"]}')
    expect(loadProgress('test')).toEqual({ built: [], done: ['a'] })
  })
})
