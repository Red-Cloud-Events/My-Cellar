import { S, DEMO, tid, onChange, loadLocal, adoptLocal, migrateLabels, keepPhoto, labelUrl, labelBust, clearLocal, pull, commit, setOwner, uploadLabel, deleteLabel, shrinkImage } from './store.js'
import { nextView, nextBody, nextOrder, cellarView, tastedView, detailView, homeView, avatar, AVATARS, topRegions, VINT_YEARS, vintageChart, homeMap, regionPoints, regionPanel, regionChips, FKEYS, fval, scene, photoLinks, pic } from './views.js'
import { importHandover } from './importer.js'
import { aiFill, aiKey, AI_KEY, aiDeepen, aiStyle, aiVintages, aiPhoto, testKey } from './lookup.js'
import { mountRegionMap } from './regionmap.js'
import { reveal, countUp, pills, flipCapture, flipPlay, barCapture, barPlay, zoomSvg, scrollChrome, softImages, swipeToClose, reduced, photoGlide, parallax, heroFade } from './motion.js'
import { TYPES, BODIES, esc, uid, today, scoreWord, fmtScore, aromasFor, aromaGroups, huesFor, hueAt, DEPTH, NOSE_INT, DEVELOP, TANNIN_FEEL, READY, PALATE, palWord, bodyOf, inStock, readiness } from './wine.js'
import { I } from './icons.js'
import { sliderHtml, wireSliders } from './slider.js'
import { cutout } from './cutout.js'
import { makeAll, shareSheetHtml, fileName } from './share.js'

const $ = s => document.querySelector(s)
const app = $('#app')
const ui = { tab: 'home', reg: '', status: 'in', type: '', q: '', country: '', region: '', grape: '', body: '', sort: 'added', group: '', taste: 'country', nextIdx: 0 }
let user = null
const W = id => S.doc.wines.find(w => w.id === id)

// ---------- in-app confirm (browser pop-ups are blocked in some viewers) ----------
function ask(title, text, yes = 'OK') {
  return new Promise(done => {
    const el = document.createElement('div')
    el.className = 'ask'
    el.innerHTML = `<div class="ask-box" role="dialog" aria-modal="true"><h3 class="serif">${esc(title)}</h3><p>${esc(text)}</p>
      <div class="form-acts"><button class="btn ghost" data-no>Cancel</button><button class="btn wide" data-yes>${esc(yes)}</button></div></div>`
    document.body.appendChild(el)
    const end = v => { el.remove(); done(v) }
    el.addEventListener('click', e => { if (e.target.closest('[data-yes]')) end(true); else if (e.target.closest('[data-no]') || e.target === el) end(false) })
    el.querySelector('[data-yes]').focus()
  })
}

// ---------- toast ----------
let toastT
function toast(msg, bad) {
  const el = $('#toast')
  el.textContent = msg
  el.className = 'toast show' + (bad ? ' bad' : '')
  clearTimeout(toastT)
  toastT = setTimeout(() => el.classList.remove('show'), bad ? 4000 : 2400)
}

// ---------- sync status ----------
function statusText() {
  return { syncing: 'Syncing…', saving: 'Saving…', synced: 'Saved · shared with your devices', offline: 'Offline: saved on this device for now', error: 'Not saved yet: ' + S.error, locked: 'Locked', demo: window.MC_NOLOGIN ? 'Saved on this device only' : 'Preview: saved in this browser only' }[S.status] || ''
}
let lastStatus = ''
onChange(() => {
  const el = $('#sync')
  if (el) { el.textContent = statusText(); el.className = 'sync ' + S.status }
  if (S.status === 'error' && lastStatus !== 'error') toast('Could not save to the cloud. Will retry.', true)
  if (S.status === 'locked' && user) { user = null; closeAll(); pinView() }
  lastStatus = S.status
})

// ---------- welcome picture (kept on this device only, never uploaded) ----------
const HERO_KEY = 'mc-hero'
function welcomePic() { try { return localStorage.getItem(HERO_KEY) || window.MC_SEED?.hero || window.MC_HERO_URL || '' } catch { return '' } }

// The profile this device last opened (so the PIN pad knows whose PIN it is).
const WHO = 'mc-who'
const knownWho = () => { try { return JSON.parse(localStorage.getItem(WHO) || 'null') } catch { return null } }
let manyProfiles = false, askName = false, joinTok = '', joinBy = '', joinName = ''
// Profiles and invite links are built but switched off for now (personal use). Set to true to open them up.
const PROFILES = false
// Face ID (passkeys): faceOn = someone has saved one; faceOk = this device can use it; showPad = PIN chosen instead.
let faceOn = false, faceOk = false, showPad = false
const FACE = /iPhone|iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) ? 'Face ID' : /Macintosh/.test(navigator.userAgent) ? 'Touch ID' : 'your fingerprint'
const faceReady = (async () => { try { faceOk = !DEMO && !!window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable() } catch { faceOk = false } })()

// "Tonight, perhaps" on the opening screen: up to three bottles in the fridge that are ready now,
// the ones to drink soonest first, shown one at a time with serving temperature and grape.
function tonightPicks() {
  try { if (user && !S.doc?.wines?.length) loadLocal(user.id) } catch { }
  const rank = { past: 0, soon: 1, ready: 2 }
  return (S.doc?.wines || []).filter(w => inStock(w) && readiness(w).state !== 'young')
    .sort((a, b) => rank[readiness(a).state] - rank[readiness(b).state] || (+a.vintage || 9999) - (+b.vintage || 9999)).slice(0, 3)
}
const tempOf = w => {
  const t = w.know?.s || w.knowPrev?.s || ''
  const m = t.match(/(\d{1,2})\s*(?:[-–]|to)\s*(\d{1,2})\s*°\s*C/i) || t.match(/(\d{1,2})\s*°\s*C/i)
  return m ? (m[2] ? `${m[1]}–${m[2]}°C` : `${m[1]}°C`) : ''
}
function pickName(w) {
  const name = w.name || '', pr = w.producer || ''
  const words = pr.toLowerCase().split(/\s+/).filter(x => x.length > 3 && !/^(château|chateau|domaine|bodega|bodegas|tenuta|maison)$/.test(x))
  return !pr || pr === name || words.some(x => name.toLowerCase().includes(x)) ? name : `${pr} ${name}`
}
function tonightHtml() {
  const L = tonightPicks()
  if (!L.length) return ''
  return `<div class="tonight" id="tonight"><span class="tn-k">Tonight, perhaps</span><div class="tn-stage">${L.map((w, i) => `<button class="tn${i ? '' : ' on'}" data-act="tonight" data-id="${esc(w.id)}">
    <span class="tn-t">${esc(pickName(w)).replace(/-/g, "\u2011")}${w.vintage ? ` <i>${esc(w.vintage)}</i>` : ''}</span>
    <small>${esc([tempOf(w), (w.grape || '').split(/\s*[\/,]\s*/).slice(0, 2).join(' & ')].filter(Boolean).join(' · '))}</small></button>`).join('')}</div>
    ${L.length > 1 ? `<span class="tn-dots">${L.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</span>` : ''}</div>`
}
let tonightTimer = 0
// Cycles on its own every few seconds; a sideways swipe moves it by hand.
function tonightCycle() {
  clearInterval(tonightTimer)
  const box = document.getElementById('tonight'); if (!box) return
  const items = [...box.querySelectorAll('.tn')], dots = [...box.querySelectorAll('.tn-dots i')]
  if (items.length < 2) return
  let k = 0, x0 = null, y0 = 0, swiped = false
  const show = (n, dir = 1) => {
    const prev = k; k = (n + items.length) % items.length
    items.forEach((x, i) => { x.classList.toggle('on', i === k); x.style.setProperty('--dx', i === prev ? `${-dir * 24}px` : `${dir * 24}px`) })
    dots.forEach((x, i) => x.classList.toggle('on', i === k))
  }
  const auto = () => { clearInterval(tonightTimer); if (!reduced()) tonightTimer = setInterval(() => box.isConnected ? show(k + 1) : clearInterval(tonightTimer), 4500) }
  box.addEventListener('pointerdown', e => { x0 = e.clientX; y0 = e.clientY; swiped = false })
  box.addEventListener('pointerup', e => {
    if (x0 == null) return
    const dx = e.clientX - x0, dy = e.clientY - y0; x0 = null
    if (Math.abs(dx) > 30 && Math.abs(dx) > Math.abs(dy)) { swiped = true; show(k + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1); auto() }
  })
  box.addEventListener('pointercancel', () => { x0 = null })
  box.addEventListener('click', e => { if (swiped) { e.stopPropagation(); e.preventDefault(); swiped = false } }, true)
  auto()
}

// Feels like an app: no pinch-zoom. Safari can ignore the page's no-zoom setting, so the two-finger
// gesture itself is stopped too. (Double-tap zoom is turned off in the CSS.)
document.addEventListener('gesturestart', e => e.preventDefault())
document.addEventListener('gesturechange', e => e.preventDefault())
document.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault() }, { passive: false })

// Opening screen: the welcome picture, then the PIN (or one button once this device knows it).
let pinMode = 'enter', pinFirst = ''
function welcomeView(withPin = false) {
  const hero = welcomePic()
  const who = knownWho()
  const name = joinTok ? '' : (who?.name || S.doc.me?.name || '').trim()
  const title = { enter: askName ? 'Your name and PIN' : 'Enter your PIN', setup: 'Choose a 4-digit PIN', confirm: 'Type it once more' }[pinMode]
  app.innerHTML = `<main class="auth welcome cover${withPin ? ' has-pin' : ''}">
    ${hero ? `<img class="cover-pic" src="${esc(hero)}" alt="">` : scene()}
    <div class="cover-in">
      <span class="cover-hi">${joinTok ? `<b>${esc(joinBy)}</b> invited you` : `Welcome back${name ? `, <b>${esc(name)}</b>` : ''}`}</span>
      <div class="lockup one"><b>Decant</b></div>
      <p class="cover-blurb">Every bottle you own, the moment to open it,<br>and why you loved it.</p>
      ${withPin && pinMode === 'enter' && faceOn && faceOk && !showPad && !askName ? `<div class="pin face-in" id="pin">
        <button class="btn enter face" data-act="face">${I.face}<span>Sign in with ${FACE}</span></button>
        <div class="pin-msg" id="pinMsg"></div>
        <button class="pin-switch" data-act="usepin">Use PIN instead</button></div>`
      : withPin ? `<div class="pin" id="pin"><div class="pin-t">${title}</div>${pinMode === 'enter' && askName ? '<input class="pin-name" id="pinName" placeholder="Your name" autocomplete="username" autocapitalize="words" spellcheck="false">' : ''}
        <div class="pin-dots" id="pinDots">${'<i></i>'.repeat(4)}</div><div class="pin-msg" id="pinMsg">${pinMode === 'setup' ? (joinTok ? `You'll use it with your name, ${esc(joinName)}, to open your cellar.` : 'Only you need this.') : ''}</div>
        <div class="pin-pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-pin="${n}">${n}</button>`).join('')}<span></span><button data-pin="0">0</button><button data-pin="del" aria-label="Delete">${I.back}</button></div>
        ${pinMode === 'enter' && manyProfiles && !askName ? `<button class="pin-switch" data-act="notme">Not ${esc(name || 'you')}?</button>` : ''}</div>`
      : '<button class="btn enter" data-act="enter">Enter my cellar</button>'}
    </div>${withPin || joinTok ? '' : tonightHtml()}</main>`
  tonightCycle()
}
function pinView(mode) {
  pinMode = mode || pinMode; pinFirst = ''; pinBuf = ''
  welcomeView(true)
}
let pinBuf = '', pinBusy = false
async function pinKey(k) {
  if (pinBusy) return
  const dots = document.getElementById('pinDots'), msg = document.getElementById('pinMsg')
  if (k === 'del') pinBuf = pinBuf.slice(0, -1); else if (pinBuf.length < 4) pinBuf += k
  dots.querySelectorAll('i').forEach((d, i) => d.classList.toggle('on', i < pinBuf.length))
  if (pinBuf.length < 4) return
  const pin = pinBuf
  if (pinMode === 'setup') { pinFirst = pin; pinMode = 'confirm'; pinBuf = ''; setTimeout(() => welcomeView(true), 180); return }
  if (pinMode === 'confirm' && pin !== pinFirst) { pinMode = 'setup'; pinBuf = ''; welcomeView(true); document.getElementById('pinMsg').textContent = 'Those did not match. Choose again.'; return }
  pinBusy = true; msg.textContent = ''
  try {
    const who = knownWho(), nm = document.getElementById('pinName')?.value.trim() || ''
    if (pinMode === 'enter' && askName && !nm) { pinBuf = ''; dots.querySelectorAll('i').forEach(x => x.classList.remove('on')); msg.textContent = 'Add your name first.'; document.getElementById('pinName')?.focus(); return }
    const body = joinTok ? { join: joinTok, name: joinName, pin } : askName ? { name: nm, pin } : who?.uid ? { uid: who.uid, pin } : { pin }
    const r = await fetch('/api/auth', { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify(body) })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) {
      pinBuf = ''; dots.classList.add('shake'); setTimeout(() => { dots.classList.remove('shake'); dots.querySelectorAll('i').forEach(x => x.classList.remove('on')) }, 450)
      msg.textContent = /Wrong PIN|not right/.test(d.error || '') ? `${d.error}${d.left ? ` · ${d.left} ${d.left === 1 ? 'try' : 'tries'} left` : ''}` : (d.error || 'Could not check the PIN.')
      if (joinTok && r.status !== 401 && r.status !== 429) { pinMode = 'setup'; pinFirst = ''; joinView(r.status === 410); const m = document.getElementById('joinMsg'); if (m) m.textContent = d.error || '' }
      return
    }
    signedIn(d)
    if (joinTok) { joinTok = ''; history.replaceState(null, '', location.pathname) }
    document.querySelector('.welcome')?.classList.add('leaving')
    setTimeout(() => start(), reduced() ? 0 : 380)
  } catch { msg.textContent = 'No connection. Try again.'; pinBuf = '' }
  finally { pinBusy = false }
}

