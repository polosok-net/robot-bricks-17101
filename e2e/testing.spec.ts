// A model that is still being tested: its label, and the grown-up who has to open it, whichever
// way leads there. Factory is ready and never asks.
import { expect, type Page } from '@playwright/test'
import { expectConnected, tagsOnPictures } from './nav'
import { CODE_IS_PUBLIC, COFFEE_URL } from '../src/site'
import { test } from './test'

// No model was opened for good here.
test.use({ storageState: { cookies: [], origins: [] } })

const TESTING = ['cat', 'guitar', 'rover', 'robot'] as const
const NAMES = { cat: 'Cat', guitar: 'Guitar', rover: 'Rover', robot: 'Robot' }
type Model = (typeof TESTING)[number]
const SKIPPED = '{"built":[],"done":[],"skipped":true}'
const SIZES = {
  '1180 x 820': { viewport: { width: 1180, height: 820 }, hasTouch: true },
  '844 x 390': { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true },
}

/** What is stored when the app starts the first time in a tab. */
async function begin(page: Page, stored: Record<string, string>, address = '/app') {
  await page.addInitScript((stored) => {
    if (sessionStorage.getItem('set')) return
    sessionStorage.setItem('set', '1')
    for (const [k, v] of Object.entries({ 'motorblock.start': 'done', ...stored }))
      localStorage.setItem(k, v)
  }, stored)
  await page.goto(address)
}
const at = (route: object) => ({
  'motorblock.place': 'code',
  'motorblock.codeRoute': JSON.stringify(route),
})
const HOME = { 'motorblock.place': 'home', 'motorblock.journey.gettingStarted': SKIPPED }

const check = (page: Page, model: Model = 'cat') =>
  page.getByRole('dialog', { name: `${NAMES[model]} is still being tested` })
const card = (page: Page, model: string) => page.locator(`button[data-model="${model}"]`)
/** Anything that belongs to a model's own screens. */
const inside = (page: Page) =>
  page.locator('.jr-path-screen, .jr-build, .code-screen, .jr-ready, [data-milestone]')
const path = (page: Page, model: Model = 'cat') =>
  page.getByRole('heading', { name: NAMES[model], exact: true, level: 1 })

async function expectAsked(page: Page, model: Model = 'cat') {
  await expect(check(page, model)).toBeVisible()
  await expect(inside(page)).toHaveCount(0)
}
async function sum(page: Page) {
  const text = (await page.locator('.gc-grown label[for]').textContent())!
  const [a, b] = text.match(/\d+/g)!.map(Number) as [number, number]
  return a * b
}
async function pass(page: Page, remember = false) {
  if (remember) await page.getByRole('checkbox').check()
  await page.getByRole('textbox', { name: /^To go on/ }).fill(String(await sum(page)))
  await page.getByRole('button', { name: /^Open / }).click()
  await expect(page.locator('.gc')).toHaveCount(0)
}
const goBack = (page: Page) => page.getByRole('button', { name: 'Go back' }).click()
const onHome = (page: Page) =>
  expect(page.getByRole('heading', { name: 'What will you build?' })).toBeVisible()

