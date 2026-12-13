/* Monitor prawa finansowego – logika strony (bez zależności). */
(function () {
  "use strict";

  const API = "https://api.sejm.gov.pl";
  const TERM = 10; // bieżąca kadencja Sejmu
  const LAWS = window.LAWS || [];
  const THIS_YEAR = new Date().getFullYear();
  const app = document.getElementById("app");
  const statusEl = document.getElementById("source-status");
  const tooltip = document.getElementById("tooltip");

  // ---------- narzędzia ----------
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmtDate = (d) => {
    if (!d) return "–";
    const t = new Date(d);
    return isNaN(t) ? esc(d) : t.toLocaleDateString("pl-PL", { day: "numeric", month: "long", year: "numeric" });
  };
  const fmtD = (d) => {
    if (!d) return "–";
    const t = new Date(d);
    return isNaN(t) ? esc(d) : t.toLocaleDateString("pl-PL", { day: "2-digit", month: "2-digit", year: "numeric" });
  };
  const TODAY = new Date().toISOString().slice(0, 10);
  const yearOf = (d) => (d ? parseInt(String(d).slice(0, 4), 10) : null);
  const isapUrl = (id) => `https://isap.sejm.gov.pl/isap.nsf/DocDetails.xsp?id=${encodeURIComponent(id)}`;
  const eliText = (eli, fmt) => `${API}/eli/acts/${eli}/text.${fmt || "pdf"}`;
  const eliPage = (eli) => `https://eli.gov.pl/eli/${eli}/ogl`;

  // ---------- źródło danych: API na żywo → kopia lokalna (data/cache.json) ----------
  const source = { mode: "wait", cache: null, cacheTried: false };
  const memo = new Map();

  function setStatus(mode) {
    if (source.mode === "live" && mode !== "live") return; // nie degradujemy statusu po udanym połączeniu
    source.mode = mode;
    const map = {
      live: ["pill-live", "Dane na żywo · API Sejmu"],
      cache: ["pill-cache", "Kopia danych (offline)"],
      off: ["pill-off", "Brak połączenia z API – tylko opracowanie"]
    };
    const [cls, txt] = map[mode] || ["pill-wait", "Łączenie…"];
    statusEl.className = "pill " + cls;
    statusEl.textContent = txt;
  }

  async function loadCache() {
    if (source.cacheTried) return source.cache;
    source.cacheTried = true;
    try {
      const r = await fetch("data/cache.json", { cache: "no-cache" });
      if (r.ok) source.cache = await r.json();
    } catch (_) { /* brak kopii */ }
    return source.cache;
  }

  async function getJSON(path) {
    if (memo.has(path)) return memo.get(path);
    const p = (async () => {
      try {
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 15000);
        const r = await fetch(API + path, { signal: ctrl.signal, headers: { Accept: "application/json" } });
        clearTimeout(t);
        if (!r.ok) throw new Error("HTTP " + r.status);
        const j = await r.json();
        setStatus("live");
        return j;
      } catch (e) {
        const c = await loadCache();
        if (c && c[path] !== undefined) { setStatus("cache"); return c[path]; }
        setStatus("off");
        throw e;
      }
    })();
    memo.set(path, p);
    p.catch(() => memo.delete(path));
    return p;
  }

  const getAct = (eli) => getJSON(`/eli/acts/${eli}`);

  /** Z obiektu aktu ELI wyciąga listę aktów zmieniających i tekstów jednolitych. */
  function parseRefs(act) {
    const refs = (act && act.references) || {};
    const amend = [], uniform = [];
    for (const key of Object.keys(refs)) {
      const list = Array.isArray(refs[key]) ? refs[key] : [];
      if (/zmieniaj/i.test(key)) amend.push(...list);
      else if (/jednolit/i.test(key)) uniform.push(...list);
    }
    const norm = (x) => {
      const id = x.id || x.ELI || "";
      const m = /\/(\d{4})\//.exec(id);
      return { id, year: m ? +m[1] : yearOf(x.date), date: x.date || null, art: x.art || "" };
    };
    const uniq = (arr) => {
      const seen = new Set();
      return arr.map(norm).filter((x) => x.id && !seen.has(x.id) && seen.add(x.id));
    };
    const pos = (x) => +(x.id.split("/")[2] || 0);
    const byDate = (a, b) => a.year - b.year || pos(a) - pos(b);
    return { amend: uniq(amend).sort(byDate), uniform: uniq(uniform).sort(byDate) };
  }

  /** Historia nowelizacji dla całego obszaru (poprzednie ustawy + obecna). */
  async function lawHistory(law) {
    const acts = [...law.lineage.map((l) => ({ ...l, current: false })), { ...law.current, current: true }];
    const results = await Promise.allSettled(acts.map((a) => getAct(a.eli)));
    return acts.map((a, i) => {
      const r = results[i];
      if (r.status !== "fulfilled") return { ...a, ok: false, amend: [], uniform: [], act: null };
      const { amend, uniform } = parseRefs(r.value);
      return { ...a, ok: true, act: r.value, amend, uniform };
    });
  }

  // ---------- tooltip ----------
  function bindTips(root) {
    root.querySelectorAll("[data-tip]").forEach((el) => {
      el.addEventListener("mousemove", (e) => {
        tooltip.innerHTML = el.getAttribute("data-tip");
        tooltip.hidden = false;
        const x = Math.min(e.clientX + 14, window.innerWidth - tooltip.offsetWidth - 8);
        tooltip.style.left = x + "px";
        tooltip.style.top = e.clientY + 14 + "px";
      });
      el.addEventListener("mouseleave", () => (tooltip.hidden = true));
    });
  }

  // ---------- wykres słupkowy nowelizacji ----------
  function barChart(history, milestones) {
    const startYear = Math.min(...history.map((h) => yearOf(h.inForce) || +h.eli.split("/")[1]), ...milestones.map((m) => yearOf(m.date)));
    const endYear = THIS_YEAR;
    const years = [];
    for (let y = startYear; y <= endYear; y++) years.push(y);
    const palette = ["#c3cad3", "#97a3b2", "var(--navy-2)"];
    const series = history.map((h, i) => ({
      name: h.current ? "Obecna ustawa" : `Ustawa z ${h.eli.split("/")[1]} r.`,
      color: h.current ? "var(--navy-2)" : palette[i % 2],
      counts: years.map((y) => h.amend.filter((a) => a.year === y).length)
    }));
    const totals = years.map((_, i) => series.reduce((s, ser) => s + ser.counts[i], 0));
    const max = Math.max(4, ...totals);
    const W = 900, H = 280, pl = 34, pr = 10, pt = 30, pb = 30;
    const iw = W - pl - pr, ih = H - pt - pb;
    const bw = iw / years.length;
    const yScale = (v) => pt + ih - (v / max) * ih;
    const step = max <= 6 ? 1 : max <= 15 ? 2 : max <= 30 ? 5 : 10;

    let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Liczba aktów zmieniających w kolejnych latach">`;
    svg += `<g class="grid">`;
    for (let v = 0; v <= max; v += step) svg += `<line x1="${pl}" x2="${W - pr}" y1="${yScale(v)}" y2="${yScale(v)}"/>`;
    svg += `</g><g class="axis">`;
    for (let v = 0; v <= max; v += step) svg += `<text x="${pl - 6}" y="${yScale(v) + 4}" text-anchor="end">${v}</text>`;
    const labelEvery = years.length > 30 ? 5 : years.length > 15 ? 2 : 1;
    years.forEach((y, i) => {
      if (y % labelEvery === 0 || i === 0) svg += `<text x="${pl + i * bw + bw / 2}" y="${H - 10}" text-anchor="middle">${y}</text>`;
    });
    svg += `</g>`;

    // linie podziału między ustawami (wejście w życie kolejnej ustawy)
    history.forEach((h) => {
      const y = yearOf(h.inForce);
      if (!y || y < startYear) return;
      const x = pl + (y - startYear) * bw;
      svg += `<line x1="${x}" x2="${x}" y1="${pt - 8}" y2="${pt + ih}" stroke="var(--ink-3)" stroke-width=".8" stroke-dasharray="2 3"/>`;
    });

    years.forEach((y, i) => {
      let acc = 0;
      series.forEach((s) => {
        const c = s.counts[i];
        if (!c) return;
        const y0 = yScale(acc), y1 = yScale(acc + c);
        acc += c;
        const tip = `<b>${y}</b><br>${esc(s.name)}: ${c} ${c === 1 ? "akt zmieniający" : "akty/aktów zmieniających"}`;
        svg += `<rect class="bar" x="${pl + i * bw + 1}" y="${y1}" width="${Math.max(bw - 2, 1)}" height="${y0 - y1}" rx="0" fill="${s.color}" data-tip="${esc(tip)}"/>`;
      });
    });

    // znaczniki kamieni milowych
    milestones.forEach((m) => {
      const y = yearOf(m.date);
      if (y < startYear || y > endYear) return;
      const x = pl + (y - startYear) * bw + bw / 2;
      const col = m.impact === "high" ? "var(--burgundy)" : m.impact === "medium" ? "var(--green)" : "var(--ink-3)";
      const tip = `<b>${esc(fmtDate(m.date))}</b><br>${esc(m.title)}`;
      svg += `<path d="M${x} ${pt - 22} l5 6 l-5 6 l-5 -6 z" fill="${col}" style="cursor:pointer" data-tip="${esc(tip)}" data-ms="${esc(m.date)}"/>`;
    });
    svg += `</svg>`;

    const legend = series.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join("") +
      `<span><i style="background:var(--burgundy);transform:rotate(45deg) scale(.8)"></i>Kluczowa reforma</span>` +
      `<span><i style="background:var(--green);transform:rotate(45deg) scale(.8)"></i>Istotna zmiana</span>`;
    return `<div class="chart">${svg}</div><div class="legend">${legend}</div>`;
  }

  // ---------- widoki ----------
  const byCategory = () => {
    const m = new Map();
    LAWS.forEach((l) => { if (!m.has(l.category)) m.set(l.category, []); m.get(l.category).push(l); });
    return m;
  };
  const sortedMilestones = (law) => [...law.milestones].sort((a, b) => a.date.localeCompare(b.date));

  function viewOverview() {
    const all = LAWS.flatMap((l) => l.milestones.map((m) => ({ ...m, law: l })));
    const high = all.filter((m) => m.impact === "high").sort((a, b) => b.date.localeCompare(a.date));
    const past = all.filter((m) => m.date <= TODAY).sort((a, b) => b.date.localeCompare(a.date));
    const future = all.filter((m) => m.date > TODAY).sort((a, b) => a.date.localeCompare(b.date));
    const pastHigh = high.filter((m) => m.date <= TODAY);
    const cats = byCategory();
    const feedItem = (m, cls) => `<li class="${cls || ""}"><span class="d">${fmtD(m.date)}</span><div><div class="t"><a href="#/ustawa/${m.law.id}">${esc(m.title)}</a></div><div class="m">${esc(m.law.short)} · <span class="impact ${m.impact}" style="margin:0">${{ high: "kluczowa", medium: "istotna", low: "techniczna" }[m.impact]}</span></div></div></li>`;

    app.innerHTML = `
      <div class="page-head">
        <div>
          <div class="eyebrow">Przegląd</div>
          <h1>Prawo finansowe <span class="dim">w liczbach</span></h1>
          <p>${LAWS.length} ustaw w ${cats.size} obszarach – od pierwotnego brzmienia, przez kolejne nowelizacje, do stanu obecnego. Nowelizacje: API Sejmu (ELI); opis zmian: opracowanie redakcyjne.</p>
        </div>
        <div class="btns"><a class="btn" href="#/ustawy">Wszystkie ustawy</a><a class="btn" href="#/slownik">Słownik i przepisy</a></div>
      </div>
      <div class="kpis">
        <div class="kpi"><span>Monitorowane ustawy</span><b>${LAWS.length}<small>w ${cats.size} obszarach</small></b><em>${[...cats.keys()].join(" · ")}</em></div>
        <div class="kpi"><span>Akty zmieniające łącznie</span><b id="kpi-amend">…</b><em id="kpi-amend-sub">z ustawami-poprzedniczkami</em></div>
        <div class="kpi"><span>Nowelizacje w ${THIS_YEAR} r.</span><b id="kpi-year">…</b><em id="kpi-year-sub">&nbsp;</em></div>
        <div class="kpi neg"><span>Kluczowe reformy</span><b>${high.length}</b><em>${pastHigh[0] ? `ostatnia: ${esc(pastHigh[0].law.short)} · ${fmtD(pastHigh[0].date)}` : ""}</em></div>
        <div class="kpi pos"><span>Nadchodzące zmiany</span><b>${future.length}</b><em>${future[0] ? `najbliższa: ${esc(future[0].law.short)} · ${fmtD(future[0].date)}` : "brak zaplanowanych"}</em></div>
        <div class="kpi"><span>Projekty finansowe w Sejmie</span><b id="kpi-procs">…</b><em id="kpi-procs-sub">w toku, ${TERM}. kadencja</em></div>
      </div>

      <div class="grid-3">
        <div class="card">
          <h2>Ostatnie zmiany <span class="aside">wg daty wejścia w życie</span></h2>
          <ul class="feed">${past.slice(0, 7).map((m) => feedItem(m)).join("")}</ul>
        </div>
        <div class="card">
          <h2>Nadchodzące zmiany <span class="aside"><a href="#/sejm">prace w Sejmie →</a></span></h2>
          <ul class="feed">${future.map((m) => feedItem(m, "future")).join("") || `<li><span class="d">–</span><div class="t muted">Brak zaplanowanych zmian w opracowaniu.</div></li>`}</ul>
          <div class="cat-h" style="margin-top:12px">Projekty w toku – ostatnia aktywność</div>
          <ul class="feed" id="up-procs"><li><span class="d">…</span><div class="t muted">Ładowanie z API Sejmu…</div></li></ul>
        </div>
        <div class="card">
          <h2>Obszary <span class="aside">akty zmieniające</span></h2>
          <ul class="bars" id="cat-bars">${[...cats].map(([c, ls]) => `<li><span class="lbl">${esc(c)}<span class="sub">${ls.length} ${ls.length === 1 ? "ustawa" : ls.length < 5 ? "ustawy" : "ustaw"}</span></span><span class="track"><span class="fill" style="width:0"></span></span><span class="v">…</span></li>`).join("")}</ul>
          <div class="cat-h" style="margin-top:14px">Najczęściej zmieniane</div>
          <ul class="bars alt" id="top-laws"><li><span class="lbl muted">…</span><span></span><span></span></li></ul>
        </div>
      </div>

      <div class="card">
        <h2>Mapa intensywności zmian <span class="aside">akty zmieniające rocznie, łącznie z ustawami-poprzedniczkami</span></h2>
        <div id="heat"><div class="skeleton"></div></div>
      </div>
      <div class="card">
        <h2>Kluczowe reformy – oś czasu <span class="aside">${high.length} reform · „było” → „jest”</span></h2>
        <ol class="timeline">${high.map((m) => tlItem(m, true)).join("")}</ol>
      </div>`;
    renderHeatmap();
    renderOverviewProcs();
  }

  async function renderOverviewProcs() {
    const list = document.getElementById("up-procs");
    let procs;
    try { procs = await getJSON(`/sejm/term${TERM}/processes?limit=5000`); } catch (_) { procs = null; }
    if (!document.body.contains(list)) return;
    if (!Array.isArray(procs)) {
      list.innerHTML = `<li><span class="d">–</span><div class="t muted">Brak połączenia z API Sejmu.</div></li>`;
      document.getElementById("kpi-procs").textContent = "–";
      return;
    }
    const cats = window.PROCESS_CATEGORIES || [];
    const fin = procs.map((p) => ({ ...p, cat: cats.find((c) => c.re.test(p.title || "")) })).filter((p) => p.cat);
    const open = fin.filter((p) => p.passed !== true).sort((a, b) => String(b.changeDate || b.processStartDate).localeCompare(String(a.changeDate || a.processStartDate)));
    document.getElementById("kpi-procs").textContent = open.length.toLocaleString("pl-PL");
    document.getElementById("kpi-procs-sub").textContent = `w toku · ${fin.length} finansowych w ${TERM}. kadencji`;
    list.innerHTML = open.slice(0, 5).map((p) => `<li><span class="d">${fmtD(p.changeDate || p.processStartDate)}</span><div><div class="t"><a href="https://www.sejm.gov.pl/Sejm${TERM}.nsf/PrzebiegProc.xsp?nr=${encodeURIComponent(p.number)}" target="_blank" rel="noopener">${esc((p.title || "").length > 120 ? p.title.slice(0, 118) + "…" : p.title)}</a></div><div class="m">${esc(p.cat.name)} · druk nr ${esc(p.number)}</div></div></li>`).join("") || `<li><span class="d">–</span><div class="t muted">Brak projektów w toku.</div></li>`;
  }

  async function renderHeatmap() {
    const el = document.getElementById("heat");
    const histories = await Promise.all(LAWS.map((l) => lawHistory(l).catch(() => [])));
    if (!document.body.contains(el)) return;
    const okAny = histories.some((h) => h.some((a) => a.ok));
    if (!okAny) {
      el.innerHTML = offlineNote();
      document.getElementById("kpi-amend").textContent = "–";
      return;
    }
    let min = THIS_YEAR, total = 0;
    const rows = histories.map((h) => {
      const counts = {};
      h.forEach((a) => a.amend.forEach((x) => { counts[x.year] = (counts[x.year] || 0) + 1; min = Math.min(min, x.year); total++; }));
      return counts;
    });
    LAWS.forEach((l) => l.lineage.concat([l.current]).forEach((a) => (min = Math.min(min, +a.eli.split("/")[1]))));
    document.getElementById("kpi-amend").textContent = total.toLocaleString("pl-PL");
    renderOverviewBars(rows, min);
    const max = Math.max(1, ...rows.flatMap((r) => Object.values(r)));
    const years = [];
    for (let y = min; y <= THIS_YEAR; y++) years.push(y);
    const shade = (v) => (v ? `color-mix(in srgb, var(--navy-2) ${Math.round(14 + (v / max) * 86)}%, var(--surface))` : "");
    let html = `<div class="heat"><table><thead><tr><th></th>${years.map((y) => `<th class="col">${y}</th>`).join("")}</tr></thead><tbody>`;
    LAWS.forEach((l, i) => {
      html += `<tr><th class="row"><a href="#/ustawa/${l.id}">${esc(l.short)}</a></th>`;
      years.forEach((y) => {
        const v = rows[i][y] || 0;
        const st = shade(v);
        html += `<td class="cell"${st ? ` style="background:${st}"` : ""} data-tip="<b>${esc(l.short)} · ${y}</b><br>${v} akt(ów) zmieniających"></td>`;
      });
      html += `</tr>`;
    });
    html += `</tbody></table></div><div class="scale">mniej <i style="background:var(--line-2)"></i>${[0.15, 0.4, 0.7, 1].map((f) => `<i style="background:${shade(Math.ceil(f * max))}"></i>`).join("")} więcej (max ${max} w roku)</div>`;
    el.innerHTML = html;
    bindTips(el);
  }

  function renderOverviewBars(rows, min) {
    const sum = (r) => Object.values(r).reduce((a, b) => a + b, 0);
    const yr = rows.reduce((a, r) => a + (r[THIS_YEAR] || 0), 0);
    const prev = rows.reduce((a, r) => a + (r[THIS_YEAR - 1] || 0), 0);
    const ky = document.getElementById("kpi-year");
    if (ky) {
      ky.textContent = yr;
      document.getElementById("kpi-year-sub").textContent = `${THIS_YEAR - 1} r.: ${prev} · od ${min} r.`;
    }
    const catTotals = [...byCategory()].map(([c, ls]) => [c, ls.reduce((a, l) => a + sum(rows[LAWS.indexOf(l)]), 0)]);
    const cmax = Math.max(1, ...catTotals.map(([, v]) => v));
    const bars = document.getElementById("cat-bars");
    if (bars) bars.querySelectorAll("li").forEach((li, i) => {
      li.querySelector(".fill").style.width = `${(catTotals[i][1] / cmax) * 100}%`;
      li.querySelector(".v").textContent = catTotals[i][1].toLocaleString("pl-PL");
    });
    const top = LAWS.map((l, i) => [l, sum(rows[i])]).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const tmax = Math.max(1, top[0] ? top[0][1] : 1);
    const tl = document.getElementById("top-laws");
    if (tl) tl.innerHTML = top.map(([l, v]) => `<li><span class="lbl"><a href="#/ustawa/${l.id}">${esc(l.short)}</a></span><span class="track"><span class="fill" style="width:${(v / tmax) * 100}%"></span></span><span class="v">${v}</span></li>`).join("");
  }

  function offlineNote() {
    return `<div class="notice">Nie udało się pobrać danych z <b>api.sejm.gov.pl</b> (brak połączenia lub blokada przeglądarki). Opracowanie redakcyjne poniżej jest dostępne, a wykresy pojawią się po odświeżeniu, gdy API będzie osiągalne. Możesz też wygenerować kopię danych skryptem <code>scripts/fetch-data.mjs</code>.</div>`;
  }

  function tlItem(m, withLaw) {
    return `<li class="tl-item ${m.impact}" id="ms-${esc(m.date)}">
      <div class="tl-date">${fmtD(m.date)}${withLaw ? `<a href="#/ustawa/${m.law.id}">${esc(m.law.short)}</a>` : ""}<span class="impact ${m.impact}">${{ high: "kluczowa", medium: "istotna", low: "techniczna" }[m.impact]}</span></div>
      <div class="tl-title">${esc(m.title)}</div>
      <div class="diff">
        <div class="before"><span class="lbl">Było</span>${esc(m.before)}</div>
        <div class="arrow">→</div>
        <div class="after"><span class="lbl">Jest</span>${esc(m.after)}</div>
      </div>
    </li>`;
  }

  function lawList(activeId) {
    let html = `<aside class="law-list" aria-label="Lista ustaw">`;
    for (const [cat, laws] of byCategory()) {
      html += `<h4>${esc(cat)}</h4>` + laws.map((l) => `<a href="#/ustawa/${l.id}" class="${l.id === activeId ? "active" : ""}">${esc(l.name)}</a>`).join("");
    }
    return html + `</aside>`;
  }

  function viewLaw(id) {
    const law = LAWS.find((l) => l.id === id) || LAWS[0];
    const ms = sortedMilestones(law);
    const c = law.current;
    const lineageHtml = [...law.lineage, { ...c, years: `od ${yearOf(c.inForce)}`, cur: true }]
      .map((a) => `<div class="lin-node ${a.cur ? "current" : ""}"><b>${esc(a.years)}</b>${esc(a.title)}<div class="muted small">${esc(a.ref)}</div></div>`)
      .join(`<div class="lin-arrow">→</div>`);

    app.innerHTML = `
      <div class="laws-layout">
        ${lawList(law.id)}
        <div>
          <div class="card doc-head">
            <div class="law-head">
              <div>
                <div class="eyebrow">Akt prawny · ${esc(law.category)}</div>
                <h1>${esc(law.name)}</h1>
                <p class="doc-title">${esc(c.title)}</p>
              </div>
              <div class="btns">
                <a class="btn" href="#/slownik/${law.id}">Słownik i przepisy</a>
                <a class="btn" id="btn-uniform" href="#" hidden target="_blank" rel="noopener">Tekst jednolity ↗</a>
                <a class="btn" href="${eliText(c.eli, "pdf")}" target="_blank" rel="noopener">Tekst pierwotny ↗</a>
                <a class="btn" href="${isapUrl(c.isap)}" target="_blank" rel="noopener">ISAP ↗</a>
              </div>
            </div>
            <dl class="meta-grid">
              <div><dt>Publikacja</dt><dd>${esc(c.ref)}</dd></div>
              <div><dt>ELI</dt><dd>${esc(c.eli)}</dd></div>
              <div><dt>Wejście w życie</dt><dd>${fmtD(c.inForce)}</dd></div>
              <div><dt>Status</dt><dd id="law-status">…</dd></div>
              <div><dt>Nowelizacje</dt><dd id="law-amend">…</dd></div>
              <div><dt>Ostatni akt zmieniający</dt><dd id="law-last">…</dd></div>
            </dl>
            ${law.lineage.length ? `<h2>Genealogia regulacji <span class="aside">${law.lineage.length + 1} kolejne ustawy</span></h2><div class="lineage">${lineageHtml}</div>` : ""}
          </div>

          <div class="card">
            <h2>Wykres zmian <span class="aside">akty zmieniające rocznie · romb = opisana reforma (kliknij)</span></h2>
            <div id="chart"><div class="skeleton"></div></div>
            <div id="chart-stats" class="kpis compact"></div>
          </div>

          <div class="grid-2" style="margin-bottom:16px">
            <div class="card summary-box">
              <h2>Co się naprawdę zmieniło <span class="aside">stan pierwotny → obecny</span></h2>
              <ol>${law.keyChanges.map((k) => `<li>${esc(k)}</li>`).join("")}</ol>
            </div>
            <div class="card">
              <h2>Punkt wyjścia: stan pierwotny <span class="aside">${fmtD(c.inForce)}</span></h2>
              <p>${esc(law.original.lead)}</p>
              <ul class="points">${law.original.points.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>
            </div>
          </div>

          <div class="card">
            <h2>Historia zmian <span class="aside">${ms.length} kamieni milowych · − było / + jest</span></h2>
            <ol class="timeline">${ms.map((m) => tlItem(m, false)).join("")}</ol>
          </div>

          <div id="lit-card"></div>

          <div class="card">
            <h2>Akty zmieniające i teksty jednolite</h2>
            <div id="amend-list"><p class="muted">Ładowanie z API Sejmu…</p></div>
          </div>
        </div>
      </div>`;
    renderLawData(law, ms);
    renderLawLit(law);
  }

  async function renderLawLit(law) {
    const el = document.getElementById("lit-card");
    const lits = await loadLit();
    if (!document.body.contains(el)) return;
    const blocks = lits.map((l) => {
      const nums = (l.links.laws || {})[law.id] || [];
      if (!nums.length) return "";
      const items = nums.map((n) => {
        const se = litSection(l, n);
        if (!se) return "";
        const next = l.sections[l.sections.indexOf(se) + 1];
        const end = next ? Math.max(se.page, next.page - 1) : se.page;
        const ch = litChapter(l, se.page);
        return `<li>${litLink(l, se.page, `${esc(se.num)}. ${esc(se.title)}`)} <span class="muted small">s. ${se.page}${end > se.page ? `–${end}` : ""}${ch ? ` · ${esc(ch.authors)}` : ""}</span></li>`;
      }).join("");
      return `<p class="small"><b>${esc(l.title)}</b>${l.editors ? `, ${esc(l.editors)}` : ""} (${esc(l.publisher)}, ${l.year})</p><ul class="points">${items}</ul><p class="muted small">${litLicense(l)}</p>`;
    }).join("");
    el.innerHTML = blocks ? `<div class="card"><h2>Do poczytania – teoria i kontekst</h2><p class="muted small">Rozdziały bezpłatnie dostępnych publikacji naukowych i edukacyjnych, które objaśniają ten obszar od strony ekonomicznej. Podręcznik opisuje mechanizmy ogólnie – w kwestiach szczegółowych wiążący jest aktualny tekst ustawy.</p>${blocks}</div>` : "";
  }

  async function renderLawData(law, ms) {
    const chartEl = document.getElementById("chart");
    const listEl = document.getElementById("amend-list");
    const history = await lawHistory(law);
    if (!document.body.contains(chartEl)) return;
    if (!history.some((h) => h.ok)) {
      chartEl.innerHTML = offlineNote();
      listEl.innerHTML = `<p class="muted">Lista dostępna po połączeniu z API. Pełną historię zobaczysz też w <a href="${isapUrl(law.current.isap)}" target="_blank" rel="noopener">ISAP</a>.</p>`;
      return;
    }
    chartEl.innerHTML = barChart(history, ms);
    bindTips(chartEl);
    chartEl.querySelectorAll("[data-ms]").forEach((p) =>
      p.addEventListener("click", () => {
        const t = document.getElementById("ms-" + p.getAttribute("data-ms"));
        if (t) t.scrollIntoView({ behavior: "smooth", block: "center" });
      })
    );

    const cur = history.find((h) => h.current);
    const allAmend = history.flatMap((h) => h.amend);
    const perYear = {};
    allAmend.forEach((a) => (perYear[a.year] = (perYear[a.year] || 0) + 1));
    const peak = Object.entries(perYear).sort((a, b) => b[1] - a[1])[0];
    const last5 = allAmend.filter((a) => a.year > THIS_YEAR - 5).length;
    document.getElementById("chart-stats").innerHTML = `
      <div class="kpi"><span>Nowelizacje obecnej ustawy</span><b>${cur.amend.length}</b></div>
      <div class="kpi"><span>Łącznie z poprzedniczkami</span><b>${allAmend.length}</b></div>
      <div class="kpi"><span>Rok z największą liczbą zmian</span><b>${peak ? peak[0] : "–"}${peak ? `<small>${peak[1]} aktów</small>` : ""}</b></div>
      <div class="kpi"><span>Ostatnie 5 lat</span><b>${last5}</b></div>
      <div class="kpi"><span>Teksty jednolite</span><b>${cur.uniform.length}</b></div>`;

    if (cur.act) {
      const a = cur.act;
      const cls = /uchyl|wygas/i.test(a.status || "") ? "off" : "ok";
      document.getElementById("law-status").innerHTML = a.status ? `<span class="status ${cls}">${esc(a.status)}</span>` : "–";
    }
    document.getElementById("law-amend").textContent = `${cur.amend.length}${allAmend.length > cur.amend.length ? ` (łącznie ${allAmend.length})` : ""}`;
    const lastAm = cur.amend[cur.amend.length - 1];
    document.getElementById("law-last").textContent = lastAm ? `${lastAm.id.replace(/\//g, " ")}` : "–";
    const lastUniform = cur.uniform[cur.uniform.length - 1];
    if (lastUniform) {
      const b = document.getElementById("btn-uniform");
      b.href = eliText(lastUniform.id, "pdf");
      b.textContent = `Tekst jednolity ${lastUniform.year} ↗`;
      b.hidden = false;
    }

    // tabela aktów zmieniających – najnowsze najpierw; tytuły dociągamy dla ostatnich 15
    const recent = [...cur.amend].reverse();
    listEl.innerHTML = `
      <details open><summary>Akty zmieniające obecną ustawę (${cur.amend.length})</summary>
        <div class="scroll"><table><thead><tr><th>Rok</th><th>Akt</th><th>Tytuł</th></tr></thead><tbody>
        ${recent.map((r, i) => `<tr><td class="num">${r.year || ""}</td><td class="num"><a href="${eliText(r.id, "pdf")}" target="_blank" rel="noopener">${esc(r.id.replace(/\//g, " "))}</a></td><td data-title="${i < 15 ? esc(r.id) : ""}">${i < 15 ? '<span class="muted">…</span>' : `<a href="${eliPage(r.id)}" target="_blank" rel="noopener" class="muted">ELI ↗</a>`}</td></tr>`).join("")}
        </tbody></table></div>
      </details>
      ${cur.uniform.length ? `<details><summary>Teksty jednolite (${cur.uniform.length})</summary><ul>${[...cur.uniform].reverse().map((u) => `<li><a href="${eliText(u.id, "pdf")}" target="_blank" rel="noopener">${esc(u.id)}</a> (${u.year})</li>`).join("")}</ul></details>` : ""}
      ${history.filter((h) => !h.current).map((h) => `<details><summary>Ustawa z ${h.eli.split("/")[1]} r. – ${h.amend.length} nowelizacji</summary><p class="small">${esc(h.title)} · <a href="${isapUrl(h.isap)}" target="_blank" rel="noopener">ISAP ↗</a></p></details>`).join("")}`;

    listEl.querySelectorAll("td[data-title]").forEach(async (td) => {
      const id = td.getAttribute("data-title");
      if (!id) return;
      try {
        const a = await getAct(id);
        td.textContent = a.title || "";
      } catch (_) { td.innerHTML = `<a href="${eliPage(id)}" target="_blank" rel="noopener">ELI ↗</a>`; }
    });
  }

  async function viewSejm() {
    app.innerHTML = `
      <div class="page-head"><div>
        <div class="eyebrow">Prace w Sejmie · ${TERM}. kadencja</div>
        <h1>Co się teraz zmienia</h1>
        <p>Procesy legislacyjne dotyczące finansów, podatków, budżetu i rynku finansowego, wyfiltrowane z API Sejmu. Tytuł prowadzi do przebiegu procesu na stronie Sejmu.</p>
      </div></div>
      <div class="card">
        <div class="search-row">
          <input type="search" id="proc-q" placeholder="Filtruj, np. VAT, KSeF, budżet, kryptoaktywa…" aria-label="Filtruj procesy">
          <select id="proc-cat" aria-label="Kategoria"><option value="">Wszystkie kategorie</option>${window.PROCESS_CATEGORIES.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join("")}</select>
          <select id="proc-status" aria-label="Status"><option value="">Wszystkie</option><option value="open">W toku</option><option value="passed">Uchwalone</option></select>
          <select id="proc-sort" aria-label="Sortowanie"><option value="change">Ostatnio zmieniane</option><option value="start">Najnowsze projekty</option></select>
        </div>
        <div id="procs"><div class="skeleton"></div></div>
      </div>`;
    let procs;
    try {
      procs = await getJSON(`/sejm/term${TERM}/processes?limit=5000`);
    } catch (_) {
      document.getElementById("procs").innerHTML = offlineNote();
      return;
    }
    const cats = window.PROCESS_CATEGORIES;
    const fin = (Array.isArray(procs) ? procs : [])
      .map((p) => ({ ...p, cat: cats.find((c) => c.re.test(p.title || "")) }))
      .filter((p) => p.cat);
    const render = () => {
      const q = document.getElementById("proc-q").value.trim().toLowerCase();
      const sort = document.getElementById("proc-sort").value;
      const cat = document.getElementById("proc-cat").value;
      const st = document.getElementById("proc-status").value;
      const list = fin
        .filter((p) => !q || (p.title || "").toLowerCase().includes(q) || String(p.number).includes(q))
        .filter((p) => !cat || p.cat.id === cat)
        .filter((p) => !st || (st === "passed" ? p.passed === true : p.passed !== true))
        .sort((a, b) => String(sort === "start" ? b.processStartDate : b.changeDate || b.processStartDate).localeCompare(String(sort === "start" ? a.processStartDate : a.changeDate || a.processStartDate)));
      document.getElementById("procs").innerHTML =
        `<p class="muted small">${list.length} z ${fin.length} procesów finansowych (spośród ${procs.length} w kadencji).</p>` +
        list.slice(0, 150).map((p) => `
          <div class="proc">
            <a class="proc-title" href="https://www.sejm.gov.pl/Sejm${TERM}.nsf/PrzebiegProc.xsp?nr=${encodeURIComponent(p.number)}" target="_blank" rel="noopener">${esc(p.title)}</a>
            <div class="proc-meta"><span class="tag">${esc(p.cat.name)}</span> Druk nr ${esc(p.number)} · wpłynął ${fmtDate(p.processStartDate || p.documentDate)}${p.changeDate ? ` · ostatnia zmiana ${fmtDate(p.changeDate)}` : ""}${p.documentType ? ` · ${esc(p.documentType)}` : ""}${p.passed === true ? ` · <span class="status ok">uchwalony</span>` : ` · <span class="status">w toku</span>`}${p.ELI ? ` · <a href="${eliText(p.ELI, "pdf")}" target="_blank" rel="noopener">${esc(p.displayAddress || p.ELI)} ↗</a>` : ""}</div>
          </div>`).join("");
    };
    document.getElementById("proc-q").addEventListener("input", render);
    ["proc-sort", "proc-cat", "proc-status"].forEach((id) => document.getElementById(id).addEventListener("change", render));
    render();
  }

  function viewSearch() {
    app.innerHTML = `
      <div class="page-head"><div>
        <div class="eyebrow">Szukaj aktu · Dziennik Ustaw</div>
        <h1>Wyszukiwarka aktów prawnych</h1>
        <p>Przeszukaj Dziennik Ustaw po tytule (API ELI) – np. aby dodać kolejne ustawy finansowe do analizy.</p>
      </div></div>
      <div class="card">
        <form class="search-row" id="sform">
          <input type="search" id="sq" placeholder="np. rachunkowości, kryptoaktywów, BFG" required aria-label="Tytuł aktu">
          <select id="stype" aria-label="Typ aktu"><option value="Ustawa">Ustawy</option><option value="Rozporządzenie">Rozporządzenia</option><option value="">Wszystkie</option></select>
          <button class="btn" type="submit">Szukaj</button>
        </form>
        <div id="sres"></div>
      </div>`;
    document.getElementById("sform").addEventListener("submit", async (e) => {
      e.preventDefault();
      const out = document.getElementById("sres");
      out.innerHTML = `<div class="skeleton" style="height:80px"></div>`;
      const params = new URLSearchParams({ publisher: "DU", title: document.getElementById("sq").value.trim(), limit: "50" });
      const t = document.getElementById("stype").value;
      if (t) params.set("type", t);
      try {
        const r = await getJSON(`/eli/acts/search?${params}`);
        const items = (r && r.items) || [];
        out.innerHTML = items.length
          ? `<table><thead><tr><th>Rok</th><th>Tytuł</th><th>Status</th><th></th></tr></thead><tbody>${items
              .map((a) => `<tr><td class="num">${a.year}</td><td>${esc(a.title)}</td><td class="small">${esc(a.status || "")}</td><td class="num"><a href="${eliText(a.ELI, "pdf")}" target="_blank" rel="noopener">PDF ↗</a></td></tr>`)
              .join("")}</tbody></table>`
          : `<p class="muted">Brak wyników.</p>`;
      } catch (_) {
        out.innerHTML = offlineNote();
      }
    });
  }

  function viewMethod() {
    app.innerHTML = `
      <div class="page-head"><div>
        <div class="eyebrow">Metodologia</div>
        <h1>Źródła danych i ograniczenia</h1>
      </div></div>
      <div class="card">
        <h2>Dwie warstwy danych</h2>
        <p><b>1. Dane z API Sejmu (na żywo).</b> Dla każdej ustawy strona pobiera z <code>api.sejm.gov.pl/eli/acts/…</code> listę aktów zmieniających i tekstów jednolitych. Wykresy liczą akty zmieniające według roku ich ogłoszenia (z identyfikatora ELI, np. <code>DU/2023/1270</code>). Panel „Prace w Sejmie” korzysta z <code>/sejm/term${TERM}/processes</code> i filtruje procesy słowami kluczowymi.</p>
        <p><b>2. Opracowanie redakcyjne.</b> Stan pierwotny, kamienie milowe z porównaniem „było → jest” i podsumowania najważniejszych zmian zostały przygotowane ręcznie (plik <code>data/laws.js</code>). Mają charakter informacyjny i warto je weryfikować z tekstem w ISAP.</p>
        <p><b>3. Baza wiedzy (zakładka „Słownik”).</b> Aktualne teksty ujednolicone ustaw (typ „U” w API, ten sam plik co w ISAP) są dzielone na działy, rozdziały i artykuły (<code>scripts/build_glossary.py</code>). Automatycznie wyodrębniane są definicje ustawowe („Ilekroć w ustawie jest mowa o…”, „Użyte w ustawie określenia oznaczają…”, „Przez … rozumie się…”). Dla ustawy o finansach publicznych dodano ręcznie opracowane objaśnienia kluczowych pojęć – brzmienie przepisu przy każdym pojęciu pochodzi wprost z tekstu ustawy. Wyszukiwarka rozumie odmianę wyrazów i proste synonimy (np. „gmina” → „jednostka samorządu terytorialnego”, „ulga” → „odliczenie”).</p>
        <p><b>4. Literatura.</b> Publikacje naukowe w otwartym dostępie są dzielone na strony (z numeracją wydania drukowanego) wraz ze skorowidzem i strukturą rozdziałów (<code>scripts/build_literature.py</code>). Przy pojęciach pokazywane są krótkie cytaty z dokładnym przypisem i odnośnikiem do oryginału; każdy cytat jest automatycznie sprawdzany co do słowa z tekstem publikacji. Tekst nie jest modyfikowany ani streszczany. Obecnie: <i>Finansomania. Podstawy wiedzy o finansach</i>, wyd. 2 zm., Wydawnictwo UEP, Poznań 2025 (<a href="https://doi.org/10.18559/978-83-8211-289-4" target="_blank" rel="noopener">DOI 10.18559/978-83-8211-289-4</a>), licencja <a href="https://creativecommons.org/licenses/by-nc-nd/4.0/deed.pl" target="_blank" rel="noopener">CC BY-NC-ND 4.0</a> – przechowywany jest pełny tekst do wyszukiwania. Druga publikacja: <i>Giełda Papierów Wartościowych i rynek kapitałowy</i>, red. M. Kachniewski, B. Majewski, P. Wasilewski, FERK i FPAKE, Warszawa 2008 – bez wolnej licencji, dlatego w serwisie są tylko jej spis treści, hasła słownika z numerami stron i krótkie cytaty (prawo cytatu); stan prawny z 2008 r. jest przy każdym cytacie zaznaczony.</p>
        <h2>Ograniczenia</h2>
        <ul class="points">
          <li>Jeden akt zmieniający może wprowadzać drobną poprawkę albo całą reformę – liczba nowelizacji mierzy <i>częstotliwość</i>, a nie <i>wagę</i> zmian. Wagę oddają oznaczenia reform (romby) i opisy.</li>
          <li>Wiele zmian w prawie finansowym wchodzi „bokiem” – przez ustawy okołobudżetowe, specustawy (np. covidowe) czy bezpośrednio stosowane rozporządzenia UE.</li>
          <li>Podręcznik opisuje stan prawny z chwili wydania i często upraszcza (np. art. 243 UFP) – tam, gdzie to istotne, przy cytacie jest uwaga redakcyjna.</li>
          <li>Wzory matematyczne (np. reguła wydatkowa, art. 243 UFP) nie są czytelne po konwersji z PDF – w bazie wiedzy zastąpiono je odesłaniem do PDF.</li>
          <li>Jeśli przeglądarka nie może połączyć się z API, strona korzysta z kopii <code>data/cache.json</code> (jeśli ją wygenerowano), a w ostateczności pokazuje samo opracowanie.</li>
        </ul>
        <h2>Jak dodać kolejną ustawę</h2>
        <p>Dopisz obiekt do <code>data/laws.js</code> z identyfikatorem ELI (np. z zakładki „Szukaj aktu”) – wykres i lista nowelizacji pojawią się automatycznie.</p>
      </div>`;
  }


  // ---------- słownik pojęć / baza wiedzy ----------
  const kbCache = new Map();
  async function loadKB(id) {
    if (!kbCache.has(id)) kbCache.set(id, fetch(`data/kb/${id}.json`).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }));
    return kbCache.get(id);
  }
  const fold = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ł/g, "l");
  const rootOf = (w) => (w.length <= 5 ? w.slice(0, Math.max(3, w.length - 1)) : w.slice(0, Math.max(4, w.length - 3)));
  // Synonimy: język potoczny → terminologia ustawy (po złożeniu do ASCII i rdzenia)
  const SYNONYMS = {
    gmin: ["jednostk samorzad", "jst"], gminy: ["jednostk samorzad", "jst"], powiat: ["jednostk samorzad", "jst"], samorzad: ["jednostk samorzad", "jst"],
    wojewodz: ["jednostk samorzad", "jst"], miast: ["jednostk samorzad", "jst"], jst: ["jednostk samorzad"],
    limi: ["relacj", "wskaznik", "limit"], limit: ["relacj", "wskaznik"], dlug: ["zadluz", "dlug"], zadluz: ["dlug"],
    obligac: ["papier wartosciow", "obligac"], kredy: ["kredyt", "pozyczk"], pozyczk: ["kredyt"],
    panst: ["panstw", "skarb"], rzad: ["rada ministrow", "administracj rzadow"], minister: ["minist"],
    unij: ["uni europejsk", "srodk europejsk"], ue: ["uni europejsk", "srodk europejsk"], eu: ["uni europejsk"],
    dotacj: ["dotacj"], subwencj: ["subwencj", "dotacj"], wydatkow: ["wydatk"], kar: ["odpowiedzialn", "naruszeni"],
    audyto: ["audyt"], vat: ["podatk od towar", "vat"], pit: ["podatk dochodow od osob fizyczn", "pit"], cit: ["podatk dochodow od osob prawn", "cit"],
    ulg: ["ulg", "odlicz", "zwolni"], ulga: ["ulg", "odlicz", "zwolni"], dziec: ["dziec", "dzieck", "maloletn"], dzieci: ["dziec", "dzieck", "maloletn"],
    split: ["podzielon platnos"], payment: ["platnos"], akcyz: ["akcyz"], bankow: ["bank"], kara: ["kar", "sankcj", "odsetk"], termin: ["termin", "przedawni"], ksiegow: ["ksiegow", "rachunkowos"], zwrot: ["zwrot"], przetarg: ["zamowie"],
  };
  /** Zapytanie → lista słów; każde słowo to lista alternatywnych wzorców (rdzeń + synonimy). */
  function queryMatchers(q) {
    return fold(q).split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !["w", "o", "na", "do", "z", "i", "a", "od", "dla", "jak", "czy", "co"].includes(w)).map((w) => {
      const r = rootOf(w);
      const syn = SYNONYMS[r] || SYNONYMS[w] || SYNONYMS[w.slice(0, 5)] || SYNONYMS[w.slice(0, 4)] || [];
      return [r, ...syn].map((alt) => new RegExp("(^|[^a-z0-9])" + alt.split(" ").map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("[a-z]*[^a-z0-9]+(?:[a-z]+[^a-z0-9]+)?")));
    });
  }
  const hits = (text, ms) => { const f = fold(text); return ms.filter((alts) => alts.some((m) => m.test(f))).length; };
  const matchesAll = (text, ms) => hits(text, ms) === ms.length;
  const enough = (n, ms) => n >= (ms.length <= 2 ? ms.length : ms.length - 1);
  function highlight(text, q) {
    const words = fold(q).split(/[^a-z0-9]+/).filter((w) => w.length > 2).flatMap((w) => { const r = rootOf(w); return [r, ...((SYNONYMS[r] || SYNONYMS[w] || []).map((x) => x.split(" ")[0]))]; });
    let html = esc(text);
    if (!words.length) return html;
    // dopasowanie na tekście ze znakami diakrytycznymi: budujemy mapę znaków
    const src = html, f = fold(src);
    const marks = new Array(src.length).fill(false);
    words.forEach((w) => { let i = f.indexOf(w); while (i >= 0) { for (let k = i; k < i + w.length; k++) marks[k] = true; i = f.indexOf(w, i + 1); } });
    let out = "", open = false;
    for (let i = 0; i < src.length; i++) {
      if (marks[i] && !open) { out += "<mark>"; open = true; }
      if (!marks[i] && open) { out += "</mark>"; open = false; }
      out += src[i];
    }
    return out + (open ? "</mark>" : "");
  }
  function snippet(text, q, len = 260) {
    const ms = queryMatchers(q);
    const f = fold(text);
    let pos = 0;
    outer: for (const alts of ms) for (const m of alts) { const r = m.exec(f); if (r) { pos = r.index; break outer; } }
    const start = Math.max(0, pos - 80);
    return (start ? "… " : "") + text.slice(start, start + len).replace(/\n/g, " ") + (start + len < text.length ? " …" : "");
  }
  /** Zamienia odesłania „art. 243” na linki do przeglądarki artykułów. */
  function linkRefs(html, kbId, known) {
    return html.replace(/\b(art\.\s)(\d+[a-z]*)(?![a-z0-9])/g, (m, a, n) => (known.has(n) ? `${a}<a href="#/slownik/${kbId}/art/${n}">${n}</a>` : m));
  }
  const fmtLegal = (text, kbId, known, q) => text.split("\n").map((p) => `<p class="legal-p ${/^\d+[a-z]*\)|^[a-z]\)|^–/.test(p) ? "ind" : ""}">${linkRefs(q ? highlight(p, q) : esc(p), kbId, known)}</p>`).join("");


  // ---------- literatura (publikacje naukowe w otwartym dostępie) ----------
  let litPromise;
  function loadLit() {
    if (!litPromise) {
      litPromise = (async () => {
        const idx = await (await fetch("data/lit/index.json")).json();
        return Promise.all(idx.map(async (m) => ({
          ...(await (await fetch(`data/lit/${m.id}.json`)).json()),
          links: await (await fetch(`data/lit/${m.id}-links.json`)).json(),
        })));
      })().catch(() => []);
    }
    return litPromise;
  }
  const litChapter = (lit, page) => [...lit.chapters].reverse().find((c) => c.page <= page);
  const litSection = (lit, num) => lit.sections.find((x) => x.num === num);
  // numer strony w druku → numer strony w PDF (przesunięcie z pierwszej zapisanej strony)
  const litPdf = (lit, page) => `${lit.url}#page=${page + (lit.pages[0].pdfPage - lit.pages[0].page)}`;
  function litCite(lit, page) {
    const ch = litChapter(lit, page);
    const chap = ch ? `${ch.authors ? ch.authors + ", " : ""}rozdz. ${ch.num}. ${ch.title}, w: ` : "";
    const ed = lit.editors ? `${lit.editors}, ` : "";
    const edition = lit.edition ? `, ${lit.edition.charAt(0).toLowerCase() + lit.edition.slice(1)}` : "";
    return `${chap}${ed}${lit.title}${edition}, ${lit.publisher}, ${lit.year}, s. ${page}`;
  }
  const litLink = (lit, page, label) => `<a href="${esc(litPdf(lit, page))}" target="_blank" rel="noopener">${label || `PDF, s. ${page}`} ↗</a>`;
  const litLicense = (lit) => (lit.licenseUrl ? `Licencja <a href="${esc(lit.licenseUrl)}" target="_blank" rel="noopener">${esc(lit.license)}</a>` : esc(lit.license)) +
    (lit.doi ? ` · <a href="${esc(lit.doi)}" target="_blank" rel="noopener">DOI</a>` : "") +
    (lit.legal_state_note ? `<div class="lit-note">⚠ ${esc(lit.legal_state_note)}</div>` : "");

  /** Wspólna punktacja dopasowania tekstu: trafione słowa, fraza, gęstość. Zwraca null, gdy za mało trafień. */
  function textScore(text, ms, phrase) {
    const f = fold(text);
    const n = ms.filter((alts) => alts.some((m) => m.test(f))).length;
    if (!enough(n, ms)) return null;
    const ph = phrase ? (f.match(phrase) || []).length : 0;
    const occ = ms.reduce((acc, alts) => acc + alts.reduce((x, m) => x + (f.match(new RegExp(m.source, "g")) || []).length, 0), 0);
    return n * 10 + Math.min(ph, 5) * 6 + Math.min(occ / Math.max(f.length / 1000, 1), 8);
  }
  const phraseOf = (ms) => (ms.length > 1 ? new RegExp(ms.map((alts) => "(?:" + alts.map((m) => m.source.replace("(^|[^a-z0-9])", "")).join("|") + ")[a-z]*").join("[^a-z0-9]+(?:[a-z]+[^a-z0-9]+)?"), "g") : null);

  function searchLit(lit, q) {
    const ms = queryMatchers(q);
    if (!ms.length) return { pages: [], terms: [], best: 0 };
    const phrase = phraseOf(ms);
    const pages = lit.pages.map((p) => [p, textScore(p.text, ms, phrase)]).filter(([, x]) => x !== null).sort((a, b) => b[1] - a[1]);
    const terms = lit.index.filter((e) => hits(e.term, ms) === ms.length);
    const chapters = lit.sections.filter((x) => hits(x.title, ms) === ms.length);
    return { pages: pages.map(([p]) => p), terms, chapters, best: (pages[0] ? pages[0][1] : 0) + (terms.length ? 12 : 0) + (chapters.length ? 10 : 0) };
  }
  function litResultsHtml(lit, q, res, limit) {
    const label = lit.text_policy === "quotes_only" ? "Słownik publikacji" : "Skorowidz";
    return `${(res.chapters || []).length ? `<div class="chips">${res.chapters.map((x) => `<span class="chip">Rozdział: ${litLink(lit, x.page, `${esc(x.num)}. ${highlight(x.title, q)}`)}</span>`).join("")}</div>` : ""}
      ${res.terms.length ? `<div class="chips">${res.terms.map((e) => `<span class="chip">${label}: ${highlight(e.term, q)} – s. ${e.pages.map((pg) => litLink(lit, pg, String(pg))).join(", ")}</span>`).join("")}</div>` : ""}
      ${res.pages.slice(0, limit).map((p) => { const ch = litChapter(lit, p.page); const se = litSection(lit, p.section); return `<div class="proc"><span class="proc-title">s. ${p.page}</span> <span class="proc-meta">${esc(se ? `${se.num}. ${se.title}` : ch ? `${ch.num}. ${ch.title}` : "")}${ch ? ` · ${esc(ch.authors)}` : ""}</span> · ${litLink(lit, p.page, "otwórz stronę")}<div class="small">${highlight(snippet(p.text, q), q)}</div></div>`; }).join("")}`;
  }

  /** Wyszukiwanie w jednej bazie: pojęcia (ranking), definicje ustawowe, artykuły. */
  function searchKB(kb, q, cat) {
    const ms = queryMatchers(q);
    if (!ms.length) return { cs: [], ds: [], as: [], best: 0 };
    // trafność: każde słowo zapytania punktowane wg najlepszego pola (nazwa 3, synonim 2, objaśnienie/przepis 1)
    const score = (c) => {
      let sc = 0, n = 0;
      for (const alts of ms) {
        const t = (x) => alts.some((m) => m.test(fold(x)));
        const w = t(c.term) ? 3 : c.aliases.some(t) ? 2 : t(c.plain) || c.provisions.some((p) => t(p.text)) ? 1 : 0;
        if (w) { sc += w; n++; }
      }
      return enough(n, ms) ? sc + n * 2 : 0;
    };
    const cs = kb.concepts.filter((c) => !cat || c.cat === cat).map((c) => [c, score(c)]).filter(([, x]) => x > 0).sort((a, b) => b[1] - a[1]).map(([c]) => c);
    const ds = kb.definitions.map((d) => [d, hits(d.term, ms) * 2 + hits(d.def, ms)]).filter(([d]) => hits(d.term + " " + d.def, ms) === ms.length).sort((a, b) => b[1] - a[1]).map(([d]) => d);
    // artykuły: liczba trafionych słów + premia za frazę (słowa obok siebie) + gęstość wystąpień
    const phrase = phraseOf(ms);
    const scored = kb.articles.filter((a) => !a.repealed).map((a) => [a, textScore(a.text, ms, phrase)]).filter(([, x]) => x !== null).sort((x, y) => y[1] - x[1]);
    // trafność całej ustawy: najlepszy artykuł + premie za pojęcie i definicję
    const fullConcept = cs.some((c) => hits([c.term, ...c.aliases, c.plain].join(" "), ms) === ms.length);
    const best = (scored[0] ? scored[0][1] : 0) + (fullConcept ? 30 : 0) + (ds.length ? 12 : 0);
    return { cs, ds, as: scored.map(([a]) => a), best };
  }

  async function viewGlossaryAll(index, opts) {
    const totals = index.reduce((a, x) => ({ art: a.art + x.articles, def: a.def + x.definitions, poj: a.poj + x.concepts }), { art: 0, def: 0, poj: 0 });
    app.innerHTML = `
      <div class="page-head"><div>
        <div class="eyebrow">Słownik · baza wiedzy</div>
        <h1>Pojęcia i przepisy <span class="dim">wszystkich ustaw</span></h1>
        <p>Aktualne teksty ujednolicone. Wpisz pojęcie lub pytanie, np. „limit długu gminy”, „marża VAT”, „ulga na dzieci”, „tajemnica bankowa”.</p>
      </div><div class="search-row" style="margin:0">${kbPicker(index, "all")}</div></div>
      <div class="kpis" style="grid-template-columns:repeat(4,1fr)">
        <div class="kpi"><span>Ustawy</span><b>${index.length}</b></div>
        <div class="kpi"><span>Artykuły</span><b>${totals.art.toLocaleString("pl-PL")}</b></div>
        <div class="kpi"><span>Definicje ustawowe</span><b>${totals.def.toLocaleString("pl-PL")}</b></div>
        <div class="kpi pos"><span>Pojęcia z objaśnieniami</span><b>${totals.poj}</b></div>
      </div>
      <div class="card">
        <div class="search-row"><input type="search" id="kq" placeholder="Szukaj we wszystkich ustawach…" aria-label="Szukaj we wszystkich ustawach" autofocus></div>
        <div id="kres"></div>
      </div>`;
    bindPicker();
    const input = document.getElementById("kq");
    input.value = opts.q || "";
    const render = async () => {
      const q = input.value.trim();
      const out = document.getElementById("kres");
      if (!q) {
        out.innerHTML = `<table><thead><tr><th>Ustawa</th><th>Źródło</th><th class="r">Artykuły</th><th class="r">Definicje</th><th class="r">Pojęcia</th></tr></thead><tbody>${index.map((x) => `<tr><td><a href="#/slownik/${x.id}">${esc(x.name)}</a></td><td class="small">${esc(x.source)}</td><td class="r">${x.articles}</td><td class="r">${x.definitions}</td><td class="r">${x.concepts || "–"}</td></tr>`).join("")}</tbody></table>`;
        return;
      }
      out.innerHTML = `<div class="skeleton" style="height:120px"></div>`;
      const [kbs, lits] = await Promise.all([Promise.all(index.map((x) => loadKB(x.id))), loadLit()]);
      if (input.value.trim() !== q) return; // użytkownik pisze dalej
      const res = [
        ...kbs.map((kb) => ({ kb, ...searchKB(kb, q) })).filter((r) => r.cs.length + r.ds.length + r.as.length),
        ...lits.map((lit) => ({ lit, ...searchLit(lit, q) })).filter((r) => r.pages.length + r.terms.length + r.chapters.length),
      ].sort((a, b) => b.best - a.best);
      out.innerHTML = res.length ? res.map((r) => {
        if (r.lit) return `<div class="kb-group lit-group"><div class="law-head"><h3 style="margin:0">${esc(r.lit.title)}</h3><span class="tag">Literatura${r.lit.text_policy === "quotes_only" ? " · tylko hasła i cytaty" : ` · ${r.pages.length} str.`}</span></div><p class="muted small">${esc(r.lit.publisher)}, ${r.lit.year} · ${litLicense(r.lit)}</p>${litResultsHtml(r.lit, q, r, 3)}</div>`;
        const { kb, cs, ds, as } = r;
        const known = new Set(kb.articles.map((a) => a.art));
        return `<div class="kb-group">
          <div class="law-head"><h3 style="margin:0">${esc(kb.name)}</h3><a class="btn" href="#/slownik/${kb.id}?q=${encodeURIComponent(q)}">Wszystkie wyniki w tej ustawie →</a></div>
          <p class="muted small">Pojęcia: ${cs.length} · definicje: ${ds.length} · artykuły: ${as.length}</p>
          ${cs.slice(0, 2).map((c) => `<div class="proc"><a class="proc-title" href="#/slownik/${kb.id}/pojecie/${encodeURIComponent(c.term)}">${highlight(c.term, q)}</a><div class="small">${highlight(c.plain, q)}</div></div>`).join("")}
          ${ds.slice(0, 3).map((d) => `<div class="proc"><b>${highlight(d.term, q)}</b> – <span class="small">${highlight(d.def.slice(0, 240), q)}${d.def.length > 240 ? " …" : ""}</span> <a href="#/slownik/${kb.id}/art/${d.art}">${esc(d.ref)}</a></div>`).join("")}
          ${as.slice(0, 3).map((a) => `<div class="proc"><a class="proc-title" href="#/slownik/${kb.id}/art/${a.art}">Art. ${esc(a.art)}</a> <span class="proc-meta">${esc(a.rozdzial || a.dzial)}</span><div class="small">${linkRefs(highlight(snippet(a.text, q), q), kb.id, known)}</div></div>`).join("")}
        </div>`;
      }).join("") : `<p class="muted">Brak wyników. Spróbuj innego sformułowania.</p>`;
    };
    let t;
    input.addEventListener("input", () => { clearTimeout(t); t = setTimeout(render, 250); });
    render();
  }
  const kbPicker = (index, cur) => `<select id="kb-pick" aria-label="Ustawa"><option value="all" ${cur === "all" ? "selected" : ""}>Wszystkie ustawy (${index.length})</option>${index.map((x) => `<option value="${x.id}" ${x.id === cur ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select>`;
  function bindPicker() {
    const pick = document.getElementById("kb-pick");
    if (pick) pick.addEventListener("change", () => { const q = (document.getElementById("kq") || {}).value || ""; location.hash = `#/slownik/${pick.value}${q ? "?q=" + encodeURIComponent(q) : ""}`; });
  }

  async function viewGlossary(kbId, sub, arg, opts = {}) {
    let index = [];
    try { index = await (await fetch("data/kb/index.json")).json(); } catch (_) {}
    if (!index.length) { app.innerHTML = `<p class="muted">Brak bazy wiedzy. Uruchom scripts/build_glossary.py.</p>`; return; }
    kbId = kbId || "all";
    if (kbId === "all") return viewGlossaryAll(index, opts);
    app.innerHTML = `<div class="skeleton"></div>`;
    const kb = await loadKB(kbId);
    const known = new Set(kb.articles.map((a) => a.art));
    const meta = `<p class="muted small">${esc(kb.name)} · ${esc(kb.source)} · ${kb.articles.length} artykułów · ${kb.concepts.length} pojęć · ${kb.definitions.length} definicji ustawowych${kb.pdf ? ` · <a href="${esc(kb.pdf)}" target="_blank" rel="noopener">tekst ujednolicony (PDF) ↗</a>` : ""}</p>`;

    if (sub === "art") {
      const a = kb.articles.find((x) => x.art === arg);
      if (!a) { app.innerHTML = `<p>Nie znaleziono art. ${esc(arg)}.</p>`; return; }
      const i = kb.articles.indexOf(a);
      const prev = kb.articles[i - 1], next = kb.articles[i + 1];
      const concepts = kb.concepts.filter((c) => c.provisions.some((p) => p.art === a.art));
      const citedBy = kb.articles.filter((x) => x.art !== a.art && new RegExp(`\\bart\\. ${a.art.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![a-z0-9])`).test(x.text)).map((x) => x.art);
      app.innerHTML = `
        <p class="small"><a href="#/slownik/${kbId}">← Słownik: ${esc(kb.name)}</a></p>
        <div class="card doc-head">
          <div class="law-head"><div><div class="eyebrow">${esc(kb.name)} · ${esc(kb.source)}</div><h1>Art. ${esc(a.art)}</h1><p class="doc-title">${esc(a.dzial)}${a.rozdzial ? ` · ${esc(a.rozdzial)}` : ""}</p></div>
          <div class="btns">${prev ? `<a class="btn" href="#/slownik/${kbId}/art/${prev.art}">← art. ${prev.art}</a>` : ""}${next ? `<a class="btn" href="#/slownik/${kbId}/art/${next.art}">art. ${next.art} →</a>` : ""}</div></div>
          <div class="legal">${fmtLegal(a.text, kbId, known)}</div>
          ${concepts.length ? `<h3>Pojęcia zdefiniowane w tym artykule</h3><div class="chips">${concepts.map((c) => `<a class="chip" href="#/slownik/${kbId}/pojecie/${encodeURIComponent(c.term)}">${esc(c.term)}</a>`).join("")}</div>` : ""}
          ${citedBy.length ? `<h3>Odsyłają do niego (${citedBy.length})</h3><div class="chips">${citedBy.map((n) => `<a class="chip" href="#/slownik/${kbId}/art/${n}">art. ${n}</a>`).join("")}</div>` : ""}
        </div>`;
      return;
    }

    const lits = await loadLit();
    const litBox = (c) => {
      const refs = lits.flatMap((l) => (((l.links.concepts || {})[kbId] || {})[c.term] || []).map((r) => ({ l, r })));
      return refs.length ? `<div class="lit"><div class="legal-ref">W literaturze</div>${refs.map(({ l, r }) => `<blockquote>„${esc(r.quote)}”</blockquote><div class="small muted">${esc(litCite(l, r.page))} · ${litLink(l, r.page)}</div>${r.note ? `<div class="small lit-note">Uwaga redakcyjna: ${esc(r.note)}</div>` : ""}`).join("")}<div class="small muted" style="margin-top:6px">${litLicense(refs[0].l)}</div></div>` : "";
    };
    const conceptCard = (c, q, open) => `
      <div class="card concept" id="c-${esc(c.term)}">
        <div class="law-head"><h3 style="margin:0">${q ? highlight(c.term, q) : esc(c.term)}</h3><span class="tag">${esc(c.cat)}</span></div>
        ${c.aliases.length ? `<div class="muted small">Także: ${c.aliases.map(esc).join(", ")}</div>` : ""}
        <p style="margin-top:8px">${q ? highlight(c.plain, q) : esc(c.plain)}</p>
        <details ${open ? "open" : ""}><summary>Brzmienie przepisu: ${c.provisions.map((p) => esc(p.ref)).join(", ")}</summary>
          ${c.provisions.map((p) => `<div class="legal"><div class="legal-ref"><a href="#/slownik/${kbId}/art/${p.art}">${esc(p.ref)}</a></div>${fmtLegal(p.text.length > 2500 ? p.text.slice(0, 2500) + " …" : p.text, kbId, known)}</div>`).join("")}
        </details>
        ${litBox(c)}
        ${c.usedIn.length ? `<div class="muted small" style="margin-top:8px">Występuje lub jest przywoływane w ${c.usedIn.length} innych artykułach: ${c.usedIn.slice(0, 12).map((n) => `<a href="#/slownik/${kbId}/art/${n}">${n}</a>`).join(", ")}${c.usedIn.length > 12 ? " …" : ""}</div>` : ""}
      </div>`;

    if (sub === "pojecie") {
      const c = kb.concepts.find((x) => x.term === arg);
      app.innerHTML = `<p><a href="#/slownik/${kbId}">← Słownik: ${esc(kb.name)}</a></p>` + (c ? conceptCard(c, "", true) : `<p>Nie znaleziono pojęcia.</p>`);
      return;
    }

    const cats = [...new Set(kb.concepts.map((c) => c.cat))];
    app.innerHTML = `
      <div class="page-head"><div>
        <div class="eyebrow">Słownik · ustawa</div>
        <h1>${esc(kb.name)}</h1>
        <p>${kb.concepts.length ? "Objaśnienia najważniejszych pojęć z brzmieniem przepisów oraz pełnotekstowe" : "Definicje ustawowe i pełnotekstowe"} przeszukiwanie całej ustawy. Np. „limit długu gminy”, „dotacja zwrot”, „art. 243”.</p>
      </div><div class="search-row" style="margin:0">${kbPicker(index, kbId)}</div></div>
      ${meta}
      <div class="card">
        <div class="search-row">
          <input type="search" id="kq" placeholder="Szukaj pojęcia lub przepisu…" aria-label="Szukaj w słowniku i ustawie" autofocus>
          <select id="kcat" aria-label="Kategoria"><option value="">Wszystkie kategorie</option>${cats.map((c) => `<option>${esc(c)}</option>`).join("")}</select>
        </div>
        <div id="kres"></div>
      </div>`;
    bindPicker();
    document.getElementById("kq").value = opts.q || "";

    const render = () => {
      const q = document.getElementById("kq").value.trim();
      const cat = document.getElementById("kcat").value;
      const out = document.getElementById("kres");
      const pool = kb.concepts.filter((c) => !cat || c.cat === cat);
      if (!q) {
        out.innerHTML = (kb.concepts.length ? "" : `<p class="muted small">Dla tej ustawy nie ma jeszcze opracowanych pojęć z objaśnieniami – dostępne są definicje ustawowe i wyszukiwanie w treści.</p>`) + cats.filter((c) => !cat || c === cat).map((ct) => `<h3 class="cat-h">${esc(ct)}</h3><div class="chips">${pool.filter((c) => c.cat === ct).map((c) => `<a class="chip" href="#/slownik/${kbId}/pojecie/${encodeURIComponent(c.term)}">${esc(c.term)}</a>`).join("")}</div>`).join("") +
          `<h3 class="cat-h">Definicje ustawowe („rozumie się przez to”)</h3><table><tbody>${kb.definitions.map((d) => `<tr><td><b>${esc(d.term)}</b></td><td class="small">${esc(d.def.slice(0, 220))}${d.def.length > 220 ? " …" : ""}</td><td class="num"><a href="#/slownik/${kbId}/art/${d.art}">${esc(d.ref)}</a></td></tr>`).join("")}</tbody></table>`;
        return;
      }
      // bezpośrednie odwołanie do artykułu
      const artRef = /^art\.?\s*(\d+[a-z]*)$/i.exec(q);
      if (artRef && known.has(artRef[1].toLowerCase())) { location.hash = `#/slownik/${kbId}/art/${artRef[1].toLowerCase()}`; return; }
      if (!queryMatchers(q).length) { out.innerHTML = ""; return; }
      const { cs, ds, as } = searchKB(kb, q, cat);
      out.innerHTML = `
        <p class="muted small">Pojęcia: ${cs.length} · definicje ustawowe: ${ds.length} · artykuły: ${as.length}</p>
        ${cs.slice(0, 8).map((c) => conceptCard(c, q, false)).join("")}
        ${ds.length ? `<h3 class="cat-h">Definicje ustawowe</h3>${ds.map((d) => `<div class="proc"><b>${highlight(d.term, q)}</b> – ${highlight(d.def.slice(0, 400), q)} <a href="#/slownik/${kbId}/art/${d.art}">${esc(d.ref)}</a></div>`).join("")}` : ""}
        ${as.length ? `<h3 class="cat-h">Przepisy zawierające szukane słowa (${as.length})</h3>${as.slice(0, 60).map((a) => `<div class="proc"><a class="proc-title" href="#/slownik/${kbId}/art/${a.art}">Art. ${esc(a.art)}</a> <span class="proc-meta">${esc(a.rozdzial || a.dzial)}</span><div class="small">${highlight(snippet(a.text, q), q)}</div></div>`).join("")}${as.length > 60 ? `<p class="muted small">Pokazano 60 z ${as.length} – doprecyzuj zapytanie.</p>` : ""}` : ""}
        ${!cs.length && !ds.length && !as.length ? `<p class="muted">Brak wyników w ustawie. Spróbuj krótszego lub innego sformułowania.</p>` : ""}
        ${lits.map((l) => { const r = searchLit(l, q); return r.pages.length || r.terms.length || r.chapters.length ? `<h3 class="cat-h">W literaturze: ${esc(l.title)}${r.pages.length ? ` (${r.pages.length} str.)` : ""}</h3>${litResultsHtml(l, q, r, 5)}` : ""; }).join("")}`;
    };
    let t;
    document.getElementById("kq").addEventListener("input", () => { clearTimeout(t); t = setTimeout(render, 150); });
    document.getElementById("kcat").addEventListener("change", render);
    render();
  }

  // ---------- routing ----------
  function route() {
    const [h, qs] = location.hash.replace(/^#\/?/, "").split("?");
    const opts = Object.fromEntries(new URLSearchParams(qs || ""));
    const [section, param, sub, arg] = h.split("/").map((x) => (x ? decodeURIComponent(x) : x));
    let active = "overview";
    if (section === "ustawa" || section === "ustawy") { active = "laws"; viewLaw(param || LAWS[0].id); }
    else if (section === "slownik") { active = "glossary"; viewGlossary(param, sub, arg, opts); }
    else if (section === "sejm") { active = "sejm"; viewSejm(); }
    else if (section === "szukaj") { active = "search"; viewSearch(); }
    else if (section === "metodologia") { active = "method"; viewMethod(); }
    else viewOverview();
    document.querySelectorAll(".tabs a").forEach((a) => a.classList.toggle("active", a.dataset.route === active));
    tooltip.hidden = true;
    window.scrollTo(0, 0);
  }
  const hs = document.getElementById("header-search");
  if (hs) hs.addEventListener("submit", (e) => {
    e.preventDefault();
    const q = document.getElementById("header-q").value.trim();
    location.hash = `#/slownik${q ? "?q=" + encodeURIComponent(q) : ""}`;
  });
  window.addEventListener("hashchange", route);
  route();
  // sprawdzenie połączenia z API niezależnie od otwartej zakładki (ustawia znacznik statusu)
  if (LAWS[0]) getAct(LAWS[0].current.eli).catch(() => {});
})();