async function faceSignIn() {
  const msg = document.getElementById('pinMsg'), btn = document.querySelector('[data-act=face]')
  if (btn?.disabled) return
  if (btn) btn.disabled = true
  if (msg) msg.textContent = ''
  try {
    const { startAuthentication } = await import('@simplewebauthn/browser')
    const o = await (await fetch('/api/passkey', { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ step: 'auth-options' }) })).json()
    const response = await startAuthentication({ optionsJSON: o.options })
    const r = await fetch('/api/passkey', { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ step: 'auth-verify', cid: o.cid, response }) })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(d.error || `${FACE} did not work.`)
    signedIn(d)
    try { localStorage.setItem(FACE_HERE, '1') } catch { }
    document.querySelector('.welcome')?.classList.add('leaving')
    setTimeout(() => start(), reduced() ? 0 : 380)
  } catch (e) {
    if (msg) msg.textContent = e?.name === 'NotAllowedError' ? `${FACE} didn't open your cellar. Try again, or use your PIN.` : (e?.message || `${FACE} did not work. Use your PIN.`)
  } finally { if (btn) btn.disabled = false }
}
// Save Face ID for the person signed in, on this device (a passkey; Apple keeps it in iCloud Keychain, so it also works on their iPad).
const FACE_HERE = 'mc-face', FACE_NO = 'mc-face-no'
async function faceSetup() {
  try {
    const { startRegistration } = await import('@simplewebauthn/browser')
    const o = await (await fetch('/api/passkey', { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ step: 'reg-options' }) })).json()
    if (!o.options) throw new Error(o.error || 'Could not start.')
    const response = await startRegistration({ optionsJSON: o.options })
    const label = /iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) ? 'iPad' : /iPhone/.test(navigator.userAgent) ? 'iPhone' : /Macintosh/.test(navigator.userAgent) ? 'Mac' : 'This device'
    const r = await fetch('/api/passkey', { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ step: 'reg-verify', response, label }) })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(d.error || 'Could not save it.')
    localStorage.setItem(FACE_HERE, '1'); faceOn = true
    toast(`${FACE} is on ✓`); return true
  } catch (e) {
    // Already saved on this device (or in iCloud Keychain from your other device).
    if (e?.name === 'InvalidStateError' || /already/i.test(e?.message || '')) { localStorage.setItem(FACE_HERE, '1'); toast(`${FACE} is already on for this device ✓`); return true }
    if (e?.name !== 'NotAllowedError') toast(e?.message || `Could not turn on ${FACE}.`, true)
    return false
  }
}
// After signing in, offer Face ID once on a device that can use it.
async function offerFace() {
  await faceReady
  if (!faceOk || DEMO || !user || localStorage.getItem(FACE_HERE) || localStorage.getItem(FACE_NO)) return
  const r = await fetch('/api/passkey', { credentials: 'same-origin', cache: 'no-store' }).catch(() => null)
  if (!r?.ok || stack.length) return
  const yes = await ask(`Use ${FACE} to sign in?`, `Next time you sign in on a new phone or after locking, ${FACE} opens your cellar. Your PIN still works as a backup.`, `Turn on ${FACE}`)
  if (yes) await faceSetup(); else localStorage.setItem(FACE_NO, '1')
}

function signedIn(d) {
  const id = d.uid || 'nick'
  user = { id, name: d.name || 'Nick', owner: d.owner != null ? !!d.owner : id === 'nick' }
  ui.owner = user.owner
  try { localStorage.setItem(WHO, JSON.stringify({ uid: user.id, name: user.name })) } catch { }
}

// The page an invite link opens: who invited you, your name, then your own PIN.
function joinView(expired = false) {
  const hero = welcomePic()
  app.innerHTML = `<main class="auth welcome cover has-pin join">
    ${hero ? `<img class="cover-pic" src="${esc(hero)}" alt="">` : scene()}
    <div class="cover-in">
      <span class="cover-hi">${expired ? 'This invite has ended' : `<b>${esc(joinBy)}</b> invited you`}</span>
      <div class="lockup one"><b>Decant</b></div>
      ${expired ? `<p class="cover-blurb show">Invite links work once, for 14 days. Ask for a new one.</p>
        <button class="btn enter" data-act="havepin">I already have a profile</button>`
      : `<p class="cover-blurb show">Your own private cellar: every bottle you own, the moment to open it, and why you loved it.</p>
        <form class="join-form" id="joinF"><label>What should we call you?<input id="joinName" value="${esc(joinName)}" placeholder="Your first name" autocomplete="given-name" autocapitalize="words" maxlength="30" required></label>
        <div class="pin-msg" id="joinMsg"></div><button class="btn enter">Continue</button></form>`}
    </div></main>`
  app.querySelector('#joinF')?.addEventListener('submit', e => {
    e.preventDefault()
    joinName = app.querySelector('#joinName').value.replace(/\s+/g, ' ').trim()
    if (!joinName) return
    pinView('setup')
  })
}

// ---------- app shell ----------
const TABS = [['home', 'Home', I.clock], ['cellar', 'Cellar', I.box], ['tasted', 'Tasted', I.star]]
let lastTab = null
// Leave the current page quickly, then draw the next one.
const TAB_ORDER = ['home', 'cellar', 'tasted']
let tabDir = 0
function goTab(k) {
  const sc = $('.screen')
  tabDir = Math.sign(TAB_ORDER.indexOf(k) - TAB_ORDER.indexOf(ui.tab))
  if (sc && !reduced()) sc.style.setProperty('--out', tabDir * -18 + 'px')
  if (k === ui.tab || !sc || reduced()) { ui.tab = k; render(); window.scrollTo(0, 0); return }
  sc.classList.add('leave')
  setTimeout(() => { ui.tab = k; render(); window.scrollTo(0, 0) }, 160)
}
function render() {
  if (!user) return pinView()
  document.body.dataset.tab = ui.tab
  const keepQ = document.activeElement?.id === 'fQ'
  const scrollY = window.scrollY
  const fresh = ui.tab !== lastTab; lastTab = ui.tab
  const listBefore = !fresh && keepQ ? flipCapture(app, '.list [data-open]') : null
  const barsBefore = !fresh && ui.tab === 'tasted' ? barCapture(app) : null
  const view = ui.tab === 'cellar' ? cellarView(S.doc, ui) : ui.tab === 'tasted' ? tastedView(S.doc, ui) : homeView(S.doc, ui)
  app.innerHTML = `<main class="screen">${view}<div class="sync ${S.status}" id="sync">${statusText()}</div></main>
    <nav class="tabbar"><div class="tabs">${TABS.map(([k, l, ic]) => `<button data-tab="${k}" class="${ui.tab === k ? 'on' : ''}">${ic}<span>${l}</span></button>`).join('')}</div>
    <button class="fab" data-act="add" aria-label="Add a bottle">${I.plus}</button></nav>`
  if (keepQ) { const q = $('#fQ'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); window.scrollTo(0, scrollY) }
  // motion: a new page fades up with its content arriving in turn; a re-draw of the same page stays still
  pills(app); softImages(app)
  if (fresh) { if (!reduced()) { $('.screen')?.style.setProperty('--in', tabDir * 22 + 'px'); $('.screen')?.classList.add('enter') }; tabDir = 0; reveal(app); countUp(app) }
  else { flipPlay(app, '.list [data-open]', listBefore); barPlay(app, barsBefore) }
  parallax(window, app.querySelector('.home-hero .hero-photo, .home-hero .scene'), .28)
  if (ui.tab === 'home') autoStyle()
  if (ui.tab === 'tasted') autoVintages()
}

// Vintage chart: gathered once for your top regions, and again when those regions change.
let vintBusy = false
function autoVintages() {
  const regs = topRegions(S.doc), sig = regs.join('|') + '|' + VINT_YEARS[0]
  if (!aiKey() || vintBusy || !regs.length || S.doc.vint?.sig === sig || S.doc.vint?.tried === sig) return
  vintBusy = true; ui.vintBusy = true; if (!stack.length) { const y = window.scrollY; render(); window.scrollTo(0, y) }
  aiVintages(regs, VINT_YEARS)
    .then(data => { S.doc.vint = { sig, data, at: Date.now() }; S.doc.u = Date.now(); commit() })
    .catch(e => { console.warn('vintages', e.message); S.doc.vint = { ...(S.doc.vint || {}), tried: sig } })
    .finally(() => { vintBusy = false; ui.vintBusy = false; if (ui.tab === 'tasted' && !stack.length) { const y = window.scrollY; render(); window.scrollTo(0, y) } })
}

// "Your wine style" on Home: rewritten by the AI whenever more bottles have been consumed or your palate notes change.
let styleBusy = false
function autoStyle() {
  const W = S.doc.wines.filter(w => w.consumed > 0), me = S.doc.me || {}
  const n = W.reduce((a, w) => a + (w.consumed || 0), 0), sig = 'v7|' + n + '|' + W.map(w => w.rating || 0).join(',') + '|' + (S.doc.profile || '')
  if (!aiKey() || styleBusy || !W.length || me.styleSig === sig) return
  styleBusy = true; ui.styling = true; if (!stack.length) { const y = window.scrollY; render(); window.scrollTo(0, y) }
  aiStyle(W, S.doc.profile || '')
    .then(st => { S.doc.me = { ...(S.doc.me || {}), style: st, styleSig: sig }; S.doc.u = Date.now(); commit() })
    .catch(e => { console.warn('style', e.message); S.doc.me = { ...(S.doc.me || {}), styleSig: sig } })
    .finally(() => { styleBusy = false; ui.styling = false; if (ui.tab === 'home' && !stack.length) { const y = window.scrollY; render(); window.scrollTo(0, y) } })
}

// ----- profile -----
function profileSheet() {
  const me = { ...(S.doc.me || {}) }
  const el = openSheet(`<div class="form profile-form"><div class="t-top"><button class="icon-btn" data-close aria-label="Close">${I.close}</button><div class="serif t-title">Profile</div></div>
    <div class="pf-av" id="pfAv">${avatar(me, 'xl')}</div>
    <div class="form-acts center"><label class="btn ghost small">${I.camera} Upload photo<input type="file" accept="image/*" id="pfPhoto" hidden></label>${me.photo || me.icon ? '<button class="btn ghost small" id="pfClear">Remove</button>' : ''}</div>
    <div class="eyebrow spaced pf-h">Or choose an icon</div>
    <div class="pf-icons">${Object.entries(AVATARS).map(([k, svg]) => `<button type="button" data-icon="${k}" class="${me.icon === k && !me.photo ? 'on' : ''}" aria-label="${k}">${svg}</button>`).join('')}</div>
    <label class="full">Your name<input id="pfName" value="${esc(me.name || '')}" placeholder="First name" autocomplete="given-name"></label>
    <label class="full">Your palate<textarea id="pfPalate" rows="3" placeholder="What you like, so your style and tips are written for you">${esc(S.doc.profile || '')}</textarea></label>
    <button class="btn wide" id="pfSave">Save</button></div>`, 'form-sheet')
  const draw = () => { el.querySelector('#pfAv').innerHTML = avatar(me, 'xl'); el.querySelectorAll('[data-icon]').forEach(b => b.classList.toggle('on', !me.photo && b.dataset.icon === me.icon)) }
  el.querySelector('#pfPhoto').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return
    const blob = await shrinkImage(f, 320)
    me.photo = await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob) }); draw()
  })
  el.querySelector('#pfClear')?.addEventListener('click', () => { delete me.photo; delete me.icon; draw() })
  el.querySelector('.pf-icons').addEventListener('click', e => { const b = e.target.closest('[data-icon]'); if (!b) return; delete me.photo; me.icon = b.dataset.icon; draw() })
  el.querySelector('#pfName').addEventListener('input', e => { me.name = e.target.value; if (!me.photo && !me.icon) draw() })
  el.querySelector('#pfSave').addEventListener('click', () => {
    me.name = el.querySelector('#pfName').value.trim()
    S.doc.me = me; S.doc.profile = el.querySelector('#pfPalate').value.trim(); S.doc.u = Date.now()
    commit(); closeSheet(); render(); toast('Profile saved ✓')
  })
}


function wireCarousel() {
  const car = $('#car'); if (!car) return
  const list = nextOrder(S.doc.wines)
  if (ui.nextIdx) car.scrollLeft = ui.nextIdx * car.clientWidth
  let t
  car.addEventListener('scroll', () => {
    clearTimeout(t)
    t = setTimeout(() => {
      const i = Math.round(car.scrollLeft / car.clientWidth)
      if (i === ui.nextIdx || !list[i]) return
      ui.nextIdx = i
      document.querySelectorAll('.pager i').forEach((d, n) => d.classList.toggle('on', n === i))
      const hc = $('.hb-count'); if (hc) hc.textContent = `${i + 1} / ${list.length}`
      $('#nextBody').innerHTML = nextBody(list[i])
    }, 90)
  }, { passive: true })
}

