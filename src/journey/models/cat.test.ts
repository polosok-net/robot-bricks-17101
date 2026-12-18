import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { paletteTypes } from '../palette'
import { MoveHub } from '../../hub/moveHub'
import { Color, Orientation, Port } from '../../lwp3/constants'
import { getBlockDef } from '../../program/blocks'
import { Runtime, sensorNeeds, type RuntimeEnv } from '../../program/runtime'
import { parseProgram, PROGRAM_VERSION, type Block, type Program } from '../../program/types'
import { SimHub, SimTransport } from '../../sim/simHub'
import { installPack } from '../packs'
import { autoCalibrate } from '../autoCalibrate'
import { clearMotorZeros, motorZero, setMotorZero } from '../zero'
import {
  cat,
  EYES_DIRECTION,
  eyesDeg,
  IDLE_S,
  LEGS_DIRECTION,
  legsDeg,
  SIT,
  soloForColor,
  SOLOS,
  STAND,
  T,
  TAIL_DIRECTION,
  tailDeg,
  TUNES,
} from './cat'
import { CAT_ICONS } from './catIcons'

let n = 0
const b = (type: string, params: Block['params'] = {}): Block => ({
  id: `${type}-${++n}`,
  type,
  params,
})
const run = (...blocks: Block[]): Program => ({
  version: PROGRAM_VERSION,
  strips: [{ id: 's', x: 0, y: 0, blocks: [b('start'), ...blocks] }],
})

const tick = (ms: number) => vi.advanceTimersByTimeAsync(ms)

async function connected(env: RuntimeEnv = {}) {
  const sim = new SimHub('Test Hub', 10)
  const hub = new MoveHub()
  const p = hub.connect(new SimTransport(sim))
  await tick(300)
  await p
  await tick(30)
  sim.sent.length = 0 // only what the test itself sends
  return { sim, hub, rt: new Runtime(hub, env) }
}

/** Go-to-position commands the app sent to a port: [target, speed]. */
function gotos(sim: SimHub, port: number) {
  return sim.sent
    .filter((m) => m[2] === 0x81 && m[3] === port && m[5] === 0x0d)
    .map((m) => {
      const dv = new DataView(m.buffer, m.byteOffset, m.byteLength)
      return [dv.getInt32(6, true), dv.getInt8(10)]
    })
}

/** Where the app sent each part, in the model's degrees (homes at 0). */
const faceTo = (sim: SimHub) => gotos(sim, Port.D).map(([p]) => Math.round(p! * EYES_DIRECTION) + 0)
const tailTo = (sim: SimHub) => gotos(sim, Port.A).map(([p]) => Math.round(p! * TAIL_DIRECTION) + 0)
const legsTo = (sim: SimHub) => gotos(sim, Port.B).map(([p]) => Math.round(p! * LEGS_DIRECTION) + 0)
const round = (xs: number[]) => xs.map(Math.round)
const at = (sim: SimHub, port: number, dir: number) =>
  Math.abs(Math.round(sim.motor(port).position)) * Math.sign(sim.motor(port).position * dir)

const paletteOf = (id: string) =>
  paletteTypes(cat.milestones.find((m) => m.id === id)?.activity.palette ?? [])

let cleanup: (() => Promise<void>) | null = null
beforeAll(() => installPack(cat))
beforeEach(() => {
  vi.useFakeTimers()
  clearMotorZeros()
})
afterEach(async () => {
  await cleanup?.()
  cleanup = null
  vi.useRealTimers()
})

