# Polish Financial Law Monitor

*Polska wersja: [README.pl.md](README.pl.md)*

**Live site:** https://z0zqa.github.io/sejm/

A static website that tracks how Polish financial law has evolved: public finance, taxation, the financial market and the capital market. It shows each act from its original wording through every amendment to the version in force today. It uses official data from the [Polish Sejm API](https://api.sejm.gov.pl) (ELI / ISAP) together with an editorial layer that explains what actually changed. The interface is in Polish.

## What it shows

- **Overview:** a heatmap of amendment intensity (acts × years, from 1989 onwards) and a timeline of the key reforms.
- **Acts:** one page per area, with:
  - its *lineage*, i.e. the earlier acts that regulated the same area (e.g. the public finance acts of 1998 → 2005 → 2009);
  - the *original state* of the law;
  - a chart of amending acts per year, with the reforms marked;
  - *milestones* shown as "before → after" comparisons;
  - a short summary of what really changed compared with the original;
  - the list of amending acts and consolidated texts.
- **Glossary and search:** a knowledge base built from the current consolidated texts:
  - 4,888 articles and 1,090 statutory definitions extracted automatically;
  - 85 key concepts explained in plain language, each shown with the exact wording of the provision it comes from;
  - search across all acts at once, which understands Polish inflection and simple synonyms (e.g. "municipality" → "local government unit");
  - an article viewer with clickable "art. N" cross-references.
- **Literature:** academic and educational textbooks linked to concepts and acts, with verbatim quotes, page-level citations and links to the original PDF.
- **Sejm:** current legislative processes of the 10th term of the Sejm related to finance, grouped by category (taxes, budget, financial market).
- **Act search:** a search engine for acts in the *Dziennik Ustaw* (Journal of Laws).

## Areas covered (15 acts)

| Area | Acts |
|---|---|
| Public finance | Public Finance Act; Local Government Revenue Act |
| Taxes | Tax Ordinance; Personal Income Tax (PIT); Corporate Income Tax (CIT); VAT; Excise Duty |
| Financial market | Banking Law; Employee Capital Plans (PPK); Financial Market Supervision (KNF) |
| Capital market | Trading in Financial Instruments; Public Offering and Public Companies; Capital Market Supervision; Investment Funds and AIFs; Bonds |

## Sources and how reliable they are

1. **Sejm API (live).** The page fetches the amendment history and consolidated texts for each act from `api.sejm.gov.pl` in the visitor's browser. A cached copy (`data/cache.json`) is used if the API cannot be reached.
2. **Statutory texts.** The knowledge base is built from the official consolidated ("unified", type `U`) texts published through the same API.
3. **Editorial layer.** The original states, milestones and summaries were written by hand. Where possible, every date and claim was checked against the original published text and the amending acts themselves. For example:
   - the takeover-bid reform took effect on 30 May 2022;
   - mandatory dematerialisation of bonds started on 1 July 2019.

   This layer is for information only and is not legal advice. Only the text published in the *Dziennik Ustaw* is legally binding.
4. **Literature.** Each quote is checked automatically, word for word, against the source.

   | Publication | Licence | What is stored |
   |---|---|---|
   | *Finansomania. Podstawy wiedzy o finansach*, 2nd revised ed., Poznań University of Economics and Business Press, 2025 ([DOI 10.18559/978-83-8211-289-4](https://doi.org/10.18559/978-83-8211-289-4)) | CC BY-NC-ND 4.0 | full text for search, unmodified, with attribution |
   | *Giełda Papierów Wartościowych i rynek kapitałowy*, eds. M. Kachniewski, B. Majewski, P. Wasilewski, FERK & FPAKE, Warsaw 2008 | © all rights reserved | only the table of contents, glossary headwords with page numbers and short quotations (Polish quotation right, art. 29 of the Copyright Act) |

   Quotes from the 2008 book are marked as reflecting the legal state of 2008.

## Running locally

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000. There is no build step and there are no dependencies: plain HTML, CSS and JavaScript, with charts drawn as SVG.

## Updating the data

Refresh the offline copy of the Sejm data (Node 18+):

```bash
node scripts/fetch-data.mjs
```

Rebuild the knowledge base for an act from its current consolidated text. This needs `pdftotext` from poppler-utils:

```bash
python3 scripts/build_glossary.py ufp "Ustawa o finansach publicznych" DU/2009/1240
```

Rebuild a literature source:

```bash
python3 scripts/build_literature.py data/lit-src/finansomania.json <file.pdf>
```

## Project structure

- `index.html`, `styles.css`, `app.js`: the site.
- `data/laws.js`: the editorial layer (original states, milestones, summaries, ELI identifiers).
- `data/kb/`: the generated knowledge base (articles, definitions, concepts).
- `data/kb-src/`: hand-written concept explanations, linked to provisions (e.g. `"243"` or `"3 pkt 9a"`).
- `data/lit/`, `data/lit-src/`: literature data, configuration and curated quotes.
- `scripts/`: data fetching and builders.

## Adding another act

Add an entry to `data/laws.js` with its ELI identifier (you can find it in the "Szukaj aktu" tab), then run `build_glossary.py` for it. The chart, the list of amendments and the search index update automatically.
