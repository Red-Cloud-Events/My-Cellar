// One-person app: a PIN opens the cellar. A signed cookie keeps each device in for a year.
// Changing the PIN signs every other device out.
import { getStore } from '@netlify/blobs'

const enc = new TextEncoder()
const b64 = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
export const authStore = () => getStore({ name: 'auth', consistency: 'strong' })
export const YEAR = 365 * 864e5
type Pin = { salt: string, hash: string, ver: number }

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
export async function hashPin(pin: string, salt: string) {
  const k = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits'])
  return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: enc.encode(salt), iterations: 150000, hash: 'SHA-256' }, k, 256))
}
export const getPin = () => authStore().get('pin', { type: 'json' }) as Promise<Pin | null>
export async function setPin(pin: string, ver: number) {
  const salt = b64(crypto.getRandomValues(new Uint8Array(16)).buffer)
  const p = { salt, hash: await hashPin(pin, salt), ver }
  await authStore().setJSON('pin', p)
  return p
}
export async function pinOk(pin: string, p: Pin) {
  const h = await hashPin(pin, p.salt)
  if (h.length !== p.hash.length) return false
  let d = 0; for (let i = 0; i < h.length; i++) d |= h.charCodeAt(i) ^ p.hash.charCodeAt(i)
  return d === 0
}
export async function makeCookie(ver: number) {
  const body = `${Date.now() + YEAR}.${ver}`
  return `dc_s=${body}.${await sign(body)}; Path=/; Max-Age=${YEAR / 1000}; HttpOnly; Secure; SameSite=Strict`
}
export const clearCookie = 'dc_s=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict'
export async function authed(req: Request) {
  const m = (req.headers.get('cookie') || '').match(/(?:^|;\s*)dc_s=(\d+)\.(\d+)\.([\w-]+)/)
  if (!m || +m[1] < Date.now()) return false
  const p = await getPin(); if (!p || p.ver !== +m[2]) return false
  return (await sign(`${m[1]}.${m[2]}`)) === m[3]
}
export const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers } })
