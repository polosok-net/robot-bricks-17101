// Self-calibration: a motor runs gently into its end stop, and the place where it stops gets a
// known position. Every later move counts from there.
import type { MoveHub } from '../hub/moveHub'
import { EndState } from '../lwp3/constants'
import { modelMoveTimeoutMs, PORT_IDS } from '../program/blocks'
import type { AutoMove } from './types'
import { setMotorZero } from './zero'

/** The motor settles (and the hub reports where) before its position is read. */
const SETTLE_MS = 200

export type CalibrationResult = 'ok' | 'blocked' | 'stopped'

/**
 * Runs the moves one after another. Resolves 'blocked' when a check fails (a motor did not get
 * far enough), and 'stopped' when the hub went away, a motor is missing or `alive` turned false.
 * Always ends with the motors braked.
 */
export async function autoCalibrate(
  hub: MoveHub,
  moves: readonly AutoMove[],
  alive: () => boolean = () => true,
): Promise<CalibrationResult> {
  const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
  const within = (p: Promise<boolean>, ms: number) =>
    Promise.race([p.catch(() => false), sleep(ms)])
  const used = new Set<number>()
  try {
    for (const m of moves) {
      const port = PORT_IDS[m.port] ?? 0
      const ready = () => alive() && hub.status.value === 'connected'
      const position = () => {
        const dev = hub.ports.value.get(port)
        return dev?.kind === 'motor' ? dev.position : null
      }
      if (!ready() || position() === null) return 'stopped'
      used.add(port)
      const ms = m.seconds * 1000
      await within(hub.runForTime(port, ms, m.speed * m.dir, EndState.Brake, m.maxPower), ms + 1000)
      await sleep(SETTLE_MS)
      const at = position()
      if (!ready() || at === null) return 'stopped'
      const zero = at - m.dir * m.stopIs
      setMotorZero(m.port, zero)
      const goTo = async (pos: number, speed: number) => {
        const target = Math.round(zero + m.dir * pos)
        const far = target - (position() ?? target)
        await within(hub.goTo(port, target, speed), modelMoveTimeoutMs(far, speed))
        await sleep(SETTLE_MS)
      }
      if (m.check) {
        await goTo(m.check.goTo, m.check.speed)
        const p = position()
        if (!ready() || p === null) return 'stopped'
        if ((p - zero) * m.dir < m.check.atLeast) return 'blocked'
      }
      if (m.rest) await goTo(m.rest.goTo, m.rest.speed)
      if (!ready()) return 'stopped'
    }
    return 'ok'
  } finally {
    if (hub.status.value === 'connected')
      for (const port of used) void hub.brake(port).catch(() => false)
  }
}
