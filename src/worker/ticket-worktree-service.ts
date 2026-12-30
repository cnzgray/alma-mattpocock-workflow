/** Git 创建并去重，工单关联保存在 worktree 的 Git 私有目录中。 */
import { lstat, readFile, realpath, writeFile } from 'node:fs/promises'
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
   * @param method - 只支持 `ticket.worktree`。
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
      if (method !== RPC_METHODS.ticketWorktree) {
        return Promise.resolve(failure(ERROR_CODES.unknownMethod, `未知方法：${method}`))
      }
      return createWorktree(deps, params)
    },
  }
}

async function createWorktree(
  deps: TicketWorktreeServiceDeps,
  params: unknown,
): Promise<RpcResult<TicketWorktreeResult>> {
  const target = readTicketParams(params)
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
    const cli = await resolveAlmaCli(deps.run, { candidates: deps.candidates?.() })
    if (!cli) return failure(ERROR_CODES.almaMissing, '未找到 Alma CLI，请检查 ALMA_CLI_COMMAND。')
    const branch = worktreeBranchName(detail.number, detail.title, categorize(detail.labels, TRACKER_LABELS))
    const result = await checkout(deps, target.workspaceRoot, branch, detail.url, detail.title)
    await deps.beforeWrite?.()
    try {
      // 无 task 的 new 只打开等待输入的会话。工单正文、标题和链接均不送入对话。
      await deps.run(cli.command, ['herdr', 'new', '--cwd', result.path, '--new-workspace', '--agent', 'codex'],
        { timeoutMs: 20_000 })
    } catch {
      throw new WorktreeError('worktree 已就绪，Herdr 打开失败，请手动打开：' + result.path)
    }
    logResult(deps, 'info', kind, 'worktree', startedAt)
    return { ok: true, result }
  } catch (error) {
    const mapped = mapError(error)
    logResult(deps, 'warn', kind, 'worktree', startedAt, mapped.code)
    return failure(mapped.code, mapped.message)
  }
}

class WorktreeError extends Error {}

async function checkout(deps: TicketWorktreeServiceDeps, root: string, branch: string,
  reference: string, title: string): Promise<TicketWorktreeResult> {
  const git = async (cwd: string, ...args: string[]) =>
    (await deps.run('git', args, { cwd, timeoutMs: WORKTREE_CREATE_TIMEOUT_MS })).stdout
  const common = async (cwd: string) =>
    realpath((await git(cwd, 'rev-parse', '--path-format=absolute', '--git-common-dir')).trimEnd())
  const repository = await common(root)
  const list = parseWorktreeListOutput(await git(root, 'worktree', 'list', '--porcelain', '-z'))
  const main = list?.[0]
  if (!main || !list.some(item => item.path === root)) {
    throw new WorktreeError('请在本地 Git 工作区根目录创建 worktree。')
  }
  const matches = list.filter(item => item.branch === branch)
  if (matches.length > 1) throw new WorktreeError('同一分支对应多个目录，请先检查 Git 工作区。')
  const existing = matches[0]
  const path = existing?.path ?? main.path + '-' + branch.replaceAll('/', '-')
  if (!existing) {
    const refs = (await git(root, 'for-each-ref', '--format=%(refname)',
      'refs/heads/' + branch, 'refs/remotes/origin/HEAD', 'refs/heads/main', 'refs/heads/master')).split('\n')
    const base = ['refs/remotes/origin/HEAD', 'refs/heads/main', 'refs/heads/master']
      .find(ref => refs.includes(ref)) ?? 'HEAD'
    const args = refs.includes('refs/heads/' + branch)
      ? [path, branch] : ['--no-track', '-b', branch, path, base]
    await deps.beforeWrite?.()
    await git(root, '-c', 'core.hooksPath=/dev/null', 'worktree', 'add', ...args)
  }
  if (await realpath(path) !== path || await common(path) !== repository ||
      (await git(path, 'symbolic-ref', 'HEAD')).trimEnd() !== 'refs/heads/' + branch) {
    throw new WorktreeError('工作区或分支已变更，请刷新。')
  }
  const gitDir = await realpath((await git(path, 'rev-parse', '--absolute-git-dir')).trimEnd())
  if (gitDir !== repository && dirname(gitDir) !== join(repository, 'worktrees')) {
    throw new WorktreeError('Git 工作区元数据位置无效。')
  }
  const file = join(gitDir, 'mattworkflow-ticket.json')
  const metadata = { branch, reference, title: worktreeDisplayName(title) }
  await deps.beforeWrite?.()
  try {
    await writeFile(file, JSON.stringify(metadata) + '\n', { flag: 'wx' })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw new WorktreeError('保存工单关联失败：' + path)
    const stat = await lstat(file)
    if (!stat.isFile() || stat.size > 1024 * 1024) throw new WorktreeError('工单关联文件无效。')
    const saved: unknown = JSON.parse(await readFile(file, 'utf8'))
    if (!isRecord(saved) || saved.reference !== reference || saved.branch !== branch) {
      throw new WorktreeError('工作区已有其他工单关联，请手动检查：' + path)
    }
  }
  return { id: gitDir, path, branch, reference, name: branch, created: !existing }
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
