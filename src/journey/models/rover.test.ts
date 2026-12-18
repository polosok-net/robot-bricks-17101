import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { paletteTypes } from '../palette'
import { MoveHub } from '../../hub/moveHub'
import { Color, Port } from '../../lwp3/constants'
import { getBlockDef } from '../../program/blocks'
import { Runtime, sensorNeeds, type RuntimeEnv } from '../../program/runtime'
import { parseProgram, PROGRAM_VERSION, type Block, type Program } from '../../program/types'
import { SimHub, SimTransport } from '../../sim/simHub'
import { installPack } from '../packs'
import { clearMotorZeros, motorZero, setMotorZero } from '../zero'
import { ROVER_ICONS } from './roverIcons'
import { autoCalibrate } from '../autoCalibrate'
import {
  AIM_FIRST_DEG,
  AIM_SPEED,
  AIM_SWEEP_DEG,
  ARC_DEG_PER_DEG,
  ARC_SPEED,
  ARC_STEERING,
  ARM_DOWN_SPEED,
  ARM_FAST_DEG,
  ARM_READY_DEG,
  ARM_TOP_DEG,
  ARM_UP_DEG,
  ARM_UP_DIRECTION,
  ARM_UP_SPEED,
  BACK_DEG_PER_STEP,
  BACK_SPEED,
  BONK_S,
  CREEP_SPEED,
  DEG_PER_STEP,
  DRIVE_SPEED,
  firstCalibration,
  FUEL_READY_BEEP_MS,
  FUEL_READY_BEEPS,
  hammerCalibration,
  LEFT_DIRECTION,
  liftCalibration,
  RACE_COOL_MS,
  RIGHT_DIRECTION,
  rover,
  SPIN_SPEED,
  T,
  TURBO_SPEED,
  TURN_AROUND_SPEED,
  TURN_DEG_PER_DEG,
  TURN_SPEED,
  WALL_SPEED,
  wheelShares,
} from './rover'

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
const HOLD = [Port.D, 'speed', 0]
/** An arm position in the motor's own degrees (+ 0 turns -0 into 0). */
const at = (position: number) => position * ARM_UP_DIRECTION + 0
const armCommands = (sim: SimHub) => commands(sim).filter((c) => c[0] === Port.D)
/** The arm's moves to a position: [position, speed] in the model's direction. */
const armMoves = (sim: SimHub) =>
  armCommands(sim)
    .filter((c) => c[1] === 'goto')
    .map((c) => [Number(c[2]) * ARM_UP_DIRECTION + 0, c[3]])
/** Moves of both wheels by degrees, as [left speed, left degrees, right speed, right degrees]. */
function wheelMoves(sim: SimHub) {
  const of = (port: number) => commands(sim).filter((c) => c[0] === port && c[1] === 'deg')
  const right = of(Port.B)
  return of(Port.A).map((l, i) => [
    Number(l[3]) * LEFT_DIRECTION,
    l[2],
    Number(right[i]?.[3]) * RIGHT_DIRECTION,
    right[i]?.[2],
  ])
}
/** Both wheels driven together: [left, right] speeds. */
const drives = (sim: SimHub) =>
  commands(sim)
    .filter((c) => c[1] === 'speed2')
    .map((c) => [Number(c[2]) * LEFT_DIRECTION + 0, Number(c[3]) * RIGHT_DIRECTION + 0])
const strips = (...list: Block[][]): Program => ({
  version: PROGRAM_VERSION,
  strips: list.map((blocks, i) => ({ id: `s${i}`, x: 0, y: i * 150, blocks })),
})

let cleanup: (() => Promise<void>) | null = null
beforeAll(() => installPack(rover))
beforeEach(() => {
  vi.useFakeTimers()
  clearMotorZeros()
})
afterEach(async () => {
  await cleanup?.()
  cleanup = null
  vi.useRealTimers()
})

