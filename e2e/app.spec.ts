import { expect } from '@playwright/test'
import {
  back,
  expectConnected,
  leaveCode,
  openConnected,
  openFree,
  openHub,
  openMore,
  moreCard,
  openSounds,
} from './nav'
import { test } from './test'

test('connects to the simulated hub, goes home, and shows the hub', async ({ page }) => {
  await openConnected(page)
  await expect(page.getByRole('status').getByText('Connected')).toBeVisible()
  await openHub(page)
  for (const name of ['Motor A', 'Motor B', 'Eye C', 'Motor D', 'Light', 'Tilt'])
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
  await openMore(page)
  await expect(page.getByText('Firmware 2.0.00.0017')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Motor D (plugged in)' })).toBeVisible()
  await expect(page.getByText('LEGO® is a trademark of the LEGO Group')).toBeVisible()
})

test('runs a motor one turn and follows its position', async ({ page }) => {
  await openConnected(page)
  await openHub(page)
  await openMore(page)
  const card = moreCard(page, 'Motor A')
  await card.getByRole('button', { name: 'One turn', exact: true }).click()
  await expect(card.getByText('360°')).toBeVisible({ timeout: 10_000 })
})

test('changes the LED colour and follows simulated sensors', async ({ page }) => {
  await openConnected(page)
  await openHub(page)
  await page.getByRole('button', { name: 'green' }).first().click()
  await expect(page.getByRole('button', { name: 'green', pressed: true })).toBeVisible()

  const sim = page.getByTestId('sim-panel')
  await sim.getByRole('button', { name: 'yellow' }).click()
  await expect(page.getByText('I see yellow')).toBeVisible()

  await sim.getByRole('button', { name: 'empty' }).first().click()
  await expect(page.getByRole('heading', { name: 'Eye C' })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Nothing plugged in C' })).toBeVisible()
})

test('plays a sound and records one', async ({ page }) => {
  // A synthetic microphone: a tone from an oscillator. Real microphones are tested by hand.
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const ctx = new AudioContext()
      const osc = ctx.createOscillator()
      const dest = ctx.createMediaStreamDestination()
      osc.connect(dest)
      osc.start()
      return dest.stream
    }
  })
  await openConnected(page)
  await openSounds(page)
  await page.getByRole('button', { name: 'Beep' }).click()
  await page.getByRole('button', { name: 'Record' }).click()
  await page.waitForTimeout(800)
  await page.getByRole('button', { name: 'Stop' }).click()
  // It is named after its stamp.
  await expect(page.getByText('Moon', { exact: true })).toBeVisible()
  await page.reload() // comes back to Sounds
  await expect(page.getByText('Moon', { exact: true })).toBeVisible()

  // Renaming and deleting ask in our own dialogs.
  await page.getByRole('button', { name: 'Rename Moon' }).click()
  await page.getByRole('textbox', { name: 'Name for this sound' }).fill('Roar')
  await page.keyboard.press('Enter')
  await expect(page.getByText('Roar')).toBeVisible()
  await page.getByRole('button', { name: 'Delete Roar' }).click()
  const sure = page.getByRole('dialog', { name: 'Delete “Roar”?' })
  await expect(sure).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(sure).toBeHidden()
  await expect(page.getByText('Roar')).toBeVisible()
  await page.getByRole('button', { name: 'Delete Roar' }).click()
  await sure.getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByText('Tap Record and make a noise!')).toBeVisible()
})

test('enters and leaves full screen', async ({ page }) => {
  await page.goto('/?sim=autoconnect')
  await page.getByRole('button', { name: 'Full screen' }).click()
  await expect(page.getByRole('button', { name: 'Leave full screen' })).toBeVisible()
  expect(await page.evaluate(() => document.fullscreenElement !== null)).toBe(true)
  await page.getByRole('button', { name: 'Leave full screen' }).click()
  await expect(page.getByRole('button', { name: 'Full screen' })).toBeVisible()
})

