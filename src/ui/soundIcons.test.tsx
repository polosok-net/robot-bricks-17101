import { render } from 'preact'
import { expect, it } from 'vitest'
import { BUILT_IN_SOUNDS } from '../audio/sounds'
import { PICKER_SYNTH } from '../audio/synth'
import { SoundPicture, SOUNDS } from './soundIcons'

it('has every sound a child can pick, each with a picture of its own', () => {
  expect(SOUNDS.map((s) => s.id)).toEqual([...BUILT_IN_SOUNDS, ...PICKER_SYNTH])
  const drawings = SOUNDS.map((s) => {
    const root = document.createElement('div')
    render(<SoundPicture sound={s} />, root)
    return root.querySelector('svg')!.innerHTML
  })
  expect(new Set(drawings).size).toBe(SOUNDS.length)
})
