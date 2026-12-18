import { expect, type Locator, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import {
  moreCard,
  openMore,
  expectConnected,
  hubStatus,
  leaveCode,
  openConnected,
  openFree,
  openHub,
  openSounds,
} from './nav'
import { test } from './test'

async function openEditor(page: Page) {
  await openConnected(page)
  await openFreePlay(page)
}

/** From Home. */
async function openFreePlay(page: Page) {
  await openFree(page)
  await expect(page.locator('[data-tour="play"]')).toBeVisible()
}

async function center(l: Locator) {
  const b = await l.boundingBox()
  if (!b) throw new Error('not visible')
  return { x: b.x + b.width / 2, y: b.y + b.height / 2, box: b }
}

/** Drags with the mouse in small steps, as a person would. */
async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x + 12, from.y - 12, { steps: 3 })
  await page.mouse.move(to.x, to.y, { steps: 12 })
  await page.mouse.up()
}

const strips = (page: Page) => page.locator('.ed-world [data-tour^="strip:"]')
const tray = (page: Page) => page.locator('.ed-tray')

test('builds a program by dragging, sets a speed and runs it on the hub', async ({ page }) => {
  await openEditor(page)

  // Throw away the starter strip by dragging its start pill onto the tray.
  await expect(strips(page)).toHaveCount(1)
  const pill = page.locator('.ed-world .blk-trigger').first()
  await drag(page, await center(pill), await center(tray(page)))
  await expect(strips(page)).toHaveCount(0)
  await expect(page.getByText('Drag a start block from the tray to begin.')).toBeVisible()

  // A start block dropped on the canvas starts a strip.
  await page.locator('[data-tour="category:trigger"]').click()
  const canvas = await center(page.locator('.ed-canvas'))
  await drag(page, await center(page.locator('[data-tour="palette:start"]')), {
    x: canvas.x - 200,
    y: canvas.y - 60,
  })
  await expect(strips(page)).toHaveCount(1)

  // A motor block dropped next to the pill snaps into the strip.
  await page.locator('[data-tour="category:motor"]').click()
  const newPill = await center(page.locator('.ed-world .blk-trigger').first())
  await drag(page, await center(page.locator('[data-tour="palette:motorRun"]')), {
    x: newPill.box.x + newPill.box.width + 30,
    y: newPill.y,
  })
  const motor = page.locator('.ed-world [data-type="motorRun"]')
  await expect(motor).toHaveCount(1)
  await expect(motor).toHaveAttribute('data-tour', /^slot:.+:1$/)

  // Tap it and set full speed in the pop-up.
  await motor.click()
  const pop = page.getByRole('dialog', { name: 'Run motor' })
  await expect(pop).toBeVisible()
  await pop.getByRole('slider', { name: 'Speed' }).focus()
  await page.keyboard.press('End')
  await pop.getByRole('button', { name: 'Done' }).click()
  await expect(pop).toBeHidden()
  await expect(motor.locator('.blk-badge')).toHaveText('100')

  // Play runs it on the simulated hub; Stop stops it.
  const play = page.locator('[data-tour="play"]')
  const stop = page.locator('[data-tour="stop"]')
  await expect(stop).toBeDisabled()
  await play.click()
  await expect(stop).toBeEnabled()
  await page.waitForTimeout(700)
  await stop.click()
  await expect(stop).toBeDisabled()

  await leaveCode(page)
  await openHub(page)
  await openMore(page)
  const card = moreCard(page, 'Motor A')
  await expect(card.getByText(/^-?[1-9]\d*°$/)).toBeVisible()
})

test('drops blocks into a loop and keeps the program after a reload', async ({ page }) => {
  await openEditor(page)
  await page.locator('[data-tour="category:control"]').click()
  await page.locator('[data-tour="palette:forever"]').click() // a tap appends to the last strip
  const loop = page.locator('.ed-world [data-type="forever"]')
  await expect(loop).toHaveCount(1)

  await page.locator('[data-tour="category:light"]').click()
  const body = await center(loop.locator('.loop-empty'))
  await drag(page, await center(page.locator('[data-tour="palette:led"]')), body)
  const led = page.locator('.ed-world [data-type="led"]')
  await expect(led).toHaveAttribute('data-tour', /^slot:.+:.+:0$/)

  // Pick green for the light.
  await led.click()
  await page.getByRole('dialog').getByRole('radio', { name: 'green' }).click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()

  await page.waitForTimeout(700) // autosave
  await page.reload() // comes back to the same program
  await expect(page.locator('.ed-world [data-type="led"]')).toHaveAttribute(
    'data-tour',
    /^slot:.+:.+:0$/,
  )
  await expect(page.locator('.ed-world [data-type="led"]')).toHaveAttribute(
    'aria-label',
    'Hub light colour: green',
  )

  // While it runs, the loop glows; Stop ends it.
  await expectConnected(page)
  await page.locator('[data-tour="play"]').click()
  await expect(page.locator('.ed-world [data-type="forever"]')).toHaveClass(/running/)
  await page.locator('[data-tour="stop"]').click()
  await expect(page.locator('.ed-world [data-type="forever"]')).not.toHaveClass(/running/)
})

