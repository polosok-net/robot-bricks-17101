// The stamp on a recording: a shape on a colour, so a child who cannot read finds it again.
export const STAMP_SHAPES = [
  'moon',
  'triangle',
  'drop',
  'star',
  'heart',
  'cloud',
  'leaf',
  'flower',
] as const
export const STAMP_COLORS = ['lilac', 'orange', 'sky', 'lime', 'sun', 'pink'] as const

export interface Stamp {
  shape: (typeof STAMP_SHAPES)[number]
  color: (typeof STAMP_COLORS)[number]
}

/** True for a stamp this version of the app can draw. */
export function isStamp(s: unknown): s is Stamp {
  const v = s as Stamp | null | undefined
  return !!v && STAMP_SHAPES.includes(v.shape) && STAMP_COLORS.includes(v.color)
}

/** The first of the least used ones. */
function leastUsed<T>(all: readonly T[], used: (v: T) => number): T {
  return all.reduce((best, v) => (used(v) < used(best) ? v : best))
}

/** A stamp for a new recording: as different as possible from those already `taken`. */
export function nextStamp(taken: readonly Stamp[]): Stamp {
  const count = (f: (s: Stamp) => boolean) => taken.filter(f).length
  const shape = leastUsed(STAMP_SHAPES, (v) => count((s) => s.shape === v))
  // First never the same pair twice, then the colour that is seen least.
  const color = leastUsed(
    STAMP_COLORS,
    (v) => count((s) => s.shape === shape && s.color === v) * 1000 + count((s) => s.color === v),
  )
  return { shape, color }
}
