// The program model: strips of blocks, serialised as versioned JSON. Pure, no DOM.
import { getBlockDef, normalizeParams } from './blocks'

export const PROGRAM_VERSION = 1

/** A reference to a composite block's own parameter, used only inside composite bodies. */
export interface ParamRef {
  $ref: string
  /** Multiplies the referenced number, for example 0.5 for half speed. */
  mul?: number
}

export type ParamValue = number | string | ParamRef
export type Params = Record<string, ParamValue>

export interface Block {
  id: string
  type: string
  params: Params
  /** Blocks enclosed by a loop (`repeat`, `forever`). */
  children?: Block[]
}

/** A horizontal row of blocks. The first block is always a trigger. */
export interface Strip {
  id: string
  x: number
  y: number
  blocks: Block[]
}

export interface Program {
  version: typeof PROGRAM_VERSION
  strips: Strip[]
}

export type ParseResult = { ok: true; program: Program } | { ok: false; error: string }

export interface ParseOptions {
  /** Accept block types that are not registered (for example a model pack not loaded yet). */
  allowUnknownTypes?: boolean
}

export const emptyProgram = (): Program => ({ version: PROGRAM_VERSION, strips: [] })

let idCounter = 0
/** A short unique id for strips and blocks. */
export function newId(prefix = 'b'): string {
  idCounter = (idCounter + 1) % 1_000_000
  return `${prefix}${Date.now().toString(36)}${idCounter.toString(36)}${Math.random().toString(36).slice(2, 6)}`
}

export const serializeProgram = (p: Program): string => JSON.stringify(p)

class ParseError extends Error {}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

/**
 * Parses and validates a program from JSON text or an already-parsed value.
 * Never throws: problems come back as `{ ok: false, error }`.
 * Params of known blocks are filled with defaults and clamped to their range.
 */
export function parseProgram(input: unknown, opts: ParseOptions = {}): ParseResult {
  try {
    let data = input
    if (typeof input === 'string') {
      try {
        data = JSON.parse(input)
      } catch {
        throw new ParseError('Not valid JSON')
      }
    }
    if (!isObject(data)) throw new ParseError('Program must be an object')
    if (typeof data.version !== 'number') throw new ParseError('Missing version')
    if (data.version > PROGRAM_VERSION)
      throw new ParseError(`Program version ${data.version} is newer than this app`)
    if (data.version !== PROGRAM_VERSION)
      throw new ParseError(`Unsupported program version ${data.version}`)
    if (!Array.isArray(data.strips)) throw new ParseError('Missing strips')
    const ids = new Set<string>()
    const strips = data.strips.map((s, i) => parseStrip(s, i, ids, opts))
    return { ok: true, program: { version: PROGRAM_VERSION, strips } }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

function parseStrip(s: unknown, i: number, ids: Set<string>, opts: ParseOptions): Strip {
  const where = `strip ${i + 1}`
  if (!isObject(s)) throw new ParseError(`${where}: not an object`)
  if (typeof s.id !== 'string' || !s.id) throw new ParseError(`${where}: missing id`)
  if (ids.has(s.id)) throw new ParseError(`${where}: duplicate id ${s.id}`)
  ids.add(s.id)
  if (!Number.isFinite(s.x) || !Number.isFinite(s.y))
    throw new ParseError(`${where}: x and y must be numbers`)
  if (!Array.isArray(s.blocks) || s.blocks.length === 0)
    throw new ParseError(`${where}: has no blocks`)
  const blocks = s.blocks.map((b, j) => parseBlock(b, `${where}, block ${j + 1}`, ids, opts))
  blocks.forEach((b, j) => {
    const def = getBlockDef(b.type)
    if (!def) return
    if (j === 0 && !def.isTrigger) throw new ParseError(`${where}: must start with a trigger`)
    if (j > 0 && def.isTrigger) throw new ParseError(`${where}: trigger ${b.type} not at start`)
  })
  return { id: s.id, x: s.x as number, y: s.y as number, blocks }
}

function parseBlock(b: unknown, where: string, ids: Set<string>, opts: ParseOptions): Block {
  if (!isObject(b)) throw new ParseError(`${where}: not an object`)
  if (typeof b.id !== 'string' || !b.id) throw new ParseError(`${where}: missing id`)
  if (ids.has(b.id)) throw new ParseError(`${where}: duplicate id ${b.id}`)
  ids.add(b.id)
  if (typeof b.type !== 'string' || !b.type) throw new ParseError(`${where}: missing type`)
  const raw = b.params ?? {}
  if (!isObject(raw)) throw new ParseError(`${where}: params must be an object`)
  const params: Params = {}
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v))) params[k] = v
    else throw new ParseError(`${where}: param ${k} must be a number or text`)
  }
  const def = getBlockDef(b.type)
  if (!def && !opts.allowUnknownTypes) throw new ParseError(`${where}: unknown block ${b.type}`)
  const block: Block = { id: b.id, type: b.type, params }
  if (def) {
    const result = normalizeParams(def, params)
    if (typeof result === 'string') throw new ParseError(`${where}: ${result}`)
    block.params = result
  }
  if (b.children !== undefined) {
    if (def && !def.hasChildren) throw new ParseError(`${where}: ${b.type} cannot hold blocks`)
    if (!Array.isArray(b.children)) throw new ParseError(`${where}: children must be a list`)
    block.children = b.children.map((c, k) => {
      const child = parseBlock(c, `${where}.${k + 1}`, ids, opts)
      if (getBlockDef(child.type)?.isTrigger)
        throw new ParseError(`${where}.${k + 1}: trigger inside a loop`)
      return child
    })
  } else if (def?.hasChildren) {
    block.children = []
  }
  return block
}