// ---------- sheets (full-screen panels) ----------
const stack = []
let lastPull = Date.now()
function openSheet(html, cls = '', onMount) {
  const el = document.createElement('div')
  el.className = 'sheet ' + cls
  el.innerHTML = `<div class="sheet-in">${html}</div>`
  document.body.appendChild(el)
  if (!stack.length) document.body.style.setProperty('--sy', window.scrollY + 'px')
  document.body.classList.add('locked')
  stack[stack.length - 1]?.el.classList.add('under')
  stack.push({ el, onMount })
  el.getBoundingClientRect()
  requestAnimationFrame(() => el.classList.add('open'))
  onMount?.(el)
  softImages(el); swipeToClose(el, () => { if (stack[stack.length - 1]?.el === el) closeSheet() })
  return el
}
function closeSheet() {
  const s = stack.pop(); if (!s) return
  s.el.style.transform = ''
  s.el.classList.remove('open')
  stack[stack.length - 1]?.el.classList.remove('under')
  setTimeout(() => s.el.remove(), 360)
  if (!stack.length) document.body.classList.remove('locked')
}
function closeAll() { while (stack.length) closeSheet() }
function refreshDetail() {
  const top = stack[stack.length - 1]
  if (top?.el.classList.contains('detail-sheet')) {
    const w = W(top.el.dataset.id)
    if (!w) return closeSheet()
    const sc = top.el.scrollTop
    top.el.querySelector('.sheet-in').innerHTML = detailView(w, S.doc, isWriting(w.id), isFinding(w.id))
    top.el.scrollTop = sc
    wireScore(top.el, w); wireRegion(top.el, w); wireSwipe(top.el); softImages(top.el)
  }
}

function openDetail(id, from) {
  const w = W(id); if (!w) return
  autoNotes(w)
  const el = openSheet(detailView(w, S.doc, isWriting(id), isFinding(id)), 'detail-sheet', el => { wireScore(el, w); wireRegion(el, w); wireSwipe(el) })
  photoGlide(from?.querySelector('img'), el)
  heroFade(el)
  el.dataset.id = id
}
// Swipe a tasting left to show Edit and Remove.
const SW = 156
function wireSwipe(el) {
  el.querySelectorAll('.tsw').forEach(sw => {
    const row = sw.querySelector('.trow')
    let x0 = null, y0 = 0, base = 0, x = 0, drag = null
    const shut = except => el.querySelectorAll('.tsw.open').forEach(o => { if (o !== except) o.classList.remove('open') })
    row.addEventListener('pointerdown', e => { x0 = e.clientX; y0 = e.clientY; base = sw.classList.contains('open') ? -SW : 0; x = base; drag = null })
    row.addEventListener('pointermove', e => {
      if (x0 === null) return
      const dx = e.clientX - x0, dy = e.clientY - y0
      if (drag === null) {
        if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) { drag = true; shut(sw); try { row.setPointerCapture(e.pointerId) } catch { } }
        else if (Math.abs(dy) > 8) { x0 = null; return }
        else return
      }
      x = Math.max(-SW - 36, Math.min(0, base + dx))
      row.style.transition = 'none'; row.style.transform = `translateX(${x}px)`
    })
    const end = () => {
      if (x0 === null) return
      x0 = null; row.style.transition = ''; row.style.transform = ''
      if (drag) sw.classList.toggle('open', x < -SW / 2)
      else if (sw.classList.contains('open')) sw.classList.remove('open')
    }
    row.addEventListener('pointerup', end); row.addEventListener('pointercancel', end)
  })
}
const findTasting = (w, id) => (w?.tastings || []).find(t => tid(t) === id)
function removeTasting(wid, id) {
  const w = W(wid), t = findTasting(w, id); if (!t) return
  w.tastings = w.tastings.filter(x => x !== t)
  w.tDel = [...(w.tDel || []), id].slice(-200)
  w.consumed = Math.max(0, (+w.consumed || 0) - 1)
  if (t.where === 'fridge') w.qty = (+w.qty || 0) + 1
  const last = w.tastings[w.tastings.length - 1]
  w.lastDrunk = last?.d || ''
  if (last?.score > 0) w.rating = last.score
  w.u = Date.now(); commit(); refreshDetail(); render()
  toast(t.where === 'fridge' ? 'Tasting removed · bottle back in your cellar' : 'Tasting removed')
}
function editTasting(wid, id) {
  const w = W(wid), t = findTasting(w, id); if (!t) return
  const sc = t.score || 0
  const el = openSheet(`<form class="form" id="tef"><div class="t-top"><button type="button" class="icon-btn" data-close aria-label="Close">${I.close}</button><div class="serif t-title">Edit tasting</div></div>
    <p class="full p muted">${esc(w.producer ? w.producer + ' · ' : '')}${esc(w.name)}${w.vintage ? ' ' + esc(w.vintage) : ''}</p>
    <label class="full">Date<input type="date" name="d" value="${esc(t.d || today())}" max="${today()}"></label>
    <div class="full te-score"><div class="te-score-h"><span>Score</span><b id="teN">${sc > 0 ? fmtScore(sc) : '–'}</b><small id="teW">${sc > 0 ? scoreWord(sc) : 'No score'}</small></div>
      ${sliderHtml({ k: 'score', min: 0, max: 10, step: 0.5, val: sc, label: 'Score from 0 to 10' })}
    <div class="full pal pal-ready"><div class="pal-h"><b>Readiness</b><em id="pw-ready">${esc(t.ready || 'Not set')}</em></div>
      ${sliderHtml({ k: 'ready', min: 0, max: READY.length - 1, step: 1, val: Math.max(0, READY.indexOf(t.ready)), unset: !READY.includes(t.ready), stops: true, label: 'Readiness' })}
      <div class="pal-l"><span>Too young</span><span>Past its best</span></div></div>
    <label class="full">Notes<textarea name="notes" rows="4" placeholder="What you thought">${esc(t.notes || '')}</textarea></label>
    <div class="form-acts full"><button class="btn wide">Save changes</button></div></form>`, 'form-sheet')
  const f = el.querySelector('#tef')
  let score = sc, ready = READY.includes(t.ready) ? t.ready : ''
  wireSliders(el, (k, v) => {
    if (k === 'score') { score = v; el.querySelector('#teN').textContent = v > 0 ? fmtScore(v) : '–'; el.querySelector('#teW').textContent = v > 0 ? scoreWord(v) : 'No score' }
    if (k === 'ready') { ready = READY[v]; el.querySelector('#pw-ready').textContent = ready }
  })
  f.addEventListener('submit', e => {
    e.preventDefault()
    const x = W(wid), cur = findTasting(x, id); if (!cur) return closeSheet()
    // keep the id it had, so other devices recognise it as the same tasting
    const i = x.tastings.indexOf(cur)
    x.tastings[i] = { ...cur, id, d: f.d.value || cur.d, score, ready: ready || undefined, notes: f.notes.value.trim(), e: Date.now() }
    x.tastings.sort((a, b) => String(a.d).localeCompare(String(b.d)))
    const last = x.tastings[x.tastings.length - 1]
    x.lastDrunk = last.d
    if (last === x.tastings[i] || tid(last) === id) { if (score > 0) x.rating = score; if (f.notes.value.trim()) x.notes = f.notes.value.trim() }
    x.u = Date.now(); commit(); closeSheet(); refreshDetail(); render(); toast('Tasting saved ✓')
  })
}
function wireRegion(el, w) { const b = el.querySelector('[data-regmap]'); if (b) mountRegionMap(b, w) }

// Winemaker, pairing, serving and region notes: written automatically (the AI looks up the winery online)
// when a bottle is added, consumed, or first opened, then kept with the bottle.
const writing = new Set(), tried = new Set()
export const isWriting = id => writing.has(id)
// Bottle photo: found automatically online (LCBO first) when there is none; checked to load before it is kept.
const finding = new Set()
export const isFinding = id => finding.has(id)
const imgOk = url => new Promise(ok => {
  const i = new Image(), t = setTimeout(() => ok(false), 15000)
  i.referrerPolicy = 'no-referrer'
  i.onload = () => { clearTimeout(t); ok(i.naturalWidth >= 150 && i.naturalHeight >= 150) }
  i.onerror = () => { clearTimeout(t); ok(false) }
  i.src = url
})
// Photo memory: when a photo comes from a web link, save our own copy in the cloud right away,
// so it stays even if the shop changes or removes its picture. The link is kept as a backup.
function remember(w) {
  if (!w?.img) return
  delete w.picOff; w.bu = Date.now()
  if (DEMO) return
  const url = w.img
  keepPhoto(w.id, url).then(ok => { const c = W(w.id); if (!c || c.img !== url) return; if (ok) { c.label = 1; delete c.keepTry } else c.keepTry = Date.now(); c.bu = Date.now(); commit(); render() })
}
// Once per launch: copy any photos that are still only web links.
let backingUp = false
async function rememberAll() {
  if (backingUp || DEMO) return
  backingUp = true
  let n = 0
  // A photo whose shop keeps turning us away is tried again every two days, not at every launch.
  for (const w of S.doc.wines.filter(w => w.img && !w.label && !(Date.now() - (w.keepTry || 0) < 2 * 864e5))) {
    const url = w.img, ok = await keepPhoto(w.id, url), c = W(w.id)
    if (!c || c.img !== url) continue
    if (ok) { c.label = 1; delete c.keepTry } else c.keepTry = Date.now()
    c.bu = Date.now(); n++
  }
  backingUp = false
  if (n) { commit(); render() }
}
function autoPhoto(w, force = false) {
  if (!w || !aiKey() || finding.has(w.id)) return Promise.resolve(false)
  if (!force && (w.label || w.img || (w.picTry && Date.now() - w.picTry < 7 * 864e5))) return Promise.resolve(false)
  finding.add(w.id); refreshDetail()
  const old = w.img
  return aiPhoto(w, force ? old : '')
    .then(async d => {
      const c = W(w.id) || w
      if (d && d.img !== old && await imgOk(d.img)) { c.img = d.img; c.label = 0; c.pic = { src: d.src, page: d.page, match: d.match }; remember(c); return true }
      return false
    })
    .catch(e => { console.warn('photo', e.message); return false })
    .finally(() => { finding.delete(w.id); const c = W(w.id) || w; c.picTry = c.bu = Date.now(); commit(); refreshDetail(); render() })
}

// The wine's details changed (e.g. vintage 2025 -> 2022): rewrite all its notes for the new details.
// A different wine (name or producer changed) also gets a fresh photo, unless you added the photo yourself.
// The old notes come back if the rewrite fails.
// What a wine's notes were written for. If the bottle's details change, the notes are out of date.
const FP = ['producer', 'name', 'vintage', 'type', 'grape', 'country', 'region']
const fp = w => FP.map(k => String(w[k] ?? '').trim().toLowerCase()).join('|')
// Notes from before we kept that record: out of date if they talk about a different year.
function staleNotes(w) {
  const k = w.know; if (!k || (!k.k && !k.m)) return false
  if (k.for) return k.for !== fp(w)
  if (!w.vintage) return false
  const yrs = (k.k || '').match(/\b(19[5-9]\d|20[0-4]\d)\b/g) || []
  return yrs.length > 0 && !yrs.includes(String(w.vintage))
}
// Rewrite any notes that no longer match their bottle (edits made on another device, an older
// version of the app, or a device without the AI key). Once per wine per launch.
const sweptNotes = new Set()
function refreshStale() {
  if (DEMO || !user) return
  // Older notes that still match: remember what they were written for, so a later edit is noticed.
  let n = 0
  for (const w of S.doc.wines) if (w.know && (w.know.k || w.know.m) && !w.know.for && !staleNotes(w)) { w.know.for = fp(w); w.bu = Date.now(); n++ }
  if (!aiKey()) { if (n) commit(); return }
  for (const w of S.doc.wines) {
    if (sweptNotes.has(w.id) || writing.has(w.id) || !staleNotes(w)) continue
    sweptNotes.add(w.id)
    const was = (w.know.for || '').split('|'), now = fp(w).split('|')
    redoInfo(w, !!w.know.for && (was[0] !== now[0] || was[1] !== now[1]), !w.know.for || was[2] !== now[2])
  }
  commit()
}
function redoInfo(w, newWine, newYear) {
  if (newYear) { w.drinkFrom = ''; w.drinkBy = '' }
  if (!aiKey()) return
  if (w.know) w.knowPrev = w.know
  delete w.know; delete w.noteErr
  w.knowRedo = w.bu = Date.now()
  tried.delete(w.id)
  if (newWine && w.pic) { if (w.label) deleteLabel(w.id).catch(() => {}); w.label = 0; delete w.img; delete w.pic; delete w.picTry }
  setTimeout(() => autoNotes(W(w.id) || w), 0)
}
function autoNotes(w) {
  if (w && !w.label && !w.img) setTimeout(() => autoPhoto(w), 0)
  if (!w || w.know?.m || !aiKey() || writing.has(w.id) || tried.has(w.id)) return
  writing.add(w.id); tried.add(w.id)
  const asked = fp(w)
  aiDeepen(w, S.doc.wines, S.doc.profile || '')
    .then(d => { const c = W(w.id) || w; const { dw, ...k } = d; if (dw && !c.drinkFrom && !c.drinkBy) { [c.drinkFrom, c.drinkBy] = dw; c.u = Date.now() }
      c.know = { ...(c.know || {}), ...k, n: c.know?.n || d.n || '', k: d.k || c.know?.k || '', t: d.t || c.know?.t || '', for: asked }; delete c.noteErr; delete c.knowPrev; c.bu = Date.now(); commit() })
    .catch(e => { console.warn('notes', e.message); const c = W(w.id) || w; c.noteErr = String(e.message || 'error').slice(0, 120); if (!c.know && c.knowPrev) { c.know = c.knowPrev; delete c.knowPrev; commit() } tried.delete(w.id) })
    .finally(() => { writing.delete(w.id); refreshDetail(); stack[stack.length - 1]?.el.querySelectorAll('.maker, .tips').forEach(x => x.classList.add('fresh')) })
}

