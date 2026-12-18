// The start page of a first visit, trying the app without a hub, and the files for search engines.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, type BrowserContextOptions, type Page } from '@playwright/test'
import { tagsOnPictures } from './nav'
import { CODE_IS_PUBLIC, COFFEE_URL } from '../src/site'
import { test } from './test'

const FIRST_VISIT = { cookies: [], origins: [] }
test.use({ storageState: FIRST_VISIT })

const SITE = 'https://robot-bricks.pages.dev'
const TITLE = 'Robot Bricks: unofficial app for LEGO® BOOST 17101'
const HEADING = 'A free, unofficial app for your LEGO® BOOST set 17101'
const DISCLAIMER = 'LEGO® is a trademark of the LEGO Group'
const ABOUT_THE_CODE = /github|open.source|code is open|free and open/i
const ABOUT_COFFEE = /buy me|a coffee|coffee\.com/i

const phone = { hasTouch: true, isMobile: true }
const SIZES: { name: string; options: BrowserContextOptions }[] = [
  { name: '1180 x 820', options: { viewport: { width: 1180, height: 820 }, hasTouch: true } },
  { name: '844 x 390', options: { viewport: { width: 844, height: 390 }, ...phone } },
  { name: '390 x 844', options: { viewport: { width: 390, height: 844 }, ...phone } },
  { name: '1440 x 900', options: { viewport: { width: 1440, height: 900 } } },
]

const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true })
const start = (page: Page) => page.getByRole('button', { name: 'Start', exact: true })
const cover = (page: Page) => page.getByTestId('rotate-cover')
const onStart = async (page: Page) => {
  await expect(heading(page, HEADING)).toBeVisible()
  await expect(page).toHaveTitle(TITLE)
}
/** A browser without Web Bluetooth ends on the page that says which browser to get. */
const onConnect = (page: Page) =>
  expect(page.locator('h1')).toHaveText(/^(Wake up your hub|Open this page in Chrome or Edge)$/)

/** Counts every use of Web Bluetooth. */
const watchBluetooth = (page: Page) =>
  page.addInitScript(() => {
    const used: string[] = []
    Object.assign(window, { used })
    const no = (name: string) => () => {
      used.push(name)
      return Promise.reject(new DOMException('No', 'NotFoundError'))
    }
    Object.defineProperty(navigator, 'bluetooth', {
      value: { requestDevice: no('requestDevice'), getDevices: no('getDevices') },
    })
  })
const bluetoothUsed = (page: Page) =>
  page.evaluate(() => (window as unknown as { used: string[] }).used)

