---
name: etap
description: Rytm etapu i grupy w Financial Intel – tabela prac i komunikat „Przed etapem N”, zamknięcie etapu (testy, /code-review, commit, wpis w docs/postep.md), PR, scalanie (D71), wydanie, przeglądy i czekanie na CI. Wywołaj raz na sesję – przed pierwszym etapem albo grupą (po streszczeniu kontekstu znowu); treść zostaje w kontekście na kolejne etapy i wydanie.
---

# Etap / grupa – Financial Intel

Raz na sesję (D107): ta treść zostaje w kontekście – nie wywołuj skillu ponownie przed kolejnym etapem ani po nim;
znowu tylko po streszczeniu kontekstu (limit, `/compact`), gdy jej tu nie ma. Zależności: `npm ci --no-audit --no-fund
--loglevel=error` (w drzewie wykonawcy – nigdy, niżej).

## Przed etapem – tabela prac (D96, zmienia D90)
Przy pojedynczym zadaniu poza etapem wystarczy jedna linia z modelem i thinking. Przed etapem: krok, co obejmuje, model i thinking – najtańszy, który wystarczy, z górką (o stopień wyżej) – oraz szacowany czas pracy
Claude'a; na końcu razem i rekomendacja dla całości. Szacunki czasu bywały kilkukrotnie za duże (grupy kończyły się
w 0,15–0,7 planu) – opieraj je na czasach faktycznych z `docs/postep.md` i archiwum.

Dobór modelu (relatywnie: Fable 5.1 ≈ 2,5× Opus 5.5 ≈ 5× Sonnet 5.5; Haiku 5.5 ≈ 1/40 Opus):

| Zadanie | Model |
| --- | --- |
| Kroki, które zmieniają silnik pieniędzy (warstwy, dokowanie, rozliczenia z domownikami, zwroty, plan miesiąca) albo granicę ICTTJ – implementacja i jej przegląd, nigdy cała grupa | Opus max (D103) |
| Migracje danych, synchronizacja, folder danych, telefon, reszta logiki | Opus xhigh (D103) |
| Druga opinia tylko przy znalezisku critical | Fable – rzadko (D103) |
| Ekrany na gotowym silniku, teksty, testy według jasnej specyfikacji – domyślny poziom | Opus high albo Sonnet (D103) |
| CHANGELOG, dokumenty, commit, PR, pilnowanie CI | w grupie – sesja główna Opus · high (D104); poza grupą Sonnet |
| Szerokie przeszukiwanie kodu | agent `Explore` z `model: haiku` |

Model zmieniaj tylko na granicy etapu (pauza) razem z `/clear` – pamięć podręczna promptu jest osobna dla każdego
modelu, a stan przenosi `docs/postep.md`.

## Przed etapem N – komunikat (zapisz go też w `docs/postep.md`)
1. **Co trzeba wiedzieć** – zakres etapu, stan poprzednich, rzeczy otwarte.
2. **Co użytkownik musi powiedzieć** – tylko pytania klasy (c) skilla `profil-decyzji` (D121), jedną klikalną serią
   z rekomendacją (brak odpowiedzi = rekomendacja), pod nią „Rozstrzygam sam według profilu” (co · wybór · reguła);
   lista „Do przejrzenia” poprzedniej grupy (bez odpowiedzi → „zostaw”, `.claude/profil-projektu.md` „Zapis”); odbiór
   poprzedniego etapu.
3. **Co trzeba dodać / przygotować** – pliki, klucze, ustawienia, testy po stronie użytkownika.
4. **Model, thinking, szacunek czasu** – tabela prac jak wyżej.

## Po etapie
1. Testy: w trakcie tylko pliki powiązane ze zmianą (`--reporter=dot`); przed commitem raz pełny zestaw –
   `npm run typecheck`, `npm test`, `npm run build`, E2E (`xvfb-run -a npx playwright test` na Linuksie, w tle), przy
   zmianach telefonu `npm run test:e2e:mobile`. Każda poprawka z testem, który bez niej pada; serie mutacji (> 5 prób)
   w subagencie.
