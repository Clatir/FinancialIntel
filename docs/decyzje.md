# Financial Intel – decyzje użytkownika

Decyzje użytkownika (D) z wywiadu i rund pomocniczych 15–16.10.2026 i późniejsze. Decyzji D nie zmieniaj bez pytania;
nowe dopisuj na końcu z datą i wskaż, którą zastępują. Decyzje techniczne (T) są od 08.11.2026 w
`docs/decyzje-techniczne.md` (D103, T525) – odwołania „`docs/decyzje.md` T…” w starszych plikach prowadzą tam.

## Decyzje użytkownika

### Zakres i granica
- **D1** Nazwa: Financial Intel. Okręt nazywa użytkownik, domyślnie „Flagowiec”.
- **D2** Windows 11, kilka komputerów (nigdy jednocześnie), synchronizacja przez OneDrive. Bez wersji na iPhone'a – **zniesione (D92)**: wersja na iPhone'a.
- **D3** Zakres: budżet prywatny. Trading zostaje w ICTTJ. Słowo „firma” nie występuje (trading i „firma” to to samo).
- **D4** Cele aplikacji: spokój przy nieregularnych wypłatach, kontrola codziennych wydatków, budowa poduszki i celów,
  brak niespodzianek z opłatami. Kryteria sukcesu: wszystkie cztery z `specyfikacja.md`.
- **D5** Granica z ICTTJ: ICTTJ prowadzi trading, pule, rezerwę podatkową, wypłaty z XTB, zwroty do masy i prognozę;
  FI – wszystko po wypłacie. FI tylko czyta folder ICTTJ. Wydatki wpisuje się wyłącznie w FI.
- **D6** ICTTJ zostaje bez zmian („kieszeń” pul i realizacja celów w ICTTJ będą ignorowane).
- **D7** ~~Jedno konto tradingowe XTB = jeden okręt bojowy~~ – zastąpione przez D54 (16.10.2026).

### Pieniądze
- **D8** Trading: własne konto w XTB (polski broker, PIT-8C), wypłaty w PLN, nieregularnie. Bez ZUS i bez składek.
  Rezerwa na podatek nie w FI (prowadzi ją ICTTJ).
- **D9** Konta budżetu: mBank (import CSV + szybki wpis), Portfel XTB z kartą (tylko ręcznie, brak eksportu; zasilany
  z konta tradingowego – przelew do portfela to wypłata zapisywana w ICTTJ). Gotówki prawie brak – wypłata
  z bankomatu to wydatek.
- **D10** Podział wirtualny na jednym zbiorze kont (bez osobnych kont na warstwy).
- **D11** Pensja od siebie: stała kwota z bufora 1. dnia miesiąca.
- **D12** Kadłub (fundusz awaryjny): 6 miesięcy kosztów.
- **D13** Kolejność dokowania: osłony → kadłub → cele.
- **D14** Brak w osłonach na pensję: pensja z kadłuba + żółty alarm.
- **D15** Limit wydatków: dzienny przydział + koperty.
- **D16** Do dziennej energii liczą się tylko koperty codzienne; planowe mają limity miesięczne.
- **D17** Przekroczenie: alarm, przeliczenie kolejnych dni, przerwana seria.
- **D18** Niewydane z kopert: decyzja na debriefingu („podział łupów”), bez decyzji w 7 dni → osłony.
- **D19** Cele: kilka naraz z priorytetami; cele z prognozy ICTTJ (tylko odczyt) + własne w FI.
- **D20** Wpłaty domowników: przy każdej wybór (zwrot / przychód); przychód → osłony.
- **D21** Zakupy dla domu: oznaczenie „do zwrotu”, nie zjadają energii; jedna należność od domu (bez osób).
- **D22** Pożyczki prywatne w obie strony.
- **D23** Firewall: dopłata do XTB tylko z nadwyżki ponad pełne osłony i kadłub.
- **D24** Koszty stałe i jednorazowe dodawane w aplikacji (ładownia, odkładki).
- **D25** Kategorie: 8–10 głównych z podkategoriami.

### Codzienność i dane
- **D26** Wydatki poza domem: wieczorne dopisanie + import z mBanku co 2–3 dni.
- **D27** Import: CSV z mBanku + szybki wpis ręczny; na start cała dostępna historia.
- **D28** Edycja: pełna, z dziennikiem zmian.
- **D29** Eksport: CSV / Excel, PDF, pełna kopia danych.
- **D30** Dane bez szyfrowania (czytelne pliki jak ICTTJ); bez blokady; tryb ukrycia kwot.
- **D31** Kopie: automatyczne codzienne, 30 ostatnich (plus przed importem).
- **D32** Tylko jeden użytkownik.

### Wygląd i gra
- **D33** Styl: taki sam jak ICTTJ (makieta D). Kosmos w nazwach, ICT jako warstwa wywiadu (analizy).
- **D34** Nazwy: metafora + prawdziwa nazwa i kwota obok.
- **D35** Grywalizacja pełna: stopnie, klasy okrętu, osiągnięcia, dźwięki i animacje.
- **D36** Degradacja: po 3 poważnych naruszeniach w miesiącu.
- **D37** ~~Konto XTB w metaforze: osobny okręt bojowy we flocie~~ – zastąpione przez D54 (16.10.2026).
- **D38** Tygodniowe misje.
- **D39** Smaczki: „Miesiąc zamknięty na plus”, ukryte osiągnięcia, easter eggi ICT, dużo nawiązań do tradingu i ICT.
- **D40** Cisza nocna z potwierdzeniem.
- **D41** Próg dziennika kapitańskiego („plan czy impuls”): w ustawieniach, domyślnie 200 zł.
- **D42** Animacje przy zdarzeniach; dźwięki do wyboru w ustawieniach.
- **D43** Język: polski.

### Windows i system
- **D44** Układ: mostek z panelami i **menu boczne** (potwierdzone 16.10.2026; inaczej niż pasek u góry w ICTTJ).
- **D45** Kilka monitorów (panele odłączane jak w ICTTJ).
- **D46** Ikona w zasobniku; start z Windows w zasobniku; globalny skrót szybkiego wpisu (do zmiany).
- **D47** Powiadomienia: osobna sekcja z włączaniem i wyłączaniem każdego.
- **D48** Raporty: odprawa poranna, raport wachty, debriefing miesięczny, przegląd roczny. Wykresy: krzywa majątku
  z drawdownem, wydatki per kategoria w czasie, heatmapa godzin i dni, prognoza zasięgu. Bilans tradingu usunięty
  (D57).
- **D49** Odprawa czytana głosem – opcjonalnie.

### Budowa
- **D50** Windows 11; ICTTJ jest w Electronie; build przez GitHub Actions; instalator + auto-aktualizacje.
- **D51** MVP: rdzeń + klimat (E0–E4); małe etapy, każdy kończy się działającym .exe.
- **D52** Automatyczne testy obliczeń; Claude decyduje technicznie, użytkownik testuje.
- **D53** ~~Asystent AI później, jako osobny etap.~~ – zastąpione przez D74 (17.10.2026): bez asystenta AI.

### Punkty styku z ICTTJ (przegląd 16.10.2026)
- **D54** Konto tradingowe (maklerskie) XTB nie jest częścią FI – wyłącznie ICTTJ. Bez okrętu bojowego i bez etapu
  „Okręt bojowy”. Portfel XTB (konto bankowe z kartą) zostaje kontem budżetu.
- **D55** Wypłata z konta tradingowego: FI dowiaduje się z wpisu w ICTTJ i dopasowuje go do mBanku albo Portfela XTB.
  Pula decyduje o miejscu: Cele → cele, Podatek → poza budżetem, reszta → zwykłe dokowanie.
- **D56** Wypłata z ICTTJ bez pary w CSV z mBanku przez 3 dni → Portfel XTB (potwierdzenie przy dokowaniu). Wpływ z XTB
  w mBanku bez wpisu w ICTTJ → dokuje + przypomnienie o wpisie w ICTTJ.
- **D57** Kosztów tradingu nie zakładamy (brak kategorii Trading); bilans tradingu usunięty.
- **D58** Pule i rezerwa ICTTJ w FI: tylko przypomnienie o terminie PIT-38, bez kwoty.
- **D59** Firewall dopłat z budżetu do konta tradingowego zostaje (wykrywany z mBanku i z wpisów ICTTJ).
- **D60** Odczyt folderu ICTTJ automatyczny, z obserwacją zmian; integracja w E5, po wydaniu 1.0; moduły ICTTJ
  kopiowane i dostosowane; przycisk „Otwórz ICTTJ” w FI.

### Przed etapem E0 (16.10.2026)
- **D61** Repozytorium `Clatir/FinancialIntel` zostaje **publiczne** (zastępuje „prywatne” w T13 i w specyfikacji).
  Aktualizacje działają bez tokena; pole tokena w Ustawieniach → Aktualizacje zostaje na wypadek zmiany na prywatne.
  Danych użytkownika nigdy nie ma w repozytorium (pliki przykładowe tylko zanonimizowane, `tests/fixtures/`).
- **D62** Domyślny folder danych: `%OneDrive%\FinancialIntel` (bez OneDrive: `Dokumenty\FinancialIntel`), pokazany przy
  pierwszym uruchomieniu jako propozycja „jednym kliknięciem”; można wskazać inny folder albo istniejący.
- **D63** Praca etapami na gałęzi i PR do `main`; wersje: E0 = 0.1.0, E1 = 0.2.0 … E4 = 1.0.0, każda jako zwykłe wydanie
  (aktualizacja między etapami działa sama).
- **D64** Zamknięcie okna (X) chowa aplikację do zasobnika (powiadomienia w tle), „Zakończ” w menu ikony; przy pierwszym
  ukryciu dymek. Start z Windows: przełącznik w ustawieniach, domyślnie wyłączony – włącza go kreator startu (E3).
- **D65** Menu boczne pokazuje wszystkie ekrany; ekrany po wydaniu 1.0 (E5+) przygaszone z dopiskiem etapu.
- **D66** Ikona generowana skryptem (`scripts/make-icon.mjs`): radar i okręt w kolorze akcentu `#e8a33d` na `#0b0d10`.
- **D67** (16.10.2026) Po każdym kroku zaktualizowana tabela postępu z modelem i thinking z górką i szacowanym czasem
  pracy Claude'a; bez komendy użytkownika nie zaczyna się kolejnego etapu; etapy, które mogą iść jednym ciągiem, są
  zgrupowane (A: E1 [+ E2], B: E3 + E4, C: E5 + E6, D: E7 + E8, E: E9) – w grupie bez pauzy, jeden PR i jedno wydanie.

### Przed etapem E1 (17.10.2026)
- **D68** Odpowiedzi na „Przed etapem E1” (wszystko zgodnie z propozycją):
  - kategorie startowe: Jedzenie (zakupy spożywcze, na mieście, kawa i przekąski), Dom (czynsz i opłaty, media,
    wyposażenie, chemia), Auto (paliwo, serwis, ubezpieczenie, parking i opłaty), Zwierzęta (karma, weterynarz,
    akcesoria), Zdrowie (leki, lekarz, sport), Rozrywka i hobby (wyjścia, hobby, podróże), Subskrypcje i łączność
    (telefon, internet, streaming, aplikacje), Osobiste (ubrania, kosmetyki, fryzjer), Prezenty i inne (prezenty,
    inne) + systemowa „Gotówka” (wypłata z bankomatu); codzienne: Jedzenie, Rozrywka i hobby, Osobiste, Gotówka;
  - konta startowe: mBank i Portfel XTB (nazwy do zmiany), saldo otwarcia z datą w Ustawienia → Konta (rekord
    `balances/`); pełny kreator startu w E3;
  - kwoty na liście operacji: wpływy zielone z „+”, wydatki bez koloru z „−”, zwrot towaru zielony; czerwień tylko
    dla przekroczeń i alarmów;
  - grupa A = E1 + E2 jednym ciągiem (CSV z mBanku dostarczony); E1 i E2 robione od zera na modelu z thinking max;
  - kategorie mBanku w CSV nie zawsze są trafne – najwyżej słaba podpowiedź, nigdy wpisywana sama.

### Przed etapem E3 (17.10.2026)
- **D69** Przejazdy: Bolt → Rozrywka i hobby, KOLEO → nowa podkategoria Auto · przejazdy (podpowiedź mBanku
  „Przejazdy” → Auto · przejazdy). Obie reguły startowe trafiają do folderu raz (`settings.seeded`): usunięta reguła
  albo zarchiwizowana kategoria nie wraca, a własna decyzja użytkownika dla tego kontrahenta ma pierwszeństwo.
- **D70** Odpowiedzi na „Przed etapem E3” (zgodnie z propozycją): pensja w kreatorze = średnie koszty netto z 6 pełnych
  miesięcy w górę do 100 zł (cel osłon 3 pensje, kadłub 6 × średnie koszty); obecne środki dzielone według kolejności
  dokowania, do poprawienia; koperty pierwszego miesiąca = średnie wydatki kategorii z 3 pełnych miesięcy, do 10 zł;
  ładownia z historii jako propozycje kontenerów do potwierdzenia; szybki wpis Ctrl+Alt+B (Enter zapisuje, Esc
  zamyka, „oficer” podpowiada ostatnią kategorię kontrahenta); ukrycie kwot Ctrl+$; odprawa przy pierwszym otwarciu
  okna po 5:00; dźwięki domyślnie włączone i ciche (30%). Grupa B (E3 + E4 → 1.0.0) na komendę 17.10.2026.

