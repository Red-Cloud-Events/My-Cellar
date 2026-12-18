// Share to Instagram: "Now pouring" stickers (see-through PNGs) and a story card, drawn on the phone.
import { palWord, fmtScore, scoreWord, fmtDate, esc } from './wine.js'
import { headline, regionOnly } from './views.js'
import { labelUrl, labelBust } from './store.js'
import { cutout } from './cutout.js'

const SAGE = '#434A38', CREAM = '#F5F5EE', INK = '#1d1f19', MUTE = '#8a8d80', WINE = '#7A2E3A', LINE = 'rgba(67,74,56,.18)'
const F = { serif: '"Instrument Serif", Georgia, serif', text: '"Source Serif 4", Georgia, serif', sans: 'Inter, "Helvetica Neue", Arial, sans-serif', mono: '"IBM Plex Mono", Menlo, monospace' }
const BOTTLE = new Path2D('M18.2 3H21.8V30C21.8 36 29 38 29 46V93Q29 96 26 96H14Q11 96 11 93V46C11 38 18.2 36 18.2 30Z')
const P_B = new Path2D('M0-.9H-4C-5-.9-5.5-2.4-6.5-2.4H-14.2Q-15-2.4-15-1.6V1.6Q-15 2.4-14.2 2.4H-6.5C-5.5 2.4-5 .9-4 .9H0Z')
const P_W = new Path2D('M4.6 14.6h10.8c-.4 2.6-2 4.7-5.4 5-3.4-.3-5-2.4-5.4-5z')
const P_G = new Path2D('M4 10.2h12c.3 4.6-.8 8.8-6 9.4-5.2-.6-6.3-4.8-6-9.4zM10 19.6v7M6.8 27.4h6.4')

function canvas(w, h, s = 3) {
  const c = document.createElement('canvas'); c.width = Math.round(w * s); c.height = Math.round(h * s)
  const x = c.getContext('2d'); x.scale(s, s); x.textBaseline = 'alphabetic'; return [c, x]
}
// Letter-spaced text (canvas letterSpacing isn't everywhere yet).
function spaced(x, t, X, Y, ls, align = 'left') {
  const ws = [...t].map(ch => x.measureText(ch).width), tot = ws.reduce((a, b) => a + b, 0) + ls * (ws.length - 1)
  let px = align === 'center' ? X - tot / 2 : align === 'right' ? X - tot : X
  const al = x.textAlign; x.textAlign = 'left'
  ;[...t].forEach((ch, i) => { x.fillText(ch, px, Y); px += ws[i] + ls })
  x.textAlign = al; return tot
}
// Wrap to at most n lines, shrinking the font until it fits.
function fit(x, t, maxW, font, size, min, n = 2) {
  for (let s = size; s >= min; s -= 1) {
    x.font = font(s); const words = String(t).split(/\s+/), lines = []; let cur = ''
    for (const wd of words) { const tr = cur ? cur + ' ' + wd : wd; if (x.measureText(tr).width <= maxW || !cur) cur = tr; else { lines.push(cur); cur = wd } }
    lines.push(cur)
    if (lines.length <= n && lines.every(l => x.measureText(l).width <= maxW)) return { lines, size: s }
  }
  x.font = font(min); const words = String(t).split(/\s+/); let l = ''
  for (const wd of words) { if (x.measureText(l + ' ' + wd + '…').width > maxW * n) break; l = l ? l + ' ' + wd : wd }
  return { lines: fit(x, l + '…', maxW, font, min, min, n).lines, size: min }
}
function rr(x, X, Y, w, h, r) { x.beginPath(); x.roundRect ? x.roundRect(X, Y, w, h, r) : x.rect(X, Y, w, h) }
function pour(x, X, Y, h, col) {   // the pouring glass from Home, mid-pour
  const k = h / 35; x.save(); x.translate(X + 4 * k, Y + 5 * k); x.scale(k, k)
  x.save(); x.translate(10.2, 4.6); x.rotate(30 * Math.PI / 180); x.fillStyle = col; x.fill(P_B); x.restore()
  x.strokeStyle = WINE; x.lineWidth = 1.1; x.lineCap = 'round'; x.setLineDash([2.4, 1.6]); x.beginPath(); x.moveTo(10.2, 5.6); x.lineTo(10.2, 16); x.stroke(); x.setLineDash([])
  x.globalAlpha = .9; x.fillStyle = WINE; x.fill(P_W); x.globalAlpha = 1
  x.strokeStyle = col; x.lineWidth = 1.2; x.lineJoin = 'round'; x.stroke(P_G); x.restore()
}
function shadow(x, a = .3, blur = 18, y = 6) { x.shadowColor = `rgba(0,0,0,${a})`; x.shadowBlur = blur; x.shadowOffsetY = y }
function noShadow(x) { x.shadowColor = 'transparent'; x.shadowBlur = 0; x.shadowOffsetY = 0 }

