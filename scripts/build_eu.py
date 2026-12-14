#!/usr/bin/env python3
# © 2026 Zuzanna Czernicka (https://github.com/z0zqa) · CC BY-NC 4.0, zob. LICENSE
"""
Buduje warstwę „Prawo UE” (data/eu.json): które akty Unii Europejskiej kształtują polskie ustawy
finansowe, jak zmieniają się w UE i co jest w toku w Brukseli.

Źródła (tylko oficjalne):
  1. API Sejmu (ELI): dla każdej ustawy z data/laws.js – lista aktów zmieniających, a dla każdego
     z nich pole `directives`, czyli akty UE, które dana nowelizacja wdraża lub wykonuje.
  2. CELLAR – baza danych Urzędu Publikacji UE, z której korzysta EUR-Lex (punkt SPARQL
     publications.europa.eu): tytuły, daty, obowiązywanie, terminy transpozycji, kolejne zmiany
     aktów, wnioski Komisji (DG FISMA – rynek finansowy, DG TAXUD – podatki) i przebieg procedury.

Strona jest statyczna, a CELLAR nie udostępnia nagłówków CORS, dlatego dane są pobierane tym
skryptem i zapisywane w pliku. Odpowiedzi API Sejmu są buforowane w data/eu-src/sejm-acts.json,
więc kolejne uruchomienia pobierają tylko nowe akty.

Użycie:
  python3 scripts/build_eu.py
"""
import json, re, ssl, subprocess, sys, time, urllib.parse, urllib.request
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "data" / "eu-src"
OUT = ROOT / "data" / "eu.json"
SEJM = "https://api.sejm.gov.pl"
SPARQL = "https://publications.europa.eu/webapi/rdf/sparql"
SINCE = 2004  # przystąpienie Polski do UE
PROPOSALS_SINCE = "2019-12-01"  # kadencja Komisji 2019–2024 i obecna

CTX = ssl.create_default_context()
for ca in ("/root/.ccr/ca-bundle.crt",):
    if Path(ca).exists():
        CTX.load_verify_locations(ca)

# Akty UE powoływane w nowelizacjach „przy okazji” (ochrona danych, pomoc publiczna, statystyka,
# ogólne procedury) – nie kształtują treści prawa finansowego, więc je pomijamy.
GENERIC = {
    "32016R0679", "32014R0651", "32013R1407", "32013R1408", "32014R0717", "32022R2472", "32023R2831",
    "32023R2832", "32012R0360", "32013R0549", "31997R1467", "32009R0479", "32019R0881", "32022R2065",
    "32014R0910", "32018R1724", "32016R0399", "32022R0868", "32023R2854", "32024R1689",
}