### Przed etapem E5 (17.10.2026)
- **D71** Scalanie bez pytania (zgoda a priori): PR grupy scalam sam, gdy CI (Linux i Windows) jest zielone, nie ma
  konfliktu ani otwartych uwag i nic nie czeka na decyzję użytkownika; po scaleniu sprawdzam, czy CI wydało wersję.
  Kolejna grupa nadal tylko na komendę (D67).
- **D72** Odpowiedzi na „Przed etapem E5” (zgodnie z propozycją):
  - folder ICTTJ: FI podpowiada ścieżkę z ustawień ICTTJ na tym komputerze (czyta tylko ścieżkę), użytkownik ją
    zatwierdza w Ustawienia → ICTTJ albo wskazuje folder ręcznie; ustawienie każdego komputera osobno;
  - wypłaty z ICTTJ sprzed startu budżetu są pomijane (są w saldach otwarcia), widoczne z dopiskiem „sprzed startu”;
  - dopasowanie (doprecyzowanie D56): ta sama kwota w PLN, wpływ od XTB najpóźniej 3 dni robocze po dacie wpisu
    w ICTTJ; bez pary po tym czasie – propozycja Portfela XTB do potwierdzenia przy dokowaniu;
  - okno dokowania tylko dla wypłat z ICTTJ i wpływów od XTB: podział według D13 do zmiany przed zapisem, animacja
    i dźwięk; inne wpływy dokują same, bez okna;
  - pula Cele: najpierw cele z prognozy ICTTJ, potem własne cele FI, w obu przypadkach według wspólnej listy
    priorytetów; czego cele nie potrzebują – do osłon („wolne do decyzji”); zwykła nadwyżka idzie do wszystkich celów
    według tej samej listy;
  - Mapa gwiezdna: cele ICTTJ tylko do odczytu (nazwa, kwota), własne cele FI z kwotą, terminem i priorytetem; jedna
    lista priorytetów (przeciąganie, nowy cel na końcu); ETA ze średnich wpłat do celów z ostatnich 6 miesięcy;
  - „Otwórz ICTTJ”: zainstalowany ICTTJ FI znajduje sam, wersję portable użytkownik wskazuje raz (ustawienie komputera);
  - pożyczka udzielona: kwota wychodzi z osłon, raty wracają do osłon (nie są przychodem), zaległa rata – przypomnienie
    po 3 dniach;
  - pożyczka wzięta: kwota do osłon, zasięg z osłon pomniejszonych o pozostały dług, raty jako kontener ładowni na czas
    spłaty;
  - PIT-38 na radarze od 1 lutego, powiadomienia 14 i 3 dni przed 30 kwietnia, bez kwoty (D58);
  - należność od domu w odprawie, gdy najstarszy niespłacony zakup „do zwrotu” ma ponad 30 dni.

  Grupa C (E5 + E6 → 1.1.0) na komendę 17.10.2026.
- **D73** (17.10.2026) Komenda „jak się skończy, to leć dalej” po wydaniu 1.1.0 = start grupy D (E7 + E8 → 1.2.0)
  z propozycjami z „Przed etapem E7” bez zmian:
  - start gry: pierwszy pełny dzień po uruchomieniu 1.2.0 (datę zapisuje w folderze pierwszy komputer), stopień
    Kadet, seria 0; dni wcześniejsze tylko w statystykach Wywiadu;
  - naruszenie zwykłe (przerywa serię): przekroczony przydział dnia, koperta planowa przekroczona o najwyżej 20%,
    kontener dodany albo zmieniony ponad linię zanurzenia; poważne (przerywa serię i liczy się do degradacji): koperta
    przekroczona o ponad 20%, osłony poniżej minimum przez decyzję (nie przez wypłatę pensji), dopłata do konta
    tradingowego wbrew firewallowi, zakup w ciszy nocnej; dzień bez wpisów jest zgodny; ocena z danych znanych w chwili
    zamrożenia;
  - awans: 30 dni zgodnych w ostatnich 35, liczonych od ostatniej zmiany stopnia; wykonana misja = 3 dni zgodne;
    degradacja przy 3. poważnym naruszeniu w miesiącu kalendarzowym (Kadet nie spada niżej), potem licznik od zera;
    klasa okrętu rośnie i spada z zasięgiem – wyższa z animacją i dźwiękiem, niższa w dzienniku wachty;
  - progi jak w specyfikacji (30 z 35, 20%, 3 poważne, misja = 3 dni), wspólne dla folderu, do zmiany w Dowództwie;
  - misje: jedna na tydzień (poniedziałek–niedziela), dobrana do najsłabszego punktu z ostatnich 4 tygodni, rozliczona
    po zamrożeniu niedzieli; pula: Killzone, Pełna energia, Cisza w eterze, Koperta pod kontrolą, Zero impulsów, Dzień
    bez wydatków, Łączność z bazą, Inwentaryzacja, Rozliczenie z domem;
  - ukryte osiągnięcia: Cisza w eterze, Pełne osłony, Pancerny kadłub, Asteroida rozbita, Pierwsze dokowanie, Cel
    osiągnięty, Seria 7 / 30 / 100, Hat-trick, Snajper, Czyste konto, Flagowiec;
  - smaczki ICT: Judas Swing (impuls), Turtle Soup (zwrot towaru), Liquidity sweep (energia dokładnie 0 zł), Order
    Blocks (kontenery na wykresie), Silver Bullet (krótka odprawa 10–11 czasu NY), Premium / Discount (linia
    Equilibrium na kopertach), Draw on Liquidity (najbliższy cel „DOL”);
  - krzywa majątku: suma sald kont na koniec tygodnia, swingi z tygodniowych zamknięć, BOS i CHoCH;
  - raporty: raport wachty w niedzielę od 18:00, debriefing z FVG i grą, przegląd roczny od 1 stycznia; eksport zawsze
    z prawdziwymi kwotami (ukrycie kwot dotyczy ekranu).
- **D74** (17.10.2026) Bez asystenta AI: etap E9 „Pierwszy oficer” wypada (zastępuje D53 i grupę E z D67); grupa D
  (1.2.0) zamyka plan etapów. Sieć tylko do aktualizacji.
- **D75** (17.10.2026) Grupowanie importu z mBanku (1.2.1, zgłoszenie użytkownika: za dużo grup, ta sama firma pod
  wieloma nazwami, podmiot wprost w nazwie albo tytule – „cukiernia”, „stacja benzynowa”), bez AI – zaakceptowane
  pomysły z propozycji (1 + 3 + 4 + 2):
  - klucz marki zamiast całej nazwy: bez miasta, numeru sklepu, prefiksu operatora płatności („SumUp *”) i końcówki
    domeny;
  - wbudowany słownik sieci z kategoriami;
  - słowa kluczowe w nazwie i tytule: zestaw startowy + własne;
  - grupowanie wielopoziomowe (temat = kategoria / rodzaj / podpowiedź mBanku → marki → operacje) z „Przyjmij pewne”.
  Na razie bez łączenia podobnych nazw (5) i propozycji reguły z liczbą wierszy (6).
- **D76** (17.10.2026) Do 1.2.1 dochodzi (prośba użytkownika w trakcie pracy, doprecyzowana: „bulkowe dodawanie
  transakcji według przyjętego klucza na podstawie wyniku wyszukiwania lub ręcznie”): wyszukiwarka na ekranie importu,
  zaznaczanie grup i operacji (ręcznie albo wszystkie znalezione) z decyzją dla zaznaczonych, „Nie importuj”,
  zapamiętanie wyszukiwanego słowa jako słowa kluczowego; to samo w Operacjach dla już zaimportowanych – zaznaczanie,
  kategoria dla zaznaczonych z „Cofnij”, zapamiętanie dla marek albo jako słowo kluczowe.
- **D77** (17.10.2026) Do 1.2.1 dochodzi (prośba użytkownika): rozwiązywanie konfliktów importu i duplikatów jak w
  ICTTJ (1.19.1 „Duplikaty z importu”, 1.20.0 „Zaakceptuj nowsze”) – wpis ręczny, który pojawi się w imporcie, nie daje
  podwójnej operacji; duplikaty już zapisane do scalenia z „Cofnij”.
- **D78** (17.10.2026) 1.2.2 – pozostałe pomysły z propozycji importu (wybór użytkownika „opcja 2”):
  - (5) podobne nazwy łączone w jedną grupę – literówki i warianty nazw spoza słownika sieci, prosta miara podobieństwa
    tekstu (wspólne słowa, ucięta nazwa, literówka), lista „to chyba to samo” do zatwierdzenia;
  - (6) nauka z decyzji – po decyzji dla grupy aplikacja proponuje regułę na słowo („wszystko zawierające ‚cukiernia’”)
    i od razu pokazuje, ile innych operacji obejmie.
- **D79** (17.10.2026) Zgłoszenie użytkownika po 1.2.2: rozpoznawanie podobnych transakcji nie działa – wiele nazw ma
  datę transakcji, a to samo słowo w nazwach (nazwa miasta, „bar”) łączy niezwiązane transakcje. Poprawka 1.2.3: nazwy bez
  dopisków banku, ostrożniejsze podobieństwo i propozycje, łączenie tylko parami, „Rozłącz wszystkie”.
- **D80** (17.10.2026) Rozliczenia z domownikami (1.3.0, prośba użytkownika: część wydatków finansują inne osoby;
  propozycja użytkownika – odjąć wydatek od wpływów tej osoby; wybrany wariant A z „Przed etapem 1.3.0”, komenda „Ok”).
  Zastępuje „jedna należność od domu (bez osób)” z D21 i rozszerza D20. Odpowiedzi użytkownika: kto płaci pierwszy –
  różnie (oba kierunki); tylko domownicy; sfinansowane wydatki widać osobno; nic dotąd nie oznaczone („do zwrotu”,
  „od domownika”) – bez przenoszenia danych. Przyjęte propozycje:
  - każdy domownik ma saldo w obie strony: należność (zapłaciłem za niego) albo zaliczka (przelał z góry);
  - wydatek – cały albo część paragonu – „finansuje: osoba”: nie zjada energii ani kopert, nie jest moim kosztem; najpierw
    bierze z zaliczki tej osoby, brakujące pieniądze pożyczają osłony (jak dotąd „do zwrotu”);
  - a. domownicy w Ustawieniach (imię i nazwy nadawcy z banku); import rozpoznaje przelew po nadawcy i podpowiada
    dopisanie nowej osoby;
  - b. wpływ od domownika najpierw wyrównuje jego należność; reszta: zaliczka albo przychód – pytanie raz, potem
    zapamiętane dla tej osoby;
  - c. zaliczka = pieniądze domowników na moim koncie, nie do wydania na siebie: osobno w stanie okrętu („Depozyt
    domowników”), nie w energii; wydatek „finansuje X” najpierw zużywa zaliczkę X;
  - d. pomost: należność bez zaliczki pożyczają osłony, zwrot wraca do osłon;
  - e. przypomnienie (odprawa i powiadomienie) o należności starszej niż 30 dni – dla każdej osoby; zaliczka tylko
    pokazywana;
  - f. gra: wydatek sfinansowany przez domownika nie jest naruszeniem i nie liczy się do kopert dnia;
  - g. w Operacjach zbiorczo „finansuje: X”; przy wpływie opcjonalnie wskazanie pokrytych wydatków (inaczej od
    najstarszych); reguła importu może oznaczać, kto finansuje (po sklepie);
  - salda na Mostku i Radarze, sfinansowane wydatki osobno w debriefingu miesiąca i Raportach.
- **D81** (18.10.2026) Domownicy bez bankowości i przychody ze średnich (1.4.0, zgłoszenie użytkownika po 1.3.0: część
  domowników nie ma konta – przekazuje pieniądze innemu domownikowi, który przelewa; w jednym przelewie bywają pieniądze
  kilku osób, a rozsupłanie historii jest niemożliwe; przychody mają wynikać też ze średnich). Odpowiedzi i komenda „Ok”:
  - przelew domyślnie należy do nadawcy; „pośrednik” (osoba, przez którą ktoś przekazuje pieniądze) to tylko
    podpowiedź – przy wpłacie przycisk „+ także za X” dzieli ją z kwotą tego, co X ma oddać (do zmiany); do tego ręczny
    podział wpłaty na dowolne osoby (jak podział paragonu); przypomnienie mówi „przekazuje przez Y”;
  - rozliczenia z domownikami od dziś (data do zmiany) z opcjonalnym saldem początkowym osoby; przelewy domowników
    sprzed tej daty nie są przychodem w statystykach;
  - panel „Przychody” (Plan miesiąca, Mostek): średnia z 3, 6 i 12 miesięcy oraz mediana, osobno „Praca i inne” i
    „Trading (XTB)” oraz suma; trading = wypłaty minus dopłaty, bez wypłat z puli Podatek; bez przelewów własnych, spłat
    i zaliczek domowników; porównanie z pensją; te same liczby w średnich przychodach silnika (ostrzeżenie „pensja
    wyższa niż średnie wpływy”). Tryb „pensja automatyczna” – nie (nie wybrany).
- **D82** (18.10.2026) Wczytywanie folderu krok po kroku (1.4.1, zgłoszenie użytkownika: na drugim komputerze
  „Otwórz istniejące” przygasza przyciski i aplikacja wisi minutami, w logu brak śladu wczytania). Propozycja przyjęta
  („Tak”): postęp wczytywania (etap, „x z N”, plik czekający najdłużej, czas) na ekranie wyboru folderu i przy starcie,
  podpowiedź „Zawsze zachowuj na tym urządzeniu”, gdy pliki czytają się wolno, „Przerwij” (bez zmian w folderze) i
  „Otwórz folder logów”, czasy etapów i długich obliczeń okna w logu, okienko przy zawieszonym oknie, szybszy odczyt
  plików pobieranych z chmury; model i thinking podawane po diagnozie, przed zmianami (prośba użytkownika).
