// Bundles the app into dist/ for Netlify.
import { build } from 'esbuild'
import { cpSync, readFileSync, writeFileSync, rmSync, mkdirSync } from 'node:fs'

const V = Date.now().toString(36)
rmSync('dist', { recursive: true, force: true })
mkdirSync('dist', { recursive: true })
cpSync('public', 'dist', { recursive: true })
for (const f of ['dist/index.html', 'dist/sw.js']) writeFileSync(f, readFileSync(f, 'utf8').replaceAll('__V__', V))
await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'esm', target: 'es2020', outfile: 'dist/app.js', sourcemap: false })
console.log('Built dist/ version', V)