function wireScore(el, w) {
  let t
  wireSliders(el, (k, v) => {
    if (k !== 'score') return
    el.querySelector('#scoreN').textContent = fmtScore(v)
    const sw = el.querySelector('#scoreW'), word = scoreWord(v)
    if (sw.textContent !== word) { sw.style.opacity = 0; setTimeout(() => { sw.textContent = word; sw.style.opacity = 1 }, 120) }
    el.querySelector('#sv').textContent = ''
    clearTimeout(t)
    t = setTimeout(() => {
      const c = W(w.id) || w; c.rating = v; c.u = Date.now(); commit(); render()
      const sv = el.querySelector('#sv'); if (sv) sv.textContent = 'Saved ✓'
    }, 400)
  })
}

// Clean bottle photos: every photo we keep has its white background taken off once, on whichever
// device gets to it first. label 1 = kept as found, 2 = background removed, 3 = checked, nothing to remove.
// Puts the cleaned photo in place on screen without redrawing the page: loads it first, then swaps.
function swapPic(id) {
  const url = `${labelUrl(id)}?v=${labelBust(id)}`, key = `${labelUrl(id)}?`
  const imgs = [...document.querySelectorAll('img.bottle-pic')].filter(i => i.getAttribute('src')?.startsWith(key))
  if (!imgs.length) return
  const pre = new Image()
  pre.onload = () => imgs.forEach(i => { i.src = url; i.classList.add('cut') })
  pre.src = url
}
let cleaning = false
async function cleanLabels() {
  if (cleaning || DEMO || !user) return
  cleaning = true
  try {
    for (;;) {
      const w = S.doc.wines.find(x => x.label === 1 && !(Date.now() - (+x.cutTry || 0) < 864e5))
      if (!w) break
      const id = w.id, bust = labelBust(id)
      let res = 0
      try {
        const r = await fetch(`${labelUrl(id)}?v=c${Date.now()}`, { credentials: 'same-origin', cache: 'no-store' })
        if (!r.ok) throw new Error('fetch ' + r.status)
        const out = await cutout(await r.blob())
        const c = W(id)
        if (!c || c.label !== 1 || labelBust(id) !== bust) continue // a new photo arrived meanwhile
        if (out) await uploadLabel(id, out)
        res = out ? 2 : 3
      } catch (e) { console.warn('cutout', e?.message || e) }
      const c = W(id); if (!c || c.label !== 1) continue
      if (res) { c.label = res; delete c.cutTry } else c.cutTry = Date.now()
      c.bu = Date.now(); commit()
      if (res === 2) swapPic(id)
    }
  } finally { cleaning = false }
}
onChange(() => { if (!cleaning && user && S.doc?.wines?.some(x => x.label === 1)) setTimeout(cleanLabels, 1500) })

// ----- tasting session -----
// Follows the order a sommelier tastes in: appearance, nose, palate, conclusion.
function tastingSession(id) {
  const w = W(id); if (!w) return
  const hues = huesFor(w.type), groups = aromaGroups(w.type), known = aromasFor(w.type)
  const red = ['Red', 'Orange', 'Fortified'].includes(w.type) || (w.type === 'Dessert' && /port|banyuls|maury|recioto/i.test(w.name + w.region))
  const fizz = w.type === 'Sparkling'
  const sweetDefault = w.type === 'Dessert' ? 85 : w.type === 'Fortified' ? 70 : 25
  const st = { step: 1, hue: hues[1][0], hueC: hues[1][1], depth: 'Medium', nose: 'Medium', dev: 'Youthful', aromas: new Set(),
    sweet: sweetDefault, acidity: 50, tannin: 50, feel: '', alcohol: 50, body: { Light: 20, Medium: 50, Full: 85 }[bodyOf(w)], mousse: 40, finish: 50,
    ready: '', score: w.rating || 0, notes: '', d: today(), from: inStock(w) ? 'My cellar' : '' }
  const pals = ['sweet', 'acidity', ...(red ? ['tannin'] : []), 'alcohol', 'body', ...(fizz ? ['mousse'] : []), 'finish']
  const STEPS = ['Appearance', 'Nose', 'Palate', 'Conclusion']
  const opts = (key, list, label) => `<div class="opt-h">${label}</div><div class="opts" data-optk="${key}">${list.map(o => `<button data-opt="${esc(o)}" class="${st[key] === o ? 'on' : ''}">${esc(o)}</button>`).join('')}</div>`
  const html = () => `<div class="taste">
    <div class="t-top"><button class="icon-btn" data-close aria-label="Close">${I.close}</button>
      <div class="t-step"><div class="kicker gold">Step ${st.step} of 4</div><div class="serif t-title">${STEPS[st.step - 1]}</div></div></div>
    <div class="prog"><i style="width:${st.step * 25}%"></i></div>
    <div class="t-wine">${esc(w.name)}${w.vintage ? ' ' + w.vintage : ''}<small>${esc(w.producer || '')}</small></div>
    ${st.step === 1 ? `<div class="hue-row"><span>${esc(hues[0][0])}</span><div class="hue" style="--h:${hueAt(st.hueC, st.depth)}"></div><span>${esc(hues[hues.length - 1][0])}</span></div>
      <div class="hue-name serif">${esc(st.depth)} ${esc(st.hue.toLowerCase())}</div>
      ${opts('depth', DEPTH.map(d => d[0]), 'Intensity')}
      <div class="opt-h">Colour</div>
      <div class="swatches">${hues.map(([n, c]) => `<button data-hue="${esc(n)}" data-c="${c}" class="${st.hue === n ? 'on' : ''}" style="--h:${c}"><i></i>${esc(n)}</button>`).join('')}</div>
      <p class="hint">Tilt the glass over something white. Judge the depth at the core and the colour at the rim: a wider, paler rim suggests age.</p>` : ''}
    ${st.step === 2 ? `${opts('nose', NOSE_INT, 'Intensity')}${opts('dev', DEVELOP, 'Development')}
      <div class="opt-h">Aromas <span class="muted">select all you find</span></div>
      <div class="aro-groups" id="aro">${groups.map(([g, list]) => `<div class="aro-g"><span class="aro-gh">${esc(g)}</span><div class="chips wrap">${list.map(a => `<button data-aroma="${esc(a)}" class="${st.aromas.has(a) ? 'on' : ''}">${esc(a)}</button>`).join('')}</div></div>`).join('')}
      ${[...st.aromas].filter(a => !known.includes(a)).length ? `<div class="aro-g"><span class="aro-gh">Your own</span><div class="chips wrap">${[...st.aromas].filter(a => !known.includes(a)).map(a => `<button data-aroma="${esc(a)}" class="on">${esc(a)}</button>`).join('')}</div></div>` : ''}</div>
      <form id="aroAdd" class="inline-add"><input name="a" placeholder="Add your own (e.g. fennel)" maxlength="30"><button class="btn ghost small">Add</button></form>
      <p class="hint">Swirl, then take short sniffs. Fruit comes first; oak and age sit underneath.</p>` : ''}
    ${st.step === 3 ? `${pals.map(k => `<div class="pal">
      <div class="pal-h"><b>${PALATE[k].name}</b><em id="pw-${k}">${palWord(k, st[k])}</em></div>
      ${sliderHtml({ k, val: st[k], label: PALATE[k].name })}
      <div class="pal-l"><span>${PALATE[k].ends[0]}</span><span>${PALATE[k].ends[1]}</span></div></div>`).join('')}
      ${red ? opts('feel', TANNIN_FEEL, 'Tannin texture') : ''}
      <p class="hint">Take a generous sip and let it coat your mouth. Acidity makes you salivate; tannin dries the gums.</p>` : ''}
    ${st.step === 4 ? `<div class="kicker gold center">Your score</div>
      <div class="score-big center"><b id="tsN">${fmtScore(st.score)}</b><span id="tsW">${scoreWord(st.score)}</span></div>
      ${sliderHtml({ k: 'score', min: 0, max: 10, step: 0.5, val: st.score, label: 'Score from 0 to 10' })}
      <div class="rng-l"><span>0</span><span>5</span><span>10</span></div>
      <div class="pal pal-ready"><div class="pal-h"><b>Readiness</b><em id="pw-ready">${esc(st.ready || 'Not set')}</em></div>
      ${sliderHtml({ k: 'ready', min: 0, max: READY.length - 1, step: 1, val: Math.max(0, READY.indexOf(st.ready)), unset: !st.ready, stops: true, label: 'Readiness' })}
      <div class="pal-l"><span>Too young</span><span>Past its best</span></div></div>
      <div class="kicker gold" style="margin-top:22px">Personal impressions</div>
      <textarea id="tsNotes" class="cream-in" rows="3" placeholder="Balance, length, what it reminded you of…">${esc(st.notes)}</textarea>
      <label class="date-l">Date opened<input type="date" id="tsD" value="${st.d}" max="${today()}"></label>
      ${inStock(w) ? `${opts('from', ['My cellar', 'Elsewhere'], 'Where was this bottle?')}<p class="hint">From my cellar: ${w.qty > 1 ? `${w.qty - 1} bottle${w.qty > 2 ? 's' : ''} will stay in your cellar.` : 'it was your last one.'} Elsewhere: your cellar stays the same.</p>` : ''}` : ''}
    <div class="t-nav">${st.step > 1 ? '<button class="btn ghost" data-tstep="-1">Back</button>' : '<span></span>'}
      ${st.step < 4 ? `<button class="link" data-tstep="4">Skip to score</button><button class="btn" data-tstep="1">Next</button>` : '<button class="btn" data-tsave>Save tasting</button>'}</div>
  </div>`
  const el = openSheet(html(), 'taste-sheet')
  const redraw = (dir = 0, oldHue) => {
    const si = el.querySelector('.sheet-in'); si.innerHTML = html(); el.scrollTop = 0; wireSliders(si, slid)
    const body = si.querySelector('.taste') || si.firstElementChild
    if (dir && body) { body.querySelectorAll(':scope > :not(.t-top):not(.prog)').forEach(x => x.classList.add(dir > 0 ? 'taste-step-in' : 'taste-step-back')) }
    const hue = si.querySelector('.hue'); if (hue && oldHue) { const nh = hue.style.getPropertyValue('--h'); hue.style.setProperty('--h', oldHue); requestAnimationFrame(() => requestAnimationFrame(() => hue.style.setProperty('--h', nh))) }
  }
  const keepNotes = () => { if (st.step === 4) st.notes = el.querySelector('#tsNotes')?.value ?? st.notes }
  el.addEventListener('click', e => {
    const t = e.target
    const h = t.closest('[data-hue]'); if (h) { const old = el.querySelector('.hue')?.style.getPropertyValue('--h'); st.hue = h.dataset.hue; st.hueC = h.dataset.c; redraw(0, old); return }
    const o = t.closest('[data-opt]'); if (o) {
      const k = o.parentElement.dataset.optk; keepNotes()
      st[k] = st[k] === o.dataset.opt && (k === 'feel' || k === 'ready') ? '' : o.dataset.opt
      if (k === 'depth') { const old = el.querySelector('.hue')?.style.getPropertyValue('--h'); redraw(0, old) }
      else { o.parentElement.querySelectorAll('button').forEach(b => b.classList.toggle('on', st[k] === b.dataset.opt)) }
      return
    }
    const a = t.closest('[data-aroma]'); if (a) { const v = a.dataset.aroma; st.aromas.has(v) ? st.aromas.delete(v) : st.aromas.add(v); a.classList.toggle('on'); return }
    const s = t.closest('[data-tstep]'); if (s) {
      keepNotes()
      const v = +s.dataset.tstep, was = st.step; st.step = v === 4 ? 4 : Math.min(4, Math.max(1, st.step + v)); redraw(Math.sign(st.step - was)); return
    }
    if (t.closest('[data-tsave]')) {
      // Save onto the current copy of the wine (the app may have synced while the tasting was open).
      const x = W(id) || w
      st.notes = el.querySelector('#tsNotes').value.trim()
      st.d = el.querySelector('#tsD').value || today()
      if (inStock(x) && st.from !== 'Elsewhere') x.qty -= 1
      x.consumed = (x.consumed || 0) + 1
      if (!x.lastDrunk || st.d >= x.lastDrunk) x.lastDrunk = st.d
      x.openedAt = Date.now()
      x.tastings = [...(x.tastings || []), { id: 't' + uid().slice(1), d: st.d, hue: st.hue, depth: st.depth, nose: st.nose, dev: st.dev, aromas: [...st.aromas],
        sweet: st.sweet, acidity: st.acidity, tannin: red ? st.tannin : undefined, feel: red && st.feel ? st.feel : undefined, alcohol: st.alcohol,
        body: st.body, mousse: fizz ? st.mousse : undefined, finish: st.finish, ready: st.ready || undefined, score: st.score, notes: st.notes, where: st.from === 'My cellar' ? 'fridge' : 'out', v: 2 }]
      if (st.score > 0) x.rating = st.score
      if (st.notes) x.notes = st.notes
      x.u = Date.now()
      commit(); autoNotes(x)
      closeAll()
      ui.tab = 'tasted'; ui.nextIdx = 0; render(); window.scrollTo(0, 0)
      toast(st.score > 0 ? `Saved: ${fmtScore(st.score)} · ${scoreWord(st.score)}` : 'Tasting saved ✓')
    }
  })
  const slid = (k, v) => {
    if (k === 'score') { st.score = v; el.querySelector('#tsN').textContent = fmtScore(v); el.querySelector('#tsW').textContent = scoreWord(v); return }
    const nw = k === 'ready' ? READY[v] : palWord(k, v)
    st[k] = k === 'ready' ? READY[v] : v
    const wd = el.querySelector('#pw-' + k)
    if (wd && wd.textContent !== nw) { wd.textContent = nw; wd.classList.remove('tick'); void wd.offsetWidth; wd.classList.add('tick') }
  }
  wireSliders(el, slid)
  el.addEventListener('submit', e => {
    if (e.target.id !== 'aroAdd') return
    e.preventDefault()
    const v = e.target.a.value.trim(); if (!v) return
    st.aromas.add(v[0].toUpperCase() + v.slice(1)); redraw()
  })
}

