// App-wide state and actions.
import { signal } from '@preact/signals'
import { MoveHub } from './hub/moveHub'
import { SimHub, SimTransport } from './sim/simHub'
import type { WriteMode } from './transport/types'
import { knownHubs, requestHub, WebBluetoothTransport } from './transport/webBluetooth'

export const hub = new MoveHub()
/** `none`: no hub was picked in the browser's list. `failed`: anything else. */
export type ConnectProblem = 'none' | 'failed'
export const connectError = signal<ConnectProblem | null>(null)
/** The browser's own list of hubs is open. */
export const choosing = signal(false)
export const simHub = signal<SimHub | null>(null)
export const lastDevice = signal<BluetoothDevice | null>(null)
export const activeWriteMode = signal<string>('')

const WRITE_MODE_KEY = 'motorblock.writeMode'
function storedWriteMode(): WriteMode | null {
  try {
    return localStorage.getItem(WRITE_MODE_KEY) as WriteMode | null
  } catch {
    return null
  }
}
export const preferredWriteMode = signal<WriteMode>(storedWriteMode() ?? 'withResponse')
preferredWriteMode.subscribe((m) => {
  try {
    localStorage.setItem(WRITE_MODE_KEY, m)
  } catch {
    // Storage full or blocked: the choice lasts for this visit only.
  }
})

export const isSimRequested = () => new URLSearchParams(location.search).has('sim')

/** Closing the list, or an empty list. A missing Bluetooth adapter has the same name. */
export function problemOf(err: unknown): ConnectProblem {
  const { name = '', message = '' } = (err ?? {}) as { name?: string; message?: string }
  if (/adapter/i.test(message)) return 'failed'
  return name === 'NotFoundError' || /cancel/i.test(message) ? 'none' : 'failed'
}

/** One try at a time: a second tap while one is going on does nothing. */
const busy = () => choosing.peek() || hub.status.peek() === 'connecting'

/** How the last hub was connected. */
let last: 'bluetooth' | 'sim' = 'bluetooth'

/** Connects to this hub, or to one picked in the browser's list. Never rejects. */
export async function connectBluetooth(device?: BluetoothDevice) {
  if (busy()) return
  connectError.value = null
  last = 'bluetooth'
  let chosen = device
  if (!chosen) {
    choosing.value = true
    try {
      chosen = await requestHub()
    } catch (err) {
      connectError.value = problemOf(err)
      return
    } finally {
      choosing.value = false
    }
  }
  lastDevice.value = chosen
  const transport = new WebBluetoothTransport(chosen, preferredWriteMode.value)
  try {
    await hub.connect(transport)
    activeWriteMode.value = transport.writeMode
  } catch {
    connectError.value = 'failed' // hub.lastError has the details
  }
}

export async function connectSim() {
  if (busy()) return
  connectError.value = null
  last = 'sim'
  const sim = new SimHub()
  simHub.value = sim
  // For trying things by hand and in tests, such as switching the simulated hub off.
  Object.assign(globalThis, { simHub: sim })
  try {
    await hub.connect(new SimTransport(sim))
    activeWriteMode.value = 'sim'
  } catch {
    connectError.value = 'failed'
  }
}

/** Connects the hub that went away again. With `pick` the child picks it in the browser's list. */
export const reconnect = (pick = false) =>
  last === 'sim'
    ? connectSim()
    : connectBluetooth(pick ? undefined : (lastDevice.peek() ?? undefined))

/** Finds a hub the browser already has permission for, for one-tap reconnect. */
export async function loadKnownHub() {
  const hubs = await knownHubs()
  if (hubs[0] && !lastDevice.value) lastDevice.value = hubs[0]
}
