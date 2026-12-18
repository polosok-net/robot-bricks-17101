// Moving around the app the way a person does.
import { expect, type Page } from '@playwright/test'

export const hubStatus = (page: Page) => page.getByTestId('hub-status')
export const expectConnected = (page: Page) =>
  expect(hubStatus(page)).toHaveAttribute('data-status', 'connected')

/** Opens the app with the simulated hub; it lands on Home once connected. */
export async function openConnected(page: Page) {
  await page.goto('/?sim=autoconnect')
  await expectConnected(page)
  await expect(page.getByRole('button', { name: 'Make my own program' })).toBeVisible()
}

/** From Home. */
export const openFree = (page: Page) =>
  page.getByRole('button', { name: 'Make my own program' }).click()
export const openHub = (page: Page) =>
  page.getByRole('button', { name: 'My hub', exact: true }).click()
export const openSounds = (page: Page) =>
  page.getByRole('button', { name: 'Sounds', exact: true }).click()

/** From My hub, Sounds or For grown-ups. */
export const back = (page: Page) => page.getByRole('button', { name: 'Back', exact: true }).click()

/** From free play or a model's path, to Home. */
export const leaveCode = (page: Page) =>
  page.getByRole('button', { name: 'Back to the models' }).click()

/** My hub's exact numbers and less used controls. */
export const openMore = (page: Page) =>
  page.getByRole('button', { name: 'More', exact: true }).click()
export const moreCard = (page: Page, name: string) =>
  page.getByTestId('hub-more').locator('section', { has: page.getByRole('heading', { name }) })

/** The labels "Ready" and "Testing" that lie on a line of a model's picture. */
export const tagsOnPictures = (page: Page) =>
  page.evaluate(() => {
    const shapes = [...document.querySelectorAll('.rb-pic path, .rb-pic rect, .rb-pic circle')]
    return [...document.querySelectorAll('.rb-tag')].flatMap((tag) => {
      const a = tag.getBoundingClientRect()
      return shapes
        .filter((s) => {
          const b = s.getBoundingClientRect()
          return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
        })
        .map((s) => `${tag.parentElement!.textContent} on ${s.outerHTML}`)
    })
  })
