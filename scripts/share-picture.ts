// Draws public/share.png, the picture that link previews show: the top of the start page itself.
// Run it by hand after a change to the page: npm run build && node scripts/share-picture.ts
import { chromium } from '@playwright/test'
import { preview } from 'vite'

await preview({ preview: { port: 4199 } })
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
await page.goto('http://localhost:4199/')
await page.addStyleTag({
  content: `
    main > :not(.st-hero), .st-early, .st-actions, .st-foot { display: none !important }
    .st-page { max-width: none; padding: 34px 56px }
    .st-top { margin-bottom: 4px }
    .rb-logo { font-size: 34px }
    .rb-logo svg { width: 46px; height: 46px }
    h1 { font-size: 52px }
    .st-hero { grid-template: 'title scene' 1fr 'lead scene' 1fr / 1fr 500px; column-gap: 40px }
    .st-hero .st-lead { font-size: 26px }
    .st-scene .rb-picture { height: 270px }`,
})
await page.evaluate(() => document.fonts.ready.then(() => undefined))
await page.screenshot({ path: 'public/share.png' })
await browser.close()
process.exit() // the server would wait for its last connections
