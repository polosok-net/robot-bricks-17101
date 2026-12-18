/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs'
import preact from '@preact/preset-vite'
import { defineConfig, runnerImport, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import pkg from './package.json' with { type: 'json' }
import { CODE_IS_PUBLIC, CODE_URL, COFFEE_URL } from './src/site.ts'

/** `vite build --mode test-links-on`: both links on, with a made-up number. Only for the tests. */
const TEST_MODE = 'test-links-on'

interface LinksModule {
  makeLinks(has: { code: string | null; coffee: string | null; stars: number | null }): unknown
  countStars(code: string): Promise<number | null>
}
async function links(building: boolean, mode: string) {
  const { module } = await runnerImport<LinksModule>('/src/ui/links.ts', { configFile: false })
  if (mode === TEST_MODE)
    return module.makeLinks({ code: CODE_URL, coffee: 'https://example.com/coffee', stars: 1234 })
  const code = CODE_IS_PUBLIC ? CODE_URL : null
  const stars = code && building ? await module.countStars(code) : null
  return module.makeLinks({ code, coffee: COFFEE_URL, stars })
}

/** Writes the start page and the head into index.html: see src/ui/start/build.tsx. */
const startPage = (links: unknown): Plugin => ({
  name: 'start-page',
  transformIndexHtml: {
    order: 'pre',
    async handler(html) {
      const { module } = await runnerImport<{
        fillIndexHtml(html: string, links: unknown): string
      }>('/src/ui/start/build.tsx', { configFile: false, plugins: [preact()] })
      return module.fillIndexHtml(html, links)
    },
  },
})

/**
 * In the service worker and the code that registers it. These are put in after the bundle is
 * made, so the plugin below can't see them. A test checks that no Workbox part is missing.
 */
const ALSO_INSIDE = [
  'vite-plugin-pwa',
  'workbox-core',
  'workbox-precaching',
  'workbox-routing',
  'workbox-strategies',
]

/** Writes licences.txt: the licence of every package that is in the built app. */
const licences = (): Plugin => ({
  name: 'licences',
  generateBundle(_, bundle) {
    const names = new Set(ALSO_INSIDE)
    const ids = Object.values(bundle).flatMap((f) => (f.type === 'chunk' ? f.moduleIds : []))
    for (const id of ids) {
      const name = /.*\/node_modules\/((?:@[^/]+\/)?[^/]+)\//.exec(id)?.[1]
      if (name) names.add(name)
    }
    const read = (name: string, file: string) =>
      readFileSync(new URL(`./node_modules/${name}/${file}`, import.meta.url), 'utf8')
    const parts = [...names].sort().map((name) => {
      const { version, license } = JSON.parse(read(name, 'package.json')) as typeof pkg
      return `${name} ${version} (${license})\n\n${read(name, 'LICENSE').trim()}`
    })
    const intro =
      'Robot Bricks is built with the open-source packages below. Thank you to everybody who ' +
      'made them!\nThe font is Andika: its licence is in /fonts/OFL.txt.'
    // The mark at the start tells browsers that this is UTF-8.
    const source = `\uFEFF${[intro, ...parts].join(`\n\n${'-'.repeat(80)}\n\n`)}\n`
    this.emitFile({ type: 'asset', fileName: 'licences.txt', source })
  },
})

export default defineConfig(async ({ command, mode }) => {
  const on = await links(command === 'build', mode)
  return {
    define: { __APP_VERSION__: JSON.stringify(pkg.version), __LINKS__: JSON.stringify(on) },
    plugins: [
      preact(),
      startPage(on),
      licences(),
      VitePWA({
        registerType: 'prompt',
        includeAssets: ['icons/*.svg', 'icons/*.png', 'sounds/*'],
        manifest: {
          name: 'Robot Bricks',
          short_name: 'Robot Bricks',
          description:
            'Remote control and coding for the LEGO® BOOST Move Hub, in the browser. Unofficial hobby project, not affiliated with the LEGO Group.',
          theme_color: '#dfe9ee',
          background_color: '#dfe9ee',
          id: '/', // as before /app existed, so an installed app stays the same one
          start_url: '/app',
          display: 'standalone',
          orientation: 'landscape',
          icons: [
            { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
            { src: 'icons/icon.svg', sizes: 'any', type: 'image/svg+xml' },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,svg,png,mp3,m4a,ogg,woff2}', 'licences.txt'],
          globIgnores: ['share.png'], // only link previews ask for it
          // Every address opens the app, except those of files, such as /robots.txt.
          navigateFallbackDenylist: [/^\/[^?]*\.[^/?]+(\?|$)/],
        },
      }),
    ],
    test: {
      testTimeout: 20_000, // long simulated runs are slow on a busy machine
      environment: 'jsdom',
      include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
      setupFiles: ['src/test-setup.ts'],
    },
  }
})
