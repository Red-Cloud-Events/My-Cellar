// Cellar data: kept in this browser for speed/offline, synced to the user's
// private cloud document (/api/cellar) with a simple "who saved last" check.

// Preview mode: fake sign-in, everything stays in this browser (no cloud).
export const DEMO = !!(window.MC_DEMO || new URLSearchParams(location.search).has('demo'))
const LS_DOC = 'mc-doc', LS_ETAG = 'mc-etag', LS_DIRTY = 'mc-dirty', LS_OWNER = 'mc-owner'
const empty = () => ({ v: 2, wines: [], deleted: [], currency: 'C$', profile: '', u: 0 })

export const S = { doc: empty(), etag: null, dirty: false, status: 'idle', error: '', owner: null }
const listeners = new Set()
export const onChange = fn => listeners.add(fn)
const emit = () => listeners.forEach(f => f())

function saveLocal() {
  try {
    localStorage.setItem(LS_DOC, JSON.stringify(S.doc))
    localStorage.setItem(LS_ETAG, S.etag || '')
    localStorage.setItem(LS_DIRTY, S.dirty ? '1' : '')
    localStorage.setItem(LS_OWNER, S.owner || '')
  } catch { /* storage full or blocked */ }
}

// A phone used before the PIN (sign-in off) keeps its cellar: take it over and merge it into the shared one.
export function adoptLocal(owner) {
  try {
    if (localStorage.getItem(LS_OWNER) !== 'demo') return false
    const d = JSON.parse(localStorage.getItem(LS_DOC) || 'null')
    if (!d || !Array.isArray(d.wines)) return false
    S.doc = { ...empty(), ...d }; S.etag = null; S.dirty = true; S.owner = owner; saveLocal()
    return true
  } catch { return false }
}
// Label photos kept on the phone before the PIN: send them up to the shared cellar once.
export async function migrateLabels() {
  if (DEMO) return 0
  let n = 0
  for (const k of Object.keys(localStorage).filter(k => k.startsWith('mc-label-'))) {
    try {
      const blob = await (await fetch(localStorage.getItem(k))).blob()
      const res = await fetch(labelUrl(k.slice(9)), { method: 'PUT', headers: { 'content-type': blob.type || 'image/jpeg' }, body: blob, credentials: 'same-origin' })
      if (res.ok) { localStorage.removeItem(k); labelCache.set(k.slice(9), Date.now()); n++ }
    } catch { }
  }
  return n
}
export function loadLocal(owner) {
  try {
    if (localStorage.getItem(LS_OWNER) !== owner) return false
    const d = JSON.parse(localStorage.getItem(LS_DOC) || 'null')
    if (!d || !Array.isArray(d.wines)) return false
    S.doc = { ...empty(), ...d }
    S.etag = localStorage.getItem(LS_ETAG) || null
    S.dirty = !!localStorage.getItem(LS_DIRTY)
    S.owner = owner
    return true
  } catch { return false }
}

export function clearLocal() {
  ;[LS_DOC, LS_ETAG, LS_DIRTY, LS_OWNER].forEach(k => localStorage.removeItem(k))
  S.doc = empty(); S.etag = null; S.dirty = false; S.owner = null
}

