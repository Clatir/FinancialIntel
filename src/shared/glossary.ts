/**
 * The metaphor's glossary (1.10.0, F29): each ship's word with its real meaning – the help (F1) lists them, the
 * bridge's panels say them in their headers' tooltips. The metaphor never stands alone (D34).
 */
export const GLOSSARY = [
  { term: 'Bufor płynności', meaning: 'Bufor na pensje: pieniądze na pensję od siebie na kolejne miesiące (cel – kilka pensji).' },
  { term: 'Fundusz awaryjny', meaning: 'Kilka miesięcy kosztów na nieprzewidziane (cel – miesiące × koszty miesiąca).' },
  { term: 'Pensja', meaning: 'Stała kwota, którą budżet wypłaca sobie co miesiąc z bufora – nie wypłata z XTB.' },
  { term: 'Budżet miesiąca', meaning: 'Pieniądze miesiąca z pensji, w kopertach; „Na dziś” – dzienny przydział z kopert codziennych, nie więcej niż zostało budżetu miesiąca.' },
  { term: 'Koperty', meaning: 'Limity wydatków miesiąca na kategorie: codzienne (dzienny przydział) i planowe.' },
  { term: 'Stałe koszty', meaning: 'Stałe opłaty: abonamenty, rachunki, raty; limit stałych kosztów – ich część pensji.' },
  { term: 'Odkładka', meaning: 'Pieniądze odkładane na opłatę okresową (co kwartał, co rok): co miesiąc rata z pensji.' },
  { term: 'Nadwyżka miesiąca', meaning: 'Budżet, który został na koniec miesiąca – do podziału na cele, koperty i bufor.' },
  { term: 'Wpływ z XTB', meaning: 'Wypłata z XTB (wpis w ICTTJ) podzielona w budżecie: rezerwa na PIT-38, bufor, fundusz awaryjny, cele.' },
  { term: 'Zasięg', meaning: 'Na ile miesięcy kosztów starczą bufor i fundusz awaryjny bez żadnej wypłaty (po odjęciu długu).' },
  { term: 'Cele', meaning: 'Cele oszczędnościowe – własne i z prognozy ICTTJ – w kolejności priorytetu.' },
  { term: 'Nadchodzące', meaning: 'Co przed budżetem w 90 dniach: pensje, opłaty, raty, pozycje planowane, PIT-38.' },
  { term: 'Pozycja planowana', meaning: 'Zaplanowany wydatek, wpływ albo termin w Nadchodzących.' },
  { term: 'Opłata okresowa', meaning: 'Zbliżająca się opłata co kwartał albo co rok, którą pokryje jej odkładka.' },
  { term: 'Firewall', meaning: 'Zasilenie konta XTB tylko z nadwyżki ponad pełny bufor i fundusz awaryjny (fundusz od 99 % celu liczy się jako pełny).' },
  { term: 'Depozyt', meaning: 'Pieniądze domowników trzymane na kontach budżetu – ich, nie moje.' },
  { term: 'Wyprawa', meaning: 'Tag: koszt wyjazdu albo projektu przez wiele kategorii.' },
  { term: 'Bilans miesiąca', meaning: 'Przychód miesiąca minus koszty netto; stopa oszczędności – ten bilans w % przychodu.' },
  { term: 'Cele oszczędnościowe', meaning: 'Tyle pieniędzy leży już w celach (własnych i z prognozy ICTTJ).' },
  { term: 'Podatek', meaning: 'Rezerwa na PIT-38 z wypłat z XTB – leży poza budżetem i nie jest do wydania.' },
  { term: 'Dług', meaning: 'Pożyczki wzięte: odejmowane od zasięgu, bo trzeba je oddać.' },
  { term: 'Udział stałych kosztów', meaning: 'Stałe koszty miesiąca jako % pensji; powyżej limitu stałych kosztów stałe opłaty zjadają za dużo pensji.' },
  { term: 'Do podziału', meaning: 'Wypłaty i zwroty z ICTTJ sparowane z bankiem, a jeszcze niezatwierdzone w podziale wpływu.' }
] as const

