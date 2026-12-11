import { useContext } from 'react'
import { newId } from '@shared/ids'
import { envelopeKind, type Category, type EnvelopeKind } from '@shared/schema'
import { updateSettings, useFolderLocked } from '../../store/data'
import { IconPlus, IconTrash } from '../../components/icons'
import { CompactContext, NameInput, Panel, Segmented, cx } from '../../components/ui'
import { useTapOnce } from '../../lib/useTapGuard'
import { useCategories } from '../operations/pickers'
import { archiveMain, deleteCategory, patchCategory } from './categories'

function addCategory(parentId: string | null, name: string): void {
  const c: Category = { id: newId(), name, parentId, envelope: parentId ? null : 'planned', system: null, archived: false }
  updateSettings((f) => {
    const list = f.settings.categories
    // A subcategory goes after its siblings, a main category at the end of the main ones.
    const at = parentId ? Math.max(list.findIndex((x) => x.id === parentId), ...list.map((x, i) => (x.parentId === parentId ? i : -1))) + 1 : list.length
    return { ...f, settings: { ...f.settings, categories: [...list.slice(0, at), c, ...list.slice(at)] } }
  })
}

const freeName = (taken: string[], base: string) => {
  let name = base
  for (let i = 2; taken.includes(name.toLowerCase()); i++) name = `${base} ${i}`
  return name
}

/**
 * Ustawienia → Kategorie (D25, D68): main categories with subcategories. A main category's envelope (D16):
 * „codzienna” = part of today's energy, „planowa” = a monthly limit. Archiving hides a category (old operations keep
 * it); „usuń” takes only one nothing uses (AP-9, N-PC-7).
 */
