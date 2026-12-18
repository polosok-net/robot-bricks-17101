// Playwright's settings for the README's screenshots: see screenshots.ts.
import { defineConfig } from '@playwright/test'

const PORT = 4179

export default defineConfig({
  testDir: '.',
  testMatch: 'screenshots.ts',
  outputDir: '../test-results/screenshots',
  snapshotPathTemplate: '../docs/screenshots/{arg}{ext}',
  // A picture that differs less than this is kept, so nothing is committed for a few soft edges.
  expect: { toHaveScreenshot: { maxDiffPixels: 100 } },
  use: {
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 1180, height: 820 }, // an iPad
    serviceWorkers: 'block', // or the message that it works offline lies over the screen
    launchOptions: { args: ['--mute-audio'] },
  },
  webServer: {
    command: `npm run build && npm run preview -- --port ${PORT} --strictPort --bypass-lock`,
    cwd: '..',
    port: PORT,
    timeout: 120_000,
  },
})
