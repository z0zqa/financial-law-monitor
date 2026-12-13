# Monitor prawa finansowego

*English version: [README.md](README.md)*

Statyczna strona analizująca zmiany w polskim prawie finansowym (finanse publiczne, podatki, rynek finansowy) na podstawie danych z [API Sejmu RP](https://api.sejm.gov.pl).

## Co pokazuje
- **Przegląd** – mapa intensywności nowelizacji (ustawy × lata) i oś czasu kluczowych reform.
- **Ustawy** – dla każdej ustawy: genealogia (poprzednie ustawy), stan pierwotny, wykres liczby aktów zmieniających w latach z zaznaczonymi reformami, kamienie milowe w układzie „było → jest”, podsumowanie najważniejszych zmian, lista aktów zmieniających i tekstów jednolitych.
- **Prace w Sejmie** – bieżące procesy legislacyjne 10. kadencji dotyczące finansów.
- **Obszary:** finanse publiczne, podatki, rynek finansowy i **rynek kapitałowy** (obrót instrumentami finansowymi, oferta publiczna i spółki publiczne, nadzór nad rynkiem kapitałowym, fundusze inwestycyjne i AFI, obligacje) – łącznie 15 ustaw.
- **Słownik** – baza wiedzy z aktualnych tekstów ujednoliconych 15 ustaw: ok. 4,9 tys. artykułów, ok. 1 tys. definicji ustawowych, 85 objaśnionych pojęć (finanse publiczne i rynek kapitałowy); wyszukiwanie we wszystkich ustawach naraz (odmiana wyrazów, synonimy), przeglądarka artykułów z klikalnymi odesłaniami „art. N”.
- **Szukaj aktu** – wyszukiwarka aktów w Dzienniku Ustaw (ELI).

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