// ----- add / edit -----
function wineForm(id) {
  const w = id ? W(id) : { type: 'Red', qty: 1 }
  const opts = k => [...new Set(S.doc.wines.map(x => x[k]).filter(Boolean))].sort()
  const f = (k, l, t = 'text', x = '') => `<label class="${x}">${l}<input name="${k}" type="${t}" value="${esc(w[k] ?? '')}" ${t === 'number' ? 'inputmode="decimal" step="any" min="0"' : ''} ${['country', 'region', 'grape', 'producer'].includes(k) ? `list="dl-${k}"` : ''}></label>`
  const el = openSheet(`<form class="form" id="wf">
    <div class="t-top"><button type="button" class="icon-btn" data-close aria-label="Close">${I.close}</button><div class="serif t-title">${id ? 'Edit wine' : 'Add a bottle'}</div></div>
    ${id ? '' : `<div class="full where"><div class="opt-h">Where is this bottle?</div><div class="seg where-seg" id="wWhere"><button type="button" data-where="fridge" class="on">Into my cellar</button><button type="button" data-where="drank">I drank it</button></div><small class="where-hint">At home, a restaurant or a friend's. It goes to Tasted, not your cellar.</small><input type="hidden" name="where" value="fridge"></div>`}
    <div class="finder full">
      <div class="find-row"><input id="fq" type="search" placeholder="Wine name, e.g. Jadot Beaujolais" autocomplete="off" enterkeyhint="search"><button type="button" class="btn small" id="fgo">Find on LCBO</button></div>
      <p class="find-msg">Opens LCBO. Press and hold the bottle photo, tap <i>Copy image address</i>, then paste it below. Not at LCBO? <button type="button" class="link" id="fgoog">Search Google</button></p>
      <label class="find-photo">Bottle photo link<span class="find-row"><input name="img" type="url" inputmode="url" placeholder="Paste the photo address" value="${esc(id ? (w.img || '') : '')}" autocomplete="off"><span class="pic-prev" id="picPrev"></span></span></label>
      ${id ? `<div class="find-row"><label class="btn ghost small">${I.camera} Upload photo<input type="file" accept="image/*" id="fphoto" hidden></label>${w.label || w.img ? '<button type="button" class="btn ghost small" id="fphotoDel">Remove photo</button>' : ''}</div>` : ''}
      <div class="find-row"><label class="btn ghost small">${I.upload} Scan label<input type="file" accept="image/*" capture="environment" id="fscan" hidden></label><button type="button" class="btn ghost small" id="fai">Fill details with AI</button></div>
      <div id="fres" class="find-res"></div>
      <input type="hidden" name="note" value="">
    </div>
    ${f('name', 'Wine name', 'text', 'full')}${f('producer', 'Producer', 'text', 'full')}
    ${f('vintage', 'Vintage', 'number')}
    <label>Type<select name="type">${TYPES.map(t => `<option ${w.type === t ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    ${f('grape', 'Grape(s)', 'text', 'full')}${f('country', 'Country')}${f('region', 'Region')}
    <label>Body<select name="body"><option value="">Auto (${bodyOf({ ...w, grape: w.grape || '', name: w.name || '', region: w.region || '', producer: w.producer || '' })})</option>${BODIES.map(b => `<option ${w.body === b ? 'selected' : ''}>${b}</option>`).join('')}</select></label>
    ${f('price', 'Price per bottle', 'number')}
    ${f('qty', 'Bottles in stock', 'number')}
    <span></span>
    ${f('drinkFrom', 'Best from (year)', 'number')}${f('drinkBy', 'Best until (year)', 'number')}
    <label class="full">Your notes<textarea name="notes" rows="3">${esc(w.notes || '')}</textarea></label>
    ${['country', 'region', 'grape', 'producer'].map(k => `<datalist id="dl-${k}">${opts(k).map(o => `<option value="${esc(o)}">`).join('')}</datalist>`).join('')}
    <div class="form-acts full">${id ? `<button type="button" class="btn ghost danger" id="del">${I.trash} Delete</button>` : ''}<button class="btn wide" type="submit" id="wfGo">${id ? 'Save' : 'Add to cellar'}</button></div>
  </form>`, 'form-sheet')
  el.querySelector('#del')?.addEventListener('click', async () => {
    if (!(await ask(`Delete ${w.name}?`, 'This removes it everywhere.', 'Delete'))) return
    S.doc.wines = S.doc.wines.filter(x => x.id !== id); S.doc.deleted.push(id)
    if (w.label) deleteLabel(id).catch(() => {})
    commit(); closeAll(); render(); toast('Deleted')
  })
  wireFinder(el, w, id)
  el.querySelector('#wWhere')?.addEventListener('click', e => {
    const b = e.target.closest('[data-where]'); if (!b) return
    const drank = b.dataset.where === 'drank', form = el.querySelector('#wf')
    form.elements.where.value = b.dataset.where
    el.querySelectorAll('[data-where]').forEach(x => x.classList.toggle('on', x === b))
    form.classList.toggle('drank', drank)
    form.elements.qty.closest('label').hidden = drank
    el.querySelector('#wfGo').textContent = drank ? 'Save and taste' : 'Add to cellar'
  })
  el.querySelector('#fphoto')?.addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return
    try { toast('Uploading photo…'); await uploadLabel(id, await shrinkImage(f)); w.label = 1; w.bu = Date.now(); delete w.picOff; delete w.img; el.querySelector('#wf').elements.img.value = ''; w.u = Date.now(); commit(); refreshDetail(); render(); toast('Photo saved ✓') }
    catch (err) { toast('Photo not saved: ' + err.message, true) }
  })
  el.querySelector('#fphotoDel')?.addEventListener('click', e => {
    if (w.label) deleteLabel(id).catch(() => {})
    w.label = 0; delete w.img; el.querySelector('#wf').elements.img.value = ''; el.querySelector('#picPrev').innerHTML = ''
    w.picOff = w.bu = w.u = Date.now(); commit(); refreshDetail(); render(); e.target.remove(); toast('Photo removed')
  })
  el.querySelector('#wf').addEventListener('submit', async e => {
    e.preventDefault()
    const d = Object.fromEntries(new FormData(e.target))
    if (!d.name.trim()) { e.target.name.focus(); return }
    const clean = {
      name: d.name.trim(), producer: d.producer.trim(), vintage: d.vintage ? +d.vintage : '', type: TYPES.includes(d.type) ? d.type : 'Red',
      grape: d.grape.trim(), country: d.country.trim(), region: d.region.trim(), body: BODIES.includes(d.body) ? d.body : '',
      price: +d.price || 0, qty: Math.max(0, Math.round(+d.qty || 0)), drinkFrom: d.drinkFrom ? +d.drinkFrom : '', drinkBy: d.drinkBy ? +d.drinkBy : '', notes: d.notes.trim(),
    }
    let tgt = w
    const drank = !id && d.where === 'drank'
    if (drank) clean.qty = 0
    const KEYS = ['name', 'producer', 'vintage', 'type', 'grape', 'country', 'region']
    const changed = id ? KEYS.filter(k => String(w[k] ?? '') !== String(clean[k] ?? '')) : []
    const ownWindow = id && ['drinkFrom', 'drinkBy'].some(k => String(w[k] ?? '') !== String(clean[k] ?? ''))
    if (id) Object.assign(w, clean, { u: Date.now() })
    else { tgt = { id: uid(), consumed: 0, rating: 0, added: today(), ...clean, u: Date.now() }; S.doc.wines.push(tgt) }
    if (d.note && !tgt.know?.n) tgt.know = { ...(tgt.know || {}), n: d.note }
    const link = (d.img || '').trim()
    if (/^https:\/\/\S+$/i.test(link)) { if (link !== tgt.img) { tgt.img = link; tgt.label = 0; remember(tgt) } } else if (!link && id) delete tgt.img
    if (changed.length) redoInfo(tgt, changed.some(k => k === 'name' || k === 'producer'), changed.includes('vintage') && !ownWindow)
    commit(); closeSheet(); refreshDetail(); render(); if (!id) autoNotes(tgt)
    if (drank) { setTimeout(() => tastingSession(tgt.id), 380); return }
    toast(id ? (changed.length && aiKey() ? 'Saved ✓ · Updating the notes…' : 'Saved ✓') : 'Added to your cellar ✓')
  })
}

// Search box, label scan and AI fill at the top of the add-wine form.
function wireFinder(el, w, id) {
  const form = el.querySelector('#wf'), res = el.querySelector('#fres'), q = el.querySelector('#fq')
  const busy = (on, msg = '') => { res.innerHTML = on ? `<p class="find-msg">${esc(msg)}</p>` : ''; el.querySelector('.finder')?.classList.toggle('working', on); el.querySelectorAll('#fgo,#fai').forEach(b => b.disabled = on) }
  const err = m => { res.innerHTML = `<p class="find-msg bad">${esc(m)}</p>` }
  // Fill empty fields only, unless force is set for that field.
  const put = (data, force = []) => {
    let n = 0
    for (const [k, v] of Object.entries(data)) {
      const inp = form.elements[k]; if (!inp || v === '' || v == null) continue
      const empty = !inp.value || (k === 'type' && !id && !form._typed)
      if (empty || force.includes(k)) { inp.value = v; const lb = inp.closest('label'); if (lb) { lb.classList.remove('filled'); lb.style.setProperty('--fd', n * 70 + 'ms'); void lb.offsetWidth; lb.classList.add('filled') } n++ }
    }
    return n
  }
  form.elements.type.addEventListener('change', () => { form._typed = true })
  const term = () => q.value.trim() || [form.elements.producer.value, form.elements.name.value, form.elements.vintage.value].map(v => v.trim()).filter(Boolean).join(' ')
  const go = site => {
    const t = term(); if (!t) return q.focus()
    if (!form.elements.name.value.trim()) put({ name: q.value.trim() })
    const u = site === 'lcbo' ? `https://www.lcbo.com/en/catalogsearch/result/?q=${encodeURIComponent(t)}` : `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(t + ' wine bottle')}`
    window.open(u, '_blank', 'noopener')
  }
  const search = () => go('lcbo')
  el.querySelector('#fgoog').addEventListener('click', () => go('google'))
  const prev = el.querySelector('#picPrev'), imgIn = form.elements.img
  const showPrev = () => {
    const v = imgIn.value.trim()
    prev.innerHTML = /^https:\/\/\S+$/i.test(v) ? `<img src="${esc(v)}" alt="" referrerpolicy="no-referrer" onerror="this.parentNode.innerHTML='<i>No photo at that link</i>'">` : ''
  }
  imgIn.addEventListener('input', showPrev); showPrev()
  q.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); search() } })
  const ai = async image => {
    if (!aiKey()) await syncKey()
    if (!aiKey()) return err(NOKEY)
    const known = ['name', 'producer', 'vintage', 'country', 'region', 'grape'].map(k => form.elements[k].value.trim() && `${k}: ${form.elements[k].value.trim()}`).filter(Boolean).join('; ')
    if (!image && !known && !q.value.trim()) return err('Type a name, or scan the label, first.')
    busy(true, image ? 'Reading the label…' : 'Looking it up…')
    try {
      const d = await aiFill({ text: known || q.value.trim(), image })
      const n = put(d, image ? ['name', 'producer', 'vintage'] : [])
      if (d.tastingNote) form.elements.note.value = d.tastingNote
      busy(false); res.innerHTML = `<p class="find-msg">${n ? `Filled ${n} field${n > 1 ? 's' : ''} ✓ Please check them.` : 'Nothing new to add.'}</p>`
    } catch (e) { busy(false); err(e.message) }
  }
  el.querySelector('#fai').addEventListener('click', () => ai(null))
  el.querySelector('#fscan').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return
    let img
    try { img = await shrinkImage(f, 1400) } catch { return err('Could not open that photo.') }
    ai(img)
  })
}

