import { useMemo } from 'react'
import type { BrandAliases } from '@shared/import/aliases'
import { keywordProposals } from '@shared/import/learn'
import type { Choice, ImportGroup } from '@shared/import/reconcile'
import { mergeTarget, similarPairs, type SimilarPair, type SimilarSide, type SimilarWhy } from '@shared/import/similar'
import type { ImportRule, TxKind } from '@shared/schema'
import { countLabel } from '../../lib/format'
import { canWrite, useData, useFolderLocked } from '../../store/data'
import { toast } from '../../store/ui'
import { Badge, Panel } from '../../components/ui'
import { useCategories } from '../operations/pickers'
import { addKeywordRule, dismissSimilar, mergeNames, ruleDecisionText } from './rules'
import { closeProposal, ownNamesWith, useImport, useImportGroups } from './state'

const NO_RULES: ImportRule[] = []
const NO_ALIASES: BrandAliases = {}
const NO_DISMISSED: Record<string, string> = {}
const NO_NAMES: string[] = []

const operations = (n: number) => countLabel(n, 'operacja', 'operacje', 'operacji')

const WHY: Record<SimilarWhy, string> = { words: 'te same słowa', cut: 'ucięta nazwa', typo: 'literówka', first: 'ta sama nazwa na początku' }

/** One pair's names as one: into the one with the user's rules, else the bigger; with „Cofnij” (each pair on its own – 1.2.3). */
function mergePair(p: SimilarPair): void {
  const into = mergeTarget([p.a, p.b])
  const from = into === p.a ? p.b : p.a
  const undo = mergeNames([{ into: { key: into.brand, label: into.label }, from: [{ key: from.brand, label: from.label }] }])
  if (!undo) toast('Te nazwy są już połączone.', 'info', 4000)
  else toast(`Połączono „${from.label}” z „${into.label}” – kolejne importy też je połączą.`, 'success', 6000, { label: 'Cofnij', run: undo })
}

function Side({ side, catLabel }: { side: SimilarSide; catLabel: (id: string | null) => string }) {
  const rule = side.rules[0]
  return (
    <span className="min-w-0 truncate" title={side.names.length > 1 ? `Nazwy w banku: ${side.names.join(' · ')}` : undefined}>
      <span className="text-fg-strong">{side.label}</span>
      <span className="text-muted"> · {side.count ? operations(side.count) : rule ? `Twoja reguła: ${ruleDecisionText(rule, catLabel)}` : 'Twoja reguła'}</span>
    </span>
  )
}

/**
 * „Podobne nazwy” (1.2.2, D78 – idea 5): names that look like one counterparty, outside the dictionary of chains;
 * „Połącz” = one group and one rule from now on (an alias of the brand), „To nie to samo” = not offered again.
 */
