// A simulated BOOST Move Hub that speaks LWP3. Used for development (?sim=1) and tests.
import { decodeVersion, frame, readLength } from '../lwp3/codec'
import {
  Color,
  CombinedSetup,
  Feedback,
  HubProperty,
  HubPropertyOperation,
  IoEvent,
  IoType,
  MessageType,
  Mode,
  MotorSubCommand,
  Orientation,
  Port,
  PortInfoType,
  POWER_BRAKE,
} from '../lwp3/constants'
import { Reassembler } from '../lwp3/reassembler'
import type { Transport } from '../transport/types'

export type ExternalDevice = 'none' | 'motor' | 'colorDistance'

interface MotorState {
  speed: number
  position: number
  target: number | null
  until: number | null
}

const FIRMWARE = 0x20000017 // 2.0.00.0017
const VERSION_1 = 0x10000000

/** StartPower's brake value stops the motor; any other power runs it. */
const powerSpeed = (power: number) => (power === POWER_BRAKE ? 0 : power)

export class SimHub {
  readonly sent: Uint8Array[] = [] // everything the app sent, for tests
  readonly received: Uint8Array[] = [] // everything the hub sent back
  private out: ((chunk: Uint8Array) => void) | null = null
  private reasm = new Reassembler()
  private subs = new Map<number, number>() // port -> mode
  private motors = new Map<number, MotorState>()
  private timer: ReturnType<typeof setInterval> | null = null
  private externals: Record<number, ExternalDevice> = {
    [Port.C]: 'colorDistance',
    [Port.D]: 'motor',
  }
  private enabledProps = new Set<number>()
  /** Ports in combined mode, with their (mode << 4 | dataset) entries. */
  private combined = new Map<number, number[]>()
  private pendingCombo = new Map<number, number[]>()
  private locked = new Set<number>()
  /**
   * Mode combinations the simulated tilt sensor offers (masks): modes 0 to 4 together. Set to [] to model a hub that cannot combine them.
   */
  tiltCombos: number[] = [0x1f]
  /** Which side is up, as the tilt sensor's orientation mode reports it. */
  orientation: number = Orientation.Normal
  /** Taps the hub has felt since power-on (impact count mode). */
  taps = 0
  /**
   * Whether the tilt sensor reports its value as soon as its mode is set up. False models a
   * hub that stays quiet until the value changes or is asked for.
   */
  pushTiltOnSetup = true
  battery = 84
  button = false
  led: number = Color.Blue
  tilt = { x: 0, y: 0 }
  color: number = Color.Red
  distanceSteps = 4
  connected = false

  readonly name: string
  private tickMs: number

  constructor(name = 'Sim Move Hub', tickMs = 50) {
    this.name = name
    this.tickMs = tickMs
  }

  /** Wires the hub to an output callback (the app side) and announces its ports. */
  attach(out: (chunk: Uint8Array) => void) {
    this.out = out
    this.connected = true
    this.announceAll()
    this.timer = setInterval(() => this.tick(), this.tickMs)
  }

  detach() {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    this.connected = false
    this.out = null
    this.subs.clear()
    this.combined.clear()
    this.pendingCombo.clear()
    this.locked.clear()
    this.reasm.reset()
  }

  /** Bytes arriving from the app. */
  receive(chunk: Uint8Array) {
    for (const msg of this.reasm.push(chunk)) {
      this.sent.push(msg)
      this.handle(msg)
    }
  }

  // --- dev controls -------------------------------------------------------

  setExternal(port: number, device: ExternalDevice) {
    if (this.externals[port] === device) return
    if (this.externals[port] !== 'none')
      this.emit([MessageType.HubAttachedIo, port, IoEvent.Detached])
    this.externals[port] = device
    this.motors.delete(port)
    this.subs.delete(port)
    this.announceExternal(port)
  }

  pressButton(down: boolean) {
    this.button = down
    if (this.enabledProps.has(HubProperty.Button)) this.sendProperty(HubProperty.Button)
  }

  setTilt(x: number, y: number) {
    this.tilt = { x, y }
    this.pushValue(Port.Tilt)
  }

  /** A knock on the hub: the impact count goes up by one. */
  tap() {
    this.taps++
    this.pushValue(Port.Tilt)
  }

