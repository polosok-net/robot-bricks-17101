// An activity: the help panel opens and closes without touching the blocks, Stop is never covered,
// Play without a hub says so, and the party waits for an open pop-up.
import { expect, type Locator, type Page } from '@playwright/test'
import { expectConnected } from './nav'
import { test } from './test'

const SIZES = {
  iPad: { viewport: { width: 1180, height: 820 }, hasTouch: true },
  phone: { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true },
}

const FACTORY_BELT = '{"at":"activity","model":"factory","milestone":"belt","home":"factory"}'
const FIRST_DRIVE =
  '{"at":"activity","model":"gettingStarted","milestone":"drive","home":"factory"}'

async function openActivity(page: Page, query = '?sim=autoconnect', at = FACTORY_BELT) {
  await page.addInitScript((at) => {
    if (sessionStorage.getItem('set')) return
    sessionStorage.setItem('set', '1')
    localStorage.setItem('motorblock.place', 'code')
    localStorage.setItem('motorblock.codeRoute', at)
    localStorage.setItem(
      'motorblock.journey.gettingStarted',
      '{"built":[],"done":[],"skipped":true}',
    )
  }, at)
  await page.goto(`/app${query}`)
  if (query.includes('autoconnect')) await expectConnected(page)
  await expect(page.locator('.ed-canvas')).toBeVisible()
}

const panel = (page: Page) => page.getByRole('region', { name: 'Help' })
const play = (page: Page) => page.locator('[data-tour="play"]')
const stop = (page: Page) => page.locator('[data-tour="stop"]')
const belt = (page: Page) => page.locator('[data-tour="palette:factoryBelt"]')
const placed = (page: Page) => page.locator('.ed-world [data-drag="block"]').last()
/** A running block glows and never holds still, so this is a tap on the place it is at. */
async function tapPlaced(page: Page) {
  const b = (await placed(page).boundingBox())!
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 3)
}
const popup = (page: Page) => page.getByRole('dialog', { name: 'Belt' })
const world = (page: Page) =>
  page.locator('.ed-world').evaluate((el) => (el as HTMLElement).style.transform)

/** Nothing lies on it: its middle and its four corners all take the touch. */
const uncovered = (el: Locator) =>
  el.evaluate((node) => {
    const r = node.getBoundingClientRect()
    const at = [0.2, 0.5, 0.8]
    return at.every((fx) =>
      at.every((fy) =>
        node.contains(document.elementFromPoint(r.x + r.width * fx, r.y + r.height * fy)),
      ),
    )
  })

