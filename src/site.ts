// The public address, and the switches for "the code is open" and "buy me a coffee". Used while
// building; the app itself works at any address and never asks for this one.

/** The one public address: the canonical link, the sitemap and the share picture use it. */
export const SITE_URL = 'https://robot-bricks.pages.dev'

/**
 * Turn this on when the public repository is open, not before: a link to a private one fails.
 * It adds the links, the star button and the section about the code to the start page, and the
 * star button to For grown-ups. The build then asks GitHub for the number of stars.
 */
export const CODE_IS_PUBLIC: boolean = false
export const CODE_URL = 'https://github.com/polosok-net/robot-bricks-17101'

/**
 * The address of the "Buy me a coffee" page, such as 'https://buymeacoffee.com/your-name'. While
 * it is null the app says nothing about it. With an address, the start page and For grown-ups get a
 * plain link to it.
 */
export const COFFEE_URL: string | null = null
