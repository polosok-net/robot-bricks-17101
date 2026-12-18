// Moves for the models that drive on two hub motors (A and B): turning on the spot and curves
// by motor degrees, which no basic block can do (they turn A and B the same way). Each reaches
// the hub only through its RunContext. Pure, no DOM.
import { EndState } from '../../lwp3/constants'
import {
  degreesTimeoutMs,
  type BlockDef,
  type ParamDef,
  type RunContext,
} from '../../program/blocks'

/** One motor's part of a move: speed in % (its sign is the direction) and motor degrees. */
export interface Leg {
  speed: number
  degrees: number
}

/**
 * Runs A and B by their own degrees at the same time (for example opposite ways to turn on the
 * spot) and resolves when both report their end. Each ends braked.
 */
export async function tankDegrees(ctx: RunContext, a: Leg, b: Leg): Promise<void> {
  const parts: Promise<boolean>[] = []
  for (const [letter, leg] of [
    ['A', a],
    ['B', b],
  ] as const) {
    const deg = Math.round(Math.abs(leg.degrees))
    if (deg === 0 || leg.speed === 0) continue
    const port = ctx.motorPort(letter)
    if (port === null) continue
    ctx.check()
    parts.push(
      ctx.command(
        ctx.hub.runForDegrees(port, deg, leg.speed, EndState.Brake),
        degreesTimeoutMs(deg, leg.speed),
      ),
    )
  }
  await Promise.all(parts)
}

/** How a two-motor model turns on the spot. */
export interface SpinSpec {
  /** Motor degrees per degree the model turns. */
  motorDegPerDeg: number
  /** True if port A drives the model's right side (then left and right swap). */
  swapped: boolean
}

/**
 * Turns the model on the spot by `angle` degrees (sign 1 = right, -1 = left) at `speed` %:
 * the left side runs forward and the right side back for a right turn. `forward` is the speed
 * sign that drives the model forward.
 */
export function spinBy(
  ctx: RunContext,
  spec: SpinSpec,
  sign: 1 | -1,
  angle: number,
  speed: number,
  forward: number,
): Promise<void> {
  const deg = Math.abs(angle) * spec.motorDegPerDeg
  const left = { speed: sign * speed * forward, degrees: deg }
  const right = { speed: -sign * speed * forward, degrees: deg }
  return spec.swapped ? tankDegrees(ctx, right, left) : tankDegrees(ctx, left, right)
}

/** A turn block: a fixed angle, or the block's `degrees` param when `angle` is null. */
export function spinBlock(
  type: string,
  iconId: string,
  spec: SpinSpec,
  forward: number,
  sign: 1 | -1,
  speed: number,
  angle: number | null,
  params: readonly ParamDef[] = [],
): BlockDef {
  return {
    type,
    category: 'model',
    iconId,
    params,
    isTrigger: false,
    run: (ctx, p) => spinBy(ctx, spec, sign, angle ?? Number(p.degrees ?? 90), speed, forward),
  }
}
