// Glimp, test van de uitlegpagina (index.html) in alle talen, op telefoonbreedte (390 px) en computerbreedte (1200 px).
// Start zelf een kleine webserver op de repo-map. Controleert: vlaggen zichtbaar, wisselen werkt, lang-attribuut,
// keuze onthouden, eerste bezoek volgt de browsertaal, elk taalblok heeft dezelfde opbouw zonder lege teksten,
// geen horizontale scrollbalk, en de downloadlink wijst naar een bestaand zip-bestand.
//
// Gebruik:  node test/test-pagina.mjs      (SCHERMAFBEELDINGEN=map bewaart plaatjes; BASIS=https://... test een live site)
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { startWebserver } from './webserver.mjs';

const require = createRequire(import.meta.url);
const pw = require(process.env.PLAYWRIGHT_CORE || '/mnt/claude-data/home-data/node-test/node_modules/playwright-core');
const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const plaatjes = process.env.SCHERMAFBEELDINGEN || '';
if (plaatjes) mkdirSync(plaatjes, { recursive: true });

let server = null;
let basis = process.env.BASIS || '';
if (!basis) ({ server, basis } = await startWebserver(repo));

let geslaagd = 0;
let mislukt = 0;
function check(voorwaarde, omschrijving, extra = '') {
  if (voorwaarde) { geslaagd++; console.log('  ok   ' + omschrijving); }
  else { mislukt++; console.log('  FOUT ' + omschrijving + (extra ? '  -> ' + extra : '')); }
}

const TALEN = { nl: 'nl', en: 'en-GB', de: 'de', fr: 'fr', es: 'es', it: 'it' };
const browser = await pw.chromium.launch({
  executablePath: process.env.CHROMIUM || `${process.env.HOME}/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome`,
  headless: true,
});

