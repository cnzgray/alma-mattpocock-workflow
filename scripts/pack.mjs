import { execFileSync } from 'node:child_process'
import { mkdir, readFile } from 'node:fs/promises'
const { id, version } = JSON.parse(await readFile('dist/manifest.json','utf8'))
await mkdir('artifacts', {recursive:true})
const archive = 'artifacts/' + id + '-' + version + '.tar.gz'
execFileSync('tar', ['-czf',archive,'-C','dist','.'],{env:{...process.env,COPYFILE_DISABLE:'1'}})
console.log(archive)
