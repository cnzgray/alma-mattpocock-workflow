/** Git 创建并去重，工单关联保存在 worktree 的 Git 私有目录中。 */
import { lstat, readdir, readFile, realpath, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { categorize } from '../core/classify.ts'
import { isRecord } from '../core/json.ts'
import type { CommandRunner, TicketReference } from '../core/ticket.ts'
import { CommandError, TrackerError, commandFailureDetail } from '../core/tracker-error.ts'
import {
  WORKTREE_CREATE_TIMEOUT_MS,
  isTicketReference,
  parseWorktreeListOutput,
  worktreeBranchName,
  worktreeDisplayName,
} from '../core/worktree.ts'
import { BACKEND_LABELS, type BackendKind } from '../protocol/backend.ts'
import { TRACKER_LABELS } from '../protocol/labels.ts'
import { LOG_EVENTS, TICKET_ACTIONS } from '../protocol/log-events.ts'
import {
  ERROR_CODES,
  RPC_METHODS,
  type ErrorCode,
  type RpcResult,
  type TicketWorktreeResult,
} from '../protocol/tracker.ts'
import type { BackendResolver } from './backend-resolver.ts'
import type { LogSink } from './log.ts'
import { resolveAlmaCli } from './alma-cli.ts'
import { readTicketParams, type TicketParams } from './rpc-params.ts'

/** worktree 服务依赖。 */
export interface TicketWorktreeServiceDeps {
  readonly beforeWrite?: () => Promise<void>
  readonly registerWorktree?: (root: string, path: string) => Promise<boolean>
  readonly repoId?: string | null
  /** 按工作区解析后端；解析结果由宿主自己缓存。 */
  readonly resolve: BackendResolver
  /** 命令执行器；Alma 命令行与 git 命令共用。 */
  readonly run: CommandRunner
  readonly now: () => number
  readonly log: LogSink
  /** Alma 命令行候选；测试注入固定候选，正式代码按环境推导。 */
  readonly candidates?: (() => readonly string[]) | undefined
}

/** 宿主对界面的 worktree RPC 入口。 */
export interface TicketWorktreeService {
  /**
   * 处理一个 worktree 方法。
   * @param method - 创建或定位工作树，或显式新建 Herdr 会话。
   * @param params - 工作区与工单定位参数。
   * @returns 新建或既有的 worktree，或带错误码的失败。
   */
  handle(method: string, params: unknown): Promise<RpcResult<TicketWorktreeResult>>
}

/**
 * 创建工单 worktree 服务。
 * @param deps - 后端解析器、命令执行器、时钟与日志出口。
 * @returns worktree 服务。
 */
export function createTicketWorktreeService(
  deps: TicketWorktreeServiceDeps,
): TicketWorktreeService {
  return {
    handle(method, params) {
      if (method !== RPC_METHODS.ticketWorktree && method !== RPC_METHODS.ticketHerdr) {
        return Promise.resolve(failure(ERROR_CODES.unknownMethod, `未知方法：${method}`))
      }
      return handleWorktree(deps, params, method === RPC_METHODS.ticketHerdr)
    },
  }
}

async function handleWorktree(
  deps: TicketWorktreeServiceDeps,
  params: unknown,
  startSession: boolean,
): Promise<RpcResult<TicketWorktreeResult>> {
  const target = readTicketParams(params)
  const sessionId = isRecord(params) && typeof params.worktreeId === 'string' ? params.worktreeId : undefined
  if (startSession && (!sessionId || !deps.beforeWrite || !isRecord(params) ||
      typeof params.contextKey !== 'string' || !params.contextKey ||
      Object.keys(params).some(key => !['workspaceRoot', 'contextKey', 'ref', 'number', 'worktreeId'].includes(key)))) {
    return failure(ERROR_CODES.invalidParams, '请在当前工程中选择已关联的工单。')
  }
  if (target === undefined) {
    return failure(ERROR_CODES.invalidParams, '缺少 workspaceRoot、ref 或 number 参数。')
  }

  const startedAt = deps.now()
  let kind: BackendKind | undefined
  try {
    const resolved = await deps.resolve(target.workspaceRoot)
    kind = resolved.kind
    const fetchDetail = resolved.tracker.fetchDetail
    if (kind === 'markdown' || fetchDetail === undefined) {
      return unsupported(kind, '为工单创建 worktree')
    }

    const detail = await fetchDetail(target.workspaceRoot, referenceOf(target))
    if (detail.url === null) {
      return failure(
        ERROR_CODES.capabilityUnsupported,
        `工单没有远端链接，无法挂到 worktree（${BACKEND_LABELS[kind]}）。`,
      )
    }
    if (detail.number === null) {
      return failure(ERROR_CODES.capabilityUnsupported, '工单没有编号，无法推导分支名。')
    }

    if (detail.number !== target.number || !isTicketReference(detail.url, kind, detail.number)) {
      return failure(ERROR_CODES.invalidParams, '工单编号或链接不匹配。')
    }
    const branch = worktreeBranchName(detail.number, detail.title, categorize(detail.labels, TRACKER_LABELS))
    const result = await checkout(deps, target.workspaceRoot, branch, detail.url, detail.title, startSession ? sessionId : undefined)
    logResult(deps, 'info', kind, 'worktree', startedAt)
    return { ok: true, result }
  } catch (error) {
    const mapped = mapError(error)
    logResult(deps, 'warn', kind, 'worktree', startedAt, mapped.code)
    return failure(mapped.code, mapped.message)
  }
}

class WorktreeError extends Error {}
class AlmaMissing extends Error {}

// 每轮 RPC 都可能拿到新的 service，按真实仓库串行化同一插件内的并发请求。
const pending = new Map<string, Promise<void>>()

async function serialized<T>(key: string, task: () => Promise<T>): Promise<T> {
  const previous = pending.get(key)
  let release!: () => void
  const next = new Promise<void>(resolve => { release = resolve })
  pending.set(key, next)
  try {
    await previous
    return await task()
  } finally {
    if (pending.get(key) === next) pending.delete(key)
    release()
  }
}

const METADATA = 'mattworkflow-ticket.json'

async function exists(file: string) {
  try {
    await lstat(file)
    return true
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false
    throw error
  }
}

async function association(dir: string) {
  const file = join(dir, METADATA)
  if (!await exists(file)) return undefined
  const stat = await lstat(file)
  if (!stat.isFile() || stat.size > 1024 * 1024) throw new WorktreeError('工单关联文件无效。')
  const saved: unknown = JSON.parse(await readFile(file, 'utf8'))
  if (!isRecord(saved) || typeof saved.reference !== 'string' || typeof saved.branch !== 'string') {
    throw new WorktreeError('工单关联文件无效。')
  }
  return { id: dir, reference: saved.reference, branch: saved.branch }
}

/** 只读当前仓库的 Git 管理目录，绝不从持久化字段或 RPC 参数中取工作树路径。 */
async function linked(repository: string, reference: string) {
  const directory = join(repository, 'worktrees')
  if (!await exists(directory)) return undefined
  if (await realpath(directory) !== directory) throw new WorktreeError('Git 工作树目录无效。')
  const matches = []
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const saved = await association(join(directory, entry.name))
    if (saved?.reference === reference) matches.push(saved)
  }
  if (matches.length > 1) throw new WorktreeError('同一工单关联多个工作树，请先检查 Git 工作区。')
  return matches[0]
}

