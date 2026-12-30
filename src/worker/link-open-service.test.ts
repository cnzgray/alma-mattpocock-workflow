import { describe, expect, it } from 'vitest'

import type { CommandRunner } from '../core/ticket.ts'
import { CommandError } from '../core/tracker-error.ts'
import { ERROR_CODES } from '../protocol/tracker.ts'
import { LINK_OPEN_TIMEOUT_MS, createLinkOpenService } from './link-open-service.ts'

const WORKSPACE = '/repo'
const URL = 'https://example.com/issues/18'

interface Call {
  readonly command: string
  readonly args: readonly string[]
  readonly cwd: string | undefined
  readonly timeoutMs: number | undefined
}

function makeService(options: {
  readonly workspaceRoot?: string | null
  readonly platform?: NodeJS.Platform
  readonly version?: string | Error
  readonly tabCreate?: (args: readonly string[]) => string | Error
  readonly open?: (command: string, args: readonly string[]) => void | Error
} = {}): {
  readonly service: ReturnType<typeof createLinkOpenService>
  readonly calls: Call[]
} {
  const calls: Call[] = []
  const run: CommandRunner = async (command, args, settings) => {
    calls.push({ command, args, cwd: settings?.cwd, timeoutMs: settings?.timeoutMs })
    if (args.includes('--version')) {
      const reply = options.version ?? 'alma 0.4.3202'
      if (reply instanceof Error) throw reply
      return { stdout: reply, stderr: '' }
    }
    if (command === 'alma') {
      const reply = options.tabCreate?.(args) ?? JSON.stringify({
        id: 'op',
        ok: true,
        result: { browserPageId: 'page-1' },
        _meta: {},
      })
      if (reply instanceof Error) throw reply
      return { stdout: reply, stderr: '' }
    }
    const error = options.open?.(command, args)
    if (error instanceof Error) throw error
    return { stdout: '', stderr: '' }
  }
  const service = createLinkOpenService({
    run,
    getWorkspaceRoot: async () => (options.workspaceRoot === undefined ? WORKSPACE : options.workspaceRoot),
    platform: options.platform ?? 'darwin',
    candidates: () => ['alma'],
  })
  return { service, calls }
}

describe('外链打开服务', () => {
  it('destination=alma 用 Alma 命令行导航内置浏览器', async () => {
    const { service, calls } = makeService()

    const result = await service.handle({ url: URL, destination: 'alma' })

    expect(result).toEqual({ ok: true, result: { opened: true, destination: 'alma' } })
    expect(calls.map((call) => [call.command, call.args])).toEqual([
      ['alma', ['--version']],
      ['alma', ['iab', 'goto', URL]],
    ])
    expect(calls[1]?.cwd).toBeUndefined()
    expect(calls[1]?.timeoutMs).toBe(LINK_OPEN_TIMEOUT_MS)
  })

  it('未绑定工程也能打开内置浏览器', async () => {
    const { service, calls } = makeService({ workspaceRoot: null })

    const result = await service.handle({ url: URL, destination: 'alma' })

    expect(result.ok).toBe(true)
    expect(calls[1]?.args).toEqual(['iab', 'goto', URL])
    expect(calls[1]?.cwd).toBeUndefined()
  })

  it('Alma 命令行缺失时返回 alma-missing', async () => {
    const { service } = makeService({
      version: new CommandError('not-found', '找不到可执行文件：alma'),
    })

    const result = await service.handle({ url: URL, destination: 'alma' })

    expect(result).toEqual({
      ok: false,
      error: { code: ERROR_CODES.almaMissing, message: expect.stringContaining('Alma 命令行') },
    })
  })

  it('Alma CLI 失败时带上 JSON 错误信封里的诊断', async () => {
    const { service } = makeService({
      tabCreate: () =>
        new CommandError(
          'failed',
          '命令退出码 1',
          '',
          1,
          JSON.stringify({ ok: false, error: { code: 'invalid_argument', message: '未知工作区' } }),
        ),
    })

    const result = await service.handle({ url: URL, destination: 'alma' })

    expect(result).toEqual({
      ok: false,
      error: {
        code: ERROR_CODES.internal,
        message: '在 Alma 中打开链接失败：invalid_argument: 未知工作区',
      },
    })
  })

  it('destination=external 在 macOS 调 open 打开默认浏览器', async () => {
    const { service, calls } = makeService({ platform: 'darwin' })

    const result = await service.handle({ url: URL, destination: 'external' })

    expect(result).toEqual({ ok: true, result: { opened: true, destination: 'external' } })
    expect(calls.map((call) => [call.command, call.args])).toEqual([['open', [URL]]])
  })

  it('destination=external 在 Linux 调 xdg-open，mailto 也允许', async () => {
    const { service, calls } = makeService({ platform: 'linux' })

    const result = await service.handle({
      url: 'mailto:dev@example.com',
      destination: 'external',
    })

    expect(result.ok).toBe(true)
    expect(calls.map((call) => [call.command, call.args])).toEqual([
      ['xdg-open', ['mailto:dev@example.com']],
    ])
  })

  it('拒绝非法 URL 与 mailto 的 Alma 标签页', async () => {
    const { service, calls } = makeService()

    for (const input of [
      { url: 'javascript:alert(1)', destination: 'external' },
      { url: 'file:///etc/passwd', destination: 'alma' },
      { url: 'mailto:dev@example.com', destination: 'alma' },
      { url: 'not a url', destination: 'external' },
      { url: URL, destination: 'unknown' },
    ]) {
      const result = await service.handle(input)
      expect(result.ok).toBe(false)
    }
    expect(calls).toEqual([])
  })
})
