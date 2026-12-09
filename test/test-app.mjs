// Glimp, test van de web-app (app/) en de Glimp-knop (bladwijzer) in een gewone webpagina,
// op telefoonformaat (390 x 844) met de user-agent van een iPhone.
// AI-diensten worden NAGEBOOTST (geen echte sleutels, geen echt verkeer naar AI's).
//
// Draait standaard in Chromium en, als die er is, in WebKit (de motor van Safari; via Playwright, op Linux).
// Let op: WebKit op Linux is niet hetzelfde als Safari op een iPhone (andere knoppen, pop-upregels, opslag),
// maar het vangt wel verschillen in JavaScript en CSS tussen de motoren.
//
// Gebruik:  node test/test-app.mjs
// Omgeving: MOTOREN=chromium,webkit   SCHERMAFBEELDINGEN=map   BASIS=https://brennyc86.github.io/glimp/ (live)   PLAYWRIGHT_CORE, CHROMIUM, LD_LIBRARY_PATH (zie AGENTS.md)
//           PLAYWRIGHT_BROWSERS_PATH (waar webkit-xxxx staat; hier /mnt/claude-data/pw-browsers)
import { mkdirSync, readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { startWebserver } from './webserver.mjs';

process.env.PLAYWRIGHT_BROWSERS_PATH ||= '/mnt/claude-data/pw-browsers';
process.env.PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS ||= '1';
const R = '/mnt/claude-data/chromelibs/root';
if (existsSync(R)) {
  // Extra bibliotheken voor WebKit op deze server (zie AGENTS.md); elders gewoon leeg.
  process.env.__EGL_VENDOR_LIBRARY_DIRS ||= R + '/egl';
  process.env.LIBGL_DRIVERS_PATH ||= R + '/usr/lib/x86_64-linux-gnu/dri';
  process.env.GIO_EXTRA_MODULES ||= R + '/gio-tls'; // alleen de TLS-module (https in WebKit)
}
const require = createRequire(import.meta.url);
const pw = require(process.env.PLAYWRIGHT_CORE || '/mnt/claude-data/home-data/node-test/node_modules/playwright-core');
const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const plaatjes = process.env.SCHERMAFBEELDINGEN || '';
if (plaatjes) mkdirSync(plaatjes, { recursive: true });
const MOTOREN = (process.env.MOTOREN || 'chromium,webkit').split(',');

const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const ARTIKEL = `<!doctype html><html lang="nl"><head><title>Zeppelins boven Friedrichshafen</title>
<meta name="viewport" content="width=device-width"></head><body>
<nav>Home | Nieuws | Contact</nav>
<main><h1>Zeppelins boven Friedrichshafen</h1>
<p id="eerste">De Zeppelin NT vliegt sinds 1997 rondvluchten boven het Bodenmeer. Het luchtschip is 75 meter lang.</p>
<p>${'Een zeppelin is een star luchtschip met een geraamte. '.repeat(30)}</p>
<p>Het geheime testwoord op deze pagina is: LUCHTSCHIP-42.</p></main>
<footer>Voettekst</footer></body></html>`;
const LANG = `<!doctype html><html><head><title>Heel lange pagina</title></head><body><main>${'<p>Woord woord woord, nog een zin met tekst. </p>'.repeat(3000)}</main></body></html>`;
// Kleine PNG (rood vlak 8x8) als "gekozen afbeelding".
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEklEQVR4nGP4z8CAFWEXHbQEAFg9/wGUnF4MAAAAAElFTkSuQmCC', 'base64');

let geslaagd = 0;
let mislukt = 0;
let motor = '';
function check(voorwaarde, omschrijving, extra = '') {
  if (voorwaarde) { geslaagd++; console.log(`  ok   [${motor}] ${omschrijving}`); }
  else { mislukt++; console.log(`  FOUT [${motor}] ${omschrijving}${extra ? '  -> ' + extra : ''}`); }
}
async function wachtOp(pagina, fn, arg, ms = 15000) {
  const eind = Date.now() + ms;
  while (Date.now() < eind) {
    if (await pagina.evaluate(fn, arg).catch(() => false)) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('time-out bij wachten op: ' + fn.toString().slice(0, 120));
}

// BASIS=https://brennyc86.github.io/glimp/ test de live web-app (AI-diensten blijven nagebootst).
const { server, basis } = process.env.BASIS ? { server: null, basis: process.env.BASIS } : await startWebserver(repo);
const APP = basis + 'app/';

async function nepDiensten(context, verzoeken) {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  const json = (route, data, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(data) });
  const bewaar = (route) => {
    const r = route.request();
    let lichaam = null;
    try { lichaam = r.postDataJSON(); } catch { lichaam = r.postData(); }
    verzoeken.push({ url: r.url(), methode: r.method(), koppen: r.headers(), lichaam });
  };
  const voorvlucht = (route) => route.request().method() === 'OPTIONS' && route.fulfill({ status: 204, headers: cors });
  await context.route('https://voorbeeld.test/**', (route) => route.fulfill({ status: 404, body: '' })); // bv. favicon
  await context.route('https://voorbeeld.test/lang', (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: LANG }));
  await context.route('https://voorbeeld.test/artikel', (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: ARTIKEL }));
  await context.route('https://chatgpt.com/**', (route) => route.fulfill({ contentType: 'text/html', body: '<title>nep-ChatGPT</title>' }));
  await context.route('https://generativelanguage.googleapis.com/**', async (route) => {
    if (await voorvlucht(route)) return;
    bewaar(route);
    if (route.request().url().includes('/models?')) {
      return json(route, { models: [
        { name: 'models/gemini-flash-latest', supportedGenerationMethods: ['generateContent'] },
        { name: 'models/gemini-2.5-pro', supportedGenerationMethods: ['generateContent'] },
      ] });
    }
    const n = verzoeken.filter((v) => v.url.includes('generateContent')).length;
    return json(route, { candidates: [{ content: { role: 'model', parts: [{ text: n === 1 ? '**Kort:** het gaat over de Zeppelin NT.\n\n- 75 meter' : 'Antwoord ' + n + ' van nep-Gemini.' }] }, finishReason: 'STOP' }] });
  });
  for (const [host, antwoord] of [['https://api.openai.com/**', 'nep-OpenAI'], ['https://api.x.ai/**', 'nep-Grok']]) {
    await context.route(host, async (route) => {
      if (await voorvlucht(route)) return;
      bewaar(route);
      return json(route, { choices: [{ message: { role: 'assistant', content: 'Antwoord van ' + antwoord + '.' } }] });
    });
  }
  await context.route('https://api.anthropic.com/**', async (route) => {
    if (await voorvlucht(route)) return;
    bewaar(route);
    return json(route, { content: [{ type: 'text', text: 'Antwoord van nep-Claude.' }] });
  });
}