2. `/code-review` według D103 i D165: poziom według ryzyka – xhigh dla silnika pieniędzy, folderu danych, migracji,
   synchronizacji, telefonu (sync) i granicy ICTTJ; high dla reszty kodu; medium dla samych dokumentów i konfiguracji.
   **Najwyżej trzy rundy:** pierwsza na całym diffie, druga i trzecia tylko na diffie poprawek rundy poprzedniej;
   czwarta tylko, gdy trzecia znalazła critical albo high – znowu tylko na nowych poprawkach. Poprawiane: critical
   i high zawsze (z testem);
   medium – gdy da się napisać test, który bez poprawki pada (w dokumentach: oczywisty błąd); reszta (low, nit, medium
   bez testu) → „Uwagi na później” we wpisie w `docs/postep.md`. Z przeglądu nie wchodzi zmiana zachowania widocznego dla
   użytkownika bez pytania.
3. Commit + push (gałąź `claude/<wersja>-<krótki-opis>`).
4. Wpis w `docs/postep.md` (cały plik ≤ 20 KB – D103): zakres, decyzje (D… / T…; według profilu także w „Do przejrzenia”), testy, czas faktyczny, rzeczy otwarte,
   „Uwagi na później”. **Wiersz „Przegląd” (pomiar jakości, D107, T565)** – każda runda osobno:
   `R1 high (całość main...HEAD): 3 uwagi – high 1 · medium 1 · low 1; poprawione 2, na później 1`, `R2 high (poprawki):
   0 uwag` (wagi w nazwach `/code-review`: critical / high / medium / low / nit albo important / pre_existing / nit);
   po wydaniu wiersz PR do tabeli `docs/pomiar-przegladow.md`. Rund i poziomów to nie zmienia (pkt 2).
   `CHANGELOG.md` przy dopisywaniu wersji – Read z `limit` (początek pliku), nigdy całość (hook `read-guard` odrzuca
   Read bez `limit` plików > 100 KB w `docs/` i `CHANGELOG.md` – T563). Nowa reguła albo pułapka modułu →
   `.claude/rules/<moduł>.md`; zmiany dla użytkownika → `CHANGELOG.md`. Do CLAUDE.md nie dopisuj map kodu.
5. Zaktualizowana tabela postępu (etap / grupa, model i thinking z górką, szacowany czas, stan).
6. Pauza – użytkownik zmienia model / thinking. Bez komendy nie zaczynaj kolejnego etapu ani grupy (D67). W grupie
   (ciągu) pauza dopiero na jej końcu albo przy nowym pytaniu klasy (c) (D104, D121; użytkownik nieobecny –
   rekomendacja z zapisem jak w klasie b, bez pauzy).

## Wykonawcy, grupy, jedno CI (D104, wzorzec `Clatir/RegulatedDay` D317, D349, D351, D354, D413)
- **Sesja główna – Opus · high:** kontrakt każdego kroku w sekcji grupy w `docs/postep.md` (typy, sygnatury,
  istniejące funkcje do użycia z `plik:linia`, „gotowe, gdy”, pułapki niżej), przegląd diffu wykonawcy w kodzie, pełne
  testy, `/code-review`, git, dokumenty, CHANGELOG, PR, CI, scalanie i wydanie (zmienia D103 cz. 2 „zamknięcie – Sonnet”).
- **Test i kod pisze wykonawca** (agenci globalni `~/.claude/agents/wykonawca-*`; specyfika projektu: `.claude/wykonawca.md`) według kolumny „Wykonawca · przegląd” w tabeli prac (D96):
  `wykonawca-opus` (xhigh) – silnik pieniędzy, migracje, synchronizacja, folder danych, telefon, granica ICTTJ, zapis
  rekordów, zmiany zbiorcze pól pieniędzy; kroki „max” z D103 – ten sam wykonawca z `effort: max` w wywołaniu, przegląd
  max w sesji głównej; `wykonawca-sonnet` (high) – ekrany na gotowej logice, interakcje, testy według kontraktu;
  `wykonawca-haiku` (high) – tylko teksty, opisy, listy odbioru, bez kodu funkcji.
