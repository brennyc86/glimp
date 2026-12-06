// Controleert de vertalingen van de extensie (extensie/_locales/*/messages.json), zonder browser.
// - elke taal heeft precies dezelfde sleutels als nl (de standaardtaal), niets leeg
// - dezelfde invulplekken ($1, $2 ...) als in nl
// - elke sleutel die de code gebruikt (t('...'), data-t...="...", __MSG_..__) bestaat
// - sleutels die nergens gebruikt worden, worden gemeld
// Gebruik: node tools/controleer-talen.mjs   (eindigt met code 1 bij een fout)
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ext = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'extensie');
const map = path.join(ext, '_locales');
const manifest = JSON.parse(readFileSync(path.join(ext, 'manifest.json'), 'utf8'));
const standaard = manifest.default_locale;
const talen = readdirSync(map).sort();
const berichten = Object.fromEntries(talen.map((t) => [t, JSON.parse(readFileSync(path.join(map, t, 'messages.json'), 'utf8'))]));

const fouten = [];
const plekken = (s) => [...new Set(s.match(/\$\d/g) || [])].sort().join(',');
const basis = berichten[standaard];
if (!basis) fouten.push(`default_locale "${standaard}" heeft geen messages.json`);

for (const taal of talen) {
  const b = berichten[taal];
  for (const sleutel of Object.keys(basis)) {
    const m = b[sleutel]?.message;
    if (m == null) { fouten.push(`${taal}: ontbreekt "${sleutel}"`); continue; }
    if (!m.trim()) fouten.push(`${taal}: "${sleutel}" is leeg`);
    if (plekken(m) !== plekken(basis[sleutel].message)) fouten.push(`${taal}: "${sleutel}" heeft andere invulplekken (${plekken(m)} i.p.v. ${plekken(basis[sleutel].message)})`);
    if (/\$(?![\d$])/.test(m.replace(/\$\$/g, ''))) fouten.push(`${taal}: "${sleutel}" bevat een losse $ (schrijf $$)`);
  }
  for (const sleutel of Object.keys(b)) if (!(sleutel in basis)) fouten.push(`${taal}: extra sleutel "${sleutel}" (niet in ${standaard})`);
}

// Gebruikte sleutels in de code
const gebruikt = new Set();
for (const bestand of readdirSync(ext)) {
  if (!/\.(js|html|json)$/.test(bestand)) continue;
  const tekst = readFileSync(path.join(ext, bestand), 'utf8');
  for (const m of tekst.matchAll(/\bt\(\s*'([A-Za-z0-9]+)'/g)) gebruikt.add(m[1]);
  for (const m of tekst.matchAll(/\bt\(\s*[^)]*?\?\s*'([A-Za-z0-9]+)'\s*:\s*'([A-Za-z0-9]+)'/g)) { gebruikt.add(m[1]); gebruikt.add(m[2]); }
  for (const m of tekst.matchAll(/data-t(?:-[a-z-]+)?="([A-Za-z0-9]+)"/g)) gebruikt.add(m[1]);
  for (const m of tekst.matchAll(/__MSG_([A-Za-z0-9_]+)__/g)) gebruikt.add(m[1]);
}
for (const sleutel of gebruikt) if (!(sleutel in basis)) fouten.push(`code gebruikt "${sleutel}", maar die staat niet in ${standaard}`);
const ongebruikt = Object.keys(basis).filter((s) => !gebruikt.has(s));

console.log(`Talen: ${talen.join(', ')} (standaard ${standaard}), ${Object.keys(basis).length} sleutels, ${gebruikt.size} gebruikt in de code.`);
if (ongebruikt.length) console.log('Let op, niet gebruikt: ' + ongebruikt.join(', '));
if (fouten.length) {
  console.log(fouten.map((f) => '  FOUT ' + f).join('\n'));
  process.exit(1);
}
console.log('Alle vertalingen compleet.');
