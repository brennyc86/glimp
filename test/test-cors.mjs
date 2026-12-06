// Glimp, controle of de AI-diensten verzoeken uit een GEWONE webpagina toestaan (CORS), zoals de web-app ze doet.
// Let op: deze test praat met de ECHTE diensten, met een ONGELDIGE sleutel ("glimp-cors-test"). Er gaat geen
// pagina-inhoud en geen echte sleutel mee. Verwacht: een nette foutmelding (400/401) met CORS-koppen.
// Een CORS-fout ("Failed to fetch") betekent: de browser laat de web-app niet met die dienst praten.
//
// Gebruik:  node test/test-cors.mjs        (MOTOREN=chromium,webkit; zie test-app.mjs voor WebKit-paden)
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';

process.env.PLAYWRIGHT_BROWSERS_PATH ||= '/mnt/claude-data/pw-browsers';
process.env.PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS ||= '1';
const R = '/mnt/claude-data/chromelibs/root';
if (existsSync(R)) {
  process.env.__EGL_VENDOR_LIBRARY_DIRS ||= R + '/egl';
  process.env.LIBGL_DRIVERS_PATH ||= R + '/usr/lib/x86_64-linux-gnu/dri';
  process.env.GIO_EXTRA_MODULES ||= R + '/gio-tls'; // alleen de TLS-module (https in WebKit)
}
const require = createRequire(import.meta.url);
const pw = require(process.env.PLAYWRIGHT_CORE || '/mnt/claude-data/home-data/node-test/node_modules/playwright-core');
const MOTOREN = (process.env.MOTOREN || 'chromium,webkit').split(',');
const SLEUTEL = 'glimp-cors-test';
const BERICHT = JSON.stringify({ hallo: 'test' });

// Precies dezelfde koppen als diensten.js stuurt.
const PROEVEN = [
  ['Gemini (modellen)', 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=5', { headers: { 'x-goog-api-key': SLEUTEL } }],
  ['Gemini (vraag)', 'https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent', { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': SLEUTEL }, body: BERICHT }],
  ['Claude (vraag)', 'https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': SLEUTEL, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' }, body: BERICHT }],
  ['OpenAI (vraag)', 'https://api.openai.com/v1/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + SLEUTEL }, body: BERICHT }],
  ['Grok (vraag)', 'https://api.x.ai/v1/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + SLEUTEL }, body: BERICHT }],
];

let geslaagd = 0;
let mislukt = 0;
for (const motor of MOTOREN) {
  let browser;
  try {
    browser = motor === 'webkit'
      ? await pw.webkit.launch()
      : await pw.chromium.launch({ executablePath: process.env.CHROMIUM || `${process.env.HOME}/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome` });
  } catch (fout) {
    console.log(`[${motor}] overgeslagen: ${String(fout.message).split('\n')[0]}`);
    continue;
  }
  const page = await browser.newPage();
  // Een gewone https-pagina (nagemaakt) als herkomst; alleen dit adres wordt onderschept, de diensten zijn echt.
  await page.route('https://glimp-cors-test.example/', (r) => r.fulfill({ contentType: 'text/html', body: '<title>cors</title>' }));
  await page.goto('https://glimp-cors-test.example/');
  for (const [naam, url, opties] of PROEVEN) {
    const uit = await page.evaluate(async ([u, o]) => {
      try {
        const a = await fetch(u, o);
        const tekst = await a.text();
        return { status: a.status, tekst: tekst.slice(0, 120).replace(/\s+/g, ' ') };
      } catch (e) {
        return { fout: String(e) };
      }
    }, [url, opties]);
    const ok = !uit.fout && uit.status >= 400 && uit.status < 500;
    if (ok) geslaagd++; else mislukt++;
    console.log(`  ${ok ? 'ok  ' : 'FOUT'} [${motor}] ${naam}: ${uit.fout ? 'CORS/netwerkfout: ' + uit.fout : uit.status + ' ' + uit.tekst}`);
  }
  await browser.close();
}
console.log(`\n${geslaagd} gelukt, ${mislukt} mislukt (gelukt = de browser mag de dienst aanroepen; de sleutel is expres ongeldig)`);
process.exit(mislukt ? 1 : 0);
