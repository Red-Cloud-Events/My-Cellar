// GET    /api/auth                       -> { setup, authed, uid, name, owner, many }
// POST   /api/auth { pin, uid|name }     -> sign in (or choose the owner's PIN the very first time)
// POST   /api/auth { pin, newPin }       -> change your PIN (signs your other devices out)
// POST   /api/auth { join, name, pin }   -> accept an invite: make a new profile with its own cellar
// DELETE /api/auth                       -> lock this device
// Five wrong PINs from one address locks it out for 15 minutes.
import type { Config, Context } from '@netlify/functions'
import { authStore, getUsers, saveUsers, asUser, findByName, pinRecord, pinOk, makeCookie, clearCookie, authed, json, newId } from '../lib/pin.mts'

const valid = (p: unknown) => typeof p === 'string' && /^\d{4}$/.test(p)
const cleanName = (n: unknown) => typeof n === 'string' ? n.replace(/\s+/g, ' ').trim().slice(0, 30) : ''
type Fails = Record<string, { n: number, until: number }>
export type Invite = { by: string, created: number, exp: number, used?: string }

export default async (req: Request, context: Context) => {
  if (req.method === 'GET') {
    const users = await getUsers(), me = await authed(req)
    return json({ setup: !Object.keys(users).length, authed: !!me, uid: me?.uid, name: me?.name, owner: !!me?.owner, many: Object.keys(users).length > 1, face: Object.values(users).some(u => u.creds?.length), myFace: me?.creds?.length || 0 })
  }
  if (req.method === 'DELETE') return json({ ok: true }, 200, { 'set-cookie': clearCookie })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  const body = await req.json().catch(() => ({})) as Record<string, unknown>
  const { pin, newPin, join } = body
  if (!valid(pin)) return json({ error: 'Enter 4 digits' }, 400)
  const st = authStore(), ip = context.ip || 'x'
  const fails = ((await st.get('fails', { type: 'json' })) || {}) as Fails
  const f = fails[ip]
  if (f && f.until > Date.now()) return json({ error: 'Too many tries. Wait 15 minutes.', wait: f.until - Date.now() }, 429)
  const users = await getUsers()

  // Accepting an invite.
  if (join !== undefined) {
    const key = `invites/${String(join).replace(/[^\w]/g, '')}`
    const inv = await st.get(key, { type: 'json' }) as Invite | null
    if (!inv || inv.used || inv.exp < Date.now()) return json({ error: 'This invite was already used or has ended. Ask for a new link.' }, 410)
    const name = cleanName(body.name)
    if (!name) return json({ error: 'Add your name' }, 400)
    if (findByName(name, users)) return json({ error: 'That name is taken. Try adding your last initial.' }, 409)
    const uid = newId()
    users[uid] = { name, ...(await pinRecord(pin as string)), ver: 1, ai: false, created: Date.now() }
    await saveUsers(users)
    await st.setJSON(key, { ...inv, used: uid })
    return json({ ok: true, uid, name }, 200, { 'set-cookie': await makeCookie(uid, 1) })
  }

  // The very first PIN makes the owner's profile.
  if (!Object.keys(users).length) {
    users.nick = { name: 'Nick', ...(await pinRecord(pin as string)), ver: 1, owner: true, ai: true, created: Date.now() }
    await saveUsers(users)
    return json({ ok: true, created: true, uid: 'nick', name: 'Nick' }, 200, { 'set-cookie': await makeCookie('nick', 1) })
  }

  // Changing your PIN while signed in, or signing in by name (or the profile this device knows).
  const me = await authed(req)
  const uid = newPin !== undefined && me ? me.uid
    : typeof body.uid === 'string' && users[body.uid] ? body.uid
    : cleanName(body.name) ? findByName(cleanName(body.name), users)
    : Object.keys(users).length === 1 ? Object.keys(users)[0] : ''
  const u = uid ? asUser(uid, users) : null
  if (!u || !(await pinOk(pin as string, u))) {
    const n = (f?.n || 0) + 1
    fails[ip] = { n: n >= 5 ? 0 : n, until: n >= 5 ? Date.now() + 15 * 6e4 : 0 }
    await st.setJSON('fails', fails)
    const error = n >= 5 ? 'Too many tries. Wait 15 minutes.' : u || !cleanName(body.name) ? 'Wrong PIN' : 'Name or PIN not right'
    return json({ error, left: 5 - n }, n >= 5 ? 429 : 401)
  }
  if (f) { delete fails[ip]; await st.setJSON('fails', fails) }
  let ver = u.ver
  if (newPin !== undefined) {
    if (!valid(newPin)) return json({ error: 'The new PIN must be 4 digits' }, 400)
    ver = u.ver + 1
    users[uid] = { ...users[uid], ...(await pinRecord(newPin as string)), ver }
    await saveUsers(users)
  }
  return json({ ok: true, uid, name: u.name, owner: !!u.owner }, 200, { 'set-cookie': await makeCookie(uid, ver) })
}

export const config: Config = { path: '/api/auth' }
