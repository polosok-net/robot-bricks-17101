// Sounds: the pictures, recordings from an older version, and what happens around a recording.
import { expect, type Page } from '@playwright/test'
import { back, openSounds } from './nav'
import { test } from './test'

/** Opens Sounds with recordings as the app stored them before they had stamps. */
async function openWithOld(page: Page, names: string[]) {
  await page.addInitScript(() => localStorage.setItem('motorblock.place', 'sounds'))
  await page.goto('/app')
  await expect(page.getByText('Tap Record and make a noise!')).toBeVisible()
  await page.evaluate(async (names) => {
    // Half a second of silence as a WAV file.
    const n = 4000
    const v = new DataView(new ArrayBuffer(44 + n))
    const text = (at: number, s: string) =>
      [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)))
    text(0, 'RIFF')
    v.setUint32(4, 36 + n, true)
    text(8, 'WAVEfmt ')
    v.setUint32(16, 16, true)
    v.setUint16(20, 1, true)
    v.setUint16(22, 1, true)
    v.setUint32(24, 8000, true)
    v.setUint32(28, 8000, true)
    v.setUint16(32, 1, true)
    v.setUint16(34, 8, true)
    text(36, 'data')
    v.setUint32(40, n, true)
    for (let i = 0; i < n; i++) v.setUint8(44 + i, 128)
    const blob = new Blob([v.buffer], { type: 'audio/wav' })
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open('motorblock')
      open.onerror = () => reject(open.error)
      open.onsuccess = () => {
        const tx = open.result.transaction('recordings', 'readwrite')
        names.forEach((name, i) =>
          tx.objectStore('recordings').put({
            id: `old-${i}`,
            name,
            created: i,
            durationMs: 500,
            mime: 'audio/wav',
            blob,
          }),
        )
        tx.oncomplete = () => {
          open.result.close()
          resolve()
        }
      }
    })
  }, names)
  await page.reload()
}

const stamps = (page: Page) =>
  page.locator('[data-stamp]').evaluateAll((all) => all.map((e) => e.getAttribute('data-stamp')))

test('recordings from an older version get a stamp that stays; they play, rename and delete', async ({
  page,
}) => {
  await openWithOld(page, ['Recording 1', 'Recording 2', 'Recording 3'])
  await expect(page.locator('[data-stamp]')).toHaveCount(3)
  const first = await stamps(page)
  expect(new Set(first).size).toBe(3)
  await page.reload()
  await expect(page.locator('[data-stamp]')).toHaveCount(3)
  expect(await stamps(page)).toEqual(first)

  const row = page.locator('.sounds-list li').nth(1)
  await page.getByRole('button', { name: 'Play Recording 2' }).click()
  await expect(row).toHaveClass(/is-active/)
  await expect(row).not.toHaveClass(/is-active/)
  await expect(page.getByRole('alert')).toHaveCount(0)

  await page.getByRole('button', { name: 'Rename Recording 2' }).click()
  await page.getByRole('textbox', { name: 'Name for this sound' }).fill('Roar')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Play Roar' })).toBeVisible()
  expect(await stamps(page)).toEqual(first)

  await page.getByRole('button', { name: 'Delete Recording 1' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  await expect(page.locator('[data-stamp]')).toHaveCount(2)
  expect(await stamps(page)).toEqual(first.slice(1))
})

test('all sixteen sounds have a picture, and the one that plays is marked', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('motorblock.place', 'sounds'))
  await page.goto('/app')
  await expect(page.locator('.sounds-grid button')).toHaveCount(16)
  for (const name of ['Engine', 'Meow', 'Purr', 'Hiss', 'Toot']) {
    const sound = page.getByRole('button', { name, exact: true })
    await sound.click()
    await expect(sound).toHaveClass(/is-active/)
  }
  await expect(page.locator('.sounds-grid .is-active')).toHaveCount(0, { timeout: 10_000 })
  await expect(page.getByText(/not on the hub/)).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('leaving while recording drops the take and lets go of the microphone', async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('motorblock.place'))
      localStorage.setItem('motorblock.place', 'sounds')
    const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
    navigator.mediaDevices.getUserMedia = async (c) => {
      const stream = await real(c)
      ;(window as never as { mics: MediaStream[] }).mics ??= []
      ;(window as never as { mics: MediaStream[] }).mics.push(stream)
      return stream
    }
  })
  await page.goto('/app')
  // A double tap starts one take, not two.
  const record = page.getByRole('button', { name: 'Record', exact: true })
  await record.evaluate((b: HTMLElement) => {
    b.click()
    b.click()
  })
  await expect(page.getByText(/I’m listening/)).toBeVisible()
  await page.waitForTimeout(400)
  await back(page)
  await expect
    .poll(() =>
      page.evaluate(() =>
        (window as never as { mics: MediaStream[] }).mics.map((m) =>
          m.getTracks().map((t) => t.readyState),
        ),
      ),
    )
    .toEqual([['ended']])
  await openSounds(page)
  await expect(page.getByText('Tap Record and make a noise!')).toBeVisible()
})

test('a blocked microphone says what to do, without the browser’s own words', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('motorblock.place', 'sounds')
    let first = true
    navigator.mediaDevices.getUserMedia = async () => {
      const name = first ? 'NotAllowedError' : 'NotReadableError'
      first = false
      throw new DOMException('raw browser text', name)
    }
  })
  await page.goto('/app')
  const record = page.getByRole('button', { name: 'Record', exact: true })
  await record.click()
  await expect(page.getByRole('alert')).toContainText('The microphone is blocked')
  await record.click()
  await expect(page.getByRole('alert')).toContainText('Recording did not work')
  await expect(page.getByText('raw browser text')).toHaveCount(0)
})
