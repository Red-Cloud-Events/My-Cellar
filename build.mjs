// Bundles the app into dist/ for Netlify.
import { build } from 'esbuild'
import { cpSync, readFileSync, writeFileSync, rmSync, mkdirSync, existsSync } from 'node:fs'

const V = Date.now().toString(36)
rmSync('dist', { recursive: true, force: true })
mkdirSync('dist', { recursive: true })
cpSync('public', 'dist', { recursive: true })
for (const f of ['dist/index.html', 'dist/sw.js']) writeFileSync(f, readFileSync(f, 'utf8').replaceAll('__V__', V))
// MC_NOLOGIN=1 builds a version with sign-in switched off: everything is kept in the browser only.
if (existsSync('dist/home.jpg')) {
  const f = 'dist/index.html'
  writeFileSync(f, readFileSync(f, 'utf8').replace('<script type="module"', `<script>window.MC_HOME_URL='/home.jpg?v=${V}'</script>\n<script type="module"`))
}
// Cellar photos used behind green header panels (kept out of git, uploaded with the site).
const scenes = ['cellar.jpg', 'cellar2.jpg'].filter(f => existsSync('dist/' + f)).map(f => `/${f}?v=${V}`)
if (scenes.length) {
  const f = 'dist/index.html'
  writeFileSync(f, readFileSync(f, 'utf8').replace('<script type="module"', `<script>window.MC_SCENES=${JSON.stringify(scenes)}</script>\n<script type="module"`))
}
if (existsSync('dist/welcome.jpg')) {
  const f = 'dist/index.html'
  writeFileSync(f, readFileSync(f, 'utf8').replace('<script type="module"', `<script>window.MC_HERO_URL='/welcome.jpg?v=${V}'</script>\n<script type="module"`))
}
if (process.env.MC_NOLOGIN === '1') {
  const f = 'dist/index.html'
  writeFileSync(f, readFileSync(f, 'utf8').replace('<script type="module"', '<script>window.MC_DEMO=true;window.MC_NOLOGIN=true</script>\n<script type="module"'))
  console.log('Sign-in is OFF in this build')
}
// Country outlines for the region map on each bottle page (public map data from world-atlas, trimmed to keep it small).
{
  const { feature } = await import('topojson-client')
  const topo = JSON.parse(readFileSync('node_modules/world-atlas/countries-50m.json', 'utf8'))
  const r = n => Math.round(n * 10) / 10
  const out = feature(topo, topo.objects.countries).features.map(f => {
    const polys = f.geometry ? (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates) : []
    const rings = []
    for (const p of polys) for (const ring of p) {
      const pts = []
      for (const [a, b] of ring) { const q = [r(a), r(b)], l = pts[pts.length - 1]; if (!l || l[0] !== q[0] || l[1] !== q[1]) pts.push(q) }
      if (pts.length > 3) rings.push(pts.flat())
    }
    return [f.properties.name, rings]
  }).filter(c => c[1].length)
  writeFileSync('dist/world.json', JSON.stringify(out))
}
// splitting: the AI helper's library is loaded only when someone uses it, so the app stays quick to open.
await build({ entryPoints: { app: 'src/main.js' }, bundle: true, minify: true, format: 'esm', target: 'es2020', outdir: 'dist', splitting: true, chunkNames: 'chunks/[name]-[hash]', sourcemap: false })
console.log('Built dist/ version', V)