for (const [name, use] of Object.entries(SIZES))
  test.describe(name, () => {
    test.use(use)
    const fixed = (page: Page) =>
      name === 'iPad'
        ? [page.getByRole('button', { name: 'Back to the path' }), stop(page), play(page)]
        : [stop(page), play(page)]
    /** How far into the canvas the first block stands. */
    const inCanvas = async (page: Page) =>
      Math.round(
        (await page.locator('.ed-world [data-drag]').first().boundingBox())!.x -
          (await page.locator('.ed-canvas').boundingBox())!.x,
      )
    const boxes = (page: Page) => Promise.all(fixed(page).map((x) => x.boundingBox()))

    test('closing help gives its room to the blocks and leaves them as they are', async ({
      page,
    }) => {
      // One block of two: the goal is never met, so no party comes in between. The wheels are held
      // still, so the program runs until Stop.
      await openActivity(page, undefined, FIRST_DRIVE)
      await page.evaluate(() => {
        const sim = (globalThis as unknown as { simHub: { stall(p: number, on: boolean): void } })
          .simHub
        sim.stall(0, true)
        sim.stall(1, true)
      })
      await panel(page).getByRole('button', { name: 'Next' }).click()
      await page.locator('[data-tour="palette:start"]').click()
      await page.locator('[data-tour="palette:starterForward"]').click()
      const heading = panel(page).getByRole('heading')
      await expect(heading).toHaveText('Press Play.')
      // The child's own zoom and place.
      await page.getByRole('button', { name: 'Zoom out' }).click()
      const canvas = page.locator('.ed-canvas')
      const c = (await canvas.boundingBox())!
      await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2)
      await page.mouse.down()
      await page.mouse.move(c.x + c.width / 2 + 30, c.y + c.height / 2 + 20, { steps: 4 })
      await page.mouse.up()
      const view = await world(page)
      const at = await boxes(page)
      // The blocks just placed have finished popping in.
      await page
        .locator('.ed-world')
        .evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((x) => x.finished)))
      const into = await inCanvas(page)

      await play(page).click()
      await expect(stop(page)).toBeEnabled()
      const tip = 'Now add the curve-right block after it.'
      await expect(heading).toHaveText(tip)
      await panel(page).getByRole('button', { name: 'Close help' }).click()
      await expect(panel(page)).toBeHidden()
      await expect(page.locator('.jr-spot')).toHaveCount(0)
      expect(await world(page)).toBe(view)
      expect(await boxes(page)).toEqual(at)
      const wide = (await canvas.boundingBox())!
      expect(wide.width).toBeGreaterThan(c.width + 300)
      // It still runs: nothing was set up anew.
      await expect(stop(page)).toBeEnabled()
      expect(await uncovered(stop(page))).toBe(true)
      await stop(page).click()
      await expect(stop(page)).toBeDisabled()
      await expect.poll(() => inCanvas(page)).toBe(into)

      await page.getByRole('button', { name: 'Show help' }).click()
      await expect(panel(page).getByRole('heading')).toHaveText(tip)
      expect(await world(page)).toBe(view)
      expect(await boxes(page)).toEqual(at)
      expect((await canvas.boundingBox())!.width).toBe(c.width)
      await expect(page.getByRole('button', { name: 'Show help' })).toBeHidden()
    })

    test('the model in the help moves while its motor turns', async ({ page }) => {
      await openActivity(page)
      await belt(page).click()
      const model = page.locator('.jr-panel-model')
      await expect(model).toHaveAttribute('data-moving', '')
      await play(page).click()
      await expect(model).toHaveAttribute('data-moving', 'B')
      await stop(page).click()
      await expect(model).toHaveAttribute('data-moving', '')
    })

    test('Stop stops with a pop-up open, and nothing covers it', async ({ page }) => {
      await openActivity(page)
      await belt(page).click()
      await play(page).click()
      await expect(stop(page)).toBeEnabled()
      await expect(stop(page)).toHaveCSS('opacity', '1')
      expect(await uncovered(stop(page))).toBe(true)
      await tapPlaced(page)
      await expect(popup(page)).toBeVisible()
      expect(await uncovered(stop(page))).toBe(true)
      expect(await uncovered(play(page))).toBe(true)
      await stop(page).click()
      await expect(stop(page)).toBeDisabled()
      await expect(page.locator('.jr-panel-model')).toHaveAttribute('data-moving', '')
    })

    test('Play without a hub says so above everything, with help open or closed', async ({
      page,
    }) => {
      await openActivity(page, '?sim=1')
      await belt(page).click()
      await tapPlaced(page)
      await expect(popup(page)).toBeVisible()
      await play(page).click()
      const message = page.getByRole('alert')
      await expect(message).toContainText('Connect the hub to run your code.')
      expect(await uncovered(message.getByRole('button', { name: 'Connect' }))).toBe(true)
      await expect(panel(page)).toContainText('Wake up your hub first.')
      expect(await uncovered(stop(page))).toBe(true)
      const note = (await message.boundingBox())!
      const first = (await page.locator('.ed-world .blk-trigger').boundingBox())!
      expect(note.y).toBeGreaterThan(first.y + first.height)
      await message.getByRole('button', { name: 'Close' }).click()
      await expect(message).toBeHidden()
      await expect(panel(page)).not.toContainText('Wake up your hub')
      await page.keyboard.press('Escape')

      await panel(page).getByRole('button', { name: 'Close help' }).click()
      await play(page).click()
      await expect(message).toBeVisible()
      await message.getByRole('button', { name: 'Connect' }).click()
      await expect(page.getByRole('button', { name: /simulated hub/i })).toBeVisible()
    })

    test('the party waits until the pop-up is closed', async ({ page }) => {
      await openActivity(page)
      await belt(page).click()
      await play(page).click()
      await tapPlaced(page)
      await expect(popup(page)).toBeVisible()
      // The stage is done, whatever is open.
      await expect
        .poll(() => page.evaluate(() => localStorage.getItem('motorblock.journey.factory')), {
          timeout: 15_000,
        })
        .toContain('belt')
      const win = page.getByRole('dialog', { name: 'You did it!' })
      await page.waitForTimeout(600)
      await expect(win).toBeHidden()
      await expect(popup(page)).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(win).toBeVisible()
      const back = (await win.boundingBox())!
      expect(back.width).toBe(use.viewport.width)
      expect(back.height).toBeGreaterThan(use.viewport.height - 60)
    })

    test('a block dropped on the help panel stays in sight', async ({ page }) => {
      await openActivity(page)
      const b = (await page.locator('.ed-world .strip [data-drag]').first().boundingBox())!
      const p = (await panel(page).boundingBox())!
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
      await page.mouse.down()
      await page.mouse.move(p.x + 60, p.y + 150, { steps: 6 })
      await page.mouse.up()
      const c = (await page.locator('.ed-canvas').boundingBox())!
      const after = (await page.locator('.ed-world .strip [data-drag]').first().boundingBox())!
      expect(after.x + after.width).toBeGreaterThan(c.x + 30)
    })
  })
