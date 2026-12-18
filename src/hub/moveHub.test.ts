import { afterEach, describe, expect, it, vi } from 'vitest'
import { Color, Feedback, MessageType, Port, POWER_BRAKE } from '../lwp3/constants'
import { SimHub, SimTransport } from '../sim/simHub'
import { MoveHub } from './moveHub'

const settle = (ms = 30) => new Promise((r) => setTimeout(r, ms))

async function connected() {
  const sim = new SimHub('Test Hub', 10)
  const hub = new MoveHub()
  await hub.connect(new SimTransport(sim))
  await settle()
  return { sim, hub }
}

let cleanup: (() => Promise<void>) | null = null
afterEach(async () => {
  await cleanup?.()
  cleanup = null
})

describe('MoveHub against the simulated hub', () => {
  it('completes the handshake and reads hub properties', async () => {
    const { sim, hub } = await connected()
    cleanup = () => hub.disconnect()
    expect(hub.status.value).toBe('connected')
    expect(hub.firmware.value).toBe('2.0.00.0017')
    expect(hub.battery.value).toBe(sim.battery)
    expect(hub.name.value).toBe('Test Hub')
  })

  it('knows the internal and external devices', async () => {
    const { hub } = await connected()
    cleanup = () => hub.disconnect()
    const ports = hub.ports.value
    expect(ports.get(Port.A)?.kind).toBe('motor')
    expect(ports.get(Port.B)?.kind).toBe('motor')
    expect(ports.get(Port.AB)?.kind).toBe('motor')
    expect(ports.get(Port.Tilt)?.kind).toBe('tilt')
    expect(ports.get(Port.Led)?.kind).toBe('led')
    expect(ports.get(Port.C)?.kind).toBe('colorDistance')
    expect(ports.get(Port.D)?.kind).toBe('motor')
  })

  it('sends motor commands and tracks position', async () => {
    const { sim, hub } = await connected()
    cleanup = () => hub.disconnect()
    await hub.run(Port.A, 100)
    await settle(80)
    await hub.brake(Port.A)
    const pos = hub.ports.value.get(Port.A)
    expect(pos?.kind === 'motor' && pos.position).toBeGreaterThan(0)
    expect(sim.motor(Port.A).speed).toBe(0)
  })

  it('keeps a finished motor still when it is braked afterwards', async () => {
    const { sim, hub } = await connected()
    cleanup = () => hub.disconnect()
    await hub.runForDegrees(Port.B, 90, 100)
    await hub.brake(Port.B)
    expect(sim.motor(Port.B).speed).toBe(0)
    await hub.drive(50, 50)
    await hub.brake(Port.AB)
    expect(sim.motor(Port.A).speed).toBe(0)
    expect(sim.motor(Port.B).speed).toBe(0)
  })

  it('resolves timed and angle commands when the hub reports completion', async () => {
    const { hub } = await connected()
    cleanup = () => hub.disconnect()
    await expect(hub.runForDegrees(Port.D, 90, 100)).resolves.toBe(true)
    const d = hub.ports.value.get(Port.D)
    expect(d?.kind === 'motor' && d.position).toBe(90)
  })

  it('drives A and B through the virtual AB port', async () => {
    const { sim, hub } = await connected()
    cleanup = () => hub.disconnect()
    await hub.drive(50, -50)
    expect(sim.motor(Port.A).speed).toBe(50)
    expect(sim.motor(Port.B).speed).toBe(-50)
  })

  it('sets the LED and follows tilt, button and colour updates', async () => {
    const { sim, hub } = await connected()
    cleanup = () => hub.disconnect()
    await hub.setLed(Color.Green)
    expect(sim.led).toBe(Color.Green)

    sim.setTilt(10, -20)
    sim.pressButton(true)
    sim.setColor(Color.Yellow, 3)
    await settle()
    expect(hub.ports.value.get(Port.Tilt)).toMatchObject({ kind: 'tilt', x: 10, y: -20 })
    expect(hub.button.value).toBe(true)
    const c = hub.ports.value.get(Port.C)
    expect(c?.kind === 'colorDistance' && c.color).toBe(Color.Yellow)

    await hub.setColorDistanceMode(Port.C, 'distance')
    await settle()
    const d = hub.ports.value.get(Port.C)
    expect(d?.kind === 'colorDistance' && d.distanceMm).toBe(56)
  })

  it('reads colour and distance together in the combined mode', async () => {
    const { sim, hub } = await connected()
    cleanup = () => hub.disconnect()
    await hub.setColorDistanceMode(Port.C, 'both')
    sim.setColor(Color.Green, 4)
    await settle()
    // The app asked for mode 8 on port C.
    expect(sim.sent.some((m) => m[2] === 0x41 && m[3] === Port.C && m[4] === 0x08)).toBe(true)
    const c = hub.ports.value.get(Port.C)
    expect(c).toMatchObject({
      kind: 'colorDistance',
      mode: 'both',
      color: Color.Green,
      distanceMm: 81,
    })
  })

  it('follows a device being unplugged and plugged in again', async () => {
    const { sim, hub } = await connected()
    cleanup = () => hub.disconnect()
    sim.setExternal(Port.C, 'none')
    await settle()
    const sentBefore = sim.sent.length
    expect(hub.ports.value.has(Port.C)).toBe(false)
    sim.setExternal(Port.C, 'motor')
    await settle()
    expect(hub.ports.value.get(Port.C)?.kind).toBe('motor')
    // After the replug it subscribes to the new motor's position (mode 2) on port C.
    const replugSetups = sim.sent.slice(sentBefore).filter((m) => m[2] === 0x41 && m[3] === Port.C)
    expect(replugSetups.length).toBe(1)
    expect(replugSetups[0]![4]).toBe(0x02)
  })

  it('counts taps in tap mode and goes back to angles', async () => {
    const { sim, hub } = await connected()
    cleanup = () => hub.disconnect()
    const tilt = () => hub.ports.value.get(Port.Tilt)
    await hub.setTiltMode('impact')
    await settle()
    expect(tilt()).toMatchObject({ mode: 'impact', taps: 0 })
    sim.tap()
    sim.tap()
    await settle()
    expect(tilt()).toMatchObject({ taps: 2, y: 0 })
    await hub.setTiltMode('angle')
    sim.setTilt(15, 0)
    await settle()
    expect(tilt()).toMatchObject({ mode: 'angle', x: 15, taps: 2 })
  })

  it('reads angles and taps together in combined mode', async () => {
    const { sim, hub } = await connected()
    cleanup = () => hub.disconnect()
    await hub.setTiltMode('both')
    await settle()
    // Lock, the mode/dataset combination, unlock.
    const combined = sim.sent.filter((m) => m[2] === 0x42).map((m) => m[4])
    expect(combined).toEqual([0x02, 0x01, 0x03])
    const set = sim.sent.find((m) => m[2] === 0x42 && m[4] === 0x01)!
    expect([...set.slice(5)]).toEqual([0, 0x40, 0x30, 0x00, 0x20, 0x01, 0x41, 0x42])
    sim.setTilt(-20, 10)
    sim.tap()
    await settle()
    expect(hub.ports.value.get(Port.Tilt)).toMatchObject({ mode: 'both', x: -20, y: 10, taps: 1 })
    sim.setOrientation(5)
    await settle()
    expect(hub.ports.value.get(Port.Tilt)).toMatchObject({ orientation: 5, x: -20, taps: 1 })
    await hub.setTiltMode('angle')
    await settle()
    expect(sim.sent.filter((m) => m[2] === 0x42).at(-1)?.[4]).toBe(0x06)
  })

  it('falls back to taps alone when the hub cannot combine angle and taps', async () => {
    const sim = new SimHub('Test Hub', 10)
    sim.tiltCombos = []
    const hub = new MoveHub()
    await hub.connect(new SimTransport(sim))
    await settle()
    cleanup = () => hub.disconnect()
    await hub.setTiltMode('both')
    sim.tap()
    await settle()
    expect(hub.ports.value.get(Port.Tilt)).toMatchObject({ mode: 'impact', taps: 1 })
  })

  it('sets how hard a tap must be', async () => {
    const { sim, hub } = await connected()
    cleanup = () => hub.disconnect()
    for (const level of [1, 2, 7, 10]) await hub.setTapSensitivity(level)
    const sent = sim.sent
      .filter((m) => m[2] === 0x81 && m[3] === Port.Tilt)
      .map((m) => [...m.slice(5)])
    expect(sent).toEqual([
      [0x51, 6, 9, 30],
      [0x51, 6, 20, 30],
      [0x51, 6, 102, 30],
      [0x51, 6, 127, 30],
    ])
  })

  it('reports a lost connection when the hub switches off', async () => {
    const { hub } = await connected()
    await hub.switchOff()
    await settle()
    expect(hub.status.value).toBe('lost')
  })

  it('fails the handshake for a hub that is not a Move Hub', async () => {
    vi.useFakeTimers()
    const hub = new MoveHub()
    const silent = {
      kind: 'sim' as const,
      name: 'Other',
      connect: async () => undefined,
      disconnect: async () => undefined,
      write: async () => undefined,
      onData: () => undefined,
      onDisconnect: () => undefined,
    }
    const p = hub.connect(silent)
    const check = expect(p).rejects.toThrow(/did not report its ports/)
    await vi.advanceTimersByTimeAsync(6000)
    await check
    expect(hub.status.value).toBe('idle')
    vi.useRealTimers()
  })
})

