// The model packs and the models still to come. Installing a pack registers its model blocks
// with the block registry, so saved programs that use them load and run.
import { t } from '../i18n'
import {
  BASIC_BLOCK_TYPES,
  getBlockDef,
  getComposite,
  registerComposite,
  registerModelBlock,
} from '../program/blocks'
import { cat } from './models/cat'
import { factory } from './models/factory'
import { guitar } from './models/guitar'
import { robot } from './models/robot'
import { rover } from './models/rover'
import { starter } from './models/starter'
import { packComplete, progressOf } from './progress'
import type { Milestone, ModelPack, Readiness } from './types'

/** The models, in the order of their building books. */
export const MODEL_PACKS: readonly ModelPack[] = [factory, cat, guitar, rover, robot]
/** Stages a model journey can require first (Getting started). */
export const STAGE_PACKS: readonly ModelPack[] = [starter]
const ALL_PACKS: readonly ModelPack[] = [...STAGE_PACKS, ...MODEL_PACKS]

export const getPack = (id: string) => ALL_PACKS.find((p) => p.id === id)

export const isTesting = (pack: ModelPack) => pack.readiness === 'testing'

/** The models by how ready they are, in the order of their books. */
export const modelsThatAre = (readiness: Readiness) =>
  MODEL_PACKS.filter((p) => p.readiness === readiness)

/** The pack a journey requires first, if any. */
export const requiredPack = (pack: ModelPack) =>
  pack.requires ? getPack(pack.requires) : undefined

/** True when the pack's required stage is done or skipped (or it has none). Reads signals. */
export function gateOpen(pack: ModelPack): boolean {
  const req = requiredPack(pack)
  return !req || packComplete(req, progressOf(req.id).value)
}

export const getMilestone = (pack: ModelPack, id: string): Milestone | undefined =>
  pack.milestones.find((m) => m.id === id)

/** Label hooks are set by the UI (blockIcons), so this module stays free of JSX. */
let labelHook: ((type: string, label: string) => void) | null = null
export function onPackLabel(f: (type: string, label: string) => void) {
  labelHook = f
  for (const p of installed) for (const [type, key] of Object.entries(p.labels)) f(type, t(key))
}

const installed = new Set<ModelPack>()

/** Registers a pack's model blocks. Safe to call more than once. */
export function installPack(pack: ModelPack): void {
  if (installed.has(pack)) return
  for (const b of pack.blocks ?? []) if (!getBlockDef(b.type)) registerModelBlock(b)
  // Composites may use each other, so register in list order (dependencies first).
  for (const c of pack.composites) if (!getComposite(c.type)) registerComposite(c)
  installed.add(pack)
  if (labelHook) for (const [type, key] of Object.entries(pack.labels)) labelHook(type, t(key))
}

export function installAllPacks(): void {
  ALL_PACKS.forEach(installPack)
}

/** Every block a pack's free play offers: the basic blocks, then the pack's own. */
export function packPalette(pack: ModelPack): string[] {
  return [
    ...BASIC_BLOCK_TYPES,
    ...(pack.blocks ?? []).map((b) => b.type),
    ...pack.composites.map((c) => c.type),
  ]
}
