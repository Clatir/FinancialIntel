# Financial Intel – specyfikacja

Opis z 16.10.2026, po wywiadzie i rundach pomocniczych z użytkownikiem; poprawiony wobec kodu 11.12.2026 (1.25.0 – bez
metafor gry i języka ICT, wygląd 6a). Stan bieżący, także telefonu: `docs/decyzje.md`, `docs/iphone.md`,
`docs/postep.md`. Decyzje źródłowe: `docs/decyzje.md`.
Wersja do czytania i komentowania: dokument „Financial Intel — specyfikacja” w Claude. Po starcie prac źródłem prawdy
jest repozytorium (ten plik + `decyzje.md`).

## Podsumowanie

Financial Intel to osobista aplikacja budżetowa na Windows (od D92 także na iPhone). Każdy wpływ trafia najpierw do
bufora płynności. Bufor co miesiąc wypłaca stałą pensję, a pensja dzieli się na koperty i dzienną kwotę „na dziś”.

**Cztery problemy do rozwiązania**
- Nie wiadomo, ile można dziś wydać.
- Nieregularne wypłaty z tradingu utrudniają planowanie.
- Pieniądze z tradingu mieszają się z prywatnymi.
- Wydatki nie są śledzone.

**Kryteria sukcesu po 3 miesiącach**
- Codziennie jedna liczba: ile mogę dziś wydać.
- Bufor płynności i fundusz awaryjny rosną z miesiąca na miesiąc.
- Żadna opłata okresowa ani PIT-38 nie zaskakuje budżetu.
- Aplikację otwiera się z przyjemnością, bez przymusu.

**Założenia stałe**
- Nazwa: Financial Intel. Nazwę budżetu nadaje użytkownik, domyślnie „Mój budżet”.
- Windows 11 na kilku komputerach (nigdy naraz), synchronizacja przez OneDrive; od D92 także iPhone (ten sam folder
  na OneDrive, bez importu z mBanku, raportów i pełnej Synchronizacji).
- Interfejs po polsku, zwykłymi nazwami: bez metafor gry i bez terminów ICT (D113, D117; lista nazw niżej).
- Wygląd własny, styl 6a „Koperty, dopracowane” (D116): zielony akcent, Inter 400 i 600 z cyframi tabelarycznymi,
  menu boczne, bez cieni i gradientów; jasny i ciemny tryb, domyślnie według systemu (D114, D115). Zastępuje wygląd jak
  w ICT Trade Journal; ICTTJ i granica danych bez zmian (D113–D117).
- Budżet prywatny. Trading, w tym konto maklerskie XTB, zostaje wyłącznie w ICTTJ. Słowo „firma” nie występuje.
- Wszystkie kwoty w PLN.

## Nazwy

Interfejs mówi zwykłymi nazwami (D113, D117). Identyfikatory w kodzie, trasy, `data-testid`, pola rekordów i nazwy
plików nie zmieniły się (T715) – zmieniły się tylko teksty widoczne dla użytkownika.

| Nazwa | Znaczenie |
| --- | --- |
| Pulpit | ekran startowy: kwota na dziś, miesiąc, koperty, stan budżetu, konta |
| Bufor płynności (bufor) | pierwsza warstwa: pieniądze na pensje, cel 3 pensje; każdy wpływ trafia najpierw tu |
| Fundusz awaryjny (fundusz) | druga warstwa: cel 6 × średnie miesięczne koszty netto z 12 miesięcy |
| Budżet miesiąca (budżet) | kwota na bieżący miesiąc, równa pensji wypłaconej 1. dnia |
| Na dziś | dzienny przydział: pozostała suma kopert codziennych podzielona przez pozostałe dni miesiąca |
| Pensja | stała kwota przelewana co miesiąc z bufora do budżetu miesiąca |
| Koperty | miesięczne limity kategorii: planowe (własny limit) i codzienne (tworzą „na dziś”) |
| Stałe koszty | ekran i suma stałych opłat miesiąca |
| Stała opłata | stały koszt z kwotą, cyklem, dniem płatności, kontem i kategorią (abonament, rata, czynsz) |
| Odkładka | co miesiąc odkładana część opłaty okresowej, żeby w terminie była cała kwota |
| Opłata okresowa | opłata płatna rzadziej niż co miesiąc, np. roczne OC |
| Limit stałych kosztów | dopuszczalny udział stałych kosztów w pensji, domyślnie 40% |
| Udział stałych kosztów | stałe koszty jako % pensji |
| Rezygnacja ze stałej opłaty | usunięcie stałej opłaty z symulacją skutków przed zapisem |
| Cele | oszczędności na cele z priorytetami; także cele z prognozy ICTTJ (tylko odczyt) |
| Następny cel do zasilenia | cel, który dostanie kolejny wpływ według priorytetów |
| Nadchodzące | ekran na 90 dni: pensje, opłaty okresowe, spodziewane wpłaty, PIT-38, należności |
| Pozycja planowana | zaplanowany wydatek, wpływ albo termin |
| Wpływ z XTB | wypłata z konta maklerskiego XTB, dopisana w ICTTJ albo widoczna w mBanku |
| Podział wpływu | rozłożenie wpływu między bufor, fundusz, cele i resztę; „Podziel”, „Cofnij podział”, „Do podziału” |
| Dopłata do konta maklerskiego | wpis w ICTTJ o dopłacie z budżetu do konta maklerskiego; sprawdza go firewall |
| Nadwyżka z konta maklerskiego | nazwa puli nadwyżek w ICTTJ; wpisy czytane bez zmian |
| Podsumowanie dnia | poranny ekran: Ocena dnia, kwota na dziś; sprawy pokazuje „Do zrobienia” |
| Podsumowanie tygodnia | niedzielny raport: tydzień w liczbach i plan kopert na tydzień |
| Podsumowanie miesiąca | od 1. dnia miesiąca: plan a wykonanie, podział nadwyżki, „miesiąc na plus” |
| Nadwyżka miesiąca | niewydane pieniądze z kopert, dzielone na bufor, cel albo następny miesiąc |
| Wieczorne dopisanie | wieczorne przypomnienie (domyślnie 21:00) o dopisaniu dzisiejszych wydatków |
| Do zrobienia | jedna lista spraw: co wymaga odpowiedzi (z licznikiem), ostrzeżenia i „Do wiadomości” |
| Ostrzeżenie, alert | dwa poziomy komunikatu: ostrzeżenie (uwaga), alert (pilne, wymaga reakcji) |
| Limity i ostrzeżenia | ustawienia limitów budżetu (Ustawienia → „Rezerwy i limity”) |
| Analizy | wykresy i zestawienia własnych pieniędzy |
| Ocena dnia | dobry, spokojny albo trudny – ocena dnia w podsumowaniu |
| Plan czy impuls | pytanie przy nietypowym zakupie od progu (nowy sklep albo wyraźnie droższy niż zwykle) i statystyka trafności odpowiedzi |
| Zakup impulsowy | zakup oznaczony jako impuls |
| Symulator zmian | podgląd skutku dodania albo usunięcia stałej opłaty przed zapisem |

