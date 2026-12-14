/* Monitor prawa finansowego – logika strony (bez zależności).
   © 2026 Zuzanna Czernicka (https://github.com/z0zqa) · CC BY-NC 4.0 – bez użycia komercyjnego, z podaniem autorki. Zob. LICENSE. */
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
  /** Podmienia treść z krótkim przenikaniem (wyłączanym przy ograniczeniu animacji). */
  function swap(el, html) {
    if (!el) return;
    el.innerHTML = html;
    el.classList.remove("fade-swap");
    void el.offsetWidth; // restart animacji
    el.classList.add("fade-swap");
  }
  /** Zapisuje stan filtrów w adresie (bez przeładowania i bez nowego wpisu w historii). */
  function setQuery(params) {
    const [path] = location.hash.split("?");
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => { if (v) q.set(k, v); });
    const qs = q.toString();
    history.replaceState(null, "", `${path || "#/"}${qs ? "?" + qs : ""}`);
  }
  /** Formularz „przejdź do artykułu” z komunikatem przy błędnym numerze. */
  function bindJump(form, input, known, kbId) {
    const msg = document.createElement("div");
    msg.className = "small";
    msg.setAttribute("role", "status");
    msg.style.cssText = "color:var(--burgundy-ink);margin-top:6px;min-height:1.2em";
    form.after(msg);
    input.addEventListener("input", () => { msg.textContent = ""; input.removeAttribute("aria-invalid"); });
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const v = input.value.trim().toLowerCase().replace(/^art\.?\s*/, "");
      if (!v) { msg.textContent = "Wpisz numer artykułu, np. 243 albo 5a."; input.setAttribute("aria-invalid", "true"); return; }
      if (known.has(v)) location.hash = `#/slownik/${kbId}/art/${v}`;
      else { msg.textContent = `Nie ma art. ${v} w tej ustawie.`; input.setAttribute("aria-invalid", "true"); input.focus(); }
    });
  }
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

    let svg = `<svg viewBox="0 0 ${W} ${H}" role="group" aria-label="Liczba aktów zmieniających w kolejnych latach; romby oznaczają opisane reformy">`;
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
      const col = m.impact === "high" ? "var(--navy)" : m.impact === "medium" ? "var(--neutral)" : "var(--line)";
      const tip = `<b>${esc(fmtDate(m.date))}</b><br>${esc(m.title)}`;
      svg += `<path d="M${x} ${pt - 22} l5 6 l-5 6 l-5 -6 z" fill="${col}" style="cursor:pointer" data-tip="${esc(tip)}" data-ms="${esc(m.date)}" tabindex="0" role="button" aria-label="${esc(`${fmtD(m.date)}: ${m.title} – przejdź do opisu`)}"/>`;
    });
    svg += `</svg>`;

    const legend = series.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join("") +
      `<span><i style="background:var(--navy);transform:rotate(45deg) scale(.8)"></i>Kluczowa reforma</span>` +
      `<span><i style="background:var(--neutral);transform:rotate(45deg) scale(.8)"></i>Istotna zmiana</span>`;
    return `<div class="chart">${svg}</div><div class="legend">${legend}</div>`;
  }

  // ---------- widoki ----------
  const byCategory = () => {
    const m = new Map();
    LAWS.forEach((l) => { if (!m.has(l.category)) m.set(l.category, []); m.get(l.category).push(l); });
    return m;
  };
  const sortedMilestones = (law) => [...law.milestones].sort((a, b) => a.date.localeCompare(b.date));

  // kolory kategorii (spokojne, bez znaczenia semantycznego)
  const CAT_COLORS = ["#26364d", "#527c70", "#8f9bab", "#3a4a62", "#c3cbd4", "#6f8a99"];
  const catColor = (i) => CAT_COLORS[i % CAT_COLORS.length];
  const IMPACT = { high: "kluczowa", medium: "istotna", low: "techniczna" };
  const trunc = (t, n) => (t && t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : t || "");

  function viewOverview(opts = {}) {
    const all = LAWS.flatMap((l) => l.milestones.map((m) => ({ ...m, law: l })));
    const high = all.filter((m) => m.impact === "high").sort((a, b) => b.date.localeCompare(a.date));
    const past = all.filter((m) => m.date <= TODAY).sort((a, b) => b.date.localeCompare(a.date));
    const future = all.filter((m) => m.date > TODAY).sort((a, b) => a.date.localeCompare(b.date));
    const lead = high.find((m) => m.date <= TODAY);
    const cats = byCategory();
    const catNames = [...cats.keys()];
    const ovState = { obszar: catNames.includes(opts.obszar) ? opts.obszar : "", reformy: catNames.includes(opts.reformy) ? opts.reformy : "" };
    const filterBtns = (id, cur) => `<div class="filters" id="${id}" role="group" aria-label="Filtr obszaru"><button type="button" class="${cur ? "" : "on"}" aria-pressed="${!cur}" data-cat="">Wszystkie</button>${catNames.map((c) => `<button type="button" class="${c === cur ? "on" : ""}" aria-pressed="${c === cur}" data-cat="${esc(c)}">${esc(c)}</button>`).join("")}</div>`;
    window.__ovState = ovState;

    app.innerHTML = `
      <div class="page-head"><div>
        <div class="eyebrow">Przegląd</div>
        <h1>Ewolucja polskiego prawa finansowego</h1>
        <p>${LAWS.length} ustaw w ${cats.size} obszarach – od pierwotnego brzmienia, przez kolejne nowelizacje, do stanu obecnego. Liczby nowelizacji pochodzą z API Sejmu (ELI), opisy zmian to opracowanie redakcyjne.</p>
      </div></div>

      <div class="kpis">
        <div class="kpi"><span>Monitorowane ustawy</span><b>${LAWS.length}</b><em>${cats.size} ${cats.size >= 5 ? "obszarów" : "obszary"}: ${catNames.map((c) => c.toLowerCase()).join(", ").replace(/, ([^,]*)$/, " i $1")}</em></div>
        <div class="kpi"><span>Akty zmieniające łącznie</span><b id="kpi-amend">…</b><em id="kpi-amend-sub">z ustawami-poprzedniczkami</em></div>
        <div class="kpi"><span>Akty zmieniające w ${THIS_YEAR} r.</span><b id="kpi-year">…</b><em id="kpi-year-sub">&nbsp;</em></div>
        <div class="kpi"><span>Projekty finansowe w toku w Sejmie</span><b id="kpi-procs">…</b><em id="kpi-procs-sub">${TERM}. kadencja</em></div>
      </div>

      <div class="feature">
        ${lead ? `<article class="lead-item">
          <div class="eyebrow">Ostatnia kluczowa reforma</div>
          <h2><a href="#/ustawa/${lead.law.id}" style="color:inherit;text-decoration:none">${esc(lead.title)}</a></h2>
          <div class="meta"><span class="tag">${esc(lead.law.name)}</span><span>w życie od ${fmtD(lead.date)}</span><span class="status ok">obowiązuje</span></div>
          <div class="diff"><div class="before"><span class="lbl">Było</span>${esc(lead.before)}</div><div class="after"><span class="lbl">Jest</span>${esc(lead.after)}</div></div>
          <p style="margin:14px 0 0"><a href="#/ustawa/${lead.law.id}">Pełna historia zmian: ${esc(lead.law.name)} →</a></p>
          <div class="sub-h">Wcześniejsze kluczowe reformy</div>
          <ul class="feed">${high.filter((m) => m.date <= TODAY && m !== lead).slice(0, 3).map((m) => `<li><span class="d">${fmtD(m.date)}</span><div><div class="t"><a href="#/ustawa/${m.law.id}">${esc(m.title)}</a></div><div class="m"><span>${esc(m.law.name)}</span></div></div></li>`).join("")}</ul>
        </article>` : "<div></div>"}
        <aside class="next">
          <div class="panel-h"><h2>Co nadchodzi</h2><span class="aside"><a href="#/sejm">Prace w Sejmie →</a></span></div>
          ${future.map((m) => `<div class="next-item"><div class="when">${fmtD(m.date)} · <span class="status pending">zaplanowane</span></div><div class="what"><a href="#/ustawa/${m.law.id}">${esc(m.title)}</a></div><div class="why">${esc(m.law.name)} – ${esc(trunc(m.after, 150))}</div></div>`).join("") || `<p class="muted">Brak zaplanowanych zmian w opracowaniu.</p>`}
          <div class="sub-h">Ostatnia aktywność w Sejmie</div>
          <div id="up-procs"><p class="muted small">Ładowanie z API Sejmu…</p></div>
        </aside>
      </div>

      <section class="card">
        <div class="panel-h"><h2>Aktywność legislacyjna</h2>${filterBtns("act-filter", ovState.obszar)}</div>
        <div class="chart-wrap">
          <div><div id="activity" class="chart"><div class="skeleton"></div></div><div class="legend" id="activity-legend"></div></div>
          <div class="chart-side" id="activity-side"></div>
        </div>
      </section>

      <div class="grid-main">
        <section class="card">
          <div class="panel-h"><h2>Ostatnie zmiany w prawie</h2><span class="aside">według daty wejścia w życie</span></div>
          <ul class="feed">${past.slice(0, 8).map((m) => `<li><span class="d">${fmtD(m.date)}</span><div><div class="t"><a href="#/ustawa/${m.law.id}">${esc(m.title)}</a></div><div class="x">${esc(trunc(m.after, 170))}</div><div class="m"><span>${esc(m.law.short)}</span><span class="impact ${m.impact}">${IMPACT[m.impact]}</span></div></div></li>`).join("")}</ul>
        </section>
        <section class="card">
          <div class="panel-h"><h2>Obszary</h2><span class="aside">akty zmieniające łącznie</span></div>
          <ul class="bars" id="cat-bars">${[...cats].map(([c, ls]) => `<li><span class="lbl">${esc(c)}<span class="sub">${ls.length} ${ls.length === 1 ? "ustawa" : ls.length < 5 ? "ustawy" : "ustaw"}</span></span><span class="track"><span class="fill" style="width:0"></span></span><span class="v">…</span></li>`).join("")}</ul>
          <div class="sub-h">Najczęściej zmieniane ustawy</div>
          <ul class="bars alt" id="top-laws"><li><span class="lbl muted">…</span><span></span><span></span></li></ul>
        </section>
      </div>

      <section class="card">
        <div class="panel-h"><h2>Intensywność zmian według ustaw</h2><span class="aside">akty zmieniające rocznie, łącznie z ustawami-poprzedniczkami</span></div>
        <div id="heat"><div class="skeleton"></div></div>
      </section>

      <section class="card">
        <div class="panel-h"><h2>Kluczowe reformy</h2>${filterBtns("tl-filter", ovState.reformy)}</div>
        <ol class="timeline" id="tl"></ol>
      </section>`;

    const tl = document.getElementById("tl");
    let tlAll = false, tlCat = ovState.reformy;
    const drawTl = (cat) => {
      if (cat !== undefined) tlCat = cat;
      const list = high.filter((m) => !tlCat || m.law.category === tlCat);
      const shown = tlAll ? list : list.slice(0, 8);
      swap(tl, (shown.map((m) => tlItem(m, true)).join("") || `<li class="muted">Brak kluczowych reform w tym obszarze.</li>`) +
        (list.length > 8 ? `<li style="padding:14px 0 0"><button type="button" class="btn" id="tl-more" aria-expanded="${tlAll}">${tlAll ? "Pokaż 8 najnowszych" : `Pokaż wszystkie (${list.length})`}</button></li>` : ""));
      const more = document.getElementById("tl-more");
      if (more) more.addEventListener("click", () => { tlAll = !tlAll; drawTl(); });
    };
    bindFilter("tl-filter", (c) => { ovState.reformy = c; setQuery(ovState); drawTl(c); });
    drawTl(tlCat);
    renderHeatmap();
    renderOverviewProcs();
  }

  function bindFilter(id, fn) {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      el.querySelectorAll("button").forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", x === b); });
      fn(b.dataset.cat);
    });
  }

  async function renderOverviewProcs() {
    const list = document.getElementById("up-procs");
    let procs;
    try { procs = await getJSON(`/sejm/term${TERM}/processes?limit=5000`); } catch (_) { procs = null; }
    if (!document.body.contains(list)) return;
    if (!Array.isArray(procs)) {
      list.innerHTML = `<p class="muted small">Brak połączenia z API Sejmu.</p>`;
      document.getElementById("kpi-procs").textContent = "–";
      return;
    }
    const cats = window.PROCESS_CATEGORIES || [];
    const fin = procs.map((p) => ({ ...p, cat: cats.find((c) => c.re.test(p.title || "")) })).filter((p) => p.cat);
    const open = fin.filter((p) => p.passed !== true).sort((a, b) => String(b.changeDate || b.processStartDate).localeCompare(String(a.changeDate || a.processStartDate)));
    document.getElementById("kpi-procs").textContent = open.length.toLocaleString("pl-PL");
    document.getElementById("kpi-procs-sub").textContent = `z ${fin.length} projektów finansowych w ${TERM}. kadencji`;
    list.innerHTML = open.slice(0, 2).map((p) => `<div class="next-item"><div class="when" style="color:var(--ink-3);font-weight:500">${fmtD(p.changeDate || p.processStartDate)} · druk nr ${esc(p.number)}</div><div class="what"><a href="https://www.sejm.gov.pl/Sejm${TERM}.nsf/PrzebiegProc.xsp?nr=${encodeURIComponent(p.number)}" target="_blank" rel="noopener">${esc(trunc(p.title, 130))}</a></div><div class="why"><span class="status pending">w toku</span> · ${esc(p.cat.name)}</div></div>`).join("") || `<p class="muted small">Brak projektów w toku.</p>`;
  }

  async function renderHeatmap() {
    const el = document.getElementById("heat");
    const histories = await Promise.all(LAWS.map((l) => lawHistory(l).catch(() => [])));
    if (!document.body.contains(el)) return;
    const okAny = histories.some((h) => h.some((a) => a.ok));
    if (!okAny) {
      el.innerHTML = offlineNote();
      document.getElementById("activity").innerHTML = offlineNote();
      document.getElementById("kpi-amend").textContent = "–";
      document.getElementById("kpi-year").textContent = "–";
      return;
    }
    let min = THIS_YEAR, total = 0;
    const rows = histories.map((h) => {
      const counts = {};
      h.forEach((a) => a.amend.forEach((x) => { counts[x.year] = (counts[x.year] || 0) + 1; min = Math.min(min, x.year); total++; }));
      return counts;
    });
    LAWS.forEach((l) => l.lineage.concat([l.current]).forEach((a) => (min = Math.min(min, +a.eli.split("/")[1]))));
    // nowelizacja zbiorcza zmienia kilka ustaw naraz – w liczbach głównych liczymy każdy akt raz
    const uniq = (pred) => new Set(histories.flatMap((h) => h.flatMap((a) => a.amend.filter(pred).map((x) => x.id)))).size;
    document.getElementById("kpi-amend").textContent = uniq(() => true).toLocaleString("pl-PL");
    document.getElementById("kpi-amend-sub").textContent = `od ${min} r., z ustawami-poprzedniczkami · ${total.toLocaleString("pl-PL")} zmian ustaw`;
    renderOverviewBars(rows, min);
    {
      const ky = document.getElementById("kpi-year");
      const yr = (y) => rows.reduce((a, r) => a + (r[y] || 0), 0);
      if (ky) { ky.textContent = uniq((x) => x.year === THIS_YEAR); document.getElementById("kpi-year-sub").textContent = `${yr(THIS_YEAR)} zmian ustaw · w ${THIS_YEAR - 1} r.: ${uniq((x) => x.year === THIS_YEAR - 1)} aktów`; }
    }
    renderActivity(rows, min);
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
    html += `</tbody></table></div><div class="scale">mniej <i style="background:var(--line-2)"></i>${[0.15, 0.4, 0.7, 1].map((f) => `<i style="background:${shade(Math.ceil(f * max))}"></i>`).join("")} więcej (maks. ${max} w roku)</div>`;
    el.innerHTML = html;
    bindTips(el);
  }

  /** Aktywność legislacyjna: akty zmieniające rocznie, w podziale na obszary (z filtrem). */
  function renderActivity(rows, min) {
    const box = document.getElementById("activity");
    if (!box) return;
    const cats = [...byCategory()];
    const years = [];
    for (let y = min; y <= THIS_YEAR; y++) years.push(y);
    const series = cats.map(([c, ls], i) => ({ name: c, color: catColor(i), counts: years.map((y) => ls.reduce((a, l) => a + (rows[LAWS.indexOf(l)][y] || 0), 0)) }));
    const draw = (cat) => {
      const ss = cat ? series.filter((x) => x.name === cat).map((x) => ({ ...x, color: "var(--navy-2)" })) : series;
      const totals = years.map((_, i) => ss.reduce((a, x) => a + x.counts[i], 0));
      const max = Math.max(4, ...totals);
      const W = 1000, H = 300, pl = 34, pr = 6, pt = 12, pb = 26, iw = W - pl - pr, ih = H - pt - pb, bw = iw / years.length;
      const yS = (v) => pt + ih - (v / max) * ih;
      const step = max <= 10 ? 2 : max <= 40 ? 10 : max <= 100 ? 20 : 50;
      let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Akty zmieniające rocznie"><g class="grid">`;
      for (let v = 0; v <= max; v += step) svg += `<line x1="${pl}" x2="${W - pr}" y1="${yS(v)}" y2="${yS(v)}"/>`;
      svg += `</g><g class="axis">`;
      for (let v = 0; v <= max; v += step) svg += `<text x="${pl - 6}" y="${yS(v) + 4}" text-anchor="end">${v}</text>`;
      years.forEach((y, i) => { if (y % 5 === 0) svg += `<text x="${pl + i * bw + bw / 2}" y="${H - 8}" text-anchor="middle">${y}</text>`; });
      svg += `</g>`;
      years.forEach((y, i) => {
        let acc = 0;
        ss.forEach((x) => {
          const c = x.counts[i];
          if (!c) return;
          const y0 = yS(acc), y1 = yS(acc + c);
          acc += c;
          svg += `<rect class="bar" x="${pl + i * bw + 1.5}" y="${y1}" width="${Math.max(bw - 3, 1)}" height="${y0 - y1}" fill="${x.color}" data-tip="<b>${y}</b><br>${esc(x.name)}: ${c}<br>Razem w roku: ${totals[i]}"/>`;
        });
      });
      svg += `</svg>`;
      swap(box, svg);
      bindTips(box);
      document.getElementById("activity-legend").innerHTML = ss.map((x) => `<span><i style="background:${x.color}"></i>${esc(x.name)}</span>`).join("");
      // statystyki
      const sum = totals.reduce((a, b) => a + b, 0);
      const peakI = totals.indexOf(Math.max(...totals));
      const last10 = totals.slice(-10).reduce((a, b) => a + b, 0), prev10 = totals.slice(-20, -10).reduce((a, b) => a + b, 0);
      const chg = prev10 ? Math.round(((last10 - prev10) / prev10) * 100) : null;
      document.getElementById("activity-side").innerHTML = `<dl>
        <div><dt>Akty zmieniające${cat ? ` – ${esc(cat)}` : ""}</dt><dd>${sum.toLocaleString("pl-PL")}</dd></div>
        <div><dt>Rok z największą liczbą zmian</dt><dd>${years[peakI]}<small>${totals[peakI]} aktów</small></dd></div>
        <div><dt>Średnio rocznie (ostatnie 10 lat)</dt><dd>${(last10 / 10).toLocaleString("pl-PL", { maximumFractionDigits: 1 })}</dd></div>
        ${chg !== null ? `<div><dt>Ostatnie 10 lat vs poprzednie 10</dt><dd style="color:${chg >= 0 ? "var(--navy)" : "var(--ink-3)"}">${chg > 0 ? "+" : ""}${chg}%</dd></div>` : ""}
      </dl>`;
    };
    const st = window.__ovState || {};
    bindFilter("act-filter", (c) => { st.obszar = c; setQuery(st); draw(c); });
    draw(st.obszar || "");
  }

  function renderOverviewBars(rows, min) {
    const sum = (r) => Object.values(r).reduce((a, b) => a + b, 0);
    const yr = rows.reduce((a, r) => a + (r[THIS_YEAR] || 0), 0);
    const prev = rows.reduce((a, r) => a + (r[THIS_YEAR - 1] || 0), 0);
    const ky = document.getElementById("kpi-year");
    if (ky) {
      ky.textContent = yr;
      document.getElementById("kpi-year-sub").textContent = `w ${THIS_YEAR - 1} r.: ${prev}`;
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
    if (tl) tl.innerHTML = top.map(([l, v]) => `<li><span class="lbl"><a href="#/ustawa/${l.id}">${esc(l.name)}</a></span><span class="track"><span class="fill" style="width:${(v / tmax) * 100}%"></span></span><span class="v">${v}</span></li>`).join("");
  }

  function offlineNote() {
    return `<div class="notice">Nie udało się pobrać danych z <b>api.sejm.gov.pl</b> (brak połączenia lub blokada przeglądarki). Opracowanie redakcyjne poniżej jest dostępne, a wykresy pojawią się po odświeżeniu, gdy API będzie osiągalne. Możesz też wygenerować kopię danych skryptem <code>scripts/fetch-data.mjs</code>.</div>`;
  }

  function tlItem(m, withLaw) {
    return `<li class="tl-item ${m.impact}" id="ms-${withLaw && m.law ? esc(m.law.id) + "-" : ""}${esc(m.date)}">
      <div class="tl-date">${fmtD(m.date)}${withLaw ? `<a href="#/ustawa/${m.law.id}">${esc(m.law.short)}</a>` : ""}<span class="impact ${m.impact}">${IMPACT[m.impact]}</span></div>
      <div class="tl-title">${esc(m.title)}</div>
      <div class="diff">
        <div class="before"><span class="lbl">Było</span>${esc(m.before)}</div>
        <div class="arrow">→</div>
        <div class="after"><span class="lbl">Jest</span>${esc(m.after)}</div>
      </div>
    </li>`;
  }

  function lawList(activeId) {
    let html = `<nav class="law-list" aria-label="Lista ustaw">`;
    for (const [cat, laws] of byCategory()) {
      html += `<h4>${esc(cat)}</h4>` + laws.map((l) => `<a href="#/ustawa/${l.id}" class="${l.id === activeId ? "active" : ""}">${esc(l.name)}</a>`).join("");
    }
    return html + `</nav>`;
  }

  /** Kotwice wewnątrz strony (hash służy do routingu, więc przewijamy skryptem). */
  function bindGoto(root) {
    root.querySelectorAll("[data-go]").forEach((a) => a.addEventListener("click", (e) => {
      e.preventDefault();
      const t = document.getElementById(a.dataset.go);
      if (t) t.scrollIntoView({ behavior: "smooth", block: "start" });
    }));
  }
  const lawStatusClass = (st) => (/uchyl|wygas|utrat/i.test(st || "") ? "off" : /obowiąz|jednolit/i.test(st || "") ? "ok" : "");

  // ---------- perspektywa inwestora ----------
  const INV = window.INVESTOR || { laws: [], related: {}, notes: {}, rules: [], coreRe: /$^/, taxRe: /$^/ };
  const invScope = (p) => (INV.coreRe.test(p.title || "") ? "core" : INV.taxRe.test(p.title || "") ? "tax" : "");

  function viewInvestor(opts = {}) {
    const invLaws = INV.laws.map((id) => LAWS.find((l) => l.id === id)).filter(Boolean);
    const relLaws = Object.keys(INV.related).map((id) => LAWS.find((l) => l.id === id)).filter(Boolean);
    const all = [
      ...invLaws.flatMap((l) => l.milestones.map((m) => ({ ...m, law: l }))),
      ...relLaws.flatMap((l) => l.milestones.filter((m) => INV.related[l.id].includes(m.date)).map((m) => ({ ...m, law: l, note: INV.notes[`${l.id}@${m.date}`] }))),
    ].sort((a, b) => b.date.localeCompare(a.date));
    const future = all.filter((m) => m.date > TODAY).sort((a, b) => a.date.localeCompare(b.date));
    const groups = [...invLaws.map((l) => [l.id, l.short]), ["inne", "Inne ustawy (CIT, Prawo bankowe)"]];
    const st = { ustawa: groups.some(([id]) => id === opts.ustawa) ? opts.ustawa : "", projekty: opts.projekty === "podatki" ? "podatki" : "" };

    app.innerHTML = `
      <div class="page-head"><div>
        <div class="eyebrow">Dla inwestora</div>
        <h1>Zmiany prawa istotne dla inwestora</h1>
        <p>Rynek kapitałowy, fundusze i oszczędzanie emerytalne, opodatkowanie dochodów kapitałowych oraz nadzór i ochrona inwestorów – zasady obowiązujące dziś, najważniejsze reformy, ostatnie nowelizacje i projekty w Sejmie. Informacje prawne, nie porada inwestycyjna.</p>
      </div></div>

      <div class="kpis">
        <div class="kpi"><span>Ustawy w zakresie</span><b>${invLaws.length}</b><em>+ wybrane zmiany w CIT i Prawie bankowym</em></div>
        <div class="kpi"><span>Projekty w toku dotyczące inwestorów</span><b id="inv-k-open">…</b><em id="inv-k-open-sub">${TERM}. kadencja Sejmu</em></div>
        <div class="kpi"><span>Akty zmieniające te ustawy w ${THIS_YEAR} r.</span><b id="inv-k-year">…</b><em id="inv-k-year-sub">&nbsp;</em></div>
        <div class="kpi"><span>Zaplanowane zmiany</span><b>${future.length}</b><em>${future[0] ? `najbliższa: ${fmtD(future[0].date)} – ${esc(trunc(future[0].title, 40))}` : "brak w opracowaniu"}</em></div>
      </div>

      <div class="feature">
        <section class="lead-item">
          <div class="eyebrow">Projekty w Sejmie</div>
          <div class="panel-h" style="margin-top:6px"><div class="filters" id="inv-proj-f" role="group" aria-label="Rodzaj projektów">
            <button type="button" class="${st.projekty ? "" : "on"}" aria-pressed="${!st.projekty}" data-cat="">Bezpośrednio dotyczące inwestorów<span class="n" id="inv-n-core">…</span></button>
            <button type="button" class="${st.projekty ? "on" : ""}" aria-pressed="${!!st.projekty}" data-cat="podatki">Zmiany podatków dochodowych<span class="n" id="inv-n-tax">…</span></button>
          </div><span class="aside"><a id="inv-proj-all" href="#/sejm?zakres=inwestor">wszystkie w Pracach w Sejmie →</a></span></div>
          <p class="small muted" id="inv-proj-hint" style="margin:-4px 0 6px"></p>
          <div id="inv-proj"><p class="muted small">Ładowanie z API Sejmu…</p></div>
        </section>
        <aside class="next">
          <div class="panel-h"><h2>Co nadchodzi</h2></div>
          ${future.map((m) => `<div class="next-item"><div class="when">${fmtD(m.date)} · <span class="status pending">zaplanowane</span></div><div class="what"><a href="#/ustawa/${m.law.id}">${esc(m.title)}</a></div><div class="why">${esc(m.law.name)} – ${esc(trunc(m.after, 170))}</div></div>`).join("") || `<p class="muted">Brak zaplanowanych zmian w opracowaniu.</p>`}
          <div class="sub-h">Obowiązujące stawki podatku</div>
          <ul class="feed">${INV.rules.filter((r) => r.area === "Podatki").map((r) => `<li><span class="d"><a href="#/slownik/${r.law}/art/${r.art}">${esc(r.law.toUpperCase())} ${esc(r.ref)}</a></span><div class="x" style="margin:0">${esc(r.text)}</div></li>`).join("")}</ul>
        </aside>
      </div>

      <section class="card">
        <div class="panel-h"><h2>Zasady obowiązujące dziś</h2><span class="aside">kliknij przepis, aby przeczytać pełne brzmienie</span></div>
        <table class="rtable"><thead><tr><th>Obszar</th><th>Zasada</th><th>Przepis</th></tr></thead><tbody>
          ${INV.rules.map((r) => { const l = LAWS.find((x) => x.id === r.law); return `<tr><td data-l="Obszar">${esc(r.area)}</td><td>${esc(r.text)}</td><td class="num" data-l="Przepis"><a href="#/slownik/${r.law}/art/${r.art}">${esc(r.ref)}</a><span class="sub">${esc(l ? l.short : r.law)}</span></td></tr>`; }).join("")}
        </tbody></table>
      </section>

      <section class="card">
        <div class="panel-h"><h2>Najważniejsze zmiany dla inwestorów</h2><div class="filters" id="inv-tl-f" role="group" aria-label="Ustawa"><button type="button" class="${st.ustawa ? "" : "on"}" aria-pressed="${!st.ustawa}" data-cat="">Wszystkie</button>${groups.map(([id, n]) => `<button type="button" class="${id === st.ustawa ? "on" : ""}" aria-pressed="${id === st.ustawa}" data-cat="${id}">${esc(n)}</button>`).join("")}</div></div>
        <p class="small muted" id="inv-tl-note" style="margin-top:-4px"></p>
        <ol class="timeline" id="inv-tl"></ol>
      </section>

      <div class="grid-main">
        <section class="card">
          <div class="panel-h"><h2>Ostatnie nowelizacje</h2><span class="aside">akty zmieniające ustawy z zakresu inwestora</span></div>
          <div id="inv-amend"><p class="muted small">Ładowanie z API Sejmu…</p></div>
        </section>
        <section class="card">
          <div class="panel-h"><h2>Ustawy w zakresie</h2></div>
          <ul class="feed">${invLaws.map((l) => `<li><span class="d"><a href="#/ustawa/${l.id}">${esc(l.short)}</a></span><div><div class="t"><a href="#/ustawa/${l.id}">${esc(l.name)}</a></div><div class="x">${esc(INV.notes[l.id] || "")}</div><div class="m"><a href="#/slownik/${l.id}">przepisy i pojęcia</a></div></div></li>`).join("")}</ul>
        </section>
      </div>`;

    // oś zmian z filtrem ustawy
    const tl = document.getElementById("inv-tl");
    const drawTl = () => {
      const list = all.filter((m) => !st.ustawa || (st.ustawa === "inne" ? !INV.laws.includes(m.law.id) : m.law.id === st.ustawa));
      document.getElementById("inv-tl-note").textContent = st.ustawa && st.ustawa !== "inne" ? INV.notes[st.ustawa] || "" : st.ustawa === "inne" ? "Wybrane zmiany z innych ustaw, istotne dla inwestorów." : `${list.length} zmian w ${invLaws.length} ustawach i wybranych zmianach z innych ustaw.`;
      const more = !st.all && list.length > 8;
      swap(tl, (more ? list.slice(0, 8) : list).map((m) => tlItem(m, true).replace('<div class="diff">', m.note ? `<p class="small" style="margin:0 0 6px;color:var(--ink-2)"><b>Dla inwestora:</b> ${esc(m.note)}</p><div class="diff">` : '<div class="diff">')).join("") + (more ? `<li><button type="button" class="btn" id="inv-tl-more">Pokaż wszystkie (${list.length})</button></li>` : "") || `<li class="muted">Brak zmian.</li>`);
      const mb = document.getElementById("inv-tl-more");
      if (mb) mb.addEventListener("click", () => { st.all = true; drawTl(); });
    };
    bindFilter("inv-tl-f", (c) => { st.ustawa = c; st.all = false; setQuery({ ustawa: st.ustawa, projekty: st.projekty }); drawTl(); });
    drawTl();

    // projekty w Sejmie
    let invProcs = null;
    const drawProj = () => {
      const el = document.getElementById("inv-proj");
      if (!invProcs) return;
      const kind = st.projekty === "podatki" ? "tax" : "core";
      const list = invProcs.filter((p) => p.scope === kind).sort((a, b) => String(b.changeDate || b.processStartDate).localeCompare(String(a.changeDate || a.processStartDate)));
      document.getElementById("inv-proj-hint").textContent = kind === "tax" ? "Projekty zmian PIT i CIT – mogą dotyczyć opodatkowania dochodów kapitałowych; sprawdź treść projektu." : "Rynek kapitałowy, fundusze, obligacje, PPK i fundusze emerytalne, kryptoaktywa, nadzór i gwarantowanie depozytów.";
      document.getElementById("inv-proj-all").href = `#/sejm?zakres=${kind === "tax" ? "podatki" : "inwestor"}`;
      swap(el, list.length ? `<ul class="feed">${list.slice(0, 7).map((p) => { const stg = p.ELI ? ["Ogłoszony w Dz.U.", "ok"] : p.passed === true ? ["Uchwalony", "ok"] : ["W toku", "pending"]; return `<li><span class="d">${fmtD(p.changeDate || p.processStartDate)}<br><span class="small">druk ${esc(p.number)}</span></span><div><div class="t"><a href="#/sejm/proces/${encodeURIComponent(p.number)}">${esc(p.title)}</a></div><div class="m"><span class="status ${stg[1]}">${stg[0]}</span><span>${esc(initiatorOf(p))}</span>${p.ELI ? `<a href="${eliText(p.ELI, "pdf")}" target="_blank" rel="noopener">${esc(p.displayAddress || p.ELI)} ↗</a>` : ""}</div></div></li>`; }).join("")}</ul>` : `<p class="muted">Brak projektów.</p>`);
    };
    bindFilter("inv-proj-f", (c) => { st.projekty = c; setQuery({ ustawa: st.ustawa, projekty: st.projekty }); drawProj(); });
    getJSON(`/sejm/term${TERM}/processes?limit=5000`).then((procs) => {
      if (!document.getElementById("inv-proj")) return;
      invProcs = (procs || []).filter((p) => p.documentType === "projekt ustawy" || p.documentType === "projekt uchwały").map((p) => ({ ...p, scope: invScope(p) })).filter((p) => p.scope);
      const core = invProcs.filter((p) => p.scope === "core");
      document.getElementById("inv-n-core").textContent = core.length;
      document.getElementById("inv-n-tax").textContent = invProcs.filter((p) => p.scope === "tax").length;
      document.getElementById("inv-k-open").textContent = core.filter((p) => p.passed !== true).length;
      document.getElementById("inv-k-open-sub").textContent = `z ${core.length} projektów w ${TERM}. kadencji`;
      drawProj();
    }).catch(() => { const el = document.getElementById("inv-proj"); if (el) el.innerHTML = offlineNote(); document.getElementById("inv-k-open").textContent = "–"; });

    // ostatnie nowelizacje ustaw z zakresu inwestora
    Promise.all(invLaws.map((l) => lawHistory(l).then((h) => ({ l, h })).catch(() => ({ l, h: [] })))).then(async (rows) => {
      const el = document.getElementById("inv-amend");
      if (!el) return;
      const items = rows.flatMap(({ l, h }) => ((h.find((x) => x.current) || {}).amend || []).map((a) => ({ ...a, law: l })));
      // akt zmieniający kilka ustaw liczymy raz; w podpisie – liczba zmienionych ustaw
      const acts = (y) => new Set(items.filter((a) => a.year === y).map((a) => a.id)).size;
      document.getElementById("inv-k-year").textContent = acts(THIS_YEAR);
      document.getElementById("inv-k-year-sub").textContent = `${items.filter((a) => a.year === THIS_YEAR).length} zmian ustaw · w ${THIS_YEAR - 1} r.: ${acts(THIS_YEAR - 1)} aktów`;
      // ten sam akt może zmieniać kilka ustaw – grupujemy
      const by = new Map();
      items.forEach((a) => { if (!by.has(a.id)) by.set(a.id, { ...a, laws: [] }); by.get(a.id).laws.push(a.law); });
      const pos = (a) => +(a.id.split("/")[2] || 0);
      const latest = [...by.values()].sort((a, b) => b.year - a.year || pos(b) - pos(a)).slice(0, 8);
      el.innerHTML = `<ul class="feed">${latest.map((a) => `<li><span class="d">${a.year}<br><a class="small" href="${eliText(a.id, "pdf")}" target="_blank" rel="noopener">${esc(a.id.replace(/\//g, " "))}</a></span><div><div class="t" data-title="${esc(a.id)}"><span class="muted">…</span></div><div class="m">zmienia: ${a.laws.map((l) => `<a href="#/ustawa/${l.id}">${esc(l.short)}</a>`).join(", ")}</div></div></li>`).join("")}</ul>`;
      el.querySelectorAll("[data-title]").forEach(async (t) => {
        try { const a = await getAct(t.dataset.title); t.textContent = a.title || ""; } catch (_) { t.innerHTML = `<a href="${eliPage(t.dataset.title)}" target="_blank" rel="noopener">ELI ↗</a>`; }
      });
    });
  }

  // ---------- prawo UE ----------
  let euData = null;
  const loadEU = () => (euData = euData || fetch("data/eu.json").then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).catch((e) => { euData = null; throw e; })); // po błędzie kolejne wejście próbuje ponownie
  const eurlex = (celex) => `https://eur-lex.europa.eu/legal-content/PL/TXT/?uri=CELEX:${encodeURIComponent(celex)}`;
  const eurlexProc = (proc) => { const m = /(\d{4})\/(\d{4})/.exec(proc || ""); return m ? `https://eur-lex.europa.eu/procedure/PL/${m[1]}_${+m[2]}` : ""; };
  const lawShort = (id) => (LAWS.find((l) => l.id === id) || {}).short || id;
  // „DYREKTYWA PARLAMENTU EUROPEJSKIEGO I RADY w sprawie…” → „Dyrektywa Parlamentu Europejskiego i Rady w sprawie…”
  const euTitle = (t) => {
    const w = String(t || "").split(" ");
    const keep = /^\(?(UE|WE|EWG|EOG|EBC|UE,|Euratom\)?)\)?,?$/;
    const cap = new Set(["parlamentu", "europejskiego", "rady", "komisji"]);
    for (let i = 0; i < w.length && !/[a-ząćęłńóśźż]/.test(w[i]); i++) {
      if (w[i] === "I") { w[i] = "i"; continue; }
      if (keep.test(w[i]) || /\d/.test(w[i]) || !/[A-ZĄĆĘŁŃÓŚŹŻ]{2,}/.test(w[i])) continue;
      const l = w[i].toLowerCase();
      w[i] = i === 0 || cap.has(l) ? l.charAt(0).toUpperCase() + l.slice(1) : l;
    }
    return w.join(" ").replace(/(Parlamentu Europejskiego i)\s+rady\b/g, "$1 Rady"); // literówka w części tytułów źródłowych
  };
  const euName = (a) => a.short || trunc(euTitle(a.title).replace(/\s*\(Tekst mający znaczenie dla EOG\)\s*/i, ""), 90);
  const EU_PHASES = [["com", "Wniosek KE"], ["opinion", "Opinie"], ["ep", "Parlament Europejski"], ["council", "Rada UE"], ["trilogue", "Trilog i porozumienie"], ["adopted", "Przyjęcie i publikacja"]];
  const EU_STATUS = { pending: ["W toku", "pending"], final: ["Przyjęty – czeka na publikację", "ok"], adopted: ["Przyjęty", "ok"], withdrawn: ["Wycofany", "off"] };
  const stalled = (p) => p.status === "pending" && p.events.length && p.events[p.events.length - 1].to < new Date(Date.now() - 730 * 864e5).toISOString().slice(0, 10);
  const SVC = { FISMA: "rynek finansowy", TAXUD: "podatki", ECFIN: "finanse publiczne" };
  const lastEvent = (p) => [...(p.events || [])].reverse().find((e) => e.phase !== "other") || (p.events || [])[p.events.length - 1];
  const reached = (p) => {
    const set = new Set((p.events || []).map((e) => e.phase));
    if (p.status === "adopted" || p.status === "final") set.add("adopted");
    return set;
  };
  function euSteps(p) {
    const r = reached(p);
    const lastIdx = Math.max(...EU_PHASES.map(([k], i) => (r.has(k) ? i : -1)));
    return `<ol class="eu-steps" aria-label="Etapy procedury UE">${EU_PHASES.map(([k, n], i) => { const done = r.has(k) || i < lastIdx, now = i === lastIdx && p.status === "pending"; return `<li class="${done ? "done" : ""}${now ? " now" : ""}"${now ? ' aria-current="step"' : ""}><span class="lbl">${n}</span><span class="sr-only">${now ? " – obecny etap" : done ? " – zakończony" : " – przed nami"}</span></li>`; }).join("")}</ol>`;
  }
  function propItem(p, withSteps) {
    const le = lastEvent(p);
    const st = EU_STATUS[p.status];
    return `<li><span class="d">${fmtD(p.date)}<br><span class="small">${esc(p.com || p.celex)}</span></span><div>
      <div class="t"><a href="#/ue/wniosek/${encodeURIComponent(p.celex)}">${esc(trunc(euTitle(p.title), 210))}</a></div>
      <div class="m"><span class="status ${st[1]}">${st[0]}</span>${p.status === "adopted" && p.adopted ? `<span>${fmtD(p.adopted.date)}</span>` : le ? `<span>${esc(le.label)} · ${fmtD(le.to || le.date)}</span>` : ""}${stalled(p) ? `<span class="muted">bez postępu od ${esc((p.events[p.events.length - 1].to || "").slice(0, 4))} r.</span>` : ""}<span>${esc(SVC[p.svc] || p.svc)}</span>${p.laws.length ? `<span>w Polsce: ${p.laws.slice(0, 4).map((l) => `<a href="#/ustawa/${l}">${esc(lawShort(l))}</a>`).join(", ")}</span>` : ""}</div>
      ${withSteps ? euSteps(p) : ""}</div></li>`;
  }

  function viewEU(opts = {}) {
    const st = { obszar: ["FISMA", "TAXUD"].includes(opts.obszar) ? opts.obszar : "", ustawa: LAWS.some((l) => l.id === opts.ustawa) ? opts.ustawa : "", q: opts.q || "", status: ["adopted", "all"].includes(opts.status) ? opts.status : "" };
    app.innerHTML = `
      <div class="page-head"><div>
        <div class="eyebrow">Prawo UE</div>
        <h1>Prawo Unii Europejskiej a polskie prawo finansowe</h1>
        <p>Które dyrektywy i rozporządzenia UE stoją za zmianami polskich ustaw, co zmienia się w nich w Unii i jakie wnioski Komisji Europejskiej są w toku – zanim trafią do Sejmu. Dane: API Sejmu (akty UE wskazane przy każdej nowelizacji) i CELLAR, czyli baza EUR-Lex.</p>
      </div></div>
      <div id="eu-body"><div class="skeleton" style="height:420px"></div></div>`;
    const body = document.getElementById("eu-body");
    loadEU().then((eu) => {
      if (!document.getElementById("eu-body")) return;
      const tot = Object.values(eu.stats).reduce((s, y) => s + Object.values(y).reduce((a, v) => a + v[0], 0), 0);
      const euN = Object.values(eu.stats).reduce((s, y) => s + Object.values(y).reduce((a, v) => a + v[1], 0), 0);
      const pending = eu.proposals.filter((p) => p.status === "pending" || p.status === "final").sort((a, b) => (stalled(a) - stalled(b)) || b.date.localeCompare(a.date));
      const yearAgo = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10);
      const adopted = eu.proposals.filter((p) => p.status === "adopted" && p.adopted && p.adopted.date >= yearAgo).sort((a, b) => b.adopted.date.localeCompare(a.adopted.date));
      const deadlines = eu.acts.map((a) => ({ d: a.transp.filter((d) => d >= TODAY).sort()[0], a })).filter((x) => x.d).sort((x, y) => x.d.localeCompare(y.d));
      const lawShare = LAWS.map((l) => { const y = Object.values(eu.stats[l.id] || {}); const t = y.reduce((s, v) => s + v[0], 0), e = y.reduce((s, v) => s + v[1], 0); return { l, t, e, share: t ? e / t : 0 }; }).filter((x) => x.t >= 5).sort((a, b) => b.share - a.share);

      body.innerHTML = `
        <div class="kpis">
          <div class="kpi"><span>Akty zmieniające wykonujące prawo UE</span>${eu.totals ? `<b>${Math.round((100 * eu.totals.euActs) / Math.max(eu.totals.acts, 1))}%<small>${eu.totals.euActs} z ${eu.totals.acts}</small></b><em>${LAWS.length} ustaw, od ${eu.since} r. · akt zbiorczy liczony raz</em>` : `<b>${Math.round((100 * euN) / Math.max(tot, 1))}%<small>${euN} z ${tot}</small></b><em>${LAWS.length} ustaw, od ${eu.since} r.</em>`}</div>
          <div class="kpi"><span>Wnioski Komisji w toku</span><b>${pending.length}</b><em>DG FISMA i DG TAXUD · ${pending.filter((p) => stalled(p)).length} bez postępu od 2 lat</em></div>
          <div class="kpi"><span>Projekty w Sejmie wykonujące prawo UE</span><b id="eu-k-sejm">…</b><em id="eu-k-sejm-sub">${TERM}. kadencja, obszar finansów</em></div>
          <div class="kpi"><span>Najbliższy termin transpozycji</span><b>${deadlines[0] ? fmtD(deadlines[0].d) : "–"}</b><em>${deadlines[0] ? esc(trunc(euName(deadlines[0].a), 60)) : "brak w zestawie"}</em></div>
        </div>

        <div class="feature">
          <section class="lead-item">
            <div class="eyebrow">W toku w Unii Europejskiej</div>
            <div class="panel-h" style="margin-top:6px"><div class="filters" id="eu-prop-f" role="group" aria-label="Obszar wniosków">
              <button type="button" data-cat="" class="${st.obszar ? "" : "on"}" aria-pressed="${!st.obszar}">Wszystkie<span class="n">${pending.length}</span></button>
              <button type="button" data-cat="FISMA" class="${st.obszar === "FISMA" ? "on" : ""}" aria-pressed="${st.obszar === "FISMA"}">Rynek finansowy<span class="n">${pending.filter((p) => p.svc === "FISMA").length}</span></button>
              <button type="button" data-cat="TAXUD" class="${st.obszar === "TAXUD" ? "on" : ""}" aria-pressed="${st.obszar === "TAXUD"}">Podatki<span class="n">${pending.filter((p) => p.svc === "TAXUD").length}</span></button>
            </div></div>
            <p class="small muted" style="margin:-4px 0 6px">Wnioski Komisji Europejskiej, nad którymi pracują Parlament Europejski i Rada UE. Po przyjęciu dyrektywę trzeba wdrożyć ustawą – wtedy trafia do Sejmu.</p>
            <ul class="feed" id="eu-prop"></ul>
          </section>
          <aside class="next">
            <div class="panel-h"><h2>Terminy wdrożenia</h2></div>
            ${deadlines.slice(0, 5).map(({ d, a }) => `<div class="next-item"><div class="when">${fmtD(d)} · <span class="status pending">termin transpozycji (kolejny)</span></div><div class="what"><a href="#/ue?q=${encodeURIComponent(a.celex)}#eu-acts">${esc(euName(a))}</a></div><div class="why">w Polsce: ${Object.keys(a.laws).slice(0, 4).map((l) => `<a href="#/ustawa/${l}">${esc(lawShort(l))}</a>`).join(", ")}</div></div>`).join("") || `<p class="muted">Brak przyszłych terminów w zestawie.</p>`}
            <div class="sub-h">Przyjęte w ostatnich 12 miesiącach</div>
            <ul class="feed">${adopted.slice(0, 6).map((p) => `<li><span class="d">${fmtD(p.adopted.date)}</span><div class="x" style="margin:0"><a href="#/ue/wniosek/${encodeURIComponent(p.celex)}">${esc(trunc(euTitle(p.title), 120))}</a></div></li>`).join("") || `<li class="muted">Brak.</li>`}</ul>
          </aside>
        </div>

        <div class="grid-main">
          <section class="card">
            <div class="panel-h"><h2>Projekty w Sejmie wykonujące prawo UE</h2><span class="aside"><a href="#/sejm?zakres=ue">wszystkie w Pracach w Sejmie →</a></span></div>
            <div id="eu-sejm"><p class="muted small">Ładowanie z API Sejmu…</p></div>
          </section>
          <section class="card">
            <div class="panel-h"><h2>Wpływ UE na ustawy</h2><span class="aside">nowelizacje od ${eu.since} r. · ustawy z min. 5 zmianami</span></div>
            <ul class="eu-bars">${lawShare.map((x) => `<li><a href="#/ue?ustawa=${x.l.id}#eu-acts">${esc(x.l.short)}</a><span class="bar" role="img" aria-label="${Math.round(100 * x.share)}% nowelizacji wykonuje prawo UE"><i style="width:${(100 * x.share).toFixed(1)}%"></i></span><span class="v">${Math.round(100 * x.share)}%<small>${x.e}/${x.t}</small></span></li>`).join("")}</ul>
            <p class="small muted">Udział aktów zmieniających, przy których Dziennik Ustaw wskazuje wdrażany lub wykonywany akt UE.</p>
          </section>
        </div>

        <section class="card" id="eu-acts">
          <div class="panel-h"><h2>Akty UE kształtujące polskie prawo finansowe</h2><span class="aside" id="eu-acts-n"></span></div>
          <div class="toolbar">
            <input id="eu-q" type="search" placeholder="Szukaj: MiFID, VAT, 2014/65, CELEX…" aria-label="Szukaj aktu UE" value="${esc(st.q)}">
            <select id="eu-law" aria-label="Ustawa"><option value="">Wszystkie ustawy</option>${LAWS.map((l) => `<option value="${l.id}" ${l.id === st.ustawa ? "selected" : ""}>${esc(l.name)}</option>`).join("")}</select>
          </div>
          <div id="eu-acts-list"></div>
        </section>
        <p class="small muted">Dane UE pobrane ${fmtD(eu.generated)} skryptem <code>scripts/build_eu.py</code>. Pominięto akty UE powoływane w nowelizacjach przy okazji (np. RODO, ogólne zasady pomocy publicznej). Wiążące są teksty w Dzienniku Urzędowym UE i Dzienniku Ustaw.</p>`;

      // wnioski w toku
      const drawProps = () => swap(document.getElementById("eu-prop"), pending.filter((p) => !st.obszar || p.svc === st.obszar).slice(0, 8).map((p) => propItem(p, true)).join("") || `<li class="muted">Brak wniosków.</li>`);
      bindFilter("eu-prop-f", (c) => { st.obszar = c; setQuery({ obszar: st.obszar, ustawa: st.ustawa, q: st.q }); drawProps(); });
      drawProps();

      // akty UE
      const listEl = document.getElementById("eu-acts-list");
      let showAll = false;
      const drawActs = () => {
        const q = fold(st.q.trim());
        const list = eu.acts.filter((a) => (!st.ustawa || a.laws[st.ustawa]) && (!q || fold(`${a.short} ${a.title} ${a.celex}`).includes(q)))
          .sort((a, b) => (st.ustawa ? b.laws[st.ustawa] - a.laws[st.ustawa] : 0) || b.pl.length - a.pl.length);
        document.getElementById("eu-acts-n").textContent = `${list.length} z ${eu.acts.length}`;
        const rows = showAll ? list : list.slice(0, matchMedia("(max-width: 760px)").matches ? 10 : 25);
        swap(listEl, list.length ? `<table class="rtable eu-table"><thead><tr><th>Akt UE</th><th>Zmieniane ustawy</th><th class="r">Wdrożenia w PL</th><th class="r">Zmiany w UE</th></tr></thead><tbody>
          ${rows.map((a) => { const am = a.amendedBy || []; const lastPl = a.pl[a.pl.length - 1]; return `<tr>
            <td class="t"><button type="button" class="linkish" data-eu="${esc(a.celex)}" aria-expanded="false">${esc(euName(a))}</button><span class="sub">${a.type} ${esc(a.celex.slice(1, 5))}/${esc(String(+a.celex.slice(6)))} · <a href="${eurlex(a.celex)}" target="_blank" rel="noopener">EUR-Lex ↗</a>${a.inForce === false ? ` · <span class="status off">nie obowiązuje</span>` : ""}${a.short ? `<br>${esc(trunc(euTitle(a.title), 140))}` : ""}</span></td>
            <td data-l="Ustawy">${Object.keys(a.laws).slice(0, 5).map((l) => `<a class="chip" href="#/ustawa/${l}">${esc(lawShort(l))}</a>`).join(" ")}${Object.keys(a.laws).length > 5 ? ` <span class="muted small">+${Object.keys(a.laws).length - 5}</span>` : ""}</td>
            <td class="num r" data-l="Wdrożenia w PL">${a.pl.length}<span class="sub">ostatnio ${lastPl ? lastPl.date.slice(0, 4) : "–"}</span></td>
            <td class="num r" data-l="Zmiany w UE">${am.length}<span class="sub">${am.length ? `ostatnio ${am[am.length - 1].date.slice(0, 4)}` : "od 2015"}</span></td></tr>`; }).join("")}
          </tbody></table>${!showAll && list.length > rows.length ? `<p><button type="button" class="btn" id="eu-more">Pokaż wszystkie (${list.length})</button></p>` : ""}` : `<p class="muted">Brak aktów spełniających kryteria.</p>`);
        const mb = document.getElementById("eu-more");
        if (mb) mb.addEventListener("click", () => { showAll = true; drawActs(); });
      };
      listEl.addEventListener("click", (e) => {
        const b = e.target.closest("[data-eu]");
        if (!b) return;
        const tr = b.closest("tr"), next = tr.nextElementSibling;
        if (next && next.classList.contains("stages-row")) { next.remove(); b.setAttribute("aria-expanded", "false"); return; }
        b.setAttribute("aria-expanded", "true");
        const a = eu.acts.find((x) => x.celex === b.dataset.eu);
        const pl = [...a.pl].reverse().filter((p) => !st.ustawa || p.laws.includes(st.ustawa));
        tr.insertAdjacentHTML("afterend", `<tr class="stages-row"><td colspan="4"><div class="eu-detail">
          <div><div class="sub-h">Wdrożenie w Polsce (${pl.length})</div><ul class="feed">${pl.slice(0, 12).map((p) => `<li><span class="d">${fmtD(p.date)}</span><div><div class="x" style="margin:0"><a href="${eliText(p.eli, "pdf")}" target="_blank" rel="noopener">${esc(p.title)}</a></div><div class="m">zmienia: ${p.laws.map((l) => `<a href="#/ustawa/${l}">${esc(lawShort(l))}</a>`).join(", ")}</div></div></li>`).join("")}</ul>${pl.length > 12 ? `<p class="small muted">… i ${pl.length - 12} wcześniejszych</p>` : ""}</div>
          <div><div class="sub-h">Zmiany aktu w UE od 2015 r. (${(a.amendedBy || []).length})</div>${(a.amendedBy || []).length ? `<ul class="feed">${[...a.amendedBy].reverse().slice(0, 10).map((m) => `<li><span class="d">${fmtD(m.date)}</span><div class="x" style="margin:0"><a href="${eurlex(m.celex)}" target="_blank" rel="noopener">${esc(trunc(euTitle(m.title) || m.celex, 160))}</a></div></li>`).join("")}</ul>` : `<p class="muted small">Brak zmian od 2015 r.</p>`}
          ${a.transp.length ? `<p class="small">Terminy transpozycji: ${a.transp.map(fmtD).join(", ")}</p>` : ""}
          ${eu.proposals.some((p) => p.status === "pending" && p.amends.some((t) => t.celex === a.celex)) ? `<div class="sub-h">Wnioski w toku, które go zmienią</div><ul class="feed">${eu.proposals.filter((p) => p.status === "pending" && p.amends.some((t) => t.celex === a.celex)).map((p) => propItem(p, false)).join("")}</ul>` : ""}</div>
        </div></td></tr>`);
      });
      let raf;
      document.getElementById("eu-q").addEventListener("input", (e) => { st.q = e.target.value; showAll = false; setQuery({ obszar: st.obszar, ustawa: st.ustawa, q: st.q.trim() }); cancelAnimationFrame(raf); raf = requestAnimationFrame(drawActs); });
      document.getElementById("eu-law").addEventListener("change", (e) => { st.ustawa = e.target.value; showAll = false; setQuery({ obszar: st.obszar, ustawa: st.ustawa, q: st.q.trim() }); drawActs(); });
      drawActs();
      if (st.ustawa || st.q) document.getElementById("eu-acts").scrollIntoView({ block: "start", behavior: "instant" });

      // projekty w Sejmie (na żywo)
      const cats = window.PROCESS_CATEGORIES || [];
      getJSON(`/sejm/term${TERM}/processes?limit=5000`).then((procs) => {
        const el = document.getElementById("eu-sejm");
        if (!el) return;
        const list = (procs || []).filter((p) => p.UE === "ENFORCEMENT" && (cats.some((c) => c.re.test(p.title || "")) || invScope(p))).sort((a, b) => String(b.changeDate || "").localeCompare(String(a.changeDate || "")));
        const open = list.filter((p) => p.passed !== true && !p.ELI);
        document.getElementById("eu-k-sejm").textContent = open.length;
        document.getElementById("eu-k-sejm-sub").textContent = `w toku · z ${list.length} w ${TERM}. kadencji`;
        el.innerHTML = list.length ? `<ul class="feed">${list.slice(0, 7).map((p) => { const s = p.ELI ? ["Ogłoszony w Dz.U.", "ok"] : p.passed === true ? ["Uchwalony", "ok"] : ["W toku", "pending"]; return `<li><span class="d">${fmtD(p.changeDate || p.processStartDate)}<br><span class="small">druk ${esc(p.number)}</span></span><div><div class="t"><a href="#/sejm/proces/${encodeURIComponent(p.number)}">${esc(p.title)}</a></div><div class="m"><span class="status ${s[1]}">${s[0]}</span>${p.ELI ? `<a href="${eliText(p.ELI, "pdf")}" target="_blank" rel="noopener">${esc(p.displayAddress || p.ELI)} ↗</a>` : ""}</div></div></li>`; }).join("")}</ul>` : `<p class="muted">Brak projektów.</p>`;
      }).catch(() => { const el = document.getElementById("eu-sejm"); if (el) el.innerHTML = offlineNote(); document.getElementById("eu-k-sejm").textContent = "–"; });
    }).catch(() => { body.innerHTML = `<p class="muted">Nie udało się wczytać danych UE (data/eu.json).</p>`; });
  }

  function viewEUProposal(celex) {
    app.innerHTML = `<div class="skeleton" style="height:300px"></div>`;
    loadEU().then((eu) => {
      const p = eu.proposals.find((x) => x.celex === celex);
      if (!p) { history.replaceState(null, "", "#/ue"); return viewEU({}); }
      const st = EU_STATUS[p.status];
      const procUrl = eurlexProc(p.procedure);
      const evs = [...p.events].filter((e) => e.phase !== "other").reverse();
      app.innerHTML = `
        <ol class="crumbs" aria-label="Ścieżka nawigacji"><li><a href="#/ue">Prawo UE</a></li><li><a href="#/ue?obszar=${p.svc}">${esc(SVC[p.svc] || p.svc)}</a></li><li aria-current="page">${esc(p.com || p.celex)}</li></ol>
        <div class="page-head"><div>
          <div class="eyebrow">Wniosek Komisji Europejskiej · ${esc(p.kind)}</div>
          <h1 style="font-size:1.5rem">${esc(euTitle(p.title))}</h1>
          <p>${esc(p.com || "")}${p.procedure ? ` · procedura ${esc(p.procedure)}` : ""} · przedstawiony ${fmtD(p.date)} · <span class="status ${st[1]}">${st[0]}</span>${p.adopted ? ` · przyjęty akt: <a href="${eurlex(p.adopted.celex)}" target="_blank" rel="noopener">${esc(p.adopted.celex)} ↗</a> (${fmtD(p.adopted.date)})` : ""}</p>
        </div></div>
        <section class="card">
          <div class="panel-h"><h2>Etap procedury</h2><span class="aside">${procUrl ? `<a href="${procUrl}" target="_blank" rel="noopener">przebieg w EUR-Lex ↗</a> · ` : ""}<a href="${eurlex(p.celex)}" target="_blank" rel="noopener">tekst wniosku ↗</a></span></div>
          ${euSteps(p)}
          <ol class="timeline eu-events">${evs.map((e) => `<li class="tl-item"><div class="tl-date">${fmtD(e.date)}</div><div class="tl-title" style="font-weight:500">${esc(e.label)}${e.n > 1 ? ` <span class="muted small">· ${e.n} posiedzeń/zdarzeń do ${fmtD(e.to)}</span>` : ""}</div></li>`).join("") || `<li class="muted">Brak zdarzeń w bazie CELLAR.</li>`}</ol>
        </section>
        <div class="grid-main">
          <section class="card">
            <div class="panel-h"><h2>Zmienia akty UE</h2></div>
            ${p.amends.length ? `<ul class="feed">${p.amends.map((t) => { const a = eu.acts.find((x) => x.celex === t.celex); return `<li><span class="d">${esc(t.celex)}</span><div><div class="t"><a href="${a ? `#/ue?q=${encodeURIComponent(t.celex)}` : eurlex(t.celex)}"${a ? "" : ' target="_blank" rel="noopener"'}>${esc(a ? euName(a) : trunc(t.name || t.celex, 140))}</a></div>${a ? `<div class="m">w Polsce: ${Object.keys(a.laws).slice(0, 5).map((l) => `<a href="#/ustawa/${l}">${esc(lawShort(l))}</a>`).join(", ")}</div>` : ""}</div></li>`; }).join("")}</ul>` : `<p class="muted">Nowy akt – nie zmienia istniejących aktów UE.</p>`}
          </section>
          <section class="card">
            <div class="panel-h"><h2>Może zmienić w Polsce</h2></div>
            ${p.laws.length ? `<ul class="feed">${p.laws.map((l) => { const law = LAWS.find((x) => x.id === l); return `<li><span class="d"><a href="#/ustawa/${l}">${esc(law.short)}</a></span><div class="x" style="margin:0">${esc(law.name)}</div></li>`; }).join("")}</ul><p class="small muted">Ustawy, którymi Polska wdrażała akty UE zmieniane tym wnioskiem.</p>` : `<p class="muted">Brak powiązania z ustawami w zestawie – sprawdź treść wniosku.</p>`}
          </section>
        </div>`;
    }).catch(() => { app.innerHTML = `<p class="muted">Nie udało się wczytać danych UE.</p>`; });
  }

  /** Katalog ustaw: punkt wejścia do szczegółowego przeglądu wybranej ustawy. */
  function viewLawIndex(opts = {}) {
    const cats = [...byCategory().keys()];
    const st = { q: opts.q || "", obszar: cats.includes(opts.obszar) ? opts.obszar : "", sort: ["nazwa", "nowelizacje", "zmiana", "wejscie"].includes(opts.sort) ? opts.sort : "" };
    const live = {}; // dane z API Sejmu, uzupełniane po wczytaniu
    app.innerHTML = `
      <div class="page-head"><div>
        <div class="eyebrow">Ustawy · ${LAWS.length} aktów w ${cats.length} obszarach</div>
        <h1>Katalog ustaw</h1>
        <p>Wybierz ustawę, aby otworzyć jej pełny przegląd: co się zmieniło od pierwotnego brzmienia, historię reform „było → jest”, strukturę i tekst przepisów, aktywność legislacyjną oraz wszystkie akty zmieniające.</p>
      </div></div>
      <div class="filters" id="li-cat" role="group" aria-label="Obszar" style="margin-bottom:12px"><button type="button" class="${st.obszar ? "" : "on"}" aria-pressed="${!st.obszar}" data-cat="">Wszystkie<span class="n">${LAWS.length}</span></button>${cats.map((c) => `<button type="button" class="${c === st.obszar ? "on" : ""}" aria-pressed="${c === st.obszar}" data-cat="${esc(c)}">${esc(c)}<span class="n">${LAWS.filter((l) => l.category === c).length}</span></button>`).join("")}</div>
      <div class="toolbar">
        <input type="search" id="li-q" placeholder="Szukaj ustawy po nazwie, np. VAT, obligacje, fundusze…" aria-label="Szukaj ustawy" value="${esc(st.q)}">
        <select id="li-sort" aria-label="Sortowanie">
          <option value="">Według obszaru</option><option value="nazwa">Nazwa A–Z</option><option value="nowelizacje">Najwięcej nowelizacji</option><option value="zmiana">Ostatnio zmieniane</option><option value="wejscie">Najnowsze ustawy</option>
        </select>
      </div>
      <div class="mon"><div class="count" id="li-count"></div><div id="li-list"></div></div>`;
    document.getElementById("li-sort").value = st.sort;

    const spark = (counts) => {
      const max = Math.max(1, ...counts), w = 4, gap = 1.5, h = 26;
      return `<svg class="spark" viewBox="0 0 ${counts.length * (w + gap)} ${h}" width="${counts.length * (w + gap)}" height="${h}" aria-hidden="true">${counts.map((c, i) => `<rect x="${i * (w + gap)}" y="${h - Math.max(c ? 2 : 1, (c / max) * h)}" width="${w}" height="${Math.max(c ? 2 : 1, (c / max) * h)}" fill="${c ? "var(--navy-2)" : "var(--line-2)"}"/>`).join("")}</svg>`;
    };
    const SPARK_YEARS = 20;
    const render = (quiet) => {
      const q = fold(st.q);
      let list = LAWS.filter((l) => (!st.obszar || l.category === st.obszar) && (!q || fold(`${l.name} ${l.short} ${l.current.title}`).includes(q)));
      const key = {
        nazwa: (a, b) => a.name.localeCompare(b.name, "pl"),
        nowelizacje: (a, b) => ((live[b.id] || {}).total || 0) - ((live[a.id] || {}).total || 0),
        zmiana: (a, b) => String((live[b.id] || {}).last || "").localeCompare(String((live[a.id] || {}).last || "")),
        wejscie: (a, b) => b.current.inForce.localeCompare(a.current.inForce),
      }[st.sort];
      if (key) list = [...list].sort(key);
      setQuery({ q: st.q, obszar: st.obszar, sort: st.sort });
      document.getElementById("li-count").textContent = `${list.length} z ${LAWS.length} ustaw${st.sort === "nowelizacje" || st.sort === "zmiana" ? (Object.keys(live).length < LAWS.length ? " · wczytywanie danych z API Sejmu…" : "") : ""}`;
      const out = document.getElementById("li-list");
      (quiet ? (el, h) => { el.innerHTML = h; } : swap)(out, list.length ? `<table class="rtable law-index">
        <thead><tr><th>Ustawa</th><th>Obszar</th><th>W życie od</th><th class="r">Nowelizacje</th><th>Aktywność ${THIS_YEAR - SPARK_YEARS + 1}–${THIS_YEAR}</th><th>Ostatni akt zmieniający</th><th>Status</th></tr></thead>
        <tbody>${list.map((l) => {
          const d = live[l.id];
          const reforms = l.milestones.filter((m) => m.impact === "high").length;
          return `<tr data-href="#/ustawa/${l.id}">
            <td class="t"><a href="#/ustawa/${l.id}">${esc(l.name)}</a><span class="sub">${esc(l.current.ref)} · ${reforms} ${reforms === 1 ? "kluczowa reforma" : reforms < 5 && reforms > 1 ? "kluczowe reformy" : "kluczowych reform"} · <a href="#/slownik/${l.id}">przepisy i pojęcia</a></span></td>
            <td data-l="Obszar">${esc(l.category)}</td>
            <td class="num" data-l="W życie od">${fmtD(l.current.inForce)}</td>
            <td class="r" data-l="Nowelizacje">${d ? `<b>${d.cur}</b>${d.total > d.cur ? `<span class="sub">łącznie ${d.total}</span>` : ""}` : `<span class="muted">…</span>`}</td>
            <td data-l="Aktywność">${d ? spark(d.spark) : ""}</td>
            <td class="num" data-l="Ostatni akt">${d && d.lastId ? `${esc(d.lastId.replace(/\//g, " "))}` : d ? "–" : `<span class="muted">…</span>`}</td>
            <td data-l="Status">${d && d.status ? `<span class="status ${lawStatusClass(d.status)}">${esc(d.status)}</span>` : d ? "–" : `<span class="muted">…</span>`}</td>
          </tr>`;
        }).join("")}</tbody></table>` : `<p class="muted" style="padding:12px 0">Brak ustaw spełniających kryteria.</p>`);
    };
    // kliknięcie w dowolne miejsce wiersza otwiera ustawę (linki w wierszu działają normalnie)
    document.getElementById("li-list").addEventListener("click", (e) => {
      if (e.target.closest("a")) return;
      const tr = e.target.closest("tr[data-href]");
      if (tr) location.hash = tr.dataset.href;
    });
    bindFilter("li-cat", (c) => { st.obszar = c; render(); });
    let raf;
    document.getElementById("li-q").addEventListener("input", (e) => { st.q = e.target.value.trim(); cancelAnimationFrame(raf); raf = requestAnimationFrame(render); });
    document.getElementById("li-sort").addEventListener("change", (e) => { st.sort = e.target.value; render(); });
    render();
    // dane na żywo: nowelizacje, ostatni akt zmieniający, status – dokładane bez animacji, raz na klatkę
    let liveRaf;
    const queueLive = () => { cancelAnimationFrame(liveRaf); liveRaf = requestAnimationFrame(() => render(true)); };
    LAWS.forEach((l) => lawHistory(l).then((h) => {
      if (!document.getElementById("li-list")) return;
      const cur = h.find((x) => x.current) || {};
      const all = h.flatMap((x) => x.amend || []);
      const last = (cur.amend || [])[(cur.amend || []).length - 1];
      live[l.id] = {
        cur: (cur.amend || []).length, total: all.length,
        last: last ? `${last.year}-${String(last.id.split("/")[2]).padStart(5, "0")}` : "", lastId: last ? last.id : "",
        status: cur.act ? cur.act.status : "",
        spark: Array.from({ length: SPARK_YEARS }, (_, i) => all.filter((a) => a.year === THIS_YEAR - SPARK_YEARS + 1 + i).length),
      };
      queueLive();
    }).catch(() => { live[l.id] = { cur: 0, total: 0, spark: Array(SPARK_YEARS).fill(0) }; queueLive(); }));
  }

  function viewLaw(id) {
    const law = LAWS.find((l) => l.id === id);
    if (!law) { history.replaceState(null, "", "#/ustawy"); return viewLawIndex({}); }
    const ms = sortedMilestones(law);
    const c = law.current;
    const lineage = [...law.lineage, { ...c, years: `od ${yearOf(c.inForce)}`, cur: true }];
    const toc = [["sec-summary", "Co się zmieniło"], ["sec-history", "Historia zmian"], ["sec-text", "Tekst ustawy"], ["sec-original", "Stan pierwotny"], ["sec-activity", "Aktywność legislacyjna"], ["sec-amend", "Akty zmieniające"]];

    app.innerHTML = `
      <ol class="crumbs" aria-label="Ścieżka nawigacji"><li><a href="#/ustawy">Ustawy</a></li><li><a href="#/ustawy?obszar=${encodeURIComponent(law.category)}">${esc(law.category)}</a></li><li aria-current="page">${esc(law.name)}</li></ol>
      <div class="reader">
        <article class="doc">
          <header class="doc-header">
            <div class="eyebrow">Akt prawny · ${esc(law.category)}</div>
            <h1>${esc(law.name)}</h1>
            <p class="doc-title">${esc(c.title)}</p>
          </header>

          <section class="doc-sec" id="sec-summary">
            <h2>Co się naprawdę zmieniło <span class="aside">stan pierwotny → obecny</span></h2>
            <ol class="summary-list">${law.keyChanges.map((k) => `<li>${esc(k)}</li>`).join("")}</ol>
          </section>

          <section class="doc-sec" id="sec-history">
            <h2>Historia zmian <span class="aside">${ms.length} kamieni milowych · − było / + jest</span></h2>
            <ol class="timeline">${ms.map((m) => tlItem(m, false)).join("")}</ol>
          </section>

          <section class="doc-sec" id="sec-text">
            <h2>Tekst ustawy <span class="aside" id="text-src"></span></h2>
            <div id="law-structure"><p class="muted">Ładowanie struktury ustawy…</p></div>
          </section>

          <section class="doc-sec" id="sec-original">
            <h2>Punkt wyjścia: stan pierwotny <span class="aside">wejście w życie ${fmtD(c.inForce)}</span></h2>
            <p>${esc(law.original.lead)}</p>
            <ul class="points">${law.original.points.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>
          </section>

          <section class="doc-sec" id="sec-activity">
            <h2>Aktywność legislacyjna <span class="aside">akty zmieniające rocznie · romb = opisana reforma (kliknij)</span></h2>
            <div id="chart" class="chart"><div class="skeleton"></div></div>
            <div id="chart-stats" class="kpis compact"></div>
          </section>

          <section class="doc-sec" id="sec-amend">
            <h2>Akty zmieniające i teksty jednolite</h2>
            <div id="amend-list"><p class="muted">Ładowanie z API Sejmu…</p></div>
          </section>

          <div id="lit-card"></div>
        </article>

        <aside class="side" aria-label="Metryka i nawigacja">
          <div class="side-sec">
            <div class="side-h">Metryka aktu</div>
            <dl>
              <div><dt>Publikacja</dt><dd>${esc(c.ref)}</dd></div>
              <div><dt>ELI</dt><dd>${esc(c.eli)}</dd></div>
              <div><dt>Wejście w życie</dt><dd>${fmtD(c.inForce)}</dd></div>
              <div><dt>Status</dt><dd id="law-status">…</dd></div>
              <div><dt>Nowelizacje</dt><dd id="law-amend">…</dd></div>
              <div><dt>Ostatni akt zmieniający</dt><dd id="law-last">…</dd></div>
            </dl>
          </div>
          <div class="side-sec">
            <div class="side-h">Dokumenty</div>
            <div class="btns">
              <a class="btn primary" href="#/slownik/${law.id}">Przepisy i pojęcia</a>
              <a class="btn" id="btn-uniform" href="#" hidden target="_blank" rel="noopener">Tekst jednolity ↗</a>
              <a class="btn" href="${eliText(c.eli, "pdf")}" target="_blank" rel="noopener">Tekst pierwotny ↗</a>
              <a class="btn" href="${isapUrl(c.isap)}" target="_blank" rel="noopener">ISAP ↗</a>
            </div>
          </div>
          <div class="side-sec collapsible-mobile">
            <div class="side-h">Na tej stronie</div>
            <ul class="toc" id="law-toc">${toc.map(([i, t]) => `<li><a href="#" data-go="${i}">${t}</a></li>`).join("")}</ul>
          </div>
          <div class="side-sec">
            <div class="side-h">Genealogia regulacji</div>
            <ol class="lineage-v">${lineage.map((a) => `<li class="${a.cur ? "current" : ""}"><b>${esc(a.years)}</b>${esc(a.title)}<div class="muted small">${esc(a.ref)}</div></li>`).join("")}</ol>
          </div>
          <div class="side-sec" id="law-eu" hidden></div>
          <div class="side-sec collapsible-mobile">
            <details><summary>Inne ustawy (${LAWS.length})</summary>${lawList(law.id)}</details>
          </div>
        </aside>
      </div>`;
    bindGoto(app);
    renderLawData(law, ms);
    renderLawLit(law);
    renderLawStructure(law);
    fetch("data/eu-laws.json").then((r) => r.json()).then((eu) => {
      const el = document.getElementById("law-eu"), x0 = eu.laws[law.id];
      if (!el || !x0 || !x0.acts.length) return;
      const acts = x0.acts, t = x0.t, e = x0.e, pend = x0.pending;
      el.hidden = false;
      el.innerHTML = `<div class="side-h">Źródła w prawie UE</div>
        <p class="small" style="margin:0 0 6px">${e} z ${t} nowelizacji od ${eu.since} r. wykonuje prawo UE${pend ? ` · <a href="#/ue">${pend} ${pend === 1 ? "wniosek" : [2, 3, 4].includes(pend % 10) && ![12, 13, 14].includes(pend % 100) ? "wnioski" : "wniosków"} w toku w UE</a>` : ""}.</p>
        <ul class="toc">${acts.slice(0, 6).map((x) => `<li><a href="#/ue?ustawa=${law.id}&q=${encodeURIComponent(x.celex)}">${esc(euName(x))}</a></li>`).join("")}</ul>
        <p class="small" style="margin:6px 0 0"><a href="#/ue?ustawa=${law.id}">Wszystkie akty UE (${x0.n}) →</a></p>`;
    }).catch(() => {});
  }

  /** Struktura ustawy z bazy wiedzy: działy/rozdziały z zakresami artykułów prowadzącymi do tekstu. */
  async function renderLawStructure(law) {
    const el = document.getElementById("law-structure");
    let kb;
    try { kb = await loadKB(law.id); } catch (_) { kb = null; }
    if (!document.body.contains(el)) return;
    if (!kb) { el.innerHTML = `<p class="muted">Tekst tej ustawy nie jest jeszcze w bazie wiedzy.</p>`; return; }
    document.getElementById("text-src").textContent = kb.source;
    const groups = [];
    kb.articles.forEach((a) => {
      const key = a.dzial + "|" + a.rozdzial;
      const g = groups[groups.length - 1];
      if (g && g.key === key) { g.last = a.art; g.n++; if (!a.repealed) g.live++; }
      else groups.push({ key, dzial: a.dzial, rozdzial: a.rozdzial, first: a.art, last: a.art, n: 1, live: a.repealed ? 0 : 1 });
    });
    el.innerHTML = `
      <form class="jump" id="law-jump" style="max-width:420px;margin:0 0 14px">
        <input type="text" id="law-jump-q" placeholder="Przejdź do artykułu, np. 243" aria-label="Numer artykułu">
        <button class="btn" type="submit">Otwórz</button>
      </form>
      <div class="scroll" style="max-height:440px"><table class="rtable"><thead><tr><th>Część ustawy</th><th>Artykuły</th><th class="r">Liczba</th></tr></thead><tbody>
      ${groups.map((g) => `<tr><td data-l="Część">${esc(g.dzial || "Przepisy")}${g.rozdzial ? `<span class="sub">${esc(g.rozdzial)}</span>` : ""}</td><td data-l="Artykuły" class="num"><a href="#/slownik/${law.id}/art/${g.first}">art. ${esc(g.first)}</a>${g.last !== g.first ? ` – <a href="#/slownik/${law.id}/art/${g.last}">${esc(g.last)}</a>` : ""}</td><td class="r" data-l="Liczba">${g.live}${g.live !== g.n ? `<span class="sub">+${g.n - g.live} uchyl.</span>` : ""}</td></tr>`).join("")}
      </tbody></table></div>`;
    const known = new Set(kb.articles.map((a) => a.art));
    bindJump(document.getElementById("law-jump"), document.getElementById("law-jump-q"), known, law.id);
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
        return `<li>${litLink(l, se.page, `${esc(se.num)}. ${esc(se.title)}`)} <span class="muted small">s. ${se.page}${end > se.page ? `–${end}` : ""}${ch && ch.authors ? ` · ${esc(ch.authors)}` : ""}</span></li>`;
      }).join("");
      return `<p style="margin-bottom:6px"><b>${esc(l.title)}</b>${l.editors ? `, ${esc(l.editors)}` : ""} <span class="muted">(${esc(l.publisher)}, ${l.year})</span></p><ul class="points">${items}</ul><p class="muted small" style="margin-top:8px">${litLicense(l)}</p>`;
    }).join("");
    if (!blocks) return;
    el.innerHTML = `<section class="doc-sec" id="sec-lit"><h2>Do poczytania – teoria i kontekst</h2><p class="muted">Rozdziały bezpłatnie dostępnych publikacji naukowych i edukacyjnych, które objaśniają ten obszar od strony ekonomicznej. Podręcznik opisuje mechanizmy ogólnie – w kwestiach szczegółowych wiążący jest aktualny tekst ustawy.</p>${blocks}</section>`;
    const toc = document.getElementById("law-toc");
    if (toc) { toc.insertAdjacentHTML("beforeend", `<li><a href="#" data-go="sec-lit">Do poczytania</a></li>`); bindGoto(toc); }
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
    {
      const go = () => {
        const t = document.getElementById("ms-" + p.getAttribute("data-ms"));
        if (t) t.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "center" });
      };
      p.addEventListener("click", go);
      p.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
    });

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
      document.getElementById("law-status").innerHTML = a.status ? `<span class="status ${lawStatusClass(a.status)}">${esc(a.status)}</span>` : "–";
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
        <div class="scroll"><table class="rtable"><thead><tr><th>Rok</th><th>Akt</th><th>Tytuł</th></tr></thead><tbody>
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

  // typy dokumentów i wnioskodawcy w procesach legislacyjnych Sejmu
  const PROC_TYPES = [
    { id: "ust", name: "Projekty ustaw", short: "projekty ustaw", test: (p) => p.documentType === "projekt ustawy", sejm: `https://www.sejm.gov.pl/Sejm${TERM}.nsf/agent.xsp?symbol=PROJNOWEUST&NrKadencji=${TERM}&Kol=D&Typ=UST`, sejmName: "Wniesione projekty ustaw" },
    { id: "uch", name: "Projekty uchwał", short: "projekty uchwał", test: (p) => p.documentType === "projekt uchwały", sejm: `https://www.sejm.gov.pl/Sejm${TERM}.nsf/agent.xsp?symbol=PROJNOWEUCH&NrKadencji=${TERM}&Kol=D&Typ=UCH`, sejmName: "Wniesione projekty uchwał" },
    { id: "inne", name: "Pozostałe", short: "pozostałe dokumenty", test: (p) => p.documentType !== "projekt ustawy" && p.documentType !== "projekt uchwały" },
  ];
  const INITIATORS = [
    ["rzad", "Rząd", /^Rządowy/], ["posel", "Posłowie", /^Poselski/], ["komisja", "Komisja sejmowa", /^Komisyjny/],
    ["senat", "Senat", /^Senacki/], ["prezydent", "Prezydent", /^Przedstawiony przez Prezydenta/], ["prezydium", "Prezydium Sejmu", /^Przedstawiony przez Prezydium/],
    ["obywatele", "Obywatele", /^Obywatelski/],
  ];
  const initiatorOf = (p) => (INITIATORS.find(([, , re]) => re.test(p.title || "")) || ["inny", "Inny"])[1];

  // ---------- przebieg procesu legislacyjnego: oś czasu ----------
  const PATHS = {
    ust: ["Wpłynięcie", "I czytanie", "Komisje", "II czytanie", "III czytanie", "Senat", "Prezydent", "Zakończenie"],
    uch: ["Wpłynięcie", "I czytanie", "Komisje", "Forum Sejmu", "Zakończenie"],
    inne: ["Wpłynięcie", "Komisje", "Forum Sejmu", "Zakończenie"],
  };
  /** Faza ścieżki legislacyjnej dla zdarzenia z API (null = zdarzenie towarzyszące, nie przesuwa fazy). */
  function phaseOf(st) {
    const t = st.stageType || "", n = st.stageName || "";
    if (t === "Start") return "Wpłynięcie";
    if (t === "End") return "Zakończenie";
    if (t === "Opinion" || t === "GovermentPosition") return null;
    if (/Senat/i.test(n) || /^Senate/.test(t)) return "Senat";
    if (/Prezydent/i.test(n) || /^(ToPresident|PresidentSignature|Veto|PresidentMotion)/.test(t)) return "Prezydent";
    if (/III czytani/i.test(n)) return "III czytanie";
    if (/II czytani/i.test(n)) return "II czytanie";
    if (/I czytani/i.test(n) && !/komisjach po/i.test(n)) return "I czytanie";
    if (/komisj/i.test(n) || t === "CommitteeWork") return "Komisje";
    if (/forum Sejmu/i.test(n)) return "Forum Sejmu";
    return null;
  }
  const NEG_RE = /weto|odrzuc|wycofan|nie uchwalon|umorzon|niezgodn/i;
  const evTone = (st) => (NEG_RE.test(st.stageName || "") || NEG_RE.test(st.decision || "") ? "neg" : st.stageType === "End" || st.stageType === "PresidentSignature" ? "ok" : "");
  const daysBetween = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000);
  const sejmPrint = (nr) => `https://www.sejm.gov.pl/Sejm${TERM}.nsf/druk.xsp?nr=${encodeURIComponent(nr)}`;
  const sejmProc = (nr) => `https://www.sejm.gov.pl/Sejm${TERM}.nsf/PrzebiegProc.xsp?nr=${encodeURIComponent(nr)}`;
  const sejmVote = (v) => `https://www.sejm.gov.pl/Sejm${TERM}.nsf/agent.xsp?symbol=glosowania&NrKadencji=${v.term || TERM}&NrPosiedzenia=${v.sitting}&NrGlosowania=${v.votingNumber}`;
  let committeesP;
  const loadCommittees = () => (committeesP = committeesP || getJSON(`/sejm/term${TERM}/committees`).then((cs) => Object.fromEntries((cs || []).map((c) => [c.code, c.name]))).catch(() => ({})));

  const KNOWN = new Set(["date", "stageName", "stageType", "children", "decision", "position", "comment", "sittingNum", "printNumber", "textAfter3", "otherDocuments", "organ", "title", "omittedInconsistent", "committeeCode", "type", "reportDate", "remarks", "voting", "minorityMotions", "proposal", "rapporteurID", "rapporteurName", "reportFile", "subCommittee"]);
  const extraFields = (st) => Object.entries(st).filter(([k, v]) => !KNOWN.has(k) && v !== null && typeof v !== "object").map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("");

  function votingHtml(v) {
    const total = (v.yes || 0) + (v.no || 0) + (v.abstain || 0);
    const pct = (x) => (total ? (x / total) * 100 : 0);
    const passed = v.majorityVotes != null ? v.yes >= v.majorityVotes : v.yes > v.no;
    const pdf = (v.links || []).find((l) => l.rel === "pdf");
    return `<div class="vote">
      <div class="vote-h"><span class="status ${passed ? "ok" : ""}">${passed ? "przyjęto" : "nie przyjęto"}</span> ${esc(v.topic || v.description || "Głosowanie")}</div>
      ${v.title ? `<div class="vote-t">${esc(v.title)}</div>` : ""}
      <div class="vote-bar" aria-hidden="true"><i class="y" style="width:${pct(v.yes)}%"></i><i class="n" style="width:${pct(v.no)}%"></i><i class="a" style="width:${pct(v.abstain)}%"></i></div>
      <div class="vote-n"><span><b>${v.yes ?? "–"}</b> za</span><span><b>${v.no ?? "–"}</b> przeciw</span><span><b>${v.abstain ?? "–"}</b> wstrzymało się</span>${v.notParticipating != null ? `<span><b>${v.notParticipating}</b> nie głosowało</span>` : ""}${v.majorityVotes != null ? `<span>wymagana większość: <b>${v.majorityVotes}</b>${v.majorityType === "SIMPLE_MAJORITY" ? " (zwykła)" : v.majorityType === "ABSOLUTE_MAJORITY" ? " (bezwzględna)" : v.majorityType ? ` (${esc(v.majorityType)})` : ""}</span>` : ""}</div>
      <div class="vote-l">${v.date ? `${fmtD(v.date)} ${String(v.date).slice(11, 16)} · ` : ""}posiedzenie ${esc(v.sitting)}, głosowanie nr ${esc(v.votingNumber)} · <a href="${sejmVote(v)}" target="_blank" rel="noopener">na stronie Sejmu ↗</a>${pdf ? ` · <a href="${esc(pdf.href)}" target="_blank" rel="noopener">wyniki imienne (PDF) ↗</a>` : ""}</div>
    </div>`;
  }

  function childHtml(c, comm) {
    const t = c.stageType;
    let body = "";
    if (t === "Referral") body = `Skierowano do: <b>${c.committeeCode === "Sejm" ? "Sejmu (posiedzenie plenarne)" : esc(comm[c.committeeCode] || c.committeeCode)}</b>${c.committeeCode && c.committeeCode !== "Sejm" && comm[c.committeeCode] ? ` <span class="muted">(${esc(c.committeeCode)})</span>` : ""}${c.type && c.type !== "NORMAL" ? ` · tryb: ${esc(c.type)}` : ""}${c.reportDate ? ` · termin sprawozdania: ${fmtD(c.reportDate)}` : ""}${c.remarks ? ` · ${esc(c.remarks)}` : ""}`;
    else if (t === "Voting" && c.voting) body = votingHtml(c.voting);
    else if (t === "CommitteeReport") body = `${c.rapporteurName ? `Sprawozdawca: <b>${esc(c.rapporteurName)}</b>` : ""}${c.proposal ? ` · wniosek: ${esc(c.proposal)}` : ""}${c.minorityMotions != null ? ` · wnioski mniejszości: ${esc(c.minorityMotions)}` : ""}${c.subCommittee ? " · sprawozdanie podkomisji" : ""}
      <div class="docs">${c.printNumber ? `<a href="${sejmPrint(c.printNumber)}" target="_blank" rel="noopener">Druk nr ${esc(c.printNumber)} ↗</a>` : ""}${c.reportFile ? `<a href="${esc(c.reportFile)}" target="_blank" rel="noopener">Sprawozdanie (PDF) ↗</a>` : ""}</div>`;
    const extra = extraFields(c);
    return `<li><div class="sub-h2">${c.date ? fmtD(c.date) + " · " : ""}${esc(c.stageName || t || "Zdarzenie")}</div><div>${body}</div>${extra ? `<dl class="kv">${extra}</dl>` : ""}</li>`;
  }

  function eventHtml(st, comm) {
    const ph = phaseOf(st);
    const kv = [
      st.decision && ["Decyzja", esc(st.decision)],
      st.position && ["Stanowisko", esc(st.position)],
      st.comment && ["Uwagi", esc(st.comment)],
      st.sittingNum && ["Posiedzenie Sejmu", `nr ${esc(st.sittingNum)}`],
      st.organ && ["Organ", esc(st.organ)],
      st.title && ["Dokument", esc(st.title)],
      st.omittedInconsistent && ["Uwaga", "pominięto przepisy niezgodne"],
    ].filter(Boolean).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("") + extraFields(st);
    const docs = [
      st.printNumber && `<a href="${sejmPrint(st.printNumber)}" target="_blank" rel="noopener">Druk nr ${esc(st.printNumber)} ↗</a>`,
      st.textAfter3 && `<a href="${esc(st.textAfter3)}" target="_blank" rel="noopener">Tekst uchwalony w III czytaniu (PDF) ↗</a>`,
      ...(st.otherDocuments || []).map((d) => `<a href="${sejmPrint(d.number)}" target="_blank" rel="noopener">${esc(d.number)} – ${esc(d.title || "dokument")}${d.documentDate ? ` (${fmtD(d.documentDate)})` : ""} ↗</a>`),
    ].filter(Boolean).join("");
    return `<article class="ev ${evTone(st)}">
      <header><span class="ev-dot"></span><h4>${esc(st.stageName || "Zdarzenie")}</h4>${ph ? `<span class="tag">${esc(ph)}</span>` : ""}<span class="muted small">${st.date ? fmtD(st.date) : "bez daty"}</span></header>
      ${kv ? `<dl class="kv">${kv}</dl>` : ""}
      ${docs ? `<div class="docs">${docs}</div>` : ""}
      ${(st.children || []).length ? `<ul class="ev-sub">${st.children.map((c) => childHtml(c, comm)).join("")}</ul>` : ""}
    </article>`;
  }

  /** Pełny rejestr zdarzeń – tabela ze wszystkimi zdarzeniami i podzdarzeniami. */
  function fullListHtml(stages) {
    const row = (st, sub) => {
      const det = [st.decision, st.position, st.comment, st.remarks, st.proposal && `wniosek: ${st.proposal}`, st.rapporteurName && `sprawozdawca: ${st.rapporteurName}`, st.committeeCode && `komisja: ${st.committeeCode}`, st.voting && `${st.voting.topic || ""} – za ${st.voting.yes}, przeciw ${st.voting.no}, wstrzym. ${st.voting.abstain}`, st.sittingNum && `posiedzenie nr ${st.sittingNum}`].filter(Boolean).map(esc).join(" · ");
      const docs = [st.printNumber && `<a href="${sejmPrint(st.printNumber)}" target="_blank" rel="noopener">druk ${esc(st.printNumber)}</a>`, st.textAfter3 && `<a href="${esc(st.textAfter3)}" target="_blank" rel="noopener">tekst po III czyt.</a>`, st.reportFile && `<a href="${esc(st.reportFile)}" target="_blank" rel="noopener">sprawozdanie</a>`, st.voting && `<a href="${sejmVote(st.voting)}" target="_blank" rel="noopener">głosowanie</a>`, ...(st.otherDocuments || []).map((d) => `<a href="${sejmPrint(d.number)}" target="_blank" rel="noopener">${esc(d.number)}</a>`)].filter(Boolean).join(", ");
      return `<tr class="${sub ? "sub-row" : ""}"><td class="num" data-l="Data">${st.date ? fmtD(st.date) : "bez daty"}</td><td>${sub ? "↳ " : ""}${esc(st.stageName || st.stageType || "")}</td><td data-l="Szczegóły">${det || '<span class="muted">–</span>'}</td><td data-l="Dokumenty">${docs || '<span class="muted">–</span>'}</td></tr>`;
    };
    return `<table class="rtable ptl-table"><thead><tr><th>Data</th><th>Zdarzenie</th><th>Szczegóły</th><th>Dokumenty</th></tr></thead><tbody>${stages.map((st) => row(st, false) + (st.children || []).map((c) => row(c, true)).join("")).join("")}</tbody></table>`;
  }

  /** Renderuje interaktywną oś czasu procesu w podanym kontenerze. */
  async function renderProcessTimeline(el, nr, kind) {
    const skelPath = PATHS[kind] || PATHS.ust;
    el.innerHTML = `<div class="ptl" aria-busy="true"><p class="muted small" role="status">Pobieranie przebiegu z API Sejmu…</p>
      <ol class="ptl-steps">${skelPath.map((ph) => `<li>${esc(ph)}</li>`).join("")}</ol>
      <div class="ptl-skel-dots" aria-hidden="true">${skelPath.map(() => "<i></i>").join("")}</div></div>`;
    let d, comm;
    try { [d, comm] = await Promise.all([getJSON(`/sejm/term${TERM}/processes/${encodeURIComponent(nr)}`), loadCommittees()]); }
    catch (_) { el.innerHTML = `<p class="muted small">Nie udało się pobrać przebiegu z API Sejmu. <a href="${sejmProc(nr)}" target="_blank" rel="noopener">Zobacz na stronie Sejmu ↗</a></p>`; return; }
    const stages = (d && d.stages) || [];
    if (!stages.length) { el.innerHTML = `<p class="muted small">Brak informacji o etapach. <a href="${sejmProc(nr)}" target="_blank" rel="noopener">Strona Sejmu ↗</a></p>`; return; }
    kind = kind || (d.documentType === "projekt ustawy" ? "ust" : d.documentType === "projekt uchwały" ? "uch" : "inne");
    const path = PATHS[kind] || PATHS.inne;

    // grupy: kolejne zdarzenia z tą samą datą (bez daty – osobne węzły, w kolejności z API)
    const groups = [];
    stages.forEach((st, i) => {
      const g = groups[groups.length - 1];
      if (g && st.date && g.date === st.date) g.items.push(i);
      else groups.push({ date: st.date || null, items: [i] });
    });
    const finished = stages.some((s) => s.stageType === "End");
    // najdalej osiągnięta faza
    let reached = 0;
    stages.forEach((st) => { const k = path.indexOf(phaseOf(st)); if (k > reached) reached = k; });
    const future = finished ? [] : path.slice(reached + 1);
    const curIdx = finished ? -1 : groups.length - 1;
    const tone = (g) => { const ts = g.items.map((i) => evTone(stages[i])); return ts.includes("neg") ? "neg" : ts.includes("ok") ? "ok" : ""; };

    let prevDate = null;
    const nodes = groups.map((g, gi) => {
      const names = g.items.map((i) => stages[i].stageName || stages[i].stageType || "Zdarzenie");
      const gap = g.date && prevDate ? daysBetween(prevDate, g.date) : null;
      if (g.date) prevDate = g.date;
      const cls = ["ptl-node", gi === curIdx ? "current" : "done", tone(g), g.date ? "" : "nodate"].filter(Boolean).join(" ");
      return `<li class="${cls}"><button type="button" data-g="${gi}" aria-pressed="false" aria-label="${esc((g.date ? fmtD(g.date) : "bez daty") + ": " + names.join("; "))}">
        ${gap !== null && gap > 0 ? `<span class="ptl-gap">+${gap} ${gap === 1 ? "dzień" : "dni"}</span>` : ""}
        <span class="ptl-date">${g.date ? fmtD(g.date) : "bez daty"}</span>
        <span class="ptl-dot"></span>
        <span class="ptl-name">${esc(names[0])}</span>
        ${names.length > 1 ? `<span class="ptl-more">+${names.length - 1} ${names.length - 1 === 1 ? "zdarzenie" : "zdarzenia"}</span>` : ""}
        ${gi === curIdx ? `<span class="ptl-cur">etap bieżący</span>` : ""}
      </button></li>`;
    }).join("") + future.map((ph) => `<li class="ptl-node future"><div class="ptl-fut"><span class="ptl-date">oczekuje</span><span class="ptl-dot"></span><span class="ptl-name">${esc(ph)}</span></div></li>`).join("");

    const steps = path.map((ph, k) => {
      const st = finished ? (k <= reached || ph === "Zakończenie" ? "done" : "skip") : k < reached ? "done" : k === reached ? "current" : "future";
      return `<li class="${st}">${esc(ph)}</li>`;
    }).join("");
    const endSt = stages.find((s) => s.stageType === "End");
    const summary = finished
      ? `<span class="status ${evTone(endSt) === "neg" ? "off" : "ok"}">${esc(endSt.stageName)}</span>`
      : `<span class="status pending">w toku – ${esc(path[reached] || "")}</span>`;
    const dated = stages.filter((s) => s.date).map((s) => s.date).sort();
    const span = dated.length > 1 ? daysBetween(dated[0], dated[dated.length - 1]) : 0;

    el.innerHTML = `<div class="ptl">
      <div class="ptl-head">
        <div>${summary} <span class="muted small">· ${stages.length} zdarzeń na ${groups.length} ${groups.length === 1 ? "dacie" : "datach"}${span ? ` · ${span} dni od wpłynięcia do ostatniego zdarzenia` : ""}</span></div>
        <div class="ptl-src"><a href="${sejmProc(nr)}" target="_blank" rel="noopener">Przebieg na stronie Sejmu ↗</a> · <a href="${sejmPrint(nr)}" target="_blank" rel="noopener">Druk nr ${esc(nr)} ↗</a></div>
      </div>
      <ol class="ptl-steps" aria-label="Ścieżka legislacyjna">${steps}</ol>
      <ol class="ptl-track">${nodes}</ol>
      <div class="ptl-detail" aria-live="polite"></div>
      <details class="ptl-full"><summary>Pełny przebieg – wszystkie zdarzenia (${stages.length + stages.reduce((a, s) => a + (s.children || []).length, 0)})</summary>${fullListHtml(stages)}</details>
    </div>`;

    const detail = el.querySelector(".ptl-detail");
    const select = (gi) => {
      el.querySelectorAll(".ptl-node button").forEach((b) => { const on = +b.dataset.g === gi; b.setAttribute("aria-pressed", on); b.parentElement.classList.toggle("sel", on); });
      const g = groups[gi];
      swap(detail, `<div class="ptl-detail-h">${g.date ? fmtD(g.date) : "Zdarzenia bez daty"} · ${g.items.length} ${g.items.length === 1 ? "zdarzenie" : "zdarzenia"}</div>${g.items.map((i) => eventHtml(stages[i], comm)).join("")}`);
    };
    el.querySelector(".ptl-track").addEventListener("click", (e) => { const b = e.target.closest("button[data-g]"); if (b) select(+b.dataset.g); });
    let lastDated = groups.length - 1;
    while (lastDated > 0 && !groups[lastDated].date) lastDated--;
    select(curIdx >= 0 ? curIdx : lastDated);
    const track = el.querySelector(".ptl-track");
    const sel = track.querySelector(".sel");
    if (sel && track.scrollWidth > track.clientWidth) track.scrollLeft = sel.offsetLeft - track.clientWidth / 2;
  }

  async function viewProcess(nr) {
    loadCommittees();
    app.innerHTML = `<p class="small"><a href="#/sejm">← Prace w Sejmie</a></p><div id="proc-head"></div><section class="surface"><div id="proc-tl"></div></section>`;
    let list = [];
    try { list = await getJSON(`/sejm/term${TERM}/processes?limit=5000`); } catch (_) {}
    const p = (Array.isArray(list) ? list : []).find((x) => String(x.number) === String(nr));
    const kind = p ? PROC_TYPES.find((t) => t.test(p)).id : null;
    const st = p ? (p.ELI ? ["Ogłoszony w Dz.U.", "ok"] : p.passed === true ? ["Uchwalony", "ok"] : ["W toku", "pending"]) : null;
    document.getElementById("proc-head").innerHTML = `<div class="page-head"><div>
        <div class="eyebrow">Przebieg procesu legislacyjnego · druk nr ${esc(nr)}</div>
        <h1 class="proc-h">${esc(p ? p.title : `Proces nr ${nr}`)}</h1>
        ${p ? `<p>${esc(p.documentType || "")} · wnioskodawca: ${esc(initiatorOf(p))} · wpłynął ${fmtD(p.processStartDate || p.documentDate)} · <span class="status ${st[1]}">${st[0]}</span>${p.ELI ? ` · <a href="${eliText(p.ELI, "pdf")}" target="_blank" rel="noopener">${esc(p.displayAddress || p.ELI)} ↗</a>` : ""}</p>` : ""}
      </div></div>`;
    renderProcessTimeline(document.getElementById("proc-tl"), nr, kind);
  }

  // Tytuły projektów używają pełnych nazw ustaw – skróty z pola wyszukiwania rozwijamy do tych nazw.
  const PROC_ABBR = {
    vat: ["podatku od towarow i uslug"], pit: ["podatku dochodowym od osob fizycznych"], cit: ["podatku dochodowym od osob prawnych"],
    knf: ["nadzorze nad rynkiem finansowym", "komisji nadzoru finansowego"], ppk: ["pracowniczych planach kapitalowych"],
    nbp: ["narodowym banku polskim"], bfg: ["bankowym funduszu gwarancyjnym"], oki: ["osobistych kontach inwestycyjnych"],
    jst: ["samorzadu terytorialnego"], kas: ["krajowej administracji skarbowej"], tfi: ["funduszach inwestycyjnych"],
    zus: ["ubezpieczen spolecznych"], ufp: ["finansach publicznych"], akcyza: ["podatku akcyzowym"],
  };
  const procMatch = (p, q) => {
    const t = fold(p.title || ""), f = fold(q);
    return t.includes(f) || String(p.number) === q.trim() || (PROC_ABBR[f] || []).some((x) => t.includes(x));
  };

  async function viewSejm(opts = {}) {
    let typ = PROC_TYPES.some((t) => t.id === opts.typ) ? opts.typ : "ust";
    loadCommittees(); // lista komisji potrzebna w przebiegach – pobierana raz, z wyprzedzeniem
    app.innerHTML = `
      <div class="page-head"><div>
        <div class="eyebrow">Prace w Sejmie · ${TERM}. kadencja</div>
        <h1>Monitoring procesów legislacyjnych</h1>
        <p>Wniesione projekty ustaw i uchwał oraz inne dokumenty z zakresu finansów publicznych, podatków, budżetu i rynku finansowego, wyfiltrowane z API Sejmu. Kliknij „Przebieg”, aby zobaczyć etapy prac nad projektem.</p>
      </div></div>
      <div class="filters" id="proc-type" role="tablist" aria-label="Rodzaj dokumentu" style="margin-bottom:14px"></div>
      <div class="stages" id="stages"></div>
      <div class="toolbar">
        <input type="search" id="proc-q" placeholder="Filtruj po tytule lub numerze druku, np. VAT, PIT, budżet, 3293…" aria-label="Filtruj procesy">
        <select id="proc-scope" aria-label="Zakres"><option value="">Wszystkie finansowe</option><option value="inwestor">Istotne dla inwestora</option><option value="podatki">Podatki dochodowe (dochody kapitałowe)</option><option value="ue">Wykonuje prawo UE</option></select>
        <select id="proc-cat" aria-label="Obszar"><option value="">Wszystkie obszary</option>${window.PROCESS_CATEGORIES.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join("")}</select>
        <select id="proc-init" aria-label="Wnioskodawca"><option value="">Wszyscy wnioskodawcy</option>${INITIATORS.map(([, n]) => `<option>${esc(n)}</option>`).join("")}<option>Inny</option></select>
        <select id="proc-status" aria-label="Etap"><option value="">Wszystkie etapy</option><option value="open">W toku</option><option value="passed">Uchwalone</option><option value="published">Ogłoszone w Dz.U.</option></select>
        <select id="proc-sort" aria-label="Sortowanie"><option value="start">Data wpływu – najnowsze</option><option value="change">Ostatnio zmieniane</option></select>
      </div>
      <div class="mon"><div class="count" id="proc-count"></div><div id="procs"><div class="skeleton"></div></div></div>`;
    let procs;
    try {
      procs = await getJSON(`/sejm/term${TERM}/processes?limit=5000`);
    } catch (_) {
      document.getElementById("procs").innerHTML = offlineNote();
      return;
    }
    const cats = window.PROCESS_CATEGORIES;
    const stageOf = (p) => (p.ELI ? "published" : p.passed === true ? "passed" : "open");
    const STAGE = { open: ["W toku", "pending"], passed: ["Uchwalony", "ok"], published: ["Ogłoszony w Dz.U.", "ok"] };
    const fin = (Array.isArray(procs) ? procs : [])
      .map((p) => ({ ...p, cat: cats.find((c) => c.re.test(p.title || "")) || (invScope(p) ? { id: "market", name: "Rynek finansowy i bankowość" } : null) }))
      .filter((p) => p.cat)
      .map((p) => ({ ...p, stage: stageOf(p), init: initiatorOf(p), type: PROC_TYPES.find((t) => t.test(p)).id, scope: invScope(p) }));
    const typeEl = document.getElementById("proc-type");
    const stagesEl = document.getElementById("stages");
    const drawTypes = () => {
      typeEl.innerHTML = PROC_TYPES.map((t) => `<button type="button" role="tab" aria-selected="${t.id === typ}" class="${t.id === typ ? "on" : ""}" data-t="${t.id}">${t.name}<span class="n">${fin.filter((p) => p.type === t.id).length}</span></button>`).join("");
      const t = PROC_TYPES.find((x) => x.id === typ);
      const pool = fin.filter((p) => p.type === typ);
      const cnt = (st) => pool.filter((p) => p.stage === st).length;
      stagesEl.innerHTML = [["", `Wszystkie ${t.short}`, pool.length], ["open", "W toku", cnt("open")], ["passed", "Uchwalone", cnt("passed")], ["published", "Ogłoszone w Dz.U.", cnt("published")]]
        .map(([v, l, n]) => `<button type="button" class="stage" data-v="${v}"><b>${n}</b><span>${v ? `<span class="status ${v === "open" ? "pending" : "ok"}">${l}</span>` : l}</span></button>`).join("") +
        (t.sejm ? `<a class="small" style="align-self:center;margin-left:auto" href="${t.sejm}" target="_blank" rel="noopener">Pełna lista na stronie Sejmu: ${t.sejmName} ↗</a>` : "");
    };
    // stan filtrów z adresu
    const setVal = (id, v) => { const el = document.getElementById(id); if (v && [...el.options || []].some((o) => (o.value || o.textContent) === v)) el.value = v; };
    if (opts.q) document.getElementById("proc-q").value = opts.q;
    setVal("proc-cat", opts.obszar); setVal("proc-scope", opts.zakres); setVal("proc-init", opts.wnioskodawca); setVal("proc-status", opts.etap); setVal("proc-sort", opts.sort);
    const render = () => {
      const q = document.getElementById("proc-q").value.trim().toLowerCase();
      const sort = document.getElementById("proc-sort").value;
      const cat = document.getElementById("proc-cat").value;
      const ini = document.getElementById("proc-init").value;
      const st = document.getElementById("proc-status").value;
      const scope = document.getElementById("proc-scope").value;
      setQuery({ zakres: scope, typ: typ === "ust" ? "" : typ, q: document.getElementById("proc-q").value.trim(), obszar: cat, wnioskodawca: ini, etap: st, sort: sort === "start" ? "" : sort });
      stagesEl.querySelectorAll(".stage").forEach((b) => b.classList.toggle("on", b.dataset.v === st));
      const pool = fin.filter((p) => p.type === typ);
      const key = (p) => String(sort === "start" ? p.processStartDate || p.documentDate : p.changeDate || p.processStartDate);
      const list = pool
        .filter((p) => !q || procMatch(p, q))
        .filter((p) => !cat || p.cat.id === cat)
        .filter((p) => !ini || p.init === ini)
        .filter((p) => !scope || (scope === "ue" ? p.UE === "ENFORCEMENT" : scope === "inwestor" ? p.scope === "core" : p.scope === "tax"))
        .filter((p) => !st || p.stage === st)
        .sort((a, b) => key(b).localeCompare(key(a)));
      document.getElementById("proc-count").textContent = `${list.length} z ${pool.length} (${PROC_TYPES.find((x) => x.id === typ).name.toLowerCase()} w obszarze finansów; łącznie ${procs.length} procesów w kadencji)${list.length > 150 ? " · pokazano 150 – zawęź filtry" : ""}`;
      swap(document.getElementById("procs"), list.length ? `<table class="rtable">
        <thead><tr><th>${sort === "start" ? "Data wpływu" : "Ostatnia zmiana"}</th><th>Druk</th><th>Projekt</th><th>Wnioskodawca</th><th>Obszar</th><th>Etap</th><th></th></tr></thead><tbody>
        ${list.slice(0, 150).map((p) => `<tr>
          <td class="num" data-l="Data">${fmtD(sort === "start" ? p.processStartDate || p.documentDate : p.changeDate || p.processStartDate)}</td>
          <td class="num" data-l="Druk"><a href="https://www.sejm.gov.pl/Sejm${TERM}.nsf/druk.xsp?nr=${encodeURIComponent(p.number)}" target="_blank" rel="noopener">${esc(p.number)}</a></td>
          <td class="t"><a href="https://www.sejm.gov.pl/Sejm${TERM}.nsf/PrzebiegProc.xsp?nr=${encodeURIComponent(p.number)}" target="_blank" rel="noopener">${esc(p.title)}</a><span class="sub">${esc(p.documentType || "")}${sort === "start" ? (p.changeDate ? ` · ostatnia zmiana ${fmtD(p.changeDate)}` : "") : ` · wpłynął ${fmtD(p.processStartDate || p.documentDate)}`}${p.urgencyStatus && p.urgencyStatus !== "NORMAL" ? ` · <span class="status pending">pilny</span>` : ""}${p.UE === "ENFORCEMENT" ? ` · <a href="#/ue">wykonuje prawo UE</a>` : ""}${p.ELI ? ` · <a href="${eliText(p.ELI, "pdf")}" target="_blank" rel="noopener">${esc(p.displayAddress || p.ELI)} ↗</a>` : ""}</span></td>
          <td data-l="Wnioskodawca">${esc(p.init)}</td>
          <td data-l="Obszar">${esc(p.cat.name)}</td>
          <td data-l="Etap" style="white-space:nowrap"><span class="status ${STAGE[p.stage][1]}">${STAGE[p.stage][0]}</span></td>
          <td class="r"><button type="button" class="btn" data-stages="${esc(p.number)}" aria-expanded="false">Przebieg</button></td>
        </tr>`).join("")}</tbody></table>` : `<p class="muted" style="padding:12px 0">Brak dokumentów spełniających kryteria.</p>`);
    };
    // rozwijany przebieg procesu – interaktywna oś czasu
    document.getElementById("procs").addEventListener("click", (e) => {
      const b = e.target.closest("[data-stages]");
      if (!b) return;
      const tr = b.closest("tr");
      const next = tr.nextElementSibling;
      if (next && next.classList.contains("stages-row")) { next.remove(); b.setAttribute("aria-expanded", "false"); return; }
      b.setAttribute("aria-expanded", "true");
      tr.insertAdjacentHTML("afterend", `<tr class="stages-row"><td colspan="7"><div class="tl-host"></div><p class="small" style="margin:10px 0 0"><a href="#/sejm/proces/${encodeURIComponent(b.dataset.stages)}">Otwórz pełny widok przebiegu →</a></p></td></tr>`);
      const proc = fin.find((p) => String(p.number) === b.dataset.stages);
      renderProcessTimeline(tr.nextElementSibling.querySelector(".tl-host"), b.dataset.stages, proc ? proc.type : null);
    });
    typeEl.addEventListener("click", (e) => {
      const b = e.target.closest("[data-t]");
      if (!b) return;
      typ = b.dataset.t;
      document.getElementById("proc-status").value = "";
      drawTypes();
      render();
    });
    stagesEl.addEventListener("click", (e) => { const b = e.target.closest(".stage"); if (!b) return; document.getElementById("proc-status").value = b.dataset.v; render(); });
    // pobieranie przebiegu z wyprzedzeniem – już przy najechaniu lub fokusie na „Przebieg”
    const warm = (e) => { const b = e.target.closest && e.target.closest("[data-stages]"); if (b) getJSON(`/sejm/term${TERM}/processes/${encodeURIComponent(b.dataset.stages)}`).catch(() => {}); };
    document.getElementById("procs").addEventListener("pointerover", warm);
    document.getElementById("procs").addEventListener("focusin", warm);
    document.getElementById("proc-q").addEventListener("input", render);
    ["proc-sort", "proc-cat", "proc-init", "proc-status", "proc-scope"].forEach((id) => document.getElementById(id).addEventListener("change", render));
    drawTypes();
    render();
  }

  function viewSearch() {
    app.innerHTML = `
      <div class="page-head"><div>
        <div class="eyebrow">Dziennik Ustaw · wyszukiwarka aktów</div>
        <h1>Wyszukiwarka aktów prawnych</h1>
        <p>Przeszukaj Dziennik Ustaw po tytule (API ELI) – np. aby znaleźć identyfikator ELI kolejnej ustawy finansowej do analizy.</p>
      </div></div>
      <form class="searchbar" id="sform" role="search">
        <input type="search" id="sq" placeholder="Tytuł aktu, np. rachunkowości, kryptoaktywów, Bankowym Funduszu Gwarancyjnym" required aria-label="Tytuł aktu">
        <select id="stype" aria-label="Typ aktu"><option value="Ustawa">Ustawy</option><option value="Rozporządzenie">Rozporządzenia</option><option value="">Wszystkie typy</option></select>
        <button class="btn primary" type="submit" style="border-radius:0">Szukaj</button>
      </form>
      <div id="sres" style="margin-top:18px"></div>`;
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
          ? `<div class="surface"><table class="rtable"><thead><tr><th>Rok</th><th>Tytuł</th><th>ELI</th><th>Status</th><th></th></tr></thead><tbody>${items
              .map((a) => `<tr><td class="num" data-l="Rok">${a.year}</td><td>${esc(a.title)}</td><td class="num" data-l="ELI">${esc(a.ELI)}</td><td data-l="Status"><span class="status ${lawStatusClass(a.status)}">${esc(a.status || "")}</span></td><td class="num"><a href="${eliText(a.ELI, "pdf")}" target="_blank" rel="noopener">PDF ↗</a></td></tr>`)
              .join("")}</tbody></table></div>`
          : `<p class="muted">Brak wyników.</p>`;
      } catch (_) {
        out.innerHTML = offlineNote();
      }
    });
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

  // --- wiersze wyników (wspólne dla wyszukiwania we wszystkich ustawach i w jednej)
  const conceptRow = (kbId, c, q) => `<div class="res"><div class="k"><a href="#/slownik/${kbId}/pojecie/${encodeURIComponent(c.term)}">${q ? highlight(c.term, q) : esc(c.term)}</a><small>${esc(c.cat)}</small></div><div class="s">${q ? highlight(trunc(c.plain, 320), q) : esc(trunc(c.plain, 320))}<span class="src">${c.provisions.map((p) => `<a href="#/slownik/${kbId}/art/${p.art}">${esc(p.ref)}</a>`).join(" · ")}</span></div></div>`;
  const defRow = (kbId, d, q) => `<div class="res"><div class="k">${highlight(d.term, q)}<small><a href="#/slownik/${kbId}/art/${d.art}">${esc(d.ref)}</a></small></div><div class="s">${highlight(trunc(d.def, 360), q)}</div></div>`;
  const artRow = (kbId, a, q, known) => `<div class="res"><div class="k"><a href="#/slownik/${kbId}/art/${a.art}">Art. ${esc(a.art)}</a><small>${esc(a.rozdzial || a.dzial)}</small></div><div class="s">${linkRefs(highlight(snippet(a.text, q, 320), q), kbId, known)}</div></div>`;
  function litGroupHtml(lit, q, r, limit) {
    const label = lit.text_policy === "quotes_only" ? "Hasło w słowniku publikacji" : "Hasło w skorowidzu";
    return `<section class="res-group">
      <header><h2>${esc(lit.title)}</h2><span class="aside">Literatura · ${esc(lit.publisher)}, ${lit.year}</span></header>
      ${(r.chapters || []).length ? `<div class="res-kind">Rozdziały</div>${r.chapters.map((x) => `<div class="res"><div class="k">${litLink(lit, x.page, `${esc(x.num)}. ${highlight(x.title, q)}`)}</div><div class="s">s. ${x.page}</div></div>`).join("")}` : ""}
      ${r.terms.length ? `<div class="res-kind">${label}</div>${r.terms.slice(0, 8).map((e) => `<div class="res"><div class="k">${highlight(e.term, q)}</div><div class="s">s. ${e.pages.map((pg) => litLink(lit, pg, String(pg))).join(", ")}</div></div>`).join("")}` : ""}
      ${r.pages.length ? `<div class="res-kind">Fragmenty tekstu (${r.pages.length} str.)</div>${r.pages.slice(0, limit).map((pg) => { const ch = litChapter(lit, pg.page); const se = litSection(lit, pg.section); return `<div class="res"><div class="k">${litLink(lit, pg.page, `s. ${pg.page}`)}<small>${esc(se ? `${se.num}. ${se.title}` : ch ? `${ch.num}. ${ch.title}` : "")}</small></div><div class="s">${highlight(snippet(pg.text, q, 320), q)}</div></div>`; }).join("")}` : ""}
      <p class="muted small" style="margin:10px 0 4px">${litLicense(lit)}</p>
    </section>`;
  }
  const kbPicker = (index, cur) => `<select id="kb-pick" aria-label="Zakres wyszukiwania"><option value="all" ${cur === "all" ? "selected" : ""}>Wszystkie ustawy (${index.length})</option>${index.map((x) => `<option value="${x.id}" ${x.id === cur ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select>`;
  function bindPicker() {
    const pick = document.getElementById("kb-pick");
    if (pick) pick.addEventListener("change", () => { const q = (document.getElementById("kq") || {}).value || ""; location.hash = `#/slownik/${pick.value}${q ? "?q=" + encodeURIComponent(q) : ""}`; });
  }
  const EXAMPLES = ["limit długu gminy", "marża VAT", "ulga na dzieci", "tajemnica bankowa", "wezwanie", "obligacje przychodowe"];

  async function viewGlossaryAll(index, opts) {
    const totals = index.reduce((a, x) => ({ art: a.art + x.articles, def: a.def + x.definitions, poj: a.poj + x.concepts }), { art: 0, def: 0, poj: 0 });
    app.innerHTML = `
      <div class="page-head"><div>
        <div class="eyebrow">Przepisy i pojęcia · baza wiedzy</div>
        <h1>Wyszukiwanie w ustawach</h1>
        <p>Pojęcia z objaśnieniami, definicje ustawowe i pełny tekst aktualnych tekstów ujednoliconych, a także literatura. Wyszukiwarka rozumie odmianę wyrazów i proste synonimy.</p>
      </div></div>
      <form class="searchbar" id="kform" role="search">
        <input type="search" id="kq" placeholder="Wpisz pojęcie, pytanie lub numer artykułu…" aria-label="Szukaj w ustawach" autofocus>
        ${kbPicker(index, "all")}
      </form>
      <div class="search-hint">${index.length} ustaw · ${totals.art.toLocaleString("pl-PL")} artykułów · ${totals.def.toLocaleString("pl-PL")} definicji ustawowych · ${totals.poj} pojęć z objaśnieniami &nbsp;·&nbsp; np. ${EXAMPLES.map((e) => `<a href="#/slownik?q=${encodeURIComponent(e)}">${esc(e)}</a>`).join(", ")}</div>
      <div id="kres"></div>`;
    bindPicker();
    const input = document.getElementById("kq");
    input.value = opts.q || "";
    document.getElementById("kform").addEventListener("submit", (e) => e.preventDefault());
    // dane pobierane w tle od razu po otwarciu widoku – zanim użytkownik skończy pisać
    let ready = false;
    const kbP = index.map((x) => loadKB(x.id));
    const litP = loadLit();
    Promise.all([...kbP, litP]).then(() => { ready = true; }).catch(() => {});
    const render = async () => {
      const q = input.value.trim();
      const out = document.getElementById("kres");
      if (q) setQuery({ q }); else setQuery({});
      if (!q) {
        out.innerHTML = `<div class="surface"><div class="panel-h"><h2>Ustawy w bazie wiedzy</h2><span class="aside">wybierz ustawę, aby przeglądać jej pojęcia i definicje</span></div>
          <table class="rtable"><thead><tr><th>Ustawa</th><th>Tekst ujednolicony</th><th class="r">Artykuły</th><th class="r">Definicje</th><th class="r">Pojęcia</th></tr></thead><tbody>${index.map((x) => `<tr><td><a href="#/slownik/${x.id}">${esc(x.name)}</a></td><td data-l="Źródło" class="muted">${esc(x.source)}</td><td class="r" data-l="Artykuły">${x.articles}</td><td class="r" data-l="Definicje">${x.definitions}</td><td class="r" data-l="Pojęcia">${x.concepts || "–"}</td></tr>`).join("")}</tbody></table></div>`;
        return;
      }
      // wyniki przyrostowo: każda ustawa dokłada swoje wyniki, gdy tylko jej dane są gotowe
      if (!ready) {
        out.innerHTML = `<p class="muted small" role="status">Wczytywanie bazy wiedzy… wyniki pojawiają się w miarę wczytywania ustaw.</p><div id="kres-live"></div>`;
        const live = document.getElementById("kres-live");
        const partial = [];
        await Promise.all(kbP.map((pr) => pr.then((kb) => {
          if (input.value.trim() !== q) return;
          const r = { kb, ...searchKB(kb, q) };
          if (r.cs.length + r.ds.length + r.as.length) { partial.push(r); partial.sort((a, b) => b.best - a.best); live.innerHTML = partial.map(groupHtml).join(""); }
        }).catch(() => {})));
      }
      const [kbs, lits] = await Promise.all([Promise.all(kbP), litP]);
      if (input.value.trim() !== q) return;
      const res = [
        ...kbs.map((kb) => ({ kb, ...searchKB(kb, q) })).filter((r) => r.cs.length + r.ds.length + r.as.length),
        ...lits.map((lit) => ({ lit, ...searchLit(lit, q) })).filter((r) => r.pages.length + r.terms.length + r.chapters.length),
      ].sort((a, b) => b.best - a.best);
      swap(out, res.length ? res.map(groupHtml).join("") : `<p class="muted">Brak wyników. Spróbuj innego sformułowania.</p>`);
    };
    function groupHtml(r) {
        const q = input.value.trim();
        if (r.lit) return litGroupHtml(r.lit, q, r, 2);
        const { kb, cs, ds, as } = r;
        const known = new Set(kb.articles.map((a) => a.art));
        return `<section class="res-group">
          <header><h2><a href="#/slownik/${kb.id}" style="color:inherit;text-decoration:none">${esc(kb.name)}</a></h2><span class="aside">pojęcia ${cs.length} · definicje ${ds.length} · artykuły ${as.length} · <a href="#/slownik/${kb.id}?q=${encodeURIComponent(q)}">wszystkie wyniki →</a></span></header>
          ${cs.length ? `<div class="res-kind">Pojęcia</div>${cs.slice(0, 2).map((c) => conceptRow(kb.id, c, q)).join("")}` : ""}
          ${ds.length ? `<div class="res-kind">Definicje ustawowe</div>${ds.slice(0, 3).map((d) => defRow(kb.id, d, q)).join("")}` : ""}
          ${as.length ? `<div class="res-kind">Przepisy</div>${as.slice(0, 3).map((a) => artRow(kb.id, a, q, known)).join("")}` : ""}
        </section>`;
    }
    // bez sztucznego opóźnienia, gdy dane są już w przeglądarce (rAF łączy szybkie naciśnięcia)
    let t, raf;
    input.addEventListener("input", () => { clearTimeout(t); cancelAnimationFrame(raf); if (ready) raf = requestAnimationFrame(render); else t = setTimeout(render, 200); });
    render();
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
    const law = LAWS.find((l) => l.id === kbId);
    const crumbs = (last) => `<ol class="crumbs" aria-label="Ścieżka nawigacji">${law ? `<li><a href="#/ustawy">Ustawy</a></li><li><a href="#/ustawa/${law.id}">${esc(law.short)}</a></li>` : `<li><a href="#/slownik">Przepisy i pojęcia</a></li>`}<li><a href="#/slownik/${kbId}">${law ? "Przepisy i pojęcia" : esc(kb.name)}</a></li><li aria-current="page">${last}</li></ol>`;
    const actMeta = `<div class="side-sec"><div class="side-h">Akt</div><dl>
        <div><dt>Ustawa</dt><dd><a href="#/slownik/${kbId}">${esc(kb.name)}</a></dd></div>
        <div><dt>Tekst</dt><dd>${esc(kb.source)}</dd></div>
      </dl>
      <div class="btns" style="margin-top:12px">${law ? `<a class="btn" href="#/ustawa/${law.id}">Historia zmian</a>` : ""}${kb.pdf ? `<a class="btn" href="${esc(kb.pdf)}" target="_blank" rel="noopener">PDF ↗</a>` : ""}</div></div>`;

    if (sub === "art") {
      const a = kb.articles.find((x) => x.art === arg);
      if (!a) { app.innerHTML = `<p>Nie znaleziono art. ${esc(arg)}. <a href="#/slownik/${kbId}">Wróć do słownika</a>.</p>`; return; }
      const i = kb.articles.indexOf(a);
      const prev = kb.articles[i - 1], next = kb.articles[i + 1];
      const concepts = kb.concepts.filter((c) => c.provisions.some((p) => p.art === a.art));
      const defsHere = kb.definitions.filter((d) => d.art === a.art);
      const citedBy = kb.articles.filter((x) => x.art !== a.art && new RegExp(`\\bart\\. ${a.art.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![a-z0-9])`).test(x.text)).map((x) => x.art);
      app.innerHTML = `${crumbs(`Art. ${esc(a.art)}`)}
        <div class="reader">
          <article class="doc">
            <header class="doc-header">
              <div class="eyebrow"><a href="#/slownik/${kbId}" style="color:inherit">${esc(kb.name)}</a></div>
              <h1>Art. ${esc(a.art)}</h1>
              <p class="doc-title">${esc(a.dzial)}${a.rozdzial ? ` · ${esc(a.rozdzial)}` : ""}</p>
            </header>
            <div class="legal" style="padding-top:18px">${a.repealed ? `<p class="legal-p"><span class="status off">uchylony</span></p>` : ""}${fmtLegal(a.text, kbId, known)}</div>
            <nav class="doc-nav" aria-label="Sąsiednie artykuły">
              ${prev ? `<a class="btn" href="#/slownik/${kbId}/art/${prev.art}">← art. ${esc(prev.art)}</a>` : "<span></span>"}
              ${next ? `<a class="btn" href="#/slownik/${kbId}/art/${next.art}">art. ${esc(next.art)} →</a>` : "<span></span>"}
            </nav>
          </article>
          <aside class="side" aria-label="Nawigacja i kontekst">
            <div class="side-sec">
              <div class="side-h">Nawigacja</div>
              <div class="btns">${prev ? `<a class="btn" href="#/slownik/${kbId}/art/${prev.art}">← ${esc(prev.art)}</a>` : ""}${next ? `<a class="btn" href="#/slownik/${kbId}/art/${next.art}">${esc(next.art)} →</a>` : ""}</div>
              <form class="jump" id="art-jump"><input type="text" id="art-jump-q" placeholder="Nr artykułu" aria-label="Przejdź do artykułu"><button class="btn" type="submit">Idź</button></form>
            </div>
            ${actMeta}
            ${concepts.length || defsHere.length ? `<div class="side-sec"><div class="side-h">Definiowane tutaj</div><div class="chips">${concepts.map((c) => `<a class="chip" href="#/slownik/${kbId}/pojecie/${encodeURIComponent(c.term)}">${esc(c.term)}</a>`).join("")}${defsHere.slice(0, 30).map((d) => `<span class="chip" title="${esc(d.ref)}">${esc(d.term)}</span>`).join("")}</div></div>` : ""}
            ${citedBy.length ? `<div class="side-sec"><div class="side-h">Odsyłają do tego artykułu (${citedBy.length})</div><div class="chips">${citedBy.slice(0, 40).map((n) => `<a class="chip" href="#/slownik/${kbId}/art/${n}">art. ${n}</a>`).join("")}${citedBy.length > 40 ? `<span class="muted small">i ${citedBy.length - 40} innych</span>` : ""}</div></div>` : ""}
          </aside>
        </div>`;
      bindJump(document.getElementById("art-jump"), document.getElementById("art-jump-q"), known, kbId);
      return;
    }

    const lits = await loadLit();
    const litBox = (c) => {
      const refs = lits.flatMap((l) => (((l.links.concepts || {})[kbId] || {})[c.term] || []).map((r) => ({ l, r })));
      return refs.length ? refs.map(({ l, r }) => `<div class="lit"><blockquote>„${esc(r.quote)}”</blockquote><div class="small muted">${esc(litCite(l, r.page))} · ${litLink(l, r.page)}</div>${r.note ? `<div class="lit-note">Uwaga redakcyjna: ${esc(r.note)}</div>` : ""}<div class="small muted" style="margin-top:4px">${litLicense(l)}</div></div>`).join("") : "";
    };

    if (sub === "pojecie") {
      const c = kb.concepts.find((x) => x.term === arg);
      if (!c) { app.innerHTML = `<p>Nie znaleziono pojęcia. <a href="#/slownik/${kbId}">Wróć do słownika</a>.</p>`; return; }
      const lit = litBox(c);
      const same = kb.concepts.filter((x) => x.cat === c.cat && x.term !== c.term);
      app.innerHTML = `${crumbs(esc(c.term))}
        <div class="reader">
          <article class="doc">
            <header class="doc-header">
              <div class="eyebrow"><a href="#/slownik/${kbId}" style="color:inherit">${esc(kb.name)}</a> · ${esc(c.cat)}</div>
              <h1>${esc(c.term)}</h1>
              ${c.aliases.length ? `<p class="doc-title">Także: ${c.aliases.map(esc).join(", ")}</p>` : ""}
            </header>
            <section class="doc-sec"><h2>Objaśnienie</h2><p style="font-size:1.08rem;max-width:90ch">${esc(c.plain)}</p></section>
            <section class="doc-sec"><h2>Brzmienie przepisu <span class="aside">${c.provisions.map((p) => esc(p.ref)).join(", ")}</span></h2>
              ${c.provisions.map((p) => `<div class="legal-box"><div class="legal-ref"><a href="#/slownik/${kbId}/art/${p.art}">${esc(p.ref)} – otwórz artykuł →</a></div><div class="legal">${fmtLegal(p.text.length > 4000 ? p.text.slice(0, 4000) + " …" : p.text, kbId, known)}</div></div>`).join("")}
            </section>
            ${lit ? `<section class="doc-sec"><h2>W literaturze</h2>${lit}</section>` : ""}
          </article>
          <aside class="side">
            ${actMeta}
            ${c.usedIn.length ? `<div class="side-sec"><div class="side-h">Występuje w ${c.usedIn.length} innych artykułach</div><div class="chips">${c.usedIn.slice(0, 40).map((n) => `<a class="chip" href="#/slownik/${kbId}/art/${n}">art. ${n}</a>`).join("")}${c.usedIn.length > 40 ? `<span class="muted small">i ${c.usedIn.length - 40} innych</span>` : ""}</div></div>` : ""}
            ${same.length ? `<div class="side-sec"><div class="side-h">${esc(c.cat)}</div><ul class="toc">${same.map((x) => `<li><a href="#/slownik/${kbId}/pojecie/${encodeURIComponent(x.term)}">${esc(x.term)}</a></li>`).join("")}</ul></div>` : ""}
          </aside>
        </div>`;
      return;
    }

    const cats = [...new Set(kb.concepts.map((c) => c.cat))];
    app.innerHTML = `
      <div class="page-head"><div>
        <div class="eyebrow">Przepisy i pojęcia · ${law ? esc(law.category) : "ustawa"}</div>
        <h1>${esc(kb.name)}</h1>
        <p>${kb.concepts.length ? "Pojęcia z objaśnieniami, definicje ustawowe i pełny tekst ustawy." : "Definicje ustawowe i pełny tekst ustawy."} ${esc(kb.source)}.</p>
      </div><div class="btns">${law ? `<a class="btn" href="#/ustawa/${law.id}">Historia zmian ustawy</a>` : ""}${kb.pdf ? `<a class="btn" href="${esc(kb.pdf)}" target="_blank" rel="noopener">Tekst ujednolicony (PDF) ↗</a>` : ""}</div></div>
      <form class="searchbar" id="kform" role="search">
        <input type="search" id="kq" placeholder="Szukaj w tej ustawie – pojęcie, fraza albo „art. 243”" aria-label="Szukaj w ustawie" autofocus>
        ${kbPicker(index, kbId)}
      </form>
      <div class="search-hint">${kb.articles.length} artykułów · ${kb.definitions.length} definicji ustawowych · ${kb.concepts.length} pojęć z objaśnieniami${cats.length ? ` &nbsp;·&nbsp; <label>kategoria pojęć <select id="kcat" aria-label="Kategoria"><option value="">wszystkie</option>${cats.map((c) => `<option>${esc(c)}</option>`).join("")}</select></label>` : `<select id="kcat" hidden><option value=""></option></select>`}</div>
      <div id="kres"></div>`;
    bindPicker();
    document.getElementById("kq").value = opts.q || "";
    if (opts.kategoria && cats.includes(opts.kategoria)) document.getElementById("kcat").value = opts.kategoria;
    const render = (jump = false) => {
      const q = document.getElementById("kq").value.trim();
      const cat = document.getElementById("kcat").value;
      const out = document.getElementById("kres");
      const pool = kb.concepts.filter((c) => !cat || c.cat === cat);
      if (!q) {
        setQuery({ kategoria: cat });
        out.innerHTML = `${kb.concepts.length ? `<section class="surface"><div class="panel-h"><h2>Pojęcia z objaśnieniami</h2><span class="aside">${pool.length} pojęć</span></div>${cats.filter((c) => !cat || c === cat).map((ct) => `<div class="cat-h">${esc(ct)}</div><div class="chips">${pool.filter((c) => c.cat === ct).map((c) => `<a class="chip" href="#/slownik/${kbId}/pojecie/${encodeURIComponent(c.term)}">${esc(c.term)}</a>`).join("")}</div>`).join("")}</section>` : ""}
          <section class="surface"><div class="panel-h"><h2>Definicje ustawowe</h2><span class="aside">„ilekroć w ustawie jest mowa o…” · ${kb.definitions.length}</span></div>
          ${kb.definitions.length ? `<table class="rtable"><thead><tr><th>Termin</th><th>Definicja</th><th>Przepis</th></tr></thead><tbody>${kb.definitions.map((d) => `<tr><td><b>${esc(d.term)}</b></td><td>${esc(trunc(d.def, 260))}</td><td class="num" data-l="Przepis"><a href="#/slownik/${kbId}/art/${d.art}">${esc(d.ref)}</a></td></tr>`).join("")}</tbody></table>` : `<p class="muted">Ta ustawa nie zawiera wyodrębnionych definicji ustawowych.</p>`}</section>`;
        return;
      }
      // skok do artykułu dopiero po Enter – podczas pisania „art. 30a” pole przez chwilę zawiera „art. 3”
      const artRef = /^(?:art\.?\s*)?(\d+[a-z]*)$/i.exec(q);
      if (jump && artRef && known.has(artRef[1].toLowerCase())) { location.hash = `#/slownik/${kbId}/art/${artRef[1].toLowerCase()}`; return; }
      if (artRef && /^art/i.test(q) && known.has(artRef[1].toLowerCase())) {
        out.innerHTML = `<p class="search-hint" role="status"><a href="#/slownik/${kbId}/art/${artRef[1].toLowerCase()}">Otwórz art. ${esc(artRef[1])} →</a> <span class="muted">(albo naciśnij Enter)</span></p>`;
        return;
      }
      if (artRef && /^art/i.test(q)) { out.innerHTML = `<p class="search-hint" role="status">W tej ustawie nie ma art. ${esc(artRef[1])}. Sprawdź numer w <a href="#/ustawa/${kbId}">spisie treści ustawy</a>.</p>`; return; }
      if (!queryMatchers(q).length) { out.innerHTML = ""; return; }
      setQuery({ q, kategoria: cat });
      const { cs, ds, as } = searchKB(kb, q, cat);
      const litHtml = lits.map((l) => { const r = searchLit(l, q); return r.pages.length || r.terms.length || r.chapters.length ? litGroupHtml(l, q, r, 4) : ""; }).join("");
      out.classList.remove("fade-swap"); void out.offsetWidth; out.classList.add("fade-swap");
      out.innerHTML = `
        <section class="res-group">
          <header><h2>Wyniki w ustawie</h2><span class="aside">pojęcia ${cs.length} · definicje ${ds.length} · artykuły ${as.length}</span></header>
          ${cs.length ? `<div class="res-kind">Pojęcia</div>${cs.slice(0, 10).map((c) => conceptRow(kbId, c, q)).join("")}` : ""}
          ${ds.length ? `<div class="res-kind">Definicje ustawowe</div>${ds.slice(0, 20).map((d) => defRow(kbId, d, q)).join("")}` : ""}
          ${as.length ? `<div class="res-kind">Przepisy</div>${as.slice(0, 60).map((a) => artRow(kbId, a, q, known)).join("")}${as.length > 60 ? `<p class="res-more muted">Pokazano 60 z ${as.length} – doprecyzuj zapytanie.</p>` : ""}` : ""}
          ${!cs.length && !ds.length && !as.length ? `<p class="muted" style="padding:12px 0">Brak wyników w tej ustawie. Spróbuj innego sformułowania albo <a href="#/slownik?q=${encodeURIComponent(q)}">szukaj we wszystkich ustawach</a>.</p>` : ""}
        </section>
        ${litHtml}`;
    };
    let raf;
    document.getElementById("kform").addEventListener("submit", (e) => { e.preventDefault(); render(true); });
    document.getElementById("kq").addEventListener("input", () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => render()); });
    document.getElementById("kcat").addEventListener("change", () => render());
    render();
  }

  // ---------- routing ----------
  function route() {
    const [h, qs] = location.hash.replace(/^#\/?/, "").split("?");
    const opts = Object.fromEntries(new URLSearchParams(qs || ""));
    const [section, param, sub, arg] = h.split("/").map((x) => (x ? decodeURIComponent(x) : x));
    let active = "overview";
    if (section === "ustawa" && param) { active = "laws"; viewLaw(param); }
    else if (section === "ustawa" || section === "ustawy") { active = "laws"; viewLawIndex(opts); }
    else if (section === "slownik") { active = "glossary"; viewGlossary(param, sub, arg, opts); }
    else if (section === "inwestor") { active = "investor"; viewInvestor(opts); }
    else if (section === "ue") { active = "eu"; if (param === "wniosek" && sub) viewEUProposal(sub); else viewEU(opts); }
    else if (section === "sejm") { active = "sejm"; if (param === "proces" && sub) viewProcess(sub); else viewSejm(opts); }
    else if (section === "szukaj") { active = "search"; viewSearch(); }
    else if (section === "metodologia") { history.replaceState(null, "", "#/"); viewOverview({}); } // dawny adres – metodologia jest w README na GitHubie
    else viewOverview(opts);
    document.querySelectorAll(".tabs a").forEach((a) => { const on = a.dataset.route === active; a.classList.toggle("active", on); if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    // na wąskim ekranie pasek zakładek przewija się w bok – aktywna zakładka ma być widoczna
    const tabs = document.querySelector(".tabs"), cur = tabs && tabs.querySelector(".active");
    if (cur && tabs.scrollWidth > tabs.clientWidth) tabs.scrollLeft = cur.offsetLeft - (tabs.clientWidth - cur.offsetWidth) / 2;
    tooltip.hidden = true;
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  const hs = document.getElementById("header-search");
  if (hs) hs.addEventListener("submit", (e) => {
    e.preventDefault();
    const q = document.getElementById("header-q").value.trim();
    location.hash = `#/slownik${q ? "?q=" + encodeURIComponent(q) : ""}`;
  });
  window.addEventListener("hashchange", route);
  const hdr = document.querySelector(".site-header");
  const onScroll = () => hdr.classList.toggle("scrolled", window.scrollY > 4);
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();
  route();
  // sprawdzenie połączenia z API niezależnie od otwartej zakładki (ustawia znacznik statusu)
  if (LAWS[0]) getAct(LAWS[0].current.eli).catch(() => {});
})();
