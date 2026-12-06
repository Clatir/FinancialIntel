// A part of the E2E that runs no test is a failure in CI (C-1, T700): `--shard` N/M of a run whose tests went elsewhere
// (a `test.only` left in a file, a wrong `testDir`) ends with exit 0 in Playwright – the reporter turns it red.
import { describe, expect, it } from 'vitest'
import NonEmpty from '../playwright-nonempty'

type Begin = Parameters<NonEmpty['onBegin']>
const suite = (tests: number) => ({ allTests: () => Array.from({ length: tests }, () => ({})) }) as unknown as Begin[1]
const config = (shard: { current: number; total: number } | null) => ({ shard }) as unknown as Begin[0]

describe('tests/playwright-nonempty.ts', () => {
  it('a run with no test fails, with its part named', async () => {
    const r = new NonEmpty()
    const errors: string[] = []
    const error = console.error
    console.error = (s: string) => errors.push(s)
    try {
      r.onBegin(config({ current: 2, total: 2 }), suite(0))
      expect(await r.onEnd({ status: 'passed' } as never)).toEqual({ status: 'failed' })
    } finally {
      console.error = error
    }
    expect(errors.join('\n')).toContain('2/2')
  })

  it('without a shard too', async () => {
    const r = new NonEmpty()
    const error = console.error
    console.error = () => {}
    try {
      r.onBegin(config(null), suite(0))
      expect(await r.onEnd({ status: 'passed' } as never)).toEqual({ status: 'failed' })
    } finally {
      console.error = error
    }
  })

  it('a run with tests keeps its own status', async () => {
    const r = new NonEmpty()
    r.onBegin(config({ current: 1, total: 4 }), suite(3))
    expect(await r.onEnd({ status: 'passed' } as never)).toBeUndefined()
    expect(await r.onEnd({ status: 'failed' } as never)).toBeUndefined()
  })
})
