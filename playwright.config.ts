import { defineConfig, devices } from '@playwright/test'

// Another port keeps two copies of the project from testing each other's build.
const PORT = Number(process.env.E2E_PORT ?? 4173)
const ORIGIN = `http://localhost:${PORT}`
/** The same app with the star on GitHub and the coffee turned on: see e2e/links.spec.ts. */
export const LINKS_ON_PORT = PORT + 1

/** Somebody who has pressed Start, and whose grown-up has opened every model for good. */
const STORED = [
  { name: 'motorblock.start', value: 'done' },
  ...['cat', 'guitar', 'rover', 'robot'].map((id) => ({
    name: `motorblock.testingOk.${id}`,
    value: 'yes',
  })),
]

export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  // GitHub's runner has two cores and is slower: one more try for a drag that came too early,
  // reported as flaky. The list names each test that fails.
  ...(process.env.CI ? { workers: 2, retries: 1, reporter: 'list' as const } : {}),
  use: {
    baseURL: ORIGIN,
    // On GitHub: what happened in a test that failed, uploaded with the results.
    trace: process.env.CI ? 'retain-on-failure' : 'off',
    // The app is at /app. start.spec.ts is about a first visit, testing.spec.ts about the question
    // before a model that is still being tested.
    storageState: {
      cookies: [],
      origins: [
        {
          origin: ORIGIN,
          localStorage: STORED,
        },
      ],
    },
  },
  webServer: [
    {
      command: `npm run build && npm run preview -- --port ${PORT} --strictPort --bypass-lock`,
      port: PORT,
      reuseExistingServer: true,
      timeout: 120_000,
    },
    {
      // Vite allows one preview of a project at a time, unless told otherwise.
      command: `npx vite build --mode test-links-on --outDir dist-links-on && npm run preview -- --outDir dist-links-on --port ${LINKS_ON_PORT} --strictPort --bypass-lock`,
      port: LINKS_ON_PORT,
      reuseExistingServer: true,
      timeout: 120_000,
    },
  ],
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: {
          args: [
            '--mute-audio', // the app plays sounds; keep the machine quiet
            '--use-fake-ui-for-media-stream',
            '--use-fake-device-for-media-stream',
          ],
        },
        permissions: ['microphone'],
      },
    },
  ],
})
