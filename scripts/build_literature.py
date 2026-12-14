#!/usr/bin/env python3
# © 2026 Zuzanna Czernicka (https://github.com/z0zqa) · CC BY-NC 4.0, zob. LICENSE
"""
Buduje bazę literatury (strony + skorowidz + struktura rozdziałów) z publikacji w PDF
oraz łączy pojęcia ze słowników ustaw (data/kb/*.json) z fragmentami literatury.

Użycie:
  python3 scripts/build_literature.py data/lit-src/<id>.json <plik.pdf>

Plik konfiguracyjny (data/lit-src/<id>.json) zawiera metadane publikacji: tytuł, autorów,
wydawcę, rok, DOI, adres, licencję oraz przesunięcie numeracji stron (page_offset:
numer strony w druku = numer strony PDF − page_offset) i zakres stron skorowidza.

Treść publikacji jest przechowywana bez zmian (dosłownie), z podziałem na strony, i zawsze
wyświetlana z przypisem źródłowym i odnośnikiem do oryginału – zgodnie z licencją CC BY-NC-ND.
"""
import json, re, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def pdftext(pdf, first=None, last=None, layout=False):
    cmd = ["pdftotext"] + (["-layout"] if layout else []) + (["-f", str(first), "-l", str(last)] if first else []) + [pdf, "-"]
    out = subprocess.run(cmd, capture_output=True, text=True, check=True).stdout
    return re.sub(r"[\x00-\x08\x0b\x0e-\x1f\ufeff]", "", out)  # znaki sterujące z InDesign


def clean_page(text):
    lines = [l.rstrip() for l in text.split("\n")]
    # nagłówek bieżący: numer strony + tytuł rozdziału (pierwsza niepusta linia) – pomijamy
    # nagłówek bieżący: numer strony oraz tytuł rozdziału/podrozdziału w pierwszych wierszach
    for _ in range(4):
        while lines and not lines[0].strip():
            lines.pop(0)
        if lines and (re.fullmatch(r"\s*\d+\s*", lines[0]) or re.fullmatch(r"\s*(\d+(\.\d+)*\.\s+.{3,90}|Spis treści|Bibliografia|Odpowiedzi|Wstęp)\s*", lines[0])):
            lines.pop(0)
        else:
            break
    t = "\n".join(lines)
    t = re.sub(r"(\w)-\n(\w)", r"\1\2", t)          # dzielenie wyrazów na końcu wiersza
    t = re.sub(r"(\w)-\n-(\w)", r"\1-\2", t)        # „społeczno-\n-gospodarczy”
    t = re.sub(r"[ \t]+", " ", t)
    t = re.sub(r"\n{3,}", "\n\n", t)
    return t.strip()


def parse_toc(toc_text):
    """Rozdziały (z autorami) i podrozdziały ze spisu treści."""
    lines = [l.strip() for l in toc_text.split("\n") if l.strip() and l.strip() not in ("Spis treści", "SPIS TREŚCI") and not re.fullmatch(r"\d+", l.strip())]
    joined = []
    for l in lines:  # tytuł zawinięty na kolejną linię nie zaczyna się od numeru ani „Rozdział”
        if joined and not re.match(r"^(\d+\.\d|Rozdział|Wstęp|Pytania|Odpowiedzi|Bibliografia|Skorowidz)", l) and not re.search(r"\.{3,}\s*\d+$|\s\d+$", joined[-1]):
            joined[-1] += " " + l
        else:
            joined.append(l)
    flat = "\n".join(re.sub(r"(\w)- (\w)", r"\1\2", x) for x in joined)
    chapters, sections = [], []
    for m in re.finditer(r"Rozdział (\d+)\. (.+?) \(([^)]+)\)[\s.]*(\d+)\s*$", flat, re.M):
        chapters.append({"num": m.group(1), "title": m.group(2).strip(), "authors": m.group(3).strip(), "page": int(m.group(4))})
    for m in re.finditer(r"^\s*(\d+\.\d+(?:\.\d+)?)\.\s+(.+?)\s*\.{2,}\s*(\d+)\s*$", flat, re.M):
        sections.append({"num": m.group(1), "title": re.sub(r"\s+", " ", m.group(2)).strip(), "page": int(m.group(3))})
    if not chapters:  # spis treści bez „Rozdział N.” – kolejne pozycje z numerem strony
        n = 0
        for m in re.finditer(r"^(.+?)\s*\.{3,}\s*(\d+)\s*$", flat, re.M):
            title = m.group(1).strip()
            if re.match(r"^(Wstęp|Słownik|Bibliografia|Netografia|Przykładowe scenariusze)", title):
                continue
            n += 1
            chapters.append({"num": str(n), "title": title, "authors": "", "page": int(m.group(2))})
        sections = [dict(c) for c in chapters]
    return chapters, sections


