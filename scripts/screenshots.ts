// The README's screenshots, in docs/screenshots/. `npm run screenshots` goes to every screen and
// replaces only the pictures that no longer look like the app. On each merge to main
// .github/workflows/screenshots.yml does the same and commits what changed.
//
// When it fails, a screen has moved or gone: change the steps here, and the README if needed.
import { readdirSync, readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

/** Opens the app at a place, with the simulated hub. */
async function openApp(page: Page, stored: Record<string, string>) {
  await page.addInitScript((stored) => {
    for (const [key, value] of Object.entries(stored))
      localStorage.setItem(`motorblock.${key}`, value)
  }, stored)
  await page.goto('/app?sim=autoconnect')
  await expect(page.getByTestId('hub-status')).toHaveAttribute('data-status', 'connected')
}

const SKIPPED = '{"built":[],"done":[],"skipped":true}'

/** Every picture, and how to get to its screen. */
const SCREENS: Record<string, (page: Page) => Promise<void>> = {
  async 'start-page'(page) {
    await page.goto('/')
    await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible()
  },
  async home(page) {
    await openApp(page, {
      place: 'home',
      'journey.gettingStarted': SKIPPED,
      'journey.factory': '{"built":["belt"],"done":["belt"]}',
    })
    await expect(page.locator('.home-current')).toContainText('Factory')
  },
  async activity(page) {
    await openApp(page, {
      place: 'code',
      codeRoute: '{"at":"activity","model":"factory","milestone":"belt","home":"factory"}',
      'journey.gettingStarted': SKIPPED,
    })
    await page.locator('[data-tour="palette:factoryBelt"]').click()
    await expect(page.locator('.ed-world [data-type="factoryBelt"]')).toHaveCount(1)
  },
  async 'my-hub'(page) {
    await openApp(page, { place: 'home' })
    await page.getByRole('button', { name: 'My hub', exact: true }).click()
    await expect(page.locator('[data-port="A"]').first()).toBeVisible()
    // The panel that controls the simulated hub is for developers.
    await page.addStyleTag({ content: '.sim-panel { display: none !important }' })
  },
}

for (const [name, open] of Object.entries(SCREENS))
  test(name, async ({ page }) => {
    await open(page)
    await page.evaluate(() => document.fonts.ready.then(() => undefined))
    await page.mouse.move(0, 0)
    await expect(page).toHaveScreenshot(`${name}.png`)
  })

test('the README shows these pictures and no others', () => {
  const readme = readFileSync('README.md', 'utf8')
  const shown = [...readme.matchAll(/docs\/screenshots\/([\w-]+)\.png/g)].map((m) => m[1]!)
  const names = Object.keys(SCREENS).sort()
  expect([...new Set(shown)].sort()).toEqual(names)
  expect(readdirSync('docs/screenshots').sort()).toEqual(names.map((n) => `${n}.png`))
})
