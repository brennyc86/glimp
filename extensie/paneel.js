// Glimp, het gesprek en de instellingen. Gedeeld door het zijpaneel van de extensie (zijpaneel.js) en de web-app
// (app/app.js): één bron voor vragen stellen, antwoorden tonen, doorvragen en een dienst koppelen.
// Wat per plek verschilt (opslag, de pagina lezen, een tabblad openen, toegang vragen) komt binnen via "omgeving".
//
// omgeving = {
//   laad(): Promise<object|null>         bewaarde instellingen
//   bewaar(inst): Promise<void>
//   verzamel(wat, mog): Promise<{ ctx, samen }>   leest wat aangevinkt is; gooit ToegangFout als het niet mag
//   openAdres(url): Promise<boolean>     opent de eigen chat; false = lukte niet (dan toont Glimp een link)
//   toegangKnoppen?(fout, opnieuw): [[label, doe], ...]   extra knoppen bij een ToegangFout
//   netwerkKnop?(dienst, opnieuw): [label, doe] | null     extra knop als een dienst niet bereikbaar is
//   enterVerstuurt?: boolean             standaard true (op een telefoon: Enter = nieuwe regel)
//   naVraagdeel?(mog, inst)              na elke wijziging in het vraagdeel
//   klaar?(api)                          na het starten; api = { werkVraagdeelBij, openInstellingen, nieuwGesprek, toonMelding, verbergMelding, inst }
// }
import {
  DIENSTEN, CHATS, MAX_ADRES_LENGTE, STANDAARD_INSTELLINGEN,
  mogelijkheden, bouwBericht, vraagAan, haalModellen, kiesModel, isModelWeg, GlimpFout,
} from './diensten.js';
import { toonMarkdown } from './opmaak.js';
import { t, getal, vertaal } from './taal.js';

const $ = (id) => document.getElementById(id);

export class ToegangFout extends Error {
  constructor(bericht, { beschermd = false } = {}) {
    super(bericht);
    this.beschermd = beschermd;
  }
}

