import { sourceVersion } from './version.mjs'
import { build } from 'esbuild'
import { createHash } from 'node:crypto'
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

process.chdir(resolve(import.meta.dirname, '..'))
sourceVersion()
const panel = await build({
  entryPoints: ['src/panel/main.tsx'], platform: 'browser', format: 'iife',
  target: 'es2022', bundle: true, write: false, minify: true,
  define: {'process.env.NODE_ENV': '"production"'},
})
const css = await readFile('src/panel/theme.css', 'utf8')
const js = panel.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')
const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>MattWorkflow</title><style>html,body,#root{height:100%;margin:0}body{font:13px system-ui;color:var(--alma-foreground);background:var(--alma-background)}
${css}</style></head><body><div id="root"></div><script>window.addEventListener("DOMContentLoaded",()=>{${js}\n},{once:true})</script></body></html>`
if (Buffer.byteLength(html) >= 2_000_000) throw Error('Panel exceeds Alma HTML size budget')
await rm('dist', {recursive:true, force:true})
await mkdir('dist')
const worker = await build({
  entryPoints:['src/worker/alma.ts'], bundle:true, platform:'node', target:'node22',
  format:'cjs', write:false, define:{PANEL_HTML:JSON.stringify(html)},
})
// Alma caches modules by path even after uninstalling and reinstalling a plugin.
const manifest = JSON.parse(await readFile('manifest.json', 'utf8'))
const entry = worker.outputFiles[0].contents
const hash = createHash('sha256').update(entry).digest('hex').slice(0, 16)
manifest.main = manifest.main.replace('[hash]', hash)
await writeFile('dist/' + manifest.main, entry)
await writeFile('dist/manifest.json', JSON.stringify(manifest, null, 2) + '\n')
for (const file of ['LICENSE','SOURCE.md','skills/mattwf-feature/SKILL.md','skills/mattwf-bug/SKILL.md']) {
  await cp(file, 'dist/' + file)
}
await writeFile('dist/package.json', '{"private":true,"type":"commonjs"}\n')

// All three bundled frontend packages carry the identical Meta MIT notice.
const notice = await readFile('node_modules/react/LICENSE', 'utf8')
await writeFile('dist/THIRD_PARTY_NOTICES.txt', 'React, React DOM and Scheduler\n\n' + notice)
