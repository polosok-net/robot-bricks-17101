import { expect, it, vi } from 'vitest'
import { countStars, makeLinks } from './links'

const CODE = 'https://github.com/someone/something'
const answers = (body: unknown, ok = true) =>
  vi.fn(() => Promise.resolve({ ok, json: () => Promise.resolve(body) } as Response))

it('asks GitHub once for the number of stars, and not for long', async () => {
  const ask = answers({ stargazers_count: 12 })
  expect(await countStars(CODE, ask)).toBe(12)
  const [url, init] = ask.mock.calls[0] as unknown as [string, RequestInit]
  expect(url).toBe('https://api.github.com/repos/someone/something')
  expect(init.signal).toBeInstanceOf(AbortSignal)
})

it('goes on without the number when GitHub does not give one', async () => {
  for (const ask of [
    answers({ message: 'Not Found' }, false),
    answers({}),
    answers(null),
    answers({ stargazers_count: 'many' }),
    answers({ stargazers_count: -1 }),
    vi.fn(() => Promise.reject(new TypeError('fetch failed'))),
    vi.fn(() => Promise.reject(new DOMException('slow', 'TimeoutError'))),
  ])
    expect(await countStars(CODE, ask)).toBeNull()
})

it('is nothing at all when both are off', () => {
  expect(makeLinks({ code: null, coffee: null })).toBeNull()
  expect(makeLinks({ code: null, coffee: null, stars: 5 })).toBeNull()
})