async function checkout(deps: TicketWorktreeServiceDeps, root: string, proposed: string,
  reference: string, title: string, sessionId: string | undefined): Promise<TicketWorktreeResult> {
  const git = async (cwd: string, ...args: string[]) =>
    (await deps.run('git', args, { cwd, timeoutMs: WORKTREE_CREATE_TIMEOUT_MS })).stdout
  const common = async (cwd: string) =>
    realpath((await git(cwd, 'rev-parse', '--path-format=absolute', '--git-common-dir')).trimEnd())
  const repository = await common(root)
  return serialized(repository, async () => {
    await deps.beforeWrite?.()
    const list = parseWorktreeListOutput(await git(root, 'worktree', 'list', '--porcelain', '-z'))
    const main = list?.[0]
    if (!main || !list.some(item => item.path === root)) {
      throw new WorktreeError('请在本地 Git 工作区根目录创建 worktree。')
    }
    const saved = await linked(repository, reference)
    if (sessionId && saved?.id !== sessionId) throw new WorktreeError('关联工作树已变更，请重新定位。')
    const branch = saved?.branch ?? proposed
    const matches = list.filter(item => item.branch === branch)
    const existing = matches[0]
    if (saved && (matches.length !== 1 || !existing || existing.path === main.path)) {
      throw new WorktreeError('关联工作树已变更或不唯一，请检查 Git 工作区。')
    }
    const path = existing?.path ?? main.path + '-' + proposed.replaceAll('/', '-')
    if (!saved) {
      const refs = (await git(root, 'for-each-ref', '--format=%(refname)',
        'refs/heads/' + proposed, 'refs/remotes/origin/HEAD', 'refs/heads/main', 'refs/heads/master')).split('\n')
      if (existing || refs.includes('refs/heads/' + proposed) || await exists(path)) {
        throw new WorktreeError('同名分支或目录已存在且没有关联此工单，未作修改。')
      }
      const base = ['refs/remotes/origin/HEAD', 'refs/heads/main', 'refs/heads/master']
        .find(ref => refs.includes(ref)) ?? 'HEAD'
      await deps.beforeWrite?.()
      await git(root, '-c', 'core.hooksPath=/dev/null', 'worktree', 'add', '--no-track', '-b', proposed, path, base)
    }
    if (await realpath(path) !== path || await common(path) !== repository ||
        (await git(path, 'rev-parse', '--show-toplevel')).trimEnd() !== path ||
        (await git(path, 'symbolic-ref', 'HEAD')).trimEnd() !== 'refs/heads/' + branch) {
      throw new WorktreeError('工作区或分支已变更，请刷新。')
    }
    const id = await realpath((await git(path, 'rev-parse', '--absolute-git-dir')).trimEnd())
    if (dirname(id) !== join(repository, 'worktrees') || (saved && saved.id !== id)) {
      throw new WorktreeError('Git 工作区元数据位置无效。')
    }
    if (!saved) {
      const metadata = { branch, reference, title: worktreeDisplayName(title) }
      try {
        await writeFile(join(id, METADATA), JSON.stringify(metadata) + '\n', { flag: 'wx' })
      } catch {
        throw new WorktreeError('保存工单关联失败：' + path)
      }
      // Git 已创建且已关联。登记失败不能掩盖工作树，也不能在后续定位时恢复归档项目。
      let registered = false
      if (deps.registerWorktree && main.path === root) {
        try {
          await deps.beforeWrite?.()
          registered = await deps.registerWorktree(root, path)
        } catch {
          registered = false
        }
      }
      return { id, path, branch, reference, name: branch, created: true, registered }
    }
    if (sessionId) {
      const cli = await resolveAlmaCli(deps.run, { candidates: deps.candidates?.() })
      if (!cli) throw new AlmaMissing('未找到 Alma CLI，请检查 ALMA_CLI_COMMAND。')
      await deps.beforeWrite?.()
      const latest = await association(id)
      if (latest?.reference !== reference || latest.branch !== branch ||
          await realpath(path) !== path || (await git(path, 'rev-parse', '--absolute-git-dir')).trimEnd() !== id ||
          (await git(path, 'symbolic-ref', 'HEAD')).trimEnd() !== 'refs/heads/' + branch) {
        throw new WorktreeError('工单关联或工作树已变更，请刷新。')
      }
      try {
        await deps.run(cli.command, ['herdr', 'new', '--cwd', path, '--new-workspace', '--agent', 'codex'],
          { timeoutMs: 20_000 })
      } catch {
        throw new WorktreeError('未能确认 Herdr 会话是否已启动，请先检查会话列表。')
      }
    }
    return { id, path, branch, reference, name: branch, created: false }
  })
}

