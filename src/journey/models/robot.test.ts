import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { autoCalibrate } from '../autoCalibrate'
import { paletteTypes } from '../palette'
import { signal } from '@preact/signals'
import { MoveHub } from '../../hub/moveHub'
import { t } from '../../i18n'
import { Color, Port } from '../../lwp3/constants'
import { getBlockDef, registerModelBlock } from '../../program/blocks'
import { Runtime, sensorNeeds, type RuntimeEnv } from '../../program/runtime'
import { parseProgram, PROGRAM_VERSION, type Block, type Program } from '../../program/types'
import { SimHub, SimTransport } from '../../sim/simHub'
import { installPack } from '../packs'
import { clearMotorZeros, motorZero, setMotorZero } from '../zero'
import { ROBOT_ICONS } from './robotIcons'
import {
  ARC_INNER,
  ARC_OUTER,
  BACK_DEG_PER_STEP,
  BACK_SPEED,
  DEG_PER_STEP,
  dizzyMeter,
  DRIVE_DIRECTION,
  DRIVE_SPEED,
  HEAD_DIRECTION,
  HEAD_STOP_DEG,
  headCalibration,
  headDeg,
  robot,
  SPIN_SPEED,
  T,
  tiredMeter,
  TURBO_SPEED,
  TURN_DEG_PER_DEG,
  TURN_SPEED,
} from './robot'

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

/** Motor commands the app sent: [port, sub-command, value(s)]. */
function commands(sim: SimHub) {
  return sim.sent
    .filter((m) => m[2] === 0x81 && m[3] !== Port.Led)
    .map((m) => {
      const dv = new DataView(m.buffer, m.byteOffset, m.byteLength)
      const sub = m[5]!
      if (sub === 0x0b) return [m[3], 'deg', dv.getUint32(6, true), dv.getInt8(10)]
      if (sub === 0x09) return [m[3], 'time', dv.getUint16(6, true), dv.getInt8(8)]
      if (sub === 0x07) return [m[3], 'speed', dv.getInt8(6)]
      if (sub === 0x51 || sub === 0x02) return [m[3], 'power', dv.getInt8(7)]
      if (sub === 0x08) return [m[3], 'speed2', dv.getInt8(6), dv.getInt8(7)]
      if (sub === 0x0d) return [m[3], 'goto', dv.getInt32(6, true), dv.getInt8(10)]
      return [m[3], sub]
    })
}

const BRAKE = 127
const EMPTY = { tilt: null, color: null, distanceMm: null, micLevel: null }
const D = DRIVE_SPEED * DRIVE_DIRECTION
/** Where a look sends the head motor, with its zero at 0. */
const look = (x: number) => headDeg(x) * HEAD_DIRECTION
const headMoves = (sim: SimHub) => commands(sim).filter((c) => c[0] === Port.D && c[1] === 'goto')
const trackMoves = (sim: SimHub) => commands(sim).filter((c) => c[0] !== Port.D)
/** A voice that needs this long for every line. */
const voice = (ms: number, said: string[] = []) => ({
  speak: (text: string) => {
    said.push(text)
    return new Promise<void>((r) => setTimeout(r, ms))
  },
})
const strips = (...list: Block[][]): Program => ({
  version: PROGRAM_VERSION,
  strips: list.map((blocks, i) => ({ id: `s${i}`, x: 0, y: i * 150, blocks })),
})

let cleanup: (() => Promise<void>) | null = null
beforeAll(() => installPack(robot))
beforeEach(() => {
  vi.useFakeTimers()
  clearMotorZeros()
})
afterEach(async () => {
  await cleanup?.()
  cleanup = null
  vi.useRealTimers()
})