export function CategoriesTab() {
  const cats = useCategories()
  const readOnly = useFolderLocked()
  const compact = useContext(CompactContext)
  const tap = useTapOnce()
  const mains = [...cats.mains.filter((c) => !c.archived), ...cats.mains.filter((c) => c.archived)]
  const mainNames = cats.mains.map((c) => c.name.toLowerCase())
  return (
    <Panel
      title="Kategorie"
      actions={
        <button className="btn h-[22px]" onClick={() => tap('category-add', () => addCategory(null, freeName(mainNames, 'Nowa kategoria')))} data-testid="category-add">
          <IconPlus size={12} /> Kategoria
        </button>
      }
    >
      <p className="mb-2 text-[11.5px] text-muted">
        Koperta kategorii głównej: <b className="text-fg">codzienna</b> – jej wydatki tworzą kwotę „na dziś” (dzienny przydział), <b className="text-fg">planowa</b> –
        własny limit miesięczny, nie rusza dziennego przydziału. Archiwizacja ukrywa kategorię, a dawne operacje ją zachowują; usunąć można tylko kategorię, której
        nic nie używa (operacje, plany miesięcy, reguły importu, stałe koszty, pozycje planowane, widoki). Kategorie są wspólne dla wszystkich komputerów.
      </p>
      {!cats.mains.some((c) => !c.archived && envelopeKind(c) === 'daily') && (
        <p className="mb-2 text-[11.5px] text-accent" data-testid="categories-no-daily-warning">
          Uwaga: żadna aktywna kategoria główna nie ma koperty <b>codzienna</b> – „Na dziś” na Pulpicie będzie wynosić 0,00 zł, a wydatki bez kategorii dadzą przekroczenie dnia.
        </p>
      )}
      <div className="flex flex-col" data-testid="categories">
        {mains.map((main) => {
          const subs = cats.childrenOf(main.id)
          const subNames = subs.map((s) => s.name.toLowerCase())
          return (
            <div key={main.id} className={cx('border-b border-line/70 py-1.5 last:border-b-0', main.archived && 'opacity-55')} data-testid="category-row" data-name={main.name}>
              <div className="flex flex-wrap items-center gap-2">
                <NameInput
                  className={cx('font-semibold', compact ? 'w-full' : 'w-[200px]')}
                  value={main.name}
                  maxLength={40}
                  emptyMessage="Kategoria musi mieć nazwę."
                  validate={(name) => (name.toLowerCase() !== main.name.toLowerCase() && mainNames.includes(name.toLowerCase()) ? 'Taka kategoria już jest.' : null)}
                  onChange={(name) => patchCategory(main.id, { name })}
                  aria-label="Nazwa kategorii"
                  data-testid="category-name"
                />
                <Segmented<EnvelopeKind | 'none'>
                  size="sm"
                  value={envelopeKind(main) ?? (main.envelope ? null : 'none')}
                  onChange={(v) => patchCategory(main.id, { envelope: v === 'none' ? null : v })}
                  options={[
                    { value: 'daily', label: 'codzienna' },
                    { value: 'planned', label: 'planowa' },
                    { value: 'none', label: 'bez koperty' }
                  ]}
                  aria-label="Koperta"
                />
                {main.system === 'cash' && <span className="text-[11px] text-dim">wypłata z bankomatu</span>}
                <span className="flex-1" />
                {!main.archived && (
                  <button type="button" className="btn h-[22px]" onClick={() => tap(`category-add-sub:${main.id}`, () => addCategory(main.id, freeName(subNames, 'nowa')))} data-testid="category-add-sub">
                    <IconPlus size={12} /> podkategoria
                  </button>
                )}
                {main.system == null && (
                  <button type="button" className="btn h-[22px]" onClick={() => tap(`category-archive:${main.id}`, () => (main.archived ? patchCategory(main.id, { archived: false }) : archiveMain(main)))} data-testid="category-archive">
                    {main.archived ? 'przywróć' : 'archiwizuj'}
                  </button>
                )}
                {main.system == null && (
                  <button
                    type="button"
                    className="btn h-[22px]"
                    disabled={readOnly}
                    onClick={() => tap(`category-delete:${main.id}`, () => void deleteCategory(main.id))}
                    title={subs.length ? 'Usuń kategorię z podkategoriami – tylko gdy nic ich nie używa' : 'Usuń kategorię – tylko gdy nic jej nie używa'}
                    data-testid="category-delete"
                  >
                    usuń
                  </button>
                )}
              </div>
              {subs.length > 0 && (
                <div className={cx('mt-1 flex flex-wrap gap-x-3 gap-y-1 pl-4', compact && 'flex-col')}>
                  {subs.map((sub) => (
                    <span key={sub.id} className={cx('flex items-center gap-1', compact && 'w-full', sub.archived && 'opacity-55')} data-testid="subcategory" data-name={sub.name}>
                      <NameInput
                        className={compact ? 'min-w-0 flex-1' : 'w-[150px]'}
                        value={sub.name}
                        maxLength={40}
                        emptyMessage="Podkategoria musi mieć nazwę."
                        validate={(name) => (name.toLowerCase() !== sub.name.toLowerCase() && subNames.includes(name.toLowerCase()) ? 'Taka podkategoria już jest.' : null)}
                        onChange={(name) => patchCategory(sub.id, { name })}
                        aria-label={`Podkategoria ${sub.name}`}
                      />
                      <button
                        type="button"
                        className="text-[11px] text-dim hover:text-fg-strong"
                        title={sub.archived ? 'Przywróć' : 'Archiwizuj (dawne operacje zachowają kategorię)'}
                        aria-label={`${sub.archived ? 'Przywróć' : 'Archiwizuj'} podkategorię ${sub.name}`}
                        onClick={() => tap(`category-archive:${sub.id}`, () => patchCategory(sub.id, { archived: !sub.archived }))}
                      >
                        {sub.archived ? '↺' : '×'}
                      </button>
                      <button
                        type="button"
                        className="text-dim hover:text-fg-strong disabled:opacity-50"
                        disabled={readOnly}
                        title="Usuń podkategorię – tylko gdy nic jej nie używa"
                        aria-label={`Usuń podkategorię ${sub.name}`}
                        onClick={() => tap(`category-delete:${sub.id}`, () => void deleteCategory(sub.id))}
                        data-testid="subcategory-delete"
                      >
                        <IconTrash size={11} />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </Panel>
  )
}
