import { LWP3_CHARACTERISTIC, LWP3_SERVICE } from '../lwp3/constants'
import type { Transport, WriteMode } from './types'

export function isWebBluetoothAvailable(): boolean {
  return typeof navigator !== 'undefined' && 'bluetooth' in navigator && !!navigator.bluetooth
}

/** Asks the user to pick a hub. Must be called from a user gesture (tap/click). */
export async function requestHub(): Promise<BluetoothDevice> {
  return navigator.bluetooth.requestDevice({
    // Service-UUID filter only: name and manufacturer-data filters are unreliable in Bluefy.
    filters: [{ services: [LWP3_SERVICE] }],
  })
}

/** Hubs this site was given access to before, where the browser supports it. */
export async function knownHubs(): Promise<BluetoothDevice[]> {
  const bt = navigator.bluetooth as Bluetooth & { getDevices?: () => Promise<BluetoothDevice[]> }
  if (!bt?.getDevices) return []
  try {
    return await bt.getDevices()
  } catch {
    return []
  }
}

type WriteFn = (c: BluetoothRemoteGATTCharacteristic, v: BufferSource) => Promise<void>

const writers: Record<WriteMode | 'legacy', WriteFn> = {
  withoutResponse: (c, v) => c.writeValueWithoutResponse(v),
  withResponse: (c, v) => c.writeValueWithResponse(v),
  legacy: (c, v) => c.writeValue(v),
}

export class WebBluetoothTransport implements Transport {
  readonly kind = 'bluetooth'
  private char: BluetoothRemoteGATTCharacteristic | null = null
  private queue: Promise<void> = Promise.resolve()
  private dataCbs: ((chunk: Uint8Array) => void)[] = []
  private disconnectCbs: (() => void)[] = []
  private activeWriter: WriteMode | 'legacy'
  private device: BluetoothDevice

  constructor(device: BluetoothDevice, preferredMode: WriteMode = 'withResponse') {
    this.device = device
    this.activeWriter = preferredMode
    device.addEventListener('gattserverdisconnected', this.handleDisconnect)
  }

  get name() {
    return this.device.name ?? ''
  }

  /** The write method actually in use after fallbacks. */
  get writeMode() {
    return this.activeWriter
  }

  async connect() {
    const gatt = this.device.gatt
    if (!gatt) throw new Error('This device has no GATT server')
    const server = await gatt.connect()
    const service = await server.getPrimaryService(LWP3_SERVICE)
    const char = await service.getCharacteristic(LWP3_CHARACTERISTIC)
    char.addEventListener('characteristicvaluechanged', this.handleValue)
    await char.startNotifications()
    this.char = char
  }

  async disconnect() {
    this.device.gatt?.disconnect()
  }

  write(bytes: Uint8Array): Promise<void> {
    const run = async () => {
      const char = this.char
      if (!char) throw new Error('Not connected')
      // Copy into a fresh ArrayBuffer: some browsers reject views onto shared buffers.
      const value = bytes.slice().buffer
      for (const mode of this.fallbackOrder()) {
        if (!this.supports(char, mode)) continue
        try {
          await writers[mode](char, value)
          this.activeWriter = mode
          return
        } catch (err) {
          // NotSupportedError/TypeError: try the next method. Anything else is a real failure.
          if (!isUnsupported(err)) throw err
        }
      }
      throw new Error('No supported GATT write method')
    }
    const p = this.queue.then(run, run)
    this.queue = p.catch(() => undefined)
    return p
  }

  onData(cb: (chunk: Uint8Array) => void) {
    this.dataCbs.push(cb)
  }

  onDisconnect(cb: () => void) {
    this.disconnectCbs.push(cb)
  }

  private fallbackOrder(): (WriteMode | 'legacy')[] {
    // Acknowledged writes first (safest on iOS/Bluefy); write-without-response last.
    const all: (WriteMode | 'legacy')[] = ['withResponse', 'legacy', 'withoutResponse']
    return [this.activeWriter, ...all.filter((m) => m !== this.activeWriter)]
  }

  private supports(char: BluetoothRemoteGATTCharacteristic, mode: WriteMode | 'legacy') {
    const fn = {
      withoutResponse: 'writeValueWithoutResponse',
      withResponse: 'writeValueWithResponse',
      legacy: 'writeValue',
    }[mode]
    return typeof (char as unknown as Record<string, unknown>)[fn] === 'function'
  }

  private handleValue = (ev: Event) => {
    const dv = (ev.target as BluetoothRemoteGATTCharacteristic).value
    if (!dv) return
    const chunk = new Uint8Array(dv.buffer.slice(dv.byteOffset, dv.byteOffset + dv.byteLength))
    for (const cb of this.dataCbs) cb(chunk)
  }

  private handleDisconnect = () => {
    this.char = null
    for (const cb of this.disconnectCbs) cb()
  }
}

function isUnsupported(err: unknown) {
  const name = (err as { name?: string })?.name
  return name === 'NotSupportedError' || err instanceof TypeError
}