export async function kopieer(tekst) {
  try {
    await navigator.clipboard.writeText(tekst);
    return true;
  } catch {
    // Oudere Safari of geen toestemming: via een verborgen tekstvak.
    try {
      const vak = document.createElement('textarea');
      vak.value = tekst;
      vak.setAttribute('readonly', '');
      vak.style.cssText = 'position:fixed;top:0;left:0;opacity:0;';
      document.body.append(vak);
      vak.select();
      vak.setSelectionRange(0, tekst.length);
      const ok = document.execCommand('copy');
      vak.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

export async function startPaneel(omg) {
  let inst = structuredClone(STANDAARD_INSTELLINGEN);
  let gesprek = [];           // [{ rol: 'gebruiker' | 'ai', tekst, beeld? }]
  let bezig = null;           // AbortController zolang er een vraag loopt
  let concept = null;         // instellingen die nog niet zijn opgeslagen

  // ---------- opslag ----------

  async function laadInstellingen() {
    let s = {};
    try { s = (await omg.laad()) || {}; } catch { s = {}; }
    inst = {
      ...structuredClone(STANDAARD_INSTELLINGEN),
      ...s,
      sleutels: { ...(s.sleutels || {}) },
      modellen: { ...(s.modellen || {}) },
      beelden: { ...(s.beelden || {}) },
      meesturen: { ...STANDAARD_INSTELLINGEN.meesturen, ...(s.meesturen || {}) },
      aiGezien: { ...(s.aiGezien || {}) },
    };
    if (!DIENSTEN[inst.dienst]) inst.dienst = 'vangnet';
    if (!CHATS[inst.chat]) inst.chat = 'chatgpt';
  }

  const bewaar = async () => omg.bewaar(inst);

  // ---------- gesprek tonen ----------

  function voegBerichtToe({ rol, tekst = '', markdown = false, mee = null, klassen = [] }) {
    $('welkom').hidden = true;
    const li = $('sjabloon-bericht').content.firstElementChild.cloneNode(true);
    li.classList.add(rol, ...klassen);
    li.querySelector('.bericht-wie').textContent =
      rol === 'gebruiker' ? t('wieJij') : rol === 'voorbeeld' ? t('wieVoorbeeld') : rol === 'fout' ? t('wieFout') : 'Glimp';
    zetInhoud(li, tekst, markdown);
    if (mee) {
      const det = li.querySelector('.bericht-mee');
      det.hidden = false;
      det.querySelector('summary').textContent = mee.samenvatting;
      det.querySelector('.bericht-ruw').textContent = mee.ruw;
      if (mee.beeldUrl) {
        const img = det.querySelector('.bericht-beeld');
        img.src = mee.beeldUrl;
        img.hidden = false;
      }
    }
    $('gesprek').append(li);
    li.scrollIntoView({ block: 'end', behavior: 'smooth' });
    return li;
  }

  function zetInhoud(li, tekst, markdown) {
    const doel = li.querySelector('.bericht-inhoud');
    doel.replaceChildren(markdown ? toonMarkdown(tekst) : document.createTextNode(tekst));
  }

  // AI-verordening art. 50: elk antwoord van een AI zichtbaar (label) en machineleesbaar (data-ai-*) als AI markeren.
  function aiBadge() {
    const b = document.createElement('span');
    b.className = 'aiv-badge';
    b.textContent = t('aiBadge');
    return b;
  }

  function labelAlsAi(li, dienst, model) {
    li.dataset.aiGegenereerd = 'ja';
    li.dataset.aiDienst = dienst.kort;
    li.dataset.aiModel = model;
    li.querySelector('.bericht-wie').replaceChildren(aiBadge(), document.createTextNode(' ' + t('aiAntwoordVan', dienst.kort, model)));
  }

  function voegActieToe(li, label, doe, soort = 'tweedeknop klein') {
    const knop = document.createElement('button');
    knop.type = 'button';
    knop.className = soort;
    knop.textContent = label;
    knop.addEventListener('click', doe);
    li.querySelector('.bericht-acties').append(knop);
    return knop;
  }

  function voegLinkToe(li, label, adres) {
    const a = document.createElement('a');
    a.className = 'tweedeknop klein';
    a.href = adres;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = label;
    li.querySelector('.bericht-acties').append(a);
    return a;
  }

  function toonMelding(tekst, knoppen = []) {
    const m = $('melding');
    m.replaceChildren(document.createTextNode(tekst));
    if (knoppen.length) {
      const rij = document.createElement('div');
      rij.className = 'knoppenrij';
      for (const [label, doe] of knoppen) {
        const k = document.createElement('button');
        k.type = 'button';
        k.className = 'tweedeknop klein';
        k.textContent = label;
        k.addEventListener('click', doe);
        rij.append(k);
      }
      m.append(rij);
    }
    m.hidden = false;
  }

  function verbergMelding() {
    $('melding').hidden = true;
  }

  function toegangsMelding(fout, opnieuw) {
    if (fout.beschermd) {
      toonMelding(fout.message + ' ' + t('beschermdExtra'));
      return;
    }
    const knoppen = omg.toegangKnoppen?.(fout, () => { verbergMelding(); opnieuw?.(); }) || [];
    toonMelding(fout.message + (knoppen.length ? ' ' + t('toegangUitleg') : ''), knoppen);
  }

  // ---------- vraag versturen ----------

  function gekozen() {
    const aan = (id) => !!$(id)?.checked && !$(id).disabled;
    return { adres: aan('mee-adres'), selectie: aan('mee-selectie'), tekst: aan('mee-tekst'), beeld: aan('mee-beeld') };
  }

  async function verstuur() {
    if (bezig) { bezig.abort(); return; }
    verbergMelding();
    const vraag = $('vraag').value.trim();
    if (!vraag) { $('vraag').focus(); return; }
    const mog = mogelijkheden(inst);
    const wat = gekozen();
    markeerAiGezien();

    zetBezig(true);
    let verzameld;
    try {
      verzameld = await omg.verzamel(wat, mog);
    } catch (fout) {
      zetBezig(false);
      if (fout instanceof ToegangFout) toegangsMelding(fout, verstuur);
      else toonMelding(t('leesFout', fout?.message || fout));
      return;
    }
    const { ctx, samen } = verzameld;
    const tekst = bouwBericht(vraag, samen.length ? ctx : null);
    const mee = samen.length
      ? { samenvatting: t('meegestuurd', samen.join(', ')), ruw: tekst, beeldUrl: ctx.beeld?.dataUrl }
      : { samenvatting: t('nietsMeegestuurd'), ruw: tekst };

    if (!mog.antwoordInPaneel) {
      zetBezig(false);
      await openEigenChat(vraag, tekst, mee);
      $('vraag').value = '';
      return;
    }

    voegBerichtToe({ rol: 'gebruiker', tekst: vraag, mee });
    $('vraag').value = '';
    // Mislukte vorige vraag (zonder antwoord) niet dubbel laten meetellen.
    if (gesprek.at(-1)?.rol === 'gebruiker') gesprek.pop();
    gesprek.push({ rol: 'gebruiker', tekst, beeld: ctx.beeld ? { mime: ctx.beeld.mime, base64: ctx.beeld.base64 } : undefined });
    await haalAntwoord();
  }

  // Bestaat het model niet meer? Vraag de lijst op en kies zelf een goed model (één keer per vraag).
  async function vervangModel(dienstId) {
    const oud = inst.modellen[dienstId] || DIENSTEN[dienstId].standaardModel;
    let namen = [];
    try { namen = await haalModellen(dienstId, inst.sleutels[dienstId]); } catch { return null; }
    const nieuw = kiesModel(dienstId, namen);
    if (!nieuw || nieuw === oud) return null;
    inst.modellen[dienstId] = nieuw;
    await bewaar();
    werkVraagdeelBij();
    return { oud, nieuw };
  }

  async function haalAntwoord(alVervangen = false) {
    const dienst = DIENSTEN[inst.dienst];
    const wacht = voegBerichtToe({ rol: 'ai', tekst: t('denktNa', dienst.kort), klassen: ['denkt'] });
    bezig = new AbortController();
    zetBezig(true);
    try {
      let antwoord;
      try {
        antwoord = await vraagAan(inst, gesprek, bezig.signal);
      } catch (fout) {
        if (alVervangen || !isModelWeg(fout)) throw fout;
        const ruil = await vervangModel(inst.dienst);
        if (!ruil) throw fout;
        voegBerichtToe({ rol: 'voorbeeld', tekst: t('modelVervangen', ruil.oud, dienst.kort, ruil.nieuw) })
          .querySelector('.bericht-wie').textContent = 'Glimp';
        $('gesprek').append(wacht); // het wachtbericht weer onderaan
        alVervangen = true;
        antwoord = await vraagAan(inst, gesprek, bezig.signal);
      }
      gesprek.push({ rol: 'ai', tekst: antwoord });
      wacht.classList.remove('denkt');
      zetInhoud(wacht, antwoord, true);
      labelAlsAi(wacht, dienst, mogelijkheden(inst).model);
      voegActieToe(wacht, t('kopieer'), async (e) => {
        e.target.textContent = (await kopieer(antwoord)) ? t('gekopieerd') : t('kopierenMislukt');
      });
    } catch (fout) {
      wacht.classList.remove('denkt');
      // De vraag blijft in het gesprek staan, zodat "Opnieuw" hem nog eens kan sturen.
      if (fout?.name === 'AbortError') {
        wacht.classList.add('fout');
        zetInhoud(wacht, t('gestopt'), false);
        gesprek.pop();
      } else {
        wacht.classList.remove('ai');
        wacht.classList.add('fout');
        wacht.querySelector('.bericht-wie').textContent = t('wieFout');
        zetInhoud(wacht, String(fout?.message || fout), false);
        voegActieToe(wacht, t('opnieuw'), () => { wacht.remove(); haalAntwoord(alVervangen); });
        if (fout instanceof GlimpFout && fout.netwerk) {
          const extra = omg.netwerkKnop?.(dienst, () => { wacht.remove(); haalAntwoord(alVervangen); });
          if (extra) voegActieToe(wacht, extra[0], extra[1]);
        }
        voegActieToe(wacht, t('instellingen'), () => openInstellingen());
      }
    } finally {
      bezig = null;
      zetBezig(false);
    }
  }

  function zetBezig(aan) {
    const knop = $('knop-vraag');
    knop.textContent = aan && bezig ? t('knopStop') : t('knopVraag');
    knop.disabled = aan && !bezig;
    knop.setAttribute('aria-busy', aan ? 'true' : 'false');
  }

  async function openEigenChat(vraag, tekst, mee) {
    const chat = CHATS[inst.chat] || CHATS.chatgpt;
    const q = encodeURIComponent(tekst);
    const metVraag = chat.voorinvullen && q.length <= MAX_ADRES_LENGTE;
    const adres = metVraag ? chat.adres(q) : chat.adres('');
    // Eerst kopiëren, dan openen: zo staat de tekst klaar voordat het nieuwe tabblad de aandacht pakt.
    const opKlembord = await kopieer(tekst);
    const geopend = await omg.openAdres(adres).catch(() => false);

    voegBerichtToe({ rol: 'gebruiker', tekst: vraag, mee });
    let uitleg;
    if (!geopend) uitleg = t('chatNietGeopend', chat.naam);
    else if (metVraag) uitleg = t('chatMetVraag', chat.naam);
    else if (opKlembord) uitleg = t('chatKlembord', chat.naam);
    else uitleg = t('chatGeenKlembord', chat.naam);
    if (chat.voorinvullen && !metVraag && opKlembord) uitleg += ' ' + t('teLangVoorAdres');
    const info = voegBerichtToe({ rol: 'ai', tekst: uitleg });
    info.querySelector('.bericht-wie').textContent = 'Glimp';
    if (!geopend) voegLinkToe(info, t('openChat', chat.naam), adres);
    voegActieToe(info, t('kopieerVraagPagina'), async (e) => {
      e.target.textContent = (await kopieer(tekst)) ? t('gekopieerd') : t('kopierenMislukt');
    });
    voegActieToe(info, t('lieverHier'), () => openInstellingen());
  }

  async function toonVoorbeeld() {
    verbergMelding();
    const mog = mogelijkheden(inst);
    try {
      const { ctx, samen } = await omg.verzamel(gekozen(), mog);
      const vraag = $('vraag').value.trim() || t('jeVraagPlaats');
      const tekst = bouwBericht(vraag, samen.length ? ctx : null);
      voegBerichtToe({
        rol: 'voorbeeld',
        tekst: samen.length ? t('voorbeeldMee', samen.join(', ')) : t('voorbeeldNiets'),
        mee: { samenvatting: t('toonVolledig'), ruw: tekst, beeldUrl: ctx.beeld?.dataUrl },
      });
    } catch (fout) {
      if (fout instanceof ToegangFout) toegangsMelding(fout, toonVoorbeeld);
      else toonMelding(t('leesFout', fout?.message || fout));
    }
  }

  function nieuwGesprek() {
    bezig?.abort();
    gesprek = [];
    $('gesprek').replaceChildren();
    $('welkom').hidden = false;
    verbergMelding();
  }

  // ---------- eenmalige uitleg: je praat met een AI, dit gaat erheen ----------
  // Per dienst (zonder sleutel: per chat) één keer, uiterlijk vóór de eerste vraag aan die AI.

  const aiSleutel = () => (DIENSTEN[inst.dienst].api ? inst.dienst : 'chat:' + inst.chat);

  function werkAiUitlegBij() {
    const kaart = $('ai-uitleg');
    if (!kaart) return;
    if (inst.aiGezien[aiSleutel()] && kaart.hidden) return;
    const d = DIENSTEN[inst.dienst];
    const chat = CHATS[inst.chat] || CHATS.chatgpt;
    $('ai-uitleg-wie').textContent = d.api ? t('aiUitlegApi', d.kort, mogelijkheden(inst).model) : t('aiUitlegChat', chat.naam);
    $('ai-uitleg-mee').textContent = t('aiUitlegMee', d.api ? d.kort : chat.naam);
    kaart.hidden = false;
  }

  function markeerAiGezien() {
    if (inst.aiGezien[aiSleutel()]) return;
    inst.aiGezien[aiSleutel()] = true;
    bewaar().catch(() => {});
  }

  // ---------- vraagdeel bijwerken na wijziging instellingen ----------

  function werkVraagdeelBij() {
    const mog = mogelijkheden(inst);
    for (const k of ['adres', 'selectie', 'tekst', 'beeld']) if ($('mee-' + k)) $('mee-' + k).checked = !!inst.meesturen[k];
    const beeld = $('mee-beeld');
    beeld.disabled = !mog.beelden;
    if (!mog.beelden) beeld.checked = false;
    $('keuze-beeld').title = mog.beelden ? t('beeldTitel') : mog.waaromGeenBeelden;
    const hint = $('beeld-uitleg');
    hint.hidden = mog.beelden;
    hint.textContent = mog.beelden ? '' : t('beeldUitleg', mog.waaromGeenBeelden);
    hint.classList.add('klein');

    const dienst = DIENSTEN[inst.dienst];
    $('dienst-label').textContent = dienst.api
      ? t('gaatNaar', dienst.kort, mog.model)
      : t('opentIn', (CHATS[inst.chat] || CHATS.chatgpt).naam);
    $('welkom-dienst').textContent = dienst.api ? t('welkomApi', dienst.kort) : t('welkomEigen', (CHATS[inst.chat] || CHATS.chatgpt).naam);
    werkAiUitlegBij();
    omg.naVraagdeel?.(mog, inst);
  }

  // ---------- instellingen ----------

  function openInstellingen() {
    concept = structuredClone(inst);
    document.body.classList.add('toon-instellingen');
    $('instellingen').hidden = false;
    $('knop-instellingen').setAttribute('aria-expanded', 'true');
    $('opslaan-status').textContent = '';
    $('modellen-status').textContent = '';
    tekenDiensten();
    vulFormulier();
    document.querySelector(`input[name="dienst"][value="${concept.dienst}"]`)?.focus();
  }

  function sluitInstellingen() {
    concept = null;
    document.body.classList.remove('toon-instellingen');
    $('instellingen').hidden = true;
    $('knop-instellingen').setAttribute('aria-expanded', 'false');
    $('vraag').focus();
  }

  function tekenDiensten() {
    const lijst = $('dienstenlijst');
    lijst.replaceChildren();
    for (const [id, d] of Object.entries(DIENSTEN)) {
      const label = document.createElement('label');
      label.className = 'dienst';
      const radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = 'dienst';
      radio.value = id;
      radio.checked = concept.dienst === id;
      radio.addEventListener('change', () => { leesFormulier(); concept.dienst = id; vulFormulier(); });
      const naam = document.createElement('span');
      naam.className = 'dienst-naam';
      naam.textContent = d.naam;
      if (d.api && concept.sleutels[id]) {
        const b = document.createElement('span');
        b.className = 'dienst-gekoppeld';
        b.textContent = t('sleutelBewaard');
        naam.append(b);
      }
      const uitleg = document.createElement('span');
      uitleg.className = 'dienst-uitleg';
      uitleg.textContent = d.uitleg;
      label.append(radio, naam, uitleg);
      lijst.append(label);
    }
  }

  function vulFormulier() {
    const id = concept.dienst;
    const d = DIENSTEN[id];
    $('inst-vangnet').hidden = d.api;
    $('inst-api').hidden = !d.api;
    $('knop-wis-sleutel').hidden = !d.api;

    const chatKeuze = $('kies-chat');
    if (!chatKeuze.options.length) {
      for (const [cid, c] of Object.entries(CHATS)) {
        chatKeuze.add(new Option(c.voorinvullen ? c.naam : t('vraagPlakken', c.naam), cid));
      }
    }
    chatKeuze.value = concept.chat;

    if (d.api) {
      $('sleutel-hulp').textContent = d.sleutelHulp;
      const link = $('sleutel-link');
      link.href = d.sleutelUrl;
      link.textContent = t(id === 'gemini' ? 'gratisSleutelBij' : 'sleutelBij', d.kort);
      $('sleutel').value = concept.sleutels[id] || '';
      $('sleutel').type = 'password';
      $('knop-toon-sleutel').textContent = t('toon');
      $('knop-toon-sleutel').setAttribute('aria-pressed', 'false');
      $('inst-gemini-laag').hidden = id !== 'gemini';
      $('gemini-laag').value = concept.geminiLaag;
      $('model').value = concept.modellen[id] || d.standaardModel;
      vulModellijst(d.voorbeeldModellen);
      $('beelden').value = concept.beelden[id] || 'auto';
    }
    werkKanBij();
  }

  function vulModellijst(namen) {
    $('modellijst').replaceChildren(...namen.map((n) => new Option(n, n)));
  }

  // Leest het formulier in het concept (nog niet opslaan).
  function leesFormulier() {
    if (!concept) return;
    const id = concept.dienst;
    const d = DIENSTEN[id];
    concept.chat = $('kies-chat').value || concept.chat;
    if (d.api) {
      const sleutel = $('sleutel').value.trim();
      if (sleutel) concept.sleutels[id] = sleutel; else delete concept.sleutels[id];
      const model = $('model').value.trim();
      concept.modellen[id] = model || d.standaardModel;
      concept.beelden[id] = $('beelden').value;
      if (id === 'gemini') concept.geminiLaag = $('gemini-laag').value;
    }
  }

  function werkKanBij() {
    leesFormulier();
    const mog = mogelijkheden(concept);
    $('kan-lijst').replaceChildren(...mog.punten.map((p) => { const li = document.createElement('li'); li.textContent = p; return li; }));
  }

  async function slaOp() {
    leesFormulier();
    const d = DIENSTEN[concept.dienst];
    if (d.api && !concept.sleutels[concept.dienst]) {
      $('opslaan-status').textContent = t('plakEerst', d.kort, DIENSTEN.vangnet.naam);
      $('sleutel').focus();
      return;
    }
    inst = { ...concept, meesturen: inst.meesturen, aiGezien: inst.aiGezien };
    try {
      await bewaar();
    } catch {
      $('opslaan-status').textContent = t('opslaanMislukt');
      return;
    }
    werkVraagdeelBij();
    sluitInstellingen();
    voegBerichtToe({
      rol: 'voorbeeld',
      tekst: d.api ? t('gekoppeld', d.kort, mogelijkheden(inst).model) : t('opentVoortaan', (CHATS[inst.chat] || CHATS.chatgpt).naam),
    }).querySelector('.bericht-wie').textContent = t('instOpgeslagen');
  }

  async function wisSleutel() {
    const id = concept.dienst;
    delete concept.sleutels[id];
    delete inst.sleutels[id];
    $('sleutel').value = '';
    if (inst.dienst === id) inst.dienst = 'vangnet';
    await bewaar();
    werkVraagdeelBij();
    tekenDiensten();
    werkKanBij();
    $('opslaan-status').textContent = t('sleutelGewist', DIENSTEN[id].kort);
  }

  async function modellenOphalen() {
    leesFormulier();
    const id = concept.dienst;
    const status = $('modellen-status');
    status.textContent = t('bezigOphalen');
    try {
      const namen = await haalModellen(id, concept.sleutels[id]);
      if (namen.length) vulModellijst(namen);
      let tekst = t('sleutelWerkt', getal(namen.length));
      // Staat er een model in het veld dat de dienst niet (meer) kent? Dan meteen een goed model voorstellen.
      const huidig = $('model').value.trim();
      if (namen.length && !namen.includes(huidig)) {
        const beter = kiesModel(id, namen);
        if (beter) {
          $('model').value = beter;
          werkKanBij();
          tekst += ' ' + t('modelAangepast', huidig, beter);
        }
      }
      status.textContent = tekst;
    } catch (fout) {
      status.textContent = String(fout?.message || fout);
    }
  }

  // ---------- start ----------

  vertaal();
  await laadInstellingen();
  werkVraagdeelBij();
  $('welkom').hidden = false;

  const enterVerstuurt = omg.enterVerstuurt !== false;
  $('vraagformulier').addEventListener('submit', (e) => { e.preventDefault(); verstuur(); });
  $('vraag').addEventListener('keydown', (e) => {
    if (enterVerstuurt && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); verstuur(); }
  });
  for (const k of ['adres', 'selectie', 'tekst', 'beeld']) {
    $('mee-' + k)?.addEventListener('change', (e) => { inst.meesturen[k] = e.target.checked; bewaar().catch(() => {}); });
  }
  $('knop-voorbeeld').addEventListener('click', toonVoorbeeld);
  $('knop-ai-begrepen')?.addEventListener('click', () => { markeerAiGezien(); $('ai-uitleg').hidden = true; $('vraag').focus(); });
  $('knop-nieuw').addEventListener('click', () => { nieuwGesprek(); $('vraag').focus(); });
  $('knop-instellingen').addEventListener('click', () => (concept ? sluitInstellingen() : openInstellingen()));
  $('welkom-koppel').addEventListener('click', openInstellingen);
  $('knop-sluit-inst').addEventListener('click', sluitInstellingen);
  $('knop-opslaan').addEventListener('click', slaOp);
  $('knop-wis-sleutel').addEventListener('click', wisSleutel);
  $('knop-modellen').addEventListener('click', modellenOphalen);
  $('knop-toon-sleutel').addEventListener('click', (e) => {
    const veld = $('sleutel');
    const tonen = veld.type === 'password';
    veld.type = tonen ? 'text' : 'password';
    e.target.textContent = tonen ? t('verberg') : t('toon');
    e.target.setAttribute('aria-pressed', String(tonen));
  });
  for (const id of ['kies-chat', 'sleutel', 'model', 'beelden', 'gemini-laag']) {
    $(id).addEventListener('input', werkKanBij);
    $(id).addEventListener('change', werkKanBij);
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && concept) sluitInstellingen();
  });

  const api = {
    werkVraagdeelBij, openInstellingen, nieuwGesprek, toonMelding, verbergMelding, voegBerichtToe,
    get inst() { return inst; },
    bewaar,
  };
  omg.klaar?.(api);
  return api;
}