def parse_glossary(text):
    """Hasła słownika publikacji: „Termin – definicja” na początku wiersza (zapisujemy tylko hasło i stronę)."""
    out = []
    for page_no, page in text:
        for l in page.split("\n"):
            m = re.match(r"^([A-ZĄĆĘŁŃÓŚŹŻ][^–]{1,70}?)\s+–\s+\S", l.strip())
            if m and not re.search(r"\d{3,}", m.group(1)):
                out.append({"term": m.group(1).strip(), "pages": [page_no]})
    return out


def parse_index(text, max_page):
    ents = []
    for l in (x.strip() for x in text.split("\n")):
        if not l or l.upper() == "SKOROWIDZ" or l == "Skorowidz" or re.fullmatch(r"[A-ZĄĆĘŁŃÓŚŹŻ]", l):
            continue
        if re.fullmatch(r"\d+", l) and int(l) > max_page:      # numer strony skorowidza
            continue
        if re.fullmatch(r"[\d,\s–-]+", l) and ents:            # kontynuacja numerów stron
            ents[-1][1] += " " + l
            continue
        if l.startswith("(") and ents and not ents[-1][1].strip():  # „(UFG) 141” – dokończenie hasła
            m = re.match(r"^(\(.*?\))\s*([\d,\s–-]*)$", l)
            if m:
                ents[-1][0] += " " + m.group(1)
                ents[-1][1] += " " + m.group(2)
                continue
        m = re.match(r"^(.*?\D)\s+(\d[\d,\s–-]*)$", l)
        if m:
            ents.append([m.group(1).strip(), m.group(2)])
        elif not re.search(r"\d", l):
            ents.append([l, ""])
    return [{"term": t, "pages": [int(x) for x in re.findall(r"\d+", p)]} for t, p in ents if re.findall(r"\d+", p)]


def stem_re(phrase):
    words = [w.lower() for w in re.findall(r"\w+", phrase) if len(w) > 2]
    roots = [w[: max(4, len(w) - 3)] if len(w) > 5 else w[: max(3, len(w) - 1)] for w in words]
    return re.compile(r"\b" + r"\w*\W+(?:\w+\W+)?".join(map(re.escape, roots)) + r"\w*", re.I) if roots else None


SENT = re.compile(r"(?<=[.!?])\s+(?=[A-ZĄĆĘŁŃÓŚŹŻ„(])")


def quote_for(text, rx, limit=360):
    flat = re.sub(r"\s+", " ", text)
    for s in SENT.split(flat):
        if rx.search(s) and 40 <= len(s) <= limit and not re.match(r"^(Rysunek|Tabela|Źródło)", s):
            return s.strip()
    return None