## Granica z ICT Trade Journal

ICTTJ zostaje źródłem prawdy dla tradingu, a FI dla wszystkiego, co dzieje się po wypłacie. FI czyta folder ICTTJ
wyłącznie do odczytu, a w samym ICTTJ nic się nie zmienia.

| Obszar | ICTTJ | Financial Intel |
| --- | --- | --- |
| Konto maklerskie XTB: wyniki, saldo, pule, rezerwa podatkowa | prowadzi w całości | nie pokazuje |
| PIT-38 | liczy kwotę z rezerwy | przypomina o terminie 30 kwietnia, bez kwoty |
| Wypłata z konta maklerskiego (na mBank albo do Portfela XTB) | wpisujesz ją w ICTTJ | czyta wpis i proponuje podział wpływu |
| Dopłata do konta maklerskiego (z budżetu) | wpisujesz ją w ICTTJ | sprawdza limit „firewall” |
| Wydatki | już ich w ICTTJ nie wpisujesz | jedyne miejsce wydatków |
| Cele prognozy | definiujesz w ICTTJ | pokazuje jako Cele (tylko odczyt) |

Rozróżnienie kont XTB: **konto maklerskie** należy wyłącznie do ICTTJ, a **Portfel XTB (konto bankowe z kartą)**
jest kontem budżetu FI.

**Co FI czyta z folderu ICTTJ**
- `payouts/**`: wpisy wypłat (z pulą) i dopłat do konta maklerskiego. Wpisy wydatków są pomijane.
- `forecasts/*.json`: cele scenariuszy prognozy.

**Zasady odczytu**
- Ścieżka do folderu ICTTJ to ustawienie danego komputera.
- FI obserwuje zmiany plików ICTTJ i od razu powiadamia o nowej wypłacie do podziału.
- Nieznane pola są pomijane, a nowszy format ICTTJ daje ostrzeżenie zamiast błędu.
- Każdy wpis ICTTJ dzieli się najwyżej raz, bo FI zapamiętuje jego id.
- „Kieszeń” pul i realizacja celów w ICTTJ przestaną się zgadzać. To świadoma decyzja: ICTTJ zostaje bez zmian.
- Przycisk „Otwórz ICTTJ” w FI uruchamia dziennik; w ICTTJ nic się nie zmienia.

## Pieniądze: konta, warstwy i przepływy

Każda złotówka na kontach budżetu należy do dokładnie jednej warstwy budżetu, a suma warstw zawsze równa się saldom
kont. Warstwy są wirtualne: w banku pieniądze leżą razem.

```text
Wpływ (z XTB albo od domownika) → 1 Bufor płynności (do 3 pensji) → 2 Fundusz awaryjny (do 6 mies. kosztów) → 3 Cele (wg priorytetów) → Wolne (do decyzji)
                                  (nadwyżka płynie dalej, gdy warstwa jest pełna)
Pula Cele (ICTTJ) → prosto do Celów
Bufor → Pensja 1. dnia (stała kwota) → Budżet miesiąca → Stałe koszty | Odkładki | Koperty planowe | Koperty codzienne
Koperty codzienne → Na dziś (jedna liczba na dziś)
```

**Konta budżetu**

| Konto | Skąd dane | Uwagi |
| --- | --- | --- |
| mBank (ROR) | import CSV co 2–3 dni + szybki wpis | główne konto |
| Portfel XTB z kartą | tylko szybki wpis | brak eksportu; zasilany z konta maklerskiego |
| Gotówka | konto „Gotówka” (D100) | wypłata z bankomatu = przelew własny mBank → Gotówka; zakupy gotówką – wydatki z konta Gotówka (szybki wpis); bez konta gotówki – wydatek „Gotówka” |

Konto maklerskie XTB nie jest częścią FI; prowadzi je wyłącznie ICTTJ.

**Warstwy**

