// The Claude key. The owner's key is shared with all his devices, and with anyone he chooses to share it with.
// Everyone else can save their own key, shared across their own devices.
// GET /api/key -> { key, shared }   PUT /api/key { key } -> { ok }
import { getStore } from '@netlify/blobs'
import type { Config } from '@netlify/functions'
import { authed, json } from '../lib/pin.mts'

export default async (req: Request) => {
  const me = await authed(req)
  if (!me) return json({ error: 'Locked' }, 401)
  const st = getStore({ name: 'cellar', consistency: 'strong' })
  const mine = me.owner ? 'ai-key' : `ai-key/${me.uid}`
  if (req.method === 'GET') {
    const own = (await st.get(mine)) || ''
    if (own || me.owner || !me.ai) return json({ key: own, shared: false })
    return json({ key: (await st.get('ai-key')) || '', shared: true })
  }
  if (req.method === 'PUT') {
    const { key } = await req.json().catch(() => ({}))
    if (typeof key !== 'string' || key.length > 300) return json({ error: 'Bad key' }, 400)
    // Never copy the owner's shared key into someone's own slot (so switching sharing off really stops it).
    if (!me.owner && key && key === await st.get('ai-key')) return json({ ok: true })
    if (key) await st.set(mine, key); else await st.delete(mine)
    return json({ ok: true })
  }
  return json({ error: 'Method not allowed' }, 405)
}
export const config: Config = { path: '/api/key' }
