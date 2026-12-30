[English](README.md) | 简体中文

# skills

插件内置两个入池技能。用户在面板点击「安装入池技能」后，插件将生成的正文写入以下技能目录。

- `~/.claude/skills`
- `~/.codex/skills`
- `~/.agents/skills`

只写已经存在的目录。遇到符号链接或已有不同内容的技能文件时，会跳过该项并报告原因。

| 技能            | 作用                                   |
| --------------- | -------------------------------------- |
| `mattwf-bug`    | 把缺陷报告写成原始工单，只建票不定性   |
| `mattwf-feature`| 把需求写成原始工单，只建票不访谈       |

正文由 `src/worker/workflow-skills.ts` 从 `src/protocol/flow.ts` 的流程定义与
`src/protocol/labels.ts` 的标签映射生成，`workflow-skills.test.ts` 会检查仓库里的
`SKILL.md` 与生成结果一致，改了流程定义要重新生成这两个文件。

建票后，agent 回读工单并核对内容和标签。验收通过只返回链接或本地路径，需手动补图时注明。

技能正文固定用英文：它们是提示词内容，不是界面文案，不跟随面板的 `language` 设置。