async function nieuweContext(browser, extra = {}) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    userAgent: IPHONE_UA,
    isMobile: motor === 'chromium', // WebKit op Linux kent isMobile niet goed; breedte + UA + touch is genoeg
    hasTouch: true,
    deviceScaleFactor: 2,
    locale: 'nl-NL',
    ...extra,
  });
  if (motor === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: basis }).catch(() => {});
  return context;
}

async function vraag(app, tekst) {
  const voor = await app.locator('.bericht.ai:not(.denkt), .bericht.fout').count();
  await app.fill('#vraag', tekst);
  await app.click('#knop-vraag');
  await wachtOp(app, (n) => document.querySelectorAll('.bericht.ai:not(.denkt), .bericht.fout').length > n, voor);
  return app.textContent('.gesprek > li:last-child');
}

async function testMotor(browser) {
  const verzoeken = [];
  const context = await nieuweContext(browser);
  await nepDiensten(context, verzoeken);
  const fouten = [];
  const volg = (p) => {
    p.on('pageerror', (e) => fouten.push(String(e)));
    p.on('requestfailed', (r) => { if (!/favicon/.test(r.url())) fouten.push('mislukt verzoek: ' + r.url().slice(0, 100)); });
    p.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.text() + m.location()?.url)) fouten.push(m.text() + ' (' + (m.location()?.url || p.url()).slice(0, 80) + ')'); });
  };

  // --- 1. De Glimp-knop staat klaar in de app ---
  console.log(`[${motor}] Web-app openen`);
  const start = await context.newPage();
  volg(start);
  await start.goto(APP);
  await wachtOp(start, () => !document.body.classList.contains('laden'));
  const code = await start.inputValue('#bladwijzer-code');
  check(code.startsWith('javascript:') && !/[\s#"<>]/.test(code) && code.length < 4000, 'Glimp-knop: code is een nette javascript:-bladwijzer (' + code.length + ' tekens)');
  check(decodeURIComponent(code).includes(APP), 'Glimp-knop wijst naar deze web-app');
  const opbouw = await start.evaluate(() => ({
    breed: document.documentElement.scrollWidth,
    knoppen: ['knop-pagina', 'knop-nieuw', 'knop-instellingen', 'knop-vraag'].map((id) => {
      const r = document.getElementById(id).getBoundingClientRect();
      return r.width >= 30 && r.height >= 30 && r.right <= innerWidth && r.bottom <= innerHeight;
    }),
    lang: document.documentElement.lang,
    welkom: document.getElementById('welkom-kop').textContent,
    regel: document.getElementById('pagina').textContent,
    fontVraag: parseFloat(getComputedStyle(document.getElementById('vraag')).fontSize),
  }));
  check(opbouw.breed <= 390, 'past in 390 px (geen horizontaal scrollen)', String(opbouw.breed));
  check(opbouw.knoppen.every(Boolean), 'knoppen zichtbaar en groot genoeg om te tikken', JSON.stringify(opbouw.knoppen));
  check(opbouw.lang === 'nl' && opbouw.welkom === 'Vraag iets over een pagina' && opbouw.regel === 'Nog geen pagina meegegeven', 'Nederlandse teksten geladen (zonder chrome.i18n)', JSON.stringify(opbouw));
  check(opbouw.fontVraag >= 16, 'invoerveld 16 px (iPhone zoomt dan niet in)', String(opbouw.fontVraag));
  if (plaatjes) await start.screenshot({ path: path.join(plaatjes, `app-${motor}-1-start.png`) });

  // Manifest en iconen
  const manifest = await (await context.request.get(APP + 'manifest.webmanifest')).json();
  const iconen = await Promise.all([...manifest.icons.map((i) => i.src), 'iconen/apple-touch-icon.png'].map(async (src) => (await context.request.get(new URL(src, APP).href)).ok()));
  check(manifest.display === 'standalone' && manifest.start_url === './' && iconen.every(Boolean), 'manifest + iconen (ook apple-touch-icon) bereikbaar');
  check(await start.getAttribute('link[rel="apple-touch-icon"]', 'href') === 'iconen/apple-touch-icon.png', 'apple-touch-icon in de kop');

  // --- 2. De Glimp-knop op een gewone pagina ---
  console.log(`[${motor}] Glimp-knop op een webpagina`);
  const artikel = await context.newPage();
  volg(artikel);
  await artikel.goto('https://voorbeeld.test/artikel');
  await artikel.evaluate((c) => {
    const r = document.createRange();
    r.selectNodeContents(document.getElementById('eerste'));
    getSelection().removeAllRanges();
    getSelection().addRange(r);
    const a = document.createElement('a');
    a.id = 'bladwijzer';
    a.href = c;
    a.textContent = 'Glimp';
    document.body.append(a);
  }, code);
  const appBelofte = context.waitForEvent('page');
  // Klik via JavaScript: een tik zou de selectie op de pagina weghalen; zo blijft hij staan, net als bij een bladwijzer.
  await artikel.evaluate(() => document.getElementById('bladwijzer').click());
  const app = await appBelofte;
  volg(app);
  await app.waitForLoadState();
  await wachtOp(app, () => document.getElementById('pagina').textContent.includes('Zeppelins'));
  const na = await app.evaluate(() => ({ hash: location.hash, sessie: sessionStorage.getItem('glimp-pagina') || '' }));
  check(true, 'app opent met de pagina van de Glimp-knop');
  check(na.hash === '', 'gegevens meteen uit het adres gehaald (#glimp= weg)', na.hash.slice(0, 40));
  check(na.sessie.includes('LUCHTSCHIP-42') && na.sessie.includes('75 meter lang') && !na.sessie.includes('Home | Nieuws'),
    'paginatekst (zonder menu) en selectie ontvangen, alleen in sessionStorage');

  // --- 3. Zonder sleutel: eigen chat ---
  console.log(`[${motor}] Vangnet (eigen chat)`);
  check(await app.isDisabled('#mee-beeld'), 'afbeelding uit zonder sleutel');
  const uitleg0 = await app.evaluate(() => ({ zichtbaar: !document.getElementById('ai-uitleg').hidden, tekst: document.getElementById('ai-uitleg').textContent }));
  check(uitleg0.zichtbaar && uitleg0.tekst.includes('ChatGPT') && uitleg0.tekst.includes('afbeelding'), 'eerste gebruik: uitleg "je praat met een AI" + wat er meegaat en naar wie', uitleg0.tekst);
  check(await app.locator('.aiv-voet a[href="../#ai-verklaring"]').count() >= 1, 'regel "Gemaakt met AI · AI-verklaring" aanwezig');
  const chatBelofte = context.waitForEvent('page', { timeout: 8000 }).catch(() => null);
  await app.fill('#vraag', 'Hoe lang is het luchtschip?');
  await app.click('#knop-vraag');
  const chat = await chatBelofte;
  if (chat) {
    await chat.waitForURL(/chatgpt\.com/, { timeout: 8000 }).catch(() => {});
    const q = new URL(chat.url()).searchParams.get('q') || '';
    check(new URL(chat.url()).host === 'chatgpt.com' && q.includes('Hoe lang is het luchtschip?') && q.includes('LUCHTSCHIP-42') && q.includes('Adres: https://voorbeeld.test/artikel'),
      'ChatGPT geopend met vraag + pagina in ?q=');
    await chat.close();
  } else {
    // Pop-up tegengehouden: dan moet er een knop staan om de chat zelf te openen.
    const link = await app.getAttribute('.gesprek > li:last-child a.tweedeknop', 'href').catch(() => '');
    check(String(link).startsWith('https://chatgpt.com/?q='), 'pop-up tegengehouden: knop "Open ChatGPT" staat klaar', link);
  }

  // --- 4. Gemini koppelen ---
  console.log(`[${motor}] Gemini (nagebootst)`);
  await app.click('#knop-instellingen');
  await app.check('input[name="dienst"][value="gemini"]');
  await app.fill('#sleutel', 'NEP-gemini-sleutel');
  await app.click('#knop-modellen');
  await wachtOp(app, () => document.getElementById('modellen-status').textContent.includes('werkt'));
  await app.click('#knop-opslaan');
  const opgeslagen = await app.evaluate(() => JSON.parse(localStorage.getItem('glimp-instellingen')));
  check(opgeslagen?.sleutels?.gemini === 'NEP-gemini-sleutel' && opgeslagen.dienst === 'gemini', 'sleutel in localStorage van dit toestel');
  const a1 = await vraag(app, 'Waar gaat dit over?');
  check(a1.includes('Zeppelin NT'), 'antwoord van Gemini getoond');
  const label = await app.evaluate(() => {
    const li = document.querySelector('.bericht.ai:last-child');
    return { data: li.dataset.aiGegenereerd, badge: li.querySelector('.bericht-wie .aiv-badge')?.textContent, wie: li.querySelector('.bericht-wie').textContent };
  });
  check(label.data === 'ja' && label.badge === 'AI (KI)' && label.wie.includes('Gemini'), 'antwoord heeft label AI + dienst en data-ai-gegenereerd="ja"', JSON.stringify(label));
  check(await app.evaluate(() => !document.getElementById('ai-uitleg').hidden && document.getElementById('ai-uitleg').textContent.includes('Gemini')), 'eerste koppeling met Gemini: uitleg met die dienst');
  const g1 = verzoeken.filter((v) => v.url.includes('generateContent'))[0];
  check(g1?.url.includes('/models/gemini-flash-latest:generateContent') && g1.koppen['x-goog-api-key'] === 'NEP-gemini-sleutel' && !g1.url.includes('key='),
    'Gemini: standaardmodel gemini-flash-latest, sleutel in de kop', g1?.url);
  const g1tekst = g1?.lichaam?.contents?.[0]?.parts?.[0]?.text || '';
  check(g1tekst.includes('LUCHTSCHIP-42') && g1tekst.includes('Geselecteerde tekst') && g1tekst.includes('https://voorbeeld.test/artikel'), 'adres, selectie en paginatekst meegestuurd');

  // Afbeelding kiezen (bv. een schermafbeelding uit de foto's)
  await app.setInputFiles('#kies-beeld', { name: 'scherm.png', mimeType: 'image/png', buffer: PNG });
  await wachtOp(app, () => !document.getElementById('beeld-gekozen').hidden && document.getElementById('mee-beeld').checked);
  check(true, 'afbeelding gekozen: voorbeeld zichtbaar en vinkje aan');
  await vraag(app, 'Wat zie je op de afbeelding?');
  const g2 = verzoeken.filter((v) => v.url.includes('generateContent'))[1];
  const delen = g2?.lichaam?.contents?.at(-1)?.parts || [];
  check(delen.some((d) => d.inline_data?.mime_type === 'image/jpeg' && d.inline_data.data.length > 100), 'afbeelding als JPEG meegestuurd');
  check((g2?.lichaam?.contents || []).map((c) => c.role).join(',') === 'user,model,user', 'doorvragen: gesprek gaat mee');
  if (plaatjes) await app.screenshot({ path: path.join(plaatjes, `app-${motor}-2-gemini.png`) });

  // Op een telefoon is Enter een nieuwe regel, versturen gaat met de knop
  const grof = await app.evaluate(() => matchMedia('(pointer: coarse)').matches);
  if (grof) {
    const voor = await app.locator('.bericht.gebruiker').count();
    await app.fill('#vraag', 'regel 1');
    await app.press('#vraag', 'Enter');
    check(await app.locator('.bericht.gebruiker').count() === voor && (await app.inputValue('#vraag')).includes('\n'), 'telefoon: Enter = nieuwe regel, niet versturen');
    await app.fill('#vraag', '');
  }

  // --- 5. Andere diensten ---
  for (const [dienst, sleutel, nep, url] of [
    ['openai', 'sk-NEP', 'nep-OpenAI', 'https://api.openai.com/v1/chat/completions'],
    ['grok', 'xai-NEP', 'nep-Grok', 'https://api.x.ai/v1/chat/completions'],
    ['claude', 'sk-ant-NEP', 'nep-Claude', 'https://api.anthropic.com/v1/messages'],
  ]) {
    await app.click('#knop-instellingen');
    await app.check(`input[name="dienst"][value="${dienst}"]`);
    await app.fill('#sleutel', sleutel);
    await app.click('#knop-opslaan');
    const a = await vraag(app, 'Wat staat er?');
    const v = verzoeken.find((x) => x.url === url);
    const sleutelGoed = dienst === 'claude'
      ? v?.koppen['x-api-key'] === sleutel && v.koppen['anthropic-dangerous-direct-browser-access'] === 'true'
      : v?.koppen.authorization === 'Bearer ' + sleutel;
    check(a.includes(nep) && sleutelGoed, `${dienst}: antwoord en sleutel kloppen`);
  }

  // --- 6. Zelf een tekst plakken ---
  console.log(`[${motor}] Pagina zelf invullen`);
  await app.click('#knop-nieuw');
  await app.click('#knop-pagina');
  await app.click('#knop-pagina-wis');
  check((await app.textContent('#pagina')) === 'Nog geen pagina meegegeven', 'pagina gewist');
  await app.fill('#vraag', 'Vraag zonder pagina');
  await app.click('#knop-vraag');
  await app.waitForSelector('#melding:not([hidden])');
  check((await app.textContent('#melding')).includes('nog geen pagina'), 'zonder pagina: eerst een duidelijke melding met knoppen');
  await app.fill('#ctx-adres', 'example.org/stuk');
  await app.fill('#ctx-tekst', 'Zelf geplakte tekst over BALLONVAART-7.');
  await app.click('#knop-pagina-klaar');
  check(await app.isHidden('#paginadeel'), 'Klaar sluit het paginadeel (knop verspringt niet)');
  await vraag(app, 'En deze tekst?');
  const c2 = verzoeken.filter((x) => x.url === 'https://api.anthropic.com/v1/messages').at(-1);
  const c2tekst = JSON.stringify(c2?.lichaam?.messages?.at(-1) || '');
  check(c2tekst.includes('BALLONVAART-7') && c2tekst.includes('https://example.org/stuk'), 'zelf geplakte tekst en adres gaan mee');

  // --- 7. Nieuwe pagina via #adres=... in hetzelfde tabblad (zoals een tweede tik op de Glimp-knop) ---
  await app.evaluate(() => { location.hash = '#adres=' + encodeURIComponent('https://example.org/twee') + '&titel=Tweede%20pagina&tekst=Hallo'; });
  await wachtOp(app, () => document.getElementById('pagina').textContent.includes('Tweede pagina') && !location.hash);
  check(true, 'nieuwe pagina via #adres= komt binnen (hashchange)');

  // --- 8. Lange pagina: de knop kort in, de app zegt hoeveel ---
  // (Een los tabblad hoort niet bij dezelfde "familie" als het eerste Glimp-tabblad; dan opent er een nieuw.)
  const lang = await context.newPage();
  await lang.goto('https://voorbeeld.test/lang');
  await lang.evaluate((c) => { const a = document.createElement('a'); a.id = 'b'; a.href = c; a.textContent = 'x'; document.body.append(a); }, code);
  const langBelofte = context.waitForEvent('page');
  await lang.evaluate(() => document.getElementById('b').click());
  const app2 = await langBelofte;
  volg(app2);
  await app2.waitForLoadState();
  await wachtOp(app2, () => document.getElementById('pagina').textContent.includes('Heel lange pagina'));
  const sessie = await app2.evaluate(() => JSON.parse(sessionStorage.getItem('glimp-pagina')));
  check(sessie.tekst.length <= 20000 && sessie.tekstVolledig > 100000, `lange pagina ingekort (${sessie.tekst.length} van ${sessie.tekstVolledig} tekens)`);
  check(await app2.evaluate(() => JSON.parse(localStorage.getItem('glimp-instellingen'))?.dienst) === 'claude', 'nieuw tabblad kent de bewaarde koppeling');
  await app2.click('#knop-pagina');
  check((await app2.textContent('#ctx-info')).includes('van'), 'app laat zien dat de tekst is ingekort');
  await app2.close();

  // --- 9. Hulp bij de Glimp-knop ---
  await app.bringToFront();
  await app.click('#knop-pagina');
  await app.click('#paginadeel [data-toon-hulp]');
  check(await app.isVisible('#hulp') && (await app.locator('#hulp .stappen li').count()) === 5, 'uitleg Glimp-knop met 5 stappen');
  if (motor === 'chromium') {
    await app.click('#knop-kopieer-bladwijzer');
    await wachtOp(app, () => document.getElementById('kopieer-status').textContent.length > 0);
    const klembord = await app.evaluate(() => navigator.clipboard.readText()).catch(() => '');
    check(klembord === code, 'kopieerknop zet de bladwijzercode op het klembord');
  }
  if (plaatjes) await app.screenshot({ path: path.join(plaatjes, `app-${motor}-3-hulp.png`) });

  check(fouten.length === 0, 'geen JavaScript-fouten', fouten.join(' | '));
  await context.close();

  // --- 10. Talen ---
  const nlApp = JSON.parse(readFileSync(path.join(repo, 'app', '_locales', 'nl', 'messages.json'), 'utf8'));
  const nlExt = JSON.parse(readFileSync(path.join(repo, 'extensie', '_locales', 'nl', 'messages.json'), 'utf8'));
  const sleutels = [...Object.keys(nlApp), ...Object.keys(nlExt)].filter((k) => /[A-Z]/.test(k));
  for (const [locale, taal, knop] of [['en-GB', 'en-GB', 'Ask'], ['de-DE', 'de', 'Fragen'], ['fr-FR', 'fr', 'Demander'], ['es-ES', 'es', 'Preguntar'], ['it-IT', 'it', 'Chiedi'], ['pt-BR', 'nl', 'Vraag']]) {
    const ctx = await nieuweContext(browser, { locale });
    const p = await ctx.newPage();
    const tf = [];
    p.on('pageerror', (e) => tf.push(String(e)));
    await p.goto(APP);
    await wachtOp(p, () => !document.body.classList.contains('laden'));
    await p.click('#knop-instellingen');
    const st = await p.evaluate(() => ({ lang: document.documentElement.lang, knop: document.getElementById('knop-vraag').textContent.trim(), tekst: document.body.innerText, breed: document.documentElement.scrollWidth }));
    const zichtbaar = sleutels.filter((k) => new RegExp('\\b' + k + '\\b').test(st.tekst));
    check(st.lang === taal && st.knop === knop && zichtbaar.length === 0 && tf.length === 0 && st.breed <= 390,
      `browser ${locale}: taal ${taal}, knop "${knop}", geen sleutelnamen zichtbaar, past`, JSON.stringify({ lang: st.lang, knop: st.knop, zichtbaar, tf, breed: st.breed }));
    if (plaatjes && motor === 'chromium') await p.screenshot({ path: path.join(plaatjes, `app-taal-${taal}.png`) });
    await ctx.close();
  }
  // Taal kiezen in de instellingen blijft bewaard
  const ctx = await nieuweContext(browser);
  const p = await ctx.newPage();
  await p.goto(APP);
  await wachtOp(p, () => !document.body.classList.contains('laden'));
  await p.click('#knop-instellingen');
  await Promise.all([p.waitForNavigation(), p.selectOption('#kies-taal', 'de')]);
  await wachtOp(p, () => document.documentElement.lang === 'de');
  await p.goto(APP);
  await wachtOp(p, () => !document.body.classList.contains('laden'));
  check(await p.evaluate(() => document.documentElement.lang) === 'de', 'taalkeuze in de instellingen blijft bewaard');
  if (plaatjes) { await p.emulateMedia({ colorScheme: 'dark' }); await p.screenshot({ path: path.join(plaatjes, `app-${motor}-4-donker.png`) }); }
  await ctx.close();
}

for (motor of MOTOREN) {
  let browser;
  try {
    browser = motor === 'webkit'
      ? await pw.webkit.launch()
      : await pw.chromium.launch({ executablePath: process.env.CHROMIUM || `${process.env.HOME}/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome` });
  } catch (fout) {
    console.log(`[${motor}] overgeslagen: kan deze browser niet starten (${String(fout.message).split('\n')[0]})`);
    continue;
  }
  try {
    await testMotor(browser);
  } catch (fout) {
    mislukt++;
    console.log(`  FOUT [${motor}] onverwacht: ${fout?.stack || fout}`);
  } finally {
    await browser.close();
  }
}
server?.close();
console.log(`\n${geslaagd} gelukt, ${mislukt} mislukt`);
process.exit(mislukt ? 1 : 0);
