# Ontwerp: hoe koppel je je eigen AI, en wat gaat er mee

Stand: 6 december 2026, versie 0.2.0 (0.1.1: meertalig, nieuwe downloadnaam; 0.2.0: web-app voor iPhone/iPad/Android met de Glimp-knop, gedeelde code, zelf een ander model kiezen als een model niet meer bestaat).

## Uitgangspunt

Besluit van Brendan (5 december 2026):

> Ik wil dat deze tool gebruik maakt van algemene AI diensten als Gemini. Ik wil dat gebruikers die de app of plugin installeren zelf een AI dienst kiezen en de sleutel uitwisselen om op die manier niet met mijn tokens te werken, maar dat de tokens van de gebruiker worden gebruikt. Heeft deze een gratis Gemini dan zal de functionaliteit beperkt zijn. Heeft diegene een zeer uitgebreid abonnement ergens wat we kunnen koppelen zal de functionaliteit voor die gebruiker zeer uitgebreid zijn.

Daaruit volgt:

- Glimp heeft **geen eigen AI, geen eigen server en geen eigen sleutels**. Elke gebruiker koppelt zelf een dienst.
- Alles gaat **rechtstreeks van de browser van de gebruiker naar de dienst** die hij kiest. Er komt niets langs Brendan.
- Wat Glimp kan, hangt af van wat de koppeling kan. Glimp kijkt per dienst en model wat er mogelijk is en zet de rest uit (met uitleg waarom).

## Twee manieren van koppelen

### 1. Eigen sleutel (API): antwoord direct in het zijpaneel

De gebruiker plakt een API-sleutel. Glimp stuurt de vraag met de pagina naar de dienst en toont het antwoord in het zijpaneel. Doorvragen kan; het gesprek gaat dan mee.

Ondersteund in 0.1:

| Dienst | Sleutel halen | Kosten | Schermafbeelding | Paginatekst die Glimp meestuurt | Bijzonderheden |
|---|---|---|---|---|---|
| **Google Gemini, gratis laag** | aistudio.google.com/apikey (Google-account, geen betaalgegevens) | gratis | ja (Gemini 2.5 Flash e.d. kunnen beelden zien) | tot 30.000 tekens | Beperkt aantal vragen per minuut en per dag (verschilt per model en verandert geregeld). Google mag invoer uit de gratis laag gebruiken om zijn producten te verbeteren. |
| **Google Gemini, betaald** | zelfde sleutel, met facturering aan in Google Cloud | per gebruik | ja | tot 150.000 tekens | Hogere limieten; invoer niet voor training gebruikt (volgens Googles voorwaarden voor betaalde diensten). |
| **Anthropic Claude** | console.anthropic.com | per gebruik (vooraf tegoed) | ja | tot 150.000 tekens | Vanuit de browser alleen met de kop `anthropic-dangerous-direct-browser-access: true`. Dat is precies wat Glimp wil: de sleutel is van de gebruiker zelf en blijft op zijn apparaat. |
| **OpenAI** | platform.openai.com/api-keys | per gebruik (vooraf tegoed) | ja bij GPT-4o, GPT-4.1, GPT-5, o-modellen | tot 150.000 tekens | OpenAI-formaat (`/v1/chat/completions`). |
| **xAI Grok** | console.x.ai | per gebruik | ja bij Grok 4 en vision-modellen; nee bij Grok 3 (mini) | tot 150.000 tekens | OpenAI-compatibel (`https://api.x.ai/v1`). |

Welke modellen er zijn, verandert vaak. Daarom:

- Glimp heeft per dienst een redelijk standaardmodel (Gemini `gemini-flash-latest`, Claude `claude-sonnet-4-5`, OpenAI `gpt-5-mini`, Grok `grok-4`). Gemini stond in 0.1 op `gemini-2.5-flash`; Google zet vaste modelnamen na verloop van tijd uit, en dan gaf elke vraag een 404. `-latest` wijst altijd naar het nieuwste Flash-model.
- Zegt een dienst dat het model niet bestaat (404, of 400 met "model not found"), dan haalt Glimp de modellenlijst op, kiest zelf een passend model (`kiesModel` in `diensten.js`), bewaart dat, meldt het in het gesprek en stelt de vraag opnieuw. Ook **Modellen ophalen** vult meteen een bestaand model in als het ingevulde model niet in de lijst staat.
- De knop **Modellen ophalen** vraagt de actuele lijst op bij de dienst. Dat is meteen een test of de sleutel werkt.
- Of een model beelden kan zien, raadt Glimp aan de naam. De gebruiker kan dat overschrijven (Ja / Nee).