/** Motor commands the app sent: the port and the message's command bytes. */
const toMotors = (sim: SimHub) =>
  sim.sent.filter((m) => m[2] === MessageType.PortOutputCommand && m[3]! <= Port.D)

describe('no motor is left on when the link ends', () => {
  it('Disconnect brakes every motor before the link is gone', async () => {
    const { sim, hub } = await connected()
    void hub.run(Port.A, 50)
    await settle()
    sim.sent.length = 0
    await hub.disconnect()
    expect(hub.status.value).toBe('idle')
    expect(sim.connected).toBe(false)
    expect(toMotors(sim).map((m) => [m[3], m[7]])).toContainEqual([Port.A, POWER_BRAKE])
  })

  it('Disconnect does not wait for a link that takes nothing any more', async () => {
    const { hub } = await connected()
    const transport = new SimTransport(new SimHub('Deaf', 10))
    await hub.connect(transport)
    transport.write = () => new Promise(() => {})
    const before = Date.now()
    await hub.disconnect()
    expect(Date.now() - before).toBeLessThan(1500)
  })

  it('stops a motor that still turns when the hub is connected again', async () => {
    const { sim, hub } = await connected()
    cleanup = () => hub.disconnect()
    void hub.run(Port.A, 50)
    await settle()
    sim.onDrop?.() // out of reach
    expect(hub.status.value).toBe('lost')
    sim.sent.length = 0
    await hub.connect(new SimTransport(sim))
    await settle()
    expect(toMotors(sim).map((m) => [m[3], m[7]])).toContainEqual([Port.A, 0])
    expect(sim.motor(Port.A).speed).toBe(0)
  })

  it('goes on trying to brake while the link takes nothing for seconds', async () => {
    vi.useFakeTimers()
    try {
      const sim = new SimHub('Test Hub', 10)
      const transport = new SimTransport(sim)
      const hub = new MoveHub()
      const p = hub.connect(transport)
      await vi.advanceTimersByTimeAsync(300)
      await p
      void hub.run(Port.A, 50)
      await vi.advanceTimersByTimeAsync(100)
      const write = transport.write.bind(transport)
      transport.write = () => Promise.reject(new Error('GATT operation failed'))
      void hub.brake(Port.A)
      await vi.advanceTimersByTimeAsync(5000)
      expect(sim.motor(Port.A).speed).not.toBe(0)
      transport.write = write
      await vi.advanceTimersByTimeAsync(2500)
      expect(sim.motor(Port.A).speed).toBe(0)
      await hub.disconnect()
    } finally {
      vi.useRealTimers()
    }
  })

  it('sends a brake again that could not be sent, unless a newer command has come', async () => {
    const sim = new SimHub('Test Hub', 10)
    const transport = new SimTransport(sim)
    const hub = new MoveHub()
    await hub.connect(transport)
    cleanup = () => hub.disconnect()
    await settle()
    const write = transport.write.bind(transport)
    let failures = 1
    transport.write = (x) =>
      failures-- > 0 ? Promise.reject(new Error('GATT operation failed')) : write(x)
    sim.sent.length = 0
    await expect(hub.brake(Port.A)).resolves.toBe(true)
    expect(toMotors(sim).map((m) => [m[3], m[7]])).toEqual([[Port.A, POWER_BRAKE]])

    failures = 1
    sim.sent.length = 0
    const old = hub.brake(Port.A)
    await settle(5)
    void hub.drive(40, 40)
    await settle(300)
    await expect(old).resolves.toBe(false)
    expect(toMotors(sim)).toEqual([])
    expect(sim.sent.filter((m) => m[3] === Port.AB)).toHaveLength(1)
    void hub.brake(Port.AB)
  })
})