for (const [name, use] of Object.entries(SIZES))
  test.describe(`at ${name}`, () => {
    test.use(use)
    const min = name === '844 x 390' ? 48 : 56

    test('Home marks the models that are being tested, off their pictures', async ({ page }) => {
      await begin(page, HOME)
      for (const m of TESTING) await expect(card(page, m)).toContainText('Testing')
      await expect(card(page, 'factory')).not.toContainText('Testing')
      const note = page.getByText('Models marked Testing may have bugs.')
      await expect(note).toBeVisible({ visible: min === 56 })
      expect(await tagsOnPictures(page)).toEqual([])
      const out = await page.evaluate(() =>
        [...document.querySelectorAll('.home-cards button, .rb-header > *')]
          .filter(
            (e) =>
              e.scrollWidth > e.clientWidth + 1 ||
              (e.matches('button') && e.scrollHeight > e.clientHeight + 1),
          )
          .map((e) => e.textContent),
      )
      expect(out).toEqual([])
    })

    for (const model of TESTING)
      test(`the check for ${model} fits, above the trademark line`, async ({ page }) => {
        await begin(page, HOME)
        await card(page, model).click()
        await expectAsked(page, model)
        await page.evaluate(() => document.fonts.ready)
        await page.getByRole('textbox').fill('1')
        await page.keyboard.press('Enter')
        await expect(page.getByText('Not quite. Here is a new one to try.')).toBeVisible()
        // It grows a little as it opens.
        await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)))
        const bad = await page.evaluate((min) => {
          const foot = document.querySelector('footer')!.getBoundingClientRect().top
          const box = document.querySelector('.gc .rb-dialog')!.getBoundingClientRect()
          const out: string[] = []
          if (box.top < 0 || box.bottom > foot) out.push('the dialog')
          const back = document.querySelector('.gc')!
          if (back.scrollHeight > back.clientHeight) out.push('it scrolls')
          for (const e of document.querySelectorAll(
            '.gc button, .gc-grown label, .gc-grown p, .gc h2',
          )) {
            const r = e.getBoundingClientRect()
            if (r.left < box.left || r.right > box.right || r.bottom > box.bottom)
              out.push(`outside: ${e.textContent}`)
            if (e.matches('button, .gc-remember') && r.height < min)
              out.push(`small: ${e.textContent}`)
          }
          return out
        }, min)
        expect(bad).toEqual([])
        expect(await tagsOnPictures(page)).toEqual([])
        await expect(page.getByText(/^LEGO® is a trademark/).last()).toBeInViewport({ ratio: 1 })
      })

    test('For grown-ups says which models are ready', async ({ page }) => {
      await begin(page, { 'motorblock.place': 'grownups' })
      const rows = page.locator('.grownups-ready li')
      await rows.last().scrollIntoViewIfNeeded()
      await expect(rows).toHaveText(['FactoryReady', 'Cat, Guitar, Rover and RobotTesting'])
      if (!CODE_IS_PUBLIC) await expect(page.getByText(/github|like robot bricks/i)).toHaveCount(0)
      if (!COFFEE_URL) await expect(page.getByText(/coffee/i)).toHaveCount(0)
    })
  })

test('a card on Home: asks, takes the focus, keeps it, and gives it back', async ({ page }) => {
  await begin(page, HOME)
  await card(page, 'cat').focus()
  await page.keyboard.press('Enter')
  await expectAsked(page)
  const back = page.getByRole('button', { name: 'Go back' })
  await expect(back).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(page.getByRole('checkbox')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(back).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(check(page)).toHaveCount(0)
  await onHome(page)
  await expect(card(page, 'cat')).toBeFocused()
  // And the same with the big button.
  await page.keyboard.press('Enter')
  await goBack(page)
  await expect(card(page, 'cat')).toBeFocused()
  expect(await page.evaluate(() => localStorage.getItem('motorblock.place'))).toBe('home')
})

test('a check closed at once gives the focus back too', async ({ page }) => {
  await begin(page, HOME)
  await card(page, 'cat').waitFor()
  const lost = await page.evaluate(async () => {
    const turn = (ms = 0) => new Promise((r) => setTimeout(r, ms))
    const until = async (open: boolean) => {
      while (!!document.querySelector('.gc') !== open) await turn()
    }
    let lost = 0
    for (let i = 0; i < 30; i++) {
      const cat = document.querySelector<HTMLElement>('button[data-model="cat"]')!
      cat.focus()
      cat.click()
      await until(true)
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }))
      await until(false)
      await turn(50)
      if ((document.activeElement as HTMLElement).dataset.model !== 'cat') lost++
    }
    return lost
  })
  expect(lost).toBe(0)
})

test('wrong answers never open it, and every one brings a new sum', async ({ page }) => {
  await begin(page, HOME)
  await card(page, 'cat').click()
  for (let i = 0; i < 6; i++) {
    const right = await sum(page)
    await page.getByRole('textbox').fill(String(right + 1))
    await page.keyboard.press('Enter')
    await expect(page.getByRole('status').filter({ hasText: 'Not quite' })).toBeVisible()
    await expect.poll(() => sum(page)).not.toBe(right)
    await expectAsked(page)
    await expect(page.getByRole('textbox')).toBeFocused()
  }
  await pass(page)
  await expect(path(page)).toBeVisible()
})

