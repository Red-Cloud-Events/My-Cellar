// Face ID (passkeys) for signing in. The PIN stays as the backup.
// POST /api/passkey { step: 'reg-options' }                 -> options to save Face ID for you (signed in)
// POST /api/passkey { step: 'reg-verify', response, label }  -> saves it
// POST /api/passkey { step: 'auth-options' }                 -> { options, cid }  (anyone)
// POST /api/passkey { step: 'auth-verify', cid, response }   -> signs this device in
// GET  /api/passkey                                          -> { creds: [{ id, label, created }] } (signed in)
// DELETE /api/passkey { id? }                                -> removes one (or all) of yours
import type { Config, Context } from '@netlify/functions'
import { generateRegistrationOptions, verifyRegistrationResponse, generateAuthenticationOptions, verifyAuthenticationResponse } from '@simplewebauthn/server'
import { isoBase64URL } from '@simplewebauthn/server/helpers'
import { authStore, getUsers, saveUsers, authed, makeCookie, json, newId } from '../lib/pin.mts'

const enc = new TextEncoder(), dec = new TextDecoder()
const FIVE_MIN = 5 * 6e4

export default async (req: Request, context: Context) => {
  const url = new URL(req.url), rpID = url.hostname, origin = url.origin
  const st = authStore()

  if (req.method === 'GET' || req.method === 'DELETE') {
    const me = await authed(req)
    if (!me) return json({ error: 'Locked' }, 401)
    const users = await getUsers()
    if (req.method === 'DELETE') {
      const { id } = await req.json().catch(() => ({})) as { id?: string }
      users[me.uid].creds = id ? (users[me.uid].creds || []).filter(c => c.id !== id) : []
      await saveUsers(users)
    }
    return json({ creds: (users[me.uid].creds || []).map(c => ({ id: c.id, label: c.label || '', created: c.created })) })
  }
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  const body = await req.json().catch(() => ({})) as Record<string, any>

  // ---- saving Face ID for the person signed in
  if (body.step === 'reg-options' || body.step === 'reg-verify') {
    const me = await authed(req)
    if (!me) return json({ error: 'Locked' }, 401)
    const ck = `chal/reg/${me.uid}`
    if (body.step === 'reg-options') {
      const options = await generateRegistrationOptions({
        rpName: 'Decant', rpID, userName: me.name, userDisplayName: me.name, userID: enc.encode(me.uid),
        attestationType: 'none',
        authenticatorSelection: { residentKey: 'required', userVerification: 'required', authenticatorAttachment: 'platform' },
        excludeCredentials: (me.creds || []).map(c => ({ id: c.id, transports: c.transports as any })),
      })
      await st.setJSON(ck, { c: options.challenge, exp: Date.now() + FIVE_MIN })
      return json({ options })
    }
    const ch = await st.get(ck, { type: 'json' }) as { c: string, exp: number } | null
    await st.delete(ck)
    if (!ch || ch.exp < Date.now()) return json({ error: 'That took too long. Try again.' }, 400)
    let v
    try { v = await verifyRegistrationResponse({ response: body.response, expectedChallenge: ch.c, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true }) }
    catch (e) { console.log('passkey reg failed', String(e)); return json({ error: 'Face ID could not be saved.' }, 400) }
    if (!v.verified || !v.registrationInfo) return json({ error: 'Face ID could not be saved.' }, 400)
    const { credential } = v.registrationInfo
    const users = await getUsers(), u = users[me.uid]
    u.creds = [...(u.creds || []).filter(c => c.id !== credential.id), {
      id: credential.id, pk: isoBase64URL.fromBuffer(credential.publicKey), counter: credential.counter,
      transports: credential.transports, created: Date.now(), label: String(body.label || '').slice(0, 40),
    }].slice(-10)
    await saveUsers(users)
    return json({ ok: true })
  }

  // ---- signing in with Face ID
  if (body.step === 'auth-options') {
    const options = await generateAuthenticationOptions({ rpID, userVerification: 'required' })
    const cid = newId(16)
    await st.setJSON(`chal/auth/${cid}`, { c: options.challenge, exp: Date.now() + FIVE_MIN })
    return json({ options, cid })
  }
  if (body.step === 'auth-verify') {
    const ck = `chal/auth/${String(body.cid || '').replace(/[^\w]/g, '')}`
    const ch = await st.get(ck, { type: 'json' }) as { c: string, exp: number } | null
    await st.delete(ck)
    if (!ch || ch.exp < Date.now()) return json({ error: 'That took too long. Try again.' }, 400)
    const users = await getUsers(), resp = body.response
    // The passkey says whose it is; check that against the saved ones.
    let uid = ''
    try { uid = resp?.response?.userHandle ? dec.decode(isoBase64URL.toBuffer(resp.response.userHandle)) : '' } catch { }
    const owner = users[uid]?.creds?.some(c => c.id === resp?.id) ? uid : Object.keys(users).find(k => users[k].creds?.some(c => c.id === resp?.id)) || ''
    const cred = owner ? users[owner].creds!.find(c => c.id === resp.id)! : null
    if (!cred) return json({ error: 'This Face ID is not set up for Decant. Use your PIN, then turn on Face ID.' }, 404)
    let v
    try {
      v = await verifyAuthenticationResponse({ response: resp, expectedChallenge: ch.c, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true,
        credential: { id: cred.id, publicKey: isoBase64URL.toBuffer(cred.pk), counter: cred.counter, transports: cred.transports as any } })
    } catch (e) { console.log('passkey auth failed', String(e)); return json({ error: 'Face ID did not match.' }, 401) }
    if (!v.verified) return json({ error: 'Face ID did not match.' }, 401)
    cred.counter = v.authenticationInfo.newCounter
    await saveUsers(users)
    const u = users[owner]
    return json({ ok: true, uid: owner, name: u.name, owner: !!u.owner }, 200, { 'set-cookie': await makeCookie(owner, u.ver) })
  }
  return json({ error: 'Unknown step' }, 400)
}

export const config: Config = { path: '/api/passkey' }