| Warstwa | Czym jest | Cel | Skąd się zasila |
| --- | --- | --- | --- |
| Budżet miesiąca | budżet bieżącego miesiąca | równy pensji | pensja 1. dnia miesiąca |
| Bufor płynności | bufor na pensje | 3 pensje (do zmiany) | każdy wpływ jako pierwszy |
| Fundusz awaryjny | poduszka na nieprzewidziane | 6 × średnie miesięczne koszty netto z 12 miesięcy | nadwyżka ponad pełny bufor |
| Cele | oszczędności na cele z priorytetami | kwota celu | nadwyżka ponad pełny fundusz, wypłata z puli Cele w ICTTJ |
| Odkładki | zbiorniki na opłaty okresowe | kwota opłaty w terminie | co miesiąc z budżetu miesiąca |
| Depozyt domowników | zaliczki domowników – ich pieniądze na moich kontach, nie do wydania na siebie (1.3.0, D80) | zero | wpłata domownika ponad to, co ma oddać, jako zaliczka; schodzi na zakupy, które finansuje |
| Należności | zakupy finansowane przez domowników (każda osoba osobno) i pożyczki udzielone | zero | pożyczają z bufora, zwrot wraca do bufora |

Koszty netto to wydatki minus zwroty towarów. Nie liczą się do nich przelewy własne, dopłaty do XTB, zakupy
finansowane przez domowników ani PIT-38 z rezerwy.

**Podział wpływu: kolejność rozłożenia każdego wpływu**
1. Bufor do celu (3 pensje).
2. Fundusz awaryjny do celu (6 miesięcy kosztów).
3. Cele według priorytetów, każdy do swojej kwoty.
4. Reszta zostaje w buforze ponad cel jako „wolne do decyzji”.

Wyjątki:
- Wypłata z puli Cele w ICTTJ idzie prosto do celów.
- Wypłata z puli Podatek w ICTTJ jest przepływem poza budżetem. Czeka na przelew do urzędu skarbowego i nie liczy się
  do kosztów.
- Wypłata z ICTTJ bez pary w CSV z mBanku przez 3 dni trafia do Portfela XTB; użytkownik potwierdza to przy podziale
  wpływu.
- Wpływ z XTB w mBanku bez wpisu w ICTTJ dzieli się normalnie, a FI przypomina o wpisie w ICTTJ.
- Podział zawsze można zmienić w oknie podziału wpływu.

Przykład (test silnika): bufor 8 640 / 12 000 zł, fundusz 15 000 / 21 900 zł, wpływ 5 000 zł → bufor +3 360
(pełny), fundusz +1 640 (16 640 / 21 900), cele 0. Zasięg przy kosztach 3 650 zł / mies.: 6,5 → 7,8 mies.

**Pensja od siebie**
- Stała kwota przelewana z bufora do budżetu miesiąca 1. dnia miesiąca.
- Kwotę proponuje kreator na podstawie historii wydatków, a użytkownik ją zatwierdza.
- Za mało w buforze: reszta z funduszu i ostrzeżenie. To nie jest złamanie limitu.
- Za mało także w funduszu: pensja częściowa i alert.
- Ostrzeżenie, gdy pensja przewyższa średnie wpływy z 6 miesięcy, bo bufor będzie się kurczył.

**Zasięg i firewall**
- Zasięg = (bufor + fundusz) / średnie miesięczne koszty netto, w miesiącach.
- Dopłata do XTB jest dozwolona tylko z „wolnego do decyzji”, gdy bufor i fundusz są pełne. Inaczej alert,
  potwierdzenie i ostrzeżenie.

## Codzienny rytm

Dzień kończy się dopisaniem wydatków, a import z mBanku co 2–3 dni tylko je uzupełnia i łączy duplikaty. Dzięki temu
kwota „na dziś” jest aktualna także bez komputera pod ręką – wydatek dopisujesz z telefonu (od 1.13.0).

**Szybki wpis (globalny skrót, domyślnie Ctrl+Alt+B)**
- Rodzaj: wydatek, wpływ albo „Za: osoba” (kto finansuje); wpływ – opcjonalnie od domownika (reszta ponad to, co ma
  oddać: przychód albo zaliczka), z przyciskiem „X oddaje …” na cały dług osoby.
- Na wierzchu kwota, pięć najczęstszych sklepów z 60 dni i sklep; w wąskich wierszach kategoria, konto (mBank albo Portfel
  XTB) i dzień; pozostałe pola pod „Więcej pól” (D167).
- Przy wpisanej kwocie wybór sklepu z kafla zapisuje wpis od razu, chyba że aplikacja ma pytanie. Po zapisie „Popraw”
  i „Cofnij”.
- Konto: ostatnie w tym sklepie, w nieznanym – ostatniego wpisu. Kategoria sama, według sklepu; wybór ręczny zostaje.
  Godzina domyślnie teraz; pusta w ciszy nocnej, przy wpisie z wieczornego przypomnienia i z „Dopisz”.
- Podgląd kwoty „na dziś” po operacji, zanim zapiszesz.
- Podział paragonu na kilka kategorii albo na część swoją i domowników (każda część z osobą); pierwsza część to reszta
  i liczy się sama.
- Od progu (domyślnie 200 zł, w ustawieniach) pytanie „plan czy impuls?” – tylko przy zakupie nietypowym, nigdy przy
  zakupie z pieniędzy celu.
- Cisza nocna (domyślnie 23:00–5:00): tylko godzina wpisana ręcznie w tym oknie wymaga potwierdzenia i krótkiego wpisu.
- „Nowa operacja” i Ctrl+N otwierają szybki wpis nad bieżącym ekranem; w Operacjach – pełny formularz.
- Skrót można zmienić, gdy koliduje z platformą tradingową.

**Wieczorne dopisanie** – przypomnienie o ustalonej godzinie (domyślnie 21:00), tylko w dniu bez żadnego wydatku i bez
pytania, na które trzeba odpowiedzieć. Powiadomienie otwiera szybki wpis na dzień tego wieczoru, z pustą godziną;
„Przypomnij za 30 min” jest u góry wpisu.

