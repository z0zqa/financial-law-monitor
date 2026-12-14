/* Monitor prawa finansowego – opracowanie redakcyjne. © 2026 Zuzanna Czernicka (https://github.com/z0zqa) · CC BY-NC 4.0, zob. LICENSE. */
/*
 * Kuratorowana warstwa redakcyjna: stan pierwotny ustaw, kamienie milowe
 * i porównania „przed → po”. Dane liczbowe o nowelizacjach (wykresy) są
 * pobierane na żywo z API Sejmu (ELI) – patrz app.js.
 *
 * Każda ustawa może mieć kilka identyfikatorów ELI (poprzednie ustawy
 * regulujące ten sam obszar), aby wykres pokazywał historię „od początku”.
 *
 * Opisy mają charakter informacyjny – przed użyciem w pracy weryfikuj
 * z tekstem aktu w ISAP / Dzienniku Ustaw.
 */
window.LAWS = [
  {
    id: "ufp",
    name: "Ustawa o finansach publicznych",
    short: "UFP",
    category: "Finanse publiczne",
    current: { title: "Ustawa z dnia 27 sierpnia 2009 r. o finansach publicznych", ref: "Dz.U. 2009 nr 157 poz. 1240", eli: "DU/2009/1240", isap: "WDU20091571240", inForce: "2010-01-01" },
    lineage: [
      { title: "Ustawa z dnia 26 listopada 1998 r. o finansach publicznych", ref: "Dz.U. 1998 nr 155 poz. 1014", eli: "DU/1998/1014", isap: "WDU19981551014", years: "1999–2005" },
      { title: "Ustawa z dnia 30 czerwca 2005 r. o finansach publicznych", ref: "Dz.U. 2005 nr 249 poz. 2104", eli: "DU/2005/2104", isap: "WDU20052492104", years: "2006–2009" }
    ],
    original: {
      lead: "Ustawa z 2009 r. zastąpiła ustawę z 2005 r. i miała uporządkować sektor finansów publicznych: ograniczyć liczbę form organizacyjnych, wprowadzić planowanie wieloletnie i wzmocnić limity zadłużenia.",
      points: [
        "Likwidacja gospodarstw pomocniczych i rachunków środków specjalnych; nowe formy: agencje wykonawcze i instytucje gospodarki budżetowej.",
        "Wieloletni Plan Finansowy Państwa oraz obowiązkowa Wieloletnia Prognoza Finansowa (WPF) dla JST.",
        "Elementy budżetu zadaniowego (plan wydatków w układzie zadaniowym).",
        "Progi ostrożnościowe państwowego długu publicznego: 50%, 55% i 60% PKB (konstytucyjny limit z art. 216 ust. 5 Konstytucji).",
        "Indywidualny wskaźnik zadłużenia JST (art. 243) – do stosowania od budżetów na 2014 r.; wcześniej obowiązywały limity 15% (obsługa długu) i 60% (dług) z ustawy z 2005 r.",
        "Kontrola zarządcza jako system zarządzania w jednostkach sektora."
      ]
    },
    milestones: [
      { date: "2010-01-01", impact: "high", title: "Wejście w życie nowej UFP", before: "Ustawa z 2005 r., rozbudowany katalog form organizacyjnych (gospodarstwa pomocnicze, środki specjalne), planowanie roczne.", after: "Uproszczona struktura sektora, WPF/WPFP, budżet zadaniowy, kontrola zarządcza." },
      { date: "2011-01-01", impact: "medium", title: "Tymczasowa reguła wydatkowa (art. 112a)", before: "Brak liczbowej reguły ograniczającej wzrost wydatków budżetu państwa.", after: "Wzrost tzw. wydatków elastycznych i nowych wydatków sztywnych ograniczony do inflacji + 1 pkt proc." },
      { date: "2014-01-01", impact: "high", title: "Stabilizująca reguła wydatkowa (SRW) i art. 243 dla JST", before: "Reguła tymczasowa (CPI + 1 pkt proc.); JST – limity 15%/60% dochodów.", after: "SRW (art. 112aa) wiąże wzrost wydatków ze średniookresowym wzrostem PKB i inflacją, z korektą przy wysokim długu/deficycie (dodatkowe progi 43% i 48% PKB); przestaje obowiązywać próg ostrożnościowy 50% PKB – zostają 55% i 60% (Finansomania, 2025, s. 61); JST – indywidualny wskaźnik zadłużenia oparty na nadwyżce operacyjnej." },
      { date: "2019-01-01", impact: "medium", title: "Zmiany wskaźnika zadłużenia JST", before: "Relacja z art. 243 liczona jako średnia z 3 lat.", after: "Wydłużenie okresu uśredniania (do 7 lat) – mniejsza zmienność limitu, łatwiejsze planowanie inwestycji." },
      { date: "2020-04-01", impact: "high", title: "Pandemia: finansowanie poza budżetem i łagodzenie reguł", before: "Wydatki antykryzysowe co do zasady przez budżet państwa i w ramach reguł.", after: "Fundusze pozabudżetowe (m.in. Fundusz Przeciwdziałania COVID-19 w BGK), wyłączenia z SRW i luzowanie reguł dla JST; spadek przejrzystości – część długu poza definicją krajową." },
      { date: "2024-12-20", impact: "high", title: "Nowe unijne ramy fiskalne i Rada Fiskalna", before: "Krajowe reguły (SRW, progi ostrożnościowe) i Wieloletni Plan Finansowy Państwa; brak niezależnej instytucji fiskalnej.", after: "Rozdział o WPFP uchylony; Rada Ministrów przyjmuje średniookresowy plan budżetowo-strukturalny wg rozporządzenia UE 2024/1263 (art. 4a); korekta reguły wydatkowej powiązana ze ścieżką wydatków netto zatwierdzoną przez Radę UE (art. 112ab); opinie Rady Fiskalnej (ustawa z 20 grudnia 2024 r.), m.in. przy przekroczeniu limitu wydatków (art. 112ac)." },
      { date: "2024-01-01", impact: "medium", title: "Przepisy epizodyczne dla JST na lata 2024–2029", before: "Sztywne relacje z art. 242 i 243.", after: "JST mogą przekraczać relację z art. 242 (w granicach wcześniejszych nadwyżek) i nie zachować wskaźnika z art. 243, jeśli dług nie przekroczy 100% skorygowanych dochodów (art. 296a–296c)." },
    ],
    keyChanges: [
      "Przejście od planowania rocznego do wieloletniego (WPFP, WPF JST).",
      "Liczbowe reguły fiskalne: od braku reguły → CPI+1 → stabilizująca reguła wydatkowa.",
      "Limit długu JST: sztywne 15%/60% → indywidualny wskaźnik (art. 243) uzależniony od nadwyżki operacyjnej.",
      "Od 2020 r. rosnąca rola funduszy pozabudżetowych (BGK, PFR); obecnie reguła wydatkowa obejmuje także fundusze w BGK (art. 112aa), choć krajowa definicja długu pozostaje węższa niż unijna.",
      "Progi ostrożnościowe: z trzech (50/55/60% PKB, lata 1998–2013) od 2014 r. zostały dwa – 55% i 60%; próg 50% uchylono (art. 86 ust. 1 pkt 1).",
      "Wieloletni Plan Finansowy Państwa zastąpiony unijnym planem budżetowo-strukturalnym; nowa instytucja – Rada Fiskalna."
    ]
  },
  {
    id: "jst",
    name: "Dochody jednostek samorządu terytorialnego",
    short: "Dochody JST",
    category: "Finanse publiczne",
    current: { title: "Ustawa z dnia 1 października 2024 r. o dochodach jednostek samorządu terytorialnego", ref: "Dz.U. 2024 poz. 1572", eli: "DU/2024/1572", isap: "WDU20240001572", inForce: "2025-01-01" },
    lineage: [
      { title: "Ustawa z dnia 13 listopada 2003 r. o dochodach jednostek samorządu terytorialnego", ref: "Dz.U. 2003 nr 203 poz. 1966", eli: "DU/2003/1966", isap: "WDU20032031966", years: "2004–2024" }
    ],
    original: {
      lead: "Ustawa z 2003 r. (w życie od 2004 r.) zbudowała system dochodów samorządów na udziałach we wpływach z PIT i CIT, subwencji ogólnej i mechanizmie wyrównawczym („janosikowe”).",
      points: [
        "Udziały gmin, powiatów i województw we wpływach z PIT i CIT (m.in. gminy 39,34% PIT po zmianach z 2004–2007).",
        "Subwencja ogólna: część wyrównawcza, równoważąca/regionalna, oświatowa.",
        "Wpłaty najbogatszych JST do budżetu państwa na rzecz biedniejszych („janosikowe”).",
        "Dochody własne: podatki i opłaty lokalne, mienie komunalne."
      ]
    },
    milestones: [
      { date: "2004-01-01", impact: "high", title: "Wejście w życie ustawy z 2003 r.", before: "Ustawa z 1998 r. o dochodach JST w latach 1999–2003, niższe udziały w PIT, więcej dotacji celowych.", after: "Wyższe udziały w PIT/CIT, większa samodzielność wydatkowa, mechanizm wyrównawczy." },
      { date: "2019-01-01", impact: "medium", title: "Spadek wpływów po zmianach w PIT", before: "Dochody JST rosną razem z PIT.", after: "Obniżki PIT (17%, zerowy PIT dla młodych) zmniejszają wpływy JST; pojawiają się rekompensaty doraźne." },
      { date: "2022-01-01", impact: "high", title: "Polski Ład – skokowy ubytek udziałów w PIT", before: "Udziały liczone od wpływów PIT.", after: "Kwota wolna 30 tys. zł i 12% PIT znacząco obniżają wpływy; rząd przekazuje jednorazowe kwoty uzupełniające (2021–2023)." },
      { date: "2025-01-01", impact: "high", title: "Nowa ustawa o dochodach JST", before: "Udział we wpływach z PIT/CIT – dochód JST zależny od każdej zmiany stawek i ulg.", after: "Udział liczony od dochodów (podstawy) podatników zamieszkałych na terenie JST; nowe mechanizmy wyrównawcze; dochody stabilniejsze i mniej zależne od polityki podatkowej państwa." }
    ],
    keyChanges: [
      "Zmiana bazy: z udziału w podatku → na udział w dochodach mieszkańców.",
      "Uniezależnienie budżetów samorządów od zmian stawek i ulg w PIT.",
      "Przebudowa wyrównywania dochodów (zastąpienie dotychczasowego „janosikowego”)."
    ]
  },
  {
    id: "op",
    name: "Ordynacja podatkowa",
    short: "Ordynacja",
    category: "Podatki – procedura",
    current: { title: "Ustawa z dnia 29 sierpnia 1997 r. – Ordynacja podatkowa", ref: "Dz.U. 1997 nr 137 poz. 926", eli: "DU/1997/926", isap: "WDU19971370926", inForce: "1998-01-01" },
    lineage: [],
    original: {
      lead: "Ordynacja zastąpiła rozproszone przepisy (m.in. ustawę o zobowiązaniach podatkowych z 1980 r.), tworząc jeden kodeks ogólnego prawa podatkowego.",
      points: [
        "Zasady powstawania i wygasania zobowiązań podatkowych, przedawnienie (5 lat).",
        "Postępowanie podatkowe i kontrola podatkowa.",
        "Odpowiedzialność podatkowa osób trzecich, tajemnica skarbowa.",
        "Interpretacje przepisów prawa podatkowego (rozwijane w kolejnych latach)."
      ]
    },
    milestones: [
      { date: "1998-01-01", impact: "high", title: "Wejście w życie Ordynacji", before: "Przepisy ogólne rozproszone w kilku ustawach.", after: "Jedna ustawa ogólna dla wszystkich podatków." },
      { date: "2007-07-01", impact: "medium", title: "Interpretacje indywidualne – nowy model", before: "Interpretacje wydawane przez lokalne organy, niejednolite.", after: "Wydawanie interpretacji w imieniu Ministra Finansów przez wyspecjalizowane izby." },
      { date: "2016-07-15", impact: "high", title: "Klauzula przeciwko unikaniu opodatkowania (GAAR)", before: "Brak ogólnej klauzuli – organy mogły kwestionować tylko pozorne czynności.", after: "Organ może pominąć skutki podatkowe czynności dokonanej głównie w celu osiągnięcia korzyści podatkowej, sprzecznej z celem ustawy." },
      { date: "2017-03-01", impact: "high", title: "Krajowa Administracja Skarbowa", before: "Odrębne: administracja podatkowa, Służba Celna, kontrola skarbowa.", after: "Połączenie w KAS; kontrola celno-skarbowa." },
      { date: "2019-01-01", impact: "high", title: "Raportowanie schematów podatkowych (MDR)", before: "Brak obowiązku ujawniania struktur optymalizacyjnych.", after: "Promotorzy, korzystający i wspomagający raportują schematy do Szefa KAS (implementacja DAC6, szerzej niż dyrektywa)." },
      { date: "2021-01-01", impact: "low", title: "Cyfryzacja kontaktu z urzędem", before: "Korespondencja głównie papierowa.", after: "e-Urząd Skarbowy, rozbudowa doręczeń elektronicznych." }
    ],
    keyChanges: [
      "Od czysto proceduralnej ustawy → do narzędzia walki z unikaniem opodatkowania (GAAR, MDR).",
      "Centralizacja interpretacji i administracji (Dyrektor KIS, KAS).",
      "Cyfryzacja: e-Urząd Skarbowy, komunikacja elektroniczna."
    ]
  },
  {
    id: "pit",
    name: "Podatek dochodowy od osób fizycznych (PIT)",
    short: "PIT",
    category: "Podatki",
    current: { title: "Ustawa z dnia 26 lipca 1991 r. o podatku dochodowym od osób fizycznych", ref: "Dz.U. 1991 nr 80 poz. 350", eli: "DU/1991/350", isap: "WDU19910800350", inForce: "1992-01-01" },
    lineage: [],
    original: {
      lead: "Wprowadzony od 1 stycznia 1992 r. powszechny podatek dochodowy od osób fizycznych zastąpił m.in. podatek od wynagrodzeń i podatek wyrównawczy.",
      points: [
        "Skala trzystopniowa: 20%, 30%, 40%.",
        "Jeden podatek obejmujący różne źródła przychodów (praca, działalność, najem itd.).",
        "Pobór zaliczek przez płatników (pracodawców).",
        "Wspólne opodatkowanie małżonków."
      ]
    },
    milestones: [
      { date: "1994-01-01", impact: "medium", title: "Podwyżka stawek", before: "20% / 30% / 40%.", after: "21% / 33% / 45% (w latach 1994–1996), następnie stopniowe obniżki do 19% / 30% / 40%." },
      { date: "2004-01-01", impact: "high", title: "Podatek liniowy 19% dla przedsiębiorców", before: "Działalność gospodarcza opodatkowana według skali.", after: "Możliwość wyboru 19% podatku liniowego dla dochodów z działalności." },
      { date: "2009-01-01", impact: "high", title: "Skala dwustopniowa 18% / 32%", before: "Trzy progi: 19% / 30% / 40%.", after: "Dwa progi: 18% i 32% (próg 85 528 zł)." },
      { date: "2017-01-01", impact: "low", title: "Degresywna kwota wolna", before: "Kwota zmniejszająca podatek stała (556,02 zł).", after: "Kwota wolna 6 600–8 000 zł malejąca wraz z dochodem, do zera powyżej 127 tys. zł." },
      { date: "2019-08-01", impact: "medium", title: "Zerowy PIT dla młodych i obniżka do 17%", before: "Brak ulg wiekowych; pierwsza stawka 18%.", after: "Zwolnienie przychodów osób do 26. roku życia (do 85 528 zł); od października 2019 r. stawka 17%." },
      { date: "2022-01-01", impact: "high", title: "Polski Ład", before: "Kwota wolna do 8 000 zł, próg 85 528 zł, składka zdrowotna w większości odliczana od podatku.", after: "Kwota wolna 30 000 zł, próg 120 000 zł, składka zdrowotna bez odliczenia, ulga dla klasy średniej." },
      { date: "2022-07-01", impact: "high", title: "Korekta Polskiego Ładu – 12%", before: "Stawka 17% i ulga dla klasy średniej.", after: "Stawka 12%, likwidacja ulgi dla klasy średniej, wspólne rozliczenie dla samotnych rodziców." }
    ],
    keyChanges: [
      "Skala: 20/30/40% (1992) → 18/32% (2009) → 12/32% (od VII 2022).",
      "Kwota wolna: symboliczna → 30 000 zł; próg z 85 528 zł na 120 000 zł.",
      "Rozwarstwienie systemu: liniowy 19%, ryczałty, ulgi wiekowe – PIT przestaje być jednolitym podatkiem progresywnym.",
      "Składka zdrowotna przestała obniżać podatek – realne obciążenie przeniesiono z PIT na składkę."
    ]
  },
  {
    id: "cit",
    name: "Podatek dochodowy od osób prawnych (CIT)",
    short: "CIT",
    category: "Podatki",
    current: { title: "Ustawa z dnia 15 lutego 1992 r. o podatku dochodowym od osób prawnych", ref: "Dz.U. 1992 nr 21 poz. 86", eli: "DU/1992/86", isap: "WDU19920210086", inForce: "1992-01-01" },
    lineage: [],
    original: {
      lead: "Ustawa wprowadziła jednolity podatek dla osób prawnych z mocą od 1992 r.",
      points: [
        "Stawka podstawowa 40%.",
        "Dochód jako nadwyżka przychodów nad kosztami uzyskania przychodów.",
        "Opodatkowanie dywidend u źródła.",
        "Proste zasady – bez rozbudowanych regulacji cen transferowych i przeciwdziałania unikaniu."
      ]
    },
    milestones: [
      { date: "1997-01-01", impact: "high", title: "Ścieżka obniżek stawki", before: "40%.", after: "38% (1997) → 36% (1998) → 34% (1999) → 30% (2000) → 28% (2001–2002) → 27% (2003)." },
      { date: "2004-01-01", impact: "high", title: "Stawka 19%", before: "27%.", after: "19% – jedna z najniższych stawek w regionie w momencie wejścia do UE." },
      { date: "2017-01-01", impact: "medium", title: "Preferencyjna stawka dla małych", before: "Jedna stawka 19%.", after: "15% dla małych podatników i rozpoczynających działalność (od 2019 r. – 9%)." },
      { date: "2018-01-01", impact: "high", title: "Uszczelnienie CIT", before: "Jeden koszyk dochodów; możliwość kompensowania strat z różnych źródeł.", after: "Podział na zyski kapitałowe i z innych źródeł, limit kosztów usług niematerialnych, podatek od przychodów z budynków, nowe ceny transferowe (2019)." },
      { date: "2021-01-01", impact: "high", title: "Estoński CIT i CIT dla spółek komandytowych", before: "Spółki komandytowe transparentne podatkowo; opodatkowanie dochodu w momencie jego osiągnięcia.", after: "Spółki komandytowe – podatnikami CIT; ryczałt od dochodów spółek (opodatkowanie dopiero przy wypłacie zysku)." },
      { date: "2024-01-01", impact: "medium", title: "Minimalny podatek dochodowy", before: "Brak opodatkowania podmiotów wykazujących straty/niską rentowność.", after: "10% podatku minimalnego dla podmiotów o rentowności poniżej 2% (wprowadzony w 2022 r., stosowanie odroczone do 2024 r.)." },
      { date: "2025-01-01", impact: "medium", title: "Globalny podatek minimalny (Filar II)", before: "Brak globalnego minimum dla grup międzynarodowych.", after: "Odrębna ustawa o opodatkowaniu wyrównawczym – efektywna stawka min. 15% dla dużych grup (przychody ≥ 750 mln EUR)." }
    ],
    keyChanges: [
      "Stawka: 40% → 19% (oraz 9% dla małych).",
      "Od prostego podatku do systemu z licznymi mechanizmami anty-unikania (ceny transferowe, podatek minimalny, Filar II).",
      "Nowe reżimy: estoński CIT, IP Box (5%), ulgi B+R i inwestycyjne."
    ]
  },
  {
    id: "vat",
    name: "Podatek od towarów i usług (VAT)",
    short: "VAT",
    category: "Podatki",
    current: { title: "Ustawa z dnia 11 marca 2004 r. o podatku od towarów i usług", ref: "Dz.U. 2004 nr 54 poz. 535", eli: "DU/2004/535", isap: "WDU20040540535", inForce: "2004-05-01" },
    lineage: [
      { title: "Ustawa z dnia 8 stycznia 1993 r. o podatku od towarów i usług oraz o podatku akcyzowym", ref: "Dz.U. 1993 nr 11 poz. 50", eli: "DU/1993/50", isap: "WDU19930110050", years: "1993–2004" }
    ],
    original: {
      lead: "Ustawa z 2004 r. weszła w życie w dniu akcesji Polski do UE i dostosowała VAT do VI dyrektywy (WDT/WNT zamiast eksportu/importu w handlu wewnątrzunijnym).",
      points: [
        "Stawki: 22% (podstawowa), 7%, 3%, 0%.",
        "Wewnątrzwspólnotowa dostawa i nabycie towarów (WDT/WNT).",
        "Obowiązek podatkowy co do zasady z chwilą wystawienia faktury.",
        "Deklaracje papierowe, brak raportowania transakcyjnego."
      ]
    },
    milestones: [
      { date: "2004-05-01", impact: "high", title: "Nowa ustawa VAT – akcesja do UE", before: "Ustawa z 1993 r. (VAT + akcyza w jednym akcie), stawki 22%/7%/0%.", after: "Pełna zgodność z prawem UE, handel wewnątrzwspólnotowy." },
      { date: "2011-01-01", impact: "high", title: "Podwyżka stawek do 23% / 8% / 5%", before: "22% / 7% / 3%.", after: "23% / 8% / 5% – formalnie czasowo, wielokrotnie przedłużane." },
      { date: "2014-01-01", impact: "medium", title: "Reforma obowiązku podatkowego i faktur", before: "Obowiązek podatkowy powiązany z fakturą; przepisy o fakturach w rozporządzeniu.", after: "Obowiązek z chwilą dostawy/wykonania usługi; zasady fakturowania w ustawie." },
      { date: "2017-01-01", impact: "medium", title: "Pakiet uszczelniający", before: "Ograniczony zakres odwrotnego obciążenia.", after: "Odwrotne obciążenie w budownictwie, sankcje VAT, wyższe wymogi rejestracyjne; JPK_VAT." },
      { date: "2019-11-01", impact: "high", title: "Obowiązkowa podzielona płatność (MPP) i biała lista", before: "Odwrotne obciążenie krajowe i odpowiedzialność solidarna; MPP dobrowolny od VII 2018.", after: "MPP obowiązkowy dla towarów „wrażliwych” (zał. 15), likwidacja krajowego odwrotnego obciążenia; wykaz podatników VAT (biała lista)." },
      { date: "2020-10-01", impact: "medium", title: "JPK_V7 i nowa matryca stawek", before: "Deklaracja VAT-7 + osobny plik JPK_VAT; klasyfikacja wg PKWiU 2008.", after: "Jeden plik JPK_V7M/K; stawki wg CN/PKWiU 2015, Wiążąca Informacja Stawkowa (WIS)." },
      { date: "2021-07-01", impact: "medium", title: "Pakiet e-commerce (OSS/IOSS)", before: "Progi sprzedaży wysyłkowej w każdym państwie.", after: "Jeden próg 10 tys. EUR w UE, procedury OSS/IOSS." },
      { date: "2022-02-01", impact: "medium", title: "Tarcza antyinflacyjna", before: "5% na żywność.", after: "0% na podstawowe produkty spożywcze (do 31.03.2024), obniżki na paliwa i energię; od 1.04.2024 powrót do 5%." },
      { date: "2026-02-01", impact: "high", title: "Obowiązkowy KSeF", before: "Faktury papierowe/PDF; KSeF dobrowolny od 2022 r.", after: "Faktury ustrukturyzowane w Krajowym Systemie e-Faktur: od 1.02.2026 najwięksi podatnicy, od 1.04.2026 pozostali (z okresami przejściowymi dla najmniejszych)." }
    ],
    keyChanges: [
      "Stawka podstawowa 22% → 23% (od 2011 r., wciąż obowiązuje).",
      "Od deklaracji papierowych do pełnego raportowania transakcyjnego: JPK → JPK_V7 → KSeF.",
      "Uszczelnienie: MPP, biała lista, STIR – luka VAT wyraźnie spadła po 2016 r.",
      "Faktura przestaje być dokumentem „między stronami” – powstaje w systemie państwowym."
    ]
  },
  {
    id: "akcyza",
    name: "Podatek akcyzowy",
    short: "Akcyza",
    category: "Podatki",
    current: { title: "Ustawa z dnia 6 grudnia 2008 r. o podatku akcyzowym", ref: "Dz.U. 2009 nr 3 poz. 11", eli: "DU/2009/11", isap: "WDU20090030011", inForce: "2009-03-01" },
    lineage: [
      { title: "Ustawa z dnia 23 stycznia 2004 r. o podatku akcyzowym", ref: "Dz.U. 2004 nr 29 poz. 257", eli: "DU/2004/257", isap: "WDU20040290257", years: "2004–2009" }
    ],
    original: {
      lead: "Ustawa z 2008 r. implementowała dyrektywę 2008/118/WE (ogólne zasady akcyzy), w tym procedurę zawieszenia poboru i elektroniczny system EMCS.",
      points: [
        "Wyroby akcyzowe zharmonizowane: paliwa, energia elektryczna, alkohol, wyroby tytoniowe.",
        "Samochody osobowe jako wyrób nieharmonizowany.",
        "Procedura zawieszenia poboru akcyzy i składy podatkowe.",
        "Stawki kwotowe i procentowe określone w ustawie."
      ]
    },
    milestones: [
      { date: "2009-03-01", impact: "high", title: "Nowa ustawa akcyzowa", before: "Ustawa z 2004 r.", after: "Zasady z dyrektywy 2008/118/WE, EMCS." },
      { date: "2017-04-18", impact: "medium", title: "System monitorowania przewozu (SENT)", before: "Ograniczony nadzór nad przewozem paliw i wyrobów wrażliwych.", after: "Obowiązek zgłaszania przewozu paliw i innych towarów wrażliwych w systemie SENT (odrębna ustawa)." },
      { date: "2022-02-01", impact: "high", title: "Tarcza antyinflacyjna", before: "Stawki na paliwa i energię na poziomie standardowym.", after: "Czasowe obniżki akcyzy na paliwa, energię elektryczną (do minimów UE)." },
      { date: "2022-01-01", impact: "medium", title: "„Mapa drogowa” akcyzy na wyroby tytoniowe", before: "Podwyżki doraźne.", after: "Zaplanowane coroczne podwyżki stawek na papierosy i wyroby nowatorskie (w kolejnych latach przyspieszone)." },
      { date: "2025-01-01", impact: "medium", title: "Wyższa akcyza na tytoń i e-papierosy", before: "Ścieżka z 2022 r.", after: "Przyspieszone podwyżki, objęcie akcyzą kolejnych wyrobów (m.in. saszetki nikotynowe)." }
    ],
    keyChanges: [
      "Akcyza coraz częściej narzędziem polityki zdrowotnej (tytoń, e-papierosy, alkohol), nie tylko fiskalnej.",
      "W kryzysach – instrument osłonowy (obniżki na paliwa i energię).",
      "Pełna elektronizacja nadzoru (EMCS, SENT)."
    ]
  },
  {
    id: "bank",
    name: "Prawo bankowe",
    short: "Prawo bankowe",
    category: "Rynek finansowy",
    current: { title: "Ustawa z dnia 29 sierpnia 1997 r. – Prawo bankowe", ref: "Dz.U. 1997 nr 140 poz. 939", eli: "DU/1997/939", isap: "WDU19971400939", inForce: "1998-01-01" },
    lineage: [
      { title: "Ustawa z dnia 31 stycznia 1989 r. – Prawo bankowe", ref: "Dz.U. 1989 nr 4 poz. 21", eli: "DU/1989/21", isap: "WDU19890040021", years: "1989–1997" }
    ],
    original: {
      lead: "Ustawa z 1997 r. – razem z nową ustawą o NBP – oddzieliła rolę banku centralnego od nadzoru i komercyjnej bankowości, w zgodzie z nową Konstytucją.",
      points: [
        "Zasady tworzenia i działania banków; czynności bankowe.",
        "Nadzór bankowy sprawowany przez Komisję Nadzoru Bankowego (przy NBP).",
        "Tajemnica bankowa.",
        "Normy ostrożnościowe (m.in. wypłacalność, koncentracja ryzyka)."
      ]
    },
    milestones: [
      { date: "1998-01-01", impact: "high", title: "Wejście w życie", before: "Prawo bankowe z 1989 r.", after: "Nowy ustrój bankowy zgodny z Konstytucją z 1997 r." },
      { date: "2008-01-01", impact: "high", title: "Nadzór przejmuje KNF", before: "Komisja Nadzoru Bankowego i GINB przy NBP.", after: "Zintegrowany nadzór nad rynkiem finansowym – Komisja Nadzoru Finansowego." },
      { date: "2014-01-01", impact: "medium", title: "Implementacja CRD IV/CRR", before: "Wymogi kapitałowe Bazylei II.", after: "Bazylea III: wyższe wymogi kapitałowe, bufory (od 2015 r. ustawa o nadzorze makroostrożnościowym)." },
      { date: "2016-10-09", impact: "high", title: "Przymusowa restrukturyzacja (BRRD)", before: "BFG wyłącznie gwarantuje depozyty.", after: "BFG jako organ resolution; bail-in, banki pomostowe." },
      { date: "2022-07-29", impact: "medium", title: "Wakacje kredytowe i zmiany WIBOR", before: "Brak ustawowych zawieszeń spłat.", after: "Zawieszenie spłat kredytów hipotecznych (odrębna ustawa), Fundusz Wsparcia Kredytobiorców; przygotowanie do zastąpienia WIBOR." }
    ],
    keyChanges: [
      "Nadzór: KNB przy NBP → zintegrowany nadzór KNF (2008).",
      "Kapitał i ryzyko: Bazylea I → II → III, bufory makroostrożnościowe.",
      "Upadłość banku zastąpiona procedurą przymusowej restrukturyzacji (BFG).",
      "Coraz więcej regulacji ochrony konsumenta (kredyty hipoteczne, wakacje kredytowe)."
    ]
  },
  {
    id: "oif",
    name: "Obrót instrumentami finansowymi",
    short: "Obrót instr. fin.",
    category: "Rynek kapitałowy",
    current: { title: "Ustawa z dnia 29 lipca 2005 r. o obrocie instrumentami finansowymi", ref: "Dz.U. 2005 nr 183 poz. 1538", eli: "DU/2005/1538", isap: "WDU20051831538", inForce: "2005-10-24" },
    lineage: [
      { title: "Ustawa z dnia 21 sierpnia 1997 r. – Prawo o publicznym obrocie papierami wartościowymi", ref: "Dz.U. 1997 nr 118 poz. 754", eli: "DU/1997/754", isap: "WDU19971180754", years: "1998–2005" }
    ],
    original: {
      lead: "Pakiet trzech ustaw z 2005 r. (o obrocie, o ofercie publicznej, o nadzorze nad rynkiem kapitałowym) zastąpił prawo o publicznym obrocie papierami wartościowymi.",
      points: [
        "Zasady obrotu, działalność firm inwestycyjnych i domów maklerskich.",
        "Rynek regulowany, giełda, KDPW.",
        "Zakaz manipulacji i wykorzystywania informacji poufnych.",
        "Nadzór Komisji Papierów Wartościowych i Giełd (od 2006 r. KNF)."
      ]
    },
    milestones: [
      { date: "2005-10-24", impact: "high", title: "Wejście w życie pakietu ustaw kapitałowych", before: "Prawo o publicznym obrocie papierami wartościowymi (1997).", after: "Rozdzielenie regulacji obrotu, oferty publicznej i nadzoru." },
      { date: "2009-10-21", impact: "high", title: "Implementacja MiFID", before: "Zasady z dyrektywy ISD.", after: "Paszport europejski, ochrona klienta, kategoryzacja klientów, best execution." },
      { date: "2016-07-03", impact: "medium", title: "Rozporządzenie MAR", before: "Krajowe przepisy o nadużyciach na rynku.", after: "Bezpośrednio stosowane MAR – nowe obowiązki informacyjne emitentów." },
      { date: "2018-04-21", impact: "high", title: "MiFID II / MiFIR", before: "MiFID I.", after: "Product governance, przejrzystość kosztów, raportowanie transakcji, ograniczenia zachęt." },
      { date: "2021-03-01", impact: "medium", title: "Dematerializacja akcji spółek niepublicznych", before: "Akcje w formie dokumentu.", after: "Obowiązkowy rejestr akcjonariuszy (zmiany KSH i ustawy)." }
    ],
    keyChanges: [
      "Prawo krajowe → w dużej mierze implementacja/uzupełnienie prawa UE (MiFID, MAR, MiFIR).",
      "Przesunięcie ciężaru w stronę ochrony inwestora detalicznego i przejrzystości kosztów.",
      "Nadzór: KPWiG → KNF."
    ]
  },
  {
    id: "ppk",
    name: "Pracownicze plany kapitałowe",
    short: "PPK",
    category: "Rynek finansowy",
    current: { title: "Ustawa z dnia 4 października 2018 r. o pracowniczych planach kapitałowych", ref: "Dz.U. 2018 poz. 2215", eli: "DU/2018/2215", isap: "WDU20180002215", inForce: "2019-01-01" },
    lineage: [],
    original: {
      lead: "PPK to powszechny, dobrowolny (z automatycznym zapisem) system długoterminowego oszczędzania, współfinansowany przez pracodawcę i państwo.",
      points: [
        "Automatyczny zapis z możliwością rezygnacji (opt-out).",
        "Wpłata podstawowa: pracownik 2%, pracodawca 1,5%; dobrowolne dodatkowe.",
        "Dopłaty państwa: 250 zł powitalne i 240 zł rocznie.",
        "Wdrażanie etapami według wielkości pracodawcy (2019–2021)."
      ]
    },
    milestones: [
      { date: "2019-07-01", impact: "high", title: "Start PPK w największych firmach", before: "Brak powszechnego systemu oszczędności pracowniczych (poza PPE).", after: "Firmy zatrudniające ≥ 250 osób tworzą PPK." },
      { date: "2021-01-01", impact: "medium", title: "Objęcie wszystkich pracodawców", before: "Etapowe wdrażanie.", after: "PPK w sektorze publicznym i małych firmach (2021)." },
      { date: "2023-03-01", impact: "low", title: "Pierwszy autozapis", before: "Osoby, które zrezygnowały, poza systemem.", after: "Co 4 lata ponowny automatyczny zapis osób, które złożyły rezygnację." }
    ],
    keyChanges: [
      "Nowy filar oszczędności emerytalnych oparty na ekonomii behawioralnej (auto-zapis).",
      "Partycypacja niższa od zakładanej – dyskusje o zmianach parametrów."
    ]
  },
  {
    id: "oferta",
    name: "Oferta publiczna i spółki publiczne",
    short: "Oferta publiczna",
    category: "Rynek kapitałowy",
    current: { title: "Ustawa z dnia 29 lipca 2005 r. o ofercie publicznej i warunkach wprowadzania instrumentów finansowych do zorganizowanego systemu obrotu oraz o spółkach publicznych", ref: "Dz.U. 2005 nr 184 poz. 1539", eli: "DU/2005/1539", isap: "WDU20051841539", inForce: "2005-10-24" },
    lineage: [
      { title: "Ustawa z dnia 21 sierpnia 1997 r. – Prawo o publicznym obrocie papierami wartościowymi", ref: "Dz.U. 1997 nr 118 poz. 754", eli: "DU/1997/754", isap: "WDU19971180754", years: "1998–2005" }
    ],
    original: {
      lead: "Jedna z trzech ustaw z 29 lipca 2005 r. (obok ustaw o obrocie instrumentami finansowymi i o nadzorze nad rynkiem kapitałowym), które zastąpiły Prawo o publicznym obrocie papierami wartościowymi. Reguluje drogę spółki na giełdę i obowiązki spółek publicznych.",
      points: [
        "Zasady oferty publicznej i dopuszczania papierów do obrotu na rynku regulowanym, z prospektem emisyjnym zatwierdzanym przez organ nadzoru.",
        "Status spółki publicznej i jej obowiązki informacyjne; implementacja dyrektywy prospektowej 2003/71/WE.",
        "Obowiązek zawiadamiania o przekroczeniu progów głosów: 5%, 10%, 20%, 25%, 33%, 50% i 75% (obecnie także 15%, 33⅓% i 90% – art. 69).",
        "Trzystopniowy system wezwań: zwiększenie udziału o ponad 10% w ciągu 60 dni (art. 72), przekroczenie 33% – wezwanie do 66% (art. 73), przekroczenie 66% – wezwanie na wszystkie akcje (art. 74).",
        "Nadzór sprawowała Komisja Papierów Wartościowych i Giełd."
      ]
    },
    milestones: [
      { date: "2005-10-24", impact: "high", title: "Wejście w życie pakietu ustaw kapitałowych", before: "Prawo o publicznym obrocie papierami wartościowymi z 1997 r. regulowało łącznie ofertę, obrót i nadzór.", after: "Osobna ustawa o ofercie publicznej i spółkach publicznych; implementacja dyrektywy prospektowej." },
      { date: "2006-09-19", impact: "medium", title: "Nadzór przechodzi do KNF", before: "Komisja Papierów Wartościowych i Giełd.", after: "Komisja Nadzoru Finansowego (ustawa o nadzorze nad rynkiem finansowym)." },
      { date: "2019-11-30", impact: "high", title: "Dostosowanie do rozporządzenia prospektowego 2017/1129", before: "Zasady prospektu i oferty publicznej uregulowane w ustawie (implementacja dyrektywy).", after: "Prospekt i definicja oferty publicznej wynikają wprost z rozporządzenia UE 2017/1129; ustawa reguluje tylko kwestie nieobjęte rozporządzeniem (art. 1, art. 4 pkt 4a)." },
      { date: "2022-05-30", impact: "high", title: "Reforma wezwań", before: "Trzy progi wezwań: 10% w 60 dni, 33% (wezwanie do 66%) i 66% (wezwanie na wszystkie akcje).", after: "Jeden próg: po przekroczeniu 50% głosów obowiązek ogłoszenia w ciągu 3 miesięcy wezwania na wszystkie pozostałe akcje (art. 73); art. 72 i 74 uchylone (ustawa z 7 kwietnia 2022 r., Dz.U. 2022 poz. 872)." },
      { date: "2023-09-29", impact: "medium", title: "Rozwój rynku i ochrona inwestorów", before: "—", after: "Pakiet zmian w ustawach rynku kapitałowego (ustawa z 16 sierpnia 2023 r., Dz.U. 2023 poz. 1723)." }
    ],
    keyChanges: [
      "Prospekt i oferta publiczna regulowane dziś głównie rozporządzeniem UE 2017/1129 – ustawa ma charakter uzupełniający.",
      "Wezwania: z trzech progów (10%/60 dni, 33%, 66%) na jeden – 50% głosów i wezwanie na wszystkie akcje (od 30 maja 2022 r.).",
      "Nadzór: KPWiG → KNF (2006)."
    ]
  },
  {
    id: "nrk",
    name: "Nadzór nad rynkiem kapitałowym",
    short: "Nadzór rynku kap.",
    category: "Rynek kapitałowy",
    current: { title: "Ustawa z dnia 29 lipca 2005 r. o nadzorze nad rynkiem kapitałowym", ref: "Dz.U. 2005 nr 183 poz. 1537", eli: "DU/2005/1537", isap: "WDU20051831537", inForce: "2005-10-24" },
    lineage: [],
    original: {
      lead: "Trzecia z ustaw pakietu z 2005 r. – określa organizację i tryb nadzoru nad rynkiem kapitałowym oraz odpowiedzialność za nadużycia na rynku.",
      points: [
        "Organem nadzoru była Komisja Papierów Wartościowych i Giełd (art. 3 w brzmieniu pierwotnym).",
        "Postępowania wyjaśniające i kontrolne, współpraca z innymi organami nadzoru (KNB, KNUiFE, NBP).",
        "Przepisy o informacji poufnej i manipulacji (przed unijnym rozporządzeniem MAR)."
      ]
    },
    milestones: [
      { date: "2005-10-24", impact: "high", title: "Wejście w życie", before: "Nadzór uregulowany w Prawie o publicznym obrocie papierami wartościowymi (1997).", after: "Odrębna ustawa o nadzorze; organ – Komisja Papierów Wartościowych i Giełd." },
      { date: "2006-09-19", impact: "high", title: "KNF zastępuje KPWiG", before: "Komisja Papierów Wartościowych i Giełd.", after: "Komisja Nadzoru Finansowego jako organ nadzoru nad rynkiem kapitałowym (art. 3)." },
      { date: "2016-01-01", impact: "medium", title: "Nowelizacja ustawy o nadzorze", before: "—", after: "Zmiana ustawy o nadzorze nad rynkiem kapitałowym oraz niektórych innych ustaw (ustawa z 12 czerwca 2015 r., Dz.U. 2015 poz. 1260)." },
      { date: "2019-01-01", impact: "high", title: "Wzmocnienie nadzoru i ochrony inwestorów", before: "Węższe uprawnienia kontrolne KNF.", after: "Pakiet zmian w ustawach rynku finansowego (ustawa z 9 listopada 2018 r., Dz.U. 2018 poz. 2243); dziś m.in. kara do 20 mln zł za utrudnianie kontroli (art. 47a)." },
      { date: "2025-08-07", impact: "medium", title: "DORA i europejskie zielone obligacje", before: "—", after: "Dostosowanie do unijnych przepisów o operacyjnej odporności cyfrowej sektora finansowego i europejskich zielonych obligacjach (ustawa z 25 czerwca 2025 r.)." },
      { date: "2026-05-29", impact: "low", title: "Europejski pojedynczy punkt dostępu (ESAP)", before: "—", after: "Przekazywanie informacji do unijnego ESAP (ustawa z 17 kwietnia 2026 r.)." }
    ],
    keyChanges: [
      "Organ nadzoru: KPWiG → KNF (2006); KNF jest też właściwym organem dla wielu rozporządzeń UE (art. 3 ust. 2).",
      "Rosnące uprawnienia kontrolne i sankcyjne KNF (np. kara do 20 mln zł za utrudnianie kontroli).",
      "Coraz więcej przepisów to wykonanie bezpośrednio stosowanego prawa UE (MAR, DORA, ESAP)."
    ]
  },
  {
    id: "fi",
    name: "Fundusze inwestycyjne i AFI",
    short: "Fundusze inwest.",
    category: "Rynek kapitałowy",
    current: { title: "Ustawa z dnia 27 maja 2004 r. o funduszach inwestycyjnych i zarządzaniu alternatywnymi funduszami inwestycyjnymi", ref: "Dz.U. 2004 nr 146 poz. 1546", eli: "DU/2004/1546", isap: "WDU20041461546", inForce: "2004-07-01" },
    lineage: [
      { title: "Ustawa z dnia 28 sierpnia 1997 r. o funduszach inwestycyjnych", ref: "Dz.U. 1997 nr 139 poz. 933", eli: "DU/1997/933", isap: "WDU19971390933", years: "1998–2004" }
    ],
    original: {
      lead: "Ustawa z 2004 r. (pierwotnie „o funduszach inwestycyjnych”) zastąpiła ustawę z 1997 r. w roku akcesji Polski do UE.",
      points: [
        "Fundusz inwestycyjny jako osoba prawna lokująca środki zebrane w drodze publicznego (a w określonych przypadkach niepublicznego) proponowania nabycia jednostek uczestnictwa lub certyfikatów (art. 3).",
        "Fundusz tworzy i nim zarządza towarzystwo funduszy inwestycyjnych (TFI).",
        "Typy funduszy: otwarte (FIO), specjalistyczne otwarte (SFIO), zamknięte (FIZ).",
        "Nadzór – Komisja Papierów Wartościowych i Giełd."
      ]
    },
    milestones: [
      { date: "2004-07-01", impact: "high", title: "Nowa ustawa o funduszach", before: "Ustawa z 1997 r.", after: "Nowa regulacja funduszy otwartych, specjalistycznych otwartych i zamkniętych zarządzanych przez TFI." },
      { date: "2016-06-04", impact: "high", title: "Fundusze alternatywne (AIFMD)", before: "Ustawa regulowała tylko fundusze inwestycyjne i TFI.", after: "Nowa kategoria: alternatywne fundusze inwestycyjne i podmioty nimi zarządzające, m.in. alternatywne spółki inwestycyjne (ASI, art. 8a); zmiana tytułu ustawy (ustawa z 31 marca 2016 r., Dz.U. 2016 poz. 615)." },
      { date: "2019-01-01", impact: "medium", title: "Fundusze zdefiniowanej daty (PPK)", before: "—", after: "Ustawa o PPK (Dz.U. 2018 poz. 2215) wprowadza fundusze zdefiniowanej daty do obsługi pracowniczych planów kapitałowych." },
      { date: "2023-10-01", impact: "medium", title: "Zmiany w funduszach, obligacjach i AFI", before: "—", after: "Ustawa z 14 kwietnia 2023 r. (Dz.U. 2023 poz. 825) zmieniająca m.in. ustawy o funduszach inwestycyjnych i o obligacjach." },
      { date: "2027-01-01", impact: "high", title: "Osobiste konta inwestycyjne (OKI)", before: "Brak takiego rachunku.", after: "Ustawa z 3 lipca 2026 r. o osobistych kontach inwestycyjnych (Dz.U. 2026 poz. 1098) – fundusze mogą prowadzić OKI (przepisy wchodzą w życie 1 stycznia 2027 r.)." }
    ],
    keyChanges: [
      "Z ustawy o funduszach inwestycyjnych – do kompleksowej regulacji całego rynku funduszy, w tym alternatywnych (AFI, ASI) od 2016 r.",
      "Fundusze stały się infrastrukturą systemu emerytalnego (PPK) i oszczędności detalicznych (OKI od 2027 r.).",
      "Ponad 80 nowelizacji – jedna z najczęściej zmienianych ustaw rynku kapitałowego."
    ]
  },
  {
    id: "oblig",
    name: "Obligacje",
    short: "Obligacje",
    category: "Rynek kapitałowy",
    current: { title: "Ustawa z dnia 15 stycznia 2015 r. o obligacjach", ref: "Dz.U. 2015 poz. 238", eli: "DU/2015/238", isap: "WDU20150000238", inForce: "2015-07-01" },
    lineage: [
      { title: "Ustawa z dnia 29 czerwca 1995 r. o obligacjach", ref: "Dz.U. 1995 nr 83 poz. 420", eli: "DU/1995/420", isap: "WDU19950830420", years: "1995–2015" }
    ],
    original: {
      lead: "Ustawa z 2015 r. zastąpiła ustawę z 1995 r., modernizując zasady emisji obligacji korporacyjnych i komunalnych.",
      points: [
        "Obligacja: papier wartościowy emitowany w serii, w którym emitent stwierdza, że jest dłużnikiem obligatariusza (art. 4).",
        "Obligacje mogły mieć postać dokumentu albo nie mieć jej (zapis w ewidencji prowadzonej m.in. przez KDPW).",
        "Nowe rozwiązania: obligacje wieczyste i możliwość ustanowienia zgromadzenia obligatariuszy (obligacje podporządkowane do funduszy własnych dodano później – art. 27a).",
        "Obligacje przychodowe, zamienne na akcje i z prawem pierwszeństwa."
      ]
    },
    milestones: [
      { date: "2015-07-01", impact: "high", title: "Nowa ustawa o obligacjach", before: "Ustawa z 1995 r.", after: "Nowe typy obligacji (m.in. wieczyste), zgromadzenie obligatariuszy, nowoczesne warunki emisji." },
      { date: "2019-07-01", impact: "high", title: "Obowiązkowa dematerializacja obligacji", before: "Obligacje mogły mieć formę dokumentu.", after: "Obligacje nie mogą mieć formy dokumentu i podlegają rejestracji w depozycie papierów wartościowych (art. 8; ustawa z 9 listopada 2018 r., Dz.U. 2018 poz. 2243, art. 14)." },
      { date: "2023-10-01", impact: "medium", title: "Nowelizacja z 2023 r.", before: "—", after: "Zmiany wprowadzone ustawą z 14 kwietnia 2023 r. (Dz.U. 2023 poz. 825)." },
      { date: "2025-08-07", impact: "medium", title: "Europejskie zielone obligacje", before: "—", after: "Dostosowanie do unijnych przepisów o europejskich zielonych obligacjach (ustawa z 25 czerwca 2025 r.)." }
    ],
    keyChanges: [
      "Pełna dematerializacja: od 2019 r. obligacje istnieją wyłącznie jako zapisy w depozycie.",
      "Szerszy katalog instrumentów: wieczyste, podporządkowane (do funduszy własnych banków – art. 27a), przychodowe, zamienne, partycypacyjne.",
      "Rosnąca rola regulacji UE (zielone obligacje)."
    ]
  },
  {
    id: "knf",
    name: "Nadzór nad rynkiem finansowym (KNF)",
    short: "KNF",
    category: "Rynek finansowy",
    current: { title: "Ustawa z dnia 21 lipca 2006 r. o nadzorze nad rynkiem finansowym", ref: "Dz.U. 2006 nr 157 poz. 1119", eli: "DU/2006/1119", isap: "WDU20061571119", inForce: "2006-09-19" },
    lineage: [],
    original: {
      lead: "Ustawa utworzyła Komisję Nadzoru Finansowego (art. 3) – zintegrowany organ nadzoru nad rynkiem finansowym.",
      points: [
        "KNF przejęła zadania Komisji Papierów Wartościowych i Giełd oraz Komisji Nadzoru Ubezpieczeń i Funduszy Emerytalnych.",
        "Nadzór bankowy przejęty od Komisji Nadzoru Bankowego w kolejnym etapie.",
        "Nadzór nad działalnością Komisji sprawuje Prezes Rady Ministrów."
      ]
    },
    milestones: [
      { date: "2006-09-19", impact: "high", title: "Powstanie KNF", before: "Odrębne organy: KPWiG, KNUiFE, KNB.", after: "Jeden organ nadzoru nad rynkiem finansowym." },
      { date: "2008-01-01", impact: "high", title: "Nadzór bankowy w KNF", before: "Komisja Nadzoru Bankowego przy NBP.", after: "KNF sprawuje nadzór bankowy (zob. też Prawo bankowe)." },
      { date: "2015-11-01", impact: "medium", title: "Nadzór makroostrożnościowy", before: "—", after: "Ustawa o nadzorze makroostrożnościowym nad systemem finansowym i zarządzaniu kryzysowym (Dz.U. 2015 poz. 1513)." },
      { date: "2019-01-01", impact: "high", title: "Wzmocnienie nadzoru i ochrony inwestorów", before: "—", after: "Pakiet zmian z 9 listopada 2018 r. (Dz.U. 2018 poz. 2243)." }
    ],
    keyChanges: [
      "Od nadzoru sektorowego (KPWiG, KNUiFE, KNB) do jednego zintegrowanego organu – KNF.",
      "Cel nadzoru obejmuje stabilność, przejrzystość i ochronę uczestników rynku (art. 2)."
    ]
  }
];

