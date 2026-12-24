import { MenuButton } from '../../components/MenuButton'

export interface SplitItem {
  label: string
  hint: string
  testId: string
  run: () => void
}

/**
 * „Podziel…” (Z7, UX-37): one button for the two ways to split a purchase – into categories (a receipt's lines) or between
 * people (a shared purchase). Each item does what its own button did before (the caller gives them; no household
 * member – no second item).
 */
export function SplitMenu({ items, testId }: { items: SplitItem[]; testId: string }) {
  return (
    <MenuButton items={items} testId={testId} label="Podziel" title="Podziel zakup: na kategorie (paragon) albo na osoby (wspólny zakup)" className="btn shrink-0">
      Podziel…
    </MenuButton>
  )
}
