// Undo, the settings of a block, moving blocks without dragging, the lost hub and free play's
// menu, on an iPad and on a phone held sideways.
import { expect, type Locator, type Page } from '@playwright/test'
import { expectConnected, leaveCode, openConnected, openFree } from './nav'
import { test } from './test'

const SIZES = {
  iPad: { viewport: { width: 1180, height: 820 }, hasTouch: true },
  phone: { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true },
}
/** Port A, as the hub counts them. */
const A = 0
const B = 1

const play = (page: Page) => page.locator('[data-tour="play"]')
const stop = (page: Page) => page.locator('[data-tour="stop"]')
const undo = (page: Page) => page.getByRole('button', { name: 'Undo', exact: true })
const pop = (page: Page) => page.locator('.pop')
const block = (page: Page, type: string) => page.locator(`.ed-world [data-type="${type}"]`)
const badge = (page: Page, type: string) => block(page, type).locator('.blk-badge')
/** The blocks on the canvas in reading order, loops in brackets. */
const blocks = (page: Page) =>
  page.locator('.ed-world .strip').evaluateAll((strips) =>
    strips
      .map((s) =>
        [...s.querySelectorAll<HTMLElement>('[data-block-id]')]
          .map((b) => ({ type: b.dataset.type!, at: b.dataset.tour!.split(':').slice(2) }))
          .map((b) => (b.at.length > 1 ? `(${b.type})` : b.type))
          .join(' '),
      )
      .join(' | '),
  )
const add = async (page: Page, category: string, type: string) => {
  await page.locator(`[data-tour="category:${category}"]`).click()
  await page.locator(`[data-tour="palette:${type}"]`).click()
}
const speedOf = (page: Page, port: number) =>
  page.evaluate(
    (p) =>
      (globalThis as unknown as { simHub: { motor(n: number): { speed: number } } }).simHub.motor(p)
        .speed,
    port,
  )
const dropHub = (page: Page) =>
  page.evaluate(() => (globalThis as unknown as { simHub: { onDrop(): void } }).simHub.onDrop())
/** Nothing lies on it: its middle and its corners all take the touch. */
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

async function openBelt(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('motorblock.place', 'code')
    localStorage.setItem(
      'motorblock.codeRoute',
      '{"at":"activity","model":"factory","milestone":"belt","home":"factory"}',
    )
    localStorage.setItem(
      'motorblock.journey.gettingStarted',
      '{"built":[],"done":[],"skipped":true}',
    )
  })
  await page.goto('/?sim=autoconnect')
  await expectConnected(page)
  await expect(page.locator('.ed-canvas')).toBeVisible()
}
async function openFreePlay(page: Page) {
  await openConnected(page)
  await openFree(page)
  await expect(play(page)).toBeVisible()
}

