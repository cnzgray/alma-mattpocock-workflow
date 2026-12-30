import { execFileSync } from 'node:child_process'
import { mkdir, readFile } from 'node:fs/promises'
const { id, version, main } = JSON.parse(await readFile('dist/manifest.json','utf8'))
await mkdir('artifacts', {recursive:true})
const archive = 'artifacts/' + id + '-' + version + '.tar.gz'
execFileSync('tar', ['-czf',archive,'-C','dist','.'],{env:{...process.env,COPYFILE_DISABLE:'1'}})
const entries = execFileSync('tar', ['-tzf', archive], { encoding: 'utf8' })
  .split('\n').filter(name => name.endsWith('.js'))
if (entries.length !== 1 || entries[0] !== './' + main) throw Error('Unexpected plugin archive entry')
console.log(archive, main)
