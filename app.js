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
    const palette = ["#9aa7b6", "#6f8bab", "var(--blue)"];
    const series = history.map((h, i) => ({
      name: h.current ? "Obecna ustawa" : `Ustawa z ${h.eli.split("/")[1]} r.`,
      color: h.current ? "var(--blue)" : palette[i % 2],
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
      svg += `<line x1="${x}" x2="${x}" y1="${pt - 8}" y2="${pt + ih}" stroke="var(--ink-3)" stroke-dasharray="3 3"/>`;
    });

    years.forEach((y, i) => {
      let acc = 0;
      series.forEach((s) => {
        const c = s.counts[i];
        if (!c) return;
        const y0 = yScale(acc), y1 = yScale(acc + c);
        acc += c;
        const tip = `<b>${y}</b><br>${esc(s.name)}: ${c} ${c === 1 ? "akt zmieniający" : "akty/aktów zmieniających"}`;
        svg += `<rect class="bar" x="${pl + i * bw + 1}" y="${y1}" width="${Math.max(bw - 2, 1)}" height="${y0 - y1}" rx="2" fill="${s.color}" data-tip="${esc(tip)}"/>`;
      });
    });

    // znaczniki kamieni milowych
    milestones.forEach((m) => {
      const y = yearOf(m.date);
      if (y < startYear || y > endYear) return;
      const x = pl + (y - startYear) * bw + bw / 2;
      const col = m.impact === "high" ? "var(--accent)" : m.impact === "medium" ? "var(--amber)" : "var(--ink-3)";
      const tip = `<b>${esc(fmtDate(m.date))}</b><br>${esc(m.title)}`;
      svg += `<path d="M${x} ${pt - 22} l5 6 l-5 6 l-5 -6 z" fill="${col}" style="cursor:pointer" data-tip="${esc(tip)}" data-ms="${esc(m.date)}"/>`;
    });
    svg += `</svg>`;

    const legend = series.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join("") +
      `<span><i style="background:var(--accent);transform:rotate(45deg)"></i>Kluczowa reforma</span>` +
      `<span><i style="background:var(--amber);transform:rotate(45deg)"></i>Istotna zmiana</span>`;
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
    const recent = all.filter((m) => yearOf(m.date) >= THIS_YEAR - 3).length;

    app.innerHTML = `
      <h1>Jak zmienia się polskie prawo finansowe</h1>
      <p class="lead">Ustawy z obszaru finansów publicznych, podatków i rynku finansowego – od pierwotnego brzmienia, przez kolejne nowelizacje, do stanu obecnego. Liczby nowelizacji pochodzą z API Sejmu (ELI); opis tego, co się zmieniło, to opracowanie redakcyjne.</p>
      <div class="kpis">
        <div class="kpi"><b>${LAWS.length}</b><span>monitorowanych obszarów</span></div>
        <div class="kpi"><b id="kpi-amend">…</b><span>aktów zmieniających (łącznie)</span></div>
        <div class="kpi"><b>${all.length}</b><span>opisanych kamieni milowych</span></div>
        <div class="kpi"><b>${recent}</b><span>reform z ostatnich 3 lat</span></div>
      </div>
      <div class="card">
        <h2>Mapa intensywności zmian</h2>
        <p class="muted small">Liczba aktów zmieniających w danym roku (według roku ogłoszenia aktu zmieniającego), łącznie z ustawami-poprzedniczkami. Im ciemniejsze pole, tym więcej nowelizacji.</p>
        <div id="heat"><div class="skeleton"></div></div>
      </div>
      <div class="card">
        <h2>Najważniejsze reformy – oś czasu</h2>
        <ol class="timeline">${high.map((m) => tlItem(m, true)).join("")}</ol>
      </div>`;
    renderHeatmap();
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
    const max = Math.max(1, ...rows.flatMap((r) => Object.values(r)));
    const years = [];
    for (let y = min; y <= THIS_YEAR; y++) years.push(y);
    const shade = (v) => (v ? `color-mix(in srgb, var(--accent) ${Math.round(18 + (v / max) * 82)}%, var(--surface))` : "");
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
    html += `</tbody></table></div><div class="scale">mniej ${[0.15, 0.4, 0.7, 1].map((f) => `<i style="background:${shade(Math.ceil(f * max))}"></i>`).join("")} więcej (max ${max} w roku)</div>`;
    el.innerHTML = html;
    bindTips(el);
  }

  function offlineNote() {
    return `<div class="notice">Nie udało się pobrać danych z <b>api.sejm.gov.pl</b> (brak połączenia lub blokada przeglądarki). Opracowanie redakcyjne poniżej jest dostępne, a wykresy pojawią się po odświeżeniu, gdy API będzie osiągalne. Możesz też wygenerować kopię danych skryptem <code>scripts/fetch-data.mjs</code>.</div>`;
  }

  function tlItem(m, withLaw) {
    return `<li class="tl-item ${m.impact}" id="ms-${esc(m.date)}">
      <div class="tl-date">${fmtDate(m.date)}${withLaw ? ` · <a href="#/ustawa/${m.law.id}">${esc(m.law.short)}</a>` : ""}<span class="impact ${m.impact}">${{ high: "kluczowa", medium: "istotna", low: "techniczna" }[m.impact]}</span></div>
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
          <div class="card">
            <div class="law-head">
              <div>
                <span class="tag">${esc(law.category)}</span>
                <h1 style="margin-top:8px">${esc(law.name)}</h1>
              </div>
              <div class="btns">
                <a class="btn" href="${isapUrl(c.isap)}" target="_blank" rel="noopener">ISAP ↗</a>
                <a class="btn" href="${eliText(c.eli, "pdf")}" target="_blank" rel="noopener">Tekst pierwotny (PDF) ↗</a>
                <a class="btn" id="btn-uniform" href="#" hidden target="_blank" rel="noopener">Tekst jednolity ↗</a>
              </div>
            </div>
            <div class="law-meta">
              <span>${esc(c.title)}</span>
              <span>${esc(c.ref)}</span>
              <span>W życie: ${fmtDate(c.inForce)}</span>
              <span id="law-status"></span>
            </div>
            ${law.lineage.length ? `<h3>Genealogia regulacji</h3><div class="lineage">${lineageHtml}</div>` : ""}
          </div>

          <div class="card summary-box">
            <h2>Co się naprawdę zmieniło – w skrócie</h2>
            <p class="muted small">Najważniejsze różnice między stanem pierwotnym a obecnym.</p>
            <ol>${law.keyChanges.map((k) => `<li>${esc(k)}</li>`).join("")}</ol>
          </div>

          <div class="card">
            <h2>Punkt wyjścia: stan pierwotny</h2>
            <p>${esc(law.original.lead)}</p>
            <ul class="points">${law.original.points.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>
          </div>

          <div class="card">
            <h2>Wykres zmian</h2>
            <p class="muted small">Liczba aktów zmieniających ogłoszonych w danym roku (API Sejmu, ELI). Romby oznaczają opisane niżej reformy – kliknij, aby przejść do opisu. Przerywana linia: wejście w życie nowej ustawy.</p>
            <div id="chart"><div class="skeleton"></div></div>
            <div id="chart-stats" class="law-meta" style="margin-top:12px"></div>
          </div>

          <div class="card">
            <h2>Jak to się zmieniało – kamienie milowe</h2>
            <ol class="timeline">${ms.map((m) => tlItem(m, false)).join("")}</ol>
          </div>

          <div class="card">
            <h2>Akty zmieniające i teksty jednolite</h2>
            <div id="amend-list"><p class="muted">Ładowanie z API Sejmu…</p></div>
          </div>
        </div>
      </div>`;
    renderLawData(law, ms);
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
      <span><b>${cur.amend.length}</b> nowelizacji obecnej ustawy</span>
      <span><b>${allAmend.length}</b> łącznie z poprzedniczkami</span>
      ${peak ? `<span>Najwięcej zmian: <b>${peak[0]}</b> (${peak[1]})</span>` : ""}
      <span><b>${last5}</b> w ostatnich 5 latach</span>
      <span><b>${cur.uniform.length}</b> tekstów jednolitych</span>`;

    if (cur.act) {
      const a = cur.act;
      document.getElementById("law-status").innerHTML = a.status ? `Status: <b>${esc(a.status)}</b>` : "";
    }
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
      <h1>Prace w Sejmie – co się teraz zmienia</h1>
      <p class="lead">Procesy legislacyjne ${TERM}. kadencji Sejmu dotyczące finansów, podatków, budżetu i rynku finansowego, wyfiltrowane z API Sejmu. Kliknij, aby zobaczyć przebieg procesu na stronie Sejmu.</p>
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
            <div class="proc-meta"><span class="tag">${esc(p.cat.name)}</span> Druk nr ${esc(p.number)} · wpłynął ${fmtDate(p.processStartDate || p.documentDate)}${p.changeDate ? ` · ostatnia zmiana ${fmtDate(p.changeDate)}` : ""}${p.documentType ? ` · ${esc(p.documentType)}` : ""}${p.passed === true ? " · <b>uchwalony</b>" : ""}${p.ELI ? ` · <a href="${eliText(p.ELI, "pdf")}" target="_blank" rel="noopener">${esc(p.displayAddress || p.ELI)} ↗</a>` : ""}</div>
          </div>`).join("");
    };
    document.getElementById("proc-q").addEventListener("input", render);
    ["proc-sort", "proc-cat", "proc-status"].forEach((id) => document.getElementById(id).addEventListener("change", render));
    render();
  }

  function viewSearch() {
    app.innerHTML = `
      <h1>Szukaj dowolnego aktu</h1>
      <p class="lead">Przeszukaj Dziennik Ustaw po tytule (API ELI). Przydatne, aby dodać kolejne ustawy finansowe do analizy.</p>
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
      <h1>Metodologia i źródła</h1>
      <div class="card">
        <h2>Dwie warstwy danych</h2>
        <p><b>1. Dane z API Sejmu (na żywo).</b> Dla każdej ustawy strona pobiera z <code>api.sejm.gov.pl/eli/acts/…</code> listę aktów zmieniających i tekstów jednolitych. Wykresy liczą akty zmieniające według roku ich ogłoszenia (z identyfikatora ELI, np. <code>DU/2023/1270</code>). Panel „Prace w Sejmie” korzysta z <code>/sejm/term${TERM}/processes</code> i filtruje procesy słowami kluczowymi.</p>
        <p><b>2. Opracowanie redakcyjne.</b> Stan pierwotny, kamienie milowe z porównaniem „było → jest” i podsumowania najważniejszych zmian zostały przygotowane ręcznie (plik <code>data/laws.js</code>). Mają charakter informacyjny i warto je weryfikować z tekstem w ISAP.</p>
        <h2>Ograniczenia</h2>
        <ul class="points">
          <li>Jeden akt zmieniający może wprowadzać drobną poprawkę albo całą reformę – liczba nowelizacji mierzy <i>częstotliwość</i>, a nie <i>wagę</i> zmian. Wagę oddają oznaczenia reform (romby) i opisy.</li>
          <li>Wiele zmian w prawie finansowym wchodzi „bokiem” – przez ustawy okołobudżetowe, specustawy (np. covidowe) czy bezpośrednio stosowane rozporządzenia UE.</li>
          <li>Jeśli przeglądarka nie może połączyć się z API, strona korzysta z kopii <code>data/cache.json</code> (jeśli ją wygenerowano), a w ostateczności pokazuje samo opracowanie.</li>
        </ul>
        <h2>Jak dodać kolejną ustawę</h2>
        <p>Dopisz obiekt do <code>data/laws.js</code> z identyfikatorem ELI (np. z zakładki „Szukaj aktu”) – wykres i lista nowelizacji pojawią się automatycznie.</p>
      </div>`;
  }

  // ---------- routing ----------
  function route() {
    const h = location.hash.replace(/^#\/?/, "");
    const [section, param] = h.split("/");
    let active = "overview";
    if (section === "ustawa" || section === "ustawy") { active = "laws"; viewLaw(param || LAWS[0].id); }
    else if (section === "sejm") { active = "sejm"; viewSejm(); }
    else if (section === "szukaj") { active = "search"; viewSearch(); }
    else if (section === "metodologia") { active = "method"; viewMethod(); }
    else viewOverview();
    document.querySelectorAll(".tabs a").forEach((a) => a.classList.toggle("active", a.dataset.route === active));
    tooltip.hidden = true;
    window.scrollTo(0, 0);
  }
  window.addEventListener("hashchange", route);
  route();
})();
