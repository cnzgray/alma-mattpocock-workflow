import { mkdirSync, existsSync, mkdtempSync, realpathSync, rmSync, readFileSync } from 'node:fs'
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
  const registerWorktree = vi.fn(async (_root: string, _path: string) => true)
  function handle(detail: Partial<TicketDetail> = {}, kind: BackendKind = 'github',
    session?: Record<string, unknown>) {
    return createTicketWorktreeService({ run, resolve: resolver(kind, detail), now: Date.now, log, beforeWrite, registerWorktree,
      candidates: () => ['alma'] }).handle(session ? RPC_METHODS.ticketHerdr : RPC_METHODS.ticketWorktree,
        { workspaceRoot: root, ref: '#6', number: 6, contextKey: 'project', ...session })
  }
  return { root, git, opens, state, handle, beforeWrite, registerWorktree }
}

it('跨服务并发请求只建一个工作树，改标题和标签仍定位旧目录，缺 CLI 也不启动会话', async () => {
  const { root, handle, opens, git, state, registerWorktree } = await fixture()
  state.missing = true
  const [first, second] = await Promise.all([handle({ labels: ['bug'] }), handle({ labels: ['bug'] })])
  if (!first.ok || !second.ok) throw new Error('worktree failure')
  const { path, id, reference } = first.result
  expect([first.result.created, second.result.created].sort()).toEqual([false, true])
  expect(JSON.parse(readFileSync(join(id, 'mattworkflow-ticket.json'), 'utf8'))).toMatchObject({ reference })
  expect(await handle({ title: 'Renamed' })).toMatchObject({
    ok: true, result: { created: false, path, branch: 'bugfix/6-ticket-one' },
  })
  expect((await git('worktree', 'list', '--porcelain')).split('worktree ')).toHaveLength(3)
  expect(await git('status', '--porcelain')).toBe('')
  expect(path).not.toBe(root)
  expect(registerWorktree).toHaveBeenCalledExactlyOnceWith(root, path)
  expect([first.result.registered, second.result.registered]).toContain(true)
  expect(opens).toEqual([])
})

it('明确启动仅允许当前工单已核验的工作树，不接受路径，不创建目录，不附加任务', async () => {
  const { root, git, handle, state, opens, beforeWrite } = await fixture()
  const detail = { url: 'https://git.example.com/team/repo/issues/6' }
  const start = (worktreeId: string, extra = {}) => handle(detail, 'gitea', { worktreeId, ...extra })
  expect(await start(root)).toMatchObject({ ok: false })
  expect(await git('branch', '--list')).toBe('* main')
  const created = await handle(detail, 'gitea')
  if (!created.ok) throw new Error(created.error.message)
  const { id, path } = created.result
  expect(await start(root)).toMatchObject({ ok: false })
  expect(await start(id, { path: root })).toMatchObject({ ok: false })
  expect(await start(id, { contextKey: '' })).toMatchObject({ ok: false })
  expect(await handle({}, 'github', { worktreeId: id })).toMatchObject({ ok: false })
  beforeWrite.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('changed'))
  expect(await start(id)).toMatchObject({ ok: false })
  state.missing = true
  expect(await start(id)).toMatchObject({ ok: false, error: { code: ERROR_CODES.almaMissing } })
  state.missing = false
  expect(opens).toEqual([])
  expect(await start(id)).toMatchObject({ ok: true, result: { created: false, reference: detail.url, path } })
  expect(opens).toEqual([['herdr', 'new', '--cwd', path, '--new-workspace', '--agent', 'codex']])
  state.fail = true
  expect(await start(id)).toMatchObject({ ok: false, error: { message: expect.stringContaining('Herdr') } })
  await git('-C', path, 'switch', '-c', 'different')
  expect(await start(id)).toMatchObject({ ok: false })
  expect(opens).toHaveLength(2)
})

it('同名分支或目录未关联当前工单时不接管、不覆盖', async () => {
  const { root, git, handle } = await fixture()
  await git('branch', 'feat/6-ticket-one')
  expect(await handle()).toMatchObject({ ok: false })
  expect(existsSync(root + '-feat-6-ticket-one')).toBe(false)
  const dir = root + '-feat-6-new'
  mkdirSync(dir)
  expect(await handle({ title: 'New' })).toMatchObject({ ok: false })
  expect(existsSync(join(dir, '.git'))).toBe(false)
  await git('worktree', 'add', dir, 'feat/6-ticket-one')
  expect(await handle()).toMatchObject({ ok: false })
})

it('拒绝无后端、编号不符、恶意链接和写前切仓', async () => {
  const { handle, git, opens, beforeWrite } = await fixture()
  expect(await handle({}, 'markdown')).toMatchObject({ ok: false, error: { code: ERROR_CODES.capabilityUnsupported } })
  for (const detail of [{ url: null }, { number: 3 }, { url: 'file:///tmp/issues/6' }]) {
    expect(await handle(detail)).toMatchObject({ ok: false })
  }
  beforeWrite.mockRejectedValueOnce(new Error('changed'))
  expect(await handle()).toMatchObject({ ok: false })
  expect(await git('branch', '--list')).toBe('* main')
  expect(opens).toEqual([])
})

it('原生登记失败保留 Git 关联，复用不再次登记', async () => {
  const { handle, registerWorktree, opens } = await fixture()
  registerWorktree.mockRejectedValueOnce(new Error('offline'))
  const first = await handle()
  if (!first.ok) throw new Error(first.error.message)
  expect(first.result).toMatchObject({ created: true, registered: false })
  const second = await handle()
  if (!second.ok) throw new Error(second.error.message)
  expect(second.result).toMatchObject({ path: first.result.path, created: false })
  expect(second.result).not.toHaveProperty('registered')
  expect(registerWorktree).toHaveBeenCalledTimes(1)
  expect(opens).toEqual([])
})
