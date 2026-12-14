#!/usr/bin/env node
// © 2026 Zuzanna Czernicka (https://github.com/z0zqa) · CC BY-NC 4.0, zob. LICENSE
/*
 * Pobiera z API Sejmu dane używane przez stronę i zapisuje je w data/cache.json,
 * aby strona działała także bez dostępu do api.sejm.gov.pl (np. offline, za proxy).
 *
 * Użycie:  node scripts/fetch-data.mjs
 * Wymaga Node.js 18+ (wbudowany fetch). Za proxy: NODE_USE_ENV_PROXY=1 node scripts/fetch-data.mjs
 */
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import vm from "node:vm";

const API = "https://api.sejm.gov.pl";
const TERM = 10;
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

const ctx = { window: {} };
vm.runInNewContext(await readFile(path.join(root, "data/laws.js"), "utf8"), ctx);
const laws = ctx.window.LAWS;

const paths = new Set([`/sejm/term${TERM}/processes?limit=5000`]);
for (const l of laws) for (const a of [...l.lineage, l.current]) paths.add(`/eli/acts/${a.eli}`);

// Zostawiamy tylko pola używane przez stronę – kopia jest wtedy kilkukrotnie mniejsza.
const PROC_FIELDS = ["number", "title", "processStartDate", "documentDate", "changeDate", "documentType", "passed", "ELI", "displayAddress"];
function slim(p, j) {
  if (p.includes("/processes")) return j.map((x) => Object.fromEntries(PROC_FIELDS.filter((f) => x[f] !== undefined).map((f) => [f, x[f]])));
  const refs = Object.fromEntries(Object.entries(j.references || {}).filter(([k]) => /zmieniaj|jednolit/i.test(k)));
  return { title: j.title, status: j.status, references: refs };
}

const cache = {};
for (const p of paths) {
  process.stdout.write(`GET ${p} … `);
  const r = await fetch(API + p, { headers: { Accept: "application/json" } });
  if (!r.ok) { console.log(`HTTP ${r.status} – pomijam`); continue; }
  cache[p] = slim(p, await r.json());
  console.log("ok");
  await new Promise((res) => setTimeout(res, 200)); // uprzejmie dla API
}

// tytuły ostatnich aktów zmieniających (tabela na stronie ustawy)
for (const l of laws) {
  const act = cache[`/eli/acts/${l.current.eli}`];
  const refs = (act && act.references) || {};
  const ids = Object.entries(refs).filter(([k]) => /zmieniaj/i.test(k)).flatMap(([, v]) => v.map((x) => x.id));
  for (const id of ids.slice(-15)) {
    const p = `/eli/acts/${id}`;
    if (cache[p]) continue;
    const r = await fetch(API + p, { headers: { Accept: "application/json" } });
    if (r.ok) { const j = await r.json(); cache[p] = { title: j.title, status: j.status }; }
  }
}

await writeFile(path.join(root, "data/cache.json"), JSON.stringify(cache));
console.log(`Zapisano data/cache.json (${Object.keys(cache).length} zapytań).`);