describe('robot pack', () => {
  it('registers every block its palettes, premades and goals use', () => {
    for (const m of robot.milestones) {
      for (const type of paletteTypes(m.activity.palette ?? []))
        expect(getBlockDef(type), type).toBeDefined()
      if (m.activity.premade) expect(parseProgram(m.activity.premade).ok).toBe(true)
      for (const type of m.activity.goal?.requires ?? []) expect(getBlockDef(type)).toBeDefined()
    }
    for (const type of Object.keys(robot.labels)) expect(getBlockDef(type), type).toBeDefined()
    expect(getBlockDef(T.onHandshake)?.category).toBe('trigger')
    expect(getBlockDef(T.talk)?.category).toBe('model')
  })

  it('build palettes have 7, 12 and 17 blocks', () => {
    const size = (id: string) => robot.milestones.find((m) => m.id === id)?.activity.palette?.length
    expect([size('head'), size('tracks'), size('arms')]).toEqual([7, 12, 17])
  })

  it('later activities unlock after the arms, never after a coming-later card', () => {
    const later = new Set(robot.milestones.filter((m) => m.comingLater).map((m) => m.id))
    robot.milestones.forEach((m, i) => {
      if (m.comingLater || i === 0) return
      const before = m.unlockAfter ?? robot.milestones[i - 1]?.id
      expect(later.has(before ?? ''), m.id).toBe(false)
    })
  })

  it('forward and back turn A and B by steps × the step degrees', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    rt.start(run(b(T.forward, { steps: 2 })))
    await tick(50)
    expect(commands(sim)).toEqual([
      [Port.A, 'deg', 2 * DEG_PER_STEP, D],
      [Port.B, 'deg', 2 * DEG_PER_STEP, D],
    ])
    await tick(10000)
    rt.start(run(b(T.back, { steps: 1 })))
    await tick(50)
    const back = BACK_SPEED * DRIVE_DIRECTION
    expect(commands(sim).slice(-2)).toEqual([
      [Port.A, 'deg', BACK_DEG_PER_STEP, -back],
      [Port.B, 'deg', BACK_DEG_PER_STEP, -back],
    ])
  })

  it('turns run the tracks opposite ways while the head looks ahead into the turn', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    rt.start(run(b(T.turnRight, { degrees: 90 }), b(T.turnLeft, { degrees: 45 })))
    await tick(50)
    expect(trackMoves(sim)).toEqual([]) // the head starts first
    expect(headMoves(sim)).toEqual([[Port.D, 'goto', look(-90), 30]])
    await tick(100)
    const T90 = Math.round(90 * TURN_DEG_PER_DEG)
    const sp = TURN_SPEED * DRIVE_DIRECTION
    expect(trackMoves(sim)).toEqual([
      [Port.A, 'deg', T90, sp],
      [Port.B, 'deg', T90, -sp],
    ])
    await tick(20000)
    const T45 = Math.round(45 * TURN_DEG_PER_DEG)
    expect(trackMoves(sim).slice(2)).toEqual([
      [Port.A, 'deg', T45, -sp],
      [Port.B, 'deg', T45, sp],
    ])
    expect(headMoves(sim).map((c) => c[2])).toEqual([look(-90), look(15), look(100), look(-15)])
  })

  it('turn-around and spin take an angle, and a minus angle turns the other way', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    rt.start(run(b(T.spin, { degrees: -20 }), b(T.turnAround)))
    await tick(20000)
    const sp = SPIN_SPEED * DRIVE_DIRECTION
    expect(commands(sim)).toEqual([
      [Port.A, 'deg', 55, -sp],
      [Port.B, 'deg', 55, sp],
      [Port.A, 'deg', 495, -15 * DRIVE_DIRECTION],
      [Port.B, 'deg', 495, 15 * DRIVE_DIRECTION],
    ])
  })

  it('curves go by angle: the outer track faster and further', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    rt.start(run(b(T.arcLeft), b(T.arcRight, { degrees: 90 })))
    await tick(60000)
    const leg = (port: number, l: typeof ARC_OUTER, angle: number) => [
      port,
      'deg',
      Math.round(l.deg * angle),
      l.speed * DRIVE_DIRECTION,
    ]
    expect(commands(sim)).toEqual([
      leg(Port.A, ARC_INNER, 45),
      leg(Port.B, ARC_OUTER, 45),
      leg(Port.A, ARC_OUTER, 90),
      leg(Port.B, ARC_INNER, 90),
    ])
    // The same robot: a curve and a turn on the spot need the same difference of the tracks.
    expect(ARC_OUTER.deg - ARC_INNER.deg).toBeCloseTo(2 * TURN_DEG_PER_DEG)
  })

  it('moves take parts of a step', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    rt.start(run(b(T.turbo, { steps: 0.5 })))
    await tick(50)
    expect(commands(sim)[0]).toEqual([Port.A, 'deg', 229, TURBO_SPEED * DRIVE_DIRECTION])
  })

  it('head blocks go to places counted from the calibrated zero, then brake', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    setMotorZero('D', 100)
    rt.start(run(b(T.headLeft, { speed: -50 }), b(T.headRight), b(T.headStraight)))
    await tick(12000)
    expect(commands(sim)).toEqual([
      [Port.D, 'goto', 100 + look(100), 50],
      [Port.D, 'power', BRAKE],
      [Port.D, 'goto', 100 + look(-100), 50],
      [Port.D, 'power', BRAKE],
      [Port.D, 'goto', 100 + look(0), 50],
      [Port.D, 'power', BRAKE],
    ])
  })

  it('the head calibration finds the left stop and looks straight ahead', async () => {
    const { sim, hub } = await connected()
    cleanup = () => hub.disconnect()
    expect(headCalibration.tapSensitivity).toBe(2)
    const done = autoCalibrate(hub, headCalibration.auto)
    await tick(5000)
    expect(await done).toBe('ok')
    expect(commands(sim)[0]).toEqual([Port.D, 'time', 800, -50 * HEAD_DIRECTION])
    const stop = motorZero('D') + HEAD_STOP_DEG * HEAD_DIRECTION
    expect(Math.round(sim.motor(Port.D).position)).toBe(stop + 40 * HEAD_DIRECTION)
    for (const m of robot.milestones)
      if (!m.comingLater) expect(m.activity.calibration, m.id).toBe(headCalibration)
  })

  it('the head moves while the robot speaks and stops when the line ends', async () => {
    const { sim, hub, rt } = await connected(voice(3000))
    cleanup = () => hub.disconnect()
    rt.start(run(b(T.grumpy), b('wait', { seconds: 5 })))
    await tick(2900)
    expect(headMoves(sim).length).toBeGreaterThan(1)
    await tick(300)
    const n = commands(sim).length
    expect(commands(sim).at(-1)).toEqual([Port.D, 'power', BRAKE])
    await tick(3000)
    expect(commands(sim)).toHaveLength(n)
    expect(sim.motor(Port.D).speed).toBe(0)
    expect(trackMoves(sim)).toEqual([])
  })

  it('Stop during a line leaves no head move behind', async () => {
    const { sim, hub, rt } = await connected(voice(3000))
    cleanup = () => hub.disconnect()
    rt.start(run(b(T.talk)))
    await tick(500)
    void rt.stop()
    await tick(100)
    const n = commands(sim).length
    await tick(5000)
    expect(commands(sim)).toHaveLength(n)
    expect(rt.error.value).toBeNull()
  })

  it('speech blocks speak their line and wait for it', async () => {
    const said: string[] = []
    let end: () => void = () => undefined
    const { hub, rt } = await connected({
      speak: (text) => {
        said.push(text)
        return new Promise<void>((r) => (end = r))
      },
    })
    cleanup = () => hub.disconnect()
    rt.start(run(b(T.talk, { phrase: 'theBest' }), b(T.cheer)))
    await tick(50)
    expect(said).toEqual([t('say.theBest')])
    await tick(5000)
    expect(said).toHaveLength(1) // still waiting for the first line to end
    end()
    await tick(10)
    expect(said).toEqual([t('say.theBest'), t('say.zoom')])
  })

  it('a talk block without a speech provider does not block the strip', async () => {
    const { hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    rt.start(run(b(T.talk), b(T.cheer)))
    await tick(50)
    expect(rt.running.value).toBe(true)
    expect(rt.activeStrips.value.size).toBe(0)
  })

  it('the handshake trigger starts its strip when the hub feels a tap', async () => {
    const said: string[] = []
    const { sim, hub, rt } = await connected({
      speak: async (text) => {
        said.push(text)
      },
    })
    cleanup = () => hub.disconnect()
    sim.setColor(Color.None, 1) // a hand near the sensor no longer counts
    const p: Program = {
      version: PROGRAM_VERSION,
      strips: [
        { id: 'h', x: 0, y: 0, blocks: [b(T.onHandshake), b(T.talk, { phrase: 'hiFriend' })] },
      ],
    }
    expect(sensorNeeds(p)).toMatchObject({ tap: true, distance: false })
    rt.start(p)
    await tick(300)
    expect(said).toEqual([])
    sim.tap()
    await tick(300)
    expect(said).toEqual([t('say.hiFriend')])
  })

  it('wait for a handshake waits for a new tap', async () => {
    const said: string[] = []
    const { sim, hub, rt } = await connected({
      speak: async (text) => {
        said.push(text)
      },
    })
    cleanup = () => hub.disconnect()
    sim.taps = 3 // earlier taps do not count
    const p = run(b(T.waitHandshake), b(T.cheer))
    expect(sensorNeeds(p).tap).toBe(true)
    rt.start(p)
    await tick(500)
    expect(said).toEqual([])
    sim.tap()
    await tick(300)
    expect(said).toEqual([t('say.zoom')])
  })

  it('wait for a loud sound reads the microphone', async () => {
    const level = signal(0)
    const said: string[] = []
    const startMic = vi.fn()
    const { hub, rt } = await connected({
      micLevel: level,
      startMic,
      speak: async (text) => {
        said.push(text)
      },
    })
    cleanup = () => hub.disconnect()
    rt.start(run(b(T.waitLoud, { loud: 4 }), b(T.cheer)))
    await tick(300)
    expect(startMic).toHaveBeenCalled()
    expect(said).toEqual([])
    level.value = 4
    await tick(300)
    expect(said).toEqual([])
    level.value = 5
    await tick(300)
    expect(said).toEqual([t('say.zoom')])
  })

  it('the wake-up block finds the head stop again, then moves the head and speaks', async () => {
    const said: string[] = []
    const { sim, hub, rt } = await connected(voice(2000, said))
    cleanup = () => hub.disconnect()
    rt.start(run(b(T.wakeUp)))
    await tick(1000)
    expect(commands(sim)[0]).toEqual([Port.D, 'time', 800, -50 * HEAD_DIRECTION])
    expect(motorZero('D')).not.toBe(0)
    await tick(15000)
    expect(headMoves(sim).length).toBeGreaterThan(5)
    expect(said).toEqual([t('say.systemCheck'), t('say.hiFriend')])
  })

  it('has a glyph for every block and card', () => {
    const ids = [
      ...(robot.blocks ?? []).map((x) => x.iconId),
      ...robot.composites.map((x) => x.iconId),
      ...robot.milestones.map((m) => m.glyph).filter((g) => g !== 'free'),
    ]
    for (const id of ids) expect(ROBOT_ICONS[id], id).toBeDefined()
  })

  it('later activities start on an empty canvas', () => {
    for (const id of ['patrol', 'dance', 'race', 'moods', 'behaviours'])
      expect(robot.milestones.find((m) => m.id === id)?.activity.premade?.strips, id).toEqual([])
  })

  it('later-theme palettes have their sizes', () => {
    const size = (id: string) => robot.milestones.find((m) => m.id === id)?.activity.palette?.length
    expect([size('patrol'), size('dance'), size('race'), size('moods')]).toEqual([20, 16, 14, 22])
    // Dizzy and tired: 39, with record-your-own.
    expect(size('behaviours')).toBe(39)
    const pal = (id: string) =>
      paletteTypes(robot.milestones.find((m) => m.id === id)?.activity.palette ?? [])
    expect(pal('behaviours')).toEqual(
      expect.arrayContaining([T.onTired, T.basic, T.sad, T.excited, 'playRecording']),
    )
    expect(pal('moods')).toContain('playRecording')
  })

  it('the ID check asks, and thanks for a card close to the sensor', async () => {
    const said: string[] = []
    const { sim, hub, rt } = await connected(voice(1000, said))
    cleanup = () => hub.disconnect()
    sim.setColor(Color.None, 5) // not close enough
    const p = run(b(T.idCheck))
    expect(sensorNeeds(p)).toMatchObject({ distance: true, tap: false })
    rt.start(p)
    await tick(2000)
    expect(said).toEqual([t('say.showId')])
    sim.setColor(Color.None, 4)
    await tick(5000)
    expect(said).toEqual([t('say.showId'), t('say.idOk')])
    expect(trackMoves(sim)).toEqual([])
    expect(headMoves(sim).at(-1)![2]).toBe(look(0))
  })

  it('the ID check asks again and then comes after you', async () => {
    const said: string[] = []
    const { sim, hub, rt } = await connected(voice(1000, said))
    cleanup = () => hub.disconnect()
    sim.setColor(Color.None, 10)
    rt.start(run(b(T.idCheck)))
    await tick(6000)
    expect(said).toEqual([t('say.showId'), t('say.showId')])
    expect(trackMoves(sim)).toEqual([])
    await tick(6000)
    expect(said.at(-1)).toBe(t('say.idBad'))
    expect(trackMoves(sim)[0]).toEqual([Port.A, 'deg', 100, 100 * DRIVE_DIRECTION])
  })

  it('the siren flashes red and blue with a beep', async () => {
    const sounds: string[] = []
    const { sim, hub, rt } = await connected({
      playSound: async (id) => {
        sounds.push(id)
      },
    })
    cleanup = () => hub.disconnect()
    rt.start(run(b(T.siren)))
    await tick(2000)
    const leds = sim.sent.filter((m) => m[2] === 0x81 && m[3] === Port.Led).map((m) => m.at(-1))
    expect(leds).toEqual([Color.Red, Color.Blue])
    expect(sounds).toEqual(['beep'])
  })

  it('a surprise turn spins to the right, faster and faster, for a random time', async () => {
    const { sim, hub, rt } = await connected({ random: () => 0 })
    cleanup = () => hub.disconnect()
    rt.start(run(b(T.turnRandom)))
    await tick(2450)
    const runs = commands(sim)
    expect(runs[0]).toEqual([Port.AB, 'speed2', 10 * DRIVE_DIRECTION, -10 * DRIVE_DIRECTION])
    expect(runs.at(-1)).toEqual([Port.AB, 'speed2', 22 * DRIVE_DIRECTION, -22 * DRIVE_DIRECTION])
    await tick(300) // 2.5 s is the shortest
    expect(commands(sim).at(-1)).toEqual([Port.AB, 'power', BRAKE])
    expect(sim.motor(Port.A).speed).toBe(0)
  })

  it('the wiggle goes right and left with the head, the swing changes sides', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    rt.start(run(b(T.dance1)))
    await tick(5000)
    const d = 100 * DRIVE_DIRECTION
    const runs = () => commands(sim).filter((c) => c[1] === 'speed2')
    expect(runs()).toEqual([
      [Port.AB, 'speed2', d, -d],
      [Port.AB, 'speed2', -d, d],
    ])
    expect(headMoves(sim).map((c) => c[2])).toEqual([look(-50), look(50)])
    rt.start(run(b(T.dance2), b(T.dance2)))
    await tick(10000)
    const s = 40 * DRIVE_DIRECTION
    expect(runs().slice(2)).toEqual([
      [Port.AB, 'speed2', s, -s],
      [Port.AB, 'speed2', -s, s],
    ])
    expect(headMoves(sim).map((c) => c[2])).toEqual([-50, 50, 90, -50].map(look))
  })

  it('a race started again by a tap stops the tracks the first one left turning', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    rt.start(strips([b('onTap'), b(T.race)]))
    await tick(1500)
    sim.tap()
    await tick(300)
    rt.control.value = { kind: 'race', steer: 50, gas: true }
    await tick(4000)
    expect(sim.motor(Port.A).speed).not.toBe(0)
    rt.control.value = { kind: 'race', steer: 50, gas: false }
    await tick(50)
    sim.tap()
    await tick(1500)
    expect(sim.motor(Port.A).speed).toBe(0)
    expect(sim.motor(Port.B).speed).toBe(0)
    await rt.stop()
  })

  it('the race drives with the pedal and the steering slider until another strip stops it', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    rt.start(
      strips(
        [b('start'), b(T.race)],
        [b('start'), b('wait', { seconds: 9 }), b('stopOthers'), b('wait', { seconds: 1 })],
      ),
    )
    const last = () =>
      commands(sim)
        .filter((c) => c[1] === 'speed2')
        .at(-1)
        ?.slice(2)
        .map((v) => Number(v) * DRIVE_DIRECTION + 0)
    await tick(500)
    expect(rt.control.value).toEqual({ kind: 'race', steer: 50, gas: false })
    expect(commands(sim)).toEqual([[Port.AB, 'speed2', 0, 0]]) // stands still
    rt.control.value = { kind: 'race', steer: 50, gas: true }
    await tick(1000)
    expect(last()![0]).toBeGreaterThan(20)
    expect(last()![0]).toBeLessThan(35)
    expect(last()![1]).toBe(last()![0])
    rt.control.value = { kind: 'race', steer: 25, gas: true } // to the left
    await tick(4500)
    expect(last()).toEqual([60, 100])
    rt.control.value = { kind: 'race', steer: 50, gas: false }
    await tick(1500)
    expect(last()).toEqual([0, 0])
    await tick(2000)
    expect(rt.control.value).toBeNull()
    expect(rt.activeStrips.value.has('s0')).toBe(false)
  })

  it('a race pedal held at full speed for too long stops working for a moment', async () => {
    const sounds: string[] = []
    const { sim, hub, rt } = await connected({
      playSound: async (id) => {
        sounds.push(id)
      },
    })
    cleanup = () => hub.disconnect()
    rt.start(run(b(T.race)))
    rt.control.value = { kind: 'race', steer: 50, gas: true }
    await tick(6000)
    expect(sounds).toEqual([])
    expect(Math.abs(sim.motor(Port.A).speed)).toBe(100)
    await tick(2000)
    expect(sounds).toEqual(['oops'])
    expect(sim.motor(Port.A).speed).toBe(0)
    await tick(2000)
    expect(Math.abs(sim.motor(Port.A).speed)).toBeGreaterThan(0)
  })

  it('a race waits while another strip moves the tracks', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    rt.start(strips([b('start'), b(T.race)], [b('start'), b('wait'), b(T.turbo)]))
    rt.control.value = { kind: 'race', steer: 50, gas: true }
    await tick(1200)
    const n = commands(sim).length
    expect(commands(sim).at(-1)).toEqual([
      Port.B,
      'deg',
      DEG_PER_STEP,
      TURBO_SPEED * DRIVE_DIRECTION,
    ])
    await tick(1000)
    expect(commands(sim)).toHaveLength(n)
    await tick(4000)
    expect(commands(sim).at(-1)![1]).toBe('speed2')
  })

  it('the countdown runs down on the screen, then its strip goes on', async () => {
    const said: string[] = []
    const { hub, rt } = await connected(voice(10, said))
    cleanup = () => hub.disconnect()
    rt.start(
      strips(
        [b('start'), b(T.countdown, { seconds: 5 }), b(T.cheer)],
        [b('start'), b('wait', { seconds: 60 })],
      ),
    )
    await tick(2500)
    expect(rt.counter.value).toEqual({ value: 5, from: 5 }) // three beeps first
    await tick(3000)
    expect(rt.counter.value!.value).toBe(3)
    expect(said).toEqual([])
    await tick(3500)
    expect(rt.counter.value).toBeNull()
    expect(said).toEqual([t('say.zoom')])
    expect(rt.activeStrips.value.has('s1')).toBe(true)
  })

  it('the happy block says the line chosen on it', async () => {
    const said: string[] = []
    const { hub, rt } = await connected({
      speak: async (text) => {
        said.push(text)
      },
    })
    cleanup = () => hub.disconnect()
    rt.start(run(b(T.happy, { phrase: 'feelGreat' })))
    await tick(10000)
    expect(said).toEqual([t('say.feelGreat')])
  })

  it('disco lights run through six colours three times', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    rt.start(run(b(T.disco)))
    await tick(3000)
    const leds = sim.sent.filter((m) => m[2] === 0x81 && m[3] === Port.Led).map((m) => m.at(-1))
    expect(leds).toHaveLength(18)
    expect(new Set(leds).size).toBe(6)
  })

  it('excited drives back and forward twice and spins while it speaks', async () => {
    const said: string[] = []
    const { sim, hub, rt } = await connected(voice(1000, said))
    cleanup = () => hub.disconnect()
    rt.start(run(b(T.excited)))
    await tick(100)
    expect(said).toEqual([t('say.wooHoo')])
    expect(trackMoves(sim)[0]).toEqual([Port.A, 'deg', 85, -BACK_SPEED * DRIVE_DIRECTION])
    await tick(30000)
    const a = trackMoves(sim).filter((c) => c[0] === Port.A)
    expect(a.map((c) => c[2])).toEqual([85, 91, 85, 91, 990])
    expect(said).toEqual([t('say.wooHoo'), t('say.bestDay')])
  })

  it('the tired meter counts fast driving, not slow driving, spinning or standing', () => {
    let now = 0
    const meter = tiredMeter(() => now)
    const feed = (A: number, B: number) => {
      now += 100
      return meter({ ...EMPTY, motorSpeed: { A, B } })
    }
    for (let i = 0; i < 30; i++) expect(feed(50, -50)).toBe(false)
    for (let i = 0; i < 30; i++) expect(feed(15, 15)).toBe(false)
    // Driving: tired once the counter passes 15, for a second.
    let first = -1
    for (let i = 1; i <= 25 && first < 0; i++) if (feed(-50, -50)) first = i
    expect(first).toBe(17)
    for (let i = 0; i < 30; i++) feed(0, 0)
    expect(feed(0, 0)).toBe(false)
  })

  it('the dizzy meter counts spinning time, not driving or standing', () => {
    let now = 0
    const meter = dizzyMeter(() => now)
    const feed = (A: number, B: number, ms = 100) => {
      now += ms
      return meter({ ...EMPTY, motorSpeed: { A, B } })
    }
    for (let i = 0; i < 30; i++) expect(feed(50, 50)).toBe(false)
    let first = -1
    for (let i = 1; i <= 20 && first < 0; i++) if (feed(50, -50)) first = i
    expect(first).toBe(12)
    for (let i = 0; i < 30; i++) feed(0, 0)
    expect(feed(0, 0)).toBe(false)
    // A long rest without readings is no spinning, before or after a short spin.
    expect(feed(50, -50, 60000)).toBe(false)
    expect(feed(50, -50, 60000)).toBe(false)
  })

  it('dizzy and tired: spinning starts the dizzy strip, ten quiet seconds the sleepy one', async () => {
    const said: string[] = []
    const { sim, hub, rt } = await connected({
      speak: async (text) => {
        said.push(text)
      },
    })
    cleanup = () => hub.disconnect()
    const m = robot.milestones.find((x) => x.id === 'behaviours')!
    expect(m.comingLater).toBeFalsy()
    const p: Program = {
      version: PROGRAM_VERSION,
      strips: [
        { id: 'go', x: 0, y: 0, blocks: [b('start'), b(T.spin)] },
        { id: 'dizzy', x: 0, y: 0, blocks: [b(T.onTipped), b(T.feelBad, { phrase: 'dizzy' })] },
        {
          id: 'tired',
          x: 0,
          y: 150,
          blocks: [b(T.onInactive), b(T.feelBad, { phrase: 'sleepy' })],
        },
      ],
    }
    rt.start(p)
    await tick(800)
    expect(said).toEqual([])
    // A full spin takes many seconds in the simulator; dizzy after about 1 s.
    await tick(4000)
    expect(said[0]).toBe(t('say.dizzy'))
    while (sim.motor(Port.A).speed !== 0) await tick(100)
    await tick(9000)
    expect(said).not.toContain(t('say.sleepy'))
    await tick(1500)
    expect(said).toContain(t('say.sleepy'))
    await rt.stop()
  }, 20_000) // many simulated seconds: slow on a busy machine

  it('a model block may be a sensor trigger, but not a play trigger', () => {
    expect(() =>
      registerModelBlock({
        type: 'testPlayTrigger',
        category: 'model',
        iconId: 'x',
        params: [],
        isTrigger: true,
        trigger: { kind: 'play' },
        run: async () => undefined,
      }),
    ).toThrow()
  })
})
