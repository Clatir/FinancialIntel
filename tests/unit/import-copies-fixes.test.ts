/**
 * One operation and its copies (`shared/import/copies.ts`) – the correctness review of 22.12.2026, IMR-1–IMR-3: the kept
 * one takes the copy's whole decision of money when it has none (D140: a member's gift, the way of their money, a shared
 * purchase's split), another gift, advance or way of a member's money in a copy is „inna decyzja w kopii” – not ticked by
 * default (D141), and a copy removed never takes its tags or a return awaited with it.
 */
import { describe, expect, it } from 'vitest'
import { partsOf } from '@shared/calc/operations'
import { takeUserData } from '@shared/import/copies'
import { findDuplicates, mergeDuplicate } from '@shared/import/duplicates'
import { defaultCategoryId, MBANK_ACCOUNT_ID, SCHEMA_VERSION, transactionSchema, type Transaction } from '@shared/schema'

const NOW = '2026-10-17T12:00:00.000Z'
const LATER = '2026-10-17T13:00:00.000Z'
let seq = 0
const id = () => `01K5A00000000000000000${String(++seq).padStart(4, '0')}`
const FUN = defaultCategoryId(1, 1)
const ANNA = id()
const LINE_ME = id()
const LINE_ANNA = id()

const tx = (over: Partial<Transaction>): Transaction =>
  transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: id(), createdAt: NOW, updatedAt: NOW, date: '2026-10-10', accountId: MBANK_ACCOUNT_ID, amount: -4000, ...over })
const bank = (key: string, counterparty: string, operation = 'ZAKUP PRZY UŻYCIU KARTY W KRAJU') => ({ format: 'mbank' as const, key, description: counterparty, counterparty, operation, category: '', pending: false, importedAt: NOW })

describe('IMR-1 (D140): scalenie przenosi z kopii całą decyzję pieniędzy', () => {
  it('IMR-1: wpis bez decyzji i kopia z „prezentem” domownika – scalona operacja zostaje prezentem (nikt nic nie oddaje)', () => {
    // A quick entry without a category (no decision) and the bank's copy decided: Anna's purchase as her gift (D83).
    const quick = tx({ counterparty: 'Kino' })
    const copy = tx({ counterparty: 'KINO', bank: bank('mbank:kino:0', 'KINO'), categoryId: FUN, refundable: true, memberId: ANNA, gift: true })

    // The panel's group: a sure pair, no conflict – ticked by default.
    const groups = findDuplicates([quick, copy], [])
    expect(groups).toHaveLength(1)
    expect(groups[0]).toMatchObject({ kind: 'manual', keep: quick.id, remove: [copy.id], conflict: false })
    expect(groups[0]!.ask).toBeFalsy()

    const merged = mergeDuplicate(quick, [copy], 'manual', NOW)
    expect(merged).toMatchObject({ categoryId: FUN, refundable: true, memberId: ANNA })
    expect(merged.gift).toBe(true)
    expect(partsOf(merged).every((p) => p.gift)).toBe(true)
  })

  it('rodzaj wpływu domownika (zaliczka) i podział wspólnego zakupu przechodzą z kopii', () => {
    // An operation without a decision takes the copy's: Anna's advance for the future…
    const undecided = tx({ amount: 50000 })
    const advance = tx({ kind: 'income', amount: 50000, memberId: ANNA, inflowKind: 'advance', advance: true })
    expect(takeUserData(undecided, [advance], NOW)).toMatchObject({ kind: 'income', memberId: ANNA, inflowKind: 'advance', advance: true })

    // …and a purchase shared with her: its lines and the split they were made by (D83).
    const share = { mode: 'equal' as const, lines: [{ memberId: null, value: 0, gift: false }, { memberId: ANNA, value: 0, gift: true }] }
    const splits = [
      { id: LINE_ME, amount: -2000, categoryId: FUN, refundable: false, memberId: null, advance: false, note: '' },
      { id: LINE_ANNA, amount: -2000, categoryId: FUN, refundable: true, memberId: ANNA, advance: false, gift: true, note: '' }
    ]
    const shared = tx({ categoryId: FUN, splits, share })
    const merged = takeUserData(tx({}), [shared], NOW)
    expect(merged.share).toEqual(shared.share)
    expect(merged.splits).toEqual(shared.splits)
  })
})

