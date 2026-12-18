import { describe, expect, it } from 'vitest'
import { decode, decodeVersion, encode, frame, parse, readLength } from './codec'
import { EndState, HubProperty, IoType, Port } from './constants'
import { Reassembler } from './reassembler'

const bytes = (...b: number[]) => Uint8Array.from(b)

describe('framing', () => {
  it('uses a one-byte length for short messages', () => {
    expect(frame([0x01, 0x06, 0x05])).toEqual(bytes(0x05, 0x00, 0x01, 0x06, 0x05))
  })

  it('uses a two-byte length for messages of 128 bytes or more', () => {
    const body = new Array(130).fill(0x45)
    const msg = frame(body)
    expect(msg.length).toBe(133)
    expect(readLength(msg)).toEqual({ length: 133, headerLen: 3 })
    expect(msg[0]).toBe((133 & 0x7f) | 0x80)
    expect(msg[1]).toBe(1)
  })
})

describe('encoders', () => {
  it('requests a hub property update', () => {
    expect(encode.hubPropertyRequest(HubProperty.BatteryVoltage)).toEqual(
      bytes(0x05, 0x00, 0x01, 0x06, 0x05),
    )
  })

  it('enables button updates', () => {
    expect(encode.hubPropertyEnableUpdates(HubProperty.Button)).toEqual(
      bytes(0x05, 0x00, 0x01, 0x02, 0x02),
    )
  })

  it('sets up port input format with delta 1 and notifications', () => {
    expect(encode.portInputFormatSetup(Port.Tilt, 0)).toEqual(
      bytes(0x0a, 0x00, 0x41, 0x3a, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01),
    )
  })

  it('starts a motor at a speed', () => {
    expect(encode.startSpeed(Port.A, 50)).toEqual(
      bytes(0x09, 0x00, 0x81, 0x00, 0x11, 0x07, 0x32, 0x64, 0x00),
    )
  })

  it('encodes negative speeds as int8 and clamps to -100..100', () => {
    expect(encode.startSpeed(Port.B, -150)[6]).toBe(0x9c) // -100
    expect(encode.startSpeed(Port.B, -1)[6]).toBe(0xff)
  })

  it('brakes and coasts with StartPower, because StartSpeed has no brake value', () => {
    expect(encode.startPower(Port.B, 127)).toEqual(
      bytes(0x08, 0x00, 0x81, 0x01, 0x11, 0x51, 0x00, 0x7f),
    )
    expect(encode.startPower(Port.AB, 127)).toEqual(
      bytes(0x08, 0x00, 0x81, 0x10, 0x11, 0x02, 0x7f, 0x7f),
    )
    expect(encode.startPower(Port.B, 0).at(-1)).toBe(0)
    expect(encode.startSpeed(Port.B, 127)[6]).toBe(100)
  })

  it('drives both internal motors through the virtual AB port', () => {
    expect(encode.startSpeed2(Port.AB, 30, -30)).toEqual(
      bytes(0x0a, 0x00, 0x81, 0x10, 0x11, 0x08, 0x1e, 0xe2, 0x64, 0x00),
    )
  })

  it('runs for a time', () => {
    expect(encode.startSpeedForTime(Port.A, 1000, 60)).toEqual(
      bytes(0x0c, 0x00, 0x81, 0x00, 0x11, 0x09, 0xe8, 0x03, 0x3c, 0x64, 0x7f, 0x00),
    )
  })

  it('runs for degrees, putting the direction into the speed', () => {
    expect(encode.startSpeedForDegrees(Port.C, -360, 50, EndState.Hold)).toEqual(
      bytes(0x0e, 0x00, 0x81, 0x02, 0x11, 0x0b, 0x68, 0x01, 0x00, 0x00, 0xce, 0x64, 0x7e, 0x00),
    )
  })

  it('goes to an absolute position', () => {
    expect(encode.gotoAbsolutePosition(Port.D, -90, 40)).toEqual(
      bytes(0x0e, 0x00, 0x81, 0x03, 0x11, 0x0d, 0xa6, 0xff, 0xff, 0xff, 0x28, 0x64, 0x7e, 0x00),
    )
  })

  it('sets the LED colour through direct mode data', () => {
    expect(encode.writeDirectModeData(Port.Led, 0, [9])).toEqual(
      bytes(0x08, 0x00, 0x81, 0x32, 0x11, 0x51, 0x00, 0x09),
    )
  })

  it('switches the hub off', () => {
    expect(encode.hubAction(0x01)).toEqual(bytes(0x04, 0x00, 0x02, 0x01))
  })
})

