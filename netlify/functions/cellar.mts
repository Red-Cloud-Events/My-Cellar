// Stores the cellar as one JSON document in Netlify Blobs, opened with the PIN.
// GET  /api/cellar  -> { doc, etag }
// PUT  /api/cellar  (If-Match: etag) -> { etag }  | 412 if someone else saved first
import { getStore } from '@netlify/blobs'
import { authed } from '../lib/pin.mts'
import type { Config, Context } from '@netlify/functions'

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers } })

export default async (req: Request, _context: Context) => {
  const me = await authed(req)
  if (!me) return json({ error: 'Locked' }, 401)
  const store = getStore({ name: 'cellar', consistency: 'strong' })
  const key = `users/${me.uid}`

  if (req.method === 'GET') {
    const doc = await store.get(key, { type: 'json' }) as any
    if (!doc) return json({ doc: null, etag: null })
    return json({ doc, etag: String(doc._rev || 0) })
  }

  if (req.method === 'PUT') {
    const doc = await req.json().catch(() => null)
    if (!doc || !Array.isArray(doc.wines)) return json({ error: 'Bad data' }, 400)
    // Our own version number: the save must start from the latest copy.
    const cur = await store.get(key, { type: 'json' }) as any
    const rev = cur ? (+cur._rev || 0) : null
    // Netlify's CDN can rewrite If-Match, so the app sends its own header.
    const ifMatch = (req.headers.get('x-rev') || req.headers.get('if-match') || '').replace(/^W\//, '').replace(/"/g, '')
    if (rev !== null && ifMatch !== String(rev)) { console.log('412 got', JSON.stringify(ifMatch), 'have', rev); return json({ error: 'Changed elsewhere', rev }, 412) }
    doc._rev = (rev || 0) + 1
    await store.setJSON(key, doc)
    return json({ etag: String(doc._rev) })
  }

  return json({ error: 'Method not allowed' }, 405)
}

export const config: Config = { path: '/api/cellar' }