for (const { name, options } of SIZES)
  test.describe(`at ${name}`, () => {
    test.use(options)
    const upright = name === '390 x 844'

    test('the page can be read with JavaScript off', async ({ browser }) => {
      const context = await browser.newContext({
        ...options,
        javaScriptEnabled: false,
        storageState: FIRST_VISIT,
      })
      const page = await context.newPage()
      await page.goto('/')
      await onStart(page)
      for (const text of [
        'How it works',
        'Five models to bring to life',
        'Will it work on my device?',
        'Good to know',
        'Is it made by LEGO?',
        'Can I still get LEGO’s BOOST app?',
      ])
        await expect(heading(page, text)).toBeVisible()
      await expect(page.getByText(/LEGO points BOOST owners to its own Powered Up/)).toBeVisible()
      await expect(page.getByText(/^In LEGO’s building books, these are/)).toBeVisible()
      await expect(page.locator('noscript p')).toBeVisible()
      await expect(page.getByText(DISCLAIMER)).toBeVisible()
      await context.close()
    })

    test('a first visit: the page fits, scrolls, and Start opens the app', async ({
      page,
      baseURL,
    }) => {
      const outside: string[] = []
      page.on('request', (r) => {
        const { origin, protocol } = new URL(r.url())
        if (origin !== baseURL && !/^(data|blob):$/.test(protocol)) outside.push(r.url())
      })
      await page.goto('/')
      await onStart(page)
      await expect(cover(page)).toHaveCount(0)
      for (const b of [start(page), page.getByRole('link', { name: 'Try it without a hub' })]) {
        await expect(b).toBeInViewport({ ratio: 1 })
        expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(upright ? 56 : 48)
      }
      await expect(page.getByText(/^Early version: the Factory model is ready\./)).toBeVisible()
      await expect(page.locator('.st-models li')).toHaveText([
        'FactoryReady',
        'CatTesting',
        'GuitarTesting',
        'RoverTesting',
        'RobotTesting',
      ])
      expect(await tagsOnPictures(page)).toEqual([])
      for (const name of ['Privacy', 'For grown-ups'])
        expect(
          (await page.getByRole('button', { name }).boundingBox())!.height,
        ).toBeGreaterThanOrEqual(48)
      const box = await page.evaluate(() => {
        const e = document.documentElement
        return { wide: e.scrollWidth - innerWidth, tall: e.scrollHeight - innerHeight }
      })
      expect(box.wide).toBeLessThanOrEqual(0)
      expect(box.tall).toBeGreaterThan(0)
      await page.getByText(DISCLAIMER).scrollIntoViewIfNeeded()
      await expect(page.getByText(DISCLAIMER)).toBeInViewport()
      expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0)
      // Its text can be picked out, to copy.
      expect(
        await page.evaluate(() => getComputedStyle(document.querySelector('#start p')!).userSelect),
      ).not.toBe('none')

      await start(page).click()
      if (upright) {
        await expect(cover(page)).toBeVisible()
        await page.setViewportSize({ width: 844, height: 390 })
        await expect(cover(page)).toHaveCount(0)
      }
      await onConnect(page)
      await expect(page).toHaveTitle('Robot Bricks')
      await expect(heading(page, HEADING)).toHaveCount(0)
      expect(outside).toEqual([])
    })

    test('trying it without a hub: a belt program runs, and no Bluetooth is used', async ({
      page,
    }) => {
      await watchBluetooth(page)
      await page.goto('/')
      await page.getByRole('link', { name: 'Try it without a hub' }).click()
      if (upright) {
        await expect(cover(page)).toBeVisible()
        await page.setViewportSize({ width: 844, height: 390 })
      }
      await expect(heading(page, 'Pretend hub')).toBeInViewport({ ratio: 1 })
      await expect(page.getByText(/Nothing goes over Bluetooth/)).toBeInViewport({ ratio: 1 })
      await page.locator('[data-tour="palette:factoryBelt"]').click()
      await page.getByRole('button', { name: 'Play', exact: true }).click()
      await expect(page.locator('.jr-panel-model')).toHaveAttribute('data-moving', 'B')
      await expect(page.locator('.jr-panel-model')).toBeInViewport({ ratio: 1 })
      await expect(page.locator('.jr-panel-model')).toHaveAttribute('data-moving', '', {
        timeout: 15_000,
      })
      // The whole of the block's settings can be reached under the bar.
      await page.locator('.ed-world [data-type="factoryBelt"]').click()
      const last = page.getByRole('dialog', { name: 'Belt' }).getByRole('button').last()
      await last.scrollIntoViewIfNeeded()
      await expect(last).toBeInViewport({ ratio: 1 })
      await page.keyboard.press('Escape')
      // Nothing that is meant for developers.
      await expect(page.getByTestId('sim-panel')).toHaveCount(0)
      await expect(page.getByTestId('sim-tap-code')).toHaveCount(0)
      await expect(page.getByText(/simulated/i)).toHaveCount(0)
      await expect(page.getByText(DISCLAIMER)).toBeVisible()
      expect(await bluetoothUsed(page)).toEqual([])

      const connect = page.getByRole('button', { name: 'Connect a real hub' })
      await expect(connect).toBeInViewport({ ratio: 1 })
      await connect.click()
      await expect(heading(page, 'Wake up your hub')).toBeVisible()
      await page.getByRole('button', { name: 'Not now' }).click()
      // No pretend hub is left behind.
      await expect(page.getByRole('button', { name: 'Connect', exact: true })).toBeVisible()
    })
  })

test('Back and reload after Start', async ({ page }) => {
  await page.goto('/')
  await start(page).click()
  await onConnect(page)
  await page.getByRole('button', { name: 'Not now' }).click()
  await page.reload()
  await expect(heading(page, 'What will you build?')).toBeVisible()
  await page.goBack()
  await onStart(page)
  await page.reload()
  await onStart(page)
  await page.goForward()
  await expect(heading(page, 'What will you build?')).toBeVisible()
  // The main address is always the start page. The app has its own, and Start leads back to it.
  await page.goto('/')
  await onStart(page)
  await start(page).click()
  await expect(heading(page, 'What will you build?')).toBeVisible()
  await expect(page).toHaveURL('/app')
  await page.goto('/app')
  await expect(heading(page, 'What will you build?')).toBeVisible()
})

test('until Start is pressed it is still a first visit, trying included', async ({
  page,
  context,
}) => {
  await page.goto('/')
  await onStart(page)
  await page.getByRole('link', { name: 'Try it without a hub' }).click()
  await expect(heading(page, 'Pretend hub')).toBeVisible()
  await page.reload()
  await expect(heading(page, 'Pretend hub')).toBeVisible()
  await page.getByRole('button', { name: 'Back to the start page' }).click()
  await onStart(page)
  await page.goBack()
  await onStart(page)
  const next = await context.newPage()
  await next.goto('/')
  await onStart(next)
})