for (const [name, use] of Object.entries(SIZES))
  test.describe(name, () => {
    test.use(use)

    test('Undo takes back one step at a time, a whole slider drag too, and the result is saved', async ({
      page,
    }) => {
      await openBelt(page)
      await expect(undo(page)).toBeDisabled()
      await page.locator('[data-tour="palette:factoryBelt"]').click()
      await page.locator('[data-tour="palette:factoryBelt"]').click()
      const belts = block(page, 'factoryBelt')
      await expect(belts).toHaveCount(2)

      await belts.last().click()
      const slider = pop(page).getByRole('slider', { name: 'Speed' })
      const s = (await slider.boundingBox())!
      const y = s.y + s.height / 2
      await page.mouse.move(s.x + s.width / 2, y)
      await page.mouse.down()
      await page.mouse.move(s.x + s.width - 4, y, { steps: 12 })
      await page.mouse.up()
      await expect(slider).toHaveValue('100')
      await pop(page).getByRole('button', { name: 'More' }).click()
      await expect(belts.last().locator('.blk-badge')).toHaveText('100')
      await pop(page).getByRole('button', { name: 'Done' }).click()
      await belts.last().focus()
      await page.keyboard.press('Delete')
      await expect(belts).toHaveCount(1)

      await undo(page).click() // the deleted block is back, with its settings
      await expect(belts).toHaveCount(2)
      await expect(belts.last().locator('.blk-badge')).toHaveText('100')
      await undo(page).click() // the tap on More
      await expect(belts.last().locator('.blk-badge')).toHaveText('100')
      await undo(page).click() // the drag, in one step
      await expect(belts.last().locator('.blk-badge')).toHaveText('50')
      await undo(page).click()
      await expect(belts).toHaveCount(1)
      await page.waitForTimeout(700) // autosave
      await page.reload()
      await expect(belts).toHaveCount(1)
      await expect(undo(page)).toBeDisabled() // the steps ended with the activity
    })

    test('the steps to undo end with the activity, and with the program', async ({ page }) => {
      await openBelt(page)
      await page.locator('[data-tour="palette:factoryBelt"]').click()
      await expect(undo(page)).toBeEnabled()
      await page.getByRole('button', { name: 'Back to the path' }).click()
      await page.locator('[data-milestone="belt"]').click()
      const built = page.getByRole('button', { name: 'I built it' })
      await expect(built.or(page.locator('.ed-canvas'))).toBeVisible()
      if (await built.isVisible()) await built.click()
      await expect(block(page, 'factoryBelt')).toHaveCount(1)
      await expect(undo(page)).toBeDisabled()

      await page.getByRole('button', { name: 'Back to the path' }).click()
      await leaveCode(page)
      await openFree(page)
      await add(page, 'light', 'led')
      await expect.poll(() => blocks(page)).toBe('start led')
      await page.locator('.prog-btn').click()
      await page.getByRole('button', { name: 'New program' }).click()
      await expect.poll(() => blocks(page)).toBe('start')
      await expect(undo(page)).toBeDisabled()
      if (await page.locator('.prog-menu').isHidden()) await page.locator('.prog-btn').click()
      await page.locator('.prog-open', { hasText: 'My program 1' }).click()
      await expect.poll(() => blocks(page)).toBe('start led')
      await expect(undo(page)).toBeDisabled()
    })

    test('Undo while the blocks run never leaves a motor on', async ({ page }) => {
      await openBelt(page)
      await page.locator('[data-tour="palette:factoryBelt"]').click()
      await play(page).click()
      await expect.poll(() => speedOf(page, B)).not.toBe(0)
      await undo(page).click()
      await expect(block(page, 'factoryBelt')).toHaveCount(0)
      await expect.poll(() => speedOf(page, B)).toBe(0)

      // A block that leaves its motor on is over at once. Stop stays until the motor is off.
      await page.getByRole('button', { name: 'Back to the path' }).click()
      await leaveCode(page)
      await openFree(page)
      await expect(play(page)).toBeVisible()
      await add(page, 'motor', 'motorRun')
      await add(page, 'control', 'forever')
      await play(page).click()
      await expect.poll(() => speedOf(page, A)).not.toBe(0)
      await undo(page).click()
      await undo(page).click()
      await expect(block(page, 'motorRun')).toHaveCount(0)
      await expect
        .poll(async () => (await speedOf(page, A)) === 0 || (await stop(page).isEnabled()))
        .toBe(true)
      if (await stop(page).isEnabled()) {
        expect(await uncovered(stop(page))).toBe(true)
        // The motor may go off by itself first, and Stop with it: then there is nothing to click.
        await stop(page)
          .click({ timeout: 3000 })
          .catch(async (e) => {
            if (await stop(page).isEnabled()) throw e
          })
      }
      await expect.poll(() => speedOf(page, A)).toBe(0)
    })

    test('a program with a loop, built, changed and run with the keys alone', async ({ page }) => {
      await openFreePlay(page)
      /** Tab, until the focus is there. */
      const tabTo = async (el: Locator) => {
        for (let i = 0; i < 60; i++) {
          if (await el.evaluate((node) => node === document.activeElement)) return
          await page.keyboard.press('Tab')
        }
        throw new Error('Tab never gets there')
      }
      for (const name of [
        'category:motor',
        'palette:motorTime',
        'category:control',
        'palette:repeat',
      ]) {
        await tabTo(page.locator(`[data-tour="${name}"]`))
        await page.keyboard.press('Enter')
      }
      await expect.poll(() => blocks(page)).toBe('start motorTime repeat')

      // Into the loop, out of it at the end, and back in.
      await tabTo(block(page, 'motorTime'))
      await page.keyboard.press('ArrowRight')
      await expect.poll(() => blocks(page)).toBe('start repeat (motorTime)')
      await expect(block(page, 'motorTime')).toBeFocused()
      await page.keyboard.press('ArrowRight')
      await expect.poll(() => blocks(page)).toBe('start repeat motorTime')
      await page.keyboard.press('ArrowLeft')
      await expect.poll(() => blocks(page)).toBe('start repeat (motorTime)')

      // Its settings take the focus, Escape closes them, and the focus is back on the block.
      await page.keyboard.press('Enter')
      await expect(pop(page).getByRole('radio', { name: 'Port A', exact: true })).toBeFocused()
      await page.keyboard.press('Shift+Tab')
      expect(await pop(page).evaluate((el) => el.contains(document.activeElement))).toBe(true)
      await page.keyboard.press('Escape')
      await expect(pop(page)).toBeHidden()
      await expect(block(page, 'motorTime')).toBeFocused()

      await tabTo(play(page))
      await page.keyboard.press('Enter')
      await expect.poll(() => speedOf(page, A)).not.toBe(0)
      await tabTo(stop(page))
      await page.keyboard.press('Enter')
      await expect.poll(() => speedOf(page, A)).toBe(0)
    })

    test('the settings move a block too', async ({ page }) => {
      await openFreePlay(page)
      await add(page, 'light', 'led')
      await add(page, 'control', 'wait')
      await block(page, 'wait').click()
      await pop(page).getByRole('button', { name: 'Move left' }).click()
      await expect.poll(() => blocks(page)).toBe('start wait led')
      await expect(pop(page).getByRole('button', { name: 'Move left' })).toBeDisabled()
      await pop(page).getByRole('button', { name: 'Done' }).click()
      await undo(page).click()
      await expect.poll(() => blocks(page)).toBe('start led wait')
    })

    test('a sound is picked by its picture, or recorded on the spot', async ({ page }) => {
      await openFreePlay(page)
      await add(page, 'sound', 'playSound')
      await block(page, 'playSound').click()
      const card = page.getByRole('dialog', { name: 'Play a sound' })
      await expect(card.locator('.pop-sound')).toHaveCount(16)
      await card.getByRole('radio', { name: 'Bell' }).click()
      await expect(card.getByRole('heading')).toHaveText('Bell')
      await card.getByRole('button', { name: 'New' }).click()
      await page.waitForTimeout(500)
      await card.getByRole('button', { name: 'Stop' }).click()
      await expect(card.getByRole('radio', { name: 'Moon' })).toHaveAttribute(
        'aria-checked',
        'true',
      )
      expect(await uncovered(stop(page))).toBe(true)
      await card.getByRole('button', { name: 'Done' }).click()
      await expect(badge(page, 'playSound').locator('.stamp')).toBeVisible()
      await undo(page).click()
      await expect(block(page, 'playSound')).toHaveAttribute('aria-label', 'Play a sound: Bell')
    })

    test('a lost hub comes back with the blocks as they were, and nothing starts by itself', async ({
      page,
    }) => {
      await openFreePlay(page)
      await add(page, 'motor', 'motorRun')
      await add(page, 'control', 'forever')
      await play(page).click()
      await expect.poll(() => speedOf(page, A)).not.toBe(0)
      await block(page, 'motorRun').focus()
      await page.keyboard.press('Enter')
      await expect(pop(page)).toBeVisible()

      await dropHub(page)
      const card = page.getByRole('dialog', { name: 'Where did the hub go?' })
      await expect(card).toBeVisible()
      const again = card.getByRole('button', { name: 'Connect again' })
      await expect(again).toBeFocused()
      expect(await uncovered(again)).toBe(true)
      expect(await uncovered(stop(page))).toBe(true)
      expect(await uncovered(play(page))).toBe(true)

      // The child can go on without the hub; Play asks for it again.
      await page.keyboard.press('Escape')
      await expect(card).toBeHidden()
      await page.keyboard.press('Escape')
      await expect(pop(page)).toBeHidden()
      await play(page).click()
      await again.click()
      await expectConnected(page)
      await expect(card).toBeHidden()
      expect(await blocks(page)).toBe('start motorRun forever')
      await page.waitForTimeout(500)
      await expect(stop(page)).toBeDisabled()
      expect(await speedOf(page, A)).toBe(0)
      await play(page).click()
      await expect.poll(() => speedOf(page, A)).not.toBe(0)
      await stop(page).click()
    })

    test('free play: the menu leaves Stop free, and a question stops the program first', async ({
      page,
    }) => {
      await openFreePlay(page)
      await add(page, 'motor', 'motorRun')
      await add(page, 'control', 'forever')
      await play(page).click()
      await expect.poll(() => speedOf(page, A)).not.toBe(0)
      await page.locator('.prog-btn').click()
      const menu = page.getByRole('dialog', { name: 'My programs' })
      await expect(menu).toBeVisible()
      await expect(stop(page)).toBeEnabled()
      expect(await uncovered(stop(page))).toBe(true)

      await menu.getByRole('button', { name: /^Rename / }).click()
      await expect.poll(() => speedOf(page, A)).toBe(0)
      await page.getByRole('textbox').fill('Dance')
      await page.keyboard.press('Enter')
      await expect(menu.getByRole('button', { name: 'Rename Dance' })).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(menu).toBeHidden()
    })

    test('free play without a hub: the message covers neither the first blocks nor Stop', async ({
      page,
    }) => {
      await page.goto('/?sim=1')
      await page.getByRole('button', { name: 'Not now' }).click()
      await openFree(page)
      await add(page, 'light', 'led')
      await play(page).click()
      const message = page.getByRole('alert')
      await expect(message).toBeVisible()
      for (const type of ['start', 'led']) expect(await uncovered(block(page, type))).toBe(true)
      expect(await uncovered(stop(page))).toBe(true)
      expect(await uncovered(play(page))).toBe(true)
    })
  })
