// @vitest-environment happy-dom
import { stubAlma } from './alma-test-support.ts'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { LinkOpenDestination } from '../protocol/link-open.ts'
import { click, render, settleWith, setupDom, teardownDom } from './dom-test-support.ts'
import { ExternalLink, isExternalShortcut } from './external-link.tsx'

beforeEach(() => {
  setupDom()
})

afterEach(async () => {
  delete window.alma
  await teardownDom()
})

function stubRequest(
  handler: (input: { url: string; destination: LinkOpenDestination }) => unknown = (input) => ({
    ok: true,
    result: { opened: true, destination: input.destination },
  }),
): ReturnType<typeof vi.fn> {
  const request = vi.fn(async (_name: string, input: unknown) => {
    return handler(input as { url: string; destination: LinkOpenDestination })
  })
  window.alma = stubAlma(request)
  return request
}

function anchor(href: string): HTMLAnchorElement {
  const element = document.querySelector<HTMLAnchorElement>(`a[href="${href}"]`)
  if (element === null) throw new Error(`missing anchor ${href}`)
  return element
}

async function dispatch(
  target: EventTarget,
  type: string,
  init: MouseEventInit = {},
): Promise<MouseEvent> {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, ...init })
  await settleWith(() => {
    target.dispatchEvent(event)
  })
  await settleWith(() => undefined)
  return event
}

describe('isExternalShortcut', () => {
  it('macOS 用 Shift+Cmd，其他平台用 Shift+Ctrl', () => {
    const event = { shiftKey: true, metaKey: true, ctrlKey: false }
    expect(isExternalShortcut(event, true)).toBe(true)
    expect(isExternalShortcut(event, false)).toBe(false)

    const other = { shiftKey: true, metaKey: false, ctrlKey: true }
    expect(isExternalShortcut(other, true)).toBe(false)
    expect(isExternalShortcut(other, false)).toBe(true)

    expect(isExternalShortcut({ shiftKey: false, metaKey: true, ctrlKey: true }, true)).toBe(false)
  })
})

describe('ExternalLink', () => {
  it('默认点击在 Alma 标签页打开', async () => {
    const request = stubRequest()
    await render(<ExternalLink href="https://example.com/issues/18">工单 18</ExternalLink>)

    const event = await dispatch(anchor('https://example.com/issues/18'), 'click')

    expect(event.defaultPrevented).toBe(true)
    expect(request).toHaveBeenCalledWith(
      'link.open',
      { url: 'https://example.com/issues/18', destination: 'alma' },
    )
  })

  it('按 Alma 的修饰键（Shift+Cmd/Ctrl）点击在外部浏览器打开', async () => {
    const request = stubRequest()
    await render(<ExternalLink href="https://example.com/doc">文档</ExternalLink>)

    const event = await dispatch(anchor('https://example.com/doc'), 'click', {
      shiftKey: true,
      metaKey: true,
      ctrlKey: true,
    })

    expect(event.defaultPrevented).toBe(true)
    expect(request).toHaveBeenCalledWith(
      'link.open',
      { url: 'https://example.com/doc', destination: 'external' },
    )
  })

  it('鼠标中键点击在外部浏览器打开（与 Alma 一致）', async () => {
    const request = stubRequest()
    await render(<ExternalLink href="https://example.com/doc">文档</ExternalLink>)

    const event = await dispatch(anchor('https://example.com/doc'), 'auxclick', { button: 1 })

    expect(event.defaultPrevented).toBe(true)
    expect(request).toHaveBeenCalledWith(
      'link.open',
      { url: 'https://example.com/doc', destination: 'external' },
    )
  })

  it('mailto 链接始终走外部打开', async () => {
    const request = stubRequest()
    await render(<ExternalLink href="mailto:dev@example.com">邮件</ExternalLink>)

    await click(anchor('mailto:dev@example.com'))

    expect(request).toHaveBeenCalledWith(
      'link.open',
      { url: 'mailto:dev@example.com', destination: 'external' },
    )
  })

  it('worker 打开失败时显示错误提示，点击别处收起', async () => {
    stubRequest(() => ({
      ok: false,
      error: { code: 'alma-missing', message: '未找到 Alma 命令行' },
    }))
    await render(<ExternalLink href="https://example.com/issues/18">工单 18</ExternalLink>)

    await dispatch(anchor('https://example.com/issues/18'), 'click', { clientX: 40, clientY: 50 })

    const alert = document.querySelector('[data-testid="link-open-error"]')
    expect(alert?.textContent).toBe('未找到 Alma 命令行')

    await dispatch(document, 'pointerdown')
    expect(document.querySelector('[data-testid="link-open-error"]')).toBeNull()
  })
})

it.each(['javascript:alert(1)', 'data:text/html,bad', '//example.com', 'alma://thread/1', 'java\nscript:alert(1)'])(
  'does not create an actionable anchor for %s',
  async href => {
    const request = stubRequest()
    await render(<ExternalLink href={href}>#1</ExternalLink>)
    expect(document.querySelector('a')).toBeNull()
    expect(request).not.toHaveBeenCalled()
  },
)
