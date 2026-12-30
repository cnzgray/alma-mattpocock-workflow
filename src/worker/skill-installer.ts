/**
 * 把入池技能装进 agent 的技能目录。
 *
 * Alma 插件不能注册运行时技能，只能把技能写成文件放进 agent 会扫描的目录。
 * 这是用户机器上的文件写入，因此只在用户显式触发安装动作时才执行。
 */
import { lstat, mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

import { createWorkflowSkills, renderSkillFile } from './workflow-skills.ts'
import { providerSkillDirectories } from './skill-catalog.ts'

/** 一次安装的结果。 */
export interface SkillInstallResult {
  /** 检测到的目标目录：已存在的 provider 技能目录。 */
  readonly targets: readonly string[]
  /** 写入成功的技能与目录。 */
  readonly installed: readonly { readonly skill: string; readonly directory: string }[]
  /** 写入失败的技能与目录，以及原因。 */
  readonly failed: readonly {
    readonly skill: string
    readonly directory: string
    readonly reason: string
  }[]
}

/** 安装动作的选项。 */
export interface SkillInstallOptions {
  /** 目标目录；不给时用检测到的 provider 技能目录。测试用它指定临时目录。 */
  readonly targets?: readonly string[]
}

/**
 * 把入池技能复制进检测到的 provider 技能目录。
 *
 * 只写已经存在的目录：凭空造一个 `~/.codex/skills` 不会让任何 agent 认它，
 * 反而留下用户不认得的空目录。
 * @param options - 目标目录覆盖。
 * @returns 安装结果。
 */
export async function installPoolSkills(options: SkillInstallOptions = {}): Promise<SkillInstallResult> {
  const targets =
    options.targets === undefined ? await existingProviderDirectories() : options.targets
  const installed: { skill: string; directory: string }[] = []
  const failed: { skill: string; directory: string; reason: string }[] = []

  for (const directory of targets) {
    for (const definition of createWorkflowSkills()) {
      const skill = definition.name
      try {
        await installSkill(directory, skill, renderSkillFile(definition))
        installed.push({ skill, directory })
      } catch (error) {
        failed.push({
          skill,
          directory,
          reason: error instanceof Error ? error.message : String(error),
        })
      }
    }
  }

  return { targets, installed, failed }
}

/** 不跟随技能目录或文件链接，不覆盖用户改过的文件。 */
async function installSkill(target: string, skill: string, content: string): Promise<void> {
  if (!(await lstat(target)).isDirectory()) throw new Error('技能根目录无效')
  const directory = join(target, skill)
  try {
    await mkdir(directory)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
  }
  if (!(await lstat(directory)).isDirectory()) throw new Error('技能目录无效')
  const file = join(directory, 'SKILL.md')
  try {
    await writeFile(file, content, { flag: 'wx' })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
    if (!(await lstat(file)).isFile() || await readFile(file, 'utf8') !== content) {
      throw new Error('已有不同的技能文件，请手动检查后重试')
    }
  }
}

/** 已经存在的 provider 技能目录。 */
async function existingProviderDirectories(): Promise<readonly string[]> {
  let home: string
  try {
    home = homedir()
  } catch {
    return []
  }
  if (home.length === 0) return []

  const existing: string[] = []
  for (const directory of providerSkillDirectories(home)) {
    if (await isDirectory(directory)) existing.push(directory)
  }
  return existing
}

/** 路径存在且是目录时为 true。 */
async function isDirectory(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isDirectory()
  } catch {
    return false
  }
}