**Import z mBanku (co 2–3 dni)**
1. Wybór pliku CSV z historii rachunku.
2. Łączenie wierszy z wpisami ręcznymi po kwocie, dacie ±3 dni i kontrahencie. Połączony wpis zachowuje kategorię
   i godzinę użytkownika, a bierze dokładne dane banku; wpis bez kategorii dostaje rozpoznaną w pliku. Ręczna płatność
   stałej opłaty łączy się z wierszem banku tego samego terminu bez względu na liczbę dni, a w razie wątpliwości para jest
   możliwym duplikatem.
3. Nowe wiersze dostają kategorię z reguł, które uczą się z decyzji użytkownika, potem kategorię ostatnio wybraną dla
   sklepu („jak ostatnio”; dwie różne ostatnie – pytanie). Stały nadawca wpływu – rodzaj jak ostatnio. Po otwarciu pliku
   widać krótką listę sklepów bez kategorii i możliwych duplikatów; grupowanie po kontrahencie jest w „Szczegółach pliku”
   i od razu przy pierwszym, dużym imporcie. Przed „Importuj” nic się nie zapisuje.
4. Rozpoznawanie przelewów własnych, przelewów z i do XTB oraz wpłat od domowników.
5. Przed zapisem powstaje kopia zapasowa.
6. Stała opłata bez odbiorcy: przy pierwszej pasującej płatności import pyta, czy to ona, i zapamiętuje odbiorcę.
7. Różnica salda z samych wpisów z ostatnich 7 dni bez wiersza banku czeka na zaksięgowanie – bez korekty.

CSV z mBanku nie ma godzin, więc import nie wpływa na ciszę nocną ani na analizę „Kiedy wydajesz najwięcej”.

**Rozliczenia z domownikami (1.3.0, D80)** – domownicy w Ustawieniach (imię, nazwy nadawcy w banku). Każdy ma saldo
w obie strony: ma oddać (zapłaciłem za jego zakup) albo zaliczkę (przelał z góry).
- Wydatek – cały albo część paragonu – „finansuje: osoba”: nie zjada kwoty „na dziś” ani kopert, nie jest moim
  kosztem; najpierw bierze z zaliczki tej osoby, resztę pożyczają bufor.
- Wpłata domownika najpierw wyrównuje to, co ma oddać (wskazane zakupy, inaczej od najstarszych); reszta to zaliczka
  (depozyt) albo przychód (do podziału) – pytanie raz, tylko gdy przelew przekracza dług, z kwotą reszty; potem
  zapamiętane dla osoby.
- Pieniądze oddane do ręki: „Oddał(a) X zł gotówką” przy osobie zapisuje wpływ na konto Gotówka na cały dług i spłaca
  wszystkie jej zakupy; „Inna kwota…” – jedno pole, pewny zakup wiąże się sam. Gdy pieniądze tej osoby czekają na
  przypisanie – edytor operacji.
- Import rozpoznaje wpłatę po nazwie nadawcy i podpowiada dopisanie nowej osoby; reguła może oznaczać, kto finansuje.
- Salda osób na Pulpicie i w Nadchodzących; na liście „Do zrobienia” i w powiadomieniu dług po 30 dniach od
  najstarszego nieoddanego zakupu; sfinansowane wydatki osobno w podsumowaniu miesiąca i w Raportach.
- Zakupy oznaczone przed 1.3.0 „do zwrotu” należą do pierwszej osoby z listy („Dom”).
- Rozliczenia od wybranego dnia (1.4.0, D81 – pierwszy raz: od dziś, z dotychczasowymi saldami jako saldo na start
  osoby); przelewy domowników sprzed tej daty nie są przychodem.
- Osoba bez konta przekazuje pieniądze przez innego domownika: przelew należy do nadawcy, a „+ także za X” (w szybkim
  wpisie „W tym za X”) dzieli go jednym kliknięciem; każdą wpłatę można podzielić na osoby ręcznie.

**Przychody (1.4.0, D81)** – praca i inne wpływy oraz trading XTB (wypłaty minus dopłaty, bez puli Podatek), bez
przelewów własnych, spłat i zaliczek domowników. Panel „Przychody” (Plan miesiąca, Pulpit): średnie z 3, 6 i 12 pełnych
miesięcy i mediana, porównanie z pensją; te same liczby w ostrzeżeniu o pensji i raportach.

**Potwierdzanie sald (raz w tygodniu)** – saldo mBanku i Portfela XTB. Różnica daje ostrzeżenie o rozbieżności sald
i wpis korekty do wyjaśnienia.
Przy koncie (Pulpit, Import, Ustawienia → Konta, na telefonie też lista spraw) stoi saldo z aplikacji i dwa przyciski:
„Zgadza się” potwierdza pokazaną kwotę, „Inna kwota” otwiera pole na saldo z banku. Każde potwierdzenie ma „Cofnij”.

## Plan miesiąca i dzienny przydział

Pensja 1. dnia dzieli się kolejno na stałe koszty, odkładki i koperty, a koperty codzienne dają dzienny przydział „na
dziś”. Miesiąc budżetu to miesiąc kalendarzowy.

**Podział pensji**
1. Stałe koszty: stałe opłaty (stałe, abonamenty, raty).
2. Odkładki: co miesiąc część każdej opłaty okresowej, np. OC 1 240 zł rocznie = 11 × 103,33 zł + 103,37 zł.
3. Koperty planowe (np. Auto, Zdrowie, Zwierzęta, Dom): własny limit miesięczny, nie ruszają kwoty „na dziś”.
4. Koperty codzienne (np. Jedzenie, Rozrywka i hobby, Osobiste): ich suma tworzy dzienny przydział.

Które kategorie są codzienne, a które planowe, wybiera się w ustawieniach.

