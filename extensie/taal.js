// Glimp, talen. De teksten staan in _locales/<taal>/messages.json; de browser kiest de taal
// (Chrome: de taal van de browser zelf). Ontbreekt een taal, dan valt Chrome terug op Nederlands (default_locale).
//
// In de HTML:  data-t="sleutel"            -> tekst van het element
//              data-t-title / data-t-aria-label / data-t-placeholder / data-t-alt="sleutel" -> dat attribuut
//              kinderen met data-deel komen op de plek van $1, $2 ... in de tekst (zo blijven <em>, knoppen enz. echte elementen).

// Vertaalde tekst; $1, $2 ... worden vervangen door de extra argumenten.
export function t(sleutel, ...vervang) {
  return chrome.i18n.getMessage(sleutel, vervang.map(String)) || sleutel;
}

// Taal waarin de teksten echt staan (bv. "en-GB" of "nl"), ook voor getallen.
export const TAAL = t('taalcode');

export const getal = (n) => Number(n).toLocaleString(TAAL);

const MERK = '';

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
