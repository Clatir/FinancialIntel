// „Scal…” on a conflict card (T886): „Wersje mają tę samą treść.” only when the card's list of differences is empty too – the same
// import rules in another order leave no field to choose in a merge without a base, yet the versions differ (the list says so).
import { describe, expect, it, vi } from 'vitest'
import { merge3, readableDiff } from '@shared/merge'

// The page's helpers import the stores, which talk to the main process through window.fi.
vi.stubGlobal('window', { fi: {} })
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined, removeItem: () => undefined })
const { mergeIsClean } = await import('../../src/renderer/features/sync/SyncPage')

const ruleA = { id: '01K6H3Z0W8Q4M2N5P7R9S1T3VA', mode: 'conditions', label: 'Allegro – prezenty', hits: 3 }
const ruleB = { id: '01K6H3Z0W8Q4M2N5P7R9S1T3VB', mode: 'conditions', label: 'Allegro – dom', hits: 7 }
const fi = (rules: unknown[], updatedBy = 'PC-A') => ({ schemaVersion: 1, updatedAt: `2026-12-21T10:00:00.000Z-${updatedBy}`, updatedBy, settings: { import: { rules } } })
/** The fields „Scal…” offers (a merge without a base, as the card opens it). */
const fields = (canonical: unknown, copy: unknown) => merge3(undefined, canonical, copy).conflicts

describe('„Scal…” na karcie konfliktu spójne z listą różnic', () => {
  it('wersje różniące się tylko kolejnością reguł: bez pól do wyboru, ale nie „tę samą treść” – lista różnic ją pokazuje', () => {
    const original = fi([ruleA, ruleB])
    const copy = fi([ruleB, ruleA], 'PC-B')
    expect(fields(original, copy)).toEqual([])
    expect(readableDiff(original, copy).map((c) => c.path.join('.'))).toEqual(['settings.import.rules'])
    expect(mergeIsClean(fields(original, copy), original, copy)).toBe(false)
  })

  it('różnią się tylko czas zapisu i komputer: „tę samą treść”; różne pole – pole do wyboru, bez tego zdania', () => {
    const original = fi([ruleA, ruleB])
    expect(mergeIsClean(fields(original, fi([ruleA, ruleB], 'PC-B')), original, fi([ruleA, ruleB], 'PC-B'))).toBe(true)
    const other = fi([ruleA, { ...ruleB, label: 'Allegro' }], 'PC-B')
    expect(fields(original, other)).toHaveLength(1)
    expect(mergeIsClean(fields(original, other), original, other)).toBe(false)
  })
})