  setColor(color: number, distanceSteps: number) {
    // Like the real sensor, a green brick reads as 5.
    this.color = color === Color.Green ? Color.Cyan : color
    this.distanceSteps = distanceSteps
    for (const port of [Port.C, Port.D]) {
      if (this.externals[port] === 'colorDistance') this.pushValue(port)
    }
  }

  setOrientation(side: number) {
    this.orientation = side
    this.pushValue(Port.Tilt)
  }

  private stalled = new Set<number>()

  /** Blocks a motor (it gets commands but does not turn), or frees it again. */
  stall(port: number, on: boolean) {
    if (on) this.stalled.add(port)
    else this.stalled.delete(port)
  }

  motor(port: number) {
    return this.motorState(port)
  }

  /** Turns a motor by hand (a lever or a dial on its shaft) to an absolute encoder position. */
  turnByHand(port: number, position: number) {
    this.motorState(port).position = position
    this.pushValue(port)
  }

  // --- protocol -----------------------------------------------------------

  private handle(msg: Uint8Array) {
    const h = readLength(msg)?.headerLen ?? 2
    const type = msg[h]
    const b = (i: number) => msg[h + i] ?? 0
    switch (type) {
      case MessageType.HubProperties: {
        const prop = b(1)
        const op = b(2)
        if (op === HubPropertyOperation.RequestUpdate) this.sendProperty(prop)
        // Like a cautious model of the real hub: enabling updates sends nothing by itself.
        if (op === HubPropertyOperation.EnableUpdates) this.enabledProps.add(prop)
        if (op === HubPropertyOperation.DisableUpdates) this.enabledProps.delete(prop)
        break
      }
      case MessageType.HubActions:
        if (b(1) === 0x01 || b(1) === 0x02) {
          // Switch off / disconnect: the hub drops the link.
          setTimeout(() => this.onDrop?.(), 10)
        }
        break
      case MessageType.PortInputFormatSetupSingle: {
        const port = b(1)
        const mode = b(2)
        this.subs.set(port, mode)
        this.emit([MessageType.PortInputFormatSingle, port, mode, 1, 0, 0, 0, b(7)])
        if (!this.locked.has(port)) {
          this.combined.delete(port)
          if (port !== Port.Tilt || this.pushTiltOnSetup) this.pushValue(port)
        }
        break
      }
      case MessageType.PortInformationRequest: {
        const port = b(1)
        if (b(2) === PortInfoType.PortValue) this.pushValue(port)
        if (b(2) === PortInfoType.ModeCombinations && port === Port.Tilt)
          this.emit([
            MessageType.PortInformation,
            port,
            PortInfoType.ModeCombinations,
            ...this.tiltCombos.flatMap((m) => [m & 0xff, m >> 8]),
          ])
        break
      }
      case MessageType.PortInputFormatSetupCombined: {
        const port = b(1)
        const sub = b(2)
        if (sub === CombinedSetup.Lock) this.locked.add(port)
        if (sub === CombinedSetup.SetModeAndDataSet) {
          const index = b(3)
          if (port !== Port.Tilt || index >= this.tiltCombos.length) {
            this.emit([MessageType.GenericError, MessageType.PortInputFormatSetupCombined, 0x06])
            break
          }
          this.pendingCombo.set(port, Array.from(msg.slice(h + 4)))
        }
        if (sub === CombinedSetup.UnlockStartMultiUpdate) {
          this.locked.delete(port)
          const entries = this.pendingCombo.get(port)
          if (entries) this.combined.set(port, entries)
          if (port !== Port.Tilt || this.pushTiltOnSetup) this.pushValue(port)
        }
        if (sub === CombinedSetup.Reset) {
          this.locked.delete(port)
          this.combined.delete(port)
          this.pendingCombo.delete(port)
        }
        break
      }
      case MessageType.PortOutputCommand:
        this.handleOutput(b(1), msg.slice(h + 3))
        break
    }
  }

  /** Called when the hub drops the connection by itself (switch off). */
  onDrop: (() => void) | null = null

