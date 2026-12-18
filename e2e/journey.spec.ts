import { expect, type Page } from '@playwright/test'
import { back, leaveCode, moreCard, openConnected, openFree, openHub, openMore } from './nav'
import { test } from './test'

async function openFactory(page: Page) {
  await openConnected(page)
  await page.locator('[data-model="factory"]').click()
}

const milestone = (page: Page, id: string) => page.locator(`[data-milestone="${id}"]`)

/** The first picture of the build card: which book, and where to open it. */
async function expectBook(page: Page, manual: string, at: number) {
  const book = page.locator('[data-step="open"]')
  await expect(book).toContainText(manual)
  await expect(book.locator('text')).toHaveText(String(at))
}

/** Skips the card where the model finds its start positions by itself. */
async function skipCalibration(page: Page) {
  const cal = page.getByRole('region', { name: 'Get ready' })
  await cal.getByRole('button', { name: 'Skip' }).click()
  await expect(cal).toBeHidden()
}

// The models take their time in the simulator, so the tests of this file share the workers.
test.describe.configure({ mode: 'parallel' })

/** One whole stage of each model, on an iPad and on a phone held sideways. */
const SIZES = {
  iPad: { viewport: { width: 1180, height: 820 }, hasTouch: true },
  phone: { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true },
}
for (const [size, use] of Object.entries(SIZES))
  test.describe(size, () => {
    test.use(use)

    test('factory milestone 1: build card, tutorial, belt block, Play, then milestone 2 opens', async ({
      page,
    }) => {
      await openFactory(page)

      // First steps comes first; a child who did it already skips it.
      await expect(page.getByRole('heading', { name: 'First steps', exact: true })).toBeVisible()
      await expect(page.getByText('Then build your factory')).toBeVisible()
      await expect(milestone(page, 'drive')).toHaveAttribute('data-state', 'open')
      await page.getByRole('button', { name: 'We did this already' }).click()
      await page
        .getByRole('dialog', { name: /^Skip “First steps”/ })
        .getByRole('button', { name: 'Skip it' })
        .click()
      await expect(page.getByRole('heading', { name: 'Factory', exact: true })).toBeVisible()
      await expect(milestone(page, 'belt')).toHaveAttribute('data-state', 'open')
      await expect(milestone(page, 'arm')).toHaveAttribute('data-state', 'locked')
      await expect(milestone(page, 'arm')).toBeDisabled()

      // The build card names the PDF, its pages and steps.
      await milestone(page, 'belt').click()
      await expect(page.getByRole('heading', { name: 'Build: Moving belt' })).toBeVisible()
      await expectBook(page, '"AutoBuilder"© manual', 33)
      await expect(page.locator('[data-step="build"]')).toHaveText(/Build to 172\s*Steps 1 to 134$/)
      await page.getByRole('button', { name: 'I built it' }).click()

      // The activity: the editor with the milestone's palette and a tutorial.
      await expect(page.locator('[data-tour="play"]')).toBeVisible()
      const bubble = page.locator('.jr-panel')
      await expect(bubble).toContainText('Now let’s make your belt move.')
      await bubble.getByRole('button', { name: 'Next' }).click()
      await expect(bubble).toContainText('Drag the belt block')
      await expect(page.locator('.jr-spot')).toBeVisible()

      // Only the start and belt blocks are offered.
      await expect(page.locator('.tray-tab')).toHaveCount(0)
      await expect(page.locator('.tray-block')).toHaveCount(2)
      await page.locator('[data-tour="palette:factoryBelt"]').click() // a tap appends to the strip
      const beltBlock = page.locator('.ed-world [data-type="factoryBelt"]')
      await expect(beltBlock).toHaveCount(1)
      // Its value pop-up says which number is the speed and which is how far.
      await beltBlock.click()
      const pop = page.locator('.pop')
      await expect(pop.getByText('Speed', { exact: true })).toBeVisible()
      await expect(pop.getByRole('group', { name: 'How far' })).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(bubble).toContainText('Press Play')

      await page.locator('[data-tour="play"]').click()
      const win = page.getByRole('dialog', { name: 'You did it!' })
      await expect(win).toBeVisible({ timeout: 15_000 })
      await win.getByRole('button', { name: 'Back to the path' }).click()
      await expect(milestone(page, 'belt')).toHaveAttribute('data-state', 'done')
      await expect(milestone(page, 'arm')).toHaveAttribute('data-state', 'open')

      // Progress and the activity program survive a reload, which comes back to the path.
      await page.reload()
      await expect(milestone(page, 'arm')).toHaveAttribute('data-state', 'open')
      await milestone(page, 'belt').click()
      await expect(page.locator('.ed-world [data-type="factoryBelt"]')).toHaveCount(1)
    })

    test('robot milestone 1: head to the middle, look right and left, talk, Play', async ({
      page,
    }) => {
      test.setTimeout(60_000)
      await page.addInitScript(() => {
        localStorage.setItem(
          'motorblock.journey.gettingStarted',
          '{"built":[],"done":[],"skipped":true}',
        )
      })
      await openConnected(page)
      await page.locator('[data-model="robot"]').click()
      await expect(page.getByRole('heading', { name: 'Robot', exact: true })).toBeVisible()
      await expect(milestone(page, 'tracks')).toHaveAttribute('data-state', 'locked')
      await expect(milestone(page, 'shoot')).toHaveCount(0) // comes later: not on the trail

      await milestone(page, 'head').click()
      await expectBook(page, '"Vernie the Robot"© manual', 33)
      await expect(page.locator('[data-step="build"]')).toHaveText(/Build to 189\s*Steps 1 to 156$/)
      await page.getByRole('button', { name: 'I built it' }).click()

      // The head finds straight ahead by itself.
      const cal = page.getByRole('region', { name: 'Get ready' })
      await cal.getByRole('button', { name: 'Start', exact: true }).click()
      await expect(cal).toBeHidden({ timeout: 15_000 })

      const bubble = page.locator('.jr-panel')
      await expect(bubble).toContainText('wake it up')
      await bubble.getByRole('button', { name: 'Next' }).click()
      await expect(page.locator('.tray-block')).toHaveCount(7)
      await page.locator('[data-tour="palette:robotHeadRight"]').click()
      await page.locator('[data-tour="palette:robotHeadLeft"]').click()
      await page.locator('[data-tour="palette:robotTalk"]').click()
      await expect(bubble).toContainText('choose what your robot says')

      // Pick a line in the talk block's pop-up.
      await page.locator('.ed-world [data-type="robotTalk"]').click()
      await page
        .getByRole('dialog')
        .getByRole('radio', { name: /You are the best/ })
        .click()
      await page.keyboard.press('Escape')
      await expect(bubble).toContainText('Press Play')

      await page.locator('[data-tour="play"]').click()
      const win = page.getByRole('dialog', { name: 'You did it!' })
      await expect(win).toBeVisible({ timeout: 20_000 })
      await win.getByRole('button', { name: 'Back to the path' }).click()
      await expect(milestone(page, 'head')).toHaveAttribute('data-state', 'done')
      await expect(milestone(page, 'tracks')).toHaveAttribute('data-state', 'open')
    })

    test('rover milestone 1: fork on the floor, then lift when the trophy comes close', async ({
      page,
    }) => {
      test.setTimeout(90_000) // the workout and the proud lift take a while in the sim
      await page.addInitScript(() => {
        // The workout does 2 to 4 slow lifts, picked at random: always 2 here. Four take longer than
        // the wait for the win below.
        Math.random = () => 0
        localStorage.setItem(
          'motorblock.journey.gettingStarted',
          '{"built":[],"done":[],"skipped":true}',
        )
      })
      await openConnected(page)
      await openHub(page)
      // The simulated sensor sees something close (very close: the trophy on the fork).
      await page.getByRole('slider', { name: 'Distance (steps)' }).fill('1')
      await back(page)

      await page.locator('[data-model="rover"]').click()
      await expect(page.getByRole('heading', { name: 'Rover', exact: true })).toBeVisible()
      await expect(milestone(page, 'fetch')).toHaveAttribute('data-state', 'locked')
      await expect(milestone(page, 'launcher')).toHaveCount(0) // comes later: not on the trail

      await milestone(page, 'lift').click()
      await expectBook(page, '"M.T.R. 4"© manual', 33)
      await expect(page.locator('[data-step="build"]')).toHaveText(/Build to 188\s*Steps 1 to 154$/)
      await page.getByRole('button', { name: 'I built it' }).click()

      const cal = page.getByRole('region', { name: 'Get ready' })
      await cal.getByRole('button', { name: 'Start', exact: true }).click()
      await expect(cal).toBeHidden({ timeout: 25_000 })

      const bubble = page.locator('.jr-panel')
      await expect(bubble).toContainText('strong lift arm')
      await bubble.getByRole('button', { name: 'Next' }).click()
      await expect(page.locator('.tray-block')).toHaveCount(6)
      await page.locator('[data-tour="palette:roverOnNear"]').click()
      await page.locator('[data-tour="palette:roverWorkout"]').click()
      await page.locator('[data-tour="palette:roverProud"]').click()
      await expect(page.locator('.ed-world [data-type="roverProud"]')).toHaveCount(1)
      await expect(bubble).toContainText('Press Play')

      await page.locator('[data-tour="play"]').click()
      const win = page.getByRole('dialog', { name: 'You did it!' })
      await expect(win).toBeVisible({ timeout: 25_000 })
      // The rover still waits for the trophy behind the party, so there is a Stop here too.
      const stop = page.locator('.jr-win-stop')
      // Nothing lies on it.
      await expect
        .poll(() =>
          stop.evaluate((el) => {
            const r = el.getBoundingClientRect()
            return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
          }),
        )
        .toBe(true)
      await stop.click()
      await expect(stop).toBeHidden()
      await win.getByRole('button', { name: 'Back to the path' }).click()
      await expect(milestone(page, 'lift')).toHaveAttribute('data-state', 'done')
      await expect(milestone(page, 'fetch')).toHaveAttribute('data-state', 'open')
    })

    test('cat milestone 1: eyes ahead, then sip when the bottle comes', async ({ page }) => {
      test.setTimeout(60_000)
      await page.addInitScript(() => {
        localStorage.setItem(
          'motorblock.journey.gettingStarted',
          '{"built":[],"done":[],"skipped":true}',
        )
      })
      await openConnected(page)
      await openHub(page)
      // The simulated sensor sees red, the colour the bottle's orange tip reads as.
      await page.getByTestId('sim-panel').getByRole('button', { name: 'red' }).click()
      await back(page)

      await page.locator('[data-model="cat"]').click()
      await expect(page.getByRole('heading', { name: 'Cat', exact: true })).toBeVisible()
      await expect(milestone(page, 'cuddle')).toHaveAttribute('data-state', 'locked')

      await milestone(page, 'bottle').click()
      await expectBook(page, '"Frankie the Cat"© manual', 33)
      await expect(page.locator('[data-step="build"]')).toHaveText(/Build to 212\s*Steps 1 to 179$/)
      await page.getByRole('button', { name: 'I built it' }).click()

      const cal = page.getByRole('region', { name: 'A good stretch' })
      await cal.getByRole('button', { name: 'Start', exact: true }).click()
      await expect(cal).toBeHidden({ timeout: 25_000 })

      const bubble = page.locator('.jr-panel')
      await expect(bubble).toContainText('Meet your kitten')
      await bubble.getByRole('button', { name: 'Next' }).click()
      await expect(page.locator('.tray-block')).toHaveCount(9)
      await page.locator('[data-tour="palette:catOnBottle"]').click()
      await page.locator('[data-tour="palette:catSip"]').click()
      await expect(page.locator('.ed-world [data-type="catSip"]')).toHaveCount(1)
      await expect(bubble).toContainText('Press Play')

      await page.locator('[data-tour="play"]').click()
      const win = page.getByRole('dialog', { name: 'You did it!' })
      await expect(win).toBeVisible({ timeout: 25_000 })
      await win.getByRole('button', { name: 'Back to the path' }).click()
      await expect(milestone(page, 'bottle')).toHaveAttribute('data-state', 'done')
      await expect(milestone(page, 'cuddle')).toHaveAttribute('data-state', 'open')
    })

    test('guitar milestone 1: a beat, strum pattern, Play, then the strum bar opens', async ({
      page,
    }) => {
      test.setTimeout(60_000)
      await page.addInitScript(() => {
        localStorage.setItem(
          'motorblock.journey.gettingStarted',
          '{"built":[],"done":[],"skipped":true}',
        )
      })
      await openConnected(page)

      await page.locator('[data-model="guitar"]').click()
      await expect(page.getByRole('heading', { name: 'Guitar', exact: true })).toBeVisible()
      await expect(milestone(page, 'strum')).toHaveAttribute('data-state', 'locked')
      await expect(milestone(page, 'star')).toHaveCount(0) // comes later: not on the trail

      await milestone(page, 'neck').click()
      await expectBook(page, '"Guitar4000"© manual', 33)
      await expect(page.locator('[data-step="build"]')).toHaveText(/Build to 196\s*Steps 1 to 163$/)
      await page.getByRole('button', { name: 'I built it' }).click()

      const bubble = page.locator('.jr-panel')
      await expect(bubble).toContainText('Your guitar is built')
      await bubble.getByRole('button', { name: 'Next' }).click()
      await expect(page.locator('.tray-block')).toHaveCount(5)
      await page.locator('[data-tour="palette:gtrBeat1"]').click()
      await page.locator('[data-tour="palette:gtrRhythm"]').click()
      await expect(page.locator('.ed-world [data-type="gtrRhythm"]')).toHaveCount(1)
      await expect(bubble).toContainText('Press Play')

      await page.locator('[data-tour="play"]').click()
      const win = page.getByRole('dialog', { name: 'You did it!' })
      await expect(win).toBeVisible({ timeout: 25_000 })
      await win.getByRole('button', { name: 'Back to the path' }).click()
      await expect(milestone(page, 'neck')).toHaveAttribute('data-state', 'done')
      await expect(milestone(page, 'strum')).toHaveAttribute('data-state', 'open')
    })
  })

