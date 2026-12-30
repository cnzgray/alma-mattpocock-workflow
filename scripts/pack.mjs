import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { verifyBundle } from './distribution.mjs'
import { sourceVersion } from './version.mjs'

const dist = resolve('dist')
verifyBundle(dist, sourceVersion())
const { id, version, main } = JSON.parse(await readFile('dist/manifest.json', 'utf8'))
await mkdir('artifacts', { recursive: true })
const archive = 'artifacts/' + id + '-' + version + '.tar.gz'

// Git records file contents and modes, excluding host uid, group and filesystem xattrs.
// Use a temporary repository so source checkouts and extracted source archives both work.
const db = await mkdtemp(join(tmpdir(), 'alma-pack-'))
try {
  const git = (...args) => execFileSync('git', args, {
    cwd: dist, encoding: 'utf8',
    env: { ...process.env, GIT_INDEX_FILE: join(db, 'index'), GIT_CONFIG_GLOBAL: '/dev/null' },
  }).trim()
  git('init', '--quiet', '--bare', db)
  git('--git-dir=' + db, '--work-tree=' + dist, 'add', '-f', '--all', '--', '.')
  const tree = git('--git-dir=' + db, 'write-tree')
  git('--git-dir=' + db, 'archive', '--format=tar.gz', '--output=' + resolve(archive), tree)
} finally {
  await rm(db, { recursive: true, force: true })
}
const entries = execFileSync('tar', ['-tzf', archive], { encoding: 'utf8' })
  .split('\n').filter(name => name.endsWith('.js'))
if (entries.length !== 1 || entries[0] !== main) throw Error('Unexpected plugin archive entry')
console.log(archive, main)