# Krótkie, powszechnie używane nazwy najważniejszych aktów (CELEX → nazwa).
SHORT = {
    "32014L0065": "MiFID II", "32014R0600": "MiFIR", "32014R0596": "MAR", "32014L0057": "MAD (sankcje karne)",
    "32017R1129": "Rozporządzenie prospektowe", "32014R1286": "PRIIPs", "32009L0065": "UCITS", "32011L0061": "AIFMD",
    "32014L0059": "BRRD", "32013L0036": "CRD IV", "32013R0575": "CRR", "32019L0878": "CRD V", "32019R0876": "CRR II",
    "32024L1619": "CRD VI", "32024R1623": "CRR III", "32019L0879": "BRRD II", "32014L0049": "DGSD",
    "32022R2554": "DORA", "32022L2556": "DORA (dyrektywa)", "32023R1114": "MiCA", "32023R1113": "TFR (przekazy, kryptoaktywa)",
    "32020R1503": "ECSP (crowdfunding)", "32014R0909": "CSDR", "32012R0648": "EMIR", "32016R1011": "BMR (wskaźniki referencyjne)",
    "32019L2034": "IFD", "32019R2033": "IFR", "32019L2162": "Dyrektywa o obligacjach zabezpieczonych", "32019R2088": "SFDR",
    "32020R0852": "Taksonomia UE", "32022L2464": "CSRD", "32017L0828": "SRD II", "32004L0109": "Dyrektywa o przejrzystości",
    "32013L0050": "Dyrektywa o przejrzystości (zmiana)", "32004L0025": "Dyrektywa w sprawie ofert przejęcia", "32003L0071": "Dyrektywa prospektowa (2003)",
    "32015L2366": "PSD2", "32009L0110": "EMD2 (pieniądz elektroniczny)", "32015L0849": "AMLD IV", "32018L0843": "AMLD V",
    "32016L2341": "IORP II", "32019R1238": "PEPP", "32015R0760": "ELTIF", "32023R0606": "ELTIF 2", "32017R1131": "MMF (fundusze rynku pieniężnego)",
    "32017R2402": "Rozporządzenie o sekurytyzacji", "32011L0085": "Ramy budżetowe (2011/85)", "32024L1265": "Ramy budżetowe (2024/1265)",
    "32024R1263": "Nowe ramy zarządzania gospodarczego", "32006L0112": "Dyrektywa VAT", "32020L0262": "Dyrektywa akcyzowa (2020/262)",
    "32011L0016": "DAC (współpraca administracyjna)", "32014L0107": "DAC2 (CRS)", "32018L0822": "DAC6 (schematy podatkowe)",
    "32021L0514": "DAC7 (platformy cyfrowe)", "32023L2226": "DAC8 (kryptoaktywa)", "32025L0872": "DAC9", "32016L1164": "ATAD",
    "32017L0952": "ATAD II", "32022L2523": "Filar 2 (globalny podatek minimalny)", "32011L0096": "Dyrektywa o spółkach dominujących i zależnych",
    "32003L0049": "Dyrektywa o odsetkach i należnościach licencyjnych", "32009L0133": "Dyrektywa o łączeniu spółek", "32017L1852": "Dyrektywa o rozstrzyganiu sporów podatkowych",
    "32025L0050": "FASTER (podatek u źródła)", "32022L0542": "Stawki VAT (2022/542)", "32020L0285": "VAT dla małych przedsiębiorstw",
    "32017L2455": "VAT e-commerce", "32018L1910": "Quick fixes VAT", "32025L0516": "ViDA (VAT w epoce cyfrowej)", "32020L0284": "CESOP (VAT, płatności)",
    "32008L0118": "Dyrektywa akcyzowa (2008/118)", "32011L0064": "Dyrektywa tytoniowa (akcyza)", "32003L0096": "Dyrektywa energetyczna (akcyza)",
    "32021L2261": "Ułatwienie dostępu do finansowania (KID UCITS)", "32021R0023": "Rozporządzenie o naprawie CCP", "32019L2177": "Pakiet ESA (dyrektywa)",
    "32019R2175": "Pakiet ESA (rozporządzenie)", "32024L2994": "EMIR 3 (dyrektywa)", "32024R2987": "EMIR 3", "32024L2811": "Listing Act (dyrektywa)",
    "32024R2809": "Listing Act", "32024L2810": "Akcje z wieloma głosami", "32024L0927": "AIFMD II", "32024R0791": "MiFIR (2024)",
    "32024L0790": "MiFID II (2024)", "32022R0858": "Pilotażowy system DLT", "32019L1160": "Transgraniczna dystrybucja funduszy",
    "32019R1156": "Transgraniczna dystrybucja funduszy (rozp.)", "32020L1504": "Crowdfunding (zmiana MiFID II)",
    "32022L2381": "Równowaga płci w zarządach spółek giełdowych", "32010R1093": "Rozporządzenie o EUNB (EBA)",
    "32010R1095": "Rozporządzenie o ESMA", "32010R1094": "Rozporządzenie o EIOPA", "32009R1060": "CRA (agencje ratingowe)",
    "32012R0236": "Krótka sprzedaż (short selling)", "32009L0138": "Solvency II", "32001R2157": "Statut spółki europejskiej (SE)",
    "32003L0006": "MAD (2003)", "31993L0006": "CAD (adekwatność kapitałowa, 1993)", "32002L0087": "FICOD (konglomeraty finansowe)",
    "32006L0048": "CRD (2006)", "32006L0049": "CAD (2006)", "32014R0537": "Badanie jednostek interesu publicznego",
    "32015R0035": "Solvency II (rozp. delegowane)", "31990L0435": "Dyrektywa o spółkach dominujących i zależnych (1990)",
    "31998L0026": "SFD (ostateczność rozrachunku)", "32001L0034": "Dyrektywa o dopuszczeniu do notowań (2001)",
    "32010R0904": "Współpraca administracyjna w VAT", "32004L0039": "MiFID I", "32006L0073": "MiFID I (wykonawcza)",
    "32007L0064": "PSD (2007)", "32009L0044": "Ostateczność rozrachunku (zmiana)", "32010L0078": "Omnibus I", "32024R1624": "AMLR", "32024L1640": "AMLD VI",
}

