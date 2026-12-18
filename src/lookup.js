// Wine lookup for the add-wine form.
// Claude: fills the gaps from typed text and/or a label photo,
//    using the person's own API key saved on this device only.
import { TYPES, BODIES } from './wine.js'

export const AI_KEY = 'mc-ai-key'
export const aiKey = () => localStorage.getItem(AI_KEY) || ''

const clean = s => String(s || '').replace(/\s+/g, ' ').trim()


const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['found', 'name', 'producer', 'vintage', 'type', 'grape', 'country', 'region', 'body', 'drinkFrom', 'drinkBy', 'tastingNote'],
  properties: {
    found: { type: 'boolean', description: 'false if this does not look like a wine' },
    name: { type: 'string' },
    producer: { type: 'string' },
    vintage: { type: 'string', description: 'four-digit year, or empty if non-vintage or unknown' },
    type: { type: 'string', enum: TYPES },
    grape: { type: 'string', description: 'grape or grapes, comma separated' },
    country: { type: 'string' },
    region: { type: 'string', description: 'appellation or region, e.g. Rioja, Barolo, Marlborough' },
    body: { type: 'string', enum: [...BODIES, ''] },
    drinkFrom: { type: 'string', description: 'year it starts drinking well, or empty' },
    drinkBy: { type: 'string', description: 'last good year to drink it, or empty' },
    tastingNote: { type: 'string', description: 'one or two short sentences on how it typically tastes' },
  },
}

const PROMPT = `You help fill in a wine cellar app. From the label photo and/or the text given, identify the wine.
Read what is printed on the label first; use your wine knowledge only to fill what the label leaves out (grape, region, body, drinking window, a typical tasting note).
Leave a field as an empty string when you cannot tell. Keep the wine name short, as a shop would list it (without the producer or vintage).
Set found to false if the image or text is not a wine.`

const toB64 = blob => new Promise((ok, no) => {
  const r = new FileReader()
  r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = no; r.readAsDataURL(blob)
})

// One request at a time: a new Claude account has a low per-minute limit, and the photo, notes,
// style and vintage requests used to fire together and get turned away.
let chain = Promise.resolve()
function ask(opts) { const p = chain.then(() => askNow(opts)); chain = p.catch(() => {}); return p }
function readJson(res) {
  const blocks = res.content
  const lastTool = blocks.map(b => b.type).lastIndexOf('web_search_tool_result')
  const tail = blocks.slice(lastTool + 1).filter(b => b.type === 'text').map(b => b.text).join('')
  for (const t of [tail, blocks.filter(b => b.type === 'text').map(b => b.text).slice(-1)[0] || '']) { try { return JSON.parse(t) } catch {} }
  const all = blocks.filter(b => b.type === 'text').map(b => b.text).join('')
  const a = all.indexOf('{'), z = all.lastIndexOf('}')
  if (a >= 0 && z > a) { try { return JSON.parse(all.slice(a, z + 1)) } catch {} }
  throw new Error('The AI answer was cut off. Try again.')
}
async function askNow({ system, content, schema, effort = 'low', tools }) {
  const key = aiKey()
  if (!key) throw Object.assign(new Error('Add your AI key in Account first.'), { code: 'nokey' })
  // The key belongs to the person using the app and never leaves their device except to Anthropic.
  const { default: Anthropic } = await import('@anthropic-ai/sdk')
  const client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true, maxRetries: 4 })
  const messages = [{ role: 'user', content }]
  const send = (withTools) => client.beta.messages.create({
    model: 'claude-opus-5-5',
    max_tokens: tools ? 16000 : 6000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort, format: { type: 'json_schema', schema } },
    system,
    ...(withTools && tools ? { tools } : {}),
    messages,
  })
  let res, useTools = !!tools
  try {
    try { res = await send(useTools) } catch (e) {
      // If web search is switched off for this key's organization, write the notes without it.
      if (useTools && e instanceof Anthropic.BadRequestError) { useTools = false; res = await send(false) } else throw e
    }
    // A long web-search turn can pause; send it back unchanged so it carries on (at most 4 times).
    for (let i = 0; i < 4 && res.stop_reason === 'pause_turn'; i++) {
      messages.push({ role: 'assistant', content: res.content })
      res = await send(useTools)
    }
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new Error('That AI key was not accepted. Check it in Account.')
    if (e instanceof Anthropic.PermissionDeniedError) throw new Error('That AI key is not allowed to do this.')
    if (e instanceof Anthropic.RateLimitError) throw new Error('Too many tries just now. Wait a minute and try again.')
    if (e instanceof Anthropic.APIConnectionError) throw new Error('Could not reach the AI. Check your internet.')
    if (e instanceof Anthropic.APIError) throw new Error(`The AI had a problem (${e.status || 'error'}). Try again.`)
    throw e
  }
  if (res.stop_reason === 'pause_turn') throw new Error('The AI took too long. Try again later.')
  if (res.stop_reason === 'refusal') throw new Error('The AI could not help with this one.')
  if (res.stop_reason === 'max_tokens') throw new Error('The AI answer was cut off. Try again.')
  return readJson(res)
}