function referenceOf(target: TicketParams): TicketReference {
  return { ref: target.ref, number: target.number }
}

function unsupported<T>(kind: BackendKind, action: string): RpcResult<T> {
  if (kind === 'markdown') {
    return failure(
      ERROR_CODES.capabilityUnsupported,
      '本地工单没有远端链接，无法挂到 worktree。',
    )
  }
  return failure(
    ERROR_CODES.capabilityUnsupported,
    `当前后端（${BACKEND_LABELS[kind]}）不支持${action}。`,
  )
}

function mapError(error: unknown): { readonly code: ErrorCode; readonly message: string } {
  if (error instanceof AlmaMissing) return { code: ERROR_CODES.almaMissing, message: error.message }
  if (error instanceof TrackerError) {
    return { code: error.code, message: error.message }
  }
  if (error instanceof CommandError) {
    const detail = commandFailureDetail(error)
    const prefix = error.kind === 'timeout' ? '创建 worktree 超时' : 'Git worktree 操作失败'
    return { code: ERROR_CODES.worktreeCreateFailed, message: detail ? prefix + '：' + detail : prefix }
  }
  if (error instanceof WorktreeError) {
    return { code: ERROR_CODES.worktreeCreateFailed, message: error.message }
  }
  return { code: ERROR_CODES.internal, message: '创建 worktree 时发生未预期的错误。' }
}

function logResult(
  deps: TicketWorktreeServiceDeps,
  level: 'info' | 'warn',
  kind: BackendKind | undefined,
  action: keyof typeof TICKET_ACTIONS,
  startedAt: number,
  code?: ErrorCode,
): void {
  deps.log(level, LOG_EVENTS.ticket, {
    result: code === undefined ? 'ok' : 'error',
    action: TICKET_ACTIONS[action],
    ...(kind === undefined ? {} : { backend: kind }),
    ...(code === undefined ? {} : { code }),
    durationMs: Math.max(0, deps.now() - startedAt),
  })
}

function failure<T>(code: ErrorCode, message: string): RpcResult<T> {
  return { ok: false, error: { code, message } }
}
