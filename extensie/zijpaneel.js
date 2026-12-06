// Glimp, het zijpaneel: vraag stellen, kiezen wat er meegaat, antwoord tonen, instellingen.
import {
  DIENSTEN, CHATS, MAX_ADRES_LENGTE, STANDAARD_INSTELLINGEN,
  mogelijkheden, bouwBericht, vraagAan, haalModellen, GlimpFout,
} from './diensten.js';
import { toonMarkdown } from './opmaak.js';
import { t, getal, vertaal } from './taal.js';

const $ = (id) => document.getElementById(id);

// Voor testen en een los venster: zijpaneel.html?tab=123 kijkt naar dat ene tabblad.
const vasteTab = Number(new URLSearchParams(location.search).get('tab')) || null;

let inst = structuredClone(STANDAARD_INSTELLINGEN);
let gesprek = [];           // [{ rol: 'gebruiker' | 'ai', tekst, beeld? }]
let bezig = null;           // AbortController zolang er een vraag loopt
let concept = null;         // instellingen die nog niet zijn opgeslagen

class ToegangFout extends Error {
  constructor(bericht, { beschermd = false } = {}) {
    super(bericht);
    this.beschermd = beschermd;
  }
}

// ---------- opslag ----------

async function laadInstellingen() {
  const { instellingen } = await chrome.storage.local.get('instellingen');
  const s = instellingen || {};
  inst = {
    ...structuredClone(STANDAARD_INSTELLINGEN),
    ...s,
    sleutels: { ...(s.sleutels || {}) },
    modellen: { ...(s.modellen || {}) },
    beelden: { ...(s.beelden || {}) },
    meesturen: { ...STANDAARD_INSTELLINGEN.meesturen, ...(s.meesturen || {}) },
  };
  if (!DIENSTEN[inst.dienst]) inst.dienst = 'vangnet';
  if (!CHATS[inst.chat]) inst.chat = 'chatgpt';
}

async function bewaar() {
  await chrome.storage.local.set({ instellingen: inst });
}

// ---------- het tabblad waar je naar kijkt ----------

async function doelTab() {
  if (vasteTab) return chrome.tabs.get(vasteTab);
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

let paginaTimer = 0;
function werkPaginaregelBij() {
  clearTimeout(paginaTimer);
  paginaTimer = setTimeout(async () => {
    const regel = $('pagina');
    try {
      const tab = await doelTab();
      if (tab?.title) {
        regel.textContent = t('jeKijktNaar', tab.title);
        regel.title = tab.url || tab.title;
      } else {
        regel.textContent = t('huidigTabblad');
        regel.title = '';
      }
    } catch {
      regel.textContent = t('geenTabblad');
    }
  }, 120);
}

function isBeschermd(bericht) {
  return /chrome:\/\/|edge:\/\/|brave:\/\/|about:|chrome-extension:|extensions gallery|webstore|cannot be scripted|devtools/i.test(bericht);
}

// Deze functie draait in de pagina zelf (via chrome.scripting) en moet dus op zichzelf staan.
function paginaLezer(max) {
  const schoon = (t) => String(t || '')
    .replace(/[ \t ]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  let selectie = '';
  try { selectie = schoon(window.getSelection()?.toString()); } catch { /* geen selectie */ }
  const actief = document.activeElement;
  if (!selectie && actief && (actief.tagName === 'TEXTAREA' || actief.tagName === 'INPUT') &&
      typeof actief.selectionStart === 'number' && actief.selectionEnd > actief.selectionStart) {
    selectie = schoon(actief.value.slice(actief.selectionStart, actief.selectionEnd));
  }
  const lichaam = document.body ? document.body.innerText || '' : '';
  let bron = lichaam;
  const kandidaten = [...document.querySelectorAll('main, article, [role="main"]')]
    .map((e) => e.innerText || '')
    .sort((a, b) => b.length - a.length);
  if (kandidaten[0] && kandidaten[0].length > 400 && kandidaten[0].length > lichaam.length * 0.25) bron = kandidaten[0];
  const tekst = schoon(bron);
  const beschrijving = document.querySelector('meta[name="description"], meta[property="og:description"]')?.content || '';
  return {
    titel: document.title || '',
    adres: location.href,
    selectie: selectie.slice(0, max),
    tekst: tekst.slice(0, max),
    tekstVolledig: tekst.length,
    beschrijving: beschrijving.slice(0, 500),
  };
}

async function leesPagina(tab, max) {
  try {
    const [uitkomst] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: paginaLezer, args: [max] });
    if (!uitkomst || uitkomst.result == null) throw new Error('Geen resultaat van de pagina');
    return uitkomst.result;
  } catch (fout) {
    const b = String(fout?.message || fout);
    if (isBeschermd(b) || isBeschermd(tab.url || '')) {
      throw new ToegangFout(t('paginaBeschermd'), { beschermd: true });
    }
    throw new ToegangFout(t('geenToegang'));
  }
}