test('/app never shows the start page, not for one frame', async ({ page }) => {
  await page.addInitScript(() => {
    // As a version without a start page left it.
    if (!localStorage.getItem('motorblock.place')) {
      localStorage.setItem('motorblock.place', 'home')
      localStorage.setItem('motorblock.journey.cat', '{"built":["tail"],"done":["tail"]}')
    }
    const seen = { start: 0, frames: 0 }
    Object.assign(window, { seen })
    const look = () => {
      seen.frames++
      const s = document.getElementById('start')
      if (s?.getClientRects().length) seen.start++
      requestAnimationFrame(look)
    }
    look()
    new MutationObserver(() => {
      if (document.getElementById('start')?.getClientRects().length) seen.start++
    }).observe(document, { childList: true, subtree: true })
  })
  for (const visit of [() => page.goto('/app'), () => page.reload()]) {
    await visit()
    await expect(heading(page, 'What will you build?')).toBeVisible()
    const seen = await page.evaluate(
      () => (window as unknown as { seen: { start: number; frames: number } }).seen,
    )
    expect(seen.frames).toBeGreaterThan(0)
    expect(seen.start).toBe(0)
  }
  expect(await page.evaluate(() => localStorage.getItem('motorblock.journey.cat'))).toBe(
    '{"built":["tail"],"done":["tail"]}',
  )
})

test('the main address is the start page for somebody who used the app before', async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('motorblock.place', 'home'))
  await page.goto('/')
  await onStart(page)
  await start(page).click()
  await expect(heading(page, 'What will you build?')).toBeVisible()
})

test('a tap on Start before the app has loaded is not lost', async ({ page }) => {
  let load = () => {}
  const wait = new Promise<void>((done) => (load = done))
  await page.route('**/assets/*.js', async (r) => {
    await wait
    await r.continue()
  })
  await page.goto('/', { waitUntil: 'commit' })
  await start(page).click()
  load()
  await onConnect(page)
})

test('For grown-ups and Privacy open from the start page, and Back returns', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Privacy' }).click()
  await expect(heading(page, 'Privacy')).toBeInViewport()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await onStart(page)
  await page.getByRole('button', { name: 'For grown-ups' }).click()
  await expect(heading(page, 'For grown-ups')).toBeVisible()
  await page.reload()
  await expect(heading(page, 'For grown-ups')).toBeVisible()
  await page.goBack()
  await onStart(page)
  // Looking there is not where the app should open.
  await start(page).click()
  await onConnect(page)
})

test('For grown-ups leads back to the start page, and the hub stays connected', async ({
  page,
}) => {
  await page.goto('/?sim=autoconnect')
  await expect(page.getByTestId('hub-status')).toHaveAttribute('data-status', 'connected')
  await page.getByRole('button', { name: 'For grown-ups' }).click()
  await page.getByRole('button', { name: 'See the start page' }).click()
  await onStart(page)
  await start(page).click()
  await expect(heading(page, 'What will you build?')).toBeVisible()
  await expect(page.getByTestId('hub-status')).toHaveAttribute('data-status', 'connected')
})

test('trying it changes neither progress nor saved programs', async ({ page }) => {
  // Real progress, and a real program of the same activity.
  await page.addInitScript(() => {
    if (localStorage.getItem('motorblock.place')) return
    localStorage.setItem('motorblock.place', 'code')
    localStorage.setItem(
      'motorblock.codeRoute',
      '{"at":"activity","model":"factory","milestone":"belt","home":"factory"}',
    )
    localStorage.setItem('motorblock.journey.factory', '{"built":["belt"],"done":["belt"]}')
  })
  await page.goto('/app')
  const snapshot = () =>
    page.evaluate(async () => {
      const name = (await indexedDB.databases())[0]?.name
      const db = await new Promise<IDBDatabase>((ok, no) => {
        const r = indexedDB.open(name!)
        r.onsuccess = () => ok(r.result)
        r.onerror = () => no(r.error)
      })
      const programs = await new Promise((ok) => {
        const r = db.transaction('programs').objectStore('programs').getAll()
        r.onsuccess = () => ok(r.result)
      })
      db.close()
      return { stored: { ...localStorage }, programs }
    })
  await page.locator('[data-tour="palette:factoryBelt"]').click()
  await page.waitForTimeout(700) // saved a moment after the edit
  const before = await snapshot()
  expect(before.programs).toHaveLength(1)

  await page.goto('/?try')
  await page.locator('[data-tour="palette:factoryBelt"]').click()
  await page.locator('[data-tour="palette:factoryBelt"]').click()
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(page.locator('.jr-panel-model')).toHaveAttribute('data-moving', 'B')
  await page.waitForTimeout(700)
  expect(await snapshot()).toEqual(before)
  await page.goto('/app')
  expect(await snapshot()).toEqual(before)
})

