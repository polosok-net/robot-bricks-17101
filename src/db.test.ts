import { openDB } from 'idb'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { STAMP_COLORS, STAMP_SHAPES } from './audio/stamp'
import {
  addRecording,
  deleteRecording,
  getRecording,
  listRecordings,
  renameRecording,
} from './audio/store'
import { closeDbForTests, db, DB_NAME } from './db'
import { recordingName } from './ui/stamps'
import { createBlock, starterProgram } from './ui/editor/model'
import {
  deleteProgram,
  exportText,
  fileNameFor,
  importText,
  nameFromFile,
  listPrograms,
  nextProgramName,
  saveProgram,
} from './ui/editor/programStore'

const wipe = () =>
  new Promise<void>((resolve) => {
    const r = indexedDB.deleteDatabase(DB_NAME)
    r.onsuccess = r.onerror = r.onblocked = () => resolve()
  })

describe('database', () => {
  beforeEach(async () => {
    await closeDbForTests()
    await wipe()
  })

  it('asks the browser to keep what is stored, once, with the first save', async () => {
    const persist = vi.fn(() => Promise.resolve(false))
    vi.stubGlobal(
      'navigator',
      Object.create(navigator, { storage: { value: { persist } }, bluetooth: { value: {} } }),
    )
    try {
      await listPrograms()
      expect(persist).not.toHaveBeenCalled()
      const p = { id: 'p', name: 'P', created: 1, updated: 1, program: starterProgram() }
      await saveProgram(p)
      await saveProgram({ ...p, updated: 2 })
      expect(persist).toHaveBeenCalledTimes(1)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('upgrades a version 1 database and keeps its recordings', async () => {
    const old = await openDB(DB_NAME, 1, {
      upgrade(d) {
        d.createObjectStore('recordings', { keyPath: 'id' }).createIndex('created', 'created')
      },
    })
    await old.put('recordings', {
      id: 'r1',
      name: 'Hello',
      created: 1,
      durationMs: 500,
      mime: 'audio/webm',
      blob: new Blob(['x']),
    })
    old.close()

    expect((await getRecording('r1'))?.name).toBe('Hello')
    expect(await listRecordings()).toHaveLength(1)
    expect(await listPrograms()).toEqual([])
  })

  it('gives older recordings a stamp once, and it stays', async () => {
    const d = await db()
    const old = (id: string, created: number, extra = {}) => ({
      id,
      name: `Recording ${created}`,
      created,
      durationMs: 500,
      mime: 'audio/webm',
      blob: new Blob(['x']),
      ...extra,
    })
    await d.put('recordings', old('a', 1))
    await d.put('recordings', old('b', 2))
    // Made by a newer version, with a shape this one cannot draw.
    await d.put('recordings', old('c', 3, { stamp: { shape: 'whale', color: 'sky' } }) as never)

    const first = await listRecordings()
    const stamps = first.map((r) => `${r.stamp.shape} ${r.stamp.color}`)
    expect(new Set(stamps).size).toBe(3)
    expect(first.map((r) => r.name)).toEqual(['Recording 1', 'Recording 2', 'Recording 3'])
    expect((await getRecording('b'))?.stamp).toEqual(first[1]!.stamp)

    // Also after a restart, a new name, and another one gone.
    await closeDbForTests()
    await renameRecording('b', 'Roar')
    await deleteRecording('a')
    const later = await listRecordings()
    expect(later.map((r) => [r.name, r.stamp])).toEqual([
      ['Roar', first[1]!.stamp],
      ['Recording 3', first[2]!.stamp],
    ])
    expect(later[0]!.durationMs).toBe(500)
  })

  it('gives every new recording another stamp while there are any left', async () => {
    const take = { blob: new Blob(['x']), mime: 'audio/webm', durationMs: 1 }
    const pairs = STAMP_SHAPES.length * STAMP_COLORS.length
    const seen = new Set<string>()
    for (let i = 0; i < pairs; i++) {
      const { stamp } = await addRecording(take, recordingName)
      seen.add(`${stamp.shape} ${stamp.color}`)
    }
    expect(seen.size).toBe(pairs)
    const names = (await listRecordings()).map((r) => r.name)
    expect(new Set(names).size).toBe(pairs)
    expect(names).toContain('Moon')
    expect(names).toContain('Moon 2')
  })

  it('saves, lists newest first and deletes programs', async () => {
    const program = starterProgram()
    await saveProgram({ id: 'a', name: 'A', created: 1, updated: 1, program })
    await saveProgram({ id: 'b', name: 'B', created: 2, updated: 5, program })
    expect((await listPrograms()).map((p) => p.id)).toEqual(['b', 'a'])
    await deleteProgram('b')
    expect((await listPrograms()).map((p) => p.id)).toEqual(['a'])
  })
})

describe('program files', () => {
  it('round-trips a program through export and import', () => {
    const p = starterProgram()
    p.strips[0]!.blocks.push(createBlock('motorTime'))
    const r = importText(exportText('Robot dance', p))
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.name).toBe('Robot dance')
      expect(r.program).toEqual(p)
    }
  })

  it('rejects files that are not programs', () => {
    expect(importText('hello').ok).toBe(false)
    expect(importText('{"version":1,"strips":[{"id":"s","x":0,"y":0,"blocks":[]}]}').ok).toBe(false)
  })

  it('opens a file saved under the old name, Motorblock', () => {
    // dance.motorblock.json, exported by the app before it was renamed.
    const old = `{
 "version": 1,
 "strips": [
  {
   "id": "smxostn7q12sg4",
   "x": 80,
   "y": 80,
   "blocks": [
    {
     "id": "bmxostn7q29a96",
     "type": "start",
     "params": {}
    },
    {
     "id": "bmxostn7q3nulw",
     "type": "led",
     "params": {
      "color": 3
     }
    }
   ]
  }
 ],
 "name": "Dance"
}`
    const r = importText(old)
    expect(r).toMatchObject({ ok: true, name: 'Dance' })
    if (r.ok) expect(r.program.strips[0]!.blocks.map((b) => b.type)).toEqual(['start', 'led'])
    // A file without a name inside is called after its file name.
    expect(nameFromFile('dance.motorblock.json')).toBe('dance')
    expect(nameFromFile('dance.robot-bricks.json')).toBe('dance')
    expect(nameFromFile('dance.json')).toBe('dance')
  })

  it('makes safe file names and fresh default names', () => {
    expect(fileNameFor('Robot Dance #2!')).toBe('robot-dance-2.robot-bricks.json')
    expect(fileNameFor('???')).toBe('program.robot-bricks.json')
    const saved = [
      { id: 'x', name: 'My program 2', created: 0, updated: 0, program: starterProgram() },
    ]
    expect(nextProgramName(saved)).toBe('My program 3')
  })
})
