import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'

const home = await mkdtemp(resolve(tmpdir(), 'mattwf-'))
process.env.HOME = home
const workspace = resolve(home, 'project')
await mkdir(workspace)
process.env.ALMA_CLI_COMMAND = resolve(home, 'alma')
await writeFile(process.env.ALMA_CLI_COMMAND, `#!/bin/sh
case "$1" in
  --version) echo "alma 0.4.3202";;
  thread) echo '{"id":"demo","workspaceId":"test"}';;
  project) echo '${JSON.stringify({id:'test',path:workspace})}';;
  *) exit 1;;
esac
`, {mode:0o700})
const require = createRequire(import.meta.url)
const manifest = require('../dist/manifest.json')
assert.equal(manifest.id, require('../package.json').name)
assert.equal(manifest.version, require('../package.json').version)
const entries = (await readdir('dist')).filter(file => file.endsWith('.js'))
assert.deepEqual(entries, [manifest.main])
const digest = createHash('sha256').update(await readFile('dist/' + manifest.main)).digest('hex')
assert.equal(manifest.main, 'mattworkflow-' + digest.slice(0, 16) + '.js')
const { activate } = require('../dist/' + manifest.main)
const data = new Map()
const commands = []
const replies = []
let disposed = 0
const disposable = { dispose() { disposed++ } }
let send, toggle, changed
const instance = activate({
  logger: {info(){}},
  chat: {async getActiveThread(){ return {id:"demo"} }},
  storage: {local:{async get(k){return data.get(k)},async set(k,v){data.set(k,v)}}},
  commands:{register(id){ commands.push(id); return disposable }},
  events:{on(name, callback){ assert.equal(name, 'thread.activated'); changed = callback; return disposable }},
  ui:{
    createPanel({html}) {
      assert.match(html, /id="root"/)
      assert.match(html, /<style>/)
      assert.match(html, /<script>/)
      assert.equal(html.match(/<\/script>/gi).length, 1)
      return {
        ...disposable, toggle(){toggle=true},
        postMessage(message){replies.push(message)},
        onMessage(fn){send=fn; return disposable},
      }
    },
    createToolbarButton({onClick}) {onClick(); return disposable},
  },
})
try {
  assert.equal(toggle, true)
  assert.deepEqual(commands, manifest.contributes.commands.map(c => c.id))
  const request = async (method, params) => {
    await send({type:'request', id:'1', method, params})
    const response = replies.pop()
    assert.equal(response.type, 'response')
    assert.equal(response.id, '1')
    return response
  }
  const claim = (await request('workspace.current',{})).result
  assert.equal(claim.ok,true)
  assert.equal(claim.result.root, (await import('node:fs')).realpathSync(workspace))
  assert.ok(claim.result.contextKey)
  const stale = await request('ticket.update',{workspaceRoot:claim.result.root, contextKey:'stale'})
  assert.equal(stale.result.ok,false)
  const key = 'language'
  assert.equal((await request('storage.set',{key,value:'en'})).result,null)
  assert.equal((await request('storage.get',{key})).result,'en')
  assert.ok((await request('storage.set',{key:'workspace-selection'})).error)
  assert.ok((await request('workspace.list',{})).error)
  assert.equal((await request('link.open',{url:'file:///etc/passwd',destination:'alma'})).result.ok,false)
  changed()
  assert.equal(replies.pop().event, 'workspace.changed')
} finally {
  instance.dispose()
  await rm(home, {recursive:true,force:true})
}
assert.equal(disposed,6)
console.log('Alma activation, panel, RPC, preferences, events and disposal passed')
