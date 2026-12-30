import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { compareVersions, pluginId, sourceVersion } from './version.mjs'

export function verifyBundle(root, version) {
  const manifest = JSON.parse(readFileSync(join(root, 'manifest.json')))
  if (manifest.id !== pluginId || manifest.version !== version ||
      !/^mattworkflow-[a-f0-9]{16}\.js$/.test(manifest.main)) throw Error('Invalid installation manifest')
  const expected = new Set(['LICENSE', 'SOURCE.md', 'THIRD_PARTY_NOTICES.txt', 'manifest.json',
    'package.json', manifest.main, 'skills/mattwf-feature/SKILL.md', 'skills/mattwf-bug/SKILL.md'])
  function check(dir = '') {
    for (const entry of readdirSync(join(root, dir), {withFileTypes:true})) {
      const path = dir + entry.name
      if (entry.isDirectory() && ['skills','skills/mattwf-bug','skills/mattwf-feature'].includes(path)) {
        check(path + '/')
      } else if (!entry.isFile() || !expected.delete(path)) {
        throw Error('Unexpected distribution entry: ' + path)
      }
    }
  }
  check()
  if (expected.size) throw Error('Missing distribution files: ' + [...expected].join(', '))
  const digest = createHash('sha256').update(readFileSync(join(root, manifest.main))).digest('hex')
  if (manifest.main !== 'mattworkflow-' + digest.slice(0,16) + '.js') throw Error('Entry fingerprint mismatch')
}

// An isolated Git index builds an orphan first commit and fast-forward-only updates.
// No source commit is a parent of the installation tree.
export function publishBranch(tag, cwd = process.cwd()) {
  const version = sourceVersion(cwd)
  if (tag !== 'v' + version) throw Error('Tag must match v' + version)
  const dist = join(cwd, 'dist')
  verifyBundle(dist, version)
  const temp = mkdtempSync(join(tmpdir(), 'alma-index-'))
  const env = {...process.env, GIT_INDEX_FILE:join(temp,'index'),
    GIT_AUTHOR_NAME:'github-actions[bot]', GIT_COMMITTER_NAME:'github-actions[bot]',
    GIT_AUTHOR_EMAIL:'41898282+github-actions[bot]@users.noreply.github.com',
    GIT_COMMITTER_EMAIL:'41898282+github-actions[bot]@users.noreply.github.com'}
  const git = (...args) => execFileSync('git', args, {cwd, env, encoding:'utf8'}).trim()
  try {
    const source = git('rev-parse', 'HEAD')
    git('fetch','--no-tags','origin','refs/heads/main')
    git('merge-base','--is-ancestor',source,'FETCH_HEAD')
    git('fetch','--no-tags','origin','refs/tags/' + tag)
    if (git('rev-parse','FETCH_HEAD^{commit}') !== source) throw Error('Remote tag changed')
    const ref = 'refs/heads/dist'
    const remote = git('ls-remote','--refs','origin',ref)
    let parent
    if (remote) {
      git('fetch','--no-tags','origin',ref)
      parent = git('rev-parse','FETCH_HEAD')
      const old = JSON.parse(git('show', parent + ':manifest.json'))
      if (old.id !== pluginId || compareVersions(version,old.version) < 0) {
        throw Error('Refusing rollback or foreign distribution')
      }
    }
    const db = git('rev-parse','--absolute-git-dir')
    git('--git-dir='+db, '--work-tree='+dist, 'add','-f','--all','--','.')
    const tree = git('write-tree')
    const message = tag + ' from ' + source
    if (parent) {
      const old = JSON.parse(git('show', parent + ':manifest.json'))
      if (old.version === version) {
        if (git('rev-parse',parent+'^{tree}') !== tree || git('log','-1','--format=%s',parent) !== message) {
          throw Error('Cannot replace an existing version')
        }
        return parent
      }
    }
    const commit = git('commit-tree',tree,...(parent ? ['-p',parent] : []),'-m',message)
    git('-c','push.followTags=false','push','origin',commit+':'+ref)
    return commit
  } finally {
    rmSync(temp,{recursive:true,force:true})
  }
}
