/**
 * The glossary of the budget's words (1.10.0, F29; D113, D117): each term with what it means for the money – the help (F1)
 * lists them in one list, the screens say them in their headers' tooltips. No game's metaphor, no ICT term.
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
  { term: 'Do podziału', meaning: 'Wypłaty i dopłaty z ICTTJ sparowane z bankiem, a jeszcze niezatwierdzone w podziale wpływu.' },
  { term: 'Ocena dnia', meaning: 'Dzień w jednym słowie: dobry – budżet na dziś co najmniej podstawowy i koperty planowe w planie; trudny – budżet na dziś poniżej połowy podstawowego albo bufor poniżej minimum; w innym razie spokojny.' },
  { term: 'Plan czy impuls', meaning: 'Oznaczenie zakupu: zaplanowany czy zrobiony pod wpływem chwili. Aplikacja pyta tylko o zakup od progu w nowym sklepie albo wyraźnie droższy niż zwykle; Analizy liczą, jak często plan się sprawdza.' },
  { term: 'Zakup impulsowy', meaning: 'Zakup oznaczony jako impuls – bez planu.' },
  { term: 'Zwrot towaru', meaning: 'Pieniądze oczekiwane ze zwrotu zakupu: wracają i zamykają się z wpływem od tej samej marki.' },
  { term: 'Dopłata do konta maklerskiego', meaning: 'Dopłata z budżetu do konta maklerskiego (wpis w ICTTJ); sprawdza ją limit „firewall”.' },
  { term: 'Nadwyżka z konta maklerskiego', meaning: 'Pula wypłaty z ICTTJ – nadwyżka z konta maklerskiego; dzieli się w zwykłej kolejności (bufor, fundusz awaryjny, cele).' },
  { term: 'Bieżące', meaning: 'Pula wypłaty z ICTTJ na bieżące potrzeby; dzieli się w zwykłej kolejności (bufor, fundusz awaryjny, cele).' },
  { term: 'Tempo wydatków', meaning: 'Wydane w stosunku do części miesiąca, która minęła: szybciej – wydajesz za prędko; wolniej – masz zapas.' },
  { term: 'Kiedy wydajesz najwięcej', meaning: 'Godzina tygodnia, w której wydajesz najwięcej (mapa dni i godzin w Analizach).' },
  { term: 'Spadek od szczytu', meaning: 'O ile majątek na kontach jest poniżej swojego najwyższego dotąd poziomu; w Analizach także największy taki spadek na krzywej majątku.' },
  { term: 'Nowy szczyt', meaning: 'Majątek przebił ostatni szczyt albo dołek zgodnie z trendem – trend trwa.' },
  { term: 'Zmiana kierunku', meaning: 'Pierwsze przebicie przeciw trendowi majątku – możliwa zmiana kierunku.' },
  { term: 'Plan a wykonanie', meaning: 'Różnica między planem a faktem w kopercie (+ zostało, − ponad plan).' },
  { term: 'Następny cel do zasilenia', meaning: 'Cel, do którego trafi następny wpływ z XTB z puli Cele.' }
] as const

export type GlossaryTerm = (typeof GLOSSARY)[number]['term']

/** „Bufor płynności – bufor na pensje: …” – a term with its meaning (a tooltip). */
export function glossaryOf(term: GlossaryTerm): string {
  const g = GLOSSARY.find((x) => x.term === term)
  return g ? `${g.term} – ${g.meaning}` : term
}
