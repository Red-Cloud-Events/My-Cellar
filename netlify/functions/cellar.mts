// Stores the cellar as one JSON document in Netlify Blobs, opened with the PIN.
// GET  /api/cellar  -> { doc, etag }
// PUT  /api/cellar  (If-Match: etag) -> { etag }  | 412 if someone else saved first
import { getStore } from '@netlify/blobs'
import { authed } from '../lib/pin.mts'
import type { Config, Context } from '@netlify/functions'

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers } })

export default async (req: Request, _context: Context) => {
  if (!(await authed(req))) return json({ error: 'Locked' }, 401)
  const store = getStore({ name: 'cellar', consistency: 'strong' })
  const key = 'users/nick'

  if (req.method === 'GET') {
    const entry = await store.getWithMetadata(key, { type: 'json' })
    if (!entry) return json({ doc: null, etag: null })
    return json({ doc: entry.data, etag: entry.etag })
  }

  if (req.method === 'PUT') {
    const doc = await req.json().catch(() => null)
    if (!doc || !Array.isArray(doc.wines)) return json({ error: 'Bad data' }, 400)
    const ifMatch = req.headers.get('if-match')
    const opts = ifMatch ? { onlyIfMatch: ifMatch } : { onlyIfNew: true }
    const res = await store.setJSON(key, doc, opts)
    if (!res.modified) return json({ error: 'Changed elsewhere' }, 412)
    return json({ etag: res.etag })
  }

  return json({ error: 'Method not allowed' }, 405)
}

export const config: Config = { path: '/api/cellar' }
