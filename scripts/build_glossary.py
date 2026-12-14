#!/usr/bin/env python3
# © 2026 Zuzanna Czernicka (https://github.com/z0zqa) · CC BY-NC 4.0, zob. LICENSE
"""
Buduje bazę wiedzy (artykuły + słownik pojęć) z tekstu ujednoliconego ustawy (PDF z ISAP/API Sejmu).

Użycie:
  python3 scripts/build_glossary.py <id> "<Nazwa ustawy>" <ELI ustawy pierwotnej, np. DU/2009/1240> [plik.pdf]

Bez pliku PDF skrypt pobiera z API Sejmu aktualny tekst ujednolicony (typ „U”).
Wynik: data/kb/<id>.json + wpis w data/kb/index.json (wymaga pdftotext z poppler-utils).
Kuratorowane pojęcia (opcjonalnie): data/kb-src/<id>-concepts.json
"""
import json, os, re, subprocess, sys, tempfile, urllib.request
from pathlib import Path

API = "https://api.sejm.gov.pl"

ROOT = Path(__file__).resolve().parent.parent


META = {}


def fetch_unified(eli):
    """Pobiera tekst ujednolicony (typ U) z API Sejmu; zwraca ścieżkę do pliku tymczasowego."""
    with urllib.request.urlopen(f"{API}/eli/acts/{eli}", timeout=60) as r:
        act = json.load(r)
    u = next((t for t in act.get("texts", []) if t.get("type") == "U"), None)
    if not u:
        raise SystemExit(f"{eli}: brak tekstu ujednoliconego (typ U) w API")
    META["pdf"] = f"{API}/eli/acts/{eli}/text/U/{u['fileName']}"
    fd, path = tempfile.mkstemp(suffix=".pdf")
    with urllib.request.urlopen(f"{API}/eli/acts/{eli}/text/U/{u['fileName']}", timeout=120) as r, os.fdopen(fd, "wb") as f:
        f.write(r.read())
    return path


def pdf_lines(pdf):
    txt = subprocess.run(["pdftotext", "-layout", pdf, "-"], capture_output=True, text=True, check=True).stdout
    # nagłówek „Opracowano na podstawie: t.j. Dz. U. z RRRR r. poz. N” stoi w prawej kolumnie
    segs = []
    for ln in txt.split("\f")[0].split("\n")[:20]:
        for m in re.finditer(r"\S(?:\S| {1,2}(?=\S))*", ln):  # kolumny tekstu rozdzielone ≥3 spacjami
            if m.start() >= 70:
                segs.append(m.group(0))
    right = " ".join(segs)
    m = re.search(r"Dz\. ?U\. z (\d{4}) r\.\s*poz\. (\d+(?:(?:,| i) \d+)*)", right)
    if m:
        pos = re.split(r",| i ", m.group(2))
        META["basis"] = f"Dz.U. z {m.group(1)} r. poz. {pos[0].strip()}" + (" ze zm." if len(pos) > 1 else "")
    else:
        META["basis"] = ""
    m = re.findall(r"\n\s*(\d{4}-\d{2}-\d{2})\s*\n", txt[:20000])
    META["asof"] = m[0] if m else ""
    out = []
    for page in txt.split("\f"):
        lines = page.split("\n")
        body = []
        for ln in lines:
            s = ln.strip()
            if s.startswith("©Kancelaria Sejmu") or re.fullmatch(r"\d{4}-\d{2}-\d{2}", s):
                continue
            if re.fullmatch(r"\d+\)", s):  # znacznik przypisu na dole strony – reszta strony to przypis
                break
            body.append(ln.rstrip())
        out.extend(body)
    return out


def norm_ws(s):
    s = re.sub(r"[ \t]+", " ", s)
    return s.strip()


def join_lines(lines):
    """Łączy wiersze w akapity: nowy akapit zaczyna jednostka redakcyjna (ust., pkt, lit., tiret)."""
    paras, cur = [], ""
    unit = re.compile(r"^\s*(Art\. \d+[a-z]*\.|\d+[a-z]*\.\s|\d+[a-z]*\)\s|[a-z]{1,2}\)\s|–\s|DZIAŁ |Rozdział )")
    for ln in lines:
        if not ln.strip():
            continue
        if unit.match(ln) and cur:
            paras.append(cur)
            cur = ln.strip()
        else:
            cur = (cur + " " + ln.strip()) if cur else ln.strip()
    if cur:
        paras.append(cur)
    # dzielenie wyrazów na końcu wiersza ("budże- tu") – rzadkie w tekstach Sejmu, ale obsługujemy
    return [re.sub(r"(\w)- (\w)", r"\1\2", norm_ws(p)) for p in paras]


