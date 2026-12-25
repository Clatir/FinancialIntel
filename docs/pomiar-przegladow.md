# Financial Intel – pomiar jakości przeglądów

Jeden wiersz na PR z kodem (D107, T565): rundy `/code-review` po kolei – poziom, zakres, liczba uwag według wagi, ile
poprawionych, ile na później. Źródło: wiersz „Przegląd” we wpisie grupy w `docs/postep.md`; po wydaniu – tutaj. Służy
ocenie, czy oszczędzanie tokenów nie obniża jakości (np. rośnie liczba uwag w R1 albo ważnych uwag w R2). **Rund,
poziomów ani progów poprawiania ten pomiar nie zmienia** (D103, skill `etap`).

Wagi w nazwach `/code-review`: critical / high / medium / low / nit albo important / pre_existing / nit. „waga nie
zapisana” – dawny wpis podaje tylko liczbę uwag; „brak zapisu” – wpis nie wspomina przeglądu.

## Od D107 (30.11.2026)

| PR | Wersja / grupa | Rundy (poziom, zakres: uwagi – wagi; poprawione / na później) |
| --- | --- | --- |
| #106 | 1.29.0 (mniej kliknięć, D167) | R1 xhigh, całość, potem obszarami: important 23; poprawione 23 · R2 xhigh: important 8; poprawione 8 · R3 xhigh: important 9; poprawione 9 · R4 xhigh: important 7; poprawione 6, na później 1 (T1088) · CI: 1 runda poprawek (okno 1024 px na Windows, fokus nowego formularza, remis milisekund w teście) |
| #92 | 1.26.0 (import ze zrzutu ekranu; wykresy 6a z #91) | Zrzut – R1 xhigh, całość: 13 – important 6 · nit 7; poprawione 12, na później 1 · R2 xhigh: 10 – important 3 · nit 6 · pre_existing 1; poprawione 9 · R3 high: 5 – important 2 · nit 3; poprawione 2. Wykresy (#91) – R1 high: 7 – important 3 · nit 4; poprawione 5 · R2 high: 5 – important 1 · nit 3 · pre_existing 1; poprawione 5 · CI: 1 runda poprawek (test okna 1100×680 – T836) |
| #89 | 1.25.0 (bez metafor gry i ICT, wygląd 6a) | R1 high, całość: 6 – important 1 · nit 5; poprawione 6 · R2 – poprawki sprawdzone testami · CI: 2 rundy poprawek (WebKit, okno 1024 px na Windows; T775–T777) |
| #88 | G6 CI, bezpieczeństwo, dokumenty (bez wersji) | R1 xhigh, całość: 10 – important 1; istotne poprawione · R2 xhigh: 11 – important 4; poprawione · R3 (sesja główna): 1, poprawione z testem |
| #87 | 1.24.5 (G5 telefon: ekrany i start) | R1 xhigh, całość: 8 – important 1 · nit 7; poprawione 8 · R2 xhigh: 9 – important 2 · pre_existing 1 · nit 6; poprawione 9 · R3 xhigh: 5 – important 3 · pre_existing 1 · nit 1; poprawione 3, na później 2 |
| #86 | 1.24.4 (G4 import) | R1 xhigh, całość: 9 – important 3 · nit 6; poprawione 7 · R2 xhigh: 10 – important 1 · pre_existing 1 · nit 8; poprawione 2, na później 8 |
| #85 | 1.24.3 (G3 pieniądze) | R1 max, całość: 3 – important 1 · pre_existing 1 · nit 1; poprawione 3 · R2 max: 3 – pre_existing 1 · nit 2; poprawione 1, na później 2 |
| #84 | 1.24.2 (G2 dane między urządzeniami) | R1 xhigh, całość: 7 – important 2 · pre_existing 3 · nit 2; poprawione 7 · R2 xhigh: 9 – important 3 · pre_existing 2 · nit 4; poprawione 9 · R3 xhigh: 15 – important 4 · pre_existing 3 · nit 8; poprawione 11, na później 4 |
| #83 | 1.24.1 (G1 pilne) | R1 max, całość: 6 – important 1 · pre_existing 1 · nit 4; poprawione 4, na później 1 · R2 max: 2 – pre_existing 1 · nit 1; poprawione 2 |
| #81 | 1.24.0 (dokowanie ICTTJ, zapisy w tle) | R1 max, całość: 9 – important 2 · nit 7; poprawione 9 · przegląd całości `src/mobile` R1 xhigh: 9 – important 4 · pre_existing 4 · nit 1; poprawione 9 (T615–T619) |
| #80 | 1.23.0 (ekrany iD + iE) | R1 high, całość: 8 – important 4 · nit 4; poprawione 8 · R2 – poprawki sprawdzone testami |
| #79 | 1.22.0 (odporność telefonu) | R1 xhigh, całość: 13 – important 7 · pre_existing 2 · nit 4; poprawione 12, na później 1 · R2 xhigh: 6 important, poprawione · R3 xhigh: 8 important, poprawione |
| #78 | CI i zasady z RegulatedDay (bez wersji) | R1 high, całość: 6 – important 1 · nit 5; poprawione 4, na później 2 |
| #76 | Oszczędzanie tokenów 2 (D107, bez wersji) | R1 medium, całość `main...HEAD`: 3 – nit 3; poprawione 2 (`KNOWN_TWICE` z mutacją, ten wiersz), na później 1 (hook na Windows – `.claude/rules/wydanie.md`) |

