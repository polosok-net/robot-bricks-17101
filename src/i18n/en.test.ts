import { expect, it } from 'vitest'
import { en, enLinks, enStart } from './en'

it('the words on screen use the new name and plain dashes', () => {
  for (const [key, text] of Object.entries({ ...en, ...enStart, ...enLinks }))
    expect(text, key).not.toMatch(/motorblock|—/i)
})
