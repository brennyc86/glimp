# AGENTS.md: werkafspraken voor AI's die aan Glimp werken

Lees dit eerst. Daarna ONTWERP.md (de keuzes) en README.md (voor gebruikers).

## Wat het is

Glimp: Chrome-extensie (Manifest V3, zijpaneel) waarmee een gebruiker zijn **eigen** AI-dienst (Gemini, Claude, OpenAI, Grok) vragen stelt over de pagina die hij bekijkt. Eigenaar: Brendan (brennyc86). Gebouwd door Claude.

## Harde regels

- **Nederlands**: code-namen waar logisch, documentatie en commitberichten. De interface is meertalig (zie Talen); Nederlands is de standaard en de bron.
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
  taal.js            t('sleutel', ...), vertaal() voor data-t-attributen in de HTML
  _locales/<taal>/messages.json   teksten per taal (nl, en, de, fr, es, it)
  iconen/            zeppelin.svg + icoon-16/32/48/128.png
test/test-extensie.mjs   automatische test (headless Chromium, nagebootste API's)
tools/maak-iconen.mjs    SVG -> PNG-iconen
tools/maak-zip.py        maakt download/glimp-plugin-chrome-edge-brave-<versie>.zip (bestanden in de root, ook geschikt
                         voor de Web Store), ruimt de vorige versie op en zet naam + versie in index.html en README.md
tools/controleer-talen.mjs  controleert of elke taal in _locales alle sleutels heeft (zonder browser)
test/test-pagina.mjs     test de uitlegpagina in alle talen (390 en 1200 px, vlaggen, download)
index.html, logo.svg     GitHub Pages-uitlegpagina (https://brennyc86.github.io/glimp/), zes talen in één bestand
download/                downloads voor gebruikers; opnieuw maken na elke wijziging in extensie/
ONTWERP.md, PRIVACY.md
```

Een nieuwe dienst toevoegen: in `diensten.js` een item in `DIENSTEN` (met `soort` `gemini`, `anthropic` of `openai`), regels in `modelKanBeelden`, en een stuk in de test met een nagebootste route.

## Downloadnamen

Vorm: `glimp-<soort>-<browser(s) of platform>-<versie>.<ext>`, in de map `download/`. Soort is `plugin` (browserextensie) of `app`.

| Wat | Naam |
|---|---|
| Chromium-plugin (Chrome, Edge, Brave; nu) | `glimp-plugin-chrome-edge-brave-0.1.1.zip` |
| Firefox (later, ook Android) | `glimp-plugin-firefox-<versie>.zip` (of `.xpi`) |
| Safari (later, Mac/iPhone) | `glimp-plugin-safari-<versie>.zip` |
| Android-app (later) | `glimp-app-android-<versie>.apk` |
| iPhone-app / web-app (later) | `glimp-app-ios-<versie>` / `glimp-app-web-<versie>` |

Alleen de nieuwste versie per soort staat in `download/` (oudere staan in de git-geschiedenis). Er is geen `glimp.zip` meer (vervallen in 0.1.1).

## Talen

- **Extensie**: `chrome.i18n`. Teksten in `extensie/_locales/<taal>/messages.json`; `default_locale` is `nl`. Talen: `nl`, `en` (Brits Engels: colour, tick, cog; geldt voor alle Engelse browsers, ook en-US), `de` (du), `fr` (vous, met harde spatie voor `: ? !`), `es` (tú), `it` (tu). Chrome kiest de taal van de browser; onbekende taal valt terug op Nederlands.
- In JS: `t('sleutel', vervang1, ...)` uit `taal.js` (`$1`, `$2` in de tekst). In HTML: `data-t="sleutel"`, `data-t-title`, `data-t-aria-label`, `data-t-placeholder`, `data-t-alt`; kinderen met `data-deel` komen op de plek van `$1`, `$2` (zo blijven `<em>` en knoppen echte elementen, geen innerHTML).
- Nieuwe tekst: sleutel in **alle** zes messages.json zetten, dan `node tools/controleer-talen.mjs`.
- **Uitlegpagina**: elk taalblok staat volledig in `index.html` (`<div class="taalblok" data-taal="xx" lang="..">`), wisselen met vlaggen (eigen inline SVG, geen emoji: Windows toont emoji-vlaggen als letters). Keuze in `localStorage` (`glimp-taal`); eerste bezoek volgt de browsertaal; `?taal=de` in het adres kan ook. Engels = Union Jack. Pas je één taal aan, doe dan alle zes (de test controleert dat de opbouw gelijk is).

## Testen

Op de server van Brendan (paden kunnen elders anders zijn):

```bash
export LD_LIBRARY_PATH=/mnt/claude-data/chromelibs/root/usr/lib/x86_64-linux-gnu
node test/test-extensie.mjs                       # alle stappen, eindigt met "N gelukt, 0 mislukt"
SCHERMAFBEELDINGEN=/tmp/glimp-shots node test/test-extensie.mjs   # bewaart ook plaatjes van het paneel
node tools/controleer-talen.mjs                   # vertalingen compleet?
node test/test-pagina.mjs                         # uitlegpagina in alle talen (BASIS=https://brennyc86.github.io/glimp/ test live)
```

De extensietest draait de hoofdronde met browsertaal `nl` en opent daarna het paneel in en-GB, en-US, de, fr, es, it en pt-BR (terugval naar nl).

- Gebruikt `playwright-core` uit `/mnt/claude-data/home-data/node-test/node_modules` (of `PLAYWRIGHT_CORE=...`) en de **volledige** Chromium `~/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome` (of `CHROMIUM=...`); de headless shell laadt geen extensies.
- Headless kan het echte zijpaneel niet openen. De test opent `zijpaneel.html?tab=<id>` als los venster; de parameter `tab` laat het paneel naar dat ene tabblad kijken (ook handig om te debuggen).
- De test maakt een kopie van de extensie met `host_permissions: ["<all_urls>"]`, omdat headless geen klik op het werkbalkicoon (activeTab) kent.
- AI-diensten worden **nagebootst** met `context.route`; er gaan geen echte verzoeken of sleutels naar buiten. Gebruik nooit echte sleutels in tests of commits.
- `page.waitForFunction` werkt niet op extensiepagina's (CSP verbiedt eval); gebruik `wachtOp()` uit de test.
- Wat de test niet dekt: het echte zijpaneel en activeTab via een klik, CORS-gedrag van de echte API's, echte antwoorden. Dat moet met de hand in een gewone Chrome.

## Na een wijziging

```bash
node tools/maak-iconen.mjs     # alleen als zeppelin.svg veranderd is
python3 tools/maak-zip.py      # altijd als er iets in extensie/ veranderd is (eerst version in manifest.json ophogen)
```

Verhoog `version` in `manifest.json` bij een nieuwe versie voor gebruikers.

## Git

- Repo: https://github.com/brennyc86/glimp (main, GitHub Pages vanaf de root).
- Commitberichten in het Nederlands, kort en concreet. Claude sluit af met `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Andere AI's: alleen kleine dingen na overleg met Brendan; zet je eigen naam in de commit.