**Dzienny przydział (na dziś)**
- Na dziś = pozostała suma kopert codziennych / pozostałe dni miesiąca razem z dzisiejszym.
- Niewydana kwota przechodzi na kolejne dni.
- Przekroczenie daje ostrzeżenie i mniejszy przydział na kolejne dni.

**Stałe koszty i ich limit**
- Udział stałych kosztów = stałe koszty jako % pensji. Limit stałych kosztów domyślnie 40%.
- Nowa stała opłata ponad limit: ostrzeżenie i symulacja zasięgu nad przyciskiem zapisu, bez drugiego pytania; zapis ma
  „Cofnij”.
- Stała opłata ma kwotę, cykl (co miesiąc, co N miesięcy, co rok), dzień płatności, konto i kategorię.

**Kategorie startowe (z podkategoriami, do edycji)**

Jedzenie · Dom · Auto · Zwierzęta · Zdrowie · Rozrywka i hobby · Subskrypcje i łączność · Osobiste · Prezenty i inne.
Kosztów tradingu nie zakładamy.

**Przypadki szczególne**
- Zwrot towaru to ujemny wydatek w tej samej kategorii.
- Pożyczka udzielona to należność, a jej spłata nie jest przychodem. Własna rata to stała opłata.
- Wypłata z bankomatu to przelew własny na konto „Gotówka” (D100); bez konta gotówki – wydatek „Gotówka”.

**Podsumowanie miesiąca i nadwyżka miesiąca (od 1. dnia miesiąca)**
- Niewydane pieniądze z kopert dzieli się: do bufora, na cel albo na następny miesiąc. Bez decyzji w 7 dni trafiają do
  bufora. „Do bufora” i „Jak ostatnio” (udziały ostatniej decyzji) dzielą ją jednym kliknięciem; gdy bufor jest poniżej
  minimum, całość trafia do bufora.
- Miesiąc, w którym koszty netto nie przekroczyły pensji, kończy ekran „Miesiąc zamknięty na plus”.
- W dniach 1–7 pyta o nią karta „Nowy miesiąc” na Pulpicie: jeden zapis nadwyżki i pewnych wpływów z XTB, jedno „Cofnij”,
  bez zmiany pensji i kopert. Zatwierdzony miesiąc pamiętają wszystkie urządzenia, „Ukryj do jutra” tylko to jedno.
- Plan następnego miesiąca: kreator proponuje koperty ze średnich, użytkownik poprawia; „Porównaj ze średnimi” na karcie
  „Nowy miesiąc” pokazuje różnice kopert przed zapisem.

## Limity i ostrzeżenia

Od 1.25.0 aplikacja nie ma gry: stopni, klas, serii, misji, osiągnięć, ekranów awansu ani dźwięków gry (D113). Rekordy
`game/*.json` zostają w folderze nietknięte i nie są już zapisywane (T715, T729). Zostają limity i ostrzeżenia, które
pomagają w budżecie; ustawia się je w Ustawieniach → „Rezerwy i limity”.

**Limity (domyślne)**
- Dzienny przydział („na dziś”).
- Minimalny bufor: 1 pensja.
- Limit stałych kosztów: 40% pensji.
- Cisza nocna: 23:00–5:00 (nowy szybki wpis bez godziny).
- Firewall dopłat do XTB.
- Alert koperty: koperta planowa ponad limit daje ostrzeżenie, a ponad limit o więcej niż N % – alert.

**Ostrzeżenia** (zwykłe powiadomienia, bez punktów)
- Przekroczona koperta.
- Bufor poniżej minimum (z decyzji użytkownika, nie przez wypłatę pensji).
- Dopłata do XTB przy niepełnym buforze lub funduszu.

Zakup z wpisaną nocną godziną to nie powiadomienie, tylko znacznik „noc” przy operacji i zdanie w edytorze.

## Ekrany

Nawigacja to menu boczne (D44, wygląd 6a – D116). Panele mają nagłówek, można je zwijać, powiększać, ukrywać
i odłączać na drugi monitor, a układy się zapisują. Jest paleta poleceń (Ctrl+K) i skróty klawiszowe.

**Menu komputera** (224 px): Pulpit, Operacje, Plan miesiąca, Stałe koszty, Cele, Nadchodzące, Analizy, Raporty; pod
kreską Import, Do zrobienia, Synchronizacja, Ustawienia i „Otwórz ICTTJ”; na dole stan zapisu i menu „Folder
i synchronizacja”.

**Pasek górny:** tytuł ekranu z datą i „dzień N z M”, przełącznik ‹ miesiąc ›, szukaj z Ctrl+K, „Nowa operacja”.

