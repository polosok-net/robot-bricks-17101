import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { paletteTypes } from '../palette'
import { MoveHub } from '../../hub/moveHub'
import { Color, Port } from '../../lwp3/constants'
import { getBlockDef } from '../../program/blocks'
import { Runtime, sensorNeeds, type RuntimeEnv } from '../../program/runtime'
import { parseProgram, PROGRAM_VERSION, type Block, type Program } from '../../program/types'
import { SimHub, SimTransport } from '../../sim/simHub'
import { installPack } from '../packs'
import { autoCalibrate } from '../autoCalibrate'
import { clearMotorZeros, hasMotorZero, motorZero, setMotorZero } from '../zero'
import {
  BELT_DEG_PER_UNIT,
  BELT_DIRECTION,
  beltDeg,
  BRICK_SPOTS,
  BRICKS,
  CARRY_HEIGHT,
  clawBeltSpeed,
  factory,
  factoryCalibration,
  GRIP_DOWN_DIRECTION,
  GRIP_DOWN_POS,
  GRIP_UP_POS,
  gripDeg,
  handSpot,
  SPIN_DEG,
  T,
} from './factory'
import { S, SPIN_DEG as STARTER_SPIN_DEG, SPIN_SPEED, starter } from './starter'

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

/** Motor commands the app sent: [port, sub-command, degrees or ms, speed]. */
function commands(sim: SimHub) {
  return sim.sent
    .filter((m) => m[2] === 0x81 && m[3] !== Port.Led)
    .map((m) => {
      const dv = new DataView(m.buffer, m.byteOffset, m.byteLength)
      const sub = m[5]!
      if (sub === 0x0b) return [m[3], 'deg', dv.getUint32(6, true), dv.getInt8(10)]
      if (sub === 0x09) return [m[3], 'time', dv.getUint16(6, true), dv.getInt8(8)]
      if (sub === 0x0d) return [m[3], 'goto', dv.getInt32(6, true), dv.getInt8(10)]
      if (sub === 0x07) return [m[3], 'speed', dv.getInt8(6)]
      if (sub === 0x51 || sub === 0x02) return [m[3], 'power', dv.getInt8(7)]
      if (sub === 0x08) return [m[3], 'speed2', dv.getInt8(6), dv.getInt8(7)]
      return [m[3], sub]
    })
}

const BRAKE = 127

let cleanup: (() => Promise<void>) | null = null
beforeAll(() => {
  installPack(factory)
  installPack(starter)
})
beforeEach(() => vi.useFakeTimers())
afterEach(async () => {
  await cleanup?.()
  cleanup = null
  clearMotorZeros()
  vi.useRealTimers()
})

