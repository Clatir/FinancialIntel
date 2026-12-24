# Financial Intel – decyzje techniczne

T = decyzje techniczne (Claude); decyzje użytkownika D są w `docs/decyzje.md` (od 08.11.2026, T525). Tu T991 i nowsze;
starsze w plikach zakresów (T562, 30.11.2026, wzór RegulatedDay T535):

| Zakres | Plik |
| --- | --- |
| T1–T249 (E0–1.6.2) | `docs/decyzje-techniczne-T1-T249.md` |
| T250–T399 (1.6.2–1.15.7) | `docs/decyzje-techniczne-T250-T399.md` |
| T400–T561 (1.15.8–1.21.2) | `docs/decyzje-techniczne-T400-T561.md` |
| T562–T990 (1.21.3–1.28.0) | `docs/decyzje-techniczne-T562-T990.md` |
| T991 i nowsze | ten plik |

**Szukaj Grepem po numerze w `docs/decyzje-techniczne*.md`** (`T17`), nie czytaj w całości. Odwołania
„`docs/decyzje-techniczne.md` T…” w starszych plikach i komentarzach prowadzą do pliku zakresu. Nowe T zwięźle (do ok.
600 B, szczegóły w kodzie i regułach `.claude/rules/`). Gdy ten plik zbliży się do 200 KB – wydziel kolejny zakres
(`docs/decyzje-techniczne-T<od>-T<do>.md`, wiersz w tabeli wyżej); `scripts/check-context.mjs` pilnuje limitów i tego, że
każdy numer T jest w dokładnie jednym pliku, w swoim zakresie.