- **D83** (18.10.2026) Wydatek finansowany przez wiele osób, także bez konta w banku (F0 z przeglądu po 1.4.1, prośba
  użytkownika: „wydatki finansowane przez wiele osób oraz przez wiele osób bez konta bankowego, np. dziadków oraz tatę,
  który może mieć albo nie mieć konta”). Odpowiedzi (zalecane przyjęte, B4 zmienione przez użytkownika):
  - dziadkowie i tata oddają pieniądze na wszystkie sposoby: przelewem z własnego konta, przez innego domownika,
    gotówką do ręki, czasem wcale (prezent);
  - zwrot gotówką – wariant A: konto „Gotówka” (portfel) w budżecie; zwrot gotówką wpływa na to konto, wydatki z gotówki
    dopisuje się szybkim wpisem;
  - wspólne finansowanie jednym ruchem: równo / procenty / kwoty, bez rozbijania na kategorie; moja część = mój wydatek,
    części innych osób do ich sald; to samo w szybkim wpisie, decyzji zbiorczej i regule importu;
  - babcia i dziadek jako dwie osoby (wspólna wpłata – podział wpłaty, D81);
  - opcja „sfinansowane jako prezent”: osoba płaci za mnie, nic nie jest winna, wydatek nie zjada energii.
- **D84** (18.10.2026) Decyzje z przeglądu po 1.4.1 (`docs/przeglad/`, pytania A1, C1–C15 – zalecane odpowiedzi
  przyjęte, komenda „Start E–H”):
  - A1: kolejność grup E (1.4.2 pieniądze i dane) → F (1.4.3 szybkość) → G (1.5.0 domownicy, ICTTJ i dokowanie) → H
    (1.5.1 import) jednym ciągiem bez czekania na komendę między grupami; każda grupa z własnym PR i wydaniem; przerwa
    tylko przy czerwonym CI nie do naprawienia w grupie, pytaniu spoza tych odpowiedzi albo zgłoszonym problemie; po H
    pauza (D67), I i J na kolejną komendę;
  - C1: zmiany celów (archiwizacja, priorytet, kwota, nowy cel) działają od dnia zmiany – odłożone pieniądze zostają;
  - C2: przy archiwizacji celu z pieniędzmi pytanie „przenieś środki do: osłony / inny cel / zostaw w celu”;
  - C3: scenariusz ICTTJ zapamiętany przy pierwszym podłączeniu; zmiana tylko ręcznie, z ostrzeżeniem o archiwizacji
    celów;
  - C4: kopia dzienna także w zasobniku, kopie bez `.history`, 14 dziennych + 8 tygodniowych zamiast 30 dziennych;
  - C5: baner „folder otwarty też na …” tylko, gdy drugi komputer był używany w ostatnich 10 min; komputer w zasobniku
    nie zapisuje w tle;
  - C6: aktualizacja – baner „Uruchom ponownie teraz”, instalacja także przy pełnym zamknięciu i przy starcie Windows;
  - C7: próg dziennika kapitańskiego 0 zł = nie pytaj nigdy, wszędzie tak samo;
  - C8: kreator startu z krokiem folderu ICTTJ i celów (krótkie, do pominięcia);
  - C9: zrobić – odprawa o ustalonej godzinie z powiadomieniem, w debriefingu Raportów seria, trafność dziennika i plan
    następnego miesiąca; wykreślić ze specyfikacji – automatyczny odsłuch, osobne godziny każdego powiadomienia, edycję
    rozkazów w Dowództwie (zostają w Ustawieniach), radar / Wywiad / krzywą na Mostku;
  - C10: ekran „Nowa klasa” najwyżej raz na miesiąc dla danej klasy;
  - C11: potwierdzenie salda z pliku banku zalicza misję „Inwentaryzacja” tylko dla mBanku;
  - C12: cel z terminem – tylko pokazanie potrzebnej raty (bez odkładania z pensji – D13);
  - C13: ulgi z PIT-37 / PIT-36 (F39) – odpadają, jeśli brak takiego dochodu (do potwierdzenia przy grupie K);
  - C14: wpisy z telefonu (F41) – nie teraz;
  - C15: funkcje – pierwsza paczka F1–F8, F13, F21, F22, F42; druga (później) F9–F12, F16, F18, F19, F24, F25, F29; bez
    F27, F32–F41, F43.
- **D85** (19.10.2026) Dwa pytania z grupy G – „zgadzam się na to, jak jest teraz”:
  - prezent bez zaliczki: osoba „płaci za mnie” (prezent), a nie ma u mnie zaliczki – resztę pokrywają osłony, nikt nic
    nie jest winien (jak w 1.5.0);
  - B41 część 1: słowo kluczowe z tytułu decyduje także przy przelewie od rozpoznanego domownika (np. „oszczędności” →
    przelew własny) – bez zmian; B41 zamknięte.
- **D86** (19.10.2026) Komenda „Start I–L” i zgoda na wszystkie propozycje: grupy I (1.5.2 liczby się zgadzają), J
  (1.5.3 system, folder, dwa komputery), K (1.5.4 wydajność – reszta), L (1.6.0 funkcje) jednym ciągiem jak E–H (D84
  A1: własny PR i wydanie na grupę, pauza po L). Przyjęte propozycje:
  - J, B29: skrót szybkiego wpisu Ctrl+Alt+litera polskiego znaku (A, C, E, L, N, O, S, X, Z) nie do ustawienia, a już
    ustawiony zamieniany na domyślny z komunikatem;
  - J, N20 / F21: komputer „w użyciu” = ruch w oknie w ostatnich 10 min; baner „folder otwarty też na …” tylko wtedy;
    komputer tylko w zasobniku nie zamraża dni gry w tle; powiadomienia na komputerze w użyciu, a gdy żaden nie jest –
    na każdym (jak dotąd); kopia dzienna na każdym (jak dotąd);
  - L, F1: kontener miesięczny ma stan zapłacone / czeka / po terminie (termin = dzień płatności z historii, „po terminie”
    3 dni po nim), alarm w odprawie i powiadomienie do wyłączenia, kontenery miesięczne na Radarze;
  - L, F3: odzyskanie z kopii – wybrane wpisy (podgląd różnic, nowa wersja z historią i „Cofnij”) albo cały folder
    (kopia rozpakowana do nowego folderu obok i przełączenie na niego; bieżący nigdy nienadpisywany);
  - L, F6: „Meldunki do rozpatrzenia” – jedna skrzynka z licznikiem w menu bocznym (niezadokowane wypłaty z ICTTJ,
    konflikty i pliki z błędem, operacje bez kategorii, możliwe duplikaty, otwarte zwroty, saldo niepotwierdzone ponad
    30 dni, nierozstrzygnięte łupy), bez nowych powiadomień;
  - L, F7: szybki wpis seriami – Enter zapisuje, Esc zamyka (D70 bez zmian), Ctrl+Enter = zapisz i następny; „Powtórz
    ostatni” i 5 ostatnich kombinacji kontrahent + kategoria jako szablony (bez edytora szablonów); „wczoraj”; działania
    w kwocie („12+8,5”); szkic po Esc czeka do następnego otwarcia (najwyżej 30 min).
  W zakresie także pozycje, o których użytkownik już zdecydował: N7 – krok folderu ICTTJ i celów w kreatorze (D84 C8),
  F13 – mądrzejsze wieczorne przypomnienie (pierwsza paczka funkcji, D84 C15) w grupie L.
- **D87** (19.10.2026) Zgoda na całość dalszych prac jednym ciągiem, bez przerw między grupami (komenda po propozycji
  z 19.10.2026 – D67 na ten ciąg zawieszone): poprawki niskich pozycji przeglądu po 1.4.1 – M (1.6.1 liczby, plan,
  raporty, Mostek), N (1.6.2 gra, ICTTJ, domownicy, cele, kreator), O (1.6.3 import), P (1.6.4 Operacje, edytor, szybki
  wpis), Q (1.6.5 folder, system, dwa komputery), R (1.6.6 teksty, wygląd, wygoda z F30 i F40) – i funkcje: S (1.7.0
  Operacje: F10, F11, F12, F18, F19, F33), T (1.8.0 przyszłość: F15, F16, F26, F27, F28, F35, F37), U (1.9.0 ładownia i
  czujniki: F9, F14, F23, F31, F34), V (1.10.0 Wywiad: F17, F20, F24, F25, F29, F36). Każda grupa z własnym PR i
  wydaniem (D71). Przyjęte zalecane odpowiedzi:
  - F10: przelew między kontami budżetu = jedna operacja z kontem źródłowym i docelowym; import z banku łączy z nią obie
    strony zamiast dwóch osobnych wpisów;
  - F15: potrzebna rata miesięczna celu z terminem zawsze widoczna; odkładka z pensji tylko jako opcja celu, brana po
    osłonach i kadłubie (kolejność D13 bez zmian);
  - F28: „pokryj przekroczenie z innej koperty” – gra ocenia dzień według stanu sprzed przesunięcia (D73 bez zmian);
  - F24: majątek netto jako druga linia wykresu; krzywa majątku (D73, T81) bez zmian;
  - F36: inflacja GUS wpisywana ręcznie, bez pobierania z sieci.
  Poza zakresem, każda do osobnej decyzji: F32 (flota rezerwowa), F38 (paragony i gwarancje), F39 (ulgi PIT-37 / 36),
  F41 (wpisy z telefonu), F43 (archiwizacja starych lat).
- **D88** (20.10.2026) Po wydaniu 1.10.0 – odpowiedź na dwie propozycje („Ok co do 1, drugie nie”):
  - tak: 1.10.1 – zamknięcie aplikacji bez fałszywego pytania o niezapisane zmiany („zapis jeszcze trwa” – job Windows
    w PR #32 i #34): zapis przy zamykaniu w rundach, zapisy w tle wstrzymane na czas zapisu (T301);
  - nie: F32 (flota rezerwowa – IKE, IKZE, PPK, lokaty), F38 (paragony i gwarancje przy operacji), F39 (ulgi PIT-37 /
    PIT-36), F41 (wpisy z telefonu przez OneDrive), F43 (archiwizacja starych lat) – odrzucone, poza planem.
- **D89** (20.10.2026) Pytanie: jak opisać, czym jest wydatek (nie tylko kontrahent i tytuł przelewu)? Odpowiedź: jest
  „Notatka” (edytor, szybki wpis), dziennik kapitański i tagi; braki – notatki nie widać na liście, część paragonu nie ma
  opisu. Prośba: dodać te funkcje i wybór widocznych kolumn listy operacji. „Zgoda na wszystkie propozycje” (1.11.0):
  - a) notatka na liście jako osobna kolumna „Notatka” (pierwsza linia, całość w dymku; bez notatki – opisy części);
  - b) kolumny do ukrycia: Godzina, Kontrahent, Konto, Notatka, Kategoria, Tagi, Oznaczenia (konto i tagi we własnych
    kolumnach); Data i Kwota zawsze; domyślnie wszystkie widoczne;
  - c) wybór kolumn zapamiętany na tym komputerze;
  - d) zapisane widoki listy nie pamiętają kolumn;
  - e) eksport widocznej listy zawsze ze wszystkimi kolumnami;
  - opis części paragonu w edytorze operacji (do 500 znaków), w wyszukiwarce i w eksporcie; szybki wpis bez zmian.
- **D90** (21.10.2026) Zasada współpracy: przed każdym zadaniem tabela prac – krok, zakres, model i thinking oszczędne,
  ale z górką (o stopień wyżej niż minimum), szacowany czas pracy Claude'a; razem i rekomendacja dla całości (CLAUDE.md,
  „Zasada współpracy”). Zgłoszenie do 1.12.0: zwrot domownika liczony „od najstarszego wydatku” jest nieintuicyjny –
  zwrot (także przez pośrednika) ma być powiązany z konkretnym wydatkiem; propozycja w „Przed etapem 1.12.0”
  (`docs/postep.md`), czeka na odpowiedzi.
- **D91** (21.10.2026) Komenda „Rozpocznij całość prac (etapy 1–5) jednym ciągiem” po „Przed etapem 1.12.0” – bez
  odpowiedzi na pytania a–f, więc przyjęte propozycje (jak D86): a) wpłata bez pewnego dopasowania – „zwrot do
  przypisania” (saldo osoby maleje, zakupy czekają na wskazanie); b) pewne dopasowanie (kwota jednego zakupu, suma
  wszystkich, jedyny zestaw 2–3 z 90 dni) wiąże samo, do zmiany; c) nadwyżka ponad wskazane zakupy – przy innych
  zakupach do oddania „do przypisania”, bez nich wg ustawienia osoby; d) dawne zwroty zostają jak są (od najstarszego) do
  dnia aktualizacji, dzień do zmiany w Ustawieniach → Domownicy; e) zwrot towaru – do wskazanego zakupu (podpowiedź: ten
  sam kontrahent); f) zaliczka idzie sama na najbliższy zakup (jak dotąd). Wydanie 1.12.0.

