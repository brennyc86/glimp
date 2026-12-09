// Glimp, de AI-diensten die je kunt koppelen en hoe Glimp met elk ervan praat.
// Alles gaat rechtstreeks van jouw browser naar de dienst die jij kiest, met jouw eigen sleutel.
// Er zit geen server van Glimp tussen.
import { t, getal } from './taal.js';

export const DIENSTEN = {
  vangnet: {
    naam: t('vangnetNaam'),
    kort: t('vangnetKort'),
    uitleg: t('vangnetUitleg'),
    api: false,
  },
  gemini: {
    naam: 'Google Gemini',
    kort: 'Gemini',
    uitleg: t('geminiUitleg'),
    api: true,
    soort: 'gemini',
    basis: 'https://generativelanguage.googleapis.com/v1beta',
    host: 'https://generativelanguage.googleapis.com/*',
    sleutelUrl: 'https://aistudio.google.com/apikey',
    sleutelHulp: t('geminiHulp'),
    // "-latest" wijst altijd naar het nieuwste Flash-model van Google; vaste namen zoals gemini-2.5-flash
    // verdwijnen na verloop van tijd (dan gaf Glimp 0.1 een 404).
    standaardModel: 'gemini-flash-latest',
    voorbeeldModellen: ['gemini-flash-latest', 'gemini-flash-lite-latest', 'gemini-2.5-flash', 'gemini-2.5-pro'],
  },
  claude: {
    naam: 'Anthropic Claude',
    kort: 'Claude',
    uitleg: t('claudeUitleg'),
    api: true,
    soort: 'anthropic',
    basis: 'https://api.anthropic.com/v1',
    host: 'https://api.anthropic.com/*',
    sleutelUrl: 'https://console.anthropic.com/settings/keys',
    sleutelHulp: t('claudeHulp'),
    standaardModel: 'claude-sonnet-4-5',
    voorbeeldModellen: ['claude-sonnet-4-5', 'claude-haiku-4-5', 'claude-opus-4-5'],
  },
  openai: {
    naam: 'OpenAI (ChatGPT)',
    kort: 'OpenAI',
    uitleg: t('openaiUitleg'),
    api: true,
    soort: 'openai',
    basis: 'https://api.openai.com/v1',
    host: 'https://api.openai.com/*',
    sleutelUrl: 'https://platform.openai.com/api-keys',
    sleutelHulp: t('openaiHulp'),
    standaardModel: 'gpt-5-mini',
    voorbeeldModellen: ['gpt-5-mini', 'gpt-5', 'gpt-4.1-mini', 'gpt-4o-mini'],
  },
  grok: {
    naam: 'xAI Grok',
    kort: 'Grok',
    uitleg: t('grokUitleg'),
    api: true,
    soort: 'openai',
    basis: 'https://api.x.ai/v1',
    host: 'https://api.x.ai/*',
    sleutelUrl: 'https://console.x.ai',
    sleutelHulp: t('grokHulp'),
    standaardModel: 'grok-4',
    voorbeeldModellen: ['grok-4', 'grok-4-fast-non-reasoning', 'grok-3-mini'],
  },
};

// Chats die Glimp kan openen als je geen sleutel gebruikt.
// "voorinvullen": de chat neemt de vraag over uit het adres (?q=). Anders plak je zelf (staat al op het klembord).
export const CHATS = {
  chatgpt: { naam: 'ChatGPT', adres: (q) => 'https://chatgpt.com/?q=' + q, voorinvullen: true },
  claude: { naam: 'Claude', adres: (q) => 'https://claude.ai/new?q=' + q, voorinvullen: true },
  gemini: { naam: 'Gemini', adres: () => 'https://gemini.google.com/app', voorinvullen: false },
  grok: { naam: 'Grok', adres: () => 'https://grok.com/', voorinvullen: false },
};

// Een adres met ?q= mag niet eindeloos lang zijn; daarboven alleen plakken.
export const MAX_ADRES_LENGTE = 7000;

export const STANDAARD_INSTELLINGEN = {
  dienst: 'vangnet',
  chat: 'chatgpt',
  sleutels: {},
  modellen: {},
  beelden: {}, // per dienst: 'auto' | 'ja' | 'nee'
  geminiLaag: 'gratis',
  meesturen: { adres: true, selectie: true, tekst: true, beeld: false },
  aiGezien: {}, // per dienst (of chat): de eenmalige uitleg "je praat met een AI" is gezien
};

