// Glimp, de web-app (voor iPhone, iPad, Android en elke browser zonder de extensie).
// Het gesprek en de instellingen komen uit ../extensie/paneel.js (één bron met het zijpaneel).
// Hier alleen wat anders is dan in de extensie:
//   - opslag in localStorage (alleen op dit toestel, in deze browser);
//   - de pagina komt niet uit een tabblad maar van de Glimp-knop (bladwijzer, via #glimp= in het adres)
//     of je plakt hem zelf; hij blijft alleen in sessionStorage (dit tabblad);
//   - in plaats van een schermafbeelding kies je zelf een afbeelding (bv. een schermafbeelding uit je foto's).
import { startPaneel, ToegangFout, kopieer } from '../extensie/paneel.js';
import { verkleinBlob } from '../extensie/beeld.js';
import { t, getal, TALEN, TAALNAMEN, webTaal } from '../extensie/taal.js';
import { bladwijzerCode, leesFragment, veiligAdres } from './bladwijzer.js';

const $ = (id) => document.getElementById(id);
const OPSLAG = 'glimp-instellingen';
const PAGINA = 'glimp-pagina';

// ---------- opslag ----------

function laad() {
  try { return JSON.parse(localStorage.getItem(OPSLAG) || 'null'); } catch { return null; }
}
function bewaar(inst) {
  localStorage.setItem(OPSLAG, JSON.stringify(inst)); // gooit een fout als opslaan niet mag; paneel.js meldt dat
}

// ---------- de pagina waar de vraag over gaat ----------

let pagina = leesSessie() || { titel: '', adres: '', selectie: '', tekst: '', tekstVolledig: 0, bron: '' };
let beeld = null; // { mime, base64, dataUrl } van de gekozen afbeelding

function leesSessie() {
  try { return JSON.parse(sessionStorage.getItem(PAGINA) || 'null'); } catch { return null; }
}
function bewaarSessie() {
  try { sessionStorage.setItem(PAGINA, JSON.stringify(pagina)); } catch { /* te groot of niet toegestaan: dan alleen in het geheugen */ }
}

function heeftPagina() {
  return !!(pagina.adres || pagina.tekst || pagina.selectie);
}

function vulPaginaVelden() {
  $('ctx-adres').value = pagina.adres || '';
  $('ctx-selectie').value = pagina.selectie || '';
  $('ctx-tekst').value = pagina.tekst || '';
  werkPaginaInfoBij();
}

function leesPaginaVelden() {
  const ruw = $('ctx-adres').value.trim();
  const adres = ruw ? (veiligAdres(ruw) || veiligAdres('https://' + ruw)) : '';
  const tekst = $('ctx-tekst').value.trim();
  const selectie = $('ctx-selectie').value.trim();
  const tekstAnders = tekst !== (pagina.tekst || '');
  const adresAnders = adres !== (pagina.adres || '');
  if (!tekstAnders && !adresAnders && selectie === (pagina.selectie || '')) return;
  pagina = {
    titel: adresAnders ? '' : pagina.titel, // titel hoort bij het oude adres
    adres,
    selectie,
    tekst,
    // Zelf getypt of geplakt: dan is wat er staat de hele tekst.
    tekstVolledig: tekstAnders ? tekst.length : Math.max(pagina.tekstVolledig || 0, tekst.length),
    bron: 'hand',
  };
  bewaarSessie();
  werkPaginaregelBij();
}

function werkPaginaInfoBij() {
  const info = [];
  if (pagina.bron === 'knop') info.push(t('appVanKnop'));
  if (pagina.tekst) {
    info.push(pagina.tekstVolledig > pagina.tekst.length
      ? t('samenTekstVan', getal(pagina.tekst.length), getal(pagina.tekstVolledig))
      : t('samenTekst', getal(pagina.tekst.length)));
  }
  $('ctx-info').textContent = info.join(' · ');
}

function werkPaginaregelBij() {
  const regel = $('pagina');
  if (!heeftPagina()) {
    regel.textContent = t('appGeenPagina');
    regel.title = '';
    return;
  }
  const naam = pagina.titel || pagina.adres || (pagina.tekst || pagina.selectie).slice(0, 80);
  regel.textContent = t('jeKijktNaar', naam);
  regel.title = pagina.adres || naam;
}

function toonPaginadeel(open) {
  $('paginadeel').hidden = !open;
  $('knop-pagina').setAttribute('aria-expanded', String(open));
  if (open) {
    $('hulp').hidden = true;
    vulPaginaVelden();
    $('paginadeel').scrollIntoView({ block: 'start' });
  }
}