- **D92** (21.10.2026) Wersja na iPhone'a – odpowiedź na plan grup iA–iE („D2 znosimy, AltStore, rejestracja na az
  ok, wspólna numeracja”):
  - D2 zniesione: aplikacja na iPhone'a z tym samym folderem danych na OneDrive; telefon jest dla folderu kolejnym
    komputerem (nigdy naraz – jak D2);
  - zakres: wersja towarzysząca (IP0.1–IP0.5, IP1–IP7) i pełny port bez importu z mBanku (IP10), raportów (IP20) i pełnej
    Synchronizacji (IP23) – te zostają na PC; numeracja IP… w `docs/plan.md`, sekcja „Wersja na iPhone'a”;
  - instalacja bez App Store: AltStore z darmowym Apple ID (IP-A1; podpis odnawiany co 7 dni przez AltServer na
    Windows), plik `.ipa` w GitHub Releases i źródło AltStore z repozytorium;
  - rejestracja aplikacji w Microsoft Entra (Azure) na koncie Microsoft użytkownika – po jego stronie (kroki w „Przed
    grupą iA” w `docs/postep.md`);
  - numeracja wersji wspólna z Windows: grupa iA = 1.13.0, kolejne grupy – kolejne wersje (zapisane najpierw jako D89 /
    D90 z iA = 1.11.0; 1.11.0 i 1.12.0 wydała w tym czasie równoległa sesja – D89, D91 – więc numery przesunięte);
  - grupy iA–iE z pauzą i komendą przed każdą (D67), jeden PR i wydanie na grupę (D71).
  Do decyzji później: IP21 (kreator na telefonie – propozycja: bez niego), IP15 (dokowanie – tylko gdy folder ICTTJ jest
  na OneDrive; przed iD), IP24 (zapisy w tle z telefonu; przed iE). F41 (skrót iOS zapisujący plik) nadal odrzucone (D88).
- **D93** (21.10.2026) Komenda „Rozpocznij grupy” – grupy iA–iE jedna po drugiej, każda z własnym PR i wydaniem (D71);
  w tabeli prac przy każdej grupie – co potrzebne przed nią i szacunek zużycia limitu tygodniowego (plan Max 20x, 55 %
  zużyte 21.10.2026; odnowienie w niedzielę o 18:00). Przerwa po grupie iC na sprawdzenie limitu (z górką iA–iC ok.
  37 %), chyba że użytkownik powie inaczej; iD czeka na odpowiedź o folderze ICTTJ (IP15), iE – na IP21 i IP24. Start iA
  wstrzymany do przełączenia thinking na max (prośba użytkownika).
- **D94** (24.10.2026) Wcześniejsza wpłata domownika może finansować późniejszy zakup: zgłoszenie użytkownika („jeżeli
  najpierw otrzymam przelew na zrealizowanie zakupów a potem zrobię zakup to nie mogę ustawić że wcześniejsza wpłata
  finansuje późniejszy zakup”). Wcześniejszy wpływ domownika (`income` lub `repaymentShare`) wskazujący późniejszy
  zakup w `covers` rezerwuje kwotę jako celową zaliczkę w warstwie depozytu (nawet przy `advance: false`), a późniejszy
  zakup zużywa ją w pierwszej kolejności przed wolnymi zaliczkami i pożyczką z osłon, zapisując wpłatę w `PurchaseState.by`
  i otrzymując status `oddane` (lub `częściowo oddane`). W interfejsie zakupu menu „Przypisz zwrot…” oferuje wcześniejsze
  wpłaty z wolną kwotą, a edytor wpłaty oferuje późniejsze zakupy danego domownika.
- **D95** (24.10.2026) Kompleksowy audyt funkcjonalny aplikacji na PC pod kątem spójności i ergonomii (N-PC-1 do N-PC-20):
  20 poprawek wdrożonych w 3 pakietach (A, B, C):
  - *Pakiet A (Dokowanie i finanse)*: N-PC-1 (częściowe dokowanie z ICTTJ), N-PC-2 (wycofanie i korekta dokowania),
    N-PC-3 (precyzyjne kwoty zasilenia celów w dokowaniu), N-PC-4 (ochrona transakcji celów i ładowni przy zmianie kategorii/rodzaju),
    N-PC-5 (wybór konta w szybkim wpisie), N-PC-7 (usuwanie nieużywanych kategorii w Ustawieniach).
  - *Pakiet B (Import, domownicy i pozycje)*: N-PC-9 (wcześniejsze wpłaty z zamkniętych miesięcy w „Przypisz zwrot…”),
    N-PC-10 (podział wpłaty od wielu domowników w regułach i imporcie), N-PC-15 (dwustronny przelew własny w imporcie),
    N-PC-13 (cele i ładownia w pozycjach podzielonego paragonu), N-PC-14 (automatyczne oczyszczenie covers usuniętego zakupu),
    N-PC-11 (czytelne etykiety tagów w szybkim wpisie).
  - *Pakiet C (Wygoda, Radar i Rytuały)*: N-PC-6 (przenoszenie środków z aktywnego celu bez archiwizacji), N-PC-8 (rata
    nominalna vs wyrównawcza w ładowni), N-PC-12 (rozliczenie długu otwarcia wybranego domownika w transakcjach wieloosobowych),
    N-PC-16 (zmiana podziału łupów także po 7. dniu miesiąca), N-PC-17 (spłata pożyczki z planu miesiąca przez kontener ładowni),
    N-PC-18 (domownicy i rozliczenia na start w Kreatorze), N-PC-19 (naprawa paradoksu ciszy nocnej dla wydatków planowanych),
    N-PC-20 (wznowienie zamkniętego lub odłożonego raportu wachty wieczornej).
- **D96** (25.10.2026) Po audycie zużycia tokenów: (1) **thinking domyślnie xhigh**, **max tylko** dla kroków silnika
  pieniędzy (warstwy, dokowanie, rozliczenia z domownikami, zwroty, plan miesiąca) i granicy ICTTJ („nigdy nie zapisuj w
  folderze ICTTJ”) – dotąd prawie wszystkie grupy szły na max; (2) **tabela prac przed każdym etapem** (zamiast przed
  każdym zadaniem – zmienia D90): krok, zakres, model i thinking z górką, szacowany czas, razem i rekomendacja; przy
  pojedynczym zadaniu poza etapem wystarczy jedna linia z modelem i thinking.
- **D97** (03.11.2026) Audyt funkcjonalny wydania 1.15.4 (`docs/audyt/plan.md`, wzór: odbiór Regulated Day): tylko
  funkcje użytkowe aplikacji na komputerze; wersja na iPhone'a poza audytem; audyt przed grupą iD. Grupy w blokach
  według modelu: najpierw Opus · xhigh, potem Sonnet, na końcu Opus · max; synteza i wnioski po bloku max (xhigh), bo
  muszą widzieć wszystkie znaleziska. W trakcie audytu nic nie jest naprawiane. Jeden `/code-review` dla narzędzia
  i generatora danych, commit po każdej grupie, jeden PR na końcu. Limit tygodniowy nie ogranicza audytu. Maszyna
  wirtualna z Cowork – tak (AU-3). Tylko dane syntetyczne – bez kopii prawdziwego folderu. Bloki A i B jednym ciągiem.
- **D98** (04.11.2026) Wersja na iPhone'a wstrzymana bez terminu: grupy iD i iE (dawne 1.16.0, 1.17.0) oraz usprawnienia
  tylko dla telefonu (AP-39 widżet, AP-40 Face ID) czekają na osobną decyzję; wydane 1.13.0–1.15.0 zostają bez zmian.
  Po audycie najpierw komputer: grupy naprawcze N1–N5 (1.15.5–1.15.9), potem rozwojowe.
- **D99** (04.11.2026) Wnioski audytu 1.15.4 (`docs/audyt/wnioski.md`) przyjęte: wszystkie usprawnienia AP-1…AP-48
  (poza AP-39 i AP-40 – D98) według rekomendacji z sekcji 4, w tym AP-17 jako propozycja „Dopełnij kadłub z osłon”
  jednym kliknięciem i tolerancja 1 % firewalla; AP-41 i AP-44 też wchodzą (na końcu, rozwojowo; prognoza wieloletnia bez
  IKE / IKZE / PPK – F32 odrzucone, D88). Pytania z sekcji 7: (1) S4 – jawna „zaliczka na przyszłość” **może omijać dług
  osoby** (zostaje zachowanie 1.15.3); „reszta jako zaliczka” nadal najpierw spłaca, a reszta idzie do depozytu
  (AF-8 – błąd etykiety i działania); (2) T163 – dostawa liczona od razu według puli wpisu ICTTJ; (3) RA.4 – niezapłacona
  opłata zostaje „po terminie” także w kolejnych miesiącach, aż do zapłaty; (4) S6 – energia dziś nie większa niż energia
  pozostała w miesiącu, zwrot dawnego zakupu rozłożony na kolejne dni; (5) po przerwie pytanie przed zamrożeniem dni bez
  importu; (6) tolerancja 1 % i propozycja dopełnienia kadłuba; (7) rozkazy tylko w Ustawieniach (D84 C9, w Dowództwie
  odczyt), godzina odprawy jako opcja, domyślnie przy pierwszym otwarciu; (9) wszystkie rekomendacje z tabeli sekcji 5
  (S1, S2, S3, S5, S7–S10, C14, C16, C20, C21, R-3, R-7 / R-8, R-9, R-16, R-17, R-19, T47, Z6, Z12, D91 b, T286, T291,
  OP.33, OP.40, T156 i pozostałe wiersze tabeli); (10) nieaktualne (D98); (12) kalibracja progów gry po N3, po 1–2
  miesiącach na poprawionej wersji, za osobną zgodą. Otwarte: (8) model gotówki – przed N5 (AP-33); (11) karty kredytowe
  – przed AP-41.
- **D100** (04.11.2026) (1) Gotówka prowadzona na koncie „Gotówka” (pytanie 8 z D99): wypłata z bankomatu to przelew
  mBank → Gotówka, zakupy gotówką – wydatki z konta Gotówka (AP-33). (2) Nowa funkcja (grupa N2): **każda wpłata – także od
  innej osoby niż pożyczkobiorca (domownik albo ktoś spoza listy) – może spłacać pożyczkę udzieloną**: przy wpływie (szybki
  wpis, Operacje, import – wiersz i grupa, reguła importu) wybór „spłata pożyczki …” z listy otwartych pożyczek, także
  część wpłaty (reszta – jak dziś: spłata domownika, depozyt albo przychód); pożyczka maleje o spłatę, nadwyżka ponad dług
  to przychód (T70); w wierszu pożyczki widać, kto zapłacił. Szczegóły techniczne – T-decyzja w N2.
- **D101** (04.11.2026) Ciąg prac po audycie: (1) grupy N1 → N2 → N3 → N4 → N5 → R1 → R2 jednym ciągiem, bez pauz między
  grupami (komenda z 04.11); sesja główna koordynuje, pracę wykonują podagenci z modelem i thinking według D96; (2) kart
  kredytowych ani rat 0 % nie używam – AP-41 w R2 to tylko plan spłaty pożyczek, bez konta karty z cyklem wyciągu
  (pytanie 11 z D99 zamknięte); (3) wydanie po każdej grupie (1.15.5 … 1.15.9, 1.16.0, 1.17.0); (4) zasada wątpliwości:
  zachowanie widoczne dla użytkownika, którego nie rozstrzygają D99 i D100 – wariant rekomendowany, zapisany „do
  potwierdzenia” w `docs/postep.md`, ciąg idzie dalej; przerwa tylko przy wyborze trudnym do cofnięcia (np. zmiana formatu
  danych), przy CI czerwonym dwa razy w tej samej grupie albo krytycznym znalezisku w nowym kodzie bez naprawy; (5) procentu
  limitu tygodniowego nie podaję – bez szacunku zużycia.
- **D102** (06.11.2026) Nadwyżka przelewu za kilku domowników: (1) zawsze najpierw pełna spłata długów wszystkich osób
  w przelewie (nadawcy oraz domowników z „w tym za”), a podziałowi podlega dopiero wolna górka ponad sumę ich długów
  i spłat pożyczek; (2) domyślnie nadwyżka należy do nadawcy według jego ustawienia (`przychód` / `zaliczka` / `pytaj` –
  przy „pytaj” pyta za każdym razem), z przyciskami szybkiego podziału „po równo” (grosze reszty dla nadawcy – T3) oraz
  „proporcjonalnie do długów”; (3) nadwyżka innego domownika w „w tym za” ma jawny cel (`przychód` lub `zaliczka`), a dla
  osoby z ustawieniem „pytaj” wymaga odpowiedzi (w szybkim wpisie blokuje zapis z komunikatem, w imporcie trzyma temat
  jako „do zrobienia”, a odpowiedź zapisuje wybór w `fi.json`); (4) „spłata pożyczki” z nadwyżki dotyczy wyłącznie
  otwartych pożyczek udzielonych z Radaru (D100), bez długów między domownikami; (5) reguły importu pamiętają listę osób
  w „w tym za” (`alsoFor`) i podział nadwyżki (`surplusSplit`: `'even' | 'debts'`) bez stałych kwot PLN dla domowników
  („najpierw dług” zawsze); (6) poprawione wszystkie trzy miejsca: edytor operacji, szybki wpis i import CSV. Wydanie 1.19.0.
