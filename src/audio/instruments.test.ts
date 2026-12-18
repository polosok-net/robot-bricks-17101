import { describe, expect, it } from 'vitest'
import {
  CHORD_COUNT,
  instrumentId,
  INSTRUMENTS,
  isMadeSound,
  MADE_SOUNDS,
  parseInstrumentId,
  renderMadeSound,
  STYLES,
} from './instruments'

function audible(s: Float32Array | null, id: string) {
  expect(s, id).not.toBeNull()
  let peak = 0
  for (const v of s!) {
    expect(Number.isFinite(v), id).toBe(true)
    peak = Math.max(peak, Math.abs(v))
  }
  expect(s!.length, id).toBeGreaterThan(800)
  expect(s!.length, id).toBeLessThan(8000 * 12)
  expect(peak, id).toBeGreaterThan(0.3)
  expect(peak, id).toBeLessThanOrEqual(0.81)
}

describe('made instrument sounds', () => {
  it('renders every instrument in every style as finite, audible samples', () => {
    for (const inst of INSTRUMENTS)
      for (const style of STYLES)
        audible(renderMadeSound(instrumentId(inst, style, 2), 8000), `${inst} ${style}`)
  }, 30_000) // renders a lot of audio: about 3 s on an idle machine

  it('renders every fixed sound', () => {
    for (const id of MADE_SOUNDS) audible(renderMadeSound(id, 8000), id)
  })

  it('builds and reads instrument ids, clamping the chord', () => {
    expect(instrumentId('banjo', 'pick', 9)).toBe(`inst:banjo:pick:${CHORD_COUNT - 1}`)
    expect(instrumentId('bass', 'strum', null)).toBe('inst:bass:strum:open')
    expect(parseInstrumentId('inst:horn:rhythm:3')).toEqual({
      inst: 'horn',
      style: 'rhythm',
      chord: 3,
    })
    expect(parseInstrumentId('inst:kazoo:strum:1')).toBeNull()
    expect(parseInstrumentId('inst:bass:strum:7')).toBeNull()
    expect(isMadeSound('inst:acoustic:strum:open')).toBe(true)
    expect(isMadeSound('cheer')).toBe(true)
    expect(isMadeSound('beep')).toBe(false)
    expect(renderMadeSound('beep', 8000)).toBeNull()
  })

  it('plays different chords at different pitches', () => {
    const a = renderMadeSound(instrumentId('acoustic', 'strum', 0), 8000)!
    const b = renderMadeSound(instrumentId('acoustic', 'strum', 1), 8000)!
    expect(Array.from(a.slice(2000, 2400))).not.toEqual(Array.from(b.slice(2000, 2400)))
  })
})
