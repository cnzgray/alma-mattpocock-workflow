[English](development.md) | 简体中文

# 开发与本机验收

使用 Node.js 24 和 pnpm 12.6.0，在仓库根目录运行以下命令。

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm run pack:plugin
```

构建把 React 和主题内联进面板 HTML，再将 HTML 和 worker 打包成 CommonJS 入口 `dist/mattworkflow-<hash>.js`。构建将内容指纹写入 dist/manifest.json 的入口路径，避免 Alma 重装后沿用旧模块。冒烟测试使用临时 HOME 和模拟宿主，覆盖面板消息、偏好白名单和释放资源。压缩包写入 artifacts。CI 只检查，不安装或发布。

真实验收运行 `pnpm run install:plugin`，默认连接 127.0.0.1 的 23001 端口，可通过 ALMA_PORT 指定端口。先核对现有插件，禁止直接覆盖。在临时工程验证列表、详情、偏好、环境检查、工作树复用和切换线程后的旧请求拒绝。真实工程只读。技能安装会写入用户技能目录，须在隔离环境验证。
