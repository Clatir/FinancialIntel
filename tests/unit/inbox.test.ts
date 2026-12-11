import { describe, expect, it } from 'vitest'
import { INBOX_KINDS, inboxItems, uncategorizedOf, type InboxInput } from '@shared/calc/inbox'
import type { Delivery } from '@shared/calc/dock'
import { MBANK_ACCOUNT_ID, SCHEMA_VERSION, transactionSchema, XTB_WALLET_ACCOUNT_ID, type Transaction } from '@shared/schema'

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-10-01T10:00:00.000Z'
let seq = 0
const nextId = () => `01K4000000000000000000${String(++seq).padStart(4, '0')}`
const tx = (date: string, over: Partial<Transaction> = {}): Transaction =>
  transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT, date, accountId: MBANK_ACCOUNT_ID, amount: -zl(10), ...over })
const money = (g: number) => `${(g / 100).toFixed(2)} zł`

const delivery = (state: Delivery['state'], amount: number, date = '2026-10-17'): Delivery => ({
  key: `ictj:${nextId()}`,
  state,
  direction: 'in',
  date,
  amount,
  entry: { id: nextId(), kind: 'withdrawal', date, amount, pool: 'current', note: '', updatedAt: null },
  transaction: null,
  docking: null,
  wallet: false,
  missingEntry: false,
  mismatch: false,
  near: false,
  poolChanged: false,
  extra: [],
  orphans: [],
  entryGone: false,
  walletTyped: false
})

const input = (over: Partial<InboxInput> = {}): InboxInput => ({
  today: '2026-10-19',
  started: true,
  deliveries: [],
  conflicts: 0,
  problems: 0,
  uncategorized: { count: 0, amount: 0, from: '2026-09-01' },
  duplicates: 0,
  members: [],
  memberName: (id) => (id === 'M1' ? 'Babcia' : 'Tata'),
  confirmations: [],
  loot: { month: null, amount: 0 },
  money,
  ...over
})

