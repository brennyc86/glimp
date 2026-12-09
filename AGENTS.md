# AGENTS.md: werkafspraken voor AI's die aan Glimp werken

Lees dit eerst. Daarna ONTWERP.md (de keuzes) en README.md (voor gebruikers).

## Wat het is

Glimp: Chrome-extensie (Manifest V3, zijpaneel) en web-app (iPhone, iPad, Android) waarmee een gebruiker zijn **eigen** AI-dienst (Gemini, Claude, OpenAI, Grok) vragen stelt over de pagina die hij bekijkt. Eigenaar: Brendan (brennyc86). Gebouwd door Claude.

## Harde regels

- **Nederlands**: code-namen waar logisch, documentatie en commitberichten. De interface is meertalig (zie Talen); Nederlands is de standaard en de bron.
- **Geen eigen server, geen sleutels van Brendan.** Alles gaat rechtstreeks van de browser naar de dienst van de gebruiker. Voeg geen analytics, tracking of externe scripts toe.
- **Niets op de achtergrond lezen of versturen.** Alleen na een klik, alleen wat aangevinkt is. `achtergrond.js` blijft (bijna) leeg.
- **Minimale permissies**: `activeTab`, `sidePanel`, `storage`, `scripting`; `<all_urls>` alleen als *optionele* toestemming. Nieuwe permissies alleen met reden, en noem dat in ONTWERP.md.
- **Het AI-label per taal** (besluit Brendan, 9 dec 2026): de gangbare afkorting van de taal vooraan, AI tussen haakjes; Engels alleen AI. nl `AI (KI)`, en `AI`, de `KI (AI)`, fr/es/it `IA (AI)` (sleutel `aiBadge`, en zo ook op de uitlegpagina). Een nieuwe taal krijgt hetzelfde patroon.
- **AI-antwoorden altijd markeren** (AI-verordening art. 50): label AI + dienst en `data-ai-gegenereerd="ja"` (`labelAlsAi` in paneel.js), en de eenmalige uitleg `#ai-uitleg` niet weghalen. Verandert er iets aan diensten, modellen of wat er meegaat: werk ook de AI-verklaring op de uitlegpagina bij (zes talen, datum).
- **Antwoorden van een AI nooit als HTML invoegen.** Gebruik `opmaak.js` (bouwt DOM-knopen, alleen http(s)-links). Geen `innerHTML` met tekst van buiten.
- Sleutels alleen in `chrome.storage.local` (extensie) of `localStorage` (web-app), nooit in `sync`, nooit in een URL (Gemini: kop `x-goog-api-key`).
- Web-app: pagina-inhoud alleen via het `#`-fragment (gaat niet naar een server) en alleen in `sessionStorage`; nooit via `?`-parameters.
- Eén bron: gesprek en instellingen staan in `extensie/paneel.js` en gelden voor beide. Geen kopieën van die logica in `app/`.
- Geen bestaande merklogo's nadoen. Het logo is een zelfgetekende zeppelin (`extensie/iconen/zeppelin.svg`).
- Toegankelijk: labels bij elk veld, zichtbare focus, `aria-live` voor nieuwe berichten, werkt met toetsenbord, licht en donker thema.

## Opbouw