describe('factory pack', () => {
  it('registers every block its palettes and premades use', () => {
    for (const m of [...factory.milestones, ...starter.milestones]) {
      for (const type of paletteTypes(m.activity.palette ?? []))
        expect(getBlockDef(type), type).toBeDefined()
      if (m.activity.premade) expect(parseProgram(m.activity.premade).ok).toBe(true)
      for (const type of m.activity.goal?.requires ?? []) expect(getBlockDef(type)).toBeDefined()
    }
    for (const type of Object.keys(factory.labels))
      expect(getBlockDef(type)?.category).toBe('model')
  })

  it('palettes have 2, 5, 13, 15, 21 and 33 blocks', () => {
    const size = (id: string) =>
      factory.milestones.find((m) => m.id === id)?.activity.palette?.length
    expect(['belt', 'arm', 'robot', 'mix', 'hand', 'claw'].map(size)).toEqual([
      2, 5, 13, 15, 21, 33,
    ])
    const strips = paletteTypes(
      starter.milestones.find((m) => m.id === 'strips')?.activity.palette ?? [],
    )
    expect(strips).toHaveLength(17)
    expect(strips).toEqual(expect.arrayContaining([S.escape, S.turnRight, S.onNear, S.wait]))
    for (const m of [...factory.milestones, ...starter.milestones])
      expect(new Set(paletteTypes(m.activity.palette ?? [])).size, m.id).toBe(
        m.activity.palette?.length ?? 0,
      )
  })

  it('finds its start positions by itself wherever a block goes to a position', () => {
    for (const m of factory.milestones) {
      const pal = m.activity.palette && paletteTypes(m.activity.palette)
      const cal = m.activity.calibration
      const ports = cal && 'auto' in cal ? cal.auto.map((x) => x.port) : []
      if (pal?.includes(T.beltTo) || pal?.includes(T.hand) || pal?.includes(T.brickBase))
        expect(ports, m.id).toEqual(['D', 'B'])
      if (pal?.includes(T.gripTo) || pal?.includes(T.gripDown)) expect(ports[0], m.id).toBe('D')
    }
  })

  it('gripper and belt go to positions counted from their calibrated homes', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = async () => {
      clearMotorZeros()
      await hub.disconnect()
    }
    setMotorZero('D', 10)
    setMotorZero('B', -100)
    rt.start(run(b(T.gripTo, { height: 80, speed: 50 }), b(T.beltTo, { spot: 9, speed: 50 })))
    await tick(8000)
    expect(sim.motor(Port.D).position).toBeCloseTo(10 + gripDeg(80) * GRIP_DOWN_DIRECTION, -1)
    expect(sim.motor(Port.B).position).toBeCloseTo(-100 + beltDeg(9) * BELT_DIRECTION, -1)
    expect(rt.activeStrips.value.size).toBe(0)
  })

  it('wait for a colour holds the strip until the sensor sees it', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    sim.setColor(Color.None, 10)
    rt.start(run(b(T.waitColor, { color: Color.Green }), b('led', { color: Color.Red })))
    expect(sensorNeeds(run(b(T.waitColor))).color).toBe(true)
    await tick(500)
    sim.setColor(Color.Yellow, 3)
    await tick(500)
    expect(sim.led).not.toBe(Color.Red)
    sim.setColor(Color.Green, 3)
    await tick(500)
    expect(sim.led).toBe(Color.Red)
  })

  it.each([6, 7, 10])('belt goes all of %i units', async (units) => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    rt.start(run(b(T.belt, { units, speed: 100 })))
    await tick(50)
    expect(commands(sim)[0]!.slice(0, 3)).toEqual([Port.B, 'deg', units * BELT_DEG_PER_UNIT])
    await rt.stop()
  })

  it('belt turns port B by units × the unit degrees in the speed direction', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    rt.start(run(b(T.belt, { speed: -75, units: 2 })))
    await tick(50)
    expect(commands(sim)).toContainEqual([
      Port.B,
      'deg',
      2 * BELT_DEG_PER_UNIT,
      -75 * BELT_DIRECTION,
    ])
  })

  it('gripper down and up go to their heights below the calibrated top on D and brake', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    setMotorZero('D', 0)
    rt.start(run(b(T.gripDown, { speed: 50 }), b(T.gripUp, { speed: 50 })))
    await tick(16000)
    const d = commands(sim).filter((c) => c[0] === Port.D)
    expect(d).toEqual([
      [Port.D, 'goto', GRIP_DOWN_POS * GRIP_DOWN_DIRECTION, 50],
      [Port.D, 'power', BRAKE],
      [Port.D, 'goto', GRIP_UP_POS * GRIP_DOWN_DIRECTION, 50],
      [Port.D, 'power', BRAKE],
    ])
    expect(Math.round(sim.motor(Port.D).position)).toBe(GRIP_UP_POS * GRIP_DOWN_DIRECTION)
  })

  it('a blocked gripper gives up and brakes instead of pushing on', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    setMotorZero('D', 0)
    sim.stall(Port.D, true)
    rt.start(run(b(T.gripDown)))
    await tick(2500)
    expect(commands(sim).at(-1)).toEqual([Port.D, 'power', BRAKE])
    expect(rt.activeStrips.value.size).toBe(0)
  })

  it('spinner turns port A', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    rt.start(run(b(T.spin, { speed: 60 })))
    await tick(50)
    expect(commands(sim)).toContainEqual([Port.A, 'deg', SPIN_DEG, 60])
  })

  it('a brick block fetches its brick from the tray and presses it onto the robot', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    setMotorZero('B', 0)
    setMotorZero('D', 0)
    rt.start(run(b(T.brickHead)))
    await tick(90000)
    const belt = commands(sim)
      .filter((c) => c[0] === Port.B && c[1] === 'goto')
      .map((c) => c[2])
    expect(belt).toEqual(
      [...BRICK_SPOTS[T.brickHead], 0.2, 1.25].map((x) => beltDeg(x) * BELT_DIRECTION),
    )
    expect(rt.activeStrips.value.size).toBe(0)
    expect(Math.round(sim.motor(Port.D).position)).toBe(gripDeg(CARRY_HEIGHT) * GRIP_DOWN_DIRECTION)
  })

  it('randomize runs all five bricks in a shuffled order', async () => {
    const order: string[] = []
    const { hub, rt } = await connected({ random: () => 0 })
    cleanup = () => hub.disconnect()
    // Watch which brick composite runs by spying on the registry's run functions.
    const spies = BRICKS.map((type) => {
      const def = getBlockDef(type)!
      const orig = def.run
      def.run = (ctx, p, blk) => {
        order.push(type)
        return orig(ctx, p, blk)
      }
      return () => (def.run = orig)
    })
    try {
      rt.start(run(b(T.randomize)))
      await tick(450000)
    } finally {
      spies.forEach((undo) => undo())
    }
    expect([...order].sort()).toEqual([...BRICKS].sort())
    // random() = 0 always swaps with the first item: a rotation, not the original order.
    expect(order).not.toEqual([...BRICKS])
  })

  it('maps the hand-control slider to belt spots', () => {
    expect(handSpot(100)).toBeCloseTo(18, 1)
    expect(handSpot(50)).toBeCloseTo(9, 1)
    // The slider's low end stops at spot 1.
    expect(handSpot(0)).toBe(1)
  })

  it('hand control runs until Stop: the belt follows a slider, a button dips the gripper', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    setMotorZero('B', 0)
    setMotorZero('D', 0)
    rt.start(run(b(T.hand)))
    await tick(4000) // the gripper goes to its carry height first
    expect(Math.round(sim.motor(Port.D).position)).toBe(gripDeg(CARRY_HEIGHT) * GRIP_DOWN_DIRECTION)
    expect(rt.control.value).toMatchObject({ kind: 'slider', value: 50 })
    await tick(15000)
    const at = beltDeg(handSpot(50)) * BELT_DIRECTION
    expect(Math.abs(sim.motor(Port.B).position - at)).toBeLessThan(2)
    const dips = () => commands(sim).filter((c) => c[0] === Port.D && c[1] === 'time').length
    const c = rt.control.value
    if (c?.kind === 'slider') rt.control.value = { ...c, presses: c.presses + 1 }
    await tick(300)
    expect(dips()).toBe(1)
    await tick(60000)
    expect(rt.control.value).toMatchObject({ kind: 'slider' })
    void rt.stop()
    await tick(500)
    expect(rt.control.value).toBeNull()
    expect(rt.activeStrips.value.size).toBe(0)
  })

  it('grab game: a hand drives the belt for 15 seconds, then the gripper grabs', async () => {
    expect(clawBeltSpeed(0)).toBe(-30)
    expect(clawBeltSpeed(10)).toBe(20)
    const sounds: string[] = []
    const { sim, hub, rt } = await connected({
      playSound: async (id) => {
        sounds.push(id)
      },
    })
    cleanup = () => hub.disconnect()
    setMotorZero('B', 0)
    setMotorZero('D', 0)
    sim.setColor(Color.None, 10)
    rt.start(run(b(T.claw)))
    await tick(1500)
    expect(rt.counter.value).toMatchObject({ from: 15 })
    expect(sim.motor(Port.B).speed * BELT_DIRECTION).toBeGreaterThan(0)
    await tick(60000)
    // Nothing under the gripper here, so it comes all the way down at the end: lost.
    expect(sounds[0]).toBe('power-up')
    expect(sounds.at(-1)).toBe('oops')
    expect(rt.counter.value).toBeNull()
    expect(rt.activeStrips.value.size).toBe(0)
  })

  it('calibrates by itself: the end stops become known positions', async () => {
    const { sim, hub } = await connected()
    cleanup = () => hub.disconnect()
    const done = autoCalibrate(hub, factoryCalibration.auto)
    await tick(15000)
    expect(await done).toBe('ok')
    expect(hasMotorZero('D') && hasMotorZero('B')).toBe(true)
    // The belt rests at its start: 20 degrees away from its stop.
    expect(Math.abs(sim.motor(Port.B).position - motorZero('B'))).toBeLessThan(2)
  })

  it('self-calibration reports a blocked motor', async () => {
    const { sim, hub } = await connected()
    cleanup = () => hub.disconnect()
    sim.stall(Port.D, true)
    const cal = factory.milestones.find((m) => m.id === 'arm')?.activity.calibration
    const done = autoCalibrate(hub, cal && 'auto' in cal ? cal.auto : [])
    await tick(60000)
    expect(await done).toBe('blocked')
  })

  it('a program with colour and distance needs asks for the combined sensor mode', async () => {
    const { hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    const p: Program = {
      version: PROGRAM_VERSION,
      strips: [
        { id: 'a', x: 0, y: 0, blocks: [b('start'), b(T.claw)] },
        { id: 'c', x: 0, y: 0, blocks: [b('onColor'), b(T.gripDown)] },
      ],
    }
    expect(sensorNeeds(p)).toMatchObject({ color: true, distance: true })
    rt.start(p)
    await tick(50)
    const c = hub.ports.value.get(Port.C)
    expect(c?.kind === 'colorDistance' && c.mode).toBe('both')
  })
})

