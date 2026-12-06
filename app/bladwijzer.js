// Glimp, de "Glimp-knop": een bladwijzer (bookmarklet) voor Safari en andere browsers zonder extensies.
// Gebruikt door de web-app (app/app.js) en de uitlegpagina (index.html).
//
// Wat de knop doet, op de pagina waar je op tikt:
//   - leest titel, adres, geselecteerde tekst en de zichtbare tekst (bij een duidelijke hoofdinhoud alleen die,
//     zelfde regels als de extensie in zijpaneel.js), ingekort tot MAX tekens;
//   - opent de web-app met die gegevens achter #glimp= in het adres. Het deel na # stuurt een browser nooit
//     naar een server: de gegevens gaan van de pagina rechtstreeks naar de app in je eigen browser.
//   - Is het adres te lang (heel lange pagina's, veel niet-Latijnse tekens), dan kort de knop de tekst verder in.
// Er wordt geen script van buiten geladen; alles staat in de bladwijzer zelf.

export const MAX_TEKENS = 20000;
export const MAX_ADRES = 60000;

// Deze functie wordt als tekst in de bladwijzer gezet en draait in de bekeken pagina.
// Daarom: geen // commentaar, elke regel eindigt op ; { of }, en geen # of % in de code.
function glimpKnop(APP, MAX, MAXADRES) {
  var schoon = function (x) {
    return String(x || '').replace(/[ \t ]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  };
  var sel = '';
  try { sel = schoon(window.getSelection()); } catch (e) { sel = ''; }
  var lijf = document.body ? document.body.innerText || '' : '';
  var bron = lijf;
  var kand = Array.prototype.map.call(document.querySelectorAll('main,article,[role=main]'), function (e) { return e.innerText || ''; });
  kand.sort(function (a, b) { return b.length - a.length; });
  if (kand[0] && kand[0].length > 400 && kand[0].length > lijf.length * 0.25) { bron = kand[0]; }
  var tekst = schoon(bron);
  var d = { v: 1, t: String(document.title || '').slice(0, 300), u: location.href, s: sel.slice(0, MAX), x: tekst.slice(0, MAX), n: tekst.length };
  var adres = '';
  for (var i = 0; i < 20; i++) {
    adres = APP + '\x23glimp=' + encodeURIComponent(JSON.stringify(d));
    if (adres.length <= MAXADRES) { break; }
    if (d.x.length > 200) { d.x = d.x.slice(0, Math.floor(d.x.length * 0.7)); } else { d.s = d.s.slice(0, Math.floor(d.s.length * 0.5)); }
  }
  var w = null;
  try { w = window.open(adres, 'glimp'); } catch (e) { w = null; }
  if (!w) { location.href = adres; }
}

// De code voor in de bladwijzer: "javascript:..." met alles wat in een adres lastig is %-gecodeerd
// (de browser decodeert het weer voordat hij de code uitvoert).
export function bladwijzerCode(appAdres) {
  const bron = String(glimpKnop).replace(/\n\s*/g, '');
  const code = `(${bron})(${JSON.stringify(appAdres)},${MAX_TEKENS},${MAX_ADRES});void 0`;
  return 'javascript:' + encodeURIComponent(code);
}

// Leest wat de knop (of een ander hulpmiddel) achter # heeft meegegeven. Geeft null als er niets is.
// Vormen: #glimp=<JSON>  (de Glimp-knop)  of  #adres=...&titel=...&tekst=...&selectie=...  (eenvoudig, bv. voor een Opdracht).
export function leesFragment(hash) {
  const h = String(hash || '');
  const tekst = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
  try {
    if (h.startsWith('#glimp=')) {
      const d = JSON.parse(decodeURIComponent(h.slice(7)));
      if (!d || typeof d !== 'object') return null;
      const x = tekst(d.x, 200000);
      return {
        titel: tekst(d.t, 500),
        adres: veiligAdres(d.u),
        selectie: tekst(d.s, 200000),
        tekst: x,
        tekstVolledig: Math.max(Number(d.n) || 0, x.length),
        bron: 'knop',
      };
    }
    const p = new URLSearchParams(h.replace(/^#/, ''));
    if (p.has('adres') || p.has('tekst') || p.has('selectie')) {
      const x = tekst(p.get('tekst'), 200000);
      return {
        titel: tekst(p.get('titel'), 500),
        adres: veiligAdres(p.get('adres')),
        selectie: tekst(p.get('selectie'), 200000),
        tekst: x,
        tekstVolledig: x.length,
        bron: 'adres',
      };
    }
  } catch {
    return null;
  }
  return null;
}

// Alleen http(s)-adressen overnemen; de rest (javascript:, data: ...) niet.
export function veiligAdres(u) {
  try {
    const url = new URL(String(u || ''));
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : '';
  } catch {
    return '';
  }
}