- **`docs/gotowe.json` (D120):** na starcie etapu / grupy sesja główna wpisuje „gotowe, gdy” jako `items`
  (`id`, `opis`, `test`, `passes: false`; brak testu → `"test": null`). `passes` zmienia na `true` tylko sesja albo
  wykonawca po wyniku testu z tej sesji; wpisów nie usuwa się, testów nie zmienia. Po wydaniu lista trafia do
  `docs/archiwum/gotowe-<wersja>.json`, w pliku zostaje `"items": []`. Bramka Stop pilnuje tych zasad.
- Kroki niezależne – równolegle (najwyżej 4–5 naraz), każdy we własnym drzewie (`isolation: "worktree"`); zależne – po
  scaleniu poprzednich do gałęzi grupy. Numery T przydzielaj z góry. **Równoległe gałęzie i sesje (RD):** zakresy T
  i numery wersji każdej z nich z góry w `docs/postep.md` (inaczej dwa PR-y biorą te same T i tę samą wersję); przed
  PR scal `main` do gałęzi grupy. Poprawki po przeglądzie wracają do tego samego
  wykonawcy (SendMessage – jego kontekst zostaje). Pytania wykonawcy o zachowanie widoczne – sesja główna
  klasyfikuje według profilu: (b) rozstrzyga i zapisuje, (c) – do użytkownika; techniczne – T-decyzja.
- **Grupa = ciąg (D67, D104):** komunikat „Przed etapem” i pytania klasy (c) całej grupy z góry; kroki bez pauzy;
  pauza na końcu albo przy nowym pytaniu klasy (c).
- **Jedno CI na grupę (T531):** `ci.yml` rusza tylko na PR, pushu do `main` i ręcznie – commity kroków na gałęzi grupy
  `claude/<wersja>-<opis>` nie uruchamiają CI (bez `[skip ci]`). PR otwierasz na końcu grupy, po wersji i CHANGELOG –
  każdy push do otwartego PR to nowa runda, więc poprawki po CI zbieraj w jeden push. Scalanie według D71.
- **Pułapki (z TJ, 15.11.2026):**
  - brak `~/.claude/agents/` (np. sesja w chmurze) – `general-purpose` z `model` i `effort` z listy wyżej i poleceniem
    „przeczytaj `.claude/wykonawca.md` i postępuj według niego”;
  - agent z nowego pliku w `~/.claude/agents/` widać dopiero w nowej sesji – do tego czasu `general-purpose` z `model`
    i `effort` z pliku wykonawcy i poleceniem „przeczytaj `~/.claude/agents/wykonawca-<x>.md` i `.claude/wykonawca.md`
    i postępuj według nich”;
  - drzewo wykonawcy nie startuje od gałęzi grupy – w poleceniu `git fetch origin && git merge --ff-only
    origin/<gałąź grupy>` i oczekiwany hash HEAD (gałąź grupy wypchnięta przed startem wykonawcy);
  - drzewo nie ma `node_modules` – łącze przez PowerShell: `New-Item -ItemType Junction -Path node_modules -Target
    <repo>\node_modules` (`mklink` z bash nie działa); w chmurze / na Linuksie łącze symboliczne `ln -s
    <repo>/node_modules <drzewo>/node_modules` (`.gitignore` ma `node_modules` bez ukośnika – łącze to plik, nie
    folder); nigdy `npm ci` w drzewie;
  - Node z `.tools\node-v<.node-version>-win-x64` na początku `PATH` (systemowy 20.12 za stary);
  - integracja przez `git -C <drzewo>` i `git push origin HEAD:<gałąź grupy>` – bez `cd` do drzewa wykonawcy; nigdy
    goły `git stash` (stos wspólny dla drzew);
  - `tsconfig.web.json` ma jawną listę testów store'u w `include` – nowy test store'u i czysty moduł renderera testowany
    w node dopisz do `include` / `exclude` (inaczej TS6307); wpisz to do kontraktu;
  - nazwy plików różne tylko wielkością liter (`bulkMenu.ts` obok `BulkMenu.tsx`) – TS1261 na Windows;
  - koszt: wykonawca Opus xhigh z dwiema poprawkami ok. 250 tys. tokenów, Sonnet ok. 100–160 tys.; precyzyjny kontrakt
    (pliki, linie, istniejące funkcje) skraca pracę najbardziej; każdy wykonawca wczytuje pełny CLAUDE.md.