test('milestone 2: the gripper finds its top by itself first', async ({ page }) => {
  test.setTimeout(60_000) // the simulated motors are slow
  await page.addInitScript(() => {
    localStorage.setItem(
      'motorblock.journey.gettingStarted',
      '{"built":[],"done":[],"skipped":true}',
    )
    localStorage.setItem('motorblock.journey.factory', '{"built":["belt"],"done":["belt"]}')
  })
  await openFactory(page)
  await milestone(page, 'arm').click()
  await page.getByRole('button', { name: 'I built it' }).click()
  const cal = page.getByRole('region', { name: 'Get ready' })
  await expect(cal).toBeVisible()
  await cal.getByRole('button', { name: 'Start', exact: true }).click()
  await expect(cal).toHaveAttribute('data-ready', 'moving')
  await expect(cal).toBeHidden({ timeout: 40_000 })
  await expect(page.locator('.ed-world [data-type="factoryGripDown"]')).toHaveCount(1)
  await expect(page.locator('.ed-world [data-type="factoryGripUp"]')).toHaveCount(1)
})

test('a limited block shows how many are left and greys out when all are placed', async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'motorblock.journey.gettingStarted',
      '{"built":[],"done":[],"skipped":true}',
    )
  })
  await openFactory(page)
  await milestone(page, 'belt').click()
  await page.getByRole('button', { name: 'I built it' }).click()
  const start = page.locator('[data-tour="palette:start"]')
  const pills = page.locator('.ed-world .blk-trigger[data-type="start"]')
  // The belt activity allows one start block, and the premade program already has it.
  await expect(pills).toHaveCount(1)
  await expect(start).toHaveAttribute('aria-disabled', 'true')
  await expect(start).toHaveAttribute('aria-label', /all placed/)
  await expect(start.locator('.tray-left')).toHaveText('0')
  // The belt block has no limit: no badge.
  await expect(page.locator('[data-tour="palette:factoryBelt"] .tray-left')).toHaveCount(0)

  // A spent block can be neither tapped nor dragged in (force: it reports itself disabled).
  await start.click({ force: true })
  const box = (await start.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + 40, box.y - 200, { steps: 12 })
  await page.mouse.up()
  await expect(pills).toHaveCount(1)

  // Deleting the start block gives it back.
  await pills.first().focus()
  await page.keyboard.press('Delete')
  await expect(pills).toHaveCount(0)
  await expect(start).not.toHaveAttribute('aria-disabled', 'true')
  await expect(start).toHaveAttribute('aria-label', /1 left to place/)
  await expect(start.locator('.tray-left')).toHaveText('1')
  await start.click()
  await expect(pills).toHaveCount(1)
  await expect(start).toHaveAttribute('aria-disabled', 'true')
})

