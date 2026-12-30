import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { publishBranch } from './distribution.mjs'
import { compareVersions, pluginId, sourceVersion } from './version.mjs'

const repo = 'cnzgray/' + pluginId
const version = sourceVersion()
const tag = 'v' + version
const env = process.env
if (env.GITHUB_REPOSITORY !== repo || env.GITHUB_EVENT_NAME !== 'push' ||
    env.GITHUB_REF !== 'refs/tags/' + tag || !env.GH_TOKEN) {
  throw Error('Only a matching stable tag push can publish')
}

const run = (bin, ...args) => execFileSync(bin, args, { encoding:'utf8' }).trim()
const releases = JSON.parse(run('gh','api','--paginate','--slurp','repos/'+repo+'/releases?per_page=100')).flat()
for (const release of releases) {
  if (release.draft || release.prerelease || !/^v\d+\.\d+\.\d+$/.test(release.tag_name)) continue
  if (compareVersions(version,release.tag_name.slice(1)) < 0) throw Error('A newer stable release already exists')
}
const commit = publishBranch(tag)
const asset = pluginId + '-' + version + '.tar.gz'
const checksum = asset + '.sha256'
run('git','archive','--format=tar.gz','--output='+asset,commit)
const digest = createHash('sha256').update(readFileSync(asset)).digest('hex')
writeFileSync(checksum, digest + '  ' + asset + '\n')

const existing = releases.find(release => release.tag_name === tag)
if (existing) {
  const archive = existing.assets.find(item => item.name === asset)
  if (existing.draft || existing.prerelease || archive?.digest !== 'sha256:' + digest ||
      !existing.assets.some(item => item.name === checksum)) {
    throw Error('Existing release differs or is incomplete. Inspect it before retrying.')
  }
  console.log('Already published',tag,commit)
} else {
  const notes = [
    'Install in Alma using https://github.com/' + repo + '/tree/dist',
    '安装时请粘贴上方分支链接。下方压缩包供手动安装与校验。',
    'Distribution commit ' + commit,
  ].join('\n\n')
  console.log(run('gh','release','create',tag,asset,checksum,'--repo',repo,'--verify-tag',
    '--title','MattWorkflow ' + tag,'--notes',notes))
}
