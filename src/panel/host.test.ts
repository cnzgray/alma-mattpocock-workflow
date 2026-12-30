// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest'
import { createFrame } from './host.ts'
import { createPanelClient } from './transport.ts'

function harness() {
  let deliver!: (message: unknown) => void
  const sent: { id: string; method: string; params: unknown }[] = []
  const frame = createFrame({
    onMessage(listener) { deliver = listener },
    postMessage(message) { sent.push(message as typeof sent[number]) },
  })
  return { deliver, sent, frame }
}

it('isolates panel sessions and pairs concurrent requests by id, ignoring duplicates and invalid replies', async () => {
  const { deliver, sent, frame } = harness()
  const first = frame.plugin.request('snapshot.get', {})
  const second = frame.plugin.request('snapshot.get', {})
  const other = harness()
  const third = other.frame.plugin.request('snapshot.get', {})
  const id = sent[0]!.id
  deliver({ type: 'response', id: other.sent[0]!.id, result: 'foreign' })
  deliver({ type: 'request', id, result: 'incorrect' })
  deliver({ type: 'response', id })
  deliver({ type: 'response', id: sent[1]!.id, result: 2 })
  deliver({ type: 'response', id: sent[1]!.id, result: 0 })
  deliver({ type: 'response', id, result: 1 })
  other.deliver({ type: 'response', id: other.sent[0]!.id, result: 3 })
  await expect(Promise.all([first, second, third])).resolves.toEqual([1, 2, 3])
})

it('retains the originating context on both reads and writes', async () => {
  const send = vi.fn(async (_method: string, _params: unknown) => null)
  const old = createPanelClient(send, 'old')
  const current = createPanelClient(send, 'current')
  await current.get('/repo')
  await old.deleteTicket('/repo', '#1', 1)
  expect(send.mock.calls).toEqual([
    ['snapshot.get', { workspaceRoot: '/repo', contextKey: 'current' }],
    ['ticket.delete', expect.objectContaining({ workspaceRoot: '/repo', contextKey: 'old' })],
  ])
})

it('expires pending calls and unsubscribes listeners', async () => {
  vi.useFakeTimers()
  try {
    const { deliver, frame } = harness()
    const changed = vi.fn()
    const sub = frame.on('workspace.changed', changed)
    deliver({ type: 'event', event: 'workspace.changed', payload: 1 })
    sub.dispose()
    deliver({ type: 'event', event: 'workspace.changed', payload: 2 })
    expect(changed.mock.calls).toEqual([[1]])
    const expired = expect(frame.plugin.request('test', {}, { timeoutMs: 10 })).rejects.toThrow('timeout')
    await vi.advanceTimersByTimeAsync(10)
    await expired
  } finally {
    vi.useRealTimers()
  }
})
