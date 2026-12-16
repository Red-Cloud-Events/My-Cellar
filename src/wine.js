// Wine helpers: types, body, drinking window, scores, formatting.

export const TYPES = ['Red', 'White', 'Rosé', 'Sparkling', 'Orange', 'Dessert', 'Fortified']
export const BODIES = ['Light', 'Medium', 'Full']
export const TCOL = {
  Red: '#8e1f3a', White: '#8a8a1c', 'Rosé': '#d2577a', Sparkling: '#2f7aa8',
  Orange: '#d9621f', Dessert: '#7b4b94', Fortified: '#6b3f2a',
}
export const OLD_WORLD = ['France', 'Italy', 'Spain', 'Portugal', 'Germany', 'Austria', 'Greece', 'Lebanon', 'Hungary', 'Switzerland', 'Georgia', 'Slovenia', 'Croatia']
const FLAGS = { France: '🇫🇷', Italy: '🇮🇹', Spain: '🇪🇸', USA: '🇺🇸', Chile: '🇨🇱', Lebanon: '🇱🇧', Australia: '🇦🇺', Portugal: '🇵🇹', Germany: '🇩🇪', Canada: '🇨🇦', Argentina: '🇦🇷', 'New Zealand': '🇳🇿', 'South Africa': '🇿🇦', Austria: '🇦🇹', Greece: '🇬🇷', Hungary: '🇭🇺', Georgia: '🇬🇪' }
export const flag = c => FLAGS[c] || ''

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
export const uid = () => 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
export const today = () => new Date().toISOString().slice(0, 10)
export const money = (n, cur = 'C$') => cur + (Number(n) || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })
export const inStock = w => (w.qty || 0) > 0
export const sum = (a, f) => a.reduce((x, y) => x + f(y), 0)
export const avg = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0)

const has = (w, ...words) => {
  const t = [w.grape, w.name, w.region, w.producer].join(' ').toLowerCase()
  return words.some(x => t.includes(x))
}

export function bodyOf(w) {
  if (w.body) return w.body
  if (w.type === 'Sparkling') return 'Light'
  if (['White', 'Orange', 'Rosé'].includes(w.type)) {
    if (has(w, 'viognier', 'chardonnay', 'marsanne', 'roussanne')) return 'Full'
    if (w.type === 'Rosé' || has(w, 'lugana', 'verdicchio', 'riesling', 'sauvignon blanc', 'pinot grigio', 'albariño', 'vermentino')) return 'Light'
    return 'Medium'
  }
  if (has(w, 'gamay', 'beaujolais', 'pinot noir', 'burgundy', 'bourgogne', 'nerello', 'frappato', 'poulsard', 'trousseau')) return 'Light'
  if (has(w, 'cabernet sauvignon', 'bordeaux blend', 'bolgheri', 'syrah', 'shiraz', 'malbec', 'nebbiolo', 'barolo', 'barbaresco', 'sagrantino', 'tannat', 'petite sirah', 'amarone', 'mourv', 'saint-émilion', 'médoc', 'merlot', 'nero d', 'primitivo', 'zinfandel')) return 'Full'
  return 'Medium'
}

// Drinking window in years. Uses the wine's own drinkFrom / drinkBy when set,
// otherwise a rough estimate from style.
export function windowOf(w) {
  const v = +w.vintage || +(w.added || today()).slice(0, 4)
  let a, b
  if (has(w, 'barolo', 'barbaresco')) { a = has(w, 'riserva') ? 8 : 6; b = has(w, 'riserva') ? 25 : 20 }
  else if (has(w, 'grand cru', 'cru bourgeois', 'bolgheri', 'brunello', 'gran reserva')) { a = 4; b = 15 }
  else if (w.type === 'Sparkling') { a = 0; b = 3 }
  else if (w.type === 'Fortified' || w.type === 'Dessert') { a = 2; b = 20 }
  else if (w.type !== 'Red') { a = 0; b = bodyOf(w) === 'Full' ? 5 : 3 }
  else if (has(w, 'riserva', 'reserva')) { a = 3; b = 12 }
  else { const bd = bodyOf(w); a = bd === 'Light' ? 1 : bd === 'Medium' ? 2 : 3; b = bd === 'Light' ? 5 : bd === 'Medium' ? 8 : 12 }
  const from = +w.drinkFrom || v + a
  const to = +w.drinkBy || Math.max(from, v + b)
  return { from, to, estimated: !w.drinkFrom && !w.drinkBy, vintage: v }
}