// Gegevens van de Glimp-knop (of #adres=...) overnemen en meteen uit het adres halen,
// zodat ze niet in een gedeelde link of bladwijzer belanden.
function neemFragmentOver(api) {
  const nieuw = leesFragment(location.hash);
  if (!location.hash) return false;
  history.replaceState(null, '', location.pathname + location.search);
  if (!nieuw) return false;
  pagina = nieuw;
  bewaarSessie();
  beeld = null;
  werkBeeldBij(api);
  api?.nieuwGesprek();
  werkPaginaregelBij();
  if (!$('paginadeel').hidden) vulPaginaVelden();
  return true;
}

// ---------- afbeelding ----------

async function kiesBeeld(bestand, api) {
  if (!bestand) return;
  try {
    beeld = await verkleinBlob(bestand);
    api.inst.meesturen.beeld = true;
  } catch {
    beeld = null;
    api.toonMelding(t('appBeeldFout'));
  }
  werkBeeldBij(api);
}

function werkBeeldBij(api) {
  const vak = $('beeld-gekozen');
  vak.hidden = !beeld;
  if (beeld) $('beeld-klein').src = beeld.dataUrl;
  else $('beeld-klein').removeAttribute('src');
  $('kies-beeld').value = '';
  api?.werkVraagdeelBij();
}

// Na elke wijziging in het vraagdeel (paneel.js): het vinkje Afbeelding kan alleen aan als er een afbeelding is.
function naVraagdeel(mog, inst) {
  const vinkje = $('mee-beeld');
  vinkje.disabled = !mog.beelden || !beeld;
  vinkje.checked = !!beeld && mog.beelden && inst.meesturen.beeld !== false;
  $('kies-beeld-label').hidden = !mog.beelden;
  $('keuze-beeld').title = mog.beelden ? (beeld ? '' : t('appKiesEerst')) : mog.waaromGeenBeelden;
}

// ---------- verzamelen wat er meegaat ----------

async function verzamel(wat, mog) {
  if (!$('paginadeel').hidden) leesPaginaVelden();
  const max = mog.maxPaginaTekens;
  const ctx = {};
  const samen = [];
  if (wat.adres && (pagina.adres || pagina.titel)) {
    ctx.titel = pagina.titel;
    ctx.adres = pagina.adres;
    samen.push(t('samenAdres'));
  }
  if (wat.selectie && pagina.selectie) {
    ctx.selectie = pagina.selectie.slice(0, max);
    samen.push(t('samenSelectie', getal(ctx.selectie.length)));
  }
  if (wat.tekst && pagina.tekst) {
    ctx.tekst = pagina.tekst.slice(0, max);
    ctx.tekstVolledig = Math.max(pagina.tekstVolledig || 0, pagina.tekst.length);
    samen.push(ctx.tekstVolledig > ctx.tekst.length
      ? t('samenTekstVan', getal(ctx.tekst.length), getal(ctx.tekstVolledig))
      : t('samenTekst', getal(ctx.tekst.length)));
    if (!ctx.titel) ctx.titel = pagina.titel;
  }
  if (wat.beeld && mog.beelden && beeld) {
    ctx.beeld = beeld;
    samen.push(t('samenBeeld'));
  }
  if ((wat.adres || wat.selectie || wat.tekst) && !heeftPagina() && !ctx.beeld && !leegMagDoor) {
    // Eén keer zeggen dat er nog geen pagina is; daarna mag een losse vraag gewoon.
    leegMagDoor = true;
    throw new ToegangFout(t('appNogGeenPagina'));
  }
  return { ctx, samen };
}
let leegMagDoor = false;

// ---------- de eigen chat openen ----------

// Geeft false als de browser het nieuwe tabblad tegenhield (pop-upblokkering); paneel.js toont dan een knop.
async function openAdres(url) {
  let w = null;
  try { w = window.open(url, '_blank'); } catch { w = null; }
  if (w) { try { w.opener = null; } catch { /* andere site: geen toegang, prima */ } }
  return !!w;
}

// ---------- hulp: de Glimp-knop ----------

function toonHulp(open) {
  $('hulp').hidden = !open;
  if (open) {
    $('paginadeel').hidden = true;
    $('knop-pagina').setAttribute('aria-expanded', 'false');
    $('hulp').scrollIntoView({ block: 'start' });
  }
}