# Kody dziedzin EUR-Lex (katalog obowiązującego prawa UE), które uznajemy za prawo finansowe.
FIN_DOMAINS = ("0620", "09", "10", "1710", "0160", "1130")

# Typy zdarzeń procedury (CELLAR) → etykieta i faza.
EVENTS = [
    (r"^APR_R1_byCONSIL|^ADP_FRM_byCONSIL|^APR_R2_POS_CONSIL_byEP", "Ostateczne przyjęcie aktu", "adopted"),
    (r"^ADP_APPRGEN_byCONSIL", "Rada UE: podejście ogólne", "council"),
    (r"^ADP_R1_POS_byCONSIL", "Rada UE: stanowisko w pierwszym czytaniu", "council"),
    (r"^ADP_R1_POS_byEP", "Parlament Europejski: stanowisko w pierwszym czytaniu", "ep"),
    (r"^REP_R\d_byEP_CMT|^OPI_R\d_byEP_CMT", "Sprawozdanie komisji Parlamentu Europejskiego", "ep"),
    (r"AMEND.*EP", "Poprawki w Parlamencie Europejskim", "ep"),
    (r"^DEBATE_byEP|^DEC_byEP|^RJ_CMTDEC_NGTINST", "Parlament Europejski: debata i decyzje", "ep"),
    (r"^ADP_CCPOSR1CONSIL_byCOM|^ANN_POSR1CONSIL_byEP", "Przekazanie / skierowanie", "other"),
    (r"^ADP_PROPLEG_byCOM|^ADP_byCOM", "Wniosek Komisji Europejskiej", "com"),
    (r"WITHDRAW", "Wycofanie wniosku przez Komisję", "end"),
    (r"^OPI_byEESC", "Opinia Europejskiego Komitetu Ekonomiczno-Społecznego", "opinion"),
    (r"^OPI_byCOR", "Opinia Komitetu Regionów", "opinion"),
    (r"^OPI_byECB|ECB", "Opinia Europejskiego Banku Centralnego", "opinion"),
    (r"^ADP_REP_byEP_CMT", "Sprawozdanie komisji Parlamentu Europejskiego", "ep"),
    (r"ENDORSE_CMT_DEC_NGTINST|DEC_NGT_INST.*EP", "Parlament Europejski: mandat do negocjacji", "ep"),
    (r"^ADP_FIRST_READ_byEP|^ADP_POS_FIRST_READ_byEP|^VOTE_byEP|^ADP_byEP|OPI_byEP|^ADP_RES_LEG_byEP", "Parlament Europejski: głosowanie / stanowisko", "ep"),
    (r"ADP_MAND_NGT_INST.*CONSIL|GA_byCONSIL|ADP_GA", "Rada UE: mandat negocjacyjny", "council"),
    (r"^NGT_INST|TRILOG", "Negocjacje międzyinstytucjonalne (trilog)", "trilogue"),
    (r"AGR|ENDORSE_AGR|PROV_AGR", "Porozumienie Parlamentu i Rady", "trilogue"),
    (r"ADP_FIRST_READ_byCONSIL|ADP_POS_byCONSIL|ADP_ACT_byCONSIL|ADP_byCONSIL|APP_byCONSIL", "Rada UE: przyjęcie", "council"),
    (r"SIGN", "Podpisanie aktu", "adopted"),
    (r"PUB|OJ", "Publikacja w Dzienniku Urzędowym UE", "adopted"),
    (r"^DIS_byCONSIL|DELIB|^DIS_", "Rada UE: prace w grupach roboczych i COREPER", "council"),
    (r"^REF_|TABLING|ANNOUNCE|TRANS", "Przekazanie / skierowanie", "other"),
]