describe('IMR-2 (D141): inny prezent, zaliczka albo rodzaj wpływu domownika w kopii to konflikt', () => {
  it('IMR-2: kopia z innym celem wpłaty domownika (inflowKind) albo innym „prezentem” to konflikt – grupa niezaznaczona', () => {
    // The same row imported on two computers before the folder synced (same-row). Computer 1: Anna's own income; computer 2:
    // a repayment (no `inflowKind` = 'repay') with a note – it has more of the user's data, so it stays.
    const row = bank('mbank:anna:0', 'ANNA X', 'PRZELEW PRZYCHODZĄCY')
    const income = tx({ kind: 'income', amount: 50000, memberId: ANNA, inflowKind: 'income', bank: row, updatedAt: LATER })
    const repay = tx({ kind: 'income', amount: 50000, memberId: ANNA, note: 'od Ani', bank: row })
    const [g1] = findDuplicates([income, repay], [])
    expect(g1).toMatchObject({ kind: 'same-row', keep: repay.id, remove: [income.id] })
    // The kept one says a repayment, the copy Anna's income: another decision of her money.
    expect(mergeDuplicate(repay, [income], 'same-row', NOW).inflowKind).toBeUndefined()
    expect(g1!.conflict).toBe(true)

    // The same with a purchase Anna finances: her gift on one computer, to be paid back on the other.
    const card = bank('mbank:kino:0', 'KINO')
    const gift = tx({ categoryId: FUN, refundable: true, memberId: ANNA, gift: true, bank: card, updatedAt: LATER })
    const owed = tx({ categoryId: FUN, refundable: true, memberId: ANNA, note: 'kino z Anią', bank: card })
    const [g2] = findDuplicates([gift, owed], [])
    expect(g2).toMatchObject({ kind: 'same-row', keep: owed.id, remove: [gift.id] })
    expect(g2!.conflict).toBe(true)
  })

  it('„spłata, reszta jako zaliczka” kontra „reszta jako przychód” i linia z innym celem albo prezentem – konflikt', () => {
    const row = bank('mbank:anna:1', 'ANNA X', 'PRZELEW PRZYCHODZĄCY')
    const restIncome = tx({ kind: 'income', amount: 50000, memberId: ANNA, note: 'od Ani', bank: row })
    const restAdvance = tx({ kind: 'income', amount: 50000, memberId: ANNA, advance: true, bank: row, updatedAt: LATER })
    expect(findDuplicates([restIncome, restAdvance], [])[0]).toMatchObject({ keep: restIncome.id, conflict: true })

    // A member's line of an income: another way of their money.
    const line = (over: object) => [{ id: LINE_ANNA, amount: 20000, categoryId: FUN, refundable: false, memberId: ANNA, advance: false, note: '', ...over }]
    const lineRepay = tx({ kind: 'income', amount: 50000, splits: line({}), note: 'wspólny przelew', bank: bank('mbank:x:0', 'X', 'PRZELEW PRZYCHODZĄCY') })
    const lineIncome = tx({ kind: 'income', amount: 50000, splits: line({ inflowKind: 'income' }), bank: lineRepay.bank, updatedAt: LATER })
    expect(findDuplicates([lineRepay, lineIncome], [])[0]).toMatchObject({ keep: lineRepay.id, conflict: true })

    // A purchase's line Anna finances: her gift in one copy only.
    const lines = (gift: boolean) => [
      { id: LINE_ME, amount: -2000, categoryId: FUN, refundable: false, memberId: null, advance: false, note: '' },
      { id: LINE_ANNA, amount: -2000, categoryId: FUN, refundable: true, memberId: ANNA, advance: false, gift, note: '' }
    ]
    const card = bank('mbank:kino:1', 'KINO')
    const owedLine = tx({ categoryId: FUN, splits: lines(false), note: 'kino', bank: card })
    const giftLine = tx({ categoryId: FUN, splits: lines(true), bank: card, updatedAt: LATER })
    expect(findDuplicates([owedLine, giftLine], [])[0]).toMatchObject({ keep: owedLine.id, conflict: true })
  })

  it('ta sama decyzja zapisana inaczej to nie konflikt: brak celu = spłata, „advance” przy jawnym przychodzie nic nie znaczy', () => {
    const row = bank('mbank:anna:2', 'ANNA X', 'PRZELEW PRZYCHODZĄCY')
    const none = tx({ kind: 'income', amount: 50000, memberId: ANNA, note: 'od Ani', bank: row })
    const repay = tx({ kind: 'income', amount: 50000, memberId: ANNA, inflowKind: 'repay', bank: row, updatedAt: LATER })
    expect(findDuplicates([none, repay], [])[0]).toMatchObject({ keep: none.id, conflict: false })

    const row2 = bank('mbank:anna:3', 'ANNA X', 'PRZELEW PRZYCHODZĄCY')
    const a = tx({ kind: 'income', amount: 50000, memberId: ANNA, inflowKind: 'income', note: 'pensja Ani', bank: row2 })
    const b = tx({ kind: 'income', amount: 50000, memberId: ANNA, inflowKind: 'income', advance: true, bank: row2, updatedAt: LATER })
    expect(findDuplicates([a, b], [])[0]).toMatchObject({ keep: a.id, conflict: false })
  })
})

