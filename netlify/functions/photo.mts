// Keeps our own copy of a bottle photo found online, so it never disappears if the shop changes its link.
// POST /api/photo { id, url } -> saves the image as the wine's photo (same place as uploaded photos)
import { getStore } from '@netlify/blobs'
import { authed } from '../lib/pin.mts'
import type { Config } from '@netlify/functions'

const MAX = 3 * 1024 * 1024

export default async (req: Request) => {
  const me = await authed(req)
  if (!me) return new Response('Locked', { status: 401 })
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 })
  const { id, url } = await req.json().catch(() => ({})) as { id?: string, url?: string }
  if (!id || !/^[\w.-]{1,80}$/.test(id)) return new Response('Bad id', { status: 400 })
  let u: URL
  try { u = new URL(String(url)) } catch { return new Response('Bad link', { status: 400 }) }
  // Public web images only.
  if (u.protocol !== 'https:' || /^(localhost|[\d.]+|\[.*\])$/i.test(u.hostname) || !u.hostname.includes('.')) return new Response('Bad link', { status: 400 })
  // Look like a normal browser: many shop sites turn away anything else.
  const res = await fetch(u, { redirect: 'follow', headers: {
    accept: 'image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8',
    'accept-language': 'en-CA,en;q=0.9',
    referer: u.origin + '/',
    'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  } }).catch(e => { console.log('photo fetch failed', u.hostname, String(e)); return null })
  if (!res || !res.ok) { if (res) console.log('photo refused', u.hostname, res.status); return new Response('Could not fetch the photo', { status: 502 }) }
  const buf = await res.arrayBuffer()
  if (!buf.byteLength || buf.byteLength > MAX) return new Response('Image too large', { status: 413 })
  // Trust the file itself over the label the shop puts on it.
  const type = sniff(new Uint8Array(buf, 0, Math.min(16, buf.byteLength)))
  if (!type) { console.log('photo not an image', u.hostname, res.headers.get('content-type')); return new Response('Not an image', { status: 415 }) }
  await getStore({ name: 'labels', consistency: 'strong' }).set(`users/${me.uid}/${id}`, buf, { metadata: { type, from: u.href } })
  return new Response(null, { status: 204 })
}

function sniff(b: Uint8Array) {
  const at = (o: number, ...v: number[]) => v.every((x, i) => b[o + i] === x)
  const str = (o: number, t: string) => [...t].every((c, i) => b[o + i] === c.charCodeAt(0))
  if (at(0, 0xff, 0xd8, 0xff)) return 'image/jpeg'
  if (at(0, 0x89, 0x50, 0x4e, 0x47)) return 'image/png'
  if (str(0, 'RIFF') && str(8, 'WEBP')) return 'image/webp'
  if (str(0, 'GIF8')) return 'image/gif'
  if (str(4, 'ftypavif') || str(4, 'ftypavis')) return 'image/avif'
  return ''
}

export const config: Config = { path: '/api/photo' }