- **D103** (08.11.2026) Oszczędzanie tokenów bez spadku jakości (audyt zużycia tokenów, zmienia D96 część (1)):
  (1) **przeglądy** – poziom `/code-review` według ryzyka: xhigh – silnik pieniędzy (warstwy, dokowanie, rozliczenia
  z domownikami, zwroty, plan miesiąca), folder danych, migracje, synchronizacja, telefon (sync), granica ICTTJ; high –
  reszta kodu; medium – same dokumenty i konfiguracja. Najwyżej dwie rundy na PR: pierwsza na całym diffie, druga tylko
  na diffie poprawek z pierwszej; trzecia tylko, gdy druga znalazła critical albo high – znowu tylko na nowych poprawkach.
  Poprawiane: critical i high zawsze (z testem); medium – gdy da się napisać test, który bez poprawki pada (w dokumentach:
  oczywisty błąd); reszta (low, nit, medium bez testu) → „Uwagi na później” we wpisie w postępie. Z przeglądu nie wchodzi
  zmiana zachowania widocznego dla użytkownika bez pytania. Fable 5.1 tylko jako druga opinia przy znalezisku critical;
  (2) **thinking** – domyślnie high; xhigh dla logiki (migracje, synchronizacja, folder danych, telefon, reszta logiki);
  **max tylko** w krokach, które zmieniają silnik pieniędzy albo granicę ICTTJ (implementacja i jej przegląd), nigdy dla
  całej grupy; zamknięcie (CHANGELOG, postęp, PR, CI) – Sonnet 5.5 według tabeli skilla `etap`, na granicy kroku z `/clear`;
  (3) **kontekst** – `/clear` po każdym scalonym PR (Claude mówi wprost, że można); `docs/postep.md` ≤ 20 KB (stan, kolejka,
  wpis bieżącej grupy; wpisy po wydaniu do archiwum); `CHANGELOG.md` przy dopisywaniu wersji – Read z `limit` (początek
  pliku), nigdy całość; zamknięte przeglądy i raporty → `docs/archiwum/`.

- **D104** (15.11.2026) Wykonawcy, grupy i jedno CI według wzorca `Clatir/RegulatedDay` (D317, D349, D351, D354, D413;
  jak ICTTJ 15.11.2026). Uzupełnia D67 i D96, zmienia D103 cz. 2 w części „zamknięcie – Sonnet 5.5”:
  (1) **sesja główna Opus 5.5 · high prowadzi** – kontrakt kroku w `docs/postep.md`, przegląd diffu wykonawcy, pełne
  testy, `/code-review`, git, dokumenty, CHANGELOG, PR, CI, scalanie (D71) i wydanie; (2) **test i kod pisze wykonawca**
  z `.claude/agents/` według ryzyka (kolumna „Wykonawca · przegląd” w tabeli prac): `wykonawca-opus` xhigh – silnik
  pieniędzy, migracje, synchronizacja, folder danych, telefon, granica ICTTJ, zmiany zbiorcze pól pieniędzy;
  `wykonawca-sonnet` high – ekrany na gotowej logice, interakcje; `wykonawca-haiku` – tylko teksty; najpierw test, który
  pada, potem kod; wykonawca nie commituje i nie zmienia CHANGELOG, postępu, decyzji ani CLAUDE.md; poprawki po
  przeglądzie – ten sam wykonawca; kroki niezależne równolegle we własnych drzewach; (3) **kroki „max” z D103** pisze
  `wykonawca-opus` z effort max podanym tylko w wywołaniu tego kroku, przegląd max w sesji głównej; (4) **grupa = ciąg**
  (D67): pytania o zachowanie widoczne dla użytkownika z góry, kroki bez pauzy, pauza na końcu albo przy nowym pytaniu;
  (5) **jedno CI na grupę** – CI rusza tylko na PR i na `main` (T531), jeden PR po wersji i CHANGELOG grupy.
- **D105** (15.11.2026) Zmiany grupowe na liście Operacji (grupa 1.20.0, wzór ICTTJ 1.26.0, dostosowany; uzupełnia D76
  i F11): (1) **zaznaczanie** na istniejącym zaznaczeniu (pole w wierszu zostaje): zwykły klik – tylko kursor
  i edytor, zaznaczenie zostaje; Ctrl+klik przełącza wiersz; Shift+klik dokłada zakres od kotwicy w bieżącym
  sortowaniu i filtrze; Shift+strzałki rozszerzają zakres; Ctrl+A zaznacza widoczne; Esc czyści zaznaczenie; zmiana
  filtra czyści je jak dotąd, szkice odpadają; (2) **menu pod prawym przyciskiem** na wierszu, obok pasków zaznaczonych
  (paski zostają, menu woła te same działania): kategoria, finansujący, konto, rodzaj, data (dzień z kalendarza albo
  przesunięcie o N dni), usuń – jak dotąd z podglądem skutku tam, gdzie pasek go ma; nowe: tagi (przełącznik – gdy mają
  go wszystkie, zdejmij wszędzie, inaczej dołóż; pole na nowy tag, „Wyczyść tagi”), plan / impuls, wyjaśniona korekta
  (tylko korekty), ładownia albo cel (wykluczają się) i pożyczka (tylko operacje rodzaju „pożyczka”) – z podglądem
  skutku; operacje z podziałem paragonu pominięte przy ładowni, celu i pożyczce i policzone w komunikacie (wspólny zakup
  przyjmuje zmianę), tagi, plan / impuls i „wyjaśniona” działają na całej operacji; (3) każda zmiana z „Cofnij”.
- **D106** (21.11.2026) Grupa 1.21.0 „Ergonomia” – usprawnienia z przeglądu `docs/przeglad-ux.md` (identyfikatory UX-…),
  jednym ciągiem, **jedno wydanie na końcu** (wyjątek od „wydanie na grupę” z D104 – cztery dawne grupy P, S, C, U i trzy
  rzeczy „na później” na jednej gałęzi, jeden PR, jedno CI). Odpowiedzi użytkownika: (1) **słownik pojęć bez zmian** –
  nazwy (odkładka / zbiornik, kontener, asteroida, boja, wpis / operacja, „Raport wachty dnia”, „Okręt”, słowa
  rozstrzygania konfliktów) zostają; poprawki tekstów tylko tam, gdzie brakuje nagłówka, legendy albo podpisu;
  (2) „Premium / Discount” przy kopertach tylko przy przekroczeniu tempa („+120 zł ponad tempo”, termin ICT w dymku);
  (3) „Ustaw regułę dla tytułu”: zmiana historii domyślnie odznaczona, po zaznaczeniu zawsze wspólny podgląd zmian
  zbiorczych z pytaniem przy potwierdzonych saldach i „Cofnij” cofającym tylko niezmienione; (4) puste panele Mostka
  (domownicy bez sald i bez osób, Dokowanie bez ICTTJ, wiersz tradingu przy zerach, „Odsłuch: brak głosu”) chowają się
  same i wracają z danymi; (5) Meldunki = jedna lista „do zrobienia” – także zaległe opłaty zgrupowane po kontenerze;
  Odprawa pokazuje je zgrupowane, z licznikiem meldunków; (6) Wywiad w zakładkach: Struktura / Wydatki / Prognozy /
  Dziennik, z pamięcią ostatniej; (7) Ustawienia w grupach „Budżet (wspólne)” / „Ten komputer” / „Dane i system”, tryb
  „Scalaj / Zawsze pytaj” do „Folder i kopie” z linkiem z Synchronizacji, skrót szybkiego wpisu do „Zasobnik i start”,
  cisza nocna pokazana w Powiadomieniach, grupy powiadomień z „włącz / wyłącz wszystkie”, pamięć ostatniej zakładki;
  (8) edytor operacji schowany, gdy nic nie wybrano (lista na całą szerokość); (9) edytor: „kupione dla: X (odda)”
  i „prezent dla: X” zamiast „finansuje: X” / „prezent od: X”, jeden przycisk „Podziel…” (na kategorie albo na osoby);
  (10) menu boczne: dolne pozycje (Meldunki, Synchronizacja, Ustawienia) ze skrótem tylko w dymku; (11) do ciągu
  dochodzą: zbiorcze dodawanie propozycji Ładowni, „szybki start” kreatora (sam otwiera się w pustym folderze, tryb
  trzech pól: salda, pensja, koperty codzienne) i ekran rozliczeń z domownikami.
- **D107** (30.11.2026) Oszczędzanie tokenów 2 – **jakość ma pierwszeństwo**: oszczędza się tylko na czytaniu kontekstu,
  nigdy na jakości. Bez zmian: testy, CI (`ci.yml`), przeglądy (rundy, poziomy, progi poprawiania – D103), modele
  i kod aplikacji. (1) Rejestr T w plikach zakresów jak w RegulatedDay (`docs/decyzje-techniczne-T<od>-T<do>.md`, każdy
  ≤ 200 KB), bieżący `docs/decyzje-techniczne.md` dla nowych T ze spisem zakresów; limity i to, że każdy numer T jest
  w dokładnie jednym pliku – `scripts/check-context.mjs`; odwołania – Grep po `docs/decyzje-techniczne*.md` (T562).
  (2) Hook PreToolUse: Read bez `limit` pliku `docs/**/*.md` albo `CHANGELOG.md` większego niż 100 KB jest odrzucany
  z podpowiedzią (Grep albo `limit`); fail-open, działa na Windows, z testem (T563). (3) Skill `etap` raz na sesję;
  w instrukcjach `npm ci --no-audit --no-fund --loglevel=error` (T564). (4) Pomiar jakości: wpis etapu zapisuje uwagi
  `/code-review` według rundy i wagi, tabela `docs/pomiar-przegladow.md` z wierszami wstecz od PR #50 (T565).
- **D108** (05.12.2026) Praca autonomiczna: „Pracuj w pełni autonomicznie, powołuj tyle podwykonawców, ile chcesz. Nie
  pytaj mnie o nic. Pracuj zgodnie z rekomendacjami.” Co ok. 5 h jeden raport (artefakt, kolejne wersje): podjęte decyzje
  tekstem, zmiany UI graficznie (zrzuty). Zastosować doświadczenia, zasady pracy, poprawki i optymalizację czasu CI
  z `Clatir/RegulatedDay`. Znosi D98 (iD i iE wznowione) i D67 na czas tej pracy (grupy idą jedna po drugiej bez
  komendy; zachowanie widoczne – według rekomendacji, zapisane w raporcie).
- **D109** (05.12.2026, według rekomendacji – D108) Pytania przed iD / iE: IP15 – folder danych ICTTJ jest na OneDrive
  (założenie, do potwierdzenia w raporcie; potwierdzone 17.12.2026 – D122): telefon wykrywa go sam (`journal.json`) i tylko czyta `payouts/**`
  i `forecasts/*.json`; bez folderu dokowanie zostaje na komputerze. IP21 – bez kreatora startu na telefonie (start
  budżetu na komputerze). IP24 – zapisy w tle z telefonu tak (z tą samą kontrolą konfliktu co komputer).
- **D110** (05.12.2026) Lekcje z przeglądu telefonu RegulatedDay (RD przeniósł `src/mobile` z FI): przed nowymi ekranami
  grupa odporności telefonu 1.22.0 (IndexedDB, kopie konfliktu, id OneDrive, limity czasu, wylogowanie z niewysłanymi
  zmianami, klawiatura, rozmiar tekstu, token w pęku kluczy). Przed wydaniem iE – przegląd całości telefonu wzorem RD.
- **D111** (05.12.2026) Czas CI wzorem RD: Linux, Windows i iPhone ruszają razem, E2E w częściach, werdykt jednym jobem,
  drzewo sprawdzone w PR nie jest testowane drugi raz na `main` (T566–T569).
- **D112** (06.12.2026, według rekomendacji – D108; do potwierdzenia w raporcie) Pytania z przeglądu całości po 1.24.0
  (`docs/przeglad-1.24.0.md`, Q1–Q12): Q1 – rekord usunięty na komputerze i zmieniony na telefonie nie wraca po cichu,
  powstaje kopia konfliktu widoczna w Synchronizacji (jak RD D885); Q2 – zbiorcza zmiana rodzaju zachowuje znak wpływu
  z banku (T549), wiersz, którego rodzaj na to nie pozwala, jest pomijany z licznikiem; Q3 – zmiana rodzaju zadokowanej
  operacji w edytorze – odmowa „najpierw oddokuj” (jak T265); Q4 – roczna boja wydatku pomijana w prognozie tylko, gdy
  w ostatnich 12 miesiącach jest jej zapłata, boje wpływów nigdy; Q5 – ten sam wiersz CSV na dwóch kontach: bez
  przenoszenia, druga operacja + „do sprawdzenia” w panelu duplikatów; Q6 – gdy > 50 % wierszy pliku ma parę (data,
  kwota, konto) wśród istniejących, import zatrzymuje się z pytaniem; Q7 – „» kopiuj na resztę roku” na telefonie jako
  widoczny przycisk obok pola; Q8 – pasek zmian zbiorczych na telefonie w jednej linii (licznik + „Zmień…”), szczegóły
  w arkuszu; Q9 – skróty klawiatury ukryte na telefonie, „Zapisz i następny” w stopce arkusza; Q10 – komunikat „kopia
  zniknęła” z „Pobierz ponownie”; Q11 – „Przyjęte koszty” = 0 zł to brak; Q12 – jedna liczba meldunków z jednego źródła,
  kontrast tekstu z instrukcją ≥ 4,5 : 1, tabele Wywiadu przewinięte do najnowszego miesiąca, nagłówki zwijane przy
  przewijaniu. Q13 (decyzje T z 05–06.12) i Q14 (folder ICTTJ na OneDrive) – do użytkownika.