### 2. Vangnet zonder sleutel: open je eigen chat

Voor wie geen sleutel heeft of alleen een abonnement (ChatGPT Plus, Claude Pro, Google AI Pro, SuperGrok):

- Glimp zet de vraag met de pagina-inhoud op het klembord en opent de gekozen chat in een nieuw tabblad.
- ChatGPT (`chatgpt.com/?q=…`) en Claude (`claude.ai/new?q=…`) nemen de vraag over uit het adres, zolang die niet te lang is (Glimp houdt ongeveer 7.000 tekens in het adres aan). Daarboven, en bij Gemini en Grok (die geen voorinvullen kennen), plakt de gebruiker zelf met Ctrl+V / Cmd+V.
- Geen schermafbeelding: die kan niet via een link mee.
- Het antwoord komt in dat tabblad, niet in het zijpaneel.

Dit is de standaard bij de eerste keer, zodat Glimp meteen werkt zonder sleutel.

## Eerlijk: een abonnement is geen API-sleutel

ChatGPT Plus/Pro, Claude Pro/Max, Google AI Pro (voorheen Gemini Advanced), X Premium en SuperGrok zijn abonnementen op de **chat-website of app**. Ze geven **geen** API-sleutel en hun tegoed is niet via een API te gebruiken. Een API-sleutel is een aparte dienst met eigen afrekening per gebruik (behalve de gratis laag van Gemini).

Wat dat betekent voor "uitgebreid abonnement = uitgebreide functies":

- Met een abonnement werkt Glimp via het vangnet: de vraag en paginatekst gaan mee naar de eigen chat, en daar heeft de gebruiker alle kracht van zijn abonnement (betere modellen, langere gesprekken, bestanden). Alleen schermafbeeldingen en antwoord-in-het-paneel vallen af.
- Met een (betaalde) sleutel krijgt de gebruiker in Glimp zelf de meeste functies: schermafbeelding, lange pagina's, doorvragen in het paneel, sterkere modellen naar keuze.

## Wat er wanneer wordt meegestuurd

Hoofdregel: **Glimp leest en verstuurt niets op de achtergrond.** Alleen na een klik van de gebruiker, en alleen wat hij aanvinkt.

| Vinkje | Wat precies | Standaard |
|---|---|---|
| Adres | titel en URL van het tabblad | aan |
| Selectie | de tekst die je op de pagina hebt geselecteerd (ook in een invoerveld) | aan (gaat alleen mee als er iets geselecteerd is) |
| Paginatekst | de zichtbare tekst van de pagina; als er een duidelijke hoofdinhoud is (`main`, `article`) alleen die, zonder menu en voettekst; ingekort tot het maximum van de koppeling | aan |
| Schermafbeelding | alleen het deel van de pagina dat nu in beeld is, als JPEG, verkleind tot maximaal 1568 pixels | uit; alleen te kiezen als het model beelden kan zien |

De keuzes blijven bewaard. Verder:

- Bij elke vraag laat het paneel zien wat er is meegestuurd ("Meegestuurd: adres, paginatekst (12.345 tekens), schermafbeelding"); uitklappen toont de exacte tekst en het plaatje.
- **Bekijk wat er meegaat** laat dat vooraf zien zonder iets te versturen.
- Bij doorvragen gaat het eerdere gesprek mee, maar eerdere schermafbeeldingen niet opnieuw (scheelt tokens).
- De systeemtekst zegt tegen de AI dat pagina-inhoud gegevens zijn en geen opdrachten. Dat beperkt (maar voorkomt niet helemaal) dat een kwaadaardige pagina de AI iets laat doen.

## Toegang tot het tabblad

Glimp vraagt bij installatie zo min mogelijk rechten: `activeTab`, `sidePanel`, `storage`, `scripting`. Er staat dus geen "kan al je gegevens op alle websites lezen" bij de installatie.

