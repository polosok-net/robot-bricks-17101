// Encoding and decoding of LWP3 messages. Pure functions, no DOM, no Buffer.
import {
  CombinedSetup,
  EndState,
  HubAction,
  HubPropertyOperation,
  IoEvent,
  MessageType,
  Mode,
  MotorSubCommand,
  POWER_BRAKE,
  Port,
  STARTUP_IMMEDIATE_FEEDBACK,
  type EndStateId,
  sensorColor,
} from './constants'

// ---------------------------------------------------------------------------
// Framing
// ---------------------------------------------------------------------------

/** Wraps a body (starting with the message type) in the common header: length + hub id 0. */
export function frame(body: ArrayLike<number>): Uint8Array {
  const short = body.length + 2 < 128
  const headerLen = short ? 2 : 3
  const total = body.length + headerLen
  const out = new Uint8Array(total)
  if (short) {
    out[0] = total
    out[1] = 0x00
  } else {
    out[0] = (total & 0x7f) | 0x80
    out[1] = total >> 7
    out[2] = 0x00
  }
  out.set(Array.from(body), headerLen)
  return out
}

/** Reads the total message length from the start of a buffer; null if not enough bytes. */
export function readLength(buf: Uint8Array): { length: number; headerLen: number } | null {
  if (buf.length < 1) return null
  const b0 = buf[0]!
  if (b0 & 0x80) {
    if (buf.length < 2) return null
    return { length: (b0 & 0x7f) | (buf[1]! << 7), headerLen: 3 }
  }
  return { length: b0, headerLen: 2 }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const int8 = (v: number) => clamp(Math.round(v), -128, 127) & 0xff
const u8 = (v: number) => clamp(Math.round(v), 0, 255)
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const u16le = (v: number) => [v & 0xff, (v >> 8) & 0xff]
const i32le = (v: number) => {
  const b = new Uint8Array(4)
  new DataView(b.buffer).setInt32(0, Math.round(v), true)
  return Array.from(b)
}
const u32le = (v: number) => {
  const b = new Uint8Array(4)
  new DataView(b.buffer).setUint32(0, Math.round(v) >>> 0, true)
  return Array.from(b)
}

/** Clamps a speed to -100..100 and encodes it as int8. To brake, use `startPower`. */
export function speedByte(speed: number): number {
  return int8(clamp(speed, -100, 100))
}

/** Decodes the LWP3 int32 version number to "M.m.BB.bbbb", for example "2.0.00.0017". */
export function decodeVersion(v: number): string {
  const hex = (v >>> 0).toString(16).padStart(8, '0')
  return `${hex[0]}.${hex[1]}.${hex.slice(2, 4)}.${hex.slice(4)}`
}

// ---------------------------------------------------------------------------
// Encoders (return complete framed messages)
// ---------------------------------------------------------------------------

export const encode = {
  hubPropertyRequest: (property: number) =>
    frame([MessageType.HubProperties, property, HubPropertyOperation.RequestUpdate]),
  hubPropertyEnableUpdates: (property: number) =>
    frame([MessageType.HubProperties, property, HubPropertyOperation.EnableUpdates]),
  hubPropertyDisableUpdates: (property: number) =>
    frame([MessageType.HubProperties, property, HubPropertyOperation.DisableUpdates]),
  hubAction: (action: (typeof HubAction)[keyof typeof HubAction]) =>
    frame([MessageType.HubActions, action]),

  portInputFormatSetup: (port: number, mode: number, delta = 1, notify = true) =>
    frame([MessageType.PortInputFormatSetupSingle, port, mode, ...u32le(delta), notify ? 1 : 0]),

  portInfoRequest: (port: number, infoType: number) =>
    frame([MessageType.PortInformationRequest, port, infoType]),

  /** Combined mode setup: lock the device, choose mode/dataset pairs, then unlock and start. */
  combinedLock: (port: number) =>
    frame([MessageType.PortInputFormatSetupCombined, port, CombinedSetup.Lock]),
  /** `entries` are (mode << 4 | dataset) bytes, in the hub's mode order. */
  combinedSetModes: (port: number, combinationIndex: number, entries: number[]) =>
    frame([
      MessageType.PortInputFormatSetupCombined,
      port,
      CombinedSetup.SetModeAndDataSet,
      combinationIndex,
      ...entries,
    ]),
  combinedUnlockStart: (port: number) =>
    frame([MessageType.PortInputFormatSetupCombined, port, CombinedSetup.UnlockStartMultiUpdate]),
  combinedReset: (port: number) =>
    frame([MessageType.PortInputFormatSetupCombined, port, CombinedSetup.Reset]),

  portOutput: (port: number, sub: number[]) =>
    frame([MessageType.PortOutputCommand, port, STARTUP_IMMEDIATE_FEEDBACK, ...sub]),

  /**
   * Unregulated power, and the only way to brake (POWER_BRAKE) or coast (POWER_FLOAT). The AB
   * port takes one value per motor.
   */
  startPower: (port: number, power: number) => {
    const v = power === POWER_BRAKE ? POWER_BRAKE : speedByte(power)
    return port === Port.AB
      ? encode.portOutput(port, [MotorSubCommand.StartPower2, v, v])
      : encode.writeDirectModeData(port, Mode.MotorPower, [v])
  },

  startSpeed: (port: number, speed: number, maxPower = 100, profile = 0) =>
    encode.portOutput(port, [MotorSubCommand.StartSpeed, speedByte(speed), u8(maxPower), profile]),

  startSpeed2: (port: number, speed1: number, speed2: number, maxPower = 100, profile = 0) =>
    encode.portOutput(port, [
      MotorSubCommand.StartSpeed2,
      speedByte(speed1),
      speedByte(speed2),
      u8(maxPower),
      profile,
    ]),

  startSpeedForTime: (
    port: number,
    ms: number,
    speed: number,
    endState: EndStateId = EndState.Brake,
    maxPower = 100,
    profile = 0,
  ) =>
    encode.portOutput(port, [
      MotorSubCommand.StartSpeedForTime,
      ...u16le(clamp(Math.round(ms), 0, 0xffff)),
      speedByte(speed),
      u8(maxPower),
      endState,
      profile,
    ]),

  startSpeedForDegrees: (
    port: number,
    degrees: number,
    speed: number,
    endState: EndStateId = EndState.Brake,
    maxPower = 100,
    profile = 0,
  ) =>
    encode.portOutput(port, [
      MotorSubCommand.StartSpeedForDegrees,
      ...u32le(Math.abs(degrees)),
      speedByte(degrees < 0 ? -speed : speed),
      u8(maxPower),
      endState,
      profile,
    ]),

  gotoAbsolutePosition: (
    port: number,
    position: number,
    speed: number,
    endState: EndStateId = EndState.Hold,
    maxPower = 100,
    profile = 0,
  ) =>
    encode.portOutput(port, [
      MotorSubCommand.GotoAbsolutePosition,
      ...i32le(position),
      speedByte(Math.abs(speed)),
      u8(maxPower),
      endState,
      profile,
    ]),

  writeDirectModeData: (port: number, mode: number, data: number[]) =>
    encode.portOutput(port, [MotorSubCommand.WriteDirectModeData, mode, ...data]),
}

// ---------------------------------------------------------------------------
// Decoder
// ---------------------------------------------------------------------------

export type Message =
  | { type: 'hubProperty'; property: number; operation: number; payload: Uint8Array }
  | { type: 'attached'; port: number; ioType: number; hw: string; sw: string }
  | { type: 'attachedVirtual'; port: number; ioType: number; portA: number; portB: number }
  | { type: 'detached'; port: number }
  | { type: 'portValue'; port: number; payload: Uint8Array }
  /** Combined mode value: `pointer` has a bit set for each combination entry in `payload`. */
  | { type: 'portValueCombined'; port: number; pointer: number; payload: Uint8Array }
  | { type: 'portInfo'; port: number; infoType: number; payload: Uint8Array }
  | { type: 'portInputFormat'; port: number; mode: number; delta: number; notify: boolean }
  | { type: 'feedback'; entries: { port: number; flags: number }[] }
  | { type: 'error'; commandType: number; code: number }
  | { type: 'unknown'; messageType: number; raw: Uint8Array }

/** Decodes one complete framed message (as produced by the reassembler). */
export function decode(msg: Uint8Array): Message {
  const len = readLength(msg)
  const h = len?.headerLen ?? 2
  const view = new DataView(msg.buffer, msg.byteOffset, msg.byteLength)
  const type = msg[h]
  const b = (i: number) => msg[h + i] ?? 0

  switch (type) {
    case MessageType.HubProperties:
      return {
        type: 'hubProperty',
        property: b(1),
        operation: b(2),
        payload: msg.slice(h + 3),
      }
    case MessageType.HubAttachedIo: {
      const port = b(1)
      const event = b(2)
      if (event === IoEvent.Detached) return { type: 'detached', port }
      const ioType = view.getUint16(h + 3, true)
      if (event === IoEvent.AttachedVirtual) {
        return { type: 'attachedVirtual', port, ioType, portA: b(5), portB: b(6) }
      }
      const hw = msg.length >= h + 9 ? decodeVersion(view.getInt32(h + 5, true)) : ''
      const sw = msg.length >= h + 13 ? decodeVersion(view.getInt32(h + 9, true)) : ''
      return { type: 'attached', port, ioType, hw, sw }
    }
    case MessageType.PortValueSingle:
      return { type: 'portValue', port: b(1), payload: msg.slice(h + 2) }
    case MessageType.PortValueCombined:
      return {
        type: 'portValueCombined',
        port: b(1),
        // 16 bits whose byte order the docs leave open; we never use more than 8 entries, so
        // only one of the two bytes is ever set.
        pointer: b(2) | b(3),
        payload: msg.slice(h + 4),
      }
    case MessageType.PortInformation:
      return { type: 'portInfo', port: b(1), infoType: b(2), payload: msg.slice(h + 3) }
    case MessageType.PortInputFormatSingle:
      return {
        type: 'portInputFormat',
        port: b(1),
        mode: b(2),
        delta: view.getUint32(h + 3, true),
        notify: b(7) === 1,
      }
    case MessageType.PortOutputCommandFeedback: {
      const entries: { port: number; flags: number }[] = []
      for (let i = h + 1; i + 1 < msg.length; i += 2) {
        entries.push({ port: msg[i]!, flags: msg[i + 1]! })
      }
      return { type: 'feedback', entries }
    }
    case MessageType.GenericError:
      return { type: 'error', commandType: b(1), code: b(2) }
    default:
      return { type: 'unknown', messageType: type ?? -1, raw: msg }
  }
}

// ---------------------------------------------------------------------------
// Value parsers (payload of a Port Value Single message, per mode)
// ---------------------------------------------------------------------------

export const parse = {
  /** Tacho motor position mode (2): int32 degrees. */
  motorPosition: (p: Uint8Array) =>
    p.length >= 4 ? new DataView(p.buffer, p.byteOffset, 4).getInt32(0, true) : 0,
  /** Move Hub tilt angle mode (0): two int8, x and y in degrees. x is inverted to match the hub's front. */
  tilt: (p: Uint8Array) => {
    const v = new DataView(p.buffer, p.byteOffset, p.byteLength)
    return { x: p.length >= 1 ? -v.getInt8(0) : 0, y: p.length >= 2 ? v.getInt8(1) : 0 }
  },
  /** Move Hub tilt impact-count mode (3): a 32-bit count of taps. */
  impactCount: (p: Uint8Array) =>
    p.length >= 4 ? new DataView(p.buffer, p.byteOffset, 4).getUint32(0, true) : 0,
  /** Possible mode combinations (Port Information 0x02): one 16-bit mode mask each. */
  modeCombinations: (p: Uint8Array) => {
    const out: number[] = []
    const v = new DataView(p.buffer, p.byteOffset, p.byteLength)
    for (let i = 0; i + 1 < p.length; i += 2) {
      const mask = v.getUint16(i, true)
      if (mask) out.push(mask)
    }
    return out
  },
  /** Colour mode (0): colour index 0..10, 255 = nothing detected. */
  color: (p: Uint8Array) => (p[0] !== undefined && p[0] <= 10 ? sensorColor(p[0]) : 255),
  /** Distance mode (1): 0..10 steps; returns millimetres (approximate), null if out of range. */
  distanceMm: (p: Uint8Array) =>
    p[0] !== undefined && p[0] <= 10 ? Math.max(0, Math.floor(p[0] * 25.4) - 20) : null,
  /**
   * Combined mode (8, "SPEC 1"): byte 0 colour, byte 1 proximity steps 0..10, byte 2 LED/unused,
   * byte 3 partial step (adds 1/n of a step). Same scale as distance mode. Layout as decoded by
   * node-poweredup's colour & distance sensor (MIT).
   */
  colorAndDistance: (p: Uint8Array) => {
    const color = p[0] !== undefined && p[0] <= 10 ? sensorColor(p[0]) : 255
    const steps = p[1]
    if (steps === undefined || steps > 10) return { color, distanceMm: null }
    const partial = p[3] ?? 0
    const d = steps + (partial > 0 ? 1 / partial : 0)
    return { color, distanceMm: Math.max(0, Math.floor(d * 25.4) - 20) }
  },
  /** Hub property payloads. */
  u8: (p: Uint8Array) => p[0] ?? 0,
  int32: (p: Uint8Array) =>
    p.length >= 4 ? new DataView(p.buffer, p.byteOffset, 4).getInt32(0, true) : 0,
  ascii: (p: Uint8Array) => String.fromCharCode(...p),
}