export async function aiFill({ text = '', image = null }) {
  const content = []
  if (image) content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: await toB64(image) } })
  content.push({ type: 'text', text: text ? `What I know so far: ${text}` : 'Identify this wine.' })
  const d = await ask({ system: PROMPT, content, schema: SCHEMA })
  if (!d.found) throw new Error('That does not look like a wine label. Try a clearer photo.')
  const yr = s => (/^\d{4}$/.test(clean(s)) ? clean(s) : '')
  return {
    name: clean(d.name), producer: clean(d.producer), vintage: yr(d.vintage),
    type: TYPES.includes(d.type) ? d.type : '', grape: clean(d.grape), country: clean(d.country),
    region: clean(d.region).replace(new RegExp(',\\s*' + clean(d.country).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'i'), ''), body: BODIES.includes(d.body) ? d.body : '',
    drinkFrom: yr(d.drinkFrom), drinkBy: yr(d.drinkBy), tastingNote: clean(d.tastingNote),
  }
}

// ---------- deeper notes for the bottle page ----------
const DEEP = {
  type: 'object',
  additionalProperties: false,
  required: ['tasting', 'information', 'palate', 'pairing', 'serving', 'compare', 'winemaker', 'website', 'region', 'lat', 'lon', 'drinkFrom', 'drinkBy'],
  properties: {
    tasting: { type: 'string', description: 'one or two sentences: how this wine typically smells and tastes (fruit, structure, finish)' },
    information: { type: 'string', description: '2-3 sentences: the appellation and its rules or rank, the style, and what the vintage was like' },
    palate: { type: 'string', description: '2-3 sentences: how it tastes and evolves in the glass, written for this drinker' },
    pairing: { type: 'string', description: 'two or three specific dishes, as a short phrase' },
    serving: { type: 'string', description: 'temperature, decanting and glass, as a short phrase' },
    compare: { type: 'string', description: '1-2 sentences: where it sits against the other wines in this cellar, naming one or two of them' },
    winemaker: { type: 'string', description: '3-4 sentences about the producer or estate: who, history, vineyards, approach. Do not invent names or dates you are unsure of' },
    website: { type: 'string', description: "the winery's official website (https://...), or empty if you did not find it" },
    region: { type: 'string', description: '2 sentences about the region: climate, soils, what it is known for' },
    lat: { type: 'number', description: 'latitude of the wine region centre' },
    lon: { type: 'number', description: 'longitude of the wine region centre' },
    drinkFrom: { type: 'integer', description: 'first year this exact vintage is at its best to drink, or 0 if unsure' },
    drinkBy: { type: 'integer', description: 'last year this exact vintage is at its best to drink, or 0 if unsure' },
  },
}
const DEEP_PROMPT = `You write the notes on one bottle's page in a personal wine cellar app. The tone is calm, knowledgeable and concise, like a good sommelier. Plain text only, no markdown. Search the web first: look for the winery's own website, and the wine on shop or critic pages, so the winemaker story and facts are right. Be accurate: if you cannot confirm a fact about a small producer, say what is typical of the region instead of making it up. Your final answer is only the JSON.`

