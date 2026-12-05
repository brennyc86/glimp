// Zet extensie/iconen/zeppelin.svg om naar PNG-iconen (16, 32, 48, 128) met een headless Chromium.
// Gebruik: node tools/maak-iconen.mjs
// Omgeving: PLAYWRIGHT_CORE (pad naar playwright-core), CHROMIUM (pad naar chrome), zie AGENTS.md.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const pw = require(process.env.PLAYWRIGHT_CORE || '/mnt/claude-data/home-data/node-test/node_modules/playwright-core');
const hier = path.dirname(fileURLToPath(import.meta.url));
const iconen = path.join(hier, '..', 'extensie', 'iconen');
const svg = readFileSync(path.join(iconen, 'zeppelin.svg'), 'utf8');

const browser = await pw.chromium.launch({
  executablePath: process.env.CHROMIUM || `${process.env.HOME}/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome`,
  headless: true,
});
const page = await browser.newPage({ viewport: { width: 300, height: 300 } });
for (const maat of [16, 32, 48, 128]) {
  await page.setContent(`<html><body style="margin:0;background:transparent">${svg.replace('<svg ', `<svg style="display:block" width="${maat}" height="${maat}" `)}</body></html>`);
  await page.screenshot({ path: path.join(iconen, `icoon-${maat}.png`), omitBackground: true, clip: { x: 0, y: 0, width: maat, height: maat } });
  console.log('gemaakt: icoon-' + maat + '.png');
}
await browser.close();