describe('rover pack', () => {
  it('registers every block its palettes, premades and goals use', () => {
    for (const m of rover.milestones) {
      for (const type of paletteTypes(m.activity.palette ?? []))
        expect(getBlockDef(type), type).toBeDefined()
      if (m.activity.premade) expect(parseProgram(m.activity.premade).ok).toBe(true)
      for (const type of m.activity.goal?.requires ?? []) expect(getBlockDef(type)).toBeDefined()
    }
    for (const type of Object.keys(rover.labels)) expect(getBlockDef(type), type).toBeDefined()
    expect(getBlockDef(T.onNear)?.category).toBe('trigger')
    expect(getBlockDef(T.liftUp)?.category).toBe('model')
  })

  it('has a glyph for every block and card', () => {
    const ids = [
      ...(rover.blocks ?? []).map((x) => x.iconId),
      ...rover.composites.map((x) => x.iconId),
      ...rover.milestones.map((m) => m.glyph).filter((g) => g !== 'free'),
    ]
    for (const id of ids) expect(ROVER_ICONS[id], id).toBeDefined()
  })

  it('build palettes have 6, 11 and 15 blocks', () => {
    const size = (id: string) => rover.milestones.find((m) => m.id === id)?.activity.palette?.length
    expect([size('lift'), size('fetch'), size('rescue')]).toEqual([6, 11, 15])
  })

  it('every activity lets the arm find the floor by itself, hammer games with the hammer', () => {
    for (const m of rover.milestones.filter((x) => !x.comingLater)) {
      const want =
        m.id === 'lift'
          ? firstCalibration
          : m.theme === 'hammer'
            ? hammerCalibration
            : liftCalibration
      expect(m.activity.calibration, m.id).toBe(want)
    }
  })

  it('calibrates: the floor is a little above the stop, and the hammer waits up in the air', async () => {
    const { sim, hub } = await connected()
    cleanup = () => hub.disconnect()
    const first = autoCalibrate(hub, firstCalibration.auto)
    await tick(15000)
    expect(await first).toBe('ok')
    const position = () => (sim.motor(Port.D).position - motorZero('D')) * ARM_UP_DIRECTION
    expect(Math.abs(position())).toBeLessThan(2)
    expect(armCommands(sim)[0]).toEqual([Port.D, 'time', 1400, at(-100)])

    const hammer = autoCalibrate(hub, hammerCalibration.auto)
    await tick(15000)
    expect(await hammer).toBe('ok')
    expect(Math.abs(position() - ARM_READY_DEG)).toBeLessThan(2)
  })

  it('the first calibration notices an arm that does not get up', async () => {
    const { sim, hub } = await connected()
    cleanup = () => hub.disconnect()
    sim.stall(Port.D, true)
    const done = autoCalibrate(hub, firstCalibration.auto)
    await tick(20000)
    expect(await done).toBe('blocked')
  })

  it('later activities never unlock after a coming-later card', () => {
    const later = new Set(rover.milestones.filter((m) => m.comingLater).map((m) => m.id))
    rover.milestones.forEach((m, i) => {
      if (m.comingLater || i === 0) return
      const before = m.unlockAfter ?? rover.milestones[i - 1]?.id
      expect(later.has(before ?? ''), m.id).toBe(false)
    })
  })

  it('lift up and down go to heights above the calibrated floor, then brake', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    setMotorZero('D', 20)
    // A speed saved by an older version is ignored.
    rt.start(run(b(T.liftUp, { speed: 90 }), b(T.liftDown)))
    await tick(12000)
    expect(armCommands(sim)).toEqual([
      [Port.D, 'goto', 20 + at(ARM_UP_DEG), ARM_UP_SPEED],
      [Port.D, 'power', BRAKE],
      [Port.D, 'goto', 20, ARM_DOWN_SPEED],
      [Port.D, 'power', BRAKE],
    ])
    expect(Math.round(sim.motor(Port.D).position)).toBe(20)
  })

  it('two lift-ups in a row do not push the arm further', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    rt.start(run(b(T.liftUp), b(T.liftUp)))
    await tick(12000)
    expect(armMoves(sim)).toHaveLength(1)
    expect(Math.round(sim.motor(Port.D).position)).toBe(at(ARM_UP_DEG))
  })

  it('the fast lift flings the arm up and brings it down again', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    rt.start(run(b(T.liftFast)))
    await tick(12000)
    expect(armMoves(sim)).toEqual([
      [ARM_FAST_DEG, 100],
      [0, 50],
    ])
  })

  it('the workout does two to four small slow lifts, then ends with the arm up', async () => {
    for (const [random, lifts] of [
      [0, 2],
      [0.99, 4],
    ] as const) {
      const { sim, hub, rt } = await connected({ random: () => random })
      rt.start(run(b(T.workout)))
      await tick(60000)
      expect(armMoves(sim)).toEqual([
        ...Array.from({ length: lifts }, () => [
          [30, 10],
          [0, 10],
        ]).flat(),
        [ARM_UP_DEG, 25],
      ])
      expect(rt.activeStrips.value.size).toBe(0)
      await hub.disconnect()
    }
  })

  it('the proud lift bounces the arm and leaves the wheels alone', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    rt.start(run(b(T.proud)))
    await tick(20000)
    expect(armMoves(sim)).toEqual([
      [150, 50],
      [90, 62],
      [135, 100],
      [90, 62],
      [135, 100],
      [0, 100],
    ])
    expect(commands(sim).every((c) => c[0] === Port.D)).toBe(true)
  })

  it('the scoop sweeps over the top, shakes there and comes back without driving', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    rt.start(run(b(T.scoop)))
    await tick(40000)
    expect(armMoves(sim)).toEqual([
      [ARM_TOP_DEG, 30],
      [255, 50],
      [270, 50],
      [0, 50],
    ])
    expect(commands(sim).every((c) => c[0] === Port.D)).toBe(true)
  })

  it('forward, back and turbo drive both wheels by steps, also far and in tenths', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    rt.start(
      run(
        b(T.forward, { steps: 10 }),
        b(T.forward, { steps: 0.5 }),
        b(T.back),
        b(T.turbo, { steps: 2 }),
      ),
    )
    await tick(300000)
    const both = (speed: number, deg: number) => [speed, deg, speed, deg]
    expect(wheelMoves(sim)).toEqual([
      both(DRIVE_SPEED, 10 * DEG_PER_STEP),
      both(DRIVE_SPEED, 0.5 * DEG_PER_STEP),
      both(-BACK_SPEED, BACK_DEG_PER_STEP),
      both(TURBO_SPEED, 2 * DEG_PER_STEP),
    ])
  })

  it('turns run the wheels opposite ways; a negative angle turns the other way', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    rt.start(
      run(
        b(T.turnRight, { degrees: 90 }),
        b(T.turnLeft, { degrees: 45 }),
        b(T.turnAround),
        b(T.turnAround, { degrees: -180 }),
        b(T.spin, { degrees: -90 }),
      ),
    )
    await tick(200000)
    const deg = (angle: number) => Math.round(angle * TURN_DEG_PER_DEG)
    const right = (angle: number, speed: number) => [speed, deg(angle), -speed, deg(angle)]
    const left = (angle: number, speed: number) => [-speed, deg(angle), speed, deg(angle)]
    expect(wheelMoves(sim)).toEqual([
      right(90, TURN_SPEED),
      left(45, TURN_SPEED),
      left(180, TURN_AROUND_SPEED),
      right(180, TURN_AROUND_SPEED),
      left(90, SPIN_SPEED),
    ])
    expect(sim.motor(Port.A).speed).toBe(0)
  })

  it('curves go by angle: the outer wheel goes faster and further than the inner one', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    rt.start(run(b(T.arcRight, { degrees: 45 }), b(T.arcLeft, { degrees: 45 })))
    await tick(100000)
    const [right, left] = wheelMoves(sim) as number[][]
    const [outerSpeed, outer, innerSpeed, inner] = right as [number, number, number, number]
    expect(outerSpeed).toBe(ARC_SPEED)
    expect(innerSpeed).toBe(22)
    expect((outer + inner) / 2).toBeCloseTo(45 * ARC_DEG_PER_DEG, 0)
    expect(inner / outer).toBeCloseTo(wheelShares(ARC_STEERING).right, 2)
    expect(left).toEqual([innerSpeed, inner, outerSpeed, outer])
  })

  it('the near triggers fire below their own number of steps', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    sim.setColor(Color.None, 10)
    const rest = () => b('wait', { seconds: 60 })
    const p = strips(
      [b(T.onNear), rest()],
      [b(T.onDistance), rest()],
      [b(T.onDistance, { steps: 9 }), rest()],
    )
    expect(sensorNeeds(p).distance).toBe(true)
    await tick(50)
    rt.start(p)
    const startedAt = async (steps: number) => {
      sim.setColor(Color.None, steps)
      await tick(300)
      return [...rt.activeStrips.value].sort()
    }
    expect(await startedAt(9)).toEqual([])
    expect(await startedAt(8)).toEqual(['s2'])
    expect(await startedAt(5)).toEqual(['s2'])
    expect(await startedAt(4)).toEqual(['s1', 's2'])
    expect(await startedAt(3)).toEqual(['s1', 's2'])
    expect(await startedAt(2)).toEqual(['s0', 's1', 's2'])
  })

  it('wait-near holds the strip until something is nearer than its steps', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    sim.setColor(Color.None, 5)
    rt.start(run(b(T.waitNear), b('led', { color: Color.Red })))
    await tick(500)
    expect(sim.led).not.toBe(Color.Red)
    sim.setColor(Color.None, 4)
    await tick(300)
    expect(sim.led).toBe(Color.Red)
  })

  it('sneak up drives very slowly until something is on the fork or the button is pressed', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    for (const stop of ['figure', 'button']) {
      sim.setColor(Color.None, 10)
      await tick(50)
      rt.start(run(b(T.creep)))
      await tick(30000)
      expect(drives(sim).at(-1)).toEqual([CREEP_SPEED, CREEP_SPEED])
      expect(sim.motor(Port.A).speed).not.toBe(0)
      expect(rt.control.value).toEqual({ kind: 'button', presses: 0 })
      if (stop === 'figure') sim.setColor(Color.None, 1)
      else rt.control.value = { kind: 'button', presses: 1 }
      await tick(200)
      expect(sim.motor(Port.A).speed).toBe(0)
      expect(sim.motor(Port.B).speed).toBe(0)
      expect(rt.control.value).toBeNull()
      expect(rt.activeStrips.value.size).toBe(0)
    }
  })

  it('later-theme palettes have their sizes', () => {
    const size = (id: string) => rover.milestones.find((m) => m.id === id)?.activity.palette?.length
    expect([size('bonk'), size('snooze'), size('race'), size('party')]).toEqual([9, 18, 17, 26])
  })

  it('snooze and race start empty, and their tutorials place every block of the goal', () => {
    for (const id of ['snooze', 'race']) {
      const a = rover.milestones.find((m) => m.id === id)!.activity
      expect(a.premade?.strips, id).toEqual([])
      const placed = a.tutorial.map((s) => s.advanceWhen.replace('blockPlaced:', ''))
      expect(placed[0], id).toBe('start')
      expect(placed, id).toEqual(expect.arrayContaining(a.goal!.requires))
    }
  })

  it('bonk hits down first, then holds the hammer up, ready for the next one', async () => {
    const played: string[] = []
    const { sim, hub, rt } = await connected({
      playSound: async (id) => {
        played.push(id)
      },
    })
    cleanup = () => hub.disconnect()
    rt.start(run(b(T.bonk)))
    await tick(15000)
    expect(armCommands(sim)).toEqual([
      [Port.D, 'time', BONK_S * 1000, at(-100)],
      [Port.D, 'goto', at(ARM_READY_DEG), 50],
      [Port.D, 'power', BRAKE],
      HOLD,
    ])
    expect(played).toEqual(['bump'])
  })

  it('bonk bonk bonk hits four times and whips round left, right and left in between', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    rt.start(run(b(T.bonkBonk)))
    await tick(60000)
    expect(armCommands(sim).filter((c) => c[1] === 'time')).toHaveLength(4)
    expect(armMoves(sim)).toEqual([
      [180, 100],
      [180, 100],
      [150, 100],
      [ARM_READY_DEG, 40],
    ])
    expect(armCommands(sim).at(-1)).toEqual(HOLD)
    expect(wheelMoves(sim)).toEqual([
      [-100, 200, 100, 200],
      [100, 350, -100, 350],
      [-100, 150, 100, 150],
    ])
  })

  it('the whirlwind pumps the arm while the rover spins', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    rt.start(run(b(T.whirl)))
    await tick(1500)
    expect(sim.motor(Port.A).speed).toBe(100 * LEFT_DIRECTION)
    expect(armMoves(sim).length).toBeGreaterThan(0)
    await tick(60000)
    expect(wheelMoves(sim)).toEqual([[100, 1800, -100, 1800]])
    expect(armMoves(sim)).toEqual([
      [45, 100],
      [150, 100],
      [45, 100],
      [150, 100],
      [45, 100],
      [ARM_READY_DEG, 50],
    ])
    expect(armCommands(sim).at(-1)).toEqual(HOLD)
  })

  it('the victory spin goes left while the arm nods twice', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    rt.start(run(b(T.victorySpin)))
    await tick(60000)
    expect(wheelMoves(sim)).toEqual([[-100, 1725, 100, 1725]])
    expect(armMoves(sim).map((m) => m[0])).toEqual([165, 135, 150, 165, 135, 150])
    expect(rt.activeStrips.value.size).toBe(0)
  })

  it('the dance hops back, turns left and rolls back while the arm waves', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    rt.start(run(b(T.dance)))
    await tick(90000)
    expect(wheelMoves(sim)).toEqual([
      [-100, 80, -100, 80],
      [-50, 420, 50, 420],
      [-20, 650, -20, 650],
    ])
    expect(armMoves(sim).map((m) => m[0])).toEqual([150, 165, 210, 165, 210, 0])
  })

  it('the snooze breathes twice: the arm floats and the rover rocks', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    rt.start(run(b(T.snooze)))
    await tick(40000)
    expect(armMoves(sim)).toEqual([
      [180, 5],
      [210, 5],
      [180, 5],
      [210, 5],
    ])
    expect(wheelMoves(sim).map((m) => m[0])).toEqual([10, -20, 10, -20])
    expect(rt.activeStrips.value.size).toBe(0)
  })

  it('a distance trigger with stop-others wakes the rover from its snooze loop', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    sim.setColor(Color.None, 10)
    rt.start(
      strips(
        [b('start'), { ...b('forever'), children: [b(T.snooze)] }],
        [b(T.onDistance), b('stopOthers'), b(T.bonk)],
      ),
    )
    await tick(3000)
    expect(rt.activeStrips.value).toEqual(new Set(['s0']))
    sim.setColor(Color.None, 1)
    await tick(300)
    expect(rt.activeStrips.value).toEqual(new Set(['s1']))
    // The hand goes away again, so one bonk is enough.
    sim.setColor(Color.None, 10)
    await tick(15000)
    expect(rt.activeStrips.value.size).toBe(0)
    expect(armMoves(sim).at(-1)).toEqual([ARM_READY_DEG, 50])
  })

  it('drives up to the wall and brakes there; other strips go on', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    sim.setColor(Color.None, 10)
    const p = strips(
      [b('start'), b(T.toWall), b('led', { color: Color.Red })],
      [b('start'), { ...b('forever'), children: [b('wait', { seconds: 1 })] }],
    )
    expect(sensorNeeds(p).distance).toBe(true)
    rt.start(p)
    await tick(60000)
    expect(drives(sim)).toEqual([[WALL_SPEED, WALL_SPEED]])
    // 6 sensor steps is not yet "at the wall"; 5 is.
    sim.setColor(Color.None, 6)
    await tick(300)
    expect(sim.motor(Port.A).speed).not.toBe(0)
    expect(rt.activeStrips.value.size).toBe(2)
    sim.setColor(Color.None, 5)
    await tick(300)
    expect(sim.motor(Port.A).speed).toBe(0)
    expect(sim.motor(Port.B).speed).toBe(0)
    expect(sim.led).toBe(Color.Red)
    expect(rt.activeStrips.value).toEqual(new Set(['s1']))
  })

  it('aim looks left and right by itself until the button is pressed, then goes on', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    rt.start(run(b(T.aim), b('led', { color: Color.Red })))
    await tick(60000)
    expect(rt.control.value).toEqual({ kind: 'button', presses: 0 })
    const s = AIM_SPEED
    expect(wheelMoves(sim).slice(0, 3)).toEqual([
      [s, AIM_FIRST_DEG, -s, AIM_FIRST_DEG],
      [-s, AIM_SWEEP_DEG, s, AIM_SWEEP_DEG],
      [s, AIM_SWEEP_DEG, -s, AIM_SWEEP_DEG],
    ])
    expect(sim.motor(Port.A).speed).not.toBe(0)
    const sweeps = wheelMoves(sim).length
    rt.control.value = { kind: 'button', presses: 1 }
    await tick(200)
    expect(rt.control.value).toBeNull()
    expect(sim.led).toBe(Color.Red)
    expect(sim.motor(Port.A).speed).toBe(0)
    expect(sim.motor(Port.B).speed).toBe(0)
    await tick(30000)
    expect(wheelMoves(sim)).toHaveLength(sweeps)
  })
})