// Voorkeur per dienst als het gekozen model niet (meer) bestaat: de eerste regel die iets oplevert wint,
// en binnen die regel de hoogste versie. Zo blijft Glimp werken als een dienst oude modellen opruimt.
const MODELVOORKEUR = {
  gemini: [/^gemini-flash-latest$/, /^gemini-\d+(\.\d+)?-flash$/, /^gemini-[\d.]+-flash(-\d+)?$/, /^gemini-.*flash(?!.*(image|tts|live|audio))/, /^gemini-/],
  claude: [/^claude-sonnet-\d/, /^claude-3-\d-sonnet/, /^claude-haiku-\d/, /^claude-/],
  openai: [/^gpt-5-mini$/, /^gpt-\d+(\.\d+)?-mini$/, /^gpt-4\.1-mini$/, /^gpt-4o-mini$/, /^gpt-/],
  grok: [/^grok-4$/, /^grok-\d+(\.\d+)?(-\d{4})?$/, /^grok-\d+(-\d+)?-fast(-non-reasoning)?$/, /^grok-\d/],
};

// Kiest uit een lijst met modelnamen (van "Modellen ophalen") een goed standaardmodel, of null.
export function kiesModel(dienstId, namen) {
  const lijst = (namen || []).filter((n) => !/preview|exp|image|tts|audio|realtime|search|vision|code/i.test(n) || /latest/.test(n));
  for (const regel of MODELVOORKEUR[dienstId] || []) {
    const passend = lijst.filter((n) => regel.test(n));
    // Anthropic geeft de lijst al op volgorde (nieuwste eerst) en heeft datums in de namen: neem de eerste.
    if (passend.length && dienstId === 'claude') return passend[0];
    if (passend.length) return passend.sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).at(-1);
  }
  return null;
}

// Zegt de dienst dat het model niet bestaat? (404 bij Gemini, Anthropic en OpenAI; xAI geeft soms 400.)
export function isModelWeg(fout) {
  if (!(fout instanceof GlimpFout)) return false;
  if (fout.status === 404) return true;
  return fout.status === 400 && /model/i.test(fout.apiBericht || '') && /not (be )?found|does not exist|not exist|unknown|invalid model|no such/i.test(fout.apiBericht || '');
}

// Kan dit model beelden (schermafbeeldingen) bekijken? Een gok op naam; in de instellingen kun je het overschrijven.
export function modelKanBeelden(dienstId, model) {
  const m = String(model || '').toLowerCase();
  switch (dienstId) {
    case 'gemini':
      return !/embedding|aqa|tts|imagen|veo/.test(m);
    case 'claude':
      return !/claude-(instant|2)/.test(m);
    case 'openai':
      if (/gpt-3\.5|davinci|babbage|embedding|tts|whisper|o1-mini|o3-mini/.test(m)) return false;
      return /gpt-4o|gpt-4\.1|gpt-4-turbo|gpt-5|chatgpt|^o\d/.test(m);
    case 'grok':
      if (/vision/.test(m)) return true;
      if (/grok-[23](?!\d)|mini|code/.test(m)) return false;
      return /grok-4|grok-5/.test(m);
    default:
      return false;
  }
}

// Wat kan Glimp met deze koppeling? Dit bepaalt welke keuzes in het zijpaneel aan staan.
export function mogelijkheden(inst) {
  const id = inst.dienst;
  const dienst = DIENSTEN[id] || DIENSTEN.vangnet;
  if (!dienst.api) {
    const chat = CHATS[inst.chat] || CHATS.chatgpt;
    return {
      beelden: false,
      waaromGeenBeelden: t('waaromVangnet'),
      maxPaginaTekens: 12000,
      gesprek: false,
      antwoordInPaneel: false,
      punten: [
        t('kanEigenTabblad', chat.naam),
        chat.voorinvullen ? t('kanKlaar') : t('kanKlembord'),
        t('kanTekstOngeveer', getal(12000)),
        t('kanGeenBeeld'),
      ],
    };
  }
  const model = inst.modellen?.[id] || dienst.standaardModel;
  const keuze = inst.beelden?.[id] || 'auto';
  const beelden = keuze === 'ja' ? true : keuze === 'nee' ? false : modelKanBeelden(id, model);
  const gratisGemini = id === 'gemini' && inst.geminiLaag !== 'betaald';
  const maxPaginaTekens = gratisGemini ? 30000 : 150000;
  const punten = [
    t('kanInPaneel'),
    t('kanDoorvragen'),
    t('kanTekst', getal(maxPaginaTekens)),
    beelden ? t('kanBeeld') : t('kanGeenBeeldModel'),
  ];
  if (gratisGemini) {
    punten.push(t('kanGratisLaag'));
    punten.push(t('kanGoogleGebruik'));
  }
  return {
    beelden,
    waaromGeenBeelden: beelden ? '' : t('waaromModel'),
    maxPaginaTekens,
    gesprek: true,
    antwoordInPaneel: true,
    model,
    punten,
  };
}