// Bottle photo: the cleaned one, or clean it now; else a drawn bottle.
const loadImg = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src })
async function bottleOf(w) {
  if (!w.label) return null
  const src = `${labelUrl(w.id)}?v=${labelBust(w.id) || 'l' + w.label}`
  try {
    if (w.label === 2) return { img: await loadImg(src) }
    const blob = await (await fetch(src)).blob(), cut = await cutout(blob).catch(() => null)
    if (cut) return { img: await loadImg(URL.createObjectURL(cut)) }
    return { img: await loadImg(URL.createObjectURL(blob)), white: true }
  } catch { return null }
}
function drawBottle(x, b, X, Y, W, H, dark) {
  if (b?.img && !(b.white && dark)) {
    const r = Math.min(W / b.img.width, H / b.img.height), w = b.img.width * r, h = b.img.height * r
    x.save(); if (b.white) x.globalCompositeOperation = 'multiply'; else shadow(x, dark ? .45 : .28, 14, 6)
    x.drawImage(b.img, X + (W - w) / 2, Y + (H - h) / 2, w, h); x.restore(); return
  }
  const k = Math.min(W / 40, H / 100); x.save(); x.translate(X + (W - 40 * k) / 2 - 0, Y + (H - 100 * k) / 2); x.scale(k, k)
  shadow(x, .3, 10 / k, 4 / k); x.fillStyle = '#231a17'; x.fill(BOTTLE); noShadow(x)
  x.fillStyle = WINE; x.fillRect(17.6, 3, 4.8, 10); x.fillStyle = '#F3EEE1'; x.fillRect(12.6, 56, 14.8, 20); x.restore()
}

function info(w) {
  const H = headline(w), name = [H.title || w.name, w.vintage].filter(Boolean).join(' ')
  const reg = regionOnly(w)
  return { name, sub: [w.producer && w.producer !== H.title ? w.producer : '', reg || w.country].filter(Boolean).join(' · '), place: [reg, w.country].filter(Boolean).join(', '), reg: reg || w.country || '' }
}

