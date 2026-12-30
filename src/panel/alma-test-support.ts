import type { AlmaBridge } from './host.ts'

/** Drive the same request/response path as the installed HTML panel. */
export function stubAlma(
  handle: (method: string, params: unknown) => Promise<unknown>,
): AlmaBridge {
  let receive: (message: unknown) => void
  return {
    locale: 'zh-CN',
    onMessage(listener) { receive = listener },
    postMessage(message) {
      const { id, method, params } = message as { id: string; method: string; params: unknown }
      void handle(method, params).then(
        result => receive({ type: 'response', id, result }),
        error => receive({ type: 'response', id, error: String(error) }),
      )
    },
  }
}

export function memoryStorage(data: Map<string, unknown>) {
  return stubAlma(async (method, params) => {
    const { key, value } = params as { key: string; value: unknown }
    if (method === 'storage.get') return data.get(key)
    if (method === 'storage.set') data.set(key, value)
    return null
  })
}