## PR, scalanie (D71), wydanie
- Po wydaniu grupy (i w raporcie po nieobecności) pokaż listę „Do przejrzenia” z `docs/postep.md` (profil, rozdz. 7):
  „zostaw wszystko” albo wskazanie pozycji do zmiany; korekty → dziennik w `.claude/profil-projektu.md`.
- Nowa wersja: `package.json` + sekcja w `CHANGELOG.md` (CI sprawdza `scripts/release-notes.mjs`); jedna wersja i jedna
  sekcja na grupę, PR otwierany po nich (T531).
- PR grupy scalam sam, gdy CI jest zielone (job „Wynik CI i wydanie” – werdykt wszystkich jobów: Linux, Windows,
  iPhone), nie ma konfliktu ani otwartych uwag i nic nie czeka na decyzję użytkownika. Po scaleniu sprawdź, czy CI na
  `main` wydało wersję (publikuje ten sam job; czerwony dowolny job na `main` = brak wydania – tak przepadło 0.3.0).
  Scalenie, gdy `main` nie ruszył się od ostatniego CI PR, daje na `main` to samo drzewo: testy pominięte (`same-tree`,
  T567), bieg ok. 6 min; po ruchu `main` – pełne testy (ok. 12 min).
- Na CI czekaj jednym poleceniem w tle (`gh run watch <id> --exit-status`), nie wielokrotnym sprawdzaniem; w sesji
  w chmurze bez `gh` – subskrypcja zdarzeń PR (`subscribe_pr_activity`), nie odpytywanie.
- **Po scaleniu PR** (i sprawdzeniu wydania) powiedz wprost, że `/clear` jest teraz bezpieczny – wszystko wypchnięte,
  `docs/postep.md` mówi, co dalej (D103).
- Po wydaniu: wpisy etapu z `docs/postep.md` przenieś do `docs/archiwum/postep-<zakres>.md` (dopisz na końcu
  właściwego pliku archiwum), w `docs/postep.md` zostaje stan i kolejka.

## Przeglądy
- Diff etapu → `/code-review` według D103 i D165 (wyżej, „Po etapie” pkt 2); poprawki po przeglądzie → kolejna runda tylko na nich.
- Przegląd wieloagentowy (workflow) tylko na komendę użytkownika i tylko dla nowego obszaru albo pierwszego pełnego
  przeglądu. Gdy poprzedni przegląd obszaru dał już tylko uwagi minor / nit – kolejny to `/code-review` na diffie.
- **Przegląd całości telefonu przed wydaniem dużej grupy (wzór RD `docs/przeglad-telefonu.md`) – raz po iD–iE:**
  obszary (synchronizacja, lustro, host, logowanie, strona komputera, UI, UX, build, testy, decyzje), recenzent na obszar,
  weryfikator sceptyczny dla critical / high / medium; raport `P-n | plik:linia | scenariusz | test | wykonawca | sesja`
  z sekcjami „Sporne”, „Obalone”, „Do sprawdzenia na prawdziwej usłudze”, „Pytania” (etykieta [pytanie] – hurtem do
  użytkownika), „Uwagi na później”; naprawy w 2–3 równoległych drzewach z listą miejsc styku. Przed nim krótki przegląd
  synchronizacji i pamięci telefonu (`.claude/rules/telefon-sync.md`, pułapki 1–4).
- Weryfikacja sceptyczna tylko dla znalezisk critical / high / medium; druga opinia (Fable) tylko dla critical
  (D103); niskie ocenia wykonawca przy poprawce. Recenzenci na poziomie przeglądu według ryzyka (D103).