test('record your own sound: records a take in the block and keeps it', async ({ page }) => {
  // A synthetic microphone: a tone from an oscillator. Real microphones are tested by hand.
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const ctx = new AudioContext()
      const osc = ctx.createOscillator()
      const dest = ctx.createMediaStreamDestination()
      osc.connect(dest)
      osc.start()
      return dest.stream
    }
  })
  await openEditor(page)
  await page.locator('[data-tour="category:sound"]').click()
  await page.locator('[data-tour="palette:playRecording"]').click()
  const block = page.locator('.ed-world [data-type="playRecording"]')
  await expect(block).toHaveCount(1)
  await block.click()
  const pop = page.getByRole('dialog', { name: 'Record your own sound' })
  await pop.getByRole('button', { name: 'Record', exact: true }).click()
  await page.waitForTimeout(800)
  await pop.getByRole('button', { name: 'Stop' }).click()
  await expect(pop.getByRole('radio', { name: 'Moon' })).toHaveAttribute('aria-checked', 'true')
  await expect(pop.getByRole('button', { name: 'Listen to Moon' })).toBeVisible()
  const box = (await pop.getByRole('button', { name: 'Record again' }).boundingBox())!
  expect(box.height).toBeGreaterThanOrEqual(56)
  await page.keyboard.press('Escape')
  await expect(block.locator('.blk-badge')).toBeVisible()
  await leaveCode(page)
  await openSounds(page)
  await expect(page.getByText('Moon', { exact: true })).toBeVisible()
})

test('record your own sound: a blocked microphone says so and nothing breaks', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException('denied', 'NotAllowedError')
    }
  })
  await openEditor(page)
  await page.locator('[data-tour="category:sound"]').click()
  await page.locator('[data-tour="palette:playRecording"]').click()
  await page.locator('.ed-world [data-type="playRecording"]').click()
  const pop = page.getByRole('dialog', { name: 'Record your own sound' })
  await pop.getByRole('button', { name: 'Record', exact: true }).click()
  await expect(pop.getByRole('alert')).toContainText('The microphone is blocked')
  await expect(pop.getByRole('button', { name: 'Record', exact: true })).toBeEnabled()
  await page.keyboard.press('Escape')
  await expect(pop).toBeHidden()
  // An empty block plays nothing: the program still runs, and Stop stops it. The Wait keeps it
  // going until then.
  await page.locator('[data-tour="category:control"]').click()
  await page.locator('[data-tour="palette:wait"]').click()
  await page.locator('[data-tour="play"]').click()
  const stop = page.locator('[data-tour="stop"]')
  await expect(stop).toBeEnabled()
  await stop.click()
  await expect(stop).toBeDisabled()
})

test('asks to connect when Play is pressed without a hub', async ({ page }) => {
  await page.goto('/?sim=1')
  await page.getByRole('button', { name: 'Not now' }).click()
  await openFreePlay(page)
  await page.locator('[data-tour="play"]').click()
  await expect(page.getByText('Connect the hub to run your code.')).toBeVisible()
  await page.getByRole('alert').getByRole('button', { name: 'Connect' }).click()
  // Once connected, the program is back on the screen.
  await page.getByRole('button', { name: 'Try the simulated hub' }).click()
  await expect(page.locator('[data-tour="play"]')).toBeVisible()
  await expectConnected(page)
})

test('exports a program to a file and imports it again', async ({ page }) => {
  await openEditor(page)
  await page.locator('[data-tour="category:sound"]').click()
  await page.locator('[data-tour="palette:playSound"]').click()

  await page.locator('.prog-btn').click()
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Save to a file' }).click(),
  ])
  expect(download.suggestedFilename()).toMatch(/\.robot-bricks\.json$/)
  const path = await download.path()
  const text = await readFile(path, 'utf8')
  expect(JSON.parse(text)).toMatchObject({ version: 1 })

  // A file saved under the old name still opens.
  await page.getByTestId('import-file').setInputFiles({
    name: 'dance.motorblock.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ ...JSON.parse(text), name: 'Dance' })),
  })
  await expect(page.locator('.prog-btn')).toContainText('Dance')
  await expect(page.locator('.ed-world [data-type="playSound"]')).toHaveCount(1)

  await page.getByTestId('import-file').setInputFiles({
    name: 'bad.robot-bricks.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"hello": 1}'),
  })
  await expect(page.getByText(/not a Robot Bricks program/)).toBeVisible()
})

