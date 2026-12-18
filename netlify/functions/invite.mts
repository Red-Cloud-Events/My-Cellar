// Invites and the people Nick has invited.
// GET    /api/invite?t=TOKEN        -> { ok, by }   (public: shown on the invite screen)
// GET    /api/invite                -> { people: [{ uid, name, ai, created }] }   (owner)
// POST   /api/invite                -> { token, exp }                              (owner: a new link, good for 14 days)
// PATCH  /api/invite { uid, ai }    -> share (or stop sharing) the owner's AI key with someone
// DELETE /api/invite { uid }        -> remove someone, with their cellar and photos
import type { Config } from '@netlify/functions'
import { getStore } from '@netlify/blobs'
import { authStore, getUsers, saveUsers, authed, json, newId } from '../lib/pin.mts'
import type { Invite } from './auth.mts'

const DAYS = 14

export default async (req: Request) => {
  const st = authStore(), url = new URL(req.url)
  const t = url.searchParams.get('t')
  if (req.method === 'GET' && t !== null) {
    const inv = await st.get(`invites/${t.replace(/[^\w]/g, '')}`, { type: 'json' }) as Invite | null
    if (!inv || inv.used || inv.exp < Date.now()) return json({ ok: false })
    const users = await getUsers()
    return json({ ok: true, by: users[inv.by]?.name || 'A friend' })
  }

  const me = await authed(req)
  if (!me) return json({ error: 'Locked' }, 401)
  if (!me.owner) return json({ error: 'Only the owner can invite people' }, 403)
  const users = await getUsers()

  if (req.method === 'GET') {
    const people = Object.entries(users).filter(([, u]) => !u.owner).map(([uid, u]) => ({ uid, name: u.name, ai: !!u.ai, created: u.created || 0 }))
    return json({ people: people.sort((a, b) => b.created - a.created) })
  }
  if (req.method === 'POST') {
    const token = newId(16), exp = Date.now() + DAYS * 864e5
    await st.setJSON(`invites/${token}`, { by: me.uid, created: Date.now(), exp } satisfies Invite)
    return json({ token, exp })
  }
  const { uid, ai } = await req.json().catch(() => ({})) as { uid?: string, ai?: boolean }
  if (!uid || !users[uid] || users[uid].owner) return json({ error: 'No such person' }, 404)
  if (req.method === 'PATCH') {
    users[uid] = { ...users[uid], ai: !!ai }
    await saveUsers(users)
    return json({ ok: true })
  }
  if (req.method === 'DELETE') {
    delete users[uid]
    await saveUsers(users)
    await getStore({ name: 'cellar', consistency: 'strong' }).delete(`users/${uid}`)
    await getStore({ name: 'cellar', consistency: 'strong' }).delete(`ai-key/${uid}`)
    const labels = getStore({ name: 'labels', consistency: 'strong' })
    const { blobs } = await labels.list({ prefix: `users/${uid}/` })
    await Promise.all(blobs.map(b => labels.delete(b.key)))
    return json({ ok: true })
  }
  return json({ error: 'Method not allowed' }, 405)
}

export const config: Config = { path: '/api/invite' }
