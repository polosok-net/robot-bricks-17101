import { render } from 'preact'
import { act } from 'preact/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { t } from '../../i18n'
import { MODEL_PACKS } from '../../journey/packs'
import { factoryCalibration, gripperCalibration } from '../../journey/models/factory'
import { fullCalibration } from '../../journey/models/cat'
import { headCalibration } from '../../journey/models/robot'
import type { AutoCalibration, ModelPack } from '../../journey/types'
import { Port } from '../../lwp3/constants'
import { connectSim, hub, simHub } from '../../state'
import { portraitBlocked } from '../orientation'
import { GetReady } from './GetReady'

let root: HTMLElement
let done: ReturnType<typeof vi.fn<() => void>>
let back: ReturnType<typeof vi.fn<() => void>>
const pack = (id: string) => MODEL_PACKS.find((p) => p.id === id)!
const show = (p: ModelPack, cal: AutoCalibration) =>
  act(() => render(<GetReady pack={p} cal={cal} onDone={done} onBack={back} />, root))
const state = () => root.querySelector<HTMLElement>('[data-ready]')!.dataset.ready
const button = (name: string) =>
  root.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)
const tap = (name: string) => act(async () => button(name)!.click())
const wait = (ms: number) => act(() => new Promise((r) => setTimeout(r, ms)))
const motor = (port: number) => simHub.value!.motor(port)
const until = (f: () => boolean, ms = 8000) =>
  vi.waitFor(() => act(async () => expect(f()).toBe(true)), { timeout: ms, interval: 30 })

/** The motors stand still, and nothing starts them again. */
async function expectStopped(...ports: number[]) {
  await wait(60)
  const at = ports.map((p) => motor(p).position)
  expect(ports.map((p) => motor(p).speed)).toEqual(ports.map(() => 0))
  await wait(1500)
  expect(ports.map((p) => motor(p).position)).toEqual(at)
  expect(ports.map((p) => motor(p).speed)).toEqual(ports.map(() => 0))
}

beforeEach(async () => {
  document.body.innerHTML = '<div id="root"></div>'
  root = document.getElementById('root')!
  done = vi.fn<() => void>()
  back = vi.fn<() => void>()
  await connectSim()
})
afterEach(async () => {
  act(() => render(null, root))
  portraitBlocked.value = false
  vi.restoreAllMocks()
  await hub.disconnect()
})

describe('Get ready', () => {
  it('ready: what moves, keep away, Skip or Start', async () => {
    show(pack('factory'), gripperCalibration)
    expect(state()).toBe('ready')
    expect(root.textContent).toContain('Keep your fingers away')
    expect([...root.querySelectorAll('.jr-ways li')].map((e) => e.textContent)).toEqual([
      'Up',
      'Down',
      'Up',
    ])
    expect(button('Stop')).toBeNull()
    await tap('Skip')
    expect(done).toHaveBeenCalledOnce()
    expect(motor(Port.D).position).toBe(0)
  })

  it('moving: only Stop and Back, then it is done', async () => {
    show(pack('robot'), headCalibration)
    await tap('Start')
    expect(state()).toBe('moving')
    expect(button('Stop')!.disabled).toBe(false)
    expect(button('Start')).toBeNull()
    expect(button('Skip')).toBeNull()
    await until(() => done.mock.calls.length === 1)
  })

  it('Stop stops every motor at once, and Start works again after it', async () => {
    show(pack('factory'), factoryCalibration)
    await tap('Start')
    await until(() => motor(Port.D).speed !== 0)
    await tap('Stop')
    expect(state()).toBe('ready')
    await expectStopped(Port.D, Port.B)
    expect(done).not.toHaveBeenCalled()

    await tap('Start')
    await until(() => motor(Port.D).speed !== 0)
    // The second motor, after the first one is ready.
    await until(() => motor(Port.B).speed !== 0)
    await tap('Stop')
    await expectStopped(Port.D, Port.B)
    expect(done).not.toHaveBeenCalled()
  })

  it('Start waits until the stopped run is over, so its brake cannot cut the new run', async () => {
    show(pack('cat'), fullCalibration)
    await tap('Start')
    await until(() => motor(Port.D).speed !== 0)
    await act(async () => {
      button('Stop')!.click()
      await Promise.resolve()
    })
    expect(button('Start')!.disabled).toBe(true)
    await until(() => !button('Start')!.disabled)
  })

  it.each([
    ['leaving the screen', () => act(() => render(null, root))],
    ['the "turn your phone" cover', () => act(() => void (portraitBlocked.value = true))],
    [
      'hiding the page',
      () => {
        vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
        act(() => void document.dispatchEvent(new Event('visibilitychange')))
      },
    ],
  ])('%s stops the motors', async (_, leave) => {
    show(pack('factory'), gripperCalibration)
    await tap('Start')
    await until(() => motor(Port.D).speed !== 0)
    leave()
    await expectStopped(Port.D)
    expect(done).not.toHaveBeenCalled()
  })

  it('blocked: a motor that does not get there, then Try again', async () => {
    simHub.value!.stall(Port.D, true)
    show(pack('factory'), gripperCalibration)
    await tap('Start')
    await until(() => state() === 'blocked', 18_000)
    expect(root.textContent).toContain('Something is in the way')
    expect(done).not.toHaveBeenCalled()
    simHub.value!.stall(Port.D, false)
    await tap('Try again')
    expect(state()).toBe('moving')
    await until(() => motor(Port.D).speed !== 0)
  }, 30_000)

  it('no hub: Connect or Skip, also when it goes away while it moves', async () => {
    show(pack('robot'), headCalibration)
    await tap('Start')
    await act(() => hub.disconnect())
    expect(state()).toBe('nohub')
    expect(button('Stop')).toBeNull()
    expect(button('Connect')).not.toBeNull()
    await tap('Skip')
    expect(done).toHaveBeenCalledOnce()
  })

  it('names the parts of every self-calibration', () => {
    for (const p of MODEL_PACKS)
      for (const m of p.milestones) {
        const cal = m.activity.calibration
        if (!cal) continue
        expect('auto' in cal, `${p.id} ${m.id}`).toBe(true)
        if (!('auto' in cal)) continue
        show(p, cal)
        expect(root.querySelectorAll('.jr-ways li').length, `${p.id} ${m.id}`).toBeGreaterThan(0)
        expect(root.querySelectorAll('.jr-two-way').length).toBeGreaterThan(0)
        expect(root.querySelector('.rb-pic')).not.toBeNull()
        expect(root.textContent).toContain(t(cal.textKey))
      }
  })
})
