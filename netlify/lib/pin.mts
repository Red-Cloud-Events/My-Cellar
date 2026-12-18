// Profiles: each person has a name and a 4-digit PIN, and their own cellar.
// The first profile (Nick) is the owner: he can invite people and share his AI key with them.
// A signed cookie keeps each device in for a year. Changing a PIN signs that person's other devices out.
import { getStore } from '@netlify/blobs'

const enc = new TextEncoder()
const b64 = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
export const authStore = () => getStore({ name: 'auth', consistency: 'strong' })
export const YEAR = 365 * 864e5
// A passkey (Face ID / Touch ID) saved for a profile. The key itself never leaves the device; we keep its public half.
export type Cred = { id: string, pk: string, counter: number, transports?: string[], created: number, label?: string }
export type User = { uid: string, name: string, salt: string, hash: string, ver: number, owner?: boolean, ai?: boolean, created?: number, creds?: Cred[] }
type Users = Record<string, Omit<User, 'uid'>>

async function secret(): Promise<string> {
  const st = authStore()
  let s = await st.get('secret')
  if (!s) { s = b64(crypto.getRandomValues(new Uint8Array(32)).buffer); await st.set('secret', s) }
  return s
}
async function sign(msg: string) {
  const k = await crypto.subtle.importKey('raw', enc.encode(await secret()), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return b64(await crypto.subtle.sign('HMAC', k, enc.encode(msg)))
}
async function hashPin(pin: string, salt: string) {
  const k = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits'])
  return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: enc.encode(salt), iterations: 150000, hash: 'SHA-256' }, k, 256))
}
export const newId = (n = 10) => [...crypto.getRandomValues(new Uint8Array(n))].map(x => 'abcdefghijkmnpqrstuvwxyz23456789'[x % 32]).join('')

// All profiles. The one-PIN version stored a single 'pin'; that becomes Nick's owner profile.
export async function getUsers(): Promise<Users> {
  const st = authStore()
  const u = await st.get('users', { type: 'json' }) as Users | null
  if (u) return u
  const old = await st.get('pin', { type: 'json' }) as { salt: string, hash: string, ver: number } | null
  if (!old) return {}
  const users: Users = { nick: { name: 'Nick', ...old, owner: true, ai: true, created: Date.now() } }
  await st.setJSON('users', users)
  return users
}
export const saveUsers = (u: Users) => authStore().setJSON('users', u)
export const asUser = (uid: string, u: Users): User | null => u[uid] ? { uid, ...u[uid] } : null
export const findByName = (name: string, u: Users) => Object.keys(u).find(k => u[k].name.trim().toLowerCase() === name.trim().toLowerCase()) || ''

export async function pinRecord(pin: string) {
  const salt = b64(crypto.getRandomValues(new Uint8Array(16)).buffer)
  return { salt, hash: await hashPin(pin, salt) }
}
export async function pinOk(pin: string, p: { salt: string, hash: string }) {
  const h = await hashPin(pin, p.salt)
  if (h.length !== p.hash.length) return false
  let d = 0; for (let i = 0; i < h.length; i++) d |= h.charCodeAt(i) ^ p.hash.charCodeAt(i)
  return d === 0
}
export async function makeCookie(uid: string, ver: number) {
  const body = `${Date.now() + YEAR}.${uid}.${ver}`
  return `dc_s=${body}.${await sign(body)}; Path=/; Max-Age=${YEAR / 1000}; HttpOnly; Secure; SameSite=Strict`
}
export const clearCookie = 'dc_s=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict'

// Who is asking, or null. Cookies from the one-PIN version (exp.ver.sig) belong to Nick.
export async function authed(req: Request): Promise<User | null> {
  const m = (req.headers.get('cookie') || '').match(/(?:^|;\s*)dc_s=([\w.-]+)/)
  if (!m) return null
  const parts = m[1].split('.')
  let exp: string, uid: string, ver: string, sig: string, body: string
  if (parts.length === 3) { [exp, ver, sig] = parts; uid = 'nick'; body = `${exp}.${ver}` }
  else if (parts.length === 4) { [exp, uid, ver, sig] = parts; body = `${exp}.${uid}.${ver}` }
  else return null
  if (!/^\d+$/.test(exp) || +exp < Date.now()) return null
  if ((await sign(body)) !== sig) return null
  const u = asUser(uid, await getUsers())
  return u && u.ver === +ver ? u : null
}
export const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers } })
