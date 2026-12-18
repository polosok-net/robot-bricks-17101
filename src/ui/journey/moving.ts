// Which motors turn, seen from their positions: for the pictures of the model that move along.
import { signal, type ReadonlySignal } from '@preact/signals'
import { useEffect, useMemo } from 'preact/hooks'
import type { PortLetter } from '../../journey/types'
import { PORT_IDS } from '../../program/blocks'
import type { Runtime } from '../../program/runtime'
import { hub } from '../../state'

const LETTERS: readonly PortLetter[] = ['A', 'B', 'C', 'D']
const LOOK_MS = 150
/** A part stands still once its motor has not turned for this long. */
const STILL_MS = 450
const TURN_DEG = 2

export interface Moving {
  /** The ports whose motors turn now, while the blocks run. */
  now: ReadonlySignal<ReadonlySet<string>>
  /** The ports whose motors have turned since `restart`. */
  since(): ReadonlySet<string>
  restart(): void
}

export function useMoving(runtime: Runtime): Moving {
  const { moving, now, seen } = useMemo(() => {
    const now = signal<ReadonlySet<string>>(new Set())
    const seen = new Set<string>()
    const moving: Moving = { now, since: () => new Set(seen), restart: () => seen.clear() }
    return { moving, now, seen }
  }, [])
  const running = runtime.running.value
  useEffect(() => {
    if (!running) return
    const last = new Map<string, { at: number; time: number }>()
    const look = () => {
      const time = Date.now()
      const next = LETTERS.filter((x) => {
        const dev = hub.ports.peek().get(PORT_IDS[x] ?? -1)
        if (dev?.kind !== 'motor') return false
        const was = last.get(x)
        if (!was || Math.abs(dev.position - was.at) >= TURN_DEG) {
          last.set(x, { at: dev.position, time: was ? time : 0 })
          return !!was
        }
        return time - was.time < STILL_MS
      })
      for (const x of next) seen.add(x)
      const old = now.peek()
      if (old.size !== next.length || !next.every((x) => old.has(x))) now.value = new Set(next)
    }
    look()
    const id = setInterval(look, LOOK_MS)
    return () => {
      clearInterval(id)
      now.value = new Set()
    }
  }, [running])
  return moving
}
