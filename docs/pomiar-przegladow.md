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
| PR gałęzi `claude/tender-brahmagupta-0xxxvl` (numer – przy archiwum) | Oszczędzanie tokenów 2 (D107, bez wersji) | R1 medium, całość `main...HEAD`: 3 – nit 3; poprawione 1 (z mutacją), 1 przy scalaniu, na później 1 |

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