// ---------- 1 · the card ----------
function card(w, b) {
  const P = 20, W = 330, H = 172, [c, x] = canvas(W + P * 2, H + P * 2), L = P, T = P - 4, d = info(w)
  shadow(x, .28, 26, 8); rr(x, L, T, W, H, 22); x.fillStyle = CREAM; x.fill(); noShadow(x)
  drawBottle(x, b, L + 14, T + 14, 48, 108, false)
  const tx = L + 78, tw = W - 78 - 16
  pour(x, tx - 3, T + 18, 22, SAGE)
  x.fillStyle = SAGE; x.font = `600 8.5px ${F.sans}`; spaced(x, 'NOW POURING', tx + 17, T + 35, 2)
  const nm = fit(x, d.name, tw, s => `400 ${s}px ${F.serif}`, 28, 18, 2), lh = nm.size * 1.02
  x.fillStyle = INK; x.font = `400 ${nm.size}px ${F.serif}`
  const top = T + 50 + (nm.lines.length === 1 ? 14 : 0)
  nm.lines.forEach((l, i) => x.fillText(l, tx, top + nm.size * .85 + i * lh))
  const sy = top + nm.size * .85 + (nm.lines.length - 1) * lh + 19
  x.fillStyle = MUTE; const sb = fit(x, d.sub, tw, s => `400 ${s}px ${F.text}`, 12, 10, 1); x.font = `400 ${sb.size}px ${F.text}`; x.fillText(sb.lines[0], tx, sy)
  x.fillStyle = LINE; x.fillRect(L, T + H - 40, W, 1)
  x.fillStyle = SAGE; x.font = `400 24px ${F.serif}`; x.fillText('DECANT', L + 16, T + H - 12)
  x.globalAlpha = .7; x.font = `400 8.5px ${F.mono}`; spaced(x, 'MY CELLAR', L + W - 16, T + H - 17, 1.4, 'right'); x.globalAlpha = 1
  return c
}

// ---------- 2 · the bottle tag ----------
function tag(w, b) {
  const P = 22, W = 156, H = 340, [c, x] = canvas(W + P * 2, H + P * 2), L = P, T = P - 6, cx = L + W / 2, d = info(w)
  const R = W / 2, path = () => { x.beginPath(); x.moveTo(L, T + R); x.arc(cx, T + R, R, Math.PI, 0); x.lineTo(L + W, T + H - 16); x.quadraticCurveTo(L + W, T + H, L + W - 16, T + H); x.lineTo(L + 16, T + H); x.quadraticCurveTo(L, T + H, L, T + H - 16); x.closePath() }
  shadow(x, .4, 26, 9); path(); x.fillStyle = SAGE; x.fill(); noShadow(x)
  x.save(); x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.arc(cx, T + 18, 6.5, 0, 7); x.fill(); x.restore()
  x.strokeStyle = 'rgba(245,245,238,.35)'; x.lineWidth = 1; x.beginPath(); x.arc(cx, T + 18, 8, 0, 7); x.stroke()
  x.font = `600 7.5px ${F.sans}`; const ew = [...'NOW POURING'].reduce((a, ch) => a + x.measureText(ch).width, 0) + 1.8 * 10, ex = cx - (ew + 18) / 2
  pour(x, ex - 2, T + 38, 20, CREAM); x.fillStyle = 'rgba(245,245,238,.8)'; spaced(x, 'NOW POURING', ex + 17, T + 53, 1.8)
  drawBottle(x, b, cx - 34, T + 64, 68, 132, true)
  const nm = fit(x, d.name, W - 24, s => `400 ${s}px ${F.serif}`, 23, 15, 2), lh = nm.size * 1.02
  x.fillStyle = CREAM; x.textAlign = 'center'; x.font = `400 ${nm.size}px ${F.serif}`
  nm.lines.forEach((l, i) => x.fillText(l, cx, T + 226 + i * lh))
  x.globalAlpha = .7; const pl = fit(x, d.place, W - 24, s => `400 ${s}px ${F.text}`, 10.5, 9, 1); x.font = `400 ${pl.size}px ${F.text}`
  x.fillText(pl.lines[0], cx, T + 226 + (nm.lines.length - 1) * lh + 17); x.globalAlpha = 1
  x.fillStyle = 'rgba(245,245,238,.2)'; x.fillRect(L, T + H - 48, W, 1)
  x.fillStyle = CREAM; x.font = `400 27px ${F.serif}`; x.fillText('DECANT', cx, T + H - 16); x.textAlign = 'left'
  return c
}