export async function aiDeepen(w, wines, profile = '') {
  const fmt = x => [x.producer, x.name, x.vintage].filter(Boolean).join(' ') + (x.rating > 0 ? ` (scored ${x.rating}/10)` : '')
  const others = wines.filter(x => x !== w).slice(0, 60).map(fmt).join('; ')
  const text = `The bottle: ${fmt(w)}. Type: ${w.type || '?'}. Grape: ${w.grape || '?'}. Region: ${[w.region, w.country].filter(Boolean).join(', ') || '?'}.${w.know?.n ? ' Typical note: ' + w.know.n : ''}
Other wines in this cellar and tasting log: ${others || 'none yet'}.${profile ? '\nWhat this drinker likes: ' + profile : ''}`
  const d = await ask({ system: DEEP_PROMPT, content: [{ type: 'text', text }], schema: DEEP, effort: 'medium', tools: [{ type: 'web_search_20260318', name: 'web_search', max_uses: 3 }] })
  const ok = (n, lo, hi) => typeof n === 'number' && n >= lo && n <= hi
  return {
    n: clean(d.tasting), k: clean(d.information), t: clean(d.palate), p: clean(d.pairing), s: clean(d.serving), c: clean(d.compare),
    m: clean(d.winemaker), r: clean(d.region), w: /^https:\/\/[^\s"<>]+$/.test(clean(d.website)) ? clean(d.website) : '', ...(ok(d.lat, -90, 90) && ok(d.lon, -180, 180) && (d.lat || d.lon) ? { ll: [d.lon, d.lat] } : {}),
    ...(ok(d.drinkFrom, 1900, 2150) && ok(d.drinkBy, d.drinkFrom, 2200) ? { dw: [d.drinkFrom, d.drinkBy] } : {}),
  }
}

// ---------- "Your wine style" on Home ----------
// A quick reference to show a sommelier, a wine waiter or someone at the LCBO: short phrases, not prose.
const STYLE = {
  type: 'object', additionalProperties: false, required: ['title', 'line', 'loves', 'style', 'ask', 'skip'],
  properties: {
    title: { type: 'string', description: 'a short, elegant name for their style, 2 to 5 words, e.g. "Right Bank classicist"' },
    line: { type: 'string', description: 'one sentence, at most 16 words, in the second person, that sums up their taste' },
    loves: { type: 'array', items: { type: 'string' }, description: '3 or 4 grapes or regions they return to and score well, 1 to 3 words each, e.g. "Nebbiolo", "Northern Rhône"' },
    style: { type: 'array', items: { type: 'string' }, description: '3 short descriptors of the style they prefer, 1 to 3 words each, e.g. "high acidity", "savoury", "some bottle age"' },
    ask: { type: 'array', items: { type: 'string' }, description: '2 or 3 specific things to ask for next, appellation or style, 1 to 4 words each, e.g. "Village Burgundy", "Cru Beaujolais (Morgon)"' },
    skip: { type: 'array', items: { type: 'string' }, description: '1 or 2 styles they score lower, 1 to 4 words each, e.g. "heavy oaked reds"; empty if none' },
  },
}
export async function aiStyle(wines, profile = '') {
  const list = wines.map(w => [w.producer, w.name, w.vintage, w.type, w.grape, w.region, w.country].filter(Boolean).join(' / ') + ` x${w.consumed || 1}` + (w.rating > 0 ? `, scored ${w.rating}/10` : '')).join('\n')
  const d = await ask({
    system: 'You write a wine drinker\'s style as a quick reference they can show a sommelier, a wine waiter or a shop assistant. Precise and understated, like a good sommelier. Short phrases, no prose, no markdown.',
    content: [{ type: 'text', text: `Wines they have drunk:\n${list}${profile ? '\nIn their own words: ' + profile : ''}` }],
    schema: STYLE,
  })
  const L = (a, n) => (Array.isArray(a) ? a : []).map(clean).filter(Boolean).slice(0, n)
  return { v: 2, title: clean(d.title), line: clean(d.line), loves: L(d.loves, 4), style: L(d.style, 3), ask: L(d.ask, 3), skip: L(d.skip, 2) }
}

// ---------- Vintage chart ----------
const VINT = {
  type: 'object', additionalProperties: false, required: ['regions'],
  properties: { regions: { type: 'array', items: {
    type: 'object', additionalProperties: false, required: ['region', 'years'],
    properties: {
      region: { type: 'string', description: 'the region name exactly as given' },
      years: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['year', 'score', 'note'], properties: {
        year: { type: 'integer' },
        score: { type: 'integer', description: '1 difficult, 2 fair, 3 good, 4 very good, 5 exceptional; 0 if there is no reliable report' },
        note: { type: 'string', description: 'one short sentence on the growing season and the wines' },
      } } },
    },
  } } },
}
export async function aiVintages(regions, years) {
  const d = await ask({
    system: 'You are a wine critic writing a vintage chart for a personal cellar app. Base it on published vintage reports (search the web for recent years). Be honest: use 0 when you have no reliable report. Your final answer is only the JSON.',
    content: [{ type: 'text', text: `Regions: ${regions.join('; ')}\nYears: ${years.join(', ')}` }],
    schema: VINT, effort: 'low', tools: [{ type: 'web_search_20260318', name: 'web_search', max_uses: 4 }],
  })
  return (d.regions || []).filter(r => regions.includes(r.region)).map(r => ({
    region: r.region,
    years: (r.years || []).filter(y => years.includes(y.year)).map(y => ({ year: y.year, score: Math.max(0, Math.min(5, Math.round(y.score) || 0)), note: clean(y.note) })),
  }))
}

