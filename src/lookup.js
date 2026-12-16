// Wine lookup for the add-wine form.
// 1) Open Food Facts: free product database, searched by name.
// 2) Claude: fills the gaps from typed text and/or a label photo,
//    using the person's own API key saved on this device only.
import { TYPES, BODIES } from './wine.js'

export const AI_KEY = 'mc-ai-key'
export const aiKey = () => localStorage.getItem(AI_KEY) || ''

const clean = s => String(s || '').replace(/\s+/g, ' ').trim()
const firstTag = s => clean(String(s || '').split(',')[0]).replace(/^\w\w:/, '')

export async function offSearch(q) {
  const u = new URL('https://world.openfoodfacts.org/cgi/search.pl')
  Object.entries({
    search_terms: q, search_simple: 1, action: 'process', json: 1, page_size: 15,
    tagtype_0: 'categories', tag_contains_0: 'contains', tag_0: 'wines',
    fields: 'code,product_name,brands,countries,image_front_small_url,image_front_url,origins,labels',
  }).forEach(([k, v]) => u.searchParams.set(k, v))
  const r = await fetch(u)
  if (!r.ok) throw new Error('Search is not answering right now.')
  const d = await r.json()
  return (d.products || []).filter(p => clean(p.product_name)).slice(0, 10).map(p => ({
    name: clean(p.product_name),
    producer: firstTag(p.brands),
    country: firstTag(p.countries),
    thumb: p.image_front_small_url || '',
    img: p.image_front_url || '',
  }))
}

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

export async function aiFill({ text = '', image = null }) {
  const key = aiKey()
  if (!key) throw Object.assign(new Error('Add your AI key in Account first.'), { code: 'nokey' })
  // The key belongs to the person using the app and never leaves their device except to Anthropic.
  const { default: Anthropic } = await import('@anthropic-ai/sdk')
  const client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true })
  const content = []
  if (image) content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: await toB64(image) } })
  content.push({ type: 'text', text: text ? `What I know so far: ${text}` : 'Identify this wine.' })
  let res
  try {
    res = await client.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 4000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
      system: PROMPT,
      messages: [{ role: 'user', content }],
    })
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new Error('That AI key was not accepted. Check it in Account.')
    if (e instanceof Anthropic.PermissionDeniedError) throw new Error('That AI key is not allowed to do this.')
    if (e instanceof Anthropic.RateLimitError) throw new Error('Too many tries just now. Wait a minute and try again.')
    if (e instanceof Anthropic.APIConnectionError) throw new Error('Could not reach the AI. Check your internet.')
    if (e instanceof Anthropic.APIError) throw new Error(`The AI had a problem (${e.status || 'error'}). Try again.`)
    throw e
  }
  if (res.stop_reason === 'refusal') throw new Error('The AI could not help with this one.')
  const txt = res.content.find(b => b.type === 'text')?.text
  let d
  try { d = JSON.parse(txt) } catch { throw new Error('The AI answer was cut off. Try again.') }
  if (!d.found) throw new Error('That does not look like a wine label. Try a clearer photo.')
  const yr = s => (/^\d{4}$/.test(clean(s)) ? clean(s) : '')
  return {
    name: clean(d.name), producer: clean(d.producer), vintage: yr(d.vintage),
    type: TYPES.includes(d.type) ? d.type : '', grape: clean(d.grape), country: clean(d.country),
    region: clean(d.region), body: BODIES.includes(d.body) ? d.body : '',
    drinkFrom: yr(d.drinkFrom), drinkBy: yr(d.drinkBy), tastingNote: clean(d.tastingNote),
  }
}
