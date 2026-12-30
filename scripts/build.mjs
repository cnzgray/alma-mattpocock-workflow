import { build } from 'esbuild'
import { cp, mkdir, readFile, rm } from 'node:fs/promises'
import { resolve } from 'node:path'

process.chdir(resolve(import.meta.dirname, '..'))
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
await build({
  entryPoints:['src/worker/alma.ts'], bundle:true, platform:'node', target:'node22',
  format:'cjs', outfile:'dist/main.js', define:{PANEL_HTML:JSON.stringify(html)},
})
for (const file of ['manifest.json','LICENSE','SOURCE.md','skills/mattwf-feature/SKILL.md','skills/mattwf-bug/SKILL.md']) {
  await cp(file, 'dist/' + file)
}
const { writeFile } = await import('node:fs/promises')
await writeFile('dist/package.json', '{"private":true,"type":"commonjs"}\n')