// ---------- 3 · the seal ----------
function seal(w, b) {
  const P = 18, D = 210, [c, x] = canvas(D + P * 2, D + P * 2), cx = P + D / 2, cy = P + D / 2 - 3, d = info(w)
  shadow(x, .35, 24, 8); x.beginPath(); x.arc(cx, cy, D / 2, 0, 7); x.fillStyle = CREAM; x.fill(); noShadow(x)
  x.strokeStyle = SAGE; x.lineWidth = 1.1; x.beginPath(); x.arc(cx, cy, D / 2 - 7, 0, 7); x.stroke()
  x.strokeStyle = 'rgba(67,74,56,.25)'; x.lineWidth = .8; x.beginPath(); x.arc(cx, cy, 74, 0, 7); x.stroke()
  const txt = 'NOW POURING · DECANT · NOW POURING · DECANT · ', r = 83
  x.font = `400 15px ${F.serif}`; x.fillStyle = SAGE; x.textAlign = 'center'; x.textBaseline = 'middle'
  const ws = [...txt].map(ch => x.measureText(ch).width), tot = ws.reduce((a, b2) => a + b2, 0), gap = (2 * Math.PI * r - tot) / ws.length
  let a = -Math.PI / 2
  ;[...txt].forEach((ch, i) => { const step = (ws[i] + gap) / r; const m = a + step / 2; x.save(); x.translate(cx + r * Math.cos(m), cy + r * Math.sin(m)); x.rotate(m + Math.PI / 2); x.fillText(ch, 0, 0); x.restore(); a += step })
  x.textBaseline = 'alphabetic'
  drawBottle(x, b, cx - 26, cy - 64, 52, 82, false)
  const nm = fit(x, info(w).name.replace(/\s\d{4}$/, ''), 112, s => `400 ${s}px ${F.serif}`, 18, 12, 1)
  x.fillStyle = INK; x.font = `400 ${nm.size}px ${F.serif}`; x.fillText(nm.lines[0], cx, cy + 36)
  x.fillStyle = MUTE; const sub = [w.vintage, d.reg].filter(Boolean).join(' · ').toUpperCase()
  const sb = fit(x, sub, 104, s => `400 ${s}px ${F.mono}`, 8.5, 7, 1); x.font = `400 ${sb.size}px ${F.mono}`; spaced(x, sb.lines[0], cx, cy + 51, .8, 'center')
  x.textAlign = 'left'
  return c
}