// ---------- Bottle photo ----------
// Finds the wine's own product page (LCBO first) and takes the packshot image from it.
const PIC = {
  type: 'object', additionalProperties: false, required: ['found', 'image', 'page', 'source', 'match'],
  properties: {
    found: { type: 'boolean', description: 'true only if you found a real photo of this bottle on a product page' },
    image: { type: 'string', description: 'direct https address of the image file itself (as in the page og:image or product gallery), not the page address' },
    page: { type: 'string', description: 'the product page it came from' },
    source: { type: 'string', description: 'short shop or site name, e.g. LCBO, SAQ, the winery' },
    match: { type: 'string', enum: ['exact', 'other vintage', 'similar'], description: 'exact = same wine and vintage; other vintage = same wine, different year' },
  },
}
const PIC_PROMPT = `You find a clean product photo of one wine bottle for a cellar app. Work in this order and stop as soon as you have one:
1. LCBO (lcbo.com): search for the wine, open its product page with web_fetch, and take the main product image (the og:image or the gallery image on www.lcbo.com/media/...).
2. SAQ (saq.com), then the winery's own website, then another large wine shop.
The photo must be the bottle itself on a plain or white background (a packshot), not a lifestyle photo, label close-up or logo. The producer and wine name must match; prefer the same vintage.
Only return an image address you actually saw in a fetched page or search result; never guess or build one. If you find nothing suitable, set found to false. Your final answer is only the JSON.`

export async function aiPhoto(w, avoid = '') {
  const text = `Wine: ${[w.producer, w.name, w.vintage].filter(Boolean).join(' ')}. Type: ${w.type || '?'}. Grape: ${w.grape || '?'}. Region: ${[w.region, w.country].filter(Boolean).join(', ') || '?'}.${w.lcbo ? ' LCBO item number: ' + w.lcbo : ''}${avoid ? `\nThe owner said this photo is wrong, find a different one: ${avoid}` : ''}`
  const d = await ask({ system: PIC_PROMPT, content: [{ type: 'text', text }], schema: PIC, effort: 'low',
    tools: [{ type: 'web_search_20260318', name: 'web_search', max_uses: 4 }, { type: 'web_fetch_20260318', name: 'web_fetch', max_uses: 4 }] })
  const url = clean(d.image)
  if (!d.found || !/^https:\/\/[^\s"<>]+$/i.test(url)) return null
  return { img: url, src: clean(d.source).slice(0, 30), page: /^https:\/\/[^\s"<>]+$/i.test(clean(d.page)) ? clean(d.page) : '', match: d.match }
}

// Quick check that a key is accepted (lists one model: no cost).
export async function testKey(key) {
  const { default: Anthropic } = await import('@anthropic-ai/sdk')
  const client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true, maxRetries: 1 })
  try { await client.models.retrieve('claude-opus-5-5'); return 'ok' }
  catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return 'bad'
    if (e instanceof Anthropic.PermissionDeniedError) return 'denied'
    if (e instanceof Anthropic.APIConnectionError) return 'offline'
    return 'unknown'
  }
}
