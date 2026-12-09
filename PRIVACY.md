# Privacyverklaring Glimp

Laatst bijgewerkt: 9 december 2026 (versie 0.3.0: uitleg bij eerste gebruik en AI-verklaring)

Glimp is een browserextensie en een web-app (https://brennyc86.github.io/glimp/app/) waarmee je een AI-dienst naar keuze vragen stelt over de pagina die je bekijkt.

**Wat Glimp leest.** Alleen als jij op *Vraag* of *Bekijk wat er meegaat* klikt, en alleen wat je aanvinkt: het adres en de titel van het tabblad, de tekst die je hebt geselecteerd, de tekst van de pagina en/of een schermafbeelding van het deel dat in beeld is. Op de achtergrond leest Glimp niets.

**Web-app en Glimp-knop.** De web-app kan zelf geen andere tabbladen lezen. Je geeft een pagina mee door hem te plakken, of met de Glimp-knop (een bladwijzer): die leest op het moment dat jij erop tikt de titel, het adres, je selectie en de zichtbare tekst (ingekort) en opent de web-app met die gegevens achter de `#` in het adres. Dat deel van een adres stuurt een browser niet naar de server (GitHub Pages ziet alleen dat de app wordt geopend). De web-app haalt het daarna meteen uit het adres en bewaart de pagina alleen in dit tabblad (sessionStorage) tot je het sluit. Het blijft wel in de geschiedenis van je eigen browser staan, zoals elk bezocht adres.

**Waar het heen gaat.** Rechtstreeks van jouw browser naar de AI-dienst die jij hebt gekozen (Google Gemini, Anthropic Claude, OpenAI of xAI Grok), of, zonder sleutel, naar je klembord en de chatwebsite die jij kiest. Glimp heeft geen eigen server; de maker van Glimp ontvangt niets. Wat je naar een dienst stuurt, valt onder de voorwaarden en het privacybeleid van die dienst. Let op: bij de gratis laag van Gemini mag Google invoer gebruiken om zijn diensten te verbeteren.

**Je sleutel.** Je API-sleutel wordt alleen op je eigen apparaat bewaard en alleen naar de bijbehorende dienst gestuurd: in de extensie in de opslag van de extensie (niet gesynchroniseerd), in de web-app in de opslag van je browser (localStorage) voor brennyc86.github.io. Eerlijk: andere web-apps van dezelfde maker op brennyc86.github.io zouden die opslag technisch kunnen lezen; ze doen dat niet, maar gebruik op een gedeeld toestel liever **Sleutel wissen**. Safari kan deze opslag zelf wissen als je de site een week niet gebruikt. Je kunt de sleutel wissen in de instellingen, of door Glimp te verwijderen of de websitegegevens te wissen.

**Wat Glimp bewaart.** Je instellingen (gekozen dienst, model, sleutel, vinkjes). Gesprekken worden niet bewaard: ze verdwijnen als je het zijpaneel of het tabblad van de web-app sluit.

**Je praat met een AI.** De antwoorden in Glimp komen van de AI-dienst die jij kiest, niet van Glimp, en staan met het label **AI (KI)** (en de naam van de dienst) in beeld. Bij het eerste gebruik, en bij de eerste koppeling met een nieuwe dienst, legt Glimp één keer uit wat er naar welke dienst gaat. Meer over hoe Glimp met AI is gemaakt: de [AI-verklaring](https://brennyc86.github.io/glimp/#ai-verklaring).

**Geen tracking.** Geen statistieken, geen advertenties, geen cookies van Glimp.

Vragen: via de issues op https://github.com/brennyc86/glimp