test('factory hand control: a slider on the screen drives the belt while it runs', async ({
  page,
}) => {
  test.setTimeout(60_000)
  await page.addInitScript(() => {
    localStorage.setItem(
      'motorblock.journey.gettingStarted',
      '{"built":[],"done":[],"skipped":true}',
    )
    localStorage.setItem(
      'motorblock.journey.factory',
      '{"built":["belt","arm","robot"],"done":["belt","arm","robot","mix"]}',
    )
  })
  await openFactory(page)
  await milestone(page, 'hand').click()
  await skipCalibration(page)

  const bubble = page.locator('.jr-panel')
  const model = page.locator('[data-tour="category:model"]')
  if (await model.count()) await model.click()
  await page.locator('[data-tour="palette:factoryHandControl"]').click()
  await expect(bubble).toContainText('a slider shows up')
  await bubble.getByRole('button', { name: 'Next' }).click()
  await expect(page.getByTestId('play-control')).toHaveCount(0)
  await page.locator('[data-tour="play"]').click()

  const control = page.getByTestId('play-control')
  await expect(control).toBeVisible()
  const slider = control.getByRole('slider', { name: 'Belt position' })
  const box = (await slider.boundingBox())!
  expect(box.height).toBeGreaterThanOrEqual(56)
  await slider.fill('90')
  await expect(slider).toHaveValue('90')
  await control.getByRole('button', { name: 'Grab with the gripper' }).click()
  // It runs until Stop, which also finishes the activity.
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  await expect(control).toBeHidden()
  await expect(page.getByRole('dialog', { name: 'You did it!' })).toBeVisible()
})

