import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import type { CommandRunner } from '../core/ticket.ts'
import { createAlmaContext } from './alma-context.ts'
import { createWorkspaceResolver } from './workspace-resolver.ts'

const cleanup: string[] = []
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
