import { signal } from '@preact/signals'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MoveHub } from '../hub/moveHub'
import { Color, Port, POWER_BRAKE } from '../lwp3/constants'
import { SimHub, SimTransport } from '../sim/simHub'
import {
  BEAT_STEP_MS,
  registerComposite,
  registerModelBlock,
  unregisterComposite,
  unregisterModelBlock,
} from './blocks'
import { Runtime, type RuntimeEnv } from './runtime'
import { PROGRAM_VERSION, type Block, type Program } from './types'

let n = 0
const b = (type: string, params: Block['params'] = {}, children?: Block[]): Block => ({
  id: `${type}-${++n}`,
  type,
  params,
  ...(children ? { children } : {}),
})
const strip = (...blocks: Block[]) => ({ id: `s-${++n}`, x: 0, y: 0, blocks })
const program = (...strips: ReturnType<typeof strip>[]): Program => ({
  version: PROGRAM_VERSION,
  strips,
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
  const rt = new Runtime(hub, env)
  return { sim, hub, rt }
}

/** StartSpeed messages (sub-command 0x07) the app sent to a port, as their speed bytes. */
const speedsSent = (sim: SimHub, port: number) =>
  sim.sent.filter((m) => m[2] === 0x81 && m[3] === port && m[5] === 0x07).map((m) => m[6])

/** StartPower messages (direct write to mode 0, or 0x02 on AB) sent to a port: their power. */
const powersSent = (sim: SimHub, port: number) =>
  sim.sent
    .filter((m) => m[2] === 0x81 && m[3] === port && (m[5] === 0x51 || m[5] === 0x02))
    .map((m) => m[7])

let cleanup: (() => Promise<void>) | null = null
beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(async () => {
  await cleanup?.()
  cleanup = null
  vi.useRealTimers()
})

/** A quarter of a bar. */
const BEAT_MS = 4 * BEAT_STEP_MS

describe('Runtime', () => {
  it('runs start strips in parallel', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    rt.start(
      program(
        strip(b('start'), b('motorRun', { port: 'A', speed: 60 })),
        strip(b('start'), b('motorRun', { port: 'D', speed: -40 })),
      ),
    )
    await tick(50)
    expect(sim.motor(Port.A).speed).toBe(60)
    expect(sim.motor(Port.D).speed).toBe(-40)
    expect(rt.running.value).toBe(true)
  })

  it('times wait and repeat', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    const loop = b('repeat', { count: 3 }, [
      b('led', { color: Color.Green }),
      b('wait', { seconds: 1 }),
    ])
    rt.start(
      program(strip(b('start'), b('wait', { seconds: 2 }), loop, b('led', { color: Color.Red }))),
    )
    await tick(1900)
    expect(sim.led).toBe(Color.Blue)
    expect(rt.activeBlockIds.value.size).toBe(1)
    await tick(200)
    expect(sim.led).toBe(Color.Green)
    expect(rt.activeBlockIds.value.has(loop.id)).toBe(true)
    await tick(2700)
    expect(sim.led).toBe(Color.Green)
    await tick(400)
    expect(sim.led).toBe(Color.Red)
    expect(rt.activeStrips.value.size).toBe(0)
    expect(rt.activeBlockIds.value.size).toBe(0)
  })

  it('awaits timed and angle motor commands', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    rt.start(
      program(
        strip(
          b('start'),
          b('motorDegrees', { port: 'D', degrees: -90, speed: 100 }),
          b('motorTime', { port: 'B', seconds: 0.5, speed: 50 }),
          b('led', { color: Color.Yellow }),
        ),
      ),
    )
    await tick(400) // the sim turns 160 degrees per second at full speed
    expect(sim.motor(Port.D).position).toBeGreaterThan(-90)
    await tick(250)
    expect(sim.motor(Port.D).position).toBe(-90)
    expect(sim.led).toBe(Color.Blue)
    await tick(700)
    expect(sim.led).toBe(Color.Yellow)
    expect(sim.motor(Port.B).speed).toBe(0)
    expect(sim.motor(Port.B).position).toBeGreaterThan(0)
  })

  it('stop cancels tasks and brakes every used port', async () => {
    const sounds: string[] = []
    const stopSounds = vi.fn()
    const { sim, hub, rt } = await connected({
      playSound: async (id) => void sounds.push(id),
      stopSounds,
    })
    cleanup = () => hub.disconnect()
    rt.start(
      program(
        strip(b('start'), b('drive', { left: 50, right: 50, seconds: 10 })),
        strip(
          b('start'),
          b('playSound', { sound: 'beep' }),
          b('motorRun', { port: 'D', speed: 30 }),
        ),
      ),
    )
    await tick(100)
    expect(sounds).toEqual(['beep'])
    expect(sim.motor(Port.A).speed).toBe(50)
    expect(sim.motor(Port.D).speed).toBe(30)
    const stopped = rt.stop()
    await tick(50)
    await stopped
    for (const p of [Port.A, Port.B, Port.D]) {
      expect(sim.motor(p).speed).toBe(0)
      expect(powersSent(sim, p)).toContain(POWER_BRAKE)
    }
    expect(speedsSent(sim, Port.C)).toEqual([])
    expect(stopSounds).toHaveBeenCalled()
    expect(rt.running.value).toBe(false)
    expect(rt.activeBlockIds.value.size).toBe(0)
    // The cancelled drive never brakes later on its own.
    const before = sim.sent.length
    await tick(11000)
    expect(sim.sent.slice(before).filter((m) => m[2] === 0x81)).toEqual([])
  })

  it('stops when the hub disconnects', async () => {
    const { sim, rt } = await connected()
    rt.start(
      program(
        strip(b('start'), b('forever', {}, [b('motorTime', { port: 'A', seconds: 1, speed: 50 })])),
      ),
    )
    await tick(100)
    expect(rt.running.value).toBe(true)
    sim.onDrop?.()
    await tick(50)
    expect(rt.running.value).toBe(false)
    expect(rt.activeStrips.value.size).toBe(0)
    await expect(rt.stop()).resolves.toBeUndefined()
  })

  it('stops when the page is hidden', async () => {
    let hide: (() => void) | null = null
    const { hub, rt } = await connected({
      onHidden: (cb) => {
        hide = cb
        return () => (hide = null)
      },
    })
    cleanup = () => hub.disconnect()
    rt.start(program(strip(b('start'), b('wait', { seconds: 5 }))))
    await tick(10)
    expect(hide).not.toBeNull()
    hide!()
    await tick(10)
    expect(rt.running.value).toBe(false)
    expect(hide).toBeNull()
  })

  it('refuses to start without a hub', () => {
    const rt = new Runtime(new MoveHub())
    rt.start(program(strip(b('start'))))
    expect(rt.running.value).toBe(false)
    expect(rt.error.value).toMatch(/Connect/)
  })

  it('a sensor trigger runs its strip again and again while it stays true', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    const s = strip(
      b('onTilt', { direction: 'forward' }),
      b('motorDegrees', { port: 'A', degrees: 10, speed: 100 }),
    )
    rt.start(program(s))
    sim.setTilt(0, -30) // back: no
    await tick(300)
    expect(sim.motor(Port.A).position).toBe(0)
    sim.setTilt(0, 30)
    await tick(1000)
    expect(sim.motor(Port.A).position).toBeGreaterThanOrEqual(30)
    sim.setTilt(0, 0)
    await tick(300)
    const at = sim.motor(Port.A).position
    expect(at % 10).toBe(0) // the last run still finished
    await tick(1000)
    expect(sim.motor(Port.A).position).toBe(at)
    // Also when it is true at Play already.
    sim.setTilt(0, 30)
    await rt.stop()
    rt.start(program(s))
    await tick(300)
    expect(sim.motor(Port.A).position).toBeGreaterThan(at)
    await rt.stop()
  })

  it('shows a play control while a block wants one and hides it at Stop', async () => {
    const { hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    let seen: number | null = null
    registerModelBlock({
      type: 'testSlider',
      category: 'model',
      iconId: 'x',
      params: [],
      isTrigger: false,
      run: async (ctx) => {
        ctx.showControl({ kind: 'slider', value: 50, presses: 0 })
        await ctx.sleep(200)
        const c = ctx.control()
        seen = c?.kind === 'slider' ? c.value : null
        await ctx.sleep(10_000)
      },
    })
    try {
      rt.start(program(strip(b('start'), b('testSlider'))))
      await tick(50)
      expect(rt.control.value).toEqual({ kind: 'slider', value: 50, presses: 0 })
      rt.control.value = { kind: 'slider', value: 80, presses: 0 }
      await tick(200)
      expect(seen).toBe(80)
      await rt.stop()
      expect(rt.control.value).toBeNull()
    } finally {
      unregisterModelBlock('testSlider')
    }
  })

  it('does not restart a strip that is still running', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    const led = vi.spyOn(hub, 'setLed')
    rt.start(program(strip(b('onTilt', { direction: 'any' }), b('led'), b('wait', { seconds: 1 }))))
    await tick(20)
    for (let i = 0; i < 2; i++) {
      sim.setTilt(30, 0)
      await tick(100)
      sim.setTilt(0, 0)
      await tick(100)
    }
    expect(led).toHaveBeenCalledTimes(1)
    await tick(1000)
    sim.setTilt(30, 0)
    await tick(100)
    expect(led).toHaveBeenCalledTimes(2)
  })

  it('does not wait long for motor starts a hub never confirms', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    const real = hub.drive.bind(hub)
    vi.spyOn(hub, 'drive').mockImplementation((l, r) => {
      void real(l, r)
      return new Promise<boolean>(() => undefined)
    })
    rt.start(program(strip(b('start'), b('drive', { left: 50, right: 50, seconds: 1 }))))
    await tick(1050)
    expect(sim.motor(Port.A).speed).toBe(0)
    expect(powersSent(sim, Port.AB)).toContain(POWER_BRAKE)
  })

  it('keeps the calling strip glowing after stopOthers', async () => {
    const { hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    const loop = b('repeat', { count: 2 }, [
      b('wait', { seconds: 0.1 }),
      b('stopOthers'),
      b('wait', { seconds: 1 }),
    ])
    const other = b('wait', { seconds: 10 })
    rt.start(program(strip(b('start'), loop), strip(b('start'), other)))
    await tick(50)
    expect(rt.activeBlockIds.value.has(other.id)).toBe(true)
    await tick(100)
    expect(rt.activeBlockIds.value.has(loop.id)).toBe(true)
    expect(rt.activeBlockIds.value.has(other.id)).toBe(false)
  })

  it('fires colour triggers', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    sim.setColor(Color.None, 10)
    await tick(20)
    rt.start(
      program(strip(b('onColor', { color: Color.Yellow }), b('led', { color: Color.Yellow }))),
    )
    await tick(50)
    sim.setColor(Color.Red, 3)
    await tick(50)
    expect(sim.led).toBe(Color.Blue)
    sim.setColor(Color.Yellow, 3)
    await tick(50)
    expect(sim.led).toBe(Color.Yellow)
  })

  it('switches the sensor to distance and fires distance triggers', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    sim.setColor(Color.None, 10)
    rt.start(program(strip(b('onDistance', { steps: 3 }), b('led', { color: Color.Purple }))))
    await tick(50)
    const c = hub.ports.value.get(Port.C)
    expect(c?.kind === 'colorDistance' && c.mode).toBe('distance')
    expect(sim.led).toBe(Color.Blue)
    sim.setColor(Color.None, 1) // about 5 mm
    await tick(50)
    expect(sim.led).toBe(Color.Purple)
  })

  it('fires loud-sound triggers from the injected level', async () => {
    const level = signal(0)
    const startMic = vi.fn()
    const stopMic = vi.fn()
    const { sim, hub, rt } = await connected({ micLevel: level, startMic, stopMic })
    cleanup = () => hub.disconnect()
    rt.start(program(strip(b('onLoud', { loud: 6 }), b('led', { color: Color.White }))))
    await tick(10)
    expect(startMic).toHaveBeenCalled()
    level.value = 4
    await tick(50)
    expect(sim.led).toBe(Color.Blue)
    level.value = 8
    await tick(50)
    expect(sim.led).toBe(Color.White)
    await rt.stop()
    expect(stopMic).toHaveBeenCalled()
  })

  it('runs composite blocks with param substitution', async () => {
    registerComposite({
      type: 'testWiggle',
      iconId: 'wiggle',
      category: 'model',
      params: [{ name: 'speed', kind: 'speed', default: 50, min: -100, max: 100 }],
      body: [
        b('led', { color: Color.Cyan }),
        b('repeat', { count: 2 }, [
          b('motorDegrees', { port: 'D', degrees: 45, speed: { $ref: 'speed' } }),
          b('motorDegrees', { port: 'D', degrees: 45, speed: { $ref: 'speed', mul: -1 } }),
        ]),
        b('motorDegrees', { port: 'D', degrees: 90, speed: { $ref: 'speed' } }),
      ],
    })
    try {
      const { sim, hub, rt } = await connected()
      cleanup = () => hub.disconnect()
      const wiggle = b('testWiggle', { speed: 100 })
      rt.start(program(strip(b('start'), wiggle)))
      await tick(20)
      expect(rt.activeBlockIds.value).toEqual(new Set([wiggle.id]))
      await tick(3000)
      expect(sim.led).toBe(Color.Cyan)
      expect(sim.motor(Port.D).position).toBe(90)
      const degreeCmds = sim.sent.filter((m) => m[2] === 0x81 && m[3] === Port.D && m[5] === 0x0b)
      expect(degreeCmds.map((m) => m[10])).toEqual([100, 156, 100, 156, 100]) // 156 = -100 as int8
      expect(rt.activeBlockIds.value.size).toBe(0)
    } finally {
      unregisterComposite('testWiggle')
    }
  })

  it('rejects bad composites', () => {
    expect(() =>
      registerComposite({ type: 'start', iconId: 'x', category: 'model', body: [] }),
    ).toThrow()
    expect(() =>
      registerComposite({ type: 'bad1', iconId: 'x', category: 'model', body: [b('onTilt')] }),
    ).toThrow(/trigger/)
    expect(() =>
      registerComposite({ type: 'bad2', iconId: 'x', category: 'model', body: [b('bad2')] }),
    ).toThrow(/itself/)
  })

  it('stopOthers cancels the other strips and brakes their motors', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    rt.start(
      program(
        strip(
          b('start'),
          b('forever', {}, [b('motorRun', { port: 'D', speed: 40 }), b('wait', { seconds: 0.2 })]),
        ),
        strip(
          b('start'),
          b('wait', { seconds: 1 }),
          b('stopOthers'),
          b('motorRun', { port: 'A', speed: 20 }),
        ),
      ),
    )
    await tick(500)
    expect(sim.motor(Port.D).speed).toBe(40)
    expect(rt.activeStrips.value.size).toBe(2)
    await tick(700)
    expect(sim.motor(Port.D).speed).toBe(0)
    expect(sim.motor(Port.A).speed).toBe(20)
    expect(rt.running.value).toBe(true)
    const runs = speedsSent(sim, Port.D).length
    await tick(1000)
    expect(speedsSent(sim, Port.D).length).toBe(runs)
  })

  it('stopOthers brakes before the next block, so it may use the same motor', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    rt.start(
      program(
        strip(b('start'), b('forever', {}, [b('motorRun', { port: 'D', speed: 40 }), b('wait')])),
        strip(
          b('start'),
          b('wait', { seconds: 0.5 }),
          b('stopOthers'),
          b('motorDegrees', { port: 'D', degrees: 720, speed: -30 }),
        ),
      ),
    )
    await tick(300)
    expect(sim.motor(Port.D).speed).toBe(40)
    await tick(1000)
    // The other strip's brake must not count as the end of this strip's turn.
    expect(sim.motor(Port.D).speed).toBe(-30)
    expect(rt.activeStrips.value.size).toBe(1)
  })

  it('reports a missing motor without hanging', async () => {
    const { hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    rt.start(
      program(
        strip(
          b('start'),
          b('motorDegrees', { port: 'C', degrees: 90 }),
          b('wait', { seconds: 0.1 }),
        ),
      ),
    )
    await tick(200)
    expect(rt.error.value).toMatch(/port C/)
    expect(rt.activeStrips.value.size).toBe(0)
  })

  it('an idle trigger starts its strip after a quiet stretch, and again after the next', async () => {
    const { hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    const idle = strip(b('onIdle', { seconds: 3 }), b('motorTime', { port: 'A', seconds: 1 }))
    rt.start(program(idle))
    await tick(2500)
    expect(rt.activeStrips.value.size).toBe(0)
    await tick(600)
    expect(rt.activeStrips.value).toEqual(new Set([idle.id]))
    await tick(1500)
    expect(rt.activeStrips.value.size).toBe(0)
    await tick(2600) // 3 s after its own motor stopped
    expect(rt.activeStrips.value).toEqual(new Set([idle.id]))
  })

  it('only a moving motor restarts the quiet count; sensors and play strips do not', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    const idle = strip(b('onIdle', { seconds: 3 }), b('wait', { seconds: 0.5 }))
    const busy = strip(
      b('start'),
      b('wait', { seconds: 4 }),
      b('motorTime', { port: 'A', seconds: 1, speed: 50 }),
      b('forever', {}, [b('wait', { seconds: 0.5 })]),
    )
    rt.start(program(busy, idle))
    await tick(2000)
    sim.setTilt(30, 0)
    await tick(1100)
    expect(rt.activeStrips.value.has(idle.id)).toBe(true)
    await tick(3300) // 6.4 s: the motor ran from 4 s to 5 s
    expect(rt.activeStrips.value.has(idle.id)).toBe(false)
    await tick(1800)
    expect(rt.activeStrips.value.has(idle.id)).toBe(true)
    await rt.stop()
    await tick(10000)
    expect(rt.activeStrips.value.size).toBe(0)
  })

  it('ends by itself when nothing is left to do, but not while a motor still runs', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    rt.start(program(strip(b('start'), b('led', { color: Color.Red }))))
    await tick(1000)
    expect(rt.running.value).toBe(false)
    rt.start(program(strip(b('start'), b('motorRun', { port: 'A', speed: 50 }))))
    await tick(3000)
    expect(rt.running.value).toBe(true)
    expect(sim.motor(Port.A).speed).toBe(50)
    rt.start(program(strip(b('onTilt'), b('led'))))
    await tick(3000)
    expect(rt.running.value).toBe(true)
    await rt.stop()
  })

  describe('editing while it runs', () => {
    const led = (color: number) => b('led', { color })

    it('takes new values and new blocks when it gets to them', async () => {
      const { sim, hub, rt } = await connected()
      cleanup = () => hub.disconnect()
      const wait = b('wait', { seconds: 1 })
      const last = led(Color.Red)
      const s = strip(b('start'), wait, last)
      rt.start(program(s))
      await tick(200)
      const changed = { ...last, params: { color: Color.Green } }
      const more = b('motorTime', { port: 'B', seconds: 1, speed: 40 })
      rt.update(program({ ...s, blocks: [...s.blocks.slice(0, 2), changed, more] }))
      expect(rt.activeStrips.value.has(s.id)).toBe(true)
      await tick(1000)
      expect(sim.led).toBe(Color.Green)
      expect(sim.motor(Port.B).speed).toBe(40)
    })

    it('a loop picks up edits to its children on the same round', async () => {
      const { sim, hub, rt } = await connected()
      cleanup = () => hub.disconnect()
      const child = b('wait', { seconds: 0.5 })
      const loop = b('forever', {}, [child])
      const s = strip(b('start'), loop)
      rt.start(program(s))
      await tick(700)
      rt.update(
        program({ ...s, blocks: [s.blocks[0]!, { ...loop, children: [child, led(Color.Red)] }] }),
      )
      await tick(400)
      expect(sim.led).toBe(Color.Red)
      expect(rt.activeStrips.value.has(s.id)).toBe(true)
      await rt.stop()
    })

    it('removing or picking up a running block stops only its strip, with a brake', async () => {
      const { sim, hub, rt } = await connected()
      cleanup = () => hub.disconnect()
      const run = b('motorTime', { port: 'A', seconds: 9, speed: 50 })
      const s1 = strip(b('start'), run)
      const s2 = strip(b('start'), b('motorTime', { port: 'B', seconds: 9, speed: 50 }))
      const s3 = strip(b('start'), b('wait', { seconds: 9 }))
      rt.start(program(s1, s2, s3))
      await tick(200)
      rt.update(program({ ...s1, blocks: [s1.blocks[0]!] }, s2, s3))
      await tick(100)
      expect(sim.motor(Port.A).speed).toBe(0)
      expect(sim.motor(Port.B).speed).toBe(50)
      rt.interruptBlocks([s3.blocks[1]!.id])
      expect(rt.activeStrips.value).toEqual(new Set([s2.id]))
      await rt.stop()
    })

    it('listens for a start block added while it runs', async () => {
      const { sim, hub, rt } = await connected()
      cleanup = () => hub.disconnect()
      const s = strip(b('start'), b('forever', {}, [b('wait', { seconds: 0.5 })]))
      rt.start(program(s))
      await tick(100)
      rt.update(program(s, strip(b('onTap'), led(Color.Red))))
      await tick(200)
      sim.tap()
      await tick(100)
      expect(sim.led).toBe(Color.Red)
      expect(rt.activeStrips.value.has(s.id)).toBe(true)
      await rt.stop()
    })

    it('a tap on one start block leaves the other strips running', async () => {
      const { hub, rt } = await connected()
      cleanup = () => hub.disconnect()
      const s1 = strip(b('start'), b('wait', { seconds: 9 }))
      const s2 = strip(b('start'), b('wait', { seconds: 9 }))
      rt.startStrip(program(s1, s2), s1.id)
      await tick(100)
      expect(rt.activeStrips.value).toEqual(new Set([s1.id]))
      rt.startStrip(program(s1, s2), s2.id)
      await tick(100)
      expect(rt.activeStrips.value).toEqual(new Set([s1.id, s2.id]))
      await rt.stop()
    })
  })

  it('a countdown on the screen goes away at Stop', async () => {
    registerModelBlock({
      type: 'testCount',
      category: 'model',
      iconId: 'x',
      params: [],
      isTrigger: false,
      run: async (ctx) => {
        ctx.setCounter({ value: 3, from: 5 })
        await ctx.sleep(5000)
      },
    })
    const { hub, rt } = await connected()
    cleanup = async () => {
      await hub.disconnect()
      unregisterModelBlock('testCount')
    }
    rt.start(program(strip(b('start'), b('testCount'))))
    await tick(50)
    expect(rt.counter.value).toEqual({ value: 3, from: 5 })
    await rt.stop()
    expect(rt.counter.value).toBeNull()
    // It also goes when another strip cuts its own short.
    rt.start(
      program(
        strip(b('start'), b('testCount')),
        strip(b('start'), b('wait', { seconds: 1 }), b('stopOthers'), b('wait', { seconds: 5 })),
      ),
    )
    await tick(500)
    expect(rt.counter.value).not.toBeNull()
    await tick(1000)
    expect(rt.counter.value).toBeNull()
    await rt.stop()
  })

  it('waits a random time between 1 s and the limit', async () => {
    const { hub, rt } = await connected({ random: () => 0.5 })
    cleanup = () => hub.disconnect()
    rt.start(program(strip(b('start'), b('waitRandom', { seconds: 5 }))))
    await tick(2900)
    expect(rt.activeStrips.value.size).toBe(1)
    await tick(200)
    expect(rt.activeStrips.value.size).toBe(0)
  })

  it('beat triggers share one metronome and start a running strip over', async () => {
    registerModelBlock({
      type: 'testBeat2',
      category: 'trigger',
      iconId: 'x',
      params: [],
      isTrigger: true,
      trigger: { kind: 'beat', steps: [0, 8] },
      run: async () => undefined,
    })
    const played: string[] = []
    const { hub, rt } = await connected({
      playSound: (id) => {
        played.push(id)
        return Promise.resolve()
      },
    })
    cleanup = async () => {
      await hub.disconnect()
      unregisterModelBlock('testBeat2')
    }
    // Every 2nd beat plays a beep.
    const quick = strip(b('testBeat2'), b('playSound', { sound: 'beep', wait: 0 }))
    rt.start(program(quick))
    await tick(10)
    expect(played).toEqual(['beep'])
    await tick(BEAT_MS)
    expect(played).toHaveLength(1)
    await tick(BEAT_MS)
    expect(played).toHaveLength(2)
    await tick(4 * BEAT_MS)
    expect(played).toHaveLength(4)
    await rt.stop()
    await tick(4 * BEAT_MS)
    expect(played).toHaveLength(4)

    const slow = strip(
      b('testBeat2'),
      b('wait', { seconds: (3 * BEAT_MS) / 1000 }),
      b('playSound', { sound: 'boing', wait: 0 }),
    )
    rt.start(program(slow))
    await tick(10 * BEAT_MS)
    // Every 2nd beat cuts the 3-beat strip short, so it never gets to its sound.
    expect(rt.activeStrips.value.has(slow.id)).toBe(true)
    expect(played).not.toContain('boing')
    await rt.stop()
  })

  it('model triggers may be sensor or beat triggers, not play triggers', () => {
    expect(() =>
      registerModelBlock({
        type: 'testPlay',
        category: 'trigger',
        iconId: 'x',
        params: [],
        isTrigger: true,
        trigger: { kind: 'play' },
        run: async () => undefined,
      }),
    ).toThrow()
  })

  it('shows sensor triggers the motor positions, so a lever turned by hand can fire one', async () => {
    registerModelBlock({
      type: 'testLever',
      category: 'trigger',
      iconId: 'x',
      params: [],
      isTrigger: true,
      trigger: { kind: 'sensor', test: (s) => Math.abs(s.motorDeg?.D ?? 0) >= 30 },
      run: async () => undefined,
    })
    const { sim, hub, rt } = await connected()
    cleanup = async () => {
      await hub.disconnect()
      unregisterModelBlock('testLever')
    }
    const lever = strip(b('testLever'), b('wait', { seconds: 0.2 }))
    rt.start(program(lever))
    await tick(50)
    expect(rt.activeStrips.value.size).toBe(0)
    sim.turnByHand(Port.D, 40)
    await tick(50)
    expect(rt.activeStrips.value.has(lever.id)).toBe(true)
    await rt.stop()
  })

  it('measures how fast a motor turns by hand; a stopped one reads 0, not its last speed', async () => {
    let seen: number[] = []
    registerModelBlock({
      type: 'testSpeed',
      category: 'trigger',
      iconId: 'x',
      params: [],
      isTrigger: true,
      trigger: {
        kind: 'sensor',
        test: (s) => {
          seen.push(s.motorSpeed?.D ?? NaN)
          return false
        },
      },
      run: async () => undefined,
    })
    const { sim, hub, rt } = await connected()
    cleanup = async () => {
      await hub.disconnect()
      unregisterModelBlock('testSpeed')
    }
    rt.start(program(strip(b('testSpeed'), b('wait', { seconds: 0.2 }))))
    await tick(50)
    seen = []
    // 28° in 20 ms: 1400°/s, the motor's full speed.
    sim.turnByHand(Port.D, 0)
    await tick(500)
    sim.turnByHand(Port.D, 28)
    await tick(20)
    sim.turnByHand(Port.D, 56)
    await tick(20)
    expect(Math.max(...seen)).toBeGreaterThan(90)
    // Stopped dead: the next reading (any sensor) sees 0.
    await tick(400)
    seen = []
    sim.setColor(Color.Red, 3)
    await tick(50)
    expect(seen.length).toBeGreaterThan(0)
    expect(seen.every((v) => v === 0)).toBe(true)
    await rt.stop()
  })

  it('an edge trigger starts its strip once per change, over a run still going on', async () => {
    registerModelBlock({
      type: 'testEdge',
      category: 'trigger',
      iconId: 'x',
      params: [],
      isTrigger: true,
      trigger: { kind: 'sensor', onEdge: true, test: (s) => (s.motorDeg?.D ?? 0) >= 30 },
      run: async () => undefined,
    })
    const played: string[] = []
    const { sim, hub, rt } = await connected({
      playSound: (id) => {
        played.push(id)
        return Promise.resolve()
      },
    })
    cleanup = async () => {
      await hub.disconnect()
      unregisterModelBlock('testEdge')
    }
    sim.turnByHand(Port.D, 40)
    await tick(50)
    rt.start(
      program(strip(b('testEdge'), b('playSound', { sound: 'beep' }), b('wait', { seconds: 1 }))),
    )
    await tick(1500)
    expect(played).toHaveLength(0) // true at Play is no change
    for (const deg of [0, 40, 45, 0, 40]) {
      sim.turnByHand(Port.D, deg)
      await tick(150)
    }
    expect(played).toHaveLength(2)
    await tick(2000)
    expect(played).toHaveLength(2)
    await rt.stop()
  })

  describe('sound effects', () => {
    it('pitch and echo blocks change every later sound of the run, until Stop', async () => {
      const calls: [string, unknown][] = []
      const { hub, rt } = await connected({
        playSound: (id, fx) => {
          calls.push([id, fx])
          return Promise.resolve()
        },
      })
      cleanup = () => hub.disconnect()
      rt.start(
        program(
          strip(
            b('start'),
            b('playSound', { sound: 'beep' }),
            b('soundPitch', { pitch: -5 }),
            b('wait', { seconds: 0.2 }),
          ),
          strip(
            b('start'),
            b('wait', { seconds: 0.1 }),
            b('soundEcho', { echo: 40 }),
            b('playSound', { sound: 'bell' }),
          ),
        ),
      )
      await tick(300)
      expect(calls).toEqual([
        ['beep', undefined],
        ['bell', { pitch: -5, echo: 40 }],
      ])
      await rt.stop()
      rt.start(program(strip(b('start'), b('playSound', { sound: 'beep' }))))
      await tick(50)
      expect(calls[2]).toEqual(['beep', undefined])
    })

    it('the record-your-own block plays its recording; an empty one is silent', async () => {
      const played: string[] = []
      const { hub, rt } = await connected({
        playSound: (id) => {
          played.push(id)
          return Promise.resolve()
        },
      })
      cleanup = () => hub.disconnect()
      rt.start(
        program(
          strip(
            b('start'),
            b('playRecording'),
            b('playRecording', { recording: 'rec-1' }),
            b('led', { color: Color.Red }),
          ),
        ),
      )
      await tick(100)
      expect(played).toEqual(['rec-1'])
    })
  })

  it('a surprise signal goes to one of the signals the strips listen for', async () => {
    const { sim, hub, rt } = await connected({ random: () => 0.99 })
    cleanup = () => hub.disconnect()
    rt.start(
      program(
        strip(b('start'), b('sendRandomSignal')),
        strip(b('onSignal', { signal: Color.Red }), b('led', { color: Color.Red })),
        strip(b('onSignal', { signal: Color.Blue }), b('led', { color: Color.Purple })),
      ),
    )
    await tick(100)
    // Listened for: red and blue, in signal order; 0.99 picks the last.
    expect(sim.led).toBe(Color.Purple)
  })

  describe('end block', () => {
    it('ends the whole program like Stop: no later block, every motor braked', async () => {
      const { sim, hub, rt } = await connected()
      cleanup = () => hub.disconnect()
      rt.start(
        program(
          strip(b('start'), b('motorRun', { port: 'D', speed: 40 }), b('wait', { seconds: 10 })),
          strip(
            b('start'),
            b('motorRun', { port: 'A', speed: 30 }),
            b('wait', { seconds: 0.5 }),
            b('end'),
            b('led', { color: Color.Red }),
          ),
        ),
      )
      await tick(200)
      expect(sim.motor(Port.D).speed).toBe(40)
      expect(sim.motor(Port.A).speed).toBe(30)
      await tick(600)
      expect(rt.running.value).toBe(false)
      expect(rt.activeStrips.value.size).toBe(0)
      expect(rt.activeBlockIds.value.size).toBe(0)
      expect(sim.motor(Port.D).speed).toBe(0)
      expect(sim.motor(Port.A).speed).toBe(0)
      expect(sim.led).toBe(Color.Blue)
      expect(rt.error.value).toBeNull()
    })

    it('ends from inside a loop and a model block, and no trigger fires afterwards', async () => {
      registerComposite({
        type: 'testEnder',
        iconId: 'x',
        category: 'model',
        body: [b('wait', { seconds: 0.2 }), b('end'), b('led', { color: Color.Green })],
      })
      const { sim, hub, rt } = await connected()
      cleanup = async () => {
        await hub.disconnect()
        unregisterComposite('testEnder')
      }
      rt.start(
        program(
          strip(b('start'), b('forever', {}, [b('testEnder'), b('led', { color: Color.Red })])),
          strip(b('onTilt', { direction: 'any' }), b('led', { color: Color.Yellow })),
        ),
      )
      await tick(400)
      expect(rt.running.value).toBe(false)
      sim.setTilt(30, 0)
      await tick(200)
      expect(sim.led).toBe(Color.Blue)
      expect(rt.activeStrips.value.size).toBe(0)
    })
  })

  describe('signals', () => {
    it('starts every strip that listens for the sent signal, and only those', async () => {
      const { sim, hub, rt } = await connected()
      cleanup = () => hub.disconnect()
      const red = strip(
        b('onSignal', { signal: Color.Red }),
        b('motorRun', { port: 'A', speed: 30 }),
      )
      const red2 = strip(b('onSignal', { signal: Color.Red }), b('led', { color: Color.Green }))
      const blue = strip(
        b('onSignal', { signal: Color.Blue }),
        b('motorRun', { port: 'D', speed: 50 }),
      )
      rt.start(
        program(
          strip(b('start'), b('wait', { seconds: 0.5 }), b('sendSignal', { signal: Color.Red })),
          red,
          red2,
          blue,
        ),
      )
      await tick(200)
      expect(rt.activeStrips.value.has(red.id)).toBe(false)
      expect(sim.motor(Port.A).speed).toBe(0)
      await tick(500)
      expect(sim.motor(Port.A).speed).toBe(30)
      expect(sim.led).toBe(Color.Green)
      expect(sim.motor(Port.D).speed).toBe(0)
      expect(rt.activeStrips.value.has(blue.id)).toBe(false)
    })

    it('restarts a listening strip that still runs, and a strip may signal itself to loop', async () => {
      const played: string[] = []
      const { hub, rt } = await connected({
        playSound: async (id) => {
          played.push(id)
        },
      })
      cleanup = () => hub.disconnect()
      rt.start(
        program(
          strip(b('start'), b('sendSignal', { signal: Color.Yellow })),
          strip(
            b('onSignal', { signal: Color.Yellow }),
            b('playSound', { sound: 'beep', wait: 0 }),
            b('wait', { seconds: 1 }),
            b('sendSignal', { signal: Color.Yellow }),
            b('playSound', { sound: 'oops', wait: 0 }),
          ),
        ),
      )
      await tick(3500)
      // Started at 0 s, then again at about 1 s, 2 s and 3 s: each run restarts before "oops".
      expect(played.filter((x) => x === 'beep').length).toBe(4)
      expect(played).not.toContain('oops')
      expect(rt.running.value).toBe(true)
      await rt.stop()
      const n = played.length
      await tick(3000)
      expect(played.length).toBe(n)
    })

    it('a restarted strip keeps the motors of its old run, so stop-others brakes them', async () => {
      const { sim, hub, rt } = await connected()
      cleanup = () => hub.disconnect()
      rt.start(
        program(
          strip(
            b('start'),
            b('sendSignal', { signal: Color.Red }),
            b('wait', { seconds: 0.5 }),
            b('sendSignal', { signal: Color.Red }),
          ),
          strip(
            b('onSignal', { signal: Color.Red }),
            b('wait', { seconds: 0.3 }),
            b('motorRun', { port: 'D', speed: 40 }),
            b('wait', { seconds: 10 }),
          ),
          strip(b('start'), b('wait', { seconds: 0.65 }), b('stopOthers')),
        ),
      )
      await tick(450)
      expect(sim.motor(Port.D).speed).toBe(40)
      // Restarted at 0.5 s, the new run waits until 0.8 s before it touches D; stop-others at
      // 0.65 s must still brake D, which the old run left running.
      await tick(300)
      expect(sim.motor(Port.D).speed).toBe(0)
    })

    it('a signal sent just before Stop starts nothing', async () => {
      const { sim, hub, rt } = await connected()
      cleanup = () => hub.disconnect()
      rt.start(
        program(
          strip(b('start'), b('sendSignal', { signal: Color.Green })),
          strip(b('onSignal', { signal: Color.Green }), b('led', { color: Color.Red })),
        ),
      )
      await rt.stop()
      await tick(100)
      expect(sim.led).toBe(Color.Blue)
    })
  })
})