describe('cat pack', () => {
  it('registers every block its palettes, premades and goals use', () => {
    for (const m of cat.milestones) {
      for (const type of paletteTypes(m.activity.palette ?? []))
        expect(getBlockDef(type), type).toBeDefined()
      if (m.activity.premade) expect(parseProgram(m.activity.premade).ok).toBe(true)
      for (const type of m.activity.goal?.requires ?? []) expect(getBlockDef(type)).toBeDefined()
      for (const type of m.activity.goal?.requires ?? [])
        if (m.activity.palette)
          expect(paletteTypes(m.activity.palette), `${m.id} ${type}`).toContain(type)
    }
    for (const type of Object.keys(cat.labels)) expect(getBlockDef(type), type).toBeDefined()
    expect(getBlockDef(T.onBottle)?.category).toBe('trigger')
    expect(getBlockDef(T.happy)?.category).toBe('model')
  })

  it('has a glyph for every block and card', () => {
    const ids = [
      ...(cat.blocks ?? []).map((x) => x.iconId),
      ...cat.milestones.map((m) => m.glyph).filter((g) => g !== 'free'),
    ]
    for (const id of ids) expect(CAT_ICONS[id], id).toBeDefined()
  })

  it('build palettes have 9, 17 and 23 blocks', () => {
    const size = (id: string) => cat.milestones.find((m) => m.id === id)?.activity.palette?.length
    expect([size('bottle'), size('cuddle'), size('party')]).toEqual([9, 17, 23])
  })

  it('each build offers only blocks whose parts are built', async () => {
    const { sim, hub } = await connected()
    cleanup = () => hub.disconnect()
    const moved = async (id: string) => {
      sim.sent.length = 0
      for (const type of paletteOf(id)) {
        if (getBlockDef(type)?.isTrigger) continue
        // Each way a random mood can go.
        for (const roll of [0, 0.99]) {
          const one = new Runtime(hub, { playSound: async () => undefined, random: () => roll })
          one.start(run(b(type)))
          for (let i = 0; i < 60 && one.activeStrips.value.size; i++) await tick(1000)
          expect(one.activeStrips.value.size, type).toBe(0)
          await one.stop()
        }
      }
      return { tail: tailTo(sim).length > 0, legs: legsTo(sim).length > 0 }
    }
    expect(await moved('bottle')).toEqual({ tail: false, legs: false })
    expect(await moved('cuddle')).toEqual({ tail: true, legs: false })
    expect(await moved('party')).toEqual({ tail: true, legs: true })
  }, 30_000)

  it('still loads programs saved with the old block values', () => {
    const old = run(
      b(T.sitDown, { speed: 50 }),
      b(T.harp, { count: 3 }),
      b(T.lookLeft, { speed: -50 }),
    )
    const r = parseProgram(old)
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.program.strips[0]?.blocks[3]?.params.speed).toBe(50)
  })

  it('free play offers every block once, without the small-cat versions', () => {
    const free = paletteOf('free')
    expect(new Set(free).size).toBe(free.length)
    expect(free).toEqual(expect.arrayContaining(['start', 'wait', T.happy, T.onIdle, T.cross]))
    expect(free).not.toContain(T.happyTail)
    expect(free).not.toContain(T.tootFace)
  })

  it('every activity finds the start spots of the parts it has, by itself', () => {
    const cal = (id: string) => {
      const c = cat.milestones.find((m) => m.id === id)?.activity.calibration
      return c && 'auto' in c ? c : undefined
    }
    const ports = (id: string) => cal(id)?.auto.map((x) => x.port)
    expect(ports('bottle')).toEqual(['D'])
    expect(ports('cuddle')).toEqual(['D', 'A'])
    for (const m of cat.milestones.filter((x) => !x.comingLater))
      if (m.id !== 'bottle' && m.id !== 'cuddle') expect(ports(m.id), m.id).toEqual(['D', 'A', 'B'])
    for (const m of cat.milestones.filter((x) => !x.comingLater))
      if (paletteOf(m.id).includes(T.onPet)) expect(cal(m.id)?.tapSensitivity, m.id).toBe(1)
  })

  it('calibrates into the stops: eyes to the side, tail in the middle, then sits', async () => {
    const { sim, hub } = await connected()
    cleanup = () => hub.disconnect()
    const cal = cat.milestones.find((m) => m.id === 'toy')?.activity.calibration
    const done = autoCalibrate(hub, cal && 'auto' in cal ? cal.auto : [])
    await tick(30_000)
    expect(await done).toBe('ok')
    // The eyes' stop is 10 degrees before their first place.
    const d = (port: 'A' | 'B' | 'D', dir: number) =>
      (sim.motor(Port[port]).position - motorZero(port)) * dir
    expect(d('D', EYES_DIRECTION)).toBeCloseTo(eyesDeg(20), -1)
    expect(d('A', TAIL_DIRECTION)).toBeCloseTo(0, -1)
    expect(d('B', LEGS_DIRECTION)).toBeCloseTo(legsDeg(SIT), -1)
  })

  it('look left, right and ahead go to fixed places counted from the eyes stop on D', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    setMotorZero('D', 10)
    rt.start(run(b(T.lookAhead), b(T.lookAhead), b(T.lookRight, { speed: 70 }), b(T.lookLeft)))
    await tick(8000)
    expect(gotos(sim, Port.D)).toEqual([
      [10 + 216 * EYES_DIRECTION, 50],
      [10 + 96 * EYES_DIRECTION, 70],
      [10, 50],
    ])
    expect(Math.round(sim.motor(Port.D).position)).toBe(10)
  })

  it('the tail wags once to each side on A and stays there', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    rt.start(run(b(T.tailWag, { speed: 80 })))
    await tick(15000)
    expect(gotos(sim, Port.A)).toEqual([
      [120 * TAIL_DIRECTION, 80],
      [-120 * TAIL_DIRECTION, 80],
    ])
    expect(at(sim, Port.A, TAIL_DIRECTION)).toBe(-120)
    expect(faceTo(sim)).toEqual([])
  })

  it('sit and stand move the legs on B at a fixed speed', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    expect(getBlockDef(T.sitDown)?.params).toEqual([])
    // A program saved when the block still had a speed.
    rt.start(run(b(T.sitDown, { speed: 90 }), b(T.standUp)))
    await tick(15000)
    expect(gotos(sim, Port.B)).toEqual([
      [180 * LEGS_DIRECTION, 50],
      [30 * LEGS_DIRECTION, 50],
    ])
  })

  it('little sips dip the face three times with three laps', async () => {
    const played: string[] = []
    const { sim, hub, rt } = await connected({
      playSound: async (id) => {
        played.push(id)
      },
    })
    cleanup = () => hub.disconnect()
    rt.start(run(b(T.sip)))
    await tick(20000)
    expect(faceTo(sim)).toEqual([144, 216, 144, 216, 144, 216])
    expect(played).toEqual(['lap', 'lap', 'lap'])
  })

  it('a happy cat sits while its eyes and tail go on until the meow ends', async () => {
    const { sim, hub, rt } = await connected({
      playSound: () => new Promise((r) => setTimeout(r, 12_000)),
    })
    cleanup = () => hub.disconnect()
    rt.start(run(b(T.happy)))
    await tick(200)
    expect([faceTo(sim), tailTo(sim), legsTo(sim)].map((x) => x.length)).toEqual([1, 1, 1])
    await tick(11_000)
    expect(rt.activeStrips.value.size).toBe(1)
    expect(faceTo(sim).slice(0, 4)).toEqual(round([48, 144, 96, 48]))
    expect(tailTo(sim).slice(0, 3)).toEqual([-120, 120, -120])
    expect(legsTo(sim)).toEqual([legsDeg(SIT)])
    await tick(5000)
    expect(rt.activeStrips.value.size).toBe(0)
  })

  it('slow moves arrive too: a purring cat ends standing, tail in the middle', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    rt.start(run(b(T.purr)))
    await tick(90_000)
    expect(rt.activeStrips.value.size).toBe(0)
    expect(at(sim, Port.D, EYES_DIRECTION)).toBe(eyesDeg(50))
    expect(Math.abs(at(sim, Port.A, TAIL_DIRECTION))).toBe(0)
    expect(at(sim, Port.B, LEGS_DIRECTION)).toBe(legsDeg(STAND))
    rt.start(run(b(T.sad)))
    await tick(60_000)
    expect(at(sim, Port.B, LEGS_DIRECTION)).toBe(legsDeg(SIT))
  })

  it('hisses in two ways, picked at random', async () => {
    const roll = { v: 0 }
    const { sim, hub, rt } = await connected({ random: () => roll.v })
    cleanup = () => hub.disconnect()
    rt.start(run(b(T.hiss)))
    await tick(20_000)
    expect(tailTo(sim)).toEqual([120, -120])
    expect(legsTo(sim)).toEqual([30, 180, 105])
    sim.sent.length = 0
    roll.v = 0.9
    rt.start(run(b(T.hiss)))
    await tick(20_000)
    expect(tailTo(sim)).toEqual([24, -24, 24, -24, 24, -24])
    expect(legsTo(sim)).toEqual([30])
  })

  it('the party song keeps the beat with the tail and ends with three jumps', async () => {
    let played = 0
    const { sim, hub, rt } = await connected({
      playSound: () => {
        played++
        return new Promise((r) => setTimeout(r, 6800))
      },
    })
    cleanup = () => hub.disconnect()
    rt.start(run(b(T.song)))
    await tick(60_000)
    expect(rt.activeStrips.value.size).toBe(0)
    expect(played).toBe(2)
    expect(tailTo(sim).slice(0, 3)).toEqual([120, -120, 120])
    expect(legsTo(sim)).toEqual([180, 30, 180, 30, 180, 30, 180])
    expect(at(sim, Port.B, LEGS_DIRECTION)).toBe(legsDeg(SIT))
  })

  it('the bottle start block fires on the bottle colour, the candle one on the candle', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    sim.setColor(Color.None, 10)
    await tick(100)
    const p: Program = {
      version: PROGRAM_VERSION,
      strips: [
        { id: 'bottle', x: 0, y: 0, blocks: [b(T.onBottle), b('wait', { seconds: 5 })] },
        { id: 'candle', x: 0, y: 150, blocks: [b(T.onCandle), b('wait', { seconds: 5 })] },
      ],
    }
    expect(sensorNeeds(p).color).toBe(true)
    rt.start(p)
    await tick(300)
    expect(rt.activeStrips.value.size).toBe(0)
    sim.setColor(Color.Red, 3)
    await tick(300)
    expect(rt.activeStrips.value).toEqual(new Set(['bottle']))
    sim.setColor(Color.Yellow, 3)
    await tick(300)
    expect(rt.activeStrips.value).toEqual(new Set(['bottle', 'candle']))
  })

  it('pose start blocks read which side of the hub is up', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    const strip = (id: string, trig: string, y: number) => ({
      id,
      x: 0,
      y,
      blocks: [b(trig), b('wait', { seconds: 1 })],
    })
    const p: Program = {
      version: PROGRAM_VERSION,
      strips: [
        strip('up', T.onHeadUp, 0),
        strip('tail', T.onTailUp, 150),
        strip('back', T.onBack, 300),
      ],
    }
    expect(sensorNeeds(p).orientation).toBe(true)
    rt.start(p)
    await tick(300)
    expect(rt.activeStrips.value.size).toBe(0)
    // Lying on its side is none of the three.
    for (const [side, id] of [
      [Orientation.Left, null],
      [Orientation.Forward, 'up'],
      [Orientation.Backward, 'tail'],
      [Orientation.UpsideDown, 'back'],
    ] as const) {
      sim.setOrientation(side)
      await tick(300)
      expect(rt.activeStrips.value).toEqual(new Set(id ? [id] : []))
      sim.setOrientation(Orientation.Normal)
      await tick(1200)
    }
  })

  it('petting fires on a tap the hub feels, also with the pose blocks in the program', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    sim.setColor(Color.None, 1) // a hand at the nose no longer counts
    await tick(100)
    const p: Program = {
      version: PROGRAM_VERSION,
      strips: [
        { id: 'pet', x: 0, y: 0, blocks: [b(T.onPet), b('wait', { seconds: 1 })] },
        { id: 'up', x: 0, y: 150, blocks: [b(T.onHeadUp), b('wait', { seconds: 1 })] },
      ],
    }
    expect(sensorNeeds(p)).toMatchObject({ tap: true, orientation: true })
    rt.start(p)
    await tick(300)
    expect(rt.activeStrips.value.size).toBe(0)
    sim.tap()
    await tick(300)
    expect(rt.activeStrips.value).toEqual(new Set(['pet']))
    await tick(1500)
    sim.setOrientation(Orientation.Forward)
    await tick(300)
    expect(rt.activeStrips.value).toEqual(new Set(['up']))
  })

  it('later-theme palettes have their sizes', () => {
    const size = (id: string) => cat.milestones.find((m) => m.id === id)?.activity.palette?.length
    // The ship's cat's recorded-sounds block is record-your-own.
    expect(['harp', 'band', 'sing', 'toy', 'hungry', 'care', 'pirate'].map(size)).toEqual([
      2, 7, 13, 13, 20, 30, 11,
    ])
    const pal = (id: string) =>
      paletteTypes(cat.milestones.find((m) => m.id === id)?.activity.palette ?? [])
    expect(pal('pirate')).toContain('playRecording')
    expect(pal('care')).toEqual(
      expect.arrayContaining(['onSignal', 'sendSignal', 'sendRandomSignal', T.waitBottle]),
    )
  })

  it('nothing unlocks after a coming-later card, and free play comes last', () => {
    const later = new Set(cat.milestones.filter((m) => m.comingLater).map((m) => m.id))
    cat.milestones.forEach((m, i) => {
      if (m.comingLater || i === 0) return
      const before = m.unlockAfter ?? cat.milestones[i - 1]?.id
      expect(later.has(before ?? ''), m.id).toBe(false)
    })
    expect(cat.milestones.at(-1)?.freePlay).toBe(true)
  })

  it('every mouth-organ number is another tune, with its own dance', async () => {
    const played: string[] = []
    const { sim, hub, rt } = await connected({
      playSound: async (id) => {
        played.push(id)
        await new Promise((r) => setTimeout(r, 2000))
      },
    })
    cleanup = () => hub.disconnect()
    for (const list of [TUNES, SOLOS]) {
      expect(list).toHaveLength(6)
      expect(new Set(list.map((x) => x.sounds.join())).size).toBe(6)
    }
    rt.start(run(b(T.harp, { tune: 1 }), b(T.solo, { tune: 4 })))
    await tick(60_000)
    expect(played).toEqual([...TUNES[1]!.sounds, ...SOLOS[3]!.sounds])
    expect(faceTo(sim).slice(0, 4)).toEqual(round([10, 90, 50, 30].map(eyesDeg)))
    expect(tailTo(sim)).toEqual(round([100, -100, 0].map(tailDeg)))
    expect(rt.activeStrips.value.size).toBe(0)
  })

  it('jam along picks its solo by the colour at the nose', async () => {
    expect(
      [Color.Red, Color.Green, Color.Blue, Color.Yellow, Color.White].map(soloForColor),
    ).toEqual([1, 2, 3, 6, 5])
    const played: string[] = []
    const { sim, hub, rt } = await connected({
      playSound: async (id) => {
        played.push(id)
      },
    })
    cleanup = () => hub.disconnect()
    sim.setColor(Color.Green, 1)
    await tick(100)
    rt.start(run(b(T.jam)))
    await tick(60_000)
    expect(played).toEqual(SOLOS[1]!.sounds)
  })

  it('the band only plays: no part moves', async () => {
    const { sim, hub, rt } = await connected({
      playSound: () => new Promise((r) => setTimeout(r, 3000)),
    })
    cleanup = () => hub.disconnect()
    rt.start(run(b(T.bandLoop)))
    await tick(2000)
    expect(rt.activeStrips.value.size).toBe(1)
    await tick(2000)
    expect(rt.activeStrips.value.size).toBe(0)
    expect([...faceTo(sim), ...tailTo(sim), ...legsTo(sim)]).toEqual([])
  })

  it('music without a face motor waits for the sound instead of spinning', async () => {
    const { sim, hub, rt } = await connected({
      playSound: () => new Promise((r) => setTimeout(r, 1000)),
    })
    cleanup = () => hub.disconnect()
    sim.setExternal(Port.D, 'none')
    await tick(100)
    rt.start(run(b(T.sing)))
    await tick(15_000)
    expect(rt.activeStrips.value.size).toBe(0)
  })

  it('a hungry cat waits until its motors rest, then asks for food and munches', async () => {
    const played: string[] = []
    const { sim, hub, rt } = await connected({
      playSound: async (id) => {
        played.push(id)
      },
    })
    cleanup = () => hub.disconnect()
    sim.setColor(Color.None, 10)
    await tick(100)
    rt.start({
      version: PROGRAM_VERSION,
      strips: [
        ...run(b('motorTime', { port: 'A', seconds: 6, speed: 30 })).strips,
        { id: 'snack', x: 0, y: 200, blocks: [b(T.onIdle), b(T.waitFood), b(T.eat)] },
      ],
    })
    // The sensor sees things come and go: that does not count, only motors do.
    await tick(6000 + IDLE_S * 1000 - 1000)
    sim.setColor(Color.Blue, 5)
    expect(rt.activeStrips.value.has('snack')).toBe(false)
    await tick(1500)
    expect(rt.activeStrips.value).toEqual(new Set(['snack']))
    await tick(10_000)
    expect(played.filter((x) => x === 'meow-high').length).toBeGreaterThan(1)
    expect(faceTo(sim).slice(0, 2)).toEqual([120, 0])
    expect(legsTo(sim).slice(0, 2)).toEqual([120, 180])
    sim.setColor(Color.White, 3)
    await tick(3000)
    const asked = played.filter((x) => x === 'meow-high').length
    await tick(10_000)
    expect(played.filter((x) => x === 'munch').length).toBeGreaterThanOrEqual(3)
    expect(played.filter((x) => x === 'meow-high').length - asked).toBeLessThanOrEqual(1)
    await rt.stop()
  })

  it('asks for a cuddle or a nap until it is held that way', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    for (const [type, side] of [
      [T.waitCuddle, Orientation.Forward],
      [T.waitSleepy, Orientation.UpsideDown],
    ] as const) {
      sim.setOrientation(Orientation.Normal)
      sim.sent.length = 0
      rt.start(run(b(type)))
      await tick(20_000)
      expect(rt.activeStrips.value.size, type).toBe(1)
      expect(faceTo(sim).length, type).toBeGreaterThan(1)
      sim.setOrientation(side)
      // It ends the move it is in first; the sleepy eyes roll very slowly.
      await tick(20_000)
      expect(rt.activeStrips.value.size, type).toBe(0)
    }
  })

  it('a cat left alone asks for food or a drink by a surprise signal, and drinks from the bottle', async () => {
    const played: string[] = []
    const { sim, hub, rt } = await connected({
      playSound: async (id) => {
        played.push(id)
      },
      random: () => 0, // the first signal listened for: red
    })
    cleanup = () => hub.disconnect()
    sim.setColor(Color.None, 10)
    await tick(100)
    const care = cat.milestones.find((m) => m.id === 'care')!
    expect(care.comingLater).toBeUndefined()
    const p: Program = {
      version: PROGRAM_VERSION,
      strips: [
        ...care.activity.premade!.strips,
        {
          id: 'thirsty',
          x: 0,
          y: 300,
          blocks: [b('onSignal', { signal: Color.Red }), b(T.waitBottle), b(T.drink)],
        },
      ],
    }
    rt.start(p)
    await tick(IDLE_S * 1000 + 600)
    expect(rt.activeStrips.value.has('thirsty')).toBe(true)
    expect(played).toContain('meow-low')
    sim.setColor(Color.Red, 3)
    await tick(16_000)
    expect(played.filter((x) => x === 'lap')).toHaveLength(3)
    await rt.stop()
  })
})