function notesForm(id) {
  const w = W(id)
  const el = openSheet(`<form class="form" id="nf"><div class="t-top"><button type="button" class="icon-btn" data-close aria-label="Close">${I.close}</button><div class="serif t-title">Your notes</div></div>
    <label class="full"><textarea name="notes" rows="7" class="cream-in" placeholder="What did you think?">${esc(w.notes || '')}</textarea></label>
    <div class="form-acts full"><button class="btn wide">Save notes</button></div></form>`, 'form-sheet')
  el.querySelector('#nf').addEventListener('submit', e => {
    e.preventDefault(); const c = W(w.id) || w; c.notes = e.target.notes.value.trim(); c.u = Date.now(); commit(); closeSheet(); refreshDetail(); render()
  })
}

// ----- find a bottle photo on the web -----
// One screen to fill in every missing bottle photo: open LCBO per wine, paste the photo address back.
function missingPicsSheet() {
  const ws = S.doc.wines.filter(w => !w.label && !w.img)
  const el = openSheet(`<div class="form"><div class="t-top"><button class="icon-btn" data-close aria-label="Close">${I.close}</button><div class="serif t-title">Missing photos</div></div>
    ${ws.length ? `<button class="btn full" id="mpAuto">Find them all for me</button><p class="full p small muted center" id="mpState"></p>` : ''}
    <p class="full p small muted">Or by hand: tap <b>LCBO</b>, press and hold the bottle photo, tap <i>Copy image address</i>, come back and paste it in the box. It saves by itself.</p>
    ${ws.length ? ws.map(w => `<div class="full mp-row" data-id="${esc(w.id)}">
      <div class="mp-top"><span class="mp-name"><b>${esc(w.name)}</b><small>${esc([w.producer, w.vintage].filter(Boolean).join(', '))}</small></span>
        ${photoLinks(w).map(([n, u]) => `<a class="btn ghost small" href="${u}" target="_blank" rel="noopener">${n}</a>`).join('')}</div>
      <div class="find-row"><input type="url" inputmode="url" placeholder="Paste the photo address" autocomplete="off"><span class="pic-prev"></span></div></div>`).join('')
    : '<p class="full p">Every bottle has a photo ✓</p>'}</div>`, 'form-sheet')
  el.querySelector('#mpAuto')?.addEventListener('click', async e => {
    if (!aiKey()) await syncKey()
    if (!aiKey()) return toast(NOKEY, true)
    const b = e.currentTarget, state = el.querySelector('#mpState'); b.disabled = true
    let found = 0, n = 0
    for (const w of ws) {
      if (!el.isConnected) break
      const row = el.querySelector(`.mp-row[data-id="${w.id}"]`)
      state.textContent = `Looking for ${w.name}… (${++n} of ${ws.length})`; row?.classList.add('busy')
      const ok = await autoPhoto(w, true)
      row?.classList.remove('busy')
      if (ok) { found++; row?.classList.add('done'); const pv = row?.querySelector('.pic-prev'); if (pv) pv.innerHTML = pic(w) }
    }
    state.textContent = `Found ${found} of ${ws.length}. Paste the rest by hand.`; b.disabled = false
  })
  el.querySelectorAll('.mp-row input').forEach(inp => inp.addEventListener('input', () => {
    const row = inp.closest('.mp-row'), prev = row.querySelector('.pic-prev'), v = inp.value.trim()
    if (!/^https:\/\/\S+$/i.test(v)) { prev.innerHTML = ''; return }
    const img = new Image(); img.referrerPolicy = 'no-referrer'; img.alt = ''
    img.onload = () => { const w = W(row.dataset.id); w.img = v; w.label = 0; w.u = Date.now(); remember(w); commit(); prev.replaceChildren(img); row.classList.add('done'); render(); toast('Photo saved ✓') }
    img.onerror = () => { prev.innerHTML = '<i>No photo there</i>' }
    img.src = v
  }))
}

const NOKEY = 'The Claude key is not saved yet. Add it once in Menu → Account → AI helper and every device will use it.'
async function findPhotoNow(id) {
  const w = W(id); if (!w) return
  if (!aiKey()) await syncKey()
  if (!aiKey()) return toast(NOKEY, true)
  autoPhoto(w, true).then(ok => toast(ok ? 'Photo found ✓' : 'No clean photo found. Paste a link or upload one.', !ok))
}
// Wrong photo? Look again, paste a link, upload, or remove.
function picFixSheet(id) {
  const w = W(id); if (!w) return
  const el = openSheet(`<div class="form"><div class="t-top"><button class="icon-btn" data-close aria-label="Close">${I.close}</button><div class="serif t-title">Bottle photo</div></div>
    <div class="full pf-prev pic-box">${pic(w)}</div>
    ${w.pic?.page ? `<p class="full p small muted center">Found on <a href="${esc(w.pic.page)}" target="_blank" rel="noopener">${esc(w.pic.src || 'the web')}</a>${w.pic.match && w.pic.match !== 'exact' ? ` (${esc(w.pic.match)})` : ''}</p>` : ''}
    <div class="full pf-acts">
      <button class="btn ghost full" id="pfAgain">Find another photo</button>
      <button class="btn ghost full" id="pfLink">Paste a photo link</button>
      <label class="btn ghost full">${I.camera} Upload your own<input type="file" accept="image/*" data-photo="${esc(w.id)}" hidden></label>
      <button class="btn ghost full" id="pfDel">Remove photo</button>
    </div></div>`, 'form-sheet')
  el.querySelector('#pfAgain').addEventListener('click', () => { closeSheet(); findPhotoNow(id) })
  el.querySelector('#pfLink').addEventListener('click', () => { closeSheet(); photoLinkSheet(id) })
  el.querySelector('#pfDel').addEventListener('click', () => { if (w.label) deleteLabel(id).catch(() => {}); w.label = 0; delete w.img; delete w.pic; w.picTry = Date.now(); w.picOff = w.bu = w.u = Date.now(); commit(); closeSheet(); refreshDetail(); render(); toast('Photo removed') })
  el.querySelector('[data-photo]').addEventListener('change', () => setTimeout(() => closeSheet(), 50))
}

// ---------- share to Instagram ----------
async function shareSheet(id) {
  const w = W(id); if (!w) return
  const el = openSheet(shareSheetHtml(w, `<button class="icon-btn" data-close aria-label="Close">${I.close}</button>`), 'form-sheet share-sheet')
  const row = el.querySelector('#shRow'), dots = el.querySelector('#shDots'), hint = el.querySelector('#shHint'), acts = el.querySelector('#shActs')
  let items
  try { items = await makeAll(w) } catch { row.innerHTML = '<div class="sh-wait">The images could not be made just now.</div>'; return }
  row.innerHTML = items.map((o, i) => `<figure class="sh-it${o.sticker ? ' stk' : ' sto'}" data-i="${i}"><div class="sh-pv"><img src="${o.url}" alt="${esc(o.name)}"></div><figcaption>${esc(o.name)}</figcaption></figure>`).join('')
  dots.innerHTML = items.map(() => '<i></i>').join('')
  let cur = -1
  const set = i => {
    i = Math.max(0, Math.min(items.length - 1, i)); if (i === cur) return; cur = i
    ;[...dots.children].forEach((d, j) => d.classList.toggle('on', j === i))
    const o = items[i]
    hint.textContent = o.sticker ? 'Copy it, then start an Instagram story with your photo and paste. It lands as a sticker you can move and resize.' : 'Tap Share, then Instagram, then Story.'
    acts.innerHTML = o.sticker ? '<button class="btn wide" data-sh="copy">Copy sticker</button><button class="btn ghost" data-sh="share">Share</button>' : '<button class="btn wide" data-sh="share">Share to story</button>'
  }
  row.addEventListener('scroll', () => { const f = row.firstElementChild; if (f) set(Math.round(row.scrollLeft / (f.offsetWidth + 14))) }, { passive: true })
  row.addEventListener('click', e => { const f = e.target.closest('.sh-it'); if (f) f.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }) })
  acts.addEventListener('click', async e => {
    const b = e.target.closest('[data-sh]'), o = items[cur]; if (!b || !o) return
    if (b.dataset.sh === 'copy') {
      try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': o.blob })]); toast('Sticker copied. Paste it in your story') }
      catch { toast('Copy did not work here. Try Share', true) }
      return
    }
    const file = new File([o.blob], fileName(w, o.k), { type: 'image/png' })
    if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }) } catch {} }
    else { const a = document.createElement('a'); a.href = o.url; a.download = file.name; a.click() }
  })
  set(0)
}

function photoLinkSheet(id) {
  const w = W(id)
  const el = openSheet(`<form class="form" id="plf"><div class="t-top"><button type="button" class="icon-btn" data-close aria-label="Close">${I.close}</button><div class="serif t-title">Find a photo</div></div>
    <p class="full p"><b>1.</b> Search for <i>${esc([w.producer, w.name, w.vintage].filter(Boolean).join(' '))}</i>:</p>
    <div class="full row-btns" style="margin:0">${photoLinks(w).map(([n, u]) => `<a class="btn ghost" style="flex:1" href="${u}" target="_blank" rel="noopener">${n}</a>`).join('')}</div>
    <p class="full p"><b>2.</b> Press and hold the bottle photo you like, then either:</p>
    <p class="full p small muted">· <b>Save to Photos</b>, come back and tap <b>Add photo</b> on the bottle page, or<br>· <b>Copy image address</b> (or <i>Copy link</i>) and paste it here:</p>
    <label class="full">Photo link<input name="img" type="url" inputmode="url" placeholder="https://…" value="${esc(w.img || '')}" autocomplete="off"></label>
    <div class="form-acts full">${w.img ? '<button type="button" class="btn ghost" id="plDel">Remove link</button>' : ''}<button class="btn wide">Use this photo</button></div></form>`, 'form-sheet')
  el.querySelector('#plDel')?.addEventListener('click', () => { delete w.img; w.picOff = w.bu = w.u = Date.now(); commit(); closeSheet(); refreshDetail(); render(); toast('Link removed') })
  el.querySelector('#plf').addEventListener('submit', e => {
    e.preventDefault()
    const v = e.target.img.value.trim()
    if (!/^https:\/\/\S+$/i.test(v)) { toast('Paste a link that starts with https://', true); return }
    const test = new Image()
    test.referrerPolicy = 'no-referrer'
    test.onload = () => {
      w.img = v; w.u = Date.now(); delete w.pic
      w.label = 0; remember(w)
      commit(); closeSheet(); refreshDetail(); render(); toast('Photo added ✓')
    }
    test.onerror = () => toast("That link isn't a picture. Use Copy image address, not the page link.", true)
    test.src = v
  })
}

