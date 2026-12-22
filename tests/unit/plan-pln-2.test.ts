// PLN-2 (przegląd poprawności 22.12.2026, F28 – `envelopeLimit`) – było: „Podstawowy przydział” planu miesiąca nie przycina koperty codziennej do zera po pokryciu większym niż jej obecny limit – pokazuje mniej niż silnik
import { expect, it } from 'vitest'
import { computeFleet } from '@shared/calc/fleet'
import { envelopeExtraOf, lootExtraOf, salarySplit, sinkingOf } from '@shared/calc/plan'
import { createDefaultSettings } from '@shared/defaults'
import { balanceSchema, defaultCategoryId, MBANK_ACCOUNT_ID, monthPlanSchema, SCHEMA_VERSION } from '@shared/schema'

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-10-01T00:00:00.000Z'
let seq = 0
const nextId = () => `01KPQN200000000000000000${String(++seq).padStart(2, '0')}`
const base = () => ({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT })

const FOOD = defaultCategoryId(1) // Jedzenie – daily
const FUN = defaultCategoryId(6) // Rozrywka i hobby – daily
const GIFTS = defaultCategoryId(9) // Prezenty i inne – planned

it('PLN-2: „Podstawowy przydział” grudnia = pula dzienna silnika (koperta po pokryciu nie mniej niż 0 zł)', () => {
  const s = createDefaultSettings(AT).settings
  const settings = { ...s, budget: { ...s.budget, start: '2026-12-01' } }
  // December: Jedzenie 1 500 zł, Rozrywka 600 zł, Prezenty 100 zł; on 10.12 300 zł of Jedzenie's limit covered Prezenty,
  // then Jedzenie's limit lowered to 200 zł (the plan as it is now).
  const plan = monthPlanSchema.parse({
    ...base(),
    month: '2026-12',
    salary: zl(5000),
    envelopes: { [FOOD]: zl(200), [FUN]: zl(600), [GIFTS]: zl(100) },
    envelopeCovers: [{ id: nextId(), from: FOOD, to: GIFTS, amount: zl(300), at: '2026-12-10T10:00:00.000Z' }]
  })
  const balances = [balanceSchema.parse({ ...base(), date: '2026-12-01', accountId: MBANK_ACCOUNT_ID, kind: 'opening', amount: zl(20000) })]
  const fleet = computeFleet({ settings, transactions: [], months: [plan], balances, now: '2026-12-22T12:00:00+01:00' })
  // The engine: Jedzenie max(0, 200 − 300) = 0 zł + Rozrywka 600 zł = 600 zł → 19,35 zł a day.
  expect(fleet.daily?.limit).toBe(zl(600))
  expect(fleet.daily?.base).toBe(Math.floor(zl(600) / 31))
  const split = salarySplit(plan, '2026-12', [], settings.categories, sinkingOf(fleet.log, '2026-12'), lootExtraOf(fleet.log, '2026-12'), {
    extra: envelopeExtraOf(fleet.log, '2026-12', [plan])
  })
  // The month's plan says the same as the engine („as the engine” – `SalarySplit.dailyBase`).
  expect(split.dailyBase).toBe(fleet.daily!.base)
})