test.describe('on a phone held upright', () => {
  test.use({ viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true })

  test('asks to turn the phone sideways and keeps the hub connected', async ({ page }) => {
    await page.goto('/?sim=autoconnect')
    const cover = page.getByRole('alertdialog', { name: 'Turn your phone sideways' })
    await expect(cover).toBeVisible()
    // The app stays mounted underneath (inert), so the hub connects and stays connected.
    await expectConnected(page)
    await expect(page.locator('.app')).toHaveAttribute('inert', '')
    await page.setViewportSize({ width: 915, height: 412 })
    await expect(cover).toBeHidden()
    await expect(hubStatus(page)).toBeVisible()
    await expectConnected(page)
  })
})

test.describe('on a phone held sideways', () => {
  test.use({ viewport: { width: 915, height: 412 }, hasTouch: true, isMobile: true })

  test('shows the editor with a scrolling tray and big blocks', async ({ page }) => {
    await openEditor(page)
    await expect(page.getByTestId('rotate-cover')).toHaveCount(0)
    await expect(strips(page)).toHaveCount(1)
    // The control blocks overflow a phone's width even sideways (the motor ones fit).
    await page.locator('[data-tour="category:control"]').click()
    const items = page.locator('.tray-items')
    const scrollable = await items.evaluate((el) => el.scrollWidth > el.clientWidth)
    expect(scrollable).toBe(true)
    await items.evaluate((el) => (el.scrollLeft = 400))
    expect(await items.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0)
    // Blocks stay big enough to tap (56 px). Wait for the pop-in animation first: it starts
    // at 70 % scale. The phone zoom (0.75) draws the 80 px start pill at 60 px.
    const pillEl = page.locator('.ed-world .blk-trigger').first()
    await pillEl.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)))
    const pill = await pillEl.boundingBox()
    expect(pill!.height).toBeGreaterThanOrEqual(56)
    // "Show all" never shrinks blocks below 56 px, and tray blocks are big enough too.
    await page.getByRole('button', { name: 'Show all blocks' }).click()
    expect((await pillEl.boundingBox())!.height).toBeGreaterThanOrEqual(56)
    const trayBlock = await page.locator('.tray-block').first().boundingBox()
    expect(trayBlock!.height).toBeGreaterThanOrEqual(56)
  })

  test('a loop block has a grab area of at least 56 px', async ({ page }) => {
    await openEditor(page)
    await page.locator('[data-tour="category:control"]').click()
    await page.locator('[data-tour="palette:repeat"]').click() // a tap appends to the strip
    const loop = page.locator('.ed-world .blk-loop[data-type="repeat"]')
    await expect(loop).toHaveCount(1)
    await loop.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)))
    for (const fit of [false, true]) {
      // At the phone zoom, then at the smallest "Show all" zoom.
      if (fit) await page.getByRole('button', { name: 'Show all blocks' }).click()
      // Again until the view has come to rest: a busy machine draws it late.
      await expect(async () => {
        const box = (await loop.boundingBox())!
        // Every point of a 56 × 56 square at the loop's left edge grabs the loop itself.
        const hits = await page.evaluate(
          ({ x, y }) => {
            const out: (string | null)[] = []
            for (let dx = 1; dx <= 55; dx += 6)
              for (let dy = 1; dy <= 55; dy += 6) {
                const el = document.elementFromPoint(x + dx, y + dy)
                out.push(el?.closest<HTMLElement>('[data-drag]')?.dataset.type ?? null)
              }
            return out
          },
          { x: box.x, y: box.y + (box.height - 56) / 2 },
        )
        expect(
          hits.every((h) => h === 'repeat'),
          hits.join(','),
        ).toBe(true)
      }).toPass({ timeout: 5000 })
    }
  })
})

test('a motor held still by hand does not switch Stop off, and Stop stops it', async ({ page }) => {
  await openConnected(page)
  await openFree(page)
  await page.locator('[data-tour="category:motor"]').click()
  await page.locator('[data-tour="palette:motorRun"]').click()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  const stop = page.getByRole('button', { name: 'Stop', exact: true })
  type Sim = { stall(port: number, on: boolean): void; motor(port: number): { speed: number } }
  const hold = (on: boolean) =>
    page.evaluate((on) => (globalThis as unknown as { simHub: Sim }).simHub.stall(0, on), on)
  const speed = () =>
    page.evaluate(() => (globalThis as unknown as { simHub: Sim }).simHub.motor(0).speed)
  await expect.poll(speed).not.toBe(0)
  await hold(true)
  await page.waitForTimeout(1200) // longer than the program's check for "nothing left to do"
  await expect(stop).toBeEnabled()
  await hold(false)
  await expect(stop).toBeEnabled()
  await stop.click()
  await expect.poll(speed).toBe(0)
})
