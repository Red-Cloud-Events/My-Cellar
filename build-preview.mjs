// Builds a single-file preview of the app (fake sign-in, data kept in the browser).
// Usage: node build-preview.mjs [seed.json] [out.html]
// seed.json (optional, never committed): { doc, labels: { wineId: dataUrl } }
import { build } from 'esbuild'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

const [seedPath, out = 'dist-preview/index.html'] = process.argv.slice(2)
const js = (await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'esm', target: 'es2020', write: false })).outputFiles[0].text
const css = readFileSync('public/styles.css', 'utf8')
const icon = 'data:image/svg+xml;base64,' + Buffer.from(readFileSync('public/icons/icon.svg')).toString('base64')
const safe = s => s.replace(/<\/(script|style)/gi, '<\\/$1')
const seed = seedPath ? readFileSync(seedPath, 'utf8').replace(/</g, '\\u003c') : 'null'

let html = readFileSync('public/index.html', 'utf8')
  .replace(/<link rel="manifest"[^>]*>\n/, '')
  .replace(/<link rel="apple-touch-icon"[^>]*>\n/, '')
  .replace('href="/icons/icon.svg"', `href="${icon}"`)
  .replace(/<link rel="stylesheet" href="\/styles\.css[^"]*">/, () => `<style>${safe(css)}</style>`)
  .replace('<title>My Cellar</title>', '<title>My Cellar preview</title>\n<meta name="claude:search" content="A preview of My Cellar, a dark aubergine and gold wine cellar app. Swipe through bottles to drink next, browse the cellar with filters, log tastings with aroma chips and sliders, and see stats of what you have tasted.">')
  .replace(/<script type="module" src="\/app\.js[^"]*"><\/script>/, () => `<script>window.MC_DEMO=true;window.MC_SEED=${seed}</script>\n<script type="module">${safe(js)}</script>`)
mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, html)
console.log('Wrote', out, Math.round(html.length / 1024) + ' KB')