try {
  for (const breedte of [390, 1200]) {
    console.log(`Breedte ${breedte}px`);
    const ctx = await browser.newContext({ viewport: { width: breedte, height: 900 }, locale: 'nl-NL' });
    const p = await ctx.newPage();
    const fouten = [];
    p.on('pageerror', (e) => fouten.push(String(e)));
    await p.goto(basis);

    const vlaggen = await p.$$eval('.vlag', (bs) => bs.map((b) => {
      const r = b.getBoundingClientRect();
      return { taal: b.dataset.kies, naam: b.textContent.trim(), zichtbaar: r.width > 20 && r.height > 15 && r.right <= innerWidth && r.top >= 0 };
    }));
    check(vlaggen.length === 6 && vlaggen.every((v) => v.zichtbaar), 'zes vlaggen zichtbaar bovenaan', JSON.stringify(vlaggen));
    check(vlaggen.every((v) => v.naam.length > 3), 'elke vlag heeft een taalnaam als label');
    check(await p.evaluate(() => document.documentElement.lang) === 'nl', 'eerste bezoek met Nederlandse browser: Nederlands');

    // Opbouw per taalblok gelijk (zelfde aantal stappen, kaarten, rijen ...), en niets leeg.
    const opbouw = await p.$$eval('.taalblok', (blokken) => blokken.map((b) => ({
      taal: b.dataset.taal,
      vorm: ['h2', 'li', '.kaart', 'tr', 'td', 'th', 'a', 'code', 'strong', 'p'].map((s) => b.querySelectorAll(s).length).join(','),
      leeg: [...b.querySelectorAll('h2,h3,li,p,th,a,footer,.knop')].filter((e) => !e.textContent.trim()).length,
    })));
    check(opbouw.length === 6 && new Set(opbouw.map((o) => o.vorm)).size === 1, 'alle talen hebben dezelfde opbouw', JSON.stringify(opbouw));
    check(opbouw.every((o) => o.leeg === 0), 'geen lege teksten');

    // Keuze per apparaat: drie kaarten die naar een kop in hetzelfde taalblok wijzen, en de web-app-knoppen.
    const apparaten = await p.$$eval('.taalblok', (blokken) => blokken.map((b) => {
      const links = [...b.querySelectorAll('.apparaat')].map((a) => a.getAttribute('href'));
      return {
        taal: b.dataset.taal,
        goed: links.length === 3 && links.every((h) => h.startsWith('#') && b.querySelector(h)?.tagName === 'H2'),
        app: [...b.querySelectorAll('a.knop.app')].every((a) => a.getAttribute('href') === 'app/') && b.querySelectorAll('a.knop.app').length === 2,
        hulp: !!b.querySelector('a[href="app/?hulp"]'),
      };
    }));
    const verklaring = await p.$$eval('.taalblok', (blokken) => blokken.map((b) => {
      const kop = b.querySelector('#ai-verklaring-' + b.dataset.taal);
      return { taal: b.dataset.taal, kop: kop?.tagName, h3: kop?.closest('section')?.querySelectorAll('h3').length,
        voet: b.querySelector('footer .aiv-voet a')?.getAttribute('href') === '#ai-verklaring-' + b.dataset.taal };
    }));
    check(verklaring.every((v) => v.kop === 'H2' && v.h3 === 7 && v.voet), 'elke taal: AI-verklaring (7 vaste koppen) en voetregel met link', JSON.stringify(verklaring));
    check(apparaten.every((a) => a.goed && a.app && a.hulp), 'elke taal: keuze computer / iPhone / Android, knoppen naar de web-app en de uitleg van de Glimp-knop', JSON.stringify(apparaten));

    for (const [taal, lang] of Object.entries(TALEN)) {
      await p.click(`.vlag[data-kies="${taal}"]`);
      const staat = await p.evaluate(() => ({
        lang: document.documentElement.lang,
        zichtbaar: [...document.querySelectorAll('[data-taal]')].filter((e) => !e.hidden).map((e) => e.dataset.taal),
        gedrukt: [...document.querySelectorAll('.vlag[aria-pressed="true"]')].map((b) => b.dataset.kies),
        titel: document.title,
        breed: document.documentElement.scrollWidth,
        href: document.querySelector('.taalblok:not([hidden]) .knop').getAttribute('href'),
        code: document.querySelector('.taalblok:not([hidden]) .klein code').textContent,
        knop: document.querySelector('.taalblok:not([hidden]) .knop').textContent,
      }));
      check(staat.lang === lang && staat.zichtbaar.join() === `${taal},${taal}` && staat.gedrukt.join() === taal,
        `${taal}: wisselen werkt (lang="${lang}", één blok + ondertitel zichtbaar, vlag ingedrukt)`, JSON.stringify(staat));
      check(staat.breed <= breedte, `${taal}: past in ${breedte}px (geen horizontaal scrollen)`, String(staat.breed));
      check(staat.href.endsWith('/' + staat.code) && /^download\/glimp-plugin-chrome-edge-brave-\d+\.\d+\.\d+\.zip$/.test(staat.href) && /\d+\.\d+\.\d+/.test(staat.knop),
        `${taal}: downloadknop en bestandsnaam kloppen (${staat.href})`);
      if (plaatjes) await p.screenshot({ path: path.join(plaatjes, `pagina-${breedte}-${taal}.png`), fullPage: breedte === 390 && taal === 'en' });
    }

    // Keuze onthouden na herladen
    await p.click('.vlag[data-kies="de"]');
    await p.reload();
    check(await p.evaluate(() => document.documentElement.lang) === 'de', 'keuze blijft bewaard na herladen');

    // Download bestaat
    const href = await p.getAttribute('.taalblok:not([hidden]) .knop', 'href');
    const antwoord = await p.request.get(new URL(href, basis).href);
    const lijf = await antwoord.body();
    check(antwoord.ok() && lijf.length > 10000 && lijf[0] === 0x50 && lijf[1] === 0x4b, 'download werkt (zip, ' + lijf.length + ' bytes)');
    const app = await p.request.get(new URL('app/', basis).href);
    check(app.ok() && (await app.text()).includes('app.js'), 'web-app bereikbaar via de knop (app/)');
    check(fouten.length === 0, 'geen JavaScript-fouten', fouten.join(' | '));
    await ctx.close();
  }

  console.log('Eerste bezoek volgt de browsertaal');
  for (const [locale, verwacht] of [['de-DE', 'de'], ['en-US', 'en-GB'], ['fr-CA', 'fr'], ['es-MX', 'es'], ['it-IT', 'it'], ['pt-BR', 'nl']]) {
    const ctx = await browser.newContext({ locale });
    const p = await ctx.newPage();
    await p.goto(basis);
    const lang = await p.evaluate(() => document.documentElement.lang);
    check(lang === verwacht, `browser ${locale} -> ${verwacht}`, lang);
    await ctx.close();
  }
  const ctx = await browser.newContext({ locale: 'nl-NL' });
  const p = await ctx.newPage();
  await p.goto(basis + '?taal=it');
  check(await p.evaluate(() => document.documentElement.lang) === 'it', '?taal=it in het adres werkt');
  await p.goto(basis + '?taal=en#ai-verklaring');
  check(await p.evaluate(() => { const r = document.getElementById('ai-verklaring-en').getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight; }), '#ai-verklaring springt naar de verklaring in de gekozen taal');
  await ctx.close();
} catch (fout) {
  mislukt++;
  console.log('  FOUT onverwacht: ' + (fout?.stack || fout));
} finally {
  await browser.close();
  server?.close();
}

console.log(`\n${geslaagd} gelukt, ${mislukt} mislukt`);
process.exit(mislukt ? 1 : 0);
