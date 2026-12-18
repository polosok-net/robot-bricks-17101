// Get ready: the model moves by itself, so Stop and leaving the screen must stop its motors.
import { expect, type Page } from '@playwright/test'
import { expectConnected, leaveCode, moreCard, openHub, openMore } from './nav'
import { test } from './test'

const SIZES = {
  iPad: { viewport: { width: 1180, height: 820 }, hasTouch: true },
  phone: { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true },
}

async function openReady(page: Page, query = '?sim=autoconnect') {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('set')) return
    sessionStorage.setItem('set', '1')
    localStorage.setItem('motorblock.place', 'code')
    localStorage.setItem(
      'motorblock.codeRoute',
      '{"at":"activity","model":"factory","milestone":"arm","home":"factory"}',
    )
    localStorage.setItem(
      'motorblock.journey.gettingStarted',
      '{"built":[],"done":[],"skipped":true}',
    )
  })
  await page.goto(`/app${query}`)
  return page.locator('[data-ready]')
}
async function gripperDegrees(page: Page) {
  const card = moreCard(page, 'Motor D')
  return card
    .getByText(/^-?\d+°$/)
    .first()
    .textContent()
}

for (const [name, use] of Object.entries(SIZES))
  test.describe(name, () => {
    test.use(use)

    test('Stop is there while it moves, and leaving stops the motor', async ({ page }) => {
      const ready = await openReady(page)
      await expectConnected(page)
      await expect(ready).toHaveAttribute('data-ready', 'ready')
      await page.getByRole('button', { name: 'Start', exact: true }).click()
      await expect(ready).toHaveAttribute('data-ready', 'moving')
      const stop = page.getByRole('button', { name: 'Stop', exact: true })
      expect((await stop.boundingBox())!.height).toBeGreaterThanOrEqual(64)
      await stop.click()
      await expect(ready).toHaveAttribute('data-ready', 'ready')

      // Again, and now away in the middle of it.
      await page.getByRole('button', { name: 'Start', exact: true }).click()
      await page.waitForTimeout(400)
      await page.getByRole('button', { name: 'Back', exact: true }).click()
      await leaveCode(page)
      await openHub(page)
      await openMore(page)
      const at = await gripperDegrees(page)
      expect(at).not.toBe('0°')
      await page.waitForTimeout(700)
      expect(await gripperDegrees(page)).toBe(at)
    })

    test('without a hub it offers to connect, or to skip', async ({ page }) => {
      const ready = await openReady(page, '?sim=1')
      await expect(ready).toHaveAttribute('data-ready', 'nohub')
      await expect(page.getByRole('button', { name: 'Connect', exact: true })).toBeVisible()
      await page.getByRole('button', { name: 'Skip', exact: true }).click()
      await expect(page.locator('[data-tour="play"]')).toBeVisible()
    })
  })
