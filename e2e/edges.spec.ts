// Small things that went wrong at the edges: reloads, Back, blocked storage, files.
import { expect, type Page } from '@playwright/test'
import { openFree } from './nav'
import { test } from './test'

async function begin(page: Page, stored: Record<string, string>) {
  await page.addInitScript((stored) => {
    if (sessionStorage.getItem('set')) return
    sessionStorage.setItem('set', '1')
    for (const [k, v] of Object.entries(stored)) localStorage.setItem(k, v)
  }, stored)
  await page.goto('/app')
}
const START = { 'motorblock.start': 'done', 'motorblock.place': 'home' }
async function freePlay(page: Page, more: Record<string, string> = {}) {
  await begin(page, { ...START, ...more })
  await openFree(page)
  await expect(page.locator('[data-tour="play"]')).toBeVisible()
}
const blocks = (page: Page) => page.locator('.ed-world [data-type]')

test('free play opens when the browser blocks storage', async ({ page }) => {
  await page.addInitScript(() => {
    const blocked = () => {
      throw new DOMException('blocked', 'SecurityError')
    }
    Storage.prototype.getItem = blocked
    Storage.prototype.setItem = blocked
  })
  await page.goto('/app')
  await page.getByRole('button', { name: 'Not now' }).click()
  await openFree(page)
  await expect(page.locator('[data-tour="play"]')).toBeVisible()
  await expect(blocks(page)).not.toHaveCount(0)
})

const catProgram = {
  version: 1,
  name: 'Kitty',
  strips: [
    {
      id: 's1',
      x: 60,
      y: 60,
      blocks: [
        { id: 'b1', type: 'start', params: {} },
        { id: 'b2', type: 'catLookLeft', params: {} },
      ],
    },
  ],
}
const importCat = (page: Page) =>
  page.getByTestId('import-file').setInputFiles({
    name: 'kitty.robot-bricks.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(catProgram)),
  })

test('a file with blocks of a testing model waits for a grown-up', async ({ page }) => {
  await freePlay(page, { 'motorblock.testingOk.cat': '' })
  await importCat(page)
  await expect(page.getByText(/This program has Cat blocks/)).toBeVisible()
  await expect(page.locator('.prog-btn')).not.toContainText('Kitty')
  await expect(page.locator('.ed-world [data-type="catLookLeft"]')).toHaveCount(0)
})

test('the same file opens once a grown-up opened the model for good', async ({ page }) => {
  await freePlay(page, { 'motorblock.testingOk.cat': 'yes' })
  await importCat(page)
  await expect(page.locator('.prog-btn')).toContainText('Kitty')
  await expect(page.locator('.ed-world [data-type="catLookLeft"]')).toHaveCount(1)

  // Saved here, and the permission is gone: it stays closed, and another program opens.
  await page.evaluate(() => localStorage.removeItem('motorblock.testingOk.cat'))
  await page.reload()
  await expect(page.locator('[data-tour="play"]')).toBeVisible()
  await expect(page.locator('.prog-btn')).not.toContainText('Kitty')
  await page.locator('.prog-btn').click()
  await page.getByText('Kitty').click()
  await expect(page.getByText(/This program has Cat blocks/)).toBeVisible()
  await expect(page.locator('.prog-btn')).not.toContainText('Kitty')
})

test('a change is kept by a reload right after it', async ({ page }) => {
  await freePlay(page)
  const before = await blocks(page).count()
  await blocks(page).last().focus()
  await page.keyboard.press('Delete')
  await expect(blocks(page)).toHaveCount(before - 1)
  await page.waitForTimeout(50) // faster than a finger
  await page.reload()
  await expect(page.locator('[data-tour="play"]')).toBeVisible()
  await expect(blocks(page)).toHaveCount(before - 1)
})

test('a question does not come back after leaving the app and returning', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('motorblock.place', 'home'))
  await page.goto('/')
  await page.locator('#start a[href="/app"], #start button').first().click()
  await openFree(page)
  await page.locator('.prog-btn').click()
  await page
    .getByRole('button', { name: /^Delete/ })
    .first()
    .click()
  await expect(page.getByRole('dialog').last()).toContainText(/Delete/)
  await page.goBack()
  await expect(page.locator('#start')).toBeVisible()
  await page.goForward()
  await expect(page.locator('[data-tour="play"]')).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('a sound tapped again stays marked until it ends', async ({ page }) => {
  await begin(page, { ...START, 'motorblock.place': 'sounds' })
  // Long enough to tap twice.
  const card = page.getByRole('button', { name: /disco|party|music|robot/i }).first()
  await card.click()
  const marked = page.locator('.is-active')
  await expect(marked).toHaveCount(1)
  await card.click()
  await page.waitForTimeout(120)
  await expect(marked).toHaveCount(1)
  await expect(marked).toHaveCount(0, { timeout: 15000 })
})