def log(*a):
    print(*a, file=sys.stderr, flush=True)


def http_json(url, data=None, tries=5, timeout=180):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, data=data, headers={"Accept": "application/json, application/sparql-results+json", "User-Agent": "sejm-monitor-build"})
            with urllib.request.urlopen(req, timeout=timeout, context=CTX) as r:
                return json.loads(r.read().decode("utf-8"))
        except Exception as e:  # noqa: BLE001
            if i == tries - 1:
                raise
            log(f"  ponawiam ({e})")
            time.sleep(1.5 * (i + 1))


def sparql(q):
    body = urllib.parse.urlencode({"query": q, "format": "application/sparql-results+json"}).encode()
    res = http_json(SPARQL, data=body)
    return [{k: v["value"] for k, v in b.items()} for b in res["results"]["bindings"]]


def chunks(xs, n):
    xs = list(xs)
    for i in range(0, len(xs), n):
        yield xs[i:i + n]


PFX = "PREFIX cdm: <http://publications.europa.eu/ontology/cdm#>\nPREFIX xsd: <http://www.w3.org/2001/XMLSchema#>\n"
POL = "<http://publications.europa.eu/resource/authority/language/POL>"


def laws():
    js = "global.window={};require('./data/laws.js');console.log(JSON.stringify(window.LAWS.map(l=>({id:l.id,short:l.short,eli:l.current.eli}))))"
    return json.loads(subprocess.run(["node", "-e", js], cwd=ROOT, capture_output=True, text=True, check=True).stdout)


# ---------- 1. API Sejmu: nowelizacje i wdrażane akty UE ----------
def sejm_layer(law_list):
    SRC.mkdir(parents=True, exist_ok=True)
    cache_f = SRC / "sejm-acts.json"
    cache = json.loads(cache_f.read_text()) if cache_f.exists() else {}
    per_law = {}
    for law in law_list:
        act = http_json(f"{SEJM}/eli/acts/{law['eli']}")
        refs = act.get("references") or {}
        amend = [x.get("id") for k, v in refs.items() if re.search("zmieniaj", k, re.I) for x in v]
        amend = sorted({a for a in amend if a and int(a.split("/")[1]) >= SINCE})
        per_law[law["id"]] = [law["eli"]] + amend
        log(f"{law['id']}: {len(amend)} nowelizacji od {SINCE} r.")
    todo = sorted({e for v in per_law.values() for e in v} - set(cache))
    log(f"Pobieram {len(todo)} nowych aktów z API Sejmu…")
    def one(eli):
        try:
            a = http_json(f"{SEJM}/eli/acts/{eli}", timeout=30)
            return eli, {"title": a.get("title", ""), "date": a.get("announcementDate") or a.get("promulgation") or "",
                         "inForce": a.get("entryIntoForce") or "", "directives": [{"celex": d.get("address", ""), "title": d.get("title", ""), "date": d.get("date", "")} for d in a.get("directives") or []]}
        except Exception as e:  # noqa: BLE001
            log(f"  pominięto {eli}: {e}")
            return eli, None
    with ThreadPoolExecutor(max_workers=6) as ex:
        for i, (eli, rec) in enumerate(ex.map(one, todo)):
            if rec:
                cache[eli] = rec
            if i % 100 == 99:
                cache_f.write_text(json.dumps(cache, ensure_ascii=False))
                log(f"  {i + 1}/{len(todo)}")
    cache_f.write_text(json.dumps(cache, ensure_ascii=False))
    return per_law, cache


