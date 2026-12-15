// Wine helpers: types, body, drinking window, scores, formatting.

export const TYPES = ['Red', 'White', 'Rosé', 'Sparkling', 'Orange', 'Dessert', 'Fortified']
export const BODIES = ['Light', 'Medium', 'Full']
export const TCOL = {
  Red: '#c23b55', White: '#e6cf7a', 'Rosé': '#e99aae', Sparkling: '#f1e6b8',
  Orange: '#e39a52', Dessert: '#cf9a3e', Fortified: '#9b6a55',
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

export const AROMAS = {
  Red: ['Cherry', 'Raspberry', 'Plum', 'Blackcurrant', 'Blackberry', 'Violet', 'Rose', 'Pepper', 'Herbs', 'Tobacco', 'Leather', 'Earth', 'Smoke', 'Vanilla', 'Cedar', 'Chocolate', 'Tar', 'Mineral'],
  White: ['Lemon', 'Green apple', 'Pear', 'Peach', 'Apricot', 'Tropical', 'Honeysuckle', 'White flowers', 'Almond', 'Butter', 'Toast', 'Vanilla', 'Herbs', 'Saline', 'Mineral', 'Honey'],
}
export const aromasFor = t => (t === 'Red' || t === 'Fortified' ? AROMAS.Red : AROMAS.White)

// Hue swatches for the tasting session, by wine type.
export const HUES = {
  Red: [['Purple', '#4b1438'], ['Ruby', '#7d1430'], ['Garnet', '#7a2423'], ['Brick', '#8a3a24']],
  White: [['Pale lemon', '#efe7a8'], ['Lemon', '#e6d56b'], ['Gold', '#d9b04a'], ['Amber', '#c4862f']],
  'Rosé': [['Pale pink', '#f2c4c6'], ['Salmon', '#f0a28b'], ['Pink', '#e57c93'], ['Onion skin', '#d99a6c']],
}
export const huesFor = t => HUES[t] || (t === 'Red' || t === 'Fortified' ? HUES.Red : HUES.White)

// Bottle illustration (SVG), coloured by type.
export function bottleSvg(w, cls = '') {
  const t = w.type || 'Red'
  const glass = t === 'White' ? '#c9cf8a' : t === 'Rosé' ? '#f0a7b5' : t === 'Sparkling' ? '#2f3b22' : t === 'Orange' ? '#d9893e' : t === 'Dessert' ? '#b9832c' : '#3a0d18'
  const shine = t === 'White' || t === 'Rosé' || t === 'Orange' ? 'rgba(255,255,255,.35)' : 'rgba(255,255,255,.12)'
  const cap = t === 'Sparkling' ? '#d9b45a' : '#5a1323'
  const burg = /pinot|gamay|burgund|bourgogne|nebbiolo|barolo|barbaresco|chardonnay|langhe/i.test([w.grape, w.region, w.name].join(' '))
  const body = t === 'Sparkling'
    ? 'M24 30c0 8-10 14-10 26v86a6 6 0 0 0 6 6h24a6 6 0 0 0 6-6V56c0-12-10-18-10-26z'
    : burg
      ? 'M26 30c0 14-14 22-14 38v74a6 6 0 0 0 6 6h28a6 6 0 0 0 6-6V68c0-16-14-24-14-38z'
      : 'M26 30v14c0 6-12 8-12 18v80a6 6 0 0 0 6 6h24a6 6 0 0 0 6-6V62c0-10-12-12-12-18V30z'
  return `<svg class="bottle-svg ${cls}" viewBox="0 0 64 152" aria-hidden="true">
    <rect x="25" y="4" width="14" height="28" rx="3" fill="${cap}"/>
    <path d="${body}" fill="${glass}"/>
    <path d="${body}" fill="url(#shade)" opacity=".55"/>
    <rect x="18" y="80" width="28" height="36" rx="2" fill="#efe6d2"/>
    <circle cx="32" cy="91" r="4.5" fill="none" stroke="#8c2440" stroke-width="1.4"/>
    <rect x="23" y="100" width="18" height="2" rx="1" fill="#3a2a22" opacity=".7"/>
    <rect x="25" y="105" width="14" height="1.6" rx=".8" fill="#8c2440" opacity=".8"/>
    <rect x="17" y="58" width="3" height="78" rx="1.5" fill="${shine}"/>
  </svg>`
}
