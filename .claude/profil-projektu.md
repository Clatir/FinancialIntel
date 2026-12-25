# Profil decyzji – część Financial Intel

Uzupełnia skill `profil-decyzji` (wspólny dla RD, FI i ICTTJ; D121).

## Zapis
- Decyzja według profilu (klasa b) → `docs/decyzje.md`, wpis `- **D…** (data, wg profilu R… (precedensy) – do
  przejrzenia) treść` (zastępuje dawne „według rekomendacji – D108, do potwierdzenia w raporcie”).
- Ta sama pozycja w `docs/postep.md`, sekcja `## Do przejrzenia`. Po „zostaw” (jawnie albo bez odpowiedzi do startu
  następnej grupy) dopisek zmienia się na „wg profilu R… – zostawione <data>”, pozycja wypada z listy. Zaległe grupy
  sprzed D121 – zamiast zmiany wpisów jedna T-decyzja z listą zostawionych grup.

## Strefy „zawsze pytaj” – dodatkowe w FI
- Silnik pieniędzy: warstwy i ich kolejność, przesuwanie pieniędzy między warstwami, dokowanie, rozliczenia
  z domownikami i wpłaty osób trzecich, zwroty, plan miesiąca – każda zmiana znaczenia, kwoty domyślnej albo kolejności
  (D83, D100, D103).
- Granica ICTTJ: co FI czyta z folderu ICTTJ i jak to dopasowuje; konto maklerskie XTB jest poza FI (D5, D54).
- Rozpoznawanie operacji, które zmienia rodzaj albo kategorię już zapisanych operacji.

## Reguły tylko FI
- **FI-1** Zwykłe nazwy pojęć (bufor płynności, fundusz awaryjny, budżet miesiąca, stałe koszty) – bez metafor gry
  i bez języka ICT (D113, D117); nowa nazwa z tego słownika.
- **FI-2** Wygląd 6a: zielony akcent, menu boczne, bez cieni i gradientów (D116); wykresy własne SVG w stylu „Jedna
  zieleń” (D119).
- **FI-3** Kwoty w groszach, tylko PLN; waluta obca tylko informacyjnie (CLAUDE.md „Dane”, T492).
- **FI-4** Gotówka to konto „Gotówka”: bankomat = przelew, zakupy gotówką = wydatki z tego konta (D100 (1)).
- **FI-5** Zbiorcza zmiana pieniędzy zawsze z podglądem skutku i „Cofnij” (D106 (3)) – R2 w FI.

## Jawna odpowiedź wymagana
- Ponad wspólne (rozdz. 7 skilla): każda decyzja, która przesuwa pieniądze bez udziału użytkownika albo dokuje na
  podstawie niepełnych danych (wzór: T603 – dokowanie z ostatniej migawki, gdy folder ICTTJ zniknął); fakty
  o kontach i folderach użytkownika (wzór: D109 IP15). Oba wzory potwierdzone 17.12.2026 – D122.

## Dziennik korekt (rozdz. 8 skilla)
| Data | Obszar | Reguła | Co wybrał użytkownik | Wniosek |
|---|---|---|---|---|
| 22.12.2026 | Dokowanie ICTTJ | R6 wyj. (bez dodatków na zapas, „wrócić, gdy się zdarzy”) | P3: naprawić teraz „to nie ta para” dla pary sprzed startu (D146) | Wyjątek: znany błąd poprawności w dokowaniu naprawiać od razu, nawet rzadki – „zostaw na później” nie dla błędów pieniędzy |

## Liczniki obszarów (ostatnie 10 decyzji klasy b)
| Obszar | Decyzje (b) | Zmienione | Stan |
|---|---|---|---|
| Operacje, import, rozpoznanie | 2 (D159, D169) | 0 | (b), zmiana zapisanych – strefa FI |
| Ekrany i nawigacja komputera | 10 (D127, D129, D131, D158, D160, D168, D170–D173) | 0 | (b), warianty – strefa 4 |
| Telefon | 3 (D124, D130, D152) | 0 | (b) |
| Wykresy i analizy | 1 (D128) | 0 | (b) |
| Synchronizacja i folder danych | 6 (D123, D125, D126, D156, D157, D174) | 0 | (b), trudne do cofnięcia – strefa 10 |
| Silnik pieniędzy | – (D151, D153–D155 – rekomendacje pod nieobecność, jawna odpowiedź D151, D154) | – | pytaj (strefa FI) |

Próba: trzy grupy od pierwszej po 17.12.2026; po trzeciej – podsumowanie liczników. Grupa 1: paczka 1.27.0 (22.12.2026); grupa 2: 1.27.1; grupa 3: 1.28.0 (podsumowanie liczników – w raporcie 1.28.0). Po próbie: 1.29.0 (D168–D174).
