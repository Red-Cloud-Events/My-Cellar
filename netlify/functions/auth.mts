// GET    /api/auth        -> { setup, authed }  (setup = no PIN chosen yet)
// POST   /api/auth        { pin }                -> sign in (or choose the PIN the first time)
// POST   /api/auth        { pin, newPin }        -> change the PIN (signs other devices out)
// DELETE /api/auth        -> lock this device
// Five wrong PINs from one address locks it out for 15 minutes.
import type { Config, Context } from '@netlify/functions'
import { authStore, getPin, setPin, pinOk, makeCookie, clearCookie, authed, json } from '../lib/pin.mts'

const valid = (p: unknown) => typeof p === 'string' && /^\d{4}$/.test(p)
type Fails = Record<string, { n: number, until: number }>

export default async (req: Request, context: Context) => {
  if (req.method === 'GET') return json({ setup: !(await getPin()), authed: await authed(req) })
  if (req.method === 'DELETE') return json({ ok: true }, 200, { 'set-cookie': clearCookie })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  const { pin, newPin } = await req.json().catch(() => ({}))
  if (!valid(pin)) return json({ error: 'Enter 4 digits' }, 400)
  const st = authStore(), ip = context.ip || 'x'
  const fails = ((await st.get('fails', { type: 'json' })) || {}) as Fails
  const f = fails[ip]
  if (f && f.until > Date.now()) return json({ error: 'Too many tries. Wait 15 minutes.', wait: f.until - Date.now() }, 429)

  let p = await getPin()
  if (!p) { p = await setPin(pin, 1); return json({ ok: true, created: true }, 200, { 'set-cookie': await makeCookie(p.ver) }) }

  if (!(await pinOk(pin, p))) {
    const n = (f?.n || 0) + 1
    fails[ip] = { n: n >= 5 ? 0 : n, until: n >= 5 ? Date.now() + 15 * 6e4 : 0 }
    await st.setJSON('fails', fails)
    return json({ error: n >= 5 ? 'Too many tries. Wait 15 minutes.' : 'Wrong PIN', left: 5 - n }, n >= 5 ? 429 : 401)
  }
  if (f) { delete fails[ip]; await st.setJSON('fails', fails) }
  if (newPin !== undefined) {
    if (!valid(newPin)) return json({ error: 'The new PIN must be 4 digits' }, 400)
    p = await setPin(newPin, p.ver + 1)
  }
  return json({ ok: true }, 200, { 'set-cookie': await makeCookie(p.ver) })
}

export const config: Config = { path: '/api/auth' }
