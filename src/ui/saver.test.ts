import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createSaver } from './saver'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

it('writes the first change at once, and fast ones after it together', () => {
  const written: number[] = []
  const s = createSaver<number>((n) => written.push(n))
  s.save(1)
  expect(written).toEqual([1])
  for (let n = 2; n < 50; n++) s.save(n)
  expect(written).toEqual([1])
  vi.advanceTimersByTime(100)
  expect(written).toEqual([1, 49])
  s.save(50)
  s.flush()
  expect(written).toEqual([1, 49, 50])
  vi.advanceTimersByTime(1000)
  expect(written).toEqual([1, 49, 50])
  s.save(51)
  expect(written).toEqual([1, 49, 50, 51])
})

it('keeps writing while changes keep coming', () => {
  const write = vi.fn()
  const s = createSaver<number>(write)
  for (let n = 0; n < 100; n++) {
    s.save(n)
    vi.advanceTimersByTime(10)
  }
  expect(write.mock.calls.length).toBeGreaterThan(8)
  vi.advanceTimersByTime(100)
  expect(write).toHaveBeenLastCalledWith(99)
})

it('forgets what a deleted program still had to save', () => {
  const write = vi.fn()
  const s = createSaver<number>(write)
  s.save(1)
  s.save(2)
  s.drop()
  vi.advanceTimersByTime(1000)
  s.flush()
  expect(write).toHaveBeenCalledExactlyOnceWith(1)
})