```
extensie/            de extensie zelf (dit is wat er in de plugin-zip gaat); ook de gedeelde code voor de web-app
  manifest.json
  achtergrond.js     service worker: alleen "klik op icoon opent zijpaneel" (+ vangnet: los venster)
  zijpaneel.html/.css/.js   zijpaneel: tabblad lezen, schermafbeelding, chrome.storage, toegang (ES-modules, geen build-stap)
  paneel.js          GEDEELD: gesprek, vragen, antwoorden, instellingen (startPaneel(omgeving))
  diensten.js        GEDEELD: de diensten, hun mogelijkheden, API-aanroepen, kiesModel (vervangt verdwenen modellen)
  opmaak.js          GEDEELD: veilige Markdown-weergave
  beeld.js           GEDEELD: beelden verkleinen (JPEG, max 1568 px)
  taal.js            GEDEELD: t('sleutel', ...), vertaal(); chrome.i18n in de extensie, zelf laden in de web-app
  _locales/<taal>/messages.json   teksten per taal (nl, en, de, fr, es, it)
  iconen/            zeppelin.svg + icoon-16/32/48/128.png
app/                 de web-app (GitHub Pages: https://brennyc86.github.io/glimp/app/), importeert ../extensie/*.js
  index.html, app.js, app.css     zelfde opbouw als het zijpaneel + Pagina, Afbeelding, Glimp-knop-uitleg, taalkeuze
  bladwijzer.js      de Glimp-knop (bookmarklet) en het lezen van #glimp= / #adres=
  _locales/<taal>/messages.json   eigen teksten van de app; gaan vóór de extensieteksten (zelfde sleutel = andere woorden)
  manifest.webmanifest, iconen/   installeerbaar (apple-touch-icon, 192, 512, maskable)
test/test-extensie.mjs   extensie in headless Chromium, nagebootste API's
test/test-app.mjs        web-app + Glimp-knop op een gewone pagina, 390 px, iPhone-user-agent, Chromium en WebKit
test/test-pagina.mjs     uitlegpagina in alle talen (390 en 1200 px, vlaggen, apparaatkeuze, download)
test/test-cors.mjs       ECHTE diensten: mag een gewone webpagina ze aanroepen (CORS)? Ongeldige sleutel, geen inhoud
test/webserver.mjs       kleine webserver voor de tests (zoals GitHub Pages)
tools/maak-iconen.mjs    SVG -> PNG-iconen (extensie en web-app)
tools/maak-zip.py        maakt download/glimp-plugin-chrome-edge-brave-<versie>.zip en download/glimp-app-web-<versie>.zip,
                         ruimt oude versies op en zet naam + versie in index.html en README.md
tools/controleer-talen.mjs  controleert extensie/_locales en app/_locales (zonder browser)
index.html, logo.svg     GitHub Pages-uitlegpagina (https://brennyc86.github.io/glimp/), zes talen in één bestand, keuze per apparaat
.nojekyll                nodig: anders serveert GitHub Pages de mappen _locales niet (Jekyll slaat _mappen over)
download/                downloads voor gebruikers; opnieuw maken na elke wijziging in extensie/ of app/
ONTWERP.md, PRIVACY.md
```

Een nieuwe dienst toevoegen: in `diensten.js` een item in `DIENSTEN` (met `soort` `gemini`, `anthropic` of `openai`), regels in `modelKanBeelden`, en een stuk in de test met een nagebootste route.

## Downloadnamen

Vorm: `glimp-<soort>-<browser(s) of platform>-<versie>.<ext>`, in de map `download/`. Soort is `plugin` (browserextensie) of `app`.

| Wat | Naam |
|---|---|
| Chromium-plugin (Chrome, Edge, Brave; nu) | `glimp-plugin-chrome-edge-brave-0.3.0.zip` |
| Firefox (later, ook Android) | `glimp-plugin-firefox-<versie>.zip` (of `.xpi`) |
| Safari (later, Mac/iPhone) | `glimp-plugin-safari-<versie>.zip` |
| Android-app (later) | `glimp-app-android-<versie>.apk` |
| Web-app om zelf te hosten (nu) | `glimp-app-web-0.3.0.zip` |
| iPhone-app (later) | `glimp-app-ios-<versie>` |

Alleen de nieuwste versie per soort staat in `download/` (oudere staan in de git-geschiedenis). Er is geen `glimp.zip` meer (vervallen in 0.1.1).

## Talen

- **Extensie**: `chrome.i18n`. Teksten in `extensie/_locales/<taal>/messages.json`; `default_locale` is `nl`. Talen: `nl`, `en` (Brits Engels: colour, tick, cog; geldt voor alle Engelse browsers, ook en-US), `de` (du), `fr` (vous, met harde spatie voor `: ? !`), `es` (tú), `it` (tu). Chrome kiest de taal van de browser; onbekende taal valt terug op Nederlands.
- In JS: `t('sleutel', vervang1, ...)` uit `taal.js` (`$1`, `$2` in de tekst). In HTML: `data-t="sleutel"`, `data-t-title`, `data-t-aria-label`, `data-t-placeholder`, `data-t-alt`; kinderen met `data-deel` komen op de plek van `$1`, `$2` (zo blijven `<em>` en knoppen echte elementen, geen innerHTML).
- Nieuwe tekst: sleutel in **alle** zes messages.json zetten, dan `node tools/controleer-talen.mjs`.
- **Web-app**: `taal.js` laadt `extensie/_locales/nl` als ondergrond, daarover de gekozen taal, en daarover `app/_locales/<taal>` (`<meta name="glimp-teksten">`). Teksten alleen voor de app: sleutel met `app` ervoor in `app/_locales`. Zegt de app iets anders dan de extensie, zet dan dezelfde sleutel in `app/_locales` (niet meer `$1`-plekken dan het origineel). Taal: `?taal=xx`, anders `localStorage` `glimp-taal` (gedeeld met de uitlegpagina), anders de browsertaal; te kiezen in de instellingen.
- **Uitlegpagina**: elk taalblok staat volledig in `index.html` (`<div class="taalblok" data-taal="xx" lang="..">`), wisselen met vlaggen (eigen inline SVG, geen emoji: Windows toont emoji-vlaggen als letters). Keuze in `localStorage` (`glimp-taal`); eerste bezoek volgt de browsertaal; `?taal=de` in het adres kan ook. Engels = Union Jack. Pas je één taal aan, doe dan alle zes (de test controleert dat de opbouw gelijk is).

