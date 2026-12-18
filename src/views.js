import { sliderHtml } from './slider.js'
// Screen templates. Each returns an HTML string.
import {
  TCOL, TYPES, BODIES, OLD_WORLD, esc, flag, money, inStock, sum, avg, bodyOf, readiness, windowOf,
  spanText, scoreWord, fmtScore, dots, MONTHS, fmtDate, bottleSvg, tastingLine, palWord,
} from './wine.js'
import { REG, CEN, mapSvg, inMap } from './map.js'
import { I } from './icons.js'
import { labelUrl, labelBust, DEMO, tid } from './store.js'
const labelSrc = w => DEMO ? labelUrl(w.id) : `${labelUrl(w.id)}?v=${labelBust(w.id) || 'l' + w.label}`
// If our saved copy can't load, try the original link once, then show the empty frame.
const NOPIC = `onerror="if(this.dataset.alt){this.src=this.dataset.alt;this.removeAttribute('data-alt')}else this.replaceWith(Object.assign(document.createElement('span'),{className:'pic-miss'}))"`
// Clean bottle photo (your own upload, or a pasted link e.g. from LCBO); the drawn sage bottle if there is none.
// Photos we keep have their white background taken off (label 2, see cutout.js); any others blend
// into the cream page (mix-blend-mode in styles.css).
export const pic = (w, cls = '') => w.label
  ? `<img class="bottle-pic ${cls}${w.label === 2 ? ' cut' : ''}" src="${labelSrc(w)}" alt="${esc(w.name)}" loading="lazy" ${w.img ? `data-alt="${esc(w.img)}" referrerpolicy="no-referrer" ` : ''}${NOPIC}>`
  : w.img
    ? `<img class="bottle-pic ${cls}" src="${esc(w.img)}" alt="${esc(w.name)}" loading="lazy" referrerpolicy="no-referrer" ${NOPIC}>`
    : bottleSvg(w, cls)

// Filled bottle in the wine's colour, for the Tasted shelf when there's no photo yet.
const shelfIcon = w => `<svg class="sb-ico" viewBox="0 0 20 60" aria-hidden="true"><path d="M8 2h4v14c0 3 5 6 5 12v28a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V28c0-6 5-9 5-12z" fill="${TCOL[w.type] || TCOL.Red}" opacity=".85"/><rect x="5" y="34" width="10" height="11" fill="#F5F5EE" opacity=".8"/></svg>`

// Grape set in fine type behind a hairline in the wine's type colour.
export const grapeTag = (w, cls = '') => w.grape ? `<span class="grape ${cls}" style="--tc:${TCOL[w.type] || TCOL.Red}">${esc(w.grape)}</span>` : ''
// The client chose drawn bottle icons over photos for every wine.
export const thumb = (w, cls = '') => /big|huge/.test(cls) ? `<span class="bcirc ${cls}">${bottleSvg(w, cls)}</span>` : bottleSvg(w, cls)

// Search links for finding a bottle photo on the web
const q = w => encodeURIComponent([w.producer, w.name, w.vintage].filter(Boolean).join(' '))
export const photoLinks = w => [
  ['LCBO', `https://www.lcbo.com/en/catalogsearch/result/?q=${q(w)}`],
  ['Google', `https://www.google.com/search?tbm=isch&q=${q(w)}%20bottle`],
]

// Drawn vineyard used behind sage hero panels (colours come from CSS).
let sceneN = 0
export function scene(key = '') {
  // Cellar photos replace the drawn vineyard when the site has them. The same wine always gets the same photo.
  const pics = window.MC_SCENES || []
  if (pics.length) {
    const i = [...String(key)].reduce((a, c) => a + c.charCodeAt(0), 0) % pics.length
    return `<div class="scene photo" style="background-image:url('${pics[i]}')" aria-hidden="true"></div>`
  }
  const id = 'sky' + (++sceneN)
  return `<svg class="scene" viewBox="0 0 330 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="sk1"/><stop offset="1" class="sk2"/></linearGradient></defs>
  <rect width="330" height="400" fill="url(#${id})"/>
  <path class="h1" d="M0 170 Q80 120 160 150 T330 130 V400 H0Z"/><path class="h2" d="M0 200 Q100 165 200 190 T330 180 V400 H0Z"/>
  ${[30, 52, 268, 290, 305].map((x, i) => `<ellipse class="tree" cx="${x}" cy="${178 - (i % 2) * 8}" rx="${5 + (i % 2) * 2}" ry="${30 + (i % 3) * 6}"/>`).join('')}
  <g class="rows">${Array.from({ length: 13 }, (_, i) => `<line x1="${165 + (i - 6) * 6}" y1="205" x2="${165 + (i - 6) * 70}" y2="400"/>`).join('')}</g>
  <path class="path" d="M150 205 L180 205 L215 400 L115 400Z"/></svg>`
}
export const menuBtn = '<button class="menu-btn" data-act="menu" aria-label="Menu"><i></i></button>'

const plural = (n, a, b = a + 's') => `${n} ${n === 1 ? a : b}`
const typeWord = t => t === 'Rosé' ? 'rosé' : t.toLowerCase()

// ---------- Drink next ----------
export function nextOrder(wines) {
  const st = wines.filter(inStock).map(w => ({ w, r: readiness(w) }))
  const rank = r => r.state === 'past' ? 0 : r.state === 'soon' ? 1 : r.state === 'ready' ? 2 : 3
  return st.sort((a, b) => rank(a.r) - rank(b.r) || (a.r.state === 'young' ? a.r.from - b.r.from : a.r.to - b.r.to) || a.w.name.localeCompare(b.w.name))
}

export function readyLine(r) {
  if (r.state === 'young') return { k: `Ready from ${r.from}`, cls: 'gold', ...spanText(r.days), pre: 'in' }
  if (r.state === 'past') return { k: `Past its best since ${r.to}`, cls: 'crimson', ...spanText(r.days), pre: 'over' }
  return { k: `Drink by Dec ${r.to}`, cls: 'crimson', ...spanText(r.days) }
}

export function nextView(doc, idx) {
  const list = nextOrder(doc.wines)
  if (!doc.wines.length) return onboarding(ui)
  if (!list.length) return `<section class="hero"><div class="hero-bar">${menuBtn}<h1 class="title-center">Drink next</h1><span></span></div>
    <div class="empty-hero">${I.glass}<h2 class="serif">Nothing in stock</h2><p>Add the bottles you buy and they'll queue up here, most urgent first.</p>
    <button class="btn" data-act="add">${I.plus} Add a bottle</button></div></section>`
  const i = Math.min(idx, list.length - 1)
  return `<section class="hero next-hero">
    <div class="hero-bar on-band">${menuBtn}<h1 class="title-center">Drink next</h1><span class="hb-count">${i + 1} / ${list.length}</span></div>
    <div class="carousel" id="car">${list.map(({ w }) => `
      <div class="slide" data-open="${esc(w.id)}">
        <div class="slide-band band">${scene(w.id)}<div class="slide-bottle">${thumb(w, 'big')}</div></div>
        <div class="slide-info"><div class="eyebrow">${esc([w.region, w.vintage].filter(Boolean).join(' · '))}</div>
          <h2 class="serif">${esc(w.name)}</h2>
          <div class="sl-meta">${esc(w.producer || '')}${w.qty > 1 ? ` · ${w.qty} bottles` : ''}</div>
        </div></div>`).join('')}
    </div>
    ${list.length > 1 ? `<div class="pager">${list.map((_, n) => `<i class="${n === i ? 'on' : ''}"></i>`).join('')}</div>` : ''}
  </section>
  <section class="pad" id="nextBody">${nextBody(list[i])}</section>`
}