describe('rover race', () => {
  const pedal = (rt: Runtime, gas: boolean, steer = 50) =>
    (rt.control.value = { kind: 'race', steer, gas })

  it('a race started again by a tap stops the wheels the first one left turning', async () => {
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

  it('the pedal makes the rover faster and faster, the slider steers', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    rt.start(run(b(T.race)))
    await tick(1000)
    expect(rt.control.value).toEqual({ kind: 'race', steer: 50, gas: false })
    expect(drives(sim)).toEqual([[0, 0]]) // stands still
    pedal(rt, true)
    await tick(1000)
    const [l, r] = drives(sim).at(-1)!
    expect(l).toBe(r)
    expect(l).toBeGreaterThan(20)
    expect(l).toBeLessThan(40)
    pedal(rt, true, 100)
    await tick(100)
    const [left, right] = drives(sim).at(-1)!
    expect(right! / left!).toBeCloseTo(wheelShares(40).right, 1)
    // Without gas it rolls out and stands still, and the race goes on.
    pedal(rt, false)
    await tick(2000)
    expect(drives(sim).at(-1)).toEqual([0, 0])
    expect(rt.activeStrips.value.size).toBe(1)
  })

  it('too long at top speed and the pedal does nothing for a while', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    rt.start(run(b(T.race)))
    await tick(100)
    pedal(rt, true)
    await tick(6000)
    expect(drives(sim).at(-1)).toEqual([100, 100])
    await tick(2500)
    expect(rt.control.value).toMatchObject({ gas: false })
    pedal(rt, true)
    await tick(200)
    expect(rt.control.value).toMatchObject({ gas: false })
    await tick(RACE_COOL_MS)
    expect(drives(sim).at(-1)).toEqual([0, 0])
    pedal(rt, true)
    await tick(500)
    expect(drives(sim).at(-1)![0]).toBeGreaterThan(0)
  })

  it('leaves the wheels to another strip’s move and takes them back afterwards', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    sim.setColor(Color.None, 10)
    rt.start(strips([b('start'), b(T.race)], [b('onColor', { color: Color.Yellow }), b(T.turbo)]))
    await tick(100)
    pedal(rt, true)
    await tick(1000)
    sim.setColor(Color.Yellow, 10)
    await tick(200)
    sim.setColor(Color.None, 10)
    const before = drives(sim).length
    await tick(1000)
    expect(wheelMoves(sim)).toEqual([[TURBO_SPEED, DEG_PER_STEP, TURBO_SPEED, DEG_PER_STEP]])
    expect(drives(sim)).toHaveLength(before)
    await tick(10000)
    expect(drives(sim).length).toBeGreaterThan(before)
  })

  it('goes on until the program ends; a pit stop fills the tank again', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    sim.setColor(Color.None, 10)
    rt.start(
      strips(
        [b('start'), b(T.race)],
        [b('start'), b(T.countdown, { seconds: 5 }), b('end')],
        [b('onColor', { color: Color.Yellow }), b(T.pitStop)],
      ),
    )
    await tick(FUEL_READY_BEEPS * FUEL_READY_BEEP_MS - 100)
    expect(rt.counter.value).toEqual({ value: 5, from: 5 })
    await tick(3000)
    expect(rt.counter.value!.value).toBeLessThan(4)
    sim.setColor(Color.Yellow, 10)
    await tick(200)
    expect(rt.counter.value).toEqual({ value: 5, from: 5 })
    sim.setColor(Color.None, 10)
    await tick(4000)
    expect(rt.activeStrips.value.has('s0')).toBe(true)
    await tick(1500)
    expect(rt.counter.value).toBeNull()
    expect(rt.control.value).toBeNull()
    expect(rt.activeStrips.value.size).toBe(0)
  })

  it('the fuel timer alone only counts: the race goes on after it', async () => {
    const { hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    rt.start(strips([b('start'), b(T.race)], [b('start'), b(T.countdown, { seconds: 1 })]))
    await tick(30000)
    expect(rt.counter.value).toBeNull()
    expect(rt.activeStrips.value).toEqual(new Set(['s0']))
    expect(rt.control.value).toMatchObject({ kind: 'race' })
  })

  it('beeps before the start and again when the tank is nearly empty', async () => {
    const played: string[] = []
    const { hub, rt } = await connected({
      playSound: async (id) => {
        played.push(id)
      },
    })
    cleanup = () => hub.disconnect()
    rt.start(run(b(T.countdown)))
    await tick(FUEL_READY_BEEPS * FUEL_READY_BEEP_MS + 6500)
    expect(played).toEqual(['beep', 'beep', 'beep', 'bell'])
    await tick(4000)
    expect(played.filter((x) => x === 'beep').length).toBeGreaterThan(8)
    expect(played.at(-1)).toBe('power-down')
  })

  it('a pit stop without a fuel timer does nothing', async () => {
    const { hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    rt.start(run(b(T.pitStop)))
    await tick(200)
    expect(rt.counter.value).toBeNull()
    expect(rt.error.value).toBeNull()
  })
})