test('every testing model asks, also one after the other; Factory never does', async ({ page }) => {
  await begin(page, HOME)
  for (const m of TESTING) {
    await card(page, m).click()
    await expectAsked(page, m)
    await pass(page)
    await expect(path(page, m)).toBeVisible()
    await page.getByRole('button', { name: 'Back to the models' }).click()
  }
  // Nothing was remembered.
  await card(page, 'cat').click()
  await expectAsked(page)
  await goBack(page)
  await card(page, 'factory').click()
  await expect(page.locator('[data-milestone="belt"]')).toBeVisible()
})

test('the yellow card asks too', async ({ page }) => {
  await begin(page, { ...HOME, 'motorblock.journey.cat': '{"built":["bottle"],"done":["bottle"]}' })
  await expect(page.locator('.home-current')).toContainText('CatTesting')
  await page.locator('.home-current').click()
  await expectAsked(page)
  await pass(page)
  await expect(page.locator('[data-milestone="bottle"]')).toHaveAttribute('data-state', 'done')
})

for (const [what, route] of [
  ['path', { at: 'path', model: 'cat' }],
  ['build card', { at: 'build', model: 'cat', milestone: 'bottle', home: 'cat' }],
  ['activity', { at: 'activity', model: 'cat', milestone: 'bottle', home: 'cat' }],
  ['First steps', { at: 'activity', model: 'gettingStarted', milestone: 'drive', home: 'cat' }],
] as const)
  test(`the app opened again on the cat’s ${what} asks first`, async ({ page, context }) => {
    await begin(page, at(route))
    await expectAsked(page)
    // Nothing was loaded or saved for it either.
    expect(await page.evaluate(() => indexedDB.databases())).toEqual([])
    await pass(page)
    await expect(inside(page).first()).toBeVisible()

    // A plain reload goes on there.
    await page.reload()
    await expect(inside(page).first()).toBeVisible()
    await expect(check(page)).toHaveCount(0)
    // The address typed again, or another tab, is coming from outside.
    await page.goto('/app')
    await expectAsked(page)
    const tab = await context.newPage()
    await tab.goto('/app')
    await expectAsked(tab)
    await goBack(tab)
    await onHome(tab)
    await tab.reload()
    await onHome(tab)
    await expect(check(tab)).toHaveCount(0)
  })

test('reloading the question does not answer it', async ({ page }) => {
  await begin(page, at({ at: 'path', model: 'rover' }))
  await expectAsked(page, 'rover')
  await page.reload()
  await expectAsked(page, 'rover')
})

test('Back and Forward ask again', async ({ page }) => {
  await begin(page, HOME, '/')
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  await card(page, 'cat').click()
  await pass(page)
  await expect(path(page)).toBeVisible()
  // To the start page, which is the same page load, and forward again.
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'How it works' })).toBeVisible()
  await page.goForward()
  await expectAsked(page)
  await pass(page)
  // The Start button leads to the same place.
  await page.goBack()
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  await expectAsked(page)
  await pass(page)
  // Another address, and back: a new page load.
  await page.goto('/robots.txt')
  await page.goBack()
  await expectAsked(page)
})

test('Connect, and For grown-ups behind it, lead back without asking; the start page does not', async ({
  page,
}) => {
  await begin(page, at({ at: 'activity', model: 'cat', milestone: 'cuddle', home: 'cat' }))
  await pass(page)
  await page.getByRole('button', { name: 'Connect', exact: true }).first().click()
  const notNow = page.getByRole('button', { name: 'Not now' })
  await page.getByRole('button', { name: 'For grown-ups' }).click()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await notNow.click()
  await expect(inside(page).first()).toBeVisible()
  await expect(check(page)).toHaveCount(0)

  await page.getByRole('button', { name: 'Connect', exact: true }).first().click()
  await page.getByRole('button', { name: 'For grown-ups' }).click()
  await page.getByRole('button', { name: 'See the start page' }).click()
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  await notNow.click()
  await expectAsked(page)
})

