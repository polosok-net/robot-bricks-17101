import { describe, expect, it } from 'vitest'
import { isSynthSound, PICKER_SYNTH, renderSynth, SYNTH_SOUNDS } from './synth'

describe('synth sounds', () => {
  it('renders every sound as finite, audible samples within range', () => {
    for (const id of SYNTH_SOUNDS) {
      const s = renderSynth(id, 8000)
      expect(s.length, id).toBeGreaterThan(800)
      expect(s.length, id).toBeLessThan(8000 * 12)
      let peak = 0
      for (const v of s) {
        expect(Number.isFinite(v), id).toBe(true)
        peak = Math.max(peak, Math.abs(v))
      }
      expect(peak, id).toBeGreaterThan(0.3)
      expect(peak, id).toBeLessThanOrEqual(0.81)
    }
  })

  it('renders the same samples every time', () => {
    const a = renderSynth('purr', 8000)
    const b = renderSynth('purr', 8000)
    expect(Array.from(a.slice(0, 500))).toEqual(Array.from(b.slice(0, 500)))
  })

  it('knows its own ids and leaves others alone', () => {
    expect(isSynthSound('meow')).toBe(true)
    expect(isSynthSound('beep')).toBe(false)
    for (const id of PICKER_SYNTH) expect(isSynthSound(id)).toBe(true)
  })
})