// Combining two copies of one wine (e.g. phone and iPad).
// - Your edits (score, tasting, notes, bottles): the copy you edited last wins.
// - Background work (AI notes, photos): the copy where it happened last wins, so it never overwrites a score.
// - Nothing only one copy has is lost: tastings from both are kept, a score is never dropped,
//   and a photo stays unless it was removed on purpose.
const BG = ['know', 'knowPrev', 'knowRedo', 'noteErr', 'img', 'label', 'pic', 'picTry', 'picOff', 'keepTry', 'cutTry', 'bu']
const tkey = t => [t.d, t.score, t.notes, t.hue, (t.aromas || []).join('/')].join('|')
// A tasting's id. Older tastings have none: theirs comes from their contents, so every device works out the same one.
export const tid = t => t.id || 't' + [...tkey(t)].reduce((h, c) => (h * 33 + c.charCodeAt(0)) >>> 0, 5381).toString(36)
function keepExtras(win, other) {
  const w = { ...win }
  const bgFrom = (+other.bu || 0) > (+win.bu || 0) ? other : win
  if (bgFrom === other) BG.forEach(k => { if (k in other) w[k] = other[k]; else delete w[k] })
  const lose = bgFrom === other ? win : other
  const hasPic = x => x.label || x.img
  if (!hasPic(w) && hasPic(lose) && !((+w.picOff || 0) > (+lose.bu || +lose.u || 0))) { w.label = lose.label; w.img = lose.img; if (lose.pic) w.pic = lose.pic }
  else if (w.label && !w.img && lose.img && !w.picOff) w.img = lose.img
  // notes being rewritten for new details: don't bring back the old ones from the other copy
  const redo = +w.knowRedo || 0, loseAt = Math.max(+lose.bu || 0, +lose.u || 0)
  if (redo <= loseAt) {
    if (!w.know?.n && lose.know?.n) w.know = { ...(lose.know || {}), ...(w.know || {}), n: lose.know.n }
    else if (!w.know && lose.know) w.know = lose.know
  }
  // tastings: keep every one from both copies, except ones removed on either device.
  const tDel = new Set([...(win.tDel || []), ...(other.tDel || [])])
  const gone = t => tDel.has(tid(t))
  if (tDel.size) {
    w.tDel = [...tDel].slice(-200)
    // removed on the other device after this copy was saved: give the bottle back here too
    ;(w.tastings || []).filter(t => gone(t) && !(win.tDel || []).includes(tid(t))).forEach(t => { w.consumed = Math.max(0, (+w.consumed || 0) - 1); if (t.where === 'fridge') w.qty = (+w.qty || 0) + 1 })
    w.tastings = (w.tastings || []).filter(t => !gone(t))
  }
  const tk = tid
  // the same tasting edited on both: the newest edit wins
  const om = new Map((other.tastings || []).map(t => [tid(t), t]))
  if (w.tastings) w.tastings = w.tastings.map(t => { const o = om.get(tid(t)); return o && (+o.e || 0) > (+t.e || 0) ? o : t })
  const seen = new Set((w.tastings || []).map(tk)), extra = (other.tastings || []).filter(t => !gone(t) && !seen.has(tk(t)))
  if (extra.length) {
    w.tastings = [...(w.tastings || []), ...extra].sort((a, b) => String(a.d).localeCompare(String(b.d)))
    w.consumed = Math.max((+w.consumed || 0) + extra.length, w.tastings.length)
    const last = w.tastings[w.tastings.length - 1]
    if (last.d > (w.lastDrunk || '')) w.lastDrunk = last.d
    if (last.score > 0 && !(win.u > other.u && win.rating > 0)) w.rating = last.score
  }
  if (!(+w.rating > 0) && +other.rating > 0) w.rating = other.rating
  return w
}
// Newest edit of each wine wins; deletions are kept from both sides.
export function merge(a, b) {
  const del = new Set([...(a.deleted || []), ...(b.deleted || [])])
  const m = new Map()
  ;(b.wines || []).forEach(w => m.set(w.id, w))
  ;(a.wines || []).forEach(w => { const r = m.get(w.id); if (!r || (+w.u || 0) >= (+r.u || 0)) m.set(w.id, r ? keepExtras(w, r) : w); else m.set(w.id, keepExtras(r, w)) })
  const newer = (+a.u || 0) >= (+b.u || 0) ? a : b
  return { ...b, ...a, profile: newer.profile, me: newer.me || a.me || b.me, vint: newer.vint || a.vint || b.vint, currency: newer.currency, u: Math.max(+a.u || 0, +b.u || 0), wines: [...m.values()].filter(w => !del.has(w.id)), deleted: [...del] }
}

async function api(method, body, etag) {
  if (DEMO) return { status: 200, data: method === 'GET' ? { doc: null, etag: null } : { etag: 'local' } }
  const headers = { 'content-type': 'application/json' }
  if (etag) headers['x-rev'] = etag
  const res = await fetch('/api/cellar', { method, headers, credentials: 'same-origin', body: body ? JSON.stringify(body) : undefined })
  const data = await res.json().catch(() => ({}))
  return { status: res.status, data }
}

function setStatus(status, error = '') { S.status = status; S.error = error; emit() }