def structure(paras):
    """Zwraca listę artykułów z przypisanym działem i rozdziałem."""
    arts, dzial, rozdz = [], "", ""
    pending = None  # oczekujemy tytułu działu/rozdziału w kolejnym akapicie
    started = False
    for p in paras:
        m_d = re.match(r"^DZIAŁ ([IVXLC]+[a-z]?)\s*(.*)$", p)
        m_r = re.match(r"^Rozdział (\d+[a-z]*)\s*(.*)$", p)
        m_a = re.match(r"^Art\. (\d+[a-z]*)\.\s*(.*)$", p)
        if m_d:
            dzial = f"Dział {m_d.group(1)}" + (f" – {m_d.group(2)}" if m_d.group(2) else "")
            pending = "d" if not m_d.group(2) else None
            rozdz = ""
            continue
        if m_r:
            rozdz = f"Rozdział {m_r.group(1)}" + (f" – {m_r.group(2)}" if m_r.group(2) else "")
            pending = "r" if not m_r.group(2) else None
            continue
        if m_a:
            started = True
            pending = None
            arts.append({"art": m_a.group(1), "dzial": dzial, "rozdzial": rozdz, "paras": [m_a.group(2)]})
            continue
        if pending and not started or (pending and len(p) < 160 and not re.match(r"^\d", p)):
            if pending == "d":
                dzial += " – " + p
            else:
                rozdz += " – " + p
            pending = None
            continue
        if arts:
            arts[-1]["paras"].append(p)
    for a in arts:
        a["text"] = "\n".join(a["paras"])
        a["repealed"] = bool(re.fullmatch(r"\(?(uchylony|pominięty)\)?\.?", a["paras"][0].strip()))
        del a["paras"]
    return arts


def clean_term(t):
    t = re.sub(r"^\d+[a-z]*\)\s*", "", t).strip(" ,;:")
    return t


LIST_START = re.compile(r"(określenia oznaczają|ilekroć\b.*\bmowa o|oznaczają|rozumie się przez)[^:]{0,80}:\s*$", re.I)
ITEM = re.compile(r"^(\d+[a-z]*)\)\s*(.{2,140}?)\s+[–-]\s+(.*)$")
UST = re.compile(r"^(\d+[a-z]*)\.\s")


def extract_definitions(arts):
    defs = []
    for a in arts:
        ref = f"art. {a['art']}"
        lines = a["text"].split("\n")
        in_list, ust = False, ""
        for i, ln in enumerate(lines):
            mu = UST.match(ln)
            if mu:
                ust = mu.group(1)
                in_list = False
            m = ITEM.match(ln)
            if LIST_START.search(ln) and not (m and (in_list or re.search(r"rozumie się przez to|oznacza to", ln))):
                in_list = True
                continue
            if m and (in_list or re.search(r"rozumie się przez to|oznacza to", ln)):
                body = re.sub(r"^(rozumie się przez to|oznacza to|oznacza):?\s*", "", m.group(3))
                j = i + 1  # kontynuacja: litery, tiret – do następnego punktu lub ustępu
                while j < len(lines) and not ITEM.match(lines[j]) and not re.match(r"^\d+[a-z]*\)", lines[j]) and not UST.match(lines[j]):
                    body += " " + lines[j]
                    j += 1
                term = re.sub(r",? o (którym|której|których) mowa.*$", "", m.group(2)).strip(" ,")
                if len(term) < 3 or term[0].isdigit():
                    continue
                defs.append({"term": term, "def": body.rstrip(";. "), "ref": f"{ref}{f' ust. {ust}' if ust else ''} pkt {m.group(1)}", "art": a["art"], "kind": "legalna"})
                continue
            # „Przez X rozumie się …”
            m = re.search(r"[Pp]rzez (.{3,120}?) rozumie się (.*)$", ln)
            if m:
                body = m.group(2)
                if body.rstrip().endswith(":"):
                    j = i + 1
                    while j < len(lines) and not UST.match(lines[j]):
                        body += " " + lines[j]
                        j += 1
                term = re.sub(r",? o (którym|której|których) mowa.*$", "", m.group(1)).strip(" ,")
                defs.append({"term": term, "def": body.rstrip(";. "), "ref": f"{ref}{f' ust. {ust}' if ust else ''}", "art": a["art"], "kind": "legalna"})
    seen, out = set(), []
    for d in defs:
        k = (d["term"].lower(), d["ref"])
        if k not in seen:
            seen.add(k)
            out.append(d)
    return out


MATH = re.compile(r"[\U0001D400-\U0001D7FF∑√∙⋅]")


def clean_formula(text):
    """pdftotext psuje wzory matematyczne – zastępujemy je odesłaniem do PDF."""
    if not MATH.search(text):
        return text
    out = []
    for para in text.split("\n"):
        if MATH.search(para):
            cut = re.split(r"według wzoru:?|wzoru:", para)[0]
            para = cut.rstrip() + " [wzór – zob. tekst ustawy w PDF]"
        out.append(para)
    return "\n".join(out)


