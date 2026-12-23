// The phone's background writes (1.24.0, IP24 – T607; the game's days no more – B3, T729): ICTTJ's goals only once the
// phone's copy is of now – a sync's run begun since the app came to the front, the sync not failing; with ICTTJ in the
// budget also its folder read since then (else a payout still to dock would count otherwise than on the computer).
import { describe, expect, it } from 'vitest'
import { createDefaultSettings } from '@shared/defaults'
import { MBANK_ACCOUNT_ID, SCHEMA_VERSION, XTB_WALLET_ACCOUNT_ID, dockingSchema, goalSchema, transactionSchema } from '@shared/schema'
import { ictjUsed, phoneCopyNow, phoneWritesReady } from '../../src/mobile/background'

const AT = '2026-10-01T00:00:00.000Z'
const ID = '01KTXN00000000000000000001'
const entry = <T>(record: T) => ({ [ID]: { record, relPath: 'x.json', readOnly: false } })
const settings = createDefaultSettings(AT).settings.ictj
const tx = (kind: string, accountId = MBANK_ACCOUNT_ID, extra: Record<string, unknown> = {}) =>
  transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: ID, createdAt: AT, updatedAt: AT, date: '2026-10-01', accountId, kind, amount: 1000, counterparty: 'XTB S.A.', ...extra })

const FRONT = 1_000_000
const ready = (o: Partial<Parameters<typeof phoneWritesReady>[0]> = {}) =>
  phoneWritesReady({ frontAt: FRONT, pulledAt: FRONT + 10, syncState: 'idle', ictjUsed: true, ictjStatus: 'ok', ictjOkAt: FRONT + 20, ...o })

describe('T607: kiedy telefon pisze w tle', () => {
  it('kopia z synchronizacji po powrocie do przodu i folder ICTTJ przeczytany po nim: tak', () => {
    expect(ready()).toBe(true)
    // A run under way (the next one): the last pull still of now.
    expect(ready({ syncState: 'syncing' })).toBe(true)
  })

  it('bez synchronizacji od powrotu do przodu (kopia sprzed – komputer mógł coś zapisać): nie', () => {
    expect(ready({ pulledAt: null })).toBe(false)
    expect(ready({ pulledAt: FRONT - 1 })).toBe(false)
  })

  it('synchronizacja nie idzie (brak sieci, logowanie, błąd): nie', () => {
    for (const syncState of ['offline', 'auth', 'error'] as const) expect(ready({ syncState })).toBe(false)
  })

  it('ICTTJ w budżecie, a folder ICTTJ nieprzeczytany na telefonie albo przeczytany przed powrotem: nie', () => {
    expect(ready({ ictjStatus: 'off', ictjOkAt: null })).toBe(false)
    expect(ready({ ictjStatus: 'missing' })).toBe(false)
    expect(ready({ ictjOkAt: FRONT - 5 })).toBe(false)
    // A snapshot kept from before (its read failing now – status still ok): not of now.
    expect(ready({ ictjOkAt: null })).toBe(false)
  })

  it('budżet bez ICTTJ (żadnej operacji XTB, dokowania z wpisem, celu ani scenariusza): folder ICTTJ niepotrzebny', () => {
    expect(ready({ ictjUsed: false, ictjStatus: 'off', ictjOkAt: null })).toBe(true)
  })
})

describe('D143: kopia folderu na telefonie z teraz (propozycja „Saldo Gotówki na start: 0 zł”)', () => {
  it('przebieg synchronizacji od powrotu do przodu, synchronizacja działa – tak; folder ICTTJ bez znaczenia', () => {
    expect(phoneCopyNow({ frontAt: FRONT, pulledAt: FRONT + 10, syncState: 'idle' })).toBe(true)
    expect(phoneCopyNow({ frontAt: FRONT, pulledAt: FRONT, syncState: 'syncing' })).toBe(true)
    expect(phoneCopyNow({ frontAt: FRONT, pulledAt: null, syncState: 'idle' })).toBe(false)
    expect(phoneCopyNow({ frontAt: FRONT, pulledAt: FRONT - 1, syncState: 'idle' })).toBe(false)
    for (const syncState of ['offline', 'auth', 'error'] as const) expect(phoneCopyNow({ frontAt: FRONT, pulledAt: FRONT + 10, syncState })).toBe(false)
  })
})

describe('T607: czy budżet korzysta z ICTTJ', () => {
  it('scenariusz, pominięty wpis, dokowanie z wpisem, cel z ICTTJ, operacja XTB – tak; nic z tego – nie', () => {
    expect(ictjUsed(settings, {}, {}, {})).toBe(false)
    expect(ictjUsed(settings, {}, {}, entry(tx('expense')))).toBe(false)
    expect(ictjUsed({ ...settings, forecastId: '01KPRGN0000000000000000001' }, {}, {}, {})).toBe(true)
    expect(ictjUsed({ ...settings, skipped: ['01KPAY00000000000000000001'] }, {}, {}, {})).toBe(true)
    expect(ictjUsed(settings, entry(dockingSchema.parse({ schemaVersion: SCHEMA_VERSION, id: ID, createdAt: AT, updatedAt: AT, date: '2026-10-01', transactionId: ID, ictjEntryId: '01KPAY00000000000000000001' })), {}, {})).toBe(true)
    expect(ictjUsed(settings, {}, entry(goalSchema.parse({ schemaVersion: SCHEMA_VERSION, id: ID, createdAt: AT, updatedAt: AT, name: 'Wakacje', target: 1000, priority: 1, source: 'ictj' })), {})).toBe(true)
    expect(ictjUsed(settings, {}, {}, entry(tx('trading')))).toBe(true)
  })
})

describe('przegląd R1 (1.24.0) pkt 8: wpływ wpisany ręcznie na Portfel XTB', () => {
  it('wypłata z konta maklerskiego wpisana szybkim wpisem na Portfel XTB (B69) – budżet korzysta z ICTTJ; wydatek z Portfela – nie', () => {
    expect(ictjUsed(settings, {}, {}, entry(tx('income', XTB_WALLET_ACCOUNT_ID)))).toBe(true)
    expect(ictjUsed(settings, {}, {}, entry(tx('expense', XTB_WALLET_ACCOUNT_ID)))).toBe(false)
    // A member's money on Portfel XTB is no payout (the docking's own rule – `isWalletTyped`).
    expect(ictjUsed(settings, {}, {}, entry(tx('income', XTB_WALLET_ACCOUNT_ID, { memberId: '01KMEMBER00000000000000001' })))).toBe(false)
  })
})