export const SYSTEEMTEKST = t('systeemtekst');

// Maakt van een vraag + gelezen pagina-inhoud één tekst.
export function bouwBericht(vraag, ctx) {
  const delen = [];
  if (ctx) {
    const kop = [];
    if (ctx.titel) kop.push(t('ctxTitel') + ': ' + ctx.titel);
    if (ctx.adres) kop.push(t('ctxAdres') + ': ' + ctx.adres);
    if (kop.length) delen.push(kop.join('\n'));
    if (ctx.selectie) delen.push(t('ctxSelectie') + ':\n"""\n' + ctx.selectie + '\n"""');
    if (ctx.tekst) {
      const ingekort = ctx.tekstVolledig > ctx.tekst.length
        ? ' ' + t('ctxIngekort', ctx.tekst.length, ctx.tekstVolledig)
        : '';
      delen.push(t('ctxTekst') + ingekort + ':\n"""\n' + ctx.tekst + '\n"""');
    }
    if (ctx.beeld) delen.push(t('ctxBeeld'));
  }
  if (delen.length) {
    return '--- ' + t('ctxBegin') + ' ---\n' + delen.join('\n\n') + '\n--- ' + t('ctxEinde') + ' ---\n\n' + t('ctxVraag') + ': ' + vraag;
  }
  return vraag;
}

export class GlimpFout extends Error {
  constructor(bericht, { status = 0, netwerk = false, apiBericht = '' } = {}) {
    super(bericht);
    this.status = status;
    this.netwerk = netwerk;
    this.apiBericht = apiBericht;
  }
}

// gesprek: [{ rol: 'gebruiker' | 'ai', tekst, beeld?: { mime, base64 } }]
export async function vraagAan(inst, gesprek, signaal) {
  const id = inst.dienst;
  const dienst = DIENSTEN[id];
  if (!dienst?.api) throw new GlimpFout(t('geenApi'));
  const sleutel = (inst.sleutels?.[id] || '').trim();
  if (!sleutel) throw new GlimpFout(t('geenSleutel', dienst.kort));
  const model = inst.modellen?.[id] || dienst.standaardModel;

  // Alleen het laatste bericht houdt zijn schermafbeelding; oudere beelden laten we weg om tokens te sparen.
  const laatste = gesprek.length - 1;
  const beurten = gesprek.map((b, n) => ({ ...b, beeld: n === laatste ? b.beeld : undefined }));

  if (dienst.soort === 'gemini') return vraagGemini(dienst, sleutel, model, beurten, signaal);
  if (dienst.soort === 'anthropic') return vraagAnthropic(dienst, sleutel, model, beurten, signaal);
  return vraagOpenAI(dienst, sleutel, model, beurten, signaal);
}

async function vraagGemini(dienst, sleutel, model, beurten, signaal) {
  const lichaam = {
    systemInstruction: { parts: [{ text: SYSTEEMTEKST }] },
    contents: beurten.map((b) => ({
      role: b.rol === 'ai' ? 'model' : 'user',
      parts: [
        { text: b.tekst },
        ...(b.beeld ? [{ inline_data: { mime_type: b.beeld.mime, data: b.beeld.base64 } }] : []),
      ],
    })),
  };
  const data = await haal(dienst, `${dienst.basis}/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': sleutel },
    body: JSON.stringify(lichaam),
    signal: signaal,
  });
  const kandidaat = data?.candidates?.[0];
  const tekst = (kandidaat?.content?.parts || []).map((p) => p.text || '').join('').trim();
  if (!tekst) {
    const reden = kandidaat?.finishReason || data?.promptFeedback?.blockReason;
    throw new GlimpFout(reden ? t('geminiGeenAntwoordReden', reden) : t('geminiGeenAntwoord'));
  }
  return tekst;
}

async function vraagOpenAI(dienst, sleutel, model, beurten, signaal) {
  const berichten = [{ role: 'system', content: SYSTEEMTEKST }];
  for (const b of beurten) {
    if (b.rol === 'ai') berichten.push({ role: 'assistant', content: b.tekst });
    else if (b.beeld) {
      berichten.push({
        role: 'user',
        content: [
          { type: 'text', text: b.tekst },
          { type: 'image_url', image_url: { url: `data:${b.beeld.mime};base64,${b.beeld.base64}` } },
        ],
      });
    } else berichten.push({ role: 'user', content: b.tekst });
  }
  const data = await haal(dienst, `${dienst.basis}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + sleutel },
    body: JSON.stringify({ model, messages: berichten }),
    signal: signaal,
  });
  const inhoud = data?.choices?.[0]?.message?.content;
  const tekst = Array.isArray(inhoud) ? inhoud.map((d) => d.text || '').join('') : String(inhoud || '');
  if (!tekst.trim()) throw new GlimpFout(t('leegAntwoord', dienst.kort));
  return tekst.trim();
}

