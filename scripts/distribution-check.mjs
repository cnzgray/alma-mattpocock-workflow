import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'
import { publishBranch } from './distribution.mjs'
import { compareVersions, parseVersion, sourceVersion } from './version.mjs'

test('stable numeric versions only', () => {
  assert.ok(compareVersions('0.10.1','0.9.99') > 0)
  for (const bad of ['01.0.0','v1.0.0','1.2','1.2.3-rc','1.2.3+build','1.0.0\n']) {
    assert.throws(() => parseVersion(bad))
  }
})

test('first publish, retry, upgrade, downgrade and file allowlist in a local bare repository', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'alma-distribution-'))
  t.after(() => rmSync(cwd,{recursive:true,force:true}))
  const git = (...args) => execFileSync('git', ['-c','user.name=Fixture','-c','user.email=test@example.invalid',
    '-c','commit.gpgsign=false','-c','tag.gpgsign=false','-c','core.hooksPath=/dev/null', ...args],
    {cwd,encoding:'utf8',env:{...process.env,GIT_CONFIG_GLOBAL:'/dev/null'}}).trim()
  git('init','-b','main')
  git('init','--bare','remote.git')
  git('remote','add','origin',join(cwd,'remote.git'))
  cpSync('dist',join(cwd,'dist'),{recursive:true})
  for (const file of ['package.json','manifest.json']) cpSync(file,join(cwd,file))
  const version = sourceVersion(cwd)
  const first = 'v' + version
  function tag(name) {
    git('add','package.json','manifest.json')
    git('commit','-m',name)
    git('tag',name)
    git('push','origin','main','refs/tags/'+name)
  }
  tag(first)
  assert.throws(() => publishBranch('v0.0.1',cwd),/Tag must match/)
  // Exercise the release entry point with a disposable remote and a local gh stand-in.
  writeFileSync(join(cwd,'gh'), `#!/bin/sh
case "$1" in
  api) echo '[]';;
  release) printf '%s\\n' "$@" > invocation;;
  *) exit 1;;
esac
`,{mode:0o700})
  const release = ref => execFileSync(process.execPath,[resolve('scripts/release.mjs')],{
    cwd, stdio:'pipe', env:{
      PATH:cwd + ':' + process.env.PATH, HOME:cwd, GH_TOKEN:'fixture',
      GITHUB_EVENT_NAME:'push', GITHUB_REPOSITORY:'cnzgray/alma-mattpocock-workflow',
      GITHUB_REF:'refs/tags/'+ref,
    },
  })
  assert.throws(() => release('v0.0.1'),/matching stable tag/)
  release(first)
  const invocation = readFileSync(join(cwd,'invocation'),'utf8').split('\n')
  assert.deepEqual(invocation.slice(0,3),['release','create',first])
  assert.ok(invocation.includes('--verify-tag'))
  const archive = invocation[3]
  const archived = execFileSync('tar',['-xOf',archive,'manifest.json'],{cwd})
  assert.equal(JSON.parse(archived).version,version)
  assert.ok(readFileSync(join(cwd,archive+'.sha256'),'utf8').includes(archive))
  const initial = publishBranch(first,cwd)
  assert.equal(git('rev-list','--count',initial),'1')
  const files = git('ls-tree','-r','--name-only',initial).split('\n')
  assert.equal(files.length,8)
  assert.ok(files.includes('manifest.json') && files.includes('THIRD_PARTY_NOTICES.txt'))
  assert.equal(publishBranch(first,cwd),initial)
  writeFileSync(join(cwd,'dist','unexpected.txt'),'fixture')
  assert.throws(() => publishBranch(first,cwd),/Unexpected/)
  rmSync(join(cwd,'dist','unexpected.txt'))
  const license = join(cwd,'dist','LICENSE')
  const original = readFileSync(license)
  writeFileSync(license,'changed')
  assert.throws(() => publishBranch(first,cwd),/Cannot replace/)
  writeFileSync(license,original)
  const [major,minor,patch] = parseVersion(version)
  const next = [major,minor,patch+1].join('.')
  function setVersion(v) {
    for (const file of ['package.json','manifest.json','dist/manifest.json']) {
      const path = join(cwd,file)
      const data = JSON.parse(readFileSync(path))
      writeFileSync(path,JSON.stringify({...data,version:v}))
    }
  }
  setVersion(next)
  tag('v'+next)
  const updated = publishBranch('v'+next,cwd)
  assert.equal(git('rev-parse',updated+'^'),initial)
  assert.equal(JSON.parse(git('show',updated+':manifest.json')).version,next)
  git('checkout','--quiet','--detach',first)
  setVersion(version)
  assert.throws(() => publishBranch(first,cwd),/rollback/)
  assert.equal(git('ls-remote','origin','refs/heads/dist').split('\t')[0],updated)
})
