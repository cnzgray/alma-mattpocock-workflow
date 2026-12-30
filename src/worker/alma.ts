import { isRecord } from '../core/json.ts'
import { createAlmaContext } from './alma-context.ts'
import register from './main.ts'
import type { OrcaDisposable, OrcaPanelRequestHandler, OrcaWorkerApi, OrcaWorkerStorage } from './orca-types.ts'
import { createCommandRunner } from './subprocess-runner.ts'

declare const PANEL_HTML: string
type Disposable = OrcaDisposable
interface Panel extends Disposable {
  toggle(): void
  postMessage(message: unknown): void
  onMessage(callback: (message: unknown) => Promise<void>): Disposable
}
interface Context {
  chat: { getActiveThread(): Promise<unknown> }
  ui: {
    createPanel(options: { id: string; title: string; icon: string; html: string }): Panel
    createToolbarButton(options: { id: string; tooltip: string; icon: string; onClick(): void }): Disposable
  }
  commands: { register(id: string, handler: () => unknown): Disposable }
  events: { on(name: string, handler: () => void): Disposable }
  settings: { get(key: string): unknown }
  storage: { local: OrcaWorkerStorage }
  logger: { info(message: string): void }
}

const icon = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 21V4h15l-4 5 4 5H4"/></svg>'

/** Only registered panel methods are reachable from the webview. */
export function activate(c: Context) {
  const host = createAlmaContext(c, createCommandRunner())
  const storage = c.storage.local
  const panel = c.ui.createPanel({ id: 'tickets', title: 'MattWorkflow', html: PANEL_HTML, icon })
  const resources: Disposable[] = [panel]
  const handlers = new Map<string, OrcaPanelRequestHandler>()
  const controller = new AbortController()
  const api: OrcaWorkerApi = {
    api: { major: 1, minor: 0 },
    grantedCapabilities: host.has('agents.list') ? ['agent:read'] : [],
    log: message => c.logger.info(message),
    storage,
    host: {
      has: method => host.has(method),
      async call(method, params, options) {
        if (method === 'settings.get') return { settings: { skillCommand: await c.settings.get('skillCommand') } }
        if (isRecord(params) && typeof params.key === 'string') {
          if (method === 'storage.get') return { value: await storage.get(params.key) }
          if (method === 'storage.set') return storage.set(params.key, params.value)
        }
        return host.call(method, params, options)
      },
    },
    commands: {
      register(id, handler) {
        const item = c.commands.register(id, () => handler(undefined, {signal: controller.signal}))
        resources.push(item)
        return item
      },
    },
    events: {
      on(event, handler) {
        const item = c.events.on('thread.activated', () => {
          void handler(undefined)
          panel.postMessage({type: 'event', event})
        })
        resources.push(item)
        return item
      },
    },
    panels: {
      handle(name, handler) {
        handlers.set(name, handler)
        return { dispose() { handlers.delete(name) } }
      },
      post(event, payload) { panel.postMessage({type: 'event', event, payload}) },
    },
  }
  async function request(method: string, params: unknown) {
    if (method === 'storage.get' || method === 'storage.set') {
      if (!isRecord(params) || (params.key !== 'language' && params.key !== 'view-preferences')) {
        throw new Error('无效偏好键')
      }
      if (method === 'storage.get') return (await storage.get(params.key)) ?? null
      await storage.set(params.key, params.value)
      return null
    }
    const handler = handlers.get(method)
    if (!handler) throw new Error('未知面板请求')
    return handler(params, {
      panel: { id: 'tickets', surface: 'panel', contributionId: 'tickets' },
      signal: controller.signal,
    })
  }
  function dispose() {
    controller.abort()
    handlers.clear()
    for (const item of resources.splice(0).reverse()) item?.dispose()
  }
  try {
    register(api)
    resources.push(panel.onMessage(async message => {
      if (!isRecord(message) || message.type !== 'request' || typeof message.id !== 'string'
        || typeof message.method !== 'string' || controller.signal.aborted) return
      const { id, method, params } = message
      try {
        const result = await request(method, params)
        if (!controller.signal.aborted) panel.postMessage({type:'response', id, result})
      } catch (error) {
        if (!controller.signal.aborted) panel.postMessage({type:'response', id,
          error: error instanceof Error ? error.message : '面板请求失败'})
      }
    }))
    resources.push(c.ui.createToolbarButton({ id: 'tickets', tooltip: 'MattWorkflow', icon,
      onClick: () => panel.toggle() }))
    return { dispose }
  } catch (error) {
    dispose()
    throw error
  }
}