test('trying it works in a browser without Web Bluetooth', async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'bluetooth', { value: undefined }),
  )
  await page.goto('/?try')
  await page.locator('[data-tour="palette:factoryBelt"]').click()
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(page.locator('.jr-panel-model')).toHaveAttribute('data-moving', 'B')
  await page.getByRole('button', { name: 'Connect a real hub' }).click()
  await expect(heading(page, 'Open this page in Chrome or Edge')).toBeVisible()
})

test.describe('for search engines and link previews', () => {
  test('the head says what it is, with the public address', async ({ page, request }) => {
    const html = await (await request.get('/')).text()
    expect(html).toContain(`<title>${TITLE}</title>`)
    expect(html).toContain(HEADING)
    await page.goto('/')
    const content = (key: string) =>
      page.locator(`meta[name="${key}"], meta[property="${key}"]`).getAttribute('content')
    expect(await content('description')).toBe(
      `Control and code the Move Hub of your LEGO® BOOST Creative Toolbox (17101) from a browser. Free,${CODE_IS_PUBLIC ? ' open source,' : ''} no account. Works on computers, Android and iPad (via Bluefy).`,
    )
    expect(await page.locator('link[rel=canonical]').getAttribute('href')).toBe(`${SITE}/`)
    expect(await content('og:image')).toBe(`${SITE}/share.png`)
    const size = await page.evaluate(async () => {
      const img = new Image()
      img.src = '/share.png'
      await img.decode()
      return [img.naturalWidth, img.naturalHeight]
    })
    expect(size).toEqual([1200, 630])
  })

  test('robots.txt and sitemap.xml are themselves, with the service worker too', async ({
    page,
  }) => {
    const check = async () => {
      const robots = await page.goto('/robots.txt')
      expect(robots!.headers()['content-type']).toContain('text/plain')
      expect(await robots!.text()).toContain(`Sitemap: ${SITE}/sitemap.xml`)
      const sitemap = await page.goto('/sitemap.xml')
      expect(sitemap!.headers()['content-type']).toContain('xml')
      expect(await sitemap!.text()).toContain(`<loc>${SITE}/</loc>`)
    }
    await check()
    await page.goto('/')
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))
    await page.reload()
    await expect
      .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null))
      .toBe(true)
    await check()
  })

  test('the built site says nothing about what src/site.ts leaves off', () => {
    const files = readdirSync('dist', { recursive: true, withFileTypes: true })
      .filter((f) => f.isFile() && /\.(html|js|css|txt|xml|webmanifest|svg)$/.test(f.name))
      .map((f) => join(f.parentPath, f.name))
    expect(files.length).toBeGreaterThan(5)
    for (const f of files.filter((f) => !/(OFL|licences)\.txt$/.test(f))) {
      const text = readFileSync(f, 'utf8')
      if (!CODE_IS_PUBLIC) expect(text.match(ABOUT_THE_CODE)?.[0], f).toBeUndefined()
      if (!COFFEE_URL) expect(text.match(ABOUT_COFFEE)?.[0], f).toBeUndefined()
    }
  })
})

test('licences.txt has the licence of every package in the built app, also offline', async ({
  page,
  context,
}) => {
  const text = readFileSync('dist/licences.txt', 'utf8')
  const workbox = readdirSync('dist', { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.js'))
    .flatMap((f) => [...readFileSync(join('dist', f), 'utf8').matchAll(/["'`]workbox:([a-z-]+):/g)])
    .map((m) => `workbox-${m[1]}`)
  expect(workbox).toContain('workbox-core')
  const packages = ['preact', '@preact/signals', '@preact/signals-core', 'idb', ...workbox]
  for (const name of packages) expect(text).toMatch(new RegExp(`^${name} [0-9.]+ \\(`, 'm'))
  // Nothing that only builds or tests the app.
  expect(text).not.toMatch(/^(vitest|jsdom|typescript|eslint) /m)

  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))
  await context.setOffline(true)
  await page.goto('/licences.txt')
  await expect(page.locator('body')).toContainText('Permission is hereby granted')
})

test('after the first visit the start page opens without the internet', async ({
  page,
  context,
}) => {
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))
  await context.setOffline(true)
  await page.reload()
  await onStart(page)
  await start(page).click()
  await onConnect(page)
})
