// Recordings stored on this device only (IndexedDB). Nothing is uploaded.
import { db, keepStored } from '../db'
import { isStamp, nextStamp, type Stamp } from './stamp'

/** A recording as it is stored. Those made by an older version have no stamp yet. */
export interface StoredRecording {
  id: string
  name: string
  created: number
  durationMs: number
  mime: string
  blob: Blob
  stamp?: Stamp
}

export type Recording = StoredRecording & { stamp: Stamp }

/**
 * All recordings, oldest first. One without a stamp gets one now, which is stored with it so that
 * it stays the same from then on.
 */
export async function listRecordings(): Promise<Recording[]> {
  const d = await db()
  const stored = await d.getAllFromIndex('recordings', 'created')
  const taken = stored.map((r) => r.stamp).filter(isStamp)
  const fresh: Recording[] = []
  const all = stored.map((r): Recording => {
    if (isStamp(r.stamp)) return { ...r, stamp: r.stamp }
    const stamp = nextStamp(taken)
    taken.push(stamp)
    const stamped = { ...r, stamp }
    fresh.push(stamped)
    return stamped
  })
  // When storing fails (no room left), the recordings still show: the next start gives the same
  // stamps again.
  await Promise.all(fresh.map(({ id, stamp }) => change(id, { stamp }))).catch(() => undefined)
  return all
}

export async function getRecording(id: string): Promise<StoredRecording | undefined> {
  return (await db()).get('recordings', id)
}

/** Stores a new take. It gets its own stamp, and the name that `nameFor` makes from it. */
export async function addRecording(
  take: { blob: Blob; mime: string; durationMs: number },
  nameFor: (stamp: Stamp, others: readonly Recording[]) => string,
): Promise<Recording> {
  const others = await listRecordings()
  const stamp = nextStamp(others.map((r) => r.stamp))
  const r: Recording = {
    id: crypto.randomUUID(),
    name: nameFor(stamp, others),
    created: Date.now(),
    ...take,
    stamp,
  }
  await (await db()).put('recordings', r)
  keepStored()
  return r
}

/** Changes a recording that still exists, in one step. */
async function change(id: string, part: Partial<StoredRecording>) {
  const tx = (await db()).transaction('recordings', 'readwrite')
  const r = await tx.store.get(id)
  if (r) await tx.store.put({ ...r, ...part })
  await tx.done
}

export const renameRecording = (id: string, name: string) => change(id, { name })

export async function deleteRecording(id: string) {
  await (await db()).delete('recordings', id)
}