test('every model can be chosen now and free play still works', async ({ page }) => {
  await page.goto('/?sim=1')
  await page.getByRole('button', { name: 'Not now' }).click()
  for (const id of ['factory', 'cat', 'guitar', 'rover', 'robot'])
    await expect(page.locator(`[data-model="${id}"]`)).toBeEnabled()
  await openFree(page)
  await expect(page.locator('[data-tour="play"]')).toBeVisible()
  await page.getByRole('button', { name: 'Back to the models' }).click()
  await expect(page.getByRole('heading', { name: 'What will you build?' })).toBeVisible()
})

test('first steps: drive forward, then curve right', async ({ page }) => {
  test.setTimeout(60_000) // the two moves take about 18 s in the sim
  await openFactory(page)
  await milestone(page, 'drive').click()
  await expectBook(page, '"AutoBuilder"© manual', 6)
  await page.getByRole('button', { name: 'I built it' }).click()
  const bubble = page.locator('.jr-panel')
  await bubble.getByRole('button', { name: 'Next' }).click()
  await page.locator('[data-tour="palette:start"]').click()
  await page.locator('[data-tour="palette:starterForward"]').click()
  await expect(bubble).toContainText('Press Play')
  await page.locator('[data-tour="play"]').click()
  await expect(bubble).toContainText('curve-right')
  await page.locator('[data-tour="palette:starterArcRight"]').click()
  await page.locator('[data-tour="play"]').click()
  const win = page.getByRole('dialog', { name: 'You did it!' })
  await expect(win).toBeVisible({ timeout: 35_000 })
  await win.getByRole('button', { name: 'Next activity' }).click()
  await expect(page.locator('.jr-panel')).toContainText('starts when something comes close')
})

