// Motor positions a calibration marked as "home" (for example a head looking straight ahead).
// Model blocks move to positions relative to it. Pure, no DOM.
import type { PortLetter } from './types'

const zeros = new Map<PortLetter, number>()

/** Remembers a motor's encoder position as its home position. */
export function setMotorZero(port: PortLetter, position: number): void {
  zeros.set(port, Math.round(position))
}

/** True once a home was set for the port (since the hub connected). */
export const hasMotorZero = (port: PortLetter): boolean => zeros.has(port)

/** The home position set by the last calibration, or 0 (where the motor was at power-on). */
export const motorZero = (port: PortLetter): number => zeros.get(port) ?? 0

/** Forgets every home position (the hub was switched off, so the encoders restart at 0). */
export function clearMotorZeros(): void {
  zeros.clear()
}
