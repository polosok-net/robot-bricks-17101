// A model's path, First steps and the build card, on an iPad and on a phone held sideways.
import { expect, type Page } from '@playwright/test'
import { test } from './test'

const SIZES = {
  iPad: { viewport: { width: 1180, height: 820 }, hasTouch: true },
  phone: { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true },
}
type Saved = { built: string[]; done: string[]; skipped?: boolean; allOpen?: boolean }
const NONE: Saved = { built: [], done: [] }

async function openPath(page: Page, model: string, saved: Record<string, Saved> = {}) {
  await page.addInitScript(
    ([model, saved]) => {
      if (sessionStorage.getItem('set')) return
      sessionStorage.setItem('set', '1')
      localStorage.setItem('motorblock.place', 'code')
      localStorage.setItem('motorblock.codeRoute', JSON.stringify({ at: 'path', model }))
      for (const [id, p] of Object.entries(saved))
        localStorage.setItem(`motorblock.journey.${id}`, JSON.stringify(p))
    },
    [model, saved] as const,
  )
  await page.goto('/app')
  await page.evaluate(() => document.fonts.ready)
}
const stop = (page: Page, id: string) => page.locator(`[data-milestone="${id}"]`)
const skipped = { gettingStarted: { ...NONE, skipped: true } }

/** Buttons and stops inside the screen, not on top of each other, and big enough. */
async function expectFits(page: Page, phone: boolean) {
  const bad = await page.evaluate(
    (min) => {
      const foot = document.querySelector('footer')!.getBoundingClientRect().top
      const els = [...document.querySelectorAll<HTMLElement>('main button, main a, .jr-stop-name')]
      const boxes = els.map((e) => ({ e, r: e.getBoundingClientRect() }))
      const out: string[] = []
      const name = (e: Element) => e.getAttribute('aria-label') ?? e.textContent
      for (const { e, r } of boxes) {
        if (r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > foot + 1)
          out.push(`outside: ${name(e)}`)
        if (e.matches('button, a') && Math.min(r.width, r.height) < min)
          out.push(`small: ${name(e)}`)
        for (const o of boxes)
          if (o.e !== e && !o.e.contains(e) && !e.contains(o.e))
            if (r.left < o.r.right - 1 && o.r.left < r.right - 1)
              if (r.top < o.r.bottom - 1 && o.r.top < r.bottom - 1)
                out.push(`${name(e)} on ${name(o.e)}`)
      }
      for (const s of document.querySelectorAll('.jr-trail, .jr-build'))
        if (s.scrollHeight > s.clientHeight + 1) out.push(`scrolls: ${s.className}`)
      return out
    },
    phone ? 48 : 56,
  )
  expect(bad).toEqual([])
}

for (const [name, use] of Object.entries(SIZES))
  test.describe(name, () => {
    test.use(use)
    const phone = name === 'phone'

    test('First steps fits, with the next model under it', async ({ page }) => {
      await openPath(page, 'cat')
      await expect(page.getByText('Then build your cat')).toBeVisible()
      await expectFits(page, phone)
      await page.getByRole('button', { name: 'Go', exact: true }).click()
      await expect(page.getByRole('heading', { name: 'Build: Off we go' })).toBeVisible()
      await expectFits(page, phone)
    })

    for (const model of ['factory', 'cat', 'guitar', 'rover', 'robot'])
      test(`every stop of ${model} fits without scrolling`, async ({ page }) => {
        await openPath(page, model, skipped)
        await expect(page.locator('[data-milestone]').first()).toBeVisible()
        await expectFits(page, phone)
      })

    test('a locked stop says what to do first; "already built" opens them all', async ({
      page,
    }) => {
      await openPath(page, 'factory', skipped)
      await stop(page, 'hand').click({ force: true }) // it reports itself disabled
      await expect(page.getByText('Finish “Moving belt” first.')).toBeVisible()
      await expect(stop(page, 'belt')).toHaveClass(/is-first/)
      await expect(stop(page, 'belt')).not.toHaveClass(/is-first/)

      await page.getByRole('button', { name: /is already built$/ }).click()
      await expect(page.locator('[data-state="locked"]')).toHaveCount(0)
      await expect(page.locator('[data-state="done"]')).toHaveCount(0)
      await page.reload()
      await expect(stop(page, 'claw')).toHaveAttribute('data-state', 'open')
    })

    test('build cards with every part fit', async ({ page }) => {
      for (const [model, id] of [
        ['factory', 'belt'],
        ['cat', 'bottle'],
        ['rover', 'rescue'],
      ] as const) {
        await openPath(page, model, skipped)
        await page.evaluate(
          ([model, milestone]) =>
            localStorage.setItem(
              'motorblock.codeRoute',
              JSON.stringify({ at: 'build', model, milestone, home: model }),
            ),
          [model, id] as const,
        )
        await page.reload()
        await expect(page.getByRole('button', { name: 'I built it' })).toBeVisible()
        await expectFits(page, phone)
      }
    })
  })