describe('meldunki do rozpatrzenia (1.6.0, F6)', () => {
  it('bez spraw – pusta skrzynka', () => {
    expect(inboxItems(input())).toEqual([])
  })

  it('każdy rodzaj meldunku w kolejności skrzynki – jedna linia na dostawę, osobę i konto', () => {
    const items = inboxItems(
      input({
        deliveries: [delivery('pending', zl(1200)), delivery('waiting', zl(300)), delivery('docked', zl(500)), delivery('pending', zl(80))],
        // A top-up of XTB against the firewall found only in the bank (DO sp. 12, 1.15.9): to confirm.
        topUps: [{ txId: 'F1', date: '2026-10-16', amount: zl(200) }],
        conflicts: 1,
        problems: 2,
        uncategorized: { count: 3, amount: zl(54.2), from: '2026-09-01' },
        duplicates: 2,
        // A bank's operation back after its deletion (AF-1, 1.15.5).
        returned: [{ id: '01KRETURNED000000000000001', accountId: MBANK_ACCOUNT_ID, date: '2026-09-25', amount: -zl(31.95), name: 'ZABKA Z1234', deletedAt: '2026-09-26T08:00:00.000Z', cameWith: 'lista' }],
        members: [
          { memberId: 'M1', owed: zl(120), deposit: 0, open: [{ txId: 'x', date: '2026-10-03', amount: zl(120) }], since: '2026-10-03', unassigned: [{ txId: 'p', date: '2026-10-05', amount: zl(30) }] },
          { memberId: 'M2', owed: 0, deposit: zl(50), open: [], since: null, unassigned: [] }
        ],
        // A member's advance for the future that left the debt unpaid (AP-4, 1.15.6).
        advances: [{ memberId: 'M1', owed: zl(120), items: [{ txId: 'A1', date: '2026-10-06', amount: zl(100) }] }],
        confirmations: [
          { accountId: MBANK_ACCOUNT_ID, name: 'mBank', last: '2026-09-10', opened: '2026-09-01' },
          { accountId: XTB_WALLET_ACCOUNT_ID, name: 'Portfel XTB', last: null, opened: '2026-09-01' }
        ],
        loot: { month: '2026-09', amount: zl(340) },
        // A fee overdue (UX-31, 1.21.0): the fees' state of Ładownia – one report a container.
        fees: [
          { containerId: 'K3', name: 'Czynsz', amount: zl(1500), cycleMonths: 1, day: 10, dayFrom: 'set', due: '2026-09-10', from: '2026-08-27', state: 'overdue', importPending: false, payments: [], paid: 0, carried: true, payToday: true, planned: null },
          { containerId: 'K3', name: 'Czynsz', amount: zl(1500), cycleMonths: 1, day: 10, dayFrom: 'set', due: '2026-10-10', from: '2026-09-26', state: 'overdue', importPending: false, payments: [], paid: 0, carried: false, payToday: false, planned: null }
        ],
        corrections: [{ later: { id: 'C2', date: '2026-10-12', amount: zl(50), accountId: MBANK_ACCOUNT_ID }, earlier: { date: '2026-10-11', updatedBy: 'LAPTOP' } }],
        // Transfers of before 1.7.0 (F10): the pairs together, a side twice and a missing side apart.
        transfers: [
          { issue: { kind: 'pair', keep: tx('2026-10-02', { kind: 'transfer' }), drop: tx('2026-10-02', { kind: 'transfer', accountId: XTB_WALLET_ACCOUNT_ID, amount: zl(10) }) }, key: 'P' },
          {
            issue: {
              kind: 'double',
              keep: tx('2026-10-05', { kind: 'transfer', amount: -zl(500), counterAccountId: XTB_WALLET_ACCOUNT_ID, bothSides: true }),
              drop: tx('2026-10-06', { kind: 'transfer', accountId: XTB_WALLET_ACCOUNT_ID, amount: zl(500) }),
              date: '2026-10-06',
              settled: false
            },
            key: 'D'
          },
          { issue: { kind: 'lone', tx: tx('2026-10-07', { kind: 'transfer', amount: -zl(200), counterAccountId: XTB_WALLET_ACCOUNT_ID }) }, key: 'L' }
        ],
        accountName: (id) => (id === XTB_WALLET_ACCOUNT_ID ? 'Portfel XTB' : 'mBank'),
        // The sensors (F31, F34): an unknown signal, a return late.
        anomalies: [{ kind: 'new', key: 'new:T9', txIds: ['T9'], date: '2026-10-12', amount: zl(350), usual: null, name: 'SKLEP ROWEROWY' }],
        returns: [
          { tx: tx('2026-10-01', { amount: -zl(249), counterparty: 'ALLEGRO' }), amount: zl(249), until: '2026-10-15', state: 'late', days: 4, refund: null },
          { tx: tx('2026-10-10', { amount: -zl(99), counterparty: 'ZALANDO' }), amount: zl(99), until: '2026-10-24', state: 'waiting', days: 5, refund: null }
        ],
        // The cargo hold's watch (F9): a new price, a container gone quiet.
        cargo: {
          prices: [{ containerId: 'K1', name: 'Netflix', from: zl(43), to: zl(49), pct: 14, yearly: zl(72), basis: 'payments', payments: [], key: 'price:K1:4900' }],
          dead: [{ containerId: 'K2', name: 'Siłownia', last: '2026-07-12', missed: ['2026-08-12', '2026-09-12'], key: 'dead:K2:2026-09-12' }],
          containers: [
            { id: 'K1', cycleMonths: 1, schedule: [] },
            { id: 'K2', cycleMonths: 1, schedule: [] }
          ]
        }
      })
    )
    expect(items.map((i) => i.kind)).toEqual(['dock', 'dock', 'firewall', 'loot', 'fees', 'folder', 'uncategorized', 'duplicates', 'returned', 'transfers', 'transfers', 'transfers', 'corrections', 'anomalies', 'repayments', 'advances', 'refunds', 'returns', 'cargo', 'cargo', 'balances', 'balances'])
    // The kinds' order is the inbox's.
    expect([...new Set(items.map((i) => i.kind))]).toEqual(INBOX_KINDS)
    const text = (kind: string) => items.filter((i) => i.kind === kind).map((i) => i.text)
    expect(text('dock')).toEqual(['Wypłata z ICTTJ 1200.00 zł (pula Bieżące) do podziału.', 'Wypłata z ICTTJ 80.00 zł (pula Bieżące) do podziału.'])
    expect(items[0]!.ref).toBe(items[0]!.key.slice('dock:'.length))
    expect(text('loot')).toEqual(['Nadwyżka z poprzedniego miesiąca: 340.00 zł – podział do 7. dnia, potem trafi do bufora płynności.'])
    expect(items.filter((i) => i.kind === 'fees').map((i) => [i.ref, i.text, i.action, i.due])).toEqual([['K3', 'Czynsz: 2 terminy bez płatności (wrz–paź), razem 3000.00 zł.', 'Pokaż w Stałych kosztach', '2026-09-10']])
    expect(text('folder')).toEqual(['1 konflikt kopii, 2 pliki z błędem – do rozstrzygnięcia w Synchronizacji.'])
    expect(text('uncategorized')).toEqual(['3 wydatki bez kategorii od 01.09.2026 – razem 54.20 zł.'])
    expect(text('duplicates')).toEqual(['2 możliwe duplikaty – ta sama operacja dwa razy.'])
    expect(text('returned')).toEqual(['mBank: „ZABKA Z1234” z 25.09.2026, 31.95 zł – usunięta przez Ciebie 26.09.2026, wróciła z importem listy operacji i znowu liczy się w saldzie.'])
    // A member's money waiting to be assigned (D91): its operation's editor.
    expect(items.filter((i) => i.kind === 'repayments').map((i) => [i.ref, i.text, i.action])).toEqual([['p', 'Babcia: zwrot 30.00 zł z 05.10 – wskaż, co spłaca (do oddania: 1 zakup).', 'Przypisz']])
    expect(items.filter((i) => i.kind === 'firewall').map((i) => [i.ref, i.text, i.action])).toEqual([['F1', 'Dopłata do XTB 200.00 zł z 16.10 wbrew regule firewall (bufor albo fundusz awaryjny niepełne) – potwierdź, że to Twoja decyzja.', 'Potwierdź']])
    expect(text('transfers')).toEqual([
      '1 przelew między kontami zapisany dawniej jako dwie osobne operacje – połączenie w jedną operację nie zmienia żadnego salda.',
      'mBank → Portfel XTB 05.10, 500.00 zł: strona konta Portfel XTB zapisana też osobno (06.10) – liczy się dwa razy.',
      'mBank → Portfel XTB 07.10, 200.00 zł: zapisany tylko na koncie mBank – saldo konta Portfel XTB go nie ma.'
    ])
    // The pairs together (no key – the action takes them all), each other one by its key.
    expect(items.filter((i) => i.kind === 'transfers').map((i) => [i.ref, i.action])).toEqual([
      [undefined, 'Połącz…'],
      ['D', 'Połącz'],
      ['L', 'Dopisz drugą stronę']
    ])
    // A balance confirmed twice on two computers (B129).
    expect(text('corrections')).toEqual(['mBank: korekta salda 50.00 zł z 12.10 wygląda na powtórzoną – taka sama z 11.10 (LAPTOP); saldo potwierdzone dwa razy, zanim OneDrive przyniósł pierwszą.'])
    expect(text('refunds')).toEqual(['Babcia: do oddania 120.00 zł – najstarszy zakup z 03.10 (16 dni).'])
    expect(items.filter((i) => i.kind === 'advances').map((i) => [i.ref, i.text, i.action])).toEqual([['M1', 'Babcia: wpłata jako zaliczka na przyszłość nie spłaciła długu (06.10 100.00 zł) – ma oddać 120.00 zł. Spłacić?', 'Spłać']])
    expect(text('cargo')).toEqual([
      'Stała opłata wyższa niż zapisana – Netflix: 43.00 zł → 49.00 zł co miesiąc (+14%, +72.00 zł rocznie).',
      'Siłownia: brak płatności od 12.07 (2 terminy bez płatności) – subskrypcja anulowana?'
    ])
    expect(items.filter((i) => i.kind === 'cargo').map((i) => i.ref)).toEqual(['K1', 'K2'])
    expect(text('anomalies')).toEqual(['Nowy kontrahent: SKLEP ROWEROWY 350.00 zł (12.10).'])
    expect(items.filter((i) => i.kind === 'anomalies').map((i) => [i.ref, i.action])).toEqual([['new:T9', 'Pokaż operację']])
    // Only a late return is a report.
    expect(text('returns')).toEqual(['ALLEGRO: 249.00 zł zwrotu nie dotarło od 4 dni (termin 15.10, zakup 01.10).'])
    expect(text('balances')).toEqual(['mBank: saldo potwierdzone 39 dni temu – sprawdź z bankiem.', 'Portfel XTB: saldo bez potwierdzenia od salda otwarcia z 01.09.2026 (48 dni) – sprawdź z bankiem.'])
  })

  it('zaliczki przy długu: „Spłać” spłaci mniej niż mogłyby (przegląd 2 N2) – meldunek mówi ile', () => {
    const text = (repays: number, owed: number) =>
      inboxItems(input({ advances: [{ memberId: 'M1', owed: zl(owed), repays: zl(repays), items: [{ txId: 'A1', date: '2026-10-06', amount: zl(100) }] }] })).find((i) => i.kind === 'advances')?.text
    expect(text(50, 150)).toBe('Babcia: wpłata jako zaliczka na przyszłość nie spłaciła długu (06.10 100.00 zł) – ma oddać 150.00 zł; ta wpłata spłaci z tego 50.00 zł. Spłacić?')
    // All they could – the advance's 100 zł, the debt's 40 zł: as before.
    expect(text(100, 150)).toBe('Babcia: wpłata jako zaliczka na przyszłość nie spłaciła długu (06.10 100.00 zł) – ma oddać 150.00 zł. Spłacić?')
    expect(text(40, 40)).toBe('Babcia: wpłata jako zaliczka na przyszłość nie spłaciła długu (06.10 100.00 zł) – ma oddać 40.00 zł. Spłacić?')
  })

  it('saldo: do 30 dni po potwierdzeniu bez meldunku; konto bez salda otwarcia i potwierdzenia – też nie', () => {
    const at = (last: string | null, opened: string | null) => inboxItems(input({ confirmations: [{ accountId: MBANK_ACCOUNT_ID, name: 'mBank', last, opened }] })).length
    expect(at('2026-09-19', '2026-01-01')).toBe(0)
    expect(at('2026-09-18', '2026-01-01')).toBe(1)
    expect(at(null, '2026-09-25')).toBe(0)
    expect(at(null, '2026-09-18')).toBe(1)
    expect(at(null, null)).toBe(0)
  })

  it('przed startem budżetu – tylko folder danych', () => {
    const items = inboxItems(
      input({
        started: false,
        deliveries: [delivery('pending', zl(100))],
        conflicts: 2,
        uncategorized: { count: 5, amount: zl(50), from: null },
        duplicates: 1,
        loot: { month: '2026-09', amount: zl(10) },
        confirmations: [{ accountId: MBANK_ACCOUNT_ID, name: 'mBank', last: null, opened: '2026-01-01' }]
      })
    )
    expect(items.map((i) => [i.kind, i.text])).toEqual([['folder', '2 konflikty kopii – do rozstrzygnięcia w Synchronizacji.']])
  })

  it('bez kategorii: od startu budżetu, jak znacznik „bez kategorii” – bez podziałów, zakupów domowników, wpływów i szkiców', () => {
    const food = '01KDEFCAT00000000000000101'
    const draft = tx('2026-10-10')
    const list = [
      tx('2026-08-31'),
      tx('2026-09-01', { amount: -zl(20) }),
      tx('2026-10-02', { amount: zl(5) }),
      tx('2026-10-03', { categoryId: food }),
      tx('2026-10-04', { refundable: true, memberId: 'M1' }),
      tx('2026-10-05', { splits: [{ id: nextId(), amount: -zl(10), categoryId: food, refundable: false, memberId: null, advance: false, note: '' }] }),
      tx('2026-10-06', { kind: 'income', amount: zl(100) }),
      // A container's payment and one from a goal have their place in the budget.
      tx('2026-10-07', { containerId: nextId() }),
      tx('2026-10-08', { goalId: nextId() }),
      draft
    ]
    expect(uncategorizedOf(list, '2026-09-01', { [draft.id]: true })).toEqual({ count: 2, amount: zl(15), from: '2026-09-01' })
    expect(uncategorizedOf(list, null).count).toBe(4)
  })
})
