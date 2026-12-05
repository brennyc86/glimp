// Glimp, eenvoudige Markdown-weergave voor antwoorden.
// Bouwt DOM-knopen op (geen innerHTML), zodat tekst uit een antwoord nooit als HTML wordt uitgevoerd.
// Ondersteunt: alinea's, koppen, lijsten, citaten, codeblokken, tabellen, `code`, **vet**, *schuin*, [links](https://...).

export function toonMarkdown(tekst) {
  const fragment = document.createDocumentFragment();
  const regels = String(tekst ?? '').replace(/\r\n?/g, '\n').split('\n');
  let i = 0;
  while (i < regels.length) {
    const regel = regels[i];

    // codeblok
    const hek = regel.match(/^\s*(```|~~~)\s*([\w+-]*)\s*$/);
    if (hek) {
      const inhoud = [];
      i++;
      while (i < regels.length && !regels[i].trim().startsWith(hek[1])) inhoud.push(regels[i++]);
      i++;
      const pre = el('pre');
      const code = el('code', inhoud.join('\n'));
      if (hek[2]) code.dataset.taal = hek[2];
      pre.append(code);
      fragment.append(pre);
      continue;
    }

    if (!regel.trim()) { i++; continue; }

    // kop
    const kop = regel.match(/^\s*(#{1,6})\s+(.*)$/);
    if (kop) {
      const niveau = Math.min(6, kop[1].length + 2); // h3..h6: binnen het paneel blijven koppen bescheiden
      const h = el('h' + niveau);
      voegInlineToe(h, kop[2].replace(/\s*#+\s*$/, ''));
      fragment.append(h);
      i++;
      continue;
    }

    // tabel: kopregel + scheidingsregel
    if (regel.includes('|') && i + 1 < regels.length && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(regels[i + 1])) {
      const tabel = el('table');
      const cellen = (r) => r.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
      const thead = el('thead');
      const kopRij = el('tr');
      for (const c of cellen(regel)) { const th = el('th'); voegInlineToe(th, c); kopRij.append(th); }
      thead.append(kopRij);
      tabel.append(thead);
      const tbody = el('tbody');
      i += 2;
      while (i < regels.length && regels[i].includes('|') && regels[i].trim()) {
        const rij = el('tr');
        for (const c of cellen(regels[i])) { const td = el('td'); voegInlineToe(td, c); rij.append(td); }
        tbody.append(rij);
        i++;
      }
      tabel.append(tbody);
      const omhulsel = el('div');
      omhulsel.className = 'tabel';
      omhulsel.append(tabel);
      fragment.append(omhulsel);
      continue;
    }

    // lijst
    const lijstItem = /^\s*([-*+]|\d+[.)])\s+(.*)$/;
    if (lijstItem.test(regel)) {
      const geordend = /^\s*\d/.test(regel);
      const lijst = el(geordend ? 'ol' : 'ul');
      while (i < regels.length && lijstItem.test(regels[i]) && /^\s*\d/.test(regels[i]) === geordend) {
        const li = el('li');
        let inhoud = regels[i].match(lijstItem)[2];
        i++;
        // vervolgregels die ingesprongen zijn horen bij hetzelfde punt
        while (i < regels.length && /^\s{2,}\S/.test(regels[i]) && !lijstItem.test(regels[i])) inhoud += ' ' + regels[i++].trim();
        voegInlineToe(li, inhoud);
        lijst.append(li);
      }
      fragment.append(lijst);
      continue;
    }

    // citaat
    if (/^\s*>/.test(regel)) {
      const delen = [];
      while (i < regels.length && /^\s*>/.test(regels[i])) delen.push(regels[i++].replace(/^\s*>\s?/, ''));
      const bq = el('blockquote');
      voegInlineToe(bq, delen.join(' '));
      fragment.append(bq);
      continue;
    }

    // gewone alinea: regels tot een lege regel of een ander blok
    const delen = [];
    while (
      i < regels.length && regels[i].trim() &&
      !/^\s*(```|~~~|#{1,6}\s|>)/.test(regels[i]) && !lijstItem.test(regels[i])
    ) delen.push(regels[i++]);
    if (!delen.length) { delen.push(regels[i++]); }
    const p = el('p');
    delen.forEach((d, n) => {
      if (n > 0) p.append(document.createElement('br'));
      voegInlineToe(p, d);
    });
    fragment.append(p);
  }
  return fragment;
}

function el(naam, tekst) {
  const e = document.createElement(naam);
  if (tekst !== undefined) e.textContent = tekst;
  return e;
}

const INLINE = /(`+)([^`]+?)\1|\*\*([^*]+?)\*\*|__([^_]+?)__|\*([^*\s][^*]*?)\*|(?<![\w])_([^_\s][^_]*?)_(?![\w])|\[([^\]]+)\]\(([^)\s]+)\)|(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])/g;

function voegInlineToe(ouder, tekst) {
  let vanaf = 0;
  for (const m of tekst.matchAll(INLINE)) {
    if (m.index > vanaf) ouder.append(tekst.slice(vanaf, m.index));
    if (m[2] !== undefined) ouder.append(el('code', m[2]));
    else if (m[3] !== undefined || m[4] !== undefined) { const b = el('strong'); voegInlineToe(b, m[3] ?? m[4]); ouder.append(b); }
    else if (m[5] !== undefined || m[6] !== undefined) { const s = el('em'); voegInlineToe(s, m[5] ?? m[6]); ouder.append(s); }
    else if (m[7] !== undefined) ouder.append(link(m[7], m[8]));
    else if (m[9] !== undefined) ouder.append(link(m[9], m[9]));
    vanaf = m.index + m[0].length;
  }
  if (vanaf < tekst.length) ouder.append(tekst.slice(vanaf));
}

function link(tekst, adres) {
  let url;
  try { url = new URL(adres); } catch { return document.createTextNode(tekst); }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return document.createTextNode(tekst);
  const a = el('a', tekst);
  a.href = url.href;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  return a;
}
