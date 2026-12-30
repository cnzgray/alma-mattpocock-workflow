import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import type { CommandRunner } from '../core/ticket.ts'
import { createAlmaContext } from './alma-context.ts'
import { createWorkspaceResolver } from './workspace-resolver.ts'

const cleanup: string[] = []
afterEach(() => vi.unstubAllGlobals())
afterEach(() => cleanup.splice(0).forEach(root => rmSync(root, { recursive: true, force: true })))

function fixture() {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'alma-project-')))
  cleanup.push(root)
  const a = join(root, 'first repo')
  const b = join(root, 'second repo')
  mkdirSync(a)
  mkdirSync(b)
  const state = { thread: 'dm', workspaceId: 'one' as string | null, extra: [] as string[],
    remoteHostId: null as string | null, herdr: '', switch: false }
  const calls: (readonly string[])[] = []
  const run: CommandRunner = async (_, args) => {
    calls.push(args)
    let stdout = ''
    switch (args[0]) {
      case 'worktree':
        stdout = 'worktree ' + a + '\0branch refs/heads/main\0\0worktree ' +
          a + '-feat-6\0branch refs/heads/feat/6\0\0'
        break
      case '--version': stdout = 'alma 0.4.3202'; break
      case 'thread':
        stdout = JSON.stringify({ id: args[2], workspaceId: state.workspaceId })
        if (state.switch) state.thread = 'other'
        break
      case 'project': stdout = JSON.stringify({ id: args[2], path: args[2] === 'one' ? a : b,
        additionalPaths: JSON.stringify(state.extra), remoteHostId: state.remoteHostId }); break
      case 'workspace': stdout = 'one  ' + a; break
      case 'herdr': stdout = state.herdr; break
    }
    return { stdout, stderr: '' }
  }
  const host = createAlmaContext({ chat: { getActiveThread: () => ({ id: state.thread }) } }, run)
  return { a, b, state, calls, host, resolver: createWorkspaceResolver(host) }
}

it('重新查询 DM 绑定，工程切换、解绑以及查询中途切线程都会撤销旧目标', async () => {
  const { resolver, state, a, b, calls, host } = fixture()
  const first = await resolver.resolve()
  expect(first).toMatchObject({ root: a })
  expect(calls.slice(1)).toEqual([['thread', 'info', 'dm', '--json'], ['project', 'show', 'one']])
  await host.call('workspace.open', { workspaceId: 'one' })
  expect(calls.at(-1)).toEqual(['ref', 'open', 'alma://project/one'])
  state.workspaceId = 'two'
  expect(await resolver.resolve()).toMatchObject({ root: b })
  await expect(host.call('workspace.open', { workspaceId: 'one' })).rejects.toThrow()
  state.workspaceId = null
  expect(await resolver.resolve()).toMatchObject({ status: 'ambiguous', candidates: [{ path: a }] })
  await expect(resolver.prefer(a, first.contextKey)).rejects.toThrow()
  state.switch = true
  expect(await resolver.resolve()).toMatchObject({ status: 'unresolved', candidates: [] })
})

it('多目录需显式选择，绑定到线程和成员列表', async () => {
  const { resolver, state, a, b } = fixture()
  state.extra = [b]
  const first = await resolver.resolve()
  expect(first).toMatchObject({ status: 'ambiguous', candidates: [{ path: a }, { path: b }] })
  await expect(resolver.prefer('/elsewhere', first.contextKey)).rejects.toThrow()
  await resolver.prefer(b, first.contextKey)
  expect(await resolver.resolve()).toMatchObject({ root: b, contextKey: first.contextKey })
  expect(await resolver.resolve()).toMatchObject({ choices: [{ path: a }, { path: b }] })
  await resolver.prefer(a, first.contextKey)
  expect(await resolver.resolve()).toMatchObject({ root: a, contextKey: first.contextKey })
  state.thread = 'second'
  expect(await resolver.resolve()).toMatchObject({ status: 'ambiguous' })
  state.extra = []
  expect(await resolver.resolve()).toMatchObject({ root: a })
})

it('无焦点时仅用显式候选，Herdr 不自动选仓，远端不可当成本地工程', async () => {
  const { resolver, state, a, b } = fixture()
  state.thread = ''
  state.herdr = 'hc:sp1  "second"  ' + b + '  1 chat (1 free)'
  const first = await resolver.resolve()
  expect(first.contextKey).toBeTruthy()
  expect(first).toMatchObject({ status: 'ambiguous' })
  state.remoteHostId = 'remote'
  await expect(resolver.prefer(a, first.contextKey)).rejects.toThrow()
  await resolver.prefer(b, first.contextKey)
  expect(await resolver.resolve()).toMatchObject({ root: b, contextKey: first.contextKey })
  state.herdr = ''
  expect(await resolver.resolve()).toMatchObject({ status: 'ambiguous' })
})

it('只按 existingPath 登记本机主工程，拒绝归档路径、错误父工程和过期上下文', async () => {
  const { a, state, resolver, host } = fixture()
  const path = a + '-feat-6'
  mkdirSync(path)
  const parent = { id: 'one', path: a, archivedAt: null, remoteHostId: null,
    isWorktree: false, isTemporary: false, isSession: false }
  const rows: unknown[] = [parent]
  const api = vi.fn(async (_url: string, options: RequestInit) => Response.json(options.method === 'POST'
    ? { setupResult: null, worktreePath: path,
        workspace: { id: 'child', isWorktree: true, parentWorkspaceId: 'one', worktreeBranch: 'feat/6' } }
    : rows))
  vi.stubGlobal('fetch', api)
  const { contextKey } = await resolver.resolve()
  const register = () => host.call('workspace.registerWorktree', { root: a, path, contextKey })
  expect(await register()).toBe(true)
  expect(api.mock.calls[1]).toMatchObject(['http://127.0.0.1:23001/api/workspaces/one/git/worktrees', {
    method: 'POST', redirect: 'error', credentials: 'omit', body: JSON.stringify({ existingPath: path }),
  }])
  rows.push({ id: 'archived', path, archivedAt: '2026-01-01' })
  expect(await register()).toBe(false)
  rows.pop()
  parent.id = 'other'
  expect(await register()).toBe(false)
  parent.id = 'one'
  state.thread = 'changed'
  expect(await register()).toBe(false)
  expect(api.mock.calls.filter(([, options]) => options.method === 'POST')).toHaveLength(1)
})

it('Herdr 候选的打开命令不会隐式创建 Codex 会话', async () => {
  const { state, host, calls, b, resolver } = fixture()
  state.thread = ''
  state.herdr = 'hc:sp1  "second"  ' + b + '  1 chat (1 free)'
  const { contextKey } = await resolver.resolve()
  await expect(host.call('workspace.open', { contextKey, workspaceId: 'hc:sp1' })).rejects.toThrow()
  expect(calls.some(args => args.includes('new'))).toBe(false)
})