test('robot dizzy and tired: dizzy and quiet strips, Play, the quiet one wins', async ({
  page,
}) => {
  test.setTimeout(60_000) // it has to sit still for 10 s
  await page.addInitScript(() => {
    localStorage.setItem(
      'motorblock.journey.gettingStarted',
      '{"built":[],"done":[],"skipped":true}',
    )
    localStorage.setItem(
      'motorblock.journey.robot',
      '{"built":["head","tracks","arms"],"done":["head","tracks","arms","moods"]}',
    )
  })
  await openConnected(page)
  await page.locator('[data-model="robot"]').click()
  await expect(milestone(page, 'behaviours')).toHaveAttribute('data-state', 'open')
  await milestone(page, 'behaviours').click()
  await skipCalibration(page)

  const bubble = page.locator('.jr-panel')
  await expect(bubble).toContainText('dizzy or sleepy')
  await bubble.getByRole('button', { name: 'Next' }).click()
  const tap = async (cat: string, type: string) => {
    await page.locator(`[data-tour="category:${cat}"]`).click()
    await page.locator(`[data-tour="palette:${type}"]`).click()
  }
  await tap('trigger', 'robotOnTipped')
  await expect(bubble).toContainText('not-feeling-great block.')
  await tap('model', 'robotFeelBad')
  await expect(bubble).toContainText('quiet start block')
  await tap('trigger', 'robotOnInactive')
  await expect(bubble).toContainText('that strip')
  await tap('model', 'robotFeelBad')
  await expect(bubble).toContainText('sleepy line')
  await expect(page.locator('.ed-world .blk-trigger')).toHaveCount(2)
  await page.locator('.ed-world [data-type="robotFeelBad"]').nth(1).click()
  await page
    .getByRole('dialog')
    .getByRole('radio', { name: /time for a little nap/ })
    .click()
  await page.keyboard.press('Escape')
  await expect(bubble).toContainText('Press Play')
  await page.locator('[data-tour="play"]').click()
  await expect(bubble).toContainText('Make a start strip with a spin')
  // Nothing spins it: after the quiet time the sleepy strip runs, and that wins.
  const win = page.getByRole('dialog', { name: 'You did it!' })
  await expect(win).toBeVisible({ timeout: 35_000 })
})