def provision(arts_by_id, ref, defs=()):
    """'243' → cały artykuł, '5.2' → ust. 2 art. 5, '3 pkt 9a' → punkt słowniczka art. 3."""
    m = re.fullmatch(r"(\d+[a-z]*) pkt (\d+[a-z]*)", ref)
    if m:
        d = next((d for d in defs if d["art"] == m.group(1) and d["ref"].endswith(f" pkt {m.group(2)}")), None)
        if not d:
            raise SystemExit(f"Brak definicji art. {m.group(1)} pkt {m.group(2)}")
        return {"ref": d["ref"], "art": d["art"], "text": d["term"] + " – " + d["def"], "explicit": True}
    art, _, ust = ref.partition(".")
    a = arts_by_id.get(art)
    if not a:
        raise SystemExit(f"Brak art. {art} w tekście – popraw refs")
    text = a["text"]
    label = f"art. {art}"
    if ust:
        m = re.search(rf"(?:^|\n){re.escape(ust)}\.\s(.*?)(?=\n\d+[a-z]*\.\s|\Z)", text, re.S)
        if not m:
            raise SystemExit(f"Brak ust. {ust} w art. {art}")
        text = m.group(1)
        label += f" ust. {ust}"
    return {"ref": label, "art": art, "text": text}


def stem(word):
    w = word.lower()
    return w[:-2] if len(w) > 6 else w[:-1] if len(w) > 4 else w


def usage(arts, phrases, own_arts=()):
    pats = []
    for ph in phrases:
        words = [stem(w) for w in re.findall(r"\w+", ph) if len(w) > 2]
        if words:
            pats.append(re.compile(r"\b" + r"\w*\W+(?:\w+\W+)?".join(map(re.escape, words)), re.I))
    refs = [re.compile(rf"\bart\. {re.escape(x)}(?![a-z0-9])") for x in own_arts if x != "2"]
    return [a["art"] for a in arts if a["art"] not in own_arts and (any(p.search(a["text"]) for p in pats) or any(r.search(a["text"]) for r in refs))]


def main():
    kid, name, eli = sys.argv[1:4]
    pdf = sys.argv[4] if len(sys.argv) > 4 else fetch_unified(eli)
    arts = structure(join_lines(pdf_lines(pdf)))
    src = (f"t.j. {META['basis']}" if META.get("basis") else "tekst ujednolicony") + (f" (stan na {META['asof']})" if META.get("asof") else "")
    for a in arts:
        a["text"] = clean_formula(a["text"])
    defs = extract_definitions(arts)
    by_id = {a["art"]: a for a in arts}
    concepts = []
    src_file = ROOT / "data" / "kb-src" / f"{kid}-concepts.json"
    if src_file.exists():
        for c in json.loads(src_file.read_text())["concepts"]:
            provs = [provision(by_id, r, defs) for r in c["refs"]]
            # artykuł ze słowniczkiem – bierzemy tylko pasujący punkt definicji
            for pv in provs:
                if not pv.get("explicit") and any(d["art"] == pv["art"] for d in defs) and "ust." not in pv["ref"]:
                    def same(a, b):
                        sa = [w.lower()[:4] for w in re.findall(r"\w+", a) if len(w) > 2]
                        sb = [w.lower()[:4] for w in re.findall(r"\w+", b) if len(w) > 2]
                        return sa == sb
                    hit = next((d for d in defs if d["art"] == pv["art"] and any(same(x, d["term"]) for x in [c["term"]] + c["aliases"])), None)
                    if hit:
                        pv["ref"], pv["text"] = hit["ref"], hit["term"] + " – " + hit["def"]
            for pv in provs:
                pv.pop("explicit", None)
            used = usage(arts, [c["term"]] + c["aliases"], [pv["art"] for pv in provs])
            concepts.append({**c, "provisions": provs, "usedIn": used})
    pdf_url = META.get("pdf") or f"{API}/eli/acts/{eli}/text.pdf"
    kb = {"id": kid, "name": name, "source": src, "eli": eli, "pdf": pdf_url, "articles": arts, "definitions": defs, "concepts": concepts}
    outdir = ROOT / "data" / "kb"
    outdir.mkdir(parents=True, exist_ok=True)
    (outdir / f"{kid}.json").write_text(json.dumps(kb, ensure_ascii=False, separators=(",", ":")))
    idx_file = outdir / "index.json"
    idx = json.loads(idx_file.read_text()) if idx_file.exists() else []
    idx = [x for x in idx if x["id"] != kid] + [{"id": kid, "name": name, "source": src, "eli": eli, "articles": len(arts), "concepts": len(concepts), "definitions": len(defs)}]
    idx_file.write_text(json.dumps(idx, ensure_ascii=False, indent=1))
    print(f"{kid}: {len(arts)} artykułów, {len(defs)} definicji legalnych, {len(concepts)} pojęć")


if __name__ == "__main__":
    main()
