import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { paletteTypes } from '../palette'
import { instrumentId } from '../../audio/instruments'
import { MoveHub } from '../../hub/moveHub'
import { en } from '../../i18n/en'
import { Color, Orientation, Port } from '../../lwp3/constants'
import { BAR_STEPS, BEAT_STEP_MS, getBlockDef, type SensorSnapshot } from '../../program/blocks'
import { Runtime, sensorNeeds, type RuntimeEnv } from '../../program/runtime'
import { parseProgram, PROGRAM_VERSION, type Block, type Program } from '../../program/types'
import { SimHub, SimTransport } from '../../sim/simHub'
import { installPack } from '../packs'
import { autoCalibrate } from '../autoCalibrate'
import { clearMotorZeros, motorZero, setMotorZero } from '../zero'
import {
  BEAT_STEPS,
  DISCO_COLORS,
  FRET_COLORS,
  fretOf,
  fretOfColor,
  guitar,
  NECK_PITCH_MIDDLE,
  NECK_PITCH_PER_STEP,
  neckPitch,
  BOW_LOUD_SPEED,
  BOW_MID_SPEED,
  bowStroke,
  STRUM_BAR,
  STRUM_DEG,
  strumCalibration,
  T,
} from './guitar'
import { GUITAR_ICONS } from './guitarIcons'

let n = 0
const b = (type: string, params: Block['params'] = {}): Block => ({
  id: `${type}-${++n}`,
  type,
  params,
})
const prog = (...rows: Block[][]): Program => ({
  version: PROGRAM_VERSION,
  strips: rows.map((blocks, i) => ({ id: `s${i}`, x: 0, y: i * 150, blocks })),
})
const run = (...blocks: Block[]) => prog([b('start'), ...blocks])

const tick = (ms: number) => vi.advanceTimersByTimeAsync(ms)

/** A runtime whose sound player records what it was asked to play. */
async function connected(env: RuntimeEnv = {}) {
  const played: string[] = []
  const sim = new SimHub('Test Hub', 10)
  const hub = new MoveHub()
  const p = hub.connect(new SimTransport(sim))
  await tick(300)
  await p
  await tick(30)
  sim.sent.length = 0 // only what the test itself sends
  const rt = new Runtime(hub, {
    playSound: (id) => {
      played.push(id)
      return Promise.resolve()
    },
    ...env,
  })
  return { sim, hub, rt, played }
}

const snap = (s: Partial<SensorSnapshot>): SensorSnapshot => ({
  tilt: null,
  color: null,
  distanceMm: null,
  micLevel: null,
  ...s,
})
const steps = (k: number) => Math.max(0, Math.floor(k * 25.4) - 20)

let cleanup: (() => Promise<void>) | null = null
beforeAll(() => installPack(guitar))
beforeEach(() => {
  vi.useFakeTimers()
  clearMotorZeros()
})
afterEach(async () => {
  await cleanup?.()
  cleanup = null
  vi.useRealTimers()
})

const activity = (id: string) => guitar.milestones.find((m) => m.id === id)!.activity

/** Turns the strum bar to a place in the model's degrees from its rest. */
const bar = (sim: SimHub, deg: number) =>
  sim.turnByHand(Port.D, motorZero('D') + deg * STRUM_BAR.dir)

