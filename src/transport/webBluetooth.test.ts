import { describe, expect, it, vi } from 'vitest'
import { WebBluetoothTransport } from './webBluetooth'

function fakeDevice(char: Record<string, unknown>) {
  const characteristic = {
    addEventListener: vi.fn(),
    startNotifications: vi.fn(async () => characteristic),
    ...char,
  }
  const device = {
    name: 'Move Hub',
    addEventListener: vi.fn(),
    gatt: {
      connect: async () => ({
        getPrimaryService: async () => ({ getCharacteristic: async () => characteristic }),
      }),
      disconnect: vi.fn(),
    },
  }
  return { device: device as unknown as BluetoothDevice, characteristic }
}

describe('WebBluetoothTransport write fallback', () => {
  it('uses write-with-response by default', async () => {
    const withResponse = vi.fn(async () => undefined)
    const withoutResponse = vi.fn(async () => undefined)
    const { device } = fakeDevice({
      writeValueWithResponse: withResponse,
      writeValueWithoutResponse: withoutResponse,
    })
    const t = new WebBluetoothTransport(device)
    await t.connect()
    await t.write(Uint8Array.of(1, 2, 3))
    expect(withResponse).toHaveBeenCalledOnce()
    expect(withoutResponse).not.toHaveBeenCalled()
  })

  it('falls back when the preferred method is missing or unsupported', async () => {
    const legacy = vi.fn(async () => undefined)
    const withoutResponse = vi.fn(async () => {
      throw Object.assign(new Error('nope'), { name: 'NotSupportedError' })
    })
    const { device } = fakeDevice({
      writeValueWithoutResponse: withoutResponse,
      writeValue: legacy,
    })
    const t = new WebBluetoothTransport(device, 'withoutResponse')
    await t.connect()
    await t.write(Uint8Array.of(1))
    expect(withoutResponse).toHaveBeenCalledOnce()
    expect(legacy).toHaveBeenCalledOnce()
    expect(t.writeMode).toBe('legacy')
  })

  it('prefers acknowledged writeValue over write-without-response as a fallback', async () => {
    const legacy = vi.fn(async () => undefined)
    const withoutResponse = vi.fn(async () => undefined)
    const { device } = fakeDevice({
      writeValue: legacy,
      writeValueWithoutResponse: withoutResponse,
    })
    const t = new WebBluetoothTransport(device)
    await t.connect()
    await t.write(Uint8Array.of(1))
    expect(legacy).toHaveBeenCalledOnce()
    expect(withoutResponse).not.toHaveBeenCalled()
  })

  it('serialises writes', async () => {
    const order: number[] = []
    const { device } = fakeDevice({
      writeValueWithResponse: async (v: ArrayBuffer) => {
        const n = new Uint8Array(v)[0]!
        await new Promise((r) => setTimeout(r, n === 1 ? 20 : 0))
        order.push(n)
      },
    })
    const t = new WebBluetoothTransport(device)
    await t.connect()
    await Promise.all([t.write(Uint8Array.of(1)), t.write(Uint8Array.of(2))])
    expect(order).toEqual([1, 2])
  })

  it('does not swallow real write errors', async () => {
    const { device } = fakeDevice({
      writeValueWithResponse: async () => {
        throw Object.assign(new Error('GATT operation failed'), { name: 'NetworkError' })
      },
    })
    const t = new WebBluetoothTransport(device)
    await t.connect()
    await expect(t.write(Uint8Array.of(1))).rejects.toThrow('GATT operation failed')
  })
})
