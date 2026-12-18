import { expect, it } from 'vitest'
import { isAnswer, newSum } from './sum'

it('is never an easy sum, and never the same answer twice in a row', () => {
  let last = newSum()
  for (let i = 0; i < 2000; i++) {
    const next = newSum(last)
    for (const n of [next.a, next.b]) {
      expect(n).toBeGreaterThanOrEqual(3)
      expect(n).toBeLessThanOrEqual(9)
    }
    expect(next.a * next.b).toBeGreaterThanOrEqual(24)
    expect(next.a * next.b).not.toBe(last.a * last.b)
    last = next
  }
  expect(newSum(undefined, () => 0)).toEqual({ a: 3, b: 8 })
  expect(newSum(undefined, () => 0.9999)).toEqual({ a: 9, b: 9 })
})

it('takes only the right number', () => {
  const sum = { a: 6, b: 7 }
  expect(isAnswer(sum, '42')).toBe(true)
  expect(isAnswer(sum, ' 42 ')).toBe(true)
  for (const no of ['', ' ', '41', '4 2', '42.0', '4e1', 'x']) expect(isAnswer(sum, no)).toBe(false)
})