describe('guitar pack', () => {
  it('the strum bar springs back to its rest from Play on, and is let go at Stop', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    setMotorZero('D', 40)
    rt.start({
      version: PROGRAM_VERSION,
      strips: [{ id: 'x', x: 0, y: 0, blocks: [b(T.onStrum), b(T.guitar)] }],
    })
    await tick(3000)
    expect(Math.round(sim.motor(Port.D).position)).toBe(40)
    const hold = sim.sent.find((m) => m[2] === 0x81 && m[3] === Port.D && m[5] === 0x0d)!
    expect([...hold.slice(10, 12)]).toEqual([50, 40])
    await rt.stop()
  })

  it('registers every block its palettes, premades and goals use, with labels', () => {
    for (const m of guitar.milestones) {
      for (const type of paletteTypes(m.activity.palette ?? []))
        expect(getBlockDef(type), type).toBeDefined()
      if (m.activity.premade) expect(parseProgram(m.activity.premade).ok, m.id).toBe(true)
      for (const type of m.activity.goal?.requires ?? []) {
        expect(getBlockDef(type), type).toBeDefined()
        if (m.activity.palette)
          expect(paletteTypes(m.activity.palette), `${m.id} ${type}`).toContain(type)
      }
      expect(en[m.titleKey], m.id).toBeDefined()
      for (const step of m.activity.tutorial) expect(en[step.textKey], step.textKey).toBeDefined()
    }
    for (const [type, key] of Object.entries(guitar.labels)) {
      expect(getBlockDef(type), type).toBeDefined()
      expect(en[key], key).toBeDefined()
    }
    for (const type of [T.beat1, T.onStrum, T.fretBlue, T.onNeckUp])
      expect(getBlockDef(type)?.category).toBe('trigger')
    expect(getBlockDef(T.guitar)?.category).toBe('model')
  })

  it('no goal is met by a block the premade program already holds', () => {
    for (const m of guitar.milestones) {
      if (m.id === 'banjo') continue // its premade strips are the point; Play and slide
      const inPremade = new Set(
        (m.activity.premade?.strips ?? []).flatMap((st) => st.blocks.map((x) => x.type)),
      )
      for (const type of m.activity.goal?.mustRun ?? [])
        expect(inPremade.has(type), `${m.id} ${type}`).toBe(false)
    }
  })

  it('has a glyph for every block and card', () => {
    const ids = [
      ...(guitar.blocks ?? []).map((x) => x.iconId),
      ...guitar.composites.map((x) => x.iconId),
      ...guitar.milestones.map((m) => m.glyph).filter((g) => g !== 'free'),
    ]
    for (const id of ids) expect(GUITAR_ICONS[id], id).toBeDefined()
  })

  it('palettes have their sizes', () => {
    const size = (id: string) => activity(id).palette?.length
    expect(['neck', 'strum', 'swap', 'rock', 'band', 'drums', 'bass', 'banjo'].map(size)).toEqual([
      5, 7, 18, 19, 25, 11, 25, 10,
    ])
    // The colour mixer: 23 (the fret reporter is "higher or lower by the neck").
    expect(size('mix')).toBe(23)
    expect(paletteTypes(activity('mix').palette ?? [])).toEqual(
      expect.arrayContaining([
        T.onBow,
        T.violin,
        T.chordViolin,
        T.pitchNeck,
        'soundPitch',
        'soundEcho',
      ]),
    )
    expect(paletteTypes(activity('bass').palette ?? [])).toContain('randomOrder')
    for (const m of guitar.milestones) {
      const pal = paletteTypes(m.activity.palette ?? [])
      expect(new Set(pal).size, m.id).toBe(pal.length)
    }
  })

  it('offered activities after a coming-later card name what unlocks them', () => {
    const later = new Set(guitar.milestones.filter((m) => m.comingLater).map((m) => m.id))
    guitar.milestones.forEach((m, i) => {
      if (m.comingLater || i === 0) return
      const prev = guitar.milestones[i - 1]!
      if (later.has(prev.id)) expect(m.unlockAfter, m.id).toBeDefined()
      if (m.unlockAfter) expect(later.has(m.unlockAfter), m.id).toBe(false)
    })
  })

  it('reads the fret from the slider distance in five bands, nearest the body first', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 10].map((k) => fretOf(snap({ distanceMm: steps(k) })))).toEqual([
      0, 1, 2, 2, 3, 3, 4, 4,
    ])
    expect(fretOf(snap({}))).toBeNull()
    expect(FRET_COLORS.map(fretOfColor)).toEqual([0, 1, 2, 3, 4])
    expect(fretOfColor(Color.Purple)).toBeNull()
  })

  it('an instrument plays the chord the slider is on; far away is the last fret', async () => {
    const { sim, hub, rt, played } = await connected()
    cleanup = () => hub.disconnect()
    expect(sensorNeeds(run(b(T.guitar)))).toMatchObject({
      color: false,
      distance: true,
      mic: false,
    })
    sim.setColor(Color.Red, 3) // about 56 mm: the third fret
    // Right after Play the block waits for the sensor's switch to distance.
    rt.start(run(b(T.guitar)))
    await tick(600)
    sim.setColor(Color.None, 10)
    await tick(100)
    rt.start(run(b(T.picked)))
    await tick(400)
    expect(played).toEqual([
      instrumentId('acoustic', 'strum', 2),
      instrumentId('acoustic', 'pick', 4),
    ])
    await rt.stop()
  })

  it('chord blocks play the chord of their colour, whatever the slider does', async () => {
    const { hub, rt, played } = await connected()
    cleanup = () => hub.disconnect()
    rt.start(
      run(
        b(T.chord, { color: Color.Green }),
        b(T.powerUp, { color: Color.Yellow }),
        b(T.chordBanjo),
      ),
    )
    await tick(1500)
    expect(played).toEqual([
      instrumentId('acoustic', 'strum', 3),
      instrumentId('power', 'slideUp', 4),
      instrumentId('banjo', 'strum', 0),
    ])
  })

  it('the strum bar on D fires when turned away from its rest, either way', async () => {
    const { sim, hub, rt, played } = await connected()
    cleanup = () => hub.disconnect()
    setMotorZero('D', 100)
    sim.turnByHand(Port.D, 100)
    await tick(50)
    rt.start(prog([b(T.onStrum), b(T.guitar)]))
    await tick(100)
    expect(played).toHaveLength(0)
    sim.turnByHand(Port.D, 100 + STRUM_DEG)
    await tick(400)
    expect(played).toHaveLength(0)
    sim.turnByHand(Port.D, 100 + STRUM_DEG + 1) // up
    await tick(400)
    sim.turnByHand(Port.D, 100) // back through the middle
    await tick(100)
    sim.turnByHand(Port.D, 100 - STRUM_DEG - 1) // down
    await tick(400)
    expect(played).toHaveLength(2)
    // Only the spring drives the bar, once.
    expect(sim.sent.filter((m) => m[2] === 0x81 && m[3] === Port.D)).toHaveLength(1)
    await rt.stop()
  })

  it('a fret strip starts when you strum on its fret, not when the slider gets there', async () => {
    const { sim, hub, rt, played } = await connected()
    cleanup = () => hub.disconnect()
    sim.setColor(Color.None, 10)
    rt.start(
      prog(
        [b(T.fretBlue), b(T.animal, { sound: 'quack' })],
        [b(T.fretGreen), b(T.animal, { sound: 'moo' })],
      ),
    )
    await tick(100)
    sim.setColor(Color.None, 1) // second fret: blue
    await tick(200)
    expect(played).toEqual([])
    bar(sim, STRUM_DEG + 1)
    await tick(200)
    expect(played).toEqual(['quack'])
    bar(sim, 0)
    sim.setColor(Color.None, 4) // fourth fret: green
    await tick(200)
    expect(played).toEqual(['quack'])
    bar(sim, -STRUM_DEG - 1)
    await tick(200)
    expect(played).toEqual(['quack', 'moo'])
    await rt.stop()
  })

  it('the neck-up trigger reads which side of the hub is up', async () => {
    const { sim, hub, rt, played } = await connected()
    cleanup = () => hub.disconnect()
    const p = prog([b(T.onNeckUp), b(T.cheer)])
    expect(sensorNeeds(p)).toMatchObject({ orientation: true, mic: false })
    rt.start(p)
    await tick(200)
    sim.setOrientation(Orientation.Left)
    await tick(200)
    expect(played).toEqual([])
    sim.setOrientation(Orientation.Forward)
    await tick(200)
    expect(played[0]).toBe('cheer')
    await rt.stop()
  })

  it.each([1, 2, 3, 4, 5, 7, 12])(
    'the %i-hit beat block hits that often in a bar',
    async (hits) => {
      expect(BEAT_STEPS[hits]).toHaveLength(hits)
      const { hub, rt, played } = await connected()
      cleanup = () => hub.disconnect()
      rt.start(prog([b(`gtrBeat${hits}`), b(T.drumCymbal)]))
      const bar = BAR_STEPS * BEAT_STEP_MS
      await tick(bar - 20)
      expect(played).toHaveLength(hits)
      await tick(bar)
      expect(played).toHaveLength(2 * hits)
      await rt.stop()
    },
  )

  it('a note does not miss a hit of the 7-hit block', async () => {
    const { sim, hub, rt, played } = await connected()
    cleanup = () => hub.disconnect()
    sim.setColor(Color.None, 4)
    await tick(100)
    rt.start(prog([b(T.beat7), b(T.chordBass)]))
    await tick(BAR_STEPS * BEAT_STEP_MS - 20)
    expect(played).toHaveLength(7)
    await rt.stop()
  })

  it('the power chord steps up or down with the side of the strum bar', async () => {
    const { sim, hub, rt, played } = await connected()
    cleanup = () => hub.disconnect()
    setMotorZero('D', 100)
    bar(sim, 0)
    sim.setColor(Color.None, 1)
    await tick(50)
    rt.start(prog([b(T.onStrum), b(T.power)]))
    await tick(400) // the sensor switches to distance
    bar(sim, STRUM_DEG + 5)
    await tick(400)
    bar(sim, 0)
    await tick(100)
    bar(sim, -STRUM_DEG - 5)
    await tick(400)
    expect(played).toEqual([
      instrumentId('power', 'slideUp', 1),
      instrumentId('power', 'slideDown', 1),
    ])
    await rt.stop()
  })

  it('calibration finds the rest 30 degrees back from the stop and returns there', async () => {
    const { sim, hub } = await connected()
    cleanup = () => hub.disconnect()
    const done = autoCalibrate(hub, strumCalibration.auto)
    await tick(5000)
    expect(await done).toBe('ok')
    const d = new DataView(sim.sent.find((m) => m[2] === 0x81 && m[3] === Port.D)!.slice().buffer)
    // Half a second at -20 %, at most 40 % power.
    expect([d.getUint8(5), d.getUint16(6, true), d.getInt8(8), d.getUint8(9)]).toEqual([
      0x09, 500, -20, 40,
    ])
    expect(motorZero('D')).toBeGreaterThan(0)
    expect(sim.motor(Port.D).position).toBe(motorZero('D'))
    expect(strumCalibration.tapSensitivity).toBe(7)
  })

  it('disco lights run the hub light through its colours; drums play their sound', async () => {
    const { sim, hub, rt, played } = await connected()
    cleanup = () => hub.disconnect()
    const seen: number[] = []
    rt.start(run(b(T.disco), b(T.drumSnare), b(T.drumBuzz)))
    for (let i = 0; i < 40; i++) {
      await tick(50)
      if (seen[seen.length - 1] !== sim.led) seen.push(sim.led)
    }
    expect(seen.slice(-DISCO_COLORS.length)).toEqual([...DISCO_COLORS])
    expect(played).toEqual(['drum-snare', 'drum-buzz'])
  })

  it('the surprise bass picks a chord at random', async () => {
    const { hub, rt, played } = await connected({ random: () => 0.5 })
    cleanup = () => hub.disconnect()
    rt.start(run(b(T.bassSurprise)))
    await tick(400)
    expect(played).toEqual([instrumentId('bass', 'pick', 2)])
  })

  it('every activity but the first lets the strum bar find its middle', () => {
    for (const m of guitar.milestones.filter((x) => !x.comingLater))
      expect(m.activity.calibration, m.id).toBe(m.id === 'neck' ? undefined : strumCalibration)
  })

  it('the rock show plays its drum on a tap, not on a noise', () => {
    for (const id of ['rock', 'band']) {
      const types = paletteTypes(activity(id).palette ?? [])
      expect(types).toContain('onTap')
      expect(types).not.toContain('onLoud')
    }
  })

  it('the violin stroke block plays the stroke picked on it, also from an old program', async () => {
    const { hub, rt, played } = await connected()
    cleanup = () => hub.disconnect()
    const p = run(
      b(T.chordViolin, { stroke: 3 }),
      b(T.chordViolin, { color: Color.Red }), // as saved before
      b(T.chordViolin, { stroke: 2 }),
    )
    expect(parseProgram(p).ok).toBe(true)
    rt.start(p)
    await tick(3000)
    expect(played).toEqual(['bowLoud', 'bowSoft', 'bowMid'].map((x) => `inst:violin:${x}:0`))
  })

  it('the violin bows harder the faster the bar moves', () => {
    expect(bowStroke(0)).toBe('bowSoft')
    expect(bowStroke(BOW_MID_SPEED + 1)).toBe('bowMid')
    expect(bowStroke(BOW_LOUD_SPEED + 1)).toBe('bowLoud')
  })

  it('moving the strum bar fast starts the bow strip again and again; the violin follows', async () => {
    const calls: [string, unknown][] = []
    const { sim, hub, rt } = await connected({
      playSound: (id, fx) => {
        calls.push([id, fx])
        return Promise.resolve()
      },
    })
    cleanup = () => hub.disconnect()
    sim.setColor(Color.None, 1) // the violin does not care for the fret
    rt.start(prog([b(T.onBow), b(T.violin)]))
    await tick(300)
    expect(calls).toHaveLength(0)
    // Rub the bar back and forth fast: 30° every 30 ms.
    for (let i = 0; i < 60; i++) {
      sim.turnByHand(Port.D, i % 2 ? 0 : 30)
      await tick(30)
    }
    const violins = calls.map(([id]) => id).filter((id) => id.startsWith('inst:violin:'))
    expect(violins.length).toBeGreaterThanOrEqual(2)
    expect(violins[0]).toBe(instrumentId('violin', 'bowLoud', 0))
    // Resting: no more strokes.
    await tick(300)
    const n = calls.length
    await tick(2000)
    expect(calls).toHaveLength(n)
    await rt.stop()
  })

  it('the neck bends smoothly: higher near the body, lower far away', () => {
    const at = (k: number) => neckPitch(snap({ distanceMm: steps(k) }))
    expect(at(NECK_PITCH_MIDDLE)).toBeCloseTo(0)
    expect(at(0)).toBeGreaterThan(at(1))
    expect(at(4)).toBeLessThan(0)
    expect(at(9)).toBeGreaterThan(at(10))
    expect(neckPitch(snap({}))).toBe(0)
  })

  it('pitch from the neck bends every later sound by the place of the slider, until Stop', async () => {
    const calls: [string, unknown][] = []
    const { sim, hub, rt } = await connected({
      playSound: (id, fx) => {
        calls.push([id, fx])
        return Promise.resolve()
      },
    })
    cleanup = () => hub.disconnect()
    sim.setColor(Color.None, 0) // the first fret, nearest the body
    rt.start(
      run(
        b(T.pitchNeck),
        b(T.chordViolin, { stroke: 2 }),
        b('soundEcho', { echo: 30 }),
        b(T.cheer),
      ),
    )
    await tick(1500)
    const pitch = NECK_PITCH_MIDDLE * NECK_PITCH_PER_STEP
    expect(calls).toEqual([
      [instrumentId('violin', 'bowMid', 0), { pitch, echo: 0 }],
      ['cheer', { pitch, echo: 30 }],
    ])
    await rt.stop()
  })
})