| Ekran | Co zawiera | Etap |
| --- | --- | --- |
| Pulpit | pas „Na dziś zostało”, w dniach 1–7 karta „Nowy miesiąc” (nadwyżka, pewne wpływy z XTB, pensja i koperty; „Zatwierdź miesiąc”, „Później”), pasek miesiąca, koperty jako kafle (reszta z limitu, „+X zł ponad tempo”), kolumna „Do zrobienia” (ocena dnia, pierwsze sprawy listy z przyciskami), stan budżetu (bufor, fundusz, depozyt domowników, zasięg, udział stałych kosztów), konta, krzywa majątku z ostatnich 26 tygodni (całość w Analizach), rozliczenia z domownikami, przychody, ostatnie operacje | E4, 1.3.0, 1.4.0, 1.6.6, 1.25.0, 1.29.0 |
| Operacje | cztery liczby, lista z filtrami i wyszukiwaniem, przełącznik „Wszystkie / Do uzupełnienia” (z liczbą zaległych z wcześniejszych miesięcy; kategoria z trzech podpowiedzi w wierszu), usuwanie jednej operacji od razu z „Cofnij”, „Pokaż tylko” kategorię albo sklep, edycja z historią zmian, podział paragonu, kto finansuje, oznaczenia (domownik, plan lub impuls, noc) | E1, 1.3.0, 1.25.0 |
| Import | CSV z mBanku: krótka lista do decyzji, szczegóły pliku (podgląd, dopasowania, kategoryzacja grupowa), „Importuj” | E2, 1.29.0 |
| Plan miesiąca | pensja, przychody (średnie i mediana), podział na stałe koszty, odkładki i koperty, dzienny przydział, podsumowanie miesiąca i nadwyżka | E3, 1.4.0 |
| Stałe koszty | stałe opłaty, odkładki, limit stałych kosztów, symulacja dodania i rezygnacji | E3 |
| Cele | cele z prognozy ICTTJ i własne, priorytety, ETA | E5 |
| Nadchodzące | 90 dni: pensje, opłaty okresowe, spodziewane wpłaty, przypomnienie o PIT-38; należności – salda domowników i pożyczki | E6, 1.3.0 |
| Analizy | wykresy i zestawienia (lista niżej) | E8 |
| Raporty | podsumowanie dnia, tygodnia i miesiąca, przegląd roczny, eksport | E8 |
| Do zrobienia | ta sama lista na całym ekranie: odpowiedź w wierszu z „Cofnij”, „Do wiadomości” bez licznika | 1.29.0 |
| Ustawienia | folder, konta, kategorie, rezerwy i limity, domownicy, powiadomienia, dźwięki, wygląd (Systemowy / Jasny / Ciemny), skróty, ICTTJ, import, kopie, aktualizacje | E0–E5, 1.3.0, 1.25.0 |

**Okna i zasobnik**
- Szybki wpis: małe okno nad wszystkimi, wywoływane skrótem.
- Podział wpływu: okno rozłożenia wpływu z dopasowanym kontem (E5).
- Ikona w zasobniku: kwota na dziś w dymku, ukryta w trybie ukrycia kwot. Menu: szybki wpis, otwórz, podsumowanie
  dnia, zakończ.
- Start z Windows ukryty w zasobniku.
- Przycisk „Otwórz ICTTJ” w menu bocznym pod kreską (E5).

Makiety: pliki projektu `/redesign/6a/` (zrzuty, HTML, instrukcja wdrożenia) – styl 6a, jasny i ciemny tryb (D116).

## Analizy i raporty

Analizy czytają strukturę własnych pieniędzy zwykłymi słowami, bez terminów ICT (D117).

**Analizy**

| Analiza | Co pokazuje |
| --- | --- |
| Ocena dnia | w podsumowaniu dnia: dobry, gdy „na dziś” jest co najmniej równe podstawowemu przydziałowi, a koperty idą zgodnie z planem; trudny, gdy „na dziś” spadło poniżej połowy podstawowego przydziału albo bufor jest poniżej minimum; w pozostałych przypadkach spokojny |
| Krzywa majątku | majątek budżetu tydzień po tygodniu z największym spadkiem od szczytu i oznaczeniami „Nowy szczyt” i „Zmiana kierunku” |
| Kiedy wydajesz najwięcej | mapa wydatków: dzień tygodnia × godzina, tylko z wpisów z godziną |
| Plan a wykonanie | różnica między planem a faktem w każdej kopercie, w podsumowaniu miesiąca |
| Wydatki w czasie | kategorie miesiąc po miesiącu |
| Prognoza zasięgu | kiedy skończą się środki bez żadnego wpływu |
| Plan czy impuls | trafność odpowiedzi: ile było impulsów i na jakie kwoty |
| Stałe koszty | stałe opłaty zaznaczone na wykresie miesiąca |
| Tempo wydatków | czy wydajesz szybciej, czy wolniej, niż mija miesiąc |
| Następny cel do zasilenia | cel, który dostanie kolejny wpływ |

Podstawowy przydział to suma kopert codziennych podzielona przez liczbę dni miesiąca.

**Podsumowania**

| Podsumowanie | Kiedy | Treść |
| --- | --- | --- |
| Podsumowanie dnia | przy pierwszym otwarciu okna danego dnia (po ciszy nocnej) | Ocena dnia, przydział dnia, ostrzeżenia i sprawy z „Do zrobienia”; odsłuch polskim głosem Windows przyciskiem (bez polskiego głosu – podpowiedź, T7) |
| Podsumowanie tygodnia | w niedzielę | tydzień w liczbach, kiedy wydajesz najwięcej, plan kopert na tydzień |
| Podsumowanie miesiąca | od 1. dnia miesiąca | wynik wobec planu (Plan a wykonanie), przekroczenia, trafność „plan czy impuls”, podział nadwyżki, „miesiąc na plus” (plan następnego miesiąca – w Planie miesiąca, T214) |
| Przegląd roczny | w styczniu | rok w liczbach, majątek, zasięg, cele, przypomnienie o PIT-38 |

**Eksport:** CSV i Excel (operacje, miesiące), PDF (podsumowanie miesiąca, przegląd roczny), pełna kopia danych w ZIP.
Pliki CSV, Excel i PDF trafiają bez okna do folderu zapamiętanego na komputerze (pierwszy raz i przy błędzie – okno);
istniejący plik nie jest nadpisywany; „Zapisz jako…” zmienia folder.

Bez asystenta AI (D74 – etap „Pierwszy oficer” wypadł).

## Powiadomienia, dźwięki i prywatność

Każde powiadomienie ma własny przełącznik w jednej sekcji ustawień, osobno dla każdego komputera; godzinę ma
wieczorne dopisanie wydatków (pozostałe przychodzą wtedy, gdy jest ich powód – T56). Działają
w tle, bo FI startuje z Windows ukryty w zasobniku.

