import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const pluginId = 'alma-mattpocock-workflow'

export function parseVersion(value) {
  if (typeof value !== 'string' || !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(value)) {
    throw Error('Expected a stable X.Y.Z version without a prefix or suffix')
  }
  const parts = value.split('.').map(Number)
  if (!parts.every(Number.isSafeInteger)) throw Error('Version component exceeds safe integer range')
  return parts
}

export function compareVersions(a, b) {
  const left = parseVersion(a)
  const right = parseVersion(b)
  return left[0] - right[0] || left[1] - right[1] || left[2] - right[2]
}

export function sourceVersion(root = '.') {
  const pkg = JSON.parse(readFileSync(resolve(root, 'package.json')))
  const manifest = JSON.parse(readFileSync(resolve(root, 'manifest.json')))
  if (pkg.name !== pluginId || manifest.id !== pluginId || pkg.version !== manifest.version) {
    throw Error('Plugin identities or versions disagree')
  }
  parseVersion(pkg.version)
  return pkg.version
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const current = sourceVersion()
  const next = process.argv[2]
  if (compareVersions(next, current) <= 0) throw Error('Choose a version newer than ' + current)
  for (const file of ['manifest.json', 'package.json']) {
    const source = readFileSync(file, 'utf8')
    const updated = source.replace(/("version"\s*:\s*")[^"]+"/, '$1' + next + '"')
    writeFileSync(file, updated)
  }
  console.log('Updated to ' + sourceVersion() + '. Commit both files before tagging.')
}
