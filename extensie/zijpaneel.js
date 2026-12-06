// Glimp, het zijpaneel van de extensie: alles wat met tabbladen, toegang en chrome.storage te maken heeft.
// Het gesprek en de instellingen zelf staan in paneel.js (gedeeld met de web-app).
import { startPaneel, ToegangFout } from './paneel.js';
import { verkleinDataUrl } from './beeld.js';
import { t, getal } from './taal.js';

const $ = (id) => document.getElementById(id);

// Voor testen en een los venster: zijpaneel.html?tab=123 kijkt naar dat ene tabblad.
const vasteTab = Number(new URLSearchParams(location.search).get('tab')) || null;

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
// (Dezelfde regels staan, ingekort, in de Safari-knop: app/bladwijzer.js.)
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
  return verkleinDataUrl(dataUrl);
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

// ---------- start ----------

startPaneel({
  laad: async () => (await chrome.storage.local.get('instellingen')).instellingen || null,
  bewaar: (inst) => chrome.storage.local.set({ instellingen: inst }),
  verzamel,
  openAdres: async (url) => { await chrome.tabs.create({ url, active: true }); return true; },
  toegangKnoppen: (_fout, opnieuw) => [[t('blijvendToegang'), async () => {
    const ok = await chrome.permissions.request({ origins: ['<all_urls>'] }).catch(() => false);
    if (ok) { werkPaginaregelBij(); opnieuw(); }
  }]],
  netwerkKnop: (dienst, opnieuw) => (dienst.host
    ? [t('toegangTot', new URL(dienst.basis).host), async () => {
      const ok = await chrome.permissions.request({ origins: [dienst.host] }).catch(() => false);
      if (ok) opnieuw();
    }]
    : null),
  klaar: () => {
    werkPaginaregelBij();
    chrome.tabs.onActivated.addListener(werkPaginaregelBij);
    chrome.tabs.onUpdated.addListener((_id, info) => { if (info.title || info.status === 'complete') werkPaginaregelBij(); });
    chrome.permissions.onAdded?.addListener(werkPaginaregelBij);
    $('vraag').focus();
  },
});
