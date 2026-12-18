import { describe, expect, it } from 'vitest'
import { EYES, LEGS, TAIL } from './cat'
import { BELT, GRIP, SPINNER } from './factory'
import { STRUM_BAR } from './guitar'
import { DRIVE_DIRECTION, HEAD } from './robot'
import { ARM, LEFT_WHEEL, RIGHT_WHEEL } from './rover'
import { PROPELLER, WHEEL_LEFT, WHEEL_RIGHT } from './starter'

describe('motor directions', () => {
  // Plain numbers on purpose: the other tests use the constants and pass with either sign.
  // The factory's were checked on a real hub. A model that turns the wrong way there: check first
  // that it is built as in the book.
  it.each(
    Object.entries({
      ...{ BELT, GRIP, SPINNER, EYES, TAIL, LEGS, STRUM_BAR, HEAD, ARM },
      ...{ LEFT_WHEEL, RIGHT_WHEEL, WHEEL_LEFT, WHEEL_RIGHT, PROPELLER },
      TRACKS: { dir: DRIVE_DIRECTION },
    }),
  )('%s: positive is the motor’s own positive direction', (_, motor) => {
    expect(motor.dir).toBe(1)
  })
})