export function SimilarPanel() {
  const groups = useImportGroups()
  const rules = useData((s) => s.fi?.settings.import.rules ?? NO_RULES)
  const aliases = useData((s) => s.fi?.settings.import.aliases ?? NO_ALIASES)
  const dismissed = useData((s) => s.fi?.settings.import.notSimilar ?? NO_DISMISSED)
  const readOnly = useFolderLocked()
  const cats = useCategories()
  // All the pairs once per file, rules and merges (W33); „To nie to samo” only filters them.
  const all = useMemo(() => similarPairs(groups, { rules, aliases, limit: Infinity }), [groups, rules, aliases])
  const pairs = useMemo(() => all.filter((p) => !dismissed[p.key]).slice(0, 60), [all, dismissed])
  if (!pairs.length) return null
  const catLabel = (id: string | null) => cats.label(id)
  return (
    <Panel title="Podobne nazwy">
      <div className="flex flex-col gap-1 text-[12px]" data-testid="similar-names">
        <p className="text-[11.5px] text-muted">
          Te nazwy wyglądają na jednego sprzedawcę albo jedną osobę (inna kolejność słów, ucięta nazwa, literówka). Sprawdź każdą parę: „Połącz” – jedna grupa i jedna reguła,
          także w kolejnych importach; połączenie cofniesz w Ustawieniach → Import z banku.
        </p>
        {pairs.map((p) => (
          <div key={p.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-b border-line/60 py-1 last:border-b-0" data-testid="similar-pair" data-key={p.key}>
            <span className="flex min-w-0 flex-wrap items-center gap-x-1.5">
              <Side side={p.a} catLabel={catLabel} />
              <span className="text-dim">⟷</span>
              <Side side={p.b} catLabel={catLabel} />
              <Badge>{WHY[p.why]}</Badge>
            </span>
            <span className="flex shrink-0 gap-1.5">
              <button className="btn h-[22px]" disabled={readOnly} onClick={() => mergePair(p)} data-testid="similar-merge">
                Połącz
              </button>
              <button className="btn btn-ghost h-[22px]" disabled={readOnly} onClick={() => dismissSimilar(p.key)} data-testid="similar-dismiss">
                To nie to samo
              </button>
            </span>
          </div>
        ))}
      </div>
    </Panel>
  )
}

type Mergeable = SimilarSide & { chain: boolean }

/**
 * The names of the ticked groups that can be one (1.2.2): each brand once, null when not two of them – or when two are
 * chains of the dictionary (never one).
 */
export function namesToMerge(groups: readonly ImportGroup[], selected: Readonly<Record<string, true>>): Mergeable[] | null {
  const brands = new Map<string, Mergeable>()
  for (const g of groups) {
    if (!selected[g.group] || !g.brand) continue
    const b = brands.get(g.brand)
    if (b) b.count += g.rows.length
    else brands.set(g.brand, { brand: g.brand, label: g.label, names: g.names, count: g.rows.length, rules: [], chain: g.chain })
  }
  const all = [...brands.values()]
  return all.length >= 2 && all.filter((b) => b.chain).length <= 1 ? all : null
}

/** The ticked groups' names as one (1.2.2): when the similar names do not see it („MOKKA DWORZEC”, „KAFEJKA MOKKA”). */
export function mergeSelectedNames(groups: readonly ImportGroup[], selected: Readonly<Record<string, true>>): void {
  const all = namesToMerge(groups, selected)
  if (!all || !canWrite()) return
  const rules = useData.getState().fi?.settings.import.rules ?? []
  for (const b of all) b.rules = rules.filter((r) => r.mode === 'exact' && r.match === b.brand)
  const into = all.find((b) => b.chain) ?? mergeTarget(all)
  const undo = mergeNames([{ into: { key: into.brand, label: into.label }, from: all.filter((b) => b !== into).map((b) => ({ key: b.brand, label: b.label })) }])
  if (!undo) toast('Te nazwy są już połączone.', 'info', 4000)
  else toast(`Połączono z „${into.label}”: ${all.length - 1} – kolejne importy też je połączą.`, 'success', 6000, { label: 'Cofnij', run: undo })
}

/**
 * Learning from a decision (1.2.2, D78 – idea 6): under the group the user decided last, the words of its names that a
 * keyword rule could decide other operations of the file by, with how many – a click makes it the user's keyword.
 */
export function RuleProposal({ g, choice }: { g: ImportGroup; choice: Choice }) {
  const groups = useImportGroups()
  const choices = useImport((s) => s.choices)
  const file = useImport((s) => s.file)
  // The file's account: a rule's condition of it (AP-45) – as the plan read the rows.
  const accountId = useImport((s) => s.accountId)
  const rules = useData((s) => s.fi?.settings.import.rules ?? NO_RULES)
  const own = useData((s) => s.fi?.settings.import.ownNames ?? NO_NAMES)
  const readOnly = useFolderLocked()
  const cats = useCategories()
  // The holder's names (the settings' and the file's) are no keyword.
  const proposals = useMemo(
    () => keywordProposals(groups, g, choice, { rules, choices, ownNames: ownNamesWith(own, file), accountId }),
    [groups, g, choice, rules, choices, file, own, accountId]
  )
  if (!proposals.length) return null
  const label = (group: string) => groups.find((x) => x.group === group)?.label ?? ''
  // The decision as the settings write the rule (N16): what the keyword will hold.
  const decision = ruleDecisionText(
    { kind: choice.kind, categoryId: choice.categoryId, refundable: choice.refundable, household: choice.household, memberId: choice.memberId, gift: choice.gift, share: choice.share ?? undefined, counterAccountId: choice.counterAccountId },
    (id) => cats.label(id)
  )
  // With „Cofnij” (review I2-7, T676): a word clicked by mistake decides this file and the next imports.
  const take = (text: string, rows: number) => {
    const err = addKeywordRule(
      {
        keyword: text,
        direction: g.direction,
        kind: choice.kind as TxKind,
        categoryId: choice.categoryId,
        refundable: choice.refundable,
        household: choice.household,
        memberId: choice.memberId,
        gift: choice.gift,
        share: choice.share,
        counterAccountId: choice.counterAccountId
      },
      `Słowo „${text}” → ${decision}: jeszcze ${operations(rows)} w tym pliku i kolejne importy.`
    )
    if (err) {
      toast(err, 'error', 5000)
      return
    }
    closeProposal(g.group)
  }
  return (
    <div className="mt-1 flex flex-wrap items-center gap-1.5 pl-12 text-[11px] text-muted" data-testid="import-proposal">
      <span>Reguła na słowo – {decision}:</span>
      {proposals.map((p) => (
        <button
          key={p.keyword}
          type="button"
          className="btn h-[20px] px-1.5 text-[11px]"
          disabled={readOnly}
          title={`Obejmie też: ${p.groups.map(label).join(', ')}. Kolejne importy rozpoznają to słowo w nazwie albo tytule same.`}
          onClick={() => take(p.text, p.rows.length)}
          data-testid="import-proposal-word"
          data-keyword={p.keyword}
        >
          „{p.text}” · jeszcze {operations(p.rows.length)}
        </button>
      ))}
      <button type="button" className="text-dim hover:text-fg-strong hover:underline" onClick={() => closeProposal(g.group)} data-testid="import-proposal-close">
        nie, dziękuję
      </button>
    </div>
  )
}