describe('getting started pack', () => {
  const play = async (...blocks: Block[]) => {
    const { sim, hub, rt } = await connected({ random: () => 0.5 })
    cleanup = () => hub.disconnect()
    rt.start(run(...blocks))
    return { sim, rt }
  }

  // A is the right wheel; the motors' own negative direction drives forward.
  it.each([
    [S.forward, [600, -50], [600, -50]],
    [S.back, [600, 50], [600, 50]],
    [S.arcLeft, [805, -50], [555, -35]],
    [S.arcRight, [555, -35], [805, -50]],
    [S.spinLeft, [STARTER_SPIN_DEG, -SPIN_SPEED], [STARTER_SPIN_DEG, SPIN_SPEED]],
    [S.turnRight, [450, 100], [450, -100]],
    [S.escape, [600, 100], [600, 70]],
    [S.turbo, [2400, -100], [2400, -100]],
  ])('%s turns the right wheel (A) and the left wheel (B) together', async (type, a, b2) => {
    const { sim } = await play(b(type))
    await tick(50)
    expect(commands(sim)).toEqual([
      [Port.A, 'deg', ...a],
      [Port.B, 'deg', ...b2],
    ])
  })

  it('spins the propeller, also step by step', async () => {
    const { sim } = await play(b(S.propeller), b(S.propStart))
    await tick(7000)
    expect(commands(sim).filter((c) => c[1] === 'time')).toEqual([
      [Port.D, 'time', 2000, 50],
      [Port.D, 'time', 100, 50],
      [Port.D, 'time', 200, 50],
      [Port.D, 'time', 200, 50],
      [Port.D, 'time', 100, 50],
      [Port.D, 'time', 100, 60],
      [Port.D, 'time', 2000, 100],
    ])
  })

  it('toots with a jerk of the propeller, one way and back', async () => {
    const { sim } = await play(b(S.toot))
    await tick(3000)
    expect(commands(sim)).toEqual([
      [Port.D, 'deg', 75, 100],
      [Port.D, 'deg', 75, -100],
    ])
  })

  it('runs away from anything the sensor sees', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    sim.setColor(Color.None, 10)
    rt.start({
      version: PROGRAM_VERSION,
      strips: [{ id: 's', x: 0, y: 0, blocks: [b(S.onNear), b(S.escape)] }],
    })
    await tick(300)
    expect(commands(sim)).toEqual([])
    sim.setColor(Color.None, 9)
    await tick(100)
    expect(commands(sim)).toHaveLength(2)
    await rt.stop()
  })

  it('starts every activity empty, and its tutorial builds a program that meets the goal', () => {
    for (const { id, activity: act } of starter.milestones) {
      expect(act.premade?.strips, id).toEqual([])
      const offered = paletteTypes(act.palette ?? [])
      const placed = act.tutorial.map((x) =>
        x.advanceWhen === 'stripAdded' ? 'start' : x.advanceWhen.replace('blockPlaced:', ''),
      )
      expect(getBlockDef(placed.find((x) => offered.includes(x))!)?.isTrigger, id).toBe(true)
      for (const type of act.goal?.requires ?? []) {
        expect(offered, id).toContain(type)
        expect(placed, id).toContain(type)
      }
    }
    expect(starter.milestones.map((m) => m.activity.palette?.length)).toEqual([6, 10, 17])
  })

  it('still loads a program saved when the drive blocks had seconds', () => {
    expect(parseProgram(run(b(S.forward, { seconds: 2 }), b(S.arcLeft, { seconds: 1 }))).ok).toBe(
      true,
    )
  })
})
