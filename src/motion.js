// Decant motion: one calm language for the whole app.
// Arrive slowly, leave quickly, never bounce. Timings live in styles.css (--t-*, --ease-*).
export const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const silk = t => 1 - Math.pow(1 - t, 4)                           // matches --ease-silk closely enough for JS tweens
const glide = t => (t < .5 ? 8 * t ** 4 : 1 - Math.pow(-2 * t + 2, 4) / 2)

// ---------- content arriving (fade up as it comes into view) ----------
const REVEAL = [
  '.me-row', '.now', '.style-card', '.home-btns .hb', '.upnext', '.sec-row', '.rcard', '.mapwrap', '#regPanel > *',
  '.peak', '.seg', '.search', '.chips', '.list > *', '.kpis', '.card', '.vint', '.grp', 'h2.sec',
  '.pk-row', '.maker', '.region-card',
].join(',')
let io
function observer() {
  return io ||= new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return
    e.target.classList.add('in'); io.unobserve(e.target)
  }), { rootMargin: '0px 0px -6% 0px', threshold: .06 })
}
export function reveal(root) {
  if (!root) return
  const all = [...root.querySelectorAll(REVEAL)]
  const els = all.filter(el => !all.some(p => p !== el && p.contains(el)))  // outermost only, so nothing fades twice
  const vh = innerHeight
  let n = 0
  els.forEach(el => {
    if (el.classList.contains('rv')) return
    el.classList.add('rv')
    const top = el.getBoundingClientRect().top
    // only things on the first screen get the cascade; later ones arrive on their own as you scroll
    el.style.setProperty('--d', top < vh ? Math.min(n++, 6) * 50 + 'ms' : '0ms')
    observer().observe(el)
  })
  // charts grow when they come into view
  root.querySelectorAll('.bar .fill, .split > div, .pk-col i, .pk-track i:not(.pk-now), .hist i, .vc').forEach((el, i) => {
    el.classList.add('grow'); el.style.setProperty('--gd', (i % 12) * 40 + 'ms')
  })
}

// ---------- numbers count up ----------
export function countUp(root) {
  if (!root || reduced()) return
  root.querySelectorAll('.home-stats b, .hero-split .bignum, .kpi b').forEach((el, i) => {
    const node = [...el.childNodes].find(n => n.nodeType === 3 && /\d/.test(n.textContent)); if (!node) return
    const end = parseFloat(node.textContent); if (!(end > 0)) return
    const dec = (node.textContent.split('.')[1] || '').length, t0 = performance.now() + i * 80, dur = 900
    node.textContent = (0).toFixed(dec)
    const step = now => {
      const k = Math.min(1, Math.max(0, (now - t0) / dur))
      node.textContent = (end * silk(k)).toFixed(dec)
      if (k < 1) requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  })
}

// ---------- one sliding pill for tab bars and segmented choices ----------
const lastPill = new Map()
export function pills(root, animate = true) {
  if (!root) return
  root.querySelectorAll('.tabs, .seg').forEach(group => {
    const key = group.id || group.className
    let pill = group.querySelector(':scope > .slider')
    if (!pill) { pill = document.createElement('i'); pill.className = 'slider'; group.prepend(pill); group.classList.add('has-pill') }
    const on = group.querySelector('button.on'); if (!on) { pill.style.opacity = 0; return }
    const r = { x: on.offsetLeft, y: on.offsetTop, w: on.offsetWidth, h: on.offsetHeight }
    const prev = lastPill.get(key)
    const place = (p, tr) => { pill.style.transition = tr ? '' : 'none'; pill.style.opacity = 1; pill.style.transform = `translate(${p.x}px,${p.y}px)`; pill.style.width = p.w + 'px'; pill.style.height = p.h + 'px' }
    if (prev && animate && !reduced() && (prev.x !== r.x || prev.y !== r.y || prev.w !== r.w)) {
      place(prev, false); pill.getBoundingClientRect(); requestAnimationFrame(() => place(r, true))
    } else place(r, false)
    lastPill.set(key, r)
  })
}

// ---------- list items glide to their new places (search, filters) ----------
export function flipCapture(root, sel) {
  const m = new Map()
  root?.querySelectorAll(sel).forEach(el => m.set(el.dataset.open || el.dataset.k || el.textContent, el.getBoundingClientRect()))
  return m
}
export function flipPlay(root, sel, before) {
  if (!root || !before?.size || reduced()) return
  root.querySelectorAll(sel).forEach(el => {
    const k = el.dataset.open || el.dataset.k || el.textContent, a = before.get(k), b = el.getBoundingClientRect()
    el.classList.add('rv', 'in')
    if (!a) { el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: 'cubic-bezier(.22,1,.36,1)' }); return }
    const dy = a.top - b.top; if (Math.abs(dy) < 1) return
    el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 360, easing: 'cubic-bezier(.65,0,.35,1)' })
  })
}