describe('decoder', () => {
  it('decodes an attached internal motor', () => {
    const m = decode(
      bytes(
        0x0f,
        0x00,
        0x04,
        0x00,
        0x01,
        0x27,
        0x00,
        0x00,
        0x00,
        0x00,
        0x10,
        0x00,
        0x00,
        0x00,
        0x10,
      ),
    )
    expect(m).toEqual({
      type: 'attached',
      port: 0,
      ioType: IoType.InternalMotor,
      hw: '1.0.00.0000',
      sw: '1.0.00.0000',
    })
  })

  it('decodes the virtual AB port', () => {
    expect(decode(bytes(0x09, 0x00, 0x04, 0x10, 0x02, 0x27, 0x00, 0x00, 0x01))).toEqual({
      type: 'attachedVirtual',
      port: 0x10,
      ioType: IoType.InternalMotor,
      portA: 0,
      portB: 1,
    })
  })

  it('decodes a detach', () => {
    expect(decode(bytes(0x05, 0x00, 0x04, 0x02, 0x00))).toEqual({ type: 'detached', port: 2 })
  })

  it('decodes hub properties', () => {
    const m = decode(bytes(0x06, 0x00, 0x01, 0x06, 0x06, 0x55))
    expect(m).toMatchObject({ type: 'hubProperty', property: 6, operation: 6 })
    if (m.type === 'hubProperty') expect(parse.u8(m.payload)).toBe(85)
  })

  it('decodes and parses a firmware version', () => {
    const m = decode(bytes(0x09, 0x00, 0x01, 0x03, 0x06, 0x17, 0x00, 0x00, 0x20))
    if (m.type !== 'hubProperty') throw new Error('wrong type')
    expect(decodeVersion(parse.int32(m.payload))).toBe('2.0.00.0017')
  })

  it('decodes port values and feedback', () => {
    const v = decode(bytes(0x06, 0x00, 0x45, 0x3a, 0x05, 0xfb))
    expect(v).toMatchObject({ type: 'portValue', port: 0x3a })
    if (v.type === 'portValue') expect(parse.tilt(v.payload)).toEqual({ x: -5, y: -5 })

    expect(decode(bytes(0x07, 0x00, 0x82, 0x00, 0x0a, 0x01, 0x01))).toEqual({
      type: 'feedback',
      entries: [
        { port: 0, flags: 0x0a },
        { port: 1, flags: 0x01 },
      ],
    })
  })

  it('decodes a generic error', () => {
    expect(decode(bytes(0x05, 0x00, 0x05, 0x81, 0x06))).toEqual({
      type: 'error',
      commandType: 0x81,
      code: 0x06,
    })
  })
})

describe('value parsers', () => {
  it('parses motor position', () => {
    expect(parse.motorPosition(bytes(0x98, 0xfe, 0xff, 0xff))).toBe(-360)
  })
  it('parses colour and distance', () => {
    expect(parse.color(bytes(9))).toBe(9)
    expect(parse.color(bytes(255))).toBe(255)
    expect(parse.distanceMm(bytes(4))).toBe(81)
    expect(parse.distanceMm(bytes(255))).toBeNull()
  })

  it('parses the combined colour and distance mode', () => {
    // colour, proximity steps, LED, partial step
    expect(parse.colorAndDistance(bytes(9, 4, 0, 0))).toEqual({ color: 9, distanceMm: 81 })
    // 4 + 1/2 steps = 4.5 × 25.4 - 20
    expect(parse.colorAndDistance(bytes(3, 4, 0, 2))).toEqual({ color: 3, distanceMm: 94 })
    expect(parse.colorAndDistance(bytes(255, 10, 0, 0))).toEqual({ color: 255, distanceMm: 234 })
    expect(parse.colorAndDistance(bytes(0xff, 0xff, 0, 0))).toEqual({
      color: 255,
      distanceMm: null,
    })
  })
})

describe('tilt taps and combined mode', () => {
  it('encodes the port information request and the combined setup', () => {
    expect(Array.from(encode.portInfoRequest(Port.Tilt, 0x02))).toEqual([5, 0, 0x21, 0x3a, 0x02])
    expect(Array.from(encode.combinedLock(Port.Tilt))).toEqual([5, 0, 0x42, 0x3a, 0x02])
    expect(Array.from(encode.combinedSetModes(Port.Tilt, 1, [0x00, 0x01, 0x30]))).toEqual([
      9, 0, 0x42, 0x3a, 0x01, 1, 0x00, 0x01, 0x30,
    ])
    expect(Array.from(encode.combinedUnlockStart(Port.Tilt))).toEqual([5, 0, 0x42, 0x3a, 0x03])
    expect(Array.from(encode.combinedReset(Port.Tilt))).toEqual([5, 0, 0x42, 0x3a, 0x06])
  })

  it('decodes port information and combined values', () => {
    expect(decode(bytes(7, 0, 0x43, 0x3a, 0x02, 0x09, 0x00))).toEqual({
      type: 'portInfo',
      port: 0x3a,
      infoType: 2,
      payload: bytes(0x09, 0x00),
    })
    expect(decode(bytes(9, 0, 0x46, 0x3a, 0x07, 0x00, 0xf6, 0x0a, 0x02))).toEqual({
      type: 'portValueCombined',
      port: 0x3a,
      pointer: 7,
      payload: bytes(0xf6, 0x0a, 0x02),
    })
  })

  it('parses the tap count and the mode combinations', () => {
    expect(parse.impactCount(bytes(3, 1, 0, 0))).toBe(259)
    expect(parse.impactCount(bytes(3))).toBe(0)
    expect(parse.modeCombinations(bytes(0x09, 0x00, 0x1f, 0x00, 0, 0))).toEqual([0x09, 0x1f])
  })
})

describe('reassembler', () => {
  it('splits merged notifications and joins split ones', () => {
    const r = new Reassembler()
    const a = bytes(0x05, 0x00, 0x04, 0x02, 0x00)
    const b = bytes(0x06, 0x00, 0x01, 0x06, 0x06, 0x55)
    expect(r.push(Uint8Array.from([...a, ...b.slice(0, 3)]))).toEqual([a])
    expect(r.push(b.slice(3))).toEqual([b])
  })
})
