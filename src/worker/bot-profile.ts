import type { Project } from './bot-target.ts'

export interface Binding {
  profile: string
  bot: string
  project: Project | null
  setups: { repoId: string; host: string; member: string | null; state: string; path: string }[]
}