/** What a review found on 2026-12-15: motors, sensors and the microphone left on. */
describe('nothing is left on', () => {
  it('a motor held still by hand keeps the program running, so Stop still works', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    rt.start(program(strip(b('start'), b('motorRun', { port: 'A', speed: 60 }))))
    await tick(1000)
    sim.stall(Port.A, true)
    await tick(3000)
    expect(rt.running.value).toBe(true)
    sim.stall(Port.A, false)
    await tick(500)
    await rt.stop()
    expect(sim.motor(Port.A).speed).toBe(0)
  })

  it('a move that gets stuck is braked when the program ends', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    sim.stall(Port.A, true)
    rt.start(program(strip(b('start'), b('motorDegrees', { port: 'A', degrees: 360, speed: 100 }))))
    await tick(30_000)
    expect(rt.running.value).toBe(false)
    expect(sim.motor(Port.A).speed).toBe(0)
  })

  it('a finished move is not braked again when the program ends', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    rt.start(program(strip(b('start'), b('motorDegrees', { port: 'A', degrees: 90, speed: 100 }))))
    await tick(5000)
    expect(rt.running.value).toBe(false)
    expect(powersSent(sim, Port.A)).toEqual([])
  })

  it('stopOthers stops a motor whose strip has already finished', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    rt.start(
      program(
        strip(b('start'), b('motorRun', { port: 'A', speed: 50 })),
        strip(
          b('start'),
          b('motorRun', { port: 'D', speed: 40 }),
          b('wait', { seconds: 1 }),
          b('stopOthers'),
          b('wait', { seconds: 5 }),
        ),
      ),
    )
    await tick(500)
    expect(sim.motor(Port.A).speed).toBe(50)
    await tick(1500)
    expect(sim.motor(Port.A).speed).toBe(0)
    expect(sim.motor(Port.D).speed).toBe(40) // its own motor goes on
    await rt.stop()
  })

  it('a sensor plugged in again, or only now, reads what the program needs', async () => {
    const { sim, hub, rt } = await connected()
    cleanup = () => hub.disconnect()
    const mode = () => {
      const dev = hub.ports.value.get(Port.C)
      return dev?.kind === 'colorDistance' ? dev.mode : null
    }
    sim.setExternal(Port.C, 'none')
    await tick(50)
    rt.start(
      program(strip(b('onDistance', { distance: 100 }), b('motorRun', { port: 'A', speed: 30 }))),
    )
    sim.setExternal(Port.C, 'colorDistance')
    await tick(50)
    expect(mode()).toBe('distance')
    sim.setExternal(Port.C, 'none')
    await tick(50)
    sim.setExternal(Port.C, 'colorDistance')
    await tick(50)
    expect(mode()).toBe('distance')
    const dev = hub.ports.value.get(Port.C)
    expect(dev?.kind === 'colorDistance' && dev.distanceMm).not.toBeNull()
    await rt.stop()
  })

  it('a program that ends at once does not open the microphone afterwards', async () => {
    const calls: string[] = []
    const { hub, rt } = await connected({
      startMic: () => void calls.push('start'),
      stopMic: () => void calls.push('stop'),
    })
    cleanup = () => hub.disconnect()
    const ends = program(strip(b('start'), b('end')), strip(b('onLoud'), b('wait')))
    rt.start(ends)
    await tick(100)
    expect(rt.running.value).toBe(false)
    expect(calls).not.toContain('start')
    // Stopped and started in one go: opened once, for the second run.
    const listens = program(strip(b('onLoud'), b('wait')))
    rt.start(listens)
    void rt.stop()
    rt.start(listens)
    await tick(100)
    expect(calls.filter((c) => c === 'start')).toHaveLength(1)
    expect(calls.at(-1)).toBe('start')
    await rt.stop()
    expect(calls.at(-1)).toBe('stop')
  })
})