// Pull the cloud copy and combine it with anything unsaved here.
export async function pull() {
  if (DEMO) { S.dirty = false; saveLocal(); return setStatus('demo') }
  setStatus('syncing')
  try {
    const { status, data } = await api('GET')
    if (status === 401) return setStatus('locked')
    if (status !== 200) throw new Error(data.error || 'Could not load (' + status + ')')
    if (data.doc) {
      S.doc = S.dirty ? merge(S.doc, data.doc) : { ...empty(), ...data.doc }
      S.etag = data.etag
    } else if (!S.dirty) {
      S.etag = null
    }
    saveLocal()
    if (S.dirty) return push()
    setStatus('synced')
  } catch (e) {
    setStatus(navigator.onLine ? 'error' : 'offline', String(e.message || e))
  }
}

let pushing = null, again = false
export async function push() {
  if (DEMO) { S.dirty = false; saveLocal(); return setStatus('demo') }
  if (pushing) { again = true; return pushing }
  pushing = (async () => {
    setStatus('saving')
    try {
      for (let tries = 0; tries < 4; tries++) {
        const { status, data } = await api('PUT', S.doc, S.etag)
        if (status === 200) { S.etag = data.etag; S.dirty = false; saveLocal(); setStatus('synced'); return }
        if (status === 401) return setStatus('locked')
        if (status === 412) {
          // Saved on another device first: merge theirs in, then try again.
          const r = await api('GET')
          if (r.status === 200 && r.data.doc) { S.doc = merge(S.doc, r.data.doc); S.etag = r.data.etag; saveLocal(); continue }
        }
        throw new Error(data.error || 'Save failed (' + status + ')')
      }
      throw new Error('Too many conflicting saves')
    } catch (e) {
      setStatus(navigator.onLine ? 'error' : 'offline', String(e.message || e))
    } finally {
      pushing = null
      if (again) { again = false; push() }
    }
  })()
  return pushing
}

let timer = null
// Call after any change to S.doc.
export function commit() {
  S.doc.u = Date.now()
  S.dirty = true
  saveLocal()
  emit()
  clearTimeout(timer)
  timer = setTimeout(push, 500)
}

export function setOwner(id) { S.owner = id }

window.addEventListener('online', () => { if (S.dirty) push() })

// ---- Label photos ----
const labelCache = new Map()
const demoLabel = id => { try { return localStorage.getItem('mc-label-' + id) || window.MC_SEED?.labels?.[id] || '' } catch { return window.MC_SEED?.labels?.[id] || '' } }
export const labelUrl = id => DEMO ? demoLabel(id) : `/api/labels/${encodeURIComponent(id)}`
const toDataUrl = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob) })
// Save our own copy of a photo found online (so a changed shop link can't lose it).
export async function keepPhoto(id, url) {
  if (DEMO || !url) return false
  const res = await fetch('/api/photo', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, url }), credentials: 'same-origin' }).catch(() => null)
  if (res?.ok) { labelCache.set(id, Date.now()); return true }
  if (res?.status === 401) return false
  // The shop turned our server away: try copying it from this device instead
  // (works when the shop lets other sites read its images).
  try {
    const img = await new Promise((ok, no) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = no; i.src = url })
    const k = Math.min(1, 1400 / Math.max(img.naturalWidth, img.naturalHeight))
    const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k)
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height)
    const blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.86))
    if (!blob) return false
    await uploadLabel(id, blob)
    return true
  } catch { return false }
}
export async function uploadLabel(id, blob) {
  if (DEMO) { localStorage.setItem('mc-label-' + id, await toDataUrl(blob)); labelCache.set(id, Date.now()); return }
  const res = await fetch(labelUrl(id), { method: 'PUT', headers: { 'content-type': blob.type || 'image/jpeg' }, body: blob, credentials: 'same-origin' })
  if (!res.ok) throw new Error((await res.text()) || 'Upload failed')
  labelCache.set(id, Date.now())
}
export async function deleteLabel(id) {
  if (DEMO) { localStorage.removeItem('mc-label-' + id); return }
  await fetch(labelUrl(id), { method: 'DELETE', credentials: 'same-origin' })
  labelCache.delete(id)
}
export const labelBust = id => labelCache.get(id) || ''

// Shrink a photo before upload so it loads fast on a phone.
export async function shrinkImage(file, max = 900) {
  const bmp = await createImageBitmap(file)
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k)
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height)
  return new Promise(r => c.toBlob(r, 'image/jpeg', 0.85))
}