- **D113** (11.12.2026, wybór użytkownika po siedmiu rundach mock-upów) **Bez metafor gry** – „te wszystkie metafory gier
  można wyłączyć”. Zastępuje D33 (kosmos w nazwach), D34 (metafora + prawdziwa nazwa) oraz D35, D36, D38, D39 (gra:
  stopnie, klasy okrętu, degradacje, misje, osiągnięcia, dźwięki, animacje); opis „kapitana okrętu” znika ze
  specyfikacji i CLAUDE.md. Interfejs mówi zwykłymi nazwami (lista: `docs/specyfikacja.md`, „Nazwy”), menu: Pulpit,
  Operacje, Plan miesiąca, Stałe koszty, Cele, Nadchodzące, Analizy, Raporty, Import, Ustawienia. Ekran Dowództwo,
  ekrany awansu i „naruszenia” znikają; ostrzeżenia, które pomagają w budżecie (przekroczona koperta, bufor poniżej
  minimum, dopłata do XTB przy niepełnym buforze lub funduszu, zakup w nocy), zostają jako zwykłe powiadomienia,
  a rozkazy jako „Limity i ostrzeżenia” w Ustawieniach. Silnik, dane, rekordy gry w folderze danych i nazwy w kodzie bez
  zmian (T715). Terminy ICT w Analizach zostają (Daily Bias, Order Block, Silver Bullet…).
- **D114** (11.12.2026) Jasny i ciemny tryb: domyślnie według systemu; w Ustawieniach „Systemowy / Jasny / Ciemny”,
  pamiętany na komputerze. iPhone według systemu. (Grupa 2, 1.26.0.)
- **D115** (11.12.2026) Liczby w Interze z cyframi tabelarycznymi; JetBrains Mono usunięty. (Grupa 2.)
- **D116** (11.12.2026) Własny wygląd FI – styl 6a „Koperty, dopracowane” (`/redesign/6a/` w plikach projektu): zielony
  akcent, Inter 400 / 600, menu boczne, bez cieni i gradientów. Zastępuje „Wygląd jak w ICT Trade Journal” (D33 cz. 1);
  ICTTJ bez zmian, granica danych i przenoszenie modułów z ICTTJ też. (Grupa 2.)
- **D117** (11.12.2026, użytkownik w wątku redesignu: „język ICT też ma zniknąć”) Bez języka ICT w interfejsie – zmienia
  D113 (terminy ICT w Analizach miały zostać) i D33 cz. 2 (ICT jako warstwa analiz). `ICT_GLOSSARY`, dział „Terminy
  ICT” w F1 i terminy w ekranach znikają; F1 ma jeden słownik zwykłych pojęć. Odpowiedniki: Daily Bias → Ocena dnia
  (dobry / spokojny / trudny), Killzones → Kiedy wydajesz najwięcej, BOS / CHoCH → Nowy szczyt / Zmiana kierunku, FVG →
  Plan a wykonanie, Order Block → Stałe koszty, Premium / Discount → Tempo wydatków (szybciej / wolniej niż mija
  miesiąc), DOL → Następny cel do zasilenia, Judas Swing → Zakup impulsowy, Turtle Soup → Zwrot towaru, Silver Bullet
  i Liquidity sweep – usunięte; pule ICTTJ „Zwrot do masy” → Dopłata do konta maklerskiego, „Nadwyżki w masie” →
  Nadwyżka z konta maklerskiego; „Dziennik kapitański” → Plan czy impuls; podział łupów → podział nadwyżki. Połączenie
  z ICTTJ (odczyt folderu, pule, podział wypłat) bez zmian.
- **D118** (11.12.2026, użytkownik: „uzupełnienie transakcji na podstawie screenshotu z serwisu transakcyjnego”, zrzuty
  XTB i mBanku; rozstrzygnięcia według rekomendacji – tryb autonomiczny z 05.12) Import ze zrzutu ekranu (1.26.0):
  (1) rozpoznawanie tekstu lokalnie (Tesseract w WebAssembly, słownik polski w aplikacji) – obraz nie opuszcza
  urządzenia, bez klucza API i kosztów, działa offline na komputerze i iPhonie; (2) najpierw „Sprawdź odczytane
  operacje” – lista do poprawienia (data, nazwa, kwota, „bierz”), potem zwykły podgląd importu (rozpoznanie, duplikaty,
  „Cofnij import”); (3) kwota przekreślona (XTB: płatność anulowana albo zwolniona blokada) – na liście z opisem
  „Anulowana – kwota przekreślona”, domyślnie niebrana; (4) data bez roku („20 listopada”) – najbliższy rok, w którym
  dzień nie wypada po dzisiejszym; godziny pomijane (jak w imporcie CSV); (5) konto wybierane na liście, domyślnie
  według rozpoznanego serwisu (XTB → konto z „XTB” w nazwie); (6) ponowny zrzut tych samych operacji i późniejszy plik
  CSV z banku nie dublują operacji ze zrzutu (te same zasady co między formatami mBanku); (7) iPhone: „Więcej” → „Dodaj
  ze zrzutu ekranu” – zdjęcie z Galerii, ta sama lista, zapis jak import (bez kopii zapasowej przed importem – kopie
  robi komputer), nierozpoznane trafiają do Powiadomień do opisania.
- **D119** (11.12.2026, użytkownik w wątku wykresów: wybór wariantu A) Wszystkie wykresy w stylu 6a „Jedna zieleń”:
  seria główna w akcencie, porównanie w szarości, napisy w px, bez lightweight-charts. Krzywa majątku – pole spadku od
  szczytu, kropki nowych szczytów i podpis największego spadku zamiast listy zdarzeń; prognoza wieloletnia miesięcznie ze
  znacznikami zakupów celów; mapa „Kiedy wydajesz” na telefonie w porach dnia. Bez przełącznika „bez zakupów celów”. (1.26.0.)
- **D120** (13.12.2026, użytkownik: cztery usprawnienia pracy, wspólne dla wszystkich projektów) (1) Konfiguracja
  `~/.claude` (agenci, hooki, ustawienia, reguły) w prywatnym repozytorium GitHub; (2) bramka Stop – zmieniony kod musi
  przejść typecheck, lint i testy powiązane, zanim sesja się zakończy; (3) deny w ustawieniach: force-push oraz zapis
  w folderach danych OneDrive (FI, ICTTJ); (4) `docs/gotowe.json` – lista „gotowe, gdy” etapu, w której zmieniamy tylko
  `passes`. Wykonawcy są globalni (`~/.claude/agents/`), a specyfika FI w `.claude/wykonawca.md`; `## Teraz` na górze
  `docs/postep.md` pokazuje stan na starcie sesji.
- **D121** (17.12.2026, użytkownik: „Wdróż wg rekomendacji” po dochodzeniu w RD, FI i ICTTJ) Profil decyzyjny na stałe,
  wspólny dla trzech projektów (skill `profil-decyzji`, część FI w `.claude/profil-projektu.md`). Sprawę widoczną, która
  przechodzi test profilu (poza strefami „zawsze pytaj”, z reguły R… z ≥ 2 precedensami, cofnięcie jedną zmianą,
  forma – nie znaczenie, reguły nie ciągną w dwie strony), Claude rozstrzyga sam także przy obecności użytkownika,
  z dopiskiem „wg profilu R… – do przejrzenia” i pozycją w `docs/postep.md` „Do przejrzenia”; po grupie lista do
  przejrzenia, bez odpowiedzi do startu następnej grupy → „zostaw” (poza pozycjami wymagającymi jawnej odpowiedzi:
  pieniądze przesuwane bez udziału użytkownika, uwagi przeglądu, fakty o kontach – np. Q13, D109 IP15). Pytania tylko
  o resztę, jedną klikalną serią; brak odpowiedzi = rekomendacja. Uczenie: dziennik korekt; dwie zmiany w 10 decyzjach
  obszaru → obszar wraca do pytań; próba – trzy grupy, potem podsumowanie liczników. Zastępuje część D108 o pytaniach
  („według rekomendacji” – teraz na stałe, według profilu) i zdanie CLAUDE.md „zachowanie widoczne – zapytaj
  z propozycją”. Nie zmienia D67 (bez komendy nie zaczynam etapu ani grupy), D103 (rundy przeglądu) ani zasad wydań.
- **D122** (17.12.2026, użytkownik – jawna odpowiedź według D121, wszystko zgodnie z rekomendacją) Q13 i D109 IP15
  potwierdzone. Q13: decyzje T z 05–06.12 zmieniające zachowanie telefonu zostają – T570, T576, T577, T578, T579, T580,
  T581 / T598, T582, T583, T585, T589 / T617, T590, T591, T593, T595, T601, T602, T603 (dokowanie z ostatniej dobrej
  migawki, gdy folder ICTTJ zniknął), T607, T609, T619; T606 nieaktualna (gra usunięta w 1.25.0 – T729). IP15: folder
  danych ICTTJ leży na OneDrive, na tym samym koncie co folder FI (`Trading/Journal` – drugi poziom od głównego folderu,
  w zasięgu wyszukiwania telefonu); założenie D109 jest faktem. Sprawdzenie na iPhonie z prawdziwym OneDrive (Z-2, Q14)
  zostaje.
- **D123** (21.12.2026, wg profilu R1 – wyjątek „ochrona danych” (FI D112 Q3, RD D72) i R4 (FI `copyDiscardable`
  w `discardCopy`, ICTTJ bb2befa) – przejrzane 22.12.2026: zostaw) Przy kopii konfliktu zapisanej nowszą wersją aplikacji „Zachowaj tę
  wersję” przy oryginale jest nieaktywny z podpowiedzią „Kopię zapisała nowsza wersja aplikacji – zaktualizuj aplikację,
  żeby o niej zdecydować.”; tę samą podpowiedź ma nieaktywny przycisk samej kopii, gdy ta wersja jej nie odczyta.
  Zbiorcze „Zaakceptuj nowsze” na takim konflikcie kończy się tym zdaniem.
- **D124** (21.12.2026, wg profilu R5 (FI D117, RD D561) i FI-1 – przejrzane 22.12.2026: zostaw) Teksty źródła AltStore bez metafor gry:
  podtytuł „Osobisty budżet – na telefonie”, opis „Osobisty budżet: Pulpit, szybki wpis, Operacje, Plan miesiąca, Cele,
  Nadchodzące i Powiadomienia. Czyta i zapisuje ten sam folder danych na OneDrive co aplikacja na Windows.” Tak samo
  opis pakietu (`package.json`): „Osobisty budżet – Financial Intel” (22.12.2026).
- **D125** (21.12.2026, wg profilu R8 (RD D946, ICTTJ KC28 / 41900ac) i R9 (RD D243, FI D77) – przejrzane 22.12.2026: zostaw) Pliki
  chwilowo nieczytelne (OneDrive jeszcze pobiera) nie są „Plikami z błędami”: osobny łagodny baner „Pliki czekają na
  pobranie z OneDrive: N.” z przyciskiem „Pokaż” do Synchronizacji; licznik „Synchronizacja” i Powiadomienia liczą tylko
  prawdziwe błędy.
- **D126** (21.12.2026, wg profilu R10 (RD D695, FI D84 C7) – przejrzane 22.12.2026: zostaw) Komunikaty podają prawdziwą przyczynę: błąd
  kopii / eksportu ZIP z nazwą nieczytelnego pliku („…(OneDrive jeszcze go nie pobrał?) – plik ZIP nie powstał. Spróbuj
  ponownie za chwilę.”); powiadomienie o niepowstających kopiach i Ustawienia → Kopie mówią wtedy o pliku, nie o folderze
  kopii; błędy OneDrive na telefonie po polsku według statusu (507, 403, 423…), angielski tekst Microsoft Graph tylko
  w konsoli.
- **D127** (22.12.2026, wg profilu R4 (FI D84 C7, D102 (6)) i R10 (FI D84 C7, RD D695) – przejrzane 22.12.2026: zostaw) Para „prawie tej
  kwoty” sprzed startu (T893) ma na zwiniętej liście „Pominięte i sprzed startu” (Podział wpływu, komputer i telefon)
  ten sam znacznik „inna kwota” co wiersz do podziału, a w podpowiedzi kwotę i dzień operacji banku. Bez działania
  „to nie ta para” (pytanie P3).
- **D128** (22.12.2026, wg profilu R10 (FI D84 C7, RD D695) i R20 (FI D106 (4)–(8), RD D898) – przejrzane 22.12.2026: zostaw) PDF
  podsumowania miesiąca: w wykresie „Skąd i dokąd” nazwa węzła nad kwotą, łamana na tyle wierszy, ile trzeba (wcześniej
  „nazwa · kwota” w jednym wierszu ucięte „…”); wykres rośnie w dół, szerokość strony bez zmian. Ekran bez zmian.
- **D129** (22.12.2026, wg profilu R4 (FI D84 C7, RD D1042) i R20 (FI D106 (4)–(8), RD D524) – przejrzane 22.12.2026: zostaw) Znacznik
  nigdy nie łamie linii (Operacje: „domownik · do oddania”): przy braku miejsca „…”, pełny tekst w podpowiedzi. Dwa
  znaczniki-zdania w panelu duplikatów łamią się jak dotąd. Szerokość kolumny „Oznaczenia” bez zmian (pytanie).
- **D130** (22.12.2026, wg profilu R25 (FI D112 Q7–Q9, RD D898) i R4 (wzór `DeliveryRow` 1.24.0, T689) – przejrzane 22.12.2026: zostaw)
  iPhone: linia podziału (edytor operacji, szybki wpis) w dwóch wierszach – kwota i kategoria, pod nimi kto płaci, tagi
  i „×”; kwota i kategoria nigdy nie ucięte. Komputer bez zmian.
- **D131** (22.12.2026, wg profilu R5 (FI D117, RD D561) i R15 (FI D113, RD D664) – przejrzane 22.12.2026: zostaw) Słownik F1: hasło
  „Spadek od szczytu” – „O ile majątek na kontach jest poniżej swojego najwyższego dotąd poziomu; w Analizach także
  największy taki spadek na krzywej majątku.”; dymek „Analizy →” na Pulpicie mówi „spadek od szczytu”.
