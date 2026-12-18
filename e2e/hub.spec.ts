// My hub: motors run only while their button is held, whatever ends the hold.
import { expect, type Page } from '@playwright/test'
import { back, moreCard, openConnected, openHub, openMore } from './nav'
import { test } from './test'

const forwards = (page: Page) => page.getByRole('button', { name: 'Motor A forwards, hold' })
/** How far motor A has turned; its picture turns with it. */
const angle = (page: Page) =>
  page
    .locator('[data-port="A"] .hub-turning')
    .evaluate((e: HTMLElement) => parseFloat(/rotate\((-?[\d.]+)deg/.exec(e.style.transform)![1]!))

async function expectRunning(page: Page) {
  const from = await angle(page)
  await expect.poll(() => angle(page)).toBeGreaterThan(from + 60)
}
async function expectStopped(page: Page) {
  await page.waitForTimeout(400) // let it come to rest
  const rest = await angle(page)
  await page.waitForTimeout(500)
  expect(await angle(page)).toBe(rest)
}

const middle = async (page: Page) => {
  const b = (await forwards(page).boundingBox())!
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
}

test('a mouse button held on a motor button runs it; off the button too', async ({ page }) => {
  await openConnected(page)
  await openHub(page)
  const at = await middle(page)
  await page.mouse.move(at.x, at.y)
  await page.mouse.down()
  await expectRunning(page)
  await page.mouse.move(at.x + 300, at.y + 200, { steps: 8 })
  await expectRunning(page)
  await page.mouse.up()
  await expectStopped(page)
})

test.describe('with a finger', () => {
  test.use({ hasTouch: true, viewport: { width: 844, height: 390 } })

  test('the motor keeps running while the finger drifts, and stops when it lifts', async ({
    page,
  }) => {
    await openConnected(page)
    await openHub(page)
    // The simulated hub's own panel makes this screen scroll: the hard case.
    const scroller = page.locator('.screen-scroll')
    expect(await scroller.evaluate((e) => e.scrollHeight > e.clientHeight)).toBe(true)
    const touch = await page.context().newCDPSession(page)
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', p?: object) =>
      touch.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [p as never] : [] })
    const at = await middle(page)
    await send('touchStart', at)
    await expectRunning(page)
    for (let i = 1; i <= 12; i++) await send('touchMove', { x: at.x + i * 2, y: at.y + i * 12 })
    await expectRunning(page)
    expect(await scroller.evaluate((e) => e.scrollTop)).toBe(0)
    await send('touchEnd')
    await expectStopped(page)

    // The system takes the touch away (a notification, a gesture).
    await send('touchStart', at)
    await expectRunning(page)
    await send('touchCancel')
    await expectStopped(page)
  })
})

test('a held motor stops when the window loses the focus', async ({ page }) => {
  await openConnected(page)
  await openHub(page)
  await forwards(page).focus()
  await page.keyboard.down('Space')
  await expectRunning(page)
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await expectStopped(page)
  await page.keyboard.up('Space')

  // The focus moves on while the key is still down.
  await page.keyboard.down('Enter')
  await expectRunning(page)
  await page.keyboard.press('Tab')
  await expectStopped(page)
})

test('a held motor stops when the page is hidden', async ({ page }) => {
  await openConnected(page)
  await openHub(page)
  const at = await middle(page)
  await page.mouse.move(at.x, at.y)
  await page.mouse.down()
  await expectRunning(page)
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expectStopped(page)
})

test('a held motor stops when the screen changes', async ({ page }) => {
  await openConnected(page)
  await openHub(page)
  await forwards(page).focus()
  await page.keyboard.down('Space')
  await expectRunning(page)
  // `dispatchEvent`: nothing but the change of screen ends the hold.
  await page.getByRole('button', { name: 'Back', exact: true }).dispatchEvent('click')
  await openHub(page)
  await expectStopped(page)
})

test('closing “More” while driving stops both motors', async ({ page }) => {
  await openConnected(page)
  await openHub(page)
  await openMore(page)
  await page.getByRole('button', { name: 'Forward', exact: true }).focus()
  await page.keyboard.down('Space')
  await expectRunning(page)
  await page.getByRole('button', { name: 'Less', exact: true }).dispatchEvent('click')
  await expectStopped(page)
})

test('“More” has every control the old dashboard had', async ({ page }) => {
  await openConnected(page)
  await openHub(page)
  await expect(page.getByTestId('hub-more')).toHaveCount(0)
  await openMore(page)
  for (const name of ['Motor A', 'Motor B', 'Motor D (plugged in)']) {
    const card = moreCard(page, name)
    for (const button of ['One turn', 'One turn back', 'Stop'])
      await expect(card.getByRole('button', { name: button, exact: true })).toBeVisible()
    await expect(card.getByRole('slider', { name: 'Speed' })).toBeVisible()
    await expect(card.getByText(/^-?\d+°$/)).toBeVisible()
  }
  const drive = moreCard(page, 'Drive A + B')
  for (const button of ['Forward', 'Backwards', 'Spin left', 'Spin right'])
    await expect(drive.getByRole('button', { name: button, exact: true })).toBeVisible()
  await expect(drive.getByRole('slider', { name: 'Speed' })).toBeVisible()
  await expect(page.getByText('Forward/back 0°, side 0°')).toBeVisible()
  await expect(page.getByText('Hub button: not pressed')).toBeVisible()
  await expect(page.getByText(/^Firmware/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Turn off' })).toBeVisible()
  // All eleven colours of the light: six on the screen, five here.
  await moreCard(page, 'More colours').getByRole('button', { name: 'orange' }).click()
  await expect(page.locator('.hub-colors button')).toHaveCount(11)

  await page.getByRole('button', { name: 'Distance', exact: true }).click()
  await expect(page.locator('[data-port="C"]').getByText(/^About \d+ cm$/)).toBeVisible()

  // The speed set here is the speed of the hold buttons.
  await moreCard(page, 'Motor A').getByRole('slider').fill('100')
  await moreCard(page, 'Motor A').getByRole('button', { name: 'One turn back' }).click()
  await expect.poll(() => angle(page), { timeout: 10_000 }).toBe(-360)

  await page.getByRole('button', { name: 'Disconnect' }).click()
  await expect(page.getByRole('heading', { name: 'Wake up your hub' })).toBeVisible()
  await back(page)
})
