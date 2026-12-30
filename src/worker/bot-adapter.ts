import { realpathSync, statSync } from 'node:fs'
import { parseRemotes, pickRemoteAddress } from '../core/remote.ts'
import type { CommandRunner } from '../core/ticket.ts'
import type { BotRouter } from './bot-router.ts'
import { BotError } from './bot-target.ts'
import type { OrcaWorkerApi } from './orca-types.ts'

export async function verifyCheckout(run: CommandRunner, path: string, expected: string | null) {
  try {
    if (realpathSync(path) !== path || !statSync(path).isDirectory()) throw new BotError('setup')
    const options = { cwd: path, timeoutMs: 3000 }
    const root = await run('git', ['rev-parse', '--show-toplevel'], options)
    if (root.stdout.trimEnd() !== path) throw new BotError('identity')
    const output = await run('git', ['remote', '-v'], options)
    const address = pickRemoteAddress(parseRemotes(output.stdout))
    if (address ? address.host + '/' + address.path !== expected : expected !== null || output.stdout.trim()) {
      throw new BotError('remote')
    }
    return address ?? null
  } catch (error) {
    throw error instanceof BotError ? error : new BotError('setup')
  }
}

// Alma 的 DM 与普通线程使用同一套 workspaceId 解析，不查个人资料或 Bot 目录。
export function createBotAdapter(_api: OrcaWorkerApi, _run: CommandRunner): BotRouter {
  return {
    async current() { return undefined },
    invalidate() {},
    async check() { throw new BotError('identity') },
  }
}