- **D132** (22.12.2026, wg profilu R4 (FI D84 C7, D102 (6)) i R25 (FI D112 Q7–Q9, RD D898) – przejrzane 22.12.2026: zostaw) iPhone:
  gdy folder się nie otwiera (nieczytelny, uszkodzony albo nowszy fi.json), komunikat jak na komputerze, przycisk
  synchronizacji u góry otwiera ekran „Telefon”, a telefon sam wczytuje folder ponownie po udanej synchronizacji (T918).
- **D133** (22.12.2026, wg profilu R10 (FI D84 C7, RD D695) i R17 (T398, T282) – przejrzane 22.12.2026: zostaw) Radar: rata albo spłata
  pożyczki wpisana już jako operacja z datą w oknie nie ma osobnego wiersza (częściowo pokryta – wiersz z resztą), jak
  termin opłaty zapłacony z góry (T921).
- **D134** (22.12.2026, wg profilu R10 (FI D84 C7, RD D688) i R4 (D72, T388) – przejrzane 22.12.2026: zostaw) Pożyczka liczy się od dnia
  wpisu albo od pierwszych pieniędzy – co wcześniej; pożyczka z datą w przyszłości bez pieniędzy nie obniża zasięgu ani
  majątku do swojego dnia, w każdym miejscu tak samo (T923).
- **D135** (22.12.2026, wg profilu R10 (T893, B8) i R15 (FI D113, RD D664) – przejrzane 22.12.2026: zostaw) Podział wpływu: wpis sprzed
  salda otwarcia konta ma dopisek „w saldzie otwarcia konta” (w „Pominięte i sprzed startu”, także wpis bez pary sprzed
  salda Portfela XTB); stan „czeka na import” mówi „przed startem budżetu albo saldem otwarcia konta”; okno podziału
  takiego wpisu pokazuje tylko komunikat, bez „Podziel” (T931).
- **D136** (22.12.2026, wg profilu R4 (N43, toast „wypływ w banku”) – przejrzane 22.12.2026: zostaw) Dopłata do XTB z wpisem usuniętym w
  ICTTJ: wiersz „Wypływ do XTB”, dymek „Wpis tej dopłaty usunięto w ICTTJ – podziel ponownie”, ta sama treść w odprawie
  i meldunkach (T930).
- **D137** (22.12.2026, wg profilu R1 wyjątek – ochrona danych (FI D112 Q3) i R13 (RD D885) – przejrzane 22.12.2026: zostaw) Odczyt
  ICTTJ: folder, w którym nie da się sprawdzić `journal.json`, jest odmawiany komunikatem „Nie udało się sprawdzić pliku …
  – to może być folder danych ICT Trade Journal…” (zapamiętany folder danych – jako chwilowo niedostępny, z ponowieniem);
  „wpis usunięty” najwcześniej 10 min po pierwszym zobaczeniu dokowania na urządzeniu; „to nie folder ICTTJ” po ok. 30–60 s
  zamiast przy pierwszym nieudanym odczycie (T932, T933, T935).

- **D138** (22.12.2026, odpowiedź użytkownika w kwestionariuszu) Domownicy – DOM-1: wskazanie salda na start albo
  zakupu przez jedną osobę dotyczy tylko jej; jawna zaliczka innej osoby z tej samej operacji zostaje zaliczką, a jej dług
  czeka z „Spłać / zostaw” (D99 S4).
- **D139** (22.12.2026, odpowiedź użytkownika) Domownicy – DOM-3: przesunięcie „Rozliczenia od” zachowuje dług i zaliczkę
  osoby osobno (oba pola salda na start), bez potrącenia.
- **D140** (22.12.2026, odpowiedź użytkownika) Import – IMR-1: scalenie duplikatu przenosi z kopii całą decyzję pieniędzy,
  także „prezent”, rodzaj wpływu domownika (przychód / zaliczka / spłata) i udział.
- **D141** (22.12.2026, odpowiedź użytkownika) Import – IMR-2: różny prezent, zaliczka albo rodzaj wpływu domownika
  w kopii to „inna decyzja w kopii” – grupa duplikatów niezaznaczona domyślnie, wybór należy do użytkownika.
- **D142** (22.12.2026, odpowiedź użytkownika) Przypomnienie wieczorne – N1 / POW-1: godzina 00:00–04:59 to wieczór
  poprzedniego dnia – przypomnienie przychodzi po północy i rozlicza dzień, który się skończył.
- **D143** (22.12.2026, odpowiedź użytkownika) Start budżetu – N2 / WAR-2 w działających budżetach: tylko gdy dotyczy,
  jednorazowa propozycja „Saldo Gotówki na start: 0 zł” z podglądem skutku i „Cofnij” (bez przeliczania samoczynnie).
- **D144** (22.12.2026, odpowiedź użytkownika) Domownicy – P1 „przypisuj od”: wpłata wskazująca zakup najpierw przypisuje
  czekające pieniądze osoby, sama dopłaca resztę (wariant B: 250 zł czekające, zakup 300 zł → ma oddać 50 zł, przychód 0).
- **D145** (22.12.2026, odpowiedź użytkownika) P2: plan spłaty pokazuje „—” („nigdy”), gdy saldo przekroczy 100 mld zł.
- **D146** (22.12.2026, odpowiedź użytkownika, wbrew rekomendacji „zostaw”) P3: „to nie ta para” działa także dla pary
  „prawie tej kwoty” sprzed startu budżetu – naprawić teraz.
- **D147** (22.12.2026, odpowiedź użytkownika) P4: komunikat „Raty celów: 0,00 zł” mówi, która warstwa i ile brakowało na
  początku miesiąca (np. „fundusz awaryjny: 40 403,94 zł z <cel> zł”).
- **D148** (22.12.2026, odpowiedź użytkownika) Synchronizacja: „Otwórz inny folder…”, gdy bieżący zniknął na dobre, a są
  niezapisane zmiany – „N niezapisanych zmian przepadnie – Otwórz mimo to / Anuluj” (jak ICTTJ 1.38.0); wiersz pliku
  nieczytelnego wyciszony jak baner D125; „Scal…” bez bazy przy samej zmianie kolejności – zdanie, że scalona wersja weźmie
  kolejność z kopii; Historia i karta przy samej zmianie kolejności – „kolejność zmieniona”.
- **D149** (22.12.2026, odpowiedź użytkownika) Z odbioru maszynowego: okno < ok. 1200 px – edytor Operacji jako panel
  wysuwany nad listą pełnej szerokości (kwota nigdy nieucięta), Sankey z krótkimi stałymi nazwami środkowych węzłów;
  kolumna „Oznaczenia” szersza kosztem Notatki i Tagów (pełny tekst w podpowiedzi); „Zakup w nocy” zostaje – poprawić
  zdanie specyfikacji; jeden próg ostrzeżenia o kopiach (≥ 3 dni) z wiekiem ostatniej znanej kopii; ostatni dzień miesiąca –
  „Od jutra dziennie” z przydziałem nowego miesiąca i dopiskiem „nowy miesiąc”; „Nadwyżka miesiąca” – jedna liczba jako węzeł
  przepływu „Bilans miesiąca”; wskazówka o polskim głosie – jedna linia w Ustawieniach → Powiadomienia i dźwięki; pola
  wyboru w kolorze akcentu 6a (jedna reguła `accent-color`); zbiorcze powiadomienie wypłat ICTTJ prowadzi dalej na Pulpit.
- **D150** (22.12.2026, odpowiedź użytkownika) D137 przyjęte jawnie (ochrona folderu ICTTJ i dobrej migawki, łaska 10 min,
  „nie folder ICTTJ” po 30–60 s); D123–D136 – „zostaw wszystkie”.
- **D151** (22.12.2026, wg profilu R10 (FI D84 C7, RD D695) i R11 (FI D84 C1) – przejrzane 23.12.2026: zostaw) Zakres D144: czekające pieniądze osoby płacą najpierw tylko wtedy, gdy wpłata albo zwrot
  towaru wskazuje zakup przyszły po zakupie kupionym (albo po saldzie na start) – tylko wtedy D144 zmienia kwoty. Wpłata
  wskazująca same kupione zakupy (także wybór z „Przypisz zwrot…”) i jawny przychód albo zaliczka (AP-4) płacą swoimi
  pieniędzmi do wysokości długu, jak dotąd; przypisane czekające pieniądze widać przy ich własnej operacji (T957).
- **D152** (22.12.2026, wg profilu R17 (wzorzec pól kreatora) i R4 (FI D102 (6), T354) – przejrzane 23.12.2026: zostaw) Ustawienia →
  Domownicy: saldo na start w dwóch polach „ma oddać” i „zaliczka”, oba zawsze aktywne, każde zmienia tylko swoją część
  (po D139 osoba może mieć oba naraz); komputer i telefon (T955).
- **D153** (22.12.2026, wg profilu R8 (RD D868, FI AP-28) i R2/FI-5 (D106 (3), AP-17) – przejrzane 23.12.2026: zostaw) Propozycja „Saldo
  Gotówki na start: 0 zł” (D143): linia z „×” nad panelami Pulpitu (komputer i telefon), „Pokaż skutek” (okno z podglądem
  pieniędzy startu, salda konta i warstw), „Ustaw 0 zł” i „Zostaw bez zmian” / „×” – oba z „Cofnij”; odpowiedź w folderze
  danych, wspólna dla urządzeń; tylko budżety uruchomione przed 22.12.2026 (T961–T963).
- **D154** (22.12.2026, wg profilu R4 (FI D84 C7, D102 (6); RD D1042) – przejrzane 23.12.2026: zostaw) „To nie ta para” (D146) także w oknie podziału przy parze „prawie tej kwoty” po starcie, nie tylko na liście
  „Pominięte i sprzed startu” (T959).
- **D155** (22.12.2026, wg profilu R10 (FI D84 C7, RD D695) i D126 – przejrzane 23.12.2026: zostaw) Komunikat rat celów w Planie miesiąca
  (D147) tylko z prawdziwą przyczyną – gdy raty pominęły niepełne warstwy; bez pensji, przy celu bez rat w miesiącu albo
  przy pełnych warstwach – bez komunikatu (dawny ogólny tekst był wtedy nieprawdziwy) (T960).
- **D156** (22.12.2026, wg profilu R13 (RD D885) i R17 (ICTTJ 1.38.0) – przejrzane 23.12.2026: zostaw) Pytanie przy zmianie folderu (D148):
  tytuł „Niezapisane zmiany”, „N … przepadnie – folder danych jest niedostępny.”, druga linia „„Anuluj” zostawia zmiany
  w pamięci aplikacji – zapiszą się same, gdy folder wróci.”, przycisk „Otwórz mimo to” w kolorze akcentu; N bez wpisów
  nowszej wersji; folder, który jest, ale nie przyjmuje zapisów – dalej odmowa (T972).
- **D157** (22.12.2026, wg profilu R10 (FI D84 C7) i R15 (FI D113) – przejrzane 23.12.2026: zostaw) Zdanie o kolejności w „Scal…” przy
  każdej innej kolejności wspólnych pozycji (także obok innych różnic); „kolejność zmieniona” tylko przy samej zmianie
  kolejności – z inną zmianą treści dalej „N pozycji” (T974, T975).
- **D158** (22.12.2026, wg profilu R8 (RD D946) i R4 (D142) – przejrzane 23.12.2026: zostaw) Późny wieczór (D142): teksty raportu bez
  zmian („dziś” = dzień, którego wieczór trwa); wydatek tego dnia wpisany 00:00–04:59 zamyka jego wieczór; „Dopisz” po
  północy otwiera szybki wpis na dzień wieczoru bez godziny (jak „wczoraj” w szybkim wpisie) (T971).
- **D159** (22.12.2026, wg profilu R13 (RD D885, FI D112 Q1) – przejrzane 23.12.2026: zostaw) Scalenie duplikatu: tagi obu kopii łączone
  (każdy raz), zamiast brać tagi kopii tylko przy braku własnych (T966).
- **D160** (22.12.2026, wg profilu R10, R16, R17, R19, R20 (FI D84 C7, D106 (4)–(8), D105; RD D527) – przejrzane 23.12.2026: zostaw) Odbiór
  maszynowy (D149): panel edytora < 1200 px zamyka „×” i Esc, bez przyciemnienia tła, szerokość jak dotąd z przeciąganiem
  krawędzi, obszar listy z edytorem ≥ 440 px; krótkie nazwy węzłów Sankeya „Miesiąc” / „Budżet” tylko gdy „nazwa · kwota”
  się nie mieści; w miesiącu w toku węzeł „Ponad koszty (do dziś)” bez zmian; wiek kopii w dniach kalendarzowych
  (Warszawa), w Ustawieniach „Ostatnia kopia: N dni temu – sprawdź folder kopii albo zrób kopię teraz.”; „nowy miesiąc”
  drobnym tekstem pod liczbą; wskazówka o głosie w panelu „Dźwięki” tylko przy braku polskiego głosu (tekst sprzed D106);
  `accent-color` obejmuje też suwaki i przyciski opcji (T976–T983).
- **D161** (23.12.2026, odpowiedź użytkownika) Propozycja „saldo na start: 0 zł” (D143) z podglądem i „Cofnij” dla każdego
  konta bez salda otwarcia z historią sprzed startu, nie tylko Gotówki.
- **D162** (23.12.2026, odpowiedź użytkownika) „Pomiń wpis” ICTTJ zatrzymuje też parę „prawie tej kwoty” – operacja nie jest
  już „bez wpisu w ICTTJ” z przypomnieniem.
