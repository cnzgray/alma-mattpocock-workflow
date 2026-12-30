import { mkdtempSync, realpathSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { createCommandRunner } from './subprocess-runner.ts'
import type { TicketDetail } from '../core/ticket.ts'
import type { CommandRunner } from '../core/ticket.ts'
import type { BackendKind } from '../protocol/backend.ts'
import { ERROR_CODES, RPC_METHODS } from '../protocol/tracker.ts'
import type { BackendResolver, ResolvedBackend } from './backend-resolver.ts'
import type { LogSink } from './log.ts'
import { createTicketWorktreeService } from './ticket-worktree-service.ts'

function resolver(
  kind: BackendKind,
  detail: Partial<TicketDetail> = {},
): BackendResolver {
  return async (): Promise<ResolvedBackend> => ({
    kind,
    choice: { kind, source: kind === 'markdown' ? 'no-remote' : 'remote' },
    address:
      kind === 'markdown' ? undefined : { host: 'github.com', path: 'acme/repo' },
    tracker: {
      fetchSnapshot: async () => ({
        repository: 'acme/repo',
        fetchedAt: 0,
        loaded: 1,
        total: 1,
        tickets: [],
        viewer: null,
        hierarchy: 'none',
        revision: null,
      }),
      fetchDetail: async () => ({
        ...detailOf(detail),
      }),
    },
  })
}

function detailOf(overrides: Partial<TicketDetail>): TicketDetail {
  return {
    ref: '#6',
    number: 6,
    title: 'Ticket one',
    state: 'open',
    author: null,
    body: '',
    labels: ['ready-for-agent'],
    assignees: [],
    comments: [],
    url: 'https://github.com/acme/repo/issues/6',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

const log: LogSink = () => undefined

const cleanup: string[] = []
afterEach(() => cleanup.splice(0).forEach(dir => rmSync(dir, { recursive: true, force: true })))

async function fixture() {
  const directory = realpathSync(mkdtempSync(join(tmpdir(), 'alma-worktree-')))
  cleanup.push(directory)
  const root = join(directory, 'test repo')
  const real = createCommandRunner()
  const git = async (...args: string[]) => (await real('git', args, { cwd: root })).stdout.trim()
  await real('git', ['init', '-b', 'main', root])
  await git('-c', 'user.name=Test', '-c', 'user.email=test@example.org', '-c', 'commit.gpgsign=false',
    '-c', 'core.hooksPath=/dev/null', 'commit', '--allow-empty', '-m', 'test')
  const opens: (readonly string[])[] = []
  const state = { fail: false, missing: false }
  const run: CommandRunner = async (command, args, options) => {
    if (command === 'git') return real(command, args, options)
    if (args[0] === '--version') return { stdout: state.missing ? 'other 1.2.3' : 'alma 0.4.3202', stderr: '' }
    opens.push(args)
    if (state.fail) throw new Error('private')
    return { stdout: '', stderr: '' }
  }
  const beforeWrite = vi.fn(async () => {})
  function handle(detail: Partial<TicketDetail> = {}, kind: BackendKind = 'github') {
    return createTicketWorktreeService({ run, resolve: resolver(kind, detail), now: Date.now, log, beforeWrite,
      candidates: () => ['alma'] }).handle(RPC_METHODS.ticketWorktree, { workspaceRoot: root, ref: '#6', number: 6 })
  }
  return { root, git, opens, state, handle, beforeWrite }
}

it('真实 Git 创建、关联和复用，不向 Herdr 传入任务', async () => {
  const { root, handle, opens, git } = await fixture()
  const result = await handle({ labels: ['bug'] })
  expect(result).toMatchObject({ ok: true, result: { created: true, branch: 'bugfix/6-ticket-one' } })
  if (!result.ok) throw new Error(result.error.message)
  const { path, id, reference } = result.result
  expect(JSON.parse(readFileSync(join(id, 'mattworkflow-ticket.json'), 'utf8'))).toMatchObject({ reference })
  expect(opens).toEqual([['herdr', 'new', '--cwd', path, '--new-workspace', '--agent', 'codex']])
  expect(await handle({ labels: ['bug'] })).toMatchObject({ ok: true, result: { created: false, path } })
  expect((await git('worktree', 'list', '--porcelain')).split('worktree ')).toHaveLength(3)
  expect(await git('status', '--porcelain')).toBe('')
  expect(path).not.toBe(root)
})

it('复用未检出的既有分支，自建 Gitea 链接可关联，打开失败可重试', async () => {
  const { git, handle, state } = await fixture()
  await git('branch', 'feat/6-ticket-one')
  const detail = { url: 'https://git.example.com/team/repo/issues/6' }
  state.fail = true
  expect(await handle(detail, 'gitea')).toMatchObject({ ok: false, error: { message: expect.stringContaining('Herdr') } })
  state.fail = false
  expect(await handle(detail, 'gitea')).toMatchObject({ ok: true, result: { created: false, reference: detail.url } })
  expect(await handle()).toMatchObject({ ok: false, error: { code: ERROR_CODES.worktreeCreateFailed } })
})

it('拒绝无后端、编号不符、恶意链接、CLI 缺失和写前切仓', async () => {
  const { handle, git, opens, state, beforeWrite } = await fixture()
  expect(await handle({}, 'markdown')).toMatchObject({ ok: false, error: { code: ERROR_CODES.capabilityUnsupported } })
  for (const detail of [{ url: null }, { number: 3 }, { url: 'file:///tmp/issues/6' }]) {
    expect(await handle(detail)).toMatchObject({ ok: false })
  }
  state.missing = true
  expect(await handle()).toMatchObject({ ok: false, error: { code: ERROR_CODES.almaMissing } })
  state.missing = false
  beforeWrite.mockRejectedValueOnce(new Error('changed'))
  expect(await handle()).toMatchObject({ ok: false })
  expect(await git('branch', '--list')).toBe('* main')
  expect(opens).toEqual([])
})
