// Connect in each of its states, and the page for browsers without Web Bluetooth.
import { devices, expect, type Page } from '@playwright/test'
import { back, expectConnected } from './nav'
import { quiet, test } from './test'

type Answer = 'waits' | 'none' | 'refused' | 'hangs'

/** A pretend Web Bluetooth. `known`: the browser remembers a hub. */
async function fakeBluetooth(page: Page, answer: Answer, known = false) {
  await page.addInitScript(
    ({ answer, known }) => {
      const hub = {
        id: 'hub',
        name: 'Move Hub',
        addEventListener() {},
        gatt: {
          connect: () =>
            answer === 'hangs'
              ? new Promise(() => {})
              : Promise.reject(new DOMException('GATT Server is gone', 'NetworkError')),
          disconnect() {},
        },
      }
      const asked = { count: 0 }
      Object.assign(window, { asked })
      const requestDevice = () => {
        asked.count++
        if (answer === 'waits') return new Promise(() => {})
        if (answer === 'none')
          return Promise.reject(new DOMException('User cancelled', 'NotFoundError'))
        return Promise.resolve(hub)
      }
      Object.defineProperty(navigator, 'bluetooth', {
        value: { requestDevice, getDevices: async () => (known ? [hub] : []) },
      })
    },
    { answer, known },
  )
}
const asked = (page: Page) =>
  page.evaluate(() => (window as unknown as { asked: { count: number } }).asked.count)

const connect = (page: Page) => page.getByRole('button', { name: 'Connect', exact: true })
const title = (page: Page, name: string) => page.getByRole('heading', { name, exact: true })

test('ready: three pictures, and the simulated hub only with ?sim', async ({ page }) => {
  await fakeBluetooth(page, 'waits')
  await page.goto('/app')
  await expect(title(page, 'Wake up your hub')).toBeVisible()
  await expect(page.getByText('Press the button')).toBeVisible()
  await expect(page.getByText('The light blinks')).toBeVisible()
  await expect(connect(page)).toBeVisible()
  await expect(page.getByRole('button', { name: /^Reconnect/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /simulated/ })).toHaveCount(0)
  await page.goto('/?sim')
  await expect(page.getByRole('button', { name: 'Try the simulated hub' })).toBeVisible()
})

test('looking: says so, and a second tap does not ask twice', async ({ page }) => {
  await fakeBluetooth(page, 'waits')
  await page.goto('/app')
  await connect(page).click()
  await expect(title(page, 'Looking for your hub')).toBeVisible()
  await expect(page.getByText('Pick your hub in the list', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Looking…' }).dispatchEvent('click')
  expect(await asked(page)).toBe(1)
})

test('looking: a picked hub that takes its time', async ({ page }) => {
  await fakeBluetooth(page, 'hangs')
  await page.goto('/app')
  await connect(page).click()
  await expect(page.getByText('Keep your hub close', { exact: true })).toBeVisible()
  // The way out stays.
  await page.getByRole('button', { name: 'Not now' }).click()
  await expect(page.getByRole('button', { name: 'My hub' })).toBeVisible()
})

test('no hub chosen: one thing to do, and it starts afresh next time', async ({ page }) => {
  await fakeBluetooth(page, 'none')
  await page.goto('/app')
  await connect(page).click()
  await expect(title(page, 'No hub yet')).toBeVisible()
  await expect(page.getByText(/Try again and pick your hub\.$/).last()).toBeVisible()
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect.poll(() => asked(page)).toBe(2)
  await page.getByRole('button', { name: 'For grown-ups' }).click()
  await back(page)
  await expect(title(page, 'Wake up your hub')).toBeVisible()
})

test('failed: plain words, never the browser’s own', async ({ page }) => {
  await fakeBluetooth(page, 'refused')
  await page.goto('/app')
  await connect(page).click()
  await expect(title(page, 'That didn’t work')).toBeVisible()
  await expect(page.getByText(/GATT|NetworkError/)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible()
})

test('a hub the browser knows connects in one tap, without the list', async ({ page }) => {
  await fakeBluetooth(page, 'hangs', true)
  await page.goto('/app')
  await page.getByRole('button', { name: 'Reconnect to Move Hub' }).click()
  await expect(page.getByText('Keep your hub close', { exact: true })).toBeVisible()
  expect(await asked(page)).toBe(0)
})

test('hub lost: My hub shows how to get it back', async ({ page }) => {
  await page.goto('/?sim=autoconnect')
  await expectConnected(page)
  await page.getByRole('button', { name: 'My hub', exact: true }).click()
  await page.getByRole('button', { name: /^(Switch|Turn) off$/ }).click()
  await expect(title(page, 'Where did the hub go?')).toBeVisible()
  await page.getByRole('button', { name: 'Try the simulated hub' }).click()
  await expectConnected(page)
})

for (const state of ['ready', 'none', 'refused'] as const)
  test(`on a phone the whole Connect button shows without scrolling: ${state}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 844, height: 390 })
    await fakeBluetooth(page, state === 'ready' ? 'waits' : state, true)
    await page.goto('/?sim')
    if (state !== 'ready') await connect(page).click()
    const button =
      state === 'ready' ? connect(page) : page.getByRole('button', { name: 'Try again' })
    await expect(button).toBeInViewport({ ratio: 1 })
    const b = (await button.boundingBox())!
    // Clear of where a browser bar may sit.
    expect(b.y + b.height).toBeLessThanOrEqual(390 - 45)
    expect(await page.evaluate(() => document.querySelector('main')!.scrollHeight)).toBeLessThan(
      391,
    )
  })

test.describe('a browser without Web Bluetooth', () => {
  const noBluetooth = (page: Page) =>
    page.addInitScript(() => {
      Object.defineProperty(navigator, 'bluetooth', { value: undefined })
    })

  test('on an iPad: the App Store, the address, and where to paste it', async ({ browser }) => {
    const context = await browser.newContext({
      userAgent: devices['iPad Pro 11'].userAgent,
      permissions: ['clipboard-read', 'clipboard-write'],
    })
    await quiet(context)
    const page = await context.newPage()
    await noBluetooth(page)
    await page.goto('/app')
    await expect(title(page, 'One more app and you’re ready')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Open the App Store' })).toHaveAttribute(
      'href',
      'https://apps.apple.com/app/id1492822055',
    )
    const address = new URL(page.url()).origin
    await expect(page.getByTestId('address')).toHaveText(address)
    await page.getByRole('button', { name: 'Copy the address' }).click()
    await expect(page.getByRole('button', { name: 'Copied!' })).toBeVisible()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(address)
    await expect(page.getByRole('button', { name: /simulated/ })).toHaveCount(0)
    await expect(page.getByText('LEGO® is a trademark of the LEGO Group')).toBeVisible()
    // The rest of the app still opens.
    await page.getByRole('button', { name: 'Not now' }).click()
    await expect(page.getByRole('button', { name: 'Sounds' })).toBeVisible()
    await context.close()
  })

  test('no clipboard: the address is picked out, ready to copy by hand', async ({ page }) => {
    await noBluetooth(page)
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', { value: undefined })
      document.execCommand = () => false
    })
    await page.goto('/?sim')
    await expect(title(page, 'Open this page in Chrome or Edge')).toBeVisible()
    await page.getByRole('button', { name: 'Copy the address' }).click()
    await expect(page.getByText(/^Copying didn’t work/).first()).toBeVisible()
    expect(await page.evaluate(() => getSelection()!.toString())).toContain('http')
    await page.getByRole('button', { name: 'Try the simulated hub' }).click()
    await expectConnected(page)
  })
})
