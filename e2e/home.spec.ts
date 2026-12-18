// Home: the yellow card for a new child, one in the middle of a model, and one who finished it.
import { expect, type Page } from '@playwright/test'
import { expectConnected, leaveCode } from './nav'
import { test } from './test'

type Saved = Record<string, { built: string[]; done: string[]; skipped?: boolean }>

async function openHome(page: Page, saved: Saved = {}, query = '') {
  await page.addInitScript((saved) => {
    if (sessionStorage.getItem('set')) return
    sessionStorage.setItem('set', '1')
    localStorage.setItem('motorblock.place', 'home')
    for (const [id, p] of Object.entries(saved))
      localStorage.setItem(`motorblock.journey.${id}`, JSON.stringify(p))
  }, saved)
  await page.goto(`/app${query}`)
}
const SKIPPED = { built: [], done: [], skipped: true }
const card = (page: Page) => page.locator('.home-current')

test('nothing done yet: Factory, starting with First steps', async ({ page }) => {
  await openHome(page)
  await expect(card(page)).toContainText('Factory')
  await expect(card(page)).toContainText('Start here: Off we go')
  await expect(card(page)).not.toContainText('Testing')
  await expect(card(page).getByRole('img', { name: '0 of 6 done' })).toBeAttached()
  await expect(page.locator('.home-model')).toHaveText([
    'CatTesting',
    'GuitarTesting',
    'RoverTesting',
    'RobotTesting',
  ])
  // No hub: a way to connect, and no battery.
  await expect(page.getByRole('button', { name: 'Connect', exact: true })).toBeVisible()
  await expect(page.getByRole('img', { name: /^Battery/ })).toHaveCount(0)
  await card(page).click()
  await expect(page.getByRole('heading', { name: 'First steps', exact: true })).toBeVisible()
  await expect(page.getByText('Then build your factory')).toBeVisible()
})

test('in the middle of a model: it goes on there, and shows the battery', async ({ page }) => {
  await openHome(
    page,
    { gettingStarted: SKIPPED, cat: { built: ['bottle'], done: ['bottle'] } },
    '?sim=autoconnect',
  )
  await expectConnected(page)
  await expect(page.getByRole('img', { name: /^Battery \d+%$/ })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Connect', exact: true })).toHaveCount(0)
  await expect(card(page)).toContainText('CatTesting')
  await expect(card(page)).toContainText('Next: Cuddles and naps')
  await expect(card(page).getByRole('img', { name: '1 of 10 done' })).toBeAttached()
  await expect(page.locator('.home-model')).toHaveText([
    'Factory',
    'GuitarTesting',
    'RoverTesting',
    'RobotTesting',
  ])

  // Starting another model makes that one the model in progress.
  await page.locator('[data-model="guitar"]').click()
  await page.locator('[data-milestone="neck"]').click()
  await page.getByRole('button', { name: 'Back', exact: true }).first().click()
  await leaveCode(page)
  await expect(card(page)).toContainText('Guitar')
})

test('a finished model: says so, with free play next', async ({ page }) => {
  const done = ['belt', 'arm', 'robot', 'mix', 'hand', 'claw']
  await openHome(page, { gettingStarted: SKIPPED, factory: { built: done, done } })
  await expect(card(page)).toContainText('All done!')
  await expect(card(page).getByRole('img', { name: '6 of 6 done' })).toBeAttached()
  await card(page).click()
  await expect(page.locator('[data-milestone="free"]')).toHaveAttribute('data-state', 'open')
})
