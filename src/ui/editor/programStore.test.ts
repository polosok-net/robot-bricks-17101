import { afterEach, expect, it, vi } from 'vitest'
import { lastProgramId, setLastProgramId } from './programStore'

afterEach(() => vi.unstubAllGlobals())

it('lives without storage: no last program, and no error', () => {
  const blocked = () => {
    throw new Error('blocked')
  }
  vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked })
  expect(() => setLastProgramId('p1')).not.toThrow()
  expect(lastProgramId()).toBeNull()
})
