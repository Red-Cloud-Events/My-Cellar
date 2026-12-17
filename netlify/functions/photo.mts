// Keeps our own copy of a bottle photo found online, so it never disappears if the shop changes its link.
// POST /api/photo { id, url } -> saves the image as the wine's photo (same place as uploaded photos)
import { getStore } from '@netlify/blobs'
import { authed } from '../lib/pin.mts'
import type { Config } from '@netlify/functions'

const MAX = 3 * 1024 * 1024

export default async (req: Request) => {
  if (!(await authed(req))) return new Response('Locked', { status: 401 })
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 })
  const { id, url } = await req.json().catch(() => ({})) as { id?: string, url?: string }
  if (!id || !/^[\w.-]{1,80}$/.test(id)) return new Response('Bad id', { status: 400 })
  let u: URL
  try { u = new URL(String(url)) } catch { return new Response('Bad link', { status: 400 }) }
  // Public web images only.
  if (u.protocol !== 'https:' || /^(localhost|[\d.]+|\[.*\])$/i.test(u.hostname) || !u.hostname.includes('.')) return new Response('Bad link', { status: 400 })
  const res = await fetch(u, { redirect: 'follow', headers: { accept: 'image/*', 'user-agent': 'Mozilla/5.0 (compatible; Decant)' } }).catch(() => null)
  if (!res || !res.ok) return new Response('Could not fetch the photo', { status: 502 })
  const type = (res.headers.get('content-type') || '').split(';')[0].trim()
  if (!/^image\/(jpeg|png|webp)$/.test(type)) return new Response('Not an image', { status: 415 })
  const buf = await res.arrayBuffer()
  if (!buf.byteLength || buf.byteLength > MAX) return new Response('Image too large', { status: 413 })
  await getStore({ name: 'labels', consistency: 'strong' }).set(`users/nick/${id}`, buf, { metadata: { type, from: u.href } })
  return new Response(null, { status: 204 })
}

export const config: Config = { path: '/api/photo' }