def main():
    cfg_path, pdf = sys.argv[1], sys.argv[2]
    cfg = json.loads(Path(cfg_path).read_text())
    off = cfg["page_offset"]
    n_pdf = int(re.search(r"Pages:\s+(\d+)", subprocess.run(["pdfinfo", pdf], capture_output=True, text=True).stdout).group(1))

    chapters, sections = parse_toc(pdftext(pdf, cfg["toc_pdf_pages"][0], cfg["toc_pdf_pages"][1]))
    index = parse_index(pdftext(pdf, cfg["index_pdf_pages"][0], cfg["index_pdf_pages"][1]), cfg["content_last_page"]) if cfg.get("index_pdf_pages") else []
    if cfg.get("glossary_pdf_pages"):
        g0, g1 = cfg["glossary_pdf_pages"]
        index += parse_glossary([(pp - off, pdftext(pdf, pp, pp)) for pp in range(g0, g1 + 1)])

    def where(page):
        ch = next((c for c in reversed(chapters) if c["page"] <= page), None)
        se = next((s for s in reversed(sections) if s["page"] <= page), None)
        if ch and se and not se["num"].startswith(ch["num"] + "."):
            se = None
        return ch, se

    pages = []
    for pdf_page in range(1, n_pdf + 1):
        printed = pdf_page - off
        if printed < cfg["content_first_page"] or printed > cfg["content_last_page"]:
            continue
        text = clean_page(pdftext(pdf, pdf_page, pdf_page))
        ch, se = where(printed)
        pages.append({"page": printed, "pdfPage": pdf_page, "chapter": ch["num"] if ch else "", "section": se["num"] if se else "", "text": text})

    lit = {k: cfg.get(k, "") for k in ("id", "title", "subtitle", "edition", "editors", "publisher", "year", "doi", "url", "license", "licenseUrl", "citation", "legal_state_note", "text_policy")}
    quotes_only = cfg.get("text_policy") == "quotes_only"
    # publikacja bez wolnej licencji: tekst służy tylko do weryfikacji cytatów i nie jest zapisywany
    stored_pages = [{**p, "text": ""} for p in pages] if quotes_only else pages
    lit.update({"chapters": chapters, "sections": sections, "index": index, "pages": stored_pages})
    out = ROOT / "data" / "lit"
    out.mkdir(parents=True, exist_ok=True)
    (out / f"{cfg['id']}.json").write_text(json.dumps(lit, ensure_ascii=False, separators=(",", ":")))

    # powiązania z pojęciami – ręcznie dobrane (data/lit-src/<id>-links.json), cytaty weryfikowane z tekstem
    by_page = {p["page"]: p for p in pages}
    links_src = Path(cfg_path).with_name(f"{cfg['id']}-links.json")
    links, n_links = {"concepts": {}, "laws": {}}, 0
    if links_src.exists():
        src = json.loads(links_src.read_text())
        for kb_id, cs in src.get("concepts", {}).items():
            kb_terms = {c["term"] for c in json.loads((ROOT / "data" / "kb" / f"{kb_id}.json").read_text())["concepts"]}
            for term, refs in cs.items():
                if term not in kb_terms:
                    raise SystemExit(f"Nieznane pojęcie w {kb_id}: {term}")
                out_refs = []
                for r in refs:
                    flat = re.sub(r"\s+", " ", by_page[r["page"]]["text"])
                    i = flat.find(r["anchor"])
                    if i < 0:
                        raise SystemExit(f"Nie znaleziono cytatu na s. {r['page']}: {r['anchor']}")
                    rest = flat[i:]
                    parts = SENT.split(rest)
                    q = " ".join(parts[: r.get("sentences", 1)]).strip()
                    q = re.sub(r"\s+\d+\.?$", "", q)  # numer kolejnego punktu listy / przypisu
                    out_refs.append({"page": r["page"], "pdfPage": by_page[r["page"]]["pdfPage"], "section": by_page[r["page"]]["section"], "quote": q, **({"note": r["note"]} if r.get("note") else {})})
                    n_links += 1
                links["concepts"].setdefault(kb_id, {})[term] = out_refs
        links["laws"] = src.get("laws", {})
    (out / f"{cfg['id']}-links.json").write_text(json.dumps(links, ensure_ascii=False, indent=1))
    idx_file = out / "index.json"
    idx = json.loads(idx_file.read_text()) if idx_file.exists() else []
    idx = [x for x in idx if x["id"] != cfg["id"]] + [{k: lit[k] for k in ("id", "title", "edition", "publisher", "year", "doi", "url", "license", "licenseUrl", "citation", "text_policy")}]
    idx_file.write_text(json.dumps(idx, ensure_ascii=False, indent=1))
    print(f"{cfg['id']}: {len(pages)} stron, {len(chapters)} rozdziałów, {len(sections)} podrozdziałów, "
          f"{len(index)} haseł skorowidza, cytatów przy pojęciach: {n_links}")


if __name__ == "__main__":
    main()
