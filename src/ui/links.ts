// The star on GitHub and the coffee: what the start page and For grown-ups show of them. Made once
// while building (see vite.config.ts) and handed to the app as plain data, so a link that is
// switched off in src/site.ts leaves no word of itself behind in the built files.
import { enLinks } from '../i18n/en'

export interface Links {
  title: string
  free: string
  helps: string
  star: { label: string; href: string; stars: string | null; full: string } | null
  report: { question: string; label: string; href: string } | null
  coffee: { label: string; href: string } | null
}

/**
 * `code`: the address of the open code, or null while it is private. `stars`: how many it has, or
 * null when that is not known. Null when there is nothing to show at all.
 */
export function makeLinks(has: {
  code: string | null
  coffee: string | null
  stars?: number | null
}): Links | null {
  const { code, coffee } = has
  if (!code && !coffee) return null
  // None yet is no reason to say so.
  const stars = has.stars ? has.stars.toLocaleString('en') : null
  const count = stars && (has.stars === 1 ? enLinks.oneStar : enLinks.stars.replace('{n}', stars))
  return {
    title: enLinks.title,
    free: enLinks.free,
    helps: code && coffee ? enLinks.helpsBoth : code ? enLinks.helpsStar : enLinks.helpsCoffee,
    star: code ? { label: enLinks.star, href: code, stars, full: count ? `, ${count}` : '' } : null,
    report: code ? { question: enLinks.bug, label: enLinks.report, href: `${code}/issues` } : null,
    coffee: coffee ? { label: enLinks.coffee, href: coffee } : null,
  }
}

const TIMEOUT_MS = 4000

/** Asks GitHub for the number of stars, while building only. Null when it does not say. */
export async function countStars(code: string, ask: typeof fetch = fetch): Promise<number | null> {
  try {
    const repo = new URL(code).pathname
    const answer = await ask(`https://api.github.com/repos${repo}`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (!answer.ok) return null
    const { stargazers_count: n } = (await answer.json()) as { stargazers_count?: unknown }
    return typeof n === 'number' && Number.isInteger(n) && n >= 0 ? n : null
  } catch {
    return null // No network, or too slow: the page does without the number.
  }
}
