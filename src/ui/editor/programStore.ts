// Free-play programs stored on this device (IndexedDB). Nothing is uploaded.
import { db, keepStored } from '../../db'
import { t } from '../../i18n'
import { parseProgram, serializeProgram, type Program } from '../../program/types'

export interface SavedProgram {
  id: string
  name: string
  created: number
  updated: number
  program: Program
}

const LAST_KEY = 'motorblock.lastProgram'

/** Ids of journey activity programs, which live in the same store but not in "My programs". */
const isJourneyId = (id: string) => id.startsWith('journey:')

/** Newest first. */
export async function listPrograms(): Promise<SavedProgram[]> {
  const all = await (await db()).getAllFromIndex('programs', 'updated')
  return all.filter((p) => !isJourneyId(p.id)).reverse()
}

export async function getProgram(id: string): Promise<SavedProgram | undefined> {
  return (await db()).get('programs', id)
}

export async function saveProgram(p: SavedProgram): Promise<void> {
  await (await db()).put('programs', p)
  keepStored()
}

export async function deleteProgram(id: string): Promise<void> {
  await (await db()).delete('programs', id)
}

export function lastProgramId(): string | null {
  try {
    return localStorage.getItem(LAST_KEY)
  } catch {
    return null
  }
}
export function setLastProgramId(id: string) {
  try {
    localStorage.setItem(LAST_KEY, id)
  } catch {
    // Storage full or blocked: the next visit opens the newest program.
  }
}

/** The next free "My program N" name. */
export function nextProgramName(existing: readonly SavedProgram[]): string {
  const names = new Set(existing.map((p) => p.name))
  for (let n = existing.length + 1; ; n++) {
    const name = t('code.defaultName', { n })
    if (!names.has(name)) return name
  }
}

// --- files ------------------------------------------------------------------

export const FILE_SUFFIX = '.robot-bricks.json'
/** Our files under today's and the earlier name, and plain .json files. */
const FILE_ENDING = /(\.robot-bricks|\.motorblock)?\.json$/i

export function exportText(name: string, program: Program): string {
  const data = JSON.parse(serializeProgram(program)) as Record<string, unknown>
  return JSON.stringify({ ...data, name }, null, 1)
}

export function fileNameFor(name: string): string {
  const base = name
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .toLowerCase()
  return `${base || 'program'}${FILE_SUFFIX}`
}

/** The program's name in a file name, for files that do not hold one themselves. */
export const nameFromFile = (fileName: string): string => fileName.replace(FILE_ENDING, '')

export type ImportResult =
  { ok: true; name: string | null; program: Program } | { ok: false; error: string }

/** Reads an exported file. Never throws. */
export function importText(text: string): ImportResult {
  const r = parseProgram(text)
  if (!r.ok) return r
  let name: string | null = null
  try {
    const raw = JSON.parse(text) as { name?: unknown }
    if (typeof raw.name === 'string' && raw.name.trim()) name = raw.name.trim().slice(0, 60)
  } catch {
    // parseProgram already accepted it
  }
  return { ok: true, name, program: r.program }
}

/** Starts a download of a program file. */
export function downloadProgram(name: string, program: Program): void {
  const blob = new Blob([exportText(name, program)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileNameFor(name)
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
