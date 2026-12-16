// The small region map at the end of each bottle page.
// Country outlines come from /world.json (made at build time); loaded once, only when a bottle page opens.
import { REG, CEN } from './map.js'
import { esc } from './wine.js'

const MORE = {
  'Maipo Valley': [-70.7, -33.7], 'Napa Valley': [-122.3, 38.4], 'Sonoma': [-122.8, 38.4], 'Mendoza': [-68.8, -33],
  'Barossa Valley': [138.95, -34.55], 'Marlborough': [173.8, -41.5], 'Stellenbosch': [18.86, -33.93], 'Willamette Valley': [-123.1, 45.1],
  'Colchagua': [-71.2, -34.6], 'Okanagan Valley': [-119.5, 49.6], 'Niagara Peninsula': [-79.3, 43.15], 'Prince Edward County': [-77.2, 44],
}
const NAMES = { USA: 'United States of America', US: 'United States of America', UK: 'United Kingdom', England: 'United Kingdom' }

let world
const loadWorld = () => (world ||= fetch('/world.json').then(r => r.json()).catch(() => (world = null, [])))

export function regionPoint(w) {
  const ll = w.know?.ll
  if (Array.isArray(ll) && ll.length === 2 && isFinite(ll[0]) && isFinite(ll[1])) return ll
  return REG[w.region] || MORE[w.region] || null
}

export async function mountRegionMap(box, w) {
  const data = await loadWorld()
  if (!box.isConnected || !data.length) return
  const cname = NAMES[w.country] || w.country
  const home = data.find(c => c[0] === cname)
  let pt = regionPoint(w), dot = !!pt
  if (!pt && home) {
    // no exact spot: centre on the country's biggest outline
    const big = home[1].reduce((a, b) => (b.length > a.length ? b : a))
    let x0 = 999, x1 = -999, y0 = 999, y1 = -999
    for (let i = 0; i < big.length; i += 2) { x0 = Math.min(x0, big[i]); x1 = Math.max(x1, big[i]); y0 = Math.min(y0, big[i + 1]); y1 = Math.max(y1, big[i + 1]) }
    pt = [(x0 + x1) / 2, (y0 + y1) / 2]
  }
  if (!pt && CEN[w.country]) pt = CEN[w.country]
  if (!pt) return box.remove()
  const [lon0, lat0] = pt, k = Math.cos(lat0 * Math.PI / 180)
  const W = 14, H = 9 // window in degrees (east-west is squeezed by latitude)
  const X = lon => ((lon - lon0) * k + W / 2) * 40, Y = lat => (H / 2 - (lat - lat0)) * 40
  const inWin = (r) => {
    let a = 999, b = -999, c = 999, d = -999
    for (let i = 0; i < r.length; i += 2) { a = Math.min(a, r[i]); b = Math.max(b, r[i]); c = Math.min(c, r[i + 1]); d = Math.max(d, r[i + 1]) }
    const pad = 2
    return b > lon0 - W / 2 / k - pad && a < lon0 + W / 2 / k + pad && d > lat0 - H / 2 - pad && c < lat0 + H / 2 + pad
  }
  const path = rings => rings.filter(inWin).map(r => {
    let s = ''
    for (let i = 0; i < r.length; i += 2) s += (i ? 'L' : 'M') + X(r[i]).toFixed(1) + ',' + Y(r[i + 1]).toFixed(1)
    return s + 'Z'
  }).join('')
  const others = data.filter(c => c !== home).map(c => path(c[1])).join('')
  const mine = home ? path(home[1]) : ''
  const cx = X(lon0), cy = Y(lat0)
  const label = dot && w.region ? `<text class="rm-lbl" x="${cx + 14}" y="${cy + 5}">${esc(w.region)}</text>` : ''
  box.innerHTML = `<svg viewBox="0 0 ${W * 40} ${H * 40}" role="img" aria-label="Map of ${esc(w.region || w.country)}">
    <path class="rm-land" d="${others}"/><path class="rm-home" d="${mine}"/>
    ${dot ? `<circle class="rm-halo" cx="${cx}" cy="${cy}" r="11"/><circle class="rm-dot" cx="${cx}" cy="${cy}" r="3.6"/>${label}` : ''}
  </svg>`
  const c = box.parentElement.querySelector('.rm-coord')
  if (c && dot) c.textContent = `${Math.abs(lat0).toFixed(1)}° ${lat0 >= 0 ? 'N' : 'S'} · ${Math.abs(lon0).toFixed(1)}° ${lon0 >= 0 ? 'E' : 'W'}`
  box.classList.add('ready')
}
