[English](development.md) | 简体中文

# 开发与本机验收

使用 Node.js 24 和 pnpm 12.6.0，在仓库根目录运行以下命令。

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm run pack:plugin
pnpm run test:release
```

构建把 React 和主题内联进面板 HTML，再将 HTML 和 worker 打包成 CommonJS 入口 `dist/mattworkflow-<hash>.js`。构建将内容指纹写入 dist/manifest.json 的入口路径，避免 Alma 重装后沿用旧模块。冒烟测试使用临时 HOME 和模拟宿主，覆盖面板消息、偏好白名单和释放资源。压缩包写入 artifacts。普通分支检查和手动运行只验证产物。

真实验收运行 `pnpm run install:plugin`，默认连接 127.0.0.1 的 23001 端口，可通过 ALMA_PORT 指定端口。先核对现有插件，禁止直接覆盖。在临时工程验证列表、详情、偏好、环境检查、工作树复用和切换线程后的旧请求拒绝。真实工程只读。技能安装会写入用户技能目录，须在隔离环境验证。

对同一张临时远端票先后执行创建、重复定位和显式启动。逐次记录 Git 工作树数、Herdr 会话数、工作路径、剪贴板和原线程焦点。前两步共增加一个工作树，均不建会话。最后一步仅增加一个空白 Codex 会话。另测切仓、改标题、改标签和同名冲突。

## 稳定版发布

只在获得发布授权后执行。版本使用三个十进制整数，不加前导零、预发布或构建后缀。示例中的版本需替换为高于当前版本的目标版本。

1. 在最新 `main` 上运行 `pnpm run version:set 0.10.2`，检查 `package.json` 和 `manifest.json`，执行上方全套验证。将版本与代码一起提交并推送到 `main`，等待 CI 通过。
2. 在已验证提交上运行 `git tag -a v0.10.2 -m "MattWorkflow v0.10.2"`，然后只推该标签 `git push origin refs/tags/v0.10.2`。
3. 标签工作流重新测试构建。只有该仓库的标签推送能进入具有写权限的发布任务。任务核对标签对应的源提交已在 main 历史中，验证清单、入口指纹和文件清单，再将安装文件快进到独立的 `dist` 分支。首次提交没有源码父提交。GitHub Release 附带由该分支提交生成的 tar.gz 和 SHA-256 校验文件。
4. 核对 `dist/manifest.json`（即 `dist` 分支根目录的清单）、Release 附件和版本。用 `shasum -a 256 -c 文件名.tar.gz.sha256` 校验压缩包。在独立 Alma 环境按 [GitHub 安装说明](../README.zh-CN.md) 测试首次安装和升级。

旧版本不得覆盖新版本，同版本只允许重试同一提交与同一文件树。若分支已更新但 Release 创建失败，修复外部问题后重跑原标签工作流。若已存在不完整的 Release，先人工核对。修复已发布代码时递增版本，不移动标签或强推。分发测试在隔离的本地 Git 仓库和模拟 GitHub CLI 上运行。