# ---------- 2. CELLAR: metadane aktów UE ----------
def celex_meta(celexes):
    meta = {}
    for part in chunks(sorted(celexes), 40):
        vals = " ".join(f'"{c}"^^xsd:string' for c in part)
        rows = sparql(PFX + f"""
SELECT ?celex ?p ?o WHERE {{
  VALUES ?celex {{ {vals} }}
  ?w cdm:resource_legal_id_celex ?celex .
  VALUES ?p {{ cdm:work_date_document cdm:resource_legal_date_entry-into-force cdm:resource_legal_in-force
              cdm:directive_date_transposition cdm:resource_legal_is_about_concept_directory-code cdm:resource_legal_eli
              cdm:resource_legal_date_end-of-validity }}
  ?w ?p ?o .
}}""")
        for r in rows:
            m = meta.setdefault(r["celex"], {"transp": set(), "dir": set()})
            p = r["p"].split("#")[-1]
            o = r["o"]
            if p == "work_date_document": m["date"] = o[:10]
            elif p == "resource_legal_date_entry-into-force": m["eif"] = min(m.get("eif", "9999"), o[:10])
            elif p == "resource_legal_in-force": m["inForce"] = o in ("1", "true")
            elif p == "directive_date_transposition": m["transp"].add(o[:10])
            elif p == "resource_legal_is_about_concept_directory-code": m["dir"].add(o.rsplit("/", 1)[-1])
            elif p == "resource_legal_eli": m["eli"] = o
            elif p == "resource_legal_date_end-of-validity": m["end"] = o[:10]
        rows = sparql(PFX + f"""
SELECT ?celex ?title WHERE {{
  VALUES ?celex {{ {vals} }}
  ?w cdm:resource_legal_id_celex ?celex . ?e cdm:expression_belongs_to_work ?w ;
     cdm:expression_uses_language {POL} ; cdm:expression_title ?title .
}}""")
        for r in rows:
            meta.setdefault(r["celex"], {"transp": set(), "dir": set()})["title"] = r["title"]
        log(f"  CELLAR: {len(meta)} aktów")
    return meta


def amendments_of(celexes):
    """Akty UE (sektor 3), które zmieniają dane akty – od 2015 r."""
    out = defaultdict(list)
    for part in chunks(sorted(celexes), 30):
        vals = " ".join(f'"{c}"^^xsd:string' for c in part)
        rows = sparql(PFX + f"""
SELECT DISTINCT ?celex ?ac ?date ?title WHERE {{
  VALUES ?celex {{ {vals} }}
  ?w cdm:resource_legal_id_celex ?celex . ?a cdm:resource_legal_amends_resource_legal ?w ;
     cdm:resource_legal_id_celex ?ac ; cdm:work_date_document ?date .
  FILTER(STRSTARTS(STR(?ac), "3") && ?date >= "2015-01-01"^^xsd:date && !CONTAINS(STR(?ac), "R("))
  OPTIONAL {{ ?e cdm:expression_belongs_to_work ?a ; cdm:expression_uses_language {POL} ; cdm:expression_title ?title }}
}}""")
        for r in rows:
            if r["ac"][5] in "LR":
                out[r["celex"]].append({"celex": r["ac"], "date": r["date"][:10], "title": r.get("title", "")})
    for k in out:
        seen = {}
        for x in sorted(out[k], key=lambda x: x["date"]):
            seen[x["celex"]] = x
        out[k] = list(seen.values())
    return out


# ---------- 3. CELLAR: wnioski Komisji i przebieg procedury ----------
EXCLUDE_PROP = re.compile(r"\bcł|celn|taryf|prekursor|CBAM|2023/956|dekarbonizac|statystyk|rozliczeń dla Ukrainy", re.I)