// ---------- bars morph between groupings (country / region / grape / type) ----------
export function barCapture(root) {
  const m = []
  root?.querySelectorAll('.card').forEach((c, ci) => c.querySelectorAll('.bar').forEach((b, bi) => m.push([ci + ':' + bi, b.querySelector('.fill')?.style.width])))
  return new Map(m)
}
export function barPlay(root, before) {
  if (!root || !before?.size || reduced()) return
  root.querySelectorAll('.card').forEach((c, ci) => c.querySelectorAll('.bar').forEach((b, bi) => {
    const f = b.querySelector('.fill'), w0 = before.get(ci + ':' + bi); if (!f || !w0) return
    f.classList.remove('grow'); f.animate([{ width: w0 }, { width: f.style.width }], { duration: 480, easing: 'cubic-bezier(.65,0,.35,1)' })
    b.animate([{ opacity: .4 }, { opacity: 1 }], { duration: 320 })
  }))
}

// ---------- map zoom ----------
export function zoomSvg(svg, fromVB) {
  if (!svg || !fromVB || reduced()) return
  const to = svg.getAttribute('viewBox').split(' ').map(Number), from = fromVB.split(' ').map(Number)
  if (from.join() === to.join()) return
  const t0 = performance.now(), dur = 600
  const step = now => {
    const k = glide(Math.min(1, (now - t0) / dur))
    svg.setAttribute('viewBox', from.map((v, i) => (v + (to[i] - v) * k).toFixed(1)).join(' '))
    if (k < 1) requestAnimationFrame(step)
  }
  svg.setAttribute('viewBox', fromVB); requestAnimationFrame(step)
}

// ---------- page chrome: tab bar tucks away when reading, header photo drifts ----------
let lastY = 0, ticking = false
export function scrollChrome() {
  addEventListener('scroll', () => {
    if (ticking) return
    ticking = true
    requestAnimationFrame(() => {
      ticking = false
      const y = scrollY, bar = document.querySelector('.tabbar')
      if (bar && !document.body.classList.contains('locked')) bar.classList.toggle('tucked', y > 140 && y > lastY + 2 ? true : y < lastY - 2 ? false : bar.classList.contains('tucked'))
      lastY = y
      if (reduced()) return
      const hero = document.querySelector('.home-hero.has-photo')
      if (hero) {
        const h = hero.offsetHeight, k = Math.min(1, y / h)
        const ph = hero.querySelector('.hero-photo'); if (ph) ph.style.transform = `translateY(${y * .4}px) scale(1.04)`
        const lk = hero.querySelector('.lockup'); if (lk) { lk.style.opacity = 1 - Math.min(1, k * 2.2); lk.style.transform = `translateY(${-20 * Math.min(1, k * 2.2)}px)` }
      }
    })
  }, { passive: true })
}

// ---------- images never pop in ----------
export function softImages(root) {
  root?.querySelectorAll('img.bottle-pic, .now-pic img, .rthumb img, .pic-prev img, .avatar img, .hero-photo').forEach(img => {
    if (img.complete && img.naturalWidth) { img.classList.add('loaded'); return }
    img.classList.add('soft'); img.addEventListener('load', () => img.classList.add('loaded'), { once: true })
  })
}

// ---------- swipe a panel down to close it ----------
export function swipeToClose(sheet, close) {
  let y0 = null, dy = 0, h = 0
  sheet.addEventListener('touchstart', e => { if (sheet.scrollTop > 0 || e.touches.length > 1 || e.target.closest('input,textarea,select,.hscroll,.rng,.vgrid,.tsw')) return; y0 = e.touches[0].clientY; dy = 0; h = sheet.offsetHeight }, { passive: true })
  sheet.addEventListener('touchmove', e => {
    if (y0 == null) return
    dy = Math.max(0, e.touches[0].clientY - y0)
    if (dy > 4) { sheet.style.transition = 'none'; sheet.style.transform = `translateY(${dy}px)` }
  }, { passive: true })
  sheet.addEventListener('touchend', () => {
    if (y0 == null) return
    y0 = null; sheet.style.transition = ''
    if (dy > h * .25) close(); else sheet.style.transform = ''
  })
}
