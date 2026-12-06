// Controleert de vertalingen, zonder browser:
//   extensie/_locales/*/messages.json   (extensie en gedeelde teksten van de web-app)
//   app/_locales/*/messages.json        (eigen teksten van de web-app; mogen extensieteksten anders zeggen)
// - elke taal heeft precies dezelfde sleutels als nl (de standaardtaal), niets leeg
// - dezelfde invulplekken ($1, $2 ...) als in nl
// - elke sleutel die de code gebruikt (t('...'), data-t...="...", __MSG_..__) bestaat
// - een app-tekst die een extensietekst vervangt, heeft dezelfde invulplekken (of minder)
// - sleutels die nergens gebruikt worden, worden gemeld
// Gebruik: node tools/controleer-talen.mjs   (eindigt met code 1 bij een fout)
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const ext = path.join(repo, 'extensie');
const app = path.join(repo, 'app');
const manifest = JSON.parse(readFileSync(path.join(ext, 'manifest.json'), 'utf8'));
const standaard = manifest.default_locale;
const fouten = [];
const plekken = (s) => [...new Set(s.match(/\$\d/g) || [])].sort().join(',');

function controleer(map, naam) {
  const talen = readdirSync(map).sort();
  const berichten = Object.fromEntries(talen.map((t) => [t, JSON.parse(readFileSync(path.join(map, t, 'messages.json'), 'utf8'))]));
  const basis = berichten[standaard];
  if (!basis) { fouten.push(`${naam}: "${standaard}" heeft geen messages.json`); return { talen, basis: {} }; }
  for (const taal of talen) {
    const b = berichten[taal];
    for (const sleutel of Object.keys(basis)) {
      const m = b[sleutel]?.message;
      if (m == null) { fouten.push(`${naam} ${taal}: ontbreekt "${sleutel}"`); continue; }
      if (!m.trim()) fouten.push(`${naam} ${taal}: "${sleutel}" is leeg`);
      if (plekken(m) !== plekken(basis[sleutel].message)) fouten.push(`${naam} ${taal}: "${sleutel}" heeft andere invulplekken (${plekken(m)} i.p.v. ${plekken(basis[sleutel].message)})`);
      if (/\$(?![\d$])/.test(m.replace(/\$\$/g, ''))) fouten.push(`${naam} ${taal}: "${sleutel}" bevat een losse $ (schrijf $$)`);
    }
    for (const sleutel of Object.keys(b)) if (!(sleutel in basis)) fouten.push(`${naam} ${taal}: extra sleutel "${sleutel}" (niet in ${standaard})`);
  }
  return { talen, basis };
}

const e = controleer(path.join(ext, '_locales'), 'extensie');
const a = controleer(path.join(app, '_locales'), 'app');
if (e.talen.join() !== a.talen.join()) fouten.push(`extensie en app hebben andere talen: ${e.talen.join()} / ${a.talen.join()}`);

// App-teksten die een extensietekst vervangen: niet meer invulplekken dan het origineel (de code geeft er niet meer mee).
for (const [sleutel, w] of Object.entries(a.basis)) {
  const orig = e.basis[sleutel];
  if (!orig) continue;
  const extra = plekken(w.message).split(',').filter((p) => p && !plekken(orig.message).includes(p));
  if (extra.length) fouten.push(`app vervangt "${sleutel}" met invulplekken die de code niet geeft: ${extra.join(',')}`);
}

// Gebruikte sleutels in de code
function gebruikteSleutels(map) {
  const gebruikt = new Set();
  for (const bestand of readdirSync(map)) {
    if (!/\.(js|html|json)$/.test(bestand)) continue;
    const tekst = readFileSync(path.join(map, bestand), 'utf8');
    for (const m of tekst.matchAll(/\bt\(\s*'([A-Za-z0-9]+)'/g)) gebruikt.add(m[1]);
    for (const m of tekst.matchAll(/\bt\(\s*[^)]*?\?\s*'([A-Za-z0-9]+)'\s*:\s*'([A-Za-z0-9]+)'/g)) { gebruikt.add(m[1]); gebruikt.add(m[2]); }
    for (const m of tekst.matchAll(/data-t(?:-[a-z-]+)?="([A-Za-z0-9]+)"/g)) gebruikt.add(m[1]);
    for (const m of tekst.matchAll(/__MSG_([A-Za-z0-9_]+)__/g)) gebruikt.add(m[1]);
  }
  return gebruikt;
}
const inExt = gebruikteSleutels(ext);
const inApp = gebruikteSleutels(app);
for (const s of inExt) if (!(s in e.basis)) fouten.push(`extensie gebruikt "${s}", maar die staat niet in extensie/_locales/${standaard}`);
for (const s of inApp) if (!(s in e.basis) && !(s in a.basis)) fouten.push(`app gebruikt "${s}", maar die staat nergens in _locales/${standaard}`);
const ongebruiktExt = Object.keys(e.basis).filter((s) => !inExt.has(s) && !inApp.has(s));
const ongebruiktApp = Object.keys(a.basis).filter((s) => !inApp.has(s) && !(s in e.basis));

console.log(`Talen: ${e.talen.join(', ')} (standaard ${standaard}); extensie ${Object.keys(e.basis).length} sleutels, app ${Object.keys(a.basis).length} sleutels (waarvan ${Object.keys(a.basis).filter((s) => s in e.basis).length} die een extensietekst vervangen).`);
if (ongebruiktExt.length) console.log('Let op, niet gebruikt (extensie): ' + ongebruiktExt.join(', '));
if (ongebruiktApp.length) console.log('Let op, niet gebruikt (app): ' + ongebruiktApp.join(', '));
if (fouten.length) {
  console.log(fouten.map((f) => '  FOUT ' + f).join('\n'));
  process.exit(1);
}
console.log('Alle vertalingen compleet.');
