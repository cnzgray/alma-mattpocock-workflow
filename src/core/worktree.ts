/** Git worktree 的分支与工单关联规则。 */
import type { BackendKind } from '../protocol/backend.ts'

export const WORKTREE_CREATE_TIMEOUT_MS = 120_000
export const WORKTREE_SLUG_LIMIT = 40

/** 分支类型的来源：分类标签。 */
export type WorktreeCategory = 'bug' | 'enhancement' | null

/**
 * 从标题推导 slug：小写化 → 非 ASCII 字母数字统一换成连字符 →
 * 连续连字符折叠 → 截断到 40 字符 → 去掉首尾连字符。
 *
 * 中文等非 ASCII 字符不进入 slug，纯中文标题会得到空串。
 * @param title - 工单标题。
 * @returns 可用于分支名的 slug；没有可用字符时是空串。
 */
export function worktreeSlug(title: string): string {
  const collapsed = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, WORKTREE_SLUG_LIMIT)
  return collapsed.replace(/^-+|-+$/g, '')
}

/**
 * 按仓库约定推导分支名。
 * @param number - 工单编号；必须为正整数。
 * @param title - 工单标题。
 * @param category - 分类标签；`bug` 用 `bugfix`，其余用 `feat`。
 * @returns `<类型>/<票号>` 或 `<类型>/<票号>-<slug>`。
 */
export function worktreeBranchName(
  number: number,
  title: string,
  category: WorktreeCategory,
): string {
  const kind = category === 'bug' ? 'bugfix' : 'feat'
  const slug = worktreeSlug(title)
  return slug.length === 0 ? `${kind}/${String(number)}` : `${kind}/${String(number)}-${slug}`
}

/**
 * 标题的单行形式：去掉换行与多余空白。只用于注释，不参与分支名与工作区名。
 * @param title - 工单标题。
 * @returns 单行标题。
 */
export function worktreeDisplayName(title: string): string {
  return title.replace(/\s+/g, ' ').trim()
}

/** 仅保留可信的远端工单路由；自建站与公开站使用相同的 Git 元数据格式。 */
export function isTicketReference(reference: string, kind: BackendKind, number: number): boolean {
  if (kind === 'markdown' || !Number.isSafeInteger(number) || number <= 0 ||
      /[\x00-\x20\x7f]/.test(reference)) return false
  try {
    const url = new URL(reference)
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return false
    const host = url.hostname.replace(/^www\./, '')
    const known: Record<string, BackendKind> = {
      'github.com': 'github', 'gitlab.com': 'gitlab', 'codeberg.org': 'gitea',
    }
    if (known[host] && known[host] !== kind) return false
    if (['bitbucket.org', 'linear.app', 'dev.azure.com'].includes(host)) return false
    const route = kind === 'gitlab'
      ? /^\/(?:[^/]+\/){2,}-\/(?:issues|merge_requests)\/(\d+)(?:\/|$)/
      : kind === 'github'
        ? /^\/[^/]+\/[^/]+\/(?:issues|pull)\/(\d+)(?:\/|$)/
        : /^\/[^/]+\/[^/]+\/(?:issues|pulls)\/(\d+)(?:\/|$)/
    return route.exec(url.pathname)?.[1] === String(number)
  } catch {
    return false
  }
}

/** --porcelain -z 对含空格、换行及非 ASCII 字符的路径无歧义。 */
export function parseWorktreeListOutput(stdout: string) {
  if (!stdout.endsWith('\0\0')) return undefined
  const records: { path: string; branch: string | null }[] = []
  for (const block of stdout.slice(0, -2).split('\0\0')) {
    const [line, ...fields] = block.split('\0')
    if (!line?.startsWith('worktree ') || line.length === 9) return undefined
    const branch = fields.find(field => field.startsWith('branch refs/heads/'))
    if (!branch && !fields.includes('detached') && !fields.includes('bare')) return undefined
    records.push({ path: line.slice(9), branch: branch?.slice('branch refs/heads/'.length) ?? null })
  }
  return records
}
