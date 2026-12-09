// Glimp, automatische test van de extensie in een headless Chromium.
// Laadt de extensie, opent een nagemaakte webpagina en het zijpaneel (als los venster),
// en loopt vragen door met NAGEBOOTSTE AI-diensten (geen echte sleutels, geen echt verkeer naar AI's).
//
// Gebruik:  node test/test-extensie.mjs
// Omgeving: PLAYWRIGHT_CORE, CHROMIUM, LD_LIBRARY_PATH (zie AGENTS.md). SCHERMAFBEELDINGEN=map  bewaart plaatjes van het paneel.
import { cpSync, mkdtempSync, readFileSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const pw = require(process.env.PLAYWRIGHT_CORE || '/mnt/claude-data/home-data/node-test/node_modules/playwright-core');
const hier = path.dirname(fileURLToPath(import.meta.url));
const bron = path.join(hier, '..', 'extensie');
const plaatjes = process.env.SCHERMAFBEELDINGEN || '';
if (plaatjes) mkdirSync(plaatjes, { recursive: true });

// Testkopie: met vaste toegang tot alle sites, omdat headless Chromium geen klik op het werkbalkicoon kent
// (in het echt geeft die klik "activeTab"-toegang).
const werk = mkdtempSync(path.join(tmpdir(), 'glimp-test-'));
const ext = path.join(werk, 'extensie');
cpSync(bron, ext, { recursive: true });
const manifest = JSON.parse(readFileSync(path.join(ext, 'manifest.json'), 'utf8'));
manifest.host_permissions = ['<all_urls>'];
writeFileSync(path.join(ext, 'manifest.json'), JSON.stringify(manifest, null, 2));

let geslaagd = 0;
let mislukt = 0;
function check(voorwaarde, omschrijving, extra = '') {
  if (voorwaarde) { geslaagd++; console.log('  ok   ' + omschrijving); }
  else { mislukt++; console.log('  FOUT ' + omschrijving + (extra ? '  -> ' + extra : '')); }
}

const ARTIKEL = `<!doctype html><html lang="nl"><head><title>Zeppelins boven Friedrichshafen</title>
<meta name="description" content="Testpagina voor Glimp"></head><body>
<nav>Home | Nieuws | Contact</nav>
<main><h1>Zeppelins boven Friedrichshafen</h1>
<p id="eerste">De Zeppelin NT vliegt sinds 1997 rondvluchten boven het Bodenmeer. Het luchtschip is 75 meter lang.</p>
<p>${'Een zeppelin is een star luchtschip met een geraamte. '.repeat(30)}</p>
<p>Het geheime testwoord op deze pagina is: LUCHTSCHIP-42.</p></main>
<footer>Voettekst</footer></body></html>`;

const verzoeken = [];
let geminiFout = false;

// Start Chromium in een vaste taal (de extensie volgt de taal van de browser; op Linux via --lang + LANGUAGE).
function start(profiel, taal) {
  return pw.chromium.launchPersistentContext(profiel, {
    executablePath: process.env.CHROMIUM || `${process.env.HOME}/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome`,
    headless: true,
    ignoreDefaultArgs: ['--disable-extensions'],
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`, `--lang=${taal}`],
    env: { ...process.env, LANGUAGE: taal.replace('-', '_'), LANG: taal.replace('-', '_') + '.UTF-8' },
    viewport: { width: 1000, height: 700 },
  });
}

// De hoofdtest draait in het Nederlands (de standaardtaal); de controles kijken naar Nederlandse teksten.
const context = await start(path.join(werk, 'profiel'), 'nl');

// waitForFunction gebruikt eval, en dat verbiedt de CSP van extensiepagina's; daarom zelf pollen.
async function wachtOp(pagina, fn, arg, ms = 15000) {
  const eind = Date.now() + ms;
  while (Date.now() < eind) {
    if (await pagina.evaluate(fn, arg)) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('time-out bij wachten op: ' + fn.toString().slice(0, 120));
}

async function json(route, data, status = 200) {
  await route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(data) });
}
function bewaarVerzoek(route) {
  const r = route.request();
  let lichaam = null;
  try { lichaam = r.postDataJSON(); } catch { lichaam = r.postData(); }
  verzoeken.push({ url: r.url(), methode: r.method(), koppen: r.headers(), lichaam });
}

await context.route('https://voorbeeld.test/**', (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: ARTIKEL }));
await context.route('https://chatgpt.com/**', (route) => route.fulfill({ contentType: 'text/html', body: '<title>nep-ChatGPT</title>' }));
await context.route('https://generativelanguage.googleapis.com/**', async (route) => {
  bewaarVerzoek(route);
  const url = route.request().url();
  if (url.includes('/models?')) return json(route, { models: [
    { name: 'models/gemini-2.5-flash', supportedGenerationMethods: ['generateContent'] },
    { name: 'models/gemini-2.5-pro', supportedGenerationMethods: ['generateContent'] },
    { name: 'models/text-embedding-004', supportedGenerationMethods: ['embedContent'] },
  ] });
  if (geminiFout) return json(route, { error: { code: 429, message: 'Resource has been exhausted (e.g. check quota).' } }, 429);
  if (url.includes('/models/gemini-1.0-pro:')) return json(route, { error: { code: 404, message: 'models/gemini-1.0-pro is not found for API version v1beta, or is not supported for generateContent.', status: 'NOT_FOUND' } }, 404);
  const n = verzoeken.filter((v) => v.url.includes('generateContent')).length;
  const tekst = n === 1
    ? '**Kort:** de pagina gaat over de Zeppelin NT.\n\n- 75 meter lang\n- vliegt sinds 1997\n\nHet testwoord is `LUCHTSCHIP-42`.'
    : 'Gevolgvraag ontvangen. <img src=x onerror="window.__xss=1"> [klik](javascript:alert(1)) en [echt](https://example.org)';
  return json(route, { candidates: [{ content: { role: 'model', parts: [{ text: tekst }] }, finishReason: 'STOP' }] });
});
await context.route('https://api.openai.com/**', async (route) => {
  bewaarVerzoek(route);
  return json(route, { choices: [{ message: { role: 'assistant', content: 'Antwoord van nep-OpenAI.' } }] });
});
await context.route('https://api.x.ai/**', async (route) => {
  bewaarVerzoek(route);
  return json(route, { choices: [{ message: { role: 'assistant', content: 'Antwoord van nep-Grok.' } }] });
});
await context.route('https://api.anthropic.com/**', async (route) => {
  bewaarVerzoek(route);
  return json(route, { content: [{ type: 'text', text: 'Antwoord van nep-Claude.' }] });
});

try {
  console.log('Extensie laden');
  let sw = context.serviceWorkers()[0];
  if (!sw) sw = await context.waitForEvent('serviceworker', { timeout: 15000 });
  const extId = new URL(sw.url()).host;
  check(/^[a-p]{32}$/.test(extId), 'extensie geladen (id ' + extId + ')');
  const gedrag = await sw.evaluate(() => chrome.sidePanel.getPanelBehavior());
  check(gedrag?.openPanelOnActionClick === true, 'klik op het icoon opent het zijpaneel (gedrag gezet)');

  const artikel = context.pages()[0] || (await context.newPage());
  await artikel.goto('https://voorbeeld.test/artikel');
  await artikel.evaluate(() => {
    const r = document.createRange();
    r.selectNodeContents(document.getElementById('eerste'));
    getSelection().removeAllRanges();
    getSelection().addRange(r);
  });

  // Zijpaneel als los venster openen dat naar het artikel-tabblad kijkt.
  const paneelBelofte = context.waitForEvent('page');
  await sw.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ url: 'https://voorbeeld.test/*' });
    await chrome.windows.create({ url: chrome.runtime.getURL('zijpaneel.html?tab=' + tab.id), type: 'popup', width: 420, height: 820 });
  });
  const paneel = await paneelBelofte;
  await paneel.waitForLoadState();
  await paneel.setViewportSize({ width: 400, height: 780 });
  const fouten = [];
  paneel.on('pageerror', (e) => fouten.push(String(e)));
  paneel.on('console', (m) => { if (m.type() === 'error' && !/status of (429|404)/.test(m.text())) fouten.push(m.text()); }); // 429 en 404 zijn opzet (limiet- en modeltest)
  await wachtOp(paneel, () => document.getElementById('pagina').textContent.includes('Zeppelins'));
  check(true, 'paneel ziet de pagina-titel');
  if (plaatjes) await paneel.screenshot({ path: path.join(plaatjes, '1-start.png') });

  // --- 1. Zonder sleutel: eigen chat openen ---
  console.log('Vangnet (geen sleutel, eigen chat)');
  check(await paneel.isDisabled('#mee-beeld'), 'schermafbeelding uit zonder sleutel');
  const uitleg0 = await paneel.evaluate(() => ({ zichtbaar: !document.getElementById('ai-uitleg').hidden, tekst: document.getElementById('ai-uitleg').textContent }));
  check(uitleg0.zichtbaar && uitleg0.tekst.includes('ChatGPT') && uitleg0.tekst.includes('aanvinkt'), 'eerste gebruik: uitleg "je praat met een AI" + wat er meegaat en naar wie', uitleg0.tekst);
  check(await paneel.locator('.aiv-voet a[href$="#ai-verklaring"]').count() >= 1, 'regel "Gemaakt met AI · AI-verklaring" aanwezig');
  await paneel.fill('#vraag', 'Hoe lang is het luchtschip?');
  const chatBelofte = context.waitForEvent('page');
  await paneel.click('#knop-vraag');
  const chat = await chatBelofte;
  await chat.waitForLoadState().catch(() => {});
  const chatUrl = new URL(chat.url());
  const q = chatUrl.searchParams.get('q') || '';
  check(chatUrl.host === 'chatgpt.com', 'ChatGPT geopend', chat.url());
  check(q.includes('Hoe lang is het luchtschip?') && q.includes('75 meter') && q.includes('Adres: https://voorbeeld.test/artikel'), 'vraag + pagina in ?q=');
  check(await paneel.locator('.bericht.gebruiker').count() === 1, 'vraag staat in paneel');
  await chat.close();
  check((await paneel.evaluate(() => chrome.storage.local.get('instellingen'))).instellingen?.aiGezien?.['chat:chatgpt'] === true, 'uitleg als gezien bewaard na de eerste vraag');
  await paneel.click('#knop-ai-begrepen');
  check(await paneel.isHidden('#ai-uitleg'), 'Begrepen verbergt de uitleg');

  // --- 2. Gemini koppelen ---
  console.log('Gemini (nagebootst)');
  await paneel.click('#knop-instellingen');
  await paneel.check('input[name="dienst"][value="gemini"]');
  await paneel.fill('#sleutel', 'NEP-gemini-sleutel');
  await paneel.click('#knop-modellen');
  await wachtOp(paneel, () => document.getElementById('modellen-status').textContent.includes('werkt'));
  const modellen = await paneel.$$eval('#modellijst option', (o) => o.map((x) => x.value));
  check(modellen.join() === 'gemini-2.5-flash,gemini-2.5-pro', 'modellen opgehaald en gefilterd', modellen.join());
  const kan = await paneel.textContent('#kan-lijst');
  check(kan.includes('Gratis laag') && kan.includes('30.000'), 'gratis laag toont beperkingen');
  if (plaatjes) await paneel.screenshot({ path: path.join(plaatjes, '2-instellingen-gemini.png'), fullPage: true });
  await paneel.click('#knop-opslaan');
  check(!(await paneel.isDisabled('#mee-beeld')), 'schermafbeelding beschikbaar met Gemini');
  const uitleg1 = await paneel.evaluate(() => ({ zichtbaar: !document.getElementById('ai-uitleg').hidden, tekst: document.getElementById('ai-uitleg').textContent }));
  check(uitleg1.zichtbaar && uitleg1.tekst.includes('Gemini') && uitleg1.tekst.includes('gemini-2.5-flash'), 'eerste koppeling met Gemini: uitleg opnieuw, met dienst en model', uitleg1.tekst);
  const opgeslagen = await paneel.evaluate(() => chrome.storage.local.get('instellingen'));
  check(opgeslagen.instellingen?.sleutels?.gemini === 'NEP-gemini-sleutel', 'sleutel in chrome.storage.local');

  await paneel.check('#mee-beeld');
  await paneel.fill('#vraag', 'Waar gaat dit over?');
  await paneel.press('#vraag', 'Enter');
  await paneel.waitForSelector('.bericht.ai:not(.denkt) strong', { timeout: 15000 });
  const g1 = verzoeken.filter((v) => v.url.includes('generateContent'))[0];
  check(g1 && g1.url.includes('/models/gemini-2.5-flash:generateContent'), 'juiste Gemini-adres');
  check(g1?.koppen['x-goog-api-key'] === 'NEP-gemini-sleutel' && !g1.url.includes('key='), 'sleutel in kop, niet in adres');
  const g1delen = g1?.lichaam?.contents?.[0]?.parts || [];
  check(g1delen[0]?.text?.includes('LUCHTSCHIP-42') && g1delen[0]?.text?.includes('Geselecteerde tekst'), 'paginatekst + selectie meegestuurd');
  check(!g1delen[0]?.text?.includes('Home | Nieuws'), 'navigatie buiten <main> weggelaten');
  check(g1delen[1]?.inline_data?.mime_type === 'image/jpeg' && g1delen[1].inline_data.data.length > 1000, 'schermafbeelding meegestuurd');
  check(!!g1?.lichaam?.systemInstruction, 'systeemtekst meegestuurd');
  const antwoordHtml = await paneel.innerHTML('.bericht.ai:last-child .bericht-inhoud');
  check(antwoordHtml.includes('<li>75 meter lang</li>') && antwoordHtml.includes('<code>LUCHTSCHIP-42</code>'), 'Markdown netjes getoond');
  check((await paneel.evaluate(() => [...document.querySelectorAll('.bericht.gebruiker .bericht-mee summary')].at(-1).textContent)).includes('schermafbeelding'), 'paneel toont wat er is meegestuurd');
  const label = await paneel.evaluate(() => {
    const li = document.querySelector('.bericht.ai:last-child');
    return { data: li.dataset.aiGegenereerd, model: li.dataset.aiModel, badge: li.querySelector('.bericht-wie .aiv-badge')?.textContent, wie: li.querySelector('.bericht-wie').textContent };
  });
  check(label.data === 'ja' && label.model === 'gemini-2.5-flash' && label.badge === 'AI (KI)' && label.wie.includes('Gemini'), 'antwoord heeft label AI + dienst en data-ai-gegenereerd="ja"', JSON.stringify(label));
  if (plaatjes) await paneel.screenshot({ path: path.join(plaatjes, '3-antwoord-gemini.png') });

  // Gevolgvraag zonder pagina; ook test op onveilige HTML in het antwoord.
  for (const k of ['adres', 'selectie', 'tekst', 'beeld']) await paneel.uncheck('#mee-' + k);
  await paneel.fill('#vraag', 'En verder?');
  await paneel.press('#vraag', 'Enter');
  await wachtOp(paneel, () => document.querySelectorAll('.bericht.ai:not(.denkt)').length >= 3);
  const g2 = verzoeken.filter((v) => v.url.includes('generateContent'))[1];
  const rollen = (g2?.lichaam?.contents || []).map((c) => c.role).join(',');
  check(rollen === 'user,model,user', 'gesprek gaat mee bij doorvragen', rollen);
  check(!(g2?.lichaam?.contents?.[0]?.parts || []).some((p) => p.inline_data), 'oude schermafbeelding niet opnieuw meegestuurd');
  check(g2?.lichaam?.contents?.[2]?.parts?.[0]?.text === 'En verder?', 'zonder vinkjes gaat alleen de vraag mee');
  const veilig = await paneel.evaluate(() => {
    const laatste = [...document.querySelectorAll('.bericht.ai')].at(-1).querySelector('.bericht-inhoud');
    return {
      img: laatste.querySelectorAll('img').length,
      js: [...laatste.querySelectorAll('a')].filter((a) => a.href.startsWith('javascript')).length,
      echt: [...laatste.querySelectorAll('a')].filter((a) => a.href === 'https://example.org/').length,
      xss: window.__xss,
    };
  });
  check(veilig.img === 0 && veilig.js === 0 && !veilig.xss && veilig.echt === 1, 'HTML en javascript-links uit antwoord onschadelijk', JSON.stringify(veilig));

  // Foutmelding bij limiet
  geminiFout = true;
  await paneel.fill('#vraag', 'Nog een vraag');
  await paneel.press('#vraag', 'Enter');
  await paneel.waitForSelector('.bericht.fout');
  const foutTekst = await paneel.textContent('.bericht.fout');
  check(foutTekst.includes('te veel vragen') && foutTekst.includes('Resource has been exhausted'), 'nette melding bij 429');
  geminiFout = false;
  await paneel.click('.bericht.fout button:has-text("Opnieuw")');
  await wachtOp(paneel, () => !document.querySelector('.bericht.fout') && !document.querySelector('.bericht.denkt'));
  check(true, 'opnieuw proberen na fout werkt');

  // Model dat niet meer bestaat (zoals gemini-2.5-flash na de uitfasering): Glimp kiest zelf een ander en probeert opnieuw.
  await paneel.click('#knop-instellingen');
  await paneel.fill('#model', 'gemini-1.0-pro');
  await paneel.click('#knop-opslaan');
  await paneel.fill('#vraag', 'Werkt het nog?');
  await paneel.press('#vraag', 'Enter');
  await wachtOp(paneel, () => !document.querySelector('.bericht.denkt'));
  const naRuil = await paneel.evaluate(() => [...document.querySelectorAll('.gesprek > li')].slice(-3).map((li) => li.textContent).join(' | '));
  check(naRuil.includes('bestaat niet (meer)') && naRuil.includes('gemini-2.5-flash'), 'onbekend model: melding en vervangen', naRuil);
  check(!(await paneel.locator('.gesprek > li:last-child.fout').count()), 'onbekend model: daarna gewoon antwoord');
  const bewaardModel = await paneel.evaluate(() => chrome.storage.local.get('instellingen'));
  check(bewaardModel.instellingen.modellen.gemini === 'gemini-2.5-flash', 'nieuw model bewaard', bewaardModel.instellingen.modellen.gemini);

  // --- 3. OpenAI, Grok, Claude ---
  async function koppel(dienst, sleutel) {
    await paneel.click('#knop-instellingen');
    await paneel.check(`input[name="dienst"][value="${dienst}"]`);
    await paneel.fill('#sleutel', sleutel);
    await paneel.click('#knop-opslaan');
    await paneel.click('#knop-nieuw');
  }
  async function vraag(tekst) {
    const voor = await paneel.locator('.bericht.ai:not(.denkt)').count();
    await paneel.fill('#vraag', tekst);
    await paneel.press('#vraag', 'Enter');
    await wachtOp(paneel, (n) => document.querySelectorAll('.bericht.ai:not(.denkt), .bericht.fout').length > n, voor);
    return paneel.textContent('.gesprek > li:last-child');
  }

  console.log('OpenAI (nagebootst)');
  await koppel('openai', 'sk-NEP-openai');
  await paneel.check('#mee-tekst');
  await paneel.check('#mee-beeld');
  const o = await vraag('Samenvatting graag');
  check(o.includes('nep-OpenAI'), 'antwoord van OpenAI getoond');
  const ov = verzoeken.find((v) => v.url === 'https://api.openai.com/v1/chat/completions');
  check(ov?.koppen.authorization === 'Bearer sk-NEP-openai', 'Bearer-sleutel naar OpenAI');
  check(ov?.lichaam?.model === 'gpt-5-mini' && ov.lichaam.messages[0].role === 'system', 'model + systeemtekst');
  const inhoud = ov?.lichaam?.messages?.[1]?.content || [];
  check(inhoud[0]?.text?.includes('LUCHTSCHIP-42') && inhoud[1]?.image_url?.url?.startsWith('data:image/jpeg;base64,'), 'tekst + beeld in OpenAI-formaat');

  console.log('Grok (nagebootst, OpenAI-compatibel)');
  await koppel('grok', 'xai-NEP');
  const x = await vraag('Wat staat er?');
  check(x.includes('nep-Grok'), 'antwoord van Grok getoond');
  const xv = verzoeken.find((v) => v.url === 'https://api.x.ai/v1/chat/completions');
  check(xv?.koppen.authorization === 'Bearer xai-NEP' && xv.lichaam.model === 'grok-4', 'juiste adres, sleutel en model bij xAI');

  console.log('Claude (nagebootst)');
  await koppel('claude', 'sk-ant-NEP');
  const c = await vraag('Wat staat er?');
  check(c.includes('nep-Claude'), 'antwoord van Claude getoond');
  const cv = verzoeken.find((v) => v.url === 'https://api.anthropic.com/v1/messages');
  check(cv?.koppen['x-api-key'] === 'sk-ant-NEP' && cv.koppen['anthropic-dangerous-direct-browser-access'] === 'true' && cv.koppen['anthropic-version'], 'Anthropic-koppen kloppen');
  const cinh = cv?.lichaam?.messages?.[0]?.content || [];
  check(cv?.lichaam?.system && cv.lichaam.max_tokens > 0 && cinh.some((d) => d.type === 'image') && cinh.some((d) => d.type === 'text'), 'Claude-bericht met beeld + tekst');

  // Model zonder beelden: vinkje moet uit
  await paneel.click('#knop-instellingen');
  await paneel.check('input[name="dienst"][value="grok"]');
  await paneel.fill('#model', 'grok-3-mini');
  await paneel.click('#knop-opslaan');
  check(await paneel.isDisabled('#mee-beeld'), 'beeld uit bij model zonder beelden (grok-3-mini)');

  // Sleutel wissen
  await paneel.click('#knop-instellingen');
  await paneel.click('#knop-wis-sleutel');
  const naWissen = await paneel.evaluate(() => chrome.storage.local.get('instellingen'));
  check(!naWissen.instellingen.sleutels.grok && naWissen.instellingen.dienst === 'vangnet', 'sleutel wissen werkt');
  await paneel.click('#knop-sluit-inst');

  // Voorbeeld van wat er meegaat
  await paneel.check('#mee-tekst');
  await paneel.click('#knop-voorbeeld');
  await paneel.waitForSelector('.bericht.voorbeeld .bericht-mee:not([hidden])');
  check((await paneel.textContent('.gesprek > li:last-child')).includes('paginatekst'), '"Bekijk wat er meegaat" werkt');

  if (plaatjes) { await paneel.emulateMedia({ colorScheme: 'dark' }); await paneel.screenshot({ path: path.join(plaatjes, '4-donker.png') }); }

  // Beschermde pagina
  console.log('Beschermde pagina');
  const bekend = await sw.evaluate(async () => (await chrome.tabs.query({})).map((t) => t.id));
  const beschermd = await context.newPage();
  await beschermd.goto('chrome://version').catch(() => {});
  const p2Belofte = context.waitForEvent('page');
  p2Belofte.catch(() => {});
  await sw.evaluate(async (oud) => {
    const tab = (await chrome.tabs.query({})).find((t) => !oud.includes(t.id));
    await chrome.windows.create({ url: chrome.runtime.getURL('zijpaneel.html?tab=' + tab.id), type: 'popup' });
  }, bekend);
  const p2 = await p2Belofte;
  await p2.waitForLoadState();
  await p2.fill('#vraag', 'Test');
  await p2.click('#knop-vraag');
  await p2.waitForSelector('#melding:not([hidden])');
  check((await p2.textContent('#melding')).includes('beschermt'), 'nette melding op chrome://-pagina');

  check(fouten.length === 0, 'geen JavaScript-fouten in het paneel', fouten.join(' | '));
} catch (fout) {
  mislukt++;
  console.log('  FOUT onverwacht: ' + (fout?.stack || fout));
} finally {
  await context.close();
}

// --- 4. Andere talen: het paneel volgt de taal van de browser ---
const nlBerichten = JSON.parse(readFileSync(path.join(ext, '_locales', 'nl', 'messages.json'), 'utf8'));
const TALEN = [
  // [browsertaal, verwachte lang op de pagina, knop Vraag, map in _locales]
  ['en-GB', 'en-GB', 'Ask', 'en'],
  ['en-US', 'en-GB', 'Ask', 'en'],
  ['de', 'de', 'Fragen', 'de'],
  ['fr', 'fr', 'Demander', 'fr'],
  ['es', 'es', 'Preguntar', 'es'],
  ['it', 'it', 'Chiedi', 'it'],
  ['pt-BR', 'nl', 'Vraag', 'nl'], // geen Portugees: terug naar Nederlands
];
for (const [browserTaal, lang, knopTekst, map] of TALEN) {
  console.log('Taal ' + browserTaal);
  const ctx = await start(path.join(werk, 'profiel-' + browserTaal), browserTaal);
  try {
    await ctx.route('https://voorbeeld.test/**', (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: ARTIKEL }));
    let sw = ctx.serviceWorkers()[0];
    if (!sw) sw = await ctx.waitForEvent('serviceworker', { timeout: 15000 });
    const artikel = ctx.pages()[0] || (await ctx.newPage());
    await artikel.goto('https://voorbeeld.test/artikel');
    const belofte = ctx.waitForEvent('page');
    await sw.evaluate(async () => {
      const [tab] = await chrome.tabs.query({ url: 'https://voorbeeld.test/*' });
      await chrome.windows.create({ url: chrome.runtime.getURL('zijpaneel.html?tab=' + tab.id), type: 'popup', width: 420, height: 820 });
    });
    const p = await belofte;
    await p.waitForLoadState();
    await p.setViewportSize({ width: 400, height: 780 });
    const taalFouten = [];
    p.on('pageerror', (e) => taalFouten.push(String(e)));
    await wachtOp(p, () => document.getElementById('pagina').textContent.includes('Zeppelins'));
    const berichten = JSON.parse(readFileSync(path.join(ext, '_locales', map, 'messages.json'), 'utf8'));
    const verwacht = (k) => berichten[k].message;
    const naam = await sw.evaluate(() => chrome.runtime.getManifest().name);
    check(naam === 'Glimp', browserTaal + ': naam uit het manifest vertaald', naam);
    check(await p.evaluate(() => document.documentElement.lang) === lang, browserTaal + ': lang="' + lang + '"');
    check((await p.textContent('#knop-vraag')).trim() === knopTekst, browserTaal + ': knop heet "' + knopTekst + '"');
    check((await p.textContent('#welkom-kop')) === verwacht('welkomKop') && (await p.getAttribute('#vraag', 'placeholder')) === verwacht('vraagPlaatshouder'),
      browserTaal + ': welkomsttekst en invoerveld vertaald');
    await p.click('#knop-instellingen');
    await p.check('input[name="dienst"][value="gemini"]');
    const instTekst = await p.textContent('#instellingen');
    check(instTekst.includes(verwacht('instKop')) && instTekst.includes(verwacht('geminiUitleg')) && instTekst.includes(verwacht('kanGratisLaag').split(':')[0]),
      browserTaal + ': instellingen vertaald');
    // Geen sleutelnamen of lege teksten zichtbaar
    const zichtbaar = await p.evaluate(() => document.body.innerText);
    const sleutelsZichtbaar = Object.keys(nlBerichten).filter((k) => /[A-Z0-9]/.test(k) && new RegExp('\\b' + k + '\\b').test(zichtbaar));
    check(sleutelsZichtbaar.length === 0, browserTaal + ': geen onvertaalde sleutels zichtbaar', sleutelsZichtbaar.join(', '));
    if (plaatjes) await p.screenshot({ path: path.join(plaatjes, `taal-${browserTaal}-instellingen.png`), fullPage: true });
    await p.click('#knop-sluit-inst');
    if (plaatjes) await p.screenshot({ path: path.join(plaatjes, `taal-${browserTaal}-start.png`) });
    check(taalFouten.length === 0, browserTaal + ': geen JavaScript-fouten', taalFouten.join(' | '));
  } catch (fout) {
    mislukt++;
    console.log('  FOUT onverwacht (' + browserTaal + '): ' + (fout?.stack || fout));
  } finally {
    await ctx.close();
  }
}
rmSync(werk, { recursive: true, force: true });

console.log(`\n${geslaagd} gelukt, ${mislukt} mislukt`);
process.exit(mislukt ? 1 : 0);