// Where a wine is in its window right now.
export function readiness(w, now = new Date()) {
  const win = windowOf(w)
  const y = now.getFullYear()
  const end = new Date(win.to, 11, 31)
  const start = new Date(win.from, 0, 1)
  const days = Math.ceil((end - now) / 864e5)
  if (now < start) return { ...win, state: 'young', days: Math.ceil((start - now) / 864e5) }
  if (days < 0) return { ...win, state: 'past', days }
  return { ...win, state: days <= 365 ? 'soon' : 'ready', days, y }
}

export function spanText(days) {
  const d = Math.abs(days)
  if (d <= 120) return { n: d, u: d === 1 ? 'day' : 'days' }
  if (d <= 730) { const m = Math.round(d / 30.4); return { n: m, u: m === 1 ? 'month' : 'months' } }
  const yv = Math.round(d / 365.25 * 10) / 10
  return { n: yv % 1 ? yv.toFixed(1) : yv, u: 'years' }
}

export function scoreWord(v) {
  if (!(v > 0)) return 'Not scored'
  if (v >= 9.5) return 'Exceptional'
  if (v >= 8.5) return 'Outstanding'
  if (v >= 7.5) return 'Very good'
  if (v >= 6.5) return 'Good'
  if (v >= 5) return 'Decent'
  return 'Not for me'
}
export const fmtScore = v => (v > 0 ? (+v).toFixed(1).replace(/\.0$/, '') : '–')

// Five dots, filled from a 0-10 score (half dots allowed).
export function dots(v) {
  const n = (v || 0) / 2
  return '<span class="dots" aria-label="Score ' + fmtScore(v) + ' of 10">' + [0, 1, 2, 3, 4].map(i => {
    const f = n >= i + 1 ? 'on' : n >= i + 0.5 ? 'half' : ''
    return `<i class="${f}"></i>`
  }).join('') + '</span>'
}

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const fmtDate = d => {
  if (!d) return ''
  const [y, m, dd] = d.split('-').map(Number)
  return `${dd} ${MONTHS[m - 1]} ${y}`
}

// Aromas grouped the way tasters work through a glass: fruit first, then winemaking (oak, lees), then age.
export const AROMAS = {
  Red: [
    ['Red fruit', ['Red cherry', 'Raspberry', 'Strawberry', 'Cranberry', 'Redcurrant']],
    ['Black fruit', ['Blackcurrant', 'Blackberry', 'Black cherry', 'Plum', 'Blueberry']],
    ['Floral & herbal', ['Violet', 'Rose', 'Mint', 'Eucalyptus', 'Dried herbs', 'Green pepper']],
    ['Spice', ['Black pepper', 'Liquorice', 'Clove', 'Cinnamon']],
    ['Oak', ['Vanilla', 'Cedar', 'Toast', 'Smoke', 'Coconut', 'Mocha']],
    ['Earth & age', ['Leather', 'Tobacco', 'Forest floor', 'Mushroom', 'Graphite', 'Tar', 'Dried fruit']],
  ],
  White: [
    ['Citrus', ['Lemon', 'Lime', 'Grapefruit', 'Orange peel']],
    ['Orchard & stone fruit', ['Green apple', 'Pear', 'Quince', 'Peach', 'Apricot']],
    ['Tropical', ['Pineapple', 'Passion fruit', 'Mango', 'Melon', 'Lychee']],
    ['Floral & herbal', ['White flowers', 'Honeysuckle', 'Elderflower', 'Cut grass', 'Herbs']],
    ['Mineral', ['Wet stone', 'Flint', 'Chalk', 'Saline']],
    ['Winemaking', ['Butter', 'Cream', 'Brioche', 'Vanilla', 'Toast', 'Almond']],
    ['Age', ['Honey', 'Hazelnut', 'Petrol', 'Dried apricot', 'Marmalade']],
  ],
  'Rosé': [
    ['Red fruit', ['Strawberry', 'Raspberry', 'Red cherry', 'Redcurrant', 'Watermelon']],
    ['Citrus & stone fruit', ['Grapefruit', 'Orange peel', 'Peach', 'Melon']],
    ['Floral & herbal', ['Rose', 'White flowers', 'Garrigue', 'Herbs']],
    ['Mineral', ['Wet stone', 'Saline']],
  ],
}
const aroKind = t => (t === 'Red' || t === 'Fortified' ? 'Red' : t === 'Rosé' ? 'Rosé' : 'White')
export const aromaGroups = t => AROMAS[aroKind(t)]
export const aromasFor = t => aromaGroups(t).flatMap(g => g[1])

