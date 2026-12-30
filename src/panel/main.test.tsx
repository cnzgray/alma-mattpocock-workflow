// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest'

it('ignores stale claims, waits for candidate confirmation, and clears tickets on loss of context', async () => {
  document.body.innerHTML = '<div id="root"></div>'
  let deliver!: (message: unknown) => void
  const claims: { id: string; params: unknown }[] = []
  const reads: unknown[] = []
  window.alma = {
    onMessage(handler) { deliver = handler },
    postMessage(message) {
      const request = message as { method: string; id: string; params: unknown }
      if (request.method === 'workspace.current') {
        claims.push(request)
        return
      }
      if (request.method === 'snapshot.get') reads.push(request.params)
      deliver({ type: 'response', id: request.id, result: null })
    },
  }
  await import('./main.tsx')
  const change = () => deliver({ type: 'event', event: 'workspace.changed' })
  const confirm = (index: number, contextKey: string, root: string | null, candidates: unknown[] = []) =>
    deliver({ type: 'response', id: claims[index]!.id, result: { ok: true, result: { root, contextKey, candidates } } })
  change()
  confirm(1, 'second', null, [
    { id: 'id', name: '<img src=x>', project: 'p', kind: 'project', path: '/second', branch: 'main' },
  ])
  confirm(0, 'first', '/first')
  const button = () => document.querySelector<HTMLButtonElement>('[data-testid="workspace-candidate"]')
  await vi.waitFor(() => expect(button()?.textContent).toContain('<img src=x>'))
  expect(document.querySelector('img')).toBeNull()
  button()!.click()
  expect(claims[2]!.params).toEqual({ force: true, choice: '/second', contextKey: 'second' })
  expect(reads).toEqual([])
  confirm(2, 'second', '/second')
  await vi.waitFor(() => expect(reads).toEqual([{ contextKey: 'second', workspaceRoot: '/second' }]))
  change()
  confirm(3, 'third', null)
  await vi.waitFor(() => expect(document.querySelector('[data-testid="language-menu"]')).toBeNull())
  expect(reads).toHaveLength(1)
  delete window.alma
})
