import { homedir } from 'node:os'
import { isAbsolute, join } from 'node:path'

export const ALMA_VERSION_TIMEOUT_MS = 5_000

/** 只接受绝对路径覆盖，防止从工单仓库加载同名程序。 */
export function almaCliCandidates(env: NodeJS.ProcessEnv): readonly string[] {
  const configured = env.ALMA_CLI_COMMAND?.trim()
  return [...new Set([
    ...(configured && isAbsolute(configured) ? [configured] : []),
    'alma', join(homedir(), '.local', 'bin', 'alma'),
    '/opt/homebrew/bin/alma', '/usr/local/bin/alma',
  ])]
}

export function parseAlmaVersion(stdout: string): string | undefined {
  const line = stdout.trim().split('\n')[0]
  return line && /^alma\s+v?\d+\.\d+\.\d+\b/i.test(line) ? line : undefined
}
