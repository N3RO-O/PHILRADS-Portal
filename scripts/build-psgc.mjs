// Builds the barangay lists for the PDM place picker (src/pdm/psgc) from the PSGC.
//
// Source: barangay_flat.json from the MIT-licensed `barangay` package (https://pypi.org/project/barangay/),
// itself built from the Philippine Statistics Authority's PSGC (https://psa.gov.ph/classification/psgc/).
// To update after a new PSGC release: download the package's wheel, unzip it, and run
//   node scripts/build-psgc.mjs <path to barangay/data/barangay_flat.json> <version, e.g. 2026-10-12>
//
// Output: src/pdm/psgc/areas.json (provinces, Metro Manila and the cities outside a province) and
// src/pdm/psgc/areas/<code>.json (each area's cities and municipalities with their barangays),
// loaded only when the area is picked.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [src, version] = process.argv.slice(2);
if (!src || !version) {
  console.error('Usage: node scripts/build-psgc.mjs <barangay_flat.json> <version>');
  process.exit(1);
}
const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'pdm', 'psgc');
const rows = JSON.parse(readFileSync(src, 'utf8'));
const byId = new Map(rows.map((r) => [r.psgc_id, r]));
const kids = new Map();
for (const r of rows) kids.set(r.parent_psgc_id, [...(kids.get(r.parent_psgc_id) ?? []), r]);

const TOWN = new Set(['municipality', 'component_city', 'independent_component_city', 'highly_urbanized_city']);
const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
const tidy = (s) => s.replace(/\s+/g, ' ').trim();

/** A town's barangays; Manila's come through its districts ("Barangay 1 (Tondo I/II)"). */
function barangaysOf(town) {
  const list = [];
  for (const k of kids.get(town.psgc_id) ?? []) {
    if (k.type === 'barangay') list.push(tidy(k.name));
    else if (k.type === 'submunicipality') for (const b of kids.get(k.psgc_id) ?? []) if (b.type === 'barangay') list.push(`${tidy(b.name)} (${tidy(k.name)})`);
  }
  return [...new Set(list)].sort(collator.compare);
}

/** Towns under a province, area or city (a component city can sit under an independent city). */
function townsUnder(parent) {
  const towns = [];
  for (const k of kids.get(parent.psgc_id) ?? []) {
    if (!TOWN.has(k.type)) continue;
    towns.push(k);
    for (const sub of kids.get(k.psgc_id) ?? []) if (TOWN.has(sub.type)) towns.push(sub);
  }
  return towns;
}

const areas = [];
const add = (code, name, kind, towns) => {
  const list = towns.map((t) => [tidy(t.name), barangaysOf(t)]).filter(([, b]) => b.length).sort((a, b) => collator.compare(a[0], b[0]));
  if (!list.length) return;
  areas.push({ code, name, kind, towns: list });
};

for (const r of rows) {
  if (r.type === 'province') add(r.psgc_id, tidy(r.name), 'province', townsUnder(r));
  else if (r.type === 'special_geographic_area') add(r.psgc_id, `${tidy(r.name)} (BARMM)`, 'area', townsUnder(r));
  else if (r.type === 'region' && /NCR/.test(r.name)) add(r.psgc_id, 'Metro Manila (NCR)', 'area', townsUnder(r));
  else if (TOWN.has(r.type) && byId.get(r.parent_psgc_id)?.type === 'region' && !/NCR/.test(byId.get(r.parent_psgc_id).name)) add(r.psgc_id, tidy(r.name.replace(/\s*\(Not a Province\)/i, '')), 'city', [r, ...(kids.get(r.psgc_id) ?? []).filter((k) => TOWN.has(k.type))]);
}
areas.sort((a, b) => collator.compare(a.name, b.name));

rmSync(join(out, 'areas'), { recursive: true, force: true });
mkdirSync(join(out, 'areas'), { recursive: true });
for (const a of areas) writeFileSync(join(out, 'areas', `${a.code}.json`), JSON.stringify(a.towns));
writeFileSync(
  join(out, 'areas.json'),
  JSON.stringify({ version, areas: areas.map((a) => ({ code: a.code, name: a.name, kind: a.kind, towns: a.towns.length, barangays: a.towns.reduce((n, t) => n + t[1].length, 0) })) }, null, 1) + '\n',
);
const total = areas.reduce((n, a) => n + a.towns.reduce((m, t) => m + t[1].length, 0), 0);
console.log(`${areas.length} areas, ${areas.reduce((n, a) => n + a.towns.length, 0)} cities and municipalities, ${total} barangays (PSGC ${version})`);
