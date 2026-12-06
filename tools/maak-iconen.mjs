// Zet extensie/iconen/zeppelin.svg om naar PNG-iconen met een headless Chromium:
//   extensie/iconen/icoon-16/32/48/128.png        (extensie, doorzichtige hoeken)
//   app/iconen/apple-touch-icon.png (180)          (iPhone/iPad beginscherm: vierkant, gevuld; iOS rondt zelf af)
//   app/iconen/icoon-192.png, icoon-512.png        (web-app, rond logo op doorzichtig)
//   app/iconen/icoon-maskable-512.png              (Android: vierkant gevuld met marge, voor ronde/druppelvormige iconen)
// Gebruik: node tools/maak-iconen.mjs
// Omgeving: PLAYWRIGHT_CORE (pad naar playwright-core), CHROMIUM (pad naar chrome), zie AGENTS.md.
import { readFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const pw = require(process.env.PLAYWRIGHT_CORE || '/mnt/claude-data/home-data/node-test/node_modules/playwright-core');
const hier = path.dirname(fileURLToPath(import.meta.url));
const iconen = path.join(hier, '..', 'extensie', 'iconen');
const appIconen = path.join(hier, '..', 'app', 'iconen');
mkdirSync(appIconen, { recursive: true });
const svg = readFileSync(path.join(iconen, 'zeppelin.svg'), 'utf8');
const ACHTER = '#dcedf8'; // zelfde lichtblauw als de cirkel in het logo

const browser = await pw.chromium.launch({
  executablePath: process.env.CHROMIUM || `${process.env.HOME}/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome`,
  headless: true,
});
const page = await browser.newPage({ viewport: { width: 600, height: 600 } });

async function maak(doel, maat, { achter = 'transparent', logo = maat } = {}) {
  await page.setContent(`<html><body style="margin:0;background:transparent">
    <div style="width:${maat}px;height:${maat}px;background:${achter};display:grid;place-items:center">
      ${svg.replace('<svg ', `<svg style="display:block" width="${logo}" height="${logo}" `)}
    </div></body></html>`);
  await page.screenshot({ path: doel, omitBackground: achter === 'transparent', clip: { x: 0, y: 0, width: maat, height: maat } });
  console.log('gemaakt: ' + path.relative(path.join(hier, '..'), doel));
}

for (const maat of [16, 32, 48, 128]) await maak(path.join(iconen, `icoon-${maat}.png`), maat);
// Vierkant gevuld met hetzelfde lichtblauw als de cirkel: de rand van de cirkel valt weg in de achtergrond.
await maak(path.join(appIconen, 'apple-touch-icon.png'), 180, { achter: ACHTER });
await maak(path.join(appIconen, 'icoon-192.png'), 192);
await maak(path.join(appIconen, 'icoon-512.png'), 512);
// Maskable: het belangrijke deel binnen de middelste 80%.
await maak(path.join(appIconen, 'icoon-maskable-512.png'), 512, { achter: ACHTER, logo: 410 });
await browser.close();
