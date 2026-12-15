// Import the handover from the old app: the zip itself, or its files picked one by one.
// Reads cellar3.json, ratings3.json, the "Good to know" texts inside the old
// index.html, and the label photos in labels/.
import { unzipSync, strFromU8 } from 'fflate'
import { uploadLabel, shrinkImage } from './store.js'

const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

async function collect(files) {
  const out = { json: {}, html: null, images: [] }
  for (const f of files) {
    const name = f.name.toLowerCase()
    if (name.endsWith('.zip')) {
      const z = unzipSync(new Uint8Array(await f.arrayBuffer()))
      for (const [path, bytes] of Object.entries(z)) {
        const base = path.split('/').pop().toLowerCase()
        if (!base || path.includes('__MACOSX')) continue
        if (base.endsWith('.json')) out.json[base] = JSON.parse(strFromU8(bytes))
        else if (base.endsWith('.html')) out.html = strFromU8(bytes)
        else if (/\.(jpe?g|png|webp)$/.test(base)) out.images.push({ name: base, blob: new Blob([bytes], { type: base.endsWith('.png') ? 'image/png' : base.endsWith('.webp') ? 'image/webp' : 'image/jpeg' }) })
      }
    } else if (name.endsWith('.json')) out.json[name] = JSON.parse(await f.text())
    else if (name.endsWith('.html')) out.html = await f.text()
    else if (/\.(jpe?g|png|webp)$/.test(name)) out.images.push({ name, blob: f })
  }
  return out
}

function knowFromHtml(html) {
  if (!html) return null
  const m = html.match(/const KNOW=(\[[\s\S]*?\]);\s*\n/)
  try { return m ? JSON.parse(m[1]) : null } catch { return null }
}

// "label-bonpas-ventoux.jpg" matches every wine whose producer + name contain "bonpas" and "ventoux".
function matchLabel(fileName, wines) {
  const words = norm(fileName.replace(/\.[a-z]+$/, '').replace(/^label[-_]/, '')).split(/[-_\s]+/).filter(x => x.length > 1)
  if (!words.length) return []
  return wines.filter(w => { const t = norm(w.producer + ' ' + w.name); return words.every(x => t.includes(x)) })
}

export async function importHandover(files, onStep = () => {}) {
  onStep('Reading files…')
  const got = await collect(files)
  const cellar = got.json['cellar3.json'] || Object.values(got.json).find(j => Array.isArray(j?.wines))
  if (!cellar) throw new Error('Could not find cellar3.json in what you picked.')
  const ratings = (got.json['ratings3.json'] || Object.values(got.json).find(j => j?.r && !j.wines))?.r || {}
  const KNOW = knowFromHtml(got.html)

  const now = Date.now()
  const wines = cellar.wines.map(w => {
    const x = { ...w }
    if (ratings[x.id]?.v != null) x.rating = +ratings[x.id].v
    if (!x.know && KNOW && x.pk != null && KNOW[x.pk]) x.know = KNOW[x.pk]
    x.u = Math.max(+x.u || 0, now)
    return x
  })

  let photos = 0
  for (const img of got.images) {
    const targets = matchLabel(img.name, wines)
    if (!targets.length) continue
    onStep(`Uploading label photos… (${++photos})`)
    const small = await shrinkImage(img.blob).catch(() => img.blob)
    for (const w of targets) { await uploadLabel(w.id, small); w.label = 1 }
  }

  return {
    doc: { v: 2, wines, deleted: cellar.deleted || [], currency: cellar.currency || 'C$', profile: cellar.profile || '', u: now },
    summary: {
      wines: wines.length,
      inStock: wines.reduce((a, w) => a + (w.qty || 0), 0),
      drunk: wines.reduce((a, w) => a + (w.consumed || 0), 0),
      scores: wines.filter(w => w.rating > 0).length,
      photos: wines.filter(w => w.label).length,
      know: wines.filter(w => w.know).length,
    },
  }
}
