// Takes the white (or near-white) background off a bottle photo, so the bottle sits straight on the page.
// Only the background that touches the photo's edges is removed: white labels on the bottle stay.
// Returns a PNG/WebP with transparency, trimmed around the bottle, or null when the photo has no plain
// light background (a photo taken on a table, say) and should be left as it is.
export async function cutout(blob, max = 1000) {
  const bmp = await createImageBitmap(blob)
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const W = Math.max(1, Math.round(bmp.width * k)), H = Math.max(1, Math.round(bmp.height * k))
  const c = document.createElement('canvas'); c.width = W; c.height = H
  const g = c.getContext('2d', { willReadFrequently: true })
  g.drawImage(bmp, 0, 0, W, H)
  bmp.close?.()
  const img = g.getImageData(0, 0, W, H), p = img.data
  const light = i => {
    if (p[i + 3] < 16) return true // already transparent
    const r = p[i], gg = p[i + 1], b = p[i + 2], mx = Math.max(r, gg, b), mn = Math.min(r, gg, b)
    return mn > 226 && mx - mn < 22
  }
  // The edges must be mostly light, or there is no plain background to take off.
  let edge = 0, lit = 0
  const border = []
  for (let x = 0; x < W; x++) border.push(x, x + (H - 1) * W)
  for (let y = 1; y < H - 1; y++) border.push(y * W, y * W + W - 1)
  for (const n of border) { edge++; if (light(n * 4)) lit++ }
  if (lit / edge < 0.6) return null

  // Flood in from the edges through light pixels.
  const bg = new Uint8Array(W * H), st = new Int32Array(W * H)
  let sp = 0, count = 0
  for (const n of border) if (!bg[n] && light(n * 4)) { bg[n] = 1; st[sp++] = n; count++ }
  while (sp) {
    const n = st[--sp], x = n % W
    const nb = [x > 0 ? n - 1 : -1, x < W - 1 ? n + 1 : -1, n - W, n + W]
    for (const m of nb) if (m >= 0 && m < W * H && !bg[m] && light(m * 4)) { bg[m] = 1; st[sp++] = m; count++ }
  }
  if (count / (W * H) < 0.05) return null

  // Clear the background; soften the pixels on the bottle's outline so there is no white fringe.
  let x0 = W, y0 = H, x1 = -1, y1 = -1
  for (let n = 0; n < W * H; n++) {
    const i = n * 4
    if (bg[n]) { p[i + 3] = 0; continue }
    const x = n % W, y = (n - x) / W
    const touches = (x > 0 && bg[n - 1]) || (x < W - 1 && bg[n + 1]) || (y > 0 && bg[n - W]) || (y < H - 1 && bg[n + W])
    if (touches) {
      const mn = Math.min(p[i], p[i + 1], p[i + 2])
      const a = Math.min(1, Math.max(0.12, (255 - mn) / 70))
      if (a < 1) for (let j = 0; j < 3; j++) p[i + j] = Math.max(0, Math.min(255, Math.round((p[i + j] - 255 * (1 - a)) / a)))
      p[i + 3] = Math.round(p[i + 3] * a)
    }
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y
  }
  if (x1 < 0) return null
  g.putImageData(img, 0, 0)

  // Trim to the bottle, with a little air around it.
  const pad = Math.round(Math.max(x1 - x0, y1 - y0) * 0.03)
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(W - 1, x1 + pad); y1 = Math.min(H - 1, y1 + pad)
  const o = document.createElement('canvas'); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1
  o.getContext('2d').drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height)
  const out = await new Promise(ok => o.toBlob(ok, 'image/webp', 0.9))
  if (out && out.type === 'image/webp') return out
  return new Promise(ok => o.toBlob(ok, 'image/png'))
}
