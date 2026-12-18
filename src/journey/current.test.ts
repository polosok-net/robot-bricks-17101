import { beforeEach, describe, expect, it, vi } from 'vitest'

const KEY = 'motorblock.journey.'
const SKIPPED = { built: [], done: [], skipped: true }
type Saved = Record<string, { built: string[]; done: string[]; skipped?: boolean }>

/** The app as it starts with this saved progress. */
async function load(saved: Saved = {}, last?: string) {
  localStorage.clear()
  for (const [id, p] of Object.entries(saved)) localStorage.setItem(KEY + id, JSON.stringify(p))
  if (last) localStorage.setItem('motorblock.lastModel', last)
  vi.resetModules()
  return { ...(await import('./current')), ...(await import('./packs')) }
}
const did = (...done: string[]) => ({ built: done, done })

beforeEach(() => localStorage.clear())

describe('the model in progress', () => {
  it('is the first model, with First steps next, when nothing was done', async () => {
    const { currentModel, nextStep } = await load()
    const { pack, stage } = currentModel()
    expect([pack.id, stage, nextStep(pack)?.id]).toEqual(['factory', 'new', 'drive'])
  })

  it('is the started one, with its next milestone', async () => {
    const { currentModel, nextStep, countDone } = await load({
      gettingStarted: SKIPPED,
      cat: did('bottle'),
    })
    const { pack, stage } = currentModel()
    expect([pack.id, stage, nextStep(pack)?.id]).toEqual(['cat', 'started', 'cuddle'])
    expect(countDone(pack)).toEqual({ done: 1, total: 10 })
  })

  it('is the one opened last when two are started, also after a reload', async () => {
    const saved = { gettingStarted: SKIPPED, factory: did('belt'), rover: did('lift') }
    expect((await load(saved)).currentModel().pack.id).toBe('factory')
    expect((await load(saved, 'rover')).currentModel().pack.id).toBe('rover')
    const app = await load(saved)
    app.rememberModel('rover')
    expect(app.currentModel().pack.id).toBe('rover')
    expect(localStorage.getItem('motorblock.lastModel')).toBe('rover')
  })

  it('moves on from a finished model only to one that was started', async () => {
    const { MODEL_PACKS } = await load()
    const factory = did(
      ...MODEL_PACKS[0]!.milestones.filter((m) => !m.freePlay && !m.comingLater).map((m) => m.id),
    )
    const alone = await load({ gettingStarted: SKIPPED, factory }, 'factory')
    const { pack, stage } = alone.currentModel()
    expect([pack.id, stage, alone.nextStep(pack)?.id]).toEqual(['factory', 'finished', 'free'])
    const both = await load({ gettingStarted: SKIPPED, factory, robot: did('head') }, 'factory')
    expect(both.currentModel().pack.id).toBe('robot')
  })

  it('copes with a stored model that does not exist', async () => {
    expect((await load({}, 'dragon')).currentModel().pack.id).toBe('factory')
  })
})

it('every model has the number of its book on the LEGO page', async () => {
  const { MODEL_PACKS } = await load()
  expect(MODEL_PACKS.map((p) => [p.id, p.book])).toEqual([
    ['factory', 1],
    ['cat', 2],
    ['guitar', 3],
    ['rover', 4],
    ['robot', 5],
  ])
})
