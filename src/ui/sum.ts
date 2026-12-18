export interface Sum {
  a: number
  b: number
}

/** Small products, such as 3 × 4, are the ones a child knows first. */
const EASY_BELOW = 24
const SUMS: readonly Sum[] = [3, 4, 5, 6, 7, 8, 9]
  .flatMap((a) => [3, 4, 5, 6, 7, 8, 9].map((b) => ({ a, b })))
  .filter(({ a, b }) => a * b >= EASY_BELOW)

/** A multiplication for a grown-up, with another answer than the one before. */
export function newSum(before?: Sum, random = Math.random): Sum {
  const others = SUMS.filter(({ a, b }) => !before || a * b !== before.a * before.b)
  return others[Math.floor(random() * others.length)]!
}

export const isAnswer = ({ a, b }: Sum, text: string) =>
  /^\d+$/.test(text.trim()) && Number(text) === a * b
