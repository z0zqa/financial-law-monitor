# Monitor prawa finansowego

*English version: [README.md](README.md)*

Statyczna strona analizująca zmiany w polskim prawie finansowym (finanse publiczne, podatki, rynek finansowy) na podstawie danych z [API Sejmu RP](https://api.sejm.gov.pl).

![Przegląd aplikacji: pulpit z aktywnością legislacyjną według obszarów, strona ustawy z historią zmian, widok dla inwestora, wyszukiwanie we wszystkich ustawach, artykuł ustawy o finansach publicznych, widok prawa UE z wnioskiem Komisji, monitoring prac Sejmu i interaktywna oś czasu projektu](docs/tour.gif)

| Przegląd: aktywność legislacyjna według obszarów | Katalog ustaw |
| --- | --- |
| ![Pulpit z wykresem aktów zmieniających rocznie według obszarów](docs/activity.png) | ![Katalog 15 ustaw z filtrem obszaru, liczbą nowelizacji, aktywnością, ostatnim aktem zmieniającym i statusem](docs/catalog.png) |
| **Strona ustawy: historia zmian „było → jest”** | **Dla inwestora** |
| ![Strona ustawy o ofercie publicznej w układzie badawczym z osią reform](docs/act-history.png) | ![Widok dla inwestora: wskaźniki, projekty w Sejmie istotne dla inwestorów, nadchodzące zmiany i obowiązujące stawki podatku od dochodów kapitałowych](docs/investor.png) |
| **Wyszukiwanie we wszystkich ustawach** | **Tekst przepisu z odesłaniami** |
| ![Wyniki dla „limit długu gminy” pogrupowane według ustawy na pojęcia, definicje i przepisy](docs/search.png) | ![Art. 243 ustawy o finansach publicznych w układzie do lektury](docs/article.png) |
| **Pojęcie z przepisem i literaturą** | **Prace w Sejmie: projekty ustaw i uchwał** |
| ![Strona pojęcia „indywidualny wskaźnik zadłużenia” z brzmieniem przepisu i cytatem z literatury](docs/concept.png) | ![Tabela monitoringu projektów z etapami, wnioskodawcą i filtrami](docs/sejm.png) |
| **Prawo UE a polskie prawo finansowe** | **Wniosek UE w procedurze** |
| ![Widok Prawo UE: udział nowelizacji wykonujących prawo UE, wnioski Komisji w toku z etapem procedury i terminy transpozycji](docs/eu.png) | ![Dyrektywa o ochronie inwestorów detalicznych: etap procedury UE i zdarzenia od wniosku Komisji do przyjęcia](docs/eu-proposal.png) |
| **Oś czasu procesu legislacyjnego** | **Na telefonie** |
| ![Interaktywna oś czasu druku 3293: fazy, daty, weto Prezydenta i szczegóły zdarzeń z głosowaniami](docs/process-timeline.png) | <img src="docs/phone-timeline.png" alt="Oś czasu procesu jako lista pionowa na telefonie" width="300"> |


## Co pokazuje
- **Przegląd** – mapa intensywności nowelizacji (ustawy × lata) i oś czasu kluczowych reform.
- **Ustawy** – katalog wszystkich ustaw (wyszukiwanie, filtr obszaru, sortowanie według liczby nowelizacji lub ostatniej zmiany, wykres aktywności), z którego otwiera się pełny przegląd ustawy: genealogia (poprzednie ustawy), stan pierwotny, wykres liczby aktów zmieniających w latach z zaznaczonymi reformami, kamienie milowe w układzie „było → jest”, podsumowanie najważniejszych zmian, lista aktów zmieniających i tekstów jednolitych.
- **Dla inwestora** – tylko zmiany istotne z perspektywy inwestora (rynek kapitałowy, fundusze, PPK i oszczędzanie emerytalne, opodatkowanie dochodów kapitałowych, nadzór i ochrona inwestorów): projekty w Sejmie bezpośrednio dotyczące inwestorów oraz projekty zmian PIT/CIT do weryfikacji, nadchodzące zmiany (np. OKI od 1.01.2027), obowiązujące stawki i zasady z odnośnikami do przepisów, oś reform „było → jest” z filtrem ustawy i ostatnie nowelizacje pobierane na żywo. W Pracach w Sejmie dostępny jest filtr zakresu „Istotne dla inwestora”. Informacje prawne, nie porada inwestycyjna.
- **Prawo UE** – które dyrektywy i rozporządzenia UE stoją za zmianami 15 ustaw i co nadchodzi z Brukseli: udział nowelizacji od 2004 r. wykonujących prawo UE (łącznie 39%: 331 z 845 aktów zmieniających, akt zbiorczy liczony raz; osobno dla każdej ustawy); ponad 300 aktów UE (MiFID II, MAR, CRR/CRD, BRRD, UCITS, AIFMD, DORA, MiCA, dyrektywa VAT, DAC, ATAD, Filar 2…) z polskimi aktami, które je wdrażały, i ich późniejszymi zmianami w UE; wnioski Komisji w toku (DG FISMA – rynek finansowy, DG TAXUD – podatki) z etapem procedury, zmienianymi aktami UE i ustawami, które mogą się zmienić – każdy z własną osią czasu; nadchodzące terminy transpozycji, projekty w Sejmie oznaczone jako wykonujące prawo UE (na żywo) oraz ramka „Źródła w prawie UE” na stronie każdej ustawy.
- **Prace w Sejmie** – bieżące procesy legislacyjne 10. kadencji dotyczące finansów.
- **Obszary:** finanse publiczne, podatki, rynek finansowy i **rynek kapitałowy** (obrót instrumentami finansowymi, oferta publiczna i spółki publiczne, nadzór nad rynkiem kapitałowym, fundusze inwestycyjne i AFI, obligacje) – łącznie 15 ustaw.
- **Przepisy i pojęcia** (dawniej „Słownik”) – baza wiedzy z aktualnych tekstów ujednoliconych 15 ustaw: ok. 4,9 tys. artykułów, ok. 1 tys. definicji ustawowych, 85 objaśnionych pojęć (finanse publiczne i rynek kapitałowy); wyszukiwanie we wszystkich ustawach naraz (odmiana wyrazów, synonimy), przeglądarka artykułów z klikalnymi odesłaniami „art. N”.
- **Dziennik Ustaw** – wyszukiwarka aktów w Dzienniku Ustaw (ELI).

## Uruchomienie
```bash
python3 -m http.server 8000
```
i otwórz http://localhost:8000. Strona pobiera dane z `api.sejm.gov.pl` bezpośrednio w przeglądarce.

Kopia danych offline (opcjonalnie, Node 18+): `NODE_USE_ENV_PROXY=1 node scripts/fetch-data.mjs` → `data/cache.json`.

Odświeżenie bazy wiedzy (pobiera aktualny tekst ujednolicony z API; wymaga `pdftotext`):
```bash
python3 scripts/build_glossary.py ufp "Ustawa o finansach publicznych" DU/2009/1240
```
Warstwa prawa UE (`data/eu.json`) z API Sejmu (akty UE wskazane przy nowelizacjach) i CELLAR – bazy Urzędu Publikacji UE, z której korzysta EUR-Lex (SPARQL, publications.europa.eu). CELLAR nie wysyła nagłówków CORS, więc dane pobiera skrypt; odpowiedzi API Sejmu są buforowane w `data/eu-src/`:
```bash
python3 scripts/build_eu.py
```
Literatura (strony, skorowidz/słownik, cytaty weryfikowane z tekstem):
```bash
python3 scripts/build_literature.py data/lit-src/finansomania.json <plik.pdf>
```
Publikacje bez wolnej licencji (`"text_policy": "quotes_only"`) są zapisywane bez treści – tylko spis treści, hasła słownika i krótkie cytaty.

Objaśnienia pojęć dopisuje się w `data/kb-src/<id>-concepts.json` (pole `refs` wskazuje przepisy, np. `"243"` albo `"5.2"` = art. 5 ust. 2).

## Struktura
- `data/kb/` – baza wiedzy (artykuły, definicje, pojęcia) generowana skryptem; `data/kb-src/` – ręczne objaśnienia pojęć.
- `data/lit/` – literatura (Finansomania, UEP 2025, CC BY-NC-ND 4.0; Giełda Papierów Wartościowych i rynek kapitałowy, FERK/FPAKE 2008 – tylko cytaty); `data/lit-src/` – konfiguracja i ręcznie dobrane cytaty.
- `data/laws.js` – opracowanie redakcyjne (stan pierwotny, reformy, podsumowania) + identyfikatory ELI.
- `app.js` – pobieranie danych, wykresy (SVG), widoki.
- `styles.css`, `index.html`.

Opisy mają charakter informacyjny – wiążący jest tekst ogłoszony w Dzienniku Ustaw.

## Licencja

© 2026 Zuzanna Czernicka ([github.com/z0zqa](https://github.com/z0zqa)). Udostępniane na licencji [Creative Commons Uznanie autorstwa – Użycie niekomercyjne 4.0 Międzynarodowe (CC BY-NC 4.0)](https://creativecommons.org/licenses/by-nc/4.0/deed.pl). Pełny tekst: [LICENSE](LICENSE).

- **Zakaz użycia komercyjnego.** Kodu i treści nie wolno wykorzystywać ani przerabiać w celach komercyjnych (sprzedaż, płatny produkt lub usługa). Na użycie komercyjne potrzebna jest pisemna zgoda autorki.
- **Obowiązek podania autorki.** Każde użycie, kopia lub przeróbka musi wskazywać autorkę, link do licencji i informację, czy wprowadzono zmiany, np.:

  > „Monitor prawa finansowego”, autorka: Zuzanna Czernicka (https://github.com/z0zqa), licencja CC BY-NC 4.0. Zmiany: …

Licencja obejmuje własną pracę autorki: kod, opracowanie redakcyjne i sposób zestawienia danych. Materiały osób trzecich zachowują swoje zasady: teksty aktów prawnych (nie są przedmiotem prawa autorskiego – art. 4 ustawy o prawie autorskim), dane UE (© Unia Europejska, zasady ponownego wykorzystania Komisji), *Finansomania* (CC BY-NC-ND 4.0), cytaty z podręcznika GPW/FERK (prawo cytatu) oraz kroje Inter i Source Serif 4 (SIL OFL 1.1).