## Testen

Op de server van Brendan (paden kunnen elders anders zijn):

```bash
export LD_LIBRARY_PATH=/mnt/claude-data/chromelibs/root/usr/lib/x86_64-linux-gnu
node test/test-extensie.mjs                       # alle stappen, eindigt met "N gelukt, 0 mislukt"
SCHERMAFBEELDINGEN=/tmp/glimp-shots node test/test-extensie.mjs   # bewaart ook plaatjes van het paneel
node test/test-app.mjs                            # web-app + Glimp-knop, Chromium en WebKit (MOTOREN=chromium om alleen Chromium)
node tools/controleer-talen.mjs                   # vertalingen compleet?
node test/test-pagina.mjs                         # uitlegpagina in alle talen (BASIS=https://brennyc86.github.io/glimp/ test live)
node test/test-cors.mjs                           # ECHT netwerk: staan de diensten browserverzoeken toe? (niet bij elke wijziging nodig)
```

WebKit (de motor van Safari) draait hier via Playwright uit `/mnt/claude-data/pw-browsers/webkit-2104` (`PLAYWRIGHT_BROWSERS_PATH`). Op 6 december 2026 zijn de ontbrekende bibliotheken als .deb in `/mnt/claude-data/chromelibs/root` uitgepakt (o.a. gtk3, gstreamer, mesa/libgallium, glib-networking), met `egl/50_mesa.json` en `gio-tls/` (alleen de TLS-module) erbij; in `webkit-2104/minibrowser-wpe/MiniBrowser` is `LD_LIBRARY_PATH` aangevuld in plaats van overschreven. De tests zetten de nodige variabelen zelf. WebKit op Linux is niet hetzelfde als Safari op een iPhone (geen echte bladwijzerbalk, andere pop-up- en opslagregels).

- Gebruikt `playwright-core` uit `/mnt/claude-data/home-data/node-test/node_modules` (of `PLAYWRIGHT_CORE=...`) en de **volledige** Chromium `~/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome` (of `CHROMIUM=...`); de headless shell laadt geen extensies.
- Headless kan het echte zijpaneel niet openen. De test opent `zijpaneel.html?tab=<id>` als los venster; de parameter `tab` laat het paneel naar dat ene tabblad kijken (ook handig om te debuggen).
- De test maakt een kopie van de extensie met `host_permissions: ["<all_urls>"]`, omdat headless geen klik op het werkbalkicoon (activeTab) kent.
- AI-diensten worden **nagebootst** met `context.route`; er gaan geen echte verzoeken of sleutels naar buiten. Gebruik nooit echte sleutels in tests of commits.
- `page.waitForFunction` werkt niet op extensiepagina's (CSP verbiedt eval); gebruik `wachtOp()` uit de test.
- Wat de tests niet dekken: het echte zijpaneel en activeTab via een klik, echte antwoorden met geldige sleutels, Safari op een echte iPhone (bladwijzer maken, beginscherm, ITP). Dat moet met de hand.
- `test-app.mjs` klikt op een `<a href="javascript:...">` met de bladwijzercode in een nagemaakte pagina; dat lijkt op een bladwijzer, maar is het niet (pagina-CSP geldt anders).

## Na een wijziging

```bash
node tools/maak-iconen.mjs     # alleen als zeppelin.svg veranderd is
python3 tools/maak-zip.py      # altijd als er iets in extensie/ of app/ veranderd is (eerst version in manifest.json ophogen)
```

Verhoog `version` in `manifest.json` bij een nieuwe versie voor gebruikers.

## Git

- Repo: https://github.com/brennyc86/glimp (main, GitHub Pages vanaf de root).
- Commitberichten in het Nederlands, kort en concreet. Claude sluit af met `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Andere AI's: alleen kleine dingen na overleg met Brendan; zet je eigen naam in de commit.
