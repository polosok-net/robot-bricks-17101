// The app's one IndexedDB database. Every store opens it through here, so all of them agree on
// the version. Upgrades are additive: each step runs only for databases older than it.
import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { StoredRecording } from './audio/store'
import type { SavedProgram } from './ui/editor/programStore'

export interface Schema extends DBSchema {
  recordings: { key: string; value: StoredRecording; indexes: { created: number } }
  programs: { key: string; value: SavedProgram; indexes: { updated: number } }
}

export const DB_NAME = 'motorblock'
export const DB_VERSION = 2

let dbp: Promise<IDBPDatabase<Schema>> | null = null

export function db(): Promise<IDBPDatabase<Schema>> {
  dbp ??= openDB<Schema>(DB_NAME, DB_VERSION, {
    upgrade(d, oldVersion) {
      if (oldVersion < 1) {
        const s = d.createObjectStore('recordings', { keyPath: 'id' })
        s.createIndex('created', 'created')
      }
      if (oldVersion < 2) {
        const s = d.createObjectStore('programs', { keyPath: 'id' })
        s.createIndex('updated', 'updated')
      }
    },
    // Another tab wants a newer version: let it upgrade, and reopen on next use.
    blocking() {
      void dbp?.then((d) => d.close()).catch(() => undefined)
      dbp = null
    },
  })
  dbp.catch(() => (dbp = null))
  return dbp
}

let asked = false
/**
 * Asks the browser once not to clear what is stored here when it needs room. Called when there is
 * something to keep. It may say no, and then nothing changes. Only where a hub can be used:
 * Firefox, which has no Bluetooth, would put a question to the child.
 */
export function keepStored(): void {
  if (asked || !('bluetooth' in navigator)) return
  asked = true
  try {
    void navigator.storage?.persist?.().catch(() => undefined)
  } catch {
    // This browser cannot do it.
  }
}

/** For tests: forget the open connection. */
export async function closeDbForTests() {
  if (!dbp) return
  const d = await dbp.catch(() => null)
  d?.close()
  dbp = null
}