| Powiadomienie | Domyślnie |
| --- | --- |
| Podsumowanie dnia | przy pierwszym uruchomieniu dnia |
| Wieczorne dopisanie wydatków | 21:00, tylko w dniu bez wydatku |
| „Na dziś” poniżej 20% albo koperta powyżej 80% | włączone |
| Przekroczenie przydziału albo koperty | włączone |
| Opłata okresowa | 14 i 3 dni przed terminem |
| Zaległy import z mBanku | raz, po 7 dniach bez importu (do wyboru 3 / 7 / 14, wspólne dla budżetu) |
| Podsumowanie tygodnia (z saldami do sprawdzenia) | w niedzielę od 18:00 |
| Podsumowanie miesiąca | 1. dnia miesiąca |
| Przegląd roczny | w styczniu, raz – za rok zamknięty |
| Nowa wypłata w ICTTJ do podziału | włączone |

**Dźwięki** – osobno dla każdego zdarzenia (wpis, podział wpływu, alert, „Miesiąc zamknięty na plus”), z głośnością.
Syntezowane w aplikacji (WebAudio, jak alerty skanera w ICTTJ), bez plików i licencji. Dźwięków gry (awans) nie ma.

**Animacje** – tylko przy zdarzeniach: podział wpływu, „Miesiąc zamknięty na plus”. Reszta interfejsu porusza się
w 120–160 ms, z poszanowaniem ustawienia „ogranicz ruch”.

**Prywatność**
- Bez blokady i bez szyfrowania: pliki są czytelne, jak w ICTTJ.
- Tryb ukrycia kwot włączany jednym skrótem maskuje kwoty w oknie i w dymku zasobnika.
- Komputer łączy się z siecią tylko po aktualizacje (GitHub); folder ICTTJ i dane czyta lokalnie z OneDrive. Telefon
  synchronizuje folder przez Microsoft Graph (D92). Bez telemetrii i bez asystenta AI (D74).

**Kopie zapasowe** – dzienne (14 ostatnich) i tygodniowe (8), przed każdym importem (10) i przed migracją formatu, do
tego kopie ręczne (5) – `src/main/datastore/backup.ts`.

## Telefon (iPhone, od D92)

Aplikacja Capacitor nad tym samym rendererem i silnikiem co komputer, instalowana przez AltStore (bez App Store);
czyta i zapisuje ten sam folder danych na OneDrive przez Microsoft Graph i jest dla niego kolejnym komputerem (kopia
folderu w telefonie, bez sieci działa na niej; zmiana z obu stron – obie wersje, wybór na komputerze). Na telefonie:
Pulpit, szybki wpis, Operacje, Do zrobienia, Plan miesiąca, Nadchodzące, Stałe koszty, Cele, Analizy, Ustawienia
budżetu i powiadomienia lokalne, od 1.24.0 także podział wpływów z folderu ICTTJ (tylko odczyt) i zapisy w tle. Na
komputerze zostają: start budżetu, import z mBanku, raporty, kopie zapasowe i pełna Synchronizacja.

Wygląd 6a (D116): jasny i ciemny tryb według systemu (D114), duży tytuł ekranu, karty, pasek u góry z przyciskiem
„+” (szybki wpis). Szybki wpis otwiera też adres `financialintel://wpis` (ekran blokady, przycisk czynności, stuknięcie
w tył telefonu), który niczego nie zapisuje. Pod „+” jest „Ze zrzutu ekranu”. W „Telefon” są instrukcje skrótu
i odnawiania podpisu AltStore. Dolne zakładki: Pulpit, Operacje, Plan, Cele, Więcej (reszta ekranów, w tym „Do zrobienia” z licznikiem).
Szczegóły: `docs/iphone.md`, decyzje D92, D108–D110, D112.

## Dane i synchronizacja

Dane leżą w osobnym folderze na OneDrive, np. `OneDrive\FinancialIntel`, w tym samym formacie co ICTTJ: jeden plik
JSON na rekord. Działają te same mechanizmy: zapis atomowy, historia zmian, scalanie zmian z drugiego komputera
i rozwiązywanie konfliktów. Nazwy plików i pól zostały bez zmian (T715) – opisy wskazują, czym są dziś.

```text
fi.json                                  ustawienia, kategorie, konta, warstwy, limity, reguły importu, schemaVersion
transactions/RRRR/RRRR-MM-DD_ULID.json   operacja (data warszawska)
containers/ULID.json                     stała opłata albo opłata okresowa
goals/ULID.json                          cel własny albo stan celu z prognozy ICTTJ
months/RRRR-MM.json                      plan miesiąca: pensja, koperty, podział nadwyżki
dockings/RRRR/RRRR-MM-DD_ULID.json       podział wpływu: źródło (wpis ICTTJ albo wiersz CSV), konto, podział
loans/ULID.json                          pożyczka w jedną albo drugą stronę, z harmonogramem
scheduled/ULID.json                      pozycja planowana: wydatek, wpływ albo termin
imports/ULID.json                        paczka importu z banku (do „Cofnij import”)
balances/RRRR/RRRR-MM-DD_ULID.json       saldo otwarcia albo potwierdzenie salda konta
game/RRRR-MM.json                        dawne oceny dni (gra wyłączona w 1.25.0): nietknięte, nie zapisywane
backups/  .history/  .presence/          kopie, poprzednie wersje, obecność komputerów
```

**Zasady**
- Kwoty to liczby całkowite w groszach, tylko PLN.
- Czasy zapisane w UTC, wyświetlane w Warszawie. Operacja z importu ma datę bez godziny.
- Każdy rekord ma `schemaVersion`, `id` (ULID), `createdAt`, `updatedAt` i `updatedBy` (komputer). Nieznane pola są
  zachowywane.
