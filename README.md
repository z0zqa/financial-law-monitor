# Polish Financial Law Monitor

*Polska wersja: [README.pl.md](README.pl.md)*

A static website that tracks how Polish financial law has evolved: public finance, taxation, the financial market and the capital market. It shows each act from its original wording through every amendment to the version in force today. It uses official data from the [Polish Sejm API](https://api.sejm.gov.pl) (ELI / ISAP) together with an editorial layer that explains what actually changed. The interface is in Polish.

![A tour of the app: the overview dashboard with legislative activity by area, an act page with its change history, the investor view, a search across all acts, an article of the Public Finance Act, the EU law view with a Commission proposal, the Sejm monitoring table and the interactive timeline of a bill](docs/tour.gif)

| Overview: legislative activity by area | Act catalogue |
| --- | --- |
| ![Overview dashboard with a stacked chart of amending acts per year by area](docs/activity.png) | ![Catalogue of 15 acts with area filter, amendment counts, activity sparklines, latest amending act and status](docs/catalog.png) |
| **Act page: change history, before → after** | **For investors** |
| ![Act page for the Public Offering Act with a two-column research layout and a timeline of reforms](docs/act-history.png) | ![Investor view with KPIs, Sejm drafts relevant to investors, upcoming changes and the tax rates on capital income in force](docs/investor.png) |
| **Search across all acts** | **Statutory text with cross-references** |
| ![Search results for "limit długu gminy" grouped by act into concepts, statutory definitions and provisions](docs/search.png) | ![Article 243 of the Public Finance Act in a reading layout with navigation and cross-references](docs/article.png) |
| **Concept with provision and literature** | **Sejm monitoring: bill and resolution drafts** |
| ![Concept page explaining the individual debt ratio, with the statutory text and a verified quotation from the literature](docs/concept.png) | ![Monitoring table of finance-related bills with stage counters, initiator and filters](docs/sejm.png) |
| **EU law behind Polish financial law** | **An EU proposal through the procedure** |
| ![EU law view: share of amendments implementing EU law, Commission proposals in progress with their procedure stage, and upcoming transposition deadlines](docs/eu.png) | ![Retail investment strategy directive: stage of the EU procedure and dated events from the Commission proposal to adoption](docs/eu-proposal.png) |
| **Legislative timeline of a bill** | **On a phone** |
| ![Interactive timeline of bill 3293: phases, dated milestones, a presidential veto and the full event detail with votes](docs/process-timeline.png) | <img src="docs/phone-timeline.png" alt="The legislative timeline as a vertical list on a phone" width="300"> |

## What it shows

- **Overview:** KPIs, the latest key reform and what is coming next, a chart of amending acts per year by area, a heatmap of amendment intensity (acts × years, from 1989 onwards) and a filterable timeline of key reforms.
- **Acts:** a catalogue of all acts (search, area filter, sorting by amendments or latest change, activity sparklines) that opens one research page per act, with:
  - its *lineage*, i.e. the earlier acts that regulated the same area (e.g. the public finance acts of 1998 → 2005 → 2009);
  - the *original state* of the law;
  - a chart of amending acts per year, with the reforms marked;
  - *milestones* shown as "before → after" comparisons;
  - a short summary of what really changed compared with the original;
  - the list of amending acts and consolidated texts.
- **Provisions and concepts** (*Przepisy i pojęcia*): a knowledge base built from the current consolidated texts:
  - 4,888 articles and 1,090 statutory definitions extracted automatically;
  - 85 key concepts explained in plain language, each shown with the exact wording of the provision it comes from;
  - search across all acts at once, which understands Polish inflection and simple synonyms (e.g. "municipality" → "local government unit");
  - an article viewer with clickable "art. N" cross-references.
- **For investors** (*Dla inwestora*): only the changes that matter to an investor – capital market, funds, PPK and retirement savings, taxation of capital income, supervision and investor protection:
  - Sejm drafts that directly concern investors, plus income-tax drafts to check for their effect on capital income;
  - what is coming next (e.g. personal investment accounts, OKI, from 1 January 2027) and the tax rates in force;
  - key rules in force today, each linked to the exact provision;
  - a before → after timeline of reforms with an act filter, and the latest amending acts fetched live.
  The Sejm view has a matching "relevant to investors" scope filter. Legal information, not investment advice.
- **EU law** (*Prawo UE*): which EU directives and regulations stand behind changes to the 15 acts, and what is coming from Brussels:
  - the share of amending acts since 2004 that implement EU law, overall and per act (39%: 331 of 845 amending acts, counting an omnibus act once);
  - 300+ EU acts (MiFID II, MAR, CRR/CRD, BRRD, UCITS, AIFMD, DORA, MiCA, the VAT directive, DAC, ATAD, Pillar 2…) with the Polish acts that implemented them and their own later amendments in the EU;
  - Commission proposals in progress (DG FISMA – financial markets, DG TAXUD – tax) with their stage in the EU procedure, the EU acts they amend and the Polish acts likely to change; each proposal has its own timeline;
  - upcoming transposition deadlines, Sejm bills flagged as implementing EU law (live), and an "EU law sources" box on every act page.
- **Literature:** academic and educational textbooks linked to concepts and acts, with verbatim quotes, page-level citations and links to the original PDF.
- **Sejm** (*Prace w Sejmie*): finance-related bill drafts and resolution drafts of the 10th term (the same data as the Sejm's "submitted drafts" lists), with:
  - initiator, area and stage filters (in progress / passed / published), kept in the URL;
  - an interactive timeline of each bill's progress: phases, dated milestones, votes with results, committee referrals and reports, documents and links to official sources, plus the full event record.
- **Journal of Laws** (*Dziennik Ustaw*): a search engine for acts by title.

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

Rebuild the EU law layer (`data/eu.json`) from the Sejm API (EU acts listed for each amending act) and CELLAR, the Publications Office database behind EUR-Lex (SPARQL endpoint at publications.europa.eu). CELLAR sends no CORS headers, so this runs at build time; Sejm API responses are cached in `data/eu-src/`:

```bash
python3 scripts/build_eu.py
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

## License

© 2026 Zuzanna Czernicka ([github.com/z0zqa](https://github.com/z0zqa)). Licensed under [Creative Commons Attribution-NonCommercial 4.0 International (CC BY-NC 4.0)](https://creativecommons.org/licenses/by-nc/4.0/). See [LICENSE](LICENSE) for the full text.

- **No commercial use.** You may not use this code or its content, or adapt them, for commercial purposes (selling it, or using it in a paid product or service). For commercial use, ask the author for written permission.
- **Credit the author.** Any use, copy or adaptation must name the author, link to the license and say whether you made changes, for example:

  > "Monitor prawa finansowego" by Zuzanna Czernicka (https://github.com/z0zqa), licensed under CC BY-NC 4.0. Changes: …

The license covers the author's own work: code, editorial content and how the data is compiled. Third-party material keeps its own terms: texts of legal acts (not subject to copyright, art. 4 of the Polish Copyright Act), EU data (© European Union, Commission reuse policy), *Finansomania* (CC BY-NC-ND 4.0), quotations from the GPW/FERK textbook (right of quotation) and the Inter and Source Serif 4 fonts (SIL OFL 1.1).
