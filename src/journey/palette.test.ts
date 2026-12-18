import { describe, expect, it } from 'vitest'
import { blocksLeft, countTypes } from '../ui/editor/model'
import { installAllPacks, MODEL_PACKS, STAGE_PACKS } from './packs'
import { entryType, limited, paletteLimits, paletteTypes, withLimits } from './palette'
import type { Milestone } from './types'

const all = [...STAGE_PACKS, ...MODEL_PACKS].flatMap((p) =>
  p.milestones.map((m) => ({ id: `${p.id}/${m.id}`, m })),
)
const limitsOf = (m: Milestone) => paletteLimits(m.activity.palette ?? [])
const premadeOf = (m: Milestone) => m.activity.premade ?? { version: 1, strips: [] }

describe('palette entries', () => {
  it('reads types and limits', () => {
    const pal = withLimits(['start', 'wait', 'led'], { start: 1, led: 3 })
    expect(pal).toEqual([limited('start', 1), 'wait', limited('led', 3)])
    expect(paletteTypes(pal)).toEqual(['start', 'wait', 'led'])
    expect(paletteLimits(pal)).toEqual({ start: 1, led: 3 })
    expect(pal.map(entryType)).toEqual(['start', 'wait', 'led'])
  })
})

describe('activity limits', () => {
  installAllPacks()

  it('are as listed here', () => {
    const table = Object.fromEntries(
      all.filter(({ m }) => Object.keys(limitsOf(m)).length).map(({ id, m }) => [id, limitsOf(m)]),
    )
    const frets = {
      gtrFretWhite: 1,
      gtrFretBlue: 1,
      gtrFretRed: 1,
      gtrFretGreen: 1,
      gtrFretYellow: 1,
    }
    expect(table).toEqual({
      'gettingStarted/drive': { start: 1 },
      'gettingStarted/sensor': { starterOnNear: 1, onColor: 1 },
      'factory/belt': { start: 1 },
      'factory/arm': { start: 1 },
      'factory/robot': { start: 1 },
      'cat/bottle': { start: 1, catOnBottle: 1 },
      'cat/cuddle': {
        start: 1,
        catOnBottle: 1,
        catOnTailUp: 1,
        catOnHeadUp: 1,
        catOnBack: 1,
        catOnPet: 1,
      },
      'cat/party': {
        start: 1,
        catOnBottle: 1,
        catOnTailUp: 1,
        catOnHeadUp: 1,
        catOnBack: 1,
        catOnCandle: 1,
      },
      'guitar/neck': { gtrBeat1: 1, gtrBeat3: 1, gtrBeat5: 1 },
      'guitar/strum': { gtrBeat1: 1, gtrBeat3: 1, gtrBeat5: 1, gtrOnStrum: 1 },
      'guitar/swap': { gtrBeat1: 1, gtrBeat5: 1, ...frets },
      'guitar/banjo': { gtrChordBanjo: 5, gtrChordUke: 5, gtrBanjo: 1, gtrUke: 1, ...frets },
      'robot/head': { start: 1 },
      'robot/tracks': { start: 1 },
      'robot/arms': { start: 1, robotOnHandshake: 1 },
      'rover/lift': { roverOnNear: 1 },
      'rover/fetch': { start: 1, roverOnDistance: 1 },
      'rover/rescue': { start: 1, roverOnDistance: 1 },
      'rover/snooze': { roverBack: 2 },
    })
  })

  it('are whole numbers of at least one, on blocks the tray offers', () => {
    for (const { id, m } of all)
      for (const [type, n] of Object.entries(limitsOf(m))) {
        expect(Number.isInteger(n) && n >= 1, `${id} ${type}`).toBe(true)
        expect(paletteTypes(m.activity.palette ?? []), id).toContain(type)
      }
  })

  it('never apply in free play', () => {
    for (const { id, m } of all)
      if (m.freePlay) expect(Object.keys(limitsOf(m)), id).toHaveLength(0)
  })

  it('fit the premade program', () => {
    for (const { id, m } of all) {
      const counts = countTypes(premadeOf(m).strips.flatMap((s) => s.blocks))
      for (const [type, limit] of Object.entries(limitsOf(m)))
        expect(counts.get(type) ?? 0, `${id} ${type}`).toBeLessThanOrEqual(limit)
    }
  })

  it('leave room for every block the tutorial and the goal ask for', () => {
    for (const { id, m } of all) {
      const limits = limitsOf(m)
      const left = { ...blocksLeft(premadeOf(m), limits) }
      const premadeTypes = countTypes(premadeOf(m).strips.flatMap((s) => s.blocks))
      for (const step of m.activity.tutorial) {
        const w = step.advanceWhen
        if (!w.startsWith('blockPlaced:')) continue
        const type = w.slice('blockPlaced:'.length)
        if (!(type in left)) continue
        expect(left[type], `${id} tutorial places ${type}`).toBeGreaterThan(0)
        left[type]! -= 1
      }
      for (const type of m.activity.goal?.requires ?? []) {
        if (type in limits && !premadeTypes.has(type))
          expect(
            blocksLeft(premadeOf(m), limits)[type],
            `${id} goal needs ${type}`,
          ).toBeGreaterThan(0)
      }
    }
  })
})
