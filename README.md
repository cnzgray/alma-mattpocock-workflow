English | [简体中文](README.zh-CN.md)

# alma-mattpocock-workflow

An Alma plugin that runs the [mattpocock/skills](https://github.com/mattpocock/skills) workflow as a
ticket panel in the right sidebar.

Ticket triage rules, triage labels, prompt gestures and workflow help all live in this repository.

## Install from GitHub

In Alma Desktop open **Settings → Plugins**, choose the GitHub installation option, paste the full address below and enable MattWorkflow.

```text
https://github.com/cnzgray/alma-mattpocock-workflow/tree/dist
```

In an existing conversation, click the flag in the composer toolbar. The dock shows tickets for the current project. Review the source and permissions before enabling access to project files, Git and tracker CLIs.

Keep `/tree/dist` in the URL. That branch contains the ready-to-install plugin. The repository home points to source code. Release assets are for manual extraction and checksum verification. GitHub installation requires no local build. If only the source branch is available, use the local build below.

### Check for updates

**Compare the [latest stable GitHub Release](https://github.com/cnzgray/alma-mattpocock-workflow/releases/latest) with the version in Alma’s plugin settings.** If the installed version is the same or newer, you can keep it.

Alma Desktop 0.4.3204 can lose the GitHub update source after restarting or refreshing the plugin list. The update check may return no results, and an update may fail with `No update source`. Disabling and re-enabling the plugin or installing over the same ID did not restore the source in testing. Local directory installations also lack a GitHub update URL and remain usable.

### Migrate a local installation or restore the update source

Use these steps if a newer GitHub release is available but Alma cannot update, or if you want to switch from a local installation to GitHub.

1. Record **`skillCommand`** in plugin settings, the enabled state, language, view and selected project. Quit Alma and back up the original plugin directory and Alma data, including `plugin-storage/alma-mattpocock-workflow/storage.json`. Keep the current installation if you cannot verify that the backup is recoverable.
2. Reopen Alma, uninstall MattWorkflow in **Settings → Plugins**, then install using the full `/tree/dist` URL above. Check the source, version and permissions before enabling it.
3. Restore `skillCommand` in plugin settings and check the language, view and project in the panel. In an isolated test on 0.4.3204, preferences in `storage.json` survived reinstallation, but plugin settings were cleared. Back up both before uninstalling.

## Local installation from source

Use Alma Desktop 0.4.3202 or later, Git, Node.js 24 and pnpm 12.6.0. Start Alma and run these commands at the repository root.

```sh
pnpm install --frozen-lockfile
pnpm run install:plugin
```

Click the flag in an existing conversation's composer to open the dock. The installer enables dist via Alma's loopback API and stops if the same plugin already exists. Disable or uninstall it in Alma settings. See the [development guide](docs/development.md) for isolated checks.

## Workspace and actions

The worker resolves the active thread's workspaceId against local projects. Pick a directory for multi-root projects. If a Bot DM or Herdr session lacks a reliable binding, select a verified candidate before loading tickets. Changing threads triggers a new check. The plugin does not read the previous host's Bot database.

The panel exchanges messages through Alma and stores view preferences by repository. Links navigate the in-app browser via `alma iab goto`. Shift+Cmd-click (Shift+Ctrl elsewhere) opens the system browser. Switch between English and Chinese in the panel.

Install mattwf-bug and mattwf-feature explicitly in Environment Check. Set skillCommand to claude, omp or codex to match your client. Without a reliable agent signal, auto uses the last remembered style or the Claude default. Paste and send copied prompts yourself.

## Ticket worktrees

1. Click **Create worktree** on an eligible remote ticket. The plugin looks for a matching ticket URL in the current repository first, so changing the title or labels preserves the association. It creates a branch and directory only when needed. Inspect conflicting unlinked branches or directories before trying again.
2. Check the branch, path and ticket link. Click **Copy path** if needed. Creating or locating a worktree leaves your clipboard and current thread alone and starts no agent.
3. To work in that directory, click **New Herdr session (Codex)**. The plugin rechecks the project, ticket and worktree before starting an empty session. Each explicit request can create another session. Check the path if Codex asks for trust. The plugin sends no ticket content and never accepts trust prompts for you.

Only newly created worktrees are eligible for registration as Alma child projects. The active local parent must match the Git root, with no conflicting or archived path. The plugin registers the verified directory using `existingPath` to avoid branch setup scripts. If verification or registration fails, the Git path remains usable. Locating an existing worktree never restores archived projects. Registration leaves the current thread unchanged. Find the worktree under its parent in the project picker at the lower left of the composer.

The association lives in `mattworkflow-ticket.json` inside the worktree’s Git metadata directory. New branches use `origin/HEAD`, `main`, `master` or `HEAD` in that order.

## Views

- **List**: reads the tickets of the current workspace, classifies them as "ready / blocked / other
  open / closed", and supports status filters and multi-key sorting. Below the toolbar are two people
  toggles, "Assigned to me" and "Created by me", which combine with the status filter (both on means
  the union). The list switches between a **flat** layout (default) and a **tree** layout: the tree
  layout indents child tickets under their parent, and a parent row can collapse its whole subtree and
  shows its visible child count. When a parent is filtered out or not loaded yet, the child moves to
  the top level and shows a parent-reference badge. The tree layout uses native sub-issues on GitHub,
  work-item hierarchy on GitLab, the `Parent:` line in local Markdown, and the first-line `Part of
  #number` convention in Gitea (parsed from the list response without extra requests). Every ticket
  gets skill-action badges; "Copy prompt" puts gestures such as `/implement #40` on the clipboard.
  Clicking a ticket number copies that ticket's page URL on the code-hosting service (local Markdown
  has no remote link, so its number stays plain text); clicking the title still opens the detail.
  Hovering the row content opens a preview with every label, the people, absolute times, blockers,
  the parent, and a plain-text excerpt plus comment count (both ride in the list snapshot, with no
  extra request). A remote ticket that can be started also gets a "Create worktree" action that
  creates or locates a linked Git worktree. The toolbar's "Row details" icon opens four
  row-display
  toggles — author, created time, updated time, assignees — with author and created time on by
  default. Assignees are plain remote logins (at most two, then `+N`). The time area no longer
  depends on the author, so local Markdown rows now show "Created X" by default; turn off "Created
  time" per repository to restore the old rows.
- **Overview**: pressure at a glance (size / blocking / staleness), key numbers, status and category
  composition, and the tickets to look at first.
- **Detail**: timeline, fields and native blocking relations for one ticket. The header can refresh
  manually: it re-reads the ticket and syncs the list snapshot without going back to the list. When
  blocked, the "Blocked N" badge expands into blocker rows with ref, title and state; opening one
  shows that ticket, and Back first returns to the blocked ticket before returning to the list.
  Backends without dependency edges keep the badge read-only.
- **Environment check**: checks the main directory, backend selection, Alma CLI, CLI install and
  login, repository reachability, workspace initialization, the local ticket directory and the skills
  the panel uses. Every failure comes with an executable remedy.
- **Workflow help**: intake and triage state machines, feature chain, bug chain, interview vs. diagram,
  and the review / PR flow after implementation.

## Ticket backends

The backend is selected from the `origin` remote. All four share one set of triage rules and prompts:

- `github.com` → GitHub (`gh`)
- `gitlab.com`, or a self-hosted instance where `glab` is logged in → GitLab (`glab`), nested groups
  supported
- A self-hosted Gitea instance where `tea` is logged in → Gitea (`tea`)
- Everything else → local Markdown (`.scratch/<feature>/issues/*.md`)

Remote backends include each ticket's assignee logins and the signed-in user in the list snapshot:
GitHub fetches `viewer.login` and `assignees[].login` in the same GraphQL query; GitLab / Gitea list
responses already carry assignees, plus one separate identity lookup. Local Markdown has no creators
or assignees, so the people-filter row is not shown.

The local snapshot store (`~/.alma-mattpocock-workflow/cache/`) keeps one directory per cache key:
each write stores the signed-in user and each ticket's assignees, committing in the order
"ticket files → change log → meta". Its format version is now 4; entries of older versions are
treated as no cache, so the first open after upgrading does one full refetch. When the identity
lookup fails transiently, the last known identity for the same repository is kept, so one hiccup
does not make the people-filter row disappear.

Remote backends also include each ticket's page URL in the list snapshot: GitHub takes the GraphQL
`url`, GitLab takes `web_url`, and Gitea takes `html_url`. The backend supplies it verbatim so the
panel never assembles addresses itself (self-hosted instances under a subpath stay correct). Clicking
a ticket number in the list copies that URL; clicking the title still opens the detail. Local Markdown
has no remote link, so its number stays plain text and behaves as before. Old cached tickets without
the link field are treated as having no link and fill in after a refresh.

Parent-child relations are taken according to backend capability and are used only for list layout;
they do not change verdicts, statistics or write operations:

| Backend | Source | Notes |
|---|---|---|
| GitHub | Native sub-issues | The list query also fetches parents; cross-repository parents keep `owner/name#number` and are never matched to a same-numbered ticket |
| GitLab | Work-item hierarchy | Tasks under an issue use `#iid`; epics keep only an `&iid` reference and get no epic row; if the hierarchy query fails the tree layout is disabled and a refresh retries |
| Gitea | First-line `Part of` convention | No native child tickets; `/to-tickets` puts `Part of #number` on the first non-empty line of each ticket, parsed from the list response with no extra request; malformed lines count as no parent |
| Local Markdown | `Parent:` convention | Only tickets in the same feature; see below |

Gitea reads only a standalone `Part of #<spec>` on the first non-empty line: a line elsewhere,
quote/heading prefixes or extra text, a cross-repository reference or a self-reference counts as no
parent. The task list in the spec body is not parsed, and `Blocked by:` lines stay independent, so
blocking never becomes a parent. The capability is `convention`.

The front matter of a local Markdown ticket body (before `## Comments`) supports these lines:

```
Status: ready-for-agent
Blocked by: 01, 03
Parent: 01
```

`Parent:` takes the first number and points to another ticket in the same feature directory; a
pointer to a missing ticket, to itself or across features counts as no parent. A `Parent:` inside a
comment does not change the hierarchy. Incremental refreshes also read the parent files referenced
by changed tickets, so changing only a child file never loses its parent.

## License and origin

[MIT](LICENSE) · [Source snapshot](SOURCE.md)