// Kategorie do filtrowania procesów legislacyjnych w Sejmie (bieżąca kadencja).
// Proces trafia do pierwszej pasującej kategorii; pozostałe procesy są pomijane.
window.PROCESS_CATEGORIES = [
  { id: "tax", name: "Podatki i cła", re: /podat|\bVAT\b|akcyz|ordynacj|KSeF|celn|skarbow|opłacie skarbowej/i },
  { id: "budget", name: "Budżet i finanse publiczne", re: /budżet|finansach publicznych|finansów publicznych|długu publicznego|zadłużen|dochodach jednostek|dochodów jednostek|wydatk|regionalnych izbach obrachunkowych|Najwyższej Izbie Kontroli/i },
  { id: "market", name: "Rynek finansowy i bankowość", re: /bank|kredyt|instrumentami finansowymi|instrumentów finansowych|giełd|rynku kapitałow|obligacj|funduszach inwestycyjnych|kontach inwestycyjnych|usługach płatniczych|płatnicz|kryptoaktyw|walut|Komisji Nadzoru|nadzorze nad rynkiem|ubezpiecze|emerytaln|kapitałow|praniu pieniędzy|rachunkowo|biegłych rewident|Stabilności Finansowej|makroostrożnościow/i },
  { id: "other", name: "Inne finansowe", re: /finans|opłat/i }
];