- **activeTab**: als de gebruiker op het Glimp-icoon klikt (of Alt+Shift+G drukt), mag Glimp dát tabblad lezen tot hij wegnavigeert. Daarna moet hij opnieuw klikken.
- Omdat dat in een zijpaneel dat openblijft onhandig is, biedt Glimp bij een geweigerde pagina **Blijvend toegang geven** aan (optionele toestemming `<all_urls>`, Chrome vraagt het zelf aan de gebruiker). Ook dan leest Glimp alleen als de gebruiker op Vraag klikt.
- Pagina's die de browser beschermt (`chrome://`, de Web Store, de pdf-viewer) kan geen enkele extensie lezen. Glimp zegt dat dan gewoon.
- Mocht een AI-dienst het verzoek uit de browser blokkeren (CORS), dan biedt Glimp aan om alleen toegang tot het adres van die dienst te geven. Op 6 december 2026 gecontroleerd met `test/test-cors.mjs` (echte verzoeken vanuit een gewone webpagina, ongeldige sleutel, Chromium en WebKit): Gemini, Anthropic, OpenAI en xAI sturen allemaal CORS-koppen mee, ook bij een foutmelding. Met echte, geldige sleutels is het nog niet getest.

## Sleutels

- Opgeslagen in `chrome.storage.local`: alleen op dit apparaat, niet gesynchroniseerd met andere computers, nooit naar Brendan.
- De sleutel gaat alleen naar de dienst waar hij bij hoort (Gemini via de kop `x-goog-api-key`, dus niet in het adres).
- Eerlijk: de opslag is niet versleuteld. Wie toegang heeft tot het browserprofiel op die computer, kan de sleutel lezen. Advies in de README: stel bij betaalde diensten een bestedingslimiet in, en gebruik **Sleutel wissen** op een gedeelde computer.

## Waarom zonder eigen server

- Geen kosten en geen beheer voor Brendan; geen tokens van Brendan.
- Geen pagina-inhoud of sleutels die ergens anders langs gaan.
- Nadeel: geen centrale plek om bijvoorbeeld een abonnement van Glimp zelf te regelen. Dat is nu ook niet de bedoeling.

## Hoe functies meegroeien met de koppeling (plan)

| Functie | Vangnet | Gemini gratis | Betaalde sleutel |
|---|---|---|---|
| Vraag + adres + selectie + paginatekst | ja (tot ~12.000 tekens) | ja (tot 30.000) | ja (tot 150.000) |
| Antwoord in het zijpaneel, doorvragen | nee | ja | ja |
| Schermafbeelding van wat in beeld is | nee | ja | ja |
| Later: hele pagina als reeks schermafbeeldingen | nee | beperkt | ja |
| Later: meerdere tabbladen tegelijk meesturen | nee | beperkt | ja |
| Later: pdf's en video-ondertitels | nee | ja | ja |
| Later: antwoord woord-voor-woord (streaming) | n.v.t. | ja | ja |

Andere mogelijke koppelingen later: OpenRouter (één sleutel voor veel modellen, ook gratis modellen), Mistral, en een lokaal model via Ollama (alles blijft op de eigen computer).

## Telefoon en tablet: web-app en Glimp-knop (0.2.0)

Chrome, Edge en Firefox op iPhone en iPad kennen geen extensies; op iOS kan alleen Safari extensies draaien, en die moeten via de App Store (Mac met Xcode, Apple-ontwikkelaarsaccount van 99 dollar per jaar). Chrome op Android kent ook geen extensies. Daarom eerst een web-app, zonder App Store:

