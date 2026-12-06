# Ontwerp: hoe koppel je je eigen AI, en wat gaat er mee

Stand: 6 december 2026, versie 0.1.1 van de Chrome-extensie (0.1.1: meertalig, nieuwe downloadnaam).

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

- Glimp heeft per dienst een redelijk standaardmodel (Gemini `gemini-2.5-flash`, Claude `claude-sonnet-4-5`, OpenAI `gpt-5-mini`, Grok `grok-4`).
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
- Mocht een AI-dienst het verzoek uit de browser blokkeren (CORS), dan biedt Glimp aan om alleen toegang tot het adres van die dienst te geven. Gemini, OpenAI en Anthropic staan browserverzoeken toe (hun eigen JavaScript-bibliotheken doen dat ook); bij xAI verwacht ik hetzelfde. Met echte sleutels is dit nog niet getest.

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

## Telefoon

Chrome op Android en iPhone ondersteunt geen extensies. Dat is een aparte taak (Firefox voor Android, Safari-extensie op de iPhone met Apple-ontwikkelaarsaccount, of een web-app met de deelknop). De opbouw van `diensten.js` is zo gemaakt dat die later hergebruikt kan worden.