describe('one connection at a time', () => {
  /** Like Bluetooth: every transport to a hub shares its one link. */
  function device() {
    const sim = new SimHub('Test Hub', 10)
    const gone: (() => void)[] = []
    const drop = () => {
      sim.detach()
      gone.forEach((f) => f())
    }
    const transport = (linkMs: number, speaks = true) => {
      const t = new SimTransport(sim)
      const link = t.connect.bind(t)
      t.onDisconnect = (f) => void gone.push(f)
      t.disconnect = async () => drop()
      t.connect = async () => {
        await settle(linkMs)
        if (speaks) await link()
      }
      return t
    }
    return { sim, drop, transport }
  }

  it.each([10, 4800])(
    'a link lost while connecting does not disturb the next try (%i ms later)',
    async (later) => {
      vi.useFakeTimers()
      try {
        const { sim, drop, transport } = device()
        const hub = new MoveHub()
        const first = hub.connect(transport(0, false)).catch((e: Error) => e.message)
        await vi.advanceTimersByTimeAsync(10)
        drop()
        await vi.advanceTimersByTimeAsync(later)
        // It knows at once, not after the time-out, and gives the right reason.
        expect(hub.lastError.value?.message).toMatch(/was lost/)
        const second = hub.connect(transport(400))
        await vi.advanceTimersByTimeAsync(8000)
        await second
        await expect(first).resolves.toMatch(/was lost/)
        expect(hub.status.value).toBe('connected')
        const asked = sim.sent.filter((m) => m[2] === MessageType.HubProperties)
        expect(asked).toHaveLength(5) // one handshake, not two
      } finally {
        vi.useRealTimers()
      }
    },
  )

  it('connecting another hub stops the one before and no longer listens to it', async () => {
    const { sim: old, hub } = await connected()
    cleanup = () => hub.disconnect()
    void hub.run(Port.A, 50)
    await settle()
    old.sent.length = 0
    const next = new SimHub('Next Hub', 10)
    await hub.connect(new SimTransport(next))
    await settle()
    expect(old.connected).toBe(false)
    expect(toMotors(old).map((m) => [m[3], m[7]])).toContainEqual([Port.A, POWER_BRAKE])
    expect(hub.name.value).toBe('Next Hub')
    expect(hub.status.value).toBe('connected')
  })

  it('connecting right after Disconnect waits until the old link is down', async () => {
    const { transport } = device()
    const hub = new MoveHub()
    await hub.connect(transport(0))
    cleanup = () => hub.disconnect()
    void hub.disconnect()
    await hub.connect(transport(0))
    await settle()
    expect(hub.status.value).toBe('connected')
  })
})

