import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'

const home = await mkdtemp(resolve(tmpdir(), 'mattwf-'))
process.env.HOME = home
const workspace = resolve(home, 'project')
await mkdir(workspace)
process.env.PATH = home + ':' + process.env.PATH
// No live tracker, Alma API or agent is used by this packaged integration test.
globalThis.fetch = async () => { throw Error('Offline smoke test') }
const git = (...args) => execFileSync('git', args, {cwd: workspace, encoding:'utf8'})
git('init', '-b', 'main')
git('-c','user.name=Smoke','-c','user.email=smoke@example.invalid','-c','core.hooksPath=/dev/null',
  '-c','commit.gpgsign=false','commit','--allow-empty','-m','fixture')
git('remote','add','origin','https://github.com/example/fixture.git')
const issue = {
  number:32, title:'Smoke', body:'Never send this to Herdr', state:'OPEN',
  url:'https://github.com/example/fixture/issues/32', author:null, assignees:{nodes:[]},
  labels:{nodes:[{name:'ready-for-agent'}]}, comments:{nodes:[],pageInfo:{hasNextPage:false,endCursor:null}},
  createdAt:'2026-01-01T00:00:00Z', updatedAt:'2026-01-01T00:00:00Z',
}
const fixture = () => writeFile(resolve(home,'issue.json'),JSON.stringify({data:{repository:{issue}}}))
await fixture()
await writeFile(resolve(home,'gh'), '#!/bin/sh\ncat "$HOME/issue.json"\n', {mode:0o700})
const sessions = resolve(home,'sessions')
await writeFile(sessions, '')
process.env.ALMA_CLI_COMMAND = resolve(home, 'alma')
await writeFile(process.env.ALMA_CLI_COMMAND, `#!/bin/sh
case "$1" in
  --version) echo "alma 0.4.3202";;
  herdr) printf '%s\\n' "$@" >> "$HOME/sessions";;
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
  const ticket = {workspaceRoot:claim.result.root, contextKey:claim.result.contextKey, ref:'#32', number:32}
  const created = (await request('ticket.worktree', ticket)).result
  assert.equal(created.ok,true,JSON.stringify(created))
  const tree = created.result
  assert.equal(tree.created,true)
  assert.equal(tree.registered,false)
  issue.title = 'Renamed'
  issue.labels.nodes.push({name:'bug'})
  await fixture()
  const located = (await request('ticket.worktree', ticket)).result
  assert.equal(located.result.created,false)
  assert.equal(located.result.path,tree.path)
  assert.equal((await request('ticket.herdr',{...ticket,worktreeId:'unknown'})).result.ok,false)
  assert.equal(await readFile(sessions,'utf8'),'')
  const started = (await request('ticket.herdr',{...ticket,worktreeId:tree.id})).result
  assert.equal(started.ok,true,JSON.stringify(started))
  assert.deepEqual((await readFile(sessions,'utf8')).trim().split('\n'),
    ['herdr','new','--cwd',tree.path,'--new-workspace','--agent','codex'])
  assert.equal(git('worktree','list','--porcelain').match(/^worktree /gm).length,2)
  // Confirm a second, newly created tree is the only path registered with the parent.
  issue.number = 33
  issue.url = 'https://github.com/example/fixture/issues/33'
  await fixture()
  const registrations = []
  const parent = {id:'test', path:ticket.workspaceRoot, remoteHostId:null, archivedAt:null,
    isWorktree:false, isTemporary:false, isSession:false}
  globalThis.fetch = async (url, options) => {
    const endpoint = new URL(url)
    assert.equal(endpoint.hostname,'127.0.0.1')
    assert.equal(options.redirect,'error')
    if (options.method !== 'POST') {
      assert.equal(endpoint.searchParams.get('includeArchived'),'true')
      return Response.json([parent])
    }
    registrations.push({path:endpoint.pathname, body:JSON.parse(options.body)})
    const path = registrations[0].body.existingPath
    return Response.json({setupResult:null,worktreePath:path,workspace:{
      id:'child',isWorktree:true,path,parentWorkspaceId:'test',worktreeBranch:'bugfix/33-renamed',
    }})
  }
  const second = {...ticket, number:33, ref:'#33'}
  const native = (await request('ticket.worktree',second)).result
  assert.equal(native.result.registered,true,JSON.stringify(native))
  assert.equal((await request('ticket.worktree',second)).result.result.created,false)
  assert.deepEqual(registrations,[{path:'/api/workspaces/test/git/worktrees',body:{existingPath:native.result.path}}])
  assert.equal((await readFile(sessions,'utf8')).split('herdr\n').length,2)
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
console.log('Alma activation, scoped RPC, Git reuse, explicit Herdr, preferences and disposal passed')
