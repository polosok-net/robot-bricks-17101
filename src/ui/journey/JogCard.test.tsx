import { render } from 'preact'
import { act } from 'preact/test-utils'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { t } from '../../i18n'
import type { JogCalibration } from '../../journey/types'
import { clearMotorZeros, hasMotorZero } from '../../journey/zero'
import { Port } from '../../lwp3/constants'
import { connectSim, hub, simHub } from '../../state'
import { JogCard } from './JogCard'

const cal: JogCalibration = {
  titleKey: 'calibrate.part.gripper',
  textKey: 'calibrate.hold',
  port: 'D',
  upSpeed: 30,
  upKey: 'calibrate.up',
  downKey: 'calibrate.down',
  setsZero: true,
}
let root: HTMLElement
const done = vi.fn()
const button = (label: string) =>
  root.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)
const motor = () => simHub.value!.motor(Port.D)
const key = (type: string) =>
  act(() => {
    button(t('calibrate.up'))!.dispatchEvent(
      new KeyboardEvent(type, { key: 'Enter', bubbles: true, cancelable: true }),
    )
  })

beforeEach(() => {
  done.mockClear()
  clearMotorZeros()
  root = document.body.appendChild(document.createElement('div'))
})
afterEach(async () => {
  act(() => render(null, root))
  root.remove()
  await hub.disconnect()
})

test('the motor moves only while the button is held, and Done keeps its place', async () => {
  await connectSim()
  act(() => render(<JogCard cal={cal} onDone={done} />, root))
  await key('keydown')
  await vi.waitFor(() => expect(motor().speed).toBeGreaterThan(0))
  await key('keyup')
  await vi.waitFor(() => expect(motor().speed).toBe(0))
  await act(async () => button(t('calibrate.ready'))!.click())
  expect(done).toHaveBeenCalledOnce()
  expect(hasMotorZero('D')).toBe(true)
})

test('a held motor stops when the card goes away', async () => {
  await connectSim()
  act(() => render(<JogCard cal={cal} onDone={done} />, root))
  await key('keydown')
  await vi.waitFor(() => expect(motor().speed).toBeGreaterThan(0))
  act(() => render(null, root))
  await vi.waitFor(() => expect(motor().speed).toBe(0))
})

test('without a hub there is nothing to hold, only Connect and Skip', () => {
  act(() => render(<JogCard cal={cal} onDone={done} />, root))
  expect(button(t('calibrate.up'))).toBeNull()
  expect(button(t('calibrate.goConnect'))).not.toBeNull()
  button(t('calibrate.skip'))!.click()
  expect(done).toHaveBeenCalledOnce()
})
