/** Alma HTML panel transport. Keep one receiver per injected bridge across React renders. */
export interface AlmaBridge {
  postMessage(message: unknown): void
  onMessage(listener: (message: unknown) => void): void
  readonly locale?: string
}

declare global {
  interface Window {
    alma?: AlmaBridge
  }
}

type Handler = (payload: unknown) => void
type Finish = (response: { result?: unknown; error?: string }) => void

export function createFrame(bridge: AlmaBridge) {
  const pending = new Map<string, Finish>()
  const events = new Map<string, Set<Handler>>()
  const session = Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
  let sequence = 0

  bridge.onMessage(message => {
    if (!message || typeof message !== 'object' || !('type' in message)) return
    if (message.type === 'event' && 'event' in message && typeof message.event === 'string') {
      const payload = 'payload' in message ? message.payload : undefined
      events.get(message.event)?.forEach(handler => handler(payload))
    }
    if (message.type !== 'response' || !('id' in message) || typeof message.id !== 'string') return
    const finish = pending.get(message.id)
    if ('error' in message && typeof message.error === 'string') finish?.({ error: message.error })
    else if ('result' in message) finish?.({ result: message.result })
  })

  function request(method: string, params: unknown, { timeoutMs = 120_000 } = {}): Promise<unknown> {
    const id = session + '-' + ++sequence
    return new Promise((resolve, reject) => {
      const finish: Finish = ({ result, error }) => {
        pending.delete(id)
        clearTimeout(timer)
        if (error !== undefined) reject(new Error(error))
        else resolve(result)
      }
      const timer = setTimeout(() => finish({ error: method + ' timeout' }), timeoutMs)
      pending.set(id, finish)
      try {
        bridge.postMessage({ type: 'request', id, method, params })
      } catch (error) {
        finish({ error: String(error) })
      }
    })
  }

  function on(event: string, handler: Handler) {
    const listeners = events.get(event) ?? new Set<Handler>()
    events.set(event, listeners)
    listeners.add(handler)
    return { dispose() { listeners.delete(handler) } }
  }

  const storage = {
    get: (key: string) => request('storage.get', { key }, { timeoutMs: 3000 }),
    async set(key: string, value: unknown) {
      await request('storage.set', { key, value }, { timeoutMs: 5000 })
    },
  }
  return {
    plugin: { request, on },
    storage,
    settings: {
      ...storage,
      onDidChange: (listener: (change: { key: string }) => void) =>
        on('settings.changed', change => {
          if (change && typeof change === 'object' && 'key' in change && typeof change.key === 'string') {
            listener({ key: change.key })
          }
        }),
    },
    locale: bridge.locale ?? navigator.language,
    on,
  }
}

const frames = new WeakMap<AlmaBridge, ReturnType<typeof createFrame>>()

export function readFrame() {
  const bridge = typeof window === 'undefined' ? undefined : window.alma
  if (typeof bridge?.postMessage !== 'function' || typeof bridge.onMessage !== 'function') return undefined
  let frame = frames.get(bridge)
  if (!frame) {
    frame = createFrame(bridge)
    frames.set(bridge, frame)
  }
  return frame
}
