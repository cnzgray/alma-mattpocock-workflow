English | [简体中文](development.zh-CN.md)

# Development and local verification

Use Node.js 24 and pnpm 12.6.0 at the repository root.

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm run pack:plugin
```

The build inlines React and CSS in the panel HTML and bundles it with the worker into `dist/mattworkflow-<hash>.js` (CommonJS). The build writes the content fingerprint into dist/manifest.json so Alma loads changed code under a fresh path. The smoke check uses a temporary HOME and a mock host to test messages, preference access and disposal. The archive goes to artifacts. CI only checks the build and tests.

For desktop verification run `pnpm run install:plugin`. The installer uses the loopback address on port 23001 or ALMA_PORT and refuses to replace existing plugins. Use disposable projects for list, detail, preference, diagnostic, worktree reuse and stale-request tests. Keep real projects read-only. Test skill installation in isolation because it writes user skill directories.

Create, locate again and explicitly start a session for the same disposable remote ticket. Record worktree and Herdr session counts, paths, clipboard and thread focus at each step. The first two steps together add one worktree and zero sessions. Only the last adds one empty Codex session. Also test project switches, title and label changes and name conflicts.
