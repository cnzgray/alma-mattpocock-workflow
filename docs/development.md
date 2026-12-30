English | [简体中文](development.zh-CN.md)

# Development and local verification

Use Node.js 24 and pnpm 12.6.0 at the repository root.

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm run pack:plugin
pnpm run test:release
```

The build inlines React and CSS in the panel HTML and bundles it with the worker into `dist/mattworkflow-<hash>.js` (CommonJS). The build writes the content fingerprint into dist/manifest.json so Alma loads changed code under a fresh path. The smoke check uses a temporary HOME and a mock host to test messages, preference access and disposal. The archive goes to artifacts. Branch checks and manual runs only verify artifacts.

For desktop verification run `pnpm run install:plugin`. The installer uses the loopback address on port 23001 or ALMA_PORT and refuses to replace existing plugins. Use disposable projects for list, detail, preference, diagnostic, worktree reuse and stale-request tests. Keep real projects read-only. Test skill installation in isolation because it writes user skill directories.

Create, locate again and explicitly start a session for the same disposable remote ticket. Record worktree and Herdr session counts, paths, clipboard and thread focus at each step. The first two steps together add one worktree and zero sessions. Only the last adds one empty Codex session. Also test project switches, title and label changes and name conflicts.

## Stable releases

Publish only with release authorization. Use three decimal integers without leading zeros, prerelease labels or build suffixes. Replace the example version with a version higher than the current one.

1. On updated `main`, run `pnpm run version:set 0.10.2`. Review both `package.json` and `manifest.json`, then run all checks above. Commit and push the version with its source to `main` and wait for CI.
2. On the verified commit run `git tag -a v0.10.2 -m "MattWorkflow v0.10.2"`, then push only that tag with `git push origin refs/tags/v0.10.2`.
3. Tag verification repeats the tests and build. Only a tag push in this repository can enter the write-enabled publishing job. It checks that the tagged commit belongs to main history and verifies the manifest, entry fingerprint and file allowlist. The independent `dist` branch advances by fast-forward. Its first commit has no source parent. GitHub Release assets include a tar.gz generated from the distribution commit and a SHA-256 checksum.
4. Check the root manifest on the `dist` branch, release assets and version. Run `shasum -a 256 -c filename.tar.gz.sha256` to verify the archive. Test fresh installation and updates in an isolated Alma environment using the [GitHub installation steps](../README.md).

Older versions cannot replace newer ones. A same-version retry requires the identical source commit and installation tree. If the branch advanced but Release creation failed, resolve the external problem and rerun the original tag workflow. Inspect incomplete existing releases manually. Ship corrections under a higher version without moving tags or force-pushing. The distribution tests use a temporary local Git repository and a simulated GitHub CLI.