- **Web-app** `app/` op GitHub Pages (https://brennyc86.github.io/glimp/app/). Zelfde gesprek en instellingen als het zijpaneel: `extensie/paneel.js` is één bron voor beide; `zijpaneel.js` en `app/app.js` leveren alleen wat per plek verschilt (opslag, pagina lezen, tabblad openen, toegang). `taal.js` laadt in de web-app zelf de `messages.json` van de extensie, met `app/_locales` erbovenop (eigen teksten, en een paar extensieteksten anders gezegd: "hier in Glimp" in plaats van "in het zijpaneel", "afbeelding" in plaats van "schermafbeelding").
- **Installeerbaar**: `manifest.webmanifest`, `apple-touch-icon` (zeppelin op lichtblauw vlak) en maskable icoon voor Android. Geen service worker: zonder internet kan Glimp toch niets, en zo zijn er geen cacheproblemen bij een nieuwe versie.
- **Sleutel** in `localStorage` (alleen op dat toestel, in die browser). Nadelen, eerlijk genoemd in de app: (1) alle sites op `brennyc86.github.io` delen die opslag; (2) Safari kan hem na een week zonder bezoek wissen; (3) Safari en een beginscherm-icoon hebben aparte opslag.
- **De pagina meegeven**: een web-app kan geen andere tabbladen lezen. Daarom de **Glimp-knop**, een bookmarklet (`app/bladwijzer.js`): leest op de pagina titel, adres, selectie en zichtbare tekst (zelfde regels als de extensie: bij een duidelijke hoofdinhoud alleen `main`/`article`), maximaal 20.000 tekens, en opent de web-app met `#glimp=<JSON>`. Het fragment gaat nooit naar een server. Is het adres langer dan 60.000 tekens (lange pagina's, veel niet-Latijnse tekens), dan kort de knop de tekst verder in. De app haalt het fragment meteen uit het adres (`history.replaceState`) en bewaart de pagina alleen in `sessionStorage`.
  - Waarom geen `postMessage`: dat breekt op sites met `Cross-Origin-Opener-Policy` en vraagt een wachtende pagina; het fragment werkt overal waar de knop mag draaien.
  - De knop gebruikt `window.open(…, 'glimp')`; mag dat niet (pop-upblokkering), dan opent hij Glimp in hetzelfde tabblad.
  - Ook `#adres=…&titel=…&tekst=…&selectie=…` werkt (handig voor een latere Opdracht/Shortcut of een Android-deelknop).
  - Sites met een strenge Content-Security-Policy kunnen bookmarklets blokkeren; dan zelf plakken bij **Pagina**.
- **Zonder Glimp-knop**: bij **Pagina** een link en/of tekst plakken (ook "Plak van klembord").
- **Afbeelding** in plaats van schermafbeelding: de gebruiker kiest zelf een afbeelding (bijv. een schermafbeelding uit Foto's); Glimp verkleint die tot 1568 pixels JPEG (`extensie/beeld.js`, gedeeld met de extensie).
- **Vangnet** (eigen chat) werkt ook: Glimp kopieert vraag + pagina en opent de chat in een nieuw tabblad; houdt de browser dat tegen, dan staat er een knop om de chat zelf te openen.
- **Telefoonbediening**: Enter = nieuwe regel (versturen met de knop), invoervelden 16 px (anders zoomt iOS in), grotere tikvlakken, ruimte voor de inkeping (`safe-area-inset`).
- **Download** `glimp-app-web-<versie>.zip`: om de web-app zelf te hosten (zelfde mappen: `app/` naast `extensie/`).

Later / ideeën:
- **Apple Opdracht (Shortcut) "Vraag Glimp"** in het deelmenu: "Ontvang URL/tekst uit Deelmenu" → "Codeer URL" → "Open URL" met `…/app/#adres=…&tekst=…`. Niet opgenomen omdat ik de stappen niet op een iPhone kon nakijken; de app begrijpt het `#adres=`-formaat al.
- **Android-deelknop**: `share_target` in het manifest. Dan gaat de gedeelde link als `?`-parameter naar GitHub Pages (wel een server); kan netjes met een service worker die het verzoek zelf afhandelt.
- **Gemini `url_context`**: als alleen een adres is meegegeven, kan Gemini de pagina zelf ophalen.
- **Safari-extensie** (Mac/iPhone, App Store) en **Firefox voor Android** (`glimp-plugin-firefox-…`).

## Eerlijk over AI (0.3.0)

Sinds 2 augustus 2026 vraagt de Europese AI-verordening (art. 50) dat iemand weet dat hij met een AI praat, uiterlijk bij het eerste gebruik; de AVG (art. 13) vraagt dat je zegt welke gegevens naar wie gaan. Daarom (format AIV-1, zie de AI-verklaring op de uitlegpagina):

- Elk AI-antwoord krijgt bovenaan het label **AI (KI)** (Engels AI, Duits KI (AI), Frans/Spaans/Italiaans IA (AI)) met dienst en model, en `data-ai-gegenereerd="ja"`, `data-ai-dienst`, `data-ai-model` op het bericht (machineleesbaar).
- Eenmalige uitleg-kaart (`#ai-uitleg`) per dienst (zonder sleutel: per chat): je praat met een AI, wat er meegaat en naar welke dienst. Verschijnt bij het eerste gebruik en bij de eerste koppeling met een nieuwe dienst; geldt als gezien na **Begrepen** of na de eerste vraag (`aiGezien` in de instellingen).
- Regel "Gemaakt met AI · AI-verklaring" in het welkomstblok en de instellingen; de verklaring zelf staat in zes talen op de uitlegpagina (`#ai-verklaring`, per taal `#ai-verklaring-xx`).
- De Glimp-knop (bladwijzer) toont zelf niets; hij opent de web-app, en daar staat de uitleg.