test('rover aim: the rover looks left and right until the button is pressed', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'motorblock.journey.gettingStarted',
      '{"built":[],"done":[],"skipped":true}',
    )
    localStorage.setItem(
      'motorblock.journey.rover',
      '{"built":["lift","fetch","rescue"],"done":["lift","fetch","rescue"]}',
    )
  })
  await openConnected(page)
  await page.locator('[data-model="rover"]').click()
  await milestone(page, 'free').click()
  await skipCalibration(page)
  const model = page.locator('[data-tour="category:model"]')
  if (await model.count()) await model.click()
  await page.locator('[data-tour="palette:roverAim"]').click()
  await expect(page.locator('.ed-world [data-type="roverAim"]')).toHaveCount(1)
  await page.locator('[data-tour="play"]').click()

  const control = page.getByTestId('play-control')
  const now = control.getByRole('button', { name: 'Now!' })
  await expect(now).toBeVisible()
  expect((await now.boundingBox())!.height).toBeGreaterThanOrEqual(56)
  await page.waitForTimeout(600)
  await now.click()
  await expect(control).toBeHidden()

  // The wheels turned opposite ways meanwhile.
  await page.getByRole('button', { name: 'Back to the path' }).click()
  await leaveCode(page)
  await openHub(page)
  await openMore(page)
  const deg = async (port: string) => {
    const card = moreCard(page, `Motor ${port}`)
    return Number(
      (await card
        .getByText(/^-?\d+°$/)
        .first()
        .textContent())!.replace('°', ''),
    )
  }
  const [a, bb] = [await deg('A'), await deg('B')]
  expect(a).not.toBe(0)
  expect(Math.sign(a)).toBe(-Math.sign(bb))
})