- Stany warstw nie są zapisywane. Liczy je czysta funkcja z rekordów (wzór: księga wypłat w ICTTJ), więc każdy
  komputer widzi to samo.
- Ustawienia komputera (ścieżka ICTTJ, skrót, autostart, powiadomienia, dźwięki, układ okien, tryb wyglądu, token
  aktualizacji, tryb ukrycia kwot) leżą w `config.json` w danych aplikacji, nie na OneDrive.
- FI nigdy nie zapisuje w folderze ICTTJ.

**Kreator startu**
1. Wybór folderu danych.
2. Konta i salda otwarcia (mBank, Portfel XTB).
3. Import całej dostępnej historii z mBanku i kategoryzacja grupowa.
4. Średnie koszty i na ich podstawie propozycja pensji, celu bufora (3 pensje) i funduszu (6 miesięcy).
5. Podział obecnych środków na bufor, fundusz i cele.
6. Folder ICTTJ (opcjonalnie), limity domyślne, nazwa budżetu, skrót, autostart.

## Technika

FI powstaje na tym samym stosie i wzorcach co ICTTJ, więc większość fundamentu przenosimy z jego repozytorium, zamiast
pisać od nowa. Decyzje techniczne podejmuje Claude, a użytkownik zatwierdza funkcje i wygląd.

**Stos** (wersje jak w `package.json` ICTTJ)
- Electron, React, TypeScript (strict), Vite (`electron-vite`), Tailwind.
- zod (schematy), zustand (stan), luxon (czas), ulid, yazl i yauzl (ZIP), cmdk (paleta), @tanstack/react-virtual;
  wykresy jako własne SVG (od 1.26.0, D119 – bez lightweight-charts).
- Bez natywnych modułów Node; biblioteki bundlowane do `out/`.
- Testy: Vitest (obliczenia i pliki) oraz Playwright `_electron` (E2E). Każda reguła pieniędzy i ostrzeżeń ma test
  na przykładzie z tej specyfikacji.
- Build: electron-builder, instalator NSIS i wersja przenośna (`Financial-Intel-Setup.exe`,
  `Financial-Intel-portable.exe`).
- CI: GitHub Actions tylko dla PR, gałęzi głównej i ręcznie (T531); Linux, Windows i iPhone ruszają razem, werdykt
  jednym jobem (`.claude/rules/wydanie.md`).
- Aktualizacje: GitHub Releases z publicznego repozytorium (D61), bez tokena, sprawdzanie sumy SHA-256; pobrana wersja
  instaluje się przy starcie z Windows (bez okien, powrót do zasobnika), po „Zakończ” albo po „Uruchom ponownie teraz”.

**Moduły do przeniesienia z ICTTJ** (kopiowane i dostosowane, ścieżki względem `src/`; od 1.25.0 wygląd i tokeny są
własne – D116, przenoszenie modułów bez zmian)

| Obszar | Pliki w ICTTJ |
| --- | --- |
| Folder danych | `main/datastore/*` (zapis, historia, kopie, watcher, obecność), `shared/merge.ts`, `shared/conflicts.ts`, `shared/remoteChanges.ts`, `shared/records.ts`, `shared/paths.ts` |
| Aktualizacje | `main/update/*`, `shared/update.ts`, `renderer/features/settings/UpdatesTab.tsx` |
| Okno i system | `main/tray.ts` (autostart ukryty), `main/detach.ts`, `main/log.ts`, `renderer/app/ErrorBoundary.tsx`, `renderer/app/Banners.tsx` |
| Interfejs | `renderer/styles/index.css` (tokeny), `renderer/components/ui.tsx`, `Panel.tsx`, `layout.tsx`, `MultiFilter.tsx`, `shared/panels.ts`, `renderer/features/layout/LayoutMenu.tsx`, `renderer/features/palette/CommandPalette.tsx`, `renderer/features/history/*` |
| Import i eksport | `shared/import/tables.ts` (CSV, Windows-1250), `shared/export/xlsx.ts`, `main/export/pdf.ts` |
| Build | `electron-builder.cjs`, `.github/workflows/ci.yml`, `build-windows.cmd`, `scripts/check-node.mjs` |

**Nowe części**
- `shared/calc/fleet.ts`: silnik warstw (podział wpływu, pensja, koperty, przydział, odkładki, zasięg) jako czysta
  funkcja z rekordów; identyfikatory w kodzie zostają (T715).
- `shared/import/mbank.ts`: parser CSV z mBanku, ustalony na przykładowym pliku.
- `main/ictj/*`: odczyt folderu ICTTJ, tylko do odczytu, z obserwacją zmian.
- `shared/calc/intel.ts`: analizy; `shared/calc/game.ts`: dawna gra, wyłączona w 1.25.0 (kod i rekordy zostają).
- Globalny skrót (Electron `globalShortcut`), powiadomienia (Electron `Notification`), odsłuch podsumowania dnia
  (Web Speech API z polskim głosem Windows), dźwięki (WebAudio).

**Repozytorium:** publiczne `Clatir/FinancialIntel` (D61), identyfikator aplikacji `app.financialintel.desktop`.

## Plan etapów

Szczegóły, kryteria „gotowe, gdy” i szablon komunikatu: `docs/plan.md`. Wersja 1.0 (rdzeń) = E0–E4, około
18–22 h pracy Claude'a; każdy etap kończy się działającym .exe.

## Kwestie otwarte

| Kwestia | Kiedy | Propozycja |
| --- | --- | --- |
| Format CSV z mBanku | przed E2 | przykładowy plik, zanonimizowany |
| Progi ostrzeżeń (minimalny bufor, alert koperty od N %) | po pierwszym miesiącu używania | kalibracja na danych użytkownika |
