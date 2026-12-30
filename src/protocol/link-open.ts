/**
 * 外链打开协议：面板不直接开浏览器，而是让 worker 按目标打开。
 *
 * - `alma`：导航 Alma 内置浏览器（经 Alma 命令行）；
 * - `external`：用系统默认浏览器打开（不经过 Alma 的站内打开设置）。
 */
export const LINK_OPEN_METHOD = 'link.open'

/** 链接打开的目标位置。 */
export const LINK_OPEN_DESTINATIONS = ['alma', 'external'] as const

/** 打开目标：Alma 内标签页或外部浏览器。 */
export type LinkOpenDestination = (typeof LINK_OPEN_DESTINATIONS)[number]

/** `link.open` 的入参。 */
export interface LinkOpenParams {
  readonly url: string
  readonly destination: LinkOpenDestination
}

/** `link.open` 的结果。 */
export interface LinkOpenResult {
  readonly opened: boolean
  readonly destination: LinkOpenDestination
}