function anthropicKoppen(sleutel) {
  return {
    'content-type': 'application/json',
    'x-api-key': sleutel,
    'anthropic-version': '2023-06-01',
    // Nodig omdat Glimp rechtstreeks vanuit de browser praat (er is geen eigen server); de sleutel blijft van jou.
    'anthropic-dangerous-direct-browser-access': 'true',
  };
}

async function vraagAnthropic(dienst, sleutel, model, beurten, signaal) {
  const berichten = beurten.map((b) => ({
    role: b.rol === 'ai' ? 'assistant' : 'user',
    content: [
      ...(b.beeld ? [{ type: 'image', source: { type: 'base64', media_type: b.beeld.mime, data: b.beeld.base64 } }] : []),
      { type: 'text', text: b.tekst },
    ],
  }));
  const data = await haal(dienst, `${dienst.basis}/messages`, {
    method: 'POST',
    headers: anthropicKoppen(sleutel),
    body: JSON.stringify({ model, max_tokens: 2048, system: SYSTEEMTEKST, messages: berichten }),
    signal: signaal,
  });
  const tekst = (data?.content || []).filter((d) => d.type === 'text').map((d) => d.text).join('').trim();
  if (!tekst) throw new GlimpFout(t('leegAntwoord', 'Claude'));
  return tekst;
}

// Haalt de lijst met modellen op. Werkt meteen ook als test of de sleutel klopt.
export async function haalModellen(dienstId, sleutel) {
  const dienst = DIENSTEN[dienstId];
  if (!dienst?.api) return [];
  sleutel = String(sleutel || '').trim();
  if (!sleutel) throw new GlimpFout(t('vulSleutelIn'));
  if (dienst.soort === 'gemini') {
    const data = await haal(dienst, `${dienst.basis}/models?pageSize=200`, { headers: { 'x-goog-api-key': sleutel } });
    return (data?.models || [])
      .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map((m) => String(m.name || '').replace(/^models\//, ''))
      .filter((n) => n.startsWith('gemini'))
      .sort();
  }
  if (dienst.soort === 'anthropic') {
    const data = await haal(dienst, `${dienst.basis}/models?limit=100`, { headers: anthropicKoppen(sleutel) });
    return (data?.data || []).map((m) => m.id).filter(Boolean);
  }
  const data = await haal(dienst, `${dienst.basis}/models`, { headers: { authorization: 'Bearer ' + sleutel } });
  return (data?.data || [])
    .map((m) => m.id)
    .filter((n) => n && !/embedding|tts|whisper|dall-e|moderation|audio|realtime|transcribe|image|imagine|davinci|babbage|search|computer-use/.test(n))
    .sort();
}

async function haal(dienst, adres, opties) {
  let antwoord;
  try {
    antwoord = await fetch(adres, opties);
  } catch (fout) {
    if (fout?.name === 'AbortError') throw fout;
    throw new GlimpFout(
      t('nietBereikt', dienst.kort, new URL(dienst.basis).host),
      { netwerk: true },
    );
  }
  let data = null;
  const ruw = await antwoord.text();
  try { data = ruw ? JSON.parse(ruw) : null; } catch { data = null; }
  if (antwoord.ok) return data;

  const apiBericht = data?.error?.message || data?.message || (typeof data?.error === 'string' ? data.error : '') || ruw.slice(0, 300);
  const s = antwoord.status;
  let uitleg;
  if (s === 401 || s === 403) uitleg = t('fout401', dienst.kort);
  else if (s === 404) uitleg = t('fout404', dienst.kort, t('modellenOphalen'));
  else if (s === 429) uitleg = t('fout429', dienst.kort);
  else if (s === 400 && /api key|api_key/i.test(apiBericht)) uitleg = t('fout400', dienst.kort);
  else if (s >= 500) uitleg = t('fout500', dienst.kort);
  else uitleg = t('foutAnders', dienst.kort, s);
  throw new GlimpFout(uitleg + (apiBericht ? '\n\n' + t('meldingVan', dienst.kort, apiBericht) : ''), { status: s, apiBericht });
}