async function maakSchermafbeelding(tab) {
  let dataUrl;
  try {
    dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'jpeg', quality: 80 });
  } catch (fout) {
    const b = String(fout?.message || fout);
    if (isBeschermd(b)) throw new ToegangFout(t('beeldBeschermd'), { beschermd: true });
    throw new ToegangFout(t('beeldGeenToegang'));
  }
  return verklein(dataUrl, 1568);
}

// Grote schermen verkleinen: scheelt tokens en de diensten schalen toch terug.
async function verklein(dataUrl, max) {
  const blob = await (await fetch(dataUrl)).blob();
  const bmp = await createImageBitmap(blob);
  const schaal = Math.min(1, max / Math.max(bmp.width, bmp.height));
  let uit = blob;
  if (schaal < 1) {
    const doek = new OffscreenCanvas(Math.round(bmp.width * schaal), Math.round(bmp.height * schaal));
    doek.getContext('2d').drawImage(bmp, 0, 0, doek.width, doek.height);
    uit = await doek.convertToBlob({ type: 'image/jpeg', quality: 0.82 });
  }
  bmp.close?.();
  const url = await new Promise((klaar, mis) => {
    const lezer = new FileReader();
    lezer.onload = () => klaar(lezer.result);
    lezer.onerror = () => mis(lezer.error);
    lezer.readAsDataURL(uit);
  });
  return { mime: 'image/jpeg', base64: String(url).split(',')[1], dataUrl: url };
}

// Leest wat jij hebt aangevinkt. Geeft ook een korte samenvatting terug voor in het gesprek.
async function verzamel(wat, mog) {
  const tab = await doelTab();
  if (!tab) throw new ToegangFout(t('geenTabblad'));
  const ctx = {};
  const samen = [];
  const nodigPagina = wat.adres || wat.selectie || wat.tekst;
  if (nodigPagina) {
    const p = await leesPagina(tab, mog.maxPaginaTekens);
    if (wat.adres) {
      ctx.titel = p.titel;
      ctx.adres = p.adres;
      samen.push(t('samenAdres'));
    }
    if (wat.selectie && p.selectie) {
      ctx.selectie = p.selectie;
      samen.push(t('samenSelectie', getal(p.selectie.length)));
    }
    if (wat.tekst && p.tekst) {
      ctx.tekst = p.tekst;
      ctx.tekstVolledig = p.tekstVolledig;
      samen.push(p.tekstVolledig > p.tekst.length
        ? t('samenTekstVan', getal(p.tekst.length), getal(p.tekstVolledig))
        : t('samenTekst', getal(p.tekst.length)));
      if (!ctx.titel) ctx.titel = p.titel;
    }
  }
  if (wat.beeld && mog.beelden) {
    ctx.beeld = await maakSchermafbeelding(tab);
    samen.push(t('samenBeeld'));
  }
  return { ctx, samen };
}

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

function voegActieToe(li, label, doe, soort = 'tweedeknop klein') {
  const knop = document.createElement('button');
  knop.type = 'button';
  knop.className = soort;
  knop.textContent = label;
  knop.addEventListener('click', doe);
  li.querySelector('.bericht-acties').append(knop);
  return knop;
}

async function kopieer(tekst) {
  try {
    await navigator.clipboard.writeText(tekst);
    return true;
  } catch {
    return false;
  }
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
  toonMelding(
    fout.message + ' ' + t('toegangUitleg'),
    [[t('blijvendToegang'), async () => {
      const ok = await chrome.permissions.request({ origins: ['<all_urls>'] }).catch(() => false);
      if (ok) { verbergMelding(); werkPaginaregelBij(); opnieuw?.(); }
    }]],
  );
}

// ---------- vraag versturen ----------

function gekozen() {
  return {
    adres: $('mee-adres').checked,
    selectie: $('mee-selectie').checked,
    tekst: $('mee-tekst').checked,
    beeld: $('mee-beeld').checked && !$('mee-beeld').disabled,
  };
}

