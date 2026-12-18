// Tray entries of an activity: block types, some with a limit on how many can be placed.
import type { PaletteEntry } from './types'

/** A limited tray entry. */
export const limited = (type: string, limit: number): PaletteEntry => ({ type, limit })

export const entryType = (e: PaletteEntry): string => (typeof e === 'string' ? e : e.type)

/** The block types of a palette, in tray order. */
export const paletteTypes = (palette: readonly PaletteEntry[]): string[] => palette.map(entryType)

/** The limits of a palette by block type (unlimited types are absent). */
export function paletteLimits(palette: readonly PaletteEntry[]): Record<string, number> {
  const out: Record<string, number> = {}
  for (const e of palette) if (typeof e !== 'string') out[e.type] = e.limit
  return out
}

/** A palette with limits on some of its types (tray order kept). */
export const withLimits = (
  types: readonly string[],
  limits: Readonly<Record<string, number>>,
): PaletteEntry[] =>
  types.map((type) => (limits[type] === undefined ? type : limited(type, limits[type])))