// ---------- B · recently tasted story card (1080×1920) ----------
export const lastScored = w => { const t = [...(w.tastings || [])].reverse().find(t => t.score > 0); return t ? { score: t.score, d: t.d, t } : w.rating > 0 ? { score: w.rating, d: w.lastDrunk, t: (w.tastings || []).slice(-1)[0] } : null }
function story(w, b) {
  const [c, x] = canvas(360, 640, 3), s = lastScored(w), d = info(w)
  x.fillStyle = SAGE; x.fillRect(0, 0, 360, 640)
  const g = x.createRadialGradient(282, 230, 0, 282, 230, 150); g.addColorStop(0, 'rgba(245,245,238,.14)'); g.addColorStop(1, 'rgba(245,245,238,0)'); x.fillStyle = g; x.fillRect(0, 0, 360, 640)
  pour(x, 24, 40, 24, CREAM); x.fillStyle = 'rgba(245,245,238,.75)'; x.font = `600 9.5px ${F.sans}`; spaced(x, 'TASTING NOTE', 46, 58, 2.4)
  if (s.d) { x.font = `400 10px ${F.mono}`; spaced(x, fmtDate(s.d).toUpperCase(), 334, 58, .6, 'right') }
  drawBottle(x, b, 222, 96, 116, 300, true)
  x.fillStyle = CREAM; x.font = `400 140px ${F.serif}`; const sc = fmtScore(s.score); x.fillText(sc, 22, 228)
  const sw = x.measureText(sc).width; x.globalAlpha = .5; x.font = `400 24px ${F.serif}`; x.fillText('/10', 26 + sw, 228); x.globalAlpha = .85
  x.font = `italic 400 23px ${F.serif}`; x.fillText(scoreWord(s.score), 26, 268); x.globalAlpha = 1
  const nm = fit(x, d.name, 192, z => `400 ${z}px ${F.serif}`, 34, 22, 3)
  x.font = `400 ${nm.size}px ${F.serif}`; nm.lines.forEach((l, i) => x.fillText(l, 26, 330 + i * nm.size * 1.02))
  x.globalAlpha = .7; const sb = fit(x, d.sub, 192, z => `400 ${z}px ${F.text}`, 13, 10.5, 2); x.font = `400 ${sb.size}px ${F.text}`
  const sy = 330 + (nm.lines.length - 1) * nm.size * 1.02 + 22; sb.lines.forEach((l, i) => x.fillText(l, 26, sy + i * 17)); x.globalAlpha = 1
  const t = s.t, keys = t ? ['acidity', ...(w.type === 'Red' || !w.type ? ['tannin'] : []), 'body', 'finish'].filter(k => t[k] != null) : []
  keys.forEach((k, i) => {
    const y = 466 + i * 26
    x.globalAlpha = .6; x.font = `400 10px ${F.mono}`; spaced(x, k.toUpperCase(), 26, y + 3.5, .8); x.globalAlpha = 1
    x.fillStyle = 'rgba(245,245,238,.18)'; x.fillRect(104, y, 160, 2); x.fillStyle = CREAM; const fx = 104 + 160 * Math.max(0, Math.min(1, t[k] / 100)); x.fillRect(104, y, fx - 104, 2)
    x.beginPath(); x.arc(fx, y + 1, 4.2, 0, 7); x.fill()
    x.font = `400 10px ${F.mono}`; x.textAlign = 'right'; x.fillText(palWord(k, t[k]), 334, y + 3.5); x.textAlign = 'left'
  })
  x.fillStyle = 'rgba(245,245,238,.2)'; x.fillRect(26, 574, 308, 1)
  x.fillStyle = CREAM; x.font = `400 31px ${F.serif}`; x.fillText('DECANT', 26, 610)
  x.globalAlpha = .6; x.font = `400 9.5px ${F.mono}`; spaced(x, 'RECENTLY TASTED', 334, 604, 1.4, 'right'); x.globalAlpha = 1
  return c
}

export const KINDS = [
  { k: 'card', name: 'The card', sticker: true, draw: card },
  { k: 'tag', name: 'The bottle tag', sticker: true, draw: tag },
  { k: 'seal', name: 'The seal', sticker: true, draw: seal },
  { k: 'story', name: 'Story card', sticker: false, draw: story, ok: w => !!lastScored(w) },
]
const fontsReady = () => Promise.all([`400 20px ${F.serif}`, `italic 400 20px ${F.serif}`, `400 12px ${F.text}`, `600 9px ${F.sans}`, `400 10px ${F.mono}`].map(f => document.fonts.load(f).catch(() => {})))
export async function makeAll(w) {
  await fontsReady()
  const b = await bottleOf(w)
  return Promise.all(KINDS.filter(o => !o.ok || o.ok(w)).map(async o => {
    const c = o.draw(w, b), blob = await new Promise(ok => c.toBlob(ok, 'image/png'))
    return { ...o, blob, url: URL.createObjectURL(blob) }
  }))
}
export const fileName = (w, k) => `decant-${k === 'story' ? 'tasting' : 'now-pouring'}-${String(w.name || 'wine').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30)}.png`
export const shareSheetHtml = (w, close) => `<div class="share">
  <div class="t-top">${close}<div class="serif t-title">Share</div></div>
  <p class="sh-sub">${esc(info(w).name)}</p>
  <div class="sh-row" id="shRow"><div class="sh-wait"><span class="dots3"><i></i><i></i><i></i></span>Making your stickers…</div></div>
  <div class="sh-dots" id="shDots"></div>
  <p class="sh-hint" id="shHint"></p>
  <div class="sh-acts" id="shActs"></div>
</div>`