describe('IMR-3: usuwana kopia nie zabiera tagów ani oczekiwanego zwrotu', () => {
  it('IMR-3: zostająca operacja przejmuje z usuwanej kopii tagi i oczekiwany zwrot', () => {
    // The same row imported on two computers (same-row). Computer A: the category, a return awaited and a tax-relief tag;
    // computer B: the category and a note – more of the user's data by `userContent`, so B stays and A goes.
    const row = bank('mbank:net:0', 'SKLEP INTERNETOWY')
    const awaitReturn = { amount: 20000, until: '2027-01-10', closedAt: null }
    const a = tx({ amount: -40000, categoryId: FUN, awaitReturn, tags: ['ulga-internet'], bank: row, updatedAt: LATER })
    const b = tx({ amount: -40000, categoryId: FUN, note: 'router', bank: row })
    const [g] = findDuplicates([a, b], [])
    // The same decision – no conflict, ticked by default.
    expect(g).toMatchObject({ kind: 'same-row', keep: b.id, remove: [a.id], conflict: false })

    const merged = mergeDuplicate(b, [a], 'same-row', NOW)
    expect(merged.note).toBe('router')
    expect(merged.awaitReturn).toEqual(awaitReturn)
    expect(merged.tags).toEqual(['ulga-internet'])
  })

  it('tagi obu wersji razem (każdy raz), zwrot zostającej ma pierwszeństwo, bez tagów nic nie dopisane', () => {
    const mine = { amount: 5000, until: '2027-01-05', closedAt: null }
    const theirs = { amount: 9000, until: '2027-02-01', closedAt: null }
    const kept = tx({ categoryId: FUN, tags: ['Wyjazd', 'ulga-internet'], awaitReturn: mine })
    const copy = tx({ categoryId: FUN, tags: ['#ulga internet', 'Remont'], awaitReturn: theirs })
    const merged = takeUserData(kept, [copy], NOW)
    expect(merged.tags).toEqual(['Wyjazd', 'ulga-internet', 'Remont'])
    expect(merged.awaitReturn).toEqual(mine)

    const plain = takeUserData(tx({ categoryId: FUN }), [tx({ categoryId: FUN, note: 'x' })], NOW)
    expect(plain.tags).toBeUndefined()
    expect(plain.awaitReturn).toBeUndefined()
  })
})