export function nextBody({ w, r }) {
  const k = w.know
  return `<div class="d-window left">${esc(bestWindow(r))}${r.estimated ? ' <i>(est.)</i>' : ''}</div>
    ${k?.n ? `<div class="card cream"><div class="cream-h">Tasting notes</div><p class="quote">“${esc(k.n)}”</p>
      <div class="tags">${[w.grape, bodyOf(w) + ' body'].filter(Boolean).map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div></div>` : ''}
    ${k?.t ? `<div class="card"><div class="card-h">For your palate</div><p class="p">${esc(k.t)}</p></div>` : ''}
    <div class="row-btns"><button class="btn wide" data-taste="${esc(w.id)}">Open &amp; taste</button><button class="btn ghost" data-open="${esc(w.id)}">Details</button></div>`
}

function onboarding(ui = {}) {
  return `<section class="hero onboard">
    <div class="hero-bar">${menuBtn}<span></span><span></span></div>
    <div class="lockup one"><b>Decant</b></div>
    <p class="lead">Welcome. Your cellar is empty.</p>
    <div class="ob-cards">
      ${ui.owner ? `<button class="ob" data-act="import"><b>Bring over my old cellar</b><small>Upload the handover zip from the old app: wines, scores and label photos.</small></button>
      <button class="ob" data-act="add"><b>Start fresh</b><small>Add your first bottle by hand.</small></button>`
      : `<button class="ob" data-act="add"><b>Add your first bottle</b><small>Search for it, snap the label, or type it in. Put it in your cellar, or log one you drank.</small></button>`}
    </div></section>`
}

// ---------- Home dashboard ----------
const nbOf = w => w.consumed || 0
// Bottles tasted per region (or country when no region), split into on-map points and the rest.
export function regionPoints(W) {
  const pm = {}, beyond = {}
  W.forEach(w => {
    const key = w.region || w.country; if (!key) return
    const c = REG[w.region] || CEN[w.country]
    if (inMap(c)) (pm[key] = pm[key] || { k: key, lon: c[0], lat: c[1], n: 0 }).n += nbOf(w)
    else (beyond[key] = beyond[key] || { k: key, country: w.country, n: 0 }).n += nbOf(w)
  })
  return { pts: Object.values(pm), beyond: Object.values(beyond) }
}

export function regionPanel(doc, key) {
  if (!key) return '<p class="hint">Tap a region on the map to see what you drank there.</p>'
  const ws = doc.wines.filter(w => w.consumed > 0 && (w.region || w.country) === key)
    .sort((a, b) => (b.rating || 0) - (a.rating || 0))
  if (!ws.length) return ''
  const R = ws.filter(w => w.rating > 0), n = sum(ws, nbOf)
  return `<div class="reg-panel"><div class="reg-h"><h3 class="serif">${flag(ws[0].country)} ${esc(key)}</h3>
      <span>${plural(n, 'bottle')}${R.length ? ` · avg ${avg(R.map(w => w.rating)).toFixed(1)}` : ''}</span></div>
    <div class="rows">${ws.map(w => `<button class="lrow" data-open="${esc(w.id)}">
      <span class="lmain"><b>${esc(w.name)}${w.vintage ? ' ' + w.vintage : ''}</b><small>${esc(w.producer || '')}${nbOf(w) > 1 ? ' · ' + nbOf(w) + ' bottles' : ''}</small></span>
      <span class="lscore ${w.rating > 0 ? '' : 'none'}">${fmtScore(w.rating)}</span></button>`).join('')}</div></div>`
}

export const homeMap = (pts, key) => mapSvg(pts, key) + (key ? `<button class="map-reset" data-reg="${esc(key)}">Show all</button>` : '')

export function regionChips(all, key) {
  return all.sort((a, b) => b.n - a.n).map(p => `<button data-reg="${esc(p.k)}" class="${p.k === key ? 'on' : ''}">${esc(p.k)} <i>${p.n}</i></button>`).join('')
}

// ---------- Profile (Home) ----------
const av = p => `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`
export const AVATARS = {
  glass: av('<path d="M16 9h16c0 9-2 15-8 15s-8-6-8-15zM24 24v12M18 39h12"/><path d="M16.6 14h14.8" opacity=".5"/>'),
  bottle: av('<path d="M21.5 6h5v8c0 3 4.5 4 4.5 9v17a2 2 0 0 1-2 2H19a2 2 0 0 1-2-2V23c0-5 4.5-6 4.5-9z"/><rect x="19.5" y="27" width="9" height="8"/>'),
  grape: av('<circle cx="20" cy="21" r="3.6"/><circle cx="28" cy="21" r="3.6"/><circle cx="24" cy="27.5" r="3.6"/><circle cx="16.5" cy="27.5" r="3.6"/><circle cx="31.5" cy="27.5" r="3.6"/><circle cx="20" cy="34" r="3.6"/><circle cx="28" cy="34" r="3.6"/><circle cx="24" cy="40" r="3.6"/><path d="M24 17V9M24 12c3-4 8-4 10-2"/>'),
  cork: av('<rect x="17" y="12" width="14" height="24" rx="3"/><path d="M17 18h14M17 30h14" opacity=".5"/>'),
  leaf: av('<path d="M24 40V22M24 22c-9 0-13-6-13-13 7 0 13 4 13 13zM24 26c8 0 12-5 12-11-7 0-12 4-12 11z"/>'),
  barrel: av('<ellipse cx="24" cy="24" rx="12" ry="15"/><path d="M12.6 17h22.8M12.6 31h22.8M24 9v30" opacity=".6"/>'),
}
export function avatar(me = {}, cls = '') {
  if (me.photo) return `<span class="avatar ${cls}"><img src="${esc(me.photo)}" alt=""></span>`
  if (me.icon && AVATARS[me.icon]) return `<span class="avatar icon ${cls}">${AVATARS[me.icon]}</span>`
  const ini = (me.name || '').trim().split(/\s+/).map(x => x[0]).join('').slice(0, 2).toUpperCase()
  return `<span class="avatar ${cls}">${ini ? `<b>${esc(ini)}</b>` : AVATARS.glass}</span>`
}
// A plain description from the numbers, shown until the AI has written one.
function plainStyle(W) {
  const nb = w => w.consumed || 0, tot = sum(W, nb) || 1
  const old = Math.round(sum(W.filter(w => OLD_WORLD.includes(w.country)), nb) / tot * 100)
  return { title: old >= 60 ? 'Old World at heart' : old <= 40 ? 'New World explorer' : 'Between both worlds' }
}
// Ranks grapes, regions etc. by your scores: the average rating of your bottles of each
// (ties go to the one you've had more often). Unscored bottles don't count.
function favs(W, keysOf, n = 3) {
  const c = {}
  W.filter(w => w.rating > 0).forEach(w => keysOf(w).forEach(k => { const x = c[k] || (c[k] = { s: 0, n: 0 }); x.s += w.rating; x.n++ }))
  return Object.entries(c).sort((a, b) => b[1].s / b[1].n - a[1].s / a[1].n || b[1].n - a[1].n).slice(0, n).map(x => x[0])
}
const grapesOf = w => String(w.grape || '').split(/\s*[\/,&]\s*|\s+and\s+/).map(g => g.replace(/-led.*| blend$/i, '').trim())
  .filter(g => g && g.length < 24 && !/^(red|white|rosé|rose)\b|blend/i.test(g)).slice(0, 2)
// Palate profile of the wines they score highest, in a sommelier's words (no AI needed).
function palateOf(W) {
  const top = W.filter(w => w.rating > 0).sort((a, b) => b.rating - a.rating).slice(0, 5)
  const T = top.flatMap(w => (w.tastings || []).slice(-1))
  const m = k => { const v = T.map(t => t[k]).filter(x => x != null); return v.length ? palWord(k, avg(v)).toLowerCase() : '' }
  if (T.length) {
    const red = top.some(w => w.type === 'Red')
    return [[m('sweet'), m('body') && (m('body') === 'full' ? 'full-bodied' : m('body') + ' body')].filter(Boolean).join(', '),
      m('acidity') && m('acidity') + ' acidity', red && m('tannin') && m('tannin') + ' tannin', m('finish') && m('finish') + ' finish'].filter(Boolean)
  }
  const bodyW = { Light: 'light-bodied', Medium: 'medium-bodied', Full: 'full-bodied' }
  const t = favs(W, w => w.type ? [w.type] : [], 1)[0], b = favs(W, w => [bodyOf(w)], 1)[0]
  return t ? [[bodyW[b], t.toLowerCase()].filter(Boolean).join(' ')] : []
}
function styleCard(doc, W, ui) {
  const st = doc.me?.style || {}, ai = st.v === 6
  const grapes = ai && st.grapes?.length ? st.grapes : favs(W, grapesOf)
  const regions = favs(W, w => { const r = regionOnly(w) || w.country; return r ? [r] : [] })
  const style = ai && st.style?.length ? st.style : palateOf(W)
  const rows = [
    ['Favourite grapes', grapes.map(x => `<span>${esc(x)}</span>`).join('<i>·</i>')],
    ['Favourite regions', regions.map(x => `<span>${esc(x)}</span>`).join('<i>·</i>')],
    ['Palate', style.map(x => `<span>${esc(x.charAt(0).toUpperCase() + x.slice(1))}</span>`).join('<i>·</i>')],
  ].filter(r => r[1])
  return `<div class="style-card"><span class="eyebrow">Your wine style</span><h3 class="serif">${esc(st.title || plainStyle(W).title)}</h3>
    <dl class="st-ref">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
    ${ui.styling ? '<small class="writing">Updating…</small>' : ''}</div>`
}
function meBlock(doc, W, ui) {
  const me = doc.me || {}
  const now = [...W].filter(w => w.lastDrunk).sort((a, b) => b.lastDrunk.localeCompare(a.lastDrunk) || (b.openedAt || 0) - (a.openedAt || 0))[0]
  return `<div class="me">
    ${now ? `<button class="now" data-open="${esc(now.id)}"><span class="now-pic pic-box">${pic(now)}</span>
      <span class="now-t"><span class="now-k"><svg class="pour" viewBox="-4 -5 24 35" aria-hidden="true"><defs><clipPath id="pourc"><path d="M4 10.2h12c.3 4.6-.8 8.8-6 9.4-5.2-.6-6.3-4.8-6-9.4z"/></clipPath></defs><g transform="translate(10.2 4.6)"><path class="pour-b" d="M0-.9H-4C-5-.9-5.5-2.4-6.5-2.4H-14.2Q-15-2.4-15-1.6V1.6Q-15 2.4-14.2 2.4H-6.5C-5.5 2.4-5 .9-4 .9H0Z"/></g><line class="pour-s" x1="10.2" y1="5.4" x2="10.2" y2="19"/><g clip-path="url(#pourc)"><path class="pour-w" d="M-6 19c2-.7 4 .7 6 0s4-.7 6 0 4 .7 6 0 4-.7 6 0 4 .7 6 0V31H-6z"/></g><path class="pour-g" d="M4 10.2h12c.3 4.6-.8 8.8-6 9.4-5.2-.6-6.3-4.8-6-9.4zM10 19.6v7M6.8 27.4h6.4"/></svg>Most recent bottle</span>
      <b>${esc(now.name)}${now.vintage ? ' ' + now.vintage : ''}</b><small>${esc([now.producer, fmtDate(now.lastDrunk)].filter(Boolean).join(' · '))}</small></span>
      ${now.rating > 0 ? `<span class="lscore">${fmtScore(now.rating)}</span>` : ''}</button>` : ''}
    ${W.length ? styleCard(doc, W, ui) : ''}
  </div>`
}

export function homeView(doc, ui) {
  if (!doc.wines.length) return onboarding(ui)
  const W = doc.wines.filter(w => w.consumed > 0)
  const stockN = sum(doc.wines.filter(inStock), w => w.qty), bottles = sum(W, nbOf)
  const recent = [...W].sort((a, b) => (b.lastDrunk || '').localeCompare(a.lastDrunk || '')).slice(0, 12)
  const { pts, beyond } = regionPoints(W)
  const all = [...pts, ...beyond]
  const key = all.some(p => p.k === ui.reg) ? ui.reg : ''
  const scored = W.filter(w => w.rating > 0).length
  const photo = window.MC_HOME_URL || window.MC_SEED?.homePic
  return `<section class="hero band home-hero${photo ? ' has-photo' : ''}">${photo ? `<img class="scene hero-photo" src="${esc(photo)}" alt="">` : scene()}
    <div class="hero-bar">${menuBtn}<h1 class="title-center visually-hidden">Home</h1><button class="hero-av" data-act="profile" aria-label="Your profile">${avatar(doc.me || {}, 'sm')}</button></div>
    <div class="lockup one"><b>Decant</b></div>
    <button class="hero-hi" data-act="profile">Welcome back, <b>${esc(doc.me?.name || 'friend')}</b></button>
    <div class="home-stats"><div><b>${stockN}</b><span>In stock</span></div><div><b>${bottles}</b><span>Consumed</span></div><div><b>${all.length}</b><span>Regions</span></div></div>
  </section>
  <section class="pad">
    ${meBlock(doc, W, ui)}
    <div class="home-btns">
      <button class="hb" data-goto="cellar"><span class="hb-t">Cellar</span><small>${plural(stockN, 'bottle')} in stock</small><i>→</i></button>
      <button class="hb" data-goto="tasted"><span class="hb-t">Tasted</span><small>${plural(sum(W, nbOf), 'bottle')} · ${plural(W.length, 'wine')}</small><i>→</i></button>
    </div>
    ${drinkNext(doc, ui)}
    ${recent.length ? `<div class="sec-row"><h2 class="sec">Recently</h2><button class="link" data-goto="tasted">See all</button></div>
    <div class="hscroll">${recent.map(w => `<button class="rcard" data-open="${esc(w.id)}">
      <span class="rthumb pic-box">${pic(w)}</span>
      <span class="eyebrow">${w.lastDrunk ? fmtDate(w.lastDrunk) : 'Undated'}</span>
      <b>${esc(w.name)}</b><small>${esc([w.producer, w.vintage].filter(Boolean).join(', '))}</small>${grapeTag(w, 'sm')}
      <span class="lscore ${w.rating > 0 ? '' : 'none'}">${fmtScore(w.rating)}</span></button>`).join('')}</div>` : ''}
    ${all.length ? `<h2 class="sec">Your map</h2>
    <div class="mapwrap" id="homeMap">${homeMap(pts, key)}</div>
    <div id="regPanel">${regionPanel(doc, key)}</div>
    <div class="chips static reg-chips" id="regChips">${regionChips(all, key)}</div>` : ''}
  </section>`
}

// ---------- Cellar ----------
export const FKEYS = [['country', 'Country'], ['region', 'Region'], ['grape', 'Grape'], ['body', 'Body']]
export const fval = (w, k) => (k === 'body' ? bodyOf(w) : (w[k] || ''))

export function filtered(doc, ui) {
  const byStatus = doc.wines.filter(w => ui.status === 'all' || (ui.status === 'in' ? inStock(w) : w.consumed > 0))
  const q = ui.q.trim().toLowerCase()
  const L = byStatus.filter(w => (!ui.type || w.type === ui.type) && FKEYS.every(([k]) => !ui[k] || fval(w, k) === ui[k]) &&
    (!q || [w.name, w.producer, w.grape, w.region, w.country, w.type, w.vintage, w.notes].join(' ').toLowerCase().includes(q)))
  const sorts = {
    added: (a, b) => (b.added || '').localeCompare(a.added || '') || a.name.localeCompare(b.name),
    name: (a, b) => a.name.localeCompare(b.name),
    vintage: (a, b) => (+a.vintage || 0) - (+b.vintage || 0),
    price: (a, b) => (b.price || 0) - (a.price || 0),
    score: (a, b) => (b.rating || 0) - (a.rating || 0),
    ready: (a, b) => windowOf(a).to - windowOf(b).to,
  }
  L.sort(sorts[ui.sort] || sorts.added)
  return { byStatus, L }
}

export function wineCard(w) {
  const r = readiness(w)
  const right = w.rating > 0
    ? `<b class="score">${fmtScore(w.rating)}</b><i class="word">${scoreWord(w.rating)}</i>`
    : inStock(w)
      ? `<span class="pill">${w.qty} in stock</span><i class="word">${r.state === 'young' ? 'Ready ' + r.from : r.state === 'past' ? 'Drink now' : r.state === 'soon' ? 'Drink soon' : 'Ready'}</i>`
      : `<span class="pill dim">Not scored</span>`
  return `<article class="wcard" data-open="${esc(w.id)}" tabindex="0">
    <span class="wpic pic-box">${w.label || w.img ? pic(w) : shelfIcon(w)}</span>
    <div class="wbody">
      <div class="eyebrow">${esc([w.region || w.country, w.vintage].filter(Boolean).join(' · '))}</div>
      <h3 class="serif">${esc(w.name)}</h3>
      <div class="producer">${esc(w.producer || '')} ${flag(w.country)}</div>
      ${grapeTag(w)}
      <div class="wfoot">${right}</div>
    </div>
  </article>`
}

export function cellarView(doc, ui) {
  const st = doc.wines.filter(inStock)
  const n = sum(st, w => w.qty), val = sum(st, w => (w.price || 0) * w.qty)
  const byT = TYPES.map(t => ({ t, n: sum(st.filter(w => w.type === t), w => w.qty) })).filter(x => x.n)
  const tally = byT.flatMap(x => Array(x.n).fill(x.t)).slice(0, 36)
  const { byStatus, L } = filtered(doc, ui)
  const types = TYPES.filter(t => byStatus.some(w => w.type === t))
  const nf = FKEYS.filter(([k]) => ui[k]).length + (ui.type ? 1 : 0) + (ui.q ? 1 : 0)
  let body
  if (!L.length) body = `<div class="empty">${ui.status === 'in' && !nf ? 'Nothing in stock right now.<br>Tap <b>+</b> to add a bottle.' : 'No wines match.'}</div>`
  else if (ui.group) {
    const g = {}
    L.forEach(w => { const k = fval(w, ui.group) || 'Other'; (g[k] = g[k] || []).push(w) })
    const keys = Object.keys(g).sort((x, y) => ui.group === 'body' ? BODIES.indexOf(x) - BODIES.indexOf(y) : g[y].length - g[x].length || x.localeCompare(y))
    body = keys.map(k => `<h3 class="grp">${flag(k) ? flag(k) + ' ' : ''}${esc(k)}<span>${g[k].length}</span></h3>${g[k].map(wineCard).join('')}`).join('')
  } else body = L.map(wineCard).join('')

  return `<section class="hero">
    <div class="hero-bar">${menuBtn}<button class="text-btn" data-act="filters" aria-label="Filters and sorting">Filter${FKEYS.some(([k]) => ui[k]) || ui.group ? '<i class="badge-dot"></i>' : ''}</button></div>
    <h1 class="giant">Cellar</h1>
    <div class="hero-split"><div>
      <div class="kicker">In stock</div>
      <div class="bignum">${n}<span>${n === 1 ? 'bottle' : 'bottles'}</span></div></div>
      ${val ? `<div class="side-num"><div class="kicker dim">Value</div><div class="mid">${money(val, doc.currency)}</div></div>` : ''}
    </div>
    ${tally.length ? `<div class="tally">${tally.map(t => `<i style="--c:${TCOL[t]}"></i>`).join('')}${n > 36 ? `<b>+${n - 36}</b>` : ''}</div>
    <div class="legend">${byT.map(x => `<span><i style="background:${TCOL[x.t]}"></i>${x.n} ${typeWord(x.t)}</span>`).join('')}</div>` : ''}
  </section>
  <section class="pad">
    ${ui.status === 'in' && !nf ? peakPlanner(st, ui) : ''}
    <div class="seg" id="stSeg">${[['in', 'In stock'], ['out', 'Tasted'], ['all', 'All']].map(([k, l]) => `<button data-k="${k}" class="${ui.status === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <label class="search">${I.search}<input type="search" id="fQ" placeholder="Search collection, vintage, region…" value="${esc(ui.q)}" autocomplete="off"></label>
    ${types.length > 1 ? `<div class="chips" id="typeChips"><button data-t="" class="${!ui.type ? 'on' : ''}">All wines</button>${types.map(t => `<button data-t="${t}" class="${ui.type === t ? 'on' : ''}">${t}</button>`).join('')}</div>` : ''}
    <div class="count">${plural(L.length, 'wine')}${nf ? ` · <a href="#" data-act="clear">clear filters</a>` : ''}</div>
    <div class="list">${body}</div>
  </section>`
}


// ---------- Drink next (Home) ----------
// Four ways to choose tonight's bottle, each with its drinking window drawn on a timeline.
export const DN = [['soon', 'Open soon'], ['peak', 'At its peak'], ['easy', 'Weeknight'], ['special', 'Special']]
function dnLists(doc) {
  const Y = new Date().getFullYear()
  const rows = doc.wines.filter(inStock).map(w => { const r = readiness(w); return { w, r, pk: peakOf(r) } })
  const ready = rows.filter(x => x.r.state !== 'young')
  const prices = rows.map(x => +x.w.price).filter(p => p > 0).sort((a, b) => a - b)
  const q = f => prices.length ? prices[Math.min(prices.length - 1, Math.floor(prices.length * f))] : 0
  const lo = q(.5), hi = q(.75)
  const fine = w => /grand cru|premier cru|1er cru|riserva|reserva|barolo|barbaresco|brunello|amarone|champagne/i.test([w.name, w.region].join(' '))
  const urgency = (a, b) => a.r.to - b.r.to || a.r.from - b.r.from
  return {
    soon: [...rows].sort((a, b) => urgency(a, b)).filter((x, i) => x.r.to <= Y + 1 || i < 3),
    peak: rows.filter(x => Y >= x.pk[0] && Y <= x.pk[1]).sort((a, b) => a.pk[1] - b.pk[1]),
    easy: ready.filter(x => !fine(x.w) && (!(+x.w.price) || +x.w.price <= lo)).sort(urgency),
    special: ready.filter(x => fine(x.w) || x.w.type === 'Sparkling' || (hi && +x.w.price >= hi)).sort((a, b) => (+b.w.price || 0) - (+a.w.price || 0) || urgency(a, b)),
  }
}
function dnWhy(k, { w, r, pk }, cur) {
  const Y = new Date().getFullYear(), p = w.price ? ' · ' + money(w.price, cur) : ''
  if (r.state === 'past') return `Past its best since ${r.to}. Open it soon`
  if (r.state === 'young') return `Resting. Ready from ${r.from}`
  if (k === 'soon') return r.to <= Y ? `Its window closes this year` : r.to === Y + 1 ? `Its window closes next year` : `Best until ${r.to}`
  if (k === 'peak') return `At its peak until ${pk[1]}`
  if (k === 'easy') return `Ready and easy to open${p}`
  if (k === 'special') return `Worth an occasion${p}`
  return bestWindow(r)
}
// Big timeline for the chosen bottle: whole window, the peak inside it, and today.
function dnTimeline({ r, pk }) {
  const Y = new Date().getFullYear(), now = new Date()
  const a = Math.min(r.from, Y) - 1, b = Math.max(r.to, Y) + 2, span = b - a
  const x = y => ((y - a) / span * 100).toFixed(2)
  const nowX = x(Y + now.getMonth() / 12)
  const ticks = [[r.from, x(r.from)], [pk[0], x(pk[0])], [pk[1], x(pk[1] + 1)], [r.to, x(r.to + 1)]].filter((t, i, A) => A.findIndex(u => u[1] === t[1] || (i > 0 && Math.abs(u[1] - t[1]) < 9 && A.indexOf(u) < i)) === i)
  const side = nowX < 22 ? 'l' : nowX > 78 ? 'r' : ''
  const pos = r.state === 'young' ? 'Resting' : r.state === 'past' ? 'Past its best' : Y >= pk[0] && Y <= pk[1] ? 'At its peak' : Y < pk[0] ? 'Ready, still rising' : 'Ready, past its peak'
  return `<div class="dn-tl ${side}" style="--now:${nowX}%">
    <div class="dn-track"><i class="dn-win" style="left:${x(r.from)}%;width:${x(r.to + 1) - x(r.from)}%"></i><i class="dn-pk" style="left:${x(pk[0])}%;width:${x(pk[1] + 1) - x(pk[0])}%"></i><i class="dn-now"><b>Today · ${pos}</b></i></div>
    <div class="dn-ticks">${ticks.map(([y, p]) => `<span style="left:${p}%">${y}</span>`).join('')}</div>
    <div class="dn-legend"><span>Ready <b>${r.from}</b></span><span>Peak <b>${pk[0]}${pk[1] > pk[0] ? '–' + String(pk[1]).slice(2) : ''}</b></span><span>Until <b>${r.to}</b></span></div>
  </div>`
}
export function drinkNext(doc, ui) {
  const L = dnLists(doc), k = 'soon', list = L[k].slice(0, 3)
  if (!doc.wines.some(inStock)) return ''
  const Y = new Date().getFullYear()
  const open = list.some(x => x.w.id === ui.dnOpen) ? ui.dnOpen : list[0]?.w.id
  const row = x => { const p = x.r.to < Y; return `<button class="pk-row dn-row" data-dnx="${esc(x.w.id)}" aria-expanded="false">
      <span class="pk-name"><b>${esc(x.w.name)}${x.w.vintage ? ' ' + x.w.vintage : ''}</b><small>${esc(x.r.state !== 'past' ? [x.w.producer, x.w.qty > 1 ? x.w.qty + ' bottles' : ''].filter(Boolean).join(' · ') : dnWhy(k, x, doc.currency))}</small></span>
      <span class="pk-track">${p ? '<i class="pk-past">Past its best</i>' : `<i class="pk-win" style="left:${Math.max(0, (x.r.from - Y) * 10)}%;width:${Math.max(0, Math.min(100, (x.r.to + 1 - Y) * 10) - Math.max(0, (x.r.from - Y) * 10))}%"></i><i class="pk-top" style="left:${Math.max(0, (x.pk[0] - Y) * 10)}%;width:${Math.max(0, Math.min(100, (x.pk[1] + 1 - Y) * 10) - Math.max(0, (x.pk[0] - Y) * 10))}%"></i>`}<i class="pk-now" style="left:${new Date().getMonth() / 120 * 100}%"></i></span>
      <span class="pk-when">${p ? 'Open now' : x.r.state === 'young' ? 'From ' + x.r.from : 'Until ' + x.r.to}</span></button>` }
  const card = f => `<div class="dn-feat">
      <button class="dn-top" data-open="${esc(f.w.id)}"><span class="dn-pic pic-box">${pic(f.w)}</span>
        <span class="dn-t"><span class="eyebrow">${esc([f.w.region || f.w.country, f.w.vintage].filter(Boolean).join(' · '))}</span>
        <b class="serif">${esc(f.w.name)}</b><small>${esc(f.w.producer || '')}${f.w.qty > 1 ? ` · ${f.w.qty} bottles` : ''}</small>
        <span class="dn-why">${esc(dnWhy(k, f, doc.currency))}</span></span></button>
      ${dnTimeline(f)}
      <div class="row-btns"><button class="btn wide" data-taste="${esc(f.w.id)}">Open &amp; taste</button><button class="btn ghost" data-open="${esc(f.w.id)}">Details</button></div>
    </div>`
  return `<section class="dn">
    <div class="sec-row"><h2 class="sec">Drink next</h2><button class="link" data-goto="cellar">Peak planner</button></div>
    <div class="dn-body" id="dnBody">${list.length ? list.map(x => `<div class="dn-item${x.w.id === open ? ' open' : ''}" data-dni="${esc(x.w.id)}">
      <div class="dn-fold dn-r"><div>${row(x)}</div></div>
      <div class="dn-fold dn-x"><div>${card(x)}</div></div>
    </div>`).join('') : `<p class="dn-empty">Nothing needs opening.</p>`}</div>
  </section>`
}

// ---------- Peak planner (Cellar) ----------
// Each bottle in stock on a timeline: its drinking window, the stretch where it is at its best, and a line for now.
function peakOf(r) { const span = Math.max(1, r.to - r.from + 1); return [r.from + Math.floor(span * .3), r.from + Math.max(0, Math.ceil(span * .75) - 1)] }
export function peakPlanner(st, ui) {
  if (!st.length) return ''
  const now = new Date(), Y = now.getFullYear(), N = 10, yrs = Array.from({ length: N }, (_, i) => Y + i)
  const rows = st.map(w => { const r = readiness(w); return { w, r, pk: peakOf(r) } }).sort((a, b) => a.r.to - b.r.to || a.r.from - b.r.from)
  const atPeak = yrs.map(y => sum(rows.filter(x => y >= x.pk[0] && y <= x.pk[1]), x => x.w.qty))
  const mx = Math.max(1, ...atPeak)
  const pos = y => Math.min(100, Math.max(0, (y - Y) / N * 100))
  const nowX = ((now.getMonth() + now.getDate() / 31) / 12) / N * 100
  const soon = rows.filter(x => x.r.to <= Y + 1)
  const show = ui.peakAll ? rows : rows.slice(0, 6)
  return `<div class="card peak">
    <div class="card-h">Peak planner</div>
    <p class="peak-lede">${soon.length ? `<b>${plural(sum(soon, x => x.w.qty), 'bottle')}</b> should be opened by ${Y + 1}.` : 'Nothing needs opening soon. Everything is resting well.'}</p>
    <div class="peak-years">${yrs.map((y, i) => `<div class="${i === 0 ? 'cur' : ''}"><span class="pk-col"><i style="height:${atPeak[i] ? Math.max(14, atPeak[i] / mx * 100) : 0}%"></i></span><em>${atPeak[i] || ''}</em><span class="pk-y">${i === 0 ? 'Now' : "'" + String(y).slice(2)}</span></div>`).join('')}</div>
    <div class="peak-cap">Bottles at their peak each year</div>
    <div class="peak-rows">${show.map(({ w, r, pk }) => {
      const a = Math.max(r.from, Y), b = Math.min(r.to + 1, Y + N), pa = Math.max(pk[0], Y), pb = Math.min(pk[1] + 1, Y + N)
      const past = r.to < Y
      return `<button class="pk-row" data-open="${esc(w.id)}">
        <span class="pk-name"><b>${esc(w.name)}${w.vintage ? ' ' + w.vintage : ''}</b><small>${esc(w.producer || '')}${w.qty > 1 ? ' · ' + w.qty + ' bottles' : ''}</small></span>
        <span class="pk-track">${past ? '<i class="pk-past">Past its best</i>' : `${b > a ? `<i class="pk-win" style="left:${pos(a)}%;width:${pos(b) - pos(a)}%"></i>` : ''}${pb > pa ? `<i class="pk-top" style="left:${pos(pa)}%;width:${pos(pb) - pos(pa)}%"></i>` : ''}`}<i class="pk-now" style="left:${nowX}%"></i></span>
        <span class="pk-when">${past ? 'Open now' : r.state === 'young' ? 'From ' + r.from : 'Until ' + r.to}</span></button>`
    }).join('')}</div>
    ${rows.length > 6 ? `<button class="link pk-more" data-act="peakall">${ui.peakAll ? 'Show fewer' : `Show all ${rows.length}`}</button>` : ''}
    <div class="peak-key"><span><i class="k-win"></i>Ready</span><span><i class="k-top"></i>At its peak</span><span><i class="k-now"></i>Today</span></div>
  </div>`
}

// ---------- Vintage chart (Tasted) ----------
export const VINT_YEARS = Array.from({ length: 11 }, (_, i) => new Date().getFullYear() - 12 + i)
export const VWORDS = ['', 'Difficult', 'Fair', 'Good', 'Very good', 'Exceptional']
export function topRegions(doc) {
  const m = {}
  doc.wines.forEach(w => { if (w.region) m[w.region] = (m[w.region] || 0) + (w.consumed || 0) + (w.qty || 0) })
  return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 6).map(x => x[0])
}
export function vintageChart(doc, ui) {
  const V = doc.vint
  const regs = topRegions(doc)
  if (!regs.length) return ''
  if (!V?.data?.length) return ui.vintBusy ? `<div class="card vint"><div class="card-h">Vintage chart</div><p class="writing left">Gathering vintage reports for your regions…</p></div>` : ''
  const mine = new Set(doc.wines.filter(w => w.vintage && w.region).map(w => w.region + '|' + w.vintage))
  const sel = ui.vsel && ui.vsel.split('|')
  const cell = V.data.find(r => sel && r.region === sel[0])?.years.find(y => String(y.year) === sel?.[1])
  return `<div class="card vint"><div class="card-h">Vintage chart</div>
    <p class="peak-lede">How each year turned out in the regions you drink most. Tap a square.</p>
    <div class="vgrid"><div class="vyears">${VINT_YEARS.map(y => `<span>'${String(y).slice(2)}</span>`).join('')}</div>
      ${V.data.map(r => `<div class="vreg">${esc(r.region)}</div><div class="vrow">${VINT_YEARS.map(y => {
        const c = r.years.find(x => x.year === y), sc = c?.score || 0, k = r.region + '|' + y
        return `<button class="vc s${sc}${mine.has(k) ? ' own' : ''}${ui.vsel === k ? ' on' : ''}" data-vc="${esc(k)}" aria-label="${esc(r.region)} ${y}: ${VWORDS[sc] || 'no report'}"></button>`
      }).join('')}</div>`).join('')}</div>
    <div class="vnote">${cell ? `<b>${esc(sel[0])} ${sel[1]}</b><span class="vword">${VWORDS[cell.score] || 'No report'}</span><p>${esc(cell.note || '')}</p>` : '<span class="muted">The ringed squares are vintages you own or have drunk.</span>'}</div>
    <div class="vkey">${[1, 2, 3, 4, 5].map(n => `<span><i class="vc s${n}"></i>${VWORDS[n]}</span>`).join('')}<span><i class="vc s3 own"></i>Yours</span></div>
  </div>`
}

// ---------- Tasted ----------
function group(list, key, val) {
  const m = {}
  list.forEach(w => { const k = (key === 'body' ? bodyOf(w) : w[key] || '').trim(); if (k) (m[k] = m[k] || []).push(w) })
  return Object.entries(m).map(([k, ws]) => ({ k, ws, v: val(ws) }))
}
function bars(rows, fmt, colFn) {
  if (!rows.length) return '<div class="muted small">Nothing yet.</div>'
  const max = Math.max(...rows.map(r => r.v)) || 1
  return rows.map(r => `<div class="bar"><span class="lbl">${flag(r.k) ? flag(r.k) + ' ' : ''}${esc(r.k)}</span><span class="track"><span class="fill" style="width:${Math.max(3, r.v / max * 100)}%;${colFn ? 'background:' + colFn(r.k) : ''}"></span></span><span class="v">${fmt(r)}</span></div>`).join('')
}

// "What you've had" in chapters: a busy month gets its own card, quiet months are put together,
// so no card holds a single lonely bottle.
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
function chaptersOf(log, enough = 4) {
  const months = []
  log.forEach(w => { const k = w.lastDrunk ? w.lastDrunk.slice(0, 7) : 'undated'; const last = months[months.length - 1]; if (last?.k === k) last.ws.push(w); else months.push({ k, ws: [w] }) })
  const dated = months.filter(m => m.k !== 'undated'), out = []
  let cur = null
  for (const m of dated) {
    if (!cur) cur = { from: m.k, to: m.k, ws: [] }
    cur.from = m.k; cur.ws.push(...m.ws)
    if (sum(cur.ws, nbOf) >= enough) { out.push(cur); cur = null }
  }
  // a short tail joins the chapter before it
  if (cur) { if (out.length && sum(cur.ws, nbOf) < enough - 1) { const p = out[out.length - 1]; p.from = cur.from; p.ws.push(...cur.ws) } else out.push(cur) }
  const label = c => {
    const [y1, m1] = c.from.split('-').map(Number), [y2, m2] = c.to.split('-').map(Number)
    if (c.from === c.to) return { title: MONTH[m2 - 1], year: String(y2) }
    if (y1 === y2) return { title: `${MON[m1 - 1]} – ${MON[m2 - 1]}`, year: String(y2) }
    return { title: `${MON[m1 - 1]} – ${MON[m2 - 1]}`, year: `${y1} – ${String(y2).slice(2)}` }
  }
  const undated = months.find(m => m.k === 'undated')
  return [...out.map(c => ({ ...label(c), ws: c.ws })), ...(undated ? [{ title: 'Earlier', year: '', ws: undated.ws }] : [])]
}
// A few plain sentences about everything you've had.
function hadSummary(W, bottles, topR, best) {
  const dates = W.flatMap(w => [w.lastDrunk, ...(w.tastings || []).map(t => t.d)]).filter(Boolean).sort()
  const since = dates[0] ? new Date(dates[0] + 'T12:00') : null
  const sinceTxt = since ? ` since ${MONTH[since.getMonth()]}${since.getFullYear() !== new Date().getFullYear() ? ' ' + since.getFullYear() : ''}` : ''
  const byType = {}, byCountry = {}
  W.forEach(w => { byType[w.type] = (byType[w.type] || 0) + nbOf(w); if (w.country) byCountry[w.country] = (byCountry[w.country] || 0) + nbOf(w) })
  const [tt, tn] = Object.entries(byType).sort((a, b) => b[1] - a[1])[0] || []
  const [tc] = Object.entries(byCountry).sort((a, b) => b[1] - a[1])[0] || []
  const kind = { Red: 'reds', White: 'whites', Rosé: 'rosés', Sparkling: 'sparkling wines', Dessert: 'dessert wines', Fortified: 'fortified wines', Orange: 'orange wines' }[tt] || 'wines'
  const parts = [`<b>${plural(bottles, 'bottle')}</b>${sinceTxt}${tn / bottles >= .5 ? `, mostly ${kind}${tc ? ` from ${esc(tc)}` : ''}` : tc ? `, most of them from ${esc(tc)}` : ''}.`]
  if (topR && topR.v > 1) parts.push(`${esc(topR.k)} comes up most often.`)
  if (best) parts.push(`Your top score went to ${esc([best.producer, best.name].filter(Boolean).join(' ').trim() || best.name)}${best.vintage ? ' ' + best.vintage : ''}, ${/^(8|11|18)/.test(fmtScore(best.rating)) ? 'an' : 'a'} ${fmtScore(best.rating)}.`)
  return parts.join(' ')
}

export function tastedView(doc, ui) {
  const W = doc.wines.filter(w => w.consumed > 0)
  if (!W.length) return `<section class="hero"><div class="hero-bar">${menuBtn}<span></span></div><h1 class="giant">Tasted</h1>
    <div class="empty-hero">${I.star}<h2 class="serif">No tastings yet</h2><p>Open a bottle from <b>Drink next</b> or your Cellar and it will appear here with your score.</p></div></section>`
  const nb = w => w.consumed || 0
  const bottles = sum(W, nb), R = W.filter(w => w.rating > 0), sumB = ws => sum(ws, nb)
  const countries = new Set(W.map(w => w.country).filter(Boolean)), regions = new Set(W.map(w => w.region).filter(Boolean))
  const oldB = sumB(W.filter(w => OLD_WORLD.includes(w.country))), op = Math.round(oldB / bottles * 100)
  const topG = group(W, 'grape', sumB).sort((a, b) => b.v - a.v)[0], topR = group(W, 'region', sumB).sort((a, b) => b.v - a.v)[0]
  const best = [...R].sort((a, b) => b.rating - a.rating)[0]
  const gk = ui.taste

  // map
  const pm = {}, beyond = {}
  W.forEach(w => {
    const key = w.region || w.country; if (!key) return
    const c = REG[w.region] || CEN[w.country]
    if (inMap(c)) (pm[key] = pm[key] || { k: key, lon: c[0], lat: c[1], n: 0 }).n += nb(w)
    else { const k = (w.region ? w.region + ', ' : '') + w.country; beyond[k] = (beyond[k] || 0) + nb(w) }
  })

  const hist = Array.from({ length: 10 }, (_, i) => R.filter(w => Math.max(1, Math.ceil(w.rating)) === i + 1).length), hm = Math.max(1, ...hist)
  const loved = group(R, gk, ws => avg(ws.map(w => w.rating))).sort((a, b) => b.v - a.v).slice(0, 6)
  const drank = group(W, gk, sumB).sort((a, b) => b.v - a.v).slice(0, 6)
  const todo = W.filter(w => !(w.rating > 0))

  // log grouped by month of last drink
  const log = [...W].sort((a, b) => (b.lastDrunk || '').localeCompare(a.lastDrunk || ''))
  const chapters = chaptersOf(log)
  const recap = hadSummary(W, bottles, topR, best)

  return `<section class="hero band tasted-hero">
    <div class="hero-bar">${menuBtn}<h1 class="title-center">Tasted</h1><span></span></div>
    <div class="hero-split"><div><div class="kicker">Bottles consumed</div><div class="bignum">${bottles}<span>bottles</span></div></div>
      ${R.length ? `<div class="side-num"><div class="kicker dim">Avg score</div><div class="mid">${avg(R.map(w => w.rating)).toFixed(1)}</div></div>` : ''}</div>
    <p class="insight"><b>${op}%</b> Old World. Your go-to is <b>${esc(topR?.k || '–')}</b>${topG ? `, mostly <b>${esc(topG.k)}</b>` : ''}.${best ? ` Top score: <b>${esc(best.name)}</b> (${fmtScore(best.rating)}).` : ''}</p>
  </section>
  <section class="pad">
    <div class="kpis">
      <div class="kpi"><b>${W.length}</b><span>Wines</span></div>
      <div class="kpi"><b>${countries.size}</b><span>Countries</span></div>
      <div class="kpi"><b>${regions.size}</b><span>Regions</span></div>
      <div class="kpi"><b>${R.length}</b><span>Scored</span></div>
    </div>
    ${todo.length ? `<button class="card nudge" data-act="todo"><span><b>${plural(todo.length, 'bottle')} to score</b><small>Tap to score them while you remember</small></span></button>` : ''}
    <div class="card"><div class="card-h">Regions you've tasted</div>
      <div class="mapwrap">${mapSvg(Object.values(pm))}</div>
      ${Object.keys(beyond).length ? `<div class="muted small" style="margin:10px 0 6px">Beyond the map</div><div class="chips static">${Object.entries(beyond).sort((a, b) => b[1] - a[1]).map(([k, n]) => `<span class="chip">${flag(k.split(', ').pop())} ${esc(k)} <i>${n}</i></span>`).join('')}</div>` : ''}
    </div>
    <div class="card"><div class="card-h">Old World vs New World</div>
      <div class="split"><div style="width:${op}%"></div></div>
      <div class="split-l"><span><b>${op}%</b> Old World</span><span><b>${100 - op}%</b> New World</span></div>
      <div style="height:12px"></div>${bars(group(W, 'grape', sumB).sort((a, b) => b.v - a.v).slice(0, 6), r => r.v + ' btl')}
    </div>
    ${vintageChart(doc, ui)}
    <div class="seg" id="tasteSeg">${['country', 'region', 'grape', 'type'].map(k => `<button data-k="${k}" class="${gk === k ? 'on' : ''}">${k[0].toUpperCase() + k.slice(1)}</button>`).join('')}</div>
    <div class="card"><div class="card-h">Your best-rated ${gk === 'country' ? 'countries' : gk + 's'}</div>${bars(loved, r => r.v.toFixed(1), gk === 'type' ? k => TCOL[k] : null)}</div>
    <div class="card"><div class="card-h">What you drink most</div>${bars(drank, r => r.v + ' btl', gk === 'type' ? k => TCOL[k] : null)}</div>
    <h2 class="sec serif">What you've had</h2>
    ${recap ? `<p class="had-recap">${recap}</p>` : ''}
    <div class="hscroll mo-scroll">${chapters.map(({ title, year, ws }) => { const n = sum(ws, nbOf)
      return `<article class="mo-card">
        <header class="mo-h"><span class="mo-m serif">${esc(title)}</span><span class="mo-y">${esc(year)}</span></header>
        <div class="mo-sub">${plural(n, 'bottle')}</div>
        <div class="shelf">${ws.map(w => `<button class="sb" data-open="${esc(w.id)}"><span class="sb-pic pic-box">${w.label || w.img ? pic(w) : shelfIcon(w)}</span><em class="${w.rating > 0 ? '' : 'none'}">${w.rating > 0 ? fmtScore(w.rating) : '–'}</em><span class="sb-n">${esc(w.name)}</span></button>`).join('')}</div>
      </article>` }).join('')}</div>
  </section>`
}


// Label-style heading: appellation on top, the wine (or estate) as the big title.
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[-–]/g, ' ').replace(/\s+/g, ' ').trim()
const GENERIC = /^(grand cru|premier cru|1er cru|cru bourgeois|grand cru classe|riserva|reserva|gran reserva|crianza|reserve|grande reserve|rosso|bianco|rouge|blanc|superiore|classico|villages|tinto)?$/
export function headline(w) {
  w = { ...w, region: regionOnly(w) }
  const name = w.name || '', reg = norm(w.region), n = norm(name)
  let app = w.region || w.country || '', title = name, sub = [w.producer, w.vintage]
  if (reg && n.includes(reg)) {
    const rest = n.replace(reg, '').trim()
    if (GENERIC.test(rest) || rest === norm(w.grape)) { app = name; title = w.producer || name; sub = [w.vintage] }
    else if (n.startsWith(reg)) { app = w.region; title = name.slice(w.region.length).trim() || name }
    else { app = w.region; title = name }
  } else if (norm(w.grape) && n === norm(w.grape) && w.producer) { title = w.producer; sub = [w.vintage] }
  return { app: [app, w.country !== app ? w.country : ''].filter(Boolean).join(', '), title, sub: sub.filter(Boolean).join(', ') }
}
export function regionOnly(w) {
  const r = String(w.region || '').trim(), c = String(w.country || '').trim()
  return c && r.toLowerCase().endsWith(', ' + c.toLowerCase()) ? r.slice(0, -(c.length + 2)).trim() : r === c ? '' : r
}
export function bestWindow(r) {
  if (r.state === 'young') return `Best from ${r.from} to ${r.to}`
  if (r.state === 'past') return `Was best until ${r.to}`
  return `Best now until ${r.to}`
}

// ---------- Bottle detail ----------
export function detailView(w, doc, writing = false, finding = false) {
  const r = readiness(w), k = w.know || {}, H = headline(w)
  const last = (w.tastings || []).slice(-1)[0]
  const facts = [
    ['Grape', w.grape], ['Body', bodyOf(w)], ['Price', w.price ? money(w.price, doc.currency) : ''],
    ['In stock', w.qty ? String(w.qty) : '0'], ['Consumed', w.consumed ? plural(w.consumed, 'bottle') : ''],
    ['Last consumed', fmtDate(w.lastDrunk)],
    ['Community', w.ct ? w.ct + ' / 100' : ''], ['Added', fmtDate(w.added)],
  ].filter(f => f[1])
  return `<div class="detail">
    <div class="d-top"><button class="icon-btn" data-close aria-label="Back">${I.back}</button><span class="d-mini" aria-hidden="true">${esc(H.title || w.name)}${w.vintage ? ` <i>${esc(w.vintage)}</i>` : ''}</span><span class="d-tr"><button class="icon-btn" data-share="${esc(w.id)}" aria-label="Share">${I.share}</button><button class="icon-btn" data-edit="${esc(w.id)}" aria-label="Edit wine">${I.edit}</button></span></div>
    <div class="d-hero pic-hero">
      <div class="d-bottle">${pic(w, 'huge')}</div>
      ${finding ? '<div class="pic-finding"><span class="dots3"><i></i><i></i><i></i></span>Finding the bottle photo…</div>' : w.label || w.img ? `<button class="pic-note" data-picfix="${esc(w.id)}">${w.img && w.pic?.src ? `From ${esc(w.pic.src)}${w.pic.match && w.pic.match !== 'exact' ? ' · ' + esc(w.pic.match) : ''}` : ''}<u>Change photo</u></button>` : `<div class="photo-acts">
        <label class="photo-btn">${I.camera}<span>Add photo</span><input type="file" accept="image/*" data-photo="${esc(w.id)}" hidden></label>
        <button class="photo-btn" data-picfind="${esc(w.id)}">Find it for me</button>
        <button class="photo-btn" data-imglink="${esc(w.id)}">Paste photo link</button>
      </div>`}
    </div>
    <div class="d-body">
    <div class="d-head">
      <div class="eyebrow spaced">${esc(H.app)}</div>
      <h1 class="serif">${esc(H.title)}</h1>
      ${H.sub ? `<div class="d-sub">${esc(H.sub)}</div>` : ''}
      <div class="tags center">${w.grape ? `<span class="tag grape-tag" style="--tc:${TCOL[w.type] || 'var(--sage)'}">${esc(w.grape)}</span>` : ''}<span class="tag">${esc(bodyOf(w))} body</span></div>
      <div class="d-window">${esc(bestWindow(r))}${r.estimated ? ' <i>(est.)</i>' : ''}</div>
    </div>
    <div class="pad">
      ${w.consumed > 0 ? `<div class="card score-card" data-score="${esc(w.id)}">
        <div class="card-h">Your score<span class="sv" id="sv"></span></div>
        <div class="score-big"><b id="scoreN">${fmtScore(w.rating)}</b><span id="scoreW">${scoreWord(w.rating)}</span></div>
        ${sliderHtml({ k: 'score', min: 0, max: 10, step: 0.5, val: w.rating || 0, label: 'Score from 0 to 10' })}
        <div class="rng-l"><span>0</span><span>5</span><span>10</span></div>
      </div>` : ''}
      <div class="card cream">
        <div class="cream-h">Tasting notes<button class="mini" data-notes="${esc(w.id)}" aria-label="Edit your notes">${I.edit}</button></div>
        ${w.notes ? `<p class="quote mine">“${esc(w.notes)}”</p>` : ''}
        ${k.n ? `<p class="quote">${esc(k.n)}</p>` : ''}
        ${!w.notes && !k.n ? (writing ? '<p class="quote dim writing">Writing the notes…</p>' : '<p class="quote dim">No notes yet. Tap the pencil to add yours.</p>') : ''}
        ${last?.aromas?.length ? `<div class="tags">${last.aromas.map(a => `<span class="tag">${esc(a)}</span>`).join('')}</div>` : ''}
      </div>
      ${k.k ? `<div class="card"><div class="card-h">Information</div><p class="p">${esc(k.k)}</p></div>` : ''}
      ${k.t || k.p || k.s || k.c ? `<div class="card palate"><div class="card-h">For your palate</div>${k.t ? `<p class="p">${esc(k.t)}</p>` : ''}
        ${k.p || k.s || k.c ? `<dl class="tips">${[['Pair with', k.p], ['Serve', k.s], ['In your cellar', k.c]].filter(x => x[1]).map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>` : ''}</div>` : ''}
      <div class="card facts">${facts.map(([a, b]) => `<div><span>${a}</span><b>${esc(b)}</b></div>`).join('')}</div>
      ${(w.tastings || []).length ? `<div class="card"><div class="card-h">Your tastings<small class="tsw-hint">Swipe to edit or remove</small></div>
        ${[...w.tastings].reverse().map(t => `<div class="tsw" data-tsw="${esc(tid(t))}"><div class="tsw-acts"><button data-tedit="${esc(tid(t))}">${I.edit}<span>Edit</span></button><button class="del" data-tdel="${esc(tid(t))}">${I.close}<span>Remove</span></button></div>
          <div class="trow"><div><b>${fmtDate(t.d)}</b>${t.score > 0 ? `<span class="lscore sm">${fmtScore(t.score)}</span>` : ''}</div>
          <small class="t-line">${esc(tastingLine(t))}</small>
          ${t.aromas?.length ? `<small>${esc(t.aromas.join(', '))}</small>` : ''}${t.ready ? `<small class="t-ready">${esc(t.ready)}</small>` : ''}${t.where === 'out' ? '<small class="t-ready">Not from my cellar</small>' : ''}
          ${t.notes ? `<p>“${esc(t.notes)}”</p>` : ''}</div></div>`).join('')}</div>` : ''}
      ${k.m ? `<section class="maker"><div class="eyebrow spaced">The winemaker</div><h2 class="serif">${esc(w.producer || H.title)}</h2><p class="p">${esc(k.m)}</p>${/^https:\/\/[^\s"<>]+$/.test(k.w || '') ? `<a class="link-out" href="${esc(k.w)}" target="_blank" rel="noopener">Visit the winery</a>` : ''}</section>`
        : writing ? `<p class="writing">Looking up the winemaker…</p>` : w.noteErr ? `<p class="note-err">The notes could not be written just now.<small>${esc(w.noteErr)}</small><button class="link" data-renotes="${esc(w.id)}">Try again</button></p>` : ''}
      ${w.region || w.country ? `<section class="region-card"><div class="eyebrow spaced">The region</div>
        <div class="regmap" data-regmap></div>
        <div class="rm-cap"><h2 class="serif">${esc(regionOnly(w) || w.country)}</h2><span class="rm-coord">${esc(regionOnly(w) && w.country ? w.country : '')}</span></div>
        ${k.r ? `<p class="p">${esc(k.r)}</p>` : ''}</section>` : ''}
    </div>
    </div>
    <div class="d-actions">
      ${inStock(w)
        ? `<button class="btn wide" data-taste="${esc(w.id)}">Open &amp; taste</button><button class="btn ghost" data-addbottle="${esc(w.id)}" aria-label="Add one bottle">${I.plus}1</button>`
        : `<button class="btn wide" data-addbottle="${esc(w.id)}">Add to cellar</button><button class="btn ghost" data-taste="${esc(w.id)}">Log tasting</button>`}
    </div>
  </div>`
}