// ----- home map: pick a region -----
function pickRegion(k) {
  ui.reg = ui.reg === k ? '' : k
  const W = S.doc.wines.filter(w => w.consumed > 0), { pts, beyond } = regionPoints(W)
  const m = $('#homeMap'); if (!m) return
  const vb = m.querySelector('svg')?.getAttribute('viewBox')
  m.innerHTML = homeMap(pts, ui.reg); zoomSvg(m.querySelector('svg'), vb)
  $('#regChips').innerHTML = regionChips([...pts, ...beyond], ui.reg)
  $('#regPanel').innerHTML = regionPanel(S.doc, ui.reg)
  if (ui.reg) m.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

// ----- filters -----
function filtersSheet() {
  const byStatus = S.doc.wines.filter(w => ui.status === 'all' || (ui.status === 'in' ? inStock(w) : w.consumed > 0))
  const opts = k => { const v = [...new Set(byStatus.map(w => fval(w, k)).filter(Boolean))]; return k === 'body' ? BODIES.filter(x => v.includes(x)) : v.sort((a, b) => a.localeCompare(b)) }
  const html = () => `<div class="form"><div class="t-top"><button class="icon-btn" data-close aria-label="Close">${I.close}</button><div class="serif t-title">Filter &amp; sort</div></div>
    ${FKEYS.map(([k, l]) => `<label class="full">${l}<select data-f="${k}"><option value="">All</option>${opts(k).map(o => `<option ${ui[k] === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`).join('')}
    <label class="full">Sort by<select data-f="sort">${[['added', 'Newest added'], ['ready', 'Drink soonest'], ['name', 'Name'], ['vintage', 'Vintage (oldest first)'], ['price', 'Price (highest first)'], ['score', 'Your score']].map(([k, l]) => `<option value="${k}" ${ui.sort === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label class="full">Group by<select data-f="group"><option value="">No grouping</option>${FKEYS.map(([k, l]) => `<option value="${k}" ${ui.group === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <div class="form-acts full"><button class="btn ghost" data-act="clear">Clear all</button><button class="btn wide" data-close>Show ${'wines'}</button></div></div>`
  const el = openSheet(html(), 'form-sheet small-sheet')
  el.addEventListener('change', e => { const k = e.target.dataset.f; if (k) { ui[k] = e.target.value; render() } })
}

// ----- menu (full screen of big words) -----
function menuSheet() {
  const st = S.doc.wines.filter(inStock).reduce((a, w) => a + w.qty, 0)
  const drunk = S.doc.wines.reduce((a, w) => a + (w.consumed || 0), 0)
  openSheet(`<nav class="menu">
    <div class="t-top"><button class="icon-btn plain" data-close aria-label="Close menu">${I.close}</button><span class="menu-brand">Decant</span><span></span></div>
    <div class="menu-links">${TABS.map(([k, l]) => `<button data-go="${k}" class="${ui.tab === k ? 'on' : ''}">${l}</button>`).join('')}
      <button class="soft" data-go="add">Add a bottle</button><button class="soft" data-go="account">Account</button></div>
    <div class="menu-foot"><span>${st} in stock</span><span>${drunk} bottles consumed</span></div></nav>`, 'menu-sheet')
}

// ----- shared AI key -----
function shareKey(v) { if (!DEMO) fetch('/api/key', { method: 'PUT', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ key: v }) }).catch(() => {}) }
// Set when the key on this device is one the owner shares, not the person's own.
const AI_SHARED = 'mc-ai-shared'
const keyShared = () => !!localStorage.getItem(AI_SHARED)
async function syncKey() {
  if (DEMO) return
  try {
    const r = await fetch('/api/key', { credentials: 'same-origin', cache: 'no-store' }); if (!r.ok) return
    const { key, shared } = await r.json()
    if (shared) localStorage.setItem(AI_SHARED, '1')
    if (key && key !== aiKey()) localStorage.setItem(AI_KEY, key)
    else if (!key && aiKey()) { if (keyShared()) localStorage.removeItem(AI_KEY); else shareKey(aiKey()) }
    if (!shared) localStorage.removeItem(AI_SHARED)
  } catch { }
}
function pinChangeSheet() {
  const el = openSheet(`<form class="form" id="pcf"><div class="t-top"><button type="button" class="icon-btn" data-close aria-label="Close">${I.close}</button><div class="serif t-title">Change PIN</div></div>
    <label class="full">Current PIN<input name="pin" inputmode="numeric" pattern="\\d{4}" maxlength="4" autocomplete="off" required></label>
    <label class="full">New PIN<input name="newPin" inputmode="numeric" pattern="\\d{4}" maxlength="4" autocomplete="off" required></label>
    <p class="full p small muted">Other devices will need the new PIN the next time they open the app.</p>
    <div class="form-acts full"><button class="btn wide">Save new PIN</button></div></form>`, 'form-sheet')
  el.querySelector('#pcf').addEventListener('submit', async e => {
    e.preventDefault()
    const f = e.target, r = await fetch('/api/auth', { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ pin: f.pin.value, newPin: f.newPin.value }) }).catch(() => null)
    const d = await r?.json().catch(() => ({}))
    if (!r?.ok) return toast(d?.error || 'Could not change the PIN.', true)
    closeSheet(); toast('New PIN saved ✓')
  })
}

// The key panel: says plainly whether a key is saved, and checks it works.
const keyBox = (state = '') => aiKey() && keyShared()
  ? `<div class="key-on"><span class="key-dot ${state}"></span><span><b>Shared with you</b><small>The person who invited you shares their AI helper with you.</small></span></div>`
  : aiKey()
  ? `<div class="key-on"><span class="key-dot ${state}"></span><span><b>${{ bad: 'Key not accepted', denied: 'Key not allowed', offline: 'Saved · could not check (offline)', checking: 'Checking the key…' }[state] || 'Key saved'}</b><small>${state === 'bad' || state === 'denied' ? 'Make a new key in the Claude Console and save it here.' : DEMO ? 'On this device.' : 'Shared with all your devices. Ends in …' + esc(aiKey().slice(-4))}</small></span></div>
     <div class="form-acts"><button type="button" class="btn ghost small" id="aiTest">Check it works</button><button type="button" class="btn ghost small" id="aiDel">Remove key</button></div>`
  : `<div class="find-row"><input id="aiKey" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Paste your key (sk-ant-…)"></div>
     <button type="button" class="btn full" id="aiSave">Save key</button>`
function wireKey(el) {
  const box = el.querySelector('#keyBox'), draw = st => { box.innerHTML = keyBox(st); wireKey(el) }
  const check = async () => { draw('checking'); const r = await testKey(aiKey()); draw(r === 'ok' ? 'ok' : r); if (r === 'ok') toast('The key works ✓') }
  box.querySelector('#aiSave')?.addEventListener('click', () => {
    const v = box.querySelector('#aiKey').value.replace(/\s+/g, '')
    if (!v) return toast('Paste the key first.', true)
    if (!/^sk-ant-/.test(v)) return toast('That does not look like a Claude key (it starts with sk-ant-).', true)
    localStorage.setItem(AI_KEY, v); shareKey(v); toast(DEMO ? 'Key saved ✓' : 'Key saved for all your devices ✓'); check()
  })
  box.querySelector('#aiTest')?.addEventListener('click', check)
  box.querySelector('#aiDel')?.addEventListener('click', async () => {
    if (!(await ask('Remove the key?', 'The AI helper stops on every device until a key is saved again.', 'Remove'))) return
    localStorage.removeItem(AI_KEY); shareKey(''); draw(); toast('Key removed')
  })
}

// ----- people and invites (owner only) -----
async function drawPeople(el) {
  const box = el.querySelector('#peopleList'); if (!box) return
  const r = await fetch('/api/invite', { credentials: 'same-origin', cache: 'no-store' }).catch(() => null)
  const { people = [] } = await r?.json().catch(() => ({})) || {}
  box.innerHTML = people.length ? people.map(p => `<div class="person"><span class="person-i">${esc(p.name.slice(0, 1).toUpperCase())}</span>
      <span class="person-n"><b>${esc(p.name)}</b><small>Joined ${new Date(p.created).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</small></span>
      <label class="person-ai"><input type="checkbox" data-pai="${esc(p.uid)}" ${p.ai ? 'checked' : ''}><span>Share AI</span></label>
      <button type="button" class="icon-btn small" data-prm="${esc(p.uid)}" data-pname="${esc(p.name)}" aria-label="Remove ${esc(p.name)}">${I.close}</button></div>`).join('')
    : '<p class="small muted">No one yet.</p>'
  box.querySelectorAll('[data-pai]').forEach(c => c.addEventListener('change', async () => {
    const res = await fetch('/api/invite', { method: 'PATCH', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ uid: c.dataset.pai, ai: c.checked }) }).catch(() => null)
    if (!res?.ok) { c.checked = !c.checked; return toast('Could not change that.', true) }
    toast(c.checked ? 'Your AI helper is shared ✓ · their phone holds your key' : 'Stopped sharing ✓')
  }))
  box.querySelectorAll('[data-prm]').forEach(b => b.addEventListener('click', async () => {
    if (!(await ask(`Remove ${b.dataset.pname}?`, 'Their profile, wines, tastings and photos are deleted for good.', 'Remove'))) return
    const res = await fetch('/api/invite', { method: 'DELETE', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ uid: b.dataset.prm }) }).catch(() => null)
    if (!res?.ok) return toast('Could not remove them.', true)
    drawPeople(el); toast('Removed')
  }))
}
async function inviteSheet() {
  const r = await fetch('/api/invite', { method: 'POST', credentials: 'same-origin' }).catch(() => null)
  const d = await r?.json().catch(() => null)
  if (!r?.ok || !d?.token) return toast(d?.error || 'Could not make an invite. Check your internet.', true)
  const url = `${location.origin}/?join=${d.token}`
  const me = (S.doc.me?.name || user?.name || '').trim()
  const text = `${me ? me + ' invited you' : "You're invited"} to Decant, a private wine cellar. Open this link to make your own:`
  const el = openSheet(`<div class="form invite"><div class="t-top"><button class="icon-btn" data-close aria-label="Close">${I.close}</button><div class="serif t-title">Invite someone</div></div>
    <div class="invite-card full"><span class="cover-hi">${me ? `<b>${esc(me)}</b> invited you` : "You're invited"}</span><div class="lockup one"><b>Decant</b></div>
      <p>Your own private cellar: every bottle you own, the moment to open it, and why you loved it.</p></div>
    <p class="full p small muted">This link is for one person and works for 14 days. They choose their own name and PIN, and get an empty cellar of their own.</p>
    <div class="form-acts full">${navigator.share ? '<button class="btn wide" id="invShare">Send the invite</button>' : ''}<button class="btn ${navigator.share ? 'ghost' : 'wide'}" id="invCopy">Copy link</button></div></div>`, 'form-sheet')
  el.querySelector('#invShare')?.addEventListener('click', () => navigator.share({ title: 'Decant', text, url }).catch(() => {}))
  el.querySelector('#invCopy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(`${text} ${url}`); toast('Invite copied ✓') } catch { prompt('Copy this invite link', url) }
  })
}

// Face ID section in Account.
let faceCreds = null
const faceCard = () => `<b>${FACE}</b><small>${faceCreds === null ? 'Checking…' : faceCreds.length
    ? `On · saved on ${faceCreds.map(c => esc(c.label || 'a device')).filter((x, i, a) => a.indexOf(x) === i).join(', ')}. Your PIN still works as a backup.`
    : `Sign in with ${FACE} instead of typing your PIN.`}</small>
  <div class="form-acts">${faceCreds?.length
    ? `${localStorage.getItem(FACE_HERE) ? '' : '<button type="button" class="btn ghost small" data-act="faceon">Add this device</button>'}<button type="button" class="btn ghost small" data-act="faceoff">Turn off</button>`
    : `<button type="button" class="btn small" data-act="faceon">Turn on ${FACE}</button>`}</div>`
async function settingsRefreshFace() {
  const r = await fetch('/api/passkey', { credentials: 'same-origin', cache: 'no-store' }).catch(() => null)
  faceCreds = (await r?.json().catch(() => null))?.creds || []
  faceOn = faceOn || faceCreds.length > 0
  const c = document.getElementById('faceCard'); if (c) c.innerHTML = faceCard()
}

// ----- settings -----
function settingsSheet() {
  const el = openSheet(`<div class="form"><div class="t-top"><button class="icon-btn" data-close aria-label="Close">${I.close}</button><div class="serif t-title">Account</div></div>
    <div class="card full acct"><div><b>${DEMO ? 'This device only' : `${esc(user?.name || '')}'s cellar`}</b><small class="sync ${S.status}" id="sync2">${statusText()}</small></div></div>
    <label class="full">Your palate<textarea id="profile" rows="4" placeholder="What you like, so tips can be written for you">${esc(S.doc.profile || '')}</textarea></label>
    <div class="card full hero-set"><b>Welcome picture</b><small>Shown on the sign-in screen. Kept on this phone only.</small>
      <div class="form-acts"><label class="btn ghost small">Choose picture<input type="file" accept="image/*" id="heroPick" hidden></label>${welcomePic() ? '<button class="btn ghost small" data-act="heroclear">Use the default</button>' : ''}</div></div>
    <div class="card full hero-set"><b>AI helper</b><small>Reads wine labels, fills in details, and writes each bottle's winemaker, pairing and region notes automatically (looking up the winery online). Uses your Claude API key (from console.anthropic.com). Save it once: all your devices use it. Each bottle costs a few cents.</small>
      <div class="key-box" id="keyBox">${keyBox()}</div></div>
    ${faceOk && !DEMO ? `<div class="card full hero-set" id="faceCard">${faceCard()}</div>` : ''}
    ${PROFILES && user?.owner && !DEMO ? `<div class="card full hero-set people"><b>People</b><small>Invite friends to make their own cellar. Each person has their own wines, tastings and PIN; they can't see yours.</small>
      <div id="peopleList" class="people-list"></div>
      <div class="form-acts"><button type="button" class="btn small" data-act="invite">Invite someone</button></div></div>` : ''}
    <button class="btn ghost full left" data-act="missingpics">${I.camera} Bottles without a photo (${S.doc.wines.filter(w => !w.label && !w.img).length})</button>
    ${user?.owner || DEMO ? `<button class="btn ghost full left" data-act="import">${I.upload} Import from the old app</button>` : ''}
    <button class="btn ghost full left" data-act="export">${I.download} Download a backup</button>
    <label class="btn ghost full left">${I.upload} Restore from a backup<input type="file" accept=".json,application/json" id="restore" hidden></label>
    <div class="card full tip"><b>Use it like an app</b><small>iPhone: open in Safari, tap Share, then <i>Add to Home Screen</i>. Android: Chrome menu, then <i>Install app</i>.</small></div>
    ${DEMO ? '' : `<button class="btn ghost full left" data-act="pinchange">Change PIN</button><button class="btn ghost full left danger" data-act="logout">${I.out} Lock this device</button>`}</div>`, 'form-sheet')
  wireKey(el)
  if (PROFILES && user?.owner && !DEMO) drawPeople(el)
  if (faceOk && !DEMO) settingsRefreshFace()
  el.querySelector('#profile').addEventListener('change', e => { S.doc.profile = e.target.value.trim(); commit(); toast('Saved ✓') })
  el.querySelector('#heroPick').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return
    try {
      const blob = await shrinkImage(f, 1100)
      const url = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob) })
      localStorage.setItem(HERO_KEY, url); toast('Welcome picture saved ✓')
    } catch { toast('That picture is too big for this phone. Try a smaller one.', true) }
  })
  el.querySelector('#restore').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return
    try {
      const d = JSON.parse(await f.text())
      if (!Array.isArray(d.wines)) throw new Error('Not a Decant backup')
      if (!(await ask('Replace your cellar?', `This backup has ${d.wines.length} wines.`, 'Replace'))) return
      S.doc = { ...S.doc, ...d, u: Date.now() }; S.doc.wines.forEach(w => { w.u = Date.now() }); commit(); closeAll(); render(); toast('Backup restored ✓')
    } catch (err) { toast(err.message, true) }
  })
}

function exportBackup() {
  const blob = new Blob([JSON.stringify(S.doc, null, 1)], { type: 'application/json' })
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `my-cellar-backup-${today()}.json` })
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}

// ----- import -----
function importSheet() {
  const el = openSheet(`<div class="form"><div class="t-top"><button class="icon-btn" data-close aria-label="Close">${I.close}</button><div class="serif t-title">Import your old cellar</div></div>
    <p class="full p">Pick the <b>wine-cellar-handover.zip</b> file (or the files inside it: <i>cellar3.json</i>, <i>ratings3.json</i>, <i>index.html</i> and the label photos). ${window.MC_NOLOGIN ? 'Everything is saved on this device.' : 'Everything goes to your private account.'}</p>
    <label class="drop full" id="drop">${I.upload}<b>Choose the zip or files</b><small>or drop them here</small><input type="file" id="impFiles" multiple accept=".zip,.json,.html,image/*" hidden></label>
    <div class="full imp-msg" id="impMsg"></div></div>`, 'form-sheet')
  const run = async files => {
    const msg = el.querySelector('#impMsg')
    if (S.doc.wines.length && !(await ask('Replace your cellar?', `This replaces the ${S.doc.wines.length} wines you have now.`, 'Replace'))) return
    try {
      const { doc, summary } = await importHandover([...files], t => { msg.textContent = t })
      S.doc = doc; commit()
      msg.innerHTML = `<div class="ok">${I.check}<div><b>Imported</b><small>${summary.wines} wines · ${summary.inStock} in stock · ${summary.drunk} bottles consumed · ${summary.scores} scores · ${summary.photos} label photos · ${summary.know} wine notes</small></div></div>
        <button class="btn wide" data-act="seecellar" style="margin-top:14px">Open my cellar</button>`
      ui.tab = 'home'; render()
    } catch (e) { msg.innerHTML = `<span class="bad">${esc(e.message || e)}</span>` }
  }
  el.querySelector('#impFiles').addEventListener('change', e => e.target.files.length && run(e.target.files))
  const drop = el.querySelector('#drop')
  drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over') })
  drop.addEventListener('dragleave', () => drop.classList.remove('over'))
  drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); run(e.dataTransfer.files) })
}

function todoSheet() {
  const list = S.doc.wines.filter(w => w.consumed > 0 && !(w.rating > 0))
  openSheet(`<div class="form"><div class="t-top"><button class="icon-btn" data-close aria-label="Close">${I.close}</button><div class="serif t-title">To score</div></div>
    <div class="card rows full">${list.map(w => `<button class="lrow" data-open="${esc(w.id)}"><span class="lmain"><b>${esc(w.name)}${w.vintage ? ' ' + w.vintage : ''}</b><small>${esc(w.producer || '')}</small></span><span class="lscore none">–</span></button>`).join('')}</div></div>`, 'form-sheet')
}

// ---------- events ----------
document.addEventListener('click', e => {
  const t = e.target
  const pk = t.closest('[data-pin]'); if (pk) return pinKey(pk.dataset.pin)
  if (t.closest('[data-close]')) return closeSheet()
  const go = t.closest('[data-go]'); if (go) {
    const k = go.dataset.go; closeAll()
    if (k === 'add') return setTimeout(() => wineForm(), 360)
    if (k === 'account') return setTimeout(settingsSheet, 360)
    return goTab(k)
  }
  const tab = t.closest('.tabs [data-tab]'); if (tab) { closeAll(); return goTab(tab.dataset.tab) }
  const taste = t.closest('[data-taste]'); if (taste) return tastingSession(taste.dataset.taste)
  const edit = t.closest('[data-edit]'); if (edit) return wineForm(edit.dataset.edit)
  const shr = t.closest('[data-share]'); if (shr) return shareSheet(shr.dataset.share)
  const notes = t.closest('[data-notes]'); if (notes) return notesForm(notes.dataset.notes)
  const gt = t.closest('[data-goto]'); if (gt) { closeAll(); return goTab(gt.dataset.goto) }
  const rg = t.closest('[data-reg]'); if (rg) return pickRegion(rg.dataset.reg)
  const il = t.closest('[data-imglink]'); if (il) return photoLinkSheet(il.dataset.imglink)
  const rn = t.closest('[data-renotes]'); if (rn) { const w = W(rn.dataset.renotes); if (w) { delete w.noteErr; autoNotes(w); refreshDetail() } return }
  const pf = t.closest('[data-picfind]'); if (pf) return findPhotoNow(pf.dataset.picfind)
  const px = t.closest('[data-picfix]'); if (px) return picFixSheet(px.dataset.picfix)
  const ab = t.closest('[data-addbottle]'); if (ab) {
    const w = W(ab.dataset.addbottle); w.qty = (w.qty || 0) + 1; w.u = Date.now(); commit(); refreshDetail(); render(); [...(stack[stack.length - 1]?.el.querySelectorAll('.facts div') || [])].find(d => d.firstElementChild?.textContent === 'In stock')?.querySelector('b')?.classList.add('bump'); return toast(`${w.qty} in your cellar ✓`)
  }
  const vc = t.closest('[data-vc]'); if (vc) {
    ui.vsel = ui.vsel === vc.dataset.vc ? '' : vc.dataset.vc
    document.querySelectorAll('.vc.on').forEach(x => x.classList.remove('on')); if (ui.vsel) vc.classList.add('on')
    const note = $('.vnote'); if (note) { const tmp = document.createElement('div'); tmp.innerHTML = vintageChart(S.doc, ui); note.innerHTML = tmp.querySelector('.vnote')?.innerHTML || '' }
    return
  }
  const open = t.closest('[data-open]'); if (open && !t.closest('.photo-btn')) return openDetail(open.dataset.open, open)
  const st = t.closest('#stSeg button'); if (st) { ui.status = st.dataset.k; ui.type = ''; return render() }
  const dx = t.closest('[data-dnx]'); if (dx) { ui.dnOpen = dx.dataset.dnx; document.querySelectorAll('.dn-item').forEach(el => el.classList.toggle('open', el.dataset.dni === ui.dnOpen)); return }
  const ts = t.closest('#tasteSeg button'); if (ts) { ui.taste = ts.dataset.k; return render() }
  const tc = t.closest('#typeChips button'); if (tc) { ui.type = tc.dataset.t; return render() }
  const act = t.closest('[data-act]')?.dataset.act
  if (act) e.preventDefault()
  if (act === 'add') return wineForm()
  if (act === 'profile') return profileSheet()
  if (act === 'peakall') { ui.peakAll = !ui.peakAll; const y = window.scrollY; render(); window.scrollTo(0, y); return }
  if (act === 'missingpics') { closeSheet(); return setTimeout(missingPicsSheet, 360) }
  if (act === 'filters') return filtersSheet()
  if (act === 'settings') return settingsSheet()
  if (act === 'menu') return menuSheet()
  if (act === 'tonight') { const id = t.closest('[data-act]').dataset.id, go = () => { start(); setTimeout(() => openDetail(id), 60) }; clearInterval(tonightTimer); const w = $('.welcome'); if (!w || reduced()) return go(); w.classList.add('leaving'); return setTimeout(go, 380) }
  if (act === 'enter') { const w = $('.welcome'); if (!w || reduced()) return start(); w.classList.add('leaving'); return setTimeout(start, 380) }
  if (act === 'seecellar') { closeAll(); ui.tab = 'home'; render(); window.scrollTo(0, 0); return }
  if (act === 'heroclear') { try { localStorage.removeItem(HERO_KEY) } catch { } closeAll(); return toast('Back to the vineyard ✓') }
  if (act === 'import') return importSheet()
  if (act === 'export') return exportBackup()
  if (act === 'todo') return todoSheet()
  if (act === 'clear') { FKEYS.forEach(([k]) => { ui[k] = '' }); ui.type = ''; ui.q = ''; ui.group = ''; closeAll(); return render() }
  if (act === 'logout') { closeAll(); if (!DEMO) { fetch('/api/auth', { method: 'DELETE', credentials: 'same-origin' }).catch(() => {}); clearLocal(); try { localStorage.removeItem(AI_KEY); localStorage.removeItem(AI_SHARED) } catch { } } user = null; return pinView('enter') }
  if (act === 'pinchange') return pinChangeSheet()
  const te = t.closest('[data-tedit]'), td = t.closest('[data-tdel]'), wid = t.closest('.detail-sheet')?.dataset.id
  if (te && wid) return editTasting(wid, te.dataset.tedit)
  if (td && wid) { ask('Remove this tasting?', 'If the bottle came from your cellar, it goes back in.', 'Remove').then(ok => { if (ok) removeTasting(wid, td.dataset.tdel); else td.closest('.tsw')?.classList.remove('open') }); return }
  if (act === 'face') return faceSignIn()
  if (act === 'usepin') { showPad = true; return pinView('enter') }
  if (act === 'faceon') return faceSetup().then(ok => { if (ok) settingsRefreshFace() })
  if (act === 'faceoff') return ask(`Turn off ${FACE}?`, 'You will sign in with your PIN instead, on all your devices.', 'Turn off').then(async ok => { if (!ok) return; await fetch('/api/passkey', { method: 'DELETE', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: '{}' }).catch(() => {}); localStorage.removeItem(FACE_HERE); faceOn = false; settingsRefreshFace(); toast(`${FACE} is off`) })
  if (act === 'notme' || act === 'havepin') { joinTok = ''; askName = true; history.replaceState(null, '', location.pathname); return pinView('enter') }
  if (act === 'invite') return inviteSheet()
})
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && stack.length) closeSheet()
  if (e.key === 'Enter' && e.target.matches?.('.wcard')) openDetail(e.target.dataset.open)
  if (e.key === 'Enter' && e.target.matches?.('.rg')) pickRegion(e.target.dataset.reg)
})
document.addEventListener('input', e => { if (e.target.id === 'fQ') { ui.q = e.target.value; render() } })
document.addEventListener('change', async e => {
  const id = e.target.dataset?.photo; if (!id) return
  const f = e.target.files[0]; if (!f) return
  const w = W(id)
  try {
    toast('Uploading photo…')
    await uploadLabel(id, await shrinkImage(f))
    w.label = 1; w.bu = Date.now(); delete w.picOff; delete w.img; delete w.pic; w.u = Date.now(); commit(); refreshDetail(); render(); toast('Photo saved ✓')
  } catch (err) { toast('Photo not saved: ' + err.message, true) }
})

// ---------- start ----------
async function start() {
  setOwner(user.id)
  if (!loadLocal(user.id) && !(!DEMO && adoptLocal(user.id))) {
    clearLocal(); setOwner(user.id)
    if (DEMO && window.MC_SEED?.doc) S.doc = JSON.parse(JSON.stringify(window.MC_SEED.doc))
  }
  if (!S.doc.me?.name) S.doc.me = { ...(S.doc.me || {}), name: user.name || '' }
  render()
  window.scrollTo(0, 0)
  await syncKey()
  await pull()
  render()
  refreshStale()
  setTimeout(offerFace, 1800)
  if (!DEMO && user) migrateLabels().then(n => { if (n) render() }).then(rememberAll)
}

scrollChrome()
;(async function boot() {
  if (DEMO) { user = { id: 'demo', owner: true }; ui.owner = true; loadLocal('demo'); return welcomeView() }
  const who = knownWho()
  loadLocal(who?.uid || 'nick') || (!who && adoptLocal('nick'))
  joinTok = new URLSearchParams(location.search).get('join') || ''
  try {
    const r = await fetch('/api/auth', { credentials: 'same-origin', cache: 'no-store' })
    const d = await r.json()
    manyProfiles = !!d.many; faceOn = !!d.face
    await faceReady
    if (joinTok) {
      const iv = await (await fetch('/api/invite?t=' + encodeURIComponent(joinTok), { cache: 'no-store' })).json().catch(() => ({}))
      joinBy = iv.by || ''
      if (iv.ok) return joinView()
      joinTok = ''; history.replaceState(null, '', location.pathname)
      if (!d.authed) return joinView(true)
    }
    if (d.authed) { signedIn(d); return welcomeView() }
    askName = manyProfiles && !who
    pinView(d.setup ? 'setup' : 'enter')
  } catch { pinView('enter'); document.getElementById('pinMsg').textContent = 'No connection. Check your internet.' }
})()

// Keep phones on the newest version: when the app opens or comes back to the front, check for a newer
// build and reload once if there is one (home-screen apps otherwise keep showing an old copy).
const myV = document.querySelector('meta[name="mc-v"]')?.content
async function checkVersion() {
  if (!myV || location.hostname === 'localhost') return
  try {
    const html = await (await fetch('/?v=' + Date.now(), { cache: 'no-store' })).text()
    const v = html.match(/name="mc-v" content="([^"]+)"/)?.[1]
    if (v && v !== myV && sessionStorage.getItem('mc-reloaded') !== v) { sessionStorage.setItem('mc-reloaded', v); location.reload() }
  } catch { /* offline */ }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { checkVersion(); if (user && !aiKey()) syncKey(); if (user && !stack.length && Date.now() - lastPull > 20e3) { lastPull = Date.now(); pull().then(() => { if (user && !stack.length) { render(); refreshStale() } }) } } })
window.addEventListener('pageshow', e => { if (e.persisted) checkVersion() })
checkVersion()
// No offline copy: it kept old versions on phones. Remove any left from earlier versions.
if ('serviceWorker' in navigator) navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.unregister())).catch(() => {})
