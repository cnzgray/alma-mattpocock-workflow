import { createHash, randomUUID } from 'node:crypto'
import { realpathSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, isAbsolute, join } from 'node:path'
import { parseWorktreeListOutput } from '../core/worktree.ts'
import { isRecord } from '../core/json.ts'
import type { CommandRunner } from '../core/ticket.ts'
import { resolveAlmaCli } from './alma-cli.ts'
import type { OrcaWorkerApi } from './orca-types.ts'
import type { WorkspaceCandidate } from './workspace-resolver.ts'

interface AlmaContext {
  readonly chat?: { getActiveThread?(): unknown }
}

interface Candidate extends WorkspaceCandidate {
  readonly projectId: string | null
  readonly stamp: string
}

function validId(id: unknown): id is string {
  return typeof id === 'string' && /^[a-z0-9][a-z0-9_-]{0,254}$/i.test(id)
}

function fingerprint(input: unknown) {
  return createHash('sha256').update(JSON.stringify(input)).digest('hex')
}

function candidate(id: string, path: unknown, projectId: string | null, name?: unknown): Candidate | undefined {
  if (typeof path !== 'string' || !isAbsolute(path) || /[\0\r\n]/.test(path)) return
  try {
    const root = realpathSync(path)
    const stat = statSync(root)
    if (!stat.isDirectory() || root === homedir() || root === '/' ||
        /[/\\]\.(?:alma|orca)[/\\]bots(?:[/\\]|$)/i.test(root) ||
        /[/\\]alma[/\\]workspaces[/\\]default$/i.test(root)) return
    const git = statSync(join(root, '.git'), { throwIfNoEntry: false })
    const config = git?.isDirectory() ? statSync(join(root, '.git', 'config'), { throwIfNoEntry: false }) : undefined
    const stamp = fingerprint([stat.dev, stat.ino, git?.ino, config?.ino, config?.ctimeMs])
    return { id, path: root, name: typeof name === 'string' && name ? name : basename(root),
      project: null, branch: null, projectId, stamp, kind: git ? 'worktree' : 'folder' }
  } catch {
    return
  }
}

function readProject(id: string, raw: unknown): { entries: Candidate[]; multiple: boolean } {
  if (!isRecord(raw) || raw.id !== id || raw.remoteHostId != null || raw.archivedAt != null ||
      raw.isTemporary || raw.isSession) throw new Error('工程不可用')
  const extra: unknown = typeof raw.additionalPaths === 'string'
    ? JSON.parse(raw.additionalPaths || '[]') : raw.additionalPaths ?? []
  if (!Array.isArray(extra) || !extra.every(path => typeof path === 'string')) throw new Error('工程目录无效')
  const entries: Candidate[] = []
  for (const [index, path] of [raw.path, ...extra].entries()) {
    const item = candidate(index ? id + ':' + fingerprint(path) : id, path, id, index ? undefined : raw.name)
    if (item && !entries.some(entry => entry.path === item.path)) entries.push(item)
  }
  return { entries, multiple: extra.length > 0 }
}

/** Alma CLI 的列表只作候选。手选工程在使用前再以 project show 核实本机身份。 */
function catalog(projects: string, herdr: string) {
  const entries = new Map<string, Candidate>()
  for (const line of projects.split('\n')) {
    const match = /^(\S+)  (.+)$/.exec(line)
    if (!match || !validId(match[1])) continue
    const item = candidate(match[1], match[2], match[1])
    if (item) entries.set(item.path, item)
  }
  for (const line of herdr.split('\n')) {
    const match = /^(hc:[\w-]+)  "[^"]*"  (.+)  \d+ chats? \(\d+ free\)$/.exec(line)
    if (!match?.[1] || !match[2]) continue
    const path = match[2].startsWith('~/') ? join(homedir(), match[2].slice(2)) : match[2]
    const item = candidate(match[1], path, null)
    if (item && !entries.has(item.path)) entries.set(item.path, item)
  }
  return [...entries.values()].sort((a, b) => a.id.localeCompare(b.id))
}

/** 每次重新查询当前线程与工程；不会从插件进程 cwd、终端标题或列表顺序猜测。 */
export function createAlmaContext(c: AlmaContext, run: CommandRunner): OrcaWorkerApi['host'] {
  let executable: string | undefined
  let anonymous = randomUUID()
  let previousThread: string | undefined
  async function command(...args: string[]) {
    executable ??= (await resolveAlmaCli(run))?.command
    if (!executable) throw new Error('未找到 Alma CLI')
    return (await run(executable, args, { timeoutMs: 5000 })).stdout
  }
  async function active() {
    try {
      const thread = await c.chat?.getActiveThread?.()
      return isRecord(thread) && validId(thread.id) ? thread.id : undefined
    } catch {
      // Herdr 或无活动对话时部分宿主会拒绝读取线程。
      return undefined
    }
  }
  async function project(id: string) {
    return readProject(id, JSON.parse(await command('project', 'show', id)))
  }
  async function inspect() {
    const thread = await active()
    if (previousThread !== thread) anonymous = randomUUID()
    previousThread = thread
    let binding: unknown = null
    let workspaces: Candidate[] = []
    let workspaceId: string | undefined
    if (thread) {
      try {
        const info: unknown = JSON.parse(await command('thread', 'info', thread, '--json'))
        if (!isRecord(info) || info.id !== thread) throw new Error('无效线程')
        if (validId(info.workspaceId)) {
          binding = info.workspaceId
          const { entries, multiple } = await project(info.workspaceId)
          workspaces = entries
          if (!multiple) workspaceId = entries[0]?.id
        }
      } catch {
        // 线程、临时会话及远程工程无法验证时，只提供显式选择。
        binding = ['unavailable', binding]
      }
    }
    if (!workspaces.length) {
      const [projects, herdr] = await Promise.all([
        command('workspace', 'list').catch(() => ''),
        command('herdr', 'workspaces').catch(() => ''),
      ])
      workspaces = catalog(projects, herdr)
    }
    if (thread !== await active()) throw new Error('聚焦线程已切换')
    const contextKey = fingerprint([thread ?? anonymous, binding, workspaceId, workspaces])
    return { contextKey, workspaces, workspaceId, displayName: '', branch: '' }
  }
  // 仅向固定回环地址登记当前主工程下已经由 Git 创建的目录。绝不请求 Alma 建分支或执行 setup。
  async function register(params: Record<string, unknown>): Promise<boolean> {
    const { root, path, contextKey } = params
    if (typeof root !== 'string' || typeof path !== 'string' || !isAbsolute(path) ||
        !contextKey || realpathSync(path) !== path || realpathSync(root) !== root) return false
    const context = await inspect()
    const parent = context.workspaces[0]
    if (context.contextKey !== contextKey || !parent || !validId(parent.projectId) ||
        context.workspaceId !== parent.projectId || parent.path !== root || context.workspaces.length !== 1) return false
    const base = 'http://127.0.0.1:23001/api/workspaces'
    const options = { redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(4000) } as const
    const response = await fetch(base + '?includeHiddenTemporary=true&includeWorktrees=true&includeArchived=true', options)
    if (!response.ok) return false
    const rows: unknown = await response.json()
    if (!Array.isArray(rows) || !rows.every(isRecord)) return false
    const owners = rows.filter(row => row.id === parent.projectId || row.path === root)
    const owner = owners[0]
    if (owners.length !== 1 || !owner || owner.id !== parent.projectId || owner.path !== root ||
        owner.remoteHostId !== null || owner.archivedAt !== null || owner.isWorktree !== false ||
        owner.isTemporary !== false || owner.isSession !== false) return false
    for (const row of rows) {
      if (typeof row.path !== 'string' || row.path === path) return false
      try {
        if (realpathSync(row.path) === path) return false
      } catch {
        // 已归档目录可能已从磁盘删除，仍已按原始路径检查。
      }
    }
    const listing = await run('git', ['worktree', 'list', '--porcelain', '-z'], { cwd: root, timeoutMs: 3000 })
    const trees = parseWorktreeListOutput(listing.stdout)
    const tree = trees?.find(item => item.path === path)
    if (trees?.[0]?.path !== root || path === root || !tree?.branch ||
        path !== root + '-' + tree.branch.replaceAll('/', '-') || (await inspect()).contextKey !== contextKey) {
      return false
    }
    const result = await fetch(base + '/' + parent.projectId + '/git/worktrees', {
      ...options, method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ existingPath: path }),
    })
    if (!result.ok) return false
    const data: unknown = await result.json()
    return isRecord(data) && data.setupResult === null && data.worktreePath === path &&
      isRecord(data.workspace) && validId(data.workspace.id) && data.workspace.isWorktree === true &&
      data.workspace.parentWorkspaceId === parent.projectId && data.workspace.worktreeBranch === tree.branch
  }
  return {
    has: method => ['workspace.registerWorktree', 'workspace.readContext', 'workspace.list', 'workspace.open', 'workspace.validate'].includes(method),
    async call(method, params) {
      if (method === 'workspace.registerWorktree' && isRecord(params)) return register(params).catch(() => false)
      if (method === 'workspace.readContext') return inspect()
      if (method === 'workspace.list') return { workspaces: (await inspect()).workspaces, truncated: false }
      if ((method === 'workspace.open' || method === 'workspace.validate') && isRecord(params)) {
        const context = await inspect()
        const target = context.workspaces.find(item => item.id === params.workspaceId)
        if (!target || (params.contextKey !== undefined && params.contextKey !== context.contextKey)) {
          throw new Error('工程已切换，请重新选择')
        }
        if (target.projectId) {
          const { entries } = await project(target.projectId)
          if (!entries.some(item => item.id === target.id && item.path === target.path && item.stamp === target.stamp)) {
            throw new Error('工程目录已变更')
          }
        }
        if (method === 'workspace.validate') return true
        if (!target.projectId) throw new Error('该目录未登记为 Alma 工程，请在 Herdr 中定位。')
        return command('ref', 'open', 'alma://project/' + target.projectId)
      }
      throw new Error('不支持的 Alma 工作区操作')
    },
  }
}