## Wstecz – odtworzone z archiwum (30.11.2026)

Źródło: `docs/archiwum/postep-od-1.15.4.md` (linie w nawiasach) i T561. Z ośmiu PR po N1–R2 tylko trzy mają liczby uwag.

| PR | Wersja / grupa | Rundy (poziom, zakres: uwagi – wagi; poprawione / na później) |
| --- | --- | --- |
| #74 | 1.21.2 (W0–W4) | R1 high, całość: 0 (T561) |
| #72 | 1.21.1 (U1–U8) | R1 xhigh U1+U2: 6 – important 3 · pre_existing 3; poprawione 5 · R1 high U3–U6: 1 important, poprawiona · R2 na poprawkach U1/U3: 1 important · U5 high + 3 rundy na poprawkach: liczba nie zapisana; na później – lista (865–877) |
| #70 | 1.21.0 (Z0–Z14) | R1 xhigh cz. 1 i cz. 2, high A–E: liczba nie zapisana, poprawione · R2 high na poprawkach: 1 important (poprawiona z testem) + nity → na później (776–794) |
| #68 | 1.20.0 (B0–B4) | R1 xhigh całość: 15, waga nie zapisana, poprawione · R2 high: 10 · R3 high: 6; na później – lista (666–680) |
| #67 | D103 (bez wersji) | brak zapisu |
| #66 | 1.19.1 | brak zapisu |
| #65 | 1.19.0 | R1 całość: liczba nie zapisana, poprawione 2 punkty (T526) (308–310, 424–428) |
| #60 | 1.18.1 (GC) | brak zapisu |
| #59 | 1.18.0 (GB) | brak zapisu |
| #58 | 1.17.1 (GA) | brak zapisu |
| #56 | 1.17.0 (R2) | R1 xhigh: 15, poprawione z testem · R2 high: 8, poprawione z testem (284–289) |
| #55 | 1.16.0 (R1) | R1 xhigh: 15, poprawione z testem · R2 high: 10, poprawione · ostatnia runda: liczba nie zapisana (263–267) |
| #54 | 1.15.9 (N5) | R1 xhigh: 11 · R2–R4 high: 9, 10, 10, poprawione z testem (240–244) |
| #53 | 1.15.8 (N4) | R1 high: 10 · R2 high: 10 · R3 high: 10 + 1, poprawione z testem (216–219) |
| #52 | 1.15.7 (N3) | R1 xhigh: 15 · R2 high: 9 (8 poprawione, 1 inaczej) · R3 high: 9 (191–196) |
| #51 | 1.15.6 (N2) | R1 xhigh cz. 1: 14 i cz. 2: 14 + AF-5 (1 częściowo odrzucona) · R2 high: 6 drobnych, poprawione (165–170) |
| #50 | 1.15.5 (N1) | R1 xhigh: 15 (14 poprawionych, 1 odrzucona) · R2–R4 high: 10, 7, 8, poprawione (137–144) |

**Wniosek z tabeli wstecz:** do 1.17.0 przeglądy szły w 3–4 rundach (R1 11–15 uwag, kolejne po 6–10). Od D103 (najwyżej
dwie rundy) R1 1.20.0 dała 15 uwag, 1.21.1 – 7, 1.21.2 – 0. Wag nie zapisywano, więc nie da się porównać, ile było
ważnych. Od D107 wiersz „Przegląd” je podaje.