async function verstuur() {
  if (bezig) { bezig.abort(); return; }
  verbergMelding();
  const vraag = $('vraag').value.trim();
  if (!vraag) { $('vraag').focus(); return; }
  const mog = mogelijkheden(inst);
  const wat = gekozen();

  zetBezig(true);
  let verzameld;
  try {
    verzameld = await verzamel(wat, mog);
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

async function haalAntwoord() {
  const dienst = DIENSTEN[inst.dienst];
  const wacht = voegBerichtToe({ rol: 'ai', tekst: t('denktNa', dienst.kort), klassen: ['denkt'] });
  bezig = new AbortController();
  zetBezig(true);
  try {
    const antwoord = await vraagAan(inst, gesprek, bezig.signal);
    gesprek.push({ rol: 'ai', tekst: antwoord });
    wacht.classList.remove('denkt');
    zetInhoud(wacht, antwoord, true);
    wacht.querySelector('.bericht-wie').textContent = t('viaGlimp', dienst.kort);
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
      voegActieToe(wacht, t('opnieuw'), () => { wacht.remove(); haalAntwoord(); });
      if (fout instanceof GlimpFout && fout.netwerk && dienst.host) {
        voegActieToe(wacht, t('toegangTot', new URL(dienst.basis).host), async () => {
          const ok = await chrome.permissions.request({ origins: [dienst.host] }).catch(() => false);
          if (ok) { wacht.remove(); haalAntwoord(); }
        });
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
  const opKlembord = await kopieer(tekst);
  const q = encodeURIComponent(tekst);
  const metVraag = chat.voorinvullen && q.length <= MAX_ADRES_LENGTE;
  const adres = metVraag ? chat.adres(q) : chat.adres('');

  voegBerichtToe({ rol: 'gebruiker', tekst: vraag, mee });
  let uitleg;
  if (metVraag) uitleg = t('chatMetVraag', chat.naam);
  else if (opKlembord) uitleg = t('chatKlembord', chat.naam);
  else uitleg = t('chatGeenKlembord', chat.naam);
  if (chat.voorinvullen && !metVraag && opKlembord) uitleg += ' ' + t('teLangVoorAdres');
  const info = voegBerichtToe({ rol: 'ai', tekst: uitleg });
  info.querySelector('.bericht-wie').textContent = 'Glimp';
  voegActieToe(info, t('kopieerVraagPagina'), async (e) => {
    e.target.textContent = (await kopieer(tekst)) ? t('gekopieerd') : t('kopierenMislukt');
  });
  voegActieToe(info, t('lieverHier'), () => openInstellingen());
  await chrome.tabs.create({ url: adres, active: true });
}

async function toonVoorbeeld() {
  verbergMelding();
  const mog = mogelijkheden(inst);
  try {
    const { ctx, samen } = await verzamel(gekozen(), mog);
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

// ---------- vraagdeel bijwerken na wijziging instellingen ----------

function werkVraagdeelBij() {
  const mog = mogelijkheden(inst);
  for (const k of ['adres', 'selectie', 'tekst', 'beeld']) $('mee-' + k).checked = !!inst.meesturen[k];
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
  const dl = $('modellijst');
  dl.replaceChildren(...namen.map((n) => new Option(n, n)));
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
  inst = { ...concept, meesturen: inst.meesturen };
  await bewaar();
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
    status.textContent = t('sleutelWerkt', getal(namen.length));
  } catch (fout) {
    status.textContent = String(fout?.message || fout);
  }
}

// ---------- start ----------

async function start() {
  vertaal();
  await laadInstellingen();
  werkVraagdeelBij();
  werkPaginaregelBij();
  $('welkom').hidden = false;

  $('vraagformulier').addEventListener('submit', (e) => { e.preventDefault(); verstuur(); });
  $('vraag').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); verstuur(); }
  });
  for (const k of ['adres', 'selectie', 'tekst', 'beeld']) {
    $('mee-' + k).addEventListener('change', async (e) => { inst.meesturen[k] = e.target.checked; await bewaar(); });
  }
  $('knop-voorbeeld').addEventListener('click', toonVoorbeeld);
  $('knop-nieuw').addEventListener('click', () => {
    bezig?.abort();
    gesprek = [];
    $('gesprek').replaceChildren();
    $('welkom').hidden = false;
    verbergMelding();
    $('vraag').focus();
  });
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

  chrome.tabs.onActivated.addListener(werkPaginaregelBij);
  chrome.tabs.onUpdated.addListener((_id, info) => { if (info.title || info.status === 'complete') werkPaginaregelBij(); });
  chrome.permissions.onAdded?.addListener(werkPaginaregelBij);

  $('vraag').focus();
}

start();
