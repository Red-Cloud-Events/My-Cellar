// Label photos, private to each signed-in user.
// GET /api/labels/:wineId  -> image   PUT -> store image   DELETE -> remove
import { getStore } from '@netlify/blobs'
import { getUser } from '@netlify/identity'
import type { Config, Context } from '@netlify/functions'

const MAX = 3 * 1024 * 1024

export default async (req: Request, context: Context) => {
  const user = await getUser()
  if (!user) return new Response('Please sign in', { status: 401 })
  const id = String(context.params.id || '')
  if (!/^[\w.-]{1,80}$/.test(id)) return new Response('Bad id', { status: 400 })
  const store = getStore({ name: 'labels', consistency: 'strong' })
  const key = `users/${user.id}/${id}`

  if (req.method === 'GET') {
    const entry = await store.getWithMetadata(key, { type: 'arrayBuffer' })
    if (!entry) return new Response('Not found', { status: 404 })
    return new Response(entry.data, {
      headers: { 'content-type': String(entry.metadata?.type || 'image/jpeg'), 'cache-control': 'private, max-age=86400' },
    })
  }
  if (req.method === 'PUT') {
    const type = req.headers.get('content-type') || ''
    if (!/^image\/(jpeg|png|webp)$/.test(type)) return new Response('Images only', { status: 415 })
    const buf = await req.arrayBuffer()
    if (!buf.byteLength || buf.byteLength > MAX) return new Response('Image too large', { status: 413 })
    await store.set(key, buf, { metadata: { type } })
    return new Response(null, { status: 204 })
  }
  if (req.method === 'DELETE') {
    await store.delete(key)
    return new Response(null, { status: 204 })
  }
  return new Response('Method not allowed', { status: 405 })
}

export const config: Config = { path: '/api/labels/:id' }
