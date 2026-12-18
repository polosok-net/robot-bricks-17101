// Each activity's program is saved on this device, in the same store as free-play programs
// (IndexedDB), under an id that "My programs" leaves out.
import { db, keepStored } from '../db'
import { parseProgram, type Program } from '../program/types'
import type { SavedProgram } from '../ui/editor/programStore'

export const ACTIVITY_PREFIX = 'journey:'

export const activityProgramId = (modelId: string, milestoneId: string) =>
  `${ACTIVITY_PREFIX}${modelId}:${milestoneId}`

export const isActivityProgramId = (id: string) => id.startsWith(ACTIVITY_PREFIX)

/** The saved program for an activity, or null if there is none or it no longer loads. */
export async function loadActivityProgram(
  modelId: string,
  milestoneId: string,
): Promise<Program | null> {
  const e = await (await db()).get('programs', activityProgramId(modelId, milestoneId))
  if (!e) return null
  const r = parseProgram(e.program)
  return r.ok ? r.program : null
}

export async function saveActivityProgram(
  modelId: string,
  milestoneId: string,
  program: Program,
): Promise<void> {
  const id = activityProgramId(modelId, milestoneId)
  const now = Date.now()
  const d = await db()
  const old = await d.get('programs', id)
  const entry: SavedProgram = {
    id,
    name: `${modelId}/${milestoneId}`,
    created: old?.created ?? now,
    updated: now,
    program,
  }
  await d.put('programs', entry)
  keepStored()
}

/** Deletes every saved activity program of a model (used by "start the journey again"). */
export async function deleteActivityPrograms(modelId: string): Promise<void> {
  const d = await db()
  const prefix = activityProgramId(modelId, '')
  const keys = await d.getAllKeys('programs')
  await Promise.all(keys.filter((k) => k.startsWith(prefix)).map((k) => d.delete('programs', k)))
}