- **D163** (23.12.2026, odpowiedź użytkownika) Zmiana folderu, gdy folder jest, ale nie przyjmuje zapisów – zostaje odmowa.
- **D164** (23.12.2026, odpowiedź użytkownika) D151 – zostaw (zakres D144 bez rozszerzenia); D154 – przyjęte („to nie ta
  para” także w oknie podziału); D152, D153, D155–D160 – „zostaw wszystkie”.
- **D165** (23.12.2026, użytkownik po audycie konfiguracji: „Tak, trzy rundy”) Limit rund `/code-review` jak w regule
  wspólnej (`~/.claude/CLAUDE.md`, statystyka RegulatedDay D551): najwyżej trzy rundy na PR – pierwsza na całym diffie,
  druga i trzecia tylko na diffie poprawek rundy poprzedniej; czwarta tylko, gdy trzecia znalazła critical albo high.
  Zmienia D103 część (1) w zakresie liczby rund; poziomy według ryzyka i reszta D103 bez zmian.
- **D166** (24.12.2026, prośba użytkownika) Interaktywny raport z odpowiedziami do wyboru zawsze ma „szybkie rozwiązanie”:
  użytkownik wybiera kierunek, zamiast rozstrzygać każde pytanie osobno. (1) Krótki wstęp: o co chodzi w raporcie i jakie
  główne pytanie kryje się za szczegółami. (2) Kilka wyraźnie różnych nurtów wyodrębnionych z możliwych odpowiedzi; przy
  każdym: co zyskuję, z czego rezygnuję, co się zmieni. (3) Wybór nurtu zaznacza pasujące odpowiedzi w całym raporcie; każdą
  można potem zmienić, a ręczne odpowiedzi nie znikają bez ostrzeżenia (domyślnie zostają, różnice widać na liście).
  (4) Przy ręcznym zaznaczaniu raport pokazuje, do którego nurtu użytkownik się zbliża. (5) Zanim wybierze nurt, zaznaczone są
  odpowiedzi, których się po nim spodziewamy (podstawa: rejestr D, `profil-decyzji`, wcześniejsze odpowiedzi; przy każdej
  krótki powód), a bez podstaw do zgadywania – puste. Odpowiedź przewidziana, z nurtu i ręczna wyglądają inaczej. Raport
  działa także na telefonie. Wdrożenie dopiero, gdy użytkownik zatwierdzi wybory. Forma zwykłych pytań (kwestionariusz w
  czacie, `profil-decyzji` rozdz. 5) bez zmian. Obowiązuje od raportu „Mniej kliknięć” (23.12.2026).
- **D167** (24.12.2026, użytkownik – raport „Mniej kliknięć”, „Gotowe” i „gotowe”) Zatwierdzony nurt „Najpierw Twoja zgoda”:
  aplikacja przygotowuje odpowiedź, w budżecie zapisuje ją dopiero po kliknięciu. Wszystko w jednym wydaniu (1.29.0).
  **Tak (29):**
  - **W1** Jedna lista „Do zrobienia” zamiast „Do zrobienia” i „Powiadomień”: ta sama na Pulpicie (8 na komputerze, 5 na
    iPhonie, „Pokaż wszystkie (N)”) i na pełnym ekranie (pozycja menu „Do zrobienia”); przyciski w wierszu zamykają sprawę
    na miejscu z „Cofnij”; zapowiedzi niżej, poza liczbą; sprawy starsze niż 30 dni też na Pulpicie (zmienia D106 pkt 5,
    D99 AP-16).
  - **W2** Krótki szybki wpis: kwota, pięć najczęstszych sklepów z 60 dni (sieć raz, także z importu) i sklep na wierzchu,
    kategoria, konto i data w wąskim wierszu, reszta pod „Więcej pól”; na iPhonie dotknięcie kafla po kwocie zapisuje;
    na komputerze trzy litery albo Alt+cyfra i Enter; „Za: Ola”, „Za: Tata” zamiast listy (zmienia D86).
  - **W3** (najpierw lista, potem zapis) Import otwiera krótką listę nieznanych sklepów z trzema kategoriami i „Inna…”
    oraz możliwe duplikaty („To samo”, „Zostaw obie”); zapis dopiero po „Importuj (N)”; tematy, marki i zaznaczanie –
    w „Szczegółach pliku” i przy pliku dużym, z innego rachunku albo wczytanym drugi raz; bez „Przyjmij pewne” (zmienia D75).
  - **W4** „Do uzupełnienia”: trzy kategorie i „Inna…” przy każdej operacji, „Cofnij” w wierszu, klawisze 1–3.
  - **W6** Od 1. do 7. dnia na górze Pulpitu karta „Nowy miesiąc”: nadwyżka, wpływ z XTB, pensja i koperty z propozycją
    i „Zmień”; „Zatwierdź miesiąc” zapisuje całość, „Cofnij” odwraca; wiersze nadwyżki i wpływu nie powtarzają się na liście.
  - **W8** Salda: „Zgadza się” (potwierdza pokazaną kwotę) i „Inna kwota” osobno przy każdym koncie, z „Cofnij”.
  - **P1** Po 23:00 godzina pusta, zapis bez pytania; pytanie i powód tylko przy wpisanej godzinie 23:00–5:00 (zmienia D40).
  - **P2** Każdy wydatek dnia zamyka wieczór; w dniu bez wpisu jedno przypomnienie; bez „Dziś bez wydatków” (zmienia D84, D86;
    D142 bez zmian).
  - **P3** „Plan czy impuls” tylko od progu 200 zł w nowym sklepie albo przy kwocie wyraźnie wyższej niż zwykle; nie przy
    zakupie z celu; bez notatki „Krótko: skąd ten zakup?”; oznaczenie w szczegółach zostaje (zmienia D41).
  - **P4** Rano zostaje kwota na dziś; o imporcie jedno przypomnienie po 7 dniach (do wyboru 3, 7, 14); w niedzielę o 18:00
    jedno powiadomienie z kwotą tygodnia i saldami (zmienia D26, D99 (7)).
  - **P5** Kosz usuwa od razu z „Cofnij”; po szybkim wpisie „Popraw” i „Cofnij”; pytanie zostaje przy wielu operacjach
    i przy potwierdzonym saldzie (zmienia D105 dla jednej operacji).
  - **P6** Dług domownika na liście po 30 dniach; kategoria w kopercie nie jest zgłaszana, przekroczona raz; duży zakup –
    jedno zgłoszenie, na liście 14 dni; każda korekta salda nadal prosi o wyjaśnienie (zmienia D86, D87).
  - **D1** (pozycja raportu) Konto i kategoria dobierają się do sklepu, ręczny wybór zostaje.
  - **D2** (pozycja raportu) Podział paragonu: kursor w drugiej części, pierwsza to „reszta”.
  - **D3** (pozycja raportu, tylko historia) Import używa ostatniej kategorii sklepu („jak ostatnio”); dwie różne ostatnie –
    do wyboru; wpis bez kategorii dostaje ją z pliku; kategoria mBanku zostaje podpowiedzią (D68 bez zmian).
  - **D5** (pozycja raportu) „Przenieś plik do Kosza” bez drugiego pytania.
  - **D6** (pozycja raportu) „Nowa operacja” i Ctrl+N otwierają szybki wpis wszędzie poza Operacjami; „Pełny formularz”
    przenosi wpis do Operacji.
  - **A1** (same przyciski) Nadwyżka: „Do bufora”, „Jak ostatnio”, „Inaczej…”; decyzja co miesiąc zostaje (D18).
  - **A2** (przycisk w wierszu) Wpływ z XTB: kwoty podziału i „Podziel” w wierszu, okno po „Inaczej…” (D72 bez automatu).
  - **A4** Stała opłata: nazwa, kwota, dzień i Enter, reszta pod „Więcej pól”; z historii „Dodaj” od razu; ponad limitem
    ostrzeżenie bez drugiego pytania; Enter także przy celu, pożyczce i pozycji planowanej.
  - **A5** „Oddał(a) X zł gotówką” i „Inna kwota…” przy osobie, w szybkim wpisie „Tata oddaje X zł”; pewny zakup wiąże się sam.
  - **T2** Szybki wpis ze skrótu iPhone'a i prosto z wieczornego powiadomienia; „Przypomnij za 30 min” u góry wpisu.
  - **T3** (zrzut pod „+”) „Ze zrzutu ekranu” pod „+”, systemowy wybór zdjęcia bez menu, „Dodaj” zawsze na dole.
  - **T4** (sam podpis) Instrukcja odnawiania podpisu w ustawieniach telefonu; nowe wersje dalej przez AltStore (D92).
  - **O1** (przy starcie Windows) Pobrana wersja instaluje się przy starcie z Windows (D84 C6 zaczyna działać).
  - **O2** (tylko identyczne) Kopia o tej samej treści znika sama; przy różnicy pasek mówi, czym się różnią, z „Zaakceptuj nowszą”.
  - **O3** Ctrl+K: hasła ustawień i list, przełączniki tego komputera wprost z listy, z „Cofnij”.
  - **O4** (bez ekranu na iPhonie) Analizy pamiętają okres, PDF i Excel zapisują się w zapamiętanym folderze, ostatnio usunięte
    od razu, „Do uzupełnienia (N, wcześniej M)”, „Pokaż tylko: kategoria”.
  - **U1** Naprawa 29 usterek z przeglądu, każda z testem.
  **Nie (8), zostaje jak dziś:** W5 przegląd tygodnia, W7 „wszystkie albo tylko ważne”, A3 nowa cena sama, A6 mniej wpisów
  ręcznych, T1 zapis płatności telefonem, T5 operacje prosto z banku, O5 jedno pytanie na nowym komputerze, O6 karta po przerwie.
- **D168** (24.12.2026, wg profilu R2 (FI D76, D105), R7 (AP-17), R8 (RD D946), R17 (RD D441) – do przejrzenia) Szybki wpis po D167: „Powtórz ostatni”
  tylko wypełnia formularz; „Popraw” w komunikacie tylko na telefonie (na komputerze w oknie wpisu); poprawka po potwierdzeniu salda odsyła do
  Operacji; szkic przy innym sklepie zostaje, a to, co należało do poprzedniego, znika ze słowem; „Ze zrzutu ekranu” to przycisk w pasku wpisu;
  wieczorne powiadomienie na komputerze otwiera samo okno szybkiego wpisu; nazwa z historii zapisuje się pisownią historii.
- **D169** (24.12.2026, wg profilu R1 (FI D17), R9 (D77, D112 Q5), R20 (D106 (4)–(8)) – do przejrzenia) Import i Operacje po D167: pełny podgląd od
  razu od 150 operacji do zapisania; po jednej poprawce kategorii w sieci sklepów następny import raz pyta; „sport?” w „Wszystkie” otwiera listę
  zamiast zapisywać; po uzupełnieniu w otwartym edytorze przejście do następnej operacji; na telefonie widok „Do uzupełnienia” bez zaznaczania.
- **D170** (24.12.2026, wg profilu R4 (D84 C7, D102 (6)), R8 (RD D946, ICTTJ KC28), R12 (D89 c) – do przejrzenia) „Do zrobienia” po D167: tekst wiersza
  prowadzi do pełnego ekranu; „Do wiadomości” bez licznika obejmuje też wypłatę czekającą na bank, „Firewall wyłączony”, koniec opłaty i PIT-38;
  konflikty folderu na telefonie są tylko do wiadomości; więcej niż 3 możliwe duplikaty to jeden wiersz; opis w AltStore mówi „Nadchodzące i Do
  zrobienia” (zmienia nazwę przytoczoną w D124).
- **D171** (24.12.2026, wg profilu R7 (AP-17), R10 (D84 C7), R2 – do przejrzenia) Karta „Nowy miesiąc”: lewa kolumna nad „Ten miesiąc”; gdy kwoty zmieniły
  się od pokazania, nic się nie zapisuje i karta pokazuje nowe; „Później” mówi, gdzie są sprawy, z „Cofnij”; „×” także na telefonie; „do X zł” pod
  nazwą koperty także w Planie miesiąca na telefonie.
- **D172** (24.12.2026, wg profilu R2, R8, R10, R15 (D113) – do przejrzenia) Plan, opłaty, powiadomienia: „Jak ostatnio” ukryte, gdy ostatnio wszystko
  poszło do bufora; opłata z dniem, który już minął, liczy się od następnego miesiąca; „Cofnij” po spłacie 8 s; pod kwotą dnia „mBank: wczytano do …”;
  odłożony wieczór zostaje na pasku jako „odłożone do …” z „Wznów”.
- **D173** (24.12.2026, wg profilu R12 (D114), R19 (D70, D105), R23 (D71) – do przejrzenia) Komputer: instalacja dla wszystkich użytkowników nie instaluje
  się sama przy starcie (Windows pytałby o zgodę); tryb jasny / ciemny / systemowy w Ctrl+K to wybór, nie przełącznik; dźwięki tylko w ustawieniach;
  kilka kopii jednego wpisu to jeden konflikt.
- **D174** (25.12.2026, wg profilu R1 (FI D17, D112 Q3), R2 (D76, D105 (3)), R13 (RD D885, FI D112 Q1) – do przejrzenia) „Cofnij” i dwa urządzenia po
  D167: „Cofnij” płatności, raty, przelewu, podziału albo salda policzonego w saldzie potwierdzonym później niczego nie usuwa i mówi, gdzie wpis
  poprawić; ta sama opłata, rata albo oddana gotówka zapisana na dwóch urządzeniach to jedna operacja, druga wersja czeka w Synchronizacji; możliwy
  duplikat bez pewności ma na liście „Sprawdź” zamiast „scal”; przytrzymany Enter działa raz w całym oknie.