def proposals():
    rows = sparql(PFX + f"""
SELECT DISTINCT ?w ?celex ?date ?svc ?rt ?com ?title WHERE {{
  ?w cdm:resource_legal_type "PC"^^xsd:string ; cdm:resource_legal_service_responsible ?svc ;
     cdm:work_has_resource-type ?rt ; cdm:work_date_document ?date ; cdm:resource_legal_id_celex ?celex .
  FILTER(STR(?svc) IN ("FISMA", "TAXUD"))
  FILTER(STRENDS(STR(?rt), "PROP_DIR") || STRENDS(STR(?rt), "PROP_REG"))
  FILTER(?date >= "{PROPOSALS_SINCE}"^^xsd:date)
  OPTIONAL {{ ?w cdm:work_id_document ?com . FILTER(STRSTARTS(STR(?com), "immc:")) }}
  ?e cdm:expression_belongs_to_work ?w ; cdm:expression_uses_language {POL} ; cdm:expression_title ?title .
}}""")
    props = {}
    for r in rows:
        if EXCLUDE_PROP.search(r["title"]):
            continue
        p = props.setdefault(r["celex"], {"celex": r["celex"], "date": r["date"][:10], "svc": r["svc"],
                                          "kind": "dyrektywa" if r["rt"].endswith("DIR") else "rozporządzenie",
                                          "title": re.sub(r"^Wniosek\s+", "", r["title"]).strip(), "uri": r["w"]})
        if r.get("com"):
            p["com"] = r["com"].replace("immc:", "").replace(" final", "")
    log(f"Wnioski Komisji: {len(props)}")
    cel = list(props)
    for part in chunks(cel, 25):
        vals = " ".join(f'"{c}"^^xsd:string' for c in part)
        # przyjęty akt
        for r in sparql(PFX + f"""
SELECT ?celex ?ac ?date WHERE {{
  VALUES ?celex {{ {vals} }}
  ?w cdm:resource_legal_id_celex ?celex . ?a ?rel ?w . VALUES ?rel {{ cdm:resource_legal_adopts_resource_legal cdm:resource_legal_completes_resource_legal }}
  ?a cdm:resource_legal_id_celex ?ac ; cdm:work_date_document ?date . FILTER(STRSTARTS(STR(?ac), "3"))
}}"""):
            props[r["celex"]]["adopted"] = {"celex": r["ac"], "date": r["date"][:10]}
        # akty, które wniosek ma zmienić
        for r in sparql(PFX + f"""
SELECT ?celex ?tc WHERE {{
  VALUES ?celex {{ {vals} }}
  ?w cdm:resource_legal_id_celex ?celex . ?w cdm:resource_legal_proposes_to_amend_resource_legal ?t . ?t cdm:resource_legal_id_celex ?tc .
}}"""):
            props[r["celex"]].setdefault("amends", set()).add(r["tc"])
        # zdarzenia procedury
        for r in sparql(PFX + f"""
SELECT DISTINCT ?celex ?type ?date WHERE {{
  VALUES ?celex {{ {vals} }}
  ?w cdm:resource_legal_id_celex ?celex ; cdm:work_part_of_dossier ?d .
  ?ev cdm:event_legal_part_of_dossier ?d ; cdm:event_legal_type ?type ; cdm:event_legal_date ?date .
}}"""):
            props[r["celex"]].setdefault("events", []).append({"type": r["type"], "date": r["date"][:10]})
        # numer procedury międzyinstytucjonalnej (np. 2023/0167)
        for r in sparql(PFX + f"""
SELECT ?celex ?same WHERE {{
  VALUES ?celex {{ {vals} }}
  ?w cdm:resource_legal_id_celex ?celex ; cdm:work_part_of_dossier ?d . ?d owl:sameAs ?same .
  FILTER(CONTAINS(STR(?same), "/resource/procedure/"))
}}""".replace("PREFIX cdm:", "PREFIX owl: <http://www.w3.org/2002/07/owl#>\nPREFIX cdm:")):
            y, n = r["same"].rsplit("/", 1)[-1].split("_")
            props[r["celex"]]["procedure"] = f"{y}/{int(n):04d}"
    return props


