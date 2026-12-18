import { describe, expect, it } from 'vitest'
import { parseProgram, serializeProgram, type Program } from './types'

const good: Program = {
  version: 1,
  strips: [
    {
      id: 's1',
      x: 10,
      y: 20,
      blocks: [
        { id: 'b1', type: 'start', params: {} },
        {
          id: 'b2',
          type: 'repeat',
          params: { count: 3 },
          children: [{ id: 'b3', type: 'motorRun', params: { port: 'A', speed: 40 } }],
        },
      ],
    },
  ],
}

describe('parseProgram', () => {
  it('round-trips a valid program and fills defaults', () => {
    const r = parseProgram(serializeProgram(good))
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.program.strips[0]!.blocks[1]!.children![0]!.params).toEqual({ port: 'A', speed: 40 })
    const r2 = parseProgram({
      version: 1,
      strips: [
        {
          id: 's',
          x: 0,
          y: 0,
          blocks: [
            { id: 'a', type: 'start' },
            { id: 'w', type: 'wait' },
          ],
        },
      ],
    })
    expect(r2.ok && r2.program.strips[0]!.blocks[1]!.params).toEqual({ seconds: 1 })
  })

  it('clamps numbers to the param range', () => {
    const r = parseProgram({
      version: 1,
      strips: [
        {
          id: 's',
          x: 0,
          y: 0,
          blocks: [
            { id: 'a', type: 'start', params: {} },
            { id: 'm', type: 'motorRun', params: { port: 'B', speed: 500 } },
          ],
        },
      ],
    })
    expect(r.ok && r.program.strips[0]!.blocks[1]!.params.speed).toBe(100)
  })

  const bad: [string, unknown][] = [
    ['not JSON', '{nope'],
    ['not an object', 42],
    ['missing version', { strips: [] }],
    ['newer version', { version: 2, strips: [] }],
    ['no strips', { version: 1 }],
    ['empty strip', { version: 1, strips: [{ id: 's', x: 0, y: 0, blocks: [] }] }],
    [
      'no trigger first',
      {
        version: 1,
        strips: [{ id: 's', x: 0, y: 0, blocks: [{ id: 'w', type: 'wait', params: {} }] }],
      },
    ],
    [
      'unknown block',
      {
        version: 1,
        strips: [{ id: 's', x: 0, y: 0, blocks: [{ id: 'w', type: 'fly', params: {} }] }],
      },
    ],
    [
      'duplicate ids',
      {
        version: 1,
        strips: [
          { id: 's', x: 0, y: 0, blocks: [{ id: 'a', type: 'start', params: {} }] },
          { id: 't', x: 0, y: 0, blocks: [{ id: 'a', type: 'start', params: {} }] },
        ],
      },
    ],
    [
      'wrong param type',
      {
        version: 1,
        strips: [
          {
            id: 's',
            x: 0,
            y: 0,
            blocks: [
              { id: 'a', type: 'start', params: {} },
              { id: 'm', type: 'motorRun', params: { speed: 'fast' } },
            ],
          },
        ],
      },
    ],
    [
      'bad port',
      {
        version: 1,
        strips: [
          {
            id: 's',
            x: 0,
            y: 0,
            blocks: [
              { id: 'a', type: 'start', params: {} },
              { id: 'm', type: 'motorRun', params: { port: 'Z' } },
            ],
          },
        ],
      },
    ],
    [
      'children on a non-loop',
      {
        version: 1,
        strips: [
          {
            id: 's',
            x: 0,
            y: 0,
            blocks: [
              { id: 'a', type: 'start', params: {} },
              { id: 'w', type: 'wait', params: {}, children: [] },
            ],
          },
        ],
      },
    ],
    [
      'trigger inside a loop',
      {
        version: 1,
        strips: [
          {
            id: 's',
            x: 0,
            y: 0,
            blocks: [
              { id: 'a', type: 'start', params: {} },
              {
                id: 'r',
                type: 'forever',
                params: {},
                children: [{ id: 't', type: 'onTilt', params: {} }],
              },
            ],
          },
        ],
      },
    ],
    ['non-numeric position', { version: 1, strips: [{ id: 's', x: 'a', y: 0, blocks: [] }] }],
  ]

  it.each(bad)('rejects %s', (_name, input) => {
    const r = parseProgram(input)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toBeTruthy()
  })

  it('can accept unknown block types on request', () => {
    const r = parseProgram(
      {
        version: 1,
        strips: [
          {
            id: 's',
            x: 0,
            y: 0,
            blocks: [
              { id: 'a', type: 'start' },
              { id: 'f', type: 'fly' },
            ],
          },
        ],
      },
      { allowUnknownTypes: true },
    )
    expect(r.ok).toBe(true)
  })
})
