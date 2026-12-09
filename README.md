<p align="center"><img src="logo.svg" width="96" alt="Glimp-logo: een zeppelin die van bovenaf meekijkt"></p>

# Glimp

Vraag je eigen AI naar wat er op je scherm staat.

Glimp is een browserextensie met een zijpaneel (computer) en een web-app (iPhone, iPad, Android en elke andere browser). Je stelt een vraag, en Glimp stuurt (als jij dat wilt) het adres, de geselecteerde tekst, de tekst van de pagina of een schermafbeelding mee. Zo weet de AI waar je naar kijkt.

- **Jij kiest de AI.** Google Gemini (ook gratis), Claude, OpenAI of Grok met je eigen sleutel. Of zonder sleutel: dan opent Glimp je eigen chat (ChatGPT, Claude, Gemini, Grok) met je vraag erin.
- **Jouw sleutel, jouw tokens.** Glimp heeft geen eigen AI en geen server. Alles gaat rechtstreeks van jouw browser naar de dienst die jij kiest.
- **Alleen na een klik.** Glimp leest niets op de achtergrond, en stuurt alleen wat jij aanvinkt.

Status: **experiment** (versie 0.3.0). Glimp is met AI gemaakt; elk AI-antwoord heeft het label AI (KI). Zie de [AI-verklaring](https://brennyc86.github.io/glimp/#ai-verklaring).

| Apparaat | Wat | Hoe de pagina meegaat |
|---|---|---|
| Computer (Windows, Mac, Linux, ChromeOS) | plugin voor Chrome, Edge en Brave | Glimp leest het tabblad zelf, ook een schermafbeelding |
| iPhone en iPad | web-app https://brennyc86.github.io/glimp/app/ | de **Glimp-knop**: een bladwijzer in Safari die de pagina doorgeeft; of zelf plakken |
| Android | dezelfde web-app (installeren via het menu van Chrome) | link of tekst plakken; de Glimp-knop werkt in Chrome meestal ook |

Chrome, Edge en Firefox op iPhone en iPad kennen geen plugins, en een Safari-plugin kan alleen via de App Store (Mac, Xcode en een betaald Apple-ontwikkelaarsaccount). Daarom de web-app.

Talen: Glimp volgt de taal van je browser: Nederlands, Engels (Brits), Duits, Frans, Spaans of Italiaans; anders Nederlands. De uitlegpagina heeft dezelfde talen (vlaggetjes bovenaan).

Uitlegpagina met download: https://brennyc86.github.io/glimp/

## Installeren (uitgepakte extensie)

Glimp staat nog niet in de Chrome Web Store. Zo installeer je hem zelf:

1. Download [glimp-plugin-chrome-edge-brave-0.3.1.zip](https://brennyc86.github.io/glimp/download/glimp-plugin-chrome-edge-brave-0.3.1.zip) en pak hem uit. Je krijgt een map met o.a. `manifest.json`. Zet die map ergens neer waar hij kan blijven staan.
2. Open in Chrome `chrome://extensions` (Edge: `edge://extensions`, Brave: `brave://extensions`).
3. Zet rechtsboven **Ontwikkelaarsmodus** aan.
4. Klik **Uitgepakte extensie laden** en kies de uitgepakte map.
5. Klik op het puzzelstukje in de werkbalk en zet Glimp vast (punaise). Klik op de zeppelin: het zijpaneel gaat open. Sneltoets: **Alt+Shift+G**.

Bijwerken: nieuwe zip uitpakken over de oude map heen en op `chrome://extensions` bij Glimp op het ronde pijltje klikken.

## iPhone en iPad: web-app en Glimp-knop

1. Open https://brennyc86.github.io/glimp/app/ in Safari. Een icoon erbij: deelsymbool, **Zet op beginscherm**.
2. Tik op het tandwiel en koppel je AI (of kies **Geen sleutel: open mijn eigen chat**).
3. Glimp-knop installeren: open https://brennyc86.github.io/glimp/app/?hulp, tik op **Kopieer de Glimp-knop**, maak in Safari een bladwijzer van een willekeurige pagina (deelsymbool, **Voeg bladwijzer toe**, naam Glimp), open je bladwijzers, **Wijzig**, tik op Glimp, vervang het adres door de gekopieerde code en tik op **Gereed**.
4. Op een pagina: bladwijzers, **Glimp**. Glimp opent met die pagina erin.

Goed om te weten:
- De Glimp-knop leest titel, adres, selectie en de zichtbare tekst (tot 20.000 tekens) en geeft die door achter de `#` in het adres van de web-app. Dat deel van een adres stuurt een browser nooit naar een server.
- Op de iPhone kan Glimp zelf geen schermafbeelding maken. Maak er zelf een en kies hem bij **Afbeelding**.
- Sommige sites blokkeren bladwijzerknoppen. Kopieer dan de link of tekst en plak die bij **Pagina**.
- Safari en een beginscherm-icoon bewaren hun gegevens apart. De Glimp-knop opent Glimp in Safari: plak je sleutel daar. Safari kan gegevens wissen van een site die je een week niet gebruikt; plak de sleutel dan opnieuw.
- Alle vier diensten (Gemini, Claude, OpenAI, Grok) staan verzoeken uit een gewone webpagina toe (CORS), gecontroleerd op 6 december 2026 met `test/test-cors.mjs`.

Zelf hosten: [glimp-app-web-0.3.1.zip](https://brennyc86.github.io/glimp/download/glimp-app-web-0.3.1.zip) op een eigen webserver (https) zetten en `/app/` openen.

## Een gratis Gemini-sleutel koppelen

1. Ga naar https://aistudio.google.com/apikey en log in met je Google-account.
2. Klik **Create API key** (Sleutel maken). Kopieer de sleutel (begint meestal met `AIza`).
3. Open Glimp, klik op het tandwiel, kies **Google Gemini** en plak de sleutel.
4. Klik **Modellen ophalen** om te testen of de sleutel werkt, en daarna **Opslaan**.

Gratis betekent: een beperkt aantal vragen per minuut en per dag, en Google mag wat je via de gratis laag stuurt gebruiken om zijn diensten te verbeteren. Stuur dus geen gevoelige pagina's mee als je dat niet wilt.

**Andere diensten:** Claude (console.anthropic.com), OpenAI (platform.openai.com) en Grok (console.x.ai) werken op dezelfde manier, maar daar betaal je per gebruik. Stel er een bestedingslimiet in.

**Ik heb ChatGPT Plus / Claude Pro / Google AI Pro.** Een abonnement geeft geen API-sleutel. Kies dan **Geen sleutel: open mijn eigen chat**: Glimp opent jouw chat met de vraag en de pagina erin.

## Wat kan het per koppeling

| | Eigen chat (geen sleutel) | Gemini gratis | Betaalde sleutel |
|---|---|---|---|
| Vraag met adres, selectie en paginatekst | ja (tot ~12.000 tekens) | ja (tot 30.000) | ja (tot 150.000) |
| Antwoord in Glimp (zijpaneel of web-app), doorvragen | nee, in je chat-tabblad | ja | ja |
| Schermafbeelding (plugin) of gekozen afbeelding (web-app) | nee | ja | ja (als het model beelden ziet) |

Meer achtergrond: [ONTWERP.md](ONTWERP.md). Privacy: [PRIVACY.md](PRIVACY.md).

## Werkt het niet?

- **Klik op de zeppelin doet niets**: haal versie 0.2.0 of nieuwer op (die zet het zijpaneel bij elke start goed, en opent anders een los venster) en klik op `chrome://extensions` bij Glimp op het ronde pijltje.
- **"Model niet gevonden"**: Google heeft oudere Gemini-modellen uitgezet. Glimp 0.2.0 kiest dan zelf een model dat er wel is (standaard nu `gemini-flash-latest`), of klik in de instellingen op **Modellen ophalen**.
- **"Mag dit tabblad niet lezen"**: klik op de zeppelin terwijl die pagina openstaat, of geef één keer blijvend toegang.
- **Op een telefoon**: de plugin werkt daar niet; gebruik de web-app (zie hierboven).

## Toegang tot een pagina

Glimp vraagt bij installatie geen toegang tot al je websites. Een pagina lezen mag pas als je op het Glimp-icoon klikt (of Alt+Shift+G drukt) terwijl die pagina openstaat. Ga je naar een andere pagina, dan vraagt Glimp je dat opnieuw te doen, of je geeft hem één keer **blijvend toegang** (hij leest dan nog steeds alleen als jij op Vraag klikt). Pagina's als `chrome://` en de Web Store kan geen enkele extensie lezen.

## Voor ontwikkelaars

Zie [AGENTS.md](AGENTS.md): opbouw, testen (headless Chromium met nagebootste AI-diensten) en hoe je de zip en iconen opnieuw maakt.