def event_label(t):
    for rx, label, phase in EVENTS:
        if re.search(rx, t):
            return label, phase
    return None, None


def main():
    law_list = laws()
    per_law, sejm = sejm_layer(law_list)

    # agregacja: akt UE → polskie akty wdrażające → ustawy
    eu = {}
    stats = {}
    for law in law_list:
        lid = law["id"]
        years = defaultdict(lambda: [0, 0])
        for eli in per_law[lid]:
            a = sejm.get(eli)
            if not a:
                continue
            y = int(eli.split("/")[1])
            cel = [d["celex"] for d in a["directives"] if d["celex"] and "R(" not in d["celex"] and d["celex"][0] == "3"]
            if eli != law["eli"]:
                years[y][0] += 1
                if cel:
                    years[y][1] += 1
            for c in cel:
                if c in GENERIC:
                    continue
                x = eu.setdefault(c, {"celex": c, "pl": {}})
                pl = x["pl"].setdefault(eli, {"eli": eli, "title": a["title"], "date": a["date"], "laws": []})
                if lid not in pl["laws"]:
                    pl["laws"].append(lid)
        stats[lid] = {str(y): v for y, v in sorted(years.items())}
    # unikalne akty zmieniające (nowelizacja zbiorcza zmienia kilka ustaw – liczymy ją raz)
    all_acts = {e for lid, lst in per_law.items() for e in lst[1:]}
    eu_acts = {e for e in all_acts if any(d["celex"] and d["celex"][0] == "3" and "R(" not in d["celex"] for d in sejm.get(e, {}).get("directives", []))}
    totals = {"acts": len(all_acts), "euActs": len(eu_acts)}
    log(f"Akty UE powołane w nowelizacjach: {len(eu)}")

    meta = celex_meta(eu)
    keep = {}
    for c, x in eu.items():
        m = meta.get(c, {})
        dirs = sorted(m.get("dir", []))
        if not any(d.startswith(FIN_DOMAINS) for d in dirs) and c not in SHORT:
            continue
        pls = sorted(x["pl"].values(), key=lambda p: p["date"])
        law_count = defaultdict(int)
        for p in pls:
            for l in p["laws"]:
                law_count[l] += 1
        # nowelizacje zbiorcze zmieniają wiele ustaw naraz – zostawiamy ustawy, w których akt UE
        # wdrażano co najmniej w ⅓ tylu aktach, co w ustawie najmocniej z nim związanej
        top = max(law_count.values())
        law_count = {l: n for l, n in law_count.items() if n >= max(1, top / 3)}
        keep[c] = {
            "celex": c, "short": SHORT.get(c, ""), "type": "dyrektywa" if c[5] == "L" else "rozporządzenie",
            "title": m.get("title") or next((d["title"] for p in pls for d in sejm.get(p["eli"], {}).get("directives", []) if d["celex"] == c), ""),
            "date": m.get("date", ""), "eif": m.get("eif", ""), "inForce": m.get("inForce", True),
            "transp": sorted(m.get("transp", [])), "dir": dirs, "eli": m.get("eli", ""),
            "laws": dict(sorted(law_count.items(), key=lambda kv: -kv[1])),
            "pl": [{"eli": p["eli"], "title": p["title"], "date": p["date"], "laws": p["laws"]} for p in pls],
        }
    log(f"Akty UE z zakresu prawa finansowego: {len(keep)}")

    amd = amendments_of(keep)
    for c, lst in amd.items():
        keep[c]["amendedBy"] = lst

    props = proposals()
    # uzupełnij metadane aktów, które wnioski mają zmienić, a których nie ma jeszcze w zestawie
    targets = {t for p in props.values() for t in p.get("amends", ())}
    extra = celex_meta(targets - set(keep)) if targets - set(keep) else {}
    names = {c: (keep[c]["short"] or keep[c]["title"]) for c in keep}
    for c, m in extra.items():
        names[c] = SHORT.get(c) or m.get("title", c)
    out_props = []
    for p in props.values():
        ev = []
        for e in sorted(p.get("events", []), key=lambda e: e["date"]):
            label, phase = event_label(e["type"])
            if not label:
                continue
            if ev and ev[-1]["label"] == label:  # kolejne zdarzenia tego samego rodzaju łączymy
                ev[-1]["n"] = ev[-1].get("n", 1) + (ev[-1]["to"] != e["date"])
                ev[-1]["to"] = e["date"]
                continue
            ev.append({"date": e["date"], "to": e["date"], "label": label, "phase": phase})
        withdrawn = any(e["phase"] == "end" for e in ev)
        status = "adopted" if p.get("adopted") else "withdrawn" if withdrawn else "final" if any(e["phase"] == "adopted" for e in ev) else "pending"
        amends = sorted(p.get("amends", ()))
        laws_hit = defaultdict(int)
        for t in amends:
            for l, n in keep.get(t, {}).get("laws", {}).items():
                laws_hit[l] += n
        if laws_hit:
            top = max(laws_hit.values())
            laws_hit = {l: n for l, n in laws_hit.items() if n >= top / 3}
        out_props.append({
            "celex": p["celex"], "com": p.get("com", ""), "procedure": p.get("procedure", ""), "date": p["date"],
            "svc": p["svc"], "kind": p["kind"], "title": p["title"], "status": status, "adopted": p.get("adopted"),
            "amends": [{"celex": t, "name": names.get(t, "")} for t in amends],
            "laws": [l for l, _ in sorted(laws_hit.items(), key=lambda kv: -kv[1])],
            "events": ev,
        })
    out_props.sort(key=lambda p: p["date"], reverse=True)
    unknown = sorted({e["type"] for p in props.values() for e in p.get("events", []) if not event_label(e["type"])[0]})
    if unknown:
        log("Nierozpoznane typy zdarzeń (pominięte):", ", ".join(unknown))

    data = {
        "generated": date.today().isoformat(),
        "sources": {"sejm": SEJM, "cellar": SPARQL},
        "since": SINCE,
        "stats": stats,
        "totals": totals,
        "acts": sorted(keep.values(), key=lambda a: (-len(a["pl"]), a["celex"])),
        "proposals": out_props,
    }
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    log(f"Zapisano {OUT.relative_to(ROOT)}: {len(keep)} aktów UE, {len(out_props)} wniosków Komisji ({OUT.stat().st_size // 1024} KB)")
    write_law_summary(data)


def write_law_summary(data):
    """Mały plik dla stron ustaw (ramka „Źródła w prawie UE”), żeby nie pobierać całego eu.json."""
    out = {}
    for lid, years in data["stats"].items():
        t = sum(v[0] for v in years.values())
        e = sum(v[1] for v in years.values())
        acts = sorted((a for a in data["acts"] if lid in a["laws"]), key=lambda a: -a["laws"][lid])
        pending = sum(1 for p in data["proposals"] if p["status"] == "pending" and lid in p["laws"])
        out[lid] = {"t": t, "e": e, "n": len(acts), "pending": pending,
                    "acts": [{"celex": a["celex"], "short": a["short"], "title": a["title"]} for a in acts[:6]]}
    f = ROOT / "data" / "eu-laws.json"
    f.write_text(json.dumps({"since": data["since"], "laws": out}, ensure_ascii=False, separators=(",", ":")))
    log(f"Zapisano {f.relative_to(ROOT)} ({f.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    if sys.argv[1:] == ["--summary"]:  # tylko podsumowanie z istniejącego data/eu.json
        write_law_summary(json.loads(OUT.read_text()))
        sys.exit(0)
    main()