test('First steps on the way to the cat: asked before them, not when they are won', async ({
  page,
}) => {
  test.setTimeout(60_000)
  await begin(
    page,
    {
      'motorblock.place': 'home',
      'motorblock.journey.gettingStarted': '{"built":["drive"],"done":["drive","sensor"]}',
    },
    '/?sim=autoconnect',
  )
  await expectConnected(page)
  await card(page, 'cat').click()
  await expectAsked(page)
  await pass(page)
  await expect(page.getByRole('heading', { name: 'First steps', exact: true })).toBeVisible()
  await page.locator('[data-milestone="strips"]').click()
  for (const [cat, type] of [
    ['trigger', 'start'],
    ['model', 'starterPropeller'],
    ['model', 'starterForward'],
  ]) {
    await page.locator(`[data-tour="category:${cat}"]`).click()
    await page.locator(`[data-tour="palette:${type}"]`).click()
  }
  await page.locator('[data-tour="play"]').click()
  const win = page.getByRole('dialog', { name: 'You did it!' })
  await expect(win).toBeVisible({ timeout: 35_000 })
  await win.locator('.jr-win-next').click()
  // The cat's own first build card.
  await expect(page.getByRole('button', { name: 'I built it' })).toBeVisible()
  await expect(page.locator('[data-step="open"]')).toContainText('Frankie the Cat')
  await expect(page.locator('.gc')).toHaveCount(0)
})

test('"Don’t ask again" is kept for that model only, also in another tab', async ({
  page,
  context,
}) => {
  await begin(page, HOME)
  await card(page, 'cat').click()
  await expect(page.getByRole('checkbox', { name: /again for Cat/ })).not.toBeChecked()
  await pass(page, true)
  await page.getByRole('button', { name: 'Back to the models' }).click()
  await card(page, 'cat').click()
  await expect(path(page)).toBeVisible()
  const tab = await context.newPage()
  await tab.goto('/app')
  await expect(path(tab)).toBeVisible()
  await tab.getByRole('button', { name: 'Back to the models' }).click()
  await card(tab, 'guitar').click()
  await expectAsked(tab, 'guitar')
})

test('neither answer touches progress, programs or recordings', async ({ page }) => {
  await begin(page, {
    ...HOME,
    'motorblock.journey.cat': '{"built":["bottle"],"done":["bottle"]}',
    'motorblock.lastModel': 'cat',
  })
  // A program of the child's own.
  await page.getByRole('button', { name: 'Make my own program' }).click()
  await expect(page.locator('.ed-world [data-type]').first()).toBeVisible()
  await page.getByRole('button', { name: 'Back to the models' }).click()
  const snapshot = () =>
    page.evaluate(async () => {
      const rows: unknown[] = []
      for (const { name } of await indexedDB.databases()) {
        const db = await new Promise<IDBDatabase>((ok, no) => {
          const r = indexedDB.open(name!)
          r.onsuccess = () => ok(r.result)
          r.onerror = () => no(r.error)
        })
        for (const store of db.objectStoreNames)
          rows.push([
            name,
            store,
            await new Promise((ok) => {
              const r = db.transaction(store).objectStore(store).getAll()
              r.onsuccess = () => ok(r.result)
            }),
          ])
        db.close()
      }
      const stored = Object.entries(localStorage).filter(([k]) => !/\.(place|codeRoute)$/.test(k))
      return { stored: Object.fromEntries(stored), rows }
    })
  const before = await snapshot()
  expect(JSON.stringify(before.rows)).toContain('"program"')
  await card(page, 'cat').click()
  await goBack(page)
  expect(await snapshot()).toEqual(before)
  await card(page, 'cat').click()
  await pass(page)
  await expect(path(page)).toBeVisible()
  expect(await snapshot()).toEqual(before)
})

test('with storage blocked it still asks and still opens', async ({ page }) => {
  await page.addInitScript(() => {
    for (const name of ['localStorage', 'sessionStorage'])
      Object.defineProperty(window, name, {
        get() {
          throw new DOMException('blocked', 'SecurityError')
        },
      })
  })
  await page.goto('/app')
  await page.getByRole('button', { name: 'Not now' }).click()
  await card(page, 'cat').click()
  await expectAsked(page)
  await pass(page)
  await expect(page.getByRole('heading', { name: 'First steps', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Back to the models' }).click()
  await card(page, 'cat').click()
  await expectAsked(page)
  await pass(page, true)
  await page.getByRole('button', { name: 'Back to the models' }).click()
  await card(page, 'cat').click()
  await expect(page.getByRole('heading', { name: 'First steps', exact: true })).toBeVisible()
})
