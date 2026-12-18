// Moves that model blocks share: to a calibrated position, for a time, or against a stop.
// Positions are in the model's degrees, counted from the calibration's zero; `dir` turns
// them into the motor's own degrees. Pure, no DOM.
import {
  modelMoveTimeoutMs,
  QUICK_TIMEOUT_MS,
  START_TIMEOUT_MS,
  type RunContext,
} from '../../program/blocks'
import { motorZero } from '../zero'

export type MotorLetter = 'A' | 'B' | 'C' | 'D'

/** A motor of a model: its port, its direction and how hard it may push (0..100). */
export interface ModelMotor {
  letter: MotorLetter
  /** 1 if the model's positive degrees are the motor's own positive degrees, else -1. */
  dir: 1 | -1
  maxPower?: number
}

/** A motor that has not moved for this long after its start is blocked. */
const STALL_GRACE_MS = 600
const STALL_MS = 300
const POLL_MS = 50

/** Resolves once a motor has started and then stands still (it is there, or it is blocked). */
async function standsStill(ctx: RunContext, letter: MotorLetter, graceMs = STALL_GRACE_MS) {
  await ctx.sleep(graceMs)
  for (let still = 0; still < STALL_MS; still += POLL_MS) {
    // Any movement counts: at 1 % a motor is slow, not blocked.
    if ((ctx.sensor().motorSpeed?.[letter] ?? 0) !== 0) still = -POLL_MS
    await ctx.sleep(POLL_MS)
  }
}

/**
 * Goes to a position at a speed, then brakes, so a move that ends against a stop does not keep
 * pushing. Ends early when the motor is blocked.
 */
export async function moveToPosition(
  ctx: RunContext,
  motor: ModelMotor,
  position: number,
  speed: number,
): Promise<void> {
  const port = ctx.motorPort(motor.letter)
  if (port === null) return
  const dev = ctx.hub.ports.value.get(port)
  const from = dev?.kind === 'motor' ? dev.position : 0
  const target = Math.round(motorZero(motor.letter) + position * motor.dir)
  const sp = Math.max(1, Math.abs(speed))
  ctx.check()
  if (Math.abs(target - from) >= 2)
    await Promise.race([
      ctx.command(
        ctx.hub.goTo(port, target, sp, motor.maxPower),
        modelMoveTimeoutMs(target - from, sp),
      ),
      standsStill(ctx, motor.letter),
    ])
  await brakeMotor(ctx, motor)
}

/** Runs for a time at a signed speed (in the model's direction), then brakes. */
export async function moveForTime(
  ctx: RunContext,
  motor: ModelMotor,
  seconds: number,
  speed: number,
): Promise<void> {
  const port = ctx.motorPort(motor.letter)
  if (port === null) return ctx.sleep(seconds * 1000)
  const ms = Math.round(seconds * 1000)
  ctx.check()
  await ctx.command(
    ctx.hub.runForTime(port, ms, speed * motor.dir, undefined, motor.maxPower),
    ms + 1000,
  )
}

/** Starts a motor at a signed speed and lets it run; 0 brakes. */
export async function runMotor(ctx: RunContext, motor: ModelMotor, speed: number): Promise<void> {
  if (Math.round(speed) === 0) return brakeMotor(ctx, motor)
  const port = ctx.motorPort(motor.letter)
  if (port === null) return
  ctx.check()
  await ctx.command(ctx.hub.run(port, speed * motor.dir, motor.maxPower), START_TIMEOUT_MS)
}

/** Runs at a speed until the motor is blocked: at least `minS`, at most `maxS` seconds. */
export async function pushUntilBlocked(
  ctx: RunContext,
  motor: ModelMotor,
  speed: number,
  minS: number,
  maxS: number,
): Promise<void> {
  await runMotor(ctx, motor, speed)
  await Promise.race([standsStill(ctx, motor.letter, minS * 1000), ctx.sleep(maxS * 1000)])
}

export async function brakeMotor(ctx: RunContext, motor: ModelMotor): Promise<void> {
  const port = ctx.motorPort(motor.letter)
  if (port === null) return
  ctx.check()
  await ctx.command(ctx.hub.brake(port), QUICK_TIMEOUT_MS)
}

/** Where a motor is now, in the model's degrees from the calibrated zero. */
export function motorPosition(ctx: RunContext, motor: ModelMotor): number {
  const raw = ctx.sensor().motorDeg?.[motor.letter] ?? 0
  return (raw - motorZero(motor.letter)) * motor.dir
}
