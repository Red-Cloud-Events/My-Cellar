// The Claude key, saved once and shared with every device that knows the PIN.
// GET /api/key -> { key }   PUT /api/key { key } -> { ok }
import { getStore } from '@netlify/blobs'
import type { Config } from '@netlify/functions'
import { authed, json } from '../lib/pin.mts'

export default async (req: Request) => {
  if (!(await authed(req))) return json({ error: 'Locked' }, 401)
  const st = getStore({ name: 'cellar', consistency: 'strong' })
  if (req.method === 'GET') return json({ key: (await st.get('ai-key')) || '' })
  if (req.method === 'PUT') {
    const { key } = await req.json().catch(() => ({}))
    if (typeof key !== 'string' || key.length > 300) return json({ error: 'Bad key' }, 400)
    if (key) await st.set('ai-key', key); else await st.delete('ai-key')
    return json({ ok: true })
  }
  return json({ error: 'Method not allowed' }, 405)
}
export const config: Config = { path: '/api/key' }