test('robot shake hands: a tap on the simulated hub starts the handshake strip', async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'motorblock.journey.gettingStarted',
      '{"built":[],"done":[],"skipped":true}',
    )
    localStorage.setItem(
      'motorblock.journey.robot',
      '{"built":["head","tracks"],"done":["head","tracks"]}',
    )
  })
  await openConnected(page)
  await page.locator('[data-model="robot"]').click()
  await milestone(page, 'arms').click()
  await page.getByRole('button', { name: 'I built it' }).click()
  await skipCalibration(page)

  const bubble = page.locator('.jr-panel')
  const tap = async (cat: string, type: string) => {
    const c = page.locator(`[data-tour="category:${cat}"]`)
    if (await c.count()) await c.click()
    await page.locator(`[data-tour="palette:${type}"]`).click()
  }
  await tap('trigger', 'robotOnHandshake')
  await tap('model', 'robotTalk')
  await expect(bubble).toContainText('Press Play')
  await page.locator('[data-tour="play"]').click()
  await expect(bubble).toContainText('Now shake its hand')
  const win = page.getByRole('dialog', { name: 'You did it!' })
  await page.waitForTimeout(500)
  await expect(win).toBeHidden()
  await page.getByTestId('sim-tap-code').click()
  await expect(win).toBeVisible({ timeout: 10_000 })
})

for (const [name, use] of Object.entries({
  'on a phone held sideways': {
    viewport: { width: 915, height: 412 },
    hasTouch: true,
    isMobile: true,
  },
  'on an iPad': { viewport: { width: 1180, height: 820 }, hasTouch: true },
}))
  test.describe(name, () => {
    test.use(use)

    test('the "works offline" toast covers no button of an activity', async ({ page }) => {
      await openFactory(page)
      await milestone(page, 'drive').click()
      await page.getByRole('button', { name: 'I built it' }).click()
      await expect(page.locator('.jr-panel')).toBeVisible()
      // A fresh browser installs the offline cache on the first visit, which shows the toast.
      const toast = page.getByRole('status').filter({ hasText: 'works offline' })
      await expect(toast).toBeVisible({ timeout: 10_000 })
      const tb = (await toast.boundingBox())!
      const buttons = page.locator('button')
      expect(await buttons.count()).toBeGreaterThan(5)
      for (const box of await buttons.evaluateAll((els) =>
        els.map((el) => {
          const r = el.getBoundingClientRect()
          return { x: r.x, y: r.y, w: r.width, h: r.height }
        }),
      )) {
        const overlaps =
          box.w > 0 &&
          tb.x < box.x + box.w &&
          box.x < tb.x + tb.width &&
          tb.y < box.y + box.h &&
          box.y < tb.y + tb.height
        expect(overlaps, JSON.stringify(box)).toBe(false)
      }
    })
  })