test('the font loads with the network off', async ({ page, context }) => {
  await page.goto('/app')
  // Wait until the service worker has everything and controls the page.
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))
  await page.reload()
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null))
    .toBe(true)
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByText('LEGO® is a trademark of the LEGO Group')).toBeVisible()
  const loaded = () =>
    page.evaluate(async () => {
      await document.fonts.ready
      return [...document.fonts]
        .filter((f) => f.family.replace(/['"]/g, '') === 'Andika' && f.status === 'loaded')
        .map((f) => f.weight)
        .sort()
    })
  await expect.poll(loaded).toEqual(['400', '700'])
})

const DISCLAIMER = 'LEGO® is a trademark of the LEGO Group'

test('every part of the app opens with no hub, and keeps the trademark line', async ({ page }) => {
  const heading = (name: string) => page.getByRole('heading', { name, exact: true })
  const line = page.getByText(DISCLAIMER).last()
  await page.goto('/?sim=1')
  await expect(line).toBeVisible()
  await expect(page).toHaveTitle('Robot Bricks')

  // For grown-ups opens from Connect and goes back there.
  await page.getByRole('button', { name: 'For grown-ups' }).click()
  await expect(heading('For grown-ups')).toBeVisible()
  await expect(page.getByText(/version \d/)).toBeAttached()
  await expect(line).toBeVisible()
  await back(page)
  await page.getByRole('button', { name: 'Not now' }).click()

  await openSounds(page)
  await expect(heading('Sounds').first()).toBeVisible()
  await expect(line).toBeVisible()
  await back(page)

  // My hub offers to connect.
  await openHub(page)
  await expect(page.getByRole('button', { name: 'Try the simulated hub' })).toBeVisible()
  await expect(line).toBeVisible()
  await back(page)

  await openFree(page)
  await expect(page.locator('[data-tour="play"]')).toBeVisible()
  await expect(line).toBeVisible()
  await leaveCode(page)
  await expect(heading('What will you build?')).toBeVisible()

  await page.getByRole('button', { name: 'For grown-ups' }).click()
  await back(page)
  await page.getByRole('button', { name: 'Connect', exact: true }).click()
  await page.getByRole('button', { name: 'Try the simulated hub' }).click()
  await expectConnected(page)
  await expect(page.getByRole('button', { name: 'Make my own program' })).toBeVisible()
})

test('changing screens keeps the hub connected', async ({ page }) => {
  await openConnected(page)
  await openHub(page)
  // Turn a motor: a fresh connection would start again from 0°.
  await openMore(page)
  const card = moreCard(page, 'Motor A')
  await card.getByRole('button', { name: 'One turn', exact: true }).click()
  await expect(card.getByText('360°')).toBeVisible({ timeout: 10_000 })
  await back(page)
  await openSounds(page)
  await back(page)
  await openFree(page)
  await expectConnected(page)
  await leaveCode(page)
  await openHub(page)
  await openMore(page)
  await expectConnected(page)
  await expect(card.getByText('360°')).toBeVisible()
})

for (const [width, height] of [
  [1180, 820],
  [844, 390],
  [1440, 900],
] as const)
  test(`at ${width} x ${height} Connect, Home, My hub and Sounds fit without scrolling`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height })
    const fits = async (name: string) => {
      // The first: the simulated hub's own panel repeats some names further down.
      const b = (await page.getByRole('button', { name, exact: true }).first().boundingBox())!
      expect(b.x, name).toBeGreaterThanOrEqual(0)
      expect(b.y, name).toBeGreaterThanOrEqual(0)
      expect(b.x + b.width, name).toBeLessThanOrEqual(width)
      expect(b.y + b.height, name).toBeLessThanOrEqual(height)
      expect(Math.min(b.width, b.height), name).toBeGreaterThanOrEqual(height < 500 ? 48 : 56)
    }
    await page.goto('/?sim=1')
    for (const name of ['Connect', 'Not now', 'For grown-ups']) await fits(name)
    await page.getByRole('button', { name: 'Not now' }).click()
    for (const name of ['Make my own program', 'My hub', 'Sounds', 'For grown-ups', 'Connect'])
      await fits(name)

    await page.getByRole('button', { name: 'Connect', exact: true }).click()
    await page.getByRole('button', { name: 'Try the simulated hub' }).click()
    await openHub(page)
    for (const port of ['A', 'B', 'D'])
      for (const way of ['forwards', 'backwards']) await fits(`Motor ${port} ${way}, hold`)
    for (const name of ['red', 'yellow', 'green', 'blue', 'purple', 'white', 'More', 'Turn off'])
      await fits(name)
    await back(page)

    await openSounds(page)
    for (const name of ['Beep', 'Toot', 'Record']) await fits(name)
    await back(page)

    // Text may scroll up and down here, never sideways.
    await page.getByRole('button', { name: 'For grown-ups' }).click()
    await page.getByRole('button', { name: 'Connection trouble?' }).click()
    const wide = await page.locator('.screen-scroll').evaluate((e) => e.scrollWidth - e.clientWidth)
    expect(wide).toBeLessThanOrEqual(0)
    await expect(page.getByRole('button', { name: 'Safe', exact: true })).toBeInViewport()
  })
