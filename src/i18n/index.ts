import { en, enStart, type MessageKey, type StartKey } from './en'

type Catalog = Partial<Record<MessageKey, string>>

/** Add languages here: { de: () => import('./de').then(m => m.de) } and a matching file. */
const catalogs: Record<string, Catalog> = { en }

function pickLocale(): string {
  const langs =
    typeof navigator !== 'undefined' ? (navigator.languages ?? [navigator.language]) : []
  for (const l of langs) {
    const base = l.toLowerCase().split('-')[0] ?? ''
    if (catalogs[base]) return base
  }
  return 'en'
}

const active: Catalog = catalogs[pickLocale()] ?? en

/** Translates a key, replacing {placeholders} with params. Falls back to English. */
export function t(key: MessageKey, params?: Params): string {
  return fill(active[key] ?? en[key], params)
}

type Params = Record<string, string | number>
const fill = (template: string, params: Params = {}) =>
  template.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name] ?? `{${name}}`))

/** "Cat", "Cat and Rover", "Cat, Guitar and Rover". */
export const listOf = (names: readonly string[]) =>
  names.length < 2
    ? names.join('')
    : t('list.and', { most: names.slice(0, -1).join(', '), last: names.at(-1)! })

/** The start page's own words. Only the build uses them: see `enStart`. */
export const tStart = (key: StartKey, params?: Params): string => fill(enStart[key], params)

export type { MessageKey, StartKey }