  private handleOutput(port: number, sub: Uint8Array) {
    const dv = new DataView(sub.buffer, sub.byteOffset, sub.byteLength)
    const s8 = (i: number) => dv.getInt8(i)
    const now = Date.now()
    const ports = port === Port.AB ? [Port.A, Port.B] : [port]
    const moving = (p: number) => {
      const m = this.motorState(p)
      return m.target !== null || m.until !== null
    }
    // As LWP3 describes it: a move that a new command cuts short is reported as discarded.
    const dropped = port !== Port.Led && ports.some(moving) ? Feedback.Discarded : 0
    switch (sub[0]) {
      case MotorSubCommand.StartPower2:
        this.setMotor(Port.A, powerSpeed(s8(1)), null, null)
        this.setMotor(Port.B, powerSpeed(s8(2)), null, null)
        break
      case MotorSubCommand.StartSpeed:
        for (const p of ports) this.setMotor(p, s8(1), null, null)
        break
      case MotorSubCommand.StartSpeed2:
        this.setMotor(Port.A, s8(1), null, null)
        this.setMotor(Port.B, s8(2), null, null)
        break
      case MotorSubCommand.StartSpeedForTime: {
        const ms = dv.getUint16(1, true)
        for (const p of ports) this.setMotor(p, s8(3), null, now + ms)
        break
      }
      case MotorSubCommand.StartSpeedForDegrees: {
        const deg = dv.getUint32(1, true)
        const speed = s8(5)
        for (const p of ports) {
          const m = this.motorState(p)
          this.setMotor(p, speed, m.position + Math.sign(speed) * deg, null)
        }
        break
      }
      case MotorSubCommand.GotoAbsolutePosition: {
        const target = dv.getInt32(1, true)
        const speed = Math.abs(s8(5))
        for (const p of ports) {
          const m = this.motorState(p)
          this.setMotor(p, target >= m.position ? speed : -speed, target, null)
        }
        break
      }
      case MotorSubCommand.WriteDirectModeData:
        if (port === Port.Led) this.led = sub[2] ?? this.led
        else if (sub[1] === Mode.MotorPower)
          for (const p of ports) this.setMotor(p, powerSpeed(s8(2)), null, null)
        this.feedback(port, dropped | Feedback.Completed | Feedback.Idle)
        return
    }
    const done = !ports.some(moving)
    // Speed commands complete at once (the motor keeps running); timed/angle ones report later.
    this.feedback(
      port,
      dropped | (done ? Feedback.Completed | Feedback.Idle : Feedback.BufferEmptyInProgress),
    )
  }

  private setMotor(port: number, speed: number, target: number | null, until: number | null) {
    const m = this.motorState(port)
    // Like a real hub, a speed has no brake value: 127 runs at full speed.
    m.speed = Math.max(-100, Math.min(100, speed))
    m.target = target
    m.until = until
  }

  private motorState(port: number): MotorState {
    let m = this.motors.get(port)
    if (!m) {
      m = { speed: 0, position: 0, target: null, until: null }
      this.motors.set(port, m)
    }
    return m
  }

  private tick() {
    const now = Date.now()
    for (const [port, m] of this.motors) {
      if (m.speed === 0) continue
      // ~ 8 degrees per tick at full speed.
      const step = this.stalled.has(port) ? 0 : (m.speed / 100) * 8 * (this.tickMs / 50)
      let next = m.position + step
      let finished = false
      if (m.target !== null && step !== 0 && (step > 0 ? next >= m.target : next <= m.target)) {
        next = m.target
        finished = true
      }
      if (m.until !== null && now >= m.until) finished = true
      m.position = Math.round(next * 10) / 10
      if (finished) {
        m.speed = 0
        m.target = null
        m.until = null
        this.feedback(port, Feedback.Completed | Feedback.Idle)
      }
      if (this.subs.get(port) === Mode.MotorPosition) this.pushValue(port)
    }
  }

  private feedback(port: number, flags: number) {
    this.emit([MessageType.PortOutputCommandFeedback, port, flags])
  }

