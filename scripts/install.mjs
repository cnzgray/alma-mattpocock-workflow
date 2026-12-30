import { lstat, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const { id } = JSON.parse(await readFile('dist/manifest.json','utf8'))
if (id !== 'alma-mattpocock-workflow') throw Error('Unexpected plugin ID')
const port = Number(process.env.ALMA_PORT || 23001)
async function api(path, body, allowMissing = false) {
  const response = await fetch('http://127.0.0.1:' + port + '/api/plugins' + path, {
    redirect:'error', signal:AbortSignal.timeout(30000),
    ...(body ? {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)} : {}),
  })
  if (allowMissing && response.status === 404) return null
  if (!response.ok) throw Error('Alma API ' + path + ' failed (' + response.status + ')')
  return response.json()
}
const { globalPath } = await api('-path')
const path = resolve(globalPath, id)
const present = await lstat(path).catch(error => {
  if (error.code !== 'ENOENT') throw error
  return null
})
if (present || await api('/'+id, undefined, true)) throw Error('Plugin already exists, refusing to replace ' + path)
await api('', {sourcePath:resolve('dist')})
await api('/'+id+'/enable', {})
const installed = await api('/'+id)
if (installed.status !== 'enabled') throw Error('Check plugin status in Alma settings')
console.log('Enabled', id)
