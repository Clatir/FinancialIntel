# Naprawy po przeglądzie poprawności (22.12.2026, 1.27.1)

Gałąź `claude/naprawy-przegladu-fi` (z `claude/przeglad-poprawnosci-fi`). Zakres: grupy 1, 2, 3 i 6 z `raport.md`
(„Kolejność napraw”) oraz znane E2-6 (ZWR-1), M-2 (AKT-2), POW-2, E1-2, E1-5. Grupy 4 (domownicy) i 5 (import) czekają na
odpowiedzi użytkownika (DOM-1, DOM-3, IMR-1, IMR-2). Każdy test z `tests/audyt/` przeniesiony jako zwykłe `it` (zamiana
`it.fails` → `it` dowodzi, że bez poprawki pada; wykonawcy sprawdzili to też mutacją).

Wykonawcy (D104): g1 Opus xhigh (grupa 1 + SCH-1, TSY-1 – synchronizacja, D103), g2 Opus max, g3 Opus max, g6 Sonnet high,
g7 Opus max (ZWR-3, ZWR-1, E1-2, E1-5 – silnik pieniędzy przeniesiony z grupy drobnych, D103).

## Naprawione

| id | test | T | przegląd |
| --- | --- | --- | --- |
| FOL-1 | `tests/fs/datastore-fol-1.test.ts` | T912 | g1 R1–R3 xhigh |
| FOL-4 | `tests/fs/datastore-fol-4.test.ts` | T913 | g1 R1 |
| SCH-1 | `tests/unit/merge-sch-1.test.ts` | T914 | g1 R1 |
| SCH-2 | `tests/unit/import-sch-2.test.ts` | T915 | g1 R1 |
| STO-2 | `tests/unit/data-sto-2.test.ts` | T916 | g1 R1 |
| TEL-2 | `tests/mobile/host-tel-2.test.ts` | T917 | g1 R1 (2 uwagi) → R2 |
| TEL-3 | `tests/mobile/host-tel-3.test.ts` | T918, D132 | g1 R1 (2 uwagi) → R2 |
| TSY-1 | `tests/mobile/sync-tsy-1.test.ts` | T919 | g1 R1 → R2 (1) → R3 0 uwag |
| RAP-1 | `tests/unit/radar-rap-1.test.ts` | T920 | g2 R1–R3 max |
| PLN-1 | `tests/unit/ahead-pln-1.test.ts`, `g2-forecast-r1-fixes.test.ts` | T921, D133 | g2 R1 (1) → R2 (1) |
| PLN-2 | `tests/unit/plan-pln-2.test.ts` | T924 | g2 R1 |
| KRE-1 | `tests/unit/course-kre-1.test.ts` | T922 | g2 R1 |
| WAR-1 + KRE-2 | `tests/unit/loans-war-1.test.ts`, `loans-kre-2.test.ts`, `g2-forecast-r1-fixes.test.ts` | T923, D134 | g2 R1 (1) → R2 (1) → R3 (1, poprawiona bez 4. rundy) |
| RAP-2 | `tests/unit/drill-rap-2.test.ts` | T925 | g2 R1 |
| RAP-3 | `tests/unit/intel-rap-3.test.ts` | T925 | g2 R1 |
| WAR-2 | `tests/unit/wizard-war2.test.ts` | T928 | g3 R1–R3 max |
| DOK-1 | `tests/unit/dock-dok1.test.ts` | T929 | g3 R1 |
| DOK-2 | `tests/unit/dock-dok2.test.ts` | T930, D136 | g3 R1 |
| DOK-3 | `tests/unit/dock-dok3.test.ts`, `dock-dok3-store.test.ts` | T931, D135 | g3 R1 (2) → R2 (1) → R3 (1) |
| ICT-1 | `tests/mobile/ictj-ict1.test.ts`, `tests/fs/ictj-ict1.test.ts` | T932, D137 | g3 R1 (1) → R2 (1) → R3 (1, poprawiona bez 4. rundy) |
| ICT-2 | `tests/fs/ictj-ict2.test.ts` | T933, D137 | g3 R1 (1) → R2 (1) |
| STO-1 | `tests/unit/store-sto1.test.ts` | T934 | g3 R1 |
| granica ICTTJ (z przeglądu R2/R3 g3) | `tests/fs/ictj-boundary.test.ts` | T935, D137 | g3 R2 → R3 (1, poprawiona bez 4. rundy) |
| AKT-1 | `tests/unit/update-akt-1.test.ts` | T936 | g6 R1 high |
| AKT-2 (M-2) | `tests/unit/update-akt-2.test.ts` | T937 | g6 R1 |
| POW-2 | `tests/unit/backup-pow-2.test.ts` | T939 | g6 R1 |
| KOP-1 | `tests/fs/backup-kop-1.test.ts` | T940 | g6 R1 |
| EKR-1 | `tests/unit/record-title-ekr-1.test.ts` | T941 | g6 R1 |
| EKR-2 | `tests/unit/starmap-ekr-2.test.ts` | T942 | g6 R1 |
| EKS-1 | `tests/unit/export-eks-1.test.ts` | T943 | g6 R1 |
| EKS-2 | `tests/unit/export-eks-2.test.ts` | T944 | g6 R1 |
| ZWR-3 | `tests/unit/tags-zwr-3.test.ts` | T948 | g7 R1–R2 max |
| ZWR-1 (E2-6) | `tests/unit/returns-zwr-1.test.ts`, własność w `wlasnosci/returns.test.ts` | T949 | g7 R1 (1) → R2 0 important |
| E1-2 | `tests/unit/fleet-e1-2.test.ts` | T950 | g7 R1 (1) → R2 0 important |
| E1-5 | `tests/unit/fleet-e1-5.test.ts` | T951 | g7 R1 |

