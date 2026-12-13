# Monitor prawa finansowego

Statyczna strona analizująca zmiany w polskim prawie finansowym (finanse publiczne, podatki, rynek finansowy) na podstawie danych z [API Sejmu RP](https://api.sejm.gov.pl).

## Co pokazuje
- **Przegląd** – mapa intensywności nowelizacji (ustawy × lata) i oś czasu kluczowych reform.
- **Ustawy** – dla każdej ustawy: genealogia (poprzednie ustawy), stan pierwotny, wykres liczby aktów zmieniających w latach z zaznaczonymi reformami, kamienie milowe w układzie „było → jest”, podsumowanie najważniejszych zmian, lista aktów zmieniających i tekstów jednolitych.
- **Prace w Sejmie** – bieżące procesy legislacyjne 10. kadencji dotyczące finansów.
- **Szukaj aktu** – wyszukiwarka aktów w Dzienniku Ustaw (ELI).

## Uruchomienie
```bash
python3 -m http.server 8000
```
i otwórz http://localhost:8000. Strona pobiera dane z `api.sejm.gov.pl` bezpośrednio w przeglądarce.

Kopia danych offline (opcjonalnie, Node 18+): `node scripts/fetch-data.mjs` → `data/cache.json`.

## Struktura
- `data/laws.js` – opracowanie redakcyjne (stan pierwotny, reformy, podsumowania) + identyfikatory ELI.
- `app.js` – pobieranie danych, wykresy (SVG), widoki.
- `styles.css`, `index.html`.

Opisy mają charakter informacyjny – wiążący jest tekst ogłoszony w Dzienniku Ustaw.
