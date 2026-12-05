# AGENTS.md: werkafspraken voor AI's die aan Glimp werken

Lees dit eerst. Daarna ONTWERP.md (de keuzes) en README.md (voor gebruikers).

## Wat het is

Glimp: Chrome-extensie (Manifest V3, zijpaneel) waarmee een gebruiker zijn **eigen** AI-dienst (Gemini, Claude, OpenAI, Grok) vragen stelt over de pagina die hij bekijkt. Eigenaar: Brendan (brennyc86). Gebouwd door Claude.

## Harde regels

- **Nederlands**: alle tekst in de interface, code-namen waar logisch, documentatie en commitberichten.
- **Geen eigen server, geen sleutels van Brendan.** Alles gaat rechtstreeks van de browser naar de dienst van de gebruiker. Voeg geen analytics, tracking of externe scripts toe.
- **Niets op de achtergrond lezen of versturen.** Alleen na een klik, alleen wat aangevinkt is. `achtergrond.js` blijft (bijna) leeg.
- **Minimale permissies**: `activeTab`, `sidePanel`, `storage`, `scripting`; `<all_urls>` alleen als *optionele* toestemming. Nieuwe permissies alleen met reden, en noem dat in ONTWERP.md.
- **Antwoorden van een AI nooit als HTML invoegen.** Gebruik `opmaak.js` (bouwt DOM-knopen, alleen http(s)-links). Geen `innerHTML` met tekst van buiten.
- Sleutels alleen in `chrome.storage.local`, nooit in `sync`, nooit in een URL (Gemini: kop `x-goog-api-key`).
- Geen bestaande merklogo's nadoen. Het logo is een zelfgetekende zeppelin (`extensie/iconen/zeppelin.svg`).
- Toegankelijk: labels bij elk veld, zichtbare focus, `aria-live` voor nieuwe berichten, werkt met toetsenbord, licht en donker thema.

## Opbouw

```
extensie/            de extensie zelf (dit is wat er in de zip gaat)
  manifest.json
  achtergrond.js     service worker: alleen "klik op icoon opent zijpaneel"
  zijpaneel.html/.css/.js   interface en logica (ES-modules, geen build-stap)
  diensten.js        de diensten, hun mogelijkheden en de API-aanroepen
  opmaak.js          veilige Markdown-weergave
  iconen/            zeppelin.svg + icoon-16/32/48/128.png
test/test-extensie.mjs   automatische test (headless Chromium, nagebootste API's)
tools/maak-iconen.mjs    SVG -> PNG-iconen
tools/maak-zip.py        maakt glimp.zip (bestanden in de root, ook geschikt voor de Web Store)
index.html, logo.svg     GitHub Pages-uitlegpagina (https://brennyc86.github.io/glimp/)
glimp.zip                download voor gebruikers; opnieuw maken na elke wijziging in extensie/
ONTWERP.md, PRIVACY.md
```

Een nieuwe dienst toevoegen: in `diensten.js` een item in `DIENSTEN` (met `soort` `gemini`, `anthropic` of `openai`), regels in `modelKanBeelden`, en een stuk in de test met een nagebootste route.

## Testen

Op de server van Brendan (paden kunnen elders anders zijn):

```bash
export LD_LIBRARY_PATH=/mnt/claude-data/chromelibs/root/usr/lib/x86_64-linux-gnu
node test/test-extensie.mjs                       # alle stappen, eindigt met "N gelukt, 0 mislukt"
SCHERMAFBEELDINGEN=/tmp/glimp-shots node test/test-extensie.mjs   # bewaart ook plaatjes van het paneel
```

- Gebruikt `playwright-core` uit `/mnt/claude-data/home-data/node-test/node_modules` (of `PLAYWRIGHT_CORE=...`) en de **volledige** Chromium `~/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome` (of `CHROMIUM=...`); de headless shell laadt geen extensies.
- Headless kan het echte zijpaneel niet openen. De test opent `zijpaneel.html?tab=<id>` als los venster; de parameter `tab` laat het paneel naar dat ene tabblad kijken (ook handig om te debuggen).
- De test maakt een kopie van de extensie met `host_permissions: ["<all_urls>"]`, omdat headless geen klik op het werkbalkicoon (activeTab) kent.
- AI-diensten worden **nagebootst** met `context.route`; er gaan geen echte verzoeken of sleutels naar buiten. Gebruik nooit echte sleutels in tests of commits.
- `page.waitForFunction` werkt niet op extensiepagina's (CSP verbiedt eval); gebruik `wachtOp()` uit de test.
- Wat de test niet dekt: het echte zijpaneel en activeTab via een klik, CORS-gedrag van de echte API's, echte antwoorden. Dat moet met de hand in een gewone Chrome.

## Na een wijziging

```bash
node tools/maak-iconen.mjs     # alleen als zeppelin.svg veranderd is
python3 tools/maak-zip.py      # altijd als er iets in extensie/ veranderd is
```

Verhoog `version` in `manifest.json` bij een nieuwe versie voor gebruikers.

## Git

- Repo: https://github.com/brennyc86/glimp (main, GitHub Pages vanaf de root).
- Commitberichten in het Nederlands, kort en concreet. Claude sluit af met `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Andere AI's: alleen kleine dingen na overleg met Brendan; zet je eigen naam in de commit.
