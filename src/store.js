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

// Photo memory: the newer copy of a wine wins, but it never loses a photo or notes that only
// the other copy has (unless the photo was removed on purpose after that copy was made).
function keepExtras(win, other) {
  const w = { ...win }
  const hasPic = x => x.label || x.img
  if (!hasPic(w) && hasPic(other) && !((+w.picOff || 0) > (+other.u || 0))) { w.label = other.label; w.img = other.img; if (other.pic) w.pic = other.pic }
  else if (w.label && !w.img && other.img && !w.picOff) w.img = other.img
  if (!w.know?.n && other.know?.n) w.know = { ...(other.know || {}), ...(w.know || {}), n: other.know.n }
  else if (!w.know && other.know) w.know = other.know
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
  if (!res?.ok) return false
  labelCache.set(id, Date.now()); return true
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
