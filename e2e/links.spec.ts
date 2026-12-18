// The star on GitHub and the coffee, turned on: a build of its own, made by playwright.config.ts
// with `--mode test-links-on` and a made-up number of stars. start.spec.ts checks they are off.
import { expect, type Page } from '@playwright/test'
import { LINKS_ON_PORT } from '../playwright.config'
import { test } from './test'

test.use({
  baseURL: `http://localhost:${LINKS_ON_PORT}`,
  storageState: { cookies: [], origins: [] },
})
const CODE = 'https://github.com/polosok-net/robot-bricks-17101'
const COFFEE = 'https://example.com/coffee'

const phone = { hasTouch: true, isMobile: true }
const SIZES = {
  '1180 x 820': { viewport: { width: 1180, height: 820 }, hasTouch: true },
  '844 x 390': { viewport: { width: 844, height: 390 }, ...phone },
  '390 x 844': { viewport: { width: 390, height: 844 }, ...phone },
}

/** Inside the window, big enough, and opening a tab of its own. */
async function expectLink(page: Page, selector: string, min: number) {
  const link = page.locator(selector).first()
  await link.scrollIntoViewIfNeeded()
  await expect(link).toBeInViewport({ ratio: 1 })
  const box = (await link.boundingBox())!
  expect(box.height).toBeGreaterThanOrEqual(min)
  expect(await link.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0)
  await expect(link).toHaveAttribute('target', '_blank')
  await expect(link).toHaveAttribute('rel', 'noreferrer noopener')
}

for (const [name, use] of Object.entries(SIZES))
  test.describe(`at ${name}`, () => {
    test.use(use)
    const min = name === '844 x 390' ? 48 : 56

    test('the start page has the star, its number, the coffee and the code', async ({
      page,
      baseURL,
    }) => {
      const outside: string[] = []
      page.on('request', (r) => {
        if (/^https?:/.test(r.url()) && new URL(r.url()).origin !== baseURL) outside.push(r.url())
      })
      await page.goto('/')
      await page.evaluate(() => document.fonts.ready)
      await expect(page.getByRole('heading', { name: 'Free and open' })).toBeVisible()
      await expect(page.locator(`.st-top a[href="${CODE}"]`)).toBeInViewport({ ratio: 1 })
      await expect(page.locator('.st-stars')).toHaveText('1,234')
      await expect(page.locator('.rb-star-count')).toHaveText('1,234')
      await expectLink(page, `a.rb-star[href="${CODE}"]`, min)
      await expectLink(page, `.st-code a[href="${COFFEE}"]`, min)
      await expectLink(page, `.st-foot a[href="${COFFEE}"]`, min)
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
      expect(wide).toBeLessThanOrEqual(0)
      // Start is still the first thing to see.
      await page.evaluate(() => scrollTo(0, 0))
      await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeInViewport({
        ratio: 1,
      })
      expect(outside).toEqual([])
    })

    if (name !== '390 x 844')
      test('For grown-ups has the star, its number and the coffee', async ({ page }) => {
        await page.addInitScript(() => localStorage.setItem('motorblock.place', 'grownups'))
        await page.goto('/app')
        await expect(page.getByRole('heading', { name: 'Like Robot Bricks?' })).toBeVisible()
        await expectLink(page, `a.rb-star[href="${CODE}"]`, min)
        await expectLink(page, `a[href="${COFFEE}"]`, min)
        await expect(page.getByRole('link', { name: 'Report it on GitHub' })).toHaveAttribute(
          'href',
          `${CODE}/issues`,
        )
      })
  })