Pomiar przeglądów (`/code-review`; kolejne rundy tylko na poprawkach):
- g6 R1 high: 1 uwaga – important 1 (POW-1: 23:59 to okno jednej minuty) → POW-1 cofnięte do pytania.
- g1 R1 xhigh: 4 – important 4; poprawione 4 · R2 xhigh: 1 – important 1; poprawiona · R3 xhigh: 0.
- g2 R1 max: 4 – important 2, nit 2; poprawione 2 + 1 nit · R2 max: 6 – important 2, pre_existing 2, nit 2; poprawione 2
  + 2 (ta sama reguła dnia pożyczki w prognozie, kursie i planie spłaty) · R3 max: 6 – important 1, pre_existing 5;
  poprawiona 1 (bez 4. rundy, D103), reszta na później.
- g3 R1 max: 4 – important 1, pre_existing 3; poprawione 4 · R2 max: 5 – important 1, pre_existing 3, nit 1; poprawione 4 ·
  R3 max: 8 – important 2, pre_existing 2, nit 4; poprawione 2 + 1 pre_existing (bez 4. rundy), reszta na później.
- g7 R1 max: 3 – important 1, pre_existing 1, nit 1; poprawione 2 · R2 max: 2 – pre_existing 1, nit 1; na później.

Poprawki po ostatniej rundzie (g2 `loanCosts` z `counts`, g3 łaska ICT-1 / odmowa 'unavailable' / `splitRefusal`) nie mają
już własnego przeglądu (najwyżej trzy rundy) – mają testy z mutacją; sesja główna może zlecić krótki przegląd przed PR.

## Nienaprawione

- **POW-1** – naprawa wykonawcy (przypomnienie po północy → 23:59) dawała okno jednej minuty, które sprawdzanie co 60 s
  może przeskoczyć; właściwa naprawa to decyzja o znaczeniu godziny po północy – pytanie klasy (c) w `docs/postep.md`.
  Test zostaje w `tests/audyt/POW/POW-1.test.ts`.
- **WAR-2 w budżetach już uruchomionych** – poprawka działa dla nowych startów; zmiana pieniędzy startu istniejącego
  budżetu to strefa „zawsze pytaj” (silnik, R11) – pytanie klasy (c).
- Grupy 4 i 5 (poza zakresem): DOM-1…5, IMR-1…3, IMP-1, IMP-2, TEL-1 – testy zostają w `tests/audyt/`.

## Uwagi na później (z przeglądów i wykonawców)

- Radar / kurs: odprawa „Zaległa rata” przy racie pokrytej operacją z góry; linia osłon pożyczki wziętej (wpływ z góry,
  raty z bufora bez kontenera); spłata ponad dług dodawana do osłon w całości; kurs i prognoza nie zdejmują pożyczenia
  wpisanego z góry (`lentAhead`); pożyczka wpisana przed ruchem pieniędzy liczy się od dnia wpisu; import `repayableOn`
  rozpoznaje spłatę tylko od dnia wpisu (import – grupa 5).
- Kreator: podgląd pierwszej pensji przy liniach z własnym kontenerem; opłata zarchiwizowana w miesiącu startu poza planem
  zbiorników kreatora. Zwroty: remis przy zakupie zamkniętym może zostawić go „zamknięty” zamiast „dotarł” (stan otwartych
  bez zmian).
- ICTTJ: `ictjSetDir` przy 'unavailable' mówi „brak pliku journal.json”; `notIctjSince` po długiej serii błędów; tekst
  `next` w `ictjRefusalText`; laboratorium DO.14 (`tests/audyt/do-6-wpisy.spec.ts`) czeka 40 s, a łaska trwa 10 min; wpis
  sprzed salda Portfela XTB oznaczany „w saldzie otwarcia konta” już w trakcie okna pary; dwa wpisy tej samej kwoty
  w kilka dni ze spóźnionym plikiem – chwilowe „wpis usunięty”.
- Folder / telefon: starsza wersja aplikacji (telefon w tyle) odrzuci regułę importu > 200 znaków i usunie ją przy swoim
  zapisie fi.json; `console.warn('open failed')` w hoście; `.claude/rules/telefon-sync.md` 200/200 linii,
  `silnik.md` blisko 20 KB – przy następnej zmianie przenieść część do archiwum.
- AKT-1: timer w `main/index.ts` bez testu (sprawdzony `Updater`); AKT-2 nie sprawdzone na prawdziwym PowerShellu; KOP-1 –
  komputer w innej strefie: jednorazowo inna kolejność rotacji kopii ręcznych.
- E1-2 przelicza liczby miesiąca startu w folderach z płatnością opłaty okresowej podpiętą na linii albo podpiętą do opłaty
  dodanej później (pensja wyższa / niższa o tę płatność) – to poprawka reguły T45, ale zmienia przeszłe liczby.

## Grupy 4–5 i POW-1 – naprawione w 1.28.0 (D138–D142)
Testy z `tests/audyt/DOM|IMR|IMP|TEL|POW` przeniesione jako zwykłe `it`: DOM-1…5 → `tests/unit/household-dom-*.test.ts`
(T952–T956), P1 → `household-p1-d144.test.ts` (T957); IMR-1…3 → `import-copies-fixes.test.ts` (T964–T966); IMP-1, IMP-2 →
`import-screen-rules-fixes.test.ts` (T967, T968); TEL-1 → `tests/mobile/host-tel-1.test.ts` (T969); POW-1 →
`notify-late-evening.test.ts`, `evening-late-store.test.ts` (T970, T971). Przeglądy – wpis 1.28.0 w `docs/postep.md`.
