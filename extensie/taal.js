// Glimp, talen. De teksten staan in _locales/<taal>/messages.json.
//
// In de extensie kiest de browser de taal (Chrome: de taal van de browser zelf) via chrome.i18n; ontbreekt een taal,
// dan valt Chrome terug op Nederlands (default_locale).
// In de web-app (gewone webpagina, geen chrome.i18n) laadt dit bestand zelf dezelfde messages.json-bestanden.
// De taal is dan: ?taal=xx in het adres, anders de eerdere keuze (localStorage "glimp-taal", gedeeld met de
// uitlegpagina), anders de taal van de browser, anders Nederlands. Een pagina kan met
// <meta name="glimp-teksten" content="./_locales/"> een extra map opgeven waarvan de teksten voorgaan
// (zo heeft de web-app eigen teksten en kan hij een paar extensieteksten anders zeggen).
//
// In de HTML:  data-t="sleutel"            -> tekst van het element
//              data-t-title / data-t-aria-label / data-t-placeholder / data-t-alt="sleutel" -> dat attribuut
//              kinderen met data-deel komen op de plek van $1, $2 ... in de tekst (zo blijven <em>, knoppen enz. echte elementen).

export const TALEN = ['nl', 'en', 'de', 'fr', 'es', 'it'];
export const TAALNAMEN = { nl: 'Nederlands', en: 'English', de: 'Deutsch', fr: 'Français', es: 'Español', it: 'Italiano' };

const extensie = globalThis.chrome?.i18n?.getMessage ? globalThis.chrome.i18n : null;
let tabel = null;

// Welke taal de web-app gebruikt (in de extensie: null, daar kiest de browser).
export const webTaal = extensie ? null : kiesWebTaal();
if (!extensie) tabel = await laadTabel(webTaal);

function kiesWebTaal() {
  const geldig = (t) => (TALEN.includes(t) ? t : null);
  const gevraagd = geldig(String(new URLSearchParams(location.search).get('taal') || '').toLowerCase());
  if (gevraagd) return gevraagd;
  try {
    const bewaard = geldig(localStorage.getItem('glimp-taal'));
    if (bewaard) return bewaard;
  } catch { /* geen opslag */ }
  for (const t of navigator.languages?.length ? navigator.languages : [navigator.language || '']) {
    const kort = geldig(String(t).toLowerCase().split('-')[0]);
    if (kort) return kort;
  }
  return 'nl';
}

async function laadTabel(taal) {
  const haal = (url) => fetch(url).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  const extra = document.querySelector('meta[name="glimp-teksten"]')?.content;
  const bronnen = [];
  for (const t of taal === 'nl' ? ['nl'] : ['nl', taal]) {
    // Nederlands eerst als ondergrond: ontbreekt er iets in een vertaling, dan staat er Nederlands in plaats van een sleutel.
    bronnen.push(new URL(`./_locales/${t}/messages.json`, import.meta.url));
    if (extra) bronnen.push(new URL(`${extra}${t}/messages.json`, document.baseURI));
  }
  const delen = await Promise.all(bronnen.map(haal));
  return Object.assign({}, ...delen);
}

function webBericht(sleutel, vervang) {
  if (sleutel === '@@bidi_dir') return 'ltr';
  const m = tabel?.[sleutel]?.message;
  if (m == null) return '';
  // Zelfde regels als chrome.i18n: $1..$9 = invulling, $$ = een dollarteken.
  return m.replace(/\$(\$|\d)/g, (_, x) => (x === '$' ? '$' : (vervang[Number(x) - 1] ?? '')));
}

// Vertaalde tekst; $1, $2 ... worden vervangen door de extra argumenten.
export function t(sleutel, ...vervang) {
  const v = vervang.map(String);
  return (extensie ? extensie.getMessage(sleutel, v) : webBericht(sleutel, v)) || sleutel;
}

// Taal waarin de teksten echt staan (bv. "en-GB" of "nl"), ook voor getallen.
export const TAAL = t('taalcode');

export const getal = (n) => Number(n).toLocaleString(TAAL);

const MERK = '\uE000'; // teken uit het privégebied: komt nooit in een echte tekst voor

export function vertaal(wortel = document) {
  // Van binnen naar buiten, zodat een deel (bv. <em data-t>) al vertaald is voordat het in zijn ouder komt.
  for (const el of [...wortel.querySelectorAll('[data-t]')].reverse()) {
    const delen = [...el.children].filter((k) => k.hasAttribute('data-deel'));
    if (!delen.length) {
      el.textContent = t(el.dataset.t);
      continue;
    }
    const tekst = t(el.dataset.t, ...delen.map((_, i) => MERK + (i + 1) + MERK));
    const stukken = tekst.split(new RegExp(MERK + '(\\d)' + MERK));
    el.replaceChildren(...stukken.map((s, i) => (i % 2 ? delen[Number(s) - 1] : document.createTextNode(s))));
  }
  for (const attr of ['title', 'aria-label', 'placeholder', 'alt']) {
    for (const el of wortel.querySelectorAll(`[data-t-${attr}]`)) el.setAttribute(attr, t(el.getAttribute(`data-t-${attr}`)));
  }
  for (const sjabloon of wortel.querySelectorAll('template')) vertaal(sjabloon.content);
  if (wortel === document) {
    document.documentElement.lang = TAAL;
    document.documentElement.dir = t('@@bidi_dir');
  }
}