function zetBladwijzer() {
  const code = bladwijzerCode(new URL('./', location.href).href);
  $('bladwijzer-code').value = code;
  $('bladwijzer-link').href = code;
  $('knop-kopieer-bladwijzer').addEventListener('click', async () => {
    const ok = await kopieer(code);
    $('kopieer-status').textContent = ok ? t('appGekopieerdKnop') : t('kopierenMislukt');
    if (!ok) { $('hulp').querySelector('details').open = true; $('bladwijzer-code').select(); }
  });
  $('bladwijzer-link').addEventListener('click', (e) => {
    e.preventDefault();
    $('kopieer-status').textContent = t('appSleepMij');
  });
}

// ---------- taal ----------

function zetTaalkeuze() {
  const keuze = $('kies-taal');
  for (const taal of TALEN) keuze.add(new Option(TAALNAMEN[taal], taal));
  keuze.value = webTaal;
  keuze.addEventListener('change', () => {
    try { localStorage.setItem('glimp-taal', keuze.value); } catch { /* niet bewaard */ }
    // Opnieuw laden in de nieuwe taal; de pagina staat in sessionStorage en blijft dus staan.
    location.replace(location.pathname + '?taal=' + keuze.value);
  });
}

// ---------- start ----------

const telefoon = matchMedia('(pointer: coarse)').matches;
if (telefoon) $('toetsen-hint').hidden = true;

await startPaneel({
  laad,
  bewaar,
  verzamel,
  openAdres,
  // Nog geen pagina: knoppen om er een te geven.
  toegangKnoppen: () => [
    [t('appPaginaKnop'), () => toonPaginadeel(true)],
    [t('appGlimpKnop'), () => toonHulp(true)],
  ],
  enterVerstuurt: !telefoon,
  naVraagdeel,
  klaar(api) {
    zetBladwijzer();
    zetTaalkeuze();
    neemFragmentOver(api);
    werkPaginaregelBij();
    if (heeftPagina()) $('welkom').querySelector('[data-t="appWelkomPagina"]').hidden = true;

    window.addEventListener('hashchange', () => {
      if (neemFragmentOver(api)) $('welkom').querySelector('[data-t="appWelkomPagina"]').hidden = true;
    });
    $('knop-pagina').addEventListener('click', () => toonPaginadeel($('paginadeel').hidden));
    $('welkom-pagina').addEventListener('click', () => toonPaginadeel(true));
    $('knop-pagina-klaar').addEventListener('click', () => { leesPaginaVelden(); toonPaginadeel(false); leegMagDoor = false; $('vraag').focus(); });
    $('knop-pagina-wis').addEventListener('click', () => {
      pagina = { titel: '', adres: '', selectie: '', tekst: '', tekstVolledig: 0, bron: '' };
      bewaarSessie();
      vulPaginaVelden();
      werkPaginaregelBij();
    });
    $('knop-pagina-plak').addEventListener('click', async () => {
      let tekst = '';
      try { tekst = await navigator.clipboard.readText(); } catch { tekst = ''; }
      if (!tekst) { $('ctx-info').textContent = t('appPlakZelf'); $('ctx-tekst').focus(); return; }
      if (/^https?:\/\/\S+$/.test(tekst.trim()) && !$('ctx-adres').value) $('ctx-adres').value = tekst.trim();
      else $('ctx-tekst').value = tekst;
      leesPaginaVelden();
      werkPaginaInfoBij();
    });
    for (const id of ['ctx-adres', 'ctx-selectie', 'ctx-tekst']) $(id).addEventListener('change', () => { leesPaginaVelden(); werkPaginaInfoBij(); });
    for (const knop of document.querySelectorAll('[data-toon-hulp]')) knop.addEventListener('click', () => toonHulp(true));
    $('knop-sluit-hulp').addEventListener('click', () => toonHulp(false));

    $('kies-beeld').addEventListener('change', (e) => kiesBeeld(e.target.files?.[0], api));
    $('knop-beeld-weg').addEventListener('click', () => { beeld = null; werkBeeldBij(api); });
    $('knop-nieuw').addEventListener('click', () => { beeld = null; werkBeeldBij(api); });

    document.body.classList.remove('laden');
    // ?hulp in het adres (link vanaf de uitlegpagina): meteen de uitleg van de Glimp-knop tonen.
    if (new URLSearchParams(location.search).has('hulp')) toonHulp(true);
  },
});
