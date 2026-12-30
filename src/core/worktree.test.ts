import { describe, expect, it } from 'vitest'

import type { BackendKind } from '../protocol/backend.ts'
import { isTicketReference, parseWorktreeListOutput, worktreeBranchName } from './worktree.ts'

describe('远端工单链接', () => {
  it.each<readonly [string, BackendKind, string, boolean]>([
    ['GitHub.com issue', 'github', 'https://github.com/acme/repo/issues/6', true],
    ['GitHub.com pull', 'github', 'https://github.com/acme/repo/pull/6', true],
    ['自建 GitHub issue', 'github', 'https://github.example.com/acme/repo/issues/6', true],
    ['自建 GitHub pull', 'github', 'https://github.example.com/acme/repo/pull/6', true],
    ['自建 Gitea issue', 'gitea', 'https://git.example.com/acme/repo/issues/6', true],
    ['自建 Gitea pull', 'gitea', 'https://git.example.com/acme/repo/pulls/6', true],
    ['Codeberg issue', 'gitea', 'https://codeberg.org/acme/repo/issues/6', true],
    ['Codeberg pull 路由与站点不一致', 'github', 'https://codeberg.org/acme/repo/pull/6', false],
    ['www 前缀按公开站点识别', 'github', 'https://www.github.com/acme/repo/issues/6', true],
    ['链接后的子路径不影响识别', 'github', 'https://github.com/acme/repo/issues/6/comments', true],
    ['GitLab 自建 issue', 'gitlab', 'https://gitlab.example.com/group/project/-/issues/6', true],
    ['GitLab 自建 MR', 'gitlab', 'https://gitlab.example.com/group/project/-/merge_requests/6', true],
    ['GitLab.com issue', 'gitlab', 'https://gitlab.com/group/project/-/issues/6', true],
    ['链接路由与后端不一致', 'gitea', 'https://github.com/acme/repo/issues/6', false],
    ['公开站点与链接路由不一致', 'gitea', 'https://bitbucket.org/acme/repo/pulls/6', false],
    ['www.linear.app 的 pull 不当作 GitHub', 'github', 'https://www.linear.app/foo/bar/pull/6', false],
    ['查询串与锚点不影响识别', 'github', 'https://github.com/acme/repo/issues/6?foo=1#note', true],
    ['末尾斜杠不影响识别', 'github', 'https://github.com/acme/repo/issues/6/', true],
    ['编号为零', 'github', 'https://github.com/acme/repo/issues/0', false],
    ['带凭据', 'github', 'https://user:pass@github.com/acme/repo/issues/6', false],
    ['非 HTTP(S)', 'github', 'ftp://github.com/acme/repo/issues/6', false],
    ['不是链接', 'github', 'not a url', false],
  ])('%s', (_label, kind, reference, expected) => {
    expect(isTicketReference(reference, kind, 6)).toBe(expected)
  })
})

it('根据标签、编号和标题生成有长度限制的分支', () => {
  expect(worktreeBranchName(6, 'Fix crash on login', 'bug')).toBe('bugfix/6-fix-crash-on-login')
  expect(worktreeBranchName(6, '中文标题', null)).toBe('feat/6')
  expect(worktreeBranchName(6, '--Alma  worktree--', null)).toBe('feat/6-alma-worktree')
  expect(worktreeBranchName(6, 'a'.repeat(50), null)).toBe('feat/6-' + 'a'.repeat(40))
})

it('解析带空格和换行的目录，拒绝不完整的列表', () => {
  expect(parseWorktreeListOutput('worktree /tmp/a b\nc\0branch refs/heads/main\0\0')).toEqual([
    { path: '/tmp/a b\nc', branch: 'main' },
  ])
  expect(parseWorktreeListOutput('worktree /tmp/missing')).toBeUndefined()
})