/**
 * Terms of ICT (Inner Circle Trader) the screens use, each with what it means for the money (AP-23): the help (F1) lists
 * them under „Terminy ICT”, the screens say them in tooltips. The terms stay in English.
 */
export const ICT_GLOSSARY = [
  { term: 'Daily Bias', meaning: 'Kierunek dnia z podsumowania dnia: Bullish – budżet na dziś co najmniej podstawowy i koperty w planie; Bearish – budżet na dziś poniżej połowy podstawowego albo bufor poniżej minimum; w innym razie Neutral.' },
  { term: 'Bullish / Neutral / Bearish', meaning: 'Dobry, spokojny i zły dzień dla budżetu – wynik Daily Bias.' },
  { term: 'Killzone', meaning: 'Godzina tygodnia, w której wydajesz najwięcej.' },
  { term: 'BOS', meaning: 'Break of Structure: majątek przebił ostatni szczyt albo dołek zgodnie z trendem – trend trwa.' },
  { term: 'CHoCH', meaning: 'Change of Character: pierwsze przebicie przeciw trendowi majątku – możliwa zmiana kierunku.' },
  { term: 'FVG', meaning: 'Fair Value Gap: luka między planem a faktem w kopercie (+ zostało, − ponad plan).' },
  { term: 'Order Block', meaning: 'Strefa stałych kosztów: stałe opłaty, które co miesiąc zabierają tę samą kwotę.' },
  { term: 'Premium / Discount', meaning: 'Wydane ponad część miesiąca, która minęła (Equilibrium), to Premium – za szybko; poniżej niej to Discount – zapas.' },
  { term: 'DOL', meaning: 'Draw on Liquidity: cel, do którego trafi następny wpływ z XTB z puli Cele.' },
  { term: 'Silver Bullet', meaning: 'Podsumowanie dnia otwarte między 10:00 a 11:00 czasu nowojorskiego – skrót w trzech zdaniach.' },
  { term: 'Judas Swing', meaning: 'Zakup oznaczony jako impuls – znacznik przy operacji.' },
  { term: 'Turtle Soup', meaning: 'Zwrot towaru: pieniądze oczekiwane z zakupu wracają i zamykają się z wpływem tej samej marki.' },
  { term: 'Liquidity sweep', meaning: 'Dzienny przydział wydany co do grosza – znacznik przy operacji.' },
  { term: 'Zwrot do masy', meaning: 'Dopłata z budżetu do konta tradingowego (wpis w ICTTJ); sprawdza ją limit „firewall”.' },
  { term: 'Nadwyżki w masie', meaning: 'Pula wypłaty z ICTTJ – nadwyżka z konta tradingowego; dzieli się w zwykłej kolejności (bufor, fundusz awaryjny, cele).' },
  { term: 'Bieżące', meaning: 'Pula wypłaty z ICTTJ na bieżące potrzeby; dzieli się w zwykłej kolejności (bufor, fundusz awaryjny, cele).' }
] as const

export type GlossaryTerm = (typeof GLOSSARY)[number]['term']
export type IctTerm = (typeof ICT_GLOSSARY)[number]['term']

/** „Daily Bias – Kierunek dnia: …” – an ICT term with its meaning (a tooltip). */
export function ictOf(term: IctTerm): string {
  const g = ICT_GLOSSARY.find((x) => x.term === term)
  return g ? `${g.term} – ${g.meaning}` : term
}

/** „Osłony – bufor na pensje: …” – a term with its meaning (a tooltip). */
export function glossaryOf(term: GlossaryTerm): string {
  const g = GLOSSARY.find((x) => x.term === term)
  return g ? `${g.term} – ${g.meaning}` : term
}