  private pushValue(port: number) {
    const mode = this.subs.get(port)
    if (mode === undefined) return
    let payload: number[]
    if (port === Port.Tilt && this.combined.has(port)) {
      // Combined mode: every entry that was asked for, in that order, all present.
      const entries = this.combined.get(port) ?? []
      const value = (id: number) => {
        if (id === Mode.TiltAngle << 4) return [-this.tilt.x & 0xff]
        if (id === ((Mode.TiltAngle << 4) | 1)) return [this.tilt.y & 0xff]
        if (id === Mode.TiltImpactCount << 4) return le32(this.taps)
        if (id === Mode.TiltOrientation << 4) return [this.orientation]
        return [0]
      }
      this.emit([
        MessageType.PortValueCombined,
        port,
        0,
        (1 << entries.length) - 1,
        ...entries.flatMap(value),
      ])
      return
    } else if (port === Port.Tilt) {
      payload =
        mode === Mode.TiltImpactCount ? le32(this.taps) : [-this.tilt.x & 0xff, this.tilt.y & 0xff]
    } else if (port === Port.Led) {
      payload = [this.led]
    } else if (this.externals[port] === 'colorDistance') {
      payload =
        mode === Mode.ColorDistanceCombined
          ? [this.color, this.distanceSteps, 0, 0]
          : mode === Mode.ColorDistanceDistance
            ? [this.distanceSteps]
            : [this.color]
    } else if (port === Port.Voltage || port === Port.Current) {
      payload = [0x00, 0x0c]
    } else {
      const pos = Math.round(this.motorState(port).position)
      const b = new Uint8Array(4)
      new DataView(b.buffer).setInt32(0, pos, true)
      payload = Array.from(b)
    }
    this.emit([MessageType.PortValueSingle, port, ...payload])
  }

  private sendProperty(prop: number) {
    const op = HubPropertyOperation.Update
    switch (prop) {
      case HubProperty.Button:
        return this.emit([MessageType.HubProperties, prop, op, this.button ? 1 : 0])
      case HubProperty.BatteryVoltage:
        return this.emit([MessageType.HubProperties, prop, op, this.battery])
      case HubProperty.FirmwareVersion:
        return this.emit([MessageType.HubProperties, prop, op, ...le32(FIRMWARE)])
      case HubProperty.AdvertisingName:
        return this.emit([
          MessageType.HubProperties,
          prop,
          op,
          ...Array.from(this.name, (c) => c.charCodeAt(0)),
        ])
    }
  }

  private announceAll() {
    const internal: [number, number][] = [
      [Port.A, IoType.InternalMotor],
      [Port.B, IoType.InternalMotor],
      [Port.Led, IoType.RgbLight],
      [Port.Tilt, IoType.InternalTilt],
      [Port.Current, IoType.Current],
      [Port.Voltage, IoType.Voltage],
    ]
    for (const [port, type] of internal) this.announce(port, type)
    this.emit([
      MessageType.HubAttachedIo,
      Port.AB,
      IoEvent.AttachedVirtual,
      IoType.InternalMotor,
      0,
      Port.A,
      Port.B,
    ])
    this.announceExternal(Port.C)
    this.announceExternal(Port.D)
  }

  private announceExternal(port: number) {
    const dev = this.externals[port]
    if (dev === 'motor') this.announce(port, IoType.ExternalMotor)
    if (dev === 'colorDistance') this.announce(port, IoType.ColorDistanceSensor)
  }

  private announce(port: number, ioType: number) {
    this.emit([
      MessageType.HubAttachedIo,
      port,
      IoEvent.Attached,
      ioType,
      0,
      ...le32(VERSION_1),
      ...le32(VERSION_1),
    ])
  }

  private emit(body: number[]) {
    const msg = frame(body)
    this.received.push(msg)
    this.out?.(msg)
  }

  /** For debugging in the console. */
  get firmware() {
    return decodeVersion(FIRMWARE)
  }
}

function le32(v: number) {
  return [v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >>> 24) & 0xff]
}

/** A Transport connected to a SimHub, delivering bytes asynchronously like real BLE. */
export class SimTransport implements Transport {
  readonly kind = 'sim'
  private dataCbs: ((chunk: Uint8Array) => void)[] = []
  private disconnectCbs: (() => void)[] = []

  readonly hub: SimHub

  constructor(hub: SimHub) {
    this.hub = hub
    hub.onDrop = () => this.drop()
  }

  get name() {
    return this.hub.name
  }

  async connect() {
    this.hub.attach((chunk) => queueMicrotask(() => this.dataCbs.forEach((cb) => cb(chunk))))
  }

  async disconnect() {
    this.drop()
  }

  async write(bytes: Uint8Array) {
    if (!this.hub.connected) throw new Error('Not connected')
    const copy = bytes.slice()
    queueMicrotask(() => this.hub.receive(copy))
  }

  onData(cb: (chunk: Uint8Array) => void) {
    this.dataCbs.push(cb)
  }

  onDisconnect(cb: () => void) {
    this.disconnectCbs.push(cb)
  }

  private drop() {
    if (!this.hub.connected) return
    this.hub.detach()
    this.disconnectCbs.forEach((cb) => cb())
  }
}
