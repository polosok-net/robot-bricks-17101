// The tests' own `test`: Playwright's, with audio that stays off the device (see quietAudio.ts).
import { test as base, type BrowserContext } from '@playwright/test'
import { quietAudio } from './quietAudio'

/** Keeps a context's audio off the device. For a test that opens a context of its own. */
export async function quiet(context: BrowserContext) {
  if (!process.env.E2E_REAL_AUDIO) await context.addInitScript(quietAudio)
}

/**
 * Chrome on Linux has Bluetooth off, so the app would show its "this browser can't connect" screen.
 * There the page gets a stand-in, as if nobody picked a hub. A test may still put its own in place.
 */
function bluetoothEverywhere() {
  if ('bluetooth' in navigator) return
  const none = () => Promise.reject(new DOMException('User cancelled', 'NotFoundError'))
  Object.defineProperty(navigator, 'bluetooth', {
    configurable: true,
    value: { requestDevice: none, getDevices: async () => [] },
  })
}

export const test = base.extend({
  context: async ({ context }, use) => {
    await quiet(context)
    await context.addInitScript(bluetoothEverywhere)
    await use(context)
  },
})