// Perspektywa inwestora: które ustawy, zmiany i projekty są istotne dla inwestora.
// Zakres: rynek kapitałowy, fundusze i oszczędzanie emerytalne, opodatkowanie
// dochodów kapitałowych, nadzór i ochrona inwestorów. Zasady obowiązujące dziś
// odsyłają do konkretnych artykułów (sprawdzonych w tekstach ujednoliconych).
window.INVESTOR = {
  laws: ["oif", "oferta", "nrk", "fi", "oblig", "knf", "ppk"],
  // kamienie milowe z innych ustaw, istotne dla inwestora (id ustawy → daty)
  related: { cit: ["2021-01-01"], bank: ["2016-10-09"] },
  notes: {
    oif: "Zasady działania domów maklerskich, giełdy i innych systemów obrotu, ochrona klienta (MiFID II) i zakaz nadużyć na rynku – czyli to, jak i gdzie inwestor kupuje instrumenty finansowe.",
    oferta: "Obowiązki informacyjne spółek publicznych, progi zawiadomień o znacznych pakietach akcji i wezwania – ochrona akcjonariuszy mniejszościowych przy przejęciach i wycofaniu z giełdy.",
    nrk: "Uprawnienia Komisji Nadzoru Finansowego do kontroli i sankcji na rynku kapitałowym.",
    fi: "Zasady działania funduszy inwestycyjnych (FIO, SFIO, FIZ, ASI) i towarzystw, a od 1 stycznia 2027 r. – osobistych kont inwestycyjnych (OKI).",
    oblig: "Prawa obligatariuszy: warunki emisji, zgromadzenie obligatariuszy, rodzaje obligacji; obligacje istnieją wyłącznie jako zapisy w depozycie.",
    knf: "Zintegrowany nadzór nad bankami, rynkiem kapitałowym, ubezpieczeniami i rynkiem emerytalnym.",
    ppk: "Długoterminowe oszczędzanie na emeryturę z wpłatami pracodawcy i dopłatami państwa.",
    "cit@2021-01-01": "Przy estońskim CIT zysk spółki jest opodatkowany dopiero przy wypłacie – ma to znaczenie dla wspólników i polityki dywidendowej.",
    "bank@2016-10-09": "W przymusowej restrukturyzacji banku (bail-in) straty mogą ponieść akcjonariusze i wierzyciele banku, w tym posiadacze jego obligacji.",
  },
  // zasady obowiązujące dziś (ustawa, artykuł, treść w skrócie)
  rules: [
    { area: "Podatki", law: "pit", art: "30a", ref: "art. 30a ust. 1", text: "19% zryczałtowanego podatku od odsetek (m.in. z lokat i obligacji), dyskonta od papierów wartościowych oraz dywidend." },
    { area: "Podatki", law: "pit", art: "30b", ref: "art. 30b ust. 1", text: "19% podatku od dochodu ze zbycia papierów wartościowych i instrumentów pochodnych, udziałów (akcji) oraz z umorzenia tytułów uczestnictwa w funduszach kapitałowych." },
    { area: "Podatki", law: "pit", art: "30b", ref: "art. 30b ust. 1a", text: "19% podatku od dochodu z odpłatnego zbycia walut wirtualnych." },
    { area: "Podatki", law: "cit", art: "22", ref: "art. 22 ust. 1", text: "19% podatku od dywidend i innych przychodów z udziału w zyskach osób prawnych (podatnicy CIT)." },
    { area: "Spółki publiczne", law: "oferta", art: "69", ref: "art. 69", text: "Obowiązek zawiadomienia KNF i spółki o osiągnięciu lub przekroczeniu progów 5, 10, 15, 20, 25, 33, 33⅓, 50, 75 i 90% głosów." },
    { area: "Spółki publiczne", law: "oferta", art: "73", ref: "art. 73", text: "Po przekroczeniu 50% głosów – wezwanie na wszystkie pozostałe akcje w ciągu 3 miesięcy." },
    { area: "Obligacje", law: "oblig", art: "8", ref: "art. 8", text: "Obligacje nie mogą mieć formy dokumentu – podlegają rejestracji w depozycie papierów wartościowych." },
    { area: "Fundusze", law: "fi", art: "14", ref: "art. 14", text: "Fundusz tworzy wyłącznie TFI – jako fundusz otwarty (FIO), specjalistyczny otwarty (SFIO) albo zamknięty (FIZ)." },
    { area: "PPK", law: "ppk", art: "27", ref: "art. 26–27", text: "Wpłata podstawowa: 2% wynagrodzenia od uczestnika i 1,5% od pracodawcy." },
    { area: "PPK", law: "ppk", art: "31", ref: "art. 31–32", text: "Dopłaty państwa: wpłata powitalna 250 zł i dopłata roczna 240 zł." },
    { area: "Nadzór", law: "nrk", art: "47a", ref: "art. 47a", text: "KNF może nałożyć karę do 20 mln zł za uniemożliwianie lub utrudnianie kontroli." },
  ],
  // projekty w Sejmie: bezpośrednio dotyczące inwestorów
  coreRe: /fundusz\w* inwestycyjn|kont\w* inwestycyjn|firm\w* inwestycyjn|usług\w* inwestycyjn|instrument\w* finansow|obroci\w* instrument|ofercie publicznej|ofert\w* publiczn|spółk\w* publiczn|giełd|rynk\w* kapitałow|obligacj|kont\w* inwestycyjn|pracownicz\w* plan\w* kapitałow|\bPPK\b|fundusz\w* emerytaln|kont\w* emerytaln|zabezpieczeni\w* emerytaln|program\w* emerytaln|kryptoaktyw|walut\w* wirtualn|dywidend|zysk\w* kapitałow|papier\w* wartościow|nadzor\w* nad rynkiem|Komisji Nadzoru Finansowego|Bankowym Funduszu Gwarancyjnym|gwarantowani\w* depozyt|listach zastawnych|finansowaniu społecznościowym|akcjonariusz/i,
  // projekty zmian podatków dochodowych – mogą wpływać na dochody kapitałowe
  taxRe: /podatku dochodowym od osób fizycznych|podatku dochodowym od osób prawnych|zryczałtowanym podatku dochodowym/i,
};
