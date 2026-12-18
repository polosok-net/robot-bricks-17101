import { describe, expect, it } from 'vitest'
import { loudness } from './micLevel'

const tone = (a: number) => Array.from({ length: 1024 }, (_, i) => a * Math.sin(i / 3))

describe('microphone loudness', () => {
  it('goes from 0 for silence to 10 for a shout', () => {
    expect(loudness(tone(0))).toBe(0)
    expect(loudness(tone(0.002))).toBe(0)
    expect(loudness(tone(0.05))).toBeGreaterThan(2)
    expect(loudness(tone(0.05))).toBeLessThan(7)
    expect(loudness(tone(0.9))).toBe(10)
  })
})
