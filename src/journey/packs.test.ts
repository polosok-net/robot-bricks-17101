import { expect, test } from 'vitest'
import { t } from '../i18n'
import { MODEL_PACKS, modelsThatAre, STAGE_PACKS } from './packs'

const stages = [...STAGE_PACKS, ...MODEL_PACKS].flatMap((p) =>
  p.milestones.map((m) => ({ name: `${p.id}.${m.id}`, act: m.activity })),
)

test('every stage with a goal, and no other, says what was done when it is won', () => {
  expect(stages.filter((s) => s.act.goal).length).toBeGreaterThan(40)
  for (const { name, act } of stages)
    expect([name, act.winKey !== undefined]).toEqual([name, act.goal !== undefined])
})

// Longer ones would scroll inside the help panel.
test('every tip fits the help panel', () => {
  for (const { act } of stages)
    for (const tip of act.tutorial ?? []) expect(t(tip.textKey).length).toBeLessThanOrEqual(161)
})

test('the win lines are short, each its own, and end in joy', () => {
  const lines = stages.flatMap((s) => (s.act.winKey ? [t(s.act.winKey)] : []))
  expect(new Set(lines).size).toBe(lines.length)
  for (const line of lines) {
    expect(line).toMatch(/^[A-Z].*!$/)
    expect(line.length).toBeLessThanOrEqual(38)
  }
})

test('only Factory and First steps are ready; the others are being tested', () => {
  expect(modelsThatAre('ready').map((p) => p.id)).toEqual(['factory'])
  expect(modelsThatAre('testing').map((p) => p.id)).toEqual(['cat', 'guitar', 'rover', 'robot'])
  expect(STAGE_PACKS.map((p) => p.readiness)).toEqual(['ready'])
})