// Colour in the glass (WSET terms), by wine type.
export const HUES = {
  Red: [['Purple', '#4b1438'], ['Ruby', '#7d1430'], ['Garnet', '#7a2423'], ['Tawny', '#8a4a2a']],
  White: [['Lemon-green', '#e4e39a'], ['Lemon', '#e6d56b'], ['Gold', '#d9b04a'], ['Amber', '#c4862f']],
  'Rosé': [['Pink', '#e9a0ae'], ['Salmon', '#f0a28b'], ['Copper', '#d98d62'], ['Orange', '#d9743f']],
  Orange: [['Gold', '#d9b04a'], ['Amber', '#c4862f'], ['Orange', '#d9743f'], ['Copper', '#b5683c']],
}
export const huesFor = t => HUES[t] || (t === 'Red' || t === 'Fortified' ? HUES.Red : HUES.White)
// How pale or deep: mixes the colour towards the glass.
export const DEPTH = [['Pale', 55], ['Medium', 15], ['Deep', 0]]
export function hueAt(c, depth = 'Medium') {
  const m = (DEPTH.find(d => d[0] === depth) || DEPTH[1])[1] / 100, a = c.match(/\w\w/g).map(x => parseInt(x, 16)), g = [251, 248, 238]
  return '#' + a.map((v, i) => Math.round(v * (1 - m) + g[i] * m).toString(16).padStart(2, '0')).join('')
}

// Structure scales, as a sommelier would say them. Slider 0-100 maps onto the words.
export const SCALE5 = ['Low', 'Medium−', 'Medium', 'Medium+', 'High']
export const PALATE = {
  sweet: { name: 'Sweetness', ends: ['Dry', 'Luscious'], words: ['Bone dry', 'Dry', 'Off-dry', 'Medium', 'Sweet', 'Luscious'] },
  acidity: { name: 'Acidity', ends: ['Low', 'High'], words: SCALE5 },
  tannin: { name: 'Tannin', ends: ['Low', 'High'], words: SCALE5 },
  alcohol: { name: 'Alcohol', ends: ['Low', 'High'], words: ['Low', 'Medium', 'High'] },
  body: { name: 'Body', ends: ['Light', 'Full'], words: ['Light', 'Medium−', 'Medium', 'Medium+', 'Full'] },
  mousse: { name: 'Mousse', ends: ['Delicate', 'Aggressive'], words: ['Delicate', 'Creamy', 'Aggressive'] },
  finish: { name: 'Finish', ends: ['Short', 'Long'], words: ['Short', 'Medium−', 'Medium', 'Medium+', 'Long'] },
}
export const palWord = (k, v) => { const w = PALATE[k].words; return w[Math.min(w.length - 1, Math.floor(v / 100 * w.length))] }
export const NOSE_INT = ['Light', 'Medium', 'Pronounced']
export const DEVELOP = ['Youthful', 'Developing', 'Fully developed', 'Tiring']
export const TANNIN_FEEL = ['Silky', 'Fine-grained', 'Chalky', 'Firm', 'Coarse']
export const READY = ['Too young', 'Drink now, can age', 'At its peak', 'Past its best']

// One line a sommelier would recognise, from a saved tasting.
export function tastingLine(t) {
  const p = (k, v) => v != null && PALATE[k] ? `${palWord(k, v).toLowerCase()} ${PALATE[k].name.toLowerCase()}` : ''
  return [
    [t.depth && t.depth.toLowerCase(), t.hue && t.hue.toLowerCase()].filter(Boolean).join(' '),
    t.nose && `${t.nose.toLowerCase()} nose`, t.dev && t.dev.toLowerCase(),
    t.sweet != null && palWord('sweet', t.sweet).toLowerCase(),
    p('acidity', t.acidity), t.tannin != null && [t.feel && t.feel.toLowerCase(), p('tannin', t.tannin)].filter(Boolean).join(', '),
    p('alcohol', t.alcohol), p('body', t.body), p('mousse', t.mousse), p('finish', t.finish),
  ].filter(Boolean).join(' · ')
}

// Bottle illustration (SVG), coloured by type.
// Elegant sage outline bottle, the same for every wine.
// The wine's type colour (TCOL) shows as a hairline beside the grape instead (grapeTag in views.js).
const BOTTLE = 'M18.2 3 H21.8 V30 C21.8 36 29 38 29 46 V93 Q29 96 26 96 H14 Q11 96 11 93 V46 C11 38 18.2 36 18.2 30 Z'
export function bottleSvg(w, cls = '') {
  const t = TCOL[w.type] ? w.type : 'Red'
  const ns = 'vector-effect="non-scaling-stroke"'
  return `<svg class="bottle-svg ${cls}" viewBox="0 0 40 100" role="img" aria-label="${t} wine" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round">
    <path d="${BOTTLE}" ${ns}/><line x1="18.2" y1="6" x2="21.8" y2="6" ${ns}/><line x1="18.2" y1="16" x2="21.8" y2="16" ${ns}/>
    <rect x="14" y="57" width="12" height="17" ${ns}/><line x1="16" y1="65.5" x2="24" y2="65.5" ${ns} stroke-opacity=".6"/></svg>`
}