describe('commands, feedback and the order of things', () => {
  /** A hub that answers only what the test says, with writes the test can hold back. */
  async function quiet() {
    const sim = new SimHub('Test Hub', 10)
    const transport = new SimTransport(sim)
    const hub = new MoveHub()
    let say: (chunk: Uint8Array) => void = () => {}
    const onData = transport.onData.bind(transport)
    transport.onData = (cb) => {
      say = cb
      onData(cb)
    }
    await hub.connect(transport)
    await settle()
    cleanup = () => hub.disconnect()
    const writes: (() => void)[] = []
    transport.write = () => new Promise<void>((done) => writes.push(done))
    const feedback = (port: number, flags: number) =>
      say(new Uint8Array([5, 0, MessageType.PortOutputCommandFeedback, port, flags]))
    /** 'waiting' until the command has an answer. */
    const watch = (p: Promise<boolean>) => {
      const seen = { now: 'waiting' as 'waiting' | boolean }
      void p.then((ok) => (seen.now = ok))
      return seen
    }
    return { hub, writes, feedback, watch }
  }

  it('an answer about the replaced command does not finish the new one', async () => {
    const { hub, writes, feedback, watch } = await quiet()
    const first = watch(hub.runForDegrees(Port.A, 90, 50))
    writes.shift()!()
    await settle(5)
    feedback(Port.A, Feedback.BufferEmptyInProgress)
    const second = watch(hub.runForDegrees(Port.A, 900, 50))
    await settle(5)
    expect(first.now).toBe(false)
    writes.shift()!()
    await settle(5)
    feedback(Port.A, Feedback.Discarded | Feedback.BufferEmptyInProgress)
    await settle(5)
    expect(second.now).toBe('waiting')
    feedback(Port.A, Feedback.Completed | Feedback.Idle)
    await settle(5)
    expect(second.now).toBe(true)
  })

  it('the old command finishing just before the new one is sent does not finish the new one', async () => {
    const { hub, writes, feedback, watch } = await quiet()
    void hub.runForDegrees(Port.A, 90, 50)
    writes.shift()!()
    await settle(5)
    const second = watch(hub.runForDegrees(Port.A, 900, 50))
    feedback(Port.A, Feedback.Completed | Feedback.Idle) // the new one is still being written
    await settle(5)
    expect(second.now).toBe('waiting')
    writes.shift()!()
    await settle(5)
    expect(second.now).toBe('waiting')
    feedback(Port.A, Feedback.BufferEmptyInProgress)
    feedback(Port.A, Feedback.Completed | Feedback.Idle)
    await settle(5)
    expect(second.now).toBe(true)
  })

  it('a command the hub refuses is reported as not done', async () => {
    const { hub, writes, feedback, watch } = await quiet()
    const only = watch(hub.runForDegrees(Port.A, 90, 50))
    writes.shift()!()
    await settle(5)
    feedback(Port.A, Feedback.Discarded)
    await settle(5)
    expect(only.now).toBe(false)
  })

  it('Disconnect answers the commands still waiting', async () => {
    const { hub } = await connected()
    const move = hub.runForDegrees(Port.A, 20_000, 10)
    await settle()
    await hub.disconnect()
    await expect(move).resolves.toBe(false)
  })

  it('a tilt change made while another is being set up comes after it', async () => {
    const sim = new SimHub('Test Hub', 10)
    const transport = new SimTransport(sim)
    const hub = new MoveHub()
    await hub.connect(transport)
    await settle()
    cleanup = () => hub.disconnect()
    const write = transport.write.bind(transport)
    transport.write = async (bytes) => {
      await settle(4)
      return write(bytes)
    }
    void hub.setTiltMode('both')
    await settle(12)
    await hub.setTiltMode('angle')
    await settle(100)
    const tilt = () => {
      const dev = hub.ports.value.get(Port.Tilt)
      return dev?.kind === 'tilt' ? dev : null
    }
    expect(tilt()?.mode).toBe('angle')
    sim.setTilt(20, -10)
    await settle()
    expect(tilt()).toMatchObject({ x: 20, y: -10 })
    // The hub itself is out of combined mode: it sends plain readings again.
    const combined = (sim as unknown as { combined: Map<number, unknown> }).combined
    expect(combined.has(Port.Tilt)).toBe(false)
  })
})
