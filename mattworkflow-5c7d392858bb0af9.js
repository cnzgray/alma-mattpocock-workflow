"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/worker/alma.ts
var alma_exports = {};
__export(alma_exports, {
  activate: () => activate2
});
module.exports = __toCommonJS(alma_exports);

// src/core/json.ts
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// src/worker/alma-context.ts
var import_node_crypto = require("node:crypto");
var import_node_fs = require("node:fs");
var import_node_os2 = require("node:os");
var import_node_path2 = require("node:path");

// src/core/worktree.ts
var WORKTREE_CREATE_TIMEOUT_MS = 12e4;
var WORKTREE_SLUG_LIMIT = 40;
function worktreeSlug(title) {
  const collapsed = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/-+/g, "-").slice(0, WORKTREE_SLUG_LIMIT);
  return collapsed.replace(/^-+|-+$/g, "");
}
function worktreeBranchName(number, title, category) {
  const kind = category === "bug" ? "bugfix" : "feat";
  const slug = worktreeSlug(title);
  return slug.length === 0 ? `${kind}/${String(number)}` : `${kind}/${String(number)}-${slug}`;
}
function worktreeDisplayName(title) {
  return title.replace(/\s+/g, " ").trim();
}
function isTicketReference(reference, kind, number) {
  if (kind === "markdown" || !Number.isSafeInteger(number) || number <= 0 || /[\x00-\x20\x7f]/.test(reference)) return false;
  try {
    const url = new URL(reference);
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) return false;
    const host = url.hostname.replace(/^www\./, "");
    const known = {
      "github.com": "github",
      "gitlab.com": "gitlab",
      "codeberg.org": "gitea"
    };
    if (known[host] && known[host] !== kind) return false;
    if (["bitbucket.org", "linear.app", "dev.azure.com"].includes(host)) return false;
    const route = kind === "gitlab" ? /^\/(?:[^/]+\/){2,}-\/(?:issues|merge_requests)\/(\d+)(?:\/|$)/ : kind === "github" ? /^\/[^/]+\/[^/]+\/(?:issues|pull)\/(\d+)(?:\/|$)/ : /^\/[^/]+\/[^/]+\/(?:issues|pulls)\/(\d+)(?:\/|$)/;
    return route.exec(url.pathname)?.[1] === String(number);
  } catch {
    return false;
  }
}
function parseWorktreeListOutput(stdout) {
  if (!stdout.endsWith("\0\0")) return void 0;
  const records = [];
  for (const block of stdout.slice(0, -2).split("\0\0")) {
    const [line, ...fields] = block.split("\0");
    if (!line?.startsWith("worktree ") || line.length === 9) return void 0;
    const branch = fields.find((field) => field.startsWith("branch refs/heads/"));
    if (!branch && !fields.includes("detached") && !fields.includes("bare")) return void 0;
    records.push({ path: line.slice(9), branch: branch?.slice("branch refs/heads/".length) ?? null });
  }
  return records;
}

// src/core/alma-cli.ts
var import_node_os = require("node:os");
var import_node_path = require("node:path");
var ALMA_VERSION_TIMEOUT_MS = 5e3;
function almaCliCandidates(env) {
  const configured = env.ALMA_CLI_COMMAND?.trim();
  return [.../* @__PURE__ */ new Set([
    ...configured && (0, import_node_path.isAbsolute)(configured) ? [configured] : [],
    "alma",
    (0, import_node_path.join)((0, import_node_os.homedir)(), ".local", "bin", "alma"),
    "/opt/homebrew/bin/alma",
    "/usr/local/bin/alma"
  ])];
}
function parseAlmaVersion(stdout) {
  const line = stdout.trim().split("\n")[0];
  return line && /^alma\s+v?\d+\.\d+\.\d+\b/i.test(line) ? line : void 0;
}

// src/worker/alma-cli.ts
async function resolveAlmaCli(run, options = {}) {
  const candidates = options.candidates ?? almaCliCandidates(process.env);
  for (const command of candidates) {
    try {
      const output = await run(command, ["--version"], {
        ...options.cwd === void 0 ? {} : { cwd: options.cwd },
        timeoutMs: ALMA_VERSION_TIMEOUT_MS
      });
      const version = parseAlmaVersion(output.stdout);
      if (version === void 0) continue;
      return {
        command,
        ...output.executable === void 0 ? {} : { executable: output.executable },
        version
      };
    } catch {
    }
  }
  return void 0;
}

// src/worker/alma-context.ts
function validId(id) {
  return typeof id === "string" && /^[a-z0-9][a-z0-9_-]{0,254}$/i.test(id);
}
function fingerprint(input) {
  return (0, import_node_crypto.createHash)("sha256").update(JSON.stringify(input)).digest("hex");
}
function candidate(id, path, projectId, name) {
  if (typeof path !== "string" || !(0, import_node_path2.isAbsolute)(path) || /[\0\r\n]/.test(path)) return;
  try {
    const root = (0, import_node_fs.realpathSync)(path);
    const stat8 = (0, import_node_fs.statSync)(root);
    if (!stat8.isDirectory() || root === (0, import_node_os2.homedir)() || root === "/" || /[/\\]\.(?:alma|orca)[/\\]bots(?:[/\\]|$)/i.test(root) || /[/\\]alma[/\\]workspaces[/\\]default$/i.test(root)) return;
    const git = (0, import_node_fs.statSync)((0, import_node_path2.join)(root, ".git"), { throwIfNoEntry: false });
    const config = git?.isDirectory() ? (0, import_node_fs.statSync)((0, import_node_path2.join)(root, ".git", "config"), { throwIfNoEntry: false }) : void 0;
    const stamp = fingerprint([stat8.dev, stat8.ino, git?.ino, config?.ino, config?.ctimeMs]);
    return {
      id,
      path: root,
      name: typeof name === "string" && name ? name : (0, import_node_path2.basename)(root),
      project: null,
      branch: null,
      projectId,
      stamp,
      kind: git ? "worktree" : "folder"
    };
  } catch {
    return;
  }
}
function readProject(id, raw) {
  if (!isRecord(raw) || raw.id !== id || raw.remoteHostId != null || raw.archivedAt != null || raw.isTemporary || raw.isSession) throw new Error("\u5DE5\u7A0B\u4E0D\u53EF\u7528");
  const extra = typeof raw.additionalPaths === "string" ? JSON.parse(raw.additionalPaths || "[]") : raw.additionalPaths ?? [];
  if (!Array.isArray(extra) || !extra.every((path) => typeof path === "string")) throw new Error("\u5DE5\u7A0B\u76EE\u5F55\u65E0\u6548");
  const entries = [];
  for (const [index, path] of [raw.path, ...extra].entries()) {
    const item = candidate(index ? id + ":" + fingerprint(path) : id, path, id, index ? void 0 : raw.name);
    if (item && !entries.some((entry) => entry.path === item.path)) entries.push(item);
  }
  return { entries, multiple: extra.length > 0 };
}
function catalog(projects, herdr) {
  const entries = /* @__PURE__ */ new Map();
  for (const line of projects.split("\n")) {
    const match = /^(\S+)  (.+)$/.exec(line);
    if (!match || !validId(match[1])) continue;
    const item = candidate(match[1], match[2], match[1]);
    if (item) entries.set(item.path, item);
  }
  for (const line of herdr.split("\n")) {
    const match = /^(hc:[\w-]+)  "[^"]*"  (.+)  \d+ chats? \(\d+ free\)$/.exec(line);
    if (!match?.[1] || !match[2]) continue;
    const path = match[2].startsWith("~/") ? (0, import_node_path2.join)((0, import_node_os2.homedir)(), match[2].slice(2)) : match[2];
    const item = candidate(match[1], path, null);
    if (item && !entries.has(item.path)) entries.set(item.path, item);
  }
  return [...entries.values()].sort((a, b) => a.id.localeCompare(b.id));
}
function createAlmaContext(c, run) {
  let executable;
  let anonymous = (0, import_node_crypto.randomUUID)();
  let previousThread;
  async function command(...args) {
    executable ??= (await resolveAlmaCli(run))?.command;
    if (!executable) throw new Error("\u672A\u627E\u5230 Alma CLI");
    return (await run(executable, args, { timeoutMs: 5e3 })).stdout;
  }
  async function active() {
    try {
      const thread = await c.chat?.getActiveThread?.();
      return isRecord(thread) && validId(thread.id) ? thread.id : void 0;
    } catch {
      return void 0;
    }
  }
  async function project(id) {
    return readProject(id, JSON.parse(await command("project", "show", id)));
  }
  async function inspect() {
    const thread = await active();
    if (previousThread !== thread) anonymous = (0, import_node_crypto.randomUUID)();
    previousThread = thread;
    let binding = null;
    let workspaces = [];
    let workspaceId;
    if (thread) {
      try {
        const info = JSON.parse(await command("thread", "info", thread, "--json"));
        if (!isRecord(info) || info.id !== thread) throw new Error("\u65E0\u6548\u7EBF\u7A0B");
        if (validId(info.workspaceId)) {
          binding = info.workspaceId;
          const { entries, multiple } = await project(info.workspaceId);
          workspaces = entries;
          if (!multiple) workspaceId = entries[0]?.id;
        }
      } catch {
        binding = ["unavailable", binding];
      }
    }
    if (!workspaces.length) {
      const [projects, herdr] = await Promise.all([
        command("workspace", "list").catch(() => ""),
        command("herdr", "workspaces").catch(() => "")
      ]);
      workspaces = catalog(projects, herdr);
    }
    if (thread !== await active()) throw new Error("\u805A\u7126\u7EBF\u7A0B\u5DF2\u5207\u6362");
    const contextKey = fingerprint([thread ?? anonymous, binding, workspaceId, workspaces]);
    return { contextKey, workspaces, workspaceId, displayName: "", branch: "" };
  }
  async function register(params) {
    const { root, path, contextKey } = params;
    if (typeof root !== "string" || typeof path !== "string" || !(0, import_node_path2.isAbsolute)(path) || !contextKey || (0, import_node_fs.realpathSync)(path) !== path || (0, import_node_fs.realpathSync)(root) !== root) return false;
    const context = await inspect();
    const parent = context.workspaces[0];
    if (context.contextKey !== contextKey || !parent || !validId(parent.projectId) || context.workspaceId !== parent.projectId || parent.path !== root || context.workspaces.length !== 1) return false;
    const base = "http://127.0.0.1:23001/api/workspaces";
    const options = { redirect: "error", credentials: "omit", signal: AbortSignal.timeout(4e3) };
    const response = await fetch(base + "?includeHiddenTemporary=true&includeWorktrees=true&includeArchived=true", options);
    if (!response.ok) return false;
    const rows = await response.json();
    if (!Array.isArray(rows) || !rows.every(isRecord)) return false;
    const owners = rows.filter((row) => row.id === parent.projectId || row.path === root);
    const owner = owners[0];
    if (owners.length !== 1 || !owner || owner.id !== parent.projectId || owner.path !== root || owner.remoteHostId !== null || owner.archivedAt !== null || owner.isWorktree !== false || owner.isTemporary !== false || owner.isSession !== false) return false;
    for (const row of rows) {
      if (typeof row.path !== "string" || row.path === path) return false;
      try {
        if ((0, import_node_fs.realpathSync)(row.path) === path) return false;
      } catch {
      }
    }
    const listing = await run("git", ["worktree", "list", "--porcelain", "-z"], { cwd: root, timeoutMs: 3e3 });
    const trees = parseWorktreeListOutput(listing.stdout);
    const tree = trees?.find((item) => item.path === path);
    if (trees?.[0]?.path !== root || path === root || !tree?.branch || path !== root + "-" + tree.branch.replaceAll("/", "-") || (await inspect()).contextKey !== contextKey) {
      return false;
    }
    const result = await fetch(base + "/" + parent.projectId + "/git/worktrees", {
      ...options,
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ existingPath: path })
    });
    if (!result.ok) return false;
    const data = await result.json();
    return isRecord(data) && data.setupResult === null && data.worktreePath === path && isRecord(data.workspace) && validId(data.workspace.id) && data.workspace.isWorktree === true && data.workspace.parentWorkspaceId === parent.projectId && data.workspace.worktreeBranch === tree.branch;
  }
  return {
    has: (method) => ["workspace.registerWorktree", "workspace.readContext", "workspace.list", "workspace.open", "workspace.validate"].includes(method),
    async call(method, params) {
      if (method === "workspace.registerWorktree" && isRecord(params)) return register(params).catch(() => false);
      if (method === "workspace.readContext") return inspect();
      if (method === "workspace.list") return { workspaces: (await inspect()).workspaces, truncated: false };
      if ((method === "workspace.open" || method === "workspace.validate") && isRecord(params)) {
        const context = await inspect();
        const target = context.workspaces.find((item) => item.id === params.workspaceId);
        if (!target || params.contextKey !== void 0 && params.contextKey !== context.contextKey) {
          throw new Error("\u5DE5\u7A0B\u5DF2\u5207\u6362\uFF0C\u8BF7\u91CD\u65B0\u9009\u62E9");
        }
        if (target.projectId) {
          const { entries } = await project(target.projectId);
          if (!entries.some((item) => item.id === target.id && item.path === target.path && item.stamp === target.stamp)) {
            throw new Error("\u5DE5\u7A0B\u76EE\u5F55\u5DF2\u53D8\u66F4");
          }
        }
        if (method === "workspace.validate") return true;
        if (!target.projectId) throw new Error("\u8BE5\u76EE\u5F55\u672A\u767B\u8BB0\u4E3A Alma \u5DE5\u7A0B\uFF0C\u8BF7\u5728 Herdr \u4E2D\u5B9A\u4F4D\u3002");
        return command("ref", "open", "alma://project/" + target.projectId);
      }
      throw new Error("\u4E0D\u652F\u6301\u7684 Alma \u5DE5\u4F5C\u533A\u64CD\u4F5C");
    }
  };
}

// src/core/remote.ts
var REMOTE_LINE = /^(\S+)\s+(\S+)\s+\((?:fetch|push)\)$/;
var SCP_LIKE = /^[^@\s/]+@([^:/\s]+):(.+)$/;
var SCHEME = /^(?:ssh|git|https?):\/\/(?:[^@/\s]+@)?([^:/\s]+)(?::\d+)?\/(.+)$/;
var HOST = /^[A-Za-z0-9.-]+$/;
var REPOSITORY_SEGMENT = /^[A-Za-z0-9_.-]+$/;
function parseRemotes(output) {
  const seen = /* @__PURE__ */ new Set();
  const remotes = [];
  for (const rawLine of output.split("\n")) {
    const match = REMOTE_LINE.exec(rawLine.trim());
    if (match === null) continue;
    const name = match[1];
    const url = match[2];
    if (name === void 0 || url === void 0) continue;
    const key = `${name}\0${url}`;
    if (seen.has(key)) continue;
    seen.add(key);
    remotes.push({ name, url });
  }
  return remotes;
}
function pickRemote(remotes) {
  return remotes.find((remote) => remote.name === "origin") ?? remotes[0];
}
function parseRemoteUrl(url) {
  const cleaned = url.trim().replace(/\/+$/, "").replace(/\.git$/, "");
  const scp = SCP_LIKE.exec(cleaned);
  if (scp !== null) return buildAddress(scp[1], scp[2]);
  const scheme = SCHEME.exec(cleaned);
  if (scheme !== null) return buildAddress(scheme[1], scheme[2]);
  return void 0;
}
function pickRemoteAddress(remotes) {
  const remote = pickRemote(remotes);
  return remote === void 0 ? void 0 : parseRemoteUrl(remote.url);
}
function normalizeHost(host) {
  return host.trim().toLowerCase().replace(/:\d+$/, "");
}
function repositorySlug(remote) {
  if (remote === void 0) return void 0;
  const segments = remote.path.split("/");
  if (segments.length !== 2) return void 0;
  const [owner, name] = segments;
  if (owner === void 0 || name === void 0) return void 0;
  if (!REPOSITORY_SEGMENT.test(owner) || !REPOSITORY_SEGMENT.test(name)) return void 0;
  return `${owner}/${name}`;
}
function buildAddress(host, path) {
  if (host === void 0 || path === void 0) return void 0;
  const normalizedHost = normalizeHost(host);
  if (normalizedHost.length === 0 || !HOST.test(normalizedHost)) return void 0;
  const segments = path.split("/");
  if (segments.length === 0) return void 0;
  for (const segment of segments) {
    if (segment.length === 0) return void 0;
  }
  return { host: normalizedHost, path: segments.join("/") };
}

// src/worker/bot-target.ts
var BotError = class extends Error {
  state;
  constructor(state) {
    super(state);
    this.state = state;
  }
};

// src/worker/bot-adapter.ts
function createBotAdapter(_api, _run) {
  return {
    async current() {
      return void 0;
    },
    invalidate() {
    },
    async check() {
      throw new BotError("identity");
    }
  };
}

// src/adapters/fs/env-files.ts
var import_promises = require("node:fs/promises");
var import_node_os3 = require("node:os");
function createNodeEnvFiles() {
  return {
    homeDirectory() {
      try {
        const home = (0, import_node_os3.homedir)();
        return home.length > 0 ? home : void 0;
      } catch {
        return void 0;
      }
    },
    async isFile(path) {
      try {
        return (await (0, import_promises.stat)(path)).isFile();
      } catch {
        return false;
      }
    }
  };
}

// src/adapters/fs/snapshot-store.ts
var import_node_crypto2 = require("node:crypto");
var import_node_fs2 = require("node:fs");
var import_promises2 = require("node:fs/promises");
var import_node_os4 = require("node:os");
var import_node_path3 = require("node:path");

// src/core/repository-scope.ts
var WORKTREE_PREFIX = "worktree ";
function parseWorktreeRoots(stdout) {
  const roots = [];
  for (const raw of stdout.split("\n")) {
    const line = raw.endsWith("\r") ? raw.slice(0, -1) : raw;
    if (!line.startsWith(WORKTREE_PREFIX)) continue;
    const root = line.slice(WORKTREE_PREFIX.length);
    if (root.length === 0 || roots.includes(root)) continue;
    roots.push(root);
  }
  return roots;
}
async function pickExistingRoot(roots, exists2) {
  for (const root of roots) {
    if (await exists2(root)) return root;
  }
  return void 0;
}
function scopedKeysOf(scopeRoot, workspaceRoot) {
  return scopeRoot === workspaceRoot ? [scopeRoot] : [scopeRoot, workspaceRoot];
}
function storeKeyOf(kind, scopeRoot, workspaceRoot) {
  return kind === "markdown" ? workspaceRoot : scopeRoot;
}

// src/core/snapshot-store.ts
var SNAPSHOT_STORE_VERSION = 6;
var BACKENDS = ["github", "gitlab", "gitea", "markdown"];
var HIERARCHIES = ["native", "convention", "none"];
function serializeSnapshotStoreMeta(meta) {
  return JSON.stringify({
    version: meta.version,
    storeRevision: meta.storeRevision,
    scopeRoot: meta.scopeRoot,
    workspaceRoot: meta.workspaceRoot,
    backend: meta.backend,
    repository: meta.repository,
    repositoryKey: meta.repositoryKey,
    repositoryHost: meta.repositoryHost,
    fetchedAt: meta.fetchedAt,
    viewer: meta.viewer,
    total: meta.total,
    ...meta.nextCursor === void 0 ? {} : { nextCursor: meta.nextCursor },
    hierarchy: meta.hierarchy,
    revision: meta.revision,
    ticketRefs: meta.ticketRefs,
    tombstones: meta.tombstones,
    ...meta.metrics === void 0 ? {} : { metrics: meta.metrics }
  });
}
function parseSnapshotStoreMeta(raw) {
  let payload;
  try {
    payload = JSON.parse(raw);
  } catch {
    return void 0;
  }
  return readMeta(payload);
}
function serializeSnapshotTicket(ticket) {
  return JSON.stringify(ticket);
}
function parseSnapshotTicket(raw) {
  let payload;
  try {
    payload = JSON.parse(raw);
  } catch {
    return void 0;
  }
  return readTicket(payload);
}
function readMeta(value) {
  if (!isRecord(value)) return void 0;
  if (value.version !== SNAPSHOT_STORE_VERSION) return void 0;
  const storeRevision = readCount(value.storeRevision);
  const workspaceRoot = readString(value.workspaceRoot);
  const scopeRoot = readString(value.scopeRoot);
  const repository = readString(value.repository);
  const repositoryKey2 = readString(value.repositoryKey);
  const fetchedAt = readNumber(value.fetchedAt);
  const total = readNumber(value.total);
  if (storeRevision === void 0 || workspaceRoot === void 0 || scopeRoot === void 0 || repository === void 0 || repositoryKey2 === void 0 || fetchedAt === void 0 || total === void 0) {
    return void 0;
  }
  const backend = value.backend;
  if (typeof backend !== "string" || !BACKENDS.includes(backend)) return void 0;
  const repositoryHost = value.repositoryHost;
  if (repositoryHost !== null && typeof repositoryHost !== "string") return void 0;
  const viewer = value.viewer;
  if (viewer !== null && typeof viewer !== "string") return void 0;
  if (typeof viewer === "string" && viewer.length === 0) return void 0;
  const nextCursor = value.nextCursor;
  if (nextCursor !== void 0 && (typeof nextCursor !== "string" || nextCursor.length === 0)) {
    return void 0;
  }
  const hierarchy = value.hierarchy;
  if (typeof hierarchy !== "string" || !HIERARCHIES.includes(hierarchy)) {
    return void 0;
  }
  const revision = readSourceRevision(value.revision);
  if (revision === void 0) return void 0;
  const ticketRefs = readStringArray(value.ticketRefs);
  const tombstones = readStringArray(value.tombstones);
  if (ticketRefs === void 0 || tombstones === void 0) return void 0;
  const metrics = readMetrics(value.metrics);
  return {
    version: SNAPSHOT_STORE_VERSION,
    storeRevision,
    scopeRoot,
    workspaceRoot,
    backend,
    repository,
    repositoryKey: repositoryKey2,
    repositoryHost: repositoryHost ?? null,
    fetchedAt,
    viewer,
    total,
    ...nextCursor === void 0 ? {} : { nextCursor },
    hierarchy,
    revision,
    ticketRefs,
    tombstones,
    ...metrics === void 0 ? {} : { metrics }
  };
}
function readMetrics(value) {
  if (!isRecord(value)) return void 0;
  const counts = ["openBacklog", "readyCapacity", "blockedRatio", "needsTriage", "stalled"];
  for (const key of counts) {
    if (typeof value[key] !== "number") return void 0;
  }
  const metricKeys = [
    "staleCount",
    "staleRatio",
    "oldestUpdateDays",
    "longestBlockerChain",
    "openedLast30Days",
    "closedLast30Days",
    "netFlow"
  ];
  const metrics = {};
  for (const key of metricKeys) {
    const metric = readMetricValue(value[key]);
    if (metric === void 0) return void 0;
    metrics[key] = metric;
  }
  const coverage = value.coverage;
  if (!isRecord(coverage) || typeof coverage.truncated !== "boolean") return void 0;
  const pressure = readPressure(value.pressure);
  if (pressure === void 0) return void 0;
  const attention = readAttention(value.attention);
  if (attention === void 0) return void 0;
  return {
    openBacklog: value.openBacklog,
    readyCapacity: value.readyCapacity,
    blockedRatio: value.blockedRatio,
    needsTriage: value.needsTriage,
    stalled: value.stalled,
    staleCount: metrics.staleCount,
    staleRatio: metrics.staleRatio,
    oldestUpdateDays: metrics.oldestUpdateDays,
    longestBlockerChain: metrics.longestBlockerChain,
    openedLast30Days: metrics.openedLast30Days,
    closedLast30Days: metrics.closedLast30Days,
    netFlow: metrics.netFlow,
    coverage: { truncated: coverage.truncated },
    pressure,
    attention
  };
}
var GAPS = ["no-timestamps", "no-closed-time", "no-dependency-edges"];
function readMetricValue(value) {
  if (!isRecord(value)) return void 0;
  const metric = value.value;
  if (metric !== null && typeof metric !== "number") return void 0;
  const gap = value.gap;
  if (gap !== null && (typeof gap !== "string" || !GAPS.includes(gap))) {
    return void 0;
  }
  return { value: metric, gap };
}
var TIERS = ["light", "normal", "tight"];
var DIMENSIONS = ["scale", "blocking", "freshness"];
var PRESSURE_METRICS = [
  "backlog",
  "netFlow",
  "blockedRatio",
  "staleRatio",
  "stalled"
];
function readPressure(value) {
  if (!isRecord(value)) return void 0;
  const tier = readTier(value.tier);
  if (tier === void 0 || !Array.isArray(value.dimensions)) return void 0;
  const dimensions = [];
  for (const item of value.dimensions) {
    const dimension = readPressureDimension(item);
    if (dimension === void 0) return void 0;
    dimensions.push(dimension);
  }
  return { tier, dimensions };
}
function readTier(value) {
  if (typeof value !== "string" || !TIERS.includes(value)) return void 0;
  return value;
}
function readPressureDimension(value) {
  if (!isRecord(value)) return void 0;
  const dimension = value.dimension;
  if (typeof dimension !== "string" || !DIMENSIONS.includes(dimension)) {
    return void 0;
  }
  const tier = value.tier === null ? null : readTier(value.tier);
  if (tier === void 0) return void 0;
  if (!Array.isArray(value.signals) || !Array.isArray(value.triggers) || !Array.isArray(value.gaps)) {
    return void 0;
  }
  if (typeof value.provisional !== "boolean") return void 0;
  const signals = value.signals.map(readSignal);
  if (signals.some((signal) => signal === void 0)) return void 0;
  const triggers = value.triggers.map(readPressureMetric);
  if (triggers.some((trigger) => trigger === void 0)) return void 0;
  const gaps = value.gaps.map(readGap);
  if (gaps.some((gap) => gap === void 0)) return void 0;
  return {
    dimension,
    tier,
    signals,
    triggers,
    gaps,
    provisional: value.provisional
  };
}
function readSignal(value) {
  if (!isRecord(value) || typeof value.value !== "number") return void 0;
  const metric = readPressureMetric(value.metric);
  return metric === void 0 ? void 0 : { metric, value: value.value };
}
function readPressureMetric(value) {
  if (typeof value !== "string" || !PRESSURE_METRICS.includes(value)) {
    return void 0;
  }
  return value;
}
function readGap(value) {
  if (typeof value !== "string" || !GAPS.includes(value)) return void 0;
  return value;
}
var ATTENTION_REASONS = [
  "untriaged-bug",
  "stale",
  "most-blocking",
  "oldest-stalled"
];
function readAttention(value) {
  if (!Array.isArray(value)) return void 0;
  const items = [];
  for (const item of value) {
    if (!isRecord(item)) return void 0;
    const ref = readString(item.ref);
    const title = readString(item.title);
    const reason = item.reason;
    if (ref === void 0 || title === void 0 || typeof reason !== "string" || !ATTENTION_REASONS.includes(reason)) {
      return void 0;
    }
    const evidence = item.evidence;
    if (evidence !== null && typeof evidence !== "number") return void 0;
    items.push({ ref, title, reason, evidence });
  }
  return items;
}
function readSourceRevision(value) {
  if (value === null) return null;
  if (!isRecord(value)) return void 0;
  const id = readString(value.id);
  const total = readCount(value.total);
  if (id === void 0 || total === void 0) return void 0;
  return { id, total };
}
function readTicket(value) {
  if (!isRecord(value)) return void 0;
  const ref = readString(value.ref);
  const title = readString(value.title);
  const createdAt = readString(value.createdAt);
  const updatedAt = readString(value.updatedAt);
  const state = readState(value.state);
  const openBlockers = readNumber(value.openBlockers);
  if (ref === void 0 || title === void 0 || createdAt === void 0 || updatedAt === void 0 || state === void 0 || openBlockers === void 0) {
    return void 0;
  }
  const number = value.number;
  if (number !== null && (typeof number !== "number" || !Number.isInteger(number))) return void 0;
  const labels = readStringArray(value.labels);
  if (labels === void 0) return void 0;
  const author = readAuthor(value.author);
  if (author === void 0) return void 0;
  const assignees = readAuthorArray(value.assignees);
  if (assignees === void 0) return void 0;
  const closedAt = value.closedAt;
  if (closedAt !== void 0 && typeof closedAt !== "string") return void 0;
  const parent = value.parent;
  if (parent !== void 0 && (typeof parent !== "string" || parent.length === 0)) return void 0;
  const url = value.url;
  if (url !== void 0 && (typeof url !== "string" || url.length === 0)) return void 0;
  const excerpt = typeof value.excerpt === "string" && value.excerpt.length > 0 ? value.excerpt : void 0;
  const commentCount = typeof value.commentCount === "number" && Number.isInteger(value.commentCount) && value.commentCount >= 0 ? value.commentCount : void 0;
  const base = {
    ref,
    number: number ?? null,
    title,
    state,
    labels,
    author,
    assignees,
    createdAt,
    updatedAt,
    openBlockers,
    ...closedAt === void 0 ? {} : { closedAt },
    ...parent === void 0 ? {} : { parent },
    ...url === void 0 ? {} : { url },
    ...excerpt === void 0 ? {} : { excerpt },
    ...commentCount === void 0 ? {} : { commentCount }
  };
  const blockedBy = value.blockedBy;
  if (blockedBy === void 0) return base;
  const refs = readStringArray(blockedBy);
  if (refs === void 0) return void 0;
  return { ...base, blockedBy: refs };
}
function readAuthor(value) {
  if (value === null || value === void 0) return null;
  if (!isRecord(value)) return void 0;
  const login = readString(value.login);
  if (login === void 0) return void 0;
  const displayName = value.displayName;
  if (displayName !== null && typeof displayName !== "string") return void 0;
  const avatarUrl = value.avatarUrl;
  if (avatarUrl !== null && avatarUrl !== void 0 && typeof avatarUrl !== "string") {
    return void 0;
  }
  return {
    login,
    displayName: displayName ?? null,
    avatarUrl: avatarUrl ?? null
  };
}
function readAuthorArray(value) {
  if (!Array.isArray(value)) return void 0;
  const authors = [];
  for (const item of value) {
    const author = readAuthor(item);
    if (author === null || author === void 0) return void 0;
    authors.push(author);
  }
  return authors;
}
function readState(value) {
  if (value === "open" || value === "closed") return value;
  return void 0;
}
function readString(value) {
  if (typeof value !== "string" || value.length === 0) return void 0;
  return value;
}
function readNumber(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return void 0;
  return value;
}
function readCount(value) {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) return void 0;
  return value;
}
function readStringArray(value) {
  if (!Array.isArray(value)) return void 0;
  const items = [];
  for (const item of value) {
    if (typeof item !== "string") return void 0;
    items.push(item);
  }
  return items;
}

// src/adapters/fs/snapshot-store.ts
var SNAPSHOT_STORE_TTL_MS = 30 * 24 * 60 * 60 * 1e3;
var SNAPSHOT_STORE_MAX_ENTRIES = 20;
var SNAPSHOT_STORE_CHANGE_LOG_LIMIT = 512;
var DIRECTORY_NAME = "alma-mattpocock-workflow";
var META_FILE = "meta.json";
var TICKETS_DIRECTORY = "tickets";
var CHANGE_LOG_FILE = "changes.jsonl";
function createNodeSnapshotStore(deps = {}) {
  const home = resolveHome(deps);
  const fallbackRoot = (0, import_node_path3.join)(resolveTmp(deps), `${DIRECTORY_NAME}-cache`);
  const preferredRoot = deps.root ?? (home === void 0 ? fallbackRoot : (0, import_node_path3.join)(home, `.${DIRECTORY_NAME}`, "cache"));
  const preferredDisplay = deps.root ?? (home === void 0 ? "\u7CFB\u7EDF\u4E34\u65F6\u76EE\u5F55" : `~/.${DIRECTORY_NAME}/cache`);
  let root = preferredRoot;
  let display = preferredDisplay;
  let checked = false;
  const resolveRoot = async () => {
    if (checked) return root;
    checked = true;
    if (await isWritable(preferredRoot)) {
      root = preferredRoot;
      display = preferredDisplay;
      return root;
    }
    root = fallbackRoot;
    display = "\u7CFB\u7EDF\u4E34\u65F6\u76EE\u5F55";
    return root;
  };
  return {
    ...entryOperations(resolveRoot, deps.onCommitStage),
    ...ticketOperations(resolveRoot, deps.onCommitStage),
    revision: async (key) => (await readMetaAt(await resolveRoot(), key))?.storeRevision,
    changesSince: async (key, fromRevision) => readChangesSince(await resolveRoot(), key, fromRevision),
    location: () => display
  };
}
function entryOperations(resolveRoot, onCommitStage) {
  const list = async () => {
    const root = await resolveRoot();
    return (await scanEntryDirectories(root)).flatMap(
      (scanned) => scanned.entry === void 0 ? [] : [scanned.entry]
    );
  };
  return {
    read: async (key) => {
      const root = await resolveRoot();
      return readEntryAt(root, key);
    },
    async write(entry) {
      const root = await resolveRoot();
      const key = storeKeyOf(entry.backend, entry.scopeRoot, entry.workspaceRoot);
      const previous = await readEntryAt(root, key);
      const previousByRef = new Map(
        (previous?.tickets ?? []).map((ticket) => [ticket.ref, ticket])
      );
      const nextRefs = new Set(entry.tickets.map((ticket) => ticket.ref));
      const changed2 = entry.tickets.filter((ticket) => {
        const old = previousByRef.get(ticket.ref);
        return old === void 0 || serializeSnapshotTicket(old) !== serializeSnapshotTicket(ticket);
      });
      const removed = (previous?.tickets ?? []).flatMap(
        (ticket) => nextRefs.has(ticket.ref) ? [] : [ticket.ref]
      );
      return commitEntry(
        root,
        key,
        entry,
        {
          tickets: changed2,
          removed,
          ...entry.metrics === void 0 ? {} : { metrics: entry.metrics }
        },
        onCommitStage
      );
    },
    async remove(key) {
      const root = await resolveRoot();
      await (0, import_promises2.rm)(directoryFor(root, key), { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
      await (0, import_promises2.rm)(legacyFileFor(root, key), { force: true });
    },
    list,
    async clear() {
      const root = await resolveRoot();
      let names;
      try {
        names = await (0, import_promises2.readdir)(root);
      } catch {
        return 0;
      }
      let removed = 0;
      for (const name of names) {
        if (!isEntryDirectory(name) && !isLegacyFile(name)) continue;
        await (0, import_promises2.rm)((0, import_node_path3.join)(root, name), { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
        removed += 1;
      }
      return removed;
    },
    async prune(now) {
      const root = await resolveRoot();
      const kept = [];
      let removed = 0;
      for (const scanned of await scanEntryDirectories(root)) {
        if (scanned.entry === void 0) {
          await (0, import_promises2.rm)(scanned.path, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
          removed += 1;
          continue;
        }
        const entry = scanned.entry;
        const key = storeKeyOf(entry.backend, entry.scopeRoot, entry.workspaceRoot);
        const gone = await isDirectoryGone(key);
        if (gone === true || gone === void 0 && now - entry.fetchedAt > SNAPSHOT_STORE_TTL_MS) {
          await (0, import_promises2.rm)(scanned.path, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
          removed += 1;
          continue;
        }
        kept.push(entry);
      }
      removed += await removeLegacyFiles(root);
      if (kept.length > SNAPSHOT_STORE_MAX_ENTRIES) {
        kept.sort((left, right) => left.fetchedAt - right.fetchedAt);
        for (const entry of kept.slice(0, kept.length - SNAPSHOT_STORE_MAX_ENTRIES)) {
          await (0, import_promises2.rm)(
            directoryFor(root, storeKeyOf(entry.backend, entry.scopeRoot, entry.workspaceRoot)),
            { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }
          );
          removed += 1;
        }
      }
      return removed;
    }
  };
}
function ticketOperations(resolveRoot, onCommitStage) {
  return {
    async patchTicket(key, ref, patch) {
      const root = await resolveRoot();
      const entry = await readEntryAt(root, key);
      if (entry === void 0) return false;
      const index = entry.tickets.findIndex((ticket) => ticket.ref === ref);
      if (index < 0) return false;
      const current = entry.tickets[index];
      if (current === void 0) return false;
      const updated = {
        ...current,
        ...patch.labels === void 0 ? {} : { labels: patch.labels },
        ...patch.state === void 0 ? {} : { state: patch.state }
      };
      const tickets = [...entry.tickets];
      tickets[index] = updated;
      await commitEntry(
        root,
        key,
        { ...entry, tickets },
        { tickets: [updated], removed: [] },
        onCommitStage
      );
      return true;
    },
    async removeTicket(key, ref) {
      const root = await resolveRoot();
      const entry = await readEntryAt(root, key);
      if (entry === void 0) return false;
      const tickets = entry.tickets.filter((ticket) => ticket.ref !== ref);
      if (tickets.length === entry.tickets.length) return false;
      await commitEntry(
        root,
        key,
        { ...entry, tickets },
        { tickets: [], removed: [ref] },
        onCommitStage
      );
      return true;
    }
  };
}
async function commitEntry(root, key, entry, change, onCommitStage) {
  const directory = directoryFor(root, key);
  const ticketsDirectory = (0, import_node_path3.join)(directory, TICKETS_DIRECTORY);
  await (0, import_promises2.mkdir)(ticketsDirectory, { recursive: true, mode: 448 });
  const previousMeta = await readMetaAt(root, key);
  const previousRevision = previousMeta?.storeRevision ?? 0;
  const revision = previousRevision + 1;
  for (const ticket of change.tickets) {
    await writeFileAtomic(
      (0, import_node_path3.join)(ticketsDirectory, `${hashOf(ticket.ref)}.json`),
      serializeSnapshotTicket(ticket)
    );
  }
  await onCommitStage?.("tickets");
  await appendChangeRecord(directory, previousRevision, {
    revision,
    upserts: change.tickets.map((ticket) => ticket.ref),
    removed: change.removed
  });
  await onCommitStage?.("log");
  const ticketRefs = entry.tickets.map((ticket) => ticket.ref);
  const currentRefs = new Set(ticketRefs);
  const tombstones = [
    .../* @__PURE__ */ new Set([
      ...(previousMeta?.tombstones ?? []).filter((ref) => !currentRefs.has(ref)),
      ...change.removed
    ])
  ];
  const meta = {
    version: entry.version,
    storeRevision: revision,
    scopeRoot: entry.scopeRoot,
    workspaceRoot: entry.workspaceRoot,
    backend: entry.backend,
    repository: entry.repository,
    repositoryKey: entry.repositoryKey,
    repositoryHost: entry.repositoryHost,
    fetchedAt: entry.fetchedAt,
    viewer: entry.viewer,
    total: entry.total,
    ...entry.nextCursor === void 0 ? {} : { nextCursor: entry.nextCursor },
    hierarchy: entry.hierarchy,
    revision: entry.revision,
    ticketRefs,
    tombstones,
    ...change.metrics === void 0 ? {} : { metrics: change.metrics }
  };
  await onCommitStage?.("meta");
  await writeFileAtomic((0, import_node_path3.join)(directory, META_FILE), serializeSnapshotStoreMeta(meta));
  await removeOrphanTicketFiles(ticketsDirectory, currentRefs);
  await pruneChangeLog(directory);
  return revision;
}
async function readEntryAt(root, key) {
  return readEntryFromDirectory(directoryFor(root, key));
}
async function readEntryFromDirectory(directory) {
  const meta = await readMetaFromDirectory(directory);
  if (meta === void 0) return void 0;
  const tickets = [];
  for (const ref of meta.ticketRefs) {
    try {
      const raw = await (0, import_promises2.readFile)((0, import_node_path3.join)(directory, TICKETS_DIRECTORY, `${hashOf(ref)}.json`), "utf8");
      const ticket = parseSnapshotTicket(raw);
      if (ticket === void 0 || ticket.ref !== ref) return void 0;
      tickets.push(ticket);
    } catch {
      return void 0;
    }
  }
  return {
    version: meta.version,
    scopeRoot: meta.scopeRoot,
    workspaceRoot: meta.workspaceRoot,
    backend: meta.backend,
    repository: meta.repository,
    repositoryKey: meta.repositoryKey,
    repositoryHost: meta.repositoryHost,
    fetchedAt: meta.fetchedAt,
    viewer: meta.viewer,
    loaded: tickets.length,
    total: meta.total,
    ...meta.nextCursor === void 0 ? {} : { nextCursor: meta.nextCursor },
    tickets,
    hierarchy: meta.hierarchy,
    revision: meta.revision,
    storeRevision: meta.storeRevision,
    ...meta.metrics === void 0 ? {} : { metrics: meta.metrics }
  };
}
async function readMetaAt(root, key) {
  return readMetaFromDirectory(directoryFor(root, key));
}
async function readMetaFromDirectory(directory) {
  try {
    return parseSnapshotStoreMeta(await (0, import_promises2.readFile)((0, import_node_path3.join)(directory, META_FILE), "utf8"));
  } catch {
    return void 0;
  }
}
async function readChangesSince(root, key, fromRevision) {
  if (!Number.isInteger(fromRevision) || fromRevision < 0) return void 0;
  const directory = directoryFor(root, key);
  const meta = await readMetaFromDirectory(directory);
  if (meta === void 0) return void 0;
  if (fromRevision > meta.storeRevision) return void 0;
  const log = await readChangeRecords(directory, false);
  if (log === void 0) return void 0;
  const committed = log.records.filter((record) => record.revision <= meta.storeRevision);
  if (fromRevision === meta.storeRevision) {
    return { fromRevision, revision: meta.storeRevision, tickets: [], removed: [] };
  }
  const oldest = committed[0]?.revision;
  if (oldest === void 0 || fromRevision < oldest - 1) return void 0;
  const final = /* @__PURE__ */ new Map();
  for (const record of committed) {
    if (record.revision <= fromRevision) continue;
    for (const ref of record.upserts) final.set(ref, "upsert");
    for (const ref of record.removed) final.set(ref, "removed");
  }
  if (final.size === 0) {
    return { fromRevision, revision: meta.storeRevision, tickets: [], removed: [] };
  }
  const changedRefs = new Set(
    [...final].flatMap(([ref, state]) => state === "upsert" ? [ref] : [])
  );
  const tickets = [];
  for (const ref of meta.ticketRefs) {
    if (!changedRefs.has(ref)) continue;
    const ticket = await readTicketFile(directory, ref);
    if (ticket === void 0) return void 0;
    tickets.push(ticket);
  }
  const removed = [...final].flatMap(([ref, state]) => state === "removed" ? [ref] : []);
  return { fromRevision, revision: meta.storeRevision, tickets, removed };
}
async function readTicketFile(directory, ref) {
  try {
    const raw = await (0, import_promises2.readFile)((0, import_node_path3.join)(directory, TICKETS_DIRECTORY, `${hashOf(ref)}.json`), "utf8");
    const ticket = parseSnapshotTicket(raw);
    return ticket?.ref === ref ? ticket : void 0;
  } catch {
    return void 0;
  }
}
async function appendChangeRecord(directory, committedRevision, record) {
  const path = (0, import_node_path3.join)(directory, CHANGE_LOG_FILE);
  const existing = await readChangeRecords(directory, true);
  const committed = (existing?.records ?? []).filter((item) => item.revision <= committedRevision);
  if (existing === void 0 || !existing.clean || committed.length !== existing.records.length) {
    await writeFileAtomic(path, serializeChangeRecords(committed));
  }
  await (0, import_promises2.appendFile)(path, `${JSON.stringify(record)}
`, { mode: 384 });
  await (0, import_promises2.chmod)(path, 384);
}
async function readChangeRecords(directory, tolerant) {
  let raw;
  try {
    raw = await (0, import_promises2.readFile)((0, import_node_path3.join)(directory, CHANGE_LOG_FILE), "utf8");
  } catch {
    return { records: [], clean: true };
  }
  const records = [];
  let clean = true;
  for (const line of raw.split("\n")) {
    if (line.length === 0) continue;
    const record = parseChangeRecord(line);
    if (record === void 0) {
      if (!tolerant) return void 0;
      clean = false;
      continue;
    }
    records.push(record);
  }
  return { records, clean };
}
function parseChangeRecord(line) {
  let payload;
  try {
    payload = JSON.parse(line);
  } catch {
    return void 0;
  }
  if (typeof payload !== "object" || payload === null) return void 0;
  const value = payload;
  const revision = value.revision;
  if (typeof revision !== "number" || !Number.isInteger(revision) || revision < 0) return void 0;
  const upserts = readStringList(value.upserts);
  const removed = readStringList(value.removed);
  if (upserts === void 0 || removed === void 0) return void 0;
  return { revision, upserts, removed };
}
function readStringList(value) {
  if (!Array.isArray(value)) return void 0;
  const items = [];
  for (const item of value) {
    if (typeof item !== "string") return void 0;
    items.push(item);
  }
  return items;
}
function serializeChangeRecords(records) {
  return records.map((record) => `${JSON.stringify(record)}
`).join("");
}
async function pruneChangeLog(directory) {
  const log = await readChangeRecords(directory, true);
  if (log === void 0 || log.records.length <= SNAPSHOT_STORE_CHANGE_LOG_LIMIT) return;
  await writeFileAtomic(
    (0, import_node_path3.join)(directory, CHANGE_LOG_FILE),
    serializeChangeRecords(
      log.records.slice(log.records.length - SNAPSHOT_STORE_CHANGE_LOG_LIMIT)
    )
  );
}
async function removeOrphanTicketFiles(ticketsDirectory, refs) {
  let names;
  try {
    names = await (0, import_promises2.readdir)(ticketsDirectory);
  } catch {
    return;
  }
  const expected = new Set([...refs].map((ref) => `${hashOf(ref)}.json`));
  for (const name of names) {
    if (expected.has(name)) continue;
    await (0, import_promises2.rm)((0, import_node_path3.join)(ticketsDirectory, name), { force: true });
  }
}
function directoryFor(root, key) {
  return (0, import_node_path3.join)(root, `${hashOf(key)}.dir`);
}
function legacyFileFor(root, key) {
  return (0, import_node_path3.join)(root, `${hashOf(key)}.json`);
}
function isEntryDirectory(name) {
  return name.endsWith(".dir");
}
function isLegacyFile(name) {
  return name.endsWith(".json");
}
async function scanEntryDirectories(root) {
  let names;
  try {
    names = await (0, import_promises2.readdir)(root);
  } catch {
    return [];
  }
  const scanned = [];
  for (const name of names) {
    if (!isEntryDirectory(name)) continue;
    const path = (0, import_node_path3.join)(root, name);
    scanned.push({ path, entry: await readEntryFromDirectory(path) });
  }
  return scanned;
}
async function removeLegacyFiles(root) {
  let names;
  try {
    names = await (0, import_promises2.readdir)(root);
  } catch {
    return 0;
  }
  let removed = 0;
  for (const name of names) {
    if (!isLegacyFile(name)) continue;
    await (0, import_promises2.rm)((0, import_node_path3.join)(root, name), { force: true });
    removed += 1;
  }
  return removed;
}
var temporaryCounter = 0;
async function writeFileAtomic(target, content) {
  temporaryCounter += 1;
  const temporary = `${target}.${String(process.pid)}.${String(temporaryCounter)}.tmp`;
  try {
    await (0, import_promises2.writeFile)(temporary, content, { mode: 384 });
    await (0, import_promises2.rename)(temporary, target);
    await (0, import_promises2.chmod)(target, 384);
  } catch (error) {
    await (0, import_promises2.rm)(temporary, { force: true }).catch(() => void 0);
    throw error;
  }
}
async function isDirectoryGone(key) {
  try {
    await (0, import_promises2.stat)(key);
    return void 0;
  } catch (error) {
    const code = error.code;
    if (code === "ENOENT") return true;
    return false;
  }
}
function hashOf(key) {
  return (0, import_node_crypto2.createHash)("sha256").update(key).digest("hex").slice(0, 16);
}
async function isWritable(path) {
  try {
    await (0, import_promises2.mkdir)(path, { recursive: true, mode: 448 });
    await (0, import_promises2.access)(path, import_node_fs2.constants.W_OK);
    return true;
  } catch {
    return false;
  }
}
function resolveHome(deps) {
  if (deps.home !== void 0) return deps.home.length > 0 ? deps.home : void 0;
  try {
    const home = (0, import_node_os4.homedir)();
    return home.length > 0 ? home : void 0;
  } catch {
    return void 0;
  }
}
function resolveTmp(deps) {
  if (deps.tmp !== void 0 && deps.tmp.length > 0) return deps.tmp;
  try {
    return (0, import_node_os4.tmpdir)();
  } catch {
    return ".";
  }
}

// src/core/backend.ts
var LOGGED_IN = /^\s*[✓✔]\s+Logged in to\s+(\S+)/i;
var GITHUB_HOST = "github.com";
var GITLAB_HOST = "gitlab.com";
function parseLoggedInHosts(output) {
  const hosts = [];
  const seen = /* @__PURE__ */ new Set();
  for (const line of output.split("\n")) {
    const match = LOGGED_IN.exec(line);
    if (match === null) continue;
    const host = match[1];
    if (host === void 0) continue;
    const normalized = normalizeHost(host);
    if (normalized.length === 0 || seen.has(normalized)) continue;
    seen.add(normalized);
    hosts.push(normalized);
  }
  return hosts;
}
function parseTeaLoginHosts(output) {
  let payload;
  try {
    payload = JSON.parse(output);
  } catch {
    return [];
  }
  if (!Array.isArray(payload)) return [];
  const hosts = [];
  const seen = /* @__PURE__ */ new Set();
  for (const value of payload) {
    if (!isRecord(value)) continue;
    const host = loginHost(value);
    if (host === void 0 || seen.has(host)) continue;
    seen.add(host);
    hosts.push(host);
  }
  return hosts;
}
function loginHost(login) {
  const url = "url" in login ? login.url : void 0;
  if (typeof url === "string" && url.length > 0) {
    const host = hostnameOf(url);
    if (host !== void 0) return host;
  }
  const sshHost = "ssh_host" in login ? login.ssh_host : void 0;
  if (typeof sshHost === "string" && sshHost.length > 0) {
    const host = normalizeHost(sshHost);
    if (host.length > 0) return host;
  }
  return void 0;
}
function hostnameOf(url) {
  try {
    const host = normalizeHost(new URL(url).hostname);
    return host.length > 0 ? host : void 0;
  } catch {
    return void 0;
  }
}
function chooseBackend(address, glabHosts, teaHosts = []) {
  if (address === void 0) return { kind: "markdown", source: "no-remote" };
  const host = normalizeHost(address.host);
  if (host === GITHUB_HOST) return { kind: "github", source: "remote" };
  if (host === GITLAB_HOST) return { kind: "gitlab", source: "remote" };
  if (glabHosts.some((candidate2) => normalizeHost(candidate2) === host)) {
    return { kind: "gitlab", source: "glab-auth" };
  }
  if (teaHosts.some((candidate2) => normalizeHost(candidate2) === host)) {
    return { kind: "gitea", source: "tea-auth" };
  }
  return { kind: "markdown", source: "unsupported-remote" };
}

// src/core/tracker-error.ts
var TrackerError = class extends Error {
  code;
  /**
   * @param code - 客户端可据以给出操作提示的错误码。
   * @param message - 面向用户的失败原因。
   * @param options - 原始错误，保留调用链。
   */
  constructor(code, message, options) {
    super(message, options);
    this.name = "TrackerError";
    this.code = code;
  }
};
var NETWORK_FAILURE = /dial tcp|no such host|i\/o timeout|timeout|network is unreachable|connection refused|connection reset|TLS handshake|proxyconnect|unexpected EOF/i;
var CommandError = class extends Error {
  kind;
  stderr;
  stdout;
  exitCode;
  /**
   * @param kind - 找不到可执行文件、超时或进程非零退出。
   * @param message - 诊断信息。
   * @param stderr - 进程的标准错误；`not-found` 时为空串。
   * @param exitCode - 退出码；被信号终止或未启动时为 null。
   * @param stdout - 进程的标准输出；带 `--json` 的 CLI 会把错误信封写在这里。
   */
  constructor(kind, message, stderr = "", exitCode = null, stdout = "") {
    super(message);
    this.name = "CommandError";
    this.kind = kind;
    this.stderr = stderr;
    this.stdout = stdout;
    this.exitCode = exitCode;
  }
};
function isNetworkFailure(stderr) {
  return NETWORK_FAILURE.test(stderr);
}
function isCommandNotFound(error) {
  return error instanceof CommandError && error.kind === "not-found";
}
function commandFailureDetail(error) {
  const text = error.stderr.trim() || error.message;
  const firstLine = text.split("\n")[0] ?? text;
  return firstLine.length > 200 ? `${firstLine.slice(0, 200)}\u2026` : firstLine;
}

// src/core/author.ts
function readLogin(value, field) {
  if (!isRecord(value)) return null;
  return readText(value[field]);
}
function readAuthor2(value, fields, avatarBaseUrl2) {
  if (!isRecord(value)) return null;
  const login = readLogin(value, fields.login);
  if (login === null) return null;
  return {
    login,
    displayName: readText(value[fields.displayName]),
    avatarUrl: normalizeAvatarUrl(value[fields.avatarUrl], avatarBaseUrl2)
  };
}
function readAuthors(value, fields, avatarBaseUrl2) {
  if (!Array.isArray(value)) return [];
  const authors = [];
  for (const entry of value) {
    const author = readAuthor2(entry, fields, avatarBaseUrl2);
    if (author !== null) authors.push(author);
  }
  return authors;
}
function normalizeAvatarUrl(value, baseUrl) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  let url;
  try {
    url = baseUrl === void 0 ? new URL(trimmed) : new URL(trimmed, baseUrl);
  } catch {
    return null;
  }
  return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
}
function readText(value) {
  if (typeof value !== "string") return null;
  const text = value.trim();
  return text.length === 0 ? null : text;
}

// src/core/excerpt.ts
var EXCERPT_LIMIT = 240;
function plainExcerpt(text, limit = EXCERPT_LIMIT) {
  const max = Math.max(1, Math.trunc(limit));
  const cleaned = text.replace(/\r\n?/g, "\n").replace(/<!--[\s\S]*?-->/g, " ").replace(/<[^>]+>/g, " ").replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/\[([^\]]+)\]\[[^\]]*\]/g, "$1").replace(/^\s{0,3}```.*$/gm, "").replace(/^\s{0,3}#{1,6}\s+/gm, "").replace(/^\s{0,3}>\s?/gm, "").replace(/^\s{0,3}(?:[-*+]|\d{1,9}[.)])\s+/gm, "").replace(/^\s*\[[ xX]\]\s*/gm, "").replace(/^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/gm, "").replace(/`+/g, "").replace(/\s+/g, " ").trim();
  if (cleaned.length === 0) return void 0;
  const points = [...cleaned];
  if (points.length <= max) return cleaned;
  return `${points.slice(0, max - 1).join("")}\u2026`;
}

// src/core/ticket-detail.ts
function diffSets(current, target) {
  const currentSet = new Set(current);
  const targetSet = new Set(target);
  return {
    add: target.filter((value) => !currentSet.has(value)),
    remove: current.filter((value) => !targetSet.has(value))
  };
}
function resolveTargetSet(current, requested, self = null) {
  const target = requested === void 0 ? [...current] : [...requested];
  if (self !== null && !target.includes(self)) target.push(self);
  return target;
}
function planSetChange(current, requested, self = null) {
  return diffSets(current, resolveTargetSet(current, requested, self));
}
function isEmptyDiff(diff) {
  return diff.add.length === 0 && diff.remove.length === 0;
}
function normalizeLabelColor(value) {
  if (typeof value !== "string") return null;
  const hex = value.trim().replace(/^#/, "");
  return /^[0-9a-fA-F]{6}$/.test(hex) ? `#${hex.toLowerCase()}` : null;
}
function dedupeBy(items, key) {
  const seen = /* @__PURE__ */ new Set();
  const unique = [];
  for (const item of items) {
    const value = key(item);
    if (seen.has(value)) continue;
    seen.add(value);
    unique.push(item);
  }
  return unique;
}
function readOptionalString(value) {
  return typeof value === "string" && value.length > 0 ? value : null;
}
function readRequiredString(value, field) {
  if (typeof value !== "string" || value.length === 0) throw invalidDetail(`${field}\u4E0D\u662F\u975E\u7A7A\u5B57\u7B26\u4E32`);
  return value;
}
function readNameList(value) {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (typeof entry === "string" && entry.length > 0) return [entry];
    if (isRecord(entry)) {
      const name = readOptionalString(entry.name);
      if (name !== null) return [name];
    }
    return [];
  });
}
function requireTicketNumber(reference) {
  if (reference.number === null) {
    throw new TrackerError("ticket-not-found", "\u5DE5\u5355\u7F3A\u5C11\u6570\u5B57\u7F16\u53F7\uFF0C\u65E0\u6CD5\u5B9A\u4F4D\u3002");
  }
  return reference.number;
}
function invalidDetail(message) {
  return new TrackerError("fetch-failed", `\u5DE5\u5355\u8BE6\u60C5\u683C\u5F0F\u4E0D\u6B63\u786E\uFF1A${message}`);
}
function sortCommentsByTime(comments) {
  return [...comments].sort(
    (left, right) => (left.createdAt ?? "") < (right.createdAt ?? "") ? -1 : (left.createdAt ?? "") > (right.createdAt ?? "") ? 1 : 0
  );
}

// src/adapters/gitea/parse.ts
var GITEA_AUTHOR_FIELDS = {
  login: "login",
  displayName: "full_name",
  avatarUrl: "avatar_url"
};
var PART_OF_LINE = /^part of #(\d+)$/i;
var STATUS_LINE = /^HTTP\/\S+\s+(\d{3})/m;
var TOTAL_LINE = /^x-total-count:\s*(\d+)\s*$/im;
function parseApiResponse(stdout, stderr) {
  return { status: readStatus(stderr), total: readTotal(stderr), body: stdout };
}
function parseIssuesPage(body, avatarBaseUrl2) {
  const payload = parseJson(body);
  if (!Array.isArray(payload)) throw invalid("\u5DE5\u5355\u5217\u8868\u4E0D\u662F\u6570\u7EC4");
  const issues = [];
  for (const [index, value] of payload.entries()) {
    if (isRecord(value) && isRecord(value.pull_request)) continue;
    issues.push(parseIssue(value, index, avatarBaseUrl2));
  }
  return issues;
}
function parseDependencies(body) {
  const payload = parseJson(body);
  if (!Array.isArray(payload)) throw invalid("\u5DE5\u5355\u4F9D\u8D56\u4E0D\u662F\u6570\u7EC4");
  let open = 0;
  const refs = [];
  for (const dependency of payload) {
    if (!isRecord(dependency)) continue;
    const number = dependency.number;
    if (typeof number === "number" && Number.isInteger(number) && number > 0) refs.push(number);
    if (dependency.state === "closed") continue;
    open += 1;
  }
  return { received: payload.length, open, refs };
}
function readStatus(stderr) {
  const match = STATUS_LINE.exec(stderr);
  if (match === null) return 200;
  const status = Number.parseInt(match[1] ?? "", 10);
  return Number.isInteger(status) ? status : 200;
}
function readTotal(stderr) {
  const match = TOTAL_LINE.exec(stderr);
  if (match === null) return void 0;
  const total = Number.parseInt(match[1] ?? "", 10);
  return Number.isInteger(total) ? total : void 0;
}
function parseIssue(value, index, avatarBaseUrl2) {
  if (!isRecord(value)) throw invalid(`\u7B2C ${String(index + 1)} \u5F20\u7968\u4E0D\u662F\u5BF9\u8C61`);
  const number = value.number;
  if (typeof number !== "number" || !Number.isInteger(number) || number <= 0) {
    throw invalid(`\u7B2C ${String(index + 1)} \u5F20\u7968\u7684\u7F16\u53F7\u4E0D\u5408\u6CD5`);
  }
  const title = readString2(value.title, `\u7B2C ${String(number)} \u5F20\u7968\u7684\u6807\u9898`);
  const state = readState2(value.state, number);
  const closedAt = readClosedAt(value.closed_at, number);
  const url = readOptionalString(value.html_url);
  const body = typeof value.body === "string" ? value.body : "";
  const parent = readParent(body, number);
  const excerpt = plainExcerpt(giteaExcerptBody(body));
  const commentCount = readNonNegativeCount(value.comments);
  return {
    ticket: {
      ref: `#${String(number)}`,
      number,
      title,
      state,
      labels: readLabels(value.labels),
      author: readAuthor2(value.user, GITEA_AUTHOR_FIELDS, avatarBaseUrl2),
      assignees: readAuthors(value.assignees, GITEA_AUTHOR_FIELDS, avatarBaseUrl2),
      createdAt: readString2(value.created_at, `\u7B2C ${String(number)} \u5F20\u7968\u7684\u521B\u5EFA\u65F6\u95F4`),
      updatedAt: readString2(value.updated_at, `\u7B2C ${String(number)} \u5F20\u7968\u7684\u66F4\u65B0\u65F6\u95F4`),
      openBlockers: 0,
      blockedBy: [],
      ...closedAt === void 0 ? {} : { closedAt },
      ...url === null ? {} : { url },
      ...parent === void 0 ? {} : { parent },
      ...excerpt === void 0 ? {} : { excerpt },
      ...commentCount === void 0 ? {} : { commentCount }
    },
    body
  };
}
function readNonNegativeCount(value) {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) return void 0;
  return value;
}
function giteaExcerptBody(body) {
  return body.replace(/^\s*Part of #\d+\s*(?:\r?\n|$)/i, "").replace(/^\s*Blocked by:\s*[^\n]*(?:\r?\n|$)/i, "");
}
function readParent(body, number) {
  const first = body.split(/\r?\n/).find((line) => line.trim().length > 0);
  if (first === void 0) return void 0;
  const match = PART_OF_LINE.exec(first.trim());
  if (match === null) return void 0;
  const parent = Number(match[1]);
  if (!Number.isSafeInteger(parent) || parent <= 0 || parent === number) return void 0;
  return `#${String(parent)}`;
}
function readState2(value, number) {
  if (value === "open") return "open";
  if (value === "closed") return "closed";
  throw invalid(`\u7B2C ${String(number)} \u5F20\u7968\u7684\u72B6\u6001\u4E0D\u5408\u6CD5`);
}
function readLabels(value) {
  if (!Array.isArray(value)) return [];
  return value.flatMap((label) => {
    if (typeof label === "string" && label.length > 0) return [label];
    if (isRecord(label) && typeof label.name === "string" && label.name.length > 0) {
      return [label.name];
    }
    return [];
  });
}
function readString2(value, field) {
  if (typeof value !== "string" || value.length === 0) {
    throw invalid(`${field} \u4E0D\u662F\u975E\u7A7A\u5B57\u7B26\u4E32`);
  }
  return value;
}
function readClosedAt(value, number) {
  if (value === void 0 || value === null) return void 0;
  if (typeof value !== "string" || value.length === 0) {
    throw invalid(`\u7B2C ${String(number)} \u5F20\u7968\u7684\u5173\u95ED\u65F6\u95F4\u4E0D\u5408\u6CD5`);
  }
  return value;
}
function parseJson(body) {
  try {
    return JSON.parse(body);
  } catch (error) {
    throw new TrackerError("fetch-failed", "Gitea \u8FD4\u56DE\u7684\u4E0D\u662F\u6709\u6548 JSON\u3002", { cause: error });
  }
}
function parseCurrentLogin(body) {
  let payload;
  try {
    payload = JSON.parse(body);
  } catch {
    return null;
  }
  return readLogin(payload, "login");
}
function invalid(message) {
  return new TrackerError("fetch-failed", `\u5DE5\u5355\u6570\u636E\u683C\u5F0F\u4E0D\u6B63\u786E\uFF1A${message}`);
}

// src/adapters/gitea/env.ts
var NOT_FOUND = /HTTP 404|404 Not Found|Not Found|repository not found/i;
var FORBIDDEN = /HTTP 403|403 Forbidden|Forbidden|permission denied/i;
var TEA_MISSING = "\u672A\u627E\u5230 tea \u53EF\u6267\u884C\u6587\u4EF6";
var AUTH_FAILURE = /tea login add|not logged in|no token|token.*(?:expired|invalid)|authentication failed|bad credentials|HTTP 401|Unauthorized/i;
function createGiteaEnvProbe(deps) {
  return {
    kind: "gitea",
    async cli(workspaceRoot) {
      try {
        const output = await deps.run("tea", ["--version"], { cwd: workspaceRoot });
        return { status: "pass", detail: output.executable ?? "tea" };
      } catch (error) {
        if (isCommandNotFound(error)) {
          return { status: "fail", detail: TEA_MISSING, reason: "cli-missing" };
        }
        return { status: "pass", detail: "tea" };
      }
    },
    async auth(workspaceRoot, remote) {
      if (remote === void 0) {
        return { status: "fail", detail: "\u6CA1\u6709\u53EF\u6838\u5BF9\u7684 Gitea \u8FDC\u7AEF", reason: "cli-unauthenticated" };
      }
      const host = normalizeHost(remote.host);
      let output;
      try {
        const result = await deps.run("tea", ["logins", "list", "--output", "json"], {
          cwd: workspaceRoot
        });
        output = result.stdout;
      } catch (error) {
        if (isCommandNotFound(error)) {
          return { status: "fail", detail: TEA_MISSING, reason: "cli-missing" };
        }
        return { status: "fail", detail: `\u672A\u767B\u5F55 ${host}`, reason: "cli-unauthenticated" };
      }
      if (!parseTeaLoginHosts(output).includes(host)) {
        return { status: "fail", detail: `\u672A\u767B\u5F55 ${host}`, reason: "cli-unauthenticated" };
      }
      return { status: "pass", detail: `\u5DF2\u767B\u5F55 ${host}` };
    },
    async repository(workspaceRoot, remote) {
      const repository = repositorySlug(remote);
      if (repository === void 0) {
        return {
          status: "fail",
          detail: "\u5F53\u524D\u8FDC\u7AEF\u4E0D\u662F Gitea \u4ED3\u5E93\uFF08\u9700\u8981 owner/repo \u4E24\u6BB5\u8DEF\u5F84\uFF09",
          reason: "repository-forbidden"
        };
      }
      try {
        const output = await deps.run("tea", ["api", "--include", `/repos/${repository}`], {
          cwd: workspaceRoot
        });
        return repositoryResponse(parseApiResponse(output.stdout, output.stderr), repository);
      } catch (error) {
        return repositoryFailure(error);
      }
    }
  };
}
function repositoryResponse(response, repository) {
  if (response.status < 400) return { status: "pass", detail: `\u53EF\u8BBF\u95EE ${repository}` };
  if (response.status === 401) {
    return { status: "fail", detail: "\u4EE4\u724C\u5DF2\u5931\u6548\uFF0C\u8BF7\u91CD\u65B0\u767B\u5F55", reason: "cli-unauthenticated" };
  }
  if (response.status === 403) {
    return { status: "fail", detail: `\u65E0\u6743\u8BBF\u95EE ${repository}`, reason: "repository-forbidden" };
  }
  if (response.status === 404) {
    return { status: "fail", detail: `\u4ED3\u5E93\u4E0D\u5B58\u5728\uFF1A${repository}`, reason: "repository-not-found" };
  }
  return {
    status: "fail",
    detail: `Gitea \u8FD4\u56DE HTTP ${String(response.status)}`,
    reason: "repository-forbidden"
  };
}
function repositoryFailure(error) {
  if (isCommandNotFound(error)) {
    return { status: "fail", detail: TEA_MISSING, reason: "cli-missing" };
  }
  if (error instanceof CommandError) {
    if (isNetworkFailure(error.stderr)) {
      return { status: "fail", detail: "\u7F51\u7EDC\u4E0D\u53EF\u8FBE\u6216\u8BF7\u6C42\u8D85\u65F6", reason: "repository-network" };
    }
    if (AUTH_FAILURE.test(error.stderr)) {
      return { status: "fail", detail: "\u4EE4\u724C\u5DF2\u5931\u6548\uFF0C\u8BF7\u91CD\u65B0\u767B\u5F55", reason: "cli-unauthenticated" };
    }
    if (NOT_FOUND.test(error.stderr)) {
      return {
        status: "fail",
        detail: "\u4ED3\u5E93\u4E0D\u5B58\u5728\uFF0C\u6216\u5F53\u524D\u8D26\u53F7\u65E0\u6743\u8BBF\u95EE",
        reason: "repository-not-found"
      };
    }
    if (FORBIDDEN.test(error.stderr)) {
      return { status: "fail", detail: "\u6CA1\u6709\u8BBF\u95EE\u6743\u9650", reason: "repository-forbidden" };
    }
  }
  return { status: "fail", detail: "\u6CA1\u6709\u8BBF\u95EE\u6743\u9650\u6216\u4ED3\u5E93\u4E0D\u5B58\u5728", reason: "repository-forbidden" };
}

// src/adapters/github/env.ts
var AUTH_FAILURE2 = /gh auth login|not logged in|authentication failed|bad credentials|HTTP 401|requires authentication|token.*(?:expired|invalid)/i;
var NOT_FOUND2 = /HTTP 404|Not Found|could not resolve to a repository|repository not found/i;
function createGithubEnvProbe(deps) {
  return {
    kind: "github",
    async cli(workspaceRoot) {
      try {
        const output = await deps.run("gh", ["--version"], { cwd: workspaceRoot });
        return { status: "pass", detail: output.executable ?? "gh" };
      } catch (error) {
        if (isCommandNotFound(error)) {
          return { status: "fail", detail: "\u672A\u627E\u5230 gh \u53EF\u6267\u884C\u6587\u4EF6", reason: "cli-missing" };
        }
        return { status: "pass", detail: "gh" };
      }
    },
    async auth(workspaceRoot, remote) {
      const host = normalizeHost(remote?.host ?? GITHUB_HOST);
      try {
        const output = await deps.run("gh", ["auth", "status"], { cwd: workspaceRoot });
        const hosts = parseLoggedInHosts(`${output.stdout}
${output.stderr}`);
        if (hosts.length === 0 || hosts.includes(host)) {
          return { status: "pass", detail: "\u5DF2\u767B\u5F55" };
        }
        return { status: "fail", detail: `\u672A\u767B\u5F55 ${host}`, reason: "cli-unauthenticated" };
      } catch (error) {
        if (isCommandNotFound(error)) {
          return { status: "fail", detail: "\u672A\u627E\u5230 gh \u53EF\u6267\u884C\u6587\u4EF6", reason: "cli-missing" };
        }
        const hosts = error instanceof CommandError ? parseLoggedInHosts(error.stderr) : [];
        if (hosts.includes(host)) return { status: "pass", detail: "\u5DF2\u767B\u5F55" };
        if (error instanceof CommandError && AUTH_FAILURE2.test(error.stderr)) {
          return { status: "fail", detail: "\u672A\u767B\u5F55\u6216\u4EE4\u724C\u5DF2\u5931\u6548", reason: "cli-unauthenticated" };
        }
        return { status: "fail", detail: "\u65E0\u6CD5\u786E\u8BA4\u767B\u5F55\u72B6\u6001", reason: "cli-unauthenticated" };
      }
    },
    async repository(workspaceRoot, remote) {
      const repository = repositorySlug(remote);
      if (repository === void 0) {
        return {
          status: "fail",
          detail: "\u5F53\u524D\u8FDC\u7AEF\u4E0D\u662F GitHub \u4ED3\u5E93",
          reason: "repository-forbidden"
        };
      }
      try {
        await deps.run("gh", ["api", `repos/${repository}`], { cwd: workspaceRoot });
        return { status: "pass", detail: `\u53EF\u8BBF\u95EE ${repository}` };
      } catch (error) {
        return repositoryFailure2(error);
      }
    }
  };
}
function repositoryFailure2(error) {
  if (isCommandNotFound(error)) {
    return { status: "fail", detail: "\u672A\u627E\u5230 gh \u53EF\u6267\u884C\u6587\u4EF6", reason: "cli-missing" };
  }
  if (error instanceof CommandError) {
    if (isNetworkFailure(error.stderr)) {
      return { status: "fail", detail: "\u7F51\u7EDC\u4E0D\u53EF\u8FBE\u6216\u8BF7\u6C42\u8D85\u65F6", reason: "repository-network" };
    }
    if (NOT_FOUND2.test(error.stderr)) {
      return {
        status: "fail",
        detail: "\u4ED3\u5E93\u4E0D\u5B58\u5728\uFF0C\u6216\u5F53\u524D\u8D26\u53F7\u65E0\u6743\u8BBF\u95EE",
        reason: "repository-not-found"
      };
    }
    if (AUTH_FAILURE2.test(error.stderr)) {
      return { status: "fail", detail: "\u4EE4\u724C\u5DF2\u5931\u6548", reason: "cli-unauthenticated" };
    }
  }
  return { status: "fail", detail: "\u6CA1\u6709\u8BBF\u95EE\u6743\u9650\u6216\u4ED3\u5E93\u4E0D\u5B58\u5728", reason: "repository-forbidden" };
}

// src/adapters/gitlab/parse.ts
var GITLAB_AUTHOR_FIELDS = {
  login: "username",
  displayName: "name",
  avatarUrl: "avatar_url"
};
function parseIssuesPage2(output) {
  const payload = parseJson2(output);
  if (!Array.isArray(payload)) throw invalid2("\u5DE5\u5355\u5217\u8868\u4E0D\u662F\u6570\u7EC4");
  return payload.map((value, index) => parseIssue2(value, index));
}
function hasNativeBlockingLinks(output) {
  const payload = parseJson2(output);
  if (!Array.isArray(payload)) throw invalid2("\u5DE5\u5355\u94FE\u63A5\u4E0D\u662F\u6570\u7EC4");
  return payload.some(
    (link) => isRecord(link) && typeof link.link_type === "string" && (link.link_type === "is_blocked_by" || link.link_type === "blocks")
  );
}
function parseNativeBlockers(output) {
  const payload = parseJson2(output);
  const links = Array.isArray(payload) ? payload : readLinksField(payload);
  if (links === void 0) throw invalid2("\u5DE5\u5355\u94FE\u63A5\u4E0D\u662F\u6570\u7EC4");
  let open = 0;
  const refs = [];
  for (const link of links) {
    if (!isRecord(link)) continue;
    if (link.link_type !== "is_blocked_by") continue;
    const iid = link.iid;
    if (typeof iid === "number" && Number.isInteger(iid) && iid > 0) refs.push(iid);
    if (link.state === "closed") continue;
    open += 1;
  }
  return { open, refs };
}
function parseBlockedByCounts(output) {
  const payload = parseJson2(output);
  if (!isRecord(payload)) throw invalid2("\u963B\u585E\u8BA1\u6570\u54CD\u5E94\u4E0D\u662F\u5BF9\u8C61");
  const errors = payload.errors;
  if (Array.isArray(errors) && errors.length > 0) {
    const first = errors[0];
    const message = isRecord(first) && typeof first.message === "string" ? first.message : "\u672A\u77E5 GraphQL \u9519\u8BEF";
    throw invalid2(`\u963B\u585E\u8BA1\u6570\u67E5\u8BE2\u5931\u8D25\uFF1A${message}`);
  }
  const data = payload.data;
  if (!isRecord(data)) throw invalid2("\u963B\u585E\u8BA1\u6570\u54CD\u5E94\u7F3A\u5C11 data");
  const project = data.project;
  if (!isRecord(project)) throw invalid2("\u963B\u585E\u8BA1\u6570\u54CD\u5E94\u7F3A\u5C11 project");
  const issues = project.issues;
  if (!isRecord(issues)) throw invalid2("\u963B\u585E\u8BA1\u6570\u54CD\u5E94\u7F3A\u5C11 project.issues");
  const nodes = issues.nodes;
  if (!Array.isArray(nodes)) throw invalid2("\u963B\u585E\u8BA1\u6570\u54CD\u5E94\u7684 nodes \u4E0D\u662F\u6570\u7EC4");
  const counts = /* @__PURE__ */ new Map();
  for (const node of nodes) {
    if (!isRecord(node)) throw invalid2("\u963B\u585E\u8BA1\u6570\u8282\u70B9\u4E0D\u662F\u5BF9\u8C61");
    const iid = readIid(node.iid);
    const count = node.blockedByCount;
    if (count === void 0 || count === null) continue;
    if (typeof count !== "number" || !Number.isInteger(count) || count < 0) {
      throw invalid2(`\u7B2C ${String(iid)} \u5F20\u7968\u7684 blockedByCount \u4E0D\u662F\u975E\u8D1F\u6574\u6570`);
    }
    counts.set(iid, count);
  }
  return counts;
}
function parseWorkItemHierarchy(output) {
  const payload = parseJson2(output);
  if (!isRecord(payload)) throw invalid2("\u5DE5\u4F5C\u9879\u5C42\u7EA7\u54CD\u5E94\u4E0D\u662F\u5BF9\u8C61");
  const errors = payload.errors;
  if (Array.isArray(errors) && errors.length > 0) {
    const first = errors[0];
    const message = isRecord(first) && typeof first.message === "string" ? first.message : "\u672A\u77E5 GraphQL \u9519\u8BEF";
    throw invalid2(`\u5DE5\u4F5C\u9879\u5C42\u7EA7\u67E5\u8BE2\u5931\u8D25\uFF1A${message}`);
  }
  const data = payload.data;
  if (!isRecord(data)) throw invalid2("\u5DE5\u4F5C\u9879\u5C42\u7EA7\u54CD\u5E94\u7F3A\u5C11 data");
  const project = data.project;
  if (!isRecord(project)) throw invalid2("\u5DE5\u4F5C\u9879\u5C42\u7EA7\u54CD\u5E94\u7F3A\u5C11 project");
  const workItems = project.workItems;
  if (!isRecord(workItems)) throw invalid2("\u5DE5\u4F5C\u9879\u5C42\u7EA7\u54CD\u5E94\u7F3A\u5C11 project.workItems");
  const nodes = workItems.nodes;
  if (!Array.isArray(nodes)) throw invalid2("\u5DE5\u4F5C\u9879\u5C42\u7EA7\u54CD\u5E94\u7684 nodes \u4E0D\u662F\u6570\u7EC4");
  const parents = /* @__PURE__ */ new Map();
  for (const node of nodes) {
    if (!isRecord(node)) continue;
    const iid = lenientIid(node.iid);
    if (iid === void 0) continue;
    const parent = readParentNode(node.widgets);
    if (parent === void 0) continue;
    const parentIid = lenientIid(parent.iid);
    if (parentIid === void 0) continue;
    const type = parent.workItemType;
    const typeName = isRecord(type) && typeof type.name === "string" ? type.name.toLowerCase() : "";
    if (typeName === "issue" || typeName === "task") {
      parents.set(iid, `#${String(parentIid)}`);
    } else if (typeName === "epic") {
      parents.set(iid, `&${String(parentIid)}`);
    }
  }
  return parents;
}
function readParentNode(value) {
  if (!Array.isArray(value)) return void 0;
  for (const widget of value) {
    if (!isRecord(widget) || !Object.hasOwn(widget, "parent")) continue;
    const parent = widget.parent;
    if (isRecord(parent)) return parent;
  }
  return void 0;
}
function lenientIid(value) {
  if (typeof value === "number" && Number.isInteger(value) && value > 0) return value;
  if (typeof value === "string" && /^\d+$/.test(value)) {
    const iid = Number.parseInt(value, 10);
    if (Number.isInteger(iid) && iid > 0) return iid;
  }
  return void 0;
}
function encodeProjectPath(path) {
  return encodeURIComponent(path);
}
function parseIssue2(value, index) {
  if (!isRecord(value)) throw invalid2(`\u7B2C ${String(index + 1)} \u5F20\u7968\u4E0D\u662F\u5BF9\u8C61`);
  const iid = value.iid;
  if (typeof iid !== "number" || !Number.isInteger(iid) || iid <= 0) {
    throw invalid2(`\u7B2C ${String(index + 1)} \u5F20\u7968\u7684\u7F16\u53F7\u4E0D\u5408\u6CD5`);
  }
  const title = readString3(value.title, `\u7B2C ${String(iid)} \u5F20\u7968\u7684\u6807\u9898`);
  const state = readState3(value.state, iid);
  const closedAt = readClosedAt2(value.closed_at, iid);
  const url = readOptionalString(value.web_url);
  const description = typeof value.description === "string" ? value.description : "";
  const excerpt = plainExcerpt(stripLeadingBlockedBy(description));
  const commentCount = readNonNegativeCount2(value.user_notes_count);
  return {
    ticket: {
      ref: `#${String(iid)}`,
      number: iid,
      title,
      state,
      labels: readLabels2(value.labels),
      author: readAuthor2(value.author, GITLAB_AUTHOR_FIELDS),
      assignees: readAuthors(value.assignees, GITLAB_AUTHOR_FIELDS),
      createdAt: readString3(value.created_at, `\u7B2C ${String(iid)} \u5F20\u7968\u7684\u521B\u5EFA\u65F6\u95F4`),
      updatedAt: readString3(value.updated_at, `\u7B2C ${String(iid)} \u5F20\u7968\u7684\u66F4\u65B0\u65F6\u95F4`),
      openBlockers: 0,
      blockedBy: [],
      ...closedAt === void 0 ? {} : { closedAt },
      ...url === null ? {} : { url },
      ...excerpt === void 0 ? {} : { excerpt },
      ...commentCount === void 0 ? {} : { commentCount }
    },
    description,
    hasBlockingIssuesCount: Object.hasOwn(value, "blocking_issues_count")
  };
}
function readNonNegativeCount2(value) {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) return void 0;
  return value;
}
function stripLeadingBlockedBy(text) {
  return text.replace(/^\s*Blocked by:\s*[^\n]*(?:\r?\n|$)/i, "");
}
function readState3(value, iid) {
  if (value === "opened") return "open";
  if (value === "closed") return "closed";
  throw invalid2(`\u7B2C ${String(iid)} \u5F20\u7968\u7684\u72B6\u6001\u4E0D\u5408\u6CD5`);
}
function readLabels2(value) {
  if (!Array.isArray(value)) return [];
  return value.flatMap((label) => {
    if (typeof label === "string" && label.length > 0) return [label];
    if (isRecord(label) && typeof label.name === "string" && label.name.length > 0) {
      return [label.name];
    }
    return [];
  });
}
function readIid(value) {
  if (typeof value === "number" && Number.isInteger(value) && value > 0) return value;
  if (typeof value === "string" && /^\d+$/.test(value)) {
    const iid = Number.parseInt(value, 10);
    if (Number.isInteger(iid) && iid > 0) return iid;
  }
  throw invalid2("\u963B\u585E\u8BA1\u6570\u91CC\u7684\u5DE5\u5355\u7F16\u53F7\u4E0D\u5408\u6CD5");
}
function readString3(value, field) {
  if (typeof value !== "string" || value.length === 0) {
    throw invalid2(`${field} \u4E0D\u662F\u975E\u7A7A\u5B57\u7B26\u4E32`);
  }
  return value;
}
function readClosedAt2(value, iid) {
  if (value === void 0 || value === null) return void 0;
  if (typeof value !== "string" || value.length === 0) {
    throw invalid2(`\u7B2C ${String(iid)} \u5F20\u7968\u7684\u5173\u95ED\u65F6\u95F4\u4E0D\u5408\u6CD5`);
  }
  return value;
}
function parseJson2(output) {
  try {
    return JSON.parse(output);
  } catch (error) {
    throw new TrackerError("fetch-failed", "GitLab \u8FD4\u56DE\u7684\u4E0D\u662F\u6709\u6548 JSON\u3002", { cause: error });
  }
}
function parseCurrentUsername(output) {
  let payload;
  try {
    payload = JSON.parse(output);
  } catch {
    return null;
  }
  return readLogin(payload, "username");
}
function readLinksField(payload) {
  if (!isRecord(payload)) return void 0;
  return Array.isArray(payload.links) ? payload.links : void 0;
}
function invalid2(message) {
  return new TrackerError("fetch-failed", `\u5DE5\u5355\u6570\u636E\u683C\u5F0F\u4E0D\u6B63\u786E\uFF1A${message}`);
}

// src/adapters/gitlab/env.ts
var AUTH_FAILURE3 = /glab auth login|not logged in|no token|token.*(?:expired|invalid)|HTTP 401/i;
var NOT_FOUND3 = /HTTP 404|404 Not Found|Project Not Found|project not found/i;
function createGitlabEnvProbe(deps) {
  return {
    kind: "gitlab",
    async cli(workspaceRoot) {
      try {
        const output = await deps.run("glab", ["--version"], { cwd: workspaceRoot });
        return { status: "pass", detail: output.executable ?? "glab" };
      } catch (error) {
        if (isCommandNotFound(error)) {
          return { status: "fail", detail: "\u672A\u627E\u5230 glab \u53EF\u6267\u884C\u6587\u4EF6", reason: "cli-missing" };
        }
        return { status: "pass", detail: "glab" };
      }
    },
    async auth(workspaceRoot, remote) {
      if (remote === void 0) {
        return { status: "fail", detail: "\u6CA1\u6709\u53EF\u6838\u5BF9\u7684 GitLab \u8FDC\u7AEF", reason: "cli-unauthenticated" };
      }
      const host = normalizeHost(remote.host);
      let output;
      try {
        const result = await deps.run("glab", ["auth", "status"], { cwd: workspaceRoot });
        output = `${result.stdout}
${result.stderr}`;
      } catch (error) {
        if (isCommandNotFound(error)) {
          return { status: "fail", detail: "\u672A\u627E\u5230 glab \u53EF\u6267\u884C\u6587\u4EF6", reason: "cli-missing" };
        }
        output = error instanceof CommandError ? error.stderr : "";
      }
      const hosts = parseLoggedInHosts(output);
      if (!hosts.includes(host)) {
        return { status: "fail", detail: `\u672A\u767B\u5F55 ${host}`, reason: "cli-unauthenticated" };
      }
      return { status: "pass", detail: `\u5DF2\u767B\u5F55 ${host}` };
    },
    async repository(workspaceRoot, remote) {
      if (remote === void 0) {
        return {
          status: "fail",
          detail: "\u5F53\u524D\u8FDC\u7AEF\u4E0D\u662F GitLab \u9879\u76EE",
          reason: "repository-forbidden"
        };
      }
      try {
        const endpoint = `projects/${encodeProjectPath(remote.path)}`;
        await deps.run("glab", ["api", endpoint], { cwd: workspaceRoot });
        return { status: "pass", detail: `\u53EF\u8BBF\u95EE ${remote.path}` };
      } catch (error) {
        return repositoryFailure3(error);
      }
    }
  };
}
function repositoryFailure3(error) {
  if (isCommandNotFound(error)) {
    return { status: "fail", detail: "\u672A\u627E\u5230 glab \u53EF\u6267\u884C\u6587\u4EF6", reason: "cli-missing" };
  }
  if (error instanceof CommandError) {
    if (isNetworkFailure(error.stderr)) {
      return { status: "fail", detail: "\u7F51\u7EDC\u4E0D\u53EF\u8FBE\u6216\u8BF7\u6C42\u8D85\u65F6", reason: "repository-network" };
    }
    if (NOT_FOUND3.test(error.stderr)) {
      return {
        status: "fail",
        detail: "\u9879\u76EE\u4E0D\u5B58\u5728\uFF0C\u6216\u5F53\u524D\u8D26\u53F7\u65E0\u6743\u8BBF\u95EE",
        reason: "repository-not-found"
      };
    }
    if (AUTH_FAILURE3.test(error.stderr)) {
      return { status: "fail", detail: "\u4EE4\u724C\u5DF2\u5931\u6548", reason: "cli-unauthenticated" };
    }
  }
  return { status: "fail", detail: "\u6CA1\u6709\u8BBF\u95EE\u6743\u9650\u6216\u4ED3\u5E93\u4E0D\u5B58\u5728", reason: "repository-forbidden" };
}

// src/core/markdown.ts
var HEADING = /^#\s+(.+?)\s*$/;
var COMMENTS_HEADING = /^##\s+Comments\b/i;
var STATUS = /^\s*Status:\s*(.+?)\s*$/i;
var BLOCKED_BY = /^\s*Blocked by:\s*(.*?)\s*$/i;
var PARENT = /^\s*Parent:\s*(.*?)\s*$/i;
var FILE_NUMBER = /^(\d+)(?:-|\.md$)/;
var REFERENCE = /\d+/g;
function parseMarkdownTickets(files) {
  const byFeature = /* @__PURE__ */ new Map();
  for (const file of files) {
    const number = fileNumber(file.name);
    if (number === void 0) continue;
    const numbers = byFeature.get(file.feature) ?? /* @__PURE__ */ new Map();
    numbers.set(number, file);
    byFeature.set(file.feature, numbers);
  }
  return files.map((file) => {
    const siblings = byFeature.get(file.feature);
    const blockers = blockersOf(file, siblings);
    const parent = parentOf(file, siblings);
    const detail = parseMarkdownDetail(file.content, titleOf(file));
    const excerpt = plainExcerpt(excerptBody(detail.body));
    return {
      ref: file.path,
      number: null,
      title: titleOf(file),
      state: markdownState(file.content),
      labels: markdownLabels(file.content),
      author: null,
      assignees: [],
      createdAt: file.createdAt,
      updatedAt: file.updatedAt,
      openBlockers: blockers.openBlockers,
      blockedBy: blockers.blockedBy,
      commentCount: detail.comments.length,
      ...parent === void 0 ? {} : { parent },
      ...excerpt === void 0 ? {} : { excerpt }
    };
  });
}
function workspaceName(workspaceRoot) {
  const trimmed = workspaceRoot.replace(/[\\/]+$/, "");
  if (trimmed.length === 0) return workspaceRoot;
  const separator = Math.max(trimmed.lastIndexOf("/"), trimmed.lastIndexOf("\\"));
  if (separator === -1) return trimmed;
  return trimmed.slice(separator + 1);
}
function titleFromFileName(name) {
  const withoutExtension = name.replace(/\.md$/i, "");
  const withoutNumber = withoutExtension.replace(/^\d+-/, "");
  return withoutNumber.length > 0 ? withoutNumber : withoutExtension;
}
function markdownLabels(content) {
  const status = parseTicketStatus(content);
  return status === void 0 ? [] : [status];
}
function markdownState(content) {
  return parseTicketStatus(content) === "resolved" ? "closed" : "open";
}
function titleOf(file) {
  const heading = firstHeading(file.content);
  return heading ?? titleFromFileName(file.name);
}
function firstHeading(content) {
  for (const line of content.split("\n")) {
    const match = HEADING.exec(line.trimEnd());
    if (match !== null) return match[1];
  }
  return void 0;
}
function parseTicketStatus(content) {
  for (const line of preambleOf(content).split("\n")) {
    const match = STATUS.exec(line);
    if (match === null) continue;
    const value = match[1]?.trim().split(/\s+/)[0]?.toLowerCase();
    if (value !== void 0 && value.length > 0) return value;
  }
  return void 0;
}
function blockersOf(file, siblings) {
  const empty = { openBlockers: 0, blockedBy: [] };
  if (siblings === void 0) return empty;
  const line = blockedByLine(file.content);
  if (line === void 0) return empty;
  let openBlockers = 0;
  const blockedBy = [];
  const seen = /* @__PURE__ */ new Set();
  for (const reference of referencedNumbers(line)) {
    if (seen.has(reference)) continue;
    seen.add(reference);
    const blocker = siblings.get(reference);
    if (blocker === void 0 || parseTicketStatus(blocker.content) !== "resolved")
      openBlockers += 1;
    if (blocker !== void 0) blockedBy.push(blocker.path);
  }
  return { openBlockers, blockedBy };
}
function blockedByLine(content) {
  for (const line of preambleOf(content).split("\n")) {
    const match = BLOCKED_BY.exec(line);
    if (match !== null) return match[1] ?? "";
  }
  return void 0;
}
function parentOf(file, siblings) {
  if (siblings === void 0) return void 0;
  const line = parentLine(file.content);
  if (line === void 0) return void 0;
  const [reference] = referencedNumbers(line);
  if (reference === void 0 || reference === fileNumber(file.name)) return void 0;
  return siblings.get(reference)?.path;
}
function parentLine(content) {
  for (const line of preambleOf(content).split("\n")) {
    const match = PARENT.exec(line);
    if (match !== null) return match[1] ?? "";
  }
  return void 0;
}
function preambleOf(content) {
  const heading = /^##\s+Comments\b/im.exec(content);
  return heading === null ? content : content.slice(0, heading.index);
}
function excerptBody(body) {
  const lines = body.split("\n");
  let index = 0;
  while (index < lines.length) {
    const line = lines[index] ?? "";
    if (line.trim().length === 0 || STATUS.test(line) || BLOCKED_BY.test(line) || PARENT.test(line)) {
      index += 1;
      continue;
    }
    break;
  }
  return lines.slice(index).join("\n");
}
function referencedNumbers(line) {
  const numbers = [];
  for (const match of line.matchAll(REFERENCE)) {
    const value = Number.parseInt(match[0], 10);
    if (Number.isInteger(value)) numbers.push(value);
  }
  return numbers;
}
function fileNumber(name) {
  const match = FILE_NUMBER.exec(name);
  if (match === null) return void 0;
  const value = Number.parseInt(match[1] ?? "", 10);
  return Number.isInteger(value) ? value : void 0;
}
function parseMarkdownDetail(content, fallbackTitle) {
  const lines = content.split("\n");
  const headingIndex = lines.findIndex((line) => HEADING.test(line.trimEnd()));
  const commentsIndex = lines.findIndex((line) => COMMENTS_HEADING.test(line.trimEnd()));
  const heading = headingIndex === -1 ? void 0 : HEADING.exec(lines[headingIndex]?.trimEnd() ?? "");
  const bodyStart = headingIndex === -1 ? 0 : headingIndex + 1;
  const bodyEnd = commentsIndex === -1 ? lines.length : commentsIndex;
  return {
    title: heading?.[1] ?? fallbackTitle,
    body: lines.slice(bodyStart, bodyEnd).join("\n").trim(),
    comments: commentsIndex === -1 ? [] : lines.slice(commentsIndex + 1).join("\n").split(/\n\s*\n/).map((paragraph) => paragraph.trim()).filter((paragraph) => paragraph.length > 0)
  };
}

// src/adapters/markdown/files.ts
var import_promises3 = require("node:fs/promises");
function joinPath(base, ...segments) {
  return [base.replace(/[\\/]+$/, ""), ...segments].join("/");
}
function createNodeWorkspaceFiles() {
  return {
    async listDirectory(path) {
      try {
        const entries = await (0, import_promises3.readdir)(path, { withFileTypes: true });
        return entries.map((entry) => ({
          name: entry.name,
          kind: entry.isDirectory() ? "directory" : "file"
        }));
      } catch (error) {
        if (isMissingFile(error)) return void 0;
        throw error;
      }
    },
    async readTextFile(path) {
      return (0, import_promises3.readFile)(path, "utf8");
    },
    async statFile(path) {
      const info = await (0, import_promises3.stat)(path);
      return {
        // 部分文件系统拿不到 birthtime，退回 mtime 比显示 1970 年更诚实。
        createdAt: info.birthtimeMs > 0 ? info.birthtimeMs : info.mtimeMs,
        updatedAt: info.mtimeMs
      };
    }
  };
}
async function readLocalTicketFiles(files, workspaceRoot) {
  const scratch = joinPath(workspaceRoot, ".scratch");
  const features = await files.listDirectory(scratch);
  if (features === void 0) return void 0;
  const tickets = [];
  for (const feature of sortEntries(features)) {
    if (feature.kind !== "directory") continue;
    const issuesDirectory = joinPath(scratch, feature.name, "issues");
    const entries = await files.listDirectory(issuesDirectory);
    if (entries === void 0) continue;
    for (const entry of sortEntries(entries)) {
      if (entry.kind !== "file" || !entry.name.endsWith(".md")) continue;
      const path = joinPath(issuesDirectory, entry.name);
      const [content, timestamps] = await Promise.all([
        files.readTextFile(path),
        files.statFile(path)
      ]);
      tickets.push({
        path: `.scratch/${feature.name}/issues/${entry.name}`,
        feature: feature.name,
        name: entry.name,
        content,
        createdAt: new Date(timestamps.createdAt).toISOString(),
        updatedAt: new Date(timestamps.updatedAt).toISOString()
      });
    }
  }
  return tickets;
}
function sortEntries(entries) {
  return [...entries].sort(
    (left, right) => left.name < right.name ? -1 : left.name > right.name ? 1 : 0
  );
}
async function readChangedTicketFiles(files, workspaceRoot, since) {
  const scratch = joinPath(workspaceRoot, ".scratch");
  const features = await files.listDirectory(scratch);
  if (features === void 0) return void 0;
  const changed2 = [];
  const context = [];
  for (const feature of sortEntries(features)) {
    if (feature.kind !== "directory") continue;
    const issuesDirectory = joinPath(scratch, feature.name, "issues");
    const entries = await files.listDirectory(issuesDirectory);
    if (entries === void 0) continue;
    const candidates = sortEntries(entries).filter(
      (entry) => entry.kind === "file" && entry.name.endsWith(".md")
    );
    if (candidates.length === 0) continue;
    const moved = [];
    const untouched = [];
    for (const entry of candidates) {
      const path = joinPath(issuesDirectory, entry.name);
      const timestamps = await files.statFile(path);
      if (timestamps.updatedAt > since) {
        moved.push(await readTicketFile2(files, feature.name, entry.name, path, timestamps));
      } else {
        untouched.push({ entry, timestamps });
      }
    }
    if (moved.length === 0) continue;
    changed2.push(...moved);
    for (const sibling of referencedSiblings(moved, untouched, feature.name)) {
      const path = joinPath(issuesDirectory, sibling.entry.name);
      context.push(
        await readTicketFile2(files, feature.name, sibling.entry.name, path, sibling.timestamps)
      );
    }
  }
  return { changed: changed2, context };
}
function referencedSiblings(moved, untouched, feature) {
  const movedPaths = new Set(moved.map((file) => file.path));
  const placeholders = untouched.map(({ entry }) => ({
    path: `.scratch/${feature}/issues/${entry.name}`,
    feature,
    name: entry.name,
    content: "",
    createdAt: "",
    updatedAt: ""
  }));
  const probe = parseMarkdownTickets([...moved, ...placeholders]);
  const referenced = /* @__PURE__ */ new Set();
  for (const ticket of probe) {
    if (!movedPaths.has(ticket.ref)) continue;
    for (const ref of ticket.blockedBy ?? []) referenced.add(ref);
    if (ticket.parent !== void 0) referenced.add(ticket.parent);
  }
  return untouched.filter(({ entry }) => referenced.has(`.scratch/${feature}/issues/${entry.name}`));
}
async function readTicketFile2(files, feature, name, path, timestamps) {
  const content = await files.readTextFile(path);
  return {
    path: `.scratch/${feature}/issues/${name}`,
    feature,
    name,
    content,
    createdAt: new Date(timestamps.createdAt).toISOString(),
    updatedAt: new Date(timestamps.updatedAt).toISOString()
  };
}
function isMissingFile(error) {
  return typeof error === "object" && error !== null && "code" in error && (error.code === "ENOENT" || error.code === "ENOTDIR");
}

// src/adapters/markdown/env.ts
function createLocalIssuesProbe(deps) {
  return async (workspaceRoot) => {
    const tickets = await readLocalTicketFiles(deps.files, workspaceRoot);
    if (tickets === void 0) return { status: "no-scratch" };
    if (tickets.length === 0) return { status: "no-files" };
    const unparsable = tickets.filter((ticket) => parseTicketStatus(ticket.content) === void 0).map((ticket) => ticket.path);
    if (unparsable.length > 0) return { status: "unparsable", files: unparsable };
    return { status: "found", files: tickets.map((ticket) => ticket.path) };
  };
}

// src/protocol/labels.ts
var TRACKER_LABELS = {
  /** 规格完整、可以直接交给 agent 的票。 */
  readyForAgent: "ready-for-agent",
  /** 还没定性，需要维护者先评估。 */
  needsTriage: "needs-triage",
  /** 还在等报告人补信息。 */
  needsInfo: "needs-info",
  /** 需要人工实现，不交给 agent。 */
  readyForHuman: "ready-for-human",
  /** 已经决定不做。 */
  wontfix: "wontfix",
  /** 缺陷分类。 */
  bug: "bug",
  /** 需求分类。 */
  enhancement: "enhancement"
};
var TRIAGE_LABELS = [
  TRACKER_LABELS.needsTriage,
  TRACKER_LABELS.needsInfo,
  TRACKER_LABELS.readyForAgent,
  TRACKER_LABELS.readyForHuman,
  TRACKER_LABELS.wontfix
];

// src/protocol/log-events.ts
var LOG_EVENTS = {
  /** 一次工单拉取或阻塞补齐；`stage` 区分列表与补齐两段耗时。 */
  snapshot: "tracker.snapshot",
  /** 一次工单详情读取或变更提交。 */
  ticket: "tracker.ticket",
  /** 一次环境检查。 */
  envCheck: "env.check"
};
var SNAPSHOT_STAGES = {
  list: "list",
  blockers: "blockers"
};
var TICKET_ACTIONS = {
  get: "get",
  update: "update",
  options: "options",
  delete: "delete",
  worktree: "worktree"
};

// src/protocol/tracker.ts
var RPC_METHODS = {
  /** 读缓存；没有缓存时拉取一次。阻塞信息可能尚未定稿。 */
  snapshotGet: "snapshot.get",
  /** 忽略缓存，强制拉取。 */
  snapshotRefresh: "snapshot.refresh",
  /** 按快照给出的游标取下一段工单，追加到已加载的列表；没有更多时原样返回。 */
  snapshotLoadMore: "snapshot.loadMore",
  /** 补齐原生阻塞信息；快照已定稿时直接返回缓存。同一工作区的进行中请求会复用。 */
  snapshotResolveBlockers: "snapshot.resolveBlockers",
  /** 读取本地快照库的信息；带确认词时可以清空它。 */
  snapshotCache: "snapshot.cache",
  /** 重新跑一次环境检查；同一工作区的进行中请求会复用。 */
  envCheck: "env.check",
  /** 读取单张工单详情；只在打开详情时请求，不进入列表快照。 */
  ticketGet: "ticket.get",
  /** 应用一次工单变更；成功后界面重新读取详情并刷新列表快照。 */
  ticketUpdate: "ticket.update",
  /** 读取仓库的标签与可分配用户，供详情里添加标签、分配人时补全。 */
  ticketOptions: "ticket.options",
  /** 永久删除一张工单；必须带 `confirm: 'delete'`，宿主再按权限拒绝或执行。 */
  ticketDelete: "ticket.delete",
  /** 创建或定位当前仓库中与工单关联的 Git 工作树。 */
  ticketWorktree: "ticket.worktree",
  /** 仅显式请求时，为已核验的工作树新建空白 Herdr Codex 会话。 */
  ticketHerdr: "ticket.herdr"
};
var AVATAR_READ_METHOD = "avatar.read";
var SNAPSHOT_CLEAR_CONFIRMATION = "clear-cache";
var TICKET_DELETE_CONFIRMATION = "delete";
var ERROR_CODES = {
  ghMissing: "gh-missing",
  ghUnauthenticated: "gh-unauthenticated",
  glabMissing: "glab-missing",
  glabUnauthenticated: "glab-unauthenticated",
  teaMissing: "tea-missing",
  teaUnauthenticated: "tea-unauthenticated",
  markdownReadFailed: "markdown-read-failed",
  fetchFailed: "fetch-failed",
  /** 编号不存在或工单已被删除。 */
  ticketNotFound: "ticket-not-found",
  /** 当前后端不提供所请求的详情或写能力。 */
  capabilityUnsupported: "capability-unsupported",
  /** 机器上找不到可用的 Alma 命令行；环境检查里能定位到具体解决方式。 */
  almaMissing: "alma-missing",
  /** Alma 命令行存在，但创建 worktree 失败；消息里带命令行的诊断。 */
  worktreeCreateFailed: "worktree-create-failed",
  invalidParams: "invalid-params",
  unknownMethod: "unknown-method",
  invalidRequest: "invalid-request",
  internal: "internal"
};
var ERROR_BACKENDS = {
  [ERROR_CODES.ghMissing]: "github",
  [ERROR_CODES.ghUnauthenticated]: "github",
  [ERROR_CODES.glabMissing]: "gitlab",
  [ERROR_CODES.glabUnauthenticated]: "gitlab",
  [ERROR_CODES.teaMissing]: "gitea",
  [ERROR_CODES.teaUnauthenticated]: "gitea"
};
var ENV_ISSUE_ERROR_CODES = [
  ...Object.keys(ERROR_BACKENDS),
  ERROR_CODES.almaMissing
];

// src/worker/avatar-service.ts
var DEFAULT_TIMEOUT_MS = 8e3;
var DEFAULT_MAX_BYTES = 1024 * 1024;
function createAvatarService(deps = {}) {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const timeoutMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxBytes = deps.maxBytes ?? DEFAULT_MAX_BYTES;
  return {
    async read(params, signal) {
      const url = readAvatarUrl(params);
      if (url === null) {
        return failure(ERROR_CODES.invalidParams, "\u5934\u50CF\u5730\u5740\u4E0D\u662F http(s) \u7EDD\u5BF9\u5730\u5740\u3002");
      }
      return await loadAvatar(fetchImpl, url, timeoutMs, maxBytes, signal);
    }
  };
}
function readAvatarUrl(params) {
  if (!isRecord(params)) return null;
  const value = params["url"];
  if (typeof value !== "string") return null;
  const normalized = normalizeAvatarUrl(value);
  if (normalized === null) return null;
  const url = new URL(normalized);
  if (url.username.length > 0 || url.password.length > 0) return null;
  return url.toString();
}
async function loadAvatar(fetchImpl, url, timeoutMs, maxBytes, signal) {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort();
  }, timeoutMs);
  const abort = () => {
    controller.abort();
  };
  signal?.addEventListener("abort", abort, { once: true });
  try {
    const response = await fetchImpl(url, {
      signal: controller.signal,
      redirect: "follow",
      headers: { accept: "image/*" }
    });
    if (!response.ok) return failure(ERROR_CODES.fetchFailed, `\u8BFB\u53D6\u5934\u50CF\u5931\u8D25\uFF1AHTTP ${response.status}`);
    const mime = readImageMime(response.headers.get("content-type"));
    if (mime === null) return failure(ERROR_CODES.fetchFailed, "\u8FDC\u7AEF\u8FD4\u56DE\u7684\u4E0D\u662F\u56FE\u7247\u3002");
    const bytes = await readBody(response, maxBytes);
    if (bytes === null) return failure(ERROR_CODES.fetchFailed, "\u5934\u50CF\u6587\u4EF6\u8FC7\u5927\u6216\u8BFB\u53D6\u5931\u8D25\u3002");
    return {
      ok: true,
      result: { dataUrl: `data:${mime};base64,${bytes.toString("base64")}` }
    };
  } catch {
    return failure(ERROR_CODES.fetchFailed, "\u8BFB\u53D6\u5934\u50CF\u5931\u8D25\u3002");
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
  }
}
function readImageMime(header) {
  if (header === null) return null;
  const mime = header.split(";")[0]?.trim().toLowerCase() ?? "";
  return /^image\/[a-z0-9.+-]+$/.test(mime) ? mime : null;
}
async function readBody(response, maxBytes) {
  const body = response.body;
  if (body === null) return null;
  const reader = body.getReader();
  const chunks = [];
  let total = 0;
  try {
    for (; ; ) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value === void 0) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks);
}
function failure(code, message) {
  return { ok: false, error: { code, message } };
}

// src/core/blocked-by.ts
var BLOCKED_BY2 = /^\s*Blocked by:\s*(.*)$/im;
var REFERENCE2 = /#?(\d+)/g;
function descriptionBlockerNumbers(description) {
  const line = BLOCKED_BY2.exec(preambleOf2(description));
  if (line === null) return [];
  const seen = /* @__PURE__ */ new Set();
  const numbers = [];
  for (const match of (line[1] ?? "").matchAll(REFERENCE2)) {
    const number = Number.parseInt(match[1] ?? "", 10);
    if (!Number.isInteger(number) || seen.has(number)) continue;
    seen.add(number);
    numbers.push(number);
  }
  return numbers;
}
function countOpenBlockers(numbers, states) {
  let count = 0;
  for (const number of numbers) {
    if (states.get(number) !== "closed") count += 1;
  }
  return count;
}
function hasDescriptionBlockers(description) {
  return BLOCKED_BY2.test(preambleOf2(description));
}
function countDescriptionBlockers(description, states) {
  return countOpenBlockers(descriptionBlockerNumbers(description), states);
}
function remoteBlockerRefs(numbers) {
  return numbers.map((number) => `#${String(number)}`);
}
function resolveOpenBlockers(input) {
  if (input.ticket.state !== "open" || input.ticket.number === null) {
    return { openBlockers: 0, blockedBy: [] };
  }
  const native = input.nativeBlockers;
  if (native !== void 0 && (native.open > 0 || native.refs.length > 0)) {
    return {
      openBlockers: native.open > 0 ? native.open : countDescriptionBlockers(input.text, input.states),
      blockedBy: remoteBlockerRefs(native.refs)
    };
  }
  const numbers = descriptionBlockerNumbers(input.text);
  return {
    openBlockers: countOpenBlockers(numbers, input.states),
    blockedBy: remoteBlockerRefs(numbers)
  };
}
function preambleOf2(description) {
  const heading = /^##\s+Comments\b/im.exec(description);
  return heading === null ? description : description.slice(0, heading.index);
}

// src/core/concurrency.ts
async function mapWithConcurrency(items, limit, worker) {
  const runners = Math.min(Math.max(1, Math.trunc(limit)), items.length);
  const results = /* @__PURE__ */ new Map();
  const errors = [];
  let next = 0;
  const run = async () => {
    while (errors.length === 0) {
      const index = next;
      next += 1;
      const item = items[index];
      if (index >= items.length || item === void 0) return;
      try {
        results.set(index, await worker(item));
      } catch (error) {
        errors.push(error instanceof Error ? error : new Error(String(error)));
      }
    }
  };
  await Promise.all(Array.from({ length: runners }, run));
  const failure7 = errors[0];
  if (failure7 !== void 0) throw failure7;
  return items.map((_, index) => {
    const result = results.get(index);
    if (result === void 0) throw new Error("\u5E76\u53D1\u6620\u5C04\u6CA1\u6709\u8FD4\u56DE\u7ED3\u679C");
    return result;
  });
}

// src/adapters/gitea/shared.ts
var SEGMENT = /^[A-Za-z0-9_.-]+$/;
var AUTH_FAILURE4 = /tea login add|not logged in|no token|token.*(?:expired|invalid)|authentication failed|bad credentials|HTTP 401|HTTP 403|Unauthorized|Forbidden/i;
async function readRepository(run, workspaceRoot) {
  let output;
  try {
    output = (await run("git", ["remote", "-v"], { cwd: workspaceRoot })).stdout;
  } catch (error) {
    throw new TrackerError("fetch-failed", "\u8BFB\u53D6 git \u8FDC\u7AEF\u5931\u8D25\uFF0C\u65E0\u6CD5\u8BC6\u522B Gitea \u4ED3\u5E93\u3002", {
      cause: error
    });
  }
  const remotes = parseRemotes(output);
  const address = pickRemoteAddress(remotes);
  if (address === void 0) {
    throw new TrackerError("fetch-failed", "\u5F53\u524D\u4ED3\u5E93\u7684 origin \u4E0D\u662F\u53EF\u8BC6\u522B\u7684 Gitea \u8FDC\u7AEF\u3002");
  }
  const segments = address.path.split("/");
  const owner = segments[0];
  const name = segments[1];
  if (segments.length !== 2 || owner === void 0 || name === void 0) {
    throw new TrackerError("fetch-failed", "Gitea \u8FDC\u7AEF\u5730\u5740\u65E0\u6CD5\u8BC6\u522B owner/name\u3002");
  }
  if (!SEGMENT.test(owner) || !SEGMENT.test(name)) {
    throw new TrackerError("fetch-failed", "Gitea \u8FDC\u7AEF\u5730\u5740\u65E0\u6CD5\u8BC6\u522B owner/name\u3002");
  }
  return {
    owner,
    name,
    avatarBaseUrl: avatarBaseUrl(pickRemote(remotes)?.url, address.host)
  };
}
function avatarBaseUrl(remoteUrl, host) {
  if (remoteUrl !== void 0) {
    try {
      const url = new URL(remoteUrl.trim());
      if (url.protocol === "http:" || url.protocol === "https:") return url.origin;
    } catch {
    }
  }
  return `https://${host}`;
}
async function callGiteaApi(run, workspaceRoot, endpoint, method) {
  try {
    const args = method === void 0 ? ["api", "--include", endpoint] : ["api", "--include", "--method", method, endpoint];
    const output = await run("tea", args, { cwd: workspaceRoot });
    return parseApiResponse(output.stdout, output.stderr);
  } catch (error) {
    throw mapTeaError(error);
  }
}
function ensureSuccess(response, action) {
  if (response.status < 400) return;
  if (response.status === 401 || response.status === 403) {
    throw new TrackerError(
      "tea-unauthenticated",
      "tea \u672A\u767B\u5F55\u8BE5\u5B9E\u4F8B\u6216\u4EE4\u724C\u5DF2\u5931\u6548\uFF0C\u8BF7\u8FD0\u884C tea login add\u3002"
    );
  }
  throw new TrackerError(
    "fetch-failed",
    `${action}\u5931\u8D25\uFF1AGitea \u8FD4\u56DE HTTP ${String(response.status)}\u3002`
  );
}
async function callTea(run, workspaceRoot, args) {
  try {
    return (await run("tea", args, { cwd: workspaceRoot })).stdout;
  } catch (error) {
    throw mapTeaError(error);
  }
}
function mapTeaError(error) {
  if (error instanceof CommandError) {
    if (error.kind === "not-found") {
      return new TrackerError(
        "tea-missing",
        "\u672A\u627E\u5230 tea \u547D\u4EE4\uFF0C\u8BF7\u5148\u5B89\u88C5 Gitea CLI\uFF08https://gitea.com/gitea/tea\uFF09\u3002",
        { cause: error }
      );
    }
    if (AUTH_FAILURE4.test(error.stderr)) {
      return new TrackerError(
        "tea-unauthenticated",
        "tea \u672A\u767B\u5F55\u8BE5\u5B9E\u4F8B\u6216\u4EE4\u724C\u5DF2\u5931\u6548\uFF0C\u8BF7\u8FD0\u884C tea login add\u3002",
        { cause: error }
      );
    }
    return new TrackerError("fetch-failed", `\u8BFB\u53D6 Gitea \u5DE5\u5355\u5931\u8D25\uFF1A${commandFailureDetail(error)}`, {
      cause: error
    });
  }
  return new TrackerError("fetch-failed", "\u8BFB\u53D6 Gitea \u5DE5\u5355\u5931\u8D25\u3002", { cause: error });
}

// src/adapters/gitea/delete.ts
async function readGiteaDeletePermission(deps, workspaceRoot) {
  const repository = await readRepository(deps.run, workspaceRoot);
  const response = await callGiteaApi(
    deps.run,
    workspaceRoot,
    `/repos/${repository.owner}/${repository.name}`
  );
  ensureSuccess(response, "\u8BFB\u53D6 Gitea \u4ED3\u5E93\u6743\u9650");
  const payload = parseJson3(response.body, "\u4ED3\u5E93\u6743\u9650");
  if (!isRecord(payload)) throw invalidPermission("\u4ED3\u5E93\u6743\u9650\u4E0D\u662F\u5BF9\u8C61");
  return isRecord(payload.permissions) && payload.permissions.admin === true;
}
async function deleteGiteaTicket(deps, workspaceRoot, reference) {
  const number = requireTicketNumber(reference);
  const repository = await readRepository(deps.run, workspaceRoot);
  const response = await callGiteaApi(
    deps.run,
    workspaceRoot,
    `/repos/${repository.owner}/${repository.name}/issues/${String(number)}`,
    "DELETE"
  );
  if (response.status >= 200 && response.status < 300) return;
  if (response.status === 404) {
    throw new TrackerError("ticket-not-found", "\u627E\u4E0D\u5230\u8FD9\u5F20\u5DE5\u5355\uFF0C\u5B83\u53EF\u80FD\u5DF2\u88AB\u5220\u9664\u3002");
  }
  if (response.status === 403) {
    throw new TrackerError("fetch-failed", "\u6CA1\u6709\u5220\u9664\u8FD9\u5F20\u5DE5\u5355\u7684\u6743\u9650\uFF1A\u9700\u8981 Gitea \u4ED3\u5E93\u7BA1\u7406\u5458\u3002");
  }
  ensureSuccess(response, "\u5220\u9664 Gitea \u5DE5\u5355");
}
function parseJson3(body, field) {
  try {
    return JSON.parse(body);
  } catch (error) {
    throw new TrackerError("fetch-failed", `Gitea \u8FD4\u56DE\u7684${field}\u4E0D\u662F\u6709\u6548 JSON\u3002`, {
      cause: error
    });
  }
}
function invalidPermission(message) {
  return new TrackerError("fetch-failed", `\u5220\u9664\u6743\u9650\u683C\u5F0F\u4E0D\u6B63\u786E\uFF1A${message}`);
}

// src/adapters/gitea/detail.ts
var MAX_PAGES = 200;
async function readGiteaDetail(deps, workspaceRoot, reference) {
  const number = requireTicketNumber(reference);
  const repository = await readRepository(deps.run, workspaceRoot);
  const issue = await readIssue(deps, workspaceRoot, repository, number);
  const comments = await readComments(deps, workspaceRoot, repository, number);
  return {
    ref: reference.ref,
    number,
    title: issue.title,
    state: issue.state,
    author: issue.author,
    body: issue.body,
    labels: issue.labels,
    assignees: issue.assignees,
    comments,
    url: issue.url,
    createdAt: issue.createdAt,
    updatedAt: issue.updatedAt
  };
}
async function applyGiteaChanges(deps, workspaceRoot, reference, patch) {
  const number = requireTicketNumber(reference);
  const repository = await readRepository(deps.run, workspaceRoot);
  const current = await readIssue(deps, workspaceRoot, repository, number);
  if (patch.labels !== void 0) {
    const diff = planSetChange(current.labels, patch.labels);
    if (!isEmptyDiff(diff)) {
      await callTea(deps.run, workspaceRoot, [
        "issues",
        "edit",
        String(number),
        ...diff.add.length === 0 ? [] : ["--add-labels", diff.add.join(",")],
        ...diff.remove.length === 0 ? [] : ["--remove-labels", diff.remove.join(",")]
      ]);
    }
  }
  if (patch.assignees !== void 0 || patch.assignSelf === true) {
    const self = patch.assignSelf === true ? await readCurrentLogin(deps.run, workspaceRoot) : null;
    const currentLogins = current.assignees.map((user) => user.login);
    const diff = planSetChange(currentLogins, patch.assignees, self);
    if (diff.remove.length > 0) {
      await callTea(deps.run, workspaceRoot, [
        "issues",
        "edit",
        String(number),
        "--remove-assignees",
        diff.remove.join(",")
      ]);
    }
    if (diff.add.length > 0) {
      await callTea(deps.run, workspaceRoot, [
        "issues",
        "edit",
        String(number),
        "--add-assignees",
        diff.add.join(",")
      ]);
    }
  }
  if (patch.state !== void 0 && patch.state !== current.state) {
    await callTea(deps.run, workspaceRoot, [
      "issues",
      patch.state === "closed" ? "close" : "reopen",
      String(number)
    ]);
  }
}
async function readIssue(deps, workspaceRoot, repository, number) {
  const response = await callGiteaApi(
    deps.run,
    workspaceRoot,
    `/repos/${repository.owner}/${repository.name}/issues/${String(number)}`
  );
  ensureDetailSuccess(response, "\u8BFB\u53D6 Gitea \u5DE5\u5355\u8BE6\u60C5");
  return parseIssue3(response.body, repository.avatarBaseUrl);
}
async function readComments(deps, workspaceRoot, repository, number) {
  const seen = /* @__PURE__ */ new Set();
  const comments = [];
  let total;
  let complete = false;
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const endpoint = `/repos/${repository.owner}/${repository.name}/issues/${String(number)}/comments?page=${String(page)}&limit=${String(deps.pageSize)}`;
    const response = await callGiteaApi(deps.run, workspaceRoot, endpoint);
    ensureDetailSuccess(response, "\u8BFB\u53D6 Gitea \u5DE5\u5355\u8BC4\u8BBA");
    total ??= response.total;
    const parsed = parseCommentsPage(response.body, repository.avatarBaseUrl);
    let added = 0;
    for (const entry of parsed.comments) {
      if (seen.has(entry.key)) continue;
      seen.add(entry.key);
      added += 1;
      if (entry.comment !== null) comments.push(entry.comment);
    }
    if (added === 0) {
      complete = true;
      break;
    }
    if (total !== void 0 && seen.size >= total) {
      complete = true;
      break;
    }
    if (total === void 0 && parsed.received < deps.pageSize) {
      complete = true;
      break;
    }
  }
  if (!complete) {
    throw new TrackerError(
      "fetch-failed",
      `Gitea \u5DE5\u5355\u8BC4\u8BBA\u8D85\u8FC7 ${String(MAX_PAGES)} \u9875\uFF0C\u65E0\u6CD5\u53D6\u5168\u3002`
    );
  }
  return sortCommentsByTime(comments);
}
async function readCurrentLogin(run, workspaceRoot) {
  const response = await callGiteaApi(run, workspaceRoot, "/user");
  ensureDetailSuccess(response, "\u8BFB\u53D6 Gitea \u5F53\u524D\u7528\u6237");
  const login = parseCurrentLogin(response.body);
  if (login === null) throw invalidDetail("\u5F53\u524D\u7528\u6237\u7F3A\u5C11 login");
  return login;
}
function ensureDetailSuccess(response, action) {
  if (response.status === 404) {
    throw new TrackerError("ticket-not-found", "\u627E\u4E0D\u5230\u8FD9\u5F20\u5DE5\u5355\uFF0C\u5B83\u53EF\u80FD\u5DF2\u88AB\u5220\u9664\u3002");
  }
  ensureSuccess(response, action);
}
function parseIssue3(body, avatarBaseUrl2) {
  const payload = parseJson4(body);
  if (!isRecord(payload)) throw invalidDetail("\u5DE5\u5355\u8BE6\u60C5\u4E0D\u662F\u5BF9\u8C61");
  return {
    title: readRequiredString(payload.title, "\u6807\u9898"),
    state: readState4(payload.state),
    author: readAuthor2(payload.user, GITEA_AUTHOR_FIELDS, avatarBaseUrl2),
    body: typeof payload.body === "string" ? payload.body : "",
    labels: readNameList(payload.labels),
    assignees: readAuthors(payload.assignees, GITEA_AUTHOR_FIELDS, avatarBaseUrl2),
    url: readOptionalString(payload.html_url),
    createdAt: readRequiredString(payload.created_at, "\u521B\u5EFA\u65F6\u95F4"),
    updatedAt: readRequiredString(payload.updated_at, "\u66F4\u65B0\u65F6\u95F4")
  };
}
function parseCommentsPage(body, avatarBaseUrl2) {
  const payload = parseJson4(body);
  if (!Array.isArray(payload)) throw invalidDetail("\u8BC4\u8BBA\u5217\u8868\u4E0D\u662F\u6570\u7EC4");
  const comments = [];
  for (const entry of payload) {
    if (!isRecord(entry)) continue;
    const text = typeof entry.body === "string" ? entry.body : "";
    const comment = {
      author: readAuthor2(entry.user, GITEA_AUTHOR_FIELDS, avatarBaseUrl2),
      body: text,
      createdAt: readOptionalString(entry.created_at)
    };
    comments.push({
      key: commentKey(entry.id, comment),
      comment: text.length === 0 ? null : comment
    });
  }
  return { received: payload.length, comments };
}
function commentKey(id, comment) {
  if (typeof id === "number" && Number.isInteger(id)) return `id:${String(id)}`;
  return ["body", comment.createdAt ?? "", comment.author?.login ?? "", comment.body].join("\0");
}
function readState4(value) {
  if (value === "open") return "open";
  if (value === "closed") return "closed";
  throw invalidDetail("\u72B6\u6001\u4E0D\u662F open \u6216 closed");
}
function parseJson4(body) {
  try {
    return JSON.parse(body);
  } catch (error) {
    throw new TrackerError("fetch-failed", "Gitea \u8FD4\u56DE\u7684\u4E0D\u662F\u6709\u6548 JSON\u3002", { cause: error });
  }
}

// src/adapters/gitea/options.ts
var LABEL_PAGE_SIZE = 50;
var MAX_PAGES2 = 200;
async function readGiteaOptions(deps, workspaceRoot) {
  const repository = await readRepository(deps.run, workspaceRoot);
  return {
    labels: await readLabels3(deps, workspaceRoot, repository),
    assignees: await readAssignees(deps, workspaceRoot, repository)
  };
}
async function readLabels3(deps, workspaceRoot, repository) {
  const labels = [];
  let total;
  for (let page = 1; page <= MAX_PAGES2; page += 1) {
    const endpoint = `/repos/${repository.owner}/${repository.name}/labels?limit=${String(LABEL_PAGE_SIZE)}&page=${String(page)}`;
    const response = await callGiteaApi(deps.run, workspaceRoot, endpoint);
    ensureSuccess(response, "\u8BFB\u53D6 Gitea \u6807\u7B7E");
    const parsed = parseLabels(response.body);
    labels.push(...parsed);
    total ??= response.total;
    if (total !== void 0) {
      if (labels.length >= total) break;
    } else if (parsed.length < LABEL_PAGE_SIZE) {
      break;
    }
    if (parsed.length === 0) break;
  }
  return dedupeBy(labels, (label) => label.name);
}
async function readAssignees(deps, workspaceRoot, repository) {
  const response = await callGiteaApi(
    deps.run,
    workspaceRoot,
    `/repos/${repository.owner}/${repository.name}/assignees`
  );
  ensureSuccess(response, "\u8BFB\u53D6 Gitea \u53EF\u5206\u914D\u7528\u6237");
  const payload = parseJson5(response.body, "\u53EF\u5206\u914D\u7528\u6237");
  if (!Array.isArray(payload)) throw invalidOptions("\u53EF\u5206\u914D\u7528\u6237\u5217\u8868\u4E0D\u662F\u6570\u7EC4");
  const assignees = [];
  for (const entry of payload) {
    if (!isRecord(entry)) continue;
    const username = readOptionalString(entry.login);
    if (username === null) continue;
    assignees.push({ username, name: readOptionalString(entry.full_name) });
  }
  return dedupeBy(assignees, (assignee) => assignee.username);
}
function parseLabels(body) {
  const payload = parseJson5(body, "\u6807\u7B7E");
  if (!Array.isArray(payload)) throw invalidOptions("\u6807\u7B7E\u5217\u8868\u4E0D\u662F\u6570\u7EC4");
  const labels = [];
  for (const entry of payload) {
    if (!isRecord(entry)) continue;
    const name = readOptionalString(entry.name);
    if (name === null) continue;
    labels.push({
      name,
      color: normalizeLabelColor(entry.color),
      description: readOptionalString(entry.description)
    });
  }
  return labels;
}
function parseJson5(body, field) {
  try {
    return JSON.parse(body);
  } catch (error) {
    throw new TrackerError("fetch-failed", `Gitea \u8FD4\u56DE\u7684${field}\u4E0D\u662F\u6709\u6548 JSON\u3002`, {
      cause: error
    });
  }
}
function invalidOptions(message) {
  return new TrackerError("fetch-failed", `\u8865\u5168\u5019\u9009\u683C\u5F0F\u4E0D\u6B63\u786E\uFF1A${message}`);
}

// src/adapters/gitea/tracker.ts
var DEFAULT_PAGE_SIZE = 50;
var DEFAULT_CONCURRENCY = 8;
var MAX_PAGES3 = 200;
function createGiteaTracker(deps) {
  const pageSize = normalizePositive(deps.pageSize ?? DEFAULT_PAGE_SIZE, DEFAULT_PAGE_SIZE);
  const concurrency = normalizePositive(
    deps.concurrency ?? DEFAULT_CONCURRENCY,
    DEFAULT_CONCURRENCY
  );
  const detailDeps = { run: deps.run, pageSize };
  return {
    async fetchSnapshot(workspaceRoot) {
      const repository = await readRepository(deps.run, workspaceRoot);
      const viewer = readCurrentViewer(deps, workspaceRoot);
      const repositoryUpdatedAt = readRepositoryUpdatedAt(deps, workspaceRoot, repository);
      const issues = await readIssues(deps, workspaceRoot, repository, pageSize);
      const states = /* @__PURE__ */ new Map();
      for (const issue of issues.items) {
        if (issue.ticket.number !== null) states.set(issue.ticket.number, issue.ticket.state);
      }
      const tickets = issues.items.map((issue) => ({
        ...issue.ticket,
        ...resolveOpenBlockers({
          ticket: issue.ticket,
          nativeBlockers: void 0,
          text: issue.body,
          states
        })
      }));
      return {
        repository: `${repository.owner}/${repository.name}`,
        fetchedAt: deps.now(),
        loaded: tickets.length,
        total: Math.max(issues.total ?? tickets.length, tickets.length),
        tickets,
        viewer: await viewer,
        // Gitea 没有原生子工单；父级来自子票正文首行的 `Part of #<n>` 约定。
        hierarchy: "convention",
        revision: sourceRevision(
          issues.total,
          issues.items[0]?.ticket.updatedAt,
          await repositoryUpdatedAt
        )
      };
    },
    async fetchChanges(workspaceRoot, since) {
      return readGiteaChanges(deps, workspaceRoot, pageSize, since);
    },
    async resolveBlockers(workspaceRoot, targets) {
      const open = targets.filter(
        (target) => target.number !== null
      );
      if (open.length === 0) return { open: /* @__PURE__ */ new Map(), blockedBy: /* @__PURE__ */ new Map() };
      const repository = await readRepository(deps.run, workspaceRoot);
      try {
        const counts = await mapWithConcurrency(open, concurrency, async (target) => ({
          ref: target.ref,
          blockedBy: await readDependencies(
            deps,
            workspaceRoot,
            repository,
            target.number,
            pageSize
          )
        }));
        const native = /* @__PURE__ */ new Map();
        const blockedBy = /* @__PURE__ */ new Map();
        for (const entry of counts) {
          native.set(entry.ref, entry.blockedBy.open);
          if (entry.blockedBy.refs.length > 0) {
            blockedBy.set(entry.ref, remoteBlockerRefs(entry.blockedBy.refs));
          }
        }
        return { open: native, blockedBy };
      } catch (error) {
        if (error instanceof DependenciesUnavailable) {
          return { open: /* @__PURE__ */ new Map(), blockedBy: /* @__PURE__ */ new Map() };
        }
        throw error;
      }
    },
    fetchDetail: (workspaceRoot, reference) => readGiteaDetail(detailDeps, workspaceRoot, reference),
    updateTicket: (workspaceRoot, reference, patch) => applyGiteaChanges(detailDeps, workspaceRoot, reference, patch),
    fetchOptions: (workspaceRoot) => readGiteaOptions(deps, workspaceRoot),
    canDeleteTickets: (workspaceRoot) => readGiteaDeletePermission(deps, workspaceRoot),
    deleteTicket: (workspaceRoot, reference) => deleteGiteaTicket(deps, workspaceRoot, reference)
  };
}
async function readGiteaChanges(deps, workspaceRoot, pageSize, since) {
  if (!Number.isFinite(since)) {
    throw new TrackerError("fetch-failed", "\u589E\u91CF\u7A97\u53E3\u7684\u8D77\u70B9\u4E0D\u662F\u6709\u6548\u65F6\u95F4\u6233\u3002");
  }
  const repository = await readRepository(deps.run, workspaceRoot);
  const viewer = readCurrentViewer(deps, workspaceRoot);
  const repositoryUpdatedAt = readRepositoryUpdatedAt(deps, workspaceRoot, repository);
  const [issues, count] = await Promise.all([
    readIssues(deps, workspaceRoot, repository, pageSize, since),
    readGiteaCount(deps, workspaceRoot, repository)
  ]);
  const states = /* @__PURE__ */ new Map();
  for (const issue of issues.items) {
    if (issue.ticket.number !== null) states.set(issue.ticket.number, issue.ticket.state);
  }
  const resolvedTickets = issues.items.map((issue) => ({
    ...issue.ticket,
    ...resolveOpenBlockers({
      ticket: issue.ticket,
      nativeBlockers: void 0,
      text: issue.body,
      states
    })
  }));
  const login = await viewer;
  return {
    tickets: resolvedTickets,
    truncated: issues.truncated,
    // 变更查询的 X-Total-Count 是过滤后的条数；仓库总数只认计数查询。
    ...count === null ? {} : { total: count.total },
    ...login === null ? {} : { viewer: login },
    hierarchy: "convention",
    revision: sourceRevision(
      count?.total,
      issues.items[0]?.ticket.updatedAt ?? count?.latest,
      await repositoryUpdatedAt
    )
  };
}
async function readGiteaCount(deps, workspaceRoot, repository) {
  try {
    const response = await callGiteaApi(deps.run, workspaceRoot, countEndpoint(repository));
    if (response.status >= 400) return null;
    const total = response.total;
    if (total === void 0) return null;
    const latest = parseIssuesPage(response.body, repository.avatarBaseUrl)[0]?.ticket.updatedAt;
    return latest === void 0 ? { total } : { total, latest };
  } catch {
    return null;
  }
}
function sourceRevision(total, latest, repositoryUpdatedAt) {
  if (total === void 0) return null;
  if (total === 0) return { id: "0:", total };
  if (latest === void 0) return null;
  const id = repositoryUpdatedAt === void 0 ? `${String(total)}:${latest}` : `${repositoryUpdatedAt}:${String(total)}:${latest}`;
  return { id, total };
}
async function readRepositoryUpdatedAt(deps, workspaceRoot, repository) {
  try {
    const response = await callGiteaApi(
      deps.run,
      workspaceRoot,
      `/repos/${repository.owner}/${repository.name}`
    );
    if (response.status >= 400) return void 0;
    const payload = JSON.parse(response.body);
    if (!isRecord(payload)) return void 0;
    const updatedAt = payload.updated_at;
    return typeof updatedAt === "string" && updatedAt.length > 0 ? updatedAt : void 0;
  } catch {
    return void 0;
  }
}
async function readCurrentViewer(deps, workspaceRoot) {
  try {
    const response = await callGiteaApi(deps.run, workspaceRoot, "/user");
    return parseCurrentLogin(response.body);
  } catch {
    return null;
  }
}
async function readIssues(deps, workspaceRoot, repository, pageSize, since) {
  const items = [];
  let total;
  let truncated = false;
  for (let page = 1; page <= MAX_PAGES3; page += 1) {
    const response = await callGiteaApi(
      deps.run,
      workspaceRoot,
      issuesEndpoint(repository, pageSize, page, since)
    );
    ensureSuccess(response, "\u8BFB\u53D6 Gitea \u5DE5\u5355");
    const parsed = parseIssuesPage(response.body, repository.avatarBaseUrl);
    items.push(...parsed);
    total ??= response.total;
    if (total !== void 0 && items.length >= total) break;
    if (parsed.length === 0) break;
    if (page === MAX_PAGES3) truncated = true;
  }
  sortByUpdatedDesc(items);
  return { items, total, truncated };
}
function sortByUpdatedDesc(items) {
  items.sort(
    (left, right) => updatedAtMillis(right) - updatedAtMillis(left) || left.ticket.ref.localeCompare(right.ticket.ref)
  );
}
function updatedAtMillis(issue) {
  const parsed = Date.parse(issue.ticket.updatedAt);
  return Number.isNaN(parsed) ? 0 : parsed;
}
async function readDependencies(deps, workspaceRoot, repository, index, pageSize) {
  let open = 0;
  let received = 0;
  let total;
  const refs = [];
  for (let page = 1; page <= MAX_PAGES3; page += 1) {
    const response = await callGiteaApi(
      deps.run,
      workspaceRoot,
      dependenciesEndpoint(repository, index, pageSize, page)
    );
    if (response.status === 404) throw new DependenciesUnavailable();
    ensureSuccess(response, "\u8BFB\u53D6 Gitea \u5DE5\u5355\u4F9D\u8D56");
    const parsed = parseDependencies(response.body);
    open += parsed.open;
    received += parsed.received;
    refs.push(...parsed.refs);
    total ??= response.total;
    if (total !== void 0 && received >= total) break;
    if (parsed.received === 0) break;
  }
  return { open, refs };
}
var DependenciesUnavailable = class extends Error {
};
function countEndpoint(repository) {
  return `/repos/${repository.owner}/${repository.name}/issues?state=all&type=issues&page=1&limit=1`;
}
function issuesEndpoint(repository, pageSize, page, since) {
  const window = since === void 0 ? "" : `&since=${new Date(since).toISOString()}`;
  return `/repos/${repository.owner}/${repository.name}/issues?state=all&type=issues&page=${String(page)}&limit=${String(pageSize)}${window}`;
}
function dependenciesEndpoint(repository, index, pageSize, page) {
  return `/repos/${repository.owner}/${repository.name}/issues/${String(index)}/dependencies?page=${String(page)}&limit=${String(pageSize)}`;
}
function normalizePositive(value, fallback) {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(1, Math.trunc(value));
}

// src/adapters/github/shared.ts
var SEGMENT2 = /^[A-Za-z0-9_.-]+$/;
async function readRepository2(run, workspaceRoot) {
  let output;
  try {
    output = (await run("git", ["remote", "-v"], { cwd: workspaceRoot })).stdout;
  } catch (error) {
    throw mapGitError(error);
  }
  const address = pickRemoteAddress(parseRemotes(output));
  if (address?.host !== GITHUB_HOST) {
    throw new TrackerError("fetch-failed", "\u5F53\u524D\u4ED3\u5E93\u7684 origin \u4E0D\u662F GitHub \u8FDC\u7AEF\u3002");
  }
  const segments = address.path.split("/");
  const owner = segments[0];
  const name = segments[1];
  if (segments.length !== 2 || owner === void 0 || name === void 0) {
    throw new TrackerError("fetch-failed", "GitHub \u8FDC\u7AEF\u5730\u5740\u65E0\u6CD5\u8BC6\u522B owner/name\u3002");
  }
  if (!SEGMENT2.test(owner) || !SEGMENT2.test(name)) {
    throw new TrackerError("fetch-failed", "GitHub \u8FDC\u7AEF\u5730\u5740\u65E0\u6CD5\u8BC6\u522B owner/name\u3002");
  }
  return { owner, name };
}
async function callGh(run, workspaceRoot, args) {
  try {
    return (await run("gh", args, { cwd: workspaceRoot })).stdout;
  } catch (error) {
    throw mapGhError(error);
  }
}
function repositoryLabel(repository) {
  return `${repository.owner}/${repository.name}`;
}
function mapGitError(error) {
  if (error instanceof CommandError) {
    if (error.kind === "not-found") {
      return new TrackerError("fetch-failed", "\u672A\u627E\u5230 git \u547D\u4EE4\uFF0C\u65E0\u6CD5\u8BC6\u522B\u4ED3\u5E93\u3002", { cause: error });
    }
    return new TrackerError("fetch-failed", `\u8BFB\u53D6 git \u8FDC\u7AEF\u5931\u8D25\uFF1A${commandFailureDetail(error)}`, {
      cause: error
    });
  }
  return new TrackerError("fetch-failed", "\u8BFB\u53D6 git \u8FDC\u7AEF\u5931\u8D25\u3002", { cause: error });
}
function mapGhError(error) {
  if (error instanceof CommandError) {
    if (error.kind === "not-found") {
      return new TrackerError(
        "gh-missing",
        "\u672A\u627E\u5230 gh \u547D\u4EE4\uFF0C\u8BF7\u5148\u5B89\u88C5 GitHub CLI\uFF08https://cli.github.com\uFF09\u3002",
        { cause: error }
      );
    }
    if (isAuthenticationFailure(error.stderr)) {
      return new TrackerError("gh-unauthenticated", "gh \u672A\u767B\u5F55\uFF0C\u8BF7\u8FD0\u884C gh auth login\u3002", {
        cause: error
      });
    }
    return new TrackerError("fetch-failed", `\u8BFB\u53D6\u5DE5\u5355\u5931\u8D25\uFF1A${commandFailureDetail(error)}`, {
      cause: error
    });
  }
  return new TrackerError("fetch-failed", "\u8BFB\u53D6\u5DE5\u5355\u5931\u8D25\u3002", { cause: error });
}
function isAuthenticationFailure(stderr) {
  return /gh auth login|not logged in|authentication failed|bad credentials|HTTP 401|requires authentication/i.test(
    stderr
  );
}

// src/adapters/github/delete.ts
var NOT_FOUND4 = /Could not resolve to an Issue|HTTP 404|404 Not Found|Not Found/i;
var NO_PERMISSION = /HTTP 403|Forbidden|Must have admin rights|permission denied/i;
async function readGithubDeletePermission(deps, workspaceRoot) {
  const repository = await readRepository2(deps.run, workspaceRoot);
  const output = await callGh(deps.run, workspaceRoot, [
    "repo",
    "view",
    repositoryLabel(repository),
    "--json",
    "viewerPermission"
  ]);
  let payload;
  try {
    payload = JSON.parse(output);
  } catch (error) {
    throw new TrackerError("fetch-failed", "GitHub \u8FD4\u56DE\u7684\u4ED3\u5E93\u6743\u9650\u4E0D\u662F\u6709\u6548 JSON\u3002", {
      cause: error
    });
  }
  if (!isRecord(payload)) throw new TrackerError("fetch-failed", "\u4ED3\u5E93\u6743\u9650\u4E0D\u662F\u5BF9\u8C61\u3002");
  return payload.viewerPermission === "ADMIN";
}
async function deleteGithubTicket(deps, workspaceRoot, reference) {
  const number = requireTicketNumber(reference);
  const repository = await readRepository2(deps.run, workspaceRoot);
  try {
    await callGh(deps.run, workspaceRoot, [
      "issue",
      "delete",
      String(number),
      "--repo",
      repositoryLabel(repository),
      "--yes"
    ]);
  } catch (error) {
    throw mapDeleteError(error);
  }
}
function mapDeleteError(error) {
  const stderr = commandStderr(error);
  if (NOT_FOUND4.test(stderr)) {
    return new TrackerError("ticket-not-found", "\u627E\u4E0D\u5230\u8FD9\u5F20\u5DE5\u5355\uFF0C\u5B83\u53EF\u80FD\u5DF2\u88AB\u5220\u9664\u3002", {
      cause: error
    });
  }
  if (NO_PERMISSION.test(stderr)) {
    return new TrackerError(
      "fetch-failed",
      "\u6CA1\u6709\u5220\u9664\u8FD9\u5F20\u5DE5\u5355\u7684\u6743\u9650\uFF1A\u9700\u8981 GitHub \u4ED3\u5E93\u7BA1\u7406\u5458\uFF08ADMIN\uFF09\u3002",
      { cause: error }
    );
  }
  return error;
}
function commandStderr(error) {
  return error instanceof TrackerError && error.cause instanceof CommandError ? error.cause.stderr : "";
}

// src/adapters/github/graphql.ts
var GITHUB_USER_FIELDS = "login avatarUrl ... on User { name }";
var AUTHOR_FIELDS = {
  login: "login",
  displayName: "name",
  avatarUrl: "avatarUrl"
};
function parseIssueGraphql(output) {
  const payload = parseJson6(output, "gh \u8FD4\u56DE\u7684\u4E0D\u662F\u6709\u6548 JSON");
  const repository = readRepository3(payload);
  const repositoryName = readRepositoryName(repository);
  const issues = readIssues2(repository);
  const nodes = issues.nodes;
  if (!Array.isArray(nodes)) throw invalid3("\u4ED3\u5E93\u7684 issues.nodes \u4E0D\u662F\u6570\u7EC4");
  const tickets = nodes.map((node, index) => parseIssueNode(node, index, repositoryName));
  const total = issues.totalCount;
  if (typeof total !== "number" || !Number.isInteger(total) || total < 0) {
    throw invalid3("\u4ED3\u5E93\u7684 issues.totalCount \u4E0D\u662F\u975E\u8D1F\u6574\u6570");
  }
  const nextCursor = readNextCursor(issues);
  const viewer = readViewer(payload);
  const revision = readLatestRevision(repository) ?? revisionOf(total, nodes);
  return nextCursor === void 0 ? { total, tickets, viewer, revision } : { total, tickets, viewer, revision, nextCursor };
}
function parseIssueChangesGraphql(output) {
  const payload = parseJson6(output, "gh \u8FD4\u56DE\u7684\u4E0D\u662F\u6709\u6548 JSON");
  const repository = readRepository3(payload);
  const repositoryName = readRepositoryName(repository);
  const issues = readIssues2(repository);
  const nodes = issues.nodes;
  if (!Array.isArray(nodes)) throw invalid3("\u4ED3\u5E93\u7684 issues.nodes \u4E0D\u662F\u6570\u7EC4");
  const tickets = nodes.map((node, index) => parseIssueNode(node, index, repositoryName));
  const total = readRepositoryTotal(repository);
  return {
    tickets,
    truncated: readHasNextPage(issues),
    viewer: readViewer(payload),
    revision: readLatestRevision(repository),
    ...total === void 0 ? {} : { total }
  };
}
function readLatestRevision(repository) {
  const latest = repository.latest;
  if (!isRecord(latest)) return null;
  const total = latest.totalCount;
  if (typeof total !== "number" || !Number.isInteger(total) || total < 0) return null;
  const nodes = latest.nodes;
  if (!Array.isArray(nodes)) return null;
  return revisionOf(total, nodes);
}
function revisionOf(total, nodes) {
  if (total === 0) return { id: "0:", total };
  const first = nodes[0];
  if (!isRecord(first)) return null;
  const updatedAt = first.updatedAt;
  if (typeof updatedAt !== "string" || updatedAt.length === 0) return null;
  return { id: `${String(total)}:${updatedAt}`, total };
}
function readNextCursor(issues) {
  const pageInfo = issues.pageInfo;
  if (!isRecord(pageInfo)) throw invalid3("\u4ED3\u5E93\u7684 issues.pageInfo \u7F3A\u5931");
  const hasNextPage = pageInfo.hasNextPage;
  if (typeof hasNextPage !== "boolean") {
    throw invalid3("\u4ED3\u5E93\u7684 issues.pageInfo.hasNextPage \u4E0D\u662F\u5E03\u5C14\u503C");
  }
  if (!hasNextPage) return void 0;
  const endCursor = pageInfo.endCursor;
  if (typeof endCursor !== "string" || endCursor.length === 0) {
    throw invalid3("\u4ED3\u5E93\u8FD8\u6709\u4E0B\u4E00\u9875\uFF0C\u4F46 issues.pageInfo.endCursor \u4E0D\u662F\u975E\u7A7A\u5B57\u7B26\u4E32");
  }
  return endCursor;
}
function readHasNextPage(issues) {
  const pageInfo = issues.pageInfo;
  if (!isRecord(pageInfo)) return true;
  const hasNextPage = pageInfo.hasNextPage;
  if (typeof hasNextPage !== "boolean") {
    throw invalid3("\u4ED3\u5E93\u7684 issues.pageInfo.hasNextPage \u4E0D\u662F\u5E03\u5C14\u503C");
  }
  return hasNextPage;
}
function readRepositoryTotal(repository) {
  const totals = repository.repositoryTotal;
  if (!isRecord(totals)) return void 0;
  const total = totals.totalCount;
  if (typeof total !== "number" || !Number.isInteger(total) || total < 0) return void 0;
  return total;
}
function parseIssueNode(value, index, repository) {
  if (!isRecord(value)) throw invalid3(`\u7B2C ${String(index + 1)} \u5F20\u7968\u4E0D\u662F\u5BF9\u8C61`);
  const number = value.number;
  if (typeof number !== "number" || !Number.isInteger(number) || number <= 0) {
    throw invalid3(`\u7B2C ${String(index + 1)} \u5F20\u7968\u7684\u7F16\u53F7\u4E0D\u5408\u6CD5`);
  }
  const title = readString4(value.title, `\u7B2C ${String(number)} \u5F20\u7968\u7684\u6807\u9898`);
  const state = readState5(value.state, number);
  const closedAt = readClosedAt3(value.closedAt, number);
  const parent = readParent2(value.parent, repository);
  const url = readOptionalString(value.url);
  const bodyText = typeof value.bodyText === "string" ? value.bodyText : void 0;
  const excerpt = bodyText === void 0 ? void 0 : plainExcerpt(bodyText);
  const commentCount = readCommentTotal(value.comments);
  return {
    ref: `#${String(number)}`,
    number,
    title,
    state,
    labels: readLabels4(value.labels),
    author: readAuthor2(value.author, AUTHOR_FIELDS),
    assignees: readUserNodes(value.assignees),
    createdAt: readString4(value.createdAt, `\u7B2C ${String(number)} \u5F20\u7968\u7684\u521B\u5EFA\u65F6\u95F4`),
    updatedAt: readString4(value.updatedAt, `\u7B2C ${String(number)} \u5F20\u7968\u7684\u66F4\u65B0\u65F6\u95F4`),
    openBlockers: readOpenBlockers(value.issueDependenciesSummary),
    ...closedAt === void 0 ? {} : { closedAt },
    ...parent === void 0 ? {} : { parent },
    ...url === null ? {} : { url },
    ...excerpt === void 0 ? {} : { excerpt },
    ...commentCount === void 0 ? {} : { commentCount }
  };
}
function readRepositoryName(repository) {
  const name = repository.nameWithOwner;
  return typeof name === "string" && name.length > 0 ? name : void 0;
}
function readParent2(value, repository) {
  if (repository === void 0 || !isRecord(value)) return void 0;
  const number = value.number;
  if (typeof number !== "number" || !Number.isInteger(number) || number <= 0) return void 0;
  const parentRepository = value.repository;
  if (!isRecord(parentRepository)) return void 0;
  const nameWithOwner = parentRepository.nameWithOwner;
  if (typeof nameWithOwner !== "string" || nameWithOwner.length === 0) return void 0;
  return nameWithOwner === repository ? `#${String(number)}` : `${nameWithOwner}#${String(number)}`;
}
function readRepository3(payload) {
  if (!isRecord(payload)) throw invalid3("gh \u8F93\u51FA\u7684\u9876\u5C42\u4E0D\u662F\u5BF9\u8C61");
  const data = payload.data;
  if (!isRecord(data)) throw invalid3("gh \u8F93\u51FA\u7F3A\u5C11 data");
  const repository = data.repository;
  if (!isRecord(repository)) {
    throw new TrackerError("fetch-failed", "GitHub \u4E0A\u627E\u4E0D\u5230\u8FD9\u4E2A\u4ED3\u5E93\uFF0C\u6216\u5F53\u524D\u8D26\u53F7\u6CA1\u6709\u8BBF\u95EE\u6743\u9650\u3002");
  }
  return repository;
}
function readViewer(payload) {
  if (!isRecord(payload)) return null;
  const data = payload.data;
  if (!isRecord(data)) return null;
  return readLogin(data.viewer, "login");
}
function readIssues2(repository) {
  const issues = repository.issues;
  if (!isRecord(issues)) throw invalid3("\u4ED3\u5E93\u7F3A\u5C11 issues \u5B57\u6BB5");
  return issues;
}
function readState5(value, number) {
  const normalized = typeof value === "string" ? value.toLowerCase() : value;
  if (normalized === "open") return "open";
  if (normalized === "closed") return "closed";
  throw invalid3(`\u7B2C ${String(number)} \u5F20\u7968\u7684\u72B6\u6001\u4E0D\u5408\u6CD5`);
}
function readLabels4(value) {
  if (!isRecord(value)) return [];
  const nodes = value.nodes;
  if (!Array.isArray(nodes)) return [];
  const labels = [];
  for (const node of nodes) {
    if (!isRecord(node)) continue;
    const name = node.name;
    if (typeof name === "string" && name.length > 0) labels.push(name);
  }
  return labels;
}
function readOpenBlockers(value) {
  if (value === void 0 || value === null) return 0;
  if (!isRecord(value)) throw invalid3("issueDependenciesSummary \u4E0D\u662F\u5BF9\u8C61");
  const blockedBy = value.blockedBy;
  if (blockedBy === void 0 || blockedBy === null) return 0;
  if (typeof blockedBy !== "number" || !Number.isFinite(blockedBy) || blockedBy < 0) {
    throw invalid3("issueDependenciesSummary.blockedBy \u4E0D\u662F\u975E\u8D1F\u6570");
  }
  return blockedBy;
}
function readCommentTotal(value) {
  if (!isRecord(value)) return void 0;
  const total = value.totalCount;
  if (typeof total !== "number" || !Number.isInteger(total) || total < 0) return void 0;
  return total;
}
function readString4(value, field) {
  if (typeof value !== "string" || value.length === 0) {
    throw invalid3(`${field} \u4E0D\u662F\u975E\u7A7A\u5B57\u7B26\u4E32`);
  }
  return value;
}
function readClosedAt3(value, number) {
  if (value === void 0 || value === null) return void 0;
  if (typeof value !== "string" || value.length === 0) {
    throw invalid3(`\u7B2C ${String(number)} \u5F20\u7968\u7684\u5173\u95ED\u65F6\u95F4\u4E0D\u5408\u6CD5`);
  }
  return value;
}
function parseJson6(output, message) {
  try {
    return JSON.parse(output);
  } catch (error) {
    throw new TrackerError("fetch-failed", message, { cause: error });
  }
}
function invalid3(message) {
  return new TrackerError("fetch-failed", `\u5DE5\u5355\u6570\u636E\u683C\u5F0F\u4E0D\u6B63\u786E\uFF1A${message}`);
}
function parseIssueCore(output) {
  return readIssueCore(readIssuePayload(parseJson6(output, "gh \u8FD4\u56DE\u7684\u4E0D\u662F\u6709\u6548 JSON")));
}
function parseIssueDetailPage(output) {
  const issue = readIssuePayload(parseJson6(output, "gh \u8FD4\u56DE\u7684\u4E0D\u662F\u6709\u6548 JSON"));
  const pageInfo = readCommentPageInfo(issue.comments);
  return {
    ...readIssueCore(issue),
    comments: readCommentNodes(issue.comments),
    hasNextPage: pageInfo.hasNextPage,
    endCursor: pageInfo.endCursor
  };
}
function readIssuePayload(payload) {
  if (!isRecord(payload)) throw invalidDetail("gh \u8F93\u51FA\u7684\u9876\u5C42\u4E0D\u662F\u5BF9\u8C61");
  const data = payload.data;
  if (!isRecord(data)) throw invalidDetail("gh \u8F93\u51FA\u7F3A\u5C11 data");
  const repository = data.repository;
  if (!isRecord(repository)) {
    throw new TrackerError("fetch-failed", "GitHub \u4E0A\u627E\u4E0D\u5230\u8FD9\u4E2A\u4ED3\u5E93\uFF0C\u6216\u5F53\u524D\u8D26\u53F7\u6CA1\u6709\u8BBF\u95EE\u6743\u9650\u3002");
  }
  const issue = repository.issue;
  if (issue === null || issue === void 0) {
    throw new TrackerError("ticket-not-found", "\u627E\u4E0D\u5230\u8FD9\u5F20\u5DE5\u5355\uFF0C\u5B83\u53EF\u80FD\u5DF2\u88AB\u5220\u9664\u3002");
  }
  if (!isRecord(issue)) throw invalidDetail("issue \u4E0D\u662F\u5BF9\u8C61");
  return issue;
}
function readIssueCore(issue) {
  const number = readPositiveInteger(issue.number);
  return {
    number,
    title: readRequiredString(issue.title, "\u6807\u9898"),
    body: typeof issue.body === "string" ? issue.body : "",
    state: readState5(issue.state, number),
    labels: readLabels4(issue.labels),
    author: readAuthor2(issue.author, AUTHOR_FIELDS),
    assignees: readUserNodes(issue.assignees),
    url: readOptionalString(issue.url),
    createdAt: readRequiredString(issue.createdAt, "\u521B\u5EFA\u65F6\u95F4"),
    updatedAt: readRequiredString(issue.updatedAt, "\u66F4\u65B0\u65F6\u95F4")
  };
}
function readUserNodes(value) {
  if (!isRecord(value)) return [];
  return readAuthors(value.nodes, AUTHOR_FIELDS);
}
function readCommentNodes(value) {
  if (!isRecord(value) || !Array.isArray(value.nodes)) return [];
  const comments = [];
  for (const node of value.nodes) {
    if (!isRecord(node)) continue;
    const body = typeof node.body === "string" ? node.body : "";
    if (body.length === 0) continue;
    comments.push({
      author: readAuthor2(node.author, AUTHOR_FIELDS),
      body,
      createdAt: readOptionalString(node.createdAt)
    });
  }
  return sortCommentsByTime(comments);
}
function readCommentPageInfo(value) {
  if (!isRecord(value)) throw invalidDetail("\u7F3A\u5C11\u8BC4\u8BBA\u8FDE\u63A5");
  const pageInfo = value.pageInfo;
  if (!isRecord(pageInfo)) throw invalidDetail("\u8BC4\u8BBA\u7F3A\u5C11 pageInfo");
  const hasNextPage = pageInfo.hasNextPage;
  if (typeof hasNextPage !== "boolean") {
    throw invalidDetail("\u8BC4\u8BBA\u7684 pageInfo.hasNextPage \u4E0D\u662F\u5E03\u5C14\u503C");
  }
  return { hasNextPage, endCursor: readOptionalString(pageInfo.endCursor) };
}
function readPositiveInteger(value) {
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
    throw invalidDetail("\u7F16\u53F7\u4E0D\u662F\u6B63\u6574\u6570");
  }
  return value;
}

// src/adapters/github/detail.ts
var COMMENT_PAGE_SIZE = 100;
var NOT_FOUND5 = /Could not resolve to an Issue/i;
var ISSUE_CORE_FIELDS = `number
        title
        body
        state
        url
        createdAt
        updatedAt
        labels(first: 50) { nodes { name } }
        author { ${GITHUB_USER_FIELDS} }
        assignees(first: 20) { nodes { ${GITHUB_USER_FIELDS} } }`;
var DETAIL_QUERY = `query ($owner: String!, $name: String!, $number: Int!, $comments: Int!, $cursor: String) {
  repository(owner: $owner, name: $name) {
    issue(number: $number) {
      ${ISSUE_CORE_FIELDS}
      comments(first: $comments, after: $cursor) {
        pageInfo { hasNextPage endCursor }
        nodes { body createdAt author { ${GITHUB_USER_FIELDS} } }
      }
    }
  }
}`;
var CURRENT_QUERY = `query ($owner: String!, $name: String!, $number: Int!) {
  repository(owner: $owner, name: $name) {
    issue(number: $number) {
      ${ISSUE_CORE_FIELDS}
    }
  }
}`;
async function readGithubDetail(deps, workspaceRoot, reference) {
  const repository = await readRepository2(deps.run, workspaceRoot);
  return readDetailWithRepository(deps, workspaceRoot, repository, reference);
}
async function readDetailWithRepository(deps, workspaceRoot, repository, reference) {
  const number = requireTicketNumber(reference);
  const first = parseIssueDetailPage(
    await callGhDetail(deps.run, workspaceRoot, detailArgs(repository, number, null))
  );
  const comments = [...first.comments];
  let cursor = first.endCursor;
  let hasNextPage = first.hasNextPage;
  while (hasNextPage) {
    if (cursor === null) {
      throw new TrackerError("fetch-failed", "GitHub \u8BC4\u8BBA\u5206\u9875\u7F3A\u5C11\u6E38\u6807\uFF0C\u5DF2\u505C\u6B62\u8BFB\u53D6\u3002");
    }
    const next = parseIssueDetailPage(
      await callGhDetail(deps.run, workspaceRoot, detailArgs(repository, number, cursor))
    );
    comments.push(...next.comments);
    if (next.hasNextPage && next.endCursor === cursor) {
      throw new TrackerError("fetch-failed", "GitHub \u8BC4\u8BBA\u5206\u9875\u6E38\u6807\u6CA1\u6709\u524D\u8FDB\uFF0C\u5DF2\u505C\u6B62\u8BFB\u53D6\u3002");
    }
    cursor = next.endCursor;
    hasNextPage = next.hasNextPage;
  }
  return { ...detailOf(first, reference), comments: sortCommentsByTime(comments) };
}
async function applyGithubChanges(deps, workspaceRoot, reference, patch) {
  const number = requireTicketNumber(reference);
  const repository = await readRepository2(deps.run, workspaceRoot);
  const repoArgs = ["--repo", repositoryLabel(repository)];
  const current = await readCurrentValues(deps, workspaceRoot, repository, reference);
  if (patch.labels !== void 0) {
    const diff = planSetChange(current.labels, patch.labels);
    await editIssue(deps.run, workspaceRoot, number, repoArgs, [
      ...diff.add.flatMap((label) => ["--add-label", label]),
      ...diff.remove.flatMap((label) => ["--remove-label", label])
    ]);
  }
  const assignees = assigneeChange(
    current.assignees.map((user) => user.login),
    patch
  );
  if (!isEmptyDiff(assignees)) {
    await editIssue(deps.run, workspaceRoot, number, repoArgs, [
      ...assignees.add.flatMap((login) => ["--add-assignee", login]),
      ...assignees.remove.flatMap((login) => ["--remove-assignee", login])
    ]);
  }
  if (patch.state !== void 0 && patch.state !== current.state) {
    const command = patch.state === "closed" ? "close" : "reopen";
    await callGhDetail(deps.run, workspaceRoot, ["issue", command, String(number), ...repoArgs]);
  }
}
async function readCurrentValues(deps, workspaceRoot, repository, reference) {
  const number = requireTicketNumber(reference);
  const args = [
    "api",
    "graphql",
    "-f",
    `query=${CURRENT_QUERY}`,
    "-f",
    `owner=${repository.owner}`,
    "-f",
    `name=${repository.name}`,
    "-F",
    `number=${String(number)}`
  ];
  return parseIssueCore(await callGhDetail(deps.run, workspaceRoot, args));
}
function detailArgs(repository, number, cursor) {
  const args = [
    "api",
    "graphql",
    "-f",
    `query=${DETAIL_QUERY}`,
    "-f",
    `owner=${repository.owner}`,
    "-f",
    `name=${repository.name}`,
    "-F",
    `number=${String(number)}`,
    "-F",
    `comments=${String(COMMENT_PAGE_SIZE)}`
  ];
  return cursor === null ? args : [...args, "-f", `cursor=${cursor}`];
}
function detailOf(page, reference) {
  return {
    ref: reference.ref,
    number: page.number,
    title: page.title,
    state: page.state,
    author: page.author,
    body: page.body,
    labels: page.labels,
    assignees: page.assignees,
    comments: [],
    url: page.url,
    createdAt: page.createdAt,
    updatedAt: page.updatedAt
  };
}
function assigneeChange(current, patch) {
  if (patch.assignees === void 0 && patch.assignSelf !== true) {
    return { add: [], remove: [] };
  }
  return planSetChange(current, patch.assignees, patch.assignSelf === true ? "@me" : null);
}
async function editIssue(run, workspaceRoot, number, repoArgs, flags) {
  if (flags.length === 0) return;
  await callGhDetail(run, workspaceRoot, ["issue", "edit", String(number), ...flags, ...repoArgs]);
}
async function callGhDetail(run, workspaceRoot, args) {
  try {
    return await callGh(run, workspaceRoot, args);
  } catch (error) {
    if (error instanceof TrackerError && error.cause instanceof CommandError && NOT_FOUND5.test(error.cause.stderr)) {
      throw new TrackerError("ticket-not-found", "\u627E\u4E0D\u5230\u8FD9\u5F20\u5DE5\u5355\uFF0C\u5B83\u53EF\u80FD\u5DF2\u88AB\u5220\u9664\u3002", {
        cause: error
      });
    }
    throw error;
  }
}

// src/adapters/github/options.ts
async function readGithubOptions(deps, workspaceRoot) {
  const repository = await readRepository2(deps.run, workspaceRoot);
  const repo = repositoryLabel(repository);
  const [labelsOutput, assigneesOutput] = await Promise.all([
    callGh(deps.run, workspaceRoot, [
      "label",
      "list",
      "--repo",
      repo,
      "--json",
      "name,color,description",
      "--limit",
      "1000"
    ]),
    callGh(deps.run, workspaceRoot, ["api", `repos/${repo}/assignees`, "--paginate", "--slurp"])
  ]);
  return {
    labels: parseLabels2(labelsOutput),
    assignees: parseAssignees(assigneesOutput)
  };
}
function parseLabels2(output) {
  const payload = parseJson7(output, "\u6807\u7B7E");
  if (!Array.isArray(payload)) throw invalidOptions2("\u6807\u7B7E\u5217\u8868\u4E0D\u662F\u6570\u7EC4");
  const labels = [];
  for (const entry of payload) {
    if (!isRecord(entry)) continue;
    const name = readOptionalString(entry.name);
    if (name === null) continue;
    labels.push({
      name,
      color: normalizeLabelColor(entry.color),
      description: readOptionalString(entry.description)
    });
  }
  return dedupeBy(labels, (label) => label.name);
}
function parseAssignees(output) {
  const payload = parseJson7(output, "\u53EF\u5206\u914D\u7528\u6237");
  if (!Array.isArray(payload)) throw invalidOptions2("\u53EF\u5206\u914D\u7528\u6237\u5217\u8868\u4E0D\u662F\u6570\u7EC4");
  const users = payload.flatMap(
    (page) => Array.isArray(page) ? page : []
  );
  const assignees = [];
  for (const entry of users) {
    if (!isRecord(entry)) continue;
    const username = readOptionalString(entry.login);
    if (username === null) continue;
    assignees.push({ username, name: null });
  }
  return dedupeBy(assignees, (assignee) => assignee.username);
}
function parseJson7(output, field) {
  try {
    return JSON.parse(output);
  } catch (error) {
    throw new TrackerError("fetch-failed", `GitHub \u8FD4\u56DE\u7684${field}\u4E0D\u662F\u6709\u6548 JSON\u3002`, {
      cause: error
    });
  }
}
function invalidOptions2(message) {
  return new TrackerError("fetch-failed", `\u8865\u5168\u5019\u9009\u683C\u5F0F\u4E0D\u6B63\u786E\uFF1A${message}`);
}

// src/adapters/github/tracker.ts
var DEFAULT_LIMIT = 100;
var ISSUE_NODES = `nodes {
        number
        title
        bodyText
        state
        url
        createdAt
        updatedAt
        closedAt
        comments { totalCount }
        labels(first: 50) { nodes { name } }
        author { ${GITHUB_USER_FIELDS} }
        assignees(first: 10) { nodes { ${GITHUB_USER_FIELDS} } }
        issueDependenciesSummary { blockedBy }
        parent { number repository { nameWithOwner } }
      }`;
var ISSUE_QUERY = `query ($owner: String!, $name: String!, $limit: Int!, $after: String) {
  viewer { login }
  repository(owner: $owner, name: $name) {
    nameWithOwner
    latest: issues(first: 1, orderBy: { field: UPDATED_AT, direction: DESC }) {
      totalCount
      nodes { updatedAt }
    }
    issues(first: $limit, after: $after, orderBy: { field: UPDATED_AT, direction: DESC }) {
      totalCount
      pageInfo { hasNextPage endCursor }
      ${ISSUE_NODES}
    }
  }
}`;
var CHANGES_QUERY = `query ($owner: String!, $name: String!, $limit: Int!, $since: DateTime!) {
  viewer { login }
  repository(owner: $owner, name: $name) {
    nameWithOwner
    repositoryTotal: issues(first: 1) { totalCount }
    latest: issues(first: 1, orderBy: { field: UPDATED_AT, direction: DESC }) {
      totalCount
      nodes { updatedAt }
    }
    issues(first: $limit, orderBy: { field: UPDATED_AT, direction: DESC }, filterBy: { since: $since }) {
      pageInfo { hasNextPage }
      ${ISSUE_NODES}
    }
  }
}`;
function createGithubTracker(deps) {
  const limit = normalizeLimit(deps.limit ?? DEFAULT_LIMIT);
  return {
    async fetchSnapshot(workspaceRoot, page) {
      const repository = await readRepository2(deps.run, workspaceRoot);
      const tickets = await readTickets(deps, workspaceRoot, repository, limit, page?.cursor);
      const nextCursor = tickets.nextCursor;
      return {
        repository: repositoryLabel(repository),
        fetchedAt: deps.now(),
        loaded: tickets.tickets.length,
        total: tickets.total,
        tickets: tickets.tickets,
        viewer: tickets.viewer,
        // GitHub 的子工单是原生父子关系。
        hierarchy: "native",
        revision: tickets.revision,
        // 还有下一页时给出游标；这份快照只覆盖到这一页。
        ...nextCursor === void 0 ? {} : { nextCursor }
      };
    },
    async fetchChanges(workspaceRoot, since) {
      const repository = await readRepository2(deps.run, workspaceRoot);
      const changes = await readChanges(deps, workspaceRoot, repository, limit, since);
      return {
        tickets: changes.tickets,
        truncated: changes.truncated,
        viewer: changes.viewer,
        hierarchy: "native",
        revision: changes.revision,
        ...changes.total === void 0 ? {} : { total: changes.total }
      };
    },
    fetchDetail: (workspaceRoot, reference) => readGithubDetail(deps, workspaceRoot, reference),
    updateTicket: (workspaceRoot, reference, patch) => applyGithubChanges(deps, workspaceRoot, reference, patch),
    fetchOptions: (workspaceRoot) => readGithubOptions(deps, workspaceRoot),
    canDeleteTickets: (workspaceRoot) => readGithubDeletePermission(deps, workspaceRoot),
    deleteTicket: (workspaceRoot, reference) => deleteGithubTicket(deps, workspaceRoot, reference)
  };
}
async function readTickets(deps, workspaceRoot, repository, limit, cursor) {
  const args = [
    "api",
    "graphql",
    "-f",
    `query=${ISSUE_QUERY}`,
    "-f",
    `owner=${repository.owner}`,
    "-f",
    `name=${repository.name}`,
    "-F",
    `limit=${String(limit)}`,
    ...cursor === void 0 ? [] : ["-f", `after=${cursor}`]
  ];
  return parseIssueGraphql(await callGh(deps.run, workspaceRoot, args));
}
async function readChanges(deps, workspaceRoot, repository, limit, since) {
  if (!Number.isFinite(since)) {
    throw new TrackerError("fetch-failed", "\u589E\u91CF\u7A97\u53E3\u7684\u8D77\u70B9\u4E0D\u662F\u6709\u6548\u65F6\u95F4\u6233\u3002");
  }
  const args = [
    "api",
    "graphql",
    "-f",
    `query=${CHANGES_QUERY}`,
    "-f",
    `owner=${repository.owner}`,
    "-f",
    `name=${repository.name}`,
    "-F",
    `limit=${String(limit)}`,
    "-f",
    `since=${new Date(since).toISOString()}`
  ];
  return parseIssueChangesGraphql(await callGh(deps.run, workspaceRoot, args));
}
function normalizeLimit(limit) {
  if (!Number.isFinite(limit)) return DEFAULT_LIMIT;
  return Math.max(1, Math.min(Math.trunc(limit), DEFAULT_LIMIT));
}

// src/adapters/gitlab/shared.ts
async function readProjectAddress(run, workspaceRoot) {
  let output;
  try {
    output = (await run("git", ["remote", "-v"], { cwd: workspaceRoot })).stdout;
  } catch (error) {
    throw new TrackerError("fetch-failed", "\u8BFB\u53D6 git \u8FDC\u7AEF\u5931\u8D25\uFF0C\u65E0\u6CD5\u8BC6\u522B GitLab \u9879\u76EE\u3002", {
      cause: error
    });
  }
  const address = pickRemoteAddress(parseRemotes(output));
  if (address === void 0) {
    throw new TrackerError("fetch-failed", "\u5F53\u524D\u4ED3\u5E93\u7684 origin \u4E0D\u662F\u53EF\u8BC6\u522B\u7684 GitLab \u8FDC\u7AEF\u3002");
  }
  return { path: address.path, host: address.host };
}
async function readProjectPath(run, workspaceRoot) {
  return (await readProjectAddress(run, workspaceRoot)).path;
}
async function callGlabApi(run, workspaceRoot, endpoint) {
  return callGlab(run, workspaceRoot, ["api", endpoint]);
}
async function callGlab(run, workspaceRoot, args) {
  try {
    return (await run("glab", args, { cwd: workspaceRoot })).stdout;
  } catch (error) {
    throw mapGlabError(error);
  }
}
function projectEndpoint(project) {
  return `projects/${encodeProjectPath(project)}`;
}
function mapGlabError(error) {
  if (error instanceof CommandError) {
    if (error.kind === "not-found") {
      return new TrackerError(
        "glab-missing",
        "\u672A\u627E\u5230 glab \u547D\u4EE4\uFF0C\u8BF7\u5148\u5B89\u88C5 GitLab CLI\uFF08https://gitlab.com/gitlab-org/cli\uFF09\u3002",
        { cause: error }
      );
    }
    if (isAuthenticationFailure2(error.stderr)) {
      return new TrackerError(
        "glab-unauthenticated",
        "glab \u672A\u767B\u5F55\u6216\u4EE4\u724C\u5DF2\u5931\u6548\uFF0C\u8BF7\u8FD0\u884C glab auth login\u3002",
        { cause: error }
      );
    }
    return new TrackerError(
      "fetch-failed",
      `\u8BFB\u53D6 GitLab \u5DE5\u5355\u5931\u8D25\uFF1A${commandFailureDetail(error)}`,
      {
        cause: error
      }
    );
  }
  return new TrackerError("fetch-failed", "\u8BFB\u53D6 GitLab \u5DE5\u5355\u5931\u8D25\u3002", { cause: error });
}
function isAuthenticationFailure2(stderr) {
  return /glab auth login|not logged in|no token|token.*(?:expired|invalid)|authentication failed|bad credentials|HTTP 401|Unauthorized/i.test(
    stderr
  );
}

// src/adapters/gitlab/delete.ts
var OWNER_ACCESS_LEVEL = 50;
var NOT_FOUND6 = /404 Not Found|404 page not found|Not Found/i;
var NO_PERMISSION2 = /HTTP 403|403 Forbidden|Forbidden|permission|not allowed/i;
async function readGitlabDeletePermission(deps, workspaceRoot) {
  const project = await readProjectPath(deps.run, workspaceRoot);
  const payload = parseJson8(
    await callGlabApi(deps.run, workspaceRoot, projectEndpoint(project)),
    "\u9879\u76EE\u6743\u9650"
  );
  if (!isRecord(payload)) throw invalidPermission2("\u9879\u76EE\u6743\u9650\u4E0D\u662F\u5BF9\u8C61");
  const highest = highestAccessLevel(payload.permissions);
  if (highest !== null && highest >= OWNER_ACCESS_LEVEL) return true;
  const user = parseJson8(await callGlabApi(deps.run, workspaceRoot, "user"), "\u5F53\u524D\u7528\u6237");
  return isRecord(user) && user.is_admin === true;
}
async function deleteGitlabTicket(deps, workspaceRoot, reference) {
  const iid = requireTicketNumber(reference);
  const project = await readProjectPath(deps.run, workspaceRoot);
  const endpoint = `${projectEndpoint(project)}/issues/${String(iid)}`;
  try {
    await callGlab(deps.run, workspaceRoot, ["api", "--method", "DELETE", endpoint]);
  } catch (error) {
    throw mapDeleteError2(error);
  }
}
function highestAccessLevel(permissions) {
  if (!isRecord(permissions)) return null;
  const project = accessLevel(permissions.project_access);
  const group = accessLevel(permissions.group_access);
  if (project === null) return group;
  if (group === null) return project;
  return Math.max(project, group);
}
function accessLevel(value) {
  if (!isRecord(value)) return null;
  const level = value.access_level;
  return typeof level === "number" && Number.isFinite(level) ? level : null;
}
function mapDeleteError2(error) {
  const stderr = commandStderr2(error);
  if (NOT_FOUND6.test(stderr)) {
    return new TrackerError("ticket-not-found", "\u627E\u4E0D\u5230\u8FD9\u5F20\u5DE5\u5355\uFF0C\u5B83\u53EF\u80FD\u5DF2\u88AB\u5220\u9664\u3002", {
      cause: error
    });
  }
  if (NO_PERMISSION2.test(stderr)) {
    return new TrackerError(
      "fetch-failed",
      "\u6CA1\u6709\u5220\u9664\u8FD9\u5F20\u5DE5\u5355\u7684\u6743\u9650\uFF1A\u9700\u8981 GitLab \u9879\u76EE Owner \u6216\u5B9E\u4F8B\u7BA1\u7406\u5458\u3002",
      { cause: error }
    );
  }
  return error;
}
function commandStderr2(error) {
  return error instanceof TrackerError && error.cause instanceof CommandError ? error.cause.stderr : "";
}
function parseJson8(body, field) {
  try {
    return JSON.parse(body);
  } catch (error) {
    throw new TrackerError("fetch-failed", `GitLab \u8FD4\u56DE\u7684${field}\u4E0D\u662F\u6709\u6548 JSON\u3002`, {
      cause: error
    });
  }
}
function invalidPermission2(message) {
  return new TrackerError("fetch-failed", `\u5220\u9664\u6743\u9650\u683C\u5F0F\u4E0D\u6B63\u786E\uFF1A${message}`);
}

// src/adapters/gitlab/uploads.ts
var import_node_buffer = require("node:buffer");
var MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
var MAX_TOTAL_UPLOAD_BYTES = 12 * 1024 * 1024;
var IMAGE_TOKEN = /!\[([^\]]*)\]\(((?:[^()\s]|\([^()\s]*\))*)\)/g;
function createUploadInliner(deps) {
  const maxBytes = deps.maxBytes ?? MAX_UPLOAD_BYTES;
  const maxTotalBytes = deps.maxTotalBytes ?? MAX_TOTAL_UPLOAD_BYTES;
  const outcomes = /* @__PURE__ */ new Map();
  const base = readInstanceBase(deps.instanceUrl);
  let usedBytes = 0;
  async function fetchOutcome(ref) {
    const fallbackUrl = uploadUrl(deps.instanceUrl, deps.project, ref);
    try {
      const output = await deps.run("glab", ["api", uploadEndpoint(deps.project, ref)], {
        cwd: deps.workspaceRoot
      });
      const bytes = output.stdout;
      if (bytes.byteLength > maxBytes) return { dataUrl: null, fallbackUrl };
      const mime = imageMime(bytes);
      if (mime === null) return { dataUrl: null, fallbackUrl };
      if (usedBytes + bytes.byteLength > maxTotalBytes) return { dataUrl: null, fallbackUrl };
      usedBytes += bytes.byteLength;
      return {
        dataUrl: `data:${mime};base64,${import_node_buffer.Buffer.from(bytes).toString("base64")}`,
        fallbackUrl
      };
    } catch {
      return { dataUrl: null, fallbackUrl };
    }
  }
  async function replacementFor(token, alt, raw) {
    const ref = base === null ? null : resolveUpload(raw, base, deps.project);
    if (ref === null) return token;
    const key = `${ref.secret}\0${ref.filename}`;
    let outcome = outcomes.get(key);
    if (outcome === void 0) {
      outcome = await fetchOutcome(ref);
      outcomes.set(key, outcome);
    }
    if (outcome.dataUrl !== null) return `![${alt}](${outcome.dataUrl})`;
    const label = alt.trim().length === 0 ? ref.filename : alt;
    return `[${label}](${outcome.fallbackUrl})`;
  }
  async function inlineLine(line) {
    const matches = [...line.matchAll(IMAGE_TOKEN)];
    if (matches.length === 0) return line;
    const parts = [];
    let cursor = 0;
    for (const match of matches) {
      const index = match.index ?? 0;
      const token = match[0];
      const alt = match[1] ?? "";
      const raw = (match[2] ?? "").trim();
      parts.push(line.slice(cursor, index), await replacementFor(token, alt, raw));
      cursor = index + token.length;
    }
    parts.push(line.slice(cursor));
    return parts.join("");
  }
  return {
    async inline(markdown) {
      const lines = markdown.split("\n");
      const out = [];
      let inFence = false;
      for (const line of lines) {
        if (/^\s*```/.test(line)) {
          inFence = !inFence;
          out.push(line);
          continue;
        }
        out.push(inFence ? line : await inlineLine(line));
      }
      return out.join("\n");
    }
  };
}
function readInstanceBase(instanceUrl) {
  let url;
  try {
    url = new URL(instanceUrl);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  return { origin: url.origin, path: url.pathname.replace(/\/+$/, "") };
}
function resolveUpload(raw, base, project) {
  const relative = /^\/uploads\/([^/?#]+)\/([^/?#]+)$/.exec(raw);
  if (relative !== null) return readRef(relative[1], relative[2]);
  let url;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.username !== "" || url.password !== "") return null;
  if (url.origin !== base.origin) return null;
  if (url.search !== "" || url.hash !== "") return null;
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    return null;
  }
  const prefix = `${base.path}/${project}/uploads/`;
  if (!pathname.startsWith(prefix)) return null;
  const segments = pathname.slice(prefix.length).split("/");
  if (segments.length !== 2) return null;
  return readRef(segments[0], segments[1]);
}
function readRef(secret, filename) {
  if (!isSafeSegment(secret) || !isSafeSegment(filename)) return null;
  return { secret, filename };
}
function isSafeSegment(value) {
  if (value === void 0 || value.length === 0) return false;
  if (value === "." || value === "..") return false;
  return !/[/\\?#\s]/.test(value);
}
function uploadEndpoint(project, ref) {
  return `${projectEndpoint(project)}/uploads/${encodeURIComponent(ref.secret)}/${encodeURIComponent(ref.filename)}`;
}
function uploadUrl(instanceUrl, project, ref) {
  const base = instanceUrl.replace(/\/+$/, "");
  const path = project.split("/").map(encodeURIComponent).join("/");
  return `${base}/${path}/uploads/${encodeURIComponent(ref.secret)}/${encodeURIComponent(ref.filename)}`;
}
function imageMime(bytes) {
  if (hasSignature(bytes, [137, 80, 78, 71, 13, 10, 26, 10])) return "image/png";
  if (hasSignature(bytes, [255, 216, 255])) return "image/jpeg";
  if (hasSignature(bytes, [71, 73, 70, 56])) return "image/gif";
  if (hasAscii(bytes, 0, "RIFF") && hasAscii(bytes, 8, "WEBP")) return "image/webp";
  if (hasSignature(bytes, [66, 77])) return "image/bmp";
  return null;
}
function hasSignature(bytes, signature) {
  if (bytes.byteLength < signature.length) return false;
  return signature.every((value, index) => bytes[index] === value);
}
function hasAscii(bytes, offset, text) {
  if (bytes.byteLength < offset + text.length) return false;
  for (let index = 0; index < text.length; index += 1) {
    if (bytes[offset + index] !== text.charCodeAt(index)) return false;
  }
  return true;
}

// src/adapters/gitlab/detail.ts
var NOT_FOUND7 = /404 Not Found|404 page not found|Not Found/i;
async function readGitlabDetail(deps, workspaceRoot, reference) {
  const iid = requireTicketNumber(reference);
  const address = await readProjectAddress(deps.run, workspaceRoot);
  const issue = await readIssue2(deps, workspaceRoot, address.path, iid);
  const comments = await readNotes(deps, workspaceRoot, address.path, iid);
  const inliner = deps.runBinary === void 0 ? null : createUploadInliner({
    run: deps.runBinary,
    workspaceRoot,
    instanceUrl: instanceBaseUrl(issue.url, address.host, address.path),
    project: address.path
  });
  return {
    ref: reference.ref,
    number: iid,
    title: issue.title,
    state: issue.state,
    author: issue.author,
    body: inliner === null ? issue.body : await inliner.inline(issue.body),
    labels: issue.labels,
    assignees: issue.assignees,
    comments: inliner === null ? comments : await inlineComments(inliner, comments),
    url: issue.url,
    createdAt: issue.createdAt,
    updatedAt: issue.updatedAt
  };
}
async function inlineComments(inliner, comments) {
  const out = [];
  for (const comment of comments) {
    out.push({ ...comment, body: await inliner.inline(comment.body) });
  }
  return out;
}
function instanceBaseUrl(url, host, project) {
  if (url !== null) {
    try {
      const parsed = new URL(url);
      if ((parsed.protocol === "https:" || parsed.protocol === "http:") && parsed.username === "" && parsed.password === "") {
        const marker = `/${project}/`;
        const index = parsed.pathname.indexOf(marker);
        const prefix = index < 0 ? "" : parsed.pathname.slice(0, index);
        return `${parsed.origin}${prefix}`;
      }
    } catch {
    }
  }
  return `https://${host}`;
}
async function applyGitlabChanges(deps, workspaceRoot, reference, patch) {
  const iid = requireTicketNumber(reference);
  const project = await readProjectPath(deps.run, workspaceRoot);
  const current = await readIssue2(deps, workspaceRoot, project, iid);
  if (patch.labels !== void 0) {
    const diff = planSetChange(current.labels, patch.labels);
    if (!isEmptyDiff(diff)) {
      await callGlab(deps.run, workspaceRoot, [
        "issue",
        "update",
        String(iid),
        ...diff.add.length === 0 ? [] : ["--label", diff.add.join(",")],
        ...diff.remove.length === 0 ? [] : ["--unlabel", diff.remove.join(",")]
      ]);
    }
  }
  if (patch.assignees !== void 0 || patch.assignSelf === true) {
    const self = patch.assignSelf === true ? await readCurrentUsername(deps.run, workspaceRoot) : null;
    await updateAssignees(deps, workspaceRoot, iid, current.assignees, patch, self);
  }
  if (patch.state !== void 0 && patch.state !== current.state) {
    await callGlab(deps.run, workspaceRoot, [
      "issue",
      patch.state === "closed" ? "close" : "reopen",
      String(iid)
    ]);
  }
}
async function updateAssignees(deps, workspaceRoot, iid, currentUsers, patch, self) {
  const current = currentUsers.map((user) => user.login);
  const target = resolveTargetSet(current, patch.assignees, self);
  const assigneeArgs = target.length > 0 ? ["--assignee", target.join(",")] : current.flatMap((username) => ["--assignee", `!${username}`]);
  if (assigneeArgs.length === 0) return;
  await callGlab(deps.run, workspaceRoot, ["issue", "update", String(iid), ...assigneeArgs]);
}
async function readIssue2(deps, workspaceRoot, project, iid) {
  const endpoint = `${projectEndpoint(project)}/issues/${String(iid)}`;
  return parseIssue4(await callGlabForDetail(deps.run, workspaceRoot, endpoint));
}
async function readNotes(deps, workspaceRoot, project, iid) {
  const comments = [];
  for (let page = 1; ; page += 1) {
    const endpoint = `${projectEndpoint(project)}/issues/${String(iid)}/notes?per_page=${String(deps.pageSize)}&page=${String(page)}`;
    const parsed = parseNotesPage(await callGlabForDetail(deps.run, workspaceRoot, endpoint));
    comments.push(...parsed.comments);
    if (parsed.received < deps.pageSize) break;
  }
  return sortCommentsByTime(comments);
}
async function readCurrentUsername(run, workspaceRoot) {
  const username = parseCurrentUsername(await callGlabApi(run, workspaceRoot, "user"));
  if (username === null) throw invalidDetail("\u5F53\u524D\u7528\u6237\u7F3A\u5C11 username");
  return username;
}
async function callGlabForDetail(run, workspaceRoot, endpoint) {
  try {
    return await callGlabApi(run, workspaceRoot, endpoint);
  } catch (error) {
    if (error instanceof TrackerError && error.cause instanceof CommandError && NOT_FOUND7.test(error.cause.stderr)) {
      throw new TrackerError("ticket-not-found", "\u627E\u4E0D\u5230\u8FD9\u5F20\u5DE5\u5355\uFF0C\u5B83\u53EF\u80FD\u5DF2\u88AB\u5220\u9664\u3002", {
        cause: error
      });
    }
    throw error;
  }
}
function parseIssue4(output) {
  const payload = parseJson9(output);
  if (!isRecord(payload)) throw invalidDetail("\u5DE5\u5355\u8BE6\u60C5\u4E0D\u662F\u5BF9\u8C61");
  return {
    title: readRequiredString(payload.title, "\u6807\u9898"),
    state: readState6(payload.state),
    author: readAuthor2(payload.author, GITLAB_AUTHOR_FIELDS),
    body: typeof payload.description === "string" ? payload.description : "",
    labels: readNameList(payload.labels),
    assignees: readAuthors(payload.assignees, GITLAB_AUTHOR_FIELDS),
    url: readOptionalString(payload.web_url),
    createdAt: readRequiredString(payload.created_at, "\u521B\u5EFA\u65F6\u95F4"),
    updatedAt: readRequiredString(payload.updated_at, "\u66F4\u65B0\u65F6\u95F4")
  };
}
function parseNotesPage(output) {
  const payload = parseJson9(output);
  if (!Array.isArray(payload)) throw invalidDetail("\u8BC4\u8BBA\u5217\u8868\u4E0D\u662F\u6570\u7EC4");
  const comments = [];
  for (const note of payload) {
    if (!isRecord(note)) continue;
    if (note.system === true) continue;
    const body = typeof note.body === "string" ? note.body : "";
    if (body.length === 0) continue;
    comments.push({
      author: readAuthor2(note.author, GITLAB_AUTHOR_FIELDS),
      body,
      createdAt: readOptionalString(note.created_at)
    });
  }
  return { comments, received: payload.length };
}
function readState6(value) {
  if (value === "opened") return "open";
  if (value === "closed") return "closed";
  throw invalidDetail("\u72B6\u6001\u4E0D\u662F opened \u6216 closed");
}
function parseJson9(output) {
  try {
    return JSON.parse(output);
  } catch (error) {
    throw new TrackerError("fetch-failed", "GitLab \u8FD4\u56DE\u7684\u4E0D\u662F\u6709\u6548 JSON\u3002", { cause: error });
  }
}

// src/adapters/gitlab/options.ts
async function readGitlabOptions(deps, workspaceRoot) {
  const project = await readProjectPath(deps.run, workspaceRoot);
  const base = projectEndpoint(project);
  return {
    labels: await readPages(deps, workspaceRoot, `${base}/labels`, parseLabels3),
    assignees: await readPages(deps, workspaceRoot, `${base}/members/all`, parseMembers)
  };
}
async function readPages(deps, workspaceRoot, endpoint, parse) {
  const items = [];
  for (let page = 1; ; page += 1) {
    const url = `${endpoint}?per_page=${String(deps.pageSize)}&page=${String(page)}`;
    const parsed = parse(await callGlabApi(deps.run, workspaceRoot, url));
    items.push(...parsed.items);
    if (parsed.received < deps.pageSize) return items;
  }
}
function parseLabels3(body) {
  const payload = parseJson10(body, "\u6807\u7B7E");
  if (!Array.isArray(payload)) throw invalidOptions3("\u6807\u7B7E\u5217\u8868\u4E0D\u662F\u6570\u7EC4");
  const labels = [];
  for (const entry of payload) {
    if (!isRecord(entry)) continue;
    const name = readOptionalString(entry.name);
    if (name === null) continue;
    labels.push({
      name,
      color: normalizeLabelColor(entry.color),
      description: readOptionalString(entry.description)
    });
  }
  return { items: dedupeBy(labels, (label) => label.name), received: payload.length };
}
function parseMembers(body) {
  const payload = parseJson10(body, "\u53EF\u5206\u914D\u7528\u6237");
  if (!Array.isArray(payload)) throw invalidOptions3("\u53EF\u5206\u914D\u7528\u6237\u5217\u8868\u4E0D\u662F\u6570\u7EC4");
  const assignees = [];
  for (const entry of payload) {
    if (!isRecord(entry)) continue;
    if (entry.state !== void 0 && entry.state !== "active") continue;
    const username = readOptionalString(entry.username);
    if (username === null) continue;
    assignees.push({ username, name: readOptionalString(entry.name) });
  }
  return { items: dedupeBy(assignees, (assignee) => assignee.username), received: payload.length };
}
function parseJson10(body, field) {
  try {
    return JSON.parse(body);
  } catch (error) {
    throw new TrackerError("fetch-failed", `GitLab \u8FD4\u56DE\u7684${field}\u4E0D\u662F\u6709\u6548 JSON\u3002`, {
      cause: error
    });
  }
}
function invalidOptions3(message) {
  return new TrackerError("fetch-failed", `\u8865\u5168\u5019\u9009\u683C\u5F0F\u4E0D\u6B63\u786E\uFF1A${message}`);
}

// src/adapters/gitlab/tracker.ts
var DEFAULT_PAGE_SIZE2 = 100;
var DEFAULT_INCREMENTAL_PAGE_LIMIT = 5;
var BLOCKER_COUNT_BATCH = 100;
var HIERARCHY_BATCH = 100;
var DEFAULT_CONCURRENCY2 = 8;
function createGitlabTracker(deps) {
  const pageSize = normalizePositive2(deps.pageSize ?? DEFAULT_PAGE_SIZE2, DEFAULT_PAGE_SIZE2);
  const incrementalPageLimit = normalizePositive2(
    deps.incrementalPageLimit ?? DEFAULT_INCREMENTAL_PAGE_LIMIT,
    DEFAULT_INCREMENTAL_PAGE_LIMIT
  );
  const concurrency = normalizePositive2(
    deps.concurrency ?? DEFAULT_CONCURRENCY2,
    DEFAULT_CONCURRENCY2
  );
  const blockerCapability = deps.blockerCapability ?? /* @__PURE__ */ new Map();
  const detailDeps = {
    run: deps.run,
    runBinary: deps.runBinary,
    pageSize
  };
  const hints = /* @__PURE__ */ new Map();
  return {
    async fetchSnapshot(workspaceRoot) {
      const project = await readProjectAddress(deps.run, workspaceRoot);
      const viewer = readCurrentViewer2(deps, workspaceRoot);
      const revision = readGitlabRevision(deps, workspaceRoot, project.path);
      const issues = await readIssues3(deps, workspaceRoot, project.path, pageSize);
      const states = /* @__PURE__ */ new Map();
      for (const issue of issues) {
        if (issue.ticket.number !== null) states.set(issue.ticket.number, issue.ticket.state);
      }
      hints.set(workspaceRoot, blockerHint(project, issues));
      const workItems = await readWorkItemHierarchy(deps, workspaceRoot, project.path, issues);
      const tickets = issues.map(
        (issue) => withParent(withOpenBlockers(issue, states), parentOf2(issue, workItems.parents))
      );
      return {
        repository: project.path,
        fetchedAt: deps.now(),
        loaded: tickets.length,
        total: tickets.length,
        tickets,
        viewer: await viewer,
        hierarchy: workItems.hierarchy,
        revision: await revision
      };
    },
    async fetchChanges(workspaceRoot, since) {
      if (!Number.isFinite(since)) {
        throw new TrackerError("fetch-failed", "\u589E\u91CF\u7A97\u53E3\u7684\u8D77\u70B9\u4E0D\u662F\u6709\u6548\u65F6\u95F4\u6233\u3002");
      }
      const project = await readProjectAddress(deps.run, workspaceRoot);
      const revision = await readGitlabRevision(deps, workspaceRoot, project.path);
      const viewer = readCurrentViewer2(deps, workspaceRoot);
      const listing = { pageSize, pageLimit: incrementalPageLimit };
      const { issues, truncated } = await readChangedIssues(
        deps,
        workspaceRoot,
        project.path,
        listing,
        new Date(since).toISOString()
      );
      const workItems = await readWorkItemHierarchy(deps, workspaceRoot, project.path, issues);
      const login = await viewer;
      return {
        tickets: issues.map(
          (issue) => withParent(issue.ticket, parentOf2(issue, workItems.parents))
        ),
        truncated,
        // 身份查询失败时省略，宿主沿用基准数据里的身份。
        ...login === null ? {} : { viewer: login },
        hierarchy: workItems.hierarchy,
        // 变更列表的 total 不是权威总数；版本里的 count 才是。
        revision
      };
    },
    async resolveBlockers(workspaceRoot, targets) {
      const open = targets.filter(
        (target) => target.number !== null
      );
      if (open.length === 0) return emptyResolution();
      const hint = hints.get(workspaceRoot) ?? {
        project: await readProjectAddress(deps.run, workspaceRoot),
        listSupportsNative: false,
        probeTarget: null
      };
      const supported = await ensureNativeBlockingSupport(
        deps,
        blockerCapability,
        workspaceRoot,
        hint,
        open
      );
      if (!supported) return emptyResolution();
      const counts = await readBlockedByCounts(deps, workspaceRoot, hint.project.path, open);
      const native = /* @__PURE__ */ new Map();
      for (const target of open) {
        const count = counts.get(target.number);
        if (count !== void 0) native.set(target.ref, count);
      }
      const blockedBy = await readBlockedByRefs(
        deps,
        workspaceRoot,
        hint.project.path,
        open,
        native,
        concurrency
      );
      return { open: native, blockedBy };
    },
    fetchDetail: (workspaceRoot, reference) => readGitlabDetail(detailDeps, workspaceRoot, reference),
    updateTicket: (workspaceRoot, reference, patch) => applyGitlabChanges(detailDeps, workspaceRoot, reference, patch),
    fetchOptions: (workspaceRoot) => readGitlabOptions(detailDeps, workspaceRoot),
    canDeleteTickets: (workspaceRoot) => readGitlabDeletePermission(deps, workspaceRoot),
    deleteTicket: (workspaceRoot, reference) => deleteGitlabTicket(deps, workspaceRoot, reference)
  };
}
function emptyResolution() {
  return { open: /* @__PURE__ */ new Map(), blockedBy: /* @__PURE__ */ new Map() };
}
function blockerHint(project, issues) {
  const open = issues.filter(
    (issue) => issue.ticket.state === "open" && issue.ticket.number !== null
  );
  const described = open.find((issue) => hasDescriptionBlockers(issue.description));
  return {
    project,
    listSupportsNative: open.some((issue) => issue.hasBlockingIssuesCount),
    probeTarget: (described ?? open[0])?.ticket.number ?? null
  };
}
async function readWorkItemHierarchy(deps, workspaceRoot, project, issues) {
  const numbers = issues.flatMap(
    (issue) => issue.ticket.number === null ? [] : [issue.ticket.number]
  );
  if (numbers.length === 0) return { parents: /* @__PURE__ */ new Map(), hierarchy: "native" };
  const parents = /* @__PURE__ */ new Map();
  try {
    for (let start = 0; start < numbers.length; start += HIERARCHY_BATCH) {
      const batch = numbers.slice(start, start + HIERARCHY_BATCH);
      const iids = batch.map((number) => `"${String(number)}"`).join(", ");
      const query = `query ($project: ID!) { project(fullPath: $project) { workItems(iids: [${iids}], first: ${String(batch.length)}) { nodes { iid workItemType { name } widgets { ... on WorkItemWidgetHierarchy { parent { iid workItemType { name } } } } } } } }`;
      const output = (await deps.run(
        "glab",
        ["api", "graphql", "-f", `query=${query}`, "-f", `project=${project}`],
        { cwd: workspaceRoot }
      )).stdout;
      for (const [iid, parent] of parseWorkItemHierarchy(output)) parents.set(iid, parent);
    }
  } catch {
    return { parents: /* @__PURE__ */ new Map(), hierarchy: "none" };
  }
  return { parents, hierarchy: "native" };
}
async function readGitlabRevision(deps, workspaceRoot, project) {
  const query = "query ($project: ID!) { project(fullPath: $project) { updatedAt issues { count } } }";
  try {
    const output = (await deps.run(
      "glab",
      ["api", "graphql", "-f", `query=${query}`, "-f", `project=${project}`],
      { cwd: workspaceRoot }
    )).stdout;
    const payload = JSON.parse(output);
    if (!isRecord(payload)) return null;
    const data = payload.data;
    if (!isRecord(data)) return null;
    const found = data.project;
    if (!isRecord(found)) return null;
    const updatedAt = found.updatedAt;
    if (typeof updatedAt !== "string" || updatedAt.length === 0) return null;
    const issues = found.issues;
    if (!isRecord(issues)) return null;
    const count = issues.count;
    if (typeof count !== "number" || !Number.isInteger(count) || count < 0) return null;
    return { id: `${String(count)}:${updatedAt}`, total: count };
  } catch {
    return null;
  }
}
async function readCurrentViewer2(deps, workspaceRoot) {
  try {
    return parseCurrentUsername(await callGlabApi(deps.run, workspaceRoot, "user"));
  } catch {
    return null;
  }
}
function parentOf2(issue, parents) {
  if (issue.ticket.number === null) return void 0;
  return parents.get(issue.ticket.number);
}
function withParent(ticket, parent) {
  return parent === void 0 ? ticket : { ...ticket, parent };
}
async function readIssues3(deps, workspaceRoot, project, pageSize) {
  const issues = [];
  for (let page = 1; ; page += 1) {
    const parsed = await readIssuesPage(deps, workspaceRoot, project, pageSize, page);
    issues.push(...parsed);
    if (parsed.length < pageSize) return issues;
  }
}
async function readChangedIssues(deps, workspaceRoot, project, listing, updatedAfter) {
  const issues = [];
  for (let page = 1; page <= listing.pageLimit; page += 1) {
    const parsed = await readIssuesPage(
      deps,
      workspaceRoot,
      project,
      listing.pageSize,
      page,
      updatedAfter
    );
    issues.push(...parsed);
    if (parsed.length < listing.pageSize) return { issues, truncated: false };
  }
  const probe = await readIssuesPage(
    deps,
    workspaceRoot,
    project,
    listing.pageSize,
    listing.pageLimit + 1,
    updatedAfter
  );
  return { issues, truncated: probe.length > 0 };
}
async function readIssuesPage(deps, workspaceRoot, project, pageSize, page, updatedAfter) {
  const endpoint = issuesEndpoint2(project, pageSize, page, updatedAfter);
  let output;
  try {
    output = (await deps.run("glab", ["api", endpoint], { cwd: workspaceRoot })).stdout;
  } catch (error) {
    throw mapGlabError(error);
  }
  return parseIssuesPage2(output);
}
async function ensureNativeBlockingSupport(deps, blockerCapability, workspaceRoot, hint, open) {
  const host = hint.project.host;
  const cached = blockerCapability.get(host);
  if (cached !== void 0) return cached;
  if (hint.listSupportsNative) {
    const supported = Promise.resolve(true);
    blockerCapability.set(host, supported);
    return supported;
  }
  const target = hint.probeTarget ?? open[0]?.number ?? null;
  const pending2 = probeNativeBlockingSupport(deps, workspaceRoot, hint.project.path, target);
  blockerCapability.set(host, pending2);
  return pending2;
}
async function probeNativeBlockingSupport(deps, workspaceRoot, project, target) {
  if (target === null) return false;
  try {
    const endpoint = `${projectEndpoint(project)}/issues/${String(target)}/links`;
    const output = (await deps.run("glab", ["api", endpoint], { cwd: workspaceRoot })).stdout;
    return hasNativeBlockingLinks(output);
  } catch {
    return false;
  }
}
async function readBlockedByCounts(deps, workspaceRoot, project, open) {
  const counts = /* @__PURE__ */ new Map();
  for (let start = 0; start < open.length; start += BLOCKER_COUNT_BATCH) {
    const batch = open.slice(start, start + BLOCKER_COUNT_BATCH);
    const iids = batch.map((target) => `"${String(target.number)}"`).join(", ");
    const query = `query ($project: ID!) { project(fullPath: $project) { issues(iids: [${iids}], first: ${String(batch.length)}) { nodes { iid blockedByCount } } } }`;
    const output = (await deps.run(
      "glab",
      ["api", "graphql", "-f", `query=${query}`, "-f", `project=${project}`],
      { cwd: workspaceRoot }
    )).stdout;
    for (const [iid, count] of parseBlockedByCounts(output)) counts.set(iid, count);
  }
  return counts;
}
async function readBlockedByRefs(deps, workspaceRoot, project, open, counts, concurrency) {
  const blocked2 = open.filter((target) => (counts.get(target.ref) ?? 0) > 0);
  if (blocked2.length === 0) return /* @__PURE__ */ new Map();
  const refs = await mapWithConcurrency(blocked2, concurrency, async (target) => {
    const endpoint = `${projectEndpoint(project)}/issues/${String(target.number)}/links`;
    try {
      const output = (await deps.run("glab", ["api", endpoint], { cwd: workspaceRoot })).stdout;
      return [target.ref, remoteBlockerRefs(parseNativeBlockers(output).refs)];
    } catch {
      return [target.ref, []];
    }
  });
  return new Map(refs.filter(([, value]) => value.length > 0));
}
function withOpenBlockers(issue, states) {
  const resolved2 = resolveOpenBlockers({
    ticket: issue.ticket,
    nativeBlockers: void 0,
    text: issue.description,
    states
  });
  return {
    ...issue.ticket,
    openBlockers: resolved2.openBlockers,
    blockedBy: resolved2.blockedBy
  };
}
function issuesEndpoint2(project, pageSize, page, updatedAfter) {
  const query = ["state=all"];
  if (updatedAfter !== void 0) {
    query.push("order_by=updated_at", "sort=asc", `updated_after=${updatedAfter}`);
  } else {
    query.push("order_by=updated_at", "sort=desc");
  }
  query.push(`per_page=${String(pageSize)}`, `page=${String(page)}`);
  return `${projectEndpoint(project)}/issues?${query.join("&")}`;
}
function normalizePositive2(value, fallback) {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(1, Math.trunc(value));
}

// src/adapters/markdown/detail.ts
var LOCAL_REF = /^\.scratch\/([^/]+)\/issues\/([^/]+\.md)$/i;
function isLocalRef(ref) {
  const match = LOCAL_REF.exec(ref);
  if (match === null) return false;
  const feature = match[1] ?? "";
  return feature !== "." && feature !== "..";
}
async function readMarkdownDetail(deps, workspaceRoot, reference) {
  const relative = reference.ref;
  if (!isLocalRef(relative)) {
    throw new TrackerError(
      "ticket-not-found",
      "\u627E\u4E0D\u5230\u8FD9\u5F20\u672C\u5730\u5DE5\u5355\uFF1A\u5F15\u7528\u4E0D\u662F .scratch \u4E0B\u7684\u5DE5\u5355\u8DEF\u5F84\u3002"
    );
  }
  const path = joinPath(workspaceRoot, relative);
  const { content, timestamps } = await readTicketFile3(deps.files, path);
  const name = relative.slice(relative.lastIndexOf("/") + 1);
  const parsed = parseMarkdownDetail(content, titleFromFileName(name));
  return {
    ref: relative,
    number: null,
    title: parsed.title,
    state: markdownState(content),
    author: null,
    body: parsed.body,
    labels: markdownLabels(content),
    assignees: [],
    comments: parsed.comments.map((body) => ({
      author: null,
      body,
      createdAt: null
    })),
    url: null,
    createdAt: new Date(timestamps.createdAt).toISOString(),
    updatedAt: new Date(timestamps.updatedAt).toISOString()
  };
}
async function readTicketFile3(files, path) {
  try {
    const [content, timestamps] = await Promise.all([
      files.readTextFile(path),
      files.statFile(path)
    ]);
    return { content, timestamps };
  } catch (error) {
    if (isMissingFile(error)) {
      throw new TrackerError("ticket-not-found", "\u627E\u4E0D\u5230\u8FD9\u5F20\u672C\u5730\u5DE5\u5355\uFF0C\u5B83\u53EF\u80FD\u5DF2\u88AB\u5220\u9664\u3002", {
        cause: error
      });
    }
    throw new TrackerError("markdown-read-failed", "\u8BFB\u53D6\u672C\u5730\u5DE5\u5355\u6587\u4EF6\u5931\u8D25\uFF0C\u8BF7\u68C0\u67E5\u6587\u4EF6\u8BFB\u53D6\u6743\u9650\u3002", {
      cause: error
    });
  }
}

// src/adapters/markdown/tracker.ts
function createMarkdownTracker(deps) {
  return {
    async fetchSnapshot(workspaceRoot) {
      let tickets;
      try {
        tickets = await readLocalTicketFiles(deps.files, workspaceRoot) ?? [];
      } catch (error) {
        throw new TrackerError(
          "markdown-read-failed",
          "\u8BFB\u53D6 .scratch \u91CC\u7684\u5DE5\u5355\u5931\u8D25\uFF0C\u8BF7\u68C0\u67E5\u6587\u4EF6\u8BFB\u53D6\u6743\u9650\u3002",
          { cause: error }
        );
      }
      const parsed = parseMarkdownTickets(tickets);
      return {
        repository: workspaceName(workspaceRoot),
        fetchedAt: deps.now(),
        loaded: parsed.length,
        total: parsed.length,
        tickets: parsed,
        // 本地 Markdown 没有远端用户，人员筛选整行不出现。
        viewer: null,
        // 本地工单用 `Parent:` 行建立父子关系，属于正文约定。
        hierarchy: "convention",
        // 本地 Markdown 没有远端版本，刷新永远走全量（本地扫描，代价可控）。
        revision: null
      };
    },
    async fetchChanges(workspaceRoot, since) {
      let files;
      try {
        files = await readChangedTicketFiles(deps.files, workspaceRoot, since);
      } catch (error) {
        throw new TrackerError(
          "markdown-read-failed",
          "\u8BFB\u53D6 .scratch \u91CC\u7684\u5DE5\u5355\u5931\u8D25\uFF0C\u8BF7\u68C0\u67E5\u6587\u4EF6\u8BFB\u53D6\u6743\u9650\u3002",
          { cause: error }
        );
      }
      if (files === void 0) {
        return { tickets: [], truncated: false, hierarchy: "convention", revision: null };
      }
      const parsed = parseMarkdownTickets([...files.changed, ...files.context]);
      const moved = new Set(files.changed.map((file) => file.path));
      return {
        tickets: parsed.filter((ticket) => moved.has(ticket.ref)),
        // 本地目录扫描没有上限，一次就能看全。
        truncated: false,
        hierarchy: "convention",
        revision: null
      };
    },
    // 本地 Markdown 只提供只读详情：没有链接、分配人与任何写操作。
    fetchDetail: (workspaceRoot, reference) => readMarkdownDetail(deps, workspaceRoot, reference)
  };
}

// src/worker/backend-resolver.ts
function createBackendResolver(deps) {
  const files = deps.files ?? createNodeWorkspaceFiles();
  const blockerCapability = /* @__PURE__ */ new Map();
  if (deps.cache === false) {
    return (workspaceRoot) => resolveBackend(deps, files, blockerCapability, workspaceRoot);
  }
  const cache = /* @__PURE__ */ new Map();
  const scope = deps.scope;
  return async (workspaceRoot) => {
    const key = scope === void 0 ? workspaceRoot : await scope(workspaceRoot);
    const cached = cache.get(key);
    if (cached !== void 0) return cached;
    const pending2 = resolveBackend(deps, files, blockerCapability, workspaceRoot);
    cache.set(key, pending2);
    void pending2.catch(() => {
      cache.delete(key);
    });
    return pending2;
  };
}
async function resolveBackend(deps, files, blockerCapability, workspaceRoot) {
  const address = deps.verifiedAddress === void 0 ? await readAddress(deps.run, workspaceRoot) : deps.verifiedAddress ?? void 0;
  if (address !== void 0) {
    const glab = address.host === GITHUB_HOST ? void 0 : await readGlabAuth(deps.run, workspaceRoot);
    if (glab !== void 0 && !glab.installed && address.host === GITLAB_HOST) {
      throw new TrackerError(
        "glab-missing",
        "\u672A\u627E\u5230 glab \u547D\u4EE4\uFF0C\u8BF7\u5148\u5B89\u88C5 GitLab CLI\uFF08https://gitlab.com/gitlab-org/cli\uFF09\u3002"
      );
    }
    const glabHosts = glab?.hosts ?? [];
    const direct = chooseBackend(address, glabHosts);
    if (direct.kind !== "markdown") return resolved2(direct);
    const tea = await readTeaLogins(deps.run, workspaceRoot);
    const choice = chooseBackend(address, glabHosts, tea.hosts);
    if (choice.source === "unsupported-remote") {
      return resolved2(choice, giteaCandidate(address.host, tea));
    }
    return resolved2(choice);
  }
  return {
    kind: "markdown",
    tracker: createMarkdownTracker({ files, now: deps.now }),
    choice: { kind: "markdown", source: "no-remote" },
    address: void 0
  };
  function resolved2(choice, candidate2) {
    const base = {
      kind: choice.kind,
      choice,
      address,
      tracker: createTracker(choice.kind, deps, files, blockerCapability)
    };
    return candidate2 === void 0 ? base : { ...base, candidate: candidate2 };
  }
}
function giteaCandidate(host, tea) {
  return tea.installed ? {
    kind: "gitea",
    reason: "cli-unauthenticated",
    detail: `tea \u672A\u767B\u5F55 ${host}`
  } : {
    kind: "gitea",
    reason: "cli-missing",
    detail: `\u672A\u627E\u5230 tea\uFF0C\u8FDC\u7AEF ${host} \u9700\u8981 tea \u624D\u80FD\u8BC6\u522B\u4E3A Gitea`
  };
}
function createTracker(kind, deps, files, blockerCapability) {
  switch (kind) {
    case "github":
      return createGithubTracker({ run: deps.run, now: deps.now });
    case "gitlab":
      return createGitlabTracker({
        run: deps.run,
        runBinary: deps.runBinary,
        now: deps.now,
        blockerCapability
      });
    case "gitea":
      return createGiteaTracker({ run: deps.run, now: deps.now });
    case "markdown":
      return createMarkdownTracker({ files, now: deps.now });
  }
}
async function readAddress(run, workspaceRoot) {
  try {
    const output = (await run("git", ["remote", "-v"], { cwd: workspaceRoot })).stdout;
    return pickRemoteAddress(parseRemotes(output));
  } catch {
    return void 0;
  }
}
async function readGlabAuth(run, workspaceRoot) {
  try {
    const output = await run("glab", ["auth", "status"], { cwd: workspaceRoot });
    return {
      installed: true,
      hosts: parseLoggedInHosts(`${output.stdout}
${output.stderr}`)
    };
  } catch (error) {
    if (error instanceof CommandError) {
      if (error.kind === "not-found") return { installed: false, hosts: [] };
      return { installed: true, hosts: parseLoggedInHosts(error.stderr) };
    }
    return { installed: true, hosts: [] };
  }
}
async function readTeaLogins(run, workspaceRoot) {
  try {
    const output = await run("tea", ["logins", "list", "--output", "json"], {
      cwd: workspaceRoot
    });
    return { installed: true, hosts: parseTeaLoginHosts(output.stdout) };
  } catch (error) {
    if (isCommandNotFound(error)) return { installed: false, hosts: [] };
    return { installed: true, hosts: [] };
  }
}

// src/worker/env-check-service.ts
var import_node_path5 = require("node:path");

// src/core/env-check.ts
function hostedBackend(backend) {
  return backend.status === "pass" && backend.choice.kind !== "markdown" ? backend.choice.kind : void 0;
}
function shouldCheckLocalIssues(backend) {
  return hostedBackend(backend) === void 0;
}
function buildEnvCheckItems(facts) {
  const items = [];
  const remedyFacts = {
    setupSkill: facts.setupSkill,
    setupMissing: facts.skills.find((skill) => skill.name === facts.setupSkill)?.outcome?.status === "fail"
  };
  const place = (id, subject, outcome, prereq) => {
    const placed = placeItem(id, subject, outcome, prereq, remedyFacts);
    items.push(placed.item);
    return placed;
  };
  const home = place("home", null, facts.home, null);
  const candidate2 = facts.backend.status === "fail" ? facts.backend.backend ?? null : null;
  const backend = place("backend", candidate2, toProbeOutcome(facts.backend), null);
  place("alma", null, facts.alma, null);
  const hosted = hostedBackend(facts.backend);
  if (hosted !== void 0) {
    const cli = place("cli", hosted, facts.cli, backend);
    const auth = place("auth", hosted, facts.auth, cli);
    place("repository", hosted, facts.repository, auth);
  } else if (facts.backend.status !== "pass") {
    const cli = place("cli", candidate2, void 0, backend);
    const auth = place("auth", candidate2, void 0, cli);
    place("repository", candidate2, void 0, auth);
  }
  place("workspace", null, facts.workspace, null);
  if (shouldCheckLocalIssues(facts.backend)) {
    const localIssues = facts.localIssues === void 0 ? void 0 : localIssuesOutcome(facts.localIssues);
    place("local-issues", null, localIssues, null);
  }
  for (const skill of facts.skills) {
    place("skill", skill.name, skill.outcome, home);
  }
  return items;
}
var LISTED_PATHS = 5;
function localIssuesOutcome(fact) {
  switch (fact.status) {
    case "found":
      return {
        status: "pass",
        detail: `\u627E\u5230 ${String(fact.files.length)} \u5F20\u672C\u5730\u5DE5\u5355\uFF1A${pathList(fact.files)}`
      };
    case "no-scratch":
      return {
        status: "fail",
        detail: "\u5DE5\u4F5C\u533A\u91CC\u6CA1\u6709 .scratch \u76EE\u5F55",
        reason: "local-issues-missing"
      };
    case "no-files":
      return {
        status: "fail",
        detail: ".scratch \u4E0B\u6CA1\u6709\u5DE5\u5355\u6587\u4EF6\uFF0C\u5DE5\u5355\u5E94\u653E\u5728 .scratch/<feature>/issues/ \u4E0B",
        reason: "local-issues-empty"
      };
    case "unparsable":
      return {
        status: "fail",
        detail: `\u5DE5\u5355\u6587\u4EF6\u7F3A\u5C11\u53EF\u89E3\u6790\u7684 Status: \u884C\uFF1A${pathList(fact.files)}`,
        reason: "local-issues-invalid"
      };
    case "probe-failed":
      return { status: "fail", detail: "\u672C\u5730\u5DE5\u5355\u76EE\u5F55\u63A2\u6D4B\u5931\u8D25", reason: "probe-failed" };
  }
}
function pathList(files) {
  const shown = files.slice(0, LISTED_PATHS).join("\u3001");
  return files.length > LISTED_PATHS ? `${shown} \u7B49 ${String(files.length)} \u4E2A` : shown;
}
function placeItem(id, subject, outcome, prereq, remedyFacts) {
  const self = { id, subject };
  if (prereq !== null && prereq.item.status !== "pass") {
    const blockedBy = prereq.rootCause ?? refOf(prereq.item);
    return {
      item: {
        ...self,
        status: "skipped",
        detail: "\u672A\u6267\u884C\u68C0\u67E5",
        remedy: null,
        blockedBy
      },
      rootCause: blockedBy
    };
  }
  if (outcome === void 0) {
    return {
      item: {
        ...self,
        status: "fail",
        detail: "\u63A2\u6D4B\u6CA1\u6709\u8FD4\u56DE\u7ED3\u679C",
        remedy: { code: "check-logs", subject: null },
        blockedBy: null
      },
      rootCause: self
    };
  }
  if (outcome.status === "pass") {
    return {
      item: {
        ...self,
        status: "pass",
        detail: outcome.detail,
        remedy: null,
        blockedBy: null
      },
      rootCause: null
    };
  }
  return {
    item: {
      ...self,
      status: "fail",
      detail: outcome.detail,
      remedy: remedyFor(self, outcome, remedyFacts),
      blockedBy: null
    },
    rootCause: self
  };
}
function remedyFor(item, outcome, remedyFacts) {
  const subject = outcome.backend ?? item.subject;
  switch (outcome.reason) {
    case "cli-missing":
      return { code: "install-cli", subject };
    case "alma-cli-missing":
      return { code: "install-alma", subject: null };
    case "cli-unauthenticated":
      return { code: "login-cli", subject };
    case "skill-missing":
      return { code: "install-skill", subject: item.subject };
    case "workspace-uninitialized":
      return remedyFacts.setupMissing ? { code: "install-skill", subject: remedyFacts.setupSkill } : { code: "init-workspace", subject: null };
    case "repository-forbidden":
      return { code: "check-repository-access", subject: null };
    case "repository-not-found":
      return { code: "check-remote-address", subject: null };
    case "repository-network":
      return { code: "check-network", subject: null };
    case "local-issues-missing":
    case "local-issues-empty":
    case "local-issues-invalid":
      return { code: "place-local-issues", subject: null };
    case "timeout":
    case "probe-failed":
      return { code: "retry", subject: null };
    case "home-unresolved":
      return { code: "check-home", subject: null };
    case "backend-unavailable":
      return { code: "fix-backend", subject: null };
  }
}
function toProbeOutcome(outcome) {
  return outcome.status === "pass" ? { status: "pass", detail: outcome.detail } : {
    status: "fail",
    detail: outcome.detail,
    reason: outcome.reason,
    ...outcome.backend === void 0 ? {} : { backend: outcome.backend }
  };
}
function refOf(item) {
  return { id: item.id, subject: item.subject };
}

// src/protocol/env-check.ts
var PANEL_SKILLS = {
  setup: "setup-matt-pocock-skills",
  grillWithDocs: "grill-with-docs",
  toSpec: "to-spec",
  toTickets: "to-tickets",
  triage: "triage",
  diagnosingBugs: "diagnosing-bugs",
  wayfinder: "wayfinder",
  implement: "implement",
  codeReview: "code-review",
  pr: "pr",
  research: "research",
  codebaseDesign: "codebase-design",
  prototype: "prototype"
};
var REQUIRED_SKILLS = [
  PANEL_SKILLS.setup,
  PANEL_SKILLS.grillWithDocs,
  PANEL_SKILLS.toSpec,
  PANEL_SKILLS.toTickets,
  PANEL_SKILLS.triage,
  PANEL_SKILLS.diagnosingBugs,
  PANEL_SKILLS.implement,
  PANEL_SKILLS.codeReview
];
var SKILL_ACTION_SKILLS = {
  implement: PANEL_SKILLS.implement,
  diagnose: PANEL_SKILLS.diagnosingBugs,
  triage: PANEL_SKILLS.triage
};

// src/worker/subprocess-runner.ts
var import_node_child_process = require("node:child_process");
var import_promises4 = require("node:fs/promises");
var import_node_fs3 = require("node:fs");
var import_node_path4 = require("node:path");
var STDOUT_LIMIT_BYTES = 8 * 1024 * 1024;
var STDERR_LIMIT_BYTES = 256 * 1024;
var COMMAND_TIMEOUT_MS = 3e4;
var TERMINATION_GRACE_MS = 5e3;
var EXECUTABLE_FALLBACKS = {
  gh: ["/opt/homebrew/bin/gh", "/usr/local/bin/gh"],
  glab: ["/opt/homebrew/bin/glab", "/usr/local/bin/glab"],
  tea: ["/opt/homebrew/bin/tea", "/usr/local/bin/tea"]
};
var QUIET_CLI_ENV = {
  GLAB_SEND_TELEMETRY: "false",
  GLAB_CHECK_UPDATE: "false"
};
function createCommandRunner() {
  const run = createByteRunner();
  return async (command, args, options) => {
    const output = await run(command, args, options);
    return {
      stdout: output.stdout.toString("utf8"),
      stderr: output.stderr,
      ...output.executable === void 0 ? {} : { executable: output.executable }
    };
  };
}
function createBinaryCommandRunner() {
  const run = createByteRunner();
  return async (command, args, options) => {
    const output = await run(command, args, options);
    return {
      stdout: output.stdout,
      stderr: output.stderr,
      ...output.executable === void 0 ? {} : { executable: output.executable }
    };
  };
}
function createByteRunner() {
  return async (command, args, options) => {
    const executable = await resolveExecutable(command);
    const cwd = options?.cwd ?? process.cwd();
    const timeoutMs = options?.timeoutMs ?? COMMAND_TIMEOUT_MS;
    return await runCommand(executable, command, args, cwd, timeoutMs);
  };
}
async function resolveExecutable(command) {
  for (const candidate2 of candidatesOf(command)) {
    const resolved2 = await lookup(candidate2);
    if (resolved2 !== void 0) return resolved2;
  }
  throw new CommandError("not-found", `\u627E\u4E0D\u5230\u53EF\u6267\u884C\u6587\u4EF6\uFF1A${command}`, "", null);
}
function candidatesOf(command) {
  if (isCommandPath(command)) return [command];
  return [command, ...EXECUTABLE_FALLBACKS[command] ?? []];
}
async function lookup(candidate2) {
  const executable = process.platform === "win32" && (0, import_node_path4.extname)(candidate2) === "" ? `${candidate2}.exe` : candidate2;
  if (isCommandPath(executable)) {
    return await isExecutable(executable) ? executable : void 0;
  }
  for (const directory of pathDirectories()) {
    const full = (0, import_node_path4.join)(directory, executable);
    if (await isExecutable(full)) return full;
  }
  return void 0;
}
function isCommandPath(command) {
  return command.includes("/") || process.platform === "win32" && command.includes("\\");
}
function pathDirectories() {
  const raw = process.env["PATH"] ?? "";
  return raw.split(import_node_path4.delimiter).filter((entry) => entry.length > 0);
}
async function isExecutable(path) {
  try {
    if (!(await (0, import_promises4.stat)(path)).isFile()) return false;
    await (0, import_promises4.access)(path, import_node_fs3.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}
function runCommand(executable, command, args, cwd, timeoutMs) {
  return new Promise((resolve, reject) => {
    const child = (0, import_node_child_process.spawn)(executable, [...args], {
      cwd,
      env: { ...process.env, ...QUIET_CLI_ENV },
      stdio: ["ignore", "pipe", "pipe"]
    });
    const stdout = new OutputCollector(STDOUT_LIMIT_BYTES);
    const stderr = new OutputCollector(STDERR_LIMIT_BYTES);
    let timedOut = false;
    child.stdout?.on("data", (chunk) => {
      stdout.push(chunk);
    });
    child.stderr?.on("data", (chunk) => {
      stderr.push(chunk);
    });
    const timeout = setTimeout(() => {
      timedOut = true;
      terminate(child);
    }, timeoutMs);
    child.on("error", (error) => {
      clearTimeout(timeout);
      if (error.code === "ENOENT") {
        reject(new CommandError("not-found", `\u627E\u4E0D\u5230\u53EF\u6267\u884C\u6587\u4EF6\uFF1A${command}`, "", null));
        return;
      }
      reject(new CommandError("failed", `${command} \u542F\u52A8\u5931\u8D25`, error.message, null));
    });
    child.on("close", (code) => {
      clearTimeout(timeout);
      const collected = {
        stdout: stdout.bytes(),
        stderr: stderr.text(),
        exitCode: code
      };
      if (timedOut) {
        reject(
          new CommandError(
            "timeout",
            `${command} \u8D85\u65F6\uFF08${String(Math.round(timeoutMs / 1e3))} \u79D2\uFF09`,
            collected.stderr,
            collected.exitCode,
            collected.stdout.toString("utf8")
          )
        );
        return;
      }
      if (collected.exitCode !== 0) {
        const label = collected.exitCode === null ? "\u88AB\u4FE1\u53F7\u7EC8\u6B62" : `\u9000\u51FA\u7801 ${String(collected.exitCode)}`;
        reject(
          new CommandError(
            "failed",
            `${command} ${label}`,
            collected.stderr,
            collected.exitCode,
            collected.stdout.toString("utf8")
          )
        );
        return;
      }
      resolve({
        stdout: collected.stdout,
        stderr: collected.stderr,
        executable
      });
    });
  });
}
function terminate(child) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  child.kill("SIGTERM");
  const grace = setTimeout(() => {
    child.kill("SIGKILL");
  }, TERMINATION_GRACE_MS);
  grace.unref();
  child.on("close", () => {
    clearTimeout(grace);
  });
}
var OutputCollector = class {
  chunks = [];
  limit;
  size = 0;
  constructor(limit) {
    this.limit = limit;
  }
  push(chunk) {
    if (this.size >= this.limit) return;
    const room = this.limit - this.size;
    const slice = chunk.length > room ? chunk.subarray(0, room) : chunk;
    this.chunks.push(slice);
    this.size += slice.length;
  }
  text() {
    return this.bytes().toString("utf8");
  }
  bytes() {
    return Buffer.concat(this.chunks);
  }
};

// src/protocol/flow.ts
var FLOW_COMMANDS = {
  intakeBug: {
    name: "mattwf-bug",
    owner: "plugin",
    summaryKey: "flow.command.intakeBug.summary"
  },
  intakeFeature: {
    name: "mattwf-feature",
    owner: "plugin",
    summaryKey: "flow.command.intakeFeature.summary"
  },
  triage: { name: PANEL_SKILLS.triage, owner: "matt", summaryKey: "flow.command.triage.summary" },
  toSpec: { name: PANEL_SKILLS.toSpec, owner: "matt", summaryKey: "flow.command.toSpec.summary" },
  toTickets: {
    name: PANEL_SKILLS.toTickets,
    owner: "matt",
    summaryKey: "flow.command.toTickets.summary"
  },
  grillWithDocs: {
    name: PANEL_SKILLS.grillWithDocs,
    owner: "matt",
    summaryKey: "flow.command.grillWithDocs.summary"
  },
  wayfinder: {
    name: PANEL_SKILLS.wayfinder,
    owner: "matt",
    summaryKey: "flow.command.wayfinder.summary"
  },
  diagnosingBugs: {
    name: PANEL_SKILLS.diagnosingBugs,
    owner: "matt",
    summaryKey: "flow.command.diagnosingBugs.summary"
  },
  implement: {
    name: PANEL_SKILLS.implement,
    owner: "matt",
    summaryKey: "flow.command.implement.summary"
  },
  codeReview: {
    name: PANEL_SKILLS.codeReview,
    owner: "matt",
    summaryKey: "flow.command.codeReview.summary"
  },
  pr: {
    name: PANEL_SKILLS.pr,
    owner: "matt",
    summaryKey: "flow.command.pr.summary"
  }
};
var INTAKE_COMMANDS = {
  bug: {
    kind: "bug",
    command: "intakeBug",
    descriptionKey: "flow.command.intakeBug.description",
    slots: ["intake.bug.slot1", "intake.bug.slot2", "intake.bug.slot3"],
    labelRoles: ["bug", "needsTriage"]
  },
  feature: {
    kind: "feature",
    command: "intakeFeature",
    descriptionKey: "flow.command.intakeFeature.description",
    slots: ["intake.feature.slot1"],
    labelRoles: ["needsTriage"]
  }
};
var STOPPING_COMMAND_NODE = {
  command: null,
  state: null,
  noteKey: null,
  stops: true
};
var FLOW_DIAGRAMS = [
  {
    id: "intake-triage",
    titleKey: "flow.diagram.intake-triage.title",
    summaryKey: "flow.diagram.intake-triage.summary",
    rows: [
      {
        nodes: [
          { ...STOPPING_COMMAND_NODE, command: "intakeBug", noteKey: "flow.node.defect" },
          { ...STOPPING_COMMAND_NODE, command: "intakeFeature", noteKey: "flow.node.feature" }
        ]
      },
      {
        nodes: [
          {
            command: null,
            state: { label: TRACKER_LABELS.needsTriage },
            noteKey: null,
            stops: false
          }
        ]
      },
      { nodes: [{ ...STOPPING_COMMAND_NODE, command: "triage", noteKey: "flow.node.triage" }] },
      {
        nodes: [
          {
            command: null,
            state: { label: TRACKER_LABELS.readyForAgent },
            noteKey: null,
            stops: false
          },
          {
            command: null,
            state: { label: TRACKER_LABELS.readyForHuman },
            noteKey: null,
            stops: false
          },
          {
            command: null,
            state: { label: TRACKER_LABELS.needsInfo },
            noteKey: null,
            stops: false
          },
          {
            command: null,
            state: { label: TRACKER_LABELS.wontfix },
            noteKey: null,
            stops: false
          }
        ]
      }
    ]
  },
  {
    id: "feature-chain",
    titleKey: "flow.diagram.feature-chain.title",
    summaryKey: "flow.diagram.feature-chain.summary",
    rows: [
      {
        nodes: [
          {
            ...STOPPING_COMMAND_NODE,
            command: "intakeFeature",
            noteKey: "flow.node.feature-chain.intakeFeature"
          }
        ]
      },
      {
        nodes: [
          {
            command: null,
            state: { label: TRACKER_LABELS.needsTriage },
            noteKey: null,
            stops: false
          }
        ]
      },
      {
        nodes: [
          {
            ...STOPPING_COMMAND_NODE,
            command: "triage",
            noteKey: "flow.node.feature-chain.triage"
          },
          {
            ...STOPPING_COMMAND_NODE,
            command: "toSpec",
            noteKey: "flow.node.feature-chain.toSpec"
          },
          {
            ...STOPPING_COMMAND_NODE,
            command: "grillWithDocs",
            noteKey: "flow.node.feature-chain.grillWithDocs"
          },
          {
            ...STOPPING_COMMAND_NODE,
            command: "wayfinder",
            noteKey: "flow.node.feature-chain.wayfinder"
          }
        ]
      },
      {
        nodes: [
          {
            ...STOPPING_COMMAND_NODE,
            command: "toSpec",
            noteKey: "flow.node.feature-chain.toSpecAfter"
          }
        ]
      },
      { nodes: [{ ...STOPPING_COMMAND_NODE, command: "toTickets", noteKey: null }] },
      {
        nodes: [
          { ...STOPPING_COMMAND_NODE, command: "implement", noteKey: null, stops: false }
        ]
      }
    ]
  },
  {
    id: "bug-chain",
    titleKey: "flow.diagram.bug-chain.title",
    summaryKey: "flow.diagram.bug-chain.summary",
    rows: [
      {
        nodes: [
          {
            ...STOPPING_COMMAND_NODE,
            command: "intakeBug",
            noteKey: "flow.node.bug-chain.intakeBug"
          }
        ]
      },
      {
        nodes: [
          {
            command: null,
            state: { label: TRACKER_LABELS.needsTriage },
            noteKey: null,
            stops: false
          }
        ]
      },
      { nodes: [{ ...STOPPING_COMMAND_NODE, command: "triage", noteKey: null }] },
      {
        nodes: [
          {
            ...STOPPING_COMMAND_NODE,
            command: "diagnosingBugs",
            noteKey: "flow.node.bug-chain.diagnose"
          },
          {
            command: "implement",
            state: null,
            noteKey: "flow.node.bug-chain.implement",
            stops: false
          }
        ]
      },
      {
        nodes: [
          {
            command: "implement",
            state: null,
            noteKey: "flow.node.bug-chain.implementAfter",
            stops: false
          }
        ]
      }
    ]
  },
  {
    id: "choose-interview",
    titleKey: "flow.diagram.choose-interview.title",
    summaryKey: "flow.diagram.choose-interview.summary",
    rows: [
      {
        nodes: [
          {
            command: null,
            state: { key: "flow.node.choose-interview.state" },
            noteKey: null,
            stops: false
          }
        ]
      },
      {
        nodes: [
          {
            ...STOPPING_COMMAND_NODE,
            command: "grillWithDocs",
            noteKey: "flow.node.choose-interview.grill"
          },
          {
            ...STOPPING_COMMAND_NODE,
            command: "wayfinder",
            noteKey: "flow.node.choose-interview.wayfinder"
          }
        ]
      },
      { nodes: [{ ...STOPPING_COMMAND_NODE, command: "toSpec", noteKey: null }] }
    ]
  },
  {
    id: "after-implement",
    titleKey: "flow.diagram.after-implement.title",
    summaryKey: "flow.diagram.after-implement.summary",
    rows: [
      {
        nodes: [
          {
            command: null,
            state: { key: "flow.node.after-implement.done" },
            noteKey: null,
            stops: false
          }
        ]
      },
      {
        nodes: [
          {
            ...STOPPING_COMMAND_NODE,
            command: "codeReview",
            noteKey: "flow.node.after-implement.codeReview"
          }
        ]
      },
      {
        nodes: [
          {
            command: null,
            state: { key: "flow.node.after-implement.reviewed" },
            noteKey: null,
            stops: false
          }
        ]
      },
      {
        nodes: [
          {
            ...STOPPING_COMMAND_NODE,
            command: "pr",
            noteKey: "flow.node.after-implement.pr"
          }
        ]
      },
      {
        nodes: [
          {
            command: null,
            state: { key: "flow.node.after-implement.merged" },
            noteKey: null,
            stops: false
          }
        ]
      }
    ]
  }
];
var MANUAL_SKILLS = {
  research: { name: PANEL_SKILLS.research },
  codebaseDesign: { name: PANEL_SKILLS.codebaseDesign },
  prototype: { name: PANEL_SKILLS.prototype }
};

// src/worker/env-check-service.ts
var TRACKER_DOC = "docs/agents/issue-tracker.md";
var ENV_CHECK_CACHE_TTL_MS = 10 * 60 * 1e3;
var ENV_CHECK_BACKOFF_BASE_MS = 8e3;
var ENV_CHECK_BACKOFF_MAX_MS = 5 * 60 * 1e3;
var ALMA_CAPABILITY_IDS = {
  /** gh 是否安装。 */
  cliGh: "cli.gh",
  /** gh 是否登录了某个实例。 */
  cliGhAuth: "cli.gh.auth",
  /** glab 是否安装。 */
  cliGlab: "cli.glab",
  /** glab 是否登录了某个实例。 */
  cliGlabAuth: "cli.glab.auth",
  /** tea 是否安装。 */
  cliTea: "cli.tea",
  /** tea 是否登录了某个实例。 */
  cliTeaAuth: "cli.tea.auth",
  /** 仓库有没有远端。 */
  remote: "remote",
  /** 工作区有没有初始化。 */
  workspace: "workspace",
  /** 本地工单目录能不能读。 */
  localIssues: "local-issues"
};
function createEnvCheckService(deps) {
  const pending2 = /* @__PURE__ */ new Map();
  const cached = /* @__PURE__ */ new Map();
  const failures = /* @__PURE__ */ new Map();
  return {
    handle(method, params) {
      if (method !== RPC_METHODS.envCheck) {
        return Promise.resolve(failure2(ERROR_CODES.unknownMethod, `\u672A\u77E5\u65B9\u6CD5\uFF1A${method}`));
      }
      const workspaceRoot = readWorkspaceRoot(params);
      if (workspaceRoot === void 0) {
        return Promise.resolve(
          failure2(ERROR_CODES.invalidParams, "\u7F3A\u5C11\u975E\u7A7A\u7684 workspaceRoot \u53C2\u6570\u3002")
        );
      }
      const force = readForce(params);
      const running = pending2.get(workspaceRoot);
      if (running !== void 0) return running;
      const task = cachedOrRunCheck(deps, workspaceRoot, force, cached, failures);
      pending2.set(workspaceRoot, task);
      void task.then(
        () => {
          pending2.delete(workspaceRoot);
        },
        () => {
          pending2.delete(workspaceRoot);
        }
      );
      return task;
    }
  };
}
async function cachedOrRunCheck(deps, workspaceRoot, force, cached, failures) {
  const key = await envCacheKey(deps, workspaceRoot);
  const now = deps.now();
  if (!force) {
    const hit = cached.get(key);
    if (hit !== void 0 && now - hit.storedAt < ENV_CHECK_CACHE_TTL_MS) {
      return { ok: true, result: hit.report };
    }
    const blocked2 = failures.get(key);
    if (blocked2 !== void 0 && now < blocked2.nextAt) {
      return blockedFailure(blocked2, now);
    }
  }
  const result = await runCheck(deps, workspaceRoot);
  if (result.ok) {
    failures.delete(key);
    if (reportPassed(result.result)) {
      cached.set(key, { report: result.result, storedAt: now });
    } else {
      cached.delete(key);
    }
    return result;
  }
  cached.delete(key);
  const previous = failures.get(key);
  const count = (previous?.count ?? 0) + 1;
  const delay = Math.min(
    ENV_CHECK_BACKOFF_BASE_MS * 2 ** Math.min(count - 1, 16),
    ENV_CHECK_BACKOFF_MAX_MS
  );
  failures.set(key, { count, nextAt: now + delay, error: result.error });
  return result;
}
function blockedFailure(blocked2, now) {
  const seconds = Math.max(1, Math.ceil((blocked2.nextAt - now) / 1e3));
  return failure2(blocked2.error.code, `${blocked2.error.message}\uFF08${String(seconds)} \u79D2\u540E\u53EF\u91CD\u8BD5\uFF09`);
}
function reportPassed(report) {
  return report.items.every((item) => item.status === "pass");
}
async function envCacheKey(deps, workspaceRoot) {
  try {
    const output = (await deps.run("git", ["remote", "-v"], { cwd: workspaceRoot })).stdout;
    const address = pickRemoteAddress(parseRemotes(output));
    return address === void 0 ? `${workspaceRoot}\0no-remote` : `${workspaceRoot}\0${address.host}/${address.path}`;
  } catch {
    return `${workspaceRoot}\0unknown`;
  }
}
async function runCheck(deps, workspaceRoot) {
  const startedAt = deps.now();
  try {
    const collected = await collectFacts(deps, workspaceRoot);
    const items = buildEnvCheckItems(collected.facts);
    const report = {
      checkedAt: startedAt,
      backend: collected.facts.backend.status === "pass" ? collected.facts.backend.choice.kind : null,
      repository: collected.repository,
      items,
      capabilities: collected.capabilities
    };
    logSummary(deps, report, startedAt);
    return { ok: true, result: report };
  } catch {
    deps.log("warn", LOG_EVENTS.envCheck, {
      result: "error",
      durationMs: Math.max(0, deps.now() - startedAt)
    });
    return failure2(ERROR_CODES.internal, "\u73AF\u5883\u68C0\u67E5\u65F6\u53D1\u751F\u672A\u9884\u671F\u7684\u9519\u8BEF\u3002");
  }
}
async function collectFacts(deps, workspaceRoot) {
  const home = deps.files.homeDirectory();
  const homeOutcome = home === void 0 ? { status: "fail", detail: "\u65E0\u6CD5\u89E3\u6790\u7528\u6237\u4E3B\u76EE\u5F55", reason: "home-unresolved" } : { status: "pass", detail: home };
  const [backend, workspace, skills, tools, alma] = await Promise.all([
    probeBackend(deps, workspaceRoot),
    probeWorkspace(deps.files, workspaceRoot),
    home === void 0 ? Promise.resolve(unprobedSkills()) : probeSkills(deps, workspaceRoot),
    probeTools(deps),
    probeAlmaCli(deps)
  ]);
  const [commands, localIssues] = await Promise.all([
    probeCommands(deps, workspaceRoot, backend),
    shouldCheckLocalIssues(backend.outcome) ? probeLocalIssues(deps, workspaceRoot) : Promise.resolve(void 0)
  ]);
  const decided = backend.outcome.status === "pass" ? backend.outcome.choice.kind : null;
  const facts = {
    home: homeOutcome,
    backend: backend.outcome,
    workspace,
    localIssues,
    alma,
    cli: commands.cli,
    auth: commands.auth,
    repository: commands.repository,
    skills,
    setupSkill: PANEL_SKILLS.setup
  };
  return {
    facts,
    repository: decided === null || decided === "markdown" ? null : backend.remote?.path ?? null,
    capabilities: await buildCapabilities(
      deps,
      workspaceRoot,
      backend,
      tools,
      skills,
      localIssues,
      workspace
    )
  };
}
async function probeAlmaCli(deps) {
  try {
    const result = await deps.deadline(resolveAlmaCli(deps.run));
    if (!result.ok) {
      return { status: "fail", detail: "Alma \u547D\u4EE4\u884C\u63A2\u6D4B\u8D85\u65F6", reason: "timeout" };
    }
    if (result.value === void 0) {
      return { status: "fail", detail: "\u672A\u627E\u5230 Alma \u547D\u4EE4\u884C", reason: "alma-cli-missing" };
    }
    return { status: "pass", detail: result.value.executable ?? result.value.command };
  } catch {
    return { status: "fail", detail: "Alma \u547D\u4EE4\u884C\u63A2\u6D4B\u5931\u8D25", reason: "probe-failed" };
  }
}
async function probeLocalIssues(deps, workspaceRoot) {
  try {
    const result = await deps.deadline(deps.localIssues(workspaceRoot));
    return result.ok ? result.value : { status: "probe-failed" };
  } catch {
    return { status: "probe-failed" };
  }
}
async function probeBackend(deps, workspaceRoot) {
  try {
    const result = await deps.deadline(deps.resolve(workspaceRoot));
    if (!result.ok) {
      return {
        outcome: { status: "fail", detail: "\u540E\u7AEF\u5224\u5B9A\u8D85\u65F6", reason: "timeout" },
        remote: void 0
      };
    }
    const resolved2 = result.value;
    if (resolved2.choice.kind === "markdown" && resolved2.candidate !== void 0) {
      return {
        outcome: {
          status: "fail",
          detail: resolved2.candidate.detail,
          reason: resolved2.candidate.reason,
          backend: resolved2.candidate.kind
        },
        remote: resolved2.address
      };
    }
    return {
      outcome: {
        status: "pass",
        choice: resolved2.choice,
        detail: backendDetail(resolved2.choice, resolved2.address)
      },
      remote: resolved2.address
    };
  } catch (error) {
    if (error instanceof TrackerError) {
      const backend = ERROR_BACKENDS[error.code];
      if (backend !== void 0) {
        return {
          outcome: {
            status: "fail",
            detail: error.message,
            reason: error.code.endsWith("-unauthenticated") ? "cli-unauthenticated" : "cli-missing",
            backend
          },
          remote: void 0
        };
      }
    }
    return {
      outcome: { status: "fail", detail: "\u65E0\u6CD5\u5224\u5B9A\u5DE5\u5355\u540E\u7AEF", reason: "backend-unavailable" },
      remote: void 0
    };
  }
}
function backendDetail(choice, address) {
  const basis = `${choice.source}:${choice.kind}`;
  return address === void 0 ? basis : `${basis}\uFF08${address.host}\uFF09`;
}
async function probeWorkspace(files, workspaceRoot) {
  const exists2 = await files.isFile((0, import_node_path5.join)(workspaceRoot, TRACKER_DOC));
  return exists2 ? { status: "pass", detail: `${TRACKER_DOC} \u5B58\u5728` } : { status: "fail", detail: `\u672A\u627E\u5230 ${TRACKER_DOC}`, reason: "workspace-uninitialized" };
}
async function probeCommands(deps, workspaceRoot, backend) {
  const none = { cli: void 0, auth: void 0, repository: void 0 };
  const outcome = backend.outcome;
  if (outcome.status !== "pass") return none;
  if (outcome.choice.kind === "markdown") return none;
  const probe = probeFor(deps, outcome.choice.kind);
  const remote = backend.remote;
  const cli = await guarded(deps, probe.cli(workspaceRoot), "\u547D\u4EE4\u884C\u68C0\u67E5\u5931\u8D25");
  if (cli.status !== "pass") return { cli, auth: void 0, repository: void 0 };
  const auth = await guarded(deps, probe.auth(workspaceRoot, remote), "\u767B\u5F55\u68C0\u67E5\u5931\u8D25");
  if (auth.status !== "pass") return { cli, auth, repository: void 0 };
  const repository = await guarded(deps, probe.repository(workspaceRoot, remote), "\u4ED3\u5E93\u68C0\u67E5\u5931\u8D25");
  return { cli, auth, repository };
}
function probeFor(deps, kind) {
  switch (kind) {
    case "github":
      return deps.github;
    case "gitlab":
      return deps.gitlab;
    case "gitea":
      return deps.gitea;
  }
}
async function guarded(deps, task, failureDetail) {
  try {
    const result = await deps.deadline(task);
    return result.ok ? result.value : { status: "fail", detail: "\u63A2\u6D4B\u8D85\u65F6", reason: "timeout" };
  } catch {
    return { status: "fail", detail: failureDetail, reason: "probe-failed" };
  }
}
function unprobedSkills() {
  return REQUIRED_SKILLS.map((name) => ({ name, outcome: void 0 }));
}
async function probeSkills(deps, workspaceRoot) {
  const installed = await deps.skills.names(workspaceRoot);
  return await Promise.all(
    REQUIRED_SKILLS.map(async (name) => {
      const found = await deps.skills.locate(workspaceRoot, name);
      if (found !== void 0) {
        return { name, outcome: { status: "pass", detail: found } };
      }
      const detail = installed.length === 0 ? "\u6280\u80FD\u76EE\u5F55\u4E3A\u7A7A\u6216\u4E0D\u53EF\u8BFB" : "\u6280\u80FD\u76EE\u5F55\u91CC\u6CA1\u6709\u627E\u5230";
      return {
        name,
        outcome: { status: "fail", detail, reason: "skill-missing" }
      };
    })
  );
}
async function probeTools(deps) {
  const [gh, glab, tea] = await Promise.all([
    probeTool(deps, "gh"),
    probeTool(deps, "glab"),
    probeTool(deps, "tea")
  ]);
  return [gh, glab, tea];
}
async function probeTool(deps, name) {
  try {
    await (deps.resolveExecutable ?? resolveExecutable)(name);
  } catch {
    return { installed: false, loggedIn: false };
  }
  try {
    const hosts = await deps.deadline(readLoggedInHosts(deps.run, name));
    return { installed: true, loggedIn: hosts.ok && hosts.value.length > 0 };
  } catch {
    return { installed: true, loggedIn: false };
  }
}
async function readLoggedInHosts(run, name) {
  if (name === "tea") {
    const output2 = await run("tea", ["logins", "list", "--output", "json"]);
    return parseTeaLoginHosts(output2.stdout);
  }
  const output = await run(name, ["auth", "status"]);
  return parseLoggedInHosts(`${output.stdout}
${output.stderr}`);
}
async function buildCapabilities(deps, workspaceRoot, backend, tools, skills, localIssues, workspace) {
  const poolSkills = await Promise.all(
    [FLOW_COMMANDS.intakeBug.name, FLOW_COMMANDS.intakeFeature.name].map(
      async (name) => ({
        id: `skill.${name}`,
        category: "host-service",
        status: await deps.skills.locate(workspaceRoot, name) === void 0 ? "missing" : "present"
      })
    )
  );
  const mattSkills = skills.map(
    (skill) => ({
      id: `skill.${skill.name}`,
      category: "host-service",
      status: skill.outcome?.status === "pass" ? "present" : "missing"
    })
  );
  const cli = tools.map(
    (tool, index) => ({
      id: index === 0 ? ALMA_CAPABILITY_IDS.cliGh : index === 1 ? ALMA_CAPABILITY_IDS.cliGlab : ALMA_CAPABILITY_IDS.cliTea,
      category: "host-service",
      status: tool.installed ? "present" : "missing"
    })
  );
  const auth = tools.map(
    (tool, index) => ({
      id: index === 0 ? ALMA_CAPABILITY_IDS.cliGhAuth : index === 1 ? ALMA_CAPABILITY_IDS.cliGlabAuth : ALMA_CAPABILITY_IDS.cliTeaAuth,
      category: "host-service",
      status: tool.loggedIn ? "present" : "missing"
    })
  );
  return [
    ...cli,
    ...auth,
    {
      id: ALMA_CAPABILITY_IDS.remote,
      category: "host-service",
      status: backend.remote === void 0 ? "missing" : "present"
    },
    {
      id: ALMA_CAPABILITY_IDS.workspace,
      category: "host-service",
      status: workspace.status === "pass" ? "present" : "missing"
    },
    {
      id: ALMA_CAPABILITY_IDS.localIssues,
      category: "host-service",
      status: localIssues?.status === "found" ? "present" : "missing"
    },
    ...poolSkills,
    ...mattSkills
  ];
}
function logSummary(deps, report, startedAt) {
  let passed = 0;
  let failed = 0;
  let skipped = 0;
  for (const item of report.items) {
    if (item.status === "pass") passed += 1;
    else if (item.status === "fail") failed += 1;
    else skipped += 1;
  }
  deps.log("info", LOG_EVENTS.envCheck, {
    result: "ok",
    backend: report.backend,
    durationMs: Math.max(0, deps.now() - startedAt),
    passed,
    failed,
    skipped
  });
}
function readWorkspaceRoot(params) {
  if (typeof params !== "object" || params === null) return void 0;
  if (!("workspaceRoot" in params)) return void 0;
  const root = params.workspaceRoot;
  return typeof root === "string" && root.length > 0 ? root : void 0;
}
function readForce(params) {
  return typeof params === "object" && params !== null && "force" in params && params.force === true;
}
function failure2(code, message) {
  return { ok: false, error: { code, message } };
}

// src/worker/link-open-service.ts
var LINK_OPEN_TIMEOUT_MS = 15e3;
var MAX_URL_LENGTH = 8192;
function createLinkOpenService(deps) {
  return {
    handle(input) {
      return openLink(deps, input);
    }
  };
}
async function openLink(deps, input) {
  if (!isRecord(input)) {
    return failure3(ERROR_CODES.invalidParams, "\u7F3A\u5C11\u94FE\u63A5\u5730\u5740\u4E0E\u6253\u5F00\u65B9\u5F0F\u3002");
  }
  const destination = input["destination"];
  if (destination !== "alma" && destination !== "external") {
    return failure3(ERROR_CODES.invalidParams, "\u6253\u5F00\u65B9\u5F0F\u53EA\u80FD\u662F alma \u6216 external\u3002");
  }
  const url = normalizeUrl(input["url"], destination);
  if (url === void 0) {
    return failure3(
      ERROR_CODES.invalidParams,
      destination === "alma" ? "\u53EA\u80FD\u6253\u5F00 http(s) \u94FE\u63A5\u3002" : "\u53EA\u80FD\u6253\u5F00 http(s) \u6216 mailto \u94FE\u63A5\u3002"
    );
  }
  return destination === "alma" ? await openInAlma(deps, url) : await openExternal(deps, url);
}
function normalizeUrl(raw, destination) {
  if (typeof raw !== "string") return void 0;
  const trimmed = raw.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_URL_LENGTH) return void 0;
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return void 0;
  }
  if (parsed.protocol === "http:" || parsed.protocol === "https:") return parsed.href;
  if (destination === "external" && parsed.protocol === "mailto:") return parsed.href;
  return void 0;
}
async function openInAlma(deps, url) {
  const workspaceRoot = await deps.getWorkspaceRoot().catch(() => null);
  const cli = await resolveAlmaCli(deps.run, {
    ...deps.candidates === void 0 ? {} : { candidates: deps.candidates() },
    ...workspaceRoot === null ? {} : { cwd: workspaceRoot }
  });
  if (cli === void 0) {
    return failure3(
      ERROR_CODES.almaMissing,
      "\u672A\u627E\u5230 Alma \u547D\u4EE4\u884C\uFF0C\u8BF7\u5148\u5B89\u88C5 Alma \u6216\u5728\u73AF\u5883\u68C0\u67E5\u91CC\u8BBE\u7F6E ALMA_CLI_COMMAND\u3002"
    );
  }
  const args = ["iab", "goto", url];
  try {
    await deps.run(cli.command, args, { timeoutMs: LINK_OPEN_TIMEOUT_MS });
    return { ok: true, result: { opened: true, destination: "alma" } };
  } catch (error) {
    return failure3(ERROR_CODES.internal, `\u5728 Alma \u4E2D\u6253\u5F00\u94FE\u63A5\u5931\u8D25\uFF1A${cliFailureDetail(error)}`);
  }
}
async function openExternal(deps, url) {
  const platform = deps.platform ?? process.platform;
  const [command, args] = externalOpenCommand(url, platform);
  try {
    await deps.run(command, args, { timeoutMs: LINK_OPEN_TIMEOUT_MS });
    return { ok: true, result: { opened: true, destination: "external" } };
  } catch (error) {
    return failure3(ERROR_CODES.internal, `\u5728\u5916\u90E8\u6D4F\u89C8\u5668\u4E2D\u6253\u5F00\u94FE\u63A5\u5931\u8D25\uFF1A${cliFailureDetail(error)}`);
  }
}
function externalOpenCommand(url, platform) {
  if (platform === "darwin") return ["open", [url]];
  if (platform === "win32") return ["cmd.exe", ["/d", "/s", "/c", `start "" "${url}"`]];
  return ["xdg-open", [url]];
}
function cliFailureDetail(error) {
  if (error instanceof CommandError) {
    const envelope = parseErrorEnvelope(error.stdout);
    return envelope ?? commandFailureDetail(error);
  }
  return error instanceof Error ? error.message : String(error);
}
function parseErrorEnvelope(stdout) {
  try {
    const value = JSON.parse(stdout);
    if (!isRecord(value) || !isRecord(value["error"])) return void 0;
    const message = value["error"]["message"];
    if (typeof message !== "string" || message.length === 0) return void 0;
    const code = value["error"]["code"];
    const text = typeof code === "string" && code.length > 0 ? `${code}: ${message}` : message;
    return text.length > 200 ? `${text.slice(0, 200)}\u2026` : text;
  } catch {
    return void 0;
  }
}
function failure3(code, message) {
  return { ok: false, error: { code, message } };
}

// src/worker/log.ts
function createLog(orca) {
  return (level, event, fields) => {
    try {
      orca.log(`[mattwf] ${level} ${event} ${JSON.stringify(fields)}`);
    } catch {
      console.error("[mattwf] \u65E5\u5FD7\u5199\u5165\u5931\u8D25", event);
    }
  };
}

// src/worker/probe-deadline.ts
var ENV_PROBE_TIMEOUT_MS = 1e4;
function createProbeDeadline(timer, timeoutMs) {
  return async (task) => {
    let settled = false;
    let dispose = () => void 0;
    const timeout = new Promise((resolve) => {
      dispose = timer.timeout(() => {
        if (settled) return;
        settled = true;
        resolve({ ok: false });
      }, timeoutMs);
    });
    const finished = task.then(
      (value) => ({ ok: true, value }),
      (error) => {
        throw error instanceof Error ? error : new Error(String(error));
      }
    );
    try {
      return await Promise.race([finished, timeout]);
    } finally {
      settled = true;
      dispose();
    }
  };
}

// src/worker/repository-scope.ts
var import_promises5 = require("node:fs/promises");
var import_node_path6 = require("node:path");
function createRepositoryScopeResolver(deps) {
  const exists2 = deps.exists ?? directoryExists;
  const cache = /* @__PURE__ */ new Map();
  return (workspaceRoot) => {
    const cached = cache.get(workspaceRoot);
    if (cached !== void 0) return cached;
    const resolving = resolveScope(deps, exists2, workspaceRoot);
    const pending2 = resolving.then((root) => root ?? workspaceRoot);
    cache.set(workspaceRoot, pending2);
    void resolving.then((root) => {
      if (root === void 0 && cache.get(workspaceRoot) === pending2) {
        cache.delete(workspaceRoot);
      }
    });
    return pending2;
  };
}
async function resolveScope(deps, exists2, workspaceRoot) {
  try {
    const output = await deps.run("git", ["worktree", "list", "--porcelain"], {
      cwd: workspaceRoot
    });
    return await pickExistingRoot(parseWorktreeRoots(output.stdout).map(import_node_path6.normalize), exists2);
  } catch {
    return void 0;
  }
}
async function directoryExists(path) {
  try {
    await (0, import_promises5.stat)(path);
    return true;
  } catch (error) {
    return error.code !== "ENOENT";
  }
}

// src/protocol/bot.ts
var BOT_PREFIX = "bot-target:";

// src/protocol/link-open.ts
var LINK_OPEN_METHOD = "link.open";

// src/protocol/skill-command.ts
var SKILL_COMMAND_STYLES = ["claude", "omp", "codex"];
var DEFAULT_SKILL_COMMAND_STYLE = "claude";
var SKILL_COMMAND_SETTING_KEY = "skillCommand";
var SKILL_COMMAND_SETTING_VALUES = ["auto", ...SKILL_COMMAND_STYLES];
var SKILL_COMMAND_METHOD = "skill.command";

// src/worker/rpc-params.ts
function readWorkspaceRoot2(params) {
  if (typeof params !== "object" || params === null) return void 0;
  if (!("workspaceRoot" in params)) return void 0;
  const root = params.workspaceRoot;
  return typeof root === "string" && root.length > 0 ? root : void 0;
}
function readTicketParams(params) {
  const workspaceRoot = readWorkspaceRoot2(params);
  if (workspaceRoot === void 0 || typeof params !== "object" || params === null) return void 0;
  if (!("ref" in params)) return void 0;
  const ref = params.ref;
  if (typeof ref !== "string" || ref.length === 0) return void 0;
  if (!("number" in params)) return void 0;
  const number = params.number;
  if (number !== null && !(typeof number === "number" && Number.isInteger(number) && number > 0)) {
    return void 0;
  }
  return { workspaceRoot, ref, number };
}

// src/worker/skill-installer.ts
var import_promises7 = require("node:fs/promises");
var import_node_os6 = require("node:os");
var import_node_path8 = require("node:path");

// src/protocol/i18n.ts
var LOCALES = ["zh-CN", "en"];
var LANGUAGE_SETTINGS = ["auto", ...LOCALES];
var ZH_CN = {
  "bot.bound": "\u5173\u8054\u4ED3\u5E93",
  "bot.unbound": "\u672A\u7ED1\u5B9A\u5DE5\u7A0B\uFF0C\u4F7F\u7528\u672C\u5730\u5DE5\u5355",
  "bot.choose": "\u8BF7\u9009\u62E9\u5DE5\u7A0B\u4ED3\u5E93",
  "bot.identity": "Bot \u8EAB\u4EFD\u6216\u5DE5\u7A0B\u7ED1\u5B9A\u4E0D\u5339\u914D",
  "bot.profile": "\u65E0\u6CD5\u53EA\u8BFB\u6838\u9A8C Alma \u914D\u7F6E\uFF0C\u8BF7\u68C0\u67E5\u6743\u9650\u6216\u7EF4\u62A4\u72B6\u6001",
  "bot.format": "\u4E0D\u652F\u6301\u5F53\u524D Alma \u6570\u636E\u683C\u5F0F",
  "bot.host": "\u65E0\u6CD5\u6838\u9A8C\u672C\u673A\u4ED3\u5E93\u6216\u4E3B\u673A",
  "bot.setup": "\u672C\u673A\u4ED3\u5E93\u672A\u5C31\u7EEA\u6216\u5DE5\u7A0B\u67E5\u8BE2\u5931\u8D25",
  "bot.catalog": "\u5DE5\u4F5C\u533A\u6E05\u5355\u4E0D\u5B8C\u6574\u6216\u4ED3\u5E93\u4E0D\u5339\u914D",
  "bot.remote": "Git \u8FDC\u7AEF\u4E0E\u5DE5\u7A0B\u4E0D\u5339\u914D",
  "bot.disabled": "\u5DF2\u5173\u95ED Bot \u5DE5\u7A0B\u8BFB\u53D6",
  // ── 通用 ────────────────────────────────────────────────────────────────
  "common.viewGroup": "\u89C6\u56FE",
  "common.comma": "\uFF0C",
  "common.listSeparator": "\u3001",
  "common.period": "\u3002",
  "common.loadingTickets": "\u6B63\u5728\u8BFB\u53D6\u5DE5\u5355\u2026",
  "common.live": "\u5B9E\u65F6",
  "common.cache": "\u672C\u5730\u7F13\u5B58",
  "common.identifyingRepository": "\u6B63\u5728\u8BC6\u522B\u4ED3\u5E93\u2026",
  "common.unknownRepository": "\u672A\u8BC6\u522B\u5230\u4ED3\u5E93",
  "common.noSnapshot": "\u5C1A\u65E0\u5FEB\u7167",
  "common.refresh": "\u5237\u65B0",
  "common.refreshBusy": "\u5237\u65B0\u4E2D\u2026",
  "common.recheck": "\u91CD\u65B0\u68C0\u67E5",
  "common.recheckBusy": "\u68C0\u67E5\u4E2D\u2026",
  "common.retry": "\u91CD\u8BD5",
  "common.cancel": "\u53D6\u6D88",
  "common.dismiss": "\u6536\u8D77",
  "common.add": "\u6DFB\u52A0",
  "common.copied": "\u5DF2\u590D\u5236",
  // ── 视图页签与服务入口 ──────────────────────────────────────────────────
  "view.tickets": "\u5217\u8868",
  "view.overview": "\u6982\u89C8",
  "view.env": "\u73AF\u5883\u68C0\u67E5",
  "view.help": "\u6D41\u7A0B\u5E2E\u52A9",
  "language.label": "\u8BED\u8A00",
  "language.effective": "\u5F53\u524D\uFF1A{language}",
  "language.autoEffective": "\u8DDF\u968F\u5BBF\u4E3B\uFF08{language}\uFF09",
  "language.zhCN": "\u4E2D\u6587",
  "language.en": "English",
  // ── 相对时间 ────────────────────────────────────────────────────────────
  "time.justNow": "\u521A\u521A",
  "time.minutesAgo": "{n} \u5206\u949F\u524D",
  "time.hoursAgo": "{n} \u5C0F\u65F6\u524D",
  "time.daysAgo": "{n} \u5929\u524D",
  // ── 后端与状态 ──────────────────────────────────────────────────────────
  "backend.markdown": "\u672C\u5730",
  "backend.markdownFull": "\u672C\u5730 Markdown",
  "backend.unknown": "\u672A\u5224\u5B9A",
  "status.ready": "\u53EF\u63A5",
  "status.blocked": "\u963B\u585E",
  "status.open": "\u5F00\u653E",
  "status.closed": "\u5DF2\u5173\u95ED",
  "category.bug": "bug",
  "category.enhancement": "enhancement",
  "category.untriaged": "\u672A\u5B9A\u7EA7",
  // ── 工单列表 ────────────────────────────────────────────────────────────
  "tickets.loadedTotal": "\u5DF2\u52A0\u8F7D {loaded} / \u5171 {total}",
  "tickets.emptyRepo": "\u8FD9\u4E2A\u4ED3\u5E93\u8FD8\u6CA1\u6709\u5DE5\u5355\u3002",
  "tickets.emptyFiltered": "\u6CA1\u6709\u7B26\u5408\u7B5B\u9009\u6761\u4EF6\u7684\u5DE5\u5355\u3002",
  "tickets.emptySearch": "\u6CA1\u6709\u5339\u914D\u300C{keyword}\u300D\u7684\u5DE5\u5355\u3002",
  "tickets.search.label": "\u641C\u7D22\u5DE5\u5355",
  "tickets.search.placeholder": "\u641C\u7D22\u5DE5\u5355",
  "tickets.search.clear": "\u6E05\u9664\u641C\u7D22",
  "tickets.loadMoreRemaining": "\u8FD8\u6709 {count} \u5F20\u672A\u52A0\u8F7D",
  "tickets.loadMoreHint": "\u7EE7\u7EED\u52A0\u8F7D\u540E\u9762\u7684\u5DE5\u5355",
  "tickets.loadingMore": "\u52A0\u8F7D\u4E2D\u2026",
  "tickets.loadMore": "\u52A0\u8F7D\u66F4\u591A",
  "tickets.refreshTitle": "\u5237\u65B0\uFF08Shift+\u70B9\u51FB\uFF1A\u5FFD\u7565\u672C\u5730\u7F13\u5B58\u5168\u91CF\u91CD\u62C9\uFF09",
  "tickets.newFeature": "\u65B0\u5EFA\u9700\u6C42",
  "tickets.newFeatureHint": "\u628A\u9700\u6C42\u5165\u6C60\u63D0\u793A\u8BCD\u590D\u5236\u5230\u526A\u8D34\u677F",
  "tickets.newFeatureLabel": "\u65B0\u5EFA\u9700\u6C42\uFF1A\u590D\u5236\u63D0\u793A\u8BCD",
  "tickets.newBug": "bug",
  "tickets.newBugHint": "\u628A\u7F3A\u9677\u5165\u6C60\u63D0\u793A\u8BCD\u590D\u5236\u5230\u526A\u8D34\u677F",
  "tickets.newBugLabel": "bug\uFF1A\u590D\u5236\u63D0\u793A\u8BCD",
  "tickets.filterGroup": "\u72B6\u6001\u8FC7\u6EE4",
  "tickets.layoutGroup": "\u5E03\u5C40",
  "tickets.layout.flat": "\u5E73\u94FA",
  "tickets.layout.hierarchy": "\u7236\u5B50",
  "tickets.layout.flatHint": "\u5E73\u94FA\uFF1A\u6240\u6709\u7968\u6309\u5F53\u524D\u6392\u5E8F\u6392\u6210\u4E00\u6761\u7EBF",
  "tickets.layout.nativeHint": "\u7236\u5B50\uFF1A\u7236\u5B50\u5173\u7CFB\u6765\u81EA GitHub \u539F\u751F\u5B50\u5DE5\u5355",
  "tickets.layout.conventionHint": "\u7236\u5B50\uFF1A\u7236\u5B50\u5173\u7CFB\u6765\u81EA\u672C\u5730\u5DE5\u5355\u7684 Parent: \u884C",
  "tickets.layout.giteaHint": "\u7236\u5B50\uFF1A\u7236\u5B50\u5173\u7CFB\u6765\u81EA Gitea \u5DE5\u5355\u6B63\u6587\u9996\u884C\u7684 Part of \u7EA6\u5B9A",
  "tickets.layout.gitlabHint": "\u7236\u5B50\uFF1A\u7236\u5B50\u5173\u7CFB\u6765\u81EA GitLab \u5DE5\u4F5C\u9879\u5C42\u7EA7\uFF1Bepic \u5206\u7EC4\u4E0D\u5728\u5217\u8868\u91CC",
  "tickets.layout.unavailableGitlab": "\u8FD9\u6B21\u6CA1\u6709\u53D6\u5230 GitLab \u5DE5\u4F5C\u9879\u5C42\u7EA7\uFF0C\u7236\u5B50\u5E03\u5C40\u6682\u4E0D\u53EF\u7528\uFF1B\u4E0B\u6B21\u5237\u65B0\u4F1A\u91CD\u8BD5",
  "tickets.layout.unavailable": "\u5F53\u524D\u540E\u7AEF\u4E0D\u63D0\u4F9B\u7236\u5B50\u5173\u7CFB\uFF0C\u7236\u5B50\u5E03\u5C40\u4E0D\u53EF\u7528",
  "tickets.layout.fallback": "\u5F53\u524D\u5FEB\u7167\u6CA1\u6709\u7236\u5B50\u5173\u7CFB\uFF0C\u5DF2\u6309\u5E73\u94FA\u663E\u793A\uFF1B\u504F\u597D\u5DF2\u4FDD\u7559\uFF0C\u5237\u65B0\u6210\u529F\u6216\u6362\u56DE\u652F\u6301\u7684\u540E\u7AEF\u540E\u81EA\u52A8\u6062\u590D\u3002",
  "tickets.layout.coverage": "\u7236\u5B50\u5173\u7CFB\u53EA\u8986\u76D6\u5DF2\u52A0\u8F7D\u7684 {loaded} / \u5171 {total} \u5F20\u7968\uFF1B\u7EE7\u7EED\u52A0\u8F7D\u66F4\u591A\u4F1A\u8865\u9F50\u3002",
  "tickets.childCount": "{count} \u5F20\u5B50\u7968",
  "tickets.collapse": "\u6536\u8D77\u5B50\u7968",
  "tickets.expand": "\u5C55\u5F00\u5B50\u7968",
  "tickets.parentOutside": "\u7236\u7EA7 {parent}\uFF08\u4E0D\u5728\u5217\u8868\uFF09",
  "tickets.parentOutsideHint": "\u7236\u7EA7\u53EF\u80FD\u88AB\u7B5B\u9009\u6389\u3001\u8FD8\u6CA1\u52A0\u8F7D\u3001\u5728\u522B\u7684\u4ED3\u5E93\uFF0C\u6216\u662F GitLab epic\uFF1B\u7EE7\u7EED\u52A0\u8F7D\u6216\u8C03\u6574\u7B5B\u9009\u53EF\u80FD\u8865\u9F50\u3002",
  "tickets.sortGroup": "\u6392\u5E8F",
  "tickets.sortField": "\u6392\u5E8F\u5B57\u6BB5",
  "tickets.sortAscHint": "\u5347\u5E8F\uFF0C\u70B9\u51FB\u6539\u4E3A\u964D\u5E8F",
  "tickets.sortDescHint": "\u964D\u5E8F\uFF0C\u70B9\u51FB\u6539\u4E3A\u5347\u5E8F",
  "tickets.filter.all": "\u5168\u90E8",
  "tickets.filter.open": "Open",
  "tickets.filter.closed": "\u5DF2\u5173\u95ED",
  "tickets.filter.blocked": "\u963B\u585E",
  "tickets.filter.ready": "\u53EF\u63A5",
  "tickets.people.group": "\u6211\u7684\u5DE5\u5355\u7B5B\u9009",
  "tickets.people.assigned": "\u5206\u914D\u7ED9\u6211",
  "tickets.people.assignedHint": "\u53EA\u663E\u793A\u5206\u914D\u7ED9\u6211\u7684\u5DE5\u5355\uFF1B\u6570\u5B57\u6309\u5F53\u524D\u72B6\u6001\u7B5B\u9009\u7EDF\u8BA1",
  "tickets.people.created": "\u6211\u521B\u5EFA\u7684",
  "tickets.people.createdHint": "\u53EA\u663E\u793A\u6211\u521B\u5EFA\u7684\u5DE5\u5355\uFF1B\u6570\u5B57\u6309\u5F53\u524D\u72B6\u6001\u7B5B\u9009\u7EDF\u8BA1",
  "tickets.people.clear": "\u6E05\u9664",
  "tickets.people.viewer": "@{login}",
  "tickets.people.viewerHint": "\u4EBA\u5458\u7B5B\u9009\u6309\u5F53\u524D\u767B\u5F55\u7528\u6237 @{login} \u5339\u914D",
  "tickets.sort.status": "\u72B6\u6001",
  "tickets.sort.updated": "\u66F4\u65B0",
  "tickets.sort.created": "\u521B\u5EFA",
  "tickets.sort.number": "\u7F16\u53F7",
  "tickets.sort.title": "\u6807\u9898",
  "tickets.row.trigger": "\u884C\u5185\u663E\u793A",
  "tickets.row.author": "\u521B\u5EFA\u4EBA",
  "tickets.row.createdAt": "\u521B\u5EFA\u65F6\u95F4",
  "tickets.row.updatedAt": "\u66F4\u65B0\u65F6\u95F4",
  "tickets.row.assignees": "\u5206\u914D\u4EBA",
  "tickets.row.created": "\u521B\u5EFA {age}",
  "tickets.row.updated": "\u66F4\u65B0 {age}",
  "tickets.row.timeSeparator": " \xB7 ",
  "tickets.row.assigneesLabel": "\u5206\u914D\u4EBA\uFF1A{names}",
  "tickets.row.assigneesSeparator": ", ",
  "tickets.hover.labels": "\u6807\u7B7E",
  "tickets.hover.created": "\u521B\u5EFA",
  "tickets.hover.updated": "\u66F4\u65B0",
  "tickets.hover.commentsLabel": "\u8BC4\u8BBA",
  "tickets.hover.blockedLabel": "\u963B\u585E",
  "tickets.hover.blocked": "{count} \u4E2A\u672A\u5173\u95ED\u963B\u585E",
  "tickets.hover.blockedRefs": "{count} \u4E2A\u672A\u5173\u95ED\u963B\u585E\uFF1A{refs}",
  "tickets.hover.parentLabel": "\u7236\u7EA7",
  "tickets.hover.parentOutside": "{parent}\uFF08\u4E0D\u5728\u5217\u8868\uFF09",
  "tickets.hover.openHint": "\u70B9\u51FB\u6253\u5F00\u8BE6\u60C5",
  "tickets.refCopyLabel": "\u590D\u5236\u5DE5\u5355\u94FE\u63A5 {ref}",
  "tickets.refCopyHint": "\u590D\u5236\u5DE5\u5355\u94FE\u63A5\uFF1A{url}",
  "tickets.refCopiedNotice": "\u5DF2\u590D\u5236\u5DE5\u5355\u94FE\u63A5 {ref}\u3002",
  // ── 概览 ────────────────────────────────────────────────────────────────
  "overview.loadedTickets": "\u5DF2\u52A0\u8F7D {loaded} / \u5171 {total} \u5F20",
  "overview.noTicketsLoaded": "\u672A\u8BFB\u53D6\u5230\u5DE5\u5355",
  "overview.section.flow": "\u6D41\u91CF",
  "overview.opened30": "\u8FD1 30 \u5929\u65B0\u5F00",
  "overview.closed30": "\u8FD1 30 \u5929\u5173\u95ED",
  "overview.netFlow": "\u51C0\u6D41\u5165",
  "overview.count": "{n} \u5F20",
  "overview.underestimate": "\u53EF\u80FD\u4F4E\u4F30",
  "overview.overestimate": "\u53EF\u80FD\u9AD8\u4F30",
  "overview.section.age": "\u65F6\u6548",
  "overview.ageCaption": "\u5F00\u653E\u7968\u8DDD\u4E0A\u6B21\u66F4\u65B0",
  "overview.section.composition": "\u6784\u6210",
  "overview.statusDistribution": "\u72B6\u6001\u5206\u5E03",
  "overview.categoryDistribution": "\u5206\u7C7B\u5206\u5E03",
  "overview.section.attention": "\u5173\u6CE8\u6E05\u5355",
  "overview.attentionCount": "{n} \u5F20",
  "overview.attentionEmpty": "\u6CA1\u6709\u9700\u8981\u7279\u522B\u5173\u6CE8\u7684\u7968\u3002",
  "overview.metricUnavailable": "\u4E0D\u53EF\u7528",
  "overview.sampleNote": "\u6837\u672C {loaded}/{total}",
  "overview.pressure": "\u538B\u529B\u603B\u89C8",
  "overview.pressureTierHint": "\u6574\u4F53\u6863\u4F4D\u53D6\u4E09\u4E2A\u7EF4\u5EA6\u91CC\u6700\u91CD\u7684\u4E00\u6863",
  "overview.pressureNote": "\u6574\u4F53\u6863\u4F4D\u53D6\u4E09\u4E2A\u7EF4\u5EA6\u91CC\u6700\u91CD\u7684\u4E00\u6863",
  "overview.pressureCoverage": "\uFF1B\u6309\u5DF2\u52A0\u8F7D\u7684 {loaded} / \u5171 {total} \u5F20\u5224\u5B9A\u3002",
  "overview.provisional": "\u6682\u4F30",
  "overview.dimensionHint": "\u770B{basis}",
  "overview.tierMeterLabel": "{name}\uFF1A{tier}",
  "overview.metric.backlog": "\u5F00\u653E\u79EF\u538B",
  "overview.metric.ready": "\u53EF\u63A5\u5BB9\u91CF",
  "overview.metric.triage": "\u5F85 triage",
  "overview.metric.blockedRatio": "\u963B\u585E\u5360\u6BD4",
  "overview.metric.chain": "\u6700\u957F\u963B\u585E\u94FE",
  "overview.metric.stalled": "\u505C\u6EDE\u7968",
  "overview.metric.stale": "\u9648\u65E7\u7968",
  "overview.metric.oldest": "\u6700\u4E45\u672A\u52A8",
  "overview.unit.layers": "{n} \u5C42",
  "overview.unit.days": "{n} \u5929",
  // ── 压力档位与维度 ──────────────────────────────────────────────────────
  "pressure.tier.light": "\u8F7B\u677E",
  "pressure.tier.normal": "\u6B63\u5E38",
  "pressure.tier.tight": "\u5403\u7D27",
  "pressure.dimension.scale": "\u89C4\u6A21",
  "pressure.dimension.blocking": "\u963B\u585E",
  "pressure.dimension.freshness": "\u65F6\u6548",
  "pressure.basis.scale": "\u5F00\u653E\u79EF\u538B\u4E0E\u8FD1 30 \u5929\u51C0\u6D41\u5165",
  "pressure.basis.blocking": "\u963B\u585E\u7968\u5360\u5F00\u653E\u7968\u7684\u6BD4\u4F8B",
  "pressure.basis.freshness": "\u9648\u65E7\u7387\u4E0E\u505C\u6EDE\u7968",
  "pressure.gap.no-timestamps": "\u540E\u7AEF\u4E0D\u63D0\u4F9B\u5DE5\u5355\u65F6\u95F4\uFF0C\u65F6\u6548\u4E0E\u6D41\u91CF\u6307\u6807\u4E0D\u53EF\u7528\u3002",
  "pressure.gap.no-closed-time": "\u540E\u7AEF\u4E0D\u63D0\u4F9B\u5173\u95ED\u65F6\u95F4\uFF0C\u5173\u95ED\u901F\u5EA6\u4E0E\u51C0\u6D41\u5165\u4E0D\u53EF\u7528\u3002",
  "pressure.gap.no-dependency-edges": "\u540E\u7AEF\u4E0D\u63D0\u4F9B\u963B\u585E\u4F9D\u8D56\u8FB9\uFF0C\u6700\u957F\u963B\u585E\u94FE\u4E0D\u53EF\u7528\u3002",
  "pressure.facts.none": "\u6682\u65E0\u53EF\u5224\u5B9A\u7684\u6307\u6807\u3002",
  "pressure.signal.backlog": "\u5F00\u653E\u79EF\u538B {n} \u5F20",
  "pressure.signal.netFlow": "\u8FD1 30 \u5929\u51C0\u6D41\u5165 {sign}{n} \u5F20",
  "pressure.signal.blockedRatio": "\u963B\u585E\u5360\u6BD4 {percent}",
  "pressure.signal.staleRatio": "\u9648\u65E7\u7387 {percent}",
  "pressure.signal.stalled": "\u505C\u6EDE\u7968 {n} \u5F20",
  "pressure.gapNote.no-timestamps": "\u7F3A\u65F6\u95F4\u6570\u636E",
  "pressure.gapNote.no-closed-time": "\u7F3A\u5173\u95ED\u65F6\u95F4",
  "pressure.gapNote.no-dependency-edges": "\u7F3A\u4F9D\u8D56\u8FB9",
  "attention.untriagedBug": "\u7F3A\u9677\u8FD8\u6CA1\u5B9A\u6027",
  "attention.stale": "\u9648\u65E7 {n} \u5929\u672A\u66F4\u65B0",
  "attention.mostBlocking": "\u88AB {n} \u5F20\u672A\u5173\u95ED\u7968\u6321\u4F4F",
  "attention.oldestStalled": "\u505C\u6EDE {n} \u5929\u6CA1\u4EBA\u7BA1",
  // ── 构成与图表 ──────────────────────────────────────────────────────────
  "distribution.ready": "\u53EF\u63A5",
  "distribution.blocked": "\u963B\u585E",
  "distribution.open": "\u5176\u4ED6\u5F00\u653E",
  "distribution.closed": "\u5DF2\u5173\u95ED",
  "distribution.bug": "bug",
  "distribution.enhancement": "enhancement",
  "distribution.untriaged": "\u672A\u5B9A\u7EA7",
  "chart.opened": "\u65B0\u5F00",
  "chart.closed": "\u5173\u95ED",
  "chart.thisWeek": "\u672C\u5468",
  "chart.readoutOpened": "\u65B0\u5F00",
  "chart.readoutClosed": "\u5173\u95ED",
  "chart.flowSummary": "{range}\uFF1A\u65B0\u5F00 {opened} \u5F20{closed}",
  "chart.flowSummaryClosed": "\uFF0C\u5173\u95ED {n} \u5F20",
  "chart.ageTooltip": "{label}\uFF1A{count} \u5F20",
  "chart.segmentSummaryItem": "{label} {count}\uFF08{percent}\uFF09",
  "chart.segmentTitle": "{title}\uFF1A{summary}",
  "chart.segmentTooltip": "{label}\uFF1A{count} \u5F20\uFF08{percent}\uFF09",
  "age.week": "7 \u5929\u5185",
  "age.fortnight": "8\u201314 \u5929",
  "age.month": "15\u201330 \u5929",
  "age.older": "\u8D85\u8FC7 30 \u5929",
  // ── 环境检查 ────────────────────────────────────────────────────────────
  "env.summary": "\u73AF\u5883\u68C0\u67E5 {passed}/{total}",
  "env.checkedAt": "\u68C0\u67E5\u4E8E {time}",
  "env.loading": "\u6B63\u5728\u68C0\u67E5\u73AF\u5883\u2026",
  "env.noWorkspace": "\u5F53\u524D\u4F1A\u8BDD\u6CA1\u6709\u5DE5\u4F5C\u533A\u76EE\u5F55\uFF0C\u65E0\u6CD5\u68C0\u67E5\u73AF\u5883\u3002\u8BF7\u5728\u6253\u5F00\u7684\u5DE5\u4F5C\u533A\u91CC\u91CD\u65B0\u6253\u5F00\u9762\u677F\u3002",
  "env.title.home": "\u7528\u6237\u4E3B\u76EE\u5F55\u53EF\u89E3\u6790",
  "env.title.backend": "\u5DF2\u9009\u62E9\u5DE5\u5355\u540E\u7AEF",
  "env.title.backendWith": "\u5DF2\u9009\u62E9\u5DE5\u5355\u540E\u7AEF\uFF08{backend}\uFF09",
  "env.title.cli.github": "GitHub CLI (gh) \u5DF2\u5B89\u88C5",
  "env.title.cli.gitlab": "GitLab CLI (glab) \u5DF2\u5B89\u88C5",
  "env.title.cli.gitea": "Gitea CLI (tea) \u5DF2\u5B89\u88C5",
  "env.title.cliFallback": "\u547D\u4EE4\u884C\u5DE5\u5177\u5DF2\u5B89\u88C5",
  "env.title.auth.github": "gh \u5DF2\u767B\u5F55",
  "env.title.auth.gitlab": "glab \u5DF2\u767B\u5F55\u8FDC\u7AEF\u5B9E\u4F8B",
  "env.title.auth.gitea": "tea \u5DF2\u767B\u5F55\u8FDC\u7AEF\u5B9E\u4F8B",
  "env.title.authFallback": "\u547D\u4EE4\u884C\u5DE5\u5177\u5DF2\u767B\u5F55",
  "env.title.repository.github": "GitHub \u4ED3\u5E93\u53EF\u8FBE",
  "env.title.repository.gitlab": "GitLab \u4ED3\u5E93\u53EF\u8FBE",
  "env.title.repository.gitea": "Gitea \u4ED3\u5E93\u53EF\u8FBE",
  "env.title.repositoryFallback": "\u4ED3\u5E93\u53EF\u8FBE",
  "env.title.alma": "Alma \u547D\u4EE4\u884C\u53EF\u7528",
  "env.title.workspace": "\u5DE5\u4F5C\u533A\u5DF2\u521D\u59CB\u5316",
  "env.title.localIssues": "\u672C\u5730\u5DE5\u5355\u76EE\u5F55\u53EF\u7528",
  "env.title.skill": "\u6280\u80FD {skill} \u5DF2\u5B89\u88C5",
  "env.status.pass": "\u901A\u8FC7",
  "env.status.fail": "\u5931\u8D25",
  "env.status.skipped": "\u8DF3\u8FC7",
  "env.blockedBecause": "\u56E0\u4E3A\u300C{title}\u300D\u672A\u901A\u8FC7",
  "env.jumpTo": "\u8DF3\u5230\u300C{title}\u300D",
  "env.capabilities": "\u80FD\u529B\u8BCA\u65AD \xB7 present {present} / missing {missing}",
  "env.capability.impact": "\u5F71\u54CD\uFF1A{impact}",
  "env.capability.fix": "\u8865\u6CD5\uFF1A{fix}",
  "env.category.hostService": "\u5BBF\u4E3B\u670D\u52A1",
  "env.category.uiExtension": "\u754C\u9762\u6269\u5C55\u70B9",
  "env.state.present": "\u53EF\u7528",
  "env.state.missing": "\u7F3A\u5931",
  "env.cap.cli.gh": "GitHub CLI (gh) \u5DF2\u5B89\u88C5",
  "env.cap.cli.gh.impact": "\u8BFB\u4E0D\u5230 GitHub \u4ED3\u5E93\u7684\u5DE5\u5355\uFF0C\u5217\u8868\u4E0E\u8BE6\u60C5\u90FD\u4E0D\u53EF\u7528\u3002",
  "env.cap.cli.gh.fix": "\u5B89\u88C5 gh\uFF1Abrew install gh",
  "env.cap.cli.ghAuth": "gh \u5DF2\u767B\u5F55",
  "env.cap.cli.ghAuth.impact": "gh \u6CA1\u767B\u5F55\u65F6\u8BFB\u4E0D\u5230\u8FDC\u7AEF\u5DE5\u5355\u3002",
  "env.cap.cli.ghAuth.fix": "\u8FD0\u884C gh auth login",
  "env.cap.cli.glab": "GitLab CLI (glab) \u5DF2\u5B89\u88C5",
  "env.cap.cli.glab.impact": "\u8BFB\u4E0D\u5230 GitLab \u4ED3\u5E93\u7684\u5DE5\u5355\u3002",
  "env.cap.cli.glab.fix": "\u5B89\u88C5 glab\uFF1Abrew install glab",
  "env.cap.cli.glabAuth": "glab \u5DF2\u767B\u5F55\u8FDC\u7AEF\u5B9E\u4F8B",
  "env.cap.cli.glabAuth.impact": "glab \u6CA1\u767B\u5F55\u65F6\u8BFB\u4E0D\u5230\u8FDC\u7AEF\u5DE5\u5355\u3002",
  "env.cap.cli.glabAuth.fix": "\u8FD0\u884C glab auth login\uFF1B\u81EA\u5EFA\u5B9E\u4F8B\u8981\u5728\u767B\u5F55\u65F6\u586B\u5B9E\u4F8B\u5730\u5740",
  "env.cap.cli.tea": "Gitea CLI (tea) \u5DF2\u5B89\u88C5",
  "env.cap.cli.tea.impact": "\u8BFB\u4E0D\u5230 Gitea \u4ED3\u5E93\u7684\u5DE5\u5355\u3002",
  "env.cap.cli.tea.fix": "\u5B89\u88C5 tea\uFF1Abrew install tea",
  "env.cap.cli.teaAuth": "tea \u5DF2\u767B\u5F55\u8FDC\u7AEF\u5B9E\u4F8B",
  "env.cap.cli.teaAuth.impact": "tea \u6CA1\u767B\u5F55\u65F6\u8BFB\u4E0D\u5230\u8FDC\u7AEF\u5DE5\u5355\u3002",
  "env.cap.cli.teaAuth.fix": "\u8FD0\u884C tea login add",
  "env.cap.remote": "\u8FDC\u7AEF\u5730\u5740\u53EF\u89E3\u6790",
  "env.cap.remote.impact": "\u8BA4\u4E0D\u51FA\u4ED3\u5E93\u7528\u54EA\u4E2A\u540E\u7AEF\uFF0C\u5217\u8868\u8BFB\u4E0D\u5230\u5DE5\u5355\u3002",
  "env.cap.remote.fix": "\u6838\u5BF9 origin \u6307\u5411\u7684\u8FDC\u7AEF\u5730\u5740\uFF1Agit remote -v",
  "env.cap.workspace": "\u5DE5\u4F5C\u533A\u53EF\u521D\u59CB\u5316",
  "env.cap.workspace.impact": "\u5DE5\u4F5C\u533A\u6CA1\u6309\u63D2\u4EF6\u8981\u6C42\u521D\u59CB\u5316\uFF0C\u672C\u5730\u5DE5\u5355\u76EE\u5F55\u4E0E\u6280\u80FD\u90FD\u4E0D\u53EF\u7528\u3002",
  "env.cap.workspace.fix": "\u8BA9 agent \u8FD0\u884C setup-matt-pocock-skills \u521D\u59CB\u5316\u5F53\u524D\u5DE5\u4F5C\u533A",
  "env.cap.localIssues": "\u672C\u5730\u5DE5\u5355\u76EE\u5F55\u53EF\u8BFB",
  "env.cap.localIssues.impact": "\u672C\u5730 Markdown \u540E\u7AEF\u8BFB\u4E0D\u5230 .scratch \u91CC\u7684\u5DE5\u5355\u3002",
  "env.cap.localIssues.fix": "\u6309 docs/local-issues.md \u7684\u7EA6\u5B9A\u653E\u597D\u5DE5\u5355\u6587\u4EF6",
  "env.cap.panelBridge": "\u9762\u677F\u6865",
  "env.cap.panelBridge.impact": "\u9762\u677F\u53D1\u4E0D\u51FA\u8BF7\u6C42\uFF0C\u5DE5\u5355\u5217\u8868\u4E0E\u73AF\u5883\u68C0\u67E5\u90FD\u6253\u4E0D\u5F00\u3002",
  "env.cap.panelBridge.fix": "\u5347\u7EA7\u5BBF\u4E3B\u5230\u63D0\u4F9B\u63D2\u4EF6\u6865\u7684\u7248\u672C\u540E\u91CD\u542F\u9762\u677F",
  "env.cap.clipboard": "\u526A\u8D34\u677F",
  "env.cap.clipboard.impact": "\u9762\u677F\u5185\u4E00\u952E\u590D\u5236\u53EF\u80FD\u88AB\u5BBF\u4E3B\u7B56\u7565\u62D2\u7EDD\uFF0C\u4F1A\u81EA\u52A8\u5C1D\u8BD5\u517C\u5BB9\u5199\u5165\uFF0C\u4ECD\u5931\u8D25\u65F6\u53EA\u80FD\u7528\u624B\u52A8\u590D\u5236\u533A\u3002",
  "env.cap.clipboard.fix": "\u70B9\u63D0\u793A\u8BCD\u6309\u94AE\uFF1B\u5199\u5165\u5931\u8D25\u65F6\u9762\u677F\u4F1A\u81EA\u52A8\u5C55\u5F00\u624B\u52A8\u590D\u5236\u533A\uFF0C\u6309 \u2318C \u590D\u5236",
  "env.cap.worker": "worker \u53EF\u8FBE",
  "env.cap.worker.impact": "\u9762\u677F\u53D1\u4E0D\u51FA\u4E1A\u52A1\u8BF7\u6C42\uFF0C\u5DE5\u5355\u5217\u8868\u4E0E\u73AF\u5883\u68C0\u67E5\u90FD\u6253\u4E0D\u5F00\u3002",
  "env.cap.worker.fix": "\u786E\u8BA4\u63D2\u4EF6\u7684 worker \u5DF2\u542F\u52A8\uFF1A\u67E5\u770B\u5BBF\u4E3B\u65E5\u5FD7\u91CC\u7684\u63D2\u4EF6\u542F\u52A8\u62A5\u9519",
  "env.cap.skill": "\u6280\u80FD {skill} \u5DF2\u5B89\u88C5",
  "env.cap.skill.impact": "\u76F8\u5173\u7684\u624B\u52BF\u4E0E\u63D0\u793A\u8BCD\u5728\u4F1A\u8BDD\u91CC\u4E0D\u53EF\u7528\u3002",
  "env.cap.skill.fix": "\u628A {skill} \u88C5\u5230 Alma \u626B\u63CF\u7684\u6280\u80FD\u76EE\u5F55\uFF08~/.claude/skills\u3001~/.codex/skills\u3001~/.agents/skills \u6216\u4ED3\u5E93\u7684 .agents/skills\uFF09",
  // ── 环境检查：快照库 ────────────────────────────────────────────────────
  "env.cache.title": "\u672C\u5730\u5FEB\u7167\u5E93",
  "env.cache.loading": "\u6B63\u5728\u8BFB\u53D6\u672C\u5730\u5FEB\u7167\u5E93\u2026",
  "env.cache.entriesUnknown": "\u6761\u76EE\u6570\u672A\u77E5",
  "env.cache.entries": "\u6309\u4ED3\u5E93\u8BA1\uFF1A{n} \u4EFD\u7F13\u5B58",
  "env.cache.writtenUnknown": "\u5199\u5165\u65F6\u95F4\u672A\u77E5",
  "env.cache.neverWritten": "\u8FD8\u6CA1\u6709\u5199\u5165\u8BB0\u5F55",
  "env.cache.lastWritten": "\u6700\u8FD1\u5199\u5165\uFF1A{time}",
  "env.cache.clear": "\u6E05\u9664\u672C\u5730\u5FEB\u7167\u5E93",
  "env.cache.clearing": "\u6E05\u9664\u4E2D\u2026",
  "env.cache.cleared": "\u5DF2\u6E05\u9664 {n} \u6761\u672C\u5730\u5FEB\u7167\u3002",
  "env.cache.failed": "\u672C\u5730\u5FEB\u7167\u5E93\u64CD\u4F5C\u5931\u8D25\uFF1A{detail}",
  "env.cache.unknownError": "\u672A\u77E5\u9519\u8BEF",
  // ── 环境检查：解决方式 ──────────────────────────────────────────────────
  "env.remedy.installCli.named": "\u5B89\u88C5 {cli}\uFF1A\u547D\u4EE4\u5728\u672C\u673A\u7EC8\u7AEF\u8FD0\u884C\uFF0C\u88C5\u597D\u540E\u91CD\u65B0\u68C0\u67E5\u3002",
  "env.remedy.installCli.unnamed": "\u5B89\u88C5\u540E\u7AEF\u5BF9\u5E94\u7684\u547D\u4EE4\u884C\u5DE5\u5177\uFF08gh / glab / tea\uFF09\uFF0C\u88C5\u597D\u540E\u91CD\u65B0\u68C0\u67E5\u3002",
  "env.remedy.installCli.link": "{cli} \u5B89\u88C5\u8BF4\u660E",
  "env.remedy.installAlma.summary": "\u5B89\u88C5 Alma\uFF0C\u6216\u628A ALMA_CLI_COMMAND \u6307\u5230 Alma \u81EA\u5E26\u7684\u547D\u4EE4\u884C\uFF1B\u6539\u597D\u540E\u91CD\u65B0\u68C0\u67E5\u3002",
  "env.remedy.installAlma.link": "Alma \u4E0B\u8F7D\u4E0E\u6587\u6863",
  "env.remedy.loginCli.named": "\u767B\u5F55 {cli}\uFF1B\u81EA\u5EFA\u5B9E\u4F8B\u8981\u5728\u767B\u5F55\u65F6\u586B\u5B9E\u4F8B\u5730\u5740\uFF0C\u767B\u5F55\u540E\u91CD\u65B0\u68C0\u67E5\u3002",
  "env.remedy.loginCli.unnamed": "\u767B\u5F55\u540E\u7AEF\u5BF9\u5E94\u7684\u547D\u4EE4\u884C\u5DE5\u5177\uFF08gh / glab / tea\uFF09\uFF0C\u767B\u5F55\u540E\u91CD\u65B0\u68C0\u67E5\u3002",
  "env.remedy.installSkill.summary": "\u628A {skill} \u6280\u80FD\u88C5\u5230 Alma \u626B\u63CF\u7684\u6280\u80FD\u76EE\u5F55\uFF1B\u88C5\u597D\u540E\u91CD\u65B0\u68C0\u67E5\u3002",
  "env.remedy.installSkill.unknown": "\u7F3A\u5931\u6280\u80FD",
  "env.remedy.installSkill.link": "mattpocock/skills \u4ED3\u5E93",
  "env.remedy.initWorkspace.summary": "\u8BA9 agent \u8FD0\u884C {skill}\uFF0C\u628A\u5DE5\u4F5C\u533A\u6309\u9762\u677F\u8981\u6C42\u521D\u59CB\u5316\u3002",
  "env.remedy.initWorkspace.prompt": "\u521D\u59CB\u5316\u5F53\u524D\u5DE5\u4F5C\u533A\u3002\u73AF\u5883\u68C0\u67E5\u9879\u300C{title}\u300D\u672A\u901A\u8FC7\uFF1A{detail}\u3002",
  "env.remedy.initWorkspace.promptTail": "\u6309\u6280\u80FD\u5B8C\u6210\u521D\u59CB\u5316\u540E\u544A\u8BC9\u6211\uFF0C\u6211\u518D\u91CD\u65B0\u68C0\u67E5\u3002",
  "env.remedy.placeLocalIssues.summary": "\u628A\u5DE5\u5355\u653E\u8FDB\u5DE5\u4F5C\u533A\u7684 .scratch/<feature>/issues/\uFF0C\u6BCF\u4E2A\u6587\u4EF6\u5F00\u5934\u5199 Status: \u884C\uFF1B\u7EA6\u5B9A\u89C1 docs/local-issues.md\u3002",
  "env.remedy.placeLocalIssues.prompt": "\u73AF\u5883\u68C0\u67E5\u9879\u300C{title}\u300D\u672A\u901A\u8FC7\uFF1A{detail}\u3002\u6309 docs/local-issues.md \u7684\u7EA6\u5B9A\uFF0C\u5728\u5F53\u524D\u5DE5\u4F5C\u533A\u7684 .scratch/<feature>/issues/ \u4E0B\u8865\u4E0A\u672C\u5730\u5DE5\u5355\u6587\u4EF6\uFF08\u6587\u4EF6\u540D\u4EE5\u7F16\u53F7\u5F00\u5934\uFF0C\u5F00\u5934\u5199 # \u6807\u9898 \u4E0E Status: \u884C\uFF09\u3002\u653E\u597D\u540E\u544A\u8BC9\u6211\uFF0C\u6211\u518D\u91CD\u65B0\u68C0\u67E5\u3002",
  "env.remedy.checkRepositoryAccess.summary": "\u6838\u5BF9\u5F53\u524D\u8D26\u53F7\u5BF9 {repository} \u7684\u8BBF\u95EE\u6743\u9650\uFF1B\u547D\u4EE4\u53EA\u8BFB\uFF0C\u4E0D\u4F1A\u6539\u52A8\u4ED3\u5E93\u3002",
  "env.remedy.remoteRepository": "\u8FDC\u7AEF\u4ED3\u5E93",
  "env.remedy.checkRemoteAddress.summary": "\u6838\u5BF9 origin \u6307\u5411\u7684\u4ED3\u5E93\u5730\u5740\uFF1B\u8FDC\u7AEF\u5199\u9519\u65F6\u5148\u6539\u6B63\uFF0C\u518D\u91CD\u65B0\u68C0\u67E5\u3002",
  "env.remedy.checkNetwork.summary": "\u7F51\u7EDC\u4E0D\u53EF\u8FBE\uFF1A\u68C0\u67E5\u4EE3\u7406\u4E0E\u7F51\u7EDC\u8BBE\u7F6E\uFF0C\u786E\u8BA4\u80FD\u8BBF\u95EE\u4EE3\u7801\u6258\u7BA1\u670D\u52A1\u540E\u91CD\u65B0\u68C0\u67E5\u3002",
  "env.remedy.checkHome.summary": "\u5BBF\u4E3B\u8FDB\u7A0B\u6CA1\u6709\u53EF\u7528\u7684\u7528\u6237\u4E3B\u76EE\u5F55\u3002\u5728\u542F\u52A8 Alma \u7684\u7EC8\u7AEF\u6216\u670D\u52A1\u914D\u7F6E\u91CC\u8BBE\u7F6E HOME\uFF0C\u7136\u540E\u91CD\u542F Alma\uFF1B\u547D\u4EE4\u53EA\u6838\u5BF9\u5F53\u524D\u73AF\u5883\u3002",
  "env.remedy.hostLogs": "Alma \u7684\u63D2\u4EF6\u65E5\u5FD7\u76EE\u5F55",
  "env.remedy.checkLogs.summary": "\u63A2\u6D4B\u6CA1\u6709\u8FD4\u56DE\u7ED3\u679C\u3002\u5BBF\u4E3B\u65E5\u5FD7\u5728 {logs} \u4E0B\uFF0C\u6700\u65B0\u4E00\u4EFD\u5C31\u662F\u672C\u6B21\u542F\u52A8\u7684\u62A5\u544A\u3002",
  "env.remedy.fixBackend.summary": "\u4FEE\u597D\u540E\u7AEF\u9009\u62E9\uFF1A\u6838\u5BF9 origin \u8FDC\u7AEF\uFF0C\u6216\u8865\u4E0A glab / tea \u7684\u5B89\u88C5\u4E0E\u767B\u5F55\u3002",
  "env.remedy.fixBackend.prompt": "\u73AF\u5883\u68C0\u67E5\u9879\u300C{title}\u300D\u672A\u901A\u8FC7\uFF1A{detail}\u3002\u68C0\u67E5\u5F53\u524D\u4ED3\u5E93\u7684 origin \u8FDC\u7AEF\uFF1AGitHub \u4ED3\u5E93\u8981\u6307\u5411 github.com\uFF1BGitLab \u81EA\u5EFA\u5B9E\u4F8B\u9700\u8981\u5B89\u88C5\u5E76\u767B\u5F55 glab\uFF1BGitea \u5B9E\u4F8B\u9700\u8981\u5B89\u88C5\u5E76\u767B\u5F55 tea\u3002\u4FEE\u597D\u540E\u544A\u8BC9\u6211\uFF0C\u6211\u518D\u91CD\u65B0\u68C0\u67E5\u3002",
  "env.remedy.retry.summary": "\u91CD\u65B0\u68C0\u67E5\u4E00\u6B21\uFF0C\u786E\u8BA4\u662F\u5426\u4E3A\u5076\u53D1\u5931\u8D25\uFF1B\u4ECD\u7136\u5931\u8D25\u65F6\u770B {logs} \u4E0B\u6700\u65B0\u7684\u542F\u52A8\u62A5\u544A\u3002",
  "env.remedy.copyCommand": "\u590D\u5236\u547D\u4EE4",
  "env.remedy.commandNoun": "\u547D\u4EE4",
  "env.remedy.copied": "\u5DF2\u590D\u5236",
  "env.remedy.copyFailed": "\u590D\u5236\u5931\u8D25\uFF0C\u8BF7\u624B\u52A8\u9009\u62E9{noun}\u3002",
  "env.remedy.copyPrompt": "\u590D\u5236\u63D0\u793A\u8BCD",
  "env.remedy.copyPromptAria": "\u590D\u5236\u63D0\u793A\u8BCD",
  "env.remedy.manualPrompt": "\u624B\u52A8\u590D\u5236",
  "env.remedy.manualPromptAria": "\u624B\u52A8\u590D\u5236\u63D0\u793A\u8BCD",
  "env.remedy.installing": "\u5B89\u88C5\u4E2D\u2026",
  "env.remedy.install": "\u5B89\u88C5 {skill}",
  "env.remedy.installFailed": "\u5B89\u88C5\u5931\u8D25\uFF1A{detail}",
  "env.remedy.installSummary": "\u5DF2\u5B89\u88C5 {count} \u4E2A\u6280\u80FD\u3002",
  "env.remedy.installSummaryPartial": "\u5DF2\u5B89\u88C5 {installed} \u4E2A\u6280\u80FD\uFF0C{failed} \u4E2A\u5931\u8D25\uFF1A{reason}",
  "env.remedy.unknownReason": "\u672A\u77E5\u539F\u56E0",
  // ── 工单详情 ────────────────────────────────────────────────────────────
  "detail.loading": "\u6B63\u5728\u8BFB\u53D6\u5DE5\u5355\u8BE6\u60C5\u2026",
  "detail.back": "\u8FD4\u56DE\u5217\u8868",
  "detail.backHint": "\u8FD4\u56DE\u5217\u8868\uFF08Esc\uFF09",
  "detail.backTo": "\u8FD4\u56DE {ref}",
  "detail.backToTitle": "\u8FD4\u56DE {ref}\uFF08Esc\uFF09",
  "detail.blockers.title": "\u963B\u585E\u9879",
  "detail.blockers.expand": "\u5C55\u5F00\u67E5\u770B\u963B\u585E\u9879",
  "detail.blockers.collapse": "\u6536\u8D77\u963B\u585E\u9879",
  "detail.blockers.unloaded": "\u672A\u52A0\u8F7D",
  "detail.blockers.unloadedTitle": "\u8FD9\u5F20\u963B\u585E\u7968\u4E0D\u5728\u5F53\u524D\u5217\u8868\u5FEB\u7167\u91CC",
  "detail.blockers.hint": "{hint}\uFF1B{action}",
  "detail.blockers.openTitle": "\u6253\u5F00 {ref}\uFF1A{title}",
  "detail.blockers.toggle": "{label}\uFF1A{hint}",
  "detail.openInBrowser": "\u6253\u5F00 {url}\uFF08\u9ED8\u8BA4 Alma\uFF0CShift+Cmd/Ctrl \u5916\u90E8\u6D4F\u89C8\u5668\uFF09",
  "detail.createdAt": "\u521B\u5EFA\u4E8E {time}",
  "detail.updatedAt": "\u66F4\u65B0\u4E8E {time}",
  "detail.commentCount": "{n} \u6761\u8BC4\u8BBA",
  "detail.loadFailed": "\u8BFB\u53D6\u5DE5\u5355\u8BE6\u60C5\u5931\u8D25\u3002",
  "detail.refresh": "\u5237\u65B0\u5DE5\u5355",
  "detail.refreshing": "\u6B63\u5728\u5237\u65B0\u5DE5\u5355\u2026",
  "detail.refreshFailed": "\u5237\u65B0\u5931\u8D25\uFF1A{detail}",
  "detail.close": "\u5173\u95ED\u5DE5\u5355",
  "detail.reopen": "\u91CD\u65B0\u6253\u5F00",
  "detail.copyLink": "\u590D\u5236\u94FE\u63A5",
  "detail.copyLinkWithUrl": "\u590D\u5236\u94FE\u63A5 {url}",
  "detail.copiedLinkNotice": "\u5DF2\u590D\u5236\u94FE\u63A5\u5730\u5740\u3002",
  "detail.linkLabel": "\u5DE5\u5355\u94FE\u63A5",
  "detail.labels": "\u6807\u7B7E",
  "detail.addLabels": "\u6DFB\u52A0\u6807\u7B7E",
  "detail.removeLabel": "\u79FB\u9664\u6807\u7B7E {value}",
  "detail.noLabels": "\u65E0\u6807\u7B7E",
  "detail.searchLabels": "\u641C\u7D22\u6216\u8F93\u5165\u6807\u7B7E",
  "detail.assignees": "\u5206\u914D\u4EBA",
  "detail.addAssignees": "\u6DFB\u52A0\u5206\u914D\u4EBA",
  "detail.removeAssignee": "\u79FB\u9664\u5206\u914D\u4EBA {value}",
  "detail.unassigned": "\u672A\u5206\u914D",
  "detail.searchAssignees": "\u641C\u7D22\u6216\u8F93\u5165\u7528\u6237\u540D",
  "detail.assignSelf": "\u5206\u914D\u7ED9\u6211",
  "detail.unsupported": "\u5F53\u524D\u540E\u7AEF\uFF08{backend}\uFF09\u4E0D\u652F\u6301{actions}\u3002",
  "detail.unsupported.labels": "\u4FEE\u6539\u6807\u7B7E",
  "detail.unsupported.assignees": "\u4FEE\u6539\u5206\u914D\u4EBA",
  "detail.unsupported.state": "\u5173\u95ED\u6216\u91CD\u5F00",
  "detail.unsupported.link": "\u63D0\u4F9B\u94FE\u63A5\u5730\u5740",
  "detail.body": "\u6B63\u6587",
  "detail.noBody": "\u8FD9\u5F20\u5DE5\u5355\u6CA1\u6709\u6B63\u6587\u3002",
  "detail.comments": "\u8BC4\u8BBA\uFF08{n}\uFF09",
  "detail.noComments": "\u8FD8\u6CA1\u6709\u8BC4\u8BBA\u3002",
  "detail.commentBy": "{author}\u7684\u8BC4\u8BBA",
  "detail.unnamed": "\u672A\u7F72\u540D",
  "detail.verb.created": "\u521B\u5EFA\u4E8E",
  "detail.verb.commented": "\u8BC4\u8BBA\u4E8E",
  "detail.authorBadge": "\u4F5C\u8005",
  "detail.more": "\u66F4\u591A\u64CD\u4F5C",
  "detail.delete.menu": "\u5220\u9664\u5DE5\u5355\u2026",
  "detail.delete.title": "\u6C38\u4E45\u5220\u9664 {ref}\uFF1F",
  "detail.delete.body": "\u300C{title}\u300D\u548C\u5B83\u7684\u5168\u90E8\u8BC4\u8BBA\u4F1A\u4ECE {backend} \u4E0A\u5220\u9664\uFF0C\u65E0\u6CD5\u6062\u590D\u3002",
  "detail.delete.confirmPrefix": "\u8F93\u5165 ",
  "detail.delete.confirmSuffix": " \u786E\u8BA4\uFF1A",
  "detail.delete.deleting": "\u6B63\u5728\u5220\u9664\u2026",
  "detail.delete.confirm": "\u6C38\u4E45\u5220\u9664",
  "detail.combobox.aria": "\u8981\u6DFB\u52A0\u7684{name}",
  "detail.combobox.suggestions": "\u5019\u9009",
  "detail.combobox.loading": "\u6B63\u5728\u8BFB\u53D6\u5019\u9009\u2026",
  "detail.combobox.unavailable": "{reason}\u53EF\u4EE5\u76F4\u63A5\u8F93\u5165\u540E\u56DE\u8F66\u6DFB\u52A0\u3002",
  "detail.combobox.noMore": "\u6CA1\u6709\u66F4\u591A\u5019\u9009\u3002",
  "detail.combobox.noMatch": "\u6CA1\u6709\u5339\u914D\u7684\u5019\u9009\uFF0C\u56DE\u8F66\u6DFB\u52A0\u201C{query}\u201D\u3002",
  "detail.optionsFailed": "\u8BFB\u53D6\u5019\u9009\u5931\u8D25\uFF1A{detail}",
  // ── 头像与作者 ──────────────────────────────────────────────────────────
  "avatar.role.creator": "\u521B\u5EFA\u4EBA",
  "avatar.role.commenter": "\u8BC4\u8BBA\u4F5C\u8005",
  "avatar.role.assignee": "\u5206\u914D\u4EBA",
  "avatar.role.candidate": "\u53EF\u5206\u914D\u7528\u6237",
  "avatar.unnamed": "\u672A\u7F72\u540D",
  "avatar.label": "{role}\uFF1A{name}",
  "author.title": "{name}\uFF08@{login}\uFF09",
  // ── 技能动作与 worktree ─────────────────────────────────────────────────
  "skill.action.closed": "\u5DF2\u5173\u95ED",
  "skill.action.blocked": "\u963B\u585E {n}",
  "skill.action.wontfix": "wontfix",
  "skill.action.readyForHuman": "\u9700\u4EBA\u5DE5\u5B9E\u73B0",
  "skill.hint.closed": "\u5DE5\u5355\u5DF2\u5173\u95ED\uFF0C\u4E0D\u518D\u5F00\u5DE5",
  "skill.hint.blocked": "\u8FD8\u6709\u672A\u5173\u95ED\u7684\u963B\u585E\u5DE5\u5355\uFF0C\u4F9D\u8D56\u89E3\u5F00\u540E\u624D\u5F00\u5DE5",
  "skill.hint.wontfix": "\u5DF2\u6807\u8BB0 wontfix\uFF0C\u4E0D\u518D\u5904\u7406",
  "skill.hint.readyForHuman": "\u5DF2\u6807\u8BB0 ready-for-human\uFF0C\u7531\u4EBA\u5DE5\u5B9E\u73B0",
  "skill.hint.needsTriage": "\u5E26 needs-triage\uFF0C\u5148\u6309 triage \u72B6\u6001\u673A\u5B9A\u6027\u5E76\u8865\u6807\u7B7E",
  "skill.hint.needsInfo": "\u5E26 needs-info\uFF0C\u5148\u8FFD\u95EE\u7F3A\u5931\u4FE1\u606F",
  "skill.hint.bug": "\u5E26 ready-for-agent \u4E14\u5206\u7C7B\u4E3A bug\uFF0C\u5148\u5EFA\u7ACB\u590D\u73B0\u56DE\u8DEF\u518D\u5B9A\u4F4D\u6839\u56E0",
  "skill.hint.readyForAgent": "\u5E26 ready-for-agent\uFF0C\u6309\u89C4\u683C\u5B9E\u73B0",
  "skill.hint.untriaged": "\u6CA1\u6709 triage \u72B6\u6001\u6807\u7B7E\uFF0C\u5148\u6309\u72B6\u6001\u673A\u5206\u7C7B",
  "skill.badge.aria": "{label}\uFF1A{hint}",
  "skill.badge.copiedHint": "{hint}\uFF1B\u63D0\u793A\u8BCD\u5DF2\u590D\u5236",
  "worktree.reason.closed": "\u5DE5\u5355\u5DF2\u5173\u95ED",
  "worktree.reason.blocked": "\u8FD8\u6709\u672A\u5173\u95ED\u7684\u963B\u585E\u7968",
  "worktree.reason.blockedCount": "\u8FD8\u6709 {n} \u5F20\u672A\u5173\u95ED\u7684\u963B\u585E\u7968",
  "worktree.reason.localOnly": "\u672C\u5730\u5DE5\u5355\u6CA1\u6709\u8FDC\u7AEF\u94FE\u63A5\uFF0C\u65E0\u6CD5\u6302\u5230 worktree",
  "worktree.action": "\u5EFA worktree",
  "worktree.actionCompact": "worktree",
  "worktree.busy": "\u521B\u5EFA\u4E2D\u2026",
  "worktree.busyHint": "\u6B63\u5728\u67E5\u627E\u6216\u521B\u5EFA worktree\uFF0C\u8BF7\u7A0D\u5019",
  "worktree.hint": "\u521B\u5EFA\u6216\u5B9A\u4F4D\u5DE5\u5355\u7684 Git \u5DE5\u4F5C\u6811\uFF0C\u4E0D\u542F\u52A8\u4F1A\u8BDD",
  "worktree.aria": "{action}\uFF1A{hint}",
  "worktree.notice.created": "\u5DF2\u521B\u5EFA Git \u5DE5\u4F5C\u6811\uFF0C\u672A\u786E\u8BA4 Alma \u767B\u8BB0\u3002\u53EF\u4F7F\u7528\u4E0B\u65B9\u8DEF\u5F84\u3002",
  "worktree.notice.registered": "\u5DF2\u767B\u8BB0\u5230 Alma\u3002\u53EF\u5728\u8F93\u5165\u680F\u5DE6\u4E0B\u89D2\u7684\u9879\u76EE\u9009\u62E9\u5668\u4E2D\u5C55\u5F00\u7236\u5DE5\u7A0B\u67E5\u770B\u5DE5\u4F5C\u6811\u3002",
  "worktree.notice.existing": "\u5DF2\u627E\u5230\u8FD9\u5F20\u5DE5\u5355\u5173\u8054\u7684 Git \u5DE5\u4F5C\u6811\u3002",
  "worktree.herdr": "\u65B0\u5EFA Herdr \u4F1A\u8BDD\uFF08Codex\uFF09",
  "worktree.herdrHint": "\u5728\u6B64\u5DE5\u4F5C\u6811\u4E2D\u65B0\u5EFA\u7A7A\u767D Codex \u4F1A\u8BDD\uFF0C\u4E0D\u53D1\u9001\u4EFB\u52A1",
  "worktree.herdrBusy": "\u6B63\u5728\u65B0\u5EFA\u4F1A\u8BDD\u2026",
  "worktree.herdrStarted": "\u5DF2\u5728 Herdr \u4E2D\u65B0\u5EFA\u7A7A\u767D Codex \u4F1A\u8BDD\u3002",
  "worktree.branch": "\u5206\u652F",
  "worktree.path": "\u8DEF\u5F84",
  "worktree.reference": "\u5DE5\u5355",
  "worktree.copyPath": "\u590D\u5236\u8DEF\u5F84",
  "worktree.copiedPath": "\u5DF2\u590D\u5236\u8DEF\u5F84",
  "worktree.copyFailed": "\u590D\u5236\u5931\u8D25\uFF0C\u8BF7\u624B\u52A8\u9009\u4E2D\u8DEF\u5F84\u3002",
  "worktree.openEnvCheck": "\u67E5\u770B\u73AF\u5883\u68C0\u67E5",
  // ── 提示词复制 ──────────────────────────────────────────────────────────
  "copy.copied": "\u63D0\u793A\u8BCD\u5DF2\u590D\u5236\u5230\u526A\u8D34\u677F\uFF0C\u7C98\u8D34\u5230\u4F1A\u8BDD\u91CC\u5373\u53EF\u4F7F\u7528\u3002",
  "copy.manualHint": "\u4E0B\u9762\u7684\u6587\u672C\u6846\u5DF2\u5168\u9009\uFF0C\u6309 \u2318C \u590D\u5236\u3002",
  "copy.manualNotice": "{reason}\u4E0B\u9762\u7684\u6587\u672C\u6846\u5DF2\u5168\u9009\uFF0C\u6309 \u2318C \u590D\u5236\u3002",
  "copy.clipboardUnavailable": "\u590D\u5236\u5931\u8D25\uFF1A\u5F53\u524D\u73AF\u5883\u4E0D\u5141\u8BB8\u5199\u5165\u526A\u8D34\u677F\u3002",
  "copy.fieldAria": "\u63D0\u793A\u8BCD\uFF0C\u624B\u52A8\u590D\u5236",
  // ── 错误 ────────────────────────────────────────────────────────────────
  "error.gh-missing": "\u672A\u627E\u5230 gh \u547D\u4EE4\uFF0C\u8BF7\u5148\u5B89\u88C5 GitHub CLI\uFF08https://cli.github.com\uFF09\u3002",
  "error.gh-unauthenticated": "gh \u672A\u767B\u5F55\uFF0C\u8BF7\u8FD0\u884C gh auth login \u540E\u91CD\u8BD5\u3002",
  "error.glab-missing": "\u672A\u627E\u5230 glab \u547D\u4EE4\uFF0C\u8BF7\u5148\u5B89\u88C5 GitLab CLI\uFF08https://gitlab.com/gitlab-org/cli\uFF09\u3002",
  "error.glab-unauthenticated": "glab \u672A\u767B\u5F55\u6216\u4EE4\u724C\u5DF2\u5931\u6548\uFF0C\u8BF7\u8FD0\u884C glab auth login \u540E\u91CD\u8BD5\u3002",
  "error.tea-missing": "\u672A\u627E\u5230 tea \u547D\u4EE4\uFF0C\u8BF7\u5148\u5B89\u88C5 Gitea CLI\uFF08https://gitea.com/gitea/tea\uFF09\u3002",
  "error.tea-unauthenticated": "tea \u672A\u767B\u5F55\u8BE5\u5B9E\u4F8B\u6216\u4EE4\u724C\u5DF2\u5931\u6548\uFF0C\u8BF7\u8FD0\u884C tea login add \u540E\u91CD\u8BD5\u3002",
  "error.markdown-read-failed": "\u8BFB\u53D6 .scratch \u91CC\u7684\u5DE5\u5355\u5931\u8D25\uFF0C\u8BF7\u68C0\u67E5\u6587\u4EF6\u8BFB\u53D6\u6743\u9650\u3002",
  "error.ticket-not-found": "\u627E\u4E0D\u5230\u8FD9\u5F20\u5DE5\u5355\uFF0C\u5B83\u53EF\u80FD\u5DF2\u88AB\u5220\u9664\u3002",
  "error.alma-missing": "\u672A\u627E\u5230 Alma \u547D\u4EE4\u884C\uFF0C\u8BF7\u5148\u5728\u73AF\u5883\u68C0\u67E5\u91CC\u786E\u8BA4\u5B89\u88C5\u6216\u8BBE\u7F6E ALMA_CLI_COMMAND\u3002",
  "error.viewEnvCheck": "\u67E5\u770B\u73AF\u5883\u68C0\u67E5",
  "error.noWorkspaceTickets": "\u5F53\u524D\u4F1A\u8BDD\u6CA1\u6709\u5DE5\u4F5C\u533A\u76EE\u5F55\uFF0C\u65E0\u6CD5\u8BFB\u53D6\u5DE5\u5355\u3002",
  "error.staleData": "\u6570\u636E\u53EF\u80FD\u4E0D\u662F\u6700\u65B0\u7684",
  "error.bridgeUnavailable": "Alma \u63D2\u4EF6\u6865\u4E0D\u53EF\u7528",
  "error.badResponse": "worker \u8FD4\u56DE\u7684\u54CD\u5E94\u683C\u5F0F\u4E0D\u6B63\u786E\u3002",
  "error.requestFailedUnknown": "\u8BF7\u6C42 worker \u5931\u8D25\uFF1A\u672A\u77E5\u9519\u8BEF",
  "error.requestFailed": "\u8BF7\u6C42 worker \u5931\u8D25\uFF1A{message}{suffix}",
  "error.requestCodeSuffix": "\uFF08{code}\uFF09",
  // ── 工作区候选 ──────────────────────────────────────────────────────────
  "workspace.pickerTitle": "\u8BA4\u4E0D\u5230\u5F53\u524D\u5DE5\u4F5C\u533A\uFF0C\u70B9\u300C\u4F7F\u7528\u300D\u9009\u4E00\u4E2A\u4ED3\u5E93\u76EE\u5F55\uFF1A",
  "workspace.use": "\u4F7F\u7528",
  "workspace.useAria": "\u4F7F\u7528 {label}",
  // ── 流程帮助与流程定义 ──────────────────────────────────────────────────
  "help.back": "\u2190 \u8FD4\u56DE",
  "help.title": "\u6D41\u7A0B\u5E2E\u52A9",
  "help.intro": "\u5165\u6C60\u53EA\u5EFA\u7968\u3001\u4E0D\u5904\u7406\uFF1B\u5904\u7406\u4ECE\u7968\u51FA\u53D1\uFF0C\u6BCF\u4E00\u6B65\u90FD\u5728\u547D\u4EE4\u4E4B\u95F4\u505C\u4E0B\uFF0C\u7B49\u4F60\u53D1\u4E0B\u4E00\u6761\u547D\u4EE4\u3002",
  "help.tabsAria": "\u573A\u666F",
  "help.legend.plugin": "mattwf- \u63D2\u4EF6\u547D\u4EE4",
  "help.legend.matt": "matt \u6280\u80FD",
  "help.legend.stop": "agent \u505C\u4E0B\uFF0C\u7B49\u4F60\u53D1\u4E0B\u4E00\u6761\u547D\u4EE4",
  // ── 手动技能 ──────────────────────────────────────────────────────────
  "manualSkill.title": "\u624B\u52A8\u6280\u80FD\uFF08\u4E0D\u81EA\u52A8\u63A8\u8350\uFF09",
  "manualSkill.help.intro": "\u9762\u677F\u53EA\u5728\u80FD\u4ECE\u6807\u7B7E\u6216\u9636\u6BB5\u63A8\u5BFC\u65F6\u63A8\u8350\u6280\u80FD\u3002\u4E0B\u9762\u8FD9\u4E9B\u53D6\u51B3\u4E8E\u5F53\u524D\u95EE\u9898\uFF0C\u7531\u4F60\u51B3\u5B9A\u4F55\u65F6\u89E6\u53D1\uFF1B\u5728\u5DE5\u5355\u884C\u6216\u5DE5\u5355\u8BE6\u60C5\u5934\u90E8\u7684\u300C\u624B\u52A8\u6280\u80FD\u300D\u83DC\u5355\u91CC\u9009\u4E00\u9879\uFF0C\u628A\u624B\u52BF\u548C\u5DE5\u5355\u5F15\u7528\u590D\u5236\u5230\u526A\u8D34\u677F\uFF0C\u518D\u7C98\u5230\u4F60\u8981\u7528\u7684\u4F1A\u8BDD\u91CC\u3002",
  "manualSkill.research": "\u9700\u8981\u5916\u90E8\u4F9D\u636E\uFF08\u5B98\u65B9\u6587\u6863\u3001API \u884C\u4E3A\u3001\u540C\u7C7B\u5B9E\u73B0\uFF09\u624D\u80FD\u51B3\u5B9A\u505A\u6CD5\u65F6\uFF0C\u5148\u67E5\u8BC1\u5E76\u628A\u5E26\u51FA\u5904\u7684\u7ED3\u8BBA\u6574\u7406\u6210\u4ED3\u5E93\u91CC\u7684 Markdown\u3002",
  "manualSkill.codebaseDesign": "\u5B9E\u73B0\u524D\u8981\u5B9A\u6A21\u5757\u843D\u70B9\u3001\u63A5\u53E3\u5F62\u72B6\u6216 seam \u65F6\uFF0C\u5148\u7528\u6DF1\u6A21\u5757\u8BCD\u6C47\u628A\u8BBE\u8BA1\u8BB2\u6E05\u695A\uFF0C\u518D\u52A8\u624B\u3002",
  "manualSkill.prototype": "\u72B6\u6001\u6A21\u578B\u3001\u4E1A\u52A1\u903B\u8F91\u6216\u4EA4\u4E92\u5916\u89C2\u5728\u7EB8\u4E0A\u5B9A\u4E0D\u4E0B\u6765\u65F6\uFF0C\u5148\u5199\u4E00\u4E2A\u53EF\u4E22\u5F03\u7684\u539F\u578B\uFF0C\u7528\u4E00\u4E2A\u80FD\u8FD0\u884C\u6216\u80FD\u770B\u89C1\u7684\u7B54\u6848\u518D\u8BA8\u8BBA\u3002",
  "manualSkill.copy": "\u590D\u5236\u5230\u526A\u8D34\u677F\uFF1A{prompt}",
  "manualSkill.copiedTitle": "\u5DF2\u590D\u5236\uFF1A{prompt}",
  "manualSkill.label": "\u624B\u52A8\u6280\u80FD",
  "manualSkill.menuHint": "\u6309\u5F53\u524D\u95EE\u9898\u9009\u62E9",
  "manualSkill.triggerHint": "\u9762\u677F\u4E0D\u81EA\u52A8\u63A8\u8350\uFF1B\u6309\u5F53\u524D\u95EE\u9898\u9009\u62E9\u8981\u590D\u5236\u7684\u6280\u80FD\u624B\u52BF",
  "flow.command.intakeBug.summary": "\u628A\u7F3A\u9677\u62A5\u544A\u5199\u6210\u539F\u59CB\u5DE5\u5355",
  "flow.command.intakeFeature.summary": "\u628A\u9700\u6C42\u5199\u6210\u539F\u59CB\u5DE5\u5355",
  "flow.command.triage.summary": "\u5B9A\u6027\u539F\u59CB\u5DE5\u5355",
  "flow.command.toSpec.summary": "\u5199\u6210\u89C4\u683C",
  "flow.command.toTickets.summary": "\u62C6\u6210\u53EF\u63A5\u7684\u5DE5\u5355",
  "flow.command.grillWithDocs.summary": "\u8BBF\u8C08\u9700\u6C42",
  "flow.command.wayfinder.summary": "\u753B\u51B3\u7B56\u5730\u56FE",
  "flow.command.diagnosingBugs.summary": "\u8BCA\u65AD\u96BE\u67E5\u7684\u7F3A\u9677",
  "flow.command.implement.summary": "\u6309\u89C4\u683C\u5B9E\u73B0",
  "flow.command.codeReview.summary": "\u4E24\u8F74\u8BC4\u5BA1\u6539\u52A8",
  "flow.command.pr.summary": "\u5199 PR \u6B63\u6587",
  "flow.command.intakeBug.description": "\u628A\u7F3A\u9677\u62A5\u544A\u5199\u6210\u539F\u59CB\u5DE5\u5355\uFF1B\u53EA\u5165\u6C60\uFF0C\u4E0D\u5904\u7406\u3002",
  "flow.command.intakeFeature.description": "\u628A\u9700\u6C42\u5199\u6210\u539F\u59CB\u5DE5\u5355\uFF1B\u53EA\u5165\u6C60\uFF0C\u4E0D\u5904\u7406\u3002",
  "intake.bug.slot1": "\u73B0\u8C61\uFF1A",
  "intake.bug.slot2": "\u590D\u73B0\u6B65\u9AA4\uFF1A",
  "intake.bug.slot3": "\u9884\u671F\u884C\u4E3A\uFF1A",
  "intake.feature.slot1": "\u9700\u6C42\uFF08\u4E00\u53E5\u8BDD\uFF09\uFF1A",
  "flow.diagram.intake-triage.title": "\u5165\u6C60\u4E0E triage",
  "flow.diagram.intake-triage.summary": "\u539F\u59CB\u62A5\u544A\u5148\u53D8\u6210\u6C60\u91CC\u7684\u7968\uFF0C\u518D\u7531 triage \u5B9A\u6027\u3002",
  "flow.diagram.feature-chain.title": "\u9700\u6C42\u94FE",
  "flow.diagram.feature-chain.summary": "\u9700\u6C42\u5148\u5165\u6C60\uFF0C\u518D\u6309\u60C5\u51B5\u8D70\u5B9A\u6027\u3001\u8BBF\u8C08\u6216\u753B\u56FE\uFF1B\u4E4B\u540E\u5199\u89C4\u683C\u3001\u62C6\u7968\u3001\u5B9E\u73B0\u3002",
  "flow.diagram.bug-chain.title": "\u7F3A\u9677\u94FE",
  "flow.diagram.bug-chain.summary": "\u7F3A\u9677\u4E00\u5F8B\u5148 triage\uFF1B\u96BE\u67E5\u7684\u518D\u8BCA\u65AD\uFF0C\u6839\u56E0\u6E05\u695A\u7684\u76F4\u63A5\u5B9E\u73B0\u3002",
  "flow.diagram.choose-interview.title": "\u8BBF\u8C08\u8FD8\u662F\u753B\u56FE",
  "flow.diagram.choose-interview.summary": "\u9700\u6C42\u9700\u8981\u8BA8\u8BBA\u65F6\uFF0C\u6309\u4E00\u4E2A\u4F1A\u8BDD\u88C5\u4E0D\u88C5\u5F97\u4E0B\u6765\u9009\u3002",
  "flow.node.defect": "\u7F3A\u9677",
  "flow.node.feature": "\u9700\u6C42",
  "flow.node.triage": "\u5B9A\u6027",
  "flow.node.feature-chain.intakeFeature": "\u4E00\u53E5\u8BDD\u9700\u6C42",
  "flow.node.feature-chain.triage": "\u9ED8\u8BA4",
  "flow.node.feature-chain.toSpec": "\u8BA8\u8BBA\u5DF2\u6E05\u695A",
  "flow.node.feature-chain.grillWithDocs": "\u9700\u6C42\u8FD8\u6A21\u7CCA",
  "flow.node.feature-chain.wayfinder": "\u4E00\u4E2A\u4F1A\u8BDD\u88C5\u4E0D\u4E0B",
  "flow.node.feature-chain.toSpecAfter": "\u8D70\u5B8C\u4E4B\u540E",
  "flow.node.bug-chain.intakeBug": "\u4E09\u884C\u69FD\u4F4D",
  "flow.node.bug-chain.diagnose": "\u786E\u5B9E\u96BE\u67E5",
  "flow.node.bug-chain.implement": "\u6839\u56E0\u5DF2\u7ECF\u6E05\u695A",
  "flow.node.bug-chain.implementAfter": "\u8BCA\u65AD\u4E4B\u540E",
  "flow.node.choose-interview.state": "\u9700\u6C42\u9700\u8981\u8BA8\u8BBA",
  "flow.node.choose-interview.grill": "\u4E00\u4E2A\u4F1A\u8BDD\u88C5\u5F97\u4E0B",
  "flow.node.choose-interview.wayfinder": "\u4E00\u4E2A\u4F1A\u8BDD\u88C5\u4E0D\u4E0B",
  "flow.diagram.after-implement.title": "\u5B9E\u73B0\u4E4B\u540E",
  "flow.diagram.after-implement.summary": "\u5B9E\u73B0\u5B8C\u6210\u540E\u5148\u8BC4\u5BA1\uFF1B\u8BC4\u5BA1\u610F\u89C1\u4FEE\u5B8C\u518D\u5199 PR \u6B63\u6587\uFF0C\u5408\u5E76\u540E\u5173\u7968\u3002",
  "flow.node.after-implement.done": "\u5B9E\u73B0\u5B8C\u6210",
  "flow.node.after-implement.codeReview": "\u4E24\u8F74\u8BC4\u5BA1",
  "flow.node.after-implement.reviewed": "\u8BC4\u5BA1\u610F\u89C1\u5DF2\u4FEE\u5B8C",
  "flow.node.after-implement.pr": "\u5199 PR \u6B63\u6587",
  "flow.node.after-implement.merged": "\u5DF2\u5408\u5E76\u3001\u7968\u5DF2\u5173\u95ED"
};
var EN = {
  "bot.bound": "Linked repository",
  "bot.unbound": "No project linked. Using local tickets.",
  "bot.choose": "Select a project repository",
  "bot.identity": "Bot or project identity mismatch",
  "bot.profile": "Cannot read Alma profile. Check permissions or maintenance status.",
  "bot.format": "Unsupported Alma profile format",
  "bot.host": "Cannot verify local host",
  "bot.setup": "Local repository unavailable or setup lookup failed",
  "bot.catalog": "Incomplete workspace list or repository mismatch",
  "bot.remote": "Git remote differs from project",
  "bot.disabled": "Bot project lookup disabled",
  "common.viewGroup": "View",
  "common.comma": ", ",
  "common.listSeparator": ", ",
  "common.period": ".",
  "common.loadingTickets": "Loading tickets\u2026",
  "common.live": "Live",
  "common.cache": "Local cache",
  "common.identifyingRepository": "Identifying repository\u2026",
  "common.unknownRepository": "No repository identified",
  "common.noSnapshot": "No snapshot yet",
  "common.refresh": "Refresh",
  "common.refreshBusy": "Refreshing\u2026",
  "common.recheck": "Check again",
  "common.recheckBusy": "Checking\u2026",
  "common.retry": "Retry",
  "common.cancel": "Cancel",
  "common.dismiss": "Dismiss",
  "common.add": "Add",
  "common.copied": "Copied",
  "view.tickets": "Tickets",
  "view.overview": "Overview",
  "view.env": "Environment",
  "view.help": "Workflow help",
  "language.label": "Language",
  "language.effective": "Current: {language}",
  "language.autoEffective": "Follow host ({language})",
  "language.zhCN": "\u4E2D\u6587",
  "language.en": "English",
  "time.justNow": "just now",
  "time.minutesAgo": "{n} minutes ago",
  "time.hoursAgo": "{n} hours ago",
  "time.daysAgo": "{n} days ago",
  "backend.markdown": "Local",
  "backend.markdownFull": "Local Markdown",
  "backend.unknown": "Not determined",
  "status.ready": "Ready",
  "status.blocked": "Blocked",
  "status.open": "Open",
  "status.closed": "Closed",
  "category.bug": "bug",
  "category.enhancement": "enhancement",
  "category.untriaged": "Untriaged",
  "tickets.loadedTotal": "Loaded {loaded} of {total}",
  "tickets.emptyRepo": "No tickets in this repository yet.",
  "tickets.emptyFiltered": "No tickets match the current filter.",
  "tickets.emptySearch": "No tickets match \u201C{keyword}\u201D.",
  "tickets.search.label": "Search tickets",
  "tickets.search.placeholder": "Search tickets",
  "tickets.search.clear": "Clear search",
  "tickets.loadMoreRemaining": "{count} more not loaded",
  "tickets.loadMoreHint": "Load more tickets",
  "tickets.loadingMore": "Loading\u2026",
  "tickets.loadMore": "Load more",
  "tickets.refreshTitle": "Refresh (Shift+click: refetch all, ignoring the local store)",
  "tickets.newFeature": "New feature",
  "tickets.newFeatureHint": "Copy the feature intake prompt to the clipboard",
  "tickets.newFeatureLabel": "New feature: copy prompt",
  "tickets.newBug": "bug",
  "tickets.newBugHint": "Copy the bug intake prompt to the clipboard",
  "tickets.newBugLabel": "bug: copy prompt",
  "tickets.filterGroup": "Status filter",
  "tickets.layoutGroup": "Layout",
  "tickets.layout.flat": "Flat",
  "tickets.layout.hierarchy": "Hierarchy",
  "tickets.layout.flatHint": "Flat: every ticket follows the current sort in one list",
  "tickets.layout.nativeHint": "Hierarchy: relationships come from GitHub sub-issues",
  "tickets.layout.conventionHint": "Hierarchy: relationships come from the Parent: line in local tickets",
  "tickets.layout.giteaHint": "Hierarchy: relationships come from the first-line Part of convention in Gitea issue bodies",
  "tickets.layout.gitlabHint": "Hierarchy: relationships come from GitLab work item hierarchy; epic groups are not in the list",
  "tickets.layout.unavailableGitlab": "This refresh could not read the GitLab work item hierarchy, so hierarchy layout is unavailable; the next refresh retries",
  "tickets.layout.unavailable": "This backend does not provide parent-child relationships, so hierarchy layout is unavailable",
  "tickets.layout.fallback": "This snapshot has no parent-child relationships, so the list is flat. Your preference is kept and returns when a refresh succeeds or you switch back to a capable backend.",
  "tickets.layout.coverage": "Parent-child relationships cover only the {loaded} loaded of {total} tickets; load more to fill the rest.",
  "tickets.childCount": "{count} sub-tickets",
  "tickets.collapse": "Collapse sub-tickets",
  "tickets.expand": "Expand sub-tickets",
  "tickets.parentOutside": "Parent {parent} (not in list)",
  "tickets.parentOutsideHint": "The parent may be filtered out, not loaded yet, in another repository, or a GitLab epic; loading more or changing the filter may fill it in.",
  "tickets.sortGroup": "Sort",
  "tickets.sortField": "Sort field",
  "tickets.sortAscHint": "Ascending; click for descending",
  "tickets.sortDescHint": "Descending; click for ascending",
  "tickets.filter.all": "All",
  "tickets.filter.open": "Open",
  "tickets.filter.closed": "Closed",
  "tickets.filter.blocked": "Blocked",
  "tickets.filter.ready": "Ready",
  "tickets.people.group": "My ticket filters",
  "tickets.people.assigned": "Assigned to me",
  "tickets.people.assignedHint": "Show only tickets assigned to me; counts follow the status filter",
  "tickets.people.created": "Created by me",
  "tickets.people.createdHint": "Show only tickets I created; counts follow the status filter",
  "tickets.people.clear": "Clear",
  "tickets.people.viewer": "@{login}",
  "tickets.people.viewerHint": "People filters match the current login @{login}",
  "tickets.sort.status": "Status",
  "tickets.sort.updated": "Updated",
  "tickets.sort.created": "Created",
  "tickets.sort.number": "Number",
  "tickets.sort.title": "Title",
  "tickets.row.trigger": "Row details",
  "tickets.row.author": "Author",
  "tickets.row.createdAt": "Created time",
  "tickets.row.updatedAt": "Updated time",
  "tickets.row.assignees": "Assignees",
  "tickets.row.created": "Created {age}",
  "tickets.row.updated": "Updated {age}",
  "tickets.row.timeSeparator": " \xB7 ",
  "tickets.row.assigneesLabel": "Assignees: {names}",
  "tickets.row.assigneesSeparator": ", ",
  "tickets.hover.labels": "Labels",
  "tickets.hover.created": "Created",
  "tickets.hover.updated": "Updated",
  "tickets.hover.commentsLabel": "Comments",
  "tickets.hover.blockedLabel": "Blocked",
  "tickets.hover.blocked": "{count} open blockers",
  "tickets.hover.blockedRefs": "{count} open blockers: {refs}",
  "tickets.hover.parentLabel": "Parent",
  "tickets.hover.parentOutside": "{parent} (not in list)",
  "tickets.hover.openHint": "Click to open details",
  "tickets.refCopyLabel": "Copy link to {ref}",
  "tickets.refCopyHint": "Copy link: {url}",
  "tickets.refCopiedNotice": "Copied ticket link {ref}.",
  "overview.loadedTickets": "Loaded {loaded} of {total}",
  "overview.noTicketsLoaded": "No tickets loaded",
  "overview.section.flow": "Flow",
  "overview.opened30": "Opened in 30 days",
  "overview.closed30": "Closed in 30 days",
  "overview.netFlow": "Net flow",
  "overview.count": "{n}",
  "overview.underestimate": "may be underestimated",
  "overview.overestimate": "may be overestimated",
  "overview.section.age": "Freshness",
  "overview.ageCaption": "Open tickets since last update",
  "overview.section.composition": "Composition",
  "overview.statusDistribution": "Status distribution",
  "overview.categoryDistribution": "Category distribution",
  "overview.section.attention": "Attention",
  "overview.attentionCount": "{n}",
  "overview.attentionEmpty": "Nothing needs special attention.",
  "overview.metricUnavailable": "N/A",
  "overview.sampleNote": "Sample {loaded}/{total}",
  "overview.pressure": "Pressure",
  "overview.pressureTierHint": "Overall tier is the heaviest of the three dimensions",
  "overview.pressureNote": "Overall tier is the heaviest of the three dimensions",
  "overview.pressureCoverage": "; judged on {loaded} of {total} loaded tickets.",
  "overview.provisional": "Provisional",
  "overview.dimensionHint": "Based on {basis}",
  "overview.tierMeterLabel": "{name}: {tier}",
  "overview.metric.backlog": "Open backlog",
  "overview.metric.ready": "Ready capacity",
  "overview.metric.triage": "Needs triage",
  "overview.metric.blockedRatio": "Blocked share",
  "overview.metric.chain": "Longest blocker chain",
  "overview.metric.stalled": "Stalled",
  "overview.metric.stale": "Stale",
  "overview.metric.oldest": "Oldest update",
  "overview.unit.layers": "{n} levels",
  "overview.unit.days": "{n} days",
  "pressure.tier.light": "Light",
  "pressure.tier.normal": "Normal",
  "pressure.tier.tight": "Tight",
  "pressure.dimension.scale": "Scale",
  "pressure.dimension.blocking": "Blocking",
  "pressure.dimension.freshness": "Freshness",
  "pressure.basis.scale": "open backlog and 30-day net flow",
  "pressure.basis.blocking": "share of open tickets that are blocked",
  "pressure.basis.freshness": "stale rate and stalled tickets",
  "pressure.gap.no-timestamps": "The backend provides no ticket timestamps; freshness and flow metrics are unavailable.",
  "pressure.gap.no-closed-time": "The backend provides no close time; close rate and net flow are unavailable.",
  "pressure.gap.no-dependency-edges": "The backend provides no blocking edges; the longest blocker chain is unavailable.",
  "pressure.facts.none": "No metric can be judged yet.",
  "pressure.signal.backlog": "Open backlog: {n}",
  "pressure.signal.netFlow": "30-day net flow: {sign}{n}",
  "pressure.signal.blockedRatio": "Blocked share: {percent}",
  "pressure.signal.staleRatio": "Stale rate: {percent}",
  "pressure.signal.stalled": "Stalled: {n}",
  "pressure.gapNote.no-timestamps": "no timestamp data",
  "pressure.gapNote.no-closed-time": "no close time",
  "pressure.gapNote.no-dependency-edges": "no dependency edges",
  "attention.untriagedBug": "Bug not classified yet",
  "attention.stale": "Stale: no update for {n} days",
  "attention.mostBlocking": "Blocked by {n} open tickets",
  "attention.oldestStalled": "Stalled: no activity for {n} days",
  "distribution.ready": "Ready",
  "distribution.blocked": "Blocked",
  "distribution.open": "Other open",
  "distribution.closed": "Closed",
  "distribution.bug": "bug",
  "distribution.enhancement": "enhancement",
  "distribution.untriaged": "Untriaged",
  "chart.opened": "Opened",
  "chart.closed": "Closed",
  "chart.thisWeek": "This week",
  "chart.readoutOpened": "opened",
  "chart.readoutClosed": "closed",
  "chart.flowSummary": "{range}: {opened} opened{closed}",
  "chart.flowSummaryClosed": ", {n} closed",
  "chart.ageTooltip": "{label}: {count}",
  "chart.segmentSummaryItem": "{label} {count} ({percent})",
  "chart.segmentTitle": "{title}: {summary}",
  "chart.segmentTooltip": "{label}: {count} ({percent})",
  "age.week": "Within 7 days",
  "age.fortnight": "8\u201314 days",
  "age.month": "15\u201330 days",
  "age.older": "Over 30 days",
  "env.summary": "Environment check {passed}/{total}",
  "env.checkedAt": "Checked {time}",
  "env.loading": "Checking environment\u2026",
  "env.noWorkspace": "This session has no workspace folder, so the environment cannot be checked. Reopen the panel inside a workspace.",
  "env.title.home": "Home directory resolves",
  "env.title.backend": "Ticket backend selected",
  "env.title.backendWith": "Ticket backend selected ({backend})",
  "env.title.cli.github": "GitHub CLI (gh) installed",
  "env.title.cli.gitlab": "GitLab CLI (glab) installed",
  "env.title.cli.gitea": "Gitea CLI (tea) installed",
  "env.title.cliFallback": "Command-line tool installed",
  "env.title.auth.github": "gh signed in",
  "env.title.auth.gitlab": "glab signed in to the remote instance",
  "env.title.auth.gitea": "tea signed in to the remote instance",
  "env.title.authFallback": "Command-line tool signed in",
  "env.title.repository.github": "GitHub repository reachable",
  "env.title.repository.gitlab": "GitLab repository reachable",
  "env.title.repository.gitea": "Gitea repository reachable",
  "env.title.repositoryFallback": "Repository reachable",
  "env.title.alma": "Alma command line available",
  "env.title.workspace": "Workspace initialized",
  "env.title.localIssues": "Local issues directory available",
  "env.title.skill": "Skill {skill} installed",
  "env.status.pass": "Pass",
  "env.status.fail": "Fail",
  "env.status.skipped": "Skipped",
  "env.blockedBecause": "Blocked by \u201C{title}\u201D",
  "env.jumpTo": "Go to \u201C{title}\u201D",
  "env.capabilities": "Capabilities \xB7 present {present} / missing {missing}",
  "env.capability.impact": "Impact: {impact}",
  "env.capability.fix": "Fix: {fix}",
  "env.category.hostService": "Host services",
  "env.category.uiExtension": "UI extension points",
  "env.state.present": "Available",
  "env.state.missing": "Missing",
  "env.cap.cli.gh": "GitHub CLI (gh) installed",
  "env.cap.cli.gh.impact": "GitHub tickets cannot be read; lists and details are unavailable.",
  "env.cap.cli.gh.fix": "Install gh: brew install gh",
  "env.cap.cli.ghAuth": "gh signed in",
  "env.cap.cli.ghAuth.impact": "Remote tickets cannot be read while gh is signed out.",
  "env.cap.cli.ghAuth.fix": "Run gh auth login",
  "env.cap.cli.glab": "GitLab CLI (glab) installed",
  "env.cap.cli.glab.impact": "GitLab tickets cannot be read.",
  "env.cap.cli.glab.fix": "Install glab: brew install glab",
  "env.cap.cli.glabAuth": "glab signed in to the remote instance",
  "env.cap.cli.glabAuth.impact": "Remote tickets cannot be read while glab is signed out.",
  "env.cap.cli.glabAuth.fix": "Run glab auth login; enter the instance address when signing in to a self-hosted instance",
  "env.cap.cli.tea": "Gitea CLI (tea) installed",
  "env.cap.cli.tea.impact": "Gitea tickets cannot be read.",
  "env.cap.cli.tea.fix": "Install tea: brew install tea",
  "env.cap.cli.teaAuth": "tea signed in to the remote instance",
  "env.cap.cli.teaAuth.impact": "Remote tickets cannot be read while tea is signed out.",
  "env.cap.cli.teaAuth.fix": "Run tea login add",
  "env.cap.remote": "Remote address resolves",
  "env.cap.remote.impact": "The ticket backend cannot be determined, so tickets cannot be read.",
  "env.cap.remote.fix": "Check the origin remote: git remote -v",
  "env.cap.workspace": "Workspace can be initialized",
  "env.cap.workspace.impact": "The workspace is not initialized for this plugin; local issues and skills are unavailable.",
  "env.cap.workspace.fix": "Have the agent run setup-matt-pocock-skills for the current workspace",
  "env.cap.localIssues": "Local issues directory readable",
  "env.cap.localIssues.impact": "The local Markdown backend cannot read tickets under .scratch.",
  "env.cap.localIssues.fix": "Place ticket files as described in docs/local-issues.md",
  "env.cap.panelBridge": "Panel bridge",
  "env.cap.panelBridge.impact": "The panel cannot send requests; tickets and the environment check cannot open.",
  "env.cap.panelBridge.fix": "Upgrade the host to a version with the plugin bridge, then reopen the panel",
  "env.cap.clipboard": "Clipboard",
  "env.cap.clipboard.impact": "One-click copy may be refused by host policy; a compatible write is attempted, and manual copy remains when that fails.",
  "env.cap.clipboard.fix": "Use the prompt button; if the write fails the panel opens a manual copy area, then press \u2318C",
  "env.cap.worker": "Worker reachable",
  "env.cap.worker.impact": "The panel cannot send business requests; tickets and the environment check cannot open.",
  "env.cap.worker.fix": "Confirm the plugin worker started: check the plugin startup error in the host log",
  "env.cap.skill": "Skill {skill} installed",
  "env.cap.skill.impact": "The related gestures and prompts are unavailable in sessions.",
  "env.cap.skill.fix": "Install {skill} into a skill directory Alma scans (~/.claude/skills, ~/.codex/skills, ~/.agents/skills, or the repository\u2019s .agents/skills)",
  "env.cache.title": "Local snapshot cache",
  "env.cache.loading": "Reading the local snapshot cache\u2026",
  "env.cache.entriesUnknown": "Entry count unknown",
  "env.cache.entries": "Per repository: {n} caches",
  "env.cache.writtenUnknown": "Write time unknown",
  "env.cache.neverWritten": "No writes yet",
  "env.cache.lastWritten": "Last written: {time}",
  "env.cache.clear": "Clear local snapshot cache",
  "env.cache.clearing": "Clearing\u2026",
  "env.cache.cleared": "Cleared {n} local snapshots.",
  "env.cache.failed": "Local snapshot cache operation failed: {detail}",
  "env.cache.unknownError": "Unknown error",
  "env.remedy.installCli.named": "Install {cli}: run the command in a local terminal, then check again.",
  "env.remedy.installCli.unnamed": "Install the command-line tool for the backend (gh / glab / tea), then check again.",
  "env.remedy.installCli.link": "{cli} installation guide",
  "env.remedy.installAlma.summary": "Install Alma, or point ALMA_CLI_COMMAND at the command line bundled with Alma; then check again.",
  "env.remedy.installAlma.link": "Alma downloads and docs",
  "env.remedy.loginCli.named": "Sign in to {cli}; enter the instance address for a self-hosted instance, then check again.",
  "env.remedy.loginCli.unnamed": "Sign in to the command-line tool for the backend (gh / glab / tea), then check again.",
  "env.remedy.installSkill.summary": "Install the {skill} skill into a skill directory Alma scans, then check again.",
  "env.remedy.installSkill.unknown": "missing skill",
  "env.remedy.installSkill.link": "mattpocock/skills repository",
  "env.remedy.initWorkspace.summary": "Have the agent run {skill} to initialize the workspace as the panel expects.",
  "env.remedy.initWorkspace.prompt": "Initialize the current workspace. Environment check \u201C{title}\u201D failed: {detail}.",
  "env.remedy.initWorkspace.promptTail": "Tell me when the skill has finished, and I will check again.",
  "env.remedy.placeLocalIssues.summary": "Put tickets under the workspace\u2019s .scratch/<feature>/issues/, with a Status: line at the top of each file; see docs/local-issues.md.",
  "env.remedy.placeLocalIssues.prompt": "Environment check \u201C{title}\u201D failed: {detail}. Following docs/local-issues.md, add the local ticket files under the current workspace\u2019s .scratch/<feature>/issues/ (file names start with the number, and each file starts with a # title and a Status: line). Tell me when they are in place, and I will check again.",
  "env.remedy.checkRepositoryAccess.summary": "Check this account\u2019s access to {repository}; the command is read-only and does not change the repository.",
  "env.remedy.remoteRepository": "the remote repository",
  "env.remedy.checkRemoteAddress.summary": "Check the repository address origin points at; fix a wrong remote, then check again.",
  "env.remedy.checkNetwork.summary": "Network unreachable: check proxy and network settings, confirm the code host is reachable, then check again.",
  "env.remedy.checkHome.summary": "The host process has no usable home directory. Set HOME in the terminal or service configuration that starts Alma, then restart Alma; the command only inspects the current environment.",
  "env.remedy.hostLogs": "Alma\u2019s plugin log directory",
  "env.remedy.checkLogs.summary": "The probe returned no result. Host logs are under {logs}; the newest one is this startup\u2019s report.",
  "env.remedy.fixBackend.summary": "Fix the backend choice: check the origin remote, or install and sign in to glab / tea.",
  "env.remedy.fixBackend.prompt": "Environment check \u201C{title}\u201D failed: {detail}. Check the current repository\u2019s origin remote: GitHub repositories must point at github.com; self-hosted GitLab instances need glab installed and signed in; Gitea instances need tea installed and signed in. Tell me when it is fixed, and I will check again.",
  "env.remedy.retry.summary": "Check once more in case the failure was transient; if it persists, read the newest startup report under {logs}.",
  "env.remedy.copyCommand": "Copy command",
  "env.remedy.commandNoun": "command",
  "env.remedy.copied": "Copied",
  "env.remedy.copyFailed": "Copy failed; select the {noun} manually.",
  "env.remedy.copyPrompt": "Copy prompt",
  "env.remedy.copyPromptAria": "Copy prompt",
  "env.remedy.manualPrompt": "Copy manually",
  "env.remedy.manualPromptAria": "Copy prompt manually",
  "env.remedy.installing": "Installing\u2026",
  "env.remedy.install": "Install {skill}",
  "env.remedy.installFailed": "Installation failed: {detail}",
  "env.remedy.installSummary": "Installed {count} skills.",
  "env.remedy.installSummaryPartial": "Installed {installed} skills; {failed} failed: {reason}",
  "env.remedy.unknownReason": "Unknown reason",
  "detail.loading": "Loading ticket details\u2026",
  "detail.back": "Back to list",
  "detail.backHint": "Back to list (Esc)",
  "detail.backTo": "Back to {ref}",
  "detail.backToTitle": "Back to {ref} (Esc)",
  "detail.blockers.title": "Blocking tickets",
  "detail.blockers.expand": "Show blocking tickets",
  "detail.blockers.collapse": "Hide blocking tickets",
  "detail.blockers.unloaded": "Not loaded",
  "detail.blockers.unloadedTitle": "This blocking ticket is outside the current list snapshot",
  "detail.blockers.hint": "{hint}; {action}",
  "detail.blockers.openTitle": "Open {ref}: {title}",
  "detail.blockers.toggle": "{label}: {hint}",
  "detail.openInBrowser": "Open {url} (Alma by default, Shift+Cmd/Ctrl for external browser)",
  "detail.createdAt": "Created {time}",
  "detail.updatedAt": "Updated {time}",
  "detail.commentCount": "{n} comments",
  "detail.loadFailed": "Failed to load ticket details.",
  "detail.refresh": "Refresh ticket",
  "detail.refreshing": "Refreshing ticket\u2026",
  "detail.refreshFailed": "Refresh failed: {detail}",
  "detail.close": "Close ticket",
  "detail.reopen": "Reopen",
  "detail.copyLink": "Copy link",
  "detail.copyLinkWithUrl": "Copy link {url}",
  "detail.copiedLinkNotice": "Link copied.",
  "detail.linkLabel": "Ticket link",
  "detail.labels": "Labels",
  "detail.addLabels": "Add labels",
  "detail.removeLabel": "Remove label {value}",
  "detail.noLabels": "No labels",
  "detail.searchLabels": "Search or type a label",
  "detail.assignees": "Assignees",
  "detail.addAssignees": "Add assignees",
  "detail.removeAssignee": "Remove assignee {value}",
  "detail.unassigned": "Unassigned",
  "detail.searchAssignees": "Search or type a username",
  "detail.assignSelf": "Assign to me",
  "detail.unsupported": "The current backend ({backend}) does not support {actions}.",
  "detail.unsupported.labels": "editing labels",
  "detail.unsupported.assignees": "editing assignees",
  "detail.unsupported.state": "closing or reopening",
  "detail.unsupported.link": "providing a link",
  "detail.body": "Body",
  "detail.noBody": "This ticket has no body.",
  "detail.comments": "Comments ({n})",
  "detail.noComments": "No comments yet.",
  "detail.commentBy": "{author}'s comment",
  "detail.unnamed": "Unnamed",
  "detail.verb.created": "created",
  "detail.verb.commented": "commented",
  "detail.authorBadge": "Author",
  "detail.more": "More actions",
  "detail.delete.menu": "Delete ticket\u2026",
  "detail.delete.title": "Permanently delete {ref}?",
  "detail.delete.body": "\u201C{title}\u201D and all its comments will be deleted from {backend}; this cannot be undone.",
  "detail.delete.confirmPrefix": "Type ",
  "detail.delete.confirmSuffix": " to confirm:",
  "detail.delete.deleting": "Deleting\u2026",
  "detail.delete.confirm": "Delete permanently",
  "detail.combobox.aria": "Add {name}",
  "detail.combobox.suggestions": "Suggestions",
  "detail.combobox.loading": "Loading suggestions\u2026",
  "detail.combobox.unavailable": "{reason} You can type a value and press Enter to add it.",
  "detail.combobox.noMore": "No more suggestions.",
  "detail.combobox.noMatch": "No matching suggestions; press Enter to add \u201C{query}\u201D.",
  "detail.optionsFailed": "Failed to load suggestions: {detail}",
  "avatar.role.creator": "Creator",
  "avatar.role.commenter": "Commenter",
  "avatar.role.assignee": "Assignee",
  "avatar.role.candidate": "Assignable user",
  "avatar.unnamed": "Unnamed",
  "avatar.label": "{role}: {name}",
  "author.title": "{name} (@{login})",
  "skill.action.closed": "Closed",
  "skill.action.blocked": "Blocked {n}",
  "skill.action.wontfix": "wontfix",
  "skill.action.readyForHuman": "Needs a human",
  "skill.hint.closed": "The ticket is closed; no work starts.",
  "skill.hint.blocked": "Open blockers remain; work starts after they clear.",
  "skill.hint.wontfix": "Marked wontfix; no further work.",
  "skill.hint.readyForHuman": "Marked ready-for-human; a person implements it.",
  "skill.hint.needsTriage": "Carries needs-triage; classify it with the triage state machine first.",
  "skill.hint.needsInfo": "Carries needs-info; ask for the missing information first.",
  "skill.hint.bug": "Ready-for-agent and classified as bug; build a reproduction before locating the root cause.",
  "skill.hint.readyForAgent": "Carries ready-for-agent; implement to spec.",
  "skill.hint.untriaged": "No triage status label; classify it with the state machine first.",
  "skill.badge.aria": "{label}: {hint}",
  "skill.badge.copiedHint": "{hint}; prompt copied",
  "worktree.reason.closed": "The ticket is closed",
  "worktree.reason.blocked": "Open blockers remain",
  "worktree.reason.blockedCount": "{n} open blockers remain",
  "worktree.reason.localOnly": "Local tickets have no remote link, so they cannot back a worktree",
  "worktree.action": "Create worktree",
  "worktree.actionCompact": "worktree",
  "worktree.busy": "Creating\u2026",
  "worktree.busyHint": "Looking for or creating a worktree\u2026",
  "worktree.hint": "Create or locate the Git worktree without starting a session",
  "worktree.aria": "{action}: {hint}",
  "worktree.notice.created": "Git worktree ready. Alma registration is unconfirmed. Use the path below.",
  "worktree.notice.registered": "Worktree registered in Alma. Find it under the parent project in the project picker below the composer.",
  "worktree.notice.existing": "Found the Git worktree linked to this ticket.",
  "worktree.herdr": "New Herdr session (Codex)",
  "worktree.herdrHint": "Start an empty Codex session in this worktree without sending a task",
  "worktree.herdrBusy": "Starting session\u2026",
  "worktree.herdrStarted": "Started an empty Codex session in Herdr.",
  "worktree.branch": "Branch",
  "worktree.path": "Path",
  "worktree.reference": "Ticket",
  "worktree.copyPath": "Copy path",
  "worktree.copiedPath": "Path copied",
  "worktree.copyFailed": "Copy failed; select the path manually.",
  "worktree.openEnvCheck": "View environment check",
  "copy.copied": "Prompt copied to the clipboard; paste it into a session.",
  "copy.manualHint": "The text below is selected; press \u2318C to copy.",
  "copy.manualNotice": "{reason} The text below is selected; press \u2318C to copy.",
  "copy.clipboardUnavailable": "Copy failed: this environment does not allow writing to the clipboard.",
  "copy.fieldAria": "Prompt, copy manually",
  "error.gh-missing": "gh was not found. Install GitHub CLI first (https://cli.github.com).",
  "error.gh-unauthenticated": "gh is not signed in. Run gh auth login and try again.",
  "error.glab-missing": "glab was not found. Install GitLab CLI first (https://gitlab.com/gitlab-org/cli).",
  "error.glab-unauthenticated": "glab is not signed in or its token expired. Run glab auth login and try again.",
  "error.tea-missing": "tea was not found. Install Gitea CLI first (https://gitea.com/gitea/tea).",
  "error.tea-unauthenticated": "tea is not signed in to this instance or its token expired. Run tea login add and try again.",
  "error.markdown-read-failed": "Failed to read tickets under .scratch. Check file read permissions.",
  "error.ticket-not-found": "This ticket was not found; it may have been deleted.",
  "error.alma-missing": "Alma command line not found. Confirm the installation or set ALMA_CLI_COMMAND in the environment check.",
  "error.viewEnvCheck": "View environment check",
  "error.noWorkspaceTickets": "This session has no workspace folder, so tickets cannot be read.",
  "error.staleData": "Data may be out of date",
  "error.bridgeUnavailable": "Alma plugin bridge unavailable",
  "error.badResponse": "The worker returned a malformed response.",
  "error.requestFailedUnknown": "Worker request failed: unknown error",
  "error.requestFailed": "Worker request failed: {message}{suffix}",
  "error.requestCodeSuffix": " ({code})",
  "workspace.pickerTitle": "Could not identify the current workspace; click \u201CUse\u201D to pick a repository folder:",
  "workspace.use": "Use",
  "workspace.useAria": "Use {label}",
  "help.back": "\u2190 Back",
  "help.title": "Workflow help",
  "help.intro": "Intake only files tickets. Work starts from a ticket and stops between commands, waiting for your next command.",
  "help.tabsAria": "Scenarios",
  "help.legend.plugin": "mattwf- plugin commands",
  "help.legend.matt": "matt skills",
  "help.legend.stop": "The agent stops and waits for your next command",
  // ── Manual skills ──────────────────────────────────────────────────────
  "manualSkill.title": "Manual skills (not auto-recommended)",
  "manualSkill.help.intro": 'The panel only recommends skills it can derive from labels or phases. The ones below depend on the question at hand; you decide when to reach for them. Pick one from the "Manual skills" menu in a row or in the ticket detail header: the gesture plus ticket reference is copied to the clipboard for you to paste into whichever session you are using.',
  "manualSkill.research": "When the decision needs outside evidence (official docs, API behavior, a comparable implementation), research first and keep the cited findings as Markdown in the repo.",
  "manualSkill.codebaseDesign": "When module placement, interface shape or a seam has to be settled before implementing, design it with the deep-module vocabulary first.",
  "manualSkill.prototype": "When a state model, business logic or UI cannot be settled on paper, build a throwaway prototype for an answer you can run or see.",
  "manualSkill.copy": "Copy to clipboard: {prompt}",
  "manualSkill.copiedTitle": "Copied: {prompt}",
  "manualSkill.label": "Manual skills",
  "manualSkill.menuHint": "Pick by the question",
  "manualSkill.triggerHint": "Not auto-recommended; pick the skill gesture to copy",
  "flow.command.intakeBug.summary": "Write bug reports as raw tickets",
  "flow.command.intakeFeature.summary": "Write feature requests as raw tickets",
  "flow.command.triage.summary": "Classify raw tickets",
  "flow.command.toSpec.summary": "Write the spec",
  "flow.command.toTickets.summary": "Split into ready tickets",
  "flow.command.grillWithDocs.summary": "Interview the requirement",
  "flow.command.wayfinder.summary": "Draw the decision map",
  "flow.command.diagnosingBugs.summary": "Diagnose hard bugs",
  "flow.command.implement.summary": "Implement to spec",
  "flow.command.codeReview.summary": "Review the change on two axes",
  "flow.command.pr.summary": "Write the PR body",
  "flow.command.intakeBug.description": "Write bug reports as raw tickets; intake only.",
  "flow.command.intakeFeature.description": "Write feature requests as raw tickets; intake only.",
  "intake.bug.slot1": "Symptom:",
  "intake.bug.slot2": "Reproduction steps:",
  "intake.bug.slot3": "Expected behavior:",
  "intake.feature.slot1": "Feature (one line):",
  "flow.diagram.intake-triage.title": "Intake and triage",
  "flow.diagram.intake-triage.summary": "A raw report becomes a ticket, then triage classifies it.",
  "flow.diagram.feature-chain.title": "Feature chain",
  "flow.diagram.feature-chain.summary": "A feature enters intake, then goes through triage, interview or mapping as needed; then spec, split and implement.",
  "flow.diagram.bug-chain.title": "Bug chain",
  "flow.diagram.bug-chain.summary": "Every bug goes through triage first; hard ones are diagnosed, and a clear root cause goes straight to implementation.",
  "flow.diagram.choose-interview.title": "Interview or map",
  "flow.diagram.choose-interview.summary": "When a requirement needs discussion, choose by whether it fits in one session.",
  "flow.node.defect": "Bug",
  "flow.node.feature": "Feature",
  "flow.node.triage": "Classify",
  "flow.node.feature-chain.intakeFeature": "One-line feature",
  "flow.node.feature-chain.triage": "Default",
  "flow.node.feature-chain.toSpec": "Already clear",
  "flow.node.feature-chain.grillWithDocs": "Still vague",
  "flow.node.feature-chain.wayfinder": "Too big for one session",
  "flow.node.feature-chain.toSpecAfter": "After the detour",
  "flow.node.bug-chain.intakeBug": "Three-line prompt",
  "flow.node.bug-chain.diagnose": "Genuinely hard",
  "flow.node.bug-chain.implement": "Root cause clear",
  "flow.node.bug-chain.implementAfter": "After diagnosis",
  "flow.node.choose-interview.state": "Requirement needs discussion",
  "flow.node.choose-interview.grill": "Fits in one session",
  "flow.node.choose-interview.wayfinder": "Too big for one session",
  "flow.diagram.after-implement.title": "After implementation",
  "flow.diagram.after-implement.summary": "Review first once implementation is done; write the PR body after the review feedback is fixed, then close the ticket once merged.",
  "flow.node.after-implement.done": "Implementation done",
  "flow.node.after-implement.codeReview": "Two-axis review",
  "flow.node.after-implement.reviewed": "Review feedback fixed",
  "flow.node.after-implement.pr": "Write the PR body",
  "flow.node.after-implement.merged": "Merged, ticket closed"
};
var MESSAGES = {
  "zh-CN": ZH_CN,
  en: EN
};

// src/worker/workflow-skills.ts
var EN2 = MESSAGES["en"];
function createWorkflowSkills(labels = TRACKER_LABELS) {
  return [
    createWorkflowSkill(INTAKE_COMMANDS.bug, labels),
    createWorkflowSkill(INTAKE_COMMANDS.feature, labels)
  ];
}
function renderSkillFile(skill) {
  return [
    "---",
    `name: ${skill.name}`,
    `description: ${skill.description}`,
    "---",
    "",
    skill.content,
    ""
  ].join("\n");
}
function createWorkflowSkill(intake, labels) {
  const command = FLOW_COMMANDS[intake.command];
  return {
    name: command.name,
    description: EN2[intake.descriptionKey],
    content: intakeContent(intake, labels)
  };
}
function intakeContent(intake, labels) {
  const goal = intake.kind === "bug" ? "File the reported symptom and any known expectations, reproduction steps and context. Leave reproduction and diagnosis to triage." : "File the problem, desired outcome and any known context. Leave classification, interviews and specifications for later.";
  const labelsToApply = intake.labelRoles.map((role) => labels[role]).join(", ");
  return [
    "## Goal",
    "",
    goal,
    "Use the repository's tracker, terminology and ticket language. Summarize the report in the title. Omit empty fields, placeholders, source paths and line numbers.",
    `Apply only these intake labels: ${labelsToApply}.`,
    "",
    "## Boundaries",
    "",
    "- Search open tickets before filing. Show likely duplicates and wait for confirmation. Follow explicit grouping instructions; ask only if grouping is unclear or the report cannot be described accurately.",
    "- Upload images only when text cannot convey the evidence. If they may expose private data, get consent and redact it first. If uploads are unavailable, describe the evidence safely in text.",
    "- Intake only: do not inspect code, invent parent or blocking relationships, change assignments or create Things tasks.",
    "",
    "## Verify",
    "",
    "Read back the tickets from the tracker or local Markdown. Check the count, titles and bodies against the report and verify the intake labels. If a write is uncertain, search before retrying. Report any unresolved discrepancy instead of filing again.",
    "",
    "On success, return only the ticket links or local paths. Mention any image the user must add manually."
  ].join("\n");
}

// src/worker/skill-catalog.ts
var import_promises6 = require("node:fs/promises");
var import_node_os5 = require("node:os");
var import_node_path7 = require("node:path");
var PROVIDER_SKILL_DIRECTORIES = [
  ".claude/skills",
  ".codex/skills",
  ".agents/skills"
];
var REPO_SKILL_DIRECTORY = ".agents/skills";
function createSkillCatalog() {
  return {
    async names(workspaceRoot) {
      return await listSkillNames(skillDirectories(workspaceRoot));
    },
    async locate(workspaceRoot, name) {
      return await findSkillFile(skillDirectories(workspaceRoot), name);
    }
  };
}
function providerSkillDirectories(home) {
  return PROVIDER_SKILL_DIRECTORIES.map((directory) => (0, import_node_path7.join)(home, directory));
}
function skillDirectories(workspaceRoot) {
  const home = resolveHome2();
  const directories = home === void 0 ? [] : [...providerSkillDirectories(home)];
  return [...directories, (0, import_node_path7.join)(workspaceRoot, REPO_SKILL_DIRECTORY)];
}
async function listSkillNames(directories) {
  const names = /* @__PURE__ */ new Set();
  for (const directory of directories) {
    for (const name of await skillNamesIn(directory)) names.add(name);
  }
  return [...names];
}
async function findSkillFile(directories, name) {
  for (const directory of directories) {
    const path = (0, import_node_path7.join)(directory, name, "SKILL.md");
    if (await isFile(path)) return path;
  }
  return void 0;
}
async function skillNamesIn(directory) {
  let entries;
  try {
    entries = await (0, import_promises6.readdir)(directory, { withFileTypes: true });
  } catch {
    return [];
  }
  const names = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    if (await isFile((0, import_node_path7.join)(directory, entry.name, "SKILL.md"))) names.push(entry.name);
  }
  return names;
}
async function isFile(path) {
  try {
    return (await (0, import_promises6.stat)(path)).isFile();
  } catch {
    return false;
  }
}
function resolveHome2() {
  try {
    const home = (0, import_node_os5.homedir)();
    return home.length > 0 ? home : void 0;
  } catch {
    return void 0;
  }
}

// src/worker/skill-installer.ts
async function installPoolSkills(options = {}) {
  const targets = options.targets === void 0 ? await existingProviderDirectories() : options.targets;
  const installed = [];
  const failed = [];
  for (const directory of targets) {
    for (const definition of createWorkflowSkills()) {
      const skill = definition.name;
      try {
        await installSkill(directory, skill, renderSkillFile(definition));
        installed.push({ skill, directory });
      } catch (error) {
        failed.push({
          skill,
          directory,
          reason: error instanceof Error ? error.message : String(error)
        });
      }
    }
  }
  return { targets, installed, failed };
}
async function installSkill(target, skill, content) {
  if (!(await (0, import_promises7.lstat)(target)).isDirectory()) throw new Error("\u6280\u80FD\u6839\u76EE\u5F55\u65E0\u6548");
  const directory = (0, import_node_path8.join)(target, skill);
  try {
    await (0, import_promises7.mkdir)(directory);
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
  }
  if (!(await (0, import_promises7.lstat)(directory)).isDirectory()) throw new Error("\u6280\u80FD\u76EE\u5F55\u65E0\u6548");
  const file = (0, import_node_path8.join)(directory, "SKILL.md");
  try {
    await (0, import_promises7.writeFile)(file, content, { flag: "wx" });
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    if (!(await (0, import_promises7.lstat)(file)).isFile() || await (0, import_promises7.readFile)(file, "utf8") !== content) {
      throw new Error("\u5DF2\u6709\u4E0D\u540C\u7684\u6280\u80FD\u6587\u4EF6\uFF0C\u8BF7\u624B\u52A8\u68C0\u67E5\u540E\u91CD\u8BD5");
    }
  }
}
async function existingProviderDirectories() {
  let home;
  try {
    home = (0, import_node_os6.homedir)();
  } catch {
    return [];
  }
  if (home.length === 0) return [];
  const existing = [];
  for (const directory of providerSkillDirectories(home)) {
    if (await isDirectory(directory)) existing.push(directory);
  }
  return existing;
}
async function isDirectory(path) {
  try {
    return (await (0, import_promises7.stat)(path)).isDirectory();
  } catch {
    return false;
  }
}

// src/worker/rpc-bridge.ts
var WORKSPACE_CANDIDATES_EVENT = "workspace.candidates";
var reportedCandidates;
function resetWorkspaceCandidatesReport() {
  reportedCandidates = void 0;
}
var SNAPSHOT_REFRESHED_EVENT = "snapshot.refreshed";
var SKILL_INSTALL_REQUEST = "skills.install";
var OPEN_WORKSPACE_REQUEST = "workspace.open";
var WORKSPACE_CURRENT_REQUEST = "workspace.current";
function registerRpcHandlers(orca, deps) {
  for (const method of Object.values(RPC_METHODS)) {
    orca.panels.handle(method, async (input) => {
      if (method === RPC_METHODS.ticketHerdr && !validSessionRequest(input)) {
        return { ok: false, error: { code: ERROR_CODES.invalidParams, message: "\u8BF7\u5148\u5B9A\u4F4D\u5DE5\u5355\u5173\u8054\u7684\u5DE5\u4F5C\u6811\u3002" } };
      }
      if (deps.bot) {
        const root = readWorkspaceRoot2(input);
        const { router, services } = deps.bot;
        const force = method === RPC_METHODS.snapshotRefresh || method === RPC_METHODS.ticketUpdate || method === RPC_METHODS.ticketDelete || method === RPC_METHODS.ticketWorktree || method === RPC_METHODS.ticketHerdr;
        try {
          const route = await router.current(force);
          if (route || root?.startsWith(BOT_PREFIX)) {
            if (!route?.path || root !== route.token || !isRecord(input)) throw new Error();
            const result2 = await dispatch(services(route), method, { ...input, workspaceRoot: route.path });
            await router.check(route.token, false);
            return result2;
          }
        } catch {
          orca.panels.post("bot.changed");
          return { ok: false, error: { code: ERROR_CODES.invalidParams, message: "\u5DE5\u5355\u76EE\u6807\u5DF2\u53D8\u5316\uFF0C\u8BF7\u5237\u65B0\u3002" } };
        }
      }
      const prepared = await prepareParams(deps, orca, input);
      if (!prepared.ok) return prepared.result;
      const verify = async () => {
        deps.workspace.invalidate();
        const current = await deps.workspace.resolve();
        if (current.status !== "resolved" || current.root !== prepared.root || current.contextKey !== prepared.contextKey) throw new Error("\u5DE5\u7A0B\u5DF2\u5207\u6362\uFF0C\u8BF7\u5237\u65B0\u3002");
      };
      const result = await dispatch(deps.guarded?.(verify, prepared.contextKey) ?? deps, method, prepared.params);
      await verify();
      return result;
    });
  }
  orca.panels.handle(OPEN_WORKSPACE_REQUEST, async (input) => {
    const path = isRecord(input) && typeof input["path"] === "string" ? input["path"] : void 0;
    deps.workspace.invalidate();
    const current = await deps.workspace.resolve();
    if (current.status !== "resolved" || path !== void 0 && path !== current.root || !isRecord(input) || input.contextKey !== current.contextKey) return changed();
    const target = current.candidate;
    await orca.host.call("workspace.open", { workspaceId: target.id, contextKey: current.contextKey });
    return { ok: true, result: { opened: true, path: target.path } };
  });
  orca.panels.handle(LINK_OPEN_METHOD, (input) => deps.linkOpen.handle(input));
  orca.panels.handle(SKILL_INSTALL_REQUEST, async () => {
    try {
      return { ok: true, result: await installPoolSkills() };
    } catch (error) {
      return {
        ok: false,
        error: {
          code: ERROR_CODES.internal,
          message: error instanceof Error ? error.message : String(error)
        }
      };
    }
  });
  orca.panels.handle(
    AVATAR_READ_METHOD,
    (input, context) => deps.avatar.read(input, context.signal)
  );
  orca.panels.handle(SKILL_COMMAND_METHOD, async () => {
    try {
      return { ok: true, result: await deps.skillCommand.resolve() };
    } catch (error) {
      return {
        ok: false,
        error: {
          code: ERROR_CODES.internal,
          message: error instanceof Error ? error.message : String(error)
        }
      };
    }
  });
  orca.panels.handle(WORKSPACE_CURRENT_REQUEST, async (input) => {
    const choice = isRecord(input) && typeof input.choice === "string" ? input.choice : void 0;
    const route = await deps.bot?.router.current(isRecord(input) && input.force === true, choice);
    if (route) {
      return { ok: true, result: {
        root: route.path ? route.token : null,
        contextKey: route.token,
        bot: route.panel,
        candidates: []
      } };
    }
    deps.workspace.invalidate();
    let resolution = await deps.workspace.resolve();
    if (choice !== void 0) {
      const choices = resolution.status === "resolved" ? resolution.choices : resolution.candidates;
      if (!isRecord(input) || input.contextKey !== resolution.contextKey || !choices?.some((candidate2) => candidate2.path === choice)) return changed();
      await deps.workspace.prefer(choice, resolution.contextKey);
      deps.workspace.invalidate();
      resolution = await deps.workspace.resolve();
      if (resolution.contextKey !== input.contextKey || resolution.status !== "resolved" || resolution.root !== choice) return changed();
    }
    if (resolution.status === "resolved") {
      const choices = resolution.choices;
      const switcher = choices && choices.length > 1 ? {
        bot: {
          state: "bound",
          selected: resolution.root,
          choices: choices.map((candidate2) => ({ id: candidate2.path, name: candidate2.path }))
        }
      } : {};
      return {
        ok: true,
        result: { root: resolution.root, contextKey: resolution.contextKey, candidates: [], ...switcher }
      };
    }
    reportWorkspaceFailure(orca, resolution, deps.log);
    return {
      ok: true,
      result: {
        root: null,
        contextKey: resolution.contextKey,
        candidates: panelCandidates(resolution.candidates)
      }
    };
  });
}
function dispatch(deps, method, params) {
  if (method === RPC_METHODS.envCheck) return deps.envCheck.handle(method, params);
  if (method === RPC_METHODS.snapshotCache) return deps.snapshot.cache(params);
  if (method === RPC_METHODS.ticketWorktree || method === RPC_METHODS.ticketHerdr) {
    return deps.worktree.handle(method, params);
  }
  if (method === RPC_METHODS.ticketGet || method === RPC_METHODS.ticketUpdate || method === RPC_METHODS.ticketOptions || method === RPC_METHODS.ticketDelete) {
    return deps.ticket.handle(method, params);
  }
  return deps.snapshot.handle(method, params);
}
async function prepareParams(deps, orca, input) {
  const explicit = readWorkspaceRoot2(input);
  deps.workspace.invalidate();
  const resolution = await deps.workspace.resolve();
  if (resolution.status === "resolved") {
    if (explicit !== void 0 && explicit !== resolution.root || isRecord(input) && input.contextKey !== void 0 && input.contextKey !== resolution.contextKey || deps.guarded && (!explicit || !isRecord(input) || input.contextKey !== resolution.contextKey)) {
      return { ok: false, result: changed() };
    }
    resetWorkspaceCandidatesReport();
    const base = isRecord(input) ? input : {};
    return { ok: true, root: resolution.root, contextKey: resolution.contextKey, params: { ...base, workspaceRoot: resolution.root } };
  }
  reportWorkspaceFailure(orca, resolution, deps.log);
  return {
    ok: false,
    result: {
      ok: false,
      error: {
        code: ERROR_CODES.invalidParams,
        message: workspaceFailureMessage(resolution)
      }
    }
  };
}
function reportWorkspaceFailure(orca, resolution, log) {
  const ids = resolution.candidates.map((candidate2) => candidate2.id).sort().join("");
  const key = `${resolution.contextKey}\0${resolution.status}\0${ids}`;
  if (key === reportedCandidates) return;
  reportedCandidates = key;
  postWorkspaceCandidates(orca, resolution);
  log("warn", LOG_EVENTS.snapshot, {
    result: "error",
    reason: resolution.status,
    candidates: resolution.candidates.length
  });
}
function workspaceFailureMessage(resolution) {
  if (resolution.candidates.length > 0) {
    return "\u65E0\u6CD5\u786E\u5B9A\u5F53\u524D\u5DE5\u4F5C\u533A\u3002\u8BF7\u5728\u9762\u677F\u9876\u90E8\u70B9\u300C\u4F7F\u7528\u300D\u9009\u62E9\u4E00\u4E2A\u5DE5\u4F5C\u533A\u540E\u91CD\u8BD5\u3002";
  }
  return "\u6CA1\u6709\u53EF\u7528\u7684\u5DE5\u4F5C\u533A\u3002\u8BF7\u5148\u5728 Alma \u91CC\u6253\u5F00\u4E00\u4E2A\u4ED3\u5E93\u540E\u91CD\u8BD5\u3002";
}
function panelCandidates(candidates) {
  return candidates.map((candidate2) => ({
    id: candidate2.id,
    name: candidate2.name,
    path: candidate2.path,
    branch: candidate2.branch ?? "",
    project: candidate2.project ?? "",
    kind: candidate2.kind
  }));
}
function postWorkspaceCandidates(orca, resolution) {
  const payload = {
    contextKey: resolution.contextKey,
    candidates: panelCandidates(resolution.candidates)
  };
  orca.panels.post(WORKSPACE_CANDIDATES_EVENT, payload);
}
function changed() {
  return { ok: false, error: { code: ERROR_CODES.invalidParams, message: "\u5DE5\u7A0B\u5DF2\u5207\u6362\uFF0C\u8BF7\u5237\u65B0\u3002" } };
}
var sessionFields = /* @__PURE__ */ new Set(["workspaceRoot", "contextKey", "ref", "number", "worktreeId"]);
function validSessionRequest(input) {
  const ticket = readTicketParams(input);
  return !!ticket && ticket.number !== null && isRecord(input) && typeof input.contextKey === "string" && input.contextKey.length > 0 && typeof input.worktreeId === "string" && input.worktreeId.trim().length > 0 && Object.keys(input).every((key) => sessionFields.has(key));
}

// src/core/skill-command.ts
var AGENT_KIND_STYLE = {
  claude: "claude",
  openclaude: "claude",
  opencode: "claude",
  opencode2: "claude",
  zcode: "claude",
  grok: "claude",
  codex: "codex",
  omp: "omp",
  pi: "omp"
};
function resolveSkillCommand(inputs) {
  const setting = toSkillCommandStyle(inputs.setting);
  if (setting !== null) return { style: setting, source: "setting" };
  if (inputs.detected !== null) return { style: inputs.detected, source: "detected" };
  if (inputs.remembered !== null) return { style: inputs.remembered, source: "remembered" };
  return { style: DEFAULT_SKILL_COMMAND_STYLE, source: "default" };
}
function styleForAgents(agents) {
  const known = agents.filter((agent) => AGENT_KIND_STYLE[agent.kind] !== void 0);
  if (known.length === 0) return null;
  const live = known.filter((agent) => agent.state !== "done");
  const pool = live.length > 0 ? live : known;
  const styles = new Set(pool.map((agent) => AGENT_KIND_STYLE[agent.kind]));
  if (styles.size !== 1) return null;
  const [style] = styles;
  return style ?? null;
}
function toSkillCommandStyle(value) {
  if (value === null || value === void 0) return null;
  return SKILL_COMMAND_STYLES.find((style) => style === value) ?? null;
}

// src/worker/skill-command-service.ts
var SKILL_COMMAND_STORAGE_KEY = "skillCommand.style";
function createSkillCommandService(host) {
  return {
    async resolve() {
      const setting = await readOrNull(() => host.getSetting(SKILL_COMMAND_SETTING_KEY));
      const detected = await detect(host);
      const remembered = toSkillCommandStyle(await readOrNull(() => host.readRemembered()));
      const resolution = resolveSkillCommand({ setting, detected, remembered });
      if (resolution.source === "detected") {
        await write(() => host.writeRemembered(resolution.style));
      }
      return resolution;
    }
  };
}
async function detect(host) {
  const agents = await readOrNull(() => host.listAgents());
  if (agents === null) return null;
  return styleForAgents(agents);
}
async function readOrNull(read) {
  try {
    return await read();
  } catch {
    return null;
  }
}
async function write(writeStep) {
  try {
    await writeStep();
  } catch {
  }
}

// src/core/blockers.ts
function mergeNativeBlockers(tickets, native) {
  return tickets.map((ticket) => {
    if (ticket.state !== "open") return ticket;
    const count = native.open.get(ticket.ref);
    const blockedBy = native.blockedBy.get(ticket.ref);
    if ((count === void 0 || count <= 0) && (blockedBy === void 0 || blockedBy.length === 0)) {
      return ticket;
    }
    return {
      ...ticket,
      ...count === void 0 || count <= 0 ? {} : { openBlockers: count },
      ...blockedBy === void 0 || blockedBy.length === 0 ? {} : { blockedBy }
    };
  });
}

// src/core/classify.ts
function categorize(labels, names) {
  if (labels.includes(names.bug)) return "bug";
  if (labels.includes(names.enhancement)) return "enhancement";
  return null;
}
function classify(ticket, names) {
  if (ticket.state === "closed") return "closed";
  if (ticket.openBlockers > 0) return "blocked";
  if (ticket.labels.includes(names.readyForAgent)) return "ready";
  return "open";
}
function classifyTickets(tickets, names) {
  return tickets.map((ticket) => ({
    ...ticket,
    category: categorize(ticket.labels, names),
    status: classify(ticket, names)
  }));
}

// src/core/merge.ts
function mergeTickets(base, changes) {
  const positions = /* @__PURE__ */ new Map();
  const merged = [];
  for (const ticket of base) {
    if (!positions.has(ticket.ref)) positions.set(ticket.ref, merged.length);
    merged.push(ticket);
  }
  for (const change of changes) {
    const at = positions.get(change.ref);
    if (at === void 0) {
      positions.set(change.ref, merged.length);
      merged.push(change);
      continue;
    }
    const existing = merged[at];
    if (existing !== void 0 && isNewer(change, existing)) merged[at] = change;
  }
  return merged;
}
function isNewer(candidate2, current) {
  const left = timestamp(candidate2.updatedAt);
  const right = timestamp(current.updatedAt);
  if (left === void 0 || right === void 0) return candidate2.updatedAt >= current.updatedAt;
  return left >= right;
}
function timestamp(value) {
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? void 0 : parsed;
}

// src/core/skill-action.ts
function decideSkillAction(ticket, names) {
  const status = classify(ticket, names);
  if (status === "closed") return blocked("closed");
  if (status === "blocked") return blocked("blocked");
  if (ticket.labels.includes(names.wontfix)) return blocked("wontfix");
  if (ticket.labels.includes(names.readyForHuman)) return blocked("ready-for-human");
  if (ticket.labels.includes(names.needsTriage)) {
    return { skillAction: "triage", skillActionReason: "needs-triage" };
  }
  if (ticket.labels.includes(names.needsInfo)) {
    return { skillAction: "triage", skillActionReason: "needs-info" };
  }
  if (status === "ready") {
    return categorize(ticket.labels, names) === "bug" ? { skillAction: "diagnose", skillActionReason: "bug" } : { skillAction: "implement", skillActionReason: "ready-for-agent" };
  }
  return { skillAction: "triage", skillActionReason: "untriaged" };
}
function withSkillActions(tickets, names) {
  return tickets.map((ticket) => ({ ...ticket, ...decideSkillAction(ticket, names) }));
}
function blocked(reason) {
  return { skillAction: "none", skillActionReason: reason };
}

// src/worker/refresh-guard.ts
function createRefreshGuard(options = {}) {
  const baseMs = options.baseMs ?? 5e3;
  const maxMs = options.maxMs ?? 3e5;
  const states = /* @__PURE__ */ new Map();
  function stateOf(key) {
    let state = states.get(key);
    if (state === void 0) {
      state = { failuresSinceSuccess: 0, coolingUntil: 0 };
      states.set(key, state);
    }
    return state;
  }
  return {
    blockedUntil(key, at) {
      const state = states.get(key);
      if (state === void 0 || state.coolingUntil <= at) return null;
      return state.coolingUntil;
    },
    noteSuccess(key) {
      const state = stateOf(key);
      state.failuresSinceSuccess = 0;
      state.coolingUntil = 0;
    },
    noteFailure(key, at) {
      const state = stateOf(key);
      state.failuresSinceSuccess += 1;
      const backoffMs = Math.min(
        baseMs * 2 ** Math.min(state.failuresSinceSuccess - 1, 16),
        maxMs
      );
      state.coolingUntil = at + backoffMs;
      return state.coolingUntil;
    },
    view(key) {
      const state = states.get(key);
      return state === void 0 ? { failuresSinceSuccess: 0, coolingUntil: 0 } : { ...state };
    }
  };
}

// src/core/metrics.ts
var PRESSURE_THRESHOLDS = {
  /** 开放积压低于 10 张算轻松。 */
  backlogLightUnder: 10,
  /** 开放积压达到 30 张算吃紧。 */
  backlogTightFrom: 30,
  /** 近 30 天净流入 0 或更少算轻松。 */
  netFlowLightMax: 0,
  /** 近 30 天净流入达到 6 张算吃紧。 */
  netFlowTightFrom: 6,
  /** 阻塞占比低于 15% 算轻松。 */
  blockedRatioLightUnder: 0.15,
  /** 阻塞占比高于 35% 算吃紧。 */
  blockedRatioTightOver: 0.35,
  /** 陈旧率低于 20% 算轻松。 */
  staleRatioLightUnder: 0.2,
  /** 陈旧率高于 40% 算吃紧。 */
  staleRatioTightOver: 0.4,
  /** 停滞票 3 张及以下算轻松。 */
  stalledLightMax: 3,
  /** 停滞票达到 11 张算吃紧。 */
  stalledTightFrom: 11,
  /** 陈旧与流量指标的观察窗口（天），同时用于“陈旧票”的判定。 */
  windowDays: 30
};
var DAY_MS = 864e5;
var MAX_ATTENTION = 5;
function computeMetrics(input) {
  const { tickets, now } = input;
  const windowMs = PRESSURE_THRESHOLDS.windowDays * DAY_MS;
  const open = tickets.filter((ticket) => ticket.state === "open");
  const closed = tickets.filter((ticket) => ticket.state === "closed");
  const openBacklog = open.length;
  const readyCapacity = open.filter((ticket) => ticket.status === "ready").length;
  const blocked2 = open.filter((ticket) => ticket.status === "blocked").length;
  const blockedRatio = openBacklog === 0 ? 0 : blocked2 / openBacklog;
  const needsTriage = open.filter((ticket) => ticket.category === null).length;
  const stalled = open.filter((ticket) => ticket.status === "open").length;
  const staleTickets = input.timestamps ? open.filter((ticket) => olderThan(ticket.createdAt, now, windowMs)) : [];
  const staleCount = input.timestamps ? available(staleTickets.length) : unavailable("no-timestamps");
  const staleRatio = input.timestamps ? available(openBacklog === 0 ? 0 : staleTickets.length / openBacklog) : unavailable("no-timestamps");
  const oldestUpdateDays = input.timestamps ? available(oldestUpdateDaysOf(open, now)) : unavailable("no-timestamps");
  const openedLast30Days = input.timestamps ? available(countCreatedWithin(tickets, now, windowMs)) : unavailable("no-timestamps");
  const closedLast30Days = closedWithin(closed, input.timestamps, now, windowMs);
  const netFlow = flowOf(openedLast30Days, closedLast30Days);
  const longestBlockerChain = hasBlockerEdges(tickets) ? available(longestChain(open)) : unavailable("no-dependency-edges");
  const coverage = {
    // 已加载数与总数直接用快照字段，指标里只记样本是否被后端上限截断。
    truncated: input.total > tickets.length
  };
  const pressure = pressureOf({
    openBacklog,
    blockedRatio,
    netFlow,
    staleRatio,
    stalled,
    blockersFinalized: input.blockersFinalized
  });
  return {
    openBacklog,
    readyCapacity,
    blockedRatio,
    needsTriage,
    stalled,
    staleCount,
    staleRatio,
    oldestUpdateDays,
    longestBlockerChain,
    openedLast30Days,
    closedLast30Days,
    netFlow,
    coverage,
    pressure,
    attention: attentionOf(input, open, windowMs)
  };
}
function pressureOf(input) {
  const scale = scaleDimension(input.openBacklog, input.netFlow);
  const blocking = blockingDimension(input.blockedRatio, input.blockersFinalized);
  const freshness = freshnessDimension(input.staleRatio, input.stalled);
  const dimensions = [scale, blocking, freshness];
  const tiers = dimensions.flatMap((dimension) => dimension.tier === null ? [] : [dimension.tier]);
  return { tier: worstTier(tiers), dimensions };
}
function scaleDimension(openBacklog, netFlow) {
  const metrics = [
    { metric: "backlog", value: openBacklog, tier: tierByBacklog(openBacklog) }
  ];
  const gaps = [];
  if (netFlow.value === null) {
    gaps.push(netFlow.gap ?? "no-closed-time");
  } else {
    metrics.push({ metric: "netFlow", value: netFlow.value, tier: tierByNetFlow(netFlow.value) });
  }
  return dimensionReport("scale", metrics, gaps);
}
function blockingDimension(blockedRatio, blockersFinalized) {
  return dimensionReport(
    "blocking",
    [
      {
        metric: "blockedRatio",
        value: blockedRatio,
        tier: tierByRatio(
          blockedRatio,
          PRESSURE_THRESHOLDS.blockedRatioLightUnder,
          PRESSURE_THRESHOLDS.blockedRatioTightOver
        )
      }
    ],
    [],
    !blockersFinalized
  );
}
function freshnessDimension(staleRatio, stalled) {
  const stale = staleRatio.value;
  if (stale === null) {
    return {
      dimension: "freshness",
      tier: null,
      signals: [{ metric: "stalled", value: stalled }],
      triggers: [],
      gaps: [staleRatio.gap ?? "no-timestamps"],
      provisional: false
    };
  }
  return dimensionReport(
    "freshness",
    [
      {
        metric: "stalled",
        value: stalled,
        tier: tierByStalled(stalled)
      },
      {
        metric: "staleRatio",
        value: stale,
        tier: tierByRatio(
          stale,
          PRESSURE_THRESHOLDS.staleRatioLightUnder,
          PRESSURE_THRESHOLDS.staleRatioTightOver
        )
      }
    ],
    []
  );
}
function dimensionReport(dimension, metrics, gaps, provisional = false) {
  const tier = worstTier(metrics.map((metric) => metric.tier));
  return {
    dimension,
    tier,
    signals: metrics.map((metric) => ({ metric: metric.metric, value: metric.value })),
    // 轻松档意味着所有可用指标都在轻松范围，没有需要点名的触发项。
    triggers: tier === "light" ? [] : metrics.filter((metric) => metric.tier === tier).map((m) => m.metric),
    gaps,
    provisional
  };
}
function tierByBacklog(backlog) {
  if (backlog < PRESSURE_THRESHOLDS.backlogLightUnder) return "light";
  if (backlog < PRESSURE_THRESHOLDS.backlogTightFrom) return "normal";
  return "tight";
}
function tierByNetFlow(netFlow) {
  if (netFlow <= PRESSURE_THRESHOLDS.netFlowLightMax) return "light";
  if (netFlow < PRESSURE_THRESHOLDS.netFlowTightFrom) return "normal";
  return "tight";
}
function tierByRatio(value, lightUnder, tightOver) {
  if (value < lightUnder) return "light";
  if (value > tightOver) return "tight";
  return "normal";
}
function tierByStalled(stalled) {
  if (stalled <= PRESSURE_THRESHOLDS.stalledLightMax) return "light";
  if (stalled < PRESSURE_THRESHOLDS.stalledTightFrom) return "normal";
  return "tight";
}
var TIER_RANK = { light: 0, normal: 1, tight: 2 };
function worstTier(tiers) {
  let worst = "light";
  for (const tier of tiers) {
    if (TIER_RANK[tier] > TIER_RANK[worst]) worst = tier;
  }
  return worst;
}
function available(value) {
  return { value, gap: null };
}
function unavailable(gap) {
  return { value: null, gap };
}
function closedWithin(closed, timestamps, now, windowMs) {
  if (!timestamps) return unavailable("no-timestamps");
  let count = 0;
  for (const ticket of closed) {
    const closedAt = timestampOf(ticket.closedAt);
    if (closedAt === null) return unavailable("no-closed-time");
    if (now - closedAt <= windowMs) count += 1;
  }
  return available(count);
}
function flowOf(opened, closed) {
  if (opened.value !== null && closed.value !== null) {
    return available(opened.value - closed.value);
  }
  return unavailable(opened.gap ?? closed.gap ?? "no-closed-time");
}
function countCreatedWithin(tickets, now, windowMs) {
  let count = 0;
  for (const ticket of tickets) {
    const created = timestampOf(ticket.createdAt);
    if (created !== null && now - created <= windowMs) count += 1;
  }
  return count;
}
function oldestUpdateDaysOf(tickets, now) {
  let oldest = 0;
  for (const ticket of tickets) {
    const updated = timestampOf(ticket.updatedAt);
    if (updated !== null) oldest = Math.max(oldest, daysBetween(now, updated));
  }
  return oldest;
}
function daysBetween(now, timestamp2) {
  return Math.max(0, Math.floor((now - timestamp2) / DAY_MS));
}
function timestampOf(value) {
  if (value === void 0) return null;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? null : parsed;
}
function olderThan(value, now, windowMs) {
  const timestamp2 = timestampOf(value);
  return timestamp2 !== null && now - timestamp2 > windowMs;
}
function hasBlockerEdges(tickets) {
  return tickets.every((ticket) => ticket.blockedBy !== void 0);
}
function longestChain(open) {
  const byRef = new Map(open.map((ticket) => [ticket.ref, ticket]));
  const memo = /* @__PURE__ */ new Map();
  const depthOf = (ref, visiting) => {
    const cached = memo.get(ref);
    if (cached !== void 0) return cached;
    if (visiting.has(ref)) return 0;
    const ticket = byRef.get(ref);
    if (ticket === void 0) return 0;
    visiting.add(ref);
    let deepest = 0;
    for (const blockerRef of ticket.blockedBy ?? []) {
      if (!byRef.has(blockerRef)) continue;
      deepest = Math.max(deepest, depthOf(blockerRef, visiting));
    }
    visiting.delete(ref);
    const depth = deepest + 1;
    memo.set(ref, depth);
    return depth;
  };
  let longest = 0;
  for (const ticket of open) {
    const depth = depthOf(ticket.ref, /* @__PURE__ */ new Set());
    if (depth > 1) longest = Math.max(longest, depth);
  }
  return longest;
}
function attentionOf(input, open, windowMs) {
  const { now } = input;
  const items = [];
  const seen = /* @__PURE__ */ new Set();
  const push = (ticket, reason, evidence) => {
    if (items.length >= MAX_ATTENTION || seen.has(ticket.ref)) return;
    seen.add(ticket.ref);
    items.push({ ref: ticket.ref, title: ticket.title, reason, evidence });
  };
  const untriagedBugs = open.filter(
    (ticket) => ticket.category === "bug" && !ticket.labels.includes(input.labels.readyForAgent)
  ).sort(compareCreatedAsc);
  for (const ticket of untriagedBugs) push(ticket, "untriaged-bug", null);
  if (input.timestamps) {
    const stale = open.filter((ticket) => olderThan(ticket.updatedAt, now, windowMs)).sort(byUpdatedAsc);
    for (const ticket of stale) {
      push(ticket, "stale", daysBetween(now, timestampOf(ticket.updatedAt) ?? now));
    }
  }
  const blocking = open.filter((ticket) => ticket.openBlockers > 0).sort((left, right) => right.openBlockers - left.openBlockers || compareCreatedAsc(left, right));
  for (const ticket of blocking) {
    push(ticket, "most-blocking", ticket.openBlockers);
  }
  if (input.timestamps) {
    const stalled = open.filter((ticket) => ticket.status === "open").sort(compareCreatedAsc);
    for (const ticket of stalled) {
      push(ticket, "oldest-stalled", daysBetween(now, timestampOf(ticket.createdAt) ?? now));
    }
  }
  return items;
}
function byUpdatedAsc(left, right) {
  return (timestampOf(left.updatedAt) ?? 0) - (timestampOf(right.updatedAt) ?? 0);
}
function compareCreatedAsc(left, right) {
  return (timestampOf(left.createdAt) ?? 0) - (timestampOf(right.createdAt) ?? 0);
}

// src/worker/snapshot-library.ts
async function readStored(deps, key) {
  if (deps.store === void 0) return void 0;
  try {
    return await deps.store.read(key);
  } catch {
    return void 0;
  }
}
async function readStoredFor(deps, scopeRoot, workspaceRoot) {
  const keys = scopedKeysOf(scopeRoot, workspaceRoot);
  for (const key of keys) {
    const entry = await readStored(deps, key);
    if (entry === void 0) continue;
    if (!belongsToWorkspace(entry.backend, entry.workspaceRoot, workspaceRoot)) continue;
    return { key, entry };
  }
  return void 0;
}
function belongsToWorkspace(backend, entryWorkspaceRoot, workspaceRoot) {
  return backend !== "markdown" || entryWorkspaceRoot === workspaceRoot;
}
async function removeStored(deps, key) {
  if (deps.store === void 0) return;
  try {
    await deps.store.remove(key);
  } catch {
  }
}
async function writeStored(deps, scopeRoot, workspaceRoot, resolved2, raw, metrics) {
  const store = deps.store;
  if (store === void 0) return void 0;
  const entry = {
    version: SNAPSHOT_STORE_VERSION,
    scopeRoot,
    workspaceRoot,
    backend: resolved2.kind,
    repository: raw.repository,
    repositoryKey: repositoryKey(resolved2.kind, resolved2.address),
    repositoryHost: resolved2.kind === "markdown" ? null : resolved2.address?.host ?? null,
    fetchedAt: raw.fetchedAt,
    viewer: raw.viewer,
    total: raw.total,
    ...raw.nextCursor === void 0 ? {} : { nextCursor: raw.nextCursor },
    tickets: raw.tickets,
    hierarchy: raw.hierarchy,
    revision: raw.revision,
    metrics
  };
  try {
    return await store.write(entry);
  } catch (error) {
    deps.log("warn", LOG_EVENTS.snapshot, {
      result: "error",
      backend: resolved2.kind,
      stage: SNAPSHOT_STAGES.list,
      code: ERROR_CODES.internal,
      ...error instanceof Error ? { reason: error.message } : {}
    });
    return void 0;
  }
}
function buildStoredSnapshot(deps, stored, state) {
  const raw = rawOf(stored);
  const tickets = withSkillActions(classifyTickets(raw.tickets, deps.labels), deps.labels);
  const metrics = stored.metrics ?? metricsOf(deps, stored.backend, raw, tickets, false);
  return {
    backend: stored.backend,
    repository: raw.repository,
    repositoryHost: stored.repositoryHost,
    fetchedAt: raw.fetchedAt,
    viewer: raw.viewer,
    loaded: tickets.length,
    total: raw.total,
    hasMore: raw.nextCursor !== void 0,
    hierarchy: stored.hierarchy,
    blockersFinalized: false,
    metrics,
    source: "cache",
    stale: state.stale,
    refreshError: state.refreshError,
    revision: stored.revision?.id ?? null,
    storeRevision: stored.storeRevision,
    tickets: ticketSnapshotsOf(tickets)
  };
}
function ticketSnapshotsOf(tickets) {
  return tickets.map((ticket) => ({
    ref: ticket.ref,
    number: ticket.number,
    title: ticket.title,
    state: ticket.state,
    category: ticket.category,
    status: ticket.status,
    labels: ticket.labels,
    author: ticket.author,
    assignees: ticket.assignees,
    skillAction: ticket.skillAction,
    skillActionReason: ticket.skillActionReason,
    createdAt: ticket.createdAt,
    updatedAt: ticket.updatedAt,
    openBlockers: ticket.openBlockers,
    ...ticket.closedAt === void 0 ? {} : { closedAt: ticket.closedAt },
    ...ticket.blockedBy === void 0 ? {} : { blockedBy: ticket.blockedBy },
    ...ticket.parent === void 0 ? {} : { parent: ticket.parent },
    ...ticket.excerpt === void 0 ? {} : { excerpt: ticket.excerpt },
    ...ticket.commentCount === void 0 ? {} : { commentCount: ticket.commentCount },
    ...ticket.url === void 0 ? {} : { url: ticket.url }
  }));
}
function storedEntry(stored, resolved2, snapshot) {
  return {
    kind: stored.backend,
    scopeRoot: stored.scopeRoot,
    workspaceRoot: stored.workspaceRoot,
    repositoryKey: stored.repositoryKey,
    repositoryHost: stored.repositoryHost,
    raw: rawOf(stored),
    snapshot,
    resolver: resolved2?.tracker.resolveBlockers ?? null,
    // 从库里恢复时不知道上次增量只补了哪些票：按全部开放票补齐。
    blockerTargets: null,
    pending: null
  };
}
async function cacheInfo(deps, cache, params) {
  const store = deps.store;
  if (store === void 0) {
    return {
      ok: true,
      result: { location: "\u672A\u542F\u7528\u672C\u5730\u5FEB\u7167\u5E93", entries: 0, lastWrittenAt: null, cleared: 0 }
    };
  }
  if (!isClearRequest(params)) {
    const entries = await store.list();
    return {
      ok: true,
      result: {
        location: store.location(),
        entries: entries.length,
        lastWrittenAt: latestWrite(entries),
        cleared: 0
      }
    };
  }
  if (readConfirm(params) !== SNAPSHOT_CLEAR_CONFIRMATION) {
    return {
      ok: false,
      error: { code: ERROR_CODES.invalidParams, message: "\u6E05\u7A7A\u672C\u5730\u5FEB\u7167\u5E93\u9700\u8981\u786E\u8BA4\u8BCD\u3002" }
    };
  }
  const cleared = await store.clear();
  cache.clear();
  return {
    ok: true,
    result: { location: store.location(), entries: 0, lastWrittenAt: null, cleared }
  };
}
function metricsOf(deps, kind, raw, tickets, blockersFinalized) {
  return computeMetrics({
    tickets,
    total: raw.total,
    now: raw.fetchedAt,
    timestamps: kind !== "markdown",
    blockersFinalized,
    labels: deps.labels
  });
}
function repositoryKey(kind, address) {
  if (address === void 0) return kind;
  return `${kind}@${address.host}/${address.path}`;
}
function rawOf(stored) {
  return {
    repository: stored.repository,
    fetchedAt: stored.fetchedAt,
    loaded: stored.tickets.length,
    total: stored.total,
    tickets: stored.tickets,
    viewer: stored.viewer,
    hierarchy: stored.hierarchy,
    revision: stored.revision,
    ...stored.nextCursor === void 0 ? {} : { nextCursor: stored.nextCursor }
  };
}
function isClearRequest(params) {
  return isRecord(params) && params.clear === true;
}
function readConfirm(params) {
  if (!isRecord(params)) return void 0;
  return typeof params.confirm === "string" ? params.confirm : void 0;
}
function latestWrite(entries) {
  let latest = null;
  for (const entry of entries) {
    if (latest === null || entry.fetchedAt > latest) latest = entry.fetchedAt;
  }
  return latest;
}

// src/worker/snapshot-service.ts
var INCREMENTAL_OVERLAP_MS = 6e4;
function createSnapshotService(deps) {
  const cache = /* @__PURE__ */ new Map();
  const loading = /* @__PURE__ */ new Map();
  const paging = /* @__PURE__ */ new Map();
  const refreshing = /* @__PURE__ */ new Map();
  const guard = createRefreshGuard();
  return {
    async handle(method, params) {
      if (!isSnapshotMethod(method)) {
        return failure4(ERROR_CODES.unknownMethod, `\u672A\u77E5\u65B9\u6CD5\uFF1A${method}`);
      }
      const workspaceRoot = readWorkspaceRoot2(params);
      if (workspaceRoot === void 0) {
        return failure4(ERROR_CODES.invalidParams, "\u7F3A\u5C11\u975E\u7A7A\u7684 workspaceRoot \u53C2\u6570\u3002");
      }
      const target = { scopeRoot: await scopeOf(deps, workspaceRoot), workspaceRoot };
      if (method === RPC_METHODS.snapshotGet) {
        return getSnapshot(deps, cache, loading, target);
      }
      if (method === RPC_METHODS.snapshotResolveBlockers) {
        return resolveBlockers(deps, cache, loading, target);
      }
      if (method === RPC_METHODS.snapshotLoadMore) {
        return loadMore(deps, cache, loading, paging, target, guard);
      }
      const request = readRefreshRequest(params);
      const flightKey = refreshKey(target, request);
      const running = refreshing.get(flightKey);
      if (running !== void 0) return running;
      const task = refreshSnapshot(deps, cache, target, request, guard);
      refreshing.set(flightKey, task);
      const clear = () => {
        if (refreshing.get(flightKey) === task) refreshing.delete(flightKey);
      };
      void task.then(clear, clear);
      return task;
    },
    cache(params) {
      if (readWorkspaceRoot2(params) === void 0) {
        return Promise.resolve({
          ok: false,
          error: { code: ERROR_CODES.invalidParams, message: "\u7F3A\u5C11\u975E\u7A7A\u7684 workspaceRoot \u53C2\u6570\u3002" }
        });
      }
      return cacheInfo(deps, cache, params);
    }
  };
}
function isSnapshotMethod(method) {
  return method === RPC_METHODS.snapshotGet || method === RPC_METHODS.snapshotRefresh || method === RPC_METHODS.snapshotLoadMore || method === RPC_METHODS.snapshotResolveBlockers;
}
async function scopeOf(deps, workspaceRoot) {
  try {
    return await deps.scope(workspaceRoot);
  } catch {
    return workspaceRoot;
  }
}
function memoryKeyOf(target, kind) {
  return storeKeyOf(kind, target.scopeRoot, target.workspaceRoot);
}
function cachedWorkspace(cache, target) {
  for (const key of scopedKeysOf(target.scopeRoot, target.workspaceRoot)) {
    const entry = cache.get(key);
    if (entry === void 0) continue;
    if (!belongsToWorkspace(entry.kind, entry.workspaceRoot, target.workspaceRoot)) continue;
    return entry;
  }
  return void 0;
}
function getSnapshot(deps, cache, loading, target) {
  const cached = cachedWorkspace(cache, target);
  if (cached !== void 0) return Promise.resolve({ ok: true, result: cached.snapshot });
  return loadWorkspace(deps, cache, loading, target);
}
function loadWorkspace(deps, cache, loading, target) {
  const shared = singleFlight(loading, target.scopeRoot, () => readWorkspace(deps, cache, target));
  return shared.then(async (result) => {
    const cached = cachedWorkspace(cache, target);
    if (cached !== void 0) return { ok: true, result: cached.snapshot };
    if (result.ok && result.result.backend === "markdown") {
      return await readWorkspace(deps, cache, target);
    }
    return result;
  });
}
function singleFlight(flights, key, start) {
  const running = flights.get(key);
  if (running !== void 0) return running;
  const task = start();
  flights.set(key, task);
  void task.then(
    () => {
      flights.delete(key);
    },
    () => {
      flights.delete(key);
    }
  );
  return task;
}
async function readWorkspace(deps, cache, target) {
  const hit = await readStoredFor(deps, target.scopeRoot, target.workspaceRoot);
  if (hit !== void 0) {
    const served = await serveStored(deps, cache, target, hit);
    if (served !== void 0) return served;
  }
  return fetchAndCache(deps, cache, target);
}
async function serveStored(deps, cache, target, hit) {
  const stored = hit.entry;
  if (stored.tickets.length > stored.total) {
    await removeStored(deps, hit.key);
    return void 0;
  }
  let resolved2;
  try {
    resolved2 = await deps.resolve(target.workspaceRoot);
  } catch (error) {
    const mapped = mapError(error);
    const snapshot2 = buildStoredSnapshot(deps, stored, {
      stale: true,
      refreshError: { code: mapped.code, message: mapped.message }
    });
    cache.set(hit.key, storedEntry(stored, null, snapshot2));
    return { ok: true, result: snapshot2 };
  }
  if (repositoryKey(resolved2.kind, resolved2.address) !== stored.repositoryKey) {
    await removeStored(deps, hit.key);
    return void 0;
  }
  const snapshot = buildStoredSnapshot(deps, stored, { stale: true, refreshError: null });
  cache.set(hit.key, storedEntry(stored, resolved2, snapshot));
  return { ok: true, result: snapshot };
}
function readRefreshRequest(params) {
  const full = isRecord(params) && params.full === true;
  const rawStoreRevision = isRecord(params) ? params.storeRevision : void 0;
  const storeRevision = typeof rawStoreRevision === "number" && Number.isInteger(rawStoreRevision) && rawStoreRevision >= 0 ? rawStoreRevision : void 0;
  return { full, storeRevision };
}
function refreshKey(target, request) {
  return [
    target.scopeRoot,
    target.workspaceRoot,
    request.full ? "full" : "incremental",
    request.storeRevision ?? "none"
  ].join("\0");
}
async function refreshSnapshot(deps, cache, target, request, guard) {
  const startedAt = deps.now();
  if (!request.full) {
    const cooling = coolingReject(deps, cache, target, guard, startedAt);
    if (cooling !== null) return cooling;
  }
  const failWith = async (mapped) => {
    guard.noteFailure(target.workspaceRoot, startedAt);
    return asFull(await keepOldSnapshot(deps, cache, target, mapped, startedAt));
  };
  let resolved2;
  try {
    resolved2 = await deps.resolve(target.workspaceRoot);
  } catch (error) {
    return await failWith(mapError(error));
  }
  const hit = await readStoredFor(deps, target.scopeRoot, target.workspaceRoot);
  const base = hit?.entry.repositoryKey === repositoryKey(resolved2.kind, resolved2.address) ? hit.entry : void 0;
  const tracker = resolved2.tracker;
  const extendable = base === void 0 || base.nextCursor !== void 0 || base.total <= base.tickets.length;
  if (base !== void 0 && !request.full && extendable && tracker.fetchChanges !== void 0 && !needsUrlBackfill(resolved2, base)) {
    const merged = await mergeIncremental(
      deps,
      cache,
      target,
      resolved2,
      base,
      request,
      startedAt,
      guard
    );
    if (merged !== void 0) return merged;
  }
  try {
    const raw = withViewerFallback(await tracker.fetchSnapshot(target.workspaceRoot), base?.viewer);
    if (base !== void 0 && !ticketsDiffer(base, raw)) {
      return await respondUnchanged(
        deps,
        cache,
        target,
        resolved2,
        base,
        raw,
        request.storeRevision,
        startedAt,
        guard
      );
    }
    const published = await publish(deps, cache, target, resolved2, raw, startedAt, "full");
    if (!published.ok) {
      guard.noteFailure(target.workspaceRoot, deps.now());
      return asFull(published);
    }
    guard.noteSuccess(target.workspaceRoot);
    return await shapeRefresh(deps, target, resolved2, published.result, request.storeRevision);
  } catch (error) {
    return await failWith(mapError(error));
  }
}
function coolingReject(deps, cache, target, guard, startedAt) {
  const coolingUntil = guard.blockedUntil(target.workspaceRoot, startedAt);
  if (coolingUntil === null) return null;
  return keepOldSnapshot(
    deps,
    cache,
    target,
    {
      code: ERROR_CODES.fetchFailed,
      message: "\u5237\u65B0\u5DF2\u6682\u505C\uFF1A\u8FDE\u7EED\u5931\u8D25\u540E\u6B63\u5728\u9000\u907F\uFF0C\u7A0D\u540E\u4F1A\u81EA\u52A8\u6062\u590D\uFF0C\u663E\u793A\u7684\u662F\u672C\u5730\u7F13\u5B58\u3002"
    },
    startedAt
  ).then(asFull);
}
function asFull(result) {
  if (!result.ok) return result;
  return { ok: true, result: { kind: "snapshot", snapshot: result.result } };
}
function needsUrlBackfill(resolved2, base) {
  if (resolved2.kind === "markdown") return false;
  return base.tickets.some((ticket) => ticket.url === void 0);
}
async function mergeIncremental(deps, cache, target, resolved2, base, request, startedAt, guard) {
  const tracker = resolved2.tracker;
  if (tracker.fetchChanges === void 0) return void 0;
  let changes;
  try {
    changes = await tracker.fetchChanges(
      target.workspaceRoot,
      base.fetchedAt - INCREMENTAL_OVERLAP_MS
    );
  } catch (error) {
    guard.noteFailure(target.workspaceRoot, startedAt);
    return asFull(await keepOldSnapshot(deps, cache, target, mapError(error), startedAt));
  }
  if (changes.revision === null) {
    logIncrementalFallback(deps, resolved2.kind, "invalid-revision", startedAt);
    return void 0;
  }
  if (changes.truncated) {
    logIncrementalFallback(deps, resolved2.kind, "truncated", startedAt);
    return void 0;
  }
  if (changes.hierarchy !== base.hierarchy) {
    logIncrementalFallback(deps, resolved2.kind, "hierarchy", startedAt);
    return void 0;
  }
  const total = changes.revision.total;
  if (changes.total !== void 0 && changes.total !== total) {
    logIncrementalFallback(deps, resolved2.kind, "invalid-total", startedAt);
    return void 0;
  }
  if (total !== base.total) {
    logIncrementalFallback(deps, resolved2.kind, "total", startedAt);
    return void 0;
  }
  const merged = mergeTickets(base.tickets, changes.tickets);
  if (merged.length > total) {
    logIncrementalFallback(deps, resolved2.kind, "drift", startedAt);
    return void 0;
  }
  const nextCursor = base.nextCursor;
  const raw = {
    repository: base.repository,
    fetchedAt: deps.now(),
    loaded: merged.length,
    total,
    tickets: merged,
    // 增量没查身份时沿用基准数据里的；查了但没识别出来则按 null 记。
    viewer: changes.viewer === void 0 ? base.viewer : changes.viewer,
    hierarchy: changes.hierarchy,
    revision: changes.revision,
    // 游标仍指向已加载窗口之后的第一张；窗口大小由已加载数表达。
    ...nextCursor === void 0 ? {} : { nextCursor }
  };
  if (!ticketsDiffer(base, raw)) {
    return await respondUnchanged(
      deps,
      cache,
      target,
      resolved2,
      base,
      raw,
      request.storeRevision,
      startedAt,
      guard
    );
  }
  const cachedBefore = cachedWorkspace(cache, target);
  const previouslyUnfinalized = cachedBefore === void 0 || !cachedBefore.snapshot.blockersFinalized;
  const changedOpenRefs = changes.tickets.filter((ticket) => ticket.state === "open").map((ticket) => ticket.ref);
  const published = await publish(
    deps,
    cache,
    target,
    resolved2,
    raw,
    startedAt,
    "incremental",
    previouslyUnfinalized || changes.tickets.length === 0 ? void 0 : changedOpenRefs
  );
  if (!published.ok) {
    guard.noteFailure(target.workspaceRoot, deps.now());
    return asFull(published);
  }
  guard.noteSuccess(target.workspaceRoot);
  return await shapeRefresh(deps, target, resolved2, published.result, request.storeRevision);
}
async function respondUnchanged(deps, cache, target, resolved2, base, raw, storeRevision, startedAt, guard) {
  if (storeRevision !== void 0 && storeRevision === base.storeRevision) {
    const revision = raw.revision?.id ?? base.revision?.id ?? null;
    const checkedAt = deps.now();
    const cached = cachedWorkspace(cache, target);
    if (cached !== void 0 && cached.repositoryKey === base.repositoryKey) {
      cached.snapshot = {
        ...cached.snapshot,
        source: "live",
        stale: false,
        refreshError: null,
        fetchedAt: checkedAt,
        revision
      };
    } else {
      const published2 = await publish(deps, cache, target, resolved2, raw, startedAt, "full", void 0, {
        skipWrite: true,
        versionFallback: base.storeRevision
      });
      if (!published2.ok) {
        guard.noteFailure(target.workspaceRoot, deps.now());
        return asFull(published2);
      }
    }
    guard.noteSuccess(target.workspaceRoot);
    return {
      ok: true,
      result: {
        kind: "not-modified",
        revision,
        storeRevision: base.storeRevision,
        fetchedAt: checkedAt
      }
    };
  }
  const published = await publish(deps, cache, target, resolved2, raw, startedAt, "full", void 0, {
    skipWrite: true,
    versionFallback: base.storeRevision
  });
  if (!published.ok) {
    guard.noteFailure(target.workspaceRoot, deps.now());
    return asFull(published);
  }
  guard.noteSuccess(target.workspaceRoot);
  return await shapeRefresh(deps, target, resolved2, published.result, storeRevision);
}
async function shapeRefresh(deps, target, resolved2, snapshot, storeRevision) {
  const delta = await deltaSince(deps, target, resolved2, snapshot, storeRevision);
  if (delta === void 0) {
    return { ok: true, result: { kind: "snapshot", snapshot } };
  }
  return { ok: true, result: delta };
}
function ticketsDiffer(base, raw) {
  if (base.total !== raw.total || base.viewer !== raw.viewer || base.hierarchy !== raw.hierarchy || base.nextCursor !== raw.nextCursor) {
    return true;
  }
  return JSON.stringify(base.tickets) !== JSON.stringify(raw.tickets);
}
function logIncrementalFallback(deps, backend, reason, startedAt) {
  deps.log("warn", LOG_EVENTS.snapshot, {
    result: "fallback",
    backend,
    stage: SNAPSHOT_STAGES.list,
    reason,
    durationMs: Math.max(0, deps.now() - startedAt)
  });
}
async function deltaSince(deps, target, resolved2, snapshot, baseline) {
  if (baseline === void 0 || deps.store === void 0) return void 0;
  if (baseline >= snapshot.storeRevision) return void 0;
  const key = storeKeyOf(resolved2.kind, target.scopeRoot, target.workspaceRoot);
  let changes;
  try {
    changes = await deps.store.changesSince(key, baseline);
  } catch {
    return void 0;
  }
  if (changes === void 0 || changes.revision !== snapshot.storeRevision) return void 0;
  const changed2 = withSkillActions(
    classifyTickets(changes.tickets, deps.labels),
    deps.labels
  );
  return {
    kind: "delta",
    backend: snapshot.backend,
    repository: snapshot.repository,
    repositoryHost: snapshot.repositoryHost,
    revision: snapshot.revision,
    storeRevision: snapshot.storeRevision,
    fetchedAt: snapshot.fetchedAt,
    viewer: snapshot.viewer,
    loaded: snapshot.loaded,
    total: snapshot.total,
    hasMore: snapshot.hasMore,
    hierarchy: snapshot.hierarchy,
    metrics: snapshot.metrics,
    blockersFinalized: snapshot.blockersFinalized,
    source: snapshot.source,
    stale: snapshot.stale,
    refreshError: snapshot.refreshError,
    changed: ticketSnapshotsOf(changed2),
    removed: changes.removed
  };
}
function loadMore(deps, cache, loading, paging, target, guard) {
  return singleFlight(
    paging,
    target.workspaceRoot,
    () => appendPage(deps, cache, loading, target, guard)
  );
}
async function appendPage(deps, cache, loading, target, guard) {
  const startedAt = deps.now();
  let entry = cachedWorkspace(cache, target);
  if (entry === void 0) {
    const loaded = await loadWorkspace(deps, cache, loading, target);
    if (!loaded.ok) return loaded;
    entry = cachedWorkspace(cache, target);
    if (entry === void 0) return loaded;
  }
  const cursor = entry.raw.nextCursor;
  if (cursor === void 0) return { ok: true, result: entry.snapshot };
  let resolved2;
  try {
    resolved2 = await deps.resolve(target.workspaceRoot);
  } catch (error) {
    return await keepOldSnapshot(deps, cache, target, mapError(error), startedAt);
  }
  if (repositoryKey(resolved2.kind, resolved2.address) !== entry.repositoryKey) {
    const refreshed = await refreshSnapshot(
      deps,
      cache,
      target,
      { full: true, storeRevision: void 0 },
      guard
    );
    if (!refreshed.ok) return refreshed;
    if (refreshed.result.kind !== "snapshot") {
      return failure4(ERROR_CODES.internal, "\u5168\u91CF\u5237\u65B0\u6CA1\u6709\u8FD4\u56DE\u6574\u4EFD\u5FEB\u7167\u3002");
    }
    return { ok: true, result: refreshed.result.snapshot };
  }
  let page;
  try {
    page = await resolved2.tracker.fetchSnapshot(target.workspaceRoot, { cursor });
  } catch (error) {
    return await keepOldSnapshot(deps, cache, target, mapError(error), startedAt);
  }
  const key = storeKeyOf(entry.kind, entry.scopeRoot, entry.workspaceRoot);
  if (cache.get(key) !== entry) {
    const current = cache.get(key);
    if (current === void 0) {
      return failure4(ERROR_CODES.internal, "\u52A0\u8F7D\u66F4\u591A\u65F6\u7F13\u5B58\u88AB\u6E05\u7A7A\uFF0C\u8BF7\u91CD\u65B0\u8BFB\u53D6\u5DE5\u5355\u3002");
    }
    return { ok: true, result: current.snapshot };
  }
  const merged = mergeTickets(entry.raw.tickets, page.tickets);
  const nextCursor = page.nextCursor === cursor ? void 0 : page.nextCursor;
  const raw = {
    repository: entry.raw.repository,
    fetchedAt: deps.now(),
    loaded: merged.length,
    total: page.total,
    tickets: merged,
    // 扩窗响应没带身份时沿用当前已知身份，不因为翻页把筛选行清掉。
    viewer: withViewerFallback(page, entry.raw.viewer).viewer,
    // 父子能力属于整份快照；追加一页不改变它的来源。
    hierarchy: entry.raw.hierarchy,
    // 扩窗后仍是同一份列表；响应带版本时以它为准，否则沿用当前版本。
    revision: page.revision ?? entry.raw.revision,
    ...nextCursor === void 0 ? {} : { nextCursor }
  };
  return await publish(deps, cache, target, resolved2, raw, startedAt, "more");
}
function withViewerFallback(raw, previous) {
  if (raw.viewer !== null || previous === null || previous === void 0) return raw;
  return { ...raw, viewer: previous };
}
async function fetchAndCache(deps, cache, target) {
  const startedAt = deps.now();
  let kind;
  try {
    const resolved2 = await deps.resolve(target.workspaceRoot);
    kind = resolved2.kind;
    const raw = await resolved2.tracker.fetchSnapshot(target.workspaceRoot);
    return await publish(deps, cache, target, resolved2, raw, startedAt, "full");
  } catch (error) {
    const mapped = mapError(error);
    deps.log("warn", LOG_EVENTS.snapshot, {
      result: "error",
      ...kind === void 0 ? {} : { backend: kind },
      stage: SNAPSHOT_STAGES.list,
      code: mapped.code,
      durationMs: Math.max(0, deps.now() - startedAt)
    });
    return failure4(mapped.code, mapped.message);
  }
}
async function publish(deps, cache, target, resolved2, raw, startedAt, mode, blockerTargets, options) {
  const tickets = withSkillActions(classifyTickets(raw.tickets, deps.labels), deps.labels);
  const resolver = resolved2.tracker.resolveBlockers ?? null;
  const repositoryHost = resolved2.kind === "markdown" ? null : resolved2.address?.host ?? null;
  const scope = blockerTargets === void 0 ? null : new Set(blockerTargets);
  const pendingBlockerRefs = tickets.filter((ticket) => ticket.state === "open" && (scope === null || scope.has(ticket.ref))).map((ticket) => ticket.ref);
  const finalized = resolver === null || pendingBlockerRefs.length === 0;
  const metrics = metricsOf(deps, resolved2.kind, raw, tickets, finalized);
  const storeRevision = options?.skipWrite === true ? options.versionFallback ?? 0 : await writeStored(
    deps,
    target.scopeRoot,
    target.workspaceRoot,
    resolved2,
    raw,
    metrics
  ) ?? 0;
  const snapshot = buildSnapshot(
    resolved2.kind,
    repositoryHost,
    raw,
    tickets,
    finalized,
    metrics,
    "live",
    false,
    null,
    storeRevision
  );
  cache.set(memoryKeyOf(target, resolved2.kind), {
    kind: resolved2.kind,
    scopeRoot: target.scopeRoot,
    workspaceRoot: target.workspaceRoot,
    repositoryKey: repositoryKey(resolved2.kind, resolved2.address),
    repositoryHost,
    raw,
    snapshot,
    resolver,
    blockerTargets: pendingBlockerRefs,
    pending: null
  });
  if (options?.skipWrite !== true) {
    deps.log("info", LOG_EVENTS.snapshot, {
      result: "ok",
      backend: resolved2.kind,
      stage: SNAPSHOT_STAGES.list,
      durationMs: Math.max(0, deps.now() - startedAt),
      repository: snapshot.repository,
      loaded: snapshot.loaded,
      total: snapshot.total,
      mode
    });
  }
  return { ok: true, result: snapshot };
}
async function keepOldSnapshot(deps, cache, target, mapped, startedAt) {
  const refreshError = { code: mapped.code, message: mapped.message };
  const cached = cachedWorkspace(cache, target);
  if (cached !== void 0) {
    const snapshot2 = { ...cached.snapshot, stale: true, refreshError };
    cached.snapshot = snapshot2;
    deps.log("warn", LOG_EVENTS.snapshot, {
      result: "error",
      backend: cached.kind,
      stage: SNAPSHOT_STAGES.list,
      code: mapped.code,
      durationMs: Math.max(0, deps.now() - startedAt)
    });
    return { ok: true, result: snapshot2 };
  }
  const hit = await readStoredFor(deps, target.scopeRoot, target.workspaceRoot);
  if (hit === void 0) return failure4(mapped.code, mapped.message);
  const snapshot = buildStoredSnapshot(deps, hit.entry, { stale: true, refreshError });
  cache.set(hit.key, storedEntry(hit.entry, null, snapshot));
  deps.log("warn", LOG_EVENTS.snapshot, {
    result: "error",
    backend: hit.entry.backend,
    stage: SNAPSHOT_STAGES.list,
    code: mapped.code,
    durationMs: Math.max(0, deps.now() - startedAt)
  });
  return { ok: true, result: snapshot };
}
function resolveBlockers(deps, cache, loading, target) {
  const cached = cachedWorkspace(cache, target);
  if (cached !== void 0) return resolveCached(deps, cache, target, cached);
  return loadWorkspace(deps, cache, loading, target).then((result) => {
    if (!result.ok) return result;
    const entry = cachedWorkspace(cache, target);
    return entry === void 0 ? result : resolveCached(deps, cache, target, entry);
  });
}
function resolveCached(deps, cache, target, entry) {
  if (entry.snapshot.blockersFinalized || entry.resolver === null) {
    return Promise.resolve({ ok: true, result: entry.snapshot });
  }
  if (entry.pending !== null) return entry.pending;
  const task = finalize(deps, cache, target, entry, entry.resolver);
  entry.pending = task;
  return task;
}
async function finalize(deps, cache, target, entry, resolver) {
  const startedAt = deps.now();
  const wanted = entry.blockerTargets === null ? null : new Set(entry.blockerTargets);
  const targets = entry.snapshot.tickets.filter((ticket) => ticket.state === "open" && (wanted === null || wanted.has(ticket.ref))).map((ticket) => ({ ref: ticket.ref, number: ticket.number }));
  let settled;
  let failure7 = null;
  try {
    const native = await resolver(target.workspaceRoot, targets);
    const tickets = withSkillActions(
      classifyTickets(mergeNativeBlockers(entry.raw.tickets, native), deps.labels),
      deps.labels
    );
    const metrics = metricsOf(deps, entry.kind, entry.raw, tickets, true);
    settled = {
      ...buildSnapshot(
        entry.kind,
        entry.repositoryHost,
        entry.raw,
        tickets,
        true,
        metrics,
        entry.snapshot.source,
        entry.snapshot.stale,
        entry.snapshot.refreshError,
        entry.snapshot.storeRevision
      ),
      fetchedAt: entry.snapshot.fetchedAt,
      revision: entry.snapshot.revision
    };
  } catch (error) {
    failure7 = mapError(error);
    settled = { ...entry.snapshot, blockersFinalized: true };
  }
  const key = storeKeyOf(entry.kind, entry.scopeRoot, entry.workspaceRoot);
  const stale = cache.get(key) !== entry;
  if (!stale) {
    entry.snapshot = settled;
    entry.pending = null;
  }
  deps.log(failure7 === null ? "info" : "warn", LOG_EVENTS.snapshot, {
    result: failure7 === null ? "ok" : "error",
    backend: entry.kind,
    stage: SNAPSHOT_STAGES.blockers,
    ...failure7 === null ? {} : { code: failure7.code },
    durationMs: Math.max(0, deps.now() - startedAt),
    ...stale ? { stale: true } : {}
  });
  return { ok: true, result: settled };
}
function buildSnapshot(kind, repositoryHost, raw, tickets, blockersFinalized, metrics, source, stale, refreshError, storeRevision) {
  return {
    backend: kind,
    repository: raw.repository,
    repositoryHost,
    fetchedAt: raw.fetchedAt,
    viewer: raw.viewer,
    loaded: tickets.length,
    total: raw.total,
    hasMore: raw.nextCursor !== void 0,
    hierarchy: raw.hierarchy,
    blockersFinalized,
    metrics,
    source,
    stale,
    refreshError,
    revision: raw.revision?.id ?? null,
    storeRevision,
    tickets: ticketSnapshotsOf(tickets)
  };
}
function mapError(error) {
  if (error instanceof TrackerError) {
    return { code: error.code, message: error.message };
  }
  return { code: ERROR_CODES.internal, message: "\u8BFB\u53D6\u5DE5\u5355\u65F6\u53D1\u751F\u672A\u9884\u671F\u7684\u9519\u8BEF\u3002" };
}
function failure4(code, message) {
  return { ok: false, error: { code, message } };
}

// src/protocol/backend.ts
var BACKEND_LABELS = {
  github: "GitHub",
  gitlab: "GitLab",
  gitea: "Gitea",
  markdown: "\u672C\u5730"
};

// src/worker/ticket-service.ts
var PATCH_KEYS = {
  labels: true,
  assignees: true,
  assignSelf: true,
  state: true
};
function createTicketService(deps) {
  return {
    handle(method, params) {
      if (method === RPC_METHODS.ticketGet) return getDetail(deps, params);
      if (method === RPC_METHODS.ticketUpdate) return update(deps, params);
      if (method === RPC_METHODS.ticketOptions) return readOptions(deps, params);
      if (method === RPC_METHODS.ticketDelete) return remove(deps, params);
      return Promise.resolve(failure5(ERROR_CODES.unknownMethod, `\u672A\u77E5\u65B9\u6CD5\uFF1A${method}`));
    }
  };
}
async function getDetail(deps, params) {
  const target = readTicketParams(params);
  if (target === void 0) {
    return failure5(ERROR_CODES.invalidParams, "\u7F3A\u5C11 workspaceRoot\u3001ref \u6216 number \u53C2\u6570\u3002");
  }
  const startedAt = deps.now();
  let kind;
  try {
    const resolved2 = await deps.resolve(target.workspaceRoot);
    kind = resolved2.kind;
    const fetchDetail = resolved2.tracker.fetchDetail;
    if (fetchDetail === void 0) {
      return unsupported(kind, "\u8BFB\u53D6\u5DE5\u5355\u8BE6\u60C5");
    }
    const [detail, canDelete] = await Promise.all([
      fetchDetail(target.workspaceRoot, referenceOf(target)),
      readCanDelete(resolved2.tracker, target.workspaceRoot)
    ]);
    logResult(deps, "info", kind, "get", startedAt);
    return { ok: true, result: withCapabilities(kind, resolved2.tracker, detail, canDelete) };
  } catch (error) {
    const mapped = mapError2(error);
    logResult(deps, "warn", kind, "get", startedAt, mapped.code);
    return failure5(mapped.code, mapped.message);
  }
}
async function update(deps, params) {
  const target = readTicketParams(params);
  if (target === void 0) {
    return failure5(ERROR_CODES.invalidParams, "\u7F3A\u5C11 workspaceRoot\u3001ref \u6216 number \u53C2\u6570\u3002");
  }
  const patch = readPatch(readField(params, "patch"));
  if (patch === void 0) {
    return failure5(ERROR_CODES.invalidParams, "patch \u5F62\u72B6\u4E0D\u6B63\u786E\uFF1A\u9700\u8981\u81F3\u5C11\u4E00\u9879\u5DF2\u77E5\u5C5E\u6027\u3002");
  }
  const startedAt = deps.now();
  let kind;
  try {
    const resolved2 = await deps.resolve(target.workspaceRoot);
    kind = resolved2.kind;
    const updateTicket = resolved2.tracker.updateTicket;
    if (updateTicket === void 0) {
      return unsupported(kind, "\u4FEE\u6539\u5DE5\u5355\u5C5E\u6027");
    }
    const storeKey = await cacheKeyOf(deps, target.workspaceRoot, resolved2.kind);
    await deps.beforeWrite?.();
    await updateTicket(target.workspaceRoot, referenceOf(target), patch);
    await syncCachedTicket(deps, storeKey, target.ref, patch);
    logResult(deps, "info", kind, "update", startedAt);
    return { ok: true, result: { applied: true } };
  } catch (error) {
    const mapped = mapError2(error);
    logResult(deps, "warn", kind, "update", startedAt, mapped.code);
    return failure5(mapped.code, mapped.message);
  }
}
async function readOptions(deps, params) {
  const workspaceRoot = readWorkspaceRoot2(params);
  if (workspaceRoot === void 0) {
    return failure5(ERROR_CODES.invalidParams, "\u7F3A\u5C11 workspaceRoot \u53C2\u6570\u3002");
  }
  const startedAt = deps.now();
  let kind;
  try {
    const resolved2 = await deps.resolve(workspaceRoot);
    kind = resolved2.kind;
    const fetchOptions = resolved2.tracker.fetchOptions;
    if (fetchOptions === void 0) {
      return unsupported(kind, "\u8BFB\u53D6\u6807\u7B7E\u4E0E\u5206\u914D\u4EBA\u5019\u9009");
    }
    const result = await fetchOptions(workspaceRoot);
    logResult(deps, "info", kind, "options", startedAt);
    return { ok: true, result };
  } catch (error) {
    const mapped = mapError2(error);
    logResult(deps, "warn", kind, "options", startedAt, mapped.code);
    return failure5(mapped.code, mapped.message);
  }
}
async function remove(deps, params) {
  const target = readTicketParams(params);
  if (target === void 0) {
    return failure5(ERROR_CODES.invalidParams, "\u7F3A\u5C11 workspaceRoot\u3001ref \u6216 number \u53C2\u6570\u3002");
  }
  if (readField(params, "confirm") !== TICKET_DELETE_CONFIRMATION) {
    return failure5(ERROR_CODES.invalidParams, `\u5220\u9664\u5DE5\u5355\u9700\u8981\u786E\u8BA4\u8BCD ${TICKET_DELETE_CONFIRMATION}\u3002`);
  }
  const startedAt = deps.now();
  let kind;
  try {
    const resolved2 = await deps.resolve(target.workspaceRoot);
    kind = resolved2.kind;
    const deleteTicket = resolved2.tracker.deleteTicket;
    if (deleteTicket === void 0) {
      return unsupported(kind, "\u5220\u9664\u5DE5\u5355");
    }
    if (!await readCanDelete(resolved2.tracker, target.workspaceRoot)) {
      const code = ERROR_CODES.fetchFailed;
      logResult(deps, "warn", kind, "delete", startedAt, code);
      return failure5(code, `\u6CA1\u6709\u5220\u9664\u8FD9\u5F20\u5DE5\u5355\u7684\u6743\u9650\uFF08${BACKEND_LABELS[kind]}\uFF09\u3002`);
    }
    const storeKey = await cacheKeyOf(deps, target.workspaceRoot, resolved2.kind);
    await deps.beforeWrite?.();
    await deleteTicket(target.workspaceRoot, referenceOf(target));
    await removeCachedTicket(deps, storeKey, target.ref);
    logResult(deps, "info", kind, "delete", startedAt);
    return { ok: true, result: { deleted: true } };
  } catch (error) {
    const mapped = mapError2(error);
    logResult(deps, "warn", kind, "delete", startedAt, mapped.code);
    return failure5(mapped.code, mapped.message);
  }
}
async function cacheKeyOf(deps, workspaceRoot, kind) {
  return storeKeyOf(kind, await deps.scope(workspaceRoot), workspaceRoot);
}
async function syncCachedTicket(deps, storeKey, ref, patch) {
  const store = deps.store;
  if (store === void 0) return;
  if (patch.labels === void 0 && patch.state === void 0) return;
  try {
    await store.patchTicket(storeKey, ref, {
      ...patch.labels === void 0 ? {} : { labels: patch.labels },
      ...patch.state === void 0 ? {} : { state: patch.state }
    });
  } catch {
  }
}
async function removeCachedTicket(deps, storeKey, ref) {
  const store = deps.store;
  if (store === void 0) return;
  try {
    await store.removeTicket(storeKey, ref);
  } catch {
  }
}
function withCapabilities(kind, tracker, detail, canDelete) {
  const writable = tracker.updateTicket !== void 0;
  const capabilities = {
    labels: writable,
    assignees: writable,
    state: writable,
    link: detail.url !== null,
    delete: canDelete
  };
  return { ...detail, backend: kind, capabilities };
}
async function readCanDelete(tracker, workspaceRoot) {
  if (tracker.canDeleteTickets === void 0 || tracker.deleteTicket === void 0) return false;
  try {
    return await tracker.canDeleteTickets(workspaceRoot);
  } catch {
    return false;
  }
}
function readPatch(value) {
  if (!isRecord(value)) return void 0;
  if (Object.keys(value).some((key) => !Object.hasOwn(PATCH_KEYS, key))) return void 0;
  const patch = {};
  if ("labels" in value) {
    const labels = readNames(value.labels);
    if (labels === void 0) return void 0;
    patch.labels = labels;
  }
  if ("assignees" in value) {
    const assignees = readNames(value.assignees);
    if (assignees === void 0) return void 0;
    patch.assignees = assignees;
  }
  if ("assignSelf" in value) {
    if (typeof value.assignSelf !== "boolean") return void 0;
    patch.assignSelf = value.assignSelf;
  }
  if ("state" in value) {
    const state = value.state;
    if (state !== "open" && state !== "closed") return void 0;
    patch.state = state;
  }
  return Object.keys(patch).length === 0 ? void 0 : patch;
}
function readNames(value) {
  if (!Array.isArray(value)) return void 0;
  const names = [];
  for (const entry of value) {
    if (typeof entry !== "string") return void 0;
    const trimmed = entry.trim();
    if (trimmed.length === 0) return void 0;
    if (!names.includes(trimmed)) names.push(trimmed);
  }
  return names;
}
function readField(params, key) {
  if (typeof params !== "object" || params === null) return void 0;
  return key in params ? params[key] : void 0;
}
function referenceOf(target) {
  return { ref: target.ref, number: target.number };
}
function unsupported(kind, action) {
  return failure5(
    ERROR_CODES.capabilityUnsupported,
    `\u5F53\u524D\u540E\u7AEF\uFF08${BACKEND_LABELS[kind]}\uFF09\u4E0D\u652F\u6301${action}\u3002`
  );
}
function mapError2(error) {
  if (error instanceof TrackerError) {
    return { code: error.code, message: error.message };
  }
  return { code: ERROR_CODES.internal, message: "\u5904\u7406\u5DE5\u5355\u65F6\u53D1\u751F\u672A\u9884\u671F\u7684\u9519\u8BEF\u3002" };
}
function logResult(deps, level, kind, action, startedAt, code) {
  deps.log(level, LOG_EVENTS.ticket, {
    result: code === void 0 ? "ok" : "error",
    action: TICKET_ACTIONS[action],
    ...kind === void 0 ? {} : { backend: kind },
    ...code === void 0 ? {} : { code },
    durationMs: Math.max(0, deps.now() - startedAt)
  });
}
function failure5(code, message) {
  return { ok: false, error: { code, message } };
}

// src/worker/ticket-worktree-service.ts
var import_promises8 = require("node:fs/promises");
var import_node_path9 = require("node:path");
function createTicketWorktreeService(deps) {
  return {
    handle(method, params) {
      if (method !== RPC_METHODS.ticketWorktree && method !== RPC_METHODS.ticketHerdr) {
        return Promise.resolve(failure6(ERROR_CODES.unknownMethod, `\u672A\u77E5\u65B9\u6CD5\uFF1A${method}`));
      }
      return handleWorktree(deps, params, method === RPC_METHODS.ticketHerdr);
    }
  };
}
async function handleWorktree(deps, params, startSession) {
  const target = readTicketParams(params);
  const sessionId = isRecord(params) && typeof params.worktreeId === "string" ? params.worktreeId : void 0;
  if (startSession && (!sessionId || !deps.beforeWrite || !isRecord(params) || typeof params.contextKey !== "string" || !params.contextKey || Object.keys(params).some((key) => !["workspaceRoot", "contextKey", "ref", "number", "worktreeId"].includes(key)))) {
    return failure6(ERROR_CODES.invalidParams, "\u8BF7\u5728\u5F53\u524D\u5DE5\u7A0B\u4E2D\u9009\u62E9\u5DF2\u5173\u8054\u7684\u5DE5\u5355\u3002");
  }
  if (target === void 0) {
    return failure6(ERROR_CODES.invalidParams, "\u7F3A\u5C11 workspaceRoot\u3001ref \u6216 number \u53C2\u6570\u3002");
  }
  const startedAt = deps.now();
  let kind;
  try {
    const resolved2 = await deps.resolve(target.workspaceRoot);
    kind = resolved2.kind;
    const fetchDetail = resolved2.tracker.fetchDetail;
    if (kind === "markdown" || fetchDetail === void 0) {
      return unsupported2(kind, "\u4E3A\u5DE5\u5355\u521B\u5EFA worktree");
    }
    const detail = await fetchDetail(target.workspaceRoot, referenceOf2(target));
    if (detail.url === null) {
      return failure6(
        ERROR_CODES.capabilityUnsupported,
        `\u5DE5\u5355\u6CA1\u6709\u8FDC\u7AEF\u94FE\u63A5\uFF0C\u65E0\u6CD5\u6302\u5230 worktree\uFF08${BACKEND_LABELS[kind]}\uFF09\u3002`
      );
    }
    if (detail.number === null) {
      return failure6(ERROR_CODES.capabilityUnsupported, "\u5DE5\u5355\u6CA1\u6709\u7F16\u53F7\uFF0C\u65E0\u6CD5\u63A8\u5BFC\u5206\u652F\u540D\u3002");
    }
    if (detail.number !== target.number || !isTicketReference(detail.url, kind, detail.number)) {
      return failure6(ERROR_CODES.invalidParams, "\u5DE5\u5355\u7F16\u53F7\u6216\u94FE\u63A5\u4E0D\u5339\u914D\u3002");
    }
    const branch = worktreeBranchName(detail.number, detail.title, categorize(detail.labels, TRACKER_LABELS));
    const result = await checkout(deps, target.workspaceRoot, branch, detail.url, detail.title, startSession ? sessionId : void 0);
    logResult2(deps, "info", kind, "worktree", startedAt);
    return { ok: true, result };
  } catch (error) {
    const mapped = mapError3(error);
    logResult2(deps, "warn", kind, "worktree", startedAt, mapped.code);
    return failure6(mapped.code, mapped.message);
  }
}
var WorktreeError = class extends Error {
};
var AlmaMissing = class extends Error {
};
var pending = /* @__PURE__ */ new Map();
async function serialized(key, task) {
  const previous = pending.get(key);
  let release;
  const next = new Promise((resolve) => {
    release = resolve;
  });
  pending.set(key, next);
  try {
    await previous;
    return await task();
  } finally {
    if (pending.get(key) === next) pending.delete(key);
    release();
  }
}
var METADATA = "mattworkflow-ticket.json";
async function exists(file) {
  try {
    await (0, import_promises8.lstat)(file);
    return true;
  } catch (error) {
    if (error.code === "ENOENT") return false;
    throw error;
  }
}
async function association(dir) {
  const file = (0, import_node_path9.join)(dir, METADATA);
  if (!await exists(file)) return void 0;
  const stat8 = await (0, import_promises8.lstat)(file);
  if (!stat8.isFile() || stat8.size > 1024 * 1024) throw new WorktreeError("\u5DE5\u5355\u5173\u8054\u6587\u4EF6\u65E0\u6548\u3002");
  const saved = JSON.parse(await (0, import_promises8.readFile)(file, "utf8"));
  if (!isRecord(saved) || typeof saved.reference !== "string" || typeof saved.branch !== "string") {
    throw new WorktreeError("\u5DE5\u5355\u5173\u8054\u6587\u4EF6\u65E0\u6548\u3002");
  }
  return { id: dir, reference: saved.reference, branch: saved.branch };
}
async function linked(repository, reference) {
  const directory = (0, import_node_path9.join)(repository, "worktrees");
  if (!await exists(directory)) return void 0;
  if (await (0, import_promises8.realpath)(directory) !== directory) throw new WorktreeError("Git \u5DE5\u4F5C\u6811\u76EE\u5F55\u65E0\u6548\u3002");
  const matches = [];
  for (const entry of await (0, import_promises8.readdir)(directory, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const saved = await association((0, import_node_path9.join)(directory, entry.name));
    if (saved?.reference === reference) matches.push(saved);
  }
  if (matches.length > 1) throw new WorktreeError("\u540C\u4E00\u5DE5\u5355\u5173\u8054\u591A\u4E2A\u5DE5\u4F5C\u6811\uFF0C\u8BF7\u5148\u68C0\u67E5 Git \u5DE5\u4F5C\u533A\u3002");
  return matches[0];
}
async function checkout(deps, root, proposed, reference, title, sessionId) {
  const git = async (cwd, ...args) => (await deps.run("git", args, { cwd, timeoutMs: WORKTREE_CREATE_TIMEOUT_MS })).stdout;
  const common = async (cwd) => (0, import_promises8.realpath)((await git(cwd, "rev-parse", "--path-format=absolute", "--git-common-dir")).trimEnd());
  const repository = await common(root);
  return serialized(repository, async () => {
    await deps.beforeWrite?.();
    const list = parseWorktreeListOutput(await git(root, "worktree", "list", "--porcelain", "-z"));
    const main = list?.[0];
    if (!main || !list.some((item) => item.path === root)) {
      throw new WorktreeError("\u8BF7\u5728\u672C\u5730 Git \u5DE5\u4F5C\u533A\u6839\u76EE\u5F55\u521B\u5EFA worktree\u3002");
    }
    const saved = await linked(repository, reference);
    if (sessionId && saved?.id !== sessionId) throw new WorktreeError("\u5173\u8054\u5DE5\u4F5C\u6811\u5DF2\u53D8\u66F4\uFF0C\u8BF7\u91CD\u65B0\u5B9A\u4F4D\u3002");
    const branch = saved?.branch ?? proposed;
    const matches = list.filter((item) => item.branch === branch);
    const existing = matches[0];
    if (saved && (matches.length !== 1 || !existing || existing.path === main.path)) {
      throw new WorktreeError("\u5173\u8054\u5DE5\u4F5C\u6811\u5DF2\u53D8\u66F4\u6216\u4E0D\u552F\u4E00\uFF0C\u8BF7\u68C0\u67E5 Git \u5DE5\u4F5C\u533A\u3002");
    }
    const path = existing?.path ?? main.path + "-" + proposed.replaceAll("/", "-");
    if (!saved) {
      const refs = (await git(
        root,
        "for-each-ref",
        "--format=%(refname)",
        "refs/heads/" + proposed,
        "refs/remotes/origin/HEAD",
        "refs/heads/main",
        "refs/heads/master"
      )).split("\n");
      if (existing || refs.includes("refs/heads/" + proposed) || await exists(path)) {
        throw new WorktreeError("\u540C\u540D\u5206\u652F\u6216\u76EE\u5F55\u5DF2\u5B58\u5728\u4E14\u6CA1\u6709\u5173\u8054\u6B64\u5DE5\u5355\uFF0C\u672A\u4F5C\u4FEE\u6539\u3002");
      }
      const base = ["refs/remotes/origin/HEAD", "refs/heads/main", "refs/heads/master"].find((ref) => refs.includes(ref)) ?? "HEAD";
      await deps.beforeWrite?.();
      await git(root, "-c", "core.hooksPath=/dev/null", "worktree", "add", "--no-track", "-b", proposed, path, base);
    }
    if (await (0, import_promises8.realpath)(path) !== path || await common(path) !== repository || (await git(path, "rev-parse", "--show-toplevel")).trimEnd() !== path || (await git(path, "symbolic-ref", "HEAD")).trimEnd() !== "refs/heads/" + branch) {
      throw new WorktreeError("\u5DE5\u4F5C\u533A\u6216\u5206\u652F\u5DF2\u53D8\u66F4\uFF0C\u8BF7\u5237\u65B0\u3002");
    }
    const id = await (0, import_promises8.realpath)((await git(path, "rev-parse", "--absolute-git-dir")).trimEnd());
    if ((0, import_node_path9.dirname)(id) !== (0, import_node_path9.join)(repository, "worktrees") || saved && saved.id !== id) {
      throw new WorktreeError("Git \u5DE5\u4F5C\u533A\u5143\u6570\u636E\u4F4D\u7F6E\u65E0\u6548\u3002");
    }
    if (!saved) {
      const metadata = { branch, reference, title: worktreeDisplayName(title) };
      try {
        await (0, import_promises8.writeFile)((0, import_node_path9.join)(id, METADATA), JSON.stringify(metadata) + "\n", { flag: "wx" });
      } catch {
        throw new WorktreeError("\u4FDD\u5B58\u5DE5\u5355\u5173\u8054\u5931\u8D25\uFF1A" + path);
      }
      let registered = false;
      if (deps.registerWorktree && main.path === root) {
        try {
          await deps.beforeWrite?.();
          registered = await deps.registerWorktree(root, path);
        } catch {
          registered = false;
        }
      }
      return { id, path, branch, reference, name: branch, created: true, registered };
    }
    if (sessionId) {
      const cli = await resolveAlmaCli(deps.run, { candidates: deps.candidates?.() });
      if (!cli) throw new AlmaMissing("\u672A\u627E\u5230 Alma CLI\uFF0C\u8BF7\u68C0\u67E5 ALMA_CLI_COMMAND\u3002");
      await deps.beforeWrite?.();
      const latest = await association(id);
      if (latest?.reference !== reference || latest.branch !== branch || await (0, import_promises8.realpath)(path) !== path || (await git(path, "rev-parse", "--absolute-git-dir")).trimEnd() !== id || (await git(path, "symbolic-ref", "HEAD")).trimEnd() !== "refs/heads/" + branch) {
        throw new WorktreeError("\u5DE5\u5355\u5173\u8054\u6216\u5DE5\u4F5C\u6811\u5DF2\u53D8\u66F4\uFF0C\u8BF7\u5237\u65B0\u3002");
      }
      try {
        await deps.run(
          cli.command,
          ["herdr", "new", "--cwd", path, "--new-workspace", "--agent", "codex"],
          { timeoutMs: 2e4 }
        );
      } catch {
        throw new WorktreeError("\u672A\u80FD\u786E\u8BA4 Herdr \u4F1A\u8BDD\u662F\u5426\u5DF2\u542F\u52A8\uFF0C\u8BF7\u5148\u68C0\u67E5\u4F1A\u8BDD\u5217\u8868\u3002");
      }
    }
    return { id, path, branch, reference, name: branch, created: false };
  });
}
function referenceOf2(target) {
  return { ref: target.ref, number: target.number };
}
function unsupported2(kind, action) {
  if (kind === "markdown") {
    return failure6(
      ERROR_CODES.capabilityUnsupported,
      "\u672C\u5730\u5DE5\u5355\u6CA1\u6709\u8FDC\u7AEF\u94FE\u63A5\uFF0C\u65E0\u6CD5\u6302\u5230 worktree\u3002"
    );
  }
  return failure6(
    ERROR_CODES.capabilityUnsupported,
    `\u5F53\u524D\u540E\u7AEF\uFF08${BACKEND_LABELS[kind]}\uFF09\u4E0D\u652F\u6301${action}\u3002`
  );
}
function mapError3(error) {
  if (error instanceof AlmaMissing) return { code: ERROR_CODES.almaMissing, message: error.message };
  if (error instanceof TrackerError) {
    return { code: error.code, message: error.message };
  }
  if (error instanceof CommandError) {
    const detail = commandFailureDetail(error);
    const prefix = error.kind === "timeout" ? "\u521B\u5EFA worktree \u8D85\u65F6" : "Git worktree \u64CD\u4F5C\u5931\u8D25";
    return { code: ERROR_CODES.worktreeCreateFailed, message: detail ? prefix + "\uFF1A" + detail : prefix };
  }
  if (error instanceof WorktreeError) {
    return { code: ERROR_CODES.worktreeCreateFailed, message: error.message };
  }
  return { code: ERROR_CODES.internal, message: "\u521B\u5EFA worktree \u65F6\u53D1\u751F\u672A\u9884\u671F\u7684\u9519\u8BEF\u3002" };
}
function logResult2(deps, level, kind, action, startedAt, code) {
  deps.log(level, LOG_EVENTS.ticket, {
    result: code === void 0 ? "ok" : "error",
    action: TICKET_ACTIONS[action],
    ...kind === void 0 ? {} : { backend: kind },
    ...code === void 0 ? {} : { code },
    durationMs: Math.max(0, deps.now() - startedAt)
  });
}
function failure6(code, message) {
  return { ok: false, error: { code, message } };
}

// src/worker/timer.ts
function createTimer() {
  return {
    timeout(callback, delay) {
      const handle = setTimeout(callback, delay);
      handle.unref();
      return () => {
        clearTimeout(handle);
      };
    }
  };
}

// src/worker/workspace-resolver.ts
var import_node_os7 = require("node:os");
var PREFERENCE_KEY = "workspace-selection";
var PREFERENCE_VERSION = 1;
function createWorkspaceResolver(host, storage) {
  let cached;
  let preferred;
  let loadingPreference;
  const persistPreference = async (preference) => {
    if (storage === void 0) return;
    try {
      await storage.set(PREFERENCE_KEY, {
        version: PREFERENCE_VERSION,
        contextKey: preference.contextKey,
        path: preference.path
      });
    } catch {
    }
  };
  const ensurePreference = () => {
    if (storage === void 0) return Promise.resolve();
    loadingPreference ??= storage.get(PREFERENCE_KEY).then((raw) => {
      const stored = readStoredPreference(raw);
      if (stored !== void 0) preferred ??= stored;
    }).catch(() => {
    });
    return loadingPreference;
  };
  return {
    async resolve() {
      await ensurePreference();
      const context = await readContext(host);
      if (context === void 0) {
        cached = void 0;
        return { status: "unresolved", candidates: [], contextKey: "unavailable" };
      }
      const key = contextKeyOf(context);
      if (!context.snapshot && cached?.key === key) return cached.resolution;
      const resolution = await matchWorkspace(host, context, preferred);
      cached = { key, resolution };
      return resolution;
    },
    invalidate() {
      cached = void 0;
    },
    async prefer(path, expectedKey) {
      const context = await readContext(host);
      if (context === void 0) {
        cached = void 0;
        return;
      }
      if (expectedKey !== void 0 && expectedKey !== contextKeyOf(context)) {
        throw new Error("\u5DE5\u7A0B\u5DF2\u5207\u6362\uFF0C\u8BF7\u91CD\u65B0\u9009\u62E9");
      }
      if (context.snapshot) {
        const chosen = context.snapshot.find((item) => item.path === path);
        if (!chosen || context.workspaceId && chosen.id !== context.workspaceId) {
          throw new Error("\u76EE\u6807\u4E0D\u5728\u5F53\u524D\u5DE5\u7A0B\u4E2D");
        }
        if (context.workspaceId) return;
        await host.call("workspace.validate", { workspaceId: chosen.id, contextKey: contextKeyOf(context) });
      }
      const preference = { contextKey: contextKeyOf(context), path };
      if (preferred !== void 0 && preferred.contextKey === preference.contextKey && preferred.path === path) {
        return;
      }
      preferred = preference;
      cached = void 0;
      await persistPreference(preference);
    }
  };
}
function contextKeyOf(context) {
  if (context.key) return context.key;
  if (context.workspaceId !== void 0) return `id\0${context.workspaceId}`;
  return `${context.displayName}\0${context.branch}`;
}
async function readContext(host) {
  try {
    const raw = await host.call("workspace.readContext");
    if (!isRecord(raw)) return void 0;
    const displayName = raw["displayName"];
    const branch = raw["branch"];
    if (typeof displayName !== "string" || typeof branch !== "string") return void 0;
    const terminals = raw["terminals"];
    const terminalTitles = Array.isArray(terminals) ? terminals.map(
      (terminal) => isRecord(terminal) && typeof terminal["title"] === "string" ? terminal["title"] : ""
    ).filter((title) => title.length > 0) : [];
    const workspaceId = raw["workspaceId"];
    return {
      ...typeof raw.contextKey === "string" && raw.contextKey && Array.isArray(raw.workspaces) ? { key: raw.contextKey, snapshot: raw.workspaces.map(readCandidate).filter((item) => item !== void 0) } : {},
      ...typeof workspaceId === "string" && workspaceId.length > 0 ? { workspaceId } : {},
      displayName,
      branch,
      terminalTitles
    };
  } catch {
    return void 0;
  }
}
function readStoredPreference(value) {
  if (!isRecord(value)) return void 0;
  if (value["version"] !== PREFERENCE_VERSION) return void 0;
  const contextKey = value["contextKey"];
  const path = value["path"];
  if (typeof contextKey !== "string" || typeof path !== "string" || path.length === 0) {
    return void 0;
  }
  return { contextKey, path };
}
function matchByName(workspaces, displayName) {
  const exact = workspaces.filter((workspace) => workspace.name === displayName);
  if (exact.length > 0) return exact;
  const loose = workspaces.filter(
    (workspace) => workspace.name.trim().toLowerCase() === displayName.toLowerCase()
  );
  if (loose.length > 0) return loose;
  return workspaces.filter(
    (workspace) => workspace.project !== null && workspace.project.toLowerCase() === displayName.toLowerCase()
  );
}
function matchByTerminalTitle(workspaces, titles) {
  for (const title of titles) {
    const comparableTitle = comparablePath(title);
    const hits = [];
    for (const workspace of workspaces) {
      const length = Math.max(
        0,
        ...pathForms(workspace.path).filter((form) => containsPath(comparableTitle, form)).map((form) => form.length)
      );
      if (length > 0) hits.push({ workspace, length });
    }
    if (hits.length === 0) continue;
    const deepest = Math.max(...hits.map((hit) => hit.length));
    const best = hits.filter((hit) => hit.length === deepest);
    if (best.length === 1) return best[0]?.workspace;
  }
  return void 0;
}
function containsPath(title, path) {
  if (path.length === 0) return false;
  let from = 0;
  for (; ; ) {
    const index = title.indexOf(path, from);
    if (index < 0) return false;
    const before = index === 0 ? "" : title.charAt(index - 1);
    const after = title.charAt(index + path.length);
    const startsClean = before === "" || /[\s:'"(\[]/.test(before);
    const endsClean = after === "" || /[\s/:'")\]]/.test(after);
    if (startsClean && endsClean) return true;
    from = index + 1;
  }
}
function pathForms(path) {
  const home = comparablePath((0, import_node_os7.homedir)());
  const comparable = comparablePath(path);
  const forms = [comparable];
  if (home.length > 0 && comparable.startsWith(`${home}/`)) {
    forms.push(`~${comparable.slice(home.length)}`);
  }
  return forms;
}
function comparablePath(path) {
  return process.platform === "win32" ? path.replaceAll("\\", "/").toLowerCase() : path;
}
async function matchWorkspace(host, context, preferred) {
  const key = contextKeyOf(context);
  const workspaces = context.snapshot ?? await listWorkspaces(host);
  if (workspaces.length === 0) return { status: "unresolved", candidates: [], contextKey: key };
  if (context.workspaceId !== void 0) {
    const exact = workspaces.find((workspace) => workspace.id === context.workspaceId);
    if (exact !== void 0) return resolved(exact, key);
  }
  if (preferred !== void 0 && preferred.contextKey === key) {
    const chosen = workspaces.find((workspace) => workspace.path === preferred.path);
    if (chosen !== void 0) {
      if (context.snapshot) {
        try {
          await host.call("workspace.validate", { workspaceId: chosen.id, contextKey: key });
        } catch {
          return { status: "unresolved", candidates: workspaces, contextKey: key };
        }
      }
      return resolved(chosen, key, context.snapshot);
    }
  }
  if (context.snapshot) return { status: "ambiguous", candidates: workspaces, contextKey: key };
  const displayName = context.displayName.trim();
  const branch = context.branch.trim();
  const nameIsClue = displayName.length > 0 && displayName !== branch;
  const byName = nameIsClue ? matchByName(workspaces, displayName) : [];
  if (byName.length === 1) {
    const candidate2 = byName[0];
    if (candidate2 !== void 0) return resolved(candidate2, key);
  }
  const byBranch = branch.length > 0 ? workspaces.filter((workspace) => workspace.branch === branch) : [];
  const narrowed = byName.length > 1 ? byName.filter((workspace) => byBranch.includes(workspace)) : byBranch;
  if (narrowed.length > 1) {
    const byTerminal = matchByTerminalTitle(narrowed, context.terminalTitles);
    if (byTerminal !== void 0) return resolved(byTerminal, key);
  }
  if (narrowed.length === 1) {
    const candidate2 = narrowed[0];
    if (candidate2 !== void 0) return resolved(candidate2, key);
  }
  if (narrowed.length === 0) {
    const candidates = byName.length > 1 ? byName : workspaces;
    return { status: "unresolved", candidates, contextKey: key };
  }
  return { status: "ambiguous", candidates: narrowed, contextKey: key };
}
function resolved(candidate2, contextKey, choices) {
  return { status: "resolved", root: candidate2.path, candidate: candidate2, contextKey, ...choices ? { choices } : {} };
}
async function listWorkspaces(host) {
  try {
    const raw = await host.call("workspace.list");
    if (!isRecord(raw)) return [];
    const workspaces = raw["workspaces"];
    if (!Array.isArray(workspaces)) return [];
    const candidates = [];
    for (const entry of workspaces) {
      const candidate2 = readCandidate(entry);
      if (candidate2 !== void 0) candidates.push(candidate2);
    }
    return candidates;
  } catch {
    return [];
  }
}
function readCandidate(value) {
  if (!isRecord(value)) return void 0;
  const id = value["id"];
  const name = value["name"];
  const path = value["path"];
  const branch = value["branch"];
  const project = value["project"];
  const kind = value["kind"];
  if (typeof id !== "string" || typeof name !== "string" || typeof path !== "string") return void 0;
  return {
    id,
    name,
    path,
    branch: typeof branch === "string" ? branch : null,
    project: typeof project === "string" ? project : null,
    kind: kind === "folder" ? "folder" : "worktree"
  };
}

// src/worker/main.ts
var REFRESH_COMMAND_ID = "mattwf.refresh";
var OPEN_WORKSPACE_COMMAND_ID = "mattwf.open-workspace";
function activate(orca) {
  const log = createLog(orca);
  const run = createCommandRunner();
  const runBinary = createBinaryCommandRunner();
  const timer = createTimer();
  const now = () => Date.now();
  const files = createNodeWorkspaceFiles();
  const scope = createRepositoryScopeResolver({ run });
  const resolve = createBackendResolver({ run, runBinary, now, files, scope });
  const resolveFresh = createBackendResolver({ run, runBinary, now, files, cache: false });
  const store = createNodeSnapshotStore();
  void store.prune(now()).catch((error) => {
    log("warn", LOG_EVENTS.snapshot, {
      result: "error",
      reason: error instanceof Error ? error.message : String(error)
    });
  });
  const snapshot = createSnapshotService({ resolve, scope, now, labels: TRACKER_LABELS, log, store });
  const ticket = createTicketService({ resolve, scope, now, log, store });
  const worktree = createTicketWorktreeService({ resolve, run, now, log });
  const avatar = createAvatarService();
  const makeEnv = (resolveFresh2, log2) => createEnvCheckService({
    resolve: resolveFresh2,
    github: createGithubEnvProbe({ run }),
    gitlab: createGitlabEnvProbe({ run }),
    gitea: createGiteaEnvProbe({ run }),
    files: createNodeEnvFiles(),
    localIssues: createLocalIssuesProbe({ files }),
    skills: createSkillCatalog(),
    run,
    now,
    deadline: createProbeDeadline(timer, ENV_PROBE_TIMEOUT_MS),
    log: log2
  });
  const envCheck = makeEnv(resolveFresh, log);
  const router = createBotAdapter(orca, run);
  let generation;
  function services(route) {
    if (generation?.token === route.token) return generation.services;
    const scope2 = createRepositoryScopeResolver({ run });
    const backend = { run, runBinary, now, files, scope: scope2, verifiedAddress: route.address };
    const resolve2 = createBackendResolver(backend);
    const beforeWrite = async () => {
      await router.check(route.token);
    };
    const safeLog = (level, event) => log(level, event, {});
    const common = { scope: scope2, resolve: resolve2, now, log: safeLog, beforeWrite };
    const services2 = {
      snapshot: createSnapshotService({ ...common, labels: TRACKER_LABELS }),
      ticket: createTicketService(common),
      worktree: createTicketWorktreeService({ ...common, run, repoId: route.repoId }),
      envCheck: makeEnv(createBackendResolver({ ...backend, cache: false }), safeLog)
    };
    generation = { token: route.token, services: services2 };
    return services2;
  }
  const workspace = createWorkspaceResolver(orca.host, orca.storage);
  const linkOpen = createLinkOpenService({
    run,
    getWorkspaceRoot: async () => {
      const resolution = await workspace.resolve();
      return resolution.status === "resolved" ? resolution.root : null;
    }
  });
  const skillCommand = createSkillCommandService({
    getSetting: async (key) => {
      const result = await orca.host.call("settings.get");
      const settings = isRecord(result) ? result["settings"] : void 0;
      const value = isRecord(settings) ? settings[key] : void 0;
      return typeof value === "string" ? value : null;
    },
    listAgents: async () => {
      if (!orca.grantedCapabilities.includes("agent:read")) return [];
      if (!orca.host.has("agents.list")) return [];
      const result = await orca.host.call("agents.list");
      const agents = isRecord(result) ? result["agents"] : void 0;
      if (!Array.isArray(agents)) return [];
      return agents.flatMap((agent) => {
        if (!isRecord(agent)) return [];
        const kind = agent["agent"];
        const state = agent["state"];
        if (typeof kind !== "string" || typeof state !== "string") return [];
        return [{ kind, state }];
      });
    },
    readRemembered: async () => {
      const result = await orca.host.call("storage.get", { key: SKILL_COMMAND_STORAGE_KEY });
      const value = isRecord(result) ? result["value"] : void 0;
      return typeof value === "string" ? value : null;
    },
    writeRemembered: async (style) => {
      await orca.host.call("storage.set", { key: SKILL_COMMAND_STORAGE_KEY, value: style });
    }
  });
  registerRpcHandlers(orca, {
    guarded: (beforeWrite, contextKey) => ({
      snapshot,
      envCheck,
      ticket: createTicketService({ resolve, scope, now, log, store, beforeWrite }),
      worktree: createTicketWorktreeService({
        resolve,
        run,
        now,
        log,
        beforeWrite,
        async registerWorktree(root, path) {
          await beforeWrite();
          return await orca.host.call("workspace.registerWorktree", { root, path, contextKey }) === true;
        }
      })
    }),
    bot: { router, services },
    snapshot,
    ticket,
    worktree,
    envCheck,
    workspace,
    avatar,
    linkOpen,
    skillCommand,
    log
  });
  orca.commands.register(REFRESH_COMMAND_ID, async () => {
    workspace.invalidate();
    const route = await router.current(true);
    if (route) {
      orca.panels.post("bot.changed");
      if (!route.path) return "\u8BF7\u5728\u9762\u677F\u6838\u9A8C\u5DE5\u5355\u76EE\u6807\u3002";
      const updated = await services(route).snapshot.handle(RPC_METHODS.snapshotRefresh, {
        workspaceRoot: route.path,
        full: true
      });
      await router.check(route.token, false);
      orca.panels.post(SNAPSHOT_REFRESHED_EVENT);
      return updated;
    }
    const result = await refreshWorkspace(orca, { snapshot, workspace, log });
    orca.panels.post(SNAPSHOT_REFRESHED_EVENT, { result });
    return result;
  });
  orca.commands.register(OPEN_WORKSPACE_COMMAND_ID, async () => {
    const resolution = await workspace.resolve();
    if (resolution.status !== "resolved") {
      reportWorkspaceFailure(orca, resolution, log);
      return "\u8BA4\u4E0D\u5230\u5F53\u524D\u5DE5\u4F5C\u533A\uFF0C\u8BF7\u5728\u9762\u677F\u9876\u90E8\u9009\u4E00\u4E2A\u3002";
    }
    await orca.host.call("workspace.open", { workspaceId: resolution.candidate.id, contextKey: resolution.contextKey });
    return `\u5DF2\u8BF7\u6C42 Alma \u6253\u5F00\u6240\u5C5E\u5DE5\u7A0B\u3002`;
  });
  orca.events.on("workspace.changed", () => {
    router.invalidate();
    generation = void 0;
    workspace.invalidate();
  });
}
async function refreshWorkspace(orca, deps) {
  const resolution = await deps.workspace.resolve();
  if (resolution.status !== "resolved") {
    reportWorkspaceFailure(orca, resolution, deps.log);
    return {
      ok: false,
      error: {
        code: ERROR_CODES.invalidParams,
        message: workspaceFailureMessage(resolution)
      }
    };
  }
  return await deps.snapshot.handle(RPC_METHODS.snapshotRefresh, {
    workspaceRoot: resolution.root,
    full: true
  });
}

// src/worker/alma.ts
var icon = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 21V4h15l-4 5 4 5H4"/></svg>';
function activate2(c) {
  const host = createAlmaContext(c, createCommandRunner());
  const storage = c.storage.local;
  const panel = c.ui.createPanel({ id: "tickets", title: "MattWorkflow", html: '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n<title>MattWorkflow</title><style>html,body,#root{height:100%;margin:0}body{font:13px system-ui;color:var(--alma-foreground);background:var(--alma-background)}\n/* Inline in Alma\'s panel HTML. Fall back to the system color scheme. */\n:root {\n  color-scheme: light dark;\n  --mwf-text: var(--alma-foreground, #1f2328);\n  --mwf-text-secondary: var(--alma-muted-foreground, #57606a);\n  --mwf-text-tertiary: color-mix(in srgb, var(--alma-foreground, #1f2328) 62%, transparent);\n  --mwf-border: var(--alma-border, rgba(128, 128, 128, 0.25));\n  --mwf-border-strong: color-mix(in srgb, var(--alma-foreground, #1f2328) 28%, transparent);\n  --mwf-surface: var(--alma-background, Canvas);\n  --mwf-surface-raised: var(--alma-card, Canvas);\n  --mwf-surface-active: var(--alma-accent, rgba(128, 128, 128, 0.18));\n  --mwf-track: var(--alma-muted, rgba(128, 128, 128, 0.12));\n  --mwf-accent: var(--alma-primary, #0969da);\n  --mwf-accent-foreground: var(--alma-primary-foreground, #fff);\n  --mwf-success: #1a7f37;\n  --mwf-warn: #9a6700;\n  --mwf-error: var(--alma-destructive, #cf222e);\n}\n\n.dark {\n  --mwf-accent-foreground: var(--alma-primary-foreground, #171717);\n  --mwf-success: #3fb950;\n  --mwf-warn: #d29922;\n}\n\n@media (prefers-color-scheme: dark) {\n  :root {\n    --mwf-text: var(--alma-foreground, #e6edf3);\n    --mwf-text-secondary: var(--alma-muted-foreground, #a8b3bf);\n    --mwf-text-tertiary: color-mix(in srgb, var(--mwf-text) 65%, transparent);\n    --mwf-border-strong: color-mix(in srgb, var(--mwf-text) 28%, transparent);\n    --mwf-accent: var(--alma-primary, #58a6ff);\n    --mwf-accent-foreground: var(--alma-primary-foreground, #171717);\n    --mwf-success: #3fb950;\n    --mwf-warn: #d29922;\n    --mwf-error: var(--alma-destructive, #ff7b72);\n  }\n}\n\nhtml,\nbody,\n#root {\n  height: 100%;\n  margin: 0;\n}\n\nbody {\n  background: var(--mwf-surface);\n  color: var(--mwf-text);\n  font-family: system-ui, -apple-system, \'Segoe UI\', sans-serif;\n  font-size: 13px;\n}\n\n/* \u9762\u677F\u5185\u5BB9\u533A\u5141\u8BB8\u6EDA\u52A8\uFF0C\u6EDA\u52A8\u6761\u4E0D\u5360\u4F4D\u3002 */\n[data-mattwf-panel] ::-webkit-scrollbar {\n  width: 8px;\n  height: 8px;\n}\n\n[data-mattwf-panel] ::-webkit-scrollbar-thumb {\n  border-radius: 4px;\n  background: color-mix(in srgb, var(--mwf-text) 20%, transparent);\n}\n</style></head><body><div id="root"></div><script>window.addEventListener("DOMContentLoaded",()=>{"use strict";(()=>{var ZC=Object.create;var Nm=Object.defineProperty;var JC=Object.getOwnPropertyDescriptor;var $C=Object.getOwnPropertyNames;var e1=Object.getPrototypeOf,t1=Object.prototype.hasOwnProperty;var cn=(e,t)=>()=>{try{return t||e((t={exports:{}}).exports,t),t.exports}catch(n){throw t=0,n}};var n1=(e,t,n,a)=>{if(t&&typeof t=="object"||typeof t=="function")for(let o of $C(t))!t1.call(e,o)&&o!==n&&Nm(e,o,{get:()=>t[o],enumerable:!(a=JC(t,o))||a.enumerable});return e};var T=(e,t,n)=>(n=e!=null?ZC(e1(e)):{},n1(t||!e||!e.__esModule?Nm(n,"default",{value:e,enumerable:!0}):n,e));var Fm=cn(z=>{"use strict";var fu=Symbol.for("react.transitional.element"),a1=Symbol.for("react.portal"),o1=Symbol.for("react.fragment"),l1=Symbol.for("react.strict_mode"),i1=Symbol.for("react.profiler"),r1=Symbol.for("react.consumer"),s1=Symbol.for("react.context"),c1=Symbol.for("react.forward_ref"),u1=Symbol.for("react.suspense"),d1=Symbol.for("react.memo"),Pm=Symbol.for("react.lazy"),f1=Symbol.for("react.activity"),p1=Symbol.for("react.view_transition"),Bm=Symbol.iterator;function m1(e){return e===null||typeof e!="object"?null:(e=Bm&&e[Bm]||e["@@iterator"],typeof e=="function"?e:null)}var Um={isMounted:function(){return!1},enqueueForceUpdate:function(){},enqueueReplaceState:function(){},enqueueSetState:function(){}},Km=Object.assign,Gm={};function Ao(e,t,n){this.props=e,this.context=t,this.refs=Gm,this.updater=n||Um}Ao.prototype.isReactComponent={};Ao.prototype.setState=function(e,t){if(typeof e!="object"&&typeof e!="function"&&e!=null)throw Error("takes an object of state variables to update or a function which returns an object of state variables.");this.updater.enqueueSetState(this,e,t,"setState")};Ao.prototype.forceUpdate=function(e){this.updater.enqueueForceUpdate(this,e,"forceUpdate")};function Vm(){}Vm.prototype=Ao.prototype;function pu(e,t,n){this.props=e,this.context=t,this.refs=Gm,this.updater=n||Um}var mu=pu.prototype=new Vm;mu.constructor=pu;Km(mu,Ao.prototype);mu.isPureReactComponent=!0;var Hm=Array.isArray;function du(){}var me={H:null,A:null,T:null,S:null},Wm=Object.prototype.hasOwnProperty;function yu(e,t,n){var a=n.ref;return{$$typeof:fu,type:e,key:t,ref:a!==void 0?a:null,props:n}}function y1(e,t){return yu(e.type,t,e.props)}function gu(e){return typeof e=="object"&&e!==null&&e.$$typeof===fu}function g1(e){var t={"=":"=0",":":"=2"};return"$"+e.replace(/[=:]/g,function(n){return t[n]})}var Im=/\\/+/g;function uu(e,t){return typeof e=="object"&&e!==null&&e.key!=null?g1(""+e.key):t.toString(36)}function h1(e){switch(e.status){case"fulfilled":return e.value;case"rejected":throw e.reason;default:switch(typeof e.status=="string"?e.then(du,du):(e.status="pending",e.then(function(t){e.status==="pending"&&(e.status="fulfilled",e.value=t)},function(t){e.status==="pending"&&(e.status="rejected",e.reason=t)})),e.status){case"fulfilled":return e.value;case"rejected":throw e.reason}}throw e}function _o(e,t,n,a,o){var l=typeof e;(l==="undefined"||l==="boolean")&&(e=null);var i=!1;if(e===null)i=!0;else switch(l){case"bigint":case"string":case"number":i=!0;break;case"object":switch(e.$$typeof){case fu:case a1:i=!0;break;case Pm:return i=e._init,_o(i(e._payload),t,n,a,o)}}if(i)return o=o(e),i=a===""?"."+uu(e,0):a,Hm(o)?(n="",i!=null&&(n=i.replace(Im,"$&/")+"/"),_o(o,t,n,"",function(c){return c})):o!=null&&(gu(o)&&(o=y1(o,n+(o.key==null||e&&e.key===o.key?"":(""+o.key).replace(Im,"$&/")+"/")+i)),t.push(o)),1;i=0;var r=a===""?".":a+":";if(Hm(e))for(var s=0;s<e.length;s++)a=e[s],l=r+uu(a,s),i+=_o(a,t,n,l,o);else if(s=m1(e),typeof s=="function")for(e=s.call(e),s=0;!(a=e.next()).done;)a=a.value,l=r+uu(a,s++),i+=_o(a,t,n,l,o);else if(l==="object"){if(typeof e.then=="function")return _o(h1(e),t,n,a,o);throw t=String(e),Error("Objects are not valid as a React child (found: "+(t==="[object Object]"?"object with keys {"+Object.keys(e).join(", ")+"}":t)+"). If you meant to render a collection of children, use an array instead.")}return i}function lr(e,t,n){if(e==null)return e;var a=[],o=0;return _o(e,a,"","",function(l){return t.call(n,l,o++)}),a}function S1(e){if(e._status===-1){var t=e._result,n=t();n.then(function(a){(e._status===0||e._status===-1)&&(e._status=1,e._result=a,n.status===void 0&&(n.status="fulfilled",n.value=a))},function(a){(e._status===0||e._status===-1)&&(e._status=2,e._result=a,n.status===void 0&&(n.status="rejected",n.reason=a))}),e._status===-1&&(e._status=0,e._result=n)}if(e._status===1)return e._result.default;throw e._result}var zm=typeof reportError=="function"?reportError:function(e){if(typeof window=="object"&&typeof window.ErrorEvent=="function"){var t=new window.ErrorEvent("error",{bubbles:!0,cancelable:!0,message:typeof e=="object"&&e!==null&&typeof e.message=="string"?String(e.message):String(e),error:e});if(!window.dispatchEvent(t))return}else if(typeof process=="object"&&typeof process.emit=="function"){process.emit("uncaughtException",e);return}console.error(e)};function qm(e){var t=me.T,n={};n.types=t!==null?t.types:null,me.T=n;try{var a=e(),o=me.S;o!==null&&o(n,a),typeof a=="object"&&a!==null&&typeof a.then=="function"&&a.then(du,zm)}catch(l){zm(l)}finally{t!==null&&n.types!==null&&(t.types=n.types),me.T=t}}function jm(e){var t=me.T;if(t!==null){var n=t.types;n===null?t.types=[e]:n.indexOf(e)===-1&&n.push(e)}else qm(jm.bind(null,e))}var v1={map:lr,forEach:function(e,t,n){lr(e,function(){t.apply(this,arguments)},n)},count:function(e){var t=0;return lr(e,function(){t++}),t},toArray:function(e){return lr(e,function(t){return t})||[]},only:function(e){if(!gu(e))throw Error("React.Children.only expected to receive a single React element child.");return e}};z.Activity=f1;z.Children=v1;z.Component=Ao;z.Fragment=o1;z.Profiler=i1;z.PureComponent=pu;z.StrictMode=l1;z.Suspense=u1;z.ViewTransition=p1;z.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE=me;z.__COMPILER_RUNTIME={__proto__:null,c:function(e){return me.H.useMemoCache(e)}};z.addTransitionType=jm;z.cache=function(e){return function(){return e.apply(null,arguments)}};z.cacheSignal=function(){return null};z.cloneElement=function(e,t,n){if(e==null)throw Error("The argument must be a React element, but you passed "+e+".");var a=Km({},e.props),o=e.key;if(t!=null)for(l in t.key!==void 0&&(o=""+t.key),t)!Wm.call(t,l)||l==="key"||l==="__self"||l==="__source"||l==="ref"&&t.ref===void 0||(a[l]=t[l]);var l=arguments.length-2;if(l===1)a.children=n;else if(1<l){for(var i=Array(l),r=0;r<l;r++)i[r]=arguments[r+2];a.children=i}return yu(e.type,o,a)};z.createContext=function(e){return e={$$typeof:s1,_currentValue:e,_currentValue2:e,_threadCount:0,Provider:null,Consumer:null},e.Provider=e,e.Consumer={$$typeof:r1,_context:e},e};z.createElement=function(e,t,n){var a,o={},l=null;if(t!=null)for(a in t.key!==void 0&&(l=""+t.key),t)Wm.call(t,a)&&a!=="key"&&a!=="__self"&&a!=="__source"&&(o[a]=t[a]);var i=arguments.length-2;if(i===1)o.children=n;else if(1<i){for(var r=Array(i),s=0;s<i;s++)r[s]=arguments[s+2];o.children=r}if(e&&e.defaultProps)for(a in i=e.defaultProps,i)o[a]===void 0&&(o[a]=i[a]);return yu(e,l,o)};z.createRef=function(){return{current:null}};z.forwardRef=function(e){return{$$typeof:c1,render:e}};z.isValidElement=gu;z.lazy=function(e){return{$$typeof:Pm,_payload:{_status:-1,_result:e},_init:S1}};z.memo=function(e,t){return{$$typeof:d1,type:e,compare:t===void 0?null:t}};z.startTransition=qm;z.unstable_useCacheRefresh=function(){return me.H.useCacheRefresh()};z.use=function(e){return me.H.use(e)};z.useActionState=function(e,t,n){return me.H.useActionState(e,t,n)};z.useCallback=function(e,t){return me.H.useCallback(e,t)};z.useContext=function(e){return me.H.useContext(e)};z.useDebugValue=function(){};z.useDeferredValue=function(e,t){return me.H.useDeferredValue(e,t)};z.useEffect=function(e,t){return me.H.useEffect(e,t)};z.useEffectEvent=function(e){return me.H.useEffectEvent(e)};z.useId=function(){return me.H.useId()};z.useImperativeHandle=function(e,t,n){return me.H.useImperativeHandle(e,t,n)};z.useInsertionEffect=function(e,t){return me.H.useInsertionEffect(e,t)};z.useLayoutEffect=function(e,t){return me.H.useLayoutEffect(e,t)};z.useMemo=function(e,t){return me.H.useMemo(e,t)};z.useOptimistic=function(e,t){return me.H.useOptimistic(e,t)};z.useReducer=function(e,t,n){return me.H.useReducer(e,t,n)};z.useRef=function(e){return me.H.useRef(e)};z.useState=function(e){return me.H.useState(e)};z.useSyncExternalStore=function(e,t,n){return me.H.useSyncExternalStore(e,t,n)};z.useTransition=function(){return me.H.useTransition()};z.version="19.3.1"});var P=cn((z2,Xm)=>{"use strict";Xm.exports=Fm()});var ly=cn(ke=>{"use strict";function bu(e,t){var n=e.length;e.push(t);e:for(;0<n;){var a=n-1>>>1,o=e[a];if(0<ir(o,t))e[a]=t,e[n]=o,n=a;else break e}}function un(e){return e.length===0?null:e[0]}function sr(e){if(e.length===0)return null;var t=e[0],n=e.pop();if(n!==t){e[0]=n;e:for(var a=0,o=e.length,l=o>>>1;a<l;){var i=2*(a+1)-1,r=e[i],s=i+1,c=e[s];if(0>ir(r,n))s<o&&0>ir(c,r)?(e[a]=c,e[s]=n,a=s):(e[a]=r,e[i]=n,a=i);else if(s<o&&0>ir(c,n))e[a]=c,e[s]=n,a=s;else break e}}return t}function ir(e,t){var n=e.sortIndex-t.sortIndex;return n!==0?n:e.id-t.id}ke.unstable_now=void 0;typeof performance=="object"&&typeof performance.now=="function"?(Qm=performance,ke.unstable_now=function(){return Qm.now()}):(hu=Date,Zm=hu.now(),ke.unstable_now=function(){return hu.now()-Zm});var Qm,hu,Zm,Mn=[],sa=[],b1=1,Mt=null,et=3,ku=!1,Gl=!1,Vl=!1,Eu=!1,ey=typeof setTimeout=="function"?setTimeout:null,ty=typeof clearTimeout=="function"?clearTimeout:null,Jm=typeof setImmediate<"u"?setImmediate:null;function rr(e){for(var t=un(sa);t!==null;){if(t.callback===null)sr(sa);else if(t.startTime<=e)sr(sa),t.sortIndex=t.expirationTime,bu(Mn,t);else break;t=un(sa)}}function Tu(e){if(Vl=!1,rr(e),!Gl)if(un(Mn)!==null)Gl=!0,Oo||(Oo=!0,Lo());else{var t=un(sa);t!==null&&Ru(Tu,t.startTime-e)}}var Oo=!1,Wl=-1,ny=5,ay=-1;function oy(){return Eu?!0:!(ke.unstable_now()-ay<ny)}function Su(){if(Eu=!1,Oo){var e=ke.unstable_now();ay=e;var t=!0;try{e:{Gl=!1,Vl&&(Vl=!1,ty(Wl),Wl=-1),ku=!0;var n=et;try{t:{for(rr(e),Mt=un(Mn);Mt!==null&&!(Mt.expirationTime>e&&oy());){var a=Mt.callback;if(typeof a=="function"){Mt.callback=null,et=Mt.priorityLevel;var o=a(Mt.expirationTime<=e);if(e=ke.unstable_now(),typeof o=="function"){Mt.callback=o,rr(e),t=!0;break t}Mt===un(Mn)&&sr(Mn),rr(e)}else sr(Mn);Mt=un(Mn)}if(Mt!==null)t=!0;else{var l=un(sa);l!==null&&Ru(Tu,l.startTime-e),t=!1}}break e}finally{Mt=null,et=n,ku=!1}t=void 0}}finally{t?Lo():Oo=!1}}}var Lo;typeof Jm=="function"?Lo=function(){Jm(Su)}:typeof MessageChannel<"u"?(vu=new MessageChannel,$m=vu.port2,vu.port1.onmessage=Su,Lo=function(){$m.postMessage(null)}):Lo=function(){ey(Su,0)};var vu,$m;function Ru(e,t){Wl=ey(function(){e(ke.unstable_now())},t)}ke.unstable_IdlePriority=5;ke.unstable_ImmediatePriority=1;ke.unstable_LowPriority=4;ke.unstable_NormalPriority=3;ke.unstable_Profiling=null;ke.unstable_UserBlockingPriority=2;ke.unstable_cancelCallback=function(e){e.callback=null};ke.unstable_forceFrameRate=function(e){0>e||125<e?console.error("forceFrameRate takes a positive int between 0 and 125, forcing frame rates higher than 125 fps is not supported"):ny=0<e?Math.floor(1e3/e):5};ke.unstable_getCurrentPriorityLevel=function(){return et};ke.unstable_next=function(e){switch(et){case 1:case 2:case 3:var t=3;break;default:t=et}var n=et;et=t;try{return e()}finally{et=n}};ke.unstable_requestPaint=function(){Eu=!0};ke.unstable_runWithPriority=function(e,t){switch(e){case 1:case 2:case 3:case 4:case 5:break;default:e=3}var n=et;et=e;try{return t()}finally{et=n}};ke.unstable_scheduleCallback=function(e,t,n){var a=ke.unstable_now();switch(typeof n=="object"&&n!==null?(n=n.delay,n=typeof n=="number"&&0<n?a+n:a):n=a,e){case 1:var o=-1;break;case 2:o=250;break;case 5:o=1073741823;break;case 4:o=1e4;break;default:o=5e3}return o=n+o,e={id:b1++,callback:t,priorityLevel:e,startTime:n,expirationTime:o,sortIndex:-1},n>a?(e.sortIndex=n,bu(sa,e),un(Mn)===null&&e===un(sa)&&(Vl?(ty(Wl),Wl=-1):Vl=!0,Ru(Tu,n-a))):(e.sortIndex=o,bu(Mn,e),Gl||ku||(Gl=!0,Oo||(Oo=!0,Lo()))),e};ke.unstable_shouldYield=oy;ke.unstable_wrapCallback=function(e){var t=et;return function(){var n=et;et=t;try{return e.apply(this,arguments)}finally{et=n}}}});var ry=cn((U2,iy)=>{"use strict";iy.exports=ly()});var uy=cn(tt=>{"use strict";var k1=P();function cy(e){var t="https://react.dev/errors/"+e;if(1<arguments.length){t+="?args[]="+encodeURIComponent(arguments[1]);for(var n=2;n<arguments.length;n++)t+="&args[]="+encodeURIComponent(arguments[n])}return"Minified React error #"+e+"; visit "+t+" for the full message or use the non-minified dev environment for full errors and additional helpful warnings."}function ca(){}var ot={d:{f:ca,r:function(){throw Error(cy(522))},D:ca,C:ca,L:ca,m:ca,X:ca,S:ca,M:ca},p:0,findDOMNode:null},E1=Symbol.for("react.portal"),T1=Symbol.for("react.recoverable"),sy=Symbol.for("react.optimistic_key");function R1(e,t,n){var a=3<arguments.length&&arguments[3]!==void 0?arguments[3]:null;return{$$typeof:E1,key:a==null?null:a===sy?sy:""+a,children:e,containerInfo:t,implementation:n}}var ql=k1.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;function cr(e,t){if(e==="font")return"";if(typeof t=="string")return t==="use-credentials"?t:""}tt.__DOM_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE=ot;tt.browser=function(e){return{$$typeof:T1,_reason:e}};tt.createPortal=function(e,t){var n=2<arguments.length&&arguments[2]!==void 0?arguments[2]:null;if(!t||t.nodeType!==1&&t.nodeType!==9&&t.nodeType!==11)throw Error(cy(299));return R1(e,t,null,n)};tt.flushSync=function(e){var t=ql.T,n=ot.p;try{if(ql.T=null,ot.p=2,e)return e()}finally{ql.T=t,ot.p=n,ot.d.f()}};tt.preconnect=function(e,t){typeof e=="string"&&(t?(t=t.crossOrigin,t=typeof t=="string"?t==="use-credentials"?t:"":void 0):t=null,ot.d.C(e,t))};tt.prefetchDNS=function(e){typeof e=="string"&&ot.d.D(e)};tt.preinit=function(e,t){if(typeof e=="string"&&t&&typeof t.as=="string"){var n=t.as,a=cr(n,t.crossOrigin),o=typeof t.integrity=="string"?t.integrity:void 0,l=typeof t.fetchPriority=="string"?t.fetchPriority:void 0;n==="style"?ot.d.S(e,typeof t.precedence=="string"?t.precedence:void 0,{crossOrigin:a,integrity:o,fetchPriority:l}):n==="script"&&ot.d.X(e,{crossOrigin:a,integrity:o,fetchPriority:l,nonce:typeof t.nonce=="string"?t.nonce:void 0})}};tt.preinitModule=function(e,t){if(typeof e=="string")if(typeof t=="object"&&t!==null){if(t.as==null||t.as==="script"){var n=cr(t.as,t.crossOrigin);ot.d.M(e,{crossOrigin:n,integrity:typeof t.integrity=="string"?t.integrity:void 0,nonce:typeof t.nonce=="string"?t.nonce:void 0,fetchPriority:typeof t.fetchPriority=="string"?t.fetchPriority:void 0})}}else t==null&&ot.d.M(e)};tt.preload=function(e,t){if(typeof e=="string"&&typeof t=="object"&&t!==null&&typeof t.as=="string"){var n=t.as,a=cr(n,t.crossOrigin);ot.d.L(e,n,{crossOrigin:a,integrity:typeof t.integrity=="string"?t.integrity:void 0,nonce:typeof t.nonce=="string"?t.nonce:void 0,type:typeof t.type=="string"?t.type:void 0,fetchPriority:typeof t.fetchPriority=="string"?t.fetchPriority:void 0,referrerPolicy:typeof t.referrerPolicy=="string"?t.referrerPolicy:void 0,imageSrcSet:typeof t.imageSrcSet=="string"?t.imageSrcSet:void 0,imageSizes:typeof t.imageSizes=="string"?t.imageSizes:void 0,media:typeof t.media=="string"?t.media:void 0})}};tt.preloadModule=function(e,t){if(typeof e=="string")if(t){var n=cr(t.as,t.crossOrigin);ot.d.m(e,{as:typeof t.as=="string"&&t.as!=="script"?t.as:void 0,crossOrigin:n,integrity:typeof t.integrity=="string"?t.integrity:void 0,nonce:typeof t.nonce=="string"?t.nonce:void 0,fetchPriority:typeof t.fetchPriority=="string"?t.fetchPriority:void 0})}else ot.d.m(e)};tt.requestFormReset=function(e){ot.d.r(e)};tt.unstable_batchedUpdates=function(e,t){return e(t)};tt.useFormState=function(e,t,n){return ql.H.useFormState(e,t,n)};tt.useFormStatus=function(){return ql.H.useHostTransitionStatus()};tt.version="19.3.1"});var ur=cn((G2,fy)=>{"use strict";function dy(){if(!(typeof __REACT_DEVTOOLS_GLOBAL_HOOK__>"u"||typeof __REACT_DEVTOOLS_GLOBAL_HOOK__.checkDCE!="function"))try{__REACT_DEVTOOLS_GLOBAL_HOOK__.checkDCE(dy)}catch(e){console.error(e)}}dy(),fy.exports=uy()});var Jv=cn(Ws=>{"use strict";var Ye=ry(),Zg=P(),C1=ur();function k(e){var t="https://react.dev/errors/"+e;if(1<arguments.length){t+="?args[]="+encodeURIComponent(arguments[1]);for(var n=2;n<arguments.length;n++)t+="&args[]="+encodeURIComponent(arguments[n])}return"Minified React error #"+e+"; visit "+t+" for the full message or use the non-minified dev environment for full errors and additional helpful warnings."}function Jg(e){return!(!e||e.nodeType!==1&&e.nodeType!==9&&e.nodeType!==11)}function Di(e){for(var t=e,n=t;n&&!n.alternate;)t=n,(t.flags&4098)!==0&&(e=t.return),n=t.return;for(;t.return;)t=t.return;return t.tag===3?e:null}function $g(e){if(e.tag===13){var t=e.memoizedState;if(t===null&&(e=e.alternate,e!==null&&(t=e.memoizedState)),t!==null)return t.dehydrated}return null}function eh(e){if(e.tag===31){var t=e.memoizedState;if(t===null&&(e=e.alternate,e!==null&&(t=e.memoizedState)),t!==null)return t.dehydrated}return null}function py(e){if(Di(e)!==e)throw Error(k(188))}function w1(e){var t=e.alternate;if(!t){if(t=Di(e),t===null)throw Error(k(188));return t!==e?null:e}for(var n=e,a=t;;){var o=n.return;if(o===null)break;var l=o.alternate;if(l===null){if(a=o.return,a!==null){n=a;continue}break}if(o.child===l.child){for(l=o.child;l;){if(l===n)return py(o),e;if(l===a)return py(o),t;l=l.sibling}throw Error(k(188))}if(n.return!==a.return)n=o,a=l;else{for(var i=!1,r=o.child;r;){if(r===n){i=!0,n=o,a=l;break}if(r===a){i=!0,a=o,n=l;break}r=r.sibling}if(!i){for(r=l.child;r;){if(r===n){i=!0,n=l,a=o;break}if(r===a){i=!0,a=l,n=o;break}r=r.sibling}if(!i)throw Error(k(189))}}if(n.alternate!==a)throw Error(k(190))}if(n.tag!==3)throw Error(k(188));return n.stateNode.current===n?e:t}function th(e){var t=e.tag;if(t===5||t===26||t===27||t===6)return e;for(e=e.child;e!==null;){if(t=th(e),t!==null)return t;e=e.sibling}return null}function yt(e,t,n,a,o,l){for(;e!==null;){if((e.tag===5||e.tag===27||e.tag===6)&&n(e,a,o,l)||(e.tag!==22||e.memoizedState===null)&&(t||e.tag!==5&&e.tag!==27)&&yt(e.child,t,n,a,o,l))return!0;e=e.sibling}return!1}function po(e){for(e=e.return;e!==null;){if(e.tag===3||e.tag===5||e.tag===27)return e;e=e.return}return null}function my(e){var t=!1;for(e=e.return;e!==null&&(e.tag===4&&(t=!0),!(e.tag===3||e.tag===5||e.tag===27));)e=e.return;return t}function nh(e){var t=[null,null],n=po(e);return n===null||ah(t,e,n.child,{foundSelf:!1}),t}function ah(e,t,n,a){for(;n!==null;){if(n===t)a.foundSelf=!0;else if(n.tag===5||n.tag===27||n.tag===6){if(a.foundSelf)return e[1]=n,!0;e[0]=n}else if((n.tag!==22||n.memoizedState===null)&&ah(e,t,n.child,a))return!0;n=n.sibling}return!1}function Me(e){switch(e.tag){case 5:case 27:case 6:return e.stateNode;case 3:return e.stateNode.containerInfo;default:throw Error(k(559))}}var Io=null,nd=null;function x1(e,t,n){return e===n?!0:e===t?(Io=e,!0):!1}function _1(e,t,n){return e===n?(nd=e,!1):e===t?(nd!==null&&(Io=e),!0):!1}function yy(e){if(e===null)return null;do e=e===null?null:e.return;while(e&&e.tag!==5&&e.tag!==27&&e.tag!==3);return e||null}function ad(e,t,n){for(var a=0,o=e;o;o=n(o))a++;o=0;for(var l=t;l;l=n(l))o++;for(;0<a-o;)e=n(e),a--;for(;0<o-a;)t=n(t),o--;for(;a--;){if(e===t||t!==null&&e===t.alternate)return e;e=n(e),t=n(t)}return null}var ue=Object.assign,A1=Symbol.for("react.element"),dr=Symbol.for("react.transitional.element"),$l=Symbol.for("react.portal"),zo=Symbol.for("react.fragment"),oh=Symbol.for("react.strict_mode"),od=Symbol.for("react.profiler"),lh=Symbol.for("react.consumer"),gn=Symbol.for("react.context"),mf=Symbol.for("react.forward_ref"),ld=Symbol.for("react.suspense"),id=Symbol.for("react.suspense_list"),yf=Symbol.for("react.memo"),pa=Symbol.for("react.lazy"),rd=Symbol.for("react.activity"),L1=Symbol.for("react.legacy_hidden"),O1=Symbol.for("react.memo_cache_sentinel"),sd=Symbol.for("react.view_transition"),N1=Symbol.for("react.recoverable"),gy=Symbol.iterator;function jl(e){return e===null||typeof e!="object"?null:(e=gy&&e[gy]||e["@@iterator"],typeof e=="function"?e:null)}var D1=Symbol.for("react.client.reference");function cd(e){if(e==null)return null;if(typeof e=="function")return e.$$typeof===D1?null:e.displayName||e.name||null;if(typeof e=="string")return e;switch(e){case zo:return"Fragment";case od:return"Profiler";case oh:return"StrictMode";case ld:return"Suspense";case id:return"SuspenseList";case rd:return"Activity";case sd:return"ViewTransition"}if(typeof e=="object")switch(e.$$typeof){case $l:return"Portal";case gn:return e.displayName||"Context";case lh:return(e._context.displayName||"Context")+".Consumer";case mf:var t=e.render;return e=e.displayName,e||(e=t.displayName||t.name||"",e=e!==""?"ForwardRef("+e+")":"ForwardRef"),e;case yf:return t=e.displayName||null,t!==null?t:cd(e.type)||"Memo";case pa:t=e._payload,e=e._init;try{return cd(e(t))}catch{}}return null}var ei=Array.isArray,Y=Zg.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE,J=C1.__DOM_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE,$a={pending:!1,data:null,method:null,action:null},ud=[],Po=-1;function Tn(e){return{current:e}}function Fe(e){0>Po||(e.current=ud[Po],ud[Po]=null,Po--)}function he(e,t){Po++,ud[Po]=e.current,e.current=t}var bn=Tn(null),hi=Tn(null),Ea=Tn(null),Zr=Tn(null);function Jr(e,t){switch(he(Ea,t),he(hi,e),he(bn,null),t.nodeType){case 9:case 11:e=(e=t.documentElement)&&(e=e.namespaceURI)?Lg(e):0;break;default:if(e=t.tagName,t=t.namespaceURI)t=Lg(t),e=xv(t,e);else switch(e){case"svg":e=1;break;case"math":e=2;break;default:e=0}}Fe(bn),he(bn,e)}function il(){Fe(bn),Fe(hi),Fe(Ea)}function dd(e){var t=e.memoizedState;t!==null&&(gl._currentValue=t.memoizedState,he(Zr,e)),t=bn.current;var n=xv(t,e.type);t!==n&&(he(hi,e),he(bn,n))}function $r(e){hi.current===e&&(Fe(bn),Fe(hi)),Zr.current===e&&(Fe(Zr),gl._currentValue=$a)}var Cu,hy;function da(e){if(Cu===void 0)try{throw Error()}catch(n){var t=n.stack.trim().match(/\\n( *(at )?)/);Cu=t&&t[1]||"",hy=-1<n.stack.indexOf(`\n    at`)?" (<anonymous>)":-1<n.stack.indexOf("@")?"@unknown:0:0":""}return`\n`+Cu+e+hy}var wu=!1;function xu(e,t){if(!e||wu)return"";wu=!0;var n=Error.prepareStackTrace;Error.prepareStackTrace=void 0;try{var a={DetermineComponentFrameRoot:function(){try{if(t){var m=function(){throw Error()};if(Object.defineProperty(m.prototype,"props",{set:function(){throw Error()}}),typeof Reflect=="object"&&Reflect.construct){try{Reflect.construct(m,[])}catch(S){var f=S}Reflect.construct(e,[],m)}else{try{m.call()}catch(S){f=S}m=!1;try{var p=Object.getOwnPropertyDescriptor(e.prototype,"props");Object.defineProperty(e.prototype,"props",{configurable:!0,set:function(){throw Error()}}),m=!0,new e}finally{m&&(p!==void 0?Object.defineProperty(e.prototype,"props",p):delete e.prototype.props)}}}else{try{throw Error()}catch(S){f=S}(m=e())&&typeof m.catch=="function"&&m.catch(function(){})}}catch(S){if(S&&f&&typeof S.stack=="string")return[S.stack,f.stack]}return[null,null]}};a.DetermineComponentFrameRoot.displayName="DetermineComponentFrameRoot";var o=Object.getOwnPropertyDescriptor(a.DetermineComponentFrameRoot,"name");o&&o.configurable&&Object.defineProperty(a.DetermineComponentFrameRoot,"name",{value:"DetermineComponentFrameRoot"});var l=a.DetermineComponentFrameRoot(),i=l[0],r=l[1];if(i&&r){var s=i.split(`\n`),c=r.split(`\n`);for(o=a=0;a<s.length&&!s[a].includes("DetermineComponentFrameRoot");)a++;for(;o<c.length&&!c[o].includes("DetermineComponentFrameRoot");)o++;if(a===s.length||o===c.length)for(a=s.length-1,o=c.length-1;1<=a&&0<=o&&s[a]!==c[o];)o--;for(;1<=a&&0<=o;a--,o--)if(s[a]!==c[o]){if(a!==1||o!==1)do if(a--,o--,0>o||s[a]!==c[o]){var d=`\n`+s[a].replace(" at new "," at ");return e.displayName&&d.includes("<anonymous>")&&(d=d.replace("<anonymous>",e.displayName)),d}while(1<=a&&0<=o);break}}}finally{wu=!1,Error.prepareStackTrace=n}return(n=e?e.displayName||e.name:"")?da(n):""}function M1(e,t){switch(e.tag){case 26:case 27:case 5:return da(e.type);case 16:return da("Lazy");case 13:return e.child!==t&&t!==null?da("Suspense Fallback"):da("Suspense");case 19:return da("SuspenseList");case 0:case 15:return xu(e.type,!1);case 11:return xu(e.type.render,!1);case 1:return xu(e.type,!0);case 31:return da("Activity");case 30:return da("ViewTransition");default:return""}}function Sy(e){try{var t="",n=null;do t+=M1(e,n),n=e,e=e.return;while(e);return t}catch(a){return`\nError generating stack: `+a.message+`\n`+a.stack}}var fd=Object.prototype.hasOwnProperty,gf=Ye.unstable_scheduleCallback,_u=Ye.unstable_cancelCallback,Y1=Ye.unstable_shouldYield,B1=Ye.unstable_requestPaint,Rt=Ye.unstable_now,H1=Ye.unstable_getCurrentPriorityLevel,ih=Ye.unstable_ImmediatePriority,rh=Ye.unstable_UserBlockingPriority,es=Ye.unstable_NormalPriority,I1=Ye.unstable_LowPriority,sh=Ye.unstable_IdlePriority,z1=Ye.log,P1=Ye.unstable_setDisableYieldValue,Mi=null,Ct=null;function ga(e){if(typeof z1=="function"&&P1(e),Ct&&typeof Ct.setStrictMode=="function")try{Ct.setStrictMode(Mi,e)}catch{}}var wt=Math.clz32?Math.clz32:G1,U1=Math.log,K1=Math.LN2;function G1(e){return e>>>=0,e===0?32:31-(U1(e)/K1|0)|0}var fr=256,pr=262144,mr=4194304;function Fa(e){var t=e&42;if(t!==0)return t;switch(e&-e){case 1:return 1;case 2:return 2;case 4:return 4;case 8:return 8;case 16:return 16;case 32:return 32;case 64:return 64;case 128:return 128;case 256:case 512:case 1024:case 2048:case 4096:case 8192:case 16384:case 32768:case 65536:case 131072:return e&-e;case 262144:case 524288:case 1048576:case 2097152:return e&3932160;case 4194304:case 8388608:case 16777216:case 33554432:return e&62914560;case 67108864:return 67108864;case 134217728:return 134217728;case 268435456:return 268435456;case 536870912:return 536870912;case 1073741824:return 0;default:return e}}function ws(e,t,n){var a=e.pendingLanes;if(a===0)return 0;var o=0,l=e.suspendedLanes,i=e.pingedLanes;e=e.warmLanes;var r=a&134217727;return r!==0?(a=r&~l,a!==0?o=Fa(a):(i&=r,i!==0?o=Fa(i):n||(n=r&~e,n!==0&&(o=Fa(n))))):(r=a&~l,r!==0?o=Fa(r):i!==0?o=Fa(i):n||(n=a&~e,n!==0&&(o=Fa(n)))),o===0?0:t!==0&&t!==o&&(t&l)===0&&(l=o&-o,n=t&-t,l>=n||l===32&&(n&4194048)!==0)?t:o}function Yi(e,t){return(e.pendingLanes&~(e.suspendedLanes&~e.pingedLanes)&t)===0}function ch(e,t){(t&8)!==0&&(t|=t&32);var n=e.entangledLanes;if(n!==0)for(e=e.entanglements,n&=t;0<n;){var a=31-wt(n),o=1<<a;t|=e[a],n&=~o}return t}function V1(e,t){switch(e){case 1:case 2:case 4:case 8:case 64:return t+250;case 16:case 32:case 128:case 256:case 512:case 1024:case 2048:case 4096:case 8192:case 16384:case 32768:case 65536:case 131072:case 262144:case 524288:case 1048576:case 2097152:return t+5e3;case 4194304:case 8388608:case 16777216:case 33554432:return-1;case 67108864:case 134217728:case 268435456:case 536870912:case 1073741824:return-1;default:return-1}}function uh(){var e=mr;return mr<<=1,(mr&62914560)===0&&(mr=4194304),e}function Au(e){for(var t=[],n=0;31>n;n++)t.push(e);return t}function Bi(e,t){e.pendingLanes|=t,t!==268435456&&(e.suspendedLanes=0,e.pingedLanes=0,e.warmLanes=0)}function W1(e,t,n,a,o,l){var i=e.pendingLanes;e.pendingLanes=n,e.suspendedLanes=0,e.pingedLanes=0,e.warmLanes=0,e.expiredLanes&=n,e.entangledLanes&=n,e.errorRecoveryDisabledLanes&=n,e.shellSuspendCounter=0;var r=e.entanglements,s=e.expirationTimes,c=e.hiddenUpdates;for(n=i&~n;0<n;){var d=31-wt(n),m=1<<d;r[d]=0,s[d]=-1;var f=c[d];if(f!==null)for(c[d]=null,d=0;d<f.length;d++){var p=f[d];p!==null&&(p.lane&=-536870913)}n&=~m}a!==0&&dh(e,a,0),l!==0&&o===0&&e.tag!==0&&(e.suspendedLanes|=l&~(i&~t))}function dh(e,t,n){e.pendingLanes|=t,e.suspendedLanes&=~t;var a=31-wt(t);e.entangledLanes|=t,e.entanglements[a]=e.entanglements[a]|1073741824|n&261930}function fh(e,t){var n=e.entangledLanes|=t;for(e=e.entanglements;n;){var a=31-wt(n),o=1<<a;o&t|e[a]&t&&(e[a]|=t),n&=~o}}function ph(e,t){var n=t&-t;return n=(n&42)!==0?1:hf(n),(n&(e.suspendedLanes|t))!==0?0:n}function hf(e){switch(e){case 2:e=1;break;case 8:e=4;break;case 32:e=16;break;case 256:case 512:case 1024:case 2048:case 4096:case 8192:case 16384:case 32768:case 65536:case 131072:case 262144:case 524288:case 1048576:case 2097152:case 4194304:case 8388608:case 16777216:case 33554432:e=128;break;case 268435456:e=134217728;break;default:e=0}return e}function Sf(e){return e&=-e,2<e?8<e?(e&134217727)!==0?32:268435456:8:2}function mh(){var e=J.p;return e!==0?e:(e=window.event,e===void 0?32:Xv(e.type))}function vy(e,t){var n=J.p;try{return J.p=e,t()}finally{J.p=n}}var jn=Math.random().toString(36).slice(2),qe="__reactFiber$"+jn,gt="__reactProps$"+jn,vl="__reactContainer$"+jn,by="__reactEvents$"+jn,q1="__reactListeners$"+jn,j1="__reactHandles$"+jn,ky="__reactResources$"+jn,Hi="__reactMarker$"+jn,ts="__reactLoad$"+jn;function xs(e){delete e[qe],delete e[gt],delete e[q1],delete e[j1]}function Za(e){var t;if(t=e[qe])return t;for(var n=e.parentNode;n;){if(t=n[vl]||n[qe]){if(n=t.alternate,t.child!==null||n!==null&&n.child!==null)for(e=Ig(e);e!==null;){if(n=e[qe])return n;e=Ig(e)}return t}e=n,n=e.parentNode}return null}function bl(e){if(e=e[qe]||e[vl]){var t=e.tag;if(t===5||t===6||t===13||t===31||t===26||t===27||t===3)return e}return null}function ti(e){var t=e.tag;if(t===5||t===26||t===27||t===6)return e.stateNode;throw Error(k(33))}function Qo(e){var t=e[ky];return t||(t=e[ky]={hoistableStyles:new Map,hoistableScripts:new Map}),t}function Ue(e){e[Hi]=!0}function yh(e){e[ts]=void 0}var gh=new Set,hh={};function mo(e,t){rl(e,t),rl(e+"Capture",t)}function rl(e,t){for(hh[e]=t,e=0;e<t.length;e++)gh.add(t[e])}var F1=RegExp("^[:A-Z_a-z\\\\u00C0-\\\\u00D6\\\\u00D8-\\\\u00F6\\\\u00F8-\\\\u02FF\\\\u0370-\\\\u037D\\\\u037F-\\\\u1FFF\\\\u200C-\\\\u200D\\\\u2070-\\\\u218F\\\\u2C00-\\\\u2FEF\\\\u3001-\\\\uD7FF\\\\uF900-\\\\uFDCF\\\\uFDF0-\\\\uFFFD][:A-Z_a-z\\\\u00C0-\\\\u00D6\\\\u00D8-\\\\u00F6\\\\u00F8-\\\\u02FF\\\\u0370-\\\\u037D\\\\u037F-\\\\u1FFF\\\\u200C-\\\\u200D\\\\u2070-\\\\u218F\\\\u2C00-\\\\u2FEF\\\\u3001-\\\\uD7FF\\\\uF900-\\\\uFDCF\\\\uFDF0-\\\\uFFFD\\\\-.0-9\\\\u00B7\\\\u0300-\\\\u036F\\\\u203F-\\\\u2040]*$"),Ey={},Ty={};function X1(e){return fd.call(Ty,e)?!0:fd.call(Ey,e)?!1:F1.test(e)?Ty[e]=!0:(Ey[e]=!0,!1)}var X=!1;function Ry(){var e=X;return X=!1,e}function Nr(e,t,n){if(X1(t))if(n===null)e.removeAttribute(t);else{switch(typeof n){case"undefined":case"function":case"symbol":e.removeAttribute(t);return;case"boolean":var a=t.toLowerCase().slice(0,5);if(a!=="data-"&&a!=="aria-"){e.removeAttribute(t);return}}e.setAttribute(t,n)}}function yr(e,t,n){if(n===null)e.removeAttribute(t);else{switch(typeof n){case"undefined":case"function":case"symbol":case"boolean":e.removeAttribute(t);return}e.setAttribute(t,n)}}function Yn(e,t,n,a){if(a===null)e.removeAttribute(n);else{switch(typeof a){case"undefined":case"function":case"symbol":case"boolean":e.removeAttribute(n);return}e.setAttributeNS(t,n,a)}}function bt(e){switch(typeof e){case"bigint":case"boolean":case"number":case"string":case"undefined":return e;case"object":return e;default:return""}}function Sh(e){var t=e.type;return(e=e.nodeName)&&e.toLowerCase()==="input"&&(t==="checkbox"||t==="radio")}function Q1(e,t,n){var a=Object.getOwnPropertyDescriptor(e.constructor.prototype,t);if(!e.hasOwnProperty(t)&&typeof a<"u"&&typeof a.get=="function"&&typeof a.set=="function"){var o=a.get,l=a.set;return Object.defineProperty(e,t,{configurable:!0,get:function(){return o.call(this)},set:function(i){n=""+i,l.call(this,i)}}),Object.defineProperty(e,t,{enumerable:a.enumerable}),{getValue:function(){return n},setValue:function(i){n=""+i},stopTracking:function(){e._valueTracker=null,delete e[t]}}}}function pd(e){if(!e._valueTracker){var t=Sh(e)?"checked":"value";e._valueTracker=Q1(e,t,""+e[t])}}function vh(e){if(!e)return!1;var t=e._valueTracker;if(!t)return!0;var n=t.getValue(),a="";return e&&(a=Sh(e)?e.checked?"true":"false":e.value),e=a,e!==n?(t.setValue(e),!0):!1}var Z1=/[\\n"\\\\]/g;function zt(e){return e.replace(Z1,function(t){return"\\\\"+t.charCodeAt(0).toString(16)+" "})}function md(e,t,n,a,o,l,i,r){e.name="",i!=null&&typeof i!="function"&&typeof i!="symbol"&&typeof i!="boolean"?e.type=i:e.removeAttribute("type"),t!=null?i==="number"?(t===0&&e.value===""||e.value!=t)&&(e.value=""+bt(t)):e.value!==""+bt(t)&&(e.value=""+bt(t)):i!=="submit"&&i!=="reset"||e.removeAttribute("value"),t!=null?i==="number"&&e.value==t?Lu(e,bt(e.value)):Lu(e,bt(t)):n!=null?Lu(e,bt(n)):a!=null&&e.removeAttribute("value"),o==null&&l!=null&&(e.defaultChecked=!!l),o!=null&&(e.checked=o&&typeof o!="function"&&typeof o!="symbol"),r!=null&&typeof r!="function"&&typeof r!="symbol"&&typeof r!="boolean"?e.name=""+bt(r):e.removeAttribute("name")}function bh(e,t,n,a,o,l,i,r){if(l!=null&&typeof l!="function"&&typeof l!="symbol"&&typeof l!="boolean"&&(e.type=l),t!=null||n!=null){if(!(l!=="submit"&&l!=="reset"||t!=null)){pd(e);return}n=n!=null?""+bt(n):"",t=t!=null?""+bt(t):n,r||t===e.value||(e.value=t),e.defaultValue=t}a=a??o,a=typeof a!="function"&&typeof a!="symbol"&&!!a,e.checked=r?e.checked:!!a,e.defaultChecked=!!a,i!=null&&typeof i!="function"&&typeof i!="symbol"&&typeof i!="boolean"&&(e.name=i),pd(e)}function Lu(e,t){e.defaultValue!==""+t&&(e.defaultValue=""+t)}function Zo(e,t,n,a){if(e=e.options,t){t={};for(var o=0;o<n.length;o++)t["$"+n[o]]=!0;for(n=0;n<e.length;n++)o=t.hasOwnProperty("$"+e[n].value),e[n].selected!==o&&(e[n].selected=o),o&&a&&(e[n].defaultSelected=!0)}else{for(n=""+bt(n),t=null,o=0;o<e.length;o++){if(e[o].value===n){e[o].selected=!0,a&&(e[o].defaultSelected=!0);return}t!==null||e[o].disabled||(t=e[o])}t!==null&&(t.selected=!0)}}function kh(e,t,n){if(t!=null&&(t=""+bt(t),t!==e.value&&(e.value=t),n==null)){e.defaultValue!==t&&(e.defaultValue=t);return}e.defaultValue=n!=null?""+bt(n):""}function Eh(e,t,n,a){if(t==null){if(a!=null){if(n!=null)throw Error(k(92));if(ei(a)){if(1<a.length)throw Error(k(93));a=a[0]}n=a}n==null&&(n=""),t=n}n=bt(t),e.defaultValue=n,a=e.textContent,a===n&&a!==""&&a!==null&&(e.value=a),pd(e)}function sl(e,t){if(t){var n=e.firstChild;if(n&&n===e.lastChild&&n.nodeType===3){n.nodeValue=t;return}}e.textContent=t}var J1=new Set("animationIterationCount aspectRatio borderImageOutset borderImageSlice borderImageWidth boxFlex boxFlexGroup boxOrdinalGroup columnCount columns flex flexGrow flexPositive flexShrink flexNegative flexOrder gridArea gridRow gridRowEnd gridRowSpan gridRowStart gridColumn gridColumnEnd gridColumnSpan gridColumnStart fontWeight lineClamp lineHeight opacity order orphans scale tabSize widows zIndex zoom fillOpacity floodOpacity stopOpacity strokeDasharray strokeDashoffset strokeMiterlimit strokeOpacity strokeWidth MozAnimationIterationCount MozBoxFlex MozBoxFlexGroup MozLineClamp msAnimationIterationCount msFlex msZoom msFlexGrow msFlexNegative msFlexOrder msFlexPositive msFlexShrink msGridColumn msGridColumnSpan msGridRow msGridRowSpan WebkitAnimationIterationCount WebkitBoxFlex WebKitBoxFlexGroup WebkitBoxOrdinalGroup WebkitColumnCount WebkitColumns WebkitFlex WebkitFlexGrow WebkitFlexPositive WebkitFlexShrink WebkitLineClamp".split(" "));function Cy(e,t,n){var a=t.indexOf("--")===0;n==null||typeof n=="boolean"||n===""?a?e.setProperty(t,""):t==="float"?e.cssFloat="":e[t]="":a?e.setProperty(t,n):typeof n!="number"||n===0||J1.has(t)?t==="float"?e.cssFloat=n:e[t]=(""+n).trim():e[t]=n+"px"}function Th(e,t,n){if(t!=null&&typeof t!="object")throw Error(k(62));if(e=e.style,n!=null){for(var a in n)!n.hasOwnProperty(a)||t!=null&&t.hasOwnProperty(a)||(a.indexOf("--")===0?e.setProperty(a,""):a==="float"?e.cssFloat="":e[a]="",X=!0);for(var o in t)a=t[o],t.hasOwnProperty(o)&&n[o]!==a&&(Cy(e,o,a),X=!0)}else for(var l in t)t.hasOwnProperty(l)&&Cy(e,l,t[l])}function vf(e){if(e.indexOf("-")===-1)return!1;switch(e){case"annotation-xml":case"color-profile":case"font-face":case"font-face-src":case"font-face-uri":case"font-face-format":case"font-face-name":case"missing-glyph":return!1;default:return!0}}var $1=new Map([["acceptCharset","accept-charset"],["htmlFor","for"],["httpEquiv","http-equiv"],["crossOrigin","crossorigin"],["accentHeight","accent-height"],["alignmentBaseline","alignment-baseline"],["arabicForm","arabic-form"],["baselineShift","baseline-shift"],["capHeight","cap-height"],["clipPath","clip-path"],["clipRule","clip-rule"],["colorInterpolation","color-interpolation"],["colorInterpolationFilters","color-interpolation-filters"],["colorProfile","color-profile"],["colorRendering","color-rendering"],["dominantBaseline","dominant-baseline"],["enableBackground","enable-background"],["fillOpacity","fill-opacity"],["fillRule","fill-rule"],["floodColor","flood-color"],["floodOpacity","flood-opacity"],["fontFamily","font-family"],["fontSize","font-size"],["fontSizeAdjust","font-size-adjust"],["fontStretch","font-stretch"],["fontStyle","font-style"],["fontVariant","font-variant"],["fontWeight","font-weight"],["glyphName","glyph-name"],["glyphOrientationHorizontal","glyph-orientation-horizontal"],["glyphOrientationVertical","glyph-orientation-vertical"],["horizAdvX","horiz-adv-x"],["horizOriginX","horiz-origin-x"],["imageRendering","image-rendering"],["letterSpacing","letter-spacing"],["lightingColor","lighting-color"],["markerEnd","marker-end"],["markerMid","marker-mid"],["markerStart","marker-start"],["maskType","mask-type"],["overlinePosition","overline-position"],["overlineThickness","overline-thickness"],["paintOrder","paint-order"],["panose-1","panose-1"],["pointerEvents","pointer-events"],["renderingIntent","rendering-intent"],["shapeRendering","shape-rendering"],["stopColor","stop-color"],["stopOpacity","stop-opacity"],["strikethroughPosition","strikethrough-position"],["strikethroughThickness","strikethrough-thickness"],["strokeDasharray","stroke-dasharray"],["strokeDashoffset","stroke-dashoffset"],["strokeLinecap","stroke-linecap"],["strokeLinejoin","stroke-linejoin"],["strokeMiterlimit","stroke-miterlimit"],["strokeOpacity","stroke-opacity"],["strokeWidth","stroke-width"],["textAnchor","text-anchor"],["textDecoration","text-decoration"],["textRendering","text-rendering"],["transformOrigin","transform-origin"],["underlinePosition","underline-position"],["underlineThickness","underline-thickness"],["unicodeBidi","unicode-bidi"],["unicodeRange","unicode-range"],["unitsPerEm","units-per-em"],["vAlphabetic","v-alphabetic"],["vHanging","v-hanging"],["vIdeographic","v-ideographic"],["vMathematical","v-mathematical"],["vectorEffect","vector-effect"],["vertAdvY","vert-adv-y"],["vertOriginX","vert-origin-x"],["vertOriginY","vert-origin-y"],["wordSpacing","word-spacing"],["writingMode","writing-mode"],["xmlnsXlink","xmlns:xlink"],["xHeight","x-height"]]),ew=/^[\\u0000-\\u001F ]*j[\\r\\n\\t]*a[\\r\\n\\t]*v[\\r\\n\\t]*a[\\r\\n\\t]*s[\\r\\n\\t]*c[\\r\\n\\t]*r[\\r\\n\\t]*i[\\r\\n\\t]*p[\\r\\n\\t]*t[\\r\\n\\t]*:/i;function Dr(e){return ew.test(""+e)?"javascript:throw new Error(\'React has blocked a javascript: URL as a security precaution.\')":e}function hn(){}var yd=null;function bf(e){return e=e.target||e.srcElement||window,e.correspondingUseElement&&(e=e.correspondingUseElement),e.nodeType===3?e.parentNode:e}var Uo=null,Jo=null;function wy(e){var t=bl(e);if(t&&(e=t.stateNode)){var n=e[gt]||null;e:switch(e=t.stateNode,t.type){case"input":if(md(e,n.value,n.defaultValue,n.defaultValue,n.checked,n.defaultChecked,n.type,n.name),t=n.name,n.type==="radio"&&t!=null){for(n=e;n.parentNode;)n=n.parentNode;for(n=n.querySelectorAll(\'input[name="\'+zt(""+t)+\'"][type="radio"]\'),t=0;t<n.length;t++){var a=n[t];if(a!==e&&a.form===e.form){var o=a[gt]||null;if(!o)throw Error(k(90));md(a,o.value,o.defaultValue,o.defaultValue,o.checked,o.defaultChecked,o.type,o.name)}}for(t=0;t<n.length;t++)a=n[t],a.form===e.form&&vh(a)}break e;case"textarea":kh(e,n.value,n.defaultValue);break e;case"select":t=n.value,t!=null&&Zo(e,!!n.multiple,t,!1)}}}var Ou=!1;function Rh(e,t,n){if(Ou)return e(t,n);Ou=!0;try{var a=e(t);return a}finally{if(Ou=!1,(Uo!==null||Jo!==null)&&(Us(),Uo&&(t=Uo,e=Jo,Jo=Uo=null,wy(t),e)))for(t=0;t<e.length;t++)wy(e[t])}}function Si(e,t){var n=e.stateNode;if(n===null)return null;var a=n[gt]||null;if(a===null)return null;n=a[t];e:switch(t){case"onClick":case"onClickCapture":case"onDoubleClick":case"onDoubleClickCapture":case"onMouseDown":case"onMouseDownCapture":case"onMouseMove":case"onMouseMoveCapture":case"onMouseUp":case"onMouseUpCapture":case"onMouseEnter":(a=!a.disabled)||(e=e.type,a=!(e==="button"||e==="input"||e==="select"||e==="textarea")),e=!a;break e;default:e=!1}if(e)return null;if(n&&typeof n!="function")throw Error(k(231,t,typeof n));return n}var Un=!(typeof window>"u"||typeof window.document>"u"||typeof window.document.createElement>"u"),gd=!1;if(Un)try{No={},Object.defineProperty(No,"passive",{get:function(){gd=!0}}),window.addEventListener("test",No,No),window.removeEventListener("test",No,No)}catch{gd=!1}var No,ha=null,kf=null,Mr=null;function Ch(){if(Mr)return Mr;var e,t=kf,n=t.length,a,o="value"in ha?ha.value:ha.textContent,l=o.length;for(e=0;e<n&&t[e]===o[e];e++);var i=n-e;for(a=1;a<=i&&t[n-a]===o[l-a];a++);return Mr=o.slice(e,1<a?1-a:void 0)}function Yr(e){var t=e.keyCode;return"charCode"in e?(e=e.charCode,e===0&&t===13&&(e=13)):e=t,e===10&&(e=13),32<=e||e===13?e:0}function gr(){return!0}function xy(){return!1}function st(e){function t(n,a,o,l,i){this._reactName=n,this._targetInst=o,this.type=a,this.nativeEvent=l,this.target=i,this.currentTarget=null;for(var r in e)e.hasOwnProperty(r)&&(n=e[r],this[r]=n?n(l):l[r]);return this.isDefaultPrevented=(l.defaultPrevented!=null?l.defaultPrevented:l.returnValue===!1)?gr:xy,this.isPropagationStopped=xy,this}return ue(t.prototype,{preventDefault:function(){this.defaultPrevented=!0;var n=this.nativeEvent;n&&(n.preventDefault?n.preventDefault():typeof n.returnValue!="unknown"&&(n.returnValue=!1),this.isDefaultPrevented=gr)},stopPropagation:function(){var n=this.nativeEvent;n&&(n.stopPropagation?n.stopPropagation():typeof n.cancelBubble!="unknown"&&(n.cancelBubble=!0),this.isPropagationStopped=gr)},persist:function(){},isPersistent:gr}),t}var Ha={eventPhase:0,bubbles:0,cancelable:0,timeStamp:function(e){return e.timeStamp||Date.now()},defaultPrevented:0,isTrusted:0},_s=st(Ha),Ii=ue({},Ha,{view:0,detail:0}),tw=st(Ii),Nu,Du,Fl,As=ue({},Ii,{screenX:0,screenY:0,clientX:0,clientY:0,pageX:0,pageY:0,ctrlKey:0,shiftKey:0,altKey:0,metaKey:0,getModifierState:Ef,button:0,buttons:0,relatedTarget:function(e){return e.relatedTarget===void 0?e.fromElement===e.srcElement?e.toElement:e.fromElement:e.relatedTarget},movementX:function(e){return"movementX"in e?e.movementX:(e!==Fl&&(Fl&&e.type==="mousemove"?(Nu=e.screenX-Fl.screenX,Du=e.screenY-Fl.screenY):Du=Nu=0,Fl=e),Nu)},movementY:function(e){return"movementY"in e?e.movementY:Du}}),_y=st(As),nw=ue({},As,{dataTransfer:0}),aw=st(nw),ow=ue({},Ii,{relatedTarget:0}),Mu=st(ow),lw=ue({},Ha,{animationName:0,elapsedTime:0,pseudoElement:0}),iw=st(lw),rw=ue({},Ha,{clipboardData:function(e){return"clipboardData"in e?e.clipboardData:window.clipboardData}}),sw=st(rw),cw=ue({},Ha,{data:0}),Ay=st(cw),uw={Esc:"Escape",Spacebar:" ",Left:"ArrowLeft",Up:"ArrowUp",Right:"ArrowRight",Down:"ArrowDown",Del:"Delete",Win:"OS",Menu:"ContextMenu",Apps:"ContextMenu",Scroll:"ScrollLock",MozPrintableKey:"Unidentified"},dw={8:"Backspace",9:"Tab",12:"Clear",13:"Enter",16:"Shift",17:"Control",18:"Alt",19:"Pause",20:"CapsLock",27:"Escape",32:" ",33:"PageUp",34:"PageDown",35:"End",36:"Home",37:"ArrowLeft",38:"ArrowUp",39:"ArrowRight",40:"ArrowDown",45:"Insert",46:"Delete",112:"F1",113:"F2",114:"F3",115:"F4",116:"F5",117:"F6",118:"F7",119:"F8",120:"F9",121:"F10",122:"F11",123:"F12",144:"NumLock",145:"ScrollLock",224:"Meta"},fw={Alt:"altKey",Control:"ctrlKey",Meta:"metaKey",Shift:"shiftKey"};function pw(e){var t=this.nativeEvent;return t.getModifierState?t.getModifierState(e):(e=fw[e])?!!t[e]:!1}function Ef(){return pw}var mw=ue({},Ii,{key:function(e){if(e.key){var t=uw[e.key]||e.key;if(t!=="Unidentified")return t}return e.type==="keypress"?(e=Yr(e),e===13?"Enter":String.fromCharCode(e)):e.type==="keydown"||e.type==="keyup"?dw[e.keyCode]||"Unidentified":""},code:0,location:0,ctrlKey:0,shiftKey:0,altKey:0,metaKey:0,repeat:0,locale:0,getModifierState:Ef,charCode:function(e){return e.type==="keypress"?Yr(e):0},keyCode:function(e){return e.type==="keydown"||e.type==="keyup"?e.keyCode:0},which:function(e){return e.type==="keypress"?Yr(e):e.type==="keydown"||e.type==="keyup"?e.keyCode:0}}),yw=st(mw),gw=ue({},As,{pointerId:0,width:0,height:0,pressure:0,tangentialPressure:0,tiltX:0,tiltY:0,twist:0,pointerType:0,isPrimary:0}),Ly=st(gw),hw=ue({},Ha,{submitter:0}),Sw=st(hw),vw=ue({},Ii,{touches:0,targetTouches:0,changedTouches:0,altKey:0,metaKey:0,ctrlKey:0,shiftKey:0,getModifierState:Ef}),bw=st(vw),kw=ue({},Ha,{propertyName:0,elapsedTime:0,pseudoElement:0}),Ew=st(kw),Tw=ue({},As,{deltaX:function(e){return"deltaX"in e?e.deltaX:"wheelDeltaX"in e?-e.wheelDeltaX:0},deltaY:function(e){return"deltaY"in e?e.deltaY:"wheelDeltaY"in e?-e.wheelDeltaY:"wheelDelta"in e?-e.wheelDelta:0},deltaZ:0,deltaMode:0}),Rw=st(Tw),Cw=ue({},Ha,{newState:0,oldState:0,source:0}),ww=st(Cw),xw=[9,13,27,32],Tf=Un&&"CompositionEvent"in window,oi=null;Un&&"documentMode"in document&&(oi=document.documentMode);var _w=Un&&"TextEvent"in window&&!oi,wh=Un&&(!Tf||oi&&8<oi&&11>=oi),Oy=" ",Ny=!1;function xh(e,t){switch(e){case"keyup":return xw.indexOf(t.keyCode)!==-1;case"keydown":return t.keyCode!==229;case"keypress":case"mousedown":case"focusout":return!0;default:return!1}}function _h(e){return e=e.detail,typeof e=="object"&&"data"in e?e.data:null}var Ko=!1;function Aw(e,t){switch(e){case"compositionend":return _h(t);case"keypress":return t.which!==32?null:(Ny=!0,Oy);case"textInput":return e=t.data,e===Oy&&Ny?null:e;default:return null}}function Lw(e,t){if(Ko)return e==="compositionend"||!Tf&&xh(e,t)?(e=Ch(),Mr=kf=ha=null,Ko=!1,e):null;switch(e){case"paste":return null;case"keypress":if(!(t.ctrlKey||t.altKey||t.metaKey)||t.ctrlKey&&t.altKey){if(t.char&&1<t.char.length)return t.char;if(t.which)return String.fromCharCode(t.which)}return null;case"compositionend":return wh&&t.locale!=="ko"?null:t.data;default:return null}}var Ow={color:!0,date:!0,datetime:!0,"datetime-local":!0,email:!0,month:!0,number:!0,password:!0,range:!0,search:!0,tel:!0,text:!0,time:!0,url:!0,week:!0};function Dy(e){var t=e&&e.nodeName&&e.nodeName.toLowerCase();return t==="input"?!!Ow[e.type]:t==="textarea"}function Ah(e,t,n,a){Uo?Jo?Jo.push(a):Jo=[a]:Uo=a,t=Ts(t,"onChange"),0<t.length&&(n=new _s("onChange","change",null,n,a),e.push({event:n,listeners:t}))}var li=null,vi=null;function Nw(e){Rv(e,0)}function Ls(e){var t=ti(e);if(vh(t))return e}function My(e,t){if(e==="change")return t}var Lh=!1;Un&&(Un?(Sr="oninput"in document,Sr||(Yu=document.createElement("div"),Yu.setAttribute("oninput","return;"),Sr=typeof Yu.oninput=="function"),hr=Sr):hr=!1,Lh=hr&&(!document.documentMode||9<document.documentMode));var hr,Sr,Yu;function Yy(){li&&(li.detachEvent("onpropertychange",Oh),vi=li=null)}function Oh(e){if(e.propertyName==="value"&&Ls(vi)){var t=[];Ah(t,vi,e,bf(e)),Rh(Nw,t)}}function Dw(e,t,n){e==="focusin"?(Yy(),li=t,vi=n,li.attachEvent("onpropertychange",Oh)):e==="focusout"&&Yy()}function Mw(e){if(e==="selectionchange"||e==="keyup"||e==="keydown")return Ls(vi)}function Yw(e,t){if(e==="click")return Ls(t)}function Bw(e,t){if(e==="input"||e==="change")return Ls(t)}function Hw(e,t){return e===t&&(e!==0||1/e===1/t)||e!==e&&t!==t}var _t=typeof Object.is=="function"?Object.is:Hw;function bi(e,t){if(_t(e,t))return!0;if(typeof e!="object"||e===null||typeof t!="object"||t===null)return!1;var n=Object.keys(e),a=Object.keys(t);if(n.length!==a.length)return!1;for(a=0;a<n.length;a++){var o=n[a];if(!fd.call(t,o)||!_t(e[o],t[o]))return!1}return!0}function hd(e){if(e=e||(typeof document<"u"?document:void 0),typeof e>"u")return null;try{return e.activeElement||e.body}catch{return e.body}}function By(e){for(;e&&e.firstChild;)e=e.firstChild;return e}function Hy(e,t){var n=By(e);e=0;for(var a;n;){if(n.nodeType===3){if(a=e+n.textContent.length,e<=t&&a>=t)return{node:n,offset:t-e};e=a}e:{for(;n;){if(n.nextSibling){n=n.nextSibling;break e}n=n.parentNode}n=void 0}n=By(n)}}function Nh(e,t){return e&&t?e===t?!0:e&&e.nodeType===3?!1:t&&t.nodeType===3?Nh(e,t.parentNode):"contains"in e?e.contains(t):e.compareDocumentPosition?!!(e.compareDocumentPosition(t)&16):!1:!1}function Dh(e){e=e!=null&&e.ownerDocument!=null&&e.ownerDocument.defaultView!=null?e.ownerDocument.defaultView:window;for(var t=hd(e.document);t instanceof e.HTMLIFrameElement;){try{var n=typeof t.contentWindow.location.href=="string"}catch{n=!1}if(n)e=t.contentWindow;else break;t=hd(e.document)}return t}function Rf(e){var t=e&&e.nodeName&&e.nodeName.toLowerCase();return t&&(t==="input"&&(e.type==="text"||e.type==="search"||e.type==="tel"||e.type==="url"||e.type==="password")||t==="textarea"||e.contentEditable==="true")}var Iw=Un&&"documentMode"in document&&11>=document.documentMode,Go=null,Sd=null,ii=null,vd=!1;function Iy(e,t,n){var a=n.window===n?n.document:n.nodeType===9?n:n.ownerDocument;vd||Go==null||Go!==hd(a)||(a=Go,"selectionStart"in a&&Rf(a)?a={start:a.selectionStart,end:a.selectionEnd}:(a=(a.ownerDocument&&a.ownerDocument.defaultView||window).getSelection(),a={anchorNode:a.anchorNode,anchorOffset:a.anchorOffset,focusNode:a.focusNode,focusOffset:a.focusOffset}),ii&&bi(ii,a)||(ii=a,a=Ts(Sd,"onSelect"),0<a.length&&(t=new _s("onSelect","select",null,t,n),e.push({event:t,listeners:a}),t.target=Go)))}function qa(e,t){var n={};return n[e.toLowerCase()]=t.toLowerCase(),n["Webkit"+e]="webkit"+t,n["Moz"+e]="moz"+t,n}var Vo={animationend:qa("Animation","AnimationEnd"),animationiteration:qa("Animation","AnimationIteration"),animationstart:qa("Animation","AnimationStart"),transitionrun:qa("Transition","TransitionRun"),transitionstart:qa("Transition","TransitionStart"),transitioncancel:qa("Transition","TransitionCancel"),transitionend:qa("Transition","TransitionEnd")},Bu={},Mh={};Un&&(Mh=document.createElement("div").style,"AnimationEvent"in window||(delete Vo.animationend.animation,delete Vo.animationiteration.animation,delete Vo.animationstart.animation),"TransitionEvent"in window||delete Vo.transitionend.transition);function yo(e){if(Bu[e])return Bu[e];if(!Vo[e])return e;var t=Vo[e],n;for(n in t)if(t.hasOwnProperty(n)&&n in Mh)return Bu[e]=t[n];return e}var Yh=yo("animationend"),Bh=yo("animationiteration"),Hh=yo("animationstart"),zw=yo("transitionrun"),Pw=yo("transitionstart"),Uw=yo("transitioncancel"),Ih=yo("transitionend"),zh=new Map,bd="abort auxClick beforeToggle cancel canPlay canPlayThrough click close contextMenu copy cut drag dragEnd dragEnter dragExit dragLeave dragOver dragStart drop durationChange emptied encrypted ended error fullscreenChange fullscreenError gotPointerCapture input invalid keyDown keyPress keyUp load loadedData loadedMetadata loadStart lostPointerCapture mouseDown mouseMove mouseOut mouseOver mouseUp paste pause play playing pointerCancel pointerDown pointerMove pointerOut pointerOver pointerUp progress rateChange reset resize seeked seeking stalled submit suspend timeUpdate touchCancel touchEnd touchStart volumeChange scroll toggle touchMove waiting wheel".split(" ");bd.push("scrollEnd");function Jt(e,t){zh.set(e,t),mo(t,[e])}var Kw=0;function Kn(e,t){if(e.name!=null&&e.name!=="auto")return e.name;if(t.autoName!==null)return t.autoName;e=Zt.identifierPrefix;var n=Kw++;return e="_"+e+"t_"+n.toString(32)+"_",t.autoName=e}function zy(e){if(e==null||typeof e=="string")return e;var t=null,n=ll;if(n!==null)for(var a=0;a<n.length;a++){var o=e[n[a]];if(o!=null){if(o==="none")return"none";t=t==null?o:t+(" "+o)}}return t??e.default}function Fn(e,t){return e=zy(e),t=zy(t),t==null?e==="auto"?null:e:t==="auto"?null:t}var ns=typeof reportError=="function"?reportError:function(e){if(typeof window=="object"&&typeof window.ErrorEvent=="function"){var t=new window.ErrorEvent("error",{bubbles:!0,cancelable:!0,message:typeof e=="object"&&e!==null&&typeof e.message=="string"?String(e.message):String(e),error:e});if(!window.dispatchEvent(t))return}else if(typeof process=="object"&&typeof process.emit=="function"){process.emit("uncaughtException",e);return}console.error(e)},Bt=[],Wo=0,Cf=0;function Os(){for(var e=Wo,t=Cf=Wo=0;t<e;){var n=Bt[t];Bt[t++]=null;var a=Bt[t];Bt[t++]=null;var o=Bt[t];Bt[t++]=null;var l=Bt[t];if(Bt[t++]=null,a!==null&&o!==null){var i=a.pending;i===null?o.next=o:(o.next=i.next,i.next=o),a.pending=o}l!==0&&Ph(n,o,l)}}function Ns(e,t,n,a){Bt[Wo++]=e,Bt[Wo++]=t,Bt[Wo++]=n,Bt[Wo++]=a,Cf|=a,e.lanes|=a,e=e.alternate,e!==null&&(e.lanes|=a)}function wf(e,t,n,a){return Ns(e,t,n,a),as(e)}function go(e,t){return Ns(e,null,null,t),as(e)}function Ph(e,t,n){e.lanes|=n;var a=e.alternate;a!==null&&(a.lanes|=n);for(var o=!1,l=e.return;l!==null;)l.childLanes|=n,a=l.alternate,a!==null&&(a.childLanes|=n),l.tag===22&&(e=l.stateNode,e===null||e._visibility&1||(o=!0)),e=l,l=l.return;return e.tag===3?(l=e.stateNode,o&&t!==null&&(o=31-wt(n),e=l.hiddenUpdates,a=e[o],a===null?e[o]=[t]:a.push(t),t.lane=n|536870912),l):null}function as(e){if(50<gi)throw gi=0,Wr=null,Error(k(185));for(var t=e.return;t!==null;)e=t,t=e.return;return e.tag===3?e.stateNode:null}var qo={};function Gw(e,t,n,a){this.tag=e,this.key=n,this.sibling=this.child=this.return=this.stateNode=this.type=this.elementType=null,this.index=0,this.refCleanup=this.ref=null,this.pendingProps=t,this.dependencies=this.memoizedState=this.updateQueue=this.memoizedProps=null,this.mode=a,this.subtreeFlags=this.flags=0,this.deletions=null,this.childLanes=this.lanes=0,this.alternate=null}function pt(e,t,n,a){return new Gw(e,t,n,a)}function xf(e){return e=e.prototype,!(!e||!e.isReactComponent)}function zn(e,t){var n=e.alternate;return n===null?(n=pt(e.tag,t,e.key,e.mode),n.elementType=e.elementType,n.type=e.type,n.stateNode=e.stateNode,n.alternate=e,e.alternate=n):(n.pendingProps=t,n.type=e.type,n.flags=0,n.subtreeFlags=0,n.deletions=null),n.flags=e.flags&1206910976,n.childLanes=e.childLanes,n.lanes=e.lanes,n.child=e.child,n.memoizedProps=e.memoizedProps,n.memoizedState=e.memoizedState,n.updateQueue=e.updateQueue,t=e.dependencies,n.dependencies=t===null?null:{lanes:t.lanes,firstContext:t.firstContext},n.sibling=e.sibling,n.index=e.index,n.ref=e.ref,n.refCleanup=e.refCleanup,n}function Uh(e,t){e.flags&=1206910978;var n=e.alternate;return n===null?(e.childLanes=0,e.lanes=t,e.child=null,e.subtreeFlags=0,e.memoizedProps=null,e.memoizedState=null,e.updateQueue=null,e.dependencies=null,e.stateNode=null):(e.childLanes=n.childLanes,e.lanes=n.lanes,e.child=n.child,e.subtreeFlags=0,e.deletions=null,e.memoizedProps=n.memoizedProps,e.memoizedState=n.memoizedState,e.updateQueue=n.updateQueue,e.type=n.type,t=n.dependencies,e.dependencies=t===null?null:{lanes:t.lanes,firstContext:t.firstContext}),e}function Br(e,t,n,a,o,l){var i=0;if(a=e,typeof a=="function")xf(a)&&(i=1);else if(typeof a=="string")i=y_(e,n,bn.current)?26:e==="html"||e==="head"||e==="body"?27:5;else e:switch(a){case rd:return e=pt(31,n,t,o),e.elementType=rd,e.lanes=l,e;case zo:return eo(n.children,o,l,t);case oh:i=8,o|=24;break;case od:return e=pt(12,n,t,o|2),e.elementType=od,e.lanes=l,e;case ld:return e=pt(13,n,t,o),e.elementType=ld,e.lanes=l,e;case id:return e=pt(19,n,t,o),e.elementType=id,e.lanes=l,e;case L1:case sd:return e=o|32,e=pt(30,n,t,e),e.elementType=sd,e.lanes=l,e.stateNode={autoName:null,paired:null,clones:null,ref:null},e;default:if(typeof a=="object"&&a!==null)switch(a.$$typeof){case gn:i=10;break e;case lh:i=9;break e;case mf:i=11;break e;case yf:i=14;break e;case pa:i=16,a=null;break e}i=29,n=Error(k(130,e===null?"null":typeof e,"")),a=null}return t=pt(i,n,t,o),t.elementType=e,t.type=a,t.lanes=l,t}function eo(e,t,n,a){return e=pt(7,e,a,t),e.lanes=n,e}function Hu(e,t,n){return e=pt(6,e,null,t),e.lanes=n,e}function Kh(e){var t=pt(18,null,null,0);return t.stateNode=e,t}function Iu(e,t,n){return t=pt(4,e.children!==null?e.children:[],e.key,t),t.lanes=n,t.stateNode={containerInfo:e.containerInfo,pendingChildren:null,implementation:e.implementation},t}var Py=new WeakMap;function Pt(e,t){if(typeof e=="object"&&e!==null){var n=Py.get(e);return n!==void 0?n:(t={value:e,source:t,stack:Sy(t)},Py.set(e,t),t)}return{value:e,source:t,stack:Sy(t)}}var jo=[],Fo=0,os=null,ki=0,Ht=[],It=0,Na=null,Sn=1,vn="";function Hn(e,t){jo[Fo++]=ki,jo[Fo++]=os,os=e,ki=t}function Gh(e,t,n){Ht[It++]=Sn,Ht[It++]=vn,Ht[It++]=Na,Na=e;var a=Sn;e=vn;var o=32-wt(a)-1;a&=~(1<<o),n+=1;var l=32-wt(t)+o;if(30<l){var i=o-o%5;l=(a&(1<<i)-1).toString(32),a>>=i,o-=i,Sn=1<<32-wt(t)+o|n<<o|a,vn=l+e}else Sn=1<<l|n<<o|a,vn=e}function Ds(e){e.return!==null&&(Hn(e,1),Gh(e,1,0))}function _f(e){for(;e===os;)os=jo[--Fo],jo[Fo]=null,ki=jo[--Fo],jo[Fo]=null;for(;e===Na;)Na=Ht[--It],Ht[It]=null,vn=Ht[--It],Ht[It]=null,Sn=Ht[--It],Ht[It]=null}function Vh(e,t){Ht[It++]=Sn,Ht[It++]=vn,Ht[It++]=Na,Sn=t.id,vn=t.overflow,Na=e}var Ke=null,ge=null,V=!1,Ta=null,Ut=!1,kd=Error(k(519));function Da(e){var t=Error(k(418,1<arguments.length&&arguments[1]!==void 0&&arguments[1]?"text":"HTML",""));throw Ei(Pt(t,e)),kd}function Uy(e){var t=e.stateNode,n=e.type,a=e.memoizedProps;switch(t[qe]=e,t[gt]=a,n){case"dialog":W("cancel",t),W("close",t);break;case"iframe":case"object":case"embed":W("load",t);break;case"video":case"audio":for(n=0;n<wi.length;n++)W(wi[n],t);break;case"source":W("error",t);break;case"img":case"image":case"link":W("error",t),W("load",t);break;case"details":W("toggle",t);break;case"input":W("invalid",t),bh(t,a.value,a.defaultValue,a.checked,a.defaultChecked,a.type,a.name,!0);break;case"select":W("invalid",t);break;case"textarea":W("invalid",t),Eh(t,a.value,a.defaultValue,a.children)}n=a.children,typeof n!="string"&&typeof n!="number"&&typeof n!="bigint"||t.textContent===""+n||a.suppressHydrationWarning===!0||wv(t.textContent,n)?(a.popover!=null&&(W("beforetoggle",t),W("toggle",t)),a.onScroll!=null&&W("scroll",t),a.onScrollEnd!=null&&W("scrollend",t),a.onClick!=null&&(t.onclick=hn),t=!0):t=!1,t||Da(e,!0)}function ls(e){for(Ke=e.return;Ke;)switch(Ke.tag){case 5:case 31:case 13:Ut=!1;return;case 27:case 3:Ut=!0;return;default:Ke=Ke.return}}function Do(e){if(e!==Ke)return!1;if(!V)return ls(e),V=!0,!1;var t=e.tag,n;if((n=t!==3&&t!==27)&&((n=t===5)&&(n=e.type,n=!(n!=="form"&&n!=="button")||lf(e.type,e.memoizedProps)),n=!n),n&&ge&&Da(e),ls(e),t===13){if(e=e.memoizedState,e=e!==null?e.dehydrated:null,!e)throw Error(k(317));ge=Hg(e)}else if(t===31){if(e=e.memoizedState,e=e!==null?e.dehydrated:null,!e)throw Error(k(317));ge=Hg(e)}else t===27?(t=ge,Ia(e.type)?(e=uf,uf=null,ge=e):ge=t):ge=Ke?Kt(e.stateNode.nextSibling):null;return!0}function oo(){ge=Ke=null,V=!1}function zu(){var e=Ta;return e!==null&&(dt===null?dt=e:dt.push.apply(dt,e),Ta=null),e}function Ei(e){Ta===null?Ta=[e]:Ta.push(e)}var Ed=Tn(null),ho=null,In=null;function Sa(e,t,n){he(Ed,t._currentValue),t._currentValue=n}function Pn(e){e._currentValue=Ed.current,Fe(Ed)}function Hr(e,t,n){for(;e!==null;){var a=e.alternate;if((e.childLanes&t)!==t?(e.childLanes|=t,a!==null&&(a.childLanes|=t)):a!==null&&(a.childLanes&t)!==t&&(a.childLanes|=t),e===n)break;e=e.return}}function Td(e,t,n,a){var o=e.child;for(o!==null&&(o.return=e);o!==null;){var l=o.dependencies;if(l!==null){var i=o.child;l=l.firstContext;e:for(;l!==null;){var r=l;l=o;for(var s=0;s<t.length;s++)if(r.context===t[s]){l.lanes|=n,r=l.alternate,r!==null&&(r.lanes|=n),Hr(l.return,n,e),a||(i=null);break e}l=r.next}}else if(o.tag===18){if(i=o.return,i===null)throw Error(k(341));i.lanes|=n,l=i.alternate,l!==null&&(l.lanes|=n),Hr(i,n,e),i=null}else o.tag===13&&o.memoizedState!==null&&o.memoizedState.dehydrated===null?(o.lanes|=n,i=o.alternate,i!==null&&(i.lanes|=n),Hr(o.return,n,e),i=o.child,i=i!==null?i.sibling:null):i=o.child;if(i!==null)i.return=o;else for(i=o;i!==null;){if(i===e){i=null;break}if(o=i.sibling,o!==null){o.return=i.return,i=o;break}i=i.return}o=i}}function lo(e,t,n,a){e=null;for(var o=t,l=!1;o!==null;){if(!l){if((o.flags&524288)!==0)l=!0;else if((o.flags&262144)!==0)break}if(o.tag===10){var i=o.alternate;if(i===null)throw Error(k(387));if(i=i.memoizedProps,i!==null){var r=o.type;_t(o.pendingProps.value,i.value)||(e!==null?e.push(r):e=[r])}}else if(o===Zr.current){if(i=o.alternate,i===null)throw Error(k(387));i.memoizedState.memoizedState!==o.memoizedState.memoizedState&&(e!==null?e.push(gl):e=[gl])}o=o.return}return e!==null&&Td(t,e,n,a),t.flags|=262144,e!==null}function is(e){for(e=e.firstContext;e!==null;){if(!_t(e.context._currentValue,e.memoizedValue))return!0;e=e.next}return!1}function io(e){ho=e,In=null,e=e.dependencies,e!==null&&(e.firstContext=null)}function je(e){return Wh(ho,e)}function vr(e,t){return ho===null&&io(e),Wh(e,t)}function Wh(e,t){var n=t._currentValue;if(t={context:t,memoizedValue:n,next:null},In===null){if(e===null)throw Error(k(308));In=t,e.dependencies={lanes:0,firstContext:t},e.flags|=524288}else In=In.next=t;return n}var Vw=typeof AbortController<"u"?AbortController:function(){var e=[],t=this.signal={aborted:!1,addEventListener:function(n,a){e.push(a)}};this.abort=function(){t.aborted=!0,e.forEach(function(n){return n()})}},Ww=Ye.unstable_scheduleCallback,qw=Ye.unstable_NormalPriority,Le={$$typeof:gn,Consumer:null,Provider:null,_currentValue:null,_currentValue2:null,_threadCount:0};function Af(){return{controller:new Vw,data:new Map,refCount:0}}function zi(e){e.refCount--,e.refCount===0&&Ww(qw,function(){e.controller.abort()})}function Ky(e,t){if((e.pendingLanes&4194048)!==0){var n=e.transitionTypes;for(n===null&&(n=e.transitionTypes=[]),e=0;e<t.length;e++){var a=t[e];n.indexOf(a)===-1&&n.push(a)}}}var ni=null;function jw(e){var t=e.transitionTypes;return e.transitionTypes=null,t}var ri=null,Rd=0,ro=0,$o=null;function Fw(e,t){if(ri===null){var n=ri=[];Rd=0,ro=ap(),$o={status:"pending",value:void 0,then:function(a){n.push(a)}}}return Rd++,t.then(Gy,Gy),t}function Gy(){if(--Rd===0&&(ni=null,ri!==null)){$o!==null&&($o.status="fulfilled");var e=ri;ri=null,ro=0,$o=null;for(var t=0;t<e.length;t++)(0,e[t])()}}function Xw(e,t){var n=[],a={status:"pending",value:null,reason:null,then:function(o){n.push(o)}};return e.then(function(){a.status="fulfilled",a.value=t;for(var o=0;o<n.length;o++)(0,n[o])(t)},function(o){for(a.status="rejected",a.reason=o,o=0;o<n.length;o++)(0,n[o])(void 0)}),a}var Vy=Y.S;Y.S=function(e,t){if(cv=Rt(),typeof t=="object"&&t!==null&&typeof t.then=="function"&&Fw(e,t),ni!==null)for(var n=pl;n!==null;)Ky(n,ni),n=n.next;if(n=e.types,n!==null){for(var a=pl;a!==null;)Ky(a,n),a=a.next;if(ro!==0){a=ni,a===null&&(a=ni=[]);for(var o=0;o<n.length;o++){var l=n[o];a.indexOf(l)===-1&&a.push(l)}}}Vy!==null&&Vy(e,t)};var to=Tn(null);function Lf(){var e=to.current;return e!==null?e:ce.pooledCache}function Ir(e,t){t===null?he(to,to.current):he(to,t.pool)}function qh(){var e=Lf();return e===null?null:{parent:Le._currentValue,pool:e}}var kl=Error(k(460)),Of=Error(k(474)),Ms=Error(k(542)),rs={then:function(){}};function Wy(e){return e=e.status,e==="fulfilled"||e==="rejected"}function jh(e,t,n){switch(n=e[n],n===void 0?e.push(t):n!==t&&(t.then(hn,hn),t=n),t.status){case"fulfilled":return t.value;case"rejected":throw e=t.reason,jy(e),e===void 0&&!("reason"in t)?Error(k(600)):e;default:if(typeof t.status=="string")t.then(hn,hn);else{if(e=ce,e!==null&&100<e.shellSuspendCounter)throw Error(k(482));e=t,e.status="pending",e.then(function(a){if(t.status==="pending"){var o=t;o.status="fulfilled",o.value=a}},function(a){if(t.status==="pending"){var o=t;o.status="rejected",o.reason=a}})}switch(t.status){case"fulfilled":return t.value;case"rejected":throw e=t.reason,jy(e),e}throw no=t,kl}}function Xa(e){try{var t=e._init;return t(e._payload)}catch(n){throw n!==null&&typeof n=="object"&&typeof n.then=="function"?(no=n,kl):n}}var no=null;function qy(){if(no===null)throw Error(k(459));var e=no;return no=null,e}function jy(e){if(e===kl||e===Ms)throw Error(k(483))}var el=null,Ti=0;function br(e){var t=Ti;return Ti+=1,el===null&&(el=[]),jh(el,e,t)}function ua(e,t){t=t.props.ref,e.ref=t!==void 0?t:null}function kr(e,t){throw t.$$typeof===A1?Error(k(525)):(e=Object.prototype.toString.call(t),Error(k(31,e==="[object Object]"?"object with keys {"+Object.keys(t).join(", ")+"}":e)))}function Fh(e){function t(g,y){if(e){var h=g.deletions;h===null?(g.deletions=[y],g.flags|=16):h.push(y)}}function n(g,y){if(!e)return null;for(;y!==null;)t(g,y),y=y.sibling;return null}function a(g){for(var y=new Map;g!==null;)g.key===null?y.set(g.index,g):y.set(g.key,g),g=g.sibling;return y}function o(g,y){return g=zn(g,y),g.index=0,g.sibling=null,g}function l(g,y,h){return g.index=h,e?(h=g.alternate,h!==null?(h=h.index,h<y?(g.flags|=2,y):h):(g.flags|=134217730,y)):(g.flags|=1048576,y)}function i(g){return e&&g.alternate===null&&(g.flags|=134217730),g}function r(g,y,h,v){return y===null||y.tag!==6?(y=Hu(h,g.mode,v),y.return=g,y):(y=o(y,h),y.return=g,y)}function s(g,y,h,v){var C=h.type;return C===zo?(g=d(g,y,h.props.children,v,h.key),ua(g,h),g):y!==null&&(y.elementType===C||typeof C=="object"&&C!==null&&C.$$typeof===pa&&Xa(C)===y.type)?(y=o(y,h.props),ua(y,h),y.return=g,y):(y=Br(h.type,h.key,h.props,null,g.mode,v),ua(y,h),y.return=g,y)}function c(g,y,h,v){return y===null||y.tag!==4||y.stateNode.containerInfo!==h.containerInfo||y.stateNode.implementation!==h.implementation?(y=Iu(h,g.mode,v),y.return=g,y):(y=o(y,h.children||[]),y.return=g,y)}function d(g,y,h,v,C){return y===null||y.tag!==7?(y=eo(h,g.mode,v,C),y.return=g,y):(y=o(y,h),y.return=g,y)}function m(g,y,h){if(typeof y=="string"&&y!==""||typeof y=="number"||typeof y=="bigint")return y=Hu(""+y,g.mode,h),y.return=g,y;if(typeof y=="object"&&y!==null){switch(y.$$typeof){case dr:return h=Br(y.type,y.key,y.props,null,g.mode,h),ua(h,y),h.return=g,h;case $l:return y=Iu(y,g.mode,h),y.return=g,y;case pa:return y=Xa(y),m(g,y,h)}if(ei(y)||jl(y))return y=eo(y,g.mode,h,null),y.return=g,y;if(typeof y.then=="function")return m(g,br(y),h);if(y.$$typeof===gn)return m(g,vr(g,y),h);kr(g,y)}return null}function f(g,y,h,v){var C=y!==null?y.key:null;if(typeof h=="string"&&h!==""||typeof h=="number"||typeof h=="bigint")return C!==null?null:r(g,y,""+h,v);if(typeof h=="object"&&h!==null){switch(h.$$typeof){case dr:return h.key===C?s(g,y,h,v):null;case $l:return h.key===C?c(g,y,h,v):null;case pa:return h=Xa(h),f(g,y,h,v)}if(ei(h)||jl(h))return C!==null?null:d(g,y,h,v,null);if(typeof h.then=="function")return f(g,y,br(h),v);if(h.$$typeof===gn)return f(g,y,vr(g,h),v);kr(g,h)}return null}function p(g,y,h,v,C){if(typeof v=="string"&&v!==""||typeof v=="number"||typeof v=="bigint")return g=g.get(h)||null,r(y,g,""+v,C);if(typeof v=="object"&&v!==null){switch(v.$$typeof){case dr:return g=g.get(v.key===null?h:v.key)||null,s(y,g,v,C);case $l:return g=g.get(v.key===null?h:v.key)||null,c(y,g,v,C);case pa:return v=Xa(v),p(g,y,h,v,C)}if(ei(v)||jl(v))return g=g.get(h)||null,d(y,g,v,C,null);if(typeof v.then=="function")return p(g,y,h,br(v),C);if(v.$$typeof===gn)return p(g,y,h,vr(y,v),C);kr(y,v)}return null}function S(g,y,h,v){for(var C=null,O=null,w=y,_=y=0,Q=null;w!==null&&_<h.length;_++){w.index>_?(Q=w,w=null):Q=w.sibling;var G=f(g,w,h[_],v);if(G===null){w===null&&(w=Q);break}e&&w&&G.alternate===null&&t(g,w),y=l(G,y,_),O===null?C=G:O.sibling=G,O=G,w=Q}if(_===h.length)return n(g,w),V&&Hn(g,_),C;if(w===null){for(;_<h.length;_++)w=m(g,h[_],v),w!==null&&(y=l(w,y,_),O===null?C=w:O.sibling=w,O=w);return V&&Hn(g,_),C}for(w=a(w);_<h.length;_++)Q=p(w,g,_,h[_],v),Q!==null&&(e&&(G=Q.alternate,G!==null&&w.delete(G.key===null?_:G.key)),y=l(Q,y,_),O===null?C=Q:O.sibling=Q,O=Q);return e&&w.forEach(function(Re){return t(g,Re)}),V&&Hn(g,_),C}function E(g,y,h,v){if(h==null)throw Error(k(151));for(var C=null,O=null,w=y,_=y=0,Q=null,G=h.next();w!==null&&!G.done;_++,G=h.next()){w.index>_?(Q=w,w=null):Q=w.sibling;var Re=f(g,w,G.value,v);if(Re===null){w===null&&(w=Q);break}e&&w&&Re.alternate===null&&t(g,w),y=l(Re,y,_),O===null?C=Re:O.sibling=Re,O=Re,w=Q}if(G.done)return n(g,w),V&&Hn(g,_),C;if(w===null){for(;!G.done;_++,G=h.next())G=m(g,G.value,v),G!==null&&(y=l(G,y,_),O===null?C=G:O.sibling=G,O=G);return V&&Hn(g,_),C}for(w=a(w);!G.done;_++,G=h.next())G=p(w,g,_,G.value,v),G!==null&&(e&&(Q=G.alternate,Q!==null&&w.delete(Q.key===null?_:Q.key)),y=l(G,y,_),O===null?C=G:O.sibling=G,O=G);return e&&w.forEach(function(ar){return t(g,ar)}),V&&Hn(g,_),C}function R(g,y,h,v){if(typeof h=="object"&&h!==null&&h.type===zo&&h.key===null&&h.props.ref===void 0&&(h=h.props.children),typeof h=="object"&&h!==null){switch(h.$$typeof){case dr:e:{for(var C=h.key;y!==null;){if(y.key===C){if(C=h.type,C===zo){if(y.tag===7){n(g,y.sibling),v=o(y,h.props.children),ua(v,h),v.return=g,g=v;break e}}else if(y.elementType===C||typeof C=="object"&&C!==null&&C.$$typeof===pa&&Xa(C)===y.type){n(g,y.sibling),v=o(y,h.props),ua(v,h),v.return=g,g=v;break e}n(g,y);break}else t(g,y);y=y.sibling}h.type===zo?(v=eo(h.props.children,g.mode,v,h.key),ua(v,h),v.return=g,g=v):(v=Br(h.type,h.key,h.props,null,g.mode,v),ua(v,h),v.return=g,g=v)}return i(g);case $l:e:{for(C=h.key;y!==null;){if(y.key===C)if(y.tag===4&&y.stateNode.containerInfo===h.containerInfo&&y.stateNode.implementation===h.implementation){n(g,y.sibling),v=o(y,h.children||[]),v.return=g,g=v;break e}else{n(g,y);break}else t(g,y);y=y.sibling}v=Iu(h,g.mode,v),v.return=g,g=v}return i(g);case pa:return h=Xa(h),R(g,y,h,v)}if(ei(h))return S(g,y,h,v);if(jl(h)){if(C=jl(h),typeof C!="function")throw Error(k(150));return h=C.call(h),E(g,y,h,v)}if(typeof h.then=="function")return R(g,y,br(h),v);if(h.$$typeof===gn)return R(g,y,vr(g,h),v);kr(g,h)}return typeof h=="string"&&h!==""||typeof h=="number"||typeof h=="bigint"?(h=""+h,y!==null&&y.tag===6?(n(g,y.sibling),v=o(y,h),v.return=g,g=v):(n(g,y),v=Hu(h,g.mode,v),v.return=g,g=v),i(g)):n(g,y)}return function(g,y,h,v){try{Ti=0;var C=R(g,y,h,v);return el=null,C}catch(w){if(w===kl||w===Ms)throw w;var O=pt(29,w,null,g.mode);return O.lanes=v,O.return=g,O}}}var so=Fh(!0),Xh=Fh(!1),ma=!1;function Nf(e){e.updateQueue={baseState:e.memoizedState,firstBaseUpdate:null,lastBaseUpdate:null,shared:{pending:null,lanes:0,hiddenCallbacks:null},callbacks:null}}function Cd(e,t){e=e.updateQueue,t.updateQueue===e&&(t.updateQueue={baseState:e.baseState,firstBaseUpdate:e.firstBaseUpdate,lastBaseUpdate:e.lastBaseUpdate,shared:e.shared,callbacks:null})}function Ra(e){return{lane:e,tag:0,payload:null,callback:null,next:null}}function Ca(e,t,n){var a=e.updateQueue;if(a===null)return null;if(a=a.shared,(Z&2)!==0){var o=a.pending;return o===null?t.next=t:(t.next=o.next,o.next=t),a.pending=t,t=as(e),Ph(e,null,n),t}return Ns(e,a,t,n),as(e)}function si(e,t,n){if(t=t.updateQueue,t!==null&&(t=t.shared,(n&4194048)!==0)){var a=t.lanes;a&=e.pendingLanes,n|=a,t.lanes=n,fh(e,n)}}function Pu(e,t){var n=e.updateQueue,a=e.alternate;if(a!==null&&(a=a.updateQueue,n===a)){var o=null,l=null;if(n=n.firstBaseUpdate,n!==null){do{var i={lane:n.lane,tag:n.tag,payload:n.payload,callback:null,next:null};l===null?o=l=i:l=l.next=i,n=n.next}while(n!==null);l===null?o=l=t:l=l.next=t}else o=l=t;n={baseState:a.baseState,firstBaseUpdate:o,lastBaseUpdate:l,shared:a.shared,callbacks:a.callbacks},e.updateQueue=n;return}e=n.lastBaseUpdate,e===null?n.firstBaseUpdate=t:e.next=t,n.lastBaseUpdate=t}var wd=!1;function ci(){if(wd){var e=$o;if(e!==null)throw e}}function ui(e,t,n,a){wd=!1;var o=e.updateQueue;ma=!1;var l=o.firstBaseUpdate,i=o.lastBaseUpdate,r=o.shared.pending;if(r!==null){o.shared.pending=null;var s=r,c=s.next;s.next=null,i===null?l=c:i.next=c,i=s;var d=e.alternate;d!==null&&(d=d.updateQueue,r=d.lastBaseUpdate,r!==i&&(r===null?d.firstBaseUpdate=c:r.next=c,d.lastBaseUpdate=s))}if(l!==null){var m=o.baseState;i=0,d=c=s=null,r=l;do{var f=r.lane&-536870913,p=f!==r.lane;if(p?(j&f)===f:(a&f)===f){f!==0&&f===ro&&(wd=!0),d!==null&&(d=d.next={lane:0,tag:r.tag,payload:r.payload,callback:null,next:null});e:{var S=e,E=r;f=t;var R=n;switch(E.tag){case 1:if(S=E.payload,typeof S=="function"){m=S.call(R,m,f);break e}m=S;break e;case 3:S.flags=S.flags&-65537|128;case 0:if(S=E.payload,f=typeof S=="function"?S.call(R,m,f):S,f==null)break e;m=ue({},m,f);break e;case 2:ma=!0}}f=r.callback,f!==null&&(e.flags|=64,p&&(e.flags|=8192),p=o.callbacks,p===null?o.callbacks=[f]:p.push(f))}else p={lane:f,tag:r.tag,payload:r.payload,callback:r.callback,next:null},d===null?(c=d=p,s=m):d=d.next=p,i|=f;if(r=r.next,r===null){if(r=o.shared.pending,r===null)break;p=r,r=p.next,p.next=null,o.lastBaseUpdate=p,o.shared.pending=null}}while(!0);d===null&&(s=m),o.baseState=s,o.firstBaseUpdate=c,o.lastBaseUpdate=d,l===null&&(o.shared.lanes=0),Ba|=i,e.lanes=i,e.memoizedState=m}}function Qh(e,t){if(typeof e!="function")throw Error(k(191,e));e.call(t)}function Zh(e,t){var n=e.callbacks;if(n!==null)for(e.callbacks=null,e=0;e<n.length;e++)Qh(n[e],t)}var Ma=Tn(null),ss=Tn(0);function Fy(e,t){e=qn,he(ss,e),he(Ma,t),qn=e|t.baseLanes}function xd(){he(ss,qn),he(Ma,Ma.current)}function Df(){qn=ss.current,Fe(Ma),Fe(ss)}var Ze=Tn(null),nt=null;function wa(e){var t=e.alternate;he(Xe,Xe.current&1),he(Ze,e),nt===null&&(t===null||Ma.current!==null||t.memoizedState!==null)&&(nt=e)}function _d(e){he(Xe,Xe.current),he(Ze,e),nt===null&&(nt=e)}function Jh(e){e.tag===22?(he(Xe,Xe.current),he(Ze,e),nt===null&&(nt=e)):xa()}function xa(){he(Xe,Xe.current),he(Ze,Ze.current)}function kt(e){Fe(Ze),nt===e&&(nt=null),Fe(Xe)}var Xe=Tn(0);function Ri(e,t){he(Ze,Ze.current),he(Xe,t)}function Mf(e){Fe(Xe),Fe(Ze),nt===e&&(nt=null)}function cs(e){for(var t=e;t!==null;){if(t.tag===13){var n=t.memoizedState;if(n!==null&&(n=n.dehydrated,n===null||cf(n)||rp(n)))return t}else if(t.tag===19&&t.memoizedProps.revealOrder!=="independent"){if((t.flags&128)!==0)return t}else if(t.child!==null){t.child.return=t,t=t.child;continue}if(t===e)break;for(;t.sibling===null;){if(t.return===null||t.return===e)return null;t=t.return}t.sibling.return=t.return,t=t.sibling}return null}var Gn=0,U=null,le=null,Ae=null,us=!1,tl=!1,co=!1,ds=0,Ci=0,nl=null,Qw=0;function we(){throw Error(k(321))}function Yf(e,t){if(t===null)return!1;for(var n=0;n<t.length&&n<e.length;n++)if(!_t(e[n],t[n]))return!1;return!0}function Bf(e,t,n,a,o,l){return Gn=l,U=t,t.memoizedState=null,t.updateQueue=null,t.lanes=0,Y.H=e===null||e.memoizedState===null?AS:LS,co=!1,l=n(a,o),co=!1,tl&&(l=eS(t,n,a,o)),$h(e),l}function $h(e){Y.H=fs;var t=le!==null&&le.next!==null;if(Gn=0,Ae=le=U=null,us=!1,Ci=0,nl=null,t)throw Error(k(300));e===null||Oe||(e=e.dependencies,e!==null&&is(e)&&(Oe=!0))}function eS(e,t,n,a){U=e;var o=0;do{if(tl&&(nl=null),Ci=0,tl=!1,25<=o)throw Error(k(301));if(o+=1,Ae=le=null,e.updateQueue!=null){var l=e.updateQueue;l.lastEffect=null,l.events=null,l.stores=null,l.memoCache!=null&&(l.memoCache.index=0)}Y.H=ox,l=t(n,a)}while(tl);return l}function Zw(){var e=Y.H,t=e.useState()[0];return t=typeof t.then=="function"?Pi(t):t,e=e.useState()[0],(le!==null?le.memoizedState:null)!==e&&(U.flags|=1024),t}function Hf(){var e=ds!==0;return ds=0,e}function If(e,t,n){t.updateQueue=e.updateQueue,t.flags&=-2053,e.lanes&=~n}function zf(e){if(us){for(e=e.memoizedState;e!==null;){var t=e.queue;t!==null&&(t.pending=null),e=e.next}us=!1}Gn=0,Ae=le=U=null,tl=!1,Ci=ds=0,nl=null}function rt(){var e={memoizedState:null,baseState:null,baseQueue:null,queue:null,next:null};return Ae===null?U.memoizedState=Ae=e:Ae=Ae.next=e,Ae}function _e(){if(le===null){var e=U.alternate;e=e!==null?e.memoizedState:null}else e=le.next;var t=Ae===null?U.memoizedState:Ae.next;if(t!==null)Ae=t,le=e;else{if(e===null)throw U.alternate===null?Error(k(467)):Error(k(310));le=e,e={memoizedState:le.memoizedState,baseState:le.baseState,baseQueue:le.baseQueue,queue:le.queue,next:null},Ae===null?U.memoizedState=Ae=e:Ae=Ae.next=e}return Ae}function Ys(){return{lastEffect:null,events:null,stores:null,memoCache:null}}function Pi(e){var t=Ci;return Ci+=1,nl===null&&(nl=[]),e=jh(nl,e,t),t=U,(Ae===null?t.memoizedState:Ae.next)===null&&(t=t.alternate,Y.H=t===null||t.memoizedState===null?AS:LS),e}function Bs(e){if(e!==null&&typeof e=="object"){if(typeof e.then=="function")return Pi(e);if(e.$$typeof===N1)return;if(e.$$typeof===gn)return je(e)}throw Error(k(438,String(e)))}function Pf(e){var t=null,n=U.updateQueue;if(n!==null&&(t=n.memoCache),t==null){var a=U.alternate;a!==null&&(a=a.updateQueue,a!==null&&(a=a.memoCache,a!=null&&(t={data:a.data.map(function(o){return o.slice()}),index:0})))}if(t==null&&(t={data:[],index:0}),n===null&&(n=Ys(),U.updateQueue=n),n.memoCache=t,n=t.data[t.index],n===void 0)for(n=t.data[t.index]=Array(e),a=0;a<e;a++)n[a]=O1;return t.index++,n}function Vn(e,t){return typeof t=="function"?t(e):t}function zr(e){var t=_e();return Uf(t,le,e)}function Uf(e,t,n){var a=e.queue;if(a===null)throw Error(k(311));a.lastRenderedReducer=n;var o=e.baseQueue,l=a.pending;if(l!==null){if(o!==null){var i=o.next;o.next=l.next,l.next=i}t.baseQueue=o=l,a.pending=null}if(l=e.baseState,o===null)e.memoizedState=l;else{t=o.next;var r=i=null,s=null,c=t,d=!1;do{var m=c.lane&-536870913;if(m!==c.lane?(j&m)===m:(Gn&m)===m){var f=c.revertLane;if(f===0)s!==null&&(s=s.next={lane:0,revertLane:0,gesture:null,action:c.action,hasEagerState:c.hasEagerState,eagerState:c.eagerState,next:null}),m===ro&&(d=!0);else if((Gn&f)===f){c=c.next,f===ro&&(d=!0);continue}else m={lane:0,revertLane:c.revertLane,gesture:null,action:c.action,hasEagerState:c.hasEagerState,eagerState:c.eagerState,next:null},s===null?(r=s=m,i=l):s=s.next=m,U.lanes|=f,Ba|=f;m=c.action,co&&n(l,m),l=c.hasEagerState?c.eagerState:n(l,m)}else f={lane:m,revertLane:c.revertLane,gesture:c.gesture,action:c.action,hasEagerState:c.hasEagerState,eagerState:c.eagerState,next:null},s===null?(r=s=f,i=l):s=s.next=f,U.lanes|=m,Ba|=m;c=c.next}while(c!==null&&c!==t);if(s===null?i=l:s.next=r,!_t(l,e.memoizedState)&&(Oe=!0,d&&(n=$o,n!==null)))throw n;e.memoizedState=l,e.baseState=i,e.baseQueue=s,a.lastRenderedState=l}return o===null&&(a.lanes=0),[e.memoizedState,a.dispatch]}function Uu(e){var t=_e(),n=t.queue;if(n===null)throw Error(k(311));n.lastRenderedReducer=e;var a=n.dispatch,o=n.pending,l=t.memoizedState;if(o!==null){n.pending=null;var i=o=o.next;do l=e(l,i.action),i=i.next;while(i!==o);_t(l,t.memoizedState)||(Oe=!0),t.memoizedState=l,t.baseQueue===null&&(t.baseState=l),n.lastRenderedState=l}return[l,a]}function tS(e,t,n){var a=U,o=_e(),l=V;if(l){if(n===void 0)throw Error(k(407));n=n()}else n=t();var i=!_t((le||o).memoizedState,n);if(i&&(o.memoizedState=n,Oe=!0),o=o.queue,Kf(oS.bind(null,a,o,e),[e]),e=o.getSnapshot!==t||i||Ae!==null&&(Ae.memoizedState.tag&1)!==0,cl(e?9:8,{destroy:void 0},aS.bind(null,a,o,n,t),null),e){if(a.flags|=2048,ce===null)throw Error(k(349));l||(Gn&127)!==0||nS(a,t,n)}return n}function nS(e,t,n){e.flags|=16384,e={getSnapshot:t,value:n},t=U.updateQueue,t===null?(t=Ys(),U.updateQueue=t,t.stores=[e]):(n=t.stores,n===null?t.stores=[e]:n.push(e))}function aS(e,t,n,a){t.value=n,t.getSnapshot=a,lS(t)&&iS(e)}function oS(e,t,n){return n(function(){lS(t)&&iS(e)})}function lS(e){var t=e.getSnapshot;e=e.value;try{var n=t();return!_t(e,n)}catch{return!0}}function iS(e){var t=go(e,2);t!==null&&mt(t,e,2)}function Ad(e){var t=rt();if(typeof e=="function"){var n=e;if(e=n(),co){ga(!0);try{n()}finally{ga(!1)}}}return t.memoizedState=t.baseState=e,t.queue={pending:null,lanes:0,dispatch:null,lastRenderedReducer:Vn,lastRenderedState:e},t}function rS(e,t,n,a){return e.baseState=n,Uf(e,le,typeof a=="function"?a:Vn)}function Jw(e,t,n,a,o){if(Is(e))throw Error(k(485));if(e=t.action,e!==null){var l={payload:o,action:e,next:null,isTransition:!0,status:"pending",value:null,reason:null,listeners:[],then:function(i){l.listeners.push(i)}};Y.T!==null?n(!0):l.isTransition=!1,a(l),n=t.pending,n===null?(l.next=t.pending=l,sS(t,l)):(l.next=n.next,t.pending=n.next=l)}}function sS(e,t){var n=t.action,a=t.payload,o=e.state;if(t.isTransition){var l=Y.T,i={};i.types=l!==null?l.types:null,Y.T=i;try{var r=n(o,a),s=Y.S;s!==null&&s(i,r),Xy(e,t,r)}catch(c){Ld(e,t,c)}finally{l!==null&&i.types!==null&&(l.types=i.types),Y.T=l}}else try{l=n(o,a),Xy(e,t,l)}catch(c){Ld(e,t,c)}}function Xy(e,t,n){n!==null&&typeof n=="object"&&typeof n.then=="function"?n.then(function(a){Qy(e,t,a)},function(a){return Ld(e,t,a)}):Qy(e,t,n)}function Qy(e,t,n){t.status="fulfilled",t.value=n,cS(t),e.state=n,t=e.pending,t!==null&&(n=t.next,n===t?e.pending=null:(n=n.next,t.next=n,sS(e,n)))}function Ld(e,t,n){var a=e.pending;if(e.pending=null,a!==null){a=a.next;do t.status="rejected",t.reason=n,cS(t),t=t.next;while(t!==a)}e.action=null}function cS(e){e=e.listeners;for(var t=0;t<e.length;t++)(0,e[t])()}function uS(e,t){return t}function Zy(e,t){if(V){var n=ce.formState;if(n!==null){e:{var a=U;if(V){if(ge){t:{for(var o=ge,l=Ut;o.nodeType!==8;){if(!l){o=null;break t}if(o=Kt(o.nextSibling),o===null){o=null;break t}}l=o.data,o=l==="F!"||l==="F"?o:null}if(o){ge=Kt(o.nextSibling),a=o.data==="F!";break e}}Da(a)}a=!1}a&&(t=n[0])}}return n=rt(),n.memoizedState=n.baseState=t,a={pending:null,lanes:0,dispatch:null,lastRenderedReducer:uS,lastRenderedState:t},n.queue=a,n=wS.bind(null,U,a),a.dispatch=n,a=Ad(!1),l=qf.bind(null,U,!1,a.queue),a=rt(),o={state:t,dispatch:null,action:e,pending:null},a.queue=o,n=Jw.bind(null,U,o,l,n),o.dispatch=n,a.memoizedState=e,[t,n,!1]}function Jy(e){var t=_e();return dS(t,le,e)}function dS(e,t,n){if(t=Uf(e,t,uS)[0],e=zr(Vn)[0],typeof t=="object"&&t!==null&&typeof t.then=="function")try{var a=Pi(t)}catch(i){throw i===kl?Ms:i}else a=t;t=_e();var o=t.queue,l=o.dispatch;return n!==t.memoizedState&&(U.flags|=2048,cl(9,{destroy:void 0},$w.bind(null,o,n),null)),[a,l,e]}function $w(e,t){e.action=t}function $y(e){var t=_e(),n=le;if(n!==null)return dS(t,n,e);_e(),t=t.memoizedState,n=_e();var a=n.queue.dispatch;return n.memoizedState=e,[t,a,!1]}function cl(e,t,n,a){return e={tag:e,create:n,deps:a,inst:t,next:null},t=U.updateQueue,t===null&&(t=Ys(),U.updateQueue=t),n=t.lastEffect,n===null?t.lastEffect=e.next=e:(a=n.next,n.next=e,e.next=a,t.lastEffect=e),e}function fS(){return _e().memoizedState}function Pr(e,t,n,a){var o=rt();U.flags|=e,o.memoizedState=cl(1|t,{destroy:void 0},n,a===void 0?null:a)}function Hs(e,t,n,a){var o=_e();a=a===void 0?null:a;var l=o.memoizedState.inst;le!==null&&a!==null&&Yf(a,le.memoizedState.deps)?o.memoizedState=cl(t,l,n,a):(U.flags|=e,o.memoizedState=cl(1|t,l,n,a))}function eg(e,t){Pr(8390656,8,e,t)}function Kf(e,t){Hs(2048,8,e,t)}function ex(e){U.flags|=4;var t=U.updateQueue;if(t===null)t=Ys(),U.updateQueue=t,t.events=[e];else{var n=t.events;n===null?t.events=[e]:n.push(e)}}function pS(e){var t=_e().memoizedState;return ex({ref:t,nextImpl:e}),function(){if((Z&2)!==0)throw Error(k(440));return t.impl.apply(void 0,arguments)}}function mS(e,t){return Hs(4,2,e,t)}function yS(e,t){return Hs(4,4,e,t)}function gS(e,t){if(typeof t=="function"){e=e();var n=t(e);return function(){typeof n=="function"?n():t(null)}}if(t!=null)return e=e(),t.current=e,function(){t.current=null}}function hS(e,t,n){n=n!=null?n.concat([e]):null,Hs(4,4,gS.bind(null,t,e),n)}function Gf(){}function SS(e,t){var n=_e();t=t===void 0?null:t;var a=n.memoizedState;return t!==null&&Yf(t,a[1])?a[0]:(n.memoizedState=[e,t],e)}function vS(e,t){var n=_e();t=t===void 0?null:t;var a=n.memoizedState;if(t!==null&&Yf(t,a[1]))return a[0];if(a=e(),co){ga(!0);try{e()}finally{ga(!1)}}return n.memoizedState=[a,t],a}function Vf(e,t,n){return n===void 0||(Gn&1073741824)!==0&&(j&261930)===0?e.memoizedState=t:(e.memoizedState=n,e=dv(),U.lanes|=e,Ba|=e,n)}function bS(e,t,n,a){return _t(n,t)?n:Ma.current!==null?(e=Vf(e,n,a),_t(e,t)||(Oe=!0),e):(Gn&106)===0||(Gn&1073741824)!==0&&(j&261930)===0?(Oe=!0,e.memoizedState=n):(e=dv(),U.lanes|=e,Ba|=e,t)}function kS(e,t,n,a,o){var l=J.p;J.p=l!==0&&8>l?l:8;var i=Y.T,r={};r.types=i!==null?i.types:null,Y.T=r,qf(e,!1,t,n);try{var s=o(),c=Y.S;if(c!==null&&c(r,s),s!==null&&typeof s=="object"&&typeof s.then=="function"){var d=Xw(s,a);di(e,t,d,xt(e))}else di(e,t,a,xt(e))}catch(m){di(e,t,{then:function(){},status:"rejected",reason:m},xt())}finally{J.p=l,i!==null&&r.types!==null&&(i.types=r.types),Y.T=i}}function tx(){}function Od(e,t,n,a){if(e.tag!==5)throw Error(k(476));var o=ES(e).queue;kS(e,o,t,$a,n===null?tx:function(){return TS(e),n(a)})}function ES(e){var t=e.memoizedState;if(t!==null)return t;t={memoizedState:$a,baseState:$a,baseQueue:null,queue:{pending:null,lanes:0,dispatch:null,lastRenderedReducer:Vn,lastRenderedState:$a},next:null};var n={};return t.next={memoizedState:n,baseState:n,baseQueue:null,queue:{pending:null,lanes:0,dispatch:null,lastRenderedReducer:Vn,lastRenderedState:n},next:null},e.memoizedState=t,e=e.alternate,e!==null&&(e.memoizedState=t),t}function TS(e){var t=ES(e);t.next===null&&(t=e.alternate.memoizedState),di(e,t.next.queue,{},xt())}function Wf(){return je(gl)}function RS(){return _e().memoizedState}function CS(){return _e().memoizedState}function nx(e){for(var t=e.return;t!==null;){switch(t.tag){case 24:case 3:var n=xt();e=Ra(n);var a=Ca(t,e,n);a!==null&&(mt(a,t,n),si(a,t,n)),t={cache:Af()},e.payload=t;return}t=t.return}}function ax(e,t,n){var a=xt();n={lane:a,revertLane:0,gesture:null,action:n,hasEagerState:!1,eagerState:null,next:null},Is(e)?xS(t,n):(n=wf(e,t,n,a),n!==null&&(mt(n,e,a),_S(n,t,a)))}function wS(e,t,n){var a=xt();di(e,t,n,a)}function di(e,t,n,a){var o={lane:a,revertLane:0,gesture:null,action:n,hasEagerState:!1,eagerState:null,next:null};if(Is(e))xS(t,o);else{var l=e.alternate;if(e.lanes===0&&(l===null||l.lanes===0)&&(l=t.lastRenderedReducer,l!==null))try{var i=t.lastRenderedState,r=l(i,n);if(o.hasEagerState=!0,o.eagerState=r,_t(r,i))return Ns(e,t,o,0),ce===null&&Os(),!1}catch{}if(n=wf(e,t,o,a),n!==null)return mt(n,e,a),_S(n,t,a),!0}return!1}function qf(e,t,n,a){if(a={lane:2,revertLane:ap(),gesture:null,action:a,hasEagerState:!1,eagerState:null,next:null},Is(e)){if(t)throw Error(k(479))}else t=wf(e,n,a,2),t!==null&&mt(t,e,2)}function Is(e){var t=e.alternate;return e===U||t!==null&&t===U}function xS(e,t){tl=us=!0;var n=e.pending;n===null?t.next=t:(t.next=n.next,n.next=t),e.pending=t}function _S(e,t,n){if((n&4194048)!==0){var a=t.lanes;a&=e.pendingLanes,n|=a,t.lanes=n,fh(e,n)}}var fs={readContext:je,use:Bs,useCallback:we,useContext:we,useEffect:we,useImperativeHandle:we,useLayoutEffect:we,useInsertionEffect:we,useMemo:we,useReducer:we,useRef:we,useState:we,useDebugValue:we,useDeferredValue:we,useTransition:we,useSyncExternalStore:we,useId:we,useHostTransitionStatus:we,useFormState:we,useActionState:we,useOptimistic:we,useMemoCache:we,useCacheRefresh:we,useEffectEvent:we},AS={readContext:je,use:Bs,useCallback:function(e,t){return rt().memoizedState=[e,t===void 0?null:t],e},useContext:je,useEffect:eg,useImperativeHandle:function(e,t,n){n=n!=null?n.concat([e]):null,Pr(4194308,4,gS.bind(null,t,e),n)},useLayoutEffect:function(e,t){return Pr(4194308,4,e,t)},useInsertionEffect:function(e,t){Pr(4,2,e,t)},useMemo:function(e,t){var n=rt();t=t===void 0?null:t;var a=e();if(co){ga(!0);try{e()}finally{ga(!1)}}return n.memoizedState=[a,t],a},useReducer:function(e,t,n){var a=rt();if(n!==void 0){var o=n(t);if(co){ga(!0);try{n(t)}finally{ga(!1)}}}else o=t;return a.memoizedState=a.baseState=o,e={pending:null,lanes:0,dispatch:null,lastRenderedReducer:e,lastRenderedState:o},a.queue=e,e=e.dispatch=ax.bind(null,U,e),[a.memoizedState,e]},useRef:function(e){var t=rt();return e={current:e},t.memoizedState=e},useState:function(e){e=Ad(e);var t=e.queue,n=wS.bind(null,U,t);return t.dispatch=n,[e.memoizedState,n]},useDebugValue:Gf,useDeferredValue:function(e,t){var n=rt();return Vf(n,e,t)},useTransition:function(){var e=Ad(!1);return e=kS.bind(null,U,e.queue,!0,!1),rt().memoizedState=e,[!1,e]},useSyncExternalStore:function(e,t,n){var a=U,o=rt();if(V){if(n===void 0)throw Error(k(407));n=n()}else{if(n=t(),ce===null)throw Error(k(349));(j&127)!==0||nS(a,t,n)}o.memoizedState=n;var l={value:n,getSnapshot:t};return o.queue=l,eg(oS.bind(null,a,l,e),[e]),a.flags|=2048,cl(9,{destroy:void 0},aS.bind(null,a,l,n,t),null),n},useId:function(){var e=rt(),t=ce.identifierPrefix;if(V){var n=vn,a=Sn;n=(a&~(1<<32-wt(a)-1)).toString(32)+n,t="_"+t+"R_"+n,n=ds++,0<n&&(t+="H"+n.toString(32)),t+="_"}else n=Qw++,t="_"+t+"r_"+n.toString(32)+"_";return e.memoizedState=t},useHostTransitionStatus:Wf,useFormState:Zy,useActionState:Zy,useOptimistic:function(e){var t=rt();t.memoizedState=t.baseState=e;var n={pending:null,lanes:0,dispatch:null,lastRenderedReducer:null,lastRenderedState:null};return t.queue=n,t=qf.bind(null,U,!0,n),n.dispatch=t,[e,t]},useMemoCache:Pf,useCacheRefresh:function(){return rt().memoizedState=nx.bind(null,U)},useEffectEvent:function(e){var t=rt(),n={impl:e};return t.memoizedState=n,function(){if((Z&2)!==0)throw Error(k(440));return n.impl.apply(void 0,arguments)}}},LS={readContext:je,use:Bs,useCallback:SS,useContext:je,useEffect:Kf,useImperativeHandle:hS,useInsertionEffect:mS,useLayoutEffect:yS,useMemo:vS,useReducer:zr,useRef:fS,useState:function(){return zr(Vn)},useDebugValue:Gf,useDeferredValue:function(e,t){var n=_e();return bS(n,le.memoizedState,e,t)},useTransition:function(){var e=zr(Vn)[0],t=_e().memoizedState;return[typeof e=="boolean"?e:Pi(e),t]},useSyncExternalStore:tS,useId:RS,useHostTransitionStatus:Wf,useFormState:Jy,useActionState:Jy,useOptimistic:function(e,t){var n=_e();return rS(n,le,e,t)},useMemoCache:Pf,useCacheRefresh:CS,useEffectEvent:pS},ox={readContext:je,use:Bs,useCallback:SS,useContext:je,useEffect:Kf,useImperativeHandle:hS,useInsertionEffect:mS,useLayoutEffect:yS,useMemo:vS,useReducer:Uu,useRef:fS,useState:function(){return Uu(Vn)},useDebugValue:Gf,useDeferredValue:function(e,t){var n=_e();return le===null?Vf(n,e,t):bS(n,le.memoizedState,e,t)},useTransition:function(){var e=Uu(Vn)[0],t=_e().memoizedState;return[typeof e=="boolean"?e:Pi(e),t]},useSyncExternalStore:tS,useId:RS,useHostTransitionStatus:Wf,useFormState:$y,useActionState:$y,useOptimistic:function(e,t){var n=_e();return le!==null?rS(n,le,e,t):(n.baseState=e,[e,n.queue.dispatch])},useMemoCache:Pf,useCacheRefresh:CS,useEffectEvent:pS};function Ku(e,t,n,a){t=e.memoizedState,n=n(a,t),n=n==null?t:ue({},t,n),e.memoizedState=n,e.lanes===0&&(e.updateQueue.baseState=n)}var Nd={enqueueSetState:function(e,t,n){e=e._reactInternals;var a=xt(),o=Ra(a);o.payload=t,n!=null&&(o.callback=n),t=Ca(e,o,a),t!==null&&(mt(t,e,a),si(t,e,a))},enqueueReplaceState:function(e,t,n){e=e._reactInternals;var a=xt(),o=Ra(a);o.tag=1,o.payload=t,n!=null&&(o.callback=n),t=Ca(e,o,a),t!==null&&(mt(t,e,a),si(t,e,a))},enqueueForceUpdate:function(e,t){e=e._reactInternals;var n=xt(),a=Ra(n);a.tag=2,t!=null&&(a.callback=t),t=Ca(e,a,n),t!==null&&(mt(t,e,n),si(t,e,n))}};function tg(e,t,n,a,o,l,i){return e=e.stateNode,typeof e.shouldComponentUpdate=="function"?e.shouldComponentUpdate(a,l,i):t.prototype&&t.prototype.isPureReactComponent?!bi(n,a)||!bi(o,l):!0}function ng(e,t,n,a){e=t.state,typeof t.componentWillReceiveProps=="function"&&t.componentWillReceiveProps(n,a),typeof t.UNSAFE_componentWillReceiveProps=="function"&&t.UNSAFE_componentWillReceiveProps(n,a),t.state!==e&&Nd.enqueueReplaceState(t,t.state,null)}function uo(e,t){var n=t;if("ref"in t){n={};for(var a in t)a!=="ref"&&(n[a]=t[a])}if(e=e.defaultProps){n===t&&(n=ue({},n));for(var o in e)n[o]===void 0&&(n[o]=e[o])}return n}function OS(e){ns(e)}function NS(e){console.error(e)}function DS(e){ns(e)}function ps(e,t){try{var n=e.onUncaughtError;n(t.value,{componentStack:t.stack})}catch(a){setTimeout(function(){throw a})}}function ag(e,t,n){try{var a=e.onCaughtError;a(n.value,{componentStack:n.stack,errorBoundary:t.tag===1?t.stateNode:null})}catch(o){setTimeout(function(){throw o})}}function Dd(e,t,n){return n=Ra(n),n.tag=3,n.payload={element:null},n.callback=function(){ps(e,t)},n}function MS(e){return e=Ra(e),e.tag=3,e}function YS(e,t,n,a){var o=n.type.getDerivedStateFromError;if(typeof o=="function"){var l=a.value;e.payload=function(){return o(l)},e.callback=function(){ag(t,n,a)}}var i=n.stateNode;i!==null&&typeof i.componentDidCatch=="function"&&(e.callback=function(){ag(t,n,a),typeof o!="function"&&(_a===null?_a=new Set([this]):_a.add(this));var r=a.stack;this.componentDidCatch(a.value,{componentStack:r!==null?r:""})})}function lx(e,t,n,a,o){if(n.flags|=32768,a!==null&&typeof a=="object"&&typeof a.then=="function"){if(t=n.alternate,t!==null&&lo(t,n,o,!0),n=Ze.current,n!==null){switch(n.tag){case 31:case 13:case 19:return nt===null?ks():n.alternate===null&&xe===0&&(xe=3),n.flags&=-257,n.flags|=65536,n.lanes=o,a===rs?n.flags|=16384:(t=n.updateQueue,t===null?n.updateQueue=new Set([a]):t.add(a),Xu(e,a,o)),!1;case 22:return n.flags|=65536,a===rs?n.flags|=16384:(t=n.updateQueue,t===null?(t={transitions:null,markerInstances:null,retryQueue:new Set([a])},n.updateQueue=t):(n=t.retryQueue,n===null?t.retryQueue=new Set([a]):n.add(a)),Xu(e,a,o)),!1}throw Error(k(435,n.tag))}return Xu(e,a,o),ks(),!1}if(V)return t=Ze.current,t!==null?((t.flags&65536)===0&&(t.flags|=256),t.flags|=65536,t.lanes=o,a!==kd&&(e=Error(k(422),{cause:a}),Ei(Pt(e,n)))):(a!==kd&&(t=Error(k(423),{cause:a}),Ei(Pt(t,n))),e=e.current.alternate,e.flags|=65536,o&=-o,e.lanes|=o,a=Pt(a,n),o=Dd(e.stateNode,a,o),Pu(e,o),xe!==4&&(xe=2)),!1;var l=Error(k(520),{cause:a});if(l=Pt(l,n),yi===null?yi=[l]:yi.push(l),xe!==4&&(xe=2),t===null)return!0;a=Pt(a,n),n=t;do{switch(n.tag){case 3:return n.flags|=65536,e=o&-o,n.lanes|=e,e=Dd(n.stateNode,a,e),Pu(n,e),!1;case 1:if(t=n.type,l=n.stateNode,(n.flags&128)===0&&(typeof t.getDerivedStateFromError=="function"||l!==null&&typeof l.componentDidCatch=="function"&&(_a===null||!_a.has(l))))return n.flags|=65536,o&=-o,n.lanes|=o,o=MS(o),YS(o,e,n,a),Pu(n,o),!1;break;case 22:if(n.memoizedState!==null)return n.flags|=65536,!1}n=n.return}while(n!==null);return!1}var jf=Error(k(461)),Oe=!1;function De(e,t,n,a){t.child=e===null?Xh(t,null,n,a):so(t,e.child,n,a)}function og(e,t,n,a,o){n=n.render;var l=t.ref;if("ref"in a){var i={};for(var r in a)r!=="ref"&&(i[r]=a[r])}else i=a;return io(t),a=Bf(e,t,n,i,l,o),r=Hf(),e!==null&&!Oe?(If(e,t,o),Wn(e,t,o)):(V&&r&&Ds(t),t.flags|=1,De(e,t,a,o),t.child)}function lg(e,t,n,a,o){if(e===null){var l=n.type;return typeof l=="function"&&!xf(l)&&l.defaultProps===void 0&&n.compare===null?(t.tag=15,t.type=l,BS(e,t,l,a,o)):(e=Br(n.type,null,a,t,t.mode,o),e.ref=t.ref,e.return=t,t.child=e)}if(l=e.child,!Xf(e,o)){var i=l.memoizedProps;if(n=n.compare,n=n!==null?n:bi,n(i,a)&&e.ref===t.ref)return Wn(e,t,o)}return t.flags|=1,e=zn(l,a),e.ref=t.ref,e.return=t,t.child=e}function BS(e,t,n,a,o){if(e!==null){var l=e.memoizedProps;if(bi(l,a)&&e.ref===t.ref)if(Oe=!1,t.pendingProps=a=l,Xf(e,o))(e.flags&131072)!==0&&(Oe=!0);else return t.lanes=e.lanes,Wn(e,t,o)}return Md(e,t,n,a,o)}function HS(e,t,n,a){var o=a.children,l=e!==null?e.memoizedState:null;if(e===null&&t.stateNode===null&&(t.stateNode={_visibility:1,_pendingMarkers:null,_retryCache:null,_transitions:null}),a.mode==="hidden"){if((t.flags&128)!==0){if(l=l!==null?l.baseLanes|n:n,e!==null){for(a=t.child=e.child,o=0;a!==null;)o=o|a.lanes|a.childLanes,a=a.sibling;a=o&~l}else a=0,t.child=null;return ig(e,t,l,n,a)}if((n&536870912)!==0)t.memoizedState={baseLanes:0,cachePool:null},e!==null&&Ir(t,l!==null?l.cachePool:null),l!==null?Fy(t,l):xd(),Jh(t);else return a=t.lanes=536870912,ig(e,t,l!==null?l.baseLanes|n:n,n,a)}else l!==null?(Ir(t,l.cachePool),Fy(t,l),xa(),t.memoizedState=null):(e!==null&&Ir(t,null),xd(),xa());return De(e,t,o,n),t.child}function fi(e,t){return e!==null&&e.tag===22||t.stateNode!==null||(t.stateNode={_visibility:1,_pendingMarkers:null,_retryCache:null,_transitions:null}),t.sibling}function ig(e,t,n,a,o){var l=Lf();return l=l===null?null:{parent:Le._currentValue,pool:l},t.memoizedState={baseLanes:n,cachePool:l},e!==null&&Ir(t,null),xd(),Jh(t),e!==null&&lo(e,t,a,!0),t.childLanes=o,null}function Ur(e,t){return t=zs({mode:t.mode,children:t.children},e.mode),t.ref=e.ref,e.child=t,t.return=e,t}function rg(e,t,n){return so(t,e.child,null,n),e=Ur(t,t.pendingProps),e.flags|=2,kt(t),t.memoizedState=null,e}function ix(e,t,n){var a=t.pendingProps,o=(t.flags&128)!==0;if(t.flags&=-129,e===null){if(V){if(a.mode==="hidden")return e=Ur(t,a),t.lanes=536870912,e.memoizedState={baseLanes:0,cachePool:null},fi(null,e);if(_d(t),(e=ge)?(e=Hv(e,Ut),e=e!==null&&e.data==="&"?e:null,e!==null&&(t.memoizedState={dehydrated:e,treeContext:Na!==null?{id:Sn,overflow:vn}:null,retryLane:536870912,hydrationErrors:null},n=Kh(e),n.return=t,t.child=n,Ke=t,ge=null)):e=null,e===null)throw Da(t);return t.lanes=536870912,null}return Ur(t,a)}var l=e.memoizedState;if(l!==null){var i=l.dehydrated;if(_d(t),o)if(t.flags&256)t.flags&=-257,t=rg(e,t,n);else if(t.memoizedState!==null)t.child=e.child,t.flags|=128,t=null;else throw Error(k(558));else if(Oe||lo(e,t,n,!1),o=(n&e.childLanes)!==0,Oe||o){if(Ma.current===null){if(a=ce,a!==null&&(i=ph(a,n),i!==0&&i!==l.retryLane))throw l.retryLane=i,go(e,i),mt(a,e,i),jf;ks()}t=rg(e,t,n)}else e=l.treeContext,ge=Kt(i.nextSibling),Ke=t,V=!0,Ta=null,Ut=!1,e!==null&&Vh(t,e),t=Ur(t,a),t.flags|=134221824;return t}return e=zn(e.child,{mode:a.mode,children:a.children}),e.ref=t.ref,t.child=e,e.return=t,e}function Yo(e,t){var n=t.ref;if(n===null)e!==null&&e.ref!==null&&(t.flags|=4194816);else{if(typeof n!="function"&&typeof n!="object")throw Error(k(284));(e===null||e.ref!==n)&&(t.flags|=4194816)}}function Md(e,t,n,a,o){return io(t),n=Bf(e,t,n,a,void 0,o),a=Hf(),e!==null&&!Oe?(If(e,t,o),Wn(e,t,o)):(V&&a&&Ds(t),t.flags|=1,De(e,t,n,o),t.child)}function sg(e,t,n,a,o,l){return io(t),t.updateQueue=null,n=eS(t,a,n,o),$h(e),a=Hf(),e!==null&&!Oe?(If(e,t,l),Wn(e,t,l)):(V&&a&&Ds(t),t.flags|=1,De(e,t,n,l),t.child)}function cg(e,t,n,a,o){if(io(t),t.stateNode===null){var l=qo,i=n.contextType;typeof i=="object"&&i!==null&&(l=je(i)),l=new n(a,l),t.memoizedState=l.state!==null&&l.state!==void 0?l.state:null,l.updater=Nd,t.stateNode=l,l._reactInternals=t,l=t.stateNode,l.props=a,l.state=t.memoizedState,l.refs={},Nf(t),i=n.contextType,l.context=typeof i=="object"&&i!==null?je(i):qo,l.state=t.memoizedState,i=n.getDerivedStateFromProps,typeof i=="function"&&(Ku(t,n,i,a),l.state=t.memoizedState),typeof n.getDerivedStateFromProps=="function"||typeof l.getSnapshotBeforeUpdate=="function"||typeof l.UNSAFE_componentWillMount!="function"&&typeof l.componentWillMount!="function"||(i=l.state,typeof l.componentWillMount=="function"&&l.componentWillMount(),typeof l.UNSAFE_componentWillMount=="function"&&l.UNSAFE_componentWillMount(),i!==l.state&&Nd.enqueueReplaceState(l,l.state,null),ui(t,a,l,o),ci(),l.state=t.memoizedState),typeof l.componentDidMount=="function"&&(t.flags|=4194308),a=!0}else if(e===null){l=t.stateNode;var r=t.memoizedProps,s=uo(n,r);l.props=s;var c=l.context,d=n.contextType;i=qo,typeof d=="object"&&d!==null&&(i=je(d));var m=n.getDerivedStateFromProps;d=typeof m=="function"||typeof l.getSnapshotBeforeUpdate=="function",r=t.pendingProps!==r,d||typeof l.UNSAFE_componentWillReceiveProps!="function"&&typeof l.componentWillReceiveProps!="function"||(r||c!==i)&&ng(t,l,a,i),ma=!1;var f=t.memoizedState;l.state=f,ui(t,a,l,o),ci(),c=t.memoizedState,r||f!==c||ma?(typeof m=="function"&&(Ku(t,n,m,a),c=t.memoizedState),(s=ma||tg(t,n,s,a,f,c,i))?(d||typeof l.UNSAFE_componentWillMount!="function"&&typeof l.componentWillMount!="function"||(typeof l.componentWillMount=="function"&&l.componentWillMount(),typeof l.UNSAFE_componentWillMount=="function"&&l.UNSAFE_componentWillMount()),typeof l.componentDidMount=="function"&&(t.flags|=4194308)):(typeof l.componentDidMount=="function"&&(t.flags|=4194308),t.memoizedProps=a,t.memoizedState=c),l.props=a,l.state=c,l.context=i,a=s):(typeof l.componentDidMount=="function"&&(t.flags|=4194308),a=!1)}else{l=t.stateNode,Cd(e,t),i=t.memoizedProps,d=uo(n,i),l.props=d,m=t.pendingProps,f=l.context,c=n.contextType,s=qo,typeof c=="object"&&c!==null&&(s=je(c)),r=n.getDerivedStateFromProps,(c=typeof r=="function"||typeof l.getSnapshotBeforeUpdate=="function")||typeof l.UNSAFE_componentWillReceiveProps!="function"&&typeof l.componentWillReceiveProps!="function"||(i!==m||f!==s)&&ng(t,l,a,s),ma=!1,f=t.memoizedState,l.state=f,ui(t,a,l,o),ci();var p=t.memoizedState;i!==m||f!==p||ma||e!==null&&e.dependencies!==null&&is(e.dependencies)?(typeof r=="function"&&(Ku(t,n,r,a),p=t.memoizedState),(d=ma||tg(t,n,d,a,f,p,s)||e!==null&&e.dependencies!==null&&is(e.dependencies))?(c||typeof l.UNSAFE_componentWillUpdate!="function"&&typeof l.componentWillUpdate!="function"||(typeof l.componentWillUpdate=="function"&&l.componentWillUpdate(a,p,s),typeof l.UNSAFE_componentWillUpdate=="function"&&l.UNSAFE_componentWillUpdate(a,p,s)),typeof l.componentDidUpdate=="function"&&(t.flags|=4),typeof l.getSnapshotBeforeUpdate=="function"&&(t.flags|=1024)):(typeof l.componentDidUpdate!="function"||i===e.memoizedProps&&f===e.memoizedState||(t.flags|=4),typeof l.getSnapshotBeforeUpdate!="function"||i===e.memoizedProps&&f===e.memoizedState||(t.flags|=1024),t.memoizedProps=a,t.memoizedState=p),l.props=a,l.state=p,l.context=s,a=d):(typeof l.componentDidUpdate!="function"||i===e.memoizedProps&&f===e.memoizedState||(t.flags|=4),typeof l.getSnapshotBeforeUpdate!="function"||i===e.memoizedProps&&f===e.memoizedState||(t.flags|=1024),a=!1)}return l=a,Yo(e,t),a=(t.flags&128)!==0,l||a?(l=t.stateNode,n=a&&typeof n.getDerivedStateFromError!="function"?null:l.render(),t.flags|=1,e!==null&&a?(t.child=so(t,e.child,null,o),t.child=so(t,null,n,o)):De(e,t,n,o),t.memoizedState=l.state,e=t.child):e=Wn(e,t,o),e}function ug(e,t,n,a){return oo(),t.flags|=256,De(e,t,n,a),t.child}var Yd={dehydrated:null,treeContext:null,retryLane:0,hydrationErrors:null};function Bd(e){return{baseLanes:e,cachePool:qh()}}function Hd(e,t,n){return e=e!==null?e.childLanes&~n:0,t&&(e|=Tt),e}function IS(e,t,n){var a=t.pendingProps,o=!1,l=(t.flags&128)!==0,i;if((i=l)||(i=e!==null&&e.memoizedState===null?!1:(Xe.current&2)!==0),i&&(o=!0,t.flags&=-129),i=(t.flags&32)!==0,t.flags&=-33,e===null){if(V){if(o?wa(t):xa(),(e=ge)?(e=Hv(e,Ut),e=e!==null&&e.data!=="&"?e:null,e!==null&&(t.memoizedState={dehydrated:e,treeContext:Na!==null?{id:Sn,overflow:vn}:null,retryLane:536870912,hydrationErrors:null},n=Kh(e),n.return=t,t.child=n,Ke=t,ge=null)):e=null,e===null)throw Da(t);return rp(e)?t.lanes=32:t.lanes=536870912,null}return l=a.children,a=a.fallback,o?(xa(),o=t.mode,l=zs({mode:"hidden",children:l},o),a=eo(a,o,n,null),l.return=t,a.return=t,l.sibling=a,t.child=l,a=t.child,a.memoizedState=Bd(n),a.childLanes=Hd(e,i,n),t.memoizedState=Yd,fi(null,a)):(wa(t),Ff(t,l))}var r=e.memoizedState;if(r!==null){var s=r.dehydrated;if(s!==null)return rx(e,t,l,i,a,s,r,n)}return o?(xa(),o=a.fallback,l=t.mode,r=e.child,s=r.sibling,a=zn(r,{mode:"hidden",children:a.children}),a.subtreeFlags=r.subtreeFlags&1206910976,s!==null?o=zn(s,o):(o=eo(o,l,n,null),o.flags|=2),o.return=t,a.return=t,a.sibling=o,t.child=a,fi(null,a),a=t.child,o=e.child.memoizedState,o===null?o=Bd(n):(l=o.cachePool,l!==null?(r=Le._currentValue,l=l.parent!==r?{parent:r,pool:r}:l):l=qh(),o={baseLanes:o.baseLanes|n,cachePool:l}),a.memoizedState=o,a.childLanes=Hd(e,i,n),t.memoizedState=Yd,fi(e.child,a)):(wa(t),n=e.child,e=n.sibling,n=zn(n,{mode:"visible",children:a.children}),n.return=t,n.sibling=null,e!==null&&(i=t.deletions,i===null?(t.deletions=[e],t.flags|=16):i.push(e)),t.child=n,t.memoizedState=null,n)}function Ff(e,t){return t=zs({mode:"visible",children:t},e.mode),t.return=e,e.child=t}function zs(e,t){return e=pt(22,e,null,t),e.lanes=0,e}function Er(e,t,n){return so(t,e.child,null,n),e=Ff(t,t.pendingProps.children),e.flags|=2,t.memoizedState=null,e}function rx(e,t,n,a,o,l,i,r){if(n)return t.flags&256?(wa(t),t.flags&=-257,Er(e,t,r)):t.memoizedState!==null?(xa(),t.child=e.child,t.flags|=128,null):(xa(),l=o.fallback,i=t.mode,o=zs({mode:"visible",children:o.children},i),l=eo(l,i,r,null),l.flags|=2,o.return=t,l.return=t,o.sibling=l,t.child=o,so(t,e.child,null,r),o=t.child,o.memoizedState=Bd(r),o.childLanes=Hd(e,a,r),t.memoizedState=Yd,fi(null,o));if(wa(t),rp(l)){if(a=l.nextSibling&&l.nextSibling.dataset,a)var s=a.dgst;return a=s,a!==""&&(o=Error(k(419)),o.stack="",o.digest=a,Ei({value:o,source:null,stack:null})),Er(e,t,r)}if(Oe||lo(e,t,r,!1),a=(r&e.childLanes)!==0,Oe||a){if(Ma.current!==null)return Er(e,t,r);if(a=ce,a!==null&&(o=ph(a,r),o!==0&&o!==i.retryLane))throw i.retryLane=o,go(e,o),mt(a,e,o),jf;return cf(l)||ks(),Er(e,t,r)}return cf(l)?(t.flags|=192,t.child=e.child,null):(e=i.treeContext,ge=Kt(l.nextSibling),Ke=t,V=!0,Ta=null,Ut=!1,e!==null&&Vh(t,e),t=Ff(t,o.children),t.flags|=134221824,t)}function dg(e,t,n){e.lanes|=t;var a=e.alternate;a!==null&&(a.lanes|=t),Hr(e.return,t,n)}function fg(e){for(var t=null;e!==null;){var n=e.alternate;n!==null&&cs(n)===null&&(t=e),e=e.sibling}return t}function Tr(e,t,n,a,o,l){var i=e.memoizedState;i===null?e.memoizedState={isBackwards:t,rendering:null,renderingStartTime:0,last:a,tail:n,tailMode:o,treeForkCount:l}:(i.isBackwards=t,i.rendering=null,i.renderingStartTime=0,i.last=a,i.tail=n,i.tailMode=o,i.treeForkCount=l)}function Gu(e){var t=e.child;for(e.child=null;t!==null;){var n=t.sibling;t.sibling=e.child,e.child=t,t=n}}function Id(e,t,n){var a=t.pendingProps,o=a.revealOrder,l=a.tail;a=a.children;var i=Xe.current;if(t.flags&128)return Ri(t,i),null;var r=(i&2)!==0;if(r?(i=i&1|2,t.flags|=128):i&=1,Ri(t,i),o==="backwards"&&e!==null?(Gu(e),De(e,t,a,n),Gu(e)):De(e,t,a,n),a=V?ki:0,!r&&e!==null&&(e.flags&128)!==0)e:for(e=t.child;e!==null;){if(e.tag===13)e.memoizedState!==null&&dg(e,n,t);else if(e.tag===19)dg(e,n,t);else if(e.child!==null){e.child.return=e,e=e.child;continue}if(e===t)break e;for(;e.sibling===null;){if(e.return===null||e.return===t)break e;e=e.return}e.sibling.return=e.return,e=e.sibling}switch(o){case"backwards":n=fg(t.child),n===null?(o=t.child,t.child=null):(o=n.sibling,n.sibling=null,Gu(t)),Tr(t,!0,o,null,l,a);break;case"unstable_legacy-backwards":for(n=null,o=t.child,t.child=null;o!==null;){if(e=o.alternate,e!==null&&cs(e)===null){t.child=o;break}e=o.sibling,o.sibling=n,n=o,o=e}Tr(t,!0,n,null,l,a);break;case"together":Tr(t,!1,null,null,void 0,a);break;case"independent":t.memoizedState=null;break;default:n=fg(t.child),n===null?(o=t.child,t.child=null):(o=n.sibling,n.sibling=null),Tr(t,!1,o,n,l,a)}return t.child}function pg(e,t,n){var a=t.pendingProps;return Sa(t,t.type,a.value),De(e,t,a.children,n),t.child}function Wn(e,t,n){if(e!==null&&(t.dependencies=e.dependencies),Ba|=t.lanes,(n&t.childLanes)===0)if(e!==null){if(lo(e,t,n,!1),(n&t.childLanes)===0)return null}else return null;if(e!==null&&t.child!==e.child)throw Error(k(153));if(t.child!==null){for(e=t.child,n=zn(e,e.pendingProps),t.child=n,n.return=t;e.sibling!==null;)e=e.sibling,n=n.sibling=zn(e,e.pendingProps),n.return=t;n.sibling=null}return t.child}function Xf(e,t){return(e.lanes&t)!==0?!0:(e=e.dependencies,!!(e!==null&&is(e)))}function sx(e,t,n){switch(t.tag){case 3:Jr(t,t.stateNode.containerInfo),Sa(t,Le,e.memoizedState.cache),oo();break;case 27:case 5:dd(t);break;case 4:Jr(t,t.stateNode.containerInfo);break;case 10:Sa(t,t.type,t.memoizedProps.value);break;case 31:if(t.memoizedState!==null)return t.flags|=128,_d(t),null;break;case 13:var a=t.memoizedState;if(a!==null){if(a.dehydrated!==null)return wa(t),t.flags|=128,null;a=lo(e,t,n,!1);var o=t.child.childLanes;return a||(n&o)!==0?IS(e,t,n):(wa(t),e=Wn(e,t,n),e!==null?e.sibling:null)}wa(t);break;case 19:if(t.flags&128)return Id(e,t,n);if(o=(e.flags&128)!==0,a=(n&t.childLanes)!==0,a||(lo(e,t,n,!1),a=(n&t.childLanes)!==0),o){if(a)return Id(e,t,n);t.flags|=128}if(o=t.memoizedState,o!==null&&(o.rendering=null,o.tail=null,o.lastEffect=null),Ri(t,Xe.current),a)break;return null;case 22:return t.lanes=0,HS(e,t,n,t.pendingProps);case 24:Sa(t,Le,e.memoizedState.cache)}return Wn(e,t,n)}function zS(e,t,n){if(e!==null)if(e.memoizedProps!==t.pendingProps)Oe=!0;else{if(!Xf(e,n)&&(t.flags&128)===0)return Oe=!1,sx(e,t,n);Oe=(e.flags&131072)!==0}else Oe=!1,V&&(t.flags&1048576)!==0&&Gh(t,ki,t.index);switch(t.lanes=0,t.tag){case 16:e:{var a=t.pendingProps;if(e=Xa(t.elementType),t.type=e,typeof e=="function")xf(e)?(a=uo(e,a),t.tag=1,t=cg(null,t,e,a,n)):(t.tag=0,t=Md(null,t,e,a,n));else{if(e!=null){var o=e.$$typeof;if(o===mf){t.tag=11,t=og(null,t,e,a,n);break e}else if(o===yf){t.tag=14,t=lg(null,t,e,a,n);break e}else if(o===gn){t.tag=10,t.type=e,t=pg(null,t,n);break e}}throw t=cd(e)||e,Error(k(306,t,""))}}return t;case 0:return Md(e,t,t.type,t.pendingProps,n);case 1:return a=t.type,o=uo(a,t.pendingProps),cg(e,t,a,o,n);case 3:e:{if(Jr(t,t.stateNode.containerInfo),e===null)throw Error(k(387));a=t.pendingProps;var l=t.memoizedState;o=l.element,Cd(e,t),ui(t,a,null,n);var i=t.memoizedState;if(a=i.cache,Sa(t,Le,a),a!==l.cache&&Td(t,[Le],n,!0),ci(),a=i.element,l.isDehydrated)if(l={element:a,isDehydrated:!1,cache:i.cache},t.updateQueue.baseState=l,t.memoizedState=l,t.flags&256){t=ug(e,t,a,n);break e}else if(a!==o){o=Pt(Error(k(424)),t),Ei(o),t=ug(e,t,a,n);break e}else for(e=t.stateNode.containerInfo,e.nodeType===9?e=e.body:e=e.nodeName==="HTML"?e.ownerDocument.body:e,ge=Kt(e.firstChild),Ke=t,V=!0,Ta=null,Ut=!0,n=Xh(t,null,a,n),t.child=n;n;)n.flags=n.flags&-3|134221824,n=n.sibling;else{if(oo(),a===o){t=Wn(e,t,n);break e}De(e,t,a,n)}t=t.child}return t;case 26:return Yo(e,t),e===null?(n=Pg(t.type,null,t.pendingProps,null))?t.memoizedState=n:V||(t.stateNode=_v(t.type,t.pendingProps,Ea.current,t)):t.memoizedState=Pg(t.type,e.memoizedProps,t.pendingProps,e.memoizedState),null;case 27:return dd(t),e===null&&V&&(a=t.stateNode=Iv(t.type,t.pendingProps,Ea.current),Ke=t,Ut=!0,o=ge,Ia(t.type)?(uf=o,ge=Kt(a.firstChild)):ge=o),De(e,t,t.pendingProps.children,n),Yo(e,t),e===null&&(t.flags|=4194304),t.child;case 5:return e===null&&V&&((o=a=ge)&&(a=e_(a,t.type,t.pendingProps,Ut),a!==null?(t.stateNode=a,Ke=t,ge=Kt(a.firstChild),Ut=!1,o=!0):o=!1),o||Da(t)),dd(t),o=t.type,l=t.pendingProps,i=e!==null?e.memoizedProps:null,a=l.children,lf(o,l)?a=null:i!==null&&lf(o,i)&&(t.flags|=32),t.memoizedState!==null&&(o=Bf(e,t,Zw,null,null,n),gl._currentValue=o),Yo(e,t),De(e,t,a,n),t.child;case 6:return e===null&&V&&((e=n=ge)&&(n=t_(n,t.pendingProps,Ut),n!==null?(t.stateNode=n,Ke=t,ge=null,e=!0):e=!1),e||Da(t)),null;case 13:return IS(e,t,n);case 4:return Jr(t,t.stateNode.containerInfo),a=t.pendingProps,e===null?t.child=so(t,null,a,n):De(e,t,a,n),t.child;case 11:return og(e,t,t.type,t.pendingProps,n);case 7:return a=t.pendingProps,Yo(e,t),De(e,t,a,n),t.child;case 8:return De(e,t,t.pendingProps.children,n),t.child;case 12:return De(e,t,t.pendingProps.children,n),t.child;case 10:return pg(e,t,n);case 9:return o=t.type._context,a=t.pendingProps.children,io(t),o=je(o),a=a(o),t.flags|=1,De(e,t,a,n),t.child;case 14:return lg(e,t,t.type,t.pendingProps,n);case 15:return BS(e,t,t.type,t.pendingProps,n);case 19:return Id(e,t,n);case 31:return ix(e,t,n);case 22:return HS(e,t,n,t.pendingProps);case 24:return io(t),a=je(Le),e===null?(o=Lf(),o===null&&(o=ce,l=Af(),o.pooledCache=l,l.refCount++,l!==null&&(o.pooledCacheLanes|=n),o=l),t.memoizedState={parent:a,cache:o},Nf(t),Sa(t,Le,o)):((e.lanes&n)!==0&&(Cd(e,t),ui(t,null,null,n),ci()),o=e.memoizedState,l=t.memoizedState,o.parent!==a?(o={parent:a,cache:a},t.memoizedState=o,t.lanes===0&&(t.memoizedState=t.updateQueue.baseState=o),Sa(t,Le,a)):(a=l.cache,Sa(t,Le,a),a!==o.cache&&Td(t,[Le],n,!0))),De(e,t,t.pendingProps.children,n),t.child;case 30:return t.stateNode===null&&(t.stateNode={autoName:null,paired:null,clones:null,ref:null}),a=t.pendingProps,a.name!=null&&a.name!=="auto"?t.flags|=e===null?18882560:18874368:V&&Ds(t),e!==null&&e.memoizedProps.name!==a.name?t.flags|=4194816:Yo(e,t),De(e,t,a.children,n),t.child;case 29:throw t.pendingProps}throw Error(k(156,t.tag))}function Bn(e){e.flags|=4}function Vu(e,t,n,a,o){var l;if((l=(e.mode&32)!==0)&&(l=n===null?Gg(t,a):Gg(t,a)&&(a.src!==n.src||a.srcSet!==n.srcSet)),l){if(e.flags|=16777216,(o&335544128)===o)if(e.stateNode.complete)e.flags|=8192;else if(mv())e.flags|=8192;else throw no=rs,Of}else e.flags&=-16777217}function mg(e,t){if(t.type!=="stylesheet"||(t.state.loading&4)!==0)e.flags&=-16777217;else if(e.flags|=16777216,!Kv(t))if(mv())e.flags|=8192;else throw no=rs,Of}function Rr(e,t){t!==null&&(e.flags|=4),e.flags&16384&&(t=e.tag!==22?uh():536870912,e.lanes|=t,ul|=t)}function Xl(e,t){if(!V)switch(e.tailMode){case"visible":break;case"collapsed":for(var n=e.tail,a=null;n!==null;)n.alternate!==null&&(a=n),n=n.sibling;a===null?t||e.tail===null?e.tail=null:e.tail.sibling=null:a.sibling=null;break;default:for(t=e.tail,n=null;t!==null;)t.alternate!==null&&(n=t),t=t.sibling;n===null?e.tail=null:n.sibling=null}}function ye(e){var t=e.alternate!==null&&e.alternate.child===e.child,n=0,a=0;if(t)for(var o=e.child;o!==null;)n|=o.lanes|o.childLanes,a|=o.subtreeFlags&1206910976,a|=o.flags&1206910976,o.return=e,o=o.sibling;else for(o=e.child;o!==null;)n|=o.lanes|o.childLanes,a|=o.subtreeFlags,a|=o.flags,o.return=e,o=o.sibling;return e.subtreeFlags|=a,e.childLanes=n,t}function cx(e,t,n){var a=t.pendingProps;switch(_f(t),t.tag){case 16:case 15:case 0:case 11:case 7:case 8:case 12:case 9:case 14:return ye(t),null;case 1:return ye(t),null;case 3:return n=t.stateNode,a=null,e!==null&&(a=e.memoizedState.cache),t.memoizedState.cache!==a&&(t.flags|=2048),Pn(Le),il(),n.pendingContext&&(n.context=n.pendingContext,n.pendingContext=null),(e===null||e.child===null)&&(Do(t)?Bn(t):e===null||e.memoizedState.isDehydrated&&(t.flags&256)===0||(t.flags|=1024,zu())),ye(t),null;case 26:var o=t.type,l=t.memoizedState;return e===null?(Bn(t),l!==null?(ye(t),mg(t,l)):(ye(t),Vu(t,o,null,a,n))):l?l!==e.memoizedState?(Bn(t),ye(t),mg(t,l)):(ye(t),t.flags&=-16777217):(e=e.memoizedProps,e!==a&&Bn(t),ye(t),Vu(t,o,e,a,n)),null;case 27:if($r(t),n=Ea.current,o=t.type,e!==null&&t.stateNode!=null)e.memoizedProps!==a&&Bn(t);else{if(!a){if(t.stateNode===null)throw Error(k(166));return ye(t),t.subtreeFlags&=-33554433,null}e=bn.current,Do(t)?Uy(t,e):(e=Iv(o,a,n),t.stateNode=e,Bn(t))}return ye(t),t.subtreeFlags&=-33554433,null;case 5:if($r(t),o=t.type,e!==null&&t.stateNode!=null)e.memoizedProps!==a&&Bn(t);else{if(!a){if(t.stateNode===null)throw Error(k(166));return ye(t),t.subtreeFlags&=-33554433,null}if(l=bn.current,Do(t))Uy(t,l);else{var i=_i(Ea.current);switch(l){case 1:l=i.createElementNS("http://www.w3.org/2000/svg",o);break;case 2:l=i.createElementNS("http://www.w3.org/1998/Math/MathML",o);break;default:switch(o){case"svg":l=i.createElementNS("http://www.w3.org/2000/svg",o);break;case"math":l=i.createElementNS("http://www.w3.org/1998/Math/MathML",o);break;case"script":l=i.createElement("div"),l.innerHTML="<script><\\/script>",l=l.removeChild(l.firstChild);break;case"select":l=typeof a.is=="string"?i.createElement("select",{is:a.is}):i.createElement("select"),a.multiple?l.multiple=!0:a.size&&(l.size=a.size);break;default:l=typeof a.is=="string"?i.createElement(o,{is:a.is}):i.createElement(o)}}l[qe]=t,l[gt]=a;e:for(i=t.child;i!==null;){if(i.tag===5||i.tag===6)l.appendChild(i.stateNode);else if(i.tag!==4&&i.tag!==27&&i.child!==null){i.child.return=i,i=i.child;continue}if(i===t)break e;for(;i.sibling===null;){if(i.return===null||i.return===t)break e;i=i.return}i.sibling.return=i.return,i=i.sibling}t.stateNode=l;e:switch(Qe(l,o,a),o){case"button":case"input":case"select":case"textarea":a=!!a.autoFocus;break e;case"img":a=!0;break e;default:a=!1}a&&Bn(t)}}return ye(t),t.subtreeFlags&=-33554433,Vu(t,t.type,e===null?null:e.memoizedProps,t.pendingProps,n),null;case 6:if(e&&t.stateNode!=null)e.memoizedProps!==a&&Bn(t);else{if(typeof a!="string"&&t.stateNode===null)throw Error(k(166));if(e=Ea.current,Do(t)){if(e=t.stateNode,n=t.memoizedProps,a=null,o=Ke,o!==null)switch(o.tag){case 27:case 5:a=o.memoizedProps}e[qe]=t,e=!!(e.nodeValue===n||a!==null&&a.suppressHydrationWarning===!0||wv(e.nodeValue,n)),e||Da(t,!0)}else e=_i(e).createTextNode(a),e[qe]=t,t.stateNode=e}return ye(t),null;case 31:if(n=t.memoizedState,e===null||e.memoizedState!==null){if(a=Do(t),n!==null){if(e===null){if(!a)throw Error(k(318));if(e=t.memoizedState,e=e!==null?e.dehydrated:null,!e)throw Error(k(557));e[qe]=t}else oo(),(t.flags&128)===0&&(t.memoizedState=null),t.flags|=4;ye(t),e=!1}else n=zu(),e!==null&&e.memoizedState!==null&&(e.memoizedState.hydrationErrors=n),e=!0;if(!e)return t.flags&256?(kt(t),t):(kt(t),null);if((t.flags&128)!==0)throw Error(k(558))}return ye(t),null;case 13:if(a=t.memoizedState,e===null||e.memoizedState!==null&&e.memoizedState.dehydrated!==null){if(o=Do(t),a!==null&&a.dehydrated!==null){if(e===null){if(!o)throw Error(k(318));if(o=t.memoizedState,o=o!==null?o.dehydrated:null,!o)throw Error(k(317));o[qe]=t}else oo(),(t.flags&128)===0&&(t.memoizedState=null),t.flags|=4;ye(t),o=!1}else o=zu(),e!==null&&e.memoizedState!==null&&(e.memoizedState.hydrationErrors=o),o=!0;if(!o)return t.flags&256?(kt(t),t):(kt(t),null)}return kt(t),(t.flags&128)!==0?(t.lanes=n,t):(n=a!==null,e=e!==null&&e.memoizedState!==null,n&&(a=t.child,o=null,a.alternate!==null&&a.alternate.memoizedState!==null&&a.alternate.memoizedState.cachePool!==null&&(o=a.alternate.memoizedState.cachePool.pool),l=null,a.memoizedState!==null&&a.memoizedState.cachePool!==null&&(l=a.memoizedState.cachePool.pool),l!==o&&(a.flags|=2048)),n!==e&&n&&(t.child.flags|=8192),Rr(t,t.updateQueue),ye(t),null);case 4:return il(),e===null&&op(t.stateNode.containerInfo),t.flags|=67108864,ye(t),null;case 10:return Pn(t.type),ye(t),null;case 19:if(Mf(t),a=t.memoizedState,a===null)return ye(t),null;if(o=(t.flags&128)!==0,l=a.rendering,l===null)if(o)Xl(a,!1);else{if(xe!==0||e!==null&&(e.flags&128)!==0)for(e=t.child;e!==null;){if(l=cs(e),l!==null){for(t.flags|=128,Xl(a,!1),e=l.updateQueue,t.updateQueue=e,Rr(t,e),t.subtreeFlags=0,e=n,n=t.child;n!==null;)Uh(n,e),n=n.sibling;return Ri(t,Xe.current&1|2),V&&Hn(t,a.treeForkCount),t.child}e=e.sibling}a.tail!==null&&Rt()>vs&&(t.flags|=128,o=!0,Xl(a,!1),t.lanes=4194304)}else{if(!o)if(e=cs(l),e!==null){if(t.flags|=128,o=!0,e=e.updateQueue,t.updateQueue=e,Rr(t,e),Xl(a,!0),a.tail===null&&a.tailMode!=="collapsed"&&a.tailMode!=="visible"&&!l.alternate&&!V)return ye(t),null}else 2*Rt()-a.renderingStartTime>vs&&n!==536870912&&(t.flags|=128,o=!0,Xl(a,!1),t.lanes=4194304);a.isBackwards?(l.sibling=t.child,t.child=l):(e=a.last,e!==null?e.sibling=l:t.child=l,a.last=l)}if(a.tail!==null){e=a.tail;e:{for(n=e;n!==null;){if(n.alternate!==null){n=!1;break e}n=n.sibling}n=!0}return a.rendering=e,a.tail=e.sibling,a.renderingStartTime=Rt(),e.sibling=null,l=Xe.current,l=o?l&1|2:l&1,a.tailMode==="visible"||a.tailMode==="collapsed"||!n||V?Ri(t,l):(n=l,he(Ze,t),he(Xe,n),nt===null&&(nt=t)),V&&Hn(t,a.treeForkCount),e}return ye(t),null;case 22:case 23:return kt(t),Df(),a=t.memoizedState!==null,e!==null?e.memoizedState!==null!==a&&(t.flags|=8192):a&&(t.flags|=8192),a?(n&536870912)!==0&&(t.flags&128)===0&&(ye(t),t.subtreeFlags&6&&(t.flags|=8192)):ye(t),n=t.updateQueue,n!==null&&Rr(t,n.retryQueue),n=null,e!==null&&e.memoizedState!==null&&e.memoizedState.cachePool!==null&&(n=e.memoizedState.cachePool.pool),a=null,t.memoizedState!==null&&t.memoizedState.cachePool!==null&&(a=t.memoizedState.cachePool.pool),a!==n&&(t.flags|=2048),e!==null&&Fe(to),null;case 24:return n=null,e!==null&&(n=e.memoizedState.cache),t.memoizedState.cache!==n&&(t.flags|=2048),Pn(Le),ye(t),null;case 25:return null;case 30:return t.flags|=33554432,ye(t),null}throw Error(k(156,t.tag))}function ux(e,t){switch(_f(t),t.tag){case 1:return e=t.flags,e&65536?(t.flags=e&-65537|128,t):null;case 3:return Pn(Le),il(),e=t.flags,(e&65536)!==0&&(e&128)===0?(t.flags=e&-65537|128,t):null;case 26:case 27:case 5:return $r(t),null;case 31:if(t.memoizedState!==null){if(kt(t),t.alternate===null)throw Error(k(340));oo()}return e=t.flags,e&65536?(t.flags=e&-65537|128,t):null;case 13:if(kt(t),e=t.memoizedState,e!==null&&e.dehydrated!==null){if(t.alternate===null)throw Error(k(340));oo()}return e=t.flags,e&65536?(t.flags=e&-65537|128,t):null;case 19:return Mf(t),e=t.flags,e&65536?(t.flags=e&-65537|128,e=t.memoizedState,e!==null&&(e.rendering=null,e.tail=null),t.flags|=4,t):null;case 4:return il(),null;case 10:return Pn(t.type),null;case 22:case 23:return kt(t),Df(),e!==null&&Fe(to),e=t.flags,e&65536?(t.flags=e&-65537|128,t):null;case 24:return Pn(Le),null;case 25:return null;default:return null}}function PS(e,t){switch(_f(t),t.tag){case 3:Pn(Le),il();break;case 26:case 27:case 5:$r(t);break;case 4:il();break;case 31:t.memoizedState!==null&&kt(t);break;case 13:kt(t);break;case 19:Mf(t);break;case 10:Pn(t.type);break;case 22:case 23:kt(t),Df(),e!==null&&Fe(to);break;case 24:Pn(Le)}}function Ui(e,t){try{var n=t.updateQueue,a=n!==null?n.lastEffect:null;if(a!==null){var o=a.next;n=o;do{if((n.tag&e)===e){a=void 0;var l=n.create,i=n.inst;a=l(),i.destroy=a}n=n.next}while(n!==o)}}catch(r){oe(t,t.return,r)}}function Ya(e,t,n){try{var a=t.updateQueue,o=a!==null?a.lastEffect:null;if(o!==null){var l=o.next;a=l;do{if((a.tag&e)===e){var i=a.inst,r=i.destroy;if(r!==void 0){i.destroy=void 0,o=t;var s=n,c=r;try{c()}catch(d){oe(o,s,d)}}}a=a.next}while(a!==l)}}catch(d){oe(t,t.return,d)}}function US(e){var t=e.updateQueue;if(t!==null){var n=e.stateNode;try{Zh(t,n)}catch(a){oe(e,e.return,a)}}}function KS(e,t,n){n.props=uo(e.type,e.memoizedProps),n.state=e.memoizedState;try{n.componentWillUnmount()}catch(a){oe(e,t,a)}}function mn(e,t){try{var n=e.ref;if(n!==null){switch(e.tag){case 26:case 27:case 5:var a=e.stateNode;break;case 30:var o=e.stateNode,l=Kn(e.memoizedProps,o);(o.ref===null||o.ref.name!==l)&&(o.ref=Nv(l)),a=o.ref;break;case 7:if(e.stateNode===null){var i=new At(e);yt(e.child,!1,Jx,i,void 0,void 0),e.stateNode=i}a=e.stateNode;break;default:a=e.stateNode}typeof n=="function"?e.refCleanup=n(a):n.current=a}}catch(r){oe(e,t,r)}}function We(e,t){var n=e.ref,a=e.refCleanup;if(n!==null)if(typeof a=="function")try{a()}catch(o){oe(e,t,o)}finally{e.refCleanup=null,e=e.alternate,e!=null&&(e.refCleanup=null)}else if(typeof n=="function")try{n(null)}catch(o){oe(e,t,o)}else n.current=null}function ms(e,t){if((e.tag===5||e.tag===27||e.tag===6)&&e.alternate===null&&t!==null)for(var n=0;n<t.length;n++)Bv(e.stateNode,t[n])}function yg(e){for(var t=e.return;t!==null&&(Zf(t)&&Bv(e.stateNode,t.stateNode),!Qf(t));)t=t.return}function pi(e){for(var t=e.return;t!==null&&(Zf(t)&&$x(e.stateNode,t.stateNode),!Qf(t));)t=t.return}function Qf(e){return e.tag===5||e.tag===3||e.tag===27}function Zf(e){return e&&e.tag===7&&e.stateNode!==null}function zd(e){var t=e.type,n=e.memoizedProps,a=e.stateNode;try{e:switch(t){case"button":case"input":case"select":case"textarea":n.autoFocus&&a.focus();break e;case"img":n.src?a.src=n.src:n.srcSet&&(a.srcset=n.srcSet)}}catch(o){oe(e,e.return,o)}}function Wu(e,t,n){try{var a=e.stateNode;Mx(a,e.type,n,t),a[gt]=t}catch(o){oe(e,e.return,o)}}function GS(e){return e.tag===5||e.tag===3||e.tag===26||e.tag===27&&Ia(e.type)||e.tag===4}function qu(e){e:for(;;){for(;e.sibling===null;){if(e.return===null||GS(e.return))return null;e=e.return}for(e.sibling.return=e.return,e=e.sibling;e.tag!==5&&e.tag!==6&&e.tag!==18;){if(e.tag===27&&Ia(e.type)||e.flags&2||e.child===null||e.tag===4)continue e;e.child.return=e,e=e.child}if(!(e.flags&2))return e.stateNode}}function Pd(e,t,n,a){var o=e.tag;if(o===5||o===6)o=e.stateNode,t?(n.nodeType===9?n.body:n.nodeName==="HTML"?n.ownerDocument.body:n).insertBefore(o,t):(t=n.nodeType===9?n.body:n.nodeName==="HTML"?n.ownerDocument.body:n,t.appendChild(o),n=n._reactRootContainer,n!=null||t.onclick!==null||(t.onclick=hn)),ms(e,a),X=!0;else if(o!==4&&(o===27&&(ms(e,a),a=null,Ia(e.type)&&(n=e.stateNode,t=null)),e=e.child,e!==null))for(Pd(e,t,n,a),e=e.sibling;e!==null;)Pd(e,t,n,a),e=e.sibling}function ys(e,t,n,a){var o=e.tag;if(o===5||o===6)o=e.stateNode,t?n.insertBefore(o,t):n.appendChild(o),ms(e,a),X=!0;else if(o!==4&&(o===27&&(ms(e,a),a=null,Ia(e.type)&&(n=e.stateNode)),e=e.child,e!==null))for(ys(e,t,n,a),e=e.sibling;e!==null;)ys(e,t,n,a),e=e.sibling}function VS(e){var t=e.stateNode,n=e.memoizedProps;try{for(var a=e.type,o=t.attributes;o.length;)t.removeAttributeNode(o[0]);Qe(t,a,n),t[qe]=e,t[gt]=n}catch(l){oe(e,e.return,l)}}var gs=!1,Et=null;function gg(e){(e.tag===30||(e.subtreeFlags&33554432)!==0)&&(gs=!0)}var yn=null;function hg(){var e=yn;return yn=null,e}var ft=0;function El(e,t,n,a,o){return ft=0,WS(e.child,t,n,a,o)}function WS(e,t,n,a,o){for(var l=!1;e!==null;){if(e.tag===5){var i=e.stateNode;if(a!==null){var r=rf(i);a.push(r),r.view&&(l=!0)}else l||rf(i).view&&(l=!0);gs=!0,Av(i,ft===0?t:t+"_"+ft,n),ft++}else(e.tag!==22||e.memoizedState===null)&&(e.tag===30&&o||WS(e.child,t,n,a,o)&&(l=!0));e=e.sibling}return l}function En(e,t){for(;e!==null;)e.tag===5?Lv(e.stateNode,e.memoizedProps):(e.tag!==22||e.memoizedState===null)&&(e.tag===30&&t||En(e.child,t)),e=e.sibling}function Kr(e){if((e.subtreeFlags&18874368)!==0)for(e=e.child;e!==null;){if((e.tag!==22||e.memoizedState===null)&&(Kr(e),e.tag===30&&(e.flags&18874368)!==0&&e.stateNode.paired)){var t=e.memoizedProps;if(t.name==null||t.name==="auto")throw Error(k(544));var n=t.name;t=Fn(t.default,t.share),t!=="none"&&(El(e,n,t,null,!1)||En(e.child,!1))}e=e.sibling}}function Ud(e,t){if(e.tag===30){var n=e.stateNode,a=e.memoizedProps,o=Kn(a,n),l=Fn(a.default,n.paired?a.share:a.enter);l!=="none"?El(e,o,l,null,!1)?(Kr(e),n.paired||t||dl(e,a.onEnter)):En(e.child,!1):Kr(e)}else if((e.subtreeFlags&33554432)!==0)for(e=e.child;e!==null;)Ud(e,t),e=e.sibling;else Kr(e)}function Kd(e){if(Et!==null&&Et.size!==0){var t=Et;if((e.subtreeFlags&18874368)!==0)for(e=e.child;e!==null;){if(e.tag!==22||e.memoizedState===null){if(e.tag===30&&(e.flags&18874368)!==0){var n=e.memoizedProps,a=n.name;if(a!=null&&a!=="auto"){var o=t.get(a);if(o!==void 0){var l=Fn(n.default,n.share);if(l!=="none"&&(El(e,a,l,null,!1)?(l=e.stateNode,o.paired=l,l.paired=o,dl(e,n.onShare)):En(e.child,!1)),t.delete(a),t.size===0)break}}}Kd(e)}e=e.sibling}}}function Gd(e){if(e.tag===30){var t=e.memoizedProps,n=Kn(t,e.stateNode),a=Et!==null?Et.get(n):void 0,o=Fn(t.default,a!==void 0?t.share:t.exit);o!=="none"&&(El(e,n,o,null,!1)?a!==void 0?(o=e.stateNode,a.paired=o,o.paired=a,Et.delete(n),dl(e,t.onShare)):dl(e,t.onExit):En(e.child,!1)),Et!==null&&Kd(e)}else if((e.subtreeFlags&33554432)!==0)for(e=e.child;e!==null;)Gd(e),e=e.sibling;else Et!==null&&Kd(e)}function qS(e){for(e=e.child;e!==null;){if(e.tag===30){var t=e.memoizedProps,n=Kn(t,e.stateNode);t=Fn(t.default,t.update),e.flags&=-5,t!=="none"&&El(e,n,t,e.memoizedState=[],!1)}else(e.subtreeFlags&33554432)!==0&&qS(e);e=e.sibling}}function Vd(e){if((e.subtreeFlags&18874368)!==0)for(e=e.child;e!==null;){if(e.tag!==22||e.memoizedState===null){if(e.tag===30&&(e.flags&18874368)!==0){var t=e.stateNode;t.paired!==null&&(t.paired=null,En(e.child,!1))}Vd(e)}e=e.sibling}}function Gr(e){if(e.tag===30)e.stateNode.paired=null,En(e.child,!1),Vd(e);else if((e.subtreeFlags&33554432)!==0)for(e=e.child;e!==null;)Gr(e),e=e.sibling;else Vd(e)}function jS(e){for(e=e.child;e!==null;)e.tag===30?En(e.child,!1):(e.subtreeFlags&33554432)!==0&&jS(e),e=e.sibling}function Jf(e,t,n,a,o,l,i){for(var r=!1;t!==null;){if(t.tag===5){var s=t.stateNode;if(l!==null&&ft<l.length){var c=l[ft],d=rf(s);(c.view||d.view)&&(r=!0);var m;if(m=(e.flags&4)===0)if(d.clip)m=!0;else{m=c.rect;var f=d.rect;m=m.y!==f.y||m.x!==f.x||m.height!==f.height||m.width!==f.width}m&&(e.flags|=4),d.abs?d=!c.abs:(c=c.rect,d=d.rect,d=c.height!==d.height||c.width!==d.width),d&&(e.flags|=32)}else e.flags|=32;(e.flags&4)!==0&&Av(s,ft===0?n:n+"_"+ft,o),r&&(e.flags&4)!==0||(yn===null&&(yn=[]),yn.push(s,ft===0?a:a+"_"+ft,t.memoizedProps)),ft++}else(t.tag!==22||t.memoizedState===null)&&(t.tag===30&&i?e.flags|=t.flags&32:Jf(e,t.child,n,a,o,l,i)&&(r=!0));t=t.sibling}return r}function FS(e,t){for(e=e.child;e!==null;){if(e.tag===30){var n=e.memoizedProps,a=e.stateNode,o=Kn(n,a),l=Fn(n.default,n.update);if(t){a=a.clones;var i=a===null?null:a.map(Px)}else i=e.memoizedState,e.memoizedState=null;a=e;var r=e.child;ft=0,o=Jf(a,r,o,o,l,i,!1),(e.flags&4)!==0&&o&&(t||dl(e,n.onUpdate))}else(e.subtreeFlags&33554432)!==0&&FS(e,t);e=e.sibling}}var ze=!1,te=!1,dn=!1,ju=!1,Sg=typeof WeakSet=="function"?WeakSet:Set,Pe=null,fn=!1,ai=!1,hs=!1,Wd=!1;function dx(e,t,n){if(e=e.containerInfo,af=hl,e=Dh(e),Rf(e)){if("selectionStart"in e)var a={start:e.selectionStart,end:e.selectionEnd};else e:{a=(a=e.ownerDocument)&&a.defaultView||window;var o=a.getSelection&&a.getSelection();if(o&&o.rangeCount!==0){a=o.anchorNode;var l=o.anchorOffset,i=o.focusNode;o=o.focusOffset;try{a.nodeType,i.nodeType}catch{a=null;break e}var r=0,s=-1,c=-1,d=0,m=0,f=e,p=null;t:for(;;){for(var S;f!==a||l!==0&&f.nodeType!==3||(s=r+l),f!==i||o!==0&&f.nodeType!==3||(c=r+o),f.nodeType===3&&(r+=f.nodeValue.length),(S=f.firstChild)!==null;)p=f,f=S;for(;;){if(f===e)break t;if(p===a&&++d===l&&(s=r),p===i&&++m===o&&(c=r),(S=f.nextSibling)!==null)break;f=p,p=f.parentNode}f=S}a=s===-1||c===-1?null:{start:s,end:c}}else a=null}a=a||{start:0,end:0}}else a=null;for(of={focusedElem:e,selectionRange:a},hl=!1,n=(n&335544064)===n,Pe=t,t=n?9270:1024;Pe!==null;){if(e=Pe,n&&(a=e.deletions,a!==null))for(l=0;l<a.length;l++)n&&Gd(a[l]);if(e.alternate===null&&(e.flags&2)!==0)n&&gg(e),Cr(n);else{if(e.tag===22){if(a=e.alternate,e.memoizedState!==null){a!==null&&a.memoizedState===null&&n&&Gd(a),Cr(n);continue}else if(a!==null&&a.memoizedState!==null){n&&gg(e),Cr(n);continue}}a=e.child,(e.subtreeFlags&t)!==0&&a!==null?(a.return=e,Pe=a):(n&&qS(e),Cr(n))}}Et=null}function Cr(e){for(;Pe!==null;){var t=Pe,n=e,a=t.alternate,o=t.flags;switch(t.tag){case 0:case 11:case 15:break;case 1:if((o&1024)!==0&&a!==null){n=void 0,o=a.memoizedProps,a=a.memoizedState;var l=t.stateNode;try{var i=uo(t.type,o);n=l.getSnapshotBeforeUpdate(i,a),l.__reactInternalSnapshotBeforeUpdate=n}catch(r){oe(t,t.return,r)}}break;case 3:if((o&1024)!==0){if(a=t.stateNode.containerInfo,n=a.nodeType,n===9)sf(a);else if(n===1)switch(a.nodeName){case"HEAD":case"HTML":case"BODY":sf(a);break;default:a.textContent=""}}break;case 5:case 26:case 27:case 6:case 4:case 17:break;case 30:n&&a!==null&&(n=Kn(a.memoizedProps,a.stateNode),o=t.memoizedProps,o=Fn(o.default,o.update),o!=="none"&&El(a,n,o,a.memoizedState=[],!0));break;default:if((o&1024)!==0)throw Error(k(163))}if(a=t.sibling,a!==null){a.return=t.return,Pe=a;break}Pe=t.return}}function XS(e,t,n){var a=n.flags;switch(n.tag){case 0:case 11:case 15:pn(e,n),a&4&&Ui(5,n);break;case 1:if(pn(e,n),a&4)if(e=n.stateNode,t===null)try{e.componentDidMount()}catch(i){oe(n,n.return,i)}else{var o=uo(n.type,t.memoizedProps);t=t.memoizedState;try{e.componentDidUpdate(o,t,e.__reactInternalSnapshotBeforeUpdate)}catch(i){oe(n,n.return,i)}}a&64&&US(n),a&512&&mn(n,n.return);break;case 3:if(pn(e,n),a&64&&(e=n.updateQueue,e!==null)){if(t=null,n.child!==null)switch(n.child.tag){case 27:case 5:t=n.child.stateNode;break;case 1:t=n.child.stateNode}try{Zh(e,t)}catch(i){oe(n,n.return,i)}}break;case 27:t===null&&a&4&&VS(n);case 26:case 5:pn(e,n),t===null&&a&4&&zd(n),a&512&&mn(n,n.return);break;case 12:pn(e,n);break;case 31:pn(e,n),a&4&&$S(e,n);break;case 13:pn(e,n),a&4&&ev(e,n),a&64&&(e=n.memoizedState,e!==null&&(e=e.dehydrated,e!==null&&(n=Tx.bind(null,n),n_(e,n))));break;case 22:if(a=n.memoizedState!==null||ze,!a){var l=t!==null&&t.memoizedState!==null||te;t=ze,o=te,ze=a,(te=l)&&!o?(a=2,(n.subtreeFlags&8772)!==0&&(a|=1),Ft(e,n,a)):pn(e,n),ze=t,te=o}break;case 30:pn(e,n),a&512&&mn(n,n.return);break;case 7:a&512&&mn(n,n.return);default:pn(e,n)}}function qd(e,t){for(e=e.child;e!==null;)QS(e,t),e=e.sibling}function QS(e,t){switch(e.tag){case 5:case 26:try{var n=e.stateNode;if(t){var a=n.style;typeof a.setProperty=="function"?a.setProperty("display","none","important"):a.display="none"}else{var o=e.stateNode,l=e.memoizedProps.style,i=l!=null&&l.hasOwnProperty("display")?l.display:null;o.style.display=i==null||typeof i=="boolean"?"":(""+i).trim()}}catch(s){oe(e,e.return,s)}jd(e,t);break;case 6:try{e.stateNode.nodeValue=t?"":e.memoizedProps,X=!0}catch(s){oe(e,e.return,s)}break;case 18:try{var r=e.stateNode;t?Mg(r,!0):Mg(e.stateNode,!1)}catch(s){oe(e,e.return,s)}break;case 22:case 23:e.memoizedState===null&&qd(e,t);break;default:qd(e,t)}}function jd(e,t){if(e.subtreeFlags&67108864)for(e=e.child;e!==null;){e:{var n=e,a=t;switch(n.tag){case 4:QS(n,a);break e;case 22:n.memoizedState===null&&jd(n,a);break e;default:jd(n,a)}}e=e.sibling}}function ZS(e){var t=e.alternate;t!==null&&(e.alternate=null,ZS(t)),e.child=null,e.deletions=null,e.sibling=null,e.tag===5&&(t=e.stateNode,t!==null&&xs(t)),e.stateNode=null,e.return=null,e.dependencies=null,e.memoizedProps=null,e.memoizedState=null,e.pendingProps=null,e.stateNode=null,e.updateQueue=null}var Ee=null,ut=!1;function jt(e,t,n){for(n=n.child;n!==null;)JS(e,t,n),n=n.sibling}function JS(e,t,n){if(Ct&&typeof Ct.onCommitFiberUnmount=="function")try{Ct.onCommitFiberUnmount(Mi,n)}catch{}switch(n.tag){case 26:te||We(n,t),jt(e,t,n),n.memoizedState?n.memoizedState.count--:n.stateNode&&!te&&(n=n.stateNode,n.parentNode.removeChild(n));break;case 27:te||We(n,t),pi(n);var a=Ee,o=ut;Ia(n.type)&&(Ee=n.stateNode,ut=!1),jt(e,t,n),zv(n.stateNode,n.type,n.memoizedProps),Ee=a,ut=o;break;case 5:te||We(n,t),pi(n);case 6:if(n.tag===6&&pi(n),a=Ee,o=ut,Ee=null,jt(e,t,n),Ee=a,ut=o,Ee!==null)if(ut)try{(Ee.nodeType===9?Ee.body:Ee.nodeName==="HTML"?Ee.ownerDocument.body:Ee).removeChild(n.stateNode),X=!0}catch(l){oe(n,t,l)}else try{Ee.removeChild(n.stateNode),X=!0}catch(l){oe(n,t,l)}break;case 18:Ee!==null&&(ut?(e=Ee,Dg(e.nodeType===9?e.body:e.nodeName==="HTML"?e.ownerDocument.body:e,n.stateNode),Sl(e)):Dg(Ee,n.stateNode));break;case 4:a=Ee,o=ut,Ee=n.stateNode.containerInfo,ut=!0,jt(e,t,n),Ee=a,ut=o;break;case 0:case 11:case 14:case 15:Ya(2,n,t),te||Ya(4,n,t),jt(e,t,n);break;case 1:te||(We(n,t),a=n.stateNode,typeof a.componentWillUnmount=="function"&&KS(n,t,a)),jt(e,t,n);break;case 21:jt(e,t,n);break;case 22:te=(a=te)||n.memoizedState!==null,jt(e,t,n),te=a;break;case 30:We(n,t),jt(e,t,n);break;case 7:te||We(n,t),jt(e,t,n);break;default:jt(e,t,n)}}function $S(e,t){if(t.memoizedState===null&&(e=t.alternate,e!==null&&(e=e.memoizedState,e!==null))){e=e.dehydrated;try{Sl(e)}catch(n){oe(t,t.return,n)}}}function ev(e,t){if(t.memoizedState===null&&(e=t.alternate,e!==null&&(e=e.memoizedState,e!==null&&(e=e.dehydrated,e!==null))))try{Sl(e)}catch(n){oe(t,t.return,n)}}function fx(e){switch(e.tag){case 31:case 13:case 19:var t=e.stateNode;return t===null&&(t=e.stateNode=new Sg),t;case 22:return e=e.stateNode,t=e._retryCache,t===null&&(t=e._retryCache=new Sg),t;default:throw Error(k(435,e.tag))}}function wr(e,t){var n=fx(e);t.forEach(function(a){if(!n.has(a)){n.add(a);var o=Rx.bind(null,e,a);a.then(o,o)}})}function lt(e,t,n){var a=t.deletions;if(a!==null)for(var o=0;o<a.length;o++){var l=a[o],i=e,r=t,s=r;e:for(;s!==null;){switch(s.tag){case 27:if(Ia(s.type)){Ee=s.stateNode,ut=!1;break e}break;case 5:Ee=s.stateNode,ut=!1;break e;case 3:case 4:Ee=s.stateNode.containerInfo,ut=!0;break e}s=s.return}if(Ee===null)throw Error(k(160));JS(i,r,l),Ee=null,ut=!1,i=l.alternate,i!==null&&(i.return=null),l.return=null}if(t.subtreeFlags&13886)for(t=t.child;t!==null;)tv(t,e,n),t=t.sibling}var Xt=null;function tv(e,t,n){var a=e.alternate,o=e.flags;switch(e.tag){case 0:case 11:case 14:case 15:if(o&4&&(a=e.updateQueue,a=a!==null?a.events:null,a!==null))for(var l=0;l<a.length;l++){var i=a[l];i.ref.impl=i.nextImpl}lt(t,e,n),it(e),o&4&&(Ya(3,e,e.return),Ui(3,e),Ya(5,e,e.return));break;case 1:lt(t,e,n),it(e),o&512&&(te||a===null||We(a,a.return)),o&64&&ze&&(e=e.updateQueue,e!==null&&(t=e.callbacks,t!==null&&(n=e.shared.hiddenCallbacks,e.shared.hiddenCallbacks=n===null?t:n.concat(t))));break;case 26:if(l=Xt,lt(t,e,n),it(e),o&512&&(te||a===null||We(a,a.return)),o&4)if(o=a!==null?a.memoizedState:null,n=e.memoizedState,a===null)if(n===null)if(e.stateNode===null)if(ze)e.stateNode=_v(e.type,e.memoizedProps,t.containerInfo,e);else{e:{t=e.type,n=e.memoizedProps,o=l.ownerDocument||l;t:switch(t){case"title":a=o.getElementsByTagName("title")[0],(!a||a[Hi]||a[qe]||a.namespaceURI==="http://www.w3.org/2000/svg"||a.hasAttribute("itemprop"))&&(a=o.createElement(t),o.head.insertBefore(a,o.querySelector("head > title"))),Qe(a,t,n),a[qe]=e,Ue(a),t=a;break e;case"link":if(l=Kg("link","href",o).get(t+(n.href||""))){for(i=0;i<l.length;i++)if(a=l[i],a.getAttribute("href")===(n.href==null||n.href===""?null:n.href)&&a.getAttribute("rel")===(n.rel==null?null:n.rel)&&a.getAttribute("title")===(n.title==null?null:n.title)&&a.getAttribute("crossorigin")===(n.crossOrigin==null?null:n.crossOrigin)){l.splice(i,1);break t}}a=o.createElement(t),Qe(a,t,n),o.head.appendChild(a);break;case"meta":if(l=Kg("meta","content",o).get(t+(n.content||""))){for(i=0;i<l.length;i++)if(a=l[i],a.getAttribute("content")===(n.content==null?null:""+n.content)&&a.getAttribute("name")===(n.name==null?null:n.name)&&a.getAttribute("property")===(n.property==null?null:n.property)&&a.getAttribute("http-equiv")===(n.httpEquiv==null?null:n.httpEquiv)&&a.getAttribute("charset")===(n.charSet==null?null:n.charSet)){l.splice(i,1);break t}}a=o.createElement(t),Qe(a,t,n),o.head.appendChild(a);break;default:throw Error(k(468,t))}a[qe]=e,Ue(a),t=a}e.stateNode=t}else ze||df(l,e.type,e.stateNode);else e.stateNode=Ug(l,n,e.memoizedProps);else o!==n?(o===null?(t=a.stateNode,t===null||te||t.parentNode.removeChild(t)):o.count--,n===null?ze||df(l,e.type,e.stateNode):Ug(l,n,e.memoizedProps)):n===null&&e.stateNode!==null&&Wu(e,e.memoizedProps,a.memoizedProps);break;case 27:lt(t,e,n),it(e),o&512&&(te||a===null||We(a,a.return)),a!==null&&o&4&&Wu(e,e.memoizedProps,a.memoizedProps);break;case 5:if(l=dn,dn=!1,lt(t,e,n),dn=l,it(e),o&512&&(te||a===null||We(a,a.return)),e.flags&32){t=e.stateNode;try{sl(t,""),X=!0}catch(d){oe(e,e.return,d)}}o&4&&e.stateNode!=null&&(t=e.memoizedProps,Wu(e,t,a!==null?a.memoizedProps:t)),o&1024&&(ju=!0);break;case 6:if(lt(t,e,n),it(e),o&4){if(e.stateNode===null)throw Error(k(162));t=e.memoizedProps,n=e.stateNode;try{n.nodeValue=t,X=!0}catch(d){oe(e,e.return,d)}}break;case 3:if(X=!1,jr=null,l=Xt,Xt=Ai(t.containerInfo),lt(t,e,n),Xt=l,it(e),o&4&&a!==null&&a.memoizedState.isDehydrated)try{Sl(t.containerInfo)}catch(d){oe(e,e.return,d)}ju&&(ju=!1,nv(e)),X=!1;break;case 4:o=dn,dn=ze,a=Ry(),l=Xt,Xt=Ai(e.stateNode.containerInfo),lt(t,e,n),it(e),Xt=l,X&&ai&&(hs=!0),X=a,dn=o;break;case 12:lt(t,e,n),it(e);break;case 31:lt(t,e,n),it(e),o&4&&(t=e.updateQueue,t!==null&&(e.updateQueue=null,wr(e,t)));break;case 13:lt(t,e,n),it(e),e.child.flags&8192&&e.memoizedState!==null!=(a!==null&&a.memoizedState!==null)&&(Ps=Rt()),o&4&&(t=e.updateQueue,t!==null&&(e.updateQueue=null,wr(e,t)));break;case 22:l=e.memoizedState!==null,i=a!==null&&a.memoizedState!==null;var r=ze,s=te,c=dn;ze=r||l,dn=c||l,te=s||i,lt(t,e,n),te=s,dn=c,ze=r,it(e),o&8192&&(t=e.stateNode,t._visibility=l?t._visibility&-2:t._visibility|1,!l||a===null||i||ze||te||(t=i||te,n=ze,a=te,ze=l||ze,te=t,fa(e,2),ze=n,te=a),!l&&dn||qd(e,l)),o&4&&(t=e.updateQueue,t!==null&&(n=t.retryQueue,n!==null&&(t.retryQueue=null,wr(e,n))));break;case 19:lt(t,e,n),it(e),o&4&&(t=e.updateQueue,t!==null&&(e.updateQueue=null,wr(e,t)));break;case 30:o&512&&(te||a===null||We(a,a.return)),o=Ry(),l=ai,i=(n&335544064)===n,r=e.memoizedProps,ai=i&&Fn(r.default,r.update)!=="none",lt(t,e,n),it(e),i&&a!==null&&X&&(e.flags|=4),ai=l,X=o;break;case 21:break;case 7:o&512&&(te||a===null||We(a,a.return)),a&&a.stateNode!==null&&(a.stateNode._fragmentFiber=e);default:lt(t,e,n),it(e)}}function it(e){var t=e.flags;if(t&2){try{for(var n,a=e.return;a!==null;){if(GS(a)){n=a;break}a=a.return}a=null;for(var o=e.return;o!==null;){if(Zf(o)){var l=o.stateNode;a===null?a=[l]:a.push(l)}if(Qf(o))break;o=o.return}var i=a;if(n==null)throw Error(k(160));switch(n.tag){case 27:var r=n.stateNode,s=qu(e);ys(e,s,r,i);break;case 5:var c=n.stateNode;n.flags&32&&(sl(c,""),n.flags&=-33);var d=qu(e);ys(e,d,c,i);break;case 3:case 4:var m=n.stateNode.containerInfo,f=qu(e);Pd(e,f,m,i);break;default:throw Error(k(161))}}catch(p){oe(e,e.return,p)}e.flags&=-3}t&4096&&(e.flags&=-4097)}function nv(e){if(e.subtreeFlags&1024)for(e=e.child;e!==null;){var t=e;nv(t),t.tag===5&&t.flags&1024&&(t=t.stateNode,hl=!0,t.reset(),hl=!1),e=e.sibling}}function Mo(e,t){if(t.subtreeFlags&9270)for(t=t.child;t!==null;)av(t,e),t=t.sibling;else FS(t,!1)}function av(e,t){var n=e.alternate;if(n===null)Ud(e,!1);else switch(e.tag){case 3:if(Wd=fn=!1,hg(),Mo(t,e),!fn&&!hs){if(e=yn,e!==null)for(var a=0;a<e.length;a+=3){n=e[a];var o=e[a+1];Lv(n,e[a+2]),n=n.ownerDocument.documentElement,n!==null&&n.animate({opacity:[0,0],pointerEvents:["none","none"]},{duration:0,fill:"forwards",pseudoElement:"::view-transition-group("+o+")"})}e=t.containerInfo,e=e.nodeType===9?e.documentElement:e.ownerDocument.documentElement,e!==null&&e.style.viewTransitionName===""&&(e.style.viewTransitionName="none",e.animate({opacity:[0,0],pointerEvents:["none","none"]},{duration:0,fill:"forwards",pseudoElement:"::view-transition-group(root)"}),e.animate({width:[0,0],height:[0,0]},{duration:0,fill:"forwards",pseudoElement:"::view-transition"})),Wd=!0}yn=null;break;case 5:Mo(t,e);break;case 4:a=fn,fn=!1,Mo(t,e),fn&&(hs=!0),fn=a;break;case 22:e.memoizedState===null&&(n.memoizedState!==null?Ud(e,!1):Mo(t,e));break;case 30:a=fn,o=hg(),fn=!1,Mo(t,e),fn&&(e.flags|=4);var l=e.memoizedProps,i=e.stateNode;t=Kn(l,i),i=Kn(n.memoizedProps,i);var r=Fn(l.default,l.update);r==="none"?t=!1:(l=n.memoizedState,n.memoizedState=null,n=e.child,ft=0,t=Jf(e,n,t,i,r,l,!0),ft!==(l===null?0:l.length)&&(e.flags|=32)),(e.flags&4)!==0&&t?(dl(e,e.memoizedProps.onUpdate),yn=o):o!==null&&(o.push.apply(o,yn),yn=o),fn=(e.flags&32)!==0?!0:a;break;default:Mo(t,e)}}function pn(e,t){if(t.subtreeFlags&8772)for(t=t.child;t!==null;)XS(e,t.alternate,t),t=t.sibling}function fa(e,t){for(e=e.child;e!==null;){var n=e,a=t;switch(n.tag){case 0:case 11:case 14:case 15:Ya(4,n,n.return),fa(n,a);break;case 1:We(n,n.return);var o=n.stateNode;typeof o.componentWillUnmount=="function"&&KS(n,n.return,o),fa(n,a);break;case 27:(a&2)!==0&&zv(n.stateNode,n.type,n.memoizedProps);case 5:We(n,n.return),n.tag!==5&&n.tag!==27||pi(n),fa(n,a);break;case 6:pi(n);break;case 26:We(n,n.return),o=n.stateNode,n.memoizedState!==null||o===null||te||o.parentNode.removeChild(o),fa(n,a);break;case 22:n.memoizedState===null&&fa(n,a);break;case 30:We(n,n.return),fa(n,a);break;case 7:We(n,n.return);default:fa(n,a)}e=e.sibling}}function Ft(e,t,n){for(n=(t.subtreeFlags&8772)!==0?n:n&-2,t=t.child;t!==null;){var a=t.alternate,o=e,l=t,i=l.flags,r=(n&1)!==0;switch(l.tag){case 0:case 11:case 15:Ft(o,l,n),Ui(4,l);break;case 1:if(Ft(o,l,n),a=l,o=a.stateNode,typeof o.componentDidMount=="function")try{o.componentDidMount()}catch(d){oe(a,a.return,d)}if(a=l,o=a.updateQueue,o!==null){var s=a.stateNode;try{var c=o.shared.hiddenCallbacks;if(c!==null)for(o.shared.hiddenCallbacks=null,o=0;o<c.length;o++)Qh(c[o],s)}catch(d){oe(a,a.return,d)}}r&&i&64&&US(l),mn(l,l.return);break;case 27:(n&2)!==0&&VS(l);case 5:l.tag!==5&&l.tag!==27||yg(l),Ft(o,l,n),r&&a===null&&i&4&&zd(l),mn(l,l.return);break;case 6:yg(l);break;case 26:s=l.stateNode,l.memoizedState!==null||s===null||ze||df(Ai(s.ownerDocument),l.type,s),Ft(o,l,n),r&&a===null&&i&4&&zd(l),mn(l,l.return);break;case 12:Ft(o,l,n);break;case 31:Ft(o,l,n),r&&i&4&&$S(o,l);break;case 13:Ft(o,l,n),r&&i&4&&ev(o,l);break;case 22:l.memoizedState===null&&Ft(o,l,n),mn(l,l.return);break;case 30:Ft(o,l,n),mn(l,l.return);break;case 7:mn(l,l.return);default:Ft(o,l,n)}t=t.sibling}}function $f(e,t){var n=null;e!==null&&e.memoizedState!==null&&e.memoizedState.cachePool!==null&&(n=e.memoizedState.cachePool.pool),e=null,t.memoizedState!==null&&t.memoizedState.cachePool!==null&&(e=t.memoizedState.cachePool.pool),e!==n&&(e!=null&&e.refCount++,n!=null&&zi(n))}function ep(e,t){e=null,t.alternate!==null&&(e=t.alternate.memoizedState.cache),t=t.memoizedState.cache,t!==e&&(t.refCount++,e!=null&&zi(e))}function Yt(e,t,n,a){var o=(n&335544064)===n;if(t.subtreeFlags&(o?10262:10256))for(t=t.child;t!==null;)ov(e,t,n,a),t=t.sibling;else o&&jS(t)}function ov(e,t,n,a){var o=(n&335544064)===n;o&&t.alternate===null&&t.return!==null&&t.return.alternate!==null&&Gr(t);var l=t.flags;switch(t.tag){case 0:case 11:case 15:Yt(e,t,n,a),l&2048&&Ui(9,t);break;case 1:Yt(e,t,n,a);break;case 3:Yt(e,t,n,a),o&&Wd&&(e=e.containerInfo,e=e.nodeType===9?e.body:e.nodeName==="HTML"?e.ownerDocument.body:e,e.style.viewTransitionName==="root"&&(e.style.viewTransitionName=""),e=e.ownerDocument.documentElement,e!==null&&e.style.viewTransitionName==="none"&&(e.style.viewTransitionName="")),l&2048&&(l=null,t.alternate!==null&&(l=t.alternate.memoizedState.cache),t=t.memoizedState.cache,t!==l&&(t.refCount++,l!=null&&zi(l)));break;case 12:if(l&2048){Yt(e,t,n,a),l=t.stateNode;try{var i=t.memoizedProps,r=i.id,s=i.onPostCommit;typeof s=="function"&&s(r,t.alternate===null?"mount":"update",l.passiveEffectDuration,-0)}catch(c){oe(t,t.return,c)}}else Yt(e,t,n,a);break;case 31:Yt(e,t,n,a);break;case 13:Yt(e,t,n,a);break;case 23:break;case 22:i=t.stateNode,r=t.alternate,t.memoizedState!==null?(o&&r!==null&&r.memoizedState===null&&Gr(r),i._visibility&2?Yt(e,t,n,a):mi(e,t)):(o&&r!==null&&r.memoizedState!==null&&Gr(t),i._visibility&2?Yt(e,t,n,a):(i._visibility|=2,Bo(e,t,n,a,(t.subtreeFlags&10256)!==0||!1))),l&2048&&$f(r,t);break;case 24:Yt(e,t,n,a),l&2048&&ep(t.alternate,t);break;case 30:o&&(l=t.alternate,l!==null&&(En(l.child,!0),En(t.child,!0))),Yt(e,t,n,a);break;default:Yt(e,t,n,a)}}function Bo(e,t,n,a,o){for(o=o&&((t.subtreeFlags&10256)!==0||!1),t=t.child;t!==null;){var l=e,i=t,r=n,s=a,c=i.flags;switch(i.tag){case 0:case 11:case 15:Bo(l,i,r,s,o),Ui(8,i);break;case 23:break;case 22:var d=i.stateNode;i.memoizedState!==null?d._visibility&2?Bo(l,i,r,s,o):mi(l,i):(d._visibility|=2,Bo(l,i,r,s,o)),o&&c&2048&&$f(i.alternate,i);break;case 24:Bo(l,i,r,s,o),o&&c&2048&&ep(i.alternate,i);break;default:Bo(l,i,r,s,o)}t=t.sibling}}function mi(e,t){if(t.subtreeFlags&10256)for(t=t.child;t!==null;){var n=e,a=t,o=a.flags;switch(a.tag){case 22:mi(n,a),o&2048&&$f(a.alternate,a);break;case 24:mi(n,a),o&2048&&ep(a.alternate,a);break;default:mi(n,a)}t=t.sibling}}var Qa=8192;function ja(e,t,n){if(e.subtreeFlags&Qa)for(e=e.child;e!==null;)lv(e,t,n),e=e.sibling}function lv(e,t,n){switch(e.tag){case 26:ja(e,t,n),e.flags&Qa&&(e.memoizedState!==null?g_(n,Xt,e.memoizedState,e.memoizedProps):(e=e.stateNode,(t&335544128)===t&&Vg(n,e)));break;case 5:ja(e,t,n),e.flags&Qa&&(e=e.stateNode,(t&335544128)===t&&Vg(n,e));break;case 3:case 4:var a=Xt;Xt=Ai(e.stateNode.containerInfo),ja(e,t,n),Xt=a;break;case 22:e.memoizedState===null&&(a=e.alternate,a!==null&&a.memoizedState!==null?(a=Qa,Qa=16777216,ja(e,t,n),Qa=a):ja(e,t,n));break;case 30:if((e.flags&Qa)!==0&&(a=e.memoizedProps.name,a!=null&&a!=="auto")){var o=e.stateNode;o.paired=null,Et===null&&(Et=new Map),Et.set(a,o)}ja(e,t,n);break;default:ja(e,t,n)}}function iv(e){var t=e.alternate;if(t!==null&&(e=t.child,e!==null)){t.child=null;do t=e.sibling,e.sibling=null,e=t;while(e!==null)}}function Ql(e){var t=e.deletions;if((e.flags&16)!==0){if(t!==null)for(var n=0;n<t.length;n++){var a=t[n];Pe=a,sv(a,e)}iv(e)}if(e.subtreeFlags&10256)for(e=e.child;e!==null;)rv(e),e=e.sibling}function rv(e){switch(e.tag){case 0:case 11:case 15:Ql(e),e.flags&2048&&Ya(9,e,e.return);break;case 3:Ql(e);break;case 12:Ql(e);break;case 22:var t=e.stateNode;e.memoizedState!==null&&t._visibility&2&&(e.return===null||e.return.tag!==13)?(t._visibility&=-3,Vr(e)):Ql(e);break;default:Ql(e)}}function Vr(e){var t=e.deletions;if((e.flags&16)!==0){if(t!==null)for(var n=0;n<t.length;n++){var a=t[n];Pe=a,sv(a,e)}iv(e)}for(e=e.child;e!==null;){switch(t=e,t.tag){case 0:case 11:case 15:Ya(8,t,t.return),Vr(t);break;case 22:n=t.stateNode,n._visibility&2&&(n._visibility&=-3,Vr(t));break;default:Vr(t)}e=e.sibling}}function sv(e,t){for(;Pe!==null;){var n=Pe;switch(n.tag){case 0:case 11:case 15:Ya(8,n,t);break;case 23:case 22:if(n.memoizedState!==null&&n.memoizedState.cachePool!==null){var a=n.memoizedState.cachePool.pool;a!=null&&a.refCount++}break;case 24:zi(n.memoizedState.cache)}if(a=n.child,a!==null)a.return=n,Pe=a;else e:for(n=e;Pe!==null;){a=Pe;var o=a.sibling,l=a.return;if(ZS(a),a===n){Pe=null;break e}if(o!==null){o.return=l,Pe=o;break e}Pe=l}}}var px={getCacheForType:function(e){var t=je(Le),n=t.data.get(e);return n===void 0&&(n=e(),t.data.set(e,n)),n},cacheSignal:function(){return je(Le).controller.signal}},mx=typeof WeakMap=="function"?WeakMap:Map,Z=0,ce=null,q=null,j=0,ne=0,vt=null,va=!1,Tl=!1,tp=!1,qn=0,xe=0,Ba=0,ao=0,Ss=0,Tt=0,ul=0,yi=null,dt=null,Fd=!1,Ps=0,cv=0,vs=1/0,bs=null,_a=null,Ce=0,Zt=null,fo=null,kn=0,Xd=0,Qd=null,uv=null,al=null,ol=null,ll=null,gi=0,Wr=null;function xt(){return(Z&2)!==0&&j!==0?j&-j:Y.T!==null?ap():mh()}function dv(){if(Tt===0)if((j&536870912)===0||V){var e=pr;pr<<=1,(pr&3932160)===0&&(pr=262144),Tt=e}else Tt=536870912;return e=Ze.current,e!==null&&(e.flags|=32),Tt}function dl(e,t){if(t!=null){var n=e.stateNode,a=n.ref;a===null&&(a=n.ref=Nv(Kn(e.memoizedProps,n))),ol===null&&(ol=[]),ol.push(t.bind(null,a))}}function mt(e,t,n){(e===ce&&(ne===2||ne===9)||e.cancelPendingCommit!==null)&&(fl(e,0),ba(e,j,Tt,!1)),Bi(e,n),((Z&2)===0||e!==ce)&&(e===ce&&((Z&2)===0&&(ao|=n),xe===4&&ba(e,j,Tt,!1)),Rn(e))}function fv(e,t,n){if((Z&6)!==0)throw Error(k(327));var a=!n&&(t&127)===0&&(t&e.expiredLanes)===0||Yi(e,t),o=a?hx(e,t):Fu(e,t,!0),l=a;do{if(o===0){Tl&&!a&&ba(e,t,0,!1);break}else{if(n=e.current.alternate,l&&!yx(n)){o=Fu(e,t,!1),l=!1;continue}if(o===2){if(l=t,e.errorRecoveryDisabledLanes&l)var i=0;else i=e.pendingLanes&-536870913,i=i!==0?i:i&536870912?536870912:0;if(i!==0){t=i;e:{var r=e;o=yi;var s=r.current.memoizedState.isDehydrated;if(s&&(fl(r,i).flags|=256),i=Fu(r,i,!1),i!==2&&i!==6){if(tp&&!s){r.errorRecoveryDisabledLanes|=l,ao|=l,o=4;break e}l=dt,dt=o,l!==null&&(dt===null?dt=l:dt.push.apply(dt,l))}o=i}if(l=!1,o!==2)continue}}if(o===1){fl(e,0),ba(e,t,0,!0);break}e:{switch(a=e,l=o,l){case 0:case 1:throw Error(k(345));case 4:if((t&4194048)!==t&&(t&62914560)!==t)break;case 6:ba(a,t,Tt,!va);break e;case 2:dt=null;break;case 3:case 5:break;default:throw Error(k(329))}if((t&62914560)===t&&(o=Ps+300-Rt(),10<o)){if(ba(a,t,Tt,!va),ws(a,0,!0)!==0)break e;kn=t,a.timeoutHandle=lp(vg.bind(null,a,n,dt,bs,Fd,t,Tt,ao,ul,va,l,"Throttled",-0,0),o);break e}vg(a,n,dt,bs,Fd,t,Tt,ao,ul,va,l,null,-0,0)}}break}while(!0);Rn(e)}function vg(e,t,n,a,o,l,i,r,s,c,d,m,f,p){e.timeoutHandle=-1;var S=t.subtreeFlags,E=(l&335544064)===l;if(m=null,(E||S&8192||(S&16785408)===16785408)&&(m={stylesheets:null,count:0,imgCount:0,imgBytes:0,suspenseyImages:[],waitingForImages:!0,waitingForViewTransition:!1,unsuspend:hn},Et=null,lv(t,l,m),E&&(S=m,E=e.containerInfo,E=(E.nodeType===9?E:E.ownerDocument).__reactViewTransition,E!=null&&(S.count++,S.waitingForViewTransition=!0,S=Li.bind(S),E.finished.then(S,S))),S=(l&62914560)===l?Ps-Rt():(l&4194048)===l?cv-Rt():0,S=h_(m,S),S!==null)){kn=l,e.cancelPendingCommit=S(kg.bind(null,e,t,l,n,a,o,i,r,s,c,d,m,null,f,p)),ba(e,l,i,!c);return}kg(e,t,l,n,a,o,i,r,s,c,d,m)}function yx(e){for(var t=e;;){var n=t.tag;if((n===0||n===11||n===15)&&t.flags&16384&&(n=t.updateQueue,n!==null&&(n=n.stores,n!==null)))for(var a=0;a<n.length;a++){var o=n[a],l=o.getSnapshot;o=o.value;try{if(!_t(l(),o))return!1}catch{return!1}}if(n=t.child,t.subtreeFlags&16384&&n!==null)n.return=t,t=n;else{if(t===e)break;for(;t.sibling===null;){if(t.return===null||t.return===e)return!0;t=t.return}t.sibling.return=t.return,t=t.sibling}}return!0}function ba(e,t,n,a){t=ch(e,t),t&=~Ss,t&=~ao,e.suspendedLanes|=t,e.pingedLanes&=~t,a&&(e.warmLanes|=t),a=e.expirationTimes;for(var o=t;0<o;){var l=31-wt(o),i=1<<l;a[l]=-1,o&=~i}n!==0&&dh(e,n,t)}function Us(){return(Z&6)===0?(Ki(0,!1),!1):!0}function np(){if(q!==null){if(ne===0)var e=q.return;else e=q,In=ho=null,zf(e),el=null,Ti=0,e=q;for(;e!==null;)PS(e.alternate,e),e=e.return;q=null}}function fl(e,t){var n=e.timeoutHandle;return n!==-1&&(e.timeoutHandle=-1,Hx(n)),n=e.cancelPendingCommit,n!==null&&(e.cancelPendingCommit=null,n()),kn=0,np(),ce=e,q=n=zn(e.current,null),j=t,ne=0,vt=null,va=!1,Tl=Yi(e,t),tp=!1,ul=Tt=Ss=ao=Ba=xe=0,dt=yi=null,Fd=!1,qn=ch(e,t),Os(),n}function pv(e,t){U=null,Y.H=fs,t===kl||t===Ms?(t=qy(),ne=3):t===Of?(t=qy(),ne=4):ne=t===jf?8:t!==null&&typeof t=="object"&&typeof t.then=="function"?6:1,vt=t,q===null&&(xe=1,ps(e,Pt(t,e.current)))}function mv(){var e=Ze.current;return e===null?!0:(j&4194048)===j?nt===null:(j&62914560)===j||(j&536870912)!==0?e===nt:!1}function yv(){var e=Y.H;return Y.H=fs,e===null?fs:e}function gv(){var e=Y.A;return Y.A=px,e}function ks(){xe=4,va||(j&4194048)!==j&&Ze.current!==null||(Tl=!0),(Ba&134217727)===0&&(ao&134217727)===0||ce===null||ba(ce,j,Tt,!1)}function Fu(e,t,n){var a=Z;Z|=2;var o=yv(),l=gv();(ce!==e||j!==t)&&(bs=null,fl(e,t)),t=!1;var i=xe;e:do try{if(ne!==0&&q!==null){var r=q,s=vt;switch(ne){case 8:np(),i=6;break e;case 3:case 2:case 9:case 6:Ze.current===null&&(t=!0);var c=ne;if(ne=0,vt=null,Xo(e,r,s,c),n&&Tl){i=0;break e}break;default:c=ne,ne=0,vt=null,Xo(e,r,s,c)}}gx(),i=xe;break}catch(d){pv(e,d)}while(!0);return t&&e.shellSuspendCounter++,In=ho=null,Z=a,Y.H=o,Y.A=l,q===null&&(ce=null,j=0,Os()),i}function gx(){for(;q!==null;)hv(q)}function hx(e,t){var n=Z;Z|=2;var a=yv(),o=gv();ce!==e||j!==t?(bs=null,vs=Rt()+500,fl(e,t)):Tl=Yi(e,t);e:do try{if(ne!==0&&q!==null){t=q;var l=vt;t:switch(ne){case 1:ne=0,vt=null,Xo(e,t,l,1);break;case 2:case 9:if(Wy(l)){ne=0,vt=null,bg(t);break}t=function(){ne!==2&&ne!==9||ce!==e||(ne=7),Rn(e)},l.then(t,t);break e;case 3:ne=7;break e;case 4:ne=5;break e;case 7:Wy(l)?(ne=0,vt=null,bg(t)):(ne=0,vt=null,Xo(e,t,l,7));break;case 5:var i=null;switch(q.tag){case 26:i=q.memoizedState;case 5:case 27:var r=q;if(i?Kv(i):r.stateNode.complete){ne=0,vt=null;var s=r.sibling;if(s!==null)q=s;else{var c=r.return;c!==null?(q=c,Ks(c)):q=null}break t}}ne=0,vt=null,Xo(e,t,l,5);break;case 6:ne=0,vt=null,Xo(e,t,l,6);break;case 8:np(),xe=6;break e;default:throw Error(k(462))}}Sx();break}catch(d){pv(e,d)}while(!0);return In=ho=null,Y.H=a,Y.A=o,Z=n,q!==null?0:(ce=null,j=0,Os(),xe)}function Sx(){for(;q!==null&&!Y1();)hv(q)}function hv(e){var t=zS(e.alternate,e,qn);e.memoizedProps=e.pendingProps,t===null?Ks(e):q=t}function bg(e){var t=e,n=t.alternate;switch(t.tag){case 15:case 0:t=sg(n,t,t.pendingProps,t.type,void 0,j);break;case 11:t=sg(n,t,t.pendingProps,t.type.render,t.ref,j);break;case 5:zf(t);var a=t;a===Ke&&(V?(ls(a),a.tag===5&&a.stateNode!=null&&(ge=a.stateNode)):(ls(a),V=!0));default:PS(n,t),t=q=Uh(t,qn),t=zS(n,t,qn)}e.memoizedProps=e.pendingProps,t===null?Ks(e):q=t}function Xo(e,t,n,a){In=ho=null,zf(t),el=null,Ti=0;var o=t.return;try{if(lx(e,o,t,n,j)){xe=1,ps(e,Pt(n,e.current)),q=null;return}}catch(l){if(o!==null)throw q=o,l;xe=1,ps(e,Pt(n,e.current)),q=null;return}t.flags&32768?(V||a===1?e=!0:Tl||(j&536870912)!==0?e=!1:(va=e=!0,(a===2||a===9||a===3||a===6)&&(a=Ze.current,a!==null&&a.tag===13&&(a.flags|=16384))),Sv(t,e)):Ks(t)}function Ks(e){var t=e;do{if((t.flags&32768)!==0){Sv(t,va);return}e=t.return;var n=cx(t.alternate,t,qn);if(n!==null){q=n;return}if(t=t.sibling,t!==null){q=t;return}q=t=e}while(t!==null);xe===0&&(xe=5)}function Sv(e,t){do{var n=ux(e.alternate,e);if(n!==null){n.flags&=32767,q=n;return}if(n=e.return,n!==null&&(n.flags|=32768,n.subtreeFlags=0,n.deletions=null),!t&&(e=e.sibling,e!==null)){q=e;return}q=e=n}while(e!==null);xe=6,q=null}function kg(e,t,n,a,o,l,i,r,s,c,d,m){e.cancelPendingCommit=null;do Gs();while(Ce!==0);if((Z&6)!==0)throw Error(k(327));if(t!==null){if(t===e.current)throw Error(k(177));e===ce&&(q=ce=null,j=0),fo=t,Zt=e,kn=n,Qd=o,uv=a,vx(e,t,n,i,r,s,m)}}function vx(e,t,n,a,o,l,i){var r=t.lanes|t.childLanes;if(Xd=r,r|=Cf,W1(e,n,r,a,o,l),ol=null,(n&335544064)===n?(ll=jw(e),a=10262):(ll=null,a=10256),(t.subtreeFlags&a)!==0||(t.flags&a)!==0?(e.callbackNode=null,e.callbackPriority=0,Cx(es,function(){return ef(),null})):(e.callbackNode=null,e.callbackPriority=0),gs=!1,a=(t.flags&13878)!==0,(t.subtreeFlags&13878)!==0||a){a=Y.T,Y.T=null,o=J.p,J.p=2,l=Z,Z|=4;try{dx(e,t,n)}finally{Z=l,J.p=o,Y.T=a}}Ce=1,gs?al=Gx(i,e.containerInfo,ll,Zd,Jd,kx,$d,ef,bx,null,null):(Zd(),Jd(),$d())}function bx(e){if(Ce!==0){var t=Zt.onRecoverableError;t(e,{componentStack:null})}}function kx(){Ce===3&&(Ce=0,av(fo,Zt),Ce=4)}function Zd(){if(Ce===1){Ce=0;var e=Zt,t=fo,n=kn,a=(t.flags&13878)!==0;if((t.subtreeFlags&13878)!==0||a){a=Y.T,Y.T=null;var o=J.p;J.p=2;var l=Z;Z|=4;try{ai=hs=!1,tv(t,e,n),n=of;var i=Dh(e.containerInfo),r=n.focusedElem,s=n.selectionRange;if(i!==r&&r&&r.ownerDocument&&Nh(r.ownerDocument.documentElement,r)){if(s!==null&&Rf(r)){var c=s.start,d=s.end;if(d===void 0&&(d=c),"selectionStart"in r)r.selectionStart=c,r.selectionEnd=Math.min(d,r.value.length);else{var m=r.ownerDocument||document,f=m&&m.defaultView||window;if(f.getSelection){var p=f.getSelection(),S=r.textContent.length,E=Math.min(s.start,S),R=s.end===void 0?E:Math.min(s.end,S);!p.extend&&E>R&&(i=R,R=E,E=i);var g=Hy(r,E),y=Hy(r,R);if(g&&y&&(p.rangeCount!==1||p.anchorNode!==g.node||p.anchorOffset!==g.offset||p.focusNode!==y.node||p.focusOffset!==y.offset)){var h=m.createRange();h.setStart(g.node,g.offset),p.removeAllRanges(),E>R?(p.addRange(h),p.extend(y.node,y.offset)):(h.setEnd(y.node,y.offset),p.addRange(h))}}}}for(m=[],p=r;p=p.parentNode;)p.nodeType===1&&m.push({element:p,left:p.scrollLeft,top:p.scrollTop});for(typeof r.focus=="function"&&r.focus(),r=0;r<m.length;r++){var v=m[r];v.element.scrollLeft=v.left,v.element.scrollTop=v.top}}hl=!!af,of=af=null}finally{Z=l,J.p=o,Y.T=a}}e.current=t,Ce=2}}function Jd(){if(Ce===2){Ce=0;var e=Zt,t=fo,n=(t.flags&8772)!==0;if((t.subtreeFlags&8772)!==0||n){n=Y.T,Y.T=null;var a=J.p;J.p=2;var o=Z;Z|=4;try{XS(e,t.alternate,t)}finally{Z=o,J.p=a,Y.T=n}}Ce=3}}function $d(){if(Ce===4||Ce===3){Ce=0;var e=al;al=null,B1();var t=Zt,n=fo,a=kn,o=uv,l=(a&335544064)===a?10262:10256;if((n.subtreeFlags&l)!==0||(n.flags&l)!==0?Ce=5:(Ce=0,fo=Zt=null,vv(t,t.pendingLanes)),l=t.pendingLanes,l===0&&(_a=null),Sf(a),n=n.stateNode,Ct&&typeof Ct.onCommitFiberRoot=="function")try{Ct.onCommitFiberRoot(Mi,n,void 0,(n.current.flags&128)===128)}catch{}if(o!==null){n=Y.T,l=J.p,J.p=2,Y.T=null;try{for(var i=t.onRecoverableError,r=0;r<o.length;r++){var s=o[r];i(s.value,{componentStack:s.stack})}}finally{Y.T=n,J.p=l}}if(o=ol,i=ll,ll=null,o!==null&&(ol=null,i===null&&(i=[]),e!==null))for(s=0;s<o.length;s++)n=(0,o[s])(i),n!==void 0&&e.finished.finally(n);(kn&3)!==0&&Gs(),Rn(t),l=t.pendingLanes,(a&261930)!==0&&(l&42)!==0?t===Wr?gi++:(gi=0,Wr=t):(gi=0,Wr=null),Ki(0,!1)}}function vv(e,t){(e.pooledCacheLanes&=t)===0&&(t=e.pooledCache,t!=null&&(e.pooledCache=null,zi(t)))}function Gs(){return al!==null&&(al.skipTransition(),al=null),Zd(),Jd(),$d(),ef()}function ef(){if(Ce!==5)return!1;var e=Zt,t=Xd;Xd=0;var n=Sf(kn),a=Y.T,o=J.p;try{J.p=32>n?32:n,Y.T=null,n=Qd,Qd=null;var l=Zt,i=kn;if(Ce=0,fo=Zt=null,kn=0,(Z&6)!==0)throw Error(k(331));var r=Z;if(Z|=4,rv(l.current),ov(l,l.current,i,n),Z=r,Ki(0,!1),Ct&&typeof Ct.onPostCommitFiberRoot=="function")try{Ct.onPostCommitFiberRoot(Mi,l)}catch{}return!0}finally{J.p=o,Y.T=a,vv(e,t)}}function Eg(e,t,n){t=Pt(n,t),t=Dd(e.stateNode,t,2),e=Ca(e,t,2),e!==null&&(Bi(e,2),Rn(e))}function oe(e,t,n){if(e.tag===3)Eg(e,e,n);else for(;t!==null;){if(t.tag===3){Eg(t,e,n);break}else if(t.tag===1){var a=t.stateNode;if(typeof t.type.getDerivedStateFromError=="function"||typeof a.componentDidCatch=="function"&&(_a===null||!_a.has(a))){e=Pt(n,e),n=MS(2),a=Ca(t,n,2),a!==null&&(YS(n,a,t,e),Bi(a,2),Rn(a));break}}t=t.return}}function Xu(e,t,n){var a=e.pingCache;if(a===null){a=e.pingCache=new mx;var o=new Set;a.set(t,o)}else o=a.get(t),o===void 0&&(o=new Set,a.set(t,o));o.has(n)||(tp=!0,o.add(n),e=Ex.bind(null,e,t,n),t.then(e,e))}function Ex(e,t,n){var a=e.pingCache;a!==null&&a.delete(t),e.pingedLanes|=e.suspendedLanes&n,e.warmLanes&=~n,ce===e&&(j&n)===n&&((xe===4||xe===3&&(j&62914560)===j&&300>Rt()-Ps)&&(Z&2)===0?fl(e,0):Ss|=n,ul===j&&(ul=0)),Rn(e)}function bv(e,t){t===0&&(t=uh()),e=go(e,t),e!==null&&(Bi(e,t),Rn(e))}function Tx(e){var t=e.memoizedState,n=0;t!==null&&(n=t.retryLane),bv(e,n)}function Rx(e,t){var n=0;switch(e.tag){case 31:case 13:var a=e.stateNode,o=e.memoizedState;o!==null&&(n=o.retryLane);break;case 19:a=e.stateNode;break;case 22:a=e.stateNode._retryCache;break;default:throw Error(k(314))}a!==null&&a.delete(t),bv(e,n)}function Cx(e,t){return gf(e,t)}var pl=null,Ho=null,tf=!1,Es=!1,Qu=!1,ka=0;function Rn(e){e!==Ho&&e.next===null&&(Ho===null?pl=Ho=e:Ho=Ho.next=e),Es=!0,tf||(tf=!0,xx())}function Ki(e,t){if(!Qu&&Es){Qu=!0;do for(var n=!1,a=pl;a!==null;){if(!t)if(e!==0){var o=a.pendingLanes;if(o===0)var l=0;else{var i=a.suspendedLanes,r=a.pingedLanes;l=(1<<31-wt(42|e)+1)-1,l&=o&~(i&~r),l=l&201326741?l&201326741|1:l?l|2:0}l!==0&&(n=!0,Tg(a,l))}else l=j,l=ws(a,a===ce?l:0,a.cancelPendingCommit!==null||a.timeoutHandle!==-1),(l&3)===0||Yi(a,l)||(n=!0,Tg(a,l));a=a.next}while(n);Qu=!1}}function wx(){kv()}function kv(){Es=tf=!1;var e=0;ka!==0&&Bx()&&(e=ka);for(var t=Rt(),n=null,a=pl;a!==null;){var o=a.next,l=Ev(a,t);l===0?(a.next=null,n===null?pl=o:n.next=o,o===null&&(Ho=n)):(n=a,(e!==0||(l&3)!==0)&&(Es=!0)),a=o}Ce!==0&&Ce!==5||Ki(e,!1),ka!==0&&(ka=0)}function Ev(e,t){for(var n=e.suspendedLanes,a=e.pingedLanes,o=e.expirationTimes,l=e.pendingLanes&-62914561;0<l;){var i=31-wt(l),r=1<<i,s=o[i];s===-1?((r&n)===0||(r&a)!==0)&&(o[i]=V1(r,t)):s<=t&&(e.expiredLanes|=r),l&=~r}if(t=ce,n=j,n=ws(e,e===t?n:0,e.cancelPendingCommit!==null||e.timeoutHandle!==-1),a=e.callbackNode,n===0||e===t&&(ne===2||ne===9)||e.cancelPendingCommit!==null)return a!==null&&a!==null&&_u(a),e.callbackNode=null,e.callbackPriority=0;if((n&3)===0||Yi(e,n)){if(t=n&-n,t===e.callbackPriority)return t;switch(a!==null&&_u(a),Sf(n)){case 2:case 8:n=rh;break;case 32:n=es;break;case 268435456:n=sh;break;default:n=es}return a=Tv.bind(null,e),n=gf(n,a),e.callbackPriority=t,e.callbackNode=n,t}return a!==null&&a!==null&&_u(a),e.callbackPriority=2,e.callbackNode=null,2}function Tv(e,t){if(Ce!==0&&Ce!==5)return e.callbackNode=null,e.callbackPriority=0,null;var n=e.callbackNode;if(Gs()&&e.callbackNode!==n)return null;var a=j;return a=ws(e,e===ce?a:0,e.cancelPendingCommit!==null||e.timeoutHandle!==-1),a===0?null:(fv(e,a,t),Ev(e,Rt()),e.callbackNode!=null&&e.callbackNode===n?Tv.bind(null,e):null)}function Tg(e,t){if(Gs())return null;fv(e,t,!0)}function xx(){Ix(function(){(Z&6)!==0?gf(ih,wx):kv()})}function ap(){if(ka===0){var e=ro;e===0&&(e=fr,fr<<=1,(fr&261888)===0&&(fr=256)),ka=e}return ka}function Rg(e){return e==null||typeof e=="symbol"||typeof e=="boolean"?null:typeof e=="function"?e:Dr(e)}function _x(e,t,n,a,o){if(t==="submit"&&n&&n.stateNode===o){var l=Rg((o[gt]||null).action),i=a.submitter;i&&(t=(t=i[gt]||null)?Rg(t.formAction):i.getAttribute("formAction"),t!==null&&(l=t,i=null));var r=new _s("action","action",null,a,o);e.push({event:r,listeners:[{instance:null,listener:function(){if(a.defaultPrevented){if(ka!==0){var s=new FormData(o,i);Od(n,{pending:!0,data:s,method:o.method,action:l},null,s)}}else typeof l=="function"&&(r.preventDefault(),s=new FormData(o,i),Od(n,{pending:!0,data:s,method:o.method,action:l},l,s))},currentTarget:o}]})}}for(xr=0;xr<bd.length;xr++)_r=bd[xr],Cg=_r.toLowerCase(),wg=_r[0].toUpperCase()+_r.slice(1),Jt(Cg,"on"+wg);var _r,Cg,wg,xr;Jt(Yh,"onAnimationEnd");Jt(Bh,"onAnimationIteration");Jt(Hh,"onAnimationStart");Jt("dblclick","onDoubleClick");Jt("focusin","onFocus");Jt("focusout","onBlur");Jt(zw,"onTransitionRun");Jt(Pw,"onTransitionStart");Jt(Uw,"onTransitionCancel");Jt(Ih,"onTransitionEnd");rl("onMouseEnter",["mouseout","mouseover"]);rl("onMouseLeave",["mouseout","mouseover"]);rl("onPointerEnter",["pointerout","pointerover"]);rl("onPointerLeave",["pointerout","pointerover"]);mo("onChange","change click focusin focusout input keydown keyup selectionchange".split(" "));mo("onSelect","focusout contextmenu dragend focusin keydown keyup mousedown mouseup selectionchange".split(" "));mo("onBeforeInput",["compositionend","keypress","textInput","paste"]);mo("onCompositionEnd","compositionend focusout keydown keypress keyup mousedown".split(" "));mo("onCompositionStart","compositionstart focusout keydown keypress keyup mousedown".split(" "));mo("onCompositionUpdate","compositionupdate focusout keydown keypress keyup mousedown".split(" "));var wi="abort canplay canplaythrough durationchange emptied encrypted ended error loadeddata loadedmetadata loadstart pause play playing progress ratechange resize seeked seeking stalled suspend timeupdate volumechange waiting".split(" "),Ax=new Set("beforetoggle cancel close invalid load scroll scrollend toggle".split(" ").concat(wi));function Rv(e,t){t=(t&4)!==0;for(var n=0;n<e.length;n++){var a=e[n],o=a.event;a=a.listeners;e:{var l=void 0;if(t)for(var i=a.length-1;0<=i;i--){var r=a[i],s=r.instance,c=r.currentTarget;if(r=r.listener,s!==l&&o.isPropagationStopped())break e;l=r,o.currentTarget=c;try{l(o)}catch(d){ns(d)}o.currentTarget=null,l=s}else for(i=0;i<a.length;i++){if(r=a[i],s=r.instance,c=r.currentTarget,r=r.listener,s!==l&&o.isPropagationStopped())break e;l=r,o.currentTarget=c;try{l(o)}catch(d){ns(d)}o.currentTarget=null,l=s}}}}function W(e,t){var n=t[by];n===void 0&&(n=t[by]=new Set);var a=e+"__bubble";n.has(a)||(Cv(t,e,2,!1),n.add(a))}function Zu(e,t,n){var a=0;t&&(a|=4),Cv(n,e,a,t)}var Ar="_reactListening"+Math.random().toString(36).slice(2);function op(e){if(!e[Ar]){e[Ar]=!0,gh.forEach(function(n){n!=="selectionchange"&&(Ax.has(n)||Zu(n,!1,e),Zu(n,!0,e))});var t=e.nodeType===9?e:e.ownerDocument;t===null||t[Ar]||(t[Ar]=!0,Zu("selectionchange",!1,t))}}function Cv(e,t,n,a){switch(Xv(t)){case 2:var o=k_;break;case 8:o=E_;break;default:o=dp}n=o.bind(null,t,n,e),o=void 0,!gd||t!=="touchstart"&&t!=="touchmove"&&t!=="wheel"||(o=!0),a?o!==void 0?e.addEventListener(t,n,{capture:!0,passive:o}):e.addEventListener(t,n,!0):o!==void 0?e.addEventListener(t,n,{passive:o}):e.addEventListener(t,n,!1)}function Ju(e,t,n,a,o){var l=a;if((t&1)===0&&(t&2)===0&&a!==null)e:for(;;){if(a===null)return;var i=a.tag;if(i===3||i===4){var r=a.stateNode.containerInfo;if(r===o)break;if(i===4)for(i=a.return;i!==null;){var s=i.tag;if((s===3||s===4)&&i.stateNode.containerInfo===o)return;i=i.return}for(;r!==null;){if(i=Za(r),i===null)return;if(s=i.tag,s===5||s===6||s===26||s===27){a=l=i;continue e}r=r.parentNode}}a=a.return}Rh(function(){var c=l,d=bf(n),m=[];e:{var f=zh.get(e);if(f!==void 0){var p=_s,S=e;switch(e){case"keypress":if(Yr(n)===0)break e;case"keydown":case"keyup":p=yw;break;case"focusin":S="focus",p=Mu;break;case"focusout":S="blur",p=Mu;break;case"beforeblur":case"afterblur":p=Mu;break;case"click":if(n.button===2)break e;case"auxclick":case"dblclick":case"mousedown":case"mousemove":case"mouseup":case"mouseout":case"mouseover":case"contextmenu":p=_y;break;case"drag":case"dragend":case"dragenter":case"dragexit":case"dragleave":case"dragover":case"dragstart":case"drop":p=aw;break;case"touchcancel":case"touchend":case"touchmove":case"touchstart":p=bw;break;case Yh:case Bh:case Hh:p=iw;break;case Ih:p=Ew;break;case"scroll":case"scrollend":p=tw;break;case"wheel":p=Rw;break;case"copy":case"cut":case"paste":p=sw;break;case"gotpointercapture":case"lostpointercapture":case"pointercancel":case"pointerdown":case"pointermove":case"pointerout":case"pointerover":case"pointerup":p=Ly;break;case"submit":p=Sw;break;case"toggle":case"beforetoggle":p=ww}var E=(t&4)!==0,R=!E&&(e==="scroll"||e==="scrollend"),g=E?f!==null?f+"Capture":null:f;E=[];for(var y=c,h;y!==null;){var v=y;if(h=v.stateNode,v=v.tag,v!==5&&v!==26&&v!==27||h===null||g===null||(v=Si(y,g),v!=null&&E.push(xi(y,v,h))),R)break;y=y.return}0<E.length&&(f=new p(f,S,null,n,d),m.push({event:f,listeners:E}))}}if((t&7)===0){e:{if(p=e==="mouseover"||e==="pointerover",f=e==="mouseout"||e==="pointerout",p&&n!==yd&&(S=n.relatedTarget||n.fromElement)&&(Za(S)||S[vl]))break e;(f||p)&&(S=d.window===d?d:(p=d.ownerDocument)?p.defaultView||p.parentWindow:window,f?(p=n.relatedTarget||n.toElement,f=c,p=p?Za(p):null,p!==null&&(R=Di(p),E=p.tag,p!==R||E!==5&&E!==27&&E!==6)&&(p=null)):(f=null,p=c),f!==p&&(E=_y,v="onMouseLeave",g="onMouseEnter",y="mouse",(e==="pointerout"||e==="pointerover")&&(E=Ly,v="onPointerLeave",g="onPointerEnter",y="pointer"),R=f==null?S:ti(f),h=p==null?S:ti(p),S=new E(v,y+"leave",f,n,d),S.target=R,S.relatedTarget=h,v=null,Za(d)===c&&(E=new E(g,y+"enter",p,n,d),E.target=h,E.relatedTarget=R,v=E),R=v,E=f&&p?ad(f,p,Lx):null,f!==null&&xg(m,S,f,E,!1),p!==null&&R!==null&&xg(m,R,p,E,!0)))}e:{if(f=c?ti(c):window,p=f.nodeName&&f.nodeName.toLowerCase(),p==="select"||p==="input"&&f.type==="file")var C=My;else if(Dy(f))if(Lh)C=Bw;else{C=Mw;var O=Dw}else p=f.nodeName,!p||p.toLowerCase()!=="input"||f.type!=="checkbox"&&f.type!=="radio"?c&&vf(c.elementType)&&(C=My):C=Yw;if(C&&(C=C(e,c))){Ah(m,C,n,d);break e}O&&O(e,f,c)}switch(O=c?ti(c):window,e){case"focusin":(Dy(O)||O.contentEditable==="true")&&(Go=O,Sd=c,ii=null);break;case"focusout":ii=Sd=Go=null;break;case"mousedown":vd=!0;break;case"contextmenu":case"mouseup":case"dragend":vd=!1,Iy(m,n,d);break;case"selectionchange":if(Iw)break;case"keydown":case"keyup":Iy(m,n,d)}var w;if(Tf)e:{switch(e){case"compositionstart":var _="onCompositionStart";break e;case"compositionend":_="onCompositionEnd";break e;case"compositionupdate":_="onCompositionUpdate";break e}_=void 0}else Ko?xh(e,n)&&(_="onCompositionEnd"):e==="keydown"&&n.keyCode===229&&(_="onCompositionStart");_&&(wh&&n.locale!=="ko"&&(Ko||_!=="onCompositionStart"?_==="onCompositionEnd"&&Ko&&(w=Ch()):(ha=d,kf="value"in ha?ha.value:ha.textContent,Ko=!0)),O=Ts(c,_),0<O.length&&(_=new Ay(_,e,null,n,d),m.push({event:_,listeners:O}),w?_.data=w:(w=_h(n),w!==null&&(_.data=w)))),(w=_w?Aw(e,n):Lw(e,n))&&(_=Ts(c,"onBeforeInput"),0<_.length&&(O=new Ay("onBeforeInput","beforeinput",null,n,d),m.push({event:O,listeners:_}),O.data=w)),_x(m,e,c,n,d)}Rv(m,t)})}function xi(e,t,n){return{instance:e,listener:t,currentTarget:n}}function Ts(e,t){for(var n=t+"Capture",a=[];e!==null;){var o=e,l=o.stateNode;if(o=o.tag,o!==5&&o!==26&&o!==27||l===null||(o=Si(e,n),o!=null&&a.unshift(xi(e,o,l)),o=Si(e,t),o!=null&&a.push(xi(e,o,l))),e.tag===3)return a;e=e.return}return[]}function Lx(e){if(e===null)return null;do e=e.return;while(e&&e.tag!==5&&e.tag!==27);return e||null}function xg(e,t,n,a,o){for(var l=t._reactName,i=[];n!==null&&n!==a;){var r=n,s=r.alternate,c=r.stateNode;if(r=r.tag,s!==null&&s===a)break;r!==5&&r!==26&&r!==27||c===null||(s=c,o?(c=Si(n,l),c!=null&&i.unshift(xi(n,c,s))):o||(c=Si(n,l),c!=null&&i.push(xi(n,c,s)))),n=n.return}i.length!==0&&e.push({event:t,listeners:i})}var Ox=/\\r\\n?/g,Nx=/\\u0000|\\uFFFD/g;function _g(e){return(typeof e=="string"?e:""+e).replace(Ox,`\n`).replace(Nx,"")}function wv(e,t){return t=_g(t),_g(e)===t}function ae(e,t,n,a,o,l){switch(n){case"children":if(typeof a=="string")t==="body"||t==="textarea"&&a===""||sl(e,a);else if(typeof a=="number"||typeof a=="bigint")t!=="body"&&sl(e,""+a);else return;break;case"className":yr(e,"class",a);break;case"tabIndex":yr(e,"tabindex",a);break;case"dir":case"role":case"viewBox":case"width":case"height":yr(e,n,a);break;case"style":Th(e,a,l);return;case"data":if(t!=="object"){yr(e,"data",a);break}case"src":case"href":if(a===""&&(t!=="a"||n!=="href")){e.removeAttribute(n);break}if(a==null||typeof a=="function"||typeof a=="symbol"||typeof a=="boolean"){e.removeAttribute(n);break}a=Dr(a),e.setAttribute(n,a);break;case"action":case"formAction":if(typeof a=="function"){e.setAttribute(n,"javascript:throw new Error(\'A React form was unexpectedly submitted. If you called form.submit() manually, consider using form.requestSubmit() instead. If you\\\\\'re trying to use event.stopPropagation() in a submit event handler, consider also calling event.preventDefault().\')");break}else typeof l=="function"&&(n==="formAction"?(t!=="input"&&ae(e,t,"name",o.name,o,null),ae(e,t,"formEncType",o.formEncType,o,null),ae(e,t,"formMethod",o.formMethod,o,null),ae(e,t,"formTarget",o.formTarget,o,null)):(ae(e,t,"encType",o.encType,o,null),ae(e,t,"method",o.method,o,null),ae(e,t,"target",o.target,o,null)));if(a==null||typeof a=="symbol"||typeof a=="boolean"){e.removeAttribute(n);break}a=Dr(a),e.setAttribute(n,a);break;case"onClick":a!=null&&(e.onclick=hn);return;case"onScroll":a!=null&&W("scroll",e);return;case"onScrollEnd":a!=null&&W("scrollend",e);return;case"dangerouslySetInnerHTML":if(a!=null){if(typeof a!="object"||!("__html"in a))throw Error(k(61));if(n=a.__html,n!=null){if(o.children!=null)throw Error(k(60));l?.__html!==n&&(e.innerHTML=n)}}break;case"multiple":e.multiple=a&&typeof a!="function"&&typeof a!="symbol";break;case"muted":e.muted=a&&typeof a!="function"&&typeof a!="symbol";break;case"suppressContentEditableWarning":case"suppressHydrationWarning":case"defaultValue":case"defaultChecked":case"innerHTML":case"ref":break;case"autoFocus":break;case"xlinkHref":if(a==null||typeof a=="function"||typeof a=="boolean"||typeof a=="symbol"){e.removeAttribute("xlink:href");break}n=Dr(a),e.setAttributeNS("http://www.w3.org/1999/xlink","xlink:href",n);break;case"contentEditable":case"spellCheck":case"draggable":case"value":case"autoReverse":case"externalResourcesRequired":case"focusable":case"preserveAlpha":a!=null&&typeof a!="function"&&typeof a!="symbol"?e.setAttribute(n,a):e.removeAttribute(n);break;case"inert":case"allowFullScreen":case"async":case"autoPlay":case"controls":case"credentialless":case"default":case"defer":case"disabled":case"disablePictureInPicture":case"disableRemotePlayback":case"formNoValidate":case"hidden":case"loop":case"noModule":case"noValidate":case"open":case"playsInline":case"readOnly":case"required":case"reversed":case"scoped":case"seamless":case"itemScope":a&&typeof a!="function"&&typeof a!="symbol"?e.setAttribute(n,""):e.removeAttribute(n);break;case"capture":case"download":a===!0?e.setAttribute(n,""):a!==!1&&a!=null&&typeof a!="function"&&typeof a!="symbol"?e.setAttribute(n,a):e.removeAttribute(n);break;case"cols":case"rows":case"size":case"span":a!=null&&typeof a!="function"&&typeof a!="symbol"&&!isNaN(a)&&1<=a?e.setAttribute(n,a):e.removeAttribute(n);break;case"rowSpan":case"start":a==null||typeof a=="function"||typeof a=="symbol"||isNaN(a)?e.removeAttribute(n):e.setAttribute(n,a);break;case"popover":W("beforetoggle",e),W("toggle",e),Nr(e,"popover",a);break;case"xlinkActuate":Yn(e,"http://www.w3.org/1999/xlink","xlink:actuate",a);break;case"xlinkArcrole":Yn(e,"http://www.w3.org/1999/xlink","xlink:arcrole",a);break;case"xlinkRole":Yn(e,"http://www.w3.org/1999/xlink","xlink:role",a);break;case"xlinkShow":Yn(e,"http://www.w3.org/1999/xlink","xlink:show",a);break;case"xlinkTitle":Yn(e,"http://www.w3.org/1999/xlink","xlink:title",a);break;case"xlinkType":Yn(e,"http://www.w3.org/1999/xlink","xlink:type",a);break;case"xmlBase":Yn(e,"http://www.w3.org/XML/1998/namespace","xml:base",a);break;case"xmlLang":Yn(e,"http://www.w3.org/XML/1998/namespace","xml:lang",a);break;case"xmlSpace":Yn(e,"http://www.w3.org/XML/1998/namespace","xml:space",a);break;case"is":Nr(e,"is",a);break;case"innerText":case"textContent":return;default:if(!(2<n.length)||n[0]!=="o"&&n[0]!=="O"||n[1]!=="n"&&n[1]!=="N")n=$1.get(n)||n,Nr(e,n,a);else return}X=!0}function nf(e,t,n,a,o,l){switch(n){case"style":Th(e,a,l);return;case"dangerouslySetInnerHTML":if(a!=null){if(typeof a!="object"||!("__html"in a))throw Error(k(61));if(n=a.__html,n!=null){if(o.children!=null)throw Error(k(60));l?.__html!==n&&(e.innerHTML=n)}}break;case"children":if(typeof a=="string")sl(e,a);else if(typeof a=="number"||typeof a=="bigint")sl(e,""+a);else return;break;case"onScroll":a!=null&&W("scroll",e);return;case"onScrollEnd":a!=null&&W("scrollend",e);return;case"onClick":a!=null&&(e.onclick=hn);return;case"suppressContentEditableWarning":case"suppressHydrationWarning":case"innerHTML":case"ref":return;case"innerText":case"textContent":return;default:if(!hh.hasOwnProperty(n))e:{if(n[0]==="o"&&n[1]==="n"&&(o=n.endsWith("Capture"),l=n.slice(2,o?n.length-7:void 0),t=e[gt]||null,t=t!=null?t[n]:null,typeof t=="function"&&e.removeEventListener(l,t,o),typeof a=="function")){typeof t!="function"&&t!==null&&(n in e?e[n]=null:e.hasAttribute(n)&&e.removeAttribute(n)),e.addEventListener(l,a,o);break e}X=!0,n in e?e[n]=a:a===!0?e.setAttribute(n,""):Nr(e,n,a)}return}X=!0}function Qe(e,t,n){switch(t){case"div":case"span":case"svg":case"path":case"a":case"g":case"p":case"li":break;case"img":W("error",e),W("load",e);var a=!1,o=!1,l;for(l in n)if(n.hasOwnProperty(l)){var i=n[l];if(i!=null)switch(l){case"src":a=!0;break;case"srcSet":o=!0;break;case"children":case"dangerouslySetInnerHTML":throw Error(k(137,t));default:ae(e,t,l,i,n,null)}}o&&ae(e,t,"srcSet",n.srcSet,n,null),a&&ae(e,t,"src",n.src,n,null);return;case"input":W("invalid",e);var r=l=i=o=null,s=null,c=null;for(a in n)if(n.hasOwnProperty(a)){var d=n[a];if(d!=null)switch(a){case"name":o=d;break;case"type":i=d;break;case"checked":s=d;break;case"defaultChecked":c=d;break;case"value":l=d;break;case"defaultValue":r=d;break;case"children":case"dangerouslySetInnerHTML":if(d!=null)throw Error(k(137,t));break;default:ae(e,t,a,d,n,null)}}bh(e,l,r,s,c,i,o,!1);return;case"select":W("invalid",e),a=i=l=null;for(o in n)if(n.hasOwnProperty(o)&&(r=n[o],r!=null))switch(o){case"value":l=r;break;case"defaultValue":i=r;break;case"multiple":a=r;default:ae(e,t,o,r,n,null)}t=l,n=i,e.multiple=!!a,t!=null?Zo(e,!!a,t,!1):n!=null&&Zo(e,!!a,n,!0);return;case"textarea":W("invalid",e),l=o=a=null;for(i in n)if(n.hasOwnProperty(i)&&(r=n[i],r!=null))switch(i){case"value":a=r;break;case"defaultValue":o=r;break;case"children":l=r;break;case"dangerouslySetInnerHTML":if(r!=null)throw Error(k(91));break;default:ae(e,t,i,r,n,null)}Eh(e,a,o,l);return;case"option":for(s in n)n.hasOwnProperty(s)&&(a=n[s],a!=null)&&(s==="selected"?e.selected=a&&typeof a!="function"&&typeof a!="symbol":ae(e,t,s,a,n,null));return;case"dialog":W("beforetoggle",e),W("toggle",e),W("cancel",e),W("close",e);break;case"iframe":case"object":W("load",e);break;case"video":case"audio":for(a=0;a<wi.length;a++)W(wi[a],e);break;case"image":W("error",e),W("load",e);break;case"details":W("toggle",e);break;case"embed":case"source":case"link":W("error",e),W("load",e);case"area":case"base":case"br":case"col":case"hr":case"keygen":case"meta":case"param":case"track":case"wbr":case"menuitem":for(c in n)if(n.hasOwnProperty(c)&&(a=n[c],a!=null))switch(c){case"children":case"dangerouslySetInnerHTML":throw Error(k(137,t));default:ae(e,t,c,a,n,null)}return;default:if(vf(t)){for(d in n)n.hasOwnProperty(d)&&(a=n[d],a!==void 0&&nf(e,t,d,a,n,void 0));return}}for(r in n)n.hasOwnProperty(r)&&(a=n[r],a!=null&&ae(e,t,r,a,n,null))}var Dx={};function Mx(e,t,n,a){switch(t){case"div":case"span":case"svg":case"path":case"a":case"g":case"p":case"li":break;case"input":var o=null,l=null,i=null,r=null,s=null,c=null,d=null;for(p in n){var m=n[p];if(n.hasOwnProperty(p)&&m!=null)switch(p){case"checked":break;case"value":break;case"defaultValue":s=m;default:a.hasOwnProperty(p)||ae(e,t,p,null,a,m)}}for(var f in a){var p=a[f];if(m=n[f],a.hasOwnProperty(f)&&(p!=null||m!=null))switch(f){case"type":p!==m&&(X=!0),l=p;break;case"name":p!==m&&(X=!0),o=p;break;case"checked":p!==m&&(X=!0),c=p;break;case"defaultChecked":p!==m&&(X=!0),d=p;break;case"value":p!==m&&(X=!0),i=p;break;case"defaultValue":p!==m&&(X=!0),r=p;break;case"children":case"dangerouslySetInnerHTML":if(p!=null)throw Error(k(137,t));break;default:p!==m&&ae(e,t,f,p,a,m)}}md(e,i,r,s,c,d,l,o);return;case"select":p=i=r=f=null;for(l in n)if(s=n[l],n.hasOwnProperty(l)&&s!=null)switch(l){case"value":break;case"multiple":p=s;default:a.hasOwnProperty(l)||ae(e,t,l,null,a,s)}for(o in a)if(l=a[o],s=n[o],a.hasOwnProperty(o)&&(l!=null||s!=null))switch(o){case"value":l!==s&&(X=!0),f=l;break;case"defaultValue":l!==s&&(X=!0),r=l;break;case"multiple":l!==s&&(X=!0),i=l;default:l!==s&&ae(e,t,o,l,a,s)}t=r,n=i,a=p,f!=null?Zo(e,!!n,f,!1):!!a!=!!n&&(t!=null?Zo(e,!!n,t,!0):Zo(e,!!n,n?[]:"",!1));return;case"textarea":p=f=null;for(r in n)if(o=n[r],n.hasOwnProperty(r)&&o!=null&&!a.hasOwnProperty(r))switch(r){case"value":break;case"children":break;default:ae(e,t,r,null,a,o)}for(i in a)if(o=a[i],l=n[i],a.hasOwnProperty(i)&&(o!=null||l!=null))switch(i){case"value":o!==l&&(X=!0),f=o;break;case"defaultValue":o!==l&&(X=!0),p=o;break;case"children":break;case"dangerouslySetInnerHTML":if(o!=null)throw Error(k(91));break;default:o!==l&&ae(e,t,i,o,a,l)}kh(e,f,p);return;case"option":for(var S in n)f=n[S],n.hasOwnProperty(S)&&f!=null&&!a.hasOwnProperty(S)&&(S==="selected"?e.selected=!1:ae(e,t,S,null,a,f));for(s in a)f=a[s],p=n[s],a.hasOwnProperty(s)&&f!==p&&(f!=null||p!=null)&&(s==="selected"?(f!==p&&(X=!0),e.selected=f&&typeof f!="function"&&typeof f!="symbol"):ae(e,t,s,f,a,p));return;case"img":case"link":case"area":case"base":case"br":case"col":case"embed":case"hr":case"keygen":case"meta":case"param":case"source":case"track":case"wbr":case"menuitem":for(var E in n)f=n[E],n.hasOwnProperty(E)&&f!=null&&!a.hasOwnProperty(E)&&ae(e,t,E,null,a,f);for(c in a)if(f=a[c],p=n[c],a.hasOwnProperty(c)&&f!==p&&(f!=null||p!=null))switch(c){case"children":case"dangerouslySetInnerHTML":if(f!=null)throw Error(k(137,t));break;default:ae(e,t,c,f,a,p)}return;default:if(vf(t)){for(var R in n)f=n[R],n.hasOwnProperty(R)&&f!==void 0&&!a.hasOwnProperty(R)&&nf(e,t,R,void 0,a,f);for(d in a)f=a[d],p=n[d],!a.hasOwnProperty(d)||f===p||f===void 0&&p===void 0||nf(e,t,d,f,a,p);return}}for(var g in n)f=n[g],n.hasOwnProperty(g)&&f!=null&&!a.hasOwnProperty(g)&&ae(e,t,g,null,a,f);for(m in a)f=a[m],p=n[m],!a.hasOwnProperty(m)||f===p||f==null&&p==null||ae(e,t,m,f,a,p)}function Ag(e){switch(e){case"css":case"script":case"font":case"img":case"image":case"input":case"link":return!0;default:return!1}}function Yx(){if(typeof performance.getEntriesByType=="function"){for(var e=0,t=0,n=performance.getEntriesByType("resource"),a=0;a<n.length;a++){var o=n[a],l=o.transferSize,i=o.initiatorType,r=o.duration;if(l&&r&&Ag(i)){for(i=0,r=o.responseEnd,a+=1;a<n.length;a++){var s=n[a],c=s.startTime;if(c>r)break;var d=s.transferSize,m=s.initiatorType;d&&Ag(m)&&(s=s.responseEnd,i+=d*(s<r?1:(r-c)/(s-c)))}if(--a,t+=8*(l+i)/(o.duration/1e3),e++,10<e)break}}if(0<e)return t/e/1e6}return navigator.connection&&(e=navigator.connection.downlink,typeof e=="number")?e:5}var af=null,of=null;function _i(e){return e.nodeType===9?e:e.ownerDocument}function Lg(e){switch(e){case"http://www.w3.org/2000/svg":return 1;case"http://www.w3.org/1998/Math/MathML":return 2;default:return 0}}function xv(e,t){if(e===0)switch(t){case"svg":return 1;case"math":return 2;default:return 0}return e===1&&t==="foreignObject"?0:e}function _v(e,t,n,a){return n=_i(n).createElement(e),n[qe]=a,n[gt]=t,Qe(n,e,t),Ue(n),n}function lf(e,t){return e==="textarea"||e==="noscript"||typeof t.children=="string"||typeof t.children=="number"||typeof t.children=="bigint"||typeof t.dangerouslySetInnerHTML=="object"&&t.dangerouslySetInnerHTML!==null&&t.dangerouslySetInnerHTML.__html!=null}var $u=null;function Bx(){var e=window.event;return e&&e.type==="popstate"?e===$u?!1:($u=e,!0):($u=null,!1)}var lp=typeof setTimeout=="function"?setTimeout:void 0,Hx=typeof clearTimeout=="function"?clearTimeout:void 0,Og=typeof Promise=="function"?Promise:void 0,Ng=typeof requestAnimationFrame=="function"?requestAnimationFrame:lp,Ix=typeof queueMicrotask=="function"?queueMicrotask:typeof Og<"u"?function(e){return Og.resolve(null).then(e).catch(zx)}:lp;function zx(e){setTimeout(function(){throw e})}function Ia(e){return e==="head"}function Dg(e,t){var n=t,a=0;do{var o=n.nextSibling;if(e.removeChild(n),o&&o.nodeType===8)if(n=o.data,n==="/$"||n==="/&"){if(a===0){e.removeChild(o),Sl(t);return}a--}else if(n==="$"||n==="$?"||n==="$~"||n==="$!"||n==="&")a++;else if(n==="html")td(e.ownerDocument.documentElement);else if(n==="head"){n=e.ownerDocument.head,td(n);for(var l=n.firstChild;l;){var i=l.nextSibling,r=l.nodeName;l[Hi]||r==="SCRIPT"||r==="STYLE"||r==="LINK"&&l.rel.toLowerCase()==="stylesheet"||n.removeChild(l),l=i}}else n==="body"&&td(e.ownerDocument.body);n=o}while(n);Sl(t)}function Mg(e,t){var n=e;e=0;do{var a=n.nextSibling;if(n.nodeType===1?t?(n._stashedDisplay=n.style.display,n.style.display="none"):(n.style.display=n._stashedDisplay||"",n.getAttribute("style")===""&&n.removeAttribute("style")):n.nodeType===3&&(t?(n._stashedText=n.nodeValue,n.nodeValue=""):n.nodeValue=n._stashedText||""),a&&a.nodeType===8)if(n=a.data,n==="/$"){if(e===0)break;e--}else n!=="$"&&n!=="$?"&&n!=="$~"&&n!=="$!"||e++;n=a}while(n)}function Av(e,t,n){if(t=CSS.escape(t)!==t?"r-"+btoa(t).replace(/=/g,""):t,e.style.viewTransitionName=t,n!=null&&(e.style.viewTransitionClass=n),n=getComputedStyle(e),n.display==="inline"){if(t=e.getClientRects(),t.length===1)var a=1;else for(var o=a=0;o<t.length;o++){var l=t[o];0<l.width&&0<l.height&&a++}a===1&&(e=e.style,e.display=t.length===1?"inline-block":"block",e.marginTop="-"+n.paddingTop,e.marginBottom="-"+n.paddingBottom)}}function Lv(e,t){e=e.style,t=t.style;var n=t!=null?t.hasOwnProperty("viewTransitionName")?t.viewTransitionName:t.hasOwnProperty("view-transition-name")?t["view-transition-name"]:null:null;e.viewTransitionName=n==null||typeof n=="boolean"?"":(""+n).trim(),n=t!=null?t.hasOwnProperty("viewTransitionClass")?t.viewTransitionClass:t.hasOwnProperty("view-transition-class")?t["view-transition-class"]:null:null,e.viewTransitionClass=n==null||typeof n=="boolean"?"":(""+n).trim(),e.display==="inline-block"&&(t==null?e.display=e.margin="":(n=t.display,e.display=n==null||typeof n=="boolean"?"":n,n=t.margin,n!=null?e.margin=n:(n=t.hasOwnProperty("marginTop")?t.marginTop:t["margin-top"],e.marginTop=n==null||typeof n=="boolean"?"":n,t=t.hasOwnProperty("marginBottom")?t.marginBottom:t["margin-bottom"],e.marginBottom=t==null||typeof t=="boolean"?"":t)))}function Ov(e,t,n){return n=n.ownerDocument.defaultView,{rect:e,abs:t.position==="absolute"||t.position==="fixed",clip:t.clipPath!=="none"||t.overflow!=="visible"||t.filter!=="none"||t.mask!=="none"||t.mask!=="none"||t.borderRadius!=="0px",view:0<=e.bottom&&0<=e.right&&e.top<=n.innerHeight&&e.left<=n.innerWidth}}function rf(e){var t=e.getBoundingClientRect(),n=getComputedStyle(e);return Ov(t,n,e)}function Px(e){var t=e.getBoundingClientRect();t=new DOMRect(t.x+2e4,t.y+2e4,t.width,t.height);var n=getComputedStyle(e);return Ov(t,n,e)}function Ux(e){return e.documentElement.clientHeight}function Kx(e){this.addEventListener("load",e),this.addEventListener("error",e)}function Gx(e,t,n,a,o,l,i,r,s){var c=t.nodeType===9?t:t.ownerDocument;try{var d=c.startViewTransition({update:function(){var f=c.defaultView,p=f.navigation&&f.navigation.transition,S=c.fonts.status;a();var E=[];if(S==="loaded"&&(Ux(c),c.fonts.status==="loading"&&E.push(c.fonts.ready)),S=E.length,e!==null)for(var R=e.suspenseyImages,g=0,y=0;y<R.length;y++){var h=R[y];if(!h.complete){var v=h.getBoundingClientRect();if(0<v.bottom&&0<v.right&&v.top<f.innerHeight&&v.left<f.innerWidth){if(g+=Gv(h),g>Fr){E.length=S;break}h=new Promise(Kx.bind(h)),E.push(h)}}}if(0<E.length)return f=Promise.race([Promise.all(E),new Promise(function(C){return setTimeout(C,500)})]).then(o,o),(p?Promise.allSettled([p.finished,f]):f).then(l,l);if(o(),p)return p.finished.then(l,l);l()},types:n});c.__reactViewTransition=d;var m=[];return d.ready.then(function(){for(var f=c.documentElement.getAnimations({subtree:!0}),p=0;p<f.length;p++){var S=f[p],E=S.effect,R=E.pseudoElement;if(R!=null&&R.startsWith("::view-transition")){m.push(S),S=E.getKeyframes();for(var g=R=void 0,y=!0,h=0;h<S.length;h++){var v=S[h],C=v.width;if(R===void 0)R=C;else if(R!==C){y=!1;break}if(C=v.height,g===void 0)g=C;else if(g!==C){y=!1;break}delete v.width,delete v.height,v.transform==="none"&&delete v.transform}y&&R!==void 0&&g!==void 0&&(E.setKeyframes(S),y=getComputedStyle(E.target,E.pseudoElement),y.width!==R||y.height!==g)&&(y=S[0],y.width=R,y.height=g,y=S[S.length-1],y.width=R,y.height=g,E.setKeyframes(S))}}i()},function(f){c.__reactViewTransition===d&&(c.__reactViewTransition=null);try{typeof f=="object"&&f!==null&&f.name==="InvalidStateError"&&(f.message==="View transition was skipped because document visibility state is hidden."||f.message==="Skipping view transition because document visibility state has become hidden."||f.message==="Skipping view transition because viewport size changed."||f.message==="Transition was aborted because of invalid state")&&(f=null),f!==null&&s(f)}finally{a(),o(),i()}}),d.finished.finally(function(){for(var f=0;f<m.length;f++)m[f].cancel();c.__reactViewTransition===d&&(c.__reactViewTransition=null),r()}),d}catch{return a(),o(),i(),null}}function Ja(e,t){this._scope=document.documentElement,this._selector="::view-transition-"+e+"("+t+")"}Ja.prototype.animate=function(e,t){return t=typeof t=="number"?{duration:t}:ue({},t),t.pseudoElement=this._selector,this._scope.animate(e,t)};Ja.prototype.getAnimations=function(){for(var e=this._scope,t=this._selector,n=e.getAnimations({subtree:!0}),a=[],o=0;o<n.length;o++){var l=n[o].effect;l!==null&&l.target===e&&l.pseudoElement===t&&a.push(n[o])}return a};Ja.prototype.getComputedStyle=function(){return getComputedStyle(this._scope,this._selector)};function Nv(e){return{name:e,group:new Ja("group",e),imagePair:new Ja("image-pair",e),old:new Ja("old",e),new:new Ja("new",e)}}function At(e){this._fragmentFiber=e,this._observers=this._eventListeners=null}At.prototype.addEventListener=function(e,t,n){var a=null,o=null;if(!(n!=null&&typeof n!="boolean"&&(a=n.signal||null,a!==null&&a.aborted))){this._eventListeners===null&&(this._eventListeners=[]);var l=this._eventListeners;if(Dv(l,e,t,n)===-1){var i=this,r=t;n!=null&&typeof n!="boolean"&&n.once===!0&&(r=function(s){i.removeEventListener(e,t,n),typeof t=="function"?t.call(this,s):t.handleEvent(s)}),a!==null&&(o=i.removeEventListener.bind(i,e,t,n),a.addEventListener("abort",o,{once:!0}),o=a.removeEventListener.bind(a,"abort",o)),a=ml(n),l.push({type:e,listener:t,optionsOrUseCapture:n,attachedListener:r,cleanup:o}),yt(this._fragmentFiber.child,!1,Vx,e,r,a)}this._eventListeners=l}};function Vx(e,t,n,a){return Me(e).addEventListener(t,n,a),!1}At.prototype.removeEventListener=function(e,t,n){var a=this._eventListeners;if(a!==null&&(t=Dv(a,e,t,n),t!==-1)){var o=a[t];n=o.attachedListener;var l=o.cleanup;o=ml(o.optionsOrUseCapture),yt(this._fragmentFiber.child,!1,Wx,e,n,o),a.splice(t,1),l!==null&&l()}};function Wx(e,t,n,a){return Me(e).removeEventListener(t,n,a),!1}function ml(e){return e!=null&&typeof e!="boolean"&&(e.once===!0||e.signal instanceof AbortSignal)?{capture:e.capture,passive:e.passive}:e}function Yg(e){return e==null?"c=0":typeof e=="boolean"?"c="+(e?"1":"0"):"c="+(e.capture?"1":"0")}function Dv(e,t,n,a){if(e.length===0)return-1;a=Yg(a);for(var o=0;o<e.length;o++){var l=e[o];if(l.type===t&&l.listener===n&&Yg(l.optionsOrUseCapture)===a)return o}return-1}At.prototype.dispatchEvent=function(e){var t=po(this._fragmentFiber);if(t===null)return!0;t=Me(t);var n=this._eventListeners;if(n!==null&&0<n.length||!e.bubbles){var a=t.nodeType===9?t.createComment(""):document.createTextNode("");if(n)for(var o=0;o<n.length;o++){var l=n[o];a.addEventListener(l.type,l.attachedListener,ml(l.optionsOrUseCapture))}if(t.appendChild(a),e=a.dispatchEvent(e),n)for(o=0;o<n.length;o++)l=n[o],a.removeEventListener(l.type,l.attachedListener,ml(l.optionsOrUseCapture));return t.removeChild(a),e}return t.dispatchEvent(e)};At.prototype.focus=function(e){yt(this._fragmentFiber.child,!0,Mv,e,void 0,void 0)};function Mv(e,t){return e.tag===6?!1:(e=Me(e),a_(e,t))}At.prototype.focusLast=function(e){var t=[];yt(this._fragmentFiber.child,!0,ip,t,void 0,void 0);for(var n=t.length-1;0<=n&&!Mv(t[n],e);n--);};function ip(e,t){return t.push(e),!1}At.prototype.blur=function(){var e=po(this._fragmentFiber);e!==null&&(e=Me(e),e=_i(e).activeElement,e!==null&&yt(this._fragmentFiber.child,!1,qx,e,void 0,void 0))};function qx(e,t){return e.tag===6?!1:(e=Me(e),e===t||e.contains(t)?(t.blur(),!0):!1)}At.prototype.observeUsing=function(e){this._observers===null&&(this._observers=new Set),this._observers.add(e),yt(this._fragmentFiber.child,!1,jx,e,void 0,void 0)};function jx(e,t){return e.tag===6||(e=Me(e),t.observe(e)),!1}At.prototype.unobserveUsing=function(e){var t=this._observers;if(t!==null&&t.has(e)){t.delete(e),yt(this._fragmentFiber.child,!1,Fx,e,void 0,void 0);for(var n=t=0;n<Qt.length;n++){var a=Qt[n];a.fragmentInstance===this&&a.observer===e?e.unobserve(a.instance):Qt[t++]=a}Qt.length=t}};function Fx(e,t){return e.tag===6||(e=Me(e),t.unobserve(e)),!1}var Qt=[],ed=!1;function Xx(e,t,n){Qt.push({fragmentInstance:e,observer:t,instance:n}),ed||(ed=!0,o_(function(){ed=!1;var a=Qt;Qt=[];for(var o=0;o<a.length;o++){var l=a[o];l.observer.unobserve(l.instance)}}))}At.prototype.getClientRects=function(){var e=[];return yt(this._fragmentFiber.child,!1,Qx,e,void 0,void 0),e};function Qx(e,t){if(e.tag===6){e=e.stateNode;var n=e.ownerDocument.createRange();n.selectNodeContents(e),t.push.apply(t,n.getClientRects())}else e=Me(e),t.push.apply(t,e.getClientRects());return!1}At.prototype.getRootNode=function(e){var t=po(this._fragmentFiber);return t===null?this:Me(t).getRootNode(e)};At.prototype.compareDocumentPosition=function(e){var t=po(this._fragmentFiber);if(t===null)return Node.DOCUMENT_POSITION_DISCONNECTED;var n=[];yt(this._fragmentFiber.child,!1,ip,n,void 0,void 0);var a=Me(t);if(n.length===0){if(n=a,my(this._fragmentFiber)){e:{for(t=this._fragmentFiber.return;t!==null;){if(t.tag===4){t=t.stateNode.containerInfo;break e}if(t.tag===3||t.tag===5||t.tag===27)break;t=t.return}t=null}t!=null&&(n=t)}t=this._fragmentFiber;var o=a=n.compareDocumentPosition(e);return n===e?o=Node.DOCUMENT_POSITION_CONTAINS:a&Node.DOCUMENT_POSITION_CONTAINED_BY&&(n=nh(t)[1],n===null?o=Node.DOCUMENT_POSITION_PRECEDING:(e=Me(n).compareDocumentPosition(e),o=e===0||e&Node.DOCUMENT_POSITION_FOLLOWING?Node.DOCUMENT_POSITION_FOLLOWING:Node.DOCUMENT_POSITION_PRECEDING)),o|=Node.DOCUMENT_POSITION_IMPLEMENTATION_SPECIFIC}t=Me(n[0]),o=Me(n[n.length-1]);var l=my(this._fragmentFiber)?t.parentElement:a;if(l==null)return Node.DOCUMENT_POSITION_DISCONNECTED;a=l.compareDocumentPosition(t)&Node.DOCUMENT_POSITION_CONTAINED_BY,l=l.compareDocumentPosition(o)&Node.DOCUMENT_POSITION_CONTAINED_BY;var i=t.compareDocumentPosition(e),r=o.compareDocumentPosition(e),s=i&Node.DOCUMENT_POSITION_CONTAINED_BY||r&Node.DOCUMENT_POSITION_CONTAINED_BY;return r=a&&l&&i&Node.DOCUMENT_POSITION_FOLLOWING&&r&Node.DOCUMENT_POSITION_PRECEDING,t=a&&t===e||l&&o===e||s||r?Node.DOCUMENT_POSITION_CONTAINED_BY:!a&&t===e||!l&&o===e?Node.DOCUMENT_POSITION_IMPLEMENTATION_SPECIFIC:i,t&Node.DOCUMENT_POSITION_DISCONNECTED||t&Node.DOCUMENT_POSITION_IMPLEMENTATION_SPECIFIC||Zx(t,this._fragmentFiber,n[0],n[n.length-1],e)?t:Node.DOCUMENT_POSITION_IMPLEMENTATION_SPECIFIC};function Zx(e,t,n,a,o){var l=Za(o);if(e&Node.DOCUMENT_POSITION_CONTAINED_BY){if(n=!!l)e:{for(;l!==null;){if(l.tag===7&&(l===t||l.alternate===t)){n=!0;break e}l=l.return}n=!1}return n}if(e&Node.DOCUMENT_POSITION_CONTAINS){if(l===null)return l=o.ownerDocument,o===l||o===l.documentElement||o===l.body;e:{for(l=t,t=po(t);l!==null;){if(!(l.tag!==5&&l.tag!==3&&l.tag!==27||l!==t&&l.alternate!==t)){l=!0;break e}l=l.return}l=!1}return l}return e&Node.DOCUMENT_POSITION_PRECEDING?((t=!!l)&&!(t=l===n)&&(t=ad(n,l,yy),t===null?t=!1:(yt(t,!0,x1,l,n),l=Io,Io=null,t=l!==null)),t):e&Node.DOCUMENT_POSITION_FOLLOWING?((t=!!l)&&!(t=l===a)&&(t=ad(a,l,yy),t===null?t=!1:(yt(t,!0,_1,l,a),l=Io,nd=Io=null,t=l!==null)),t):!1}function Bg(e,t){var n=e.ownerDocument.createRange();n.selectNodeContents(e),e=n.getBoundingClientRect(),window.scrollTo(window.scrollX+e.left,t?window.scrollY+e.top:window.scrollY+e.bottom-window.innerHeight)}At.prototype.scrollIntoView=function(e){if(typeof e=="object")throw Error(k(566));var t=[];yt(this._fragmentFiber.child,!1,ip,t,void 0,void 0);var n=e!==!1;if(t.length===0){var a=nh(this._fragmentFiber);if(a=n?a[1]||a[0]||po(this._fragmentFiber):a[0]||a[1],a===null)return;if(a.tag===6){e=Me(a),Bg(e,n);return}if(a=Me(a),a.nodeType!==9){if(a.nodeType===11){n="host"in a?a.host:null,n!==null&&n.scrollIntoView(e);return}a.scrollIntoView(e)}}for(a=n?t.length-1:0;a!==(n?-1:t.length);){var o=t[a];o.tag===6?(o=Me(o),Bg(o,n)):Me(o).scrollIntoView(e),a+=n?-1:1}};function Jx(e,t){return e=Me(e),Yv(e,t),!1}function Yv(e,t){e.reactFragments==null&&(e.reactFragments=new Set),e.reactFragments.add(t)}function Bv(e,t){var n=t._eventListeners;if(n!==null)for(var a=0;a<n.length;a++){var o=n[a];e.addEventListener(o.type,o.attachedListener,ml(o.optionsOrUseCapture))}e.nodeType!==3&&(n=t._observers,n!==null&&n.forEach(function(l){for(var i=0,r=0;r<Qt.length;r++){var s=Qt[r];(s.fragmentInstance!==t||s.observer!==l||s.instance!==e)&&(Qt[i++]=s)}Qt.length=i,l.observe(e)}),Yv(e,t))}function $x(e,t){var n=t._eventListeners;if(n!==null)for(var a=0;a<n.length;a++){var o=n[a];e.removeEventListener(o.type,o.attachedListener,ml(o.optionsOrUseCapture))}e.nodeType!==3&&(n=t._observers,n!==null&&n.forEach(function(l){typeof l.rootMargin=="string"?Xx(t,l,e):l.unobserve(e)}),e.reactFragments!=null&&e.reactFragments.delete(t))}function sf(e){var t=e.firstChild;for(t&&t.nodeType===10&&(t=t.nextSibling);t;){var n=t;switch(t=t.nextSibling,n.nodeName){case"HTML":case"HEAD":case"BODY":sf(n),xs(n);continue;case"SCRIPT":case"STYLE":continue;case"LINK":if(n.rel.toLowerCase()==="stylesheet")continue}e.removeChild(n)}}function e_(e,t,n,a){for(;e.nodeType===1;){var o=n;if(e.nodeName.toLowerCase()!==t.toLowerCase()){if(!a&&(e.nodeName!=="INPUT"||e.type!=="hidden"))break}else if(a){if(!e[Hi])switch(t){case"meta":if(!e.hasAttribute("itemprop"))break;return e;case"link":if(l=e.getAttribute("rel"),l==="stylesheet"&&e.hasAttribute("data-precedence"))break;if(l!==o.rel||e.getAttribute("href")!==(o.href==null||o.href===""?null:o.href)||e.getAttribute("crossorigin")!==(o.crossOrigin==null?null:o.crossOrigin)||e.getAttribute("title")!==(o.title==null?null:o.title))break;return e;case"style":if(e.hasAttribute("data-precedence"))break;return e;case"script":if(l=e.getAttribute("src"),(l!==(o.src==null?null:o.src)||e.getAttribute("type")!==(o.type==null?null:o.type)||e.getAttribute("crossorigin")!==(o.crossOrigin==null?null:o.crossOrigin))&&l&&e.hasAttribute("async")&&!e.hasAttribute("itemprop"))break;return e;default:return e}}else if(t==="input"&&e.type==="hidden"){var l=o.name==null?null:""+o.name;if(o.type==="hidden"&&e.getAttribute("name")===l)return e}else return e;if(e=Kt(e.nextSibling),e===null)break}return null}function t_(e,t,n){if(t==="")return null;for(;e.nodeType!==3;)if((e.nodeType!==1||e.nodeName!=="INPUT"||e.type!=="hidden")&&!n||(e=Kt(e.nextSibling),e===null))return null;return e}function Hv(e,t){for(;e.nodeType!==8;)if((e.nodeType!==1||e.nodeName!=="INPUT"||e.type!=="hidden")&&!t||(e=Kt(e.nextSibling),e===null))return null;return e}function cf(e){return e.data==="$?"||e.data==="$~"}function rp(e){return e.data==="$!"||e.data==="$?"&&e.ownerDocument.readyState!=="loading"}function n_(e,t){var n=e.ownerDocument;if(e.data==="$~")e._reactRetry=t;else if(e.data!=="$?"||n.readyState!=="loading")t();else{var a=function(){t(),n.removeEventListener("DOMContentLoaded",a)};n.addEventListener("DOMContentLoaded",a),e._reactRetry=a}}function Kt(e){for(;e!=null;e=e.nextSibling){var t=e.nodeType;if(t===1||t===3)break;if(t===8){if(t=e.data,t==="$"||t==="$!"||t==="$?"||t==="$~"||t==="&"||t==="F!"||t==="F")break;if(t==="/$"||t==="/&")return null}}return e}var uf=null;function Hg(e){e=e.nextSibling;for(var t=0;e;){if(e.nodeType===8){var n=e.data;if(n==="/$"||n==="/&"){if(t===0)return Kt(e.nextSibling);t--}else n!=="$"&&n!=="$!"&&n!=="$?"&&n!=="$~"&&n!=="&"||t++}e=e.nextSibling}return null}function Ig(e){e=e.previousSibling;for(var t=0;e;){if(e.nodeType===8){var n=e.data;if(n==="$"||n==="$!"||n==="$?"||n==="$~"||n==="&"){if(t===0)return e;t--}else n!=="/$"&&n!=="/&"||t++}e=e.previousSibling}return null}function a_(e,t){function n(){a=!0}if(e.ownerDocument.activeElement===e)return!0;var a=!1;try{e.ownerDocument.addEventListener("focus",n,!0),(e.focus||HTMLElement.prototype.focus).call(e,t)}finally{e.ownerDocument.removeEventListener("focus",n,!0)}return a}function o_(e){Ng(function(){Ng(function(t){return e(t)})})}function Iv(e,t,n){switch(t=_i(n),e){case"html":if(e=t.documentElement,!e)throw Error(k(452));return e;case"head":if(e=t.head,!e)throw Error(k(453));return e;case"body":if(e=t.body,!e)throw Error(k(454));return e;default:throw Error(k(451))}}function zv(e,t,n){for(var a in n){var o=n[a];n.hasOwnProperty(a)&&o!=null&&ae(e,t,a,null,Dx,o)}n.dangerouslySetInnerHTML!=null&&(e.textContent=""),e.onclick===hn&&(e.onclick=null),xs(e)}function td(e){for(var t=e.attributes;t.length;)e.removeAttributeNode(t[0]);xs(e)}var Gt=new Map,zg=new Set;function Ai(e){if(typeof e.getRootNode=="function"){var t=e.getRootNode();if(t.nodeType===9||t.nodeType===11)return t}return e.nodeType===9?e:e.ownerDocument}var Xn=J.d;J.d={f:l_,r:i_,D:r_,C:s_,L:c_,m:u_,X:f_,S:d_,M:p_};function l_(){var e=Xn.f(),t=Us();return e||t}function i_(e){var t=bl(e);t!==null&&t.tag===5&&t.type==="form"?TS(t):Xn.r(e)}var Rl=typeof document>"u"?null:document;function Pv(e,t,n){var a=Rl;if(a&&typeof t=="string"&&t){var o=zt(t);o=\'link[rel="\'+e+\'"][href="\'+o+\'"]\',typeof n=="string"&&(o+=\'[crossorigin="\'+n+\'"]\'),zg.has(o)||(zg.add(o),e={rel:e,crossOrigin:n,href:t},a.querySelector(o)===null&&(t=a.createElement("link"),Qe(t,"link",e),Ue(t),a.head.appendChild(t)))}}function r_(e){Xn.D(e),Pv("dns-prefetch",e,null)}function s_(e,t){Xn.C(e,t),Pv("preconnect",e,t)}function c_(e,t,n){Xn.L(e,t,n);var a=Rl;if(a&&e&&t){var o=\'link[rel="preload"][as="\'+zt(t)+\'"]\';t==="image"&&n&&n.imageSrcSet?(o+=\'[imagesrcset="\'+zt(n.imageSrcSet)+\'"]\',typeof n.imageSizes=="string"&&(o+=\'[imagesizes="\'+zt(n.imageSizes)+\'"]\')):o+=\'[href="\'+zt(e)+\'"]\';var l=o;switch(t){case"style":l=yl(e);break;case"script":l=Cl(e)}if(!(Gt.has(l)||(e=ue({rel:"preload",href:t==="image"&&n&&n.imageSrcSet?void 0:e,as:t},n),Gt.set(l,e),a.querySelector(o)!==null||t==="style"&&a.querySelector(Gi(l))||t==="script"&&a.querySelector(Vi(l))))){var i=a.createElement("link");Qe(i,"link",e),t==="style"&&(i[ts]=!0,i.onload=i.onerror=function(){yh(i)}),Ue(i),a.head.appendChild(i)}}}function u_(e,t){Xn.m(e,t);var n=Rl;if(n&&e){var a=t&&typeof t.as=="string"?t.as:"script",o=\'link[rel="modulepreload"][as="\'+zt(a)+\'"][href="\'+zt(e)+\'"]\',l=o;switch(a){case"audioworklet":case"paintworklet":case"serviceworker":case"sharedworker":case"worker":case"script":l=Cl(e)}if(!Gt.has(l)&&(e=ue({rel:"modulepreload",href:e},t),Gt.set(l,e),n.querySelector(o)===null)){switch(a){case"audioworklet":case"paintworklet":case"serviceworker":case"sharedworker":case"worker":case"script":if(n.querySelector(Vi(l)))return}a=n.createElement("link"),Qe(a,"link",e),Ue(a),n.head.appendChild(a)}}}function d_(e,t,n){Xn.S(e,t,n);var a=Rl;if(a&&e){var o=Qo(a).hoistableStyles,l=yl(e);t=t||"default";var i=o.get(l);if(!i){var r={loading:0,preload:null};if(i=a.querySelector(Gi(l)))r.loading=5;else{e=ue({rel:"stylesheet",href:e,"data-precedence":t},n),(n=Gt.get(l))&&sp(e,n);var s=i=a.createElement("link");Ue(s),Qe(s,"link",e),s._p=new Promise(function(c,d){s.onload=c,s.onerror=d}),s.addEventListener("load",function(){r.loading|=1}),s.addEventListener("error",function(){r.loading|=2}),r.loading|=4,qr(i,t,a)}i={type:"stylesheet",instance:i,count:1,state:r},o.set(l,i)}}}function f_(e,t){Xn.X(e,t);var n=Rl;if(n&&e){var a=Qo(n).hoistableScripts,o=Cl(e),l=a.get(o);l||(l=n.querySelector(Vi(o)),l||(e=ue({src:e,async:!0},t),(t=Gt.get(o))&&cp(e,t),l=n.createElement("script"),Ue(l),Qe(l,"link",e),n.head.appendChild(l)),l={type:"script",instance:l,count:1,state:null},a.set(o,l))}}function p_(e,t){Xn.M(e,t);var n=Rl;if(n&&e){var a=Qo(n).hoistableScripts,o=Cl(e),l=a.get(o);l||(l=n.querySelector(Vi(o)),l||(e=ue({src:e,async:!0,type:"module"},t),(t=Gt.get(o))&&cp(e,t),l=n.createElement("script"),Ue(l),Qe(l,"link",e),n.head.appendChild(l)),l={type:"script",instance:l,count:1,state:null},a.set(o,l))}}function Pg(e,t,n,a){var o=(o=Ea.current)?Ai(o):null;if(!o)throw Error(k(446));switch(e){case"meta":case"title":return null;case"style":return typeof n.precedence=="string"&&typeof n.href=="string"?(n=yl(n.href),t=Qo(o).hoistableStyles,a=t.get(n),a||(a={type:"style",instance:null,count:0,state:null},t.set(n,a)),a):{type:"void",instance:null,count:0,state:null};case"link":if(n.rel==="stylesheet"&&typeof n.href=="string"&&typeof n.precedence=="string"){e=yl(n.href);var l=Qo(o).hoistableStyles,i=l.get(e);if(i||(o=o.ownerDocument||o,i={type:"stylesheet",instance:null,count:0,state:{loading:0,preload:null}},l.set(e,i),(l=o.querySelector(Gi(e)))?l._p||(i.instance=l,i.state.loading=5):(l=Gt.get(e),l||(l={rel:"preload",as:"style",href:n.href,crossOrigin:n.crossOrigin,integrity:n.integrity,media:n.media,hrefLang:n.hrefLang,referrerPolicy:n.referrerPolicy},Gt.set(e,l)),m_(o,e,l,i.state))),t&&a===null)throw Error(k(528,""));return i}if(t&&a!==null)throw Error(k(529,""));return null;case"script":return t=n.async,n=n.src,typeof n=="string"&&t&&typeof t!="function"&&typeof t!="symbol"?(n=Cl(n),t=Qo(o).hoistableScripts,a=t.get(n),a||(a={type:"script",instance:null,count:0,state:null},t.set(n,a)),a):{type:"void",instance:null,count:0,state:null};default:throw Error(k(444,e))}}function yl(e){return\'href="\'+zt(e)+\'"\'}function Gi(e){return\'link[rel="stylesheet"][\'+e+"]"}function Uv(e){return ue({},e,{"data-precedence":e.precedence,precedence:null})}function m_(e,t,n,a){if(t=e.querySelector(\'link[rel="preload"][as="style"][\'+t+"]")){if(t[ts]!==!0){a.loading=1;return}}else t=e.createElement("link"),t[ts]=!0,t.onload=t.onerror=yh.bind(null,t),Qe(t,"link",n),Ue(t),e.head.appendChild(t);a.preload=t,t.addEventListener("load",function(){return a.loading|=1}),t.addEventListener("error",function(){return a.loading|=2})}function Cl(e){return\'[src="\'+zt(e)+\'"]\'}function Vi(e){return"script[async]"+e}function Ug(e,t,n){if(t.count++,t.instance===null)switch(t.type){case"style":var a=e.querySelector(\'style[data-href~="\'+zt(n.href)+\'"]\');if(a)return t.instance=a,Ue(a),a;var o=ue({},n,{"data-href":n.href,"data-precedence":n.precedence,href:null,precedence:null});return a=(e.ownerDocument||e).createElement("style"),Ue(a),Qe(a,"style",o),qr(a,n.precedence,e),t.instance=a;case"stylesheet":o=yl(n.href);var l=e.querySelector(Gi(o));if(l)return t.state.loading|=4,t.instance=l,Ue(l),l;a=Uv(n),(o=Gt.get(o))&&sp(a,o),l=(e.ownerDocument||e).createElement("link"),Ue(l);var i=l;return i._p=new Promise(function(r,s){i.onload=r,i.onerror=s}),Qe(l,"link",a),t.state.loading|=4,qr(l,n.precedence,e),t.instance=l;case"script":return l=Cl(n.src),(o=e.querySelector(Vi(l)))?(t.instance=o,Ue(o),o):(a=n,(o=Gt.get(l))&&(a=ue({},n),cp(a,o)),e=e.ownerDocument||e,o=e.createElement("script"),Ue(o),Qe(o,"link",a),e.head.appendChild(o),t.instance=o);case"void":return null;default:throw Error(k(443,t.type))}else t.type==="stylesheet"&&(t.state.loading&4)===0&&(a=t.instance,t.state.loading|=4,qr(a,n.precedence,e));return t.instance}function qr(e,t,n){for(var a=n.querySelectorAll(\'link[rel="stylesheet"][data-precedence],style[data-precedence]\'),o=a.length?a[a.length-1]:null,l=o,i=0;i<a.length;i++){var r=a[i];if(r.dataset.precedence===t)l=r;else if(l!==o)break}l?l.parentNode.insertBefore(e,l.nextSibling):(t=n.nodeType===9?n.head:n,t.insertBefore(e,t.firstChild))}function sp(e,t){e.crossOrigin==null&&(e.crossOrigin=t.crossOrigin),e.referrerPolicy==null&&(e.referrerPolicy=t.referrerPolicy),e.title==null&&(e.title=t.title)}function cp(e,t){e.crossOrigin==null&&(e.crossOrigin=t.crossOrigin),e.referrerPolicy==null&&(e.referrerPolicy=t.referrerPolicy),e.integrity==null&&(e.integrity=t.integrity)}var jr=null;function Kg(e,t,n){if(jr===null){var a=new Map,o=jr=new Map;o.set(n,a)}else o=jr,a=o.get(n),a||(a=new Map,o.set(n,a));if(a.has(e))return a;for(a.set(e,null),n=n.getElementsByTagName(e),o=0;o<n.length;o++){var l=n[o];if(!(l[Hi]||l[qe]||e==="link"&&l.getAttribute("rel")==="stylesheet")&&l.namespaceURI!=="http://www.w3.org/2000/svg"){var i=l.getAttribute(t)||"";i=e+i;var r=a.get(i);r?r.push(l):a.set(i,[l])}}return a}function df(e,t,n){e=e.ownerDocument||e,e.head.insertBefore(n,t==="title"?e.querySelector("head > title"):null)}function y_(e,t,n){if(n===1||t.itemProp!=null)return!1;switch(e){case"meta":case"title":return!0;case"style":if(typeof t.precedence!="string"||typeof t.href!="string"||t.href==="")break;return!0;case"link":if(typeof t.rel!="string"||typeof t.href!="string"||t.href===""||t.onLoad||t.onError)break;return t.rel==="stylesheet"?(e=t.disabled,typeof t.precedence=="string"&&e==null):!0;case"script":if(t.async&&typeof t.async!="function"&&typeof t.async!="symbol"&&!t.onLoad&&!t.onError&&t.src&&typeof t.src=="string")return!0}return!1}function Gg(e,t){return e==="img"&&t.src!=null&&t.src!==""&&t.onLoad==null&&t.loading!=="lazy"}function Kv(e){return!(e.type==="stylesheet"&&(e.state.loading&3)===0)}function Gv(e){return(e.width||100)*(e.height||100)*(typeof devicePixelRatio=="number"?devicePixelRatio:1)*.25}function Vg(e,t){typeof t.decode=="function"&&(e.imgCount++,t.complete||(e.imgBytes+=Gv(t),e.suspenseyImages.push(t)),e=S_.bind(e),t.decode().then(e,e))}function g_(e,t,n,a){if(n.type==="stylesheet"&&(typeof a.media!="string"||matchMedia(a.media).matches!==!1)&&(n.state.loading&4)===0){if(n.instance===null){var o=yl(a.href),l=t.querySelector(Gi(o));if(l){t=l._p,t!==null&&typeof t=="object"&&typeof t.then=="function"&&(e.count++,e=Li.bind(e),t.then(e,e)),n.state.loading|=4,n.instance=l,Ue(l);return}l=t.ownerDocument||t,a=Uv(a),(o=Gt.get(o))&&sp(a,o),l=l.createElement("link"),Ue(l);var i=l;i._p=new Promise(function(r,s){i.onload=r,i.onerror=s}),Qe(l,"link",a),n.instance=l}e.stylesheets===null&&(e.stylesheets=new Map),e.stylesheets.set(n,t),(t=n.state.preload)&&(n.state.loading&3)===0&&(e.count++,n=Li.bind(e),t.addEventListener("load",n),t.addEventListener("error",n))}}var Fr=0;function h_(e,t){return e.stylesheets&&e.count===0&&Xr(e,e.stylesheets),0<e.count||0<e.imgCount?function(n){var a=setTimeout(function(){if(e.stylesheets&&Xr(e,e.stylesheets),e.unsuspend){var l=e.unsuspend;e.unsuspend=null,l()}},6e4+t);0<e.imgBytes&&Fr===0&&(Fr=62500*Yx());var o=setTimeout(function(){if(e.waitingForImages=!1,e.count===0&&(e.stylesheets&&Xr(e,e.stylesheets),e.unsuspend)){var l=e.unsuspend;e.unsuspend=null,l()}},(e.imgBytes>Fr?50:800)+t);return e.unsuspend=n,function(){e.unsuspend=null,clearTimeout(a),clearTimeout(o)}}:null}function Vv(e){if(e.count===0&&(e.imgCount===0||!e.waitingForImages)){if(e.stylesheets)Xr(e,e.stylesheets);else if(e.unsuspend){var t=e.unsuspend;e.unsuspend=null,t()}}}function Li(){this.count--,Vv(this)}function S_(){this.imgCount--,Vv(this)}var Rs=null;function Xr(e,t){e.stylesheets=null,e.unsuspend!==null&&(e.count++,Rs=new Map,t.forEach(v_,e),Rs=null,Li.call(e))}function v_(e,t){if(!(t.state.loading&4)){var n=Rs.get(e);if(n)var a=n.get(null);else{n=new Map,Rs.set(e,n);for(var o=e.querySelectorAll("link[data-precedence],style[data-precedence]"),l=0;l<o.length;l++){var i=o[l];(i.nodeName==="LINK"||i.getAttribute("media")!=="not all")&&(n.set(i.dataset.precedence,i),a=i)}a&&n.set(null,a)}o=t.instance,i=o.getAttribute("data-precedence"),l=n.get(i)||a,l===a&&n.set(null,o),n.set(i,o),this.count++,a=Li.bind(this),o.addEventListener("load",a),o.addEventListener("error",a),l?l.parentNode.insertBefore(o,l.nextSibling):(e=e.nodeType===9?e.head:e,e.insertBefore(o,e.firstChild)),t.state.loading|=4}}var gl={$$typeof:gn,Provider:null,Consumer:null,_currentValue:$a,_currentValue2:$a,_threadCount:0};function b_(e,t,n,a,o,l,i,r,s){this.tag=1,this.containerInfo=e,this.pingCache=this.current=this.pendingChildren=null,this.timeoutHandle=-1,this.callbackNode=this.next=this.pendingContext=this.context=this.cancelPendingCommit=null,this.callbackPriority=0,this.expirationTimes=Au(-1),this.entangledLanes=this.shellSuspendCounter=this.errorRecoveryDisabledLanes=this.expiredLanes=this.warmLanes=this.pingedLanes=this.suspendedLanes=this.pendingLanes=0,this.entanglements=Au(0),this.hiddenUpdates=Au(null),this.identifierPrefix=a,this.onUncaughtError=o,this.onCaughtError=l,this.onRecoverableError=i,this.pooledCache=null,this.pooledCacheLanes=0,this.formState=s,this.transitionTypes=null,this.incompleteTransitions=new Map}function Wv(e,t,n,a,o,l,i,r,s,c,d,m){return e=new b_(e,t,n,i,s,c,d,m,r),t=1,l===!0&&(t|=24),l=pt(3,null,null,t),e.current=l,l.stateNode=e,t=Af(),t.refCount++,e.pooledCache=t,t.refCount++,l.memoizedState={element:a,isDehydrated:n,cache:t},Nf(l),e}function qv(e){return e?(e=qo,e):qo}function jv(e,t,n,a,o,l){o=qv(o),a.context===null?a.context=o:a.pendingContext=o,a=Ra(t),a.payload={element:n},l=l===void 0?null:l,l!==null&&(a.callback=l),n=Ca(e,a,t),n!==null&&(mt(n,e,t),si(n,e,t))}function Wg(e,t){if(e=e.memoizedState,e!==null&&e.dehydrated!==null){var n=e.retryLane;e.retryLane=n!==0&&n<t?n:t}}function up(e,t){Wg(e,t),(e=e.alternate)&&Wg(e,t)}function Fv(e){if(e.tag===13||e.tag===31){var t=go(e,67108864);t!==null&&mt(t,e,67108864),up(e,67108864)}}function qg(e){if(e.tag===13||e.tag===31){var t=xt();t=hf(t);var n=go(e,t);n!==null&&mt(n,e,t),up(e,t)}}var hl=!0;function k_(e,t,n,a){var o=Y.T;Y.T=null;var l=J.p;try{J.p=2,dp(e,t,n,a)}finally{J.p=l,Y.T=o}}function E_(e,t,n,a){var o=Y.T;Y.T=null;var l=J.p;try{J.p=8,dp(e,t,n,a)}finally{J.p=l,Y.T=o}}function dp(e,t,n,a){if(hl){var o=ff(a);if(o===null)Ju(e,t,a,Cs,n),jg(e,a);else if(R_(o,e,t,n,a))a.stopPropagation();else if(jg(e,a),t&4&&-1<T_.indexOf(e)){for(;o!==null;){var l=bl(o);if(l!==null)switch(l.tag){case 3:if(l=l.stateNode,l.current.memoizedState.isDehydrated){var i=Fa(l.pendingLanes);if(i!==0){var r=l;for(r.pendingLanes|=2,r.entangledLanes|=2;i;){var s=1<<31-wt(i);r.entanglements[1]|=s,i&=~s}Rn(l),(Z&6)===0&&(vs=Rt()+500,Ki(0,!1))}}break;case 31:case 13:r=go(l,2),r!==null&&mt(r,l,2),Us(),up(l,2)}if(l=ff(a),l===null&&Ju(e,t,a,Cs,n),l===o)break;o=l}o!==null&&a.stopPropagation()}else Ju(e,t,a,null,n)}}function ff(e){return e=bf(e),fp(e)}var Cs=null;function fp(e){if(Cs=null,e=Za(e),e!==null){var t=Di(e);if(t===null)e=null;else{var n=t.tag;if(n===13){if(e=$g(t),e!==null)return e;e=null}else if(n===31){if(e=eh(t),e!==null)return e;e=null}else if(n===3){if(t.stateNode.current.memoizedState.isDehydrated)return t.tag===3?t.stateNode.containerInfo:null;e=null}else t!==e&&(e=null)}}return Cs=e,null}function Xv(e){switch(e){case"beforetoggle":case"cancel":case"click":case"close":case"contextmenu":case"copy":case"cut":case"auxclick":case"dblclick":case"dragend":case"dragstart":case"drop":case"focusin":case"focusout":case"input":case"invalid":case"keydown":case"keypress":case"keyup":case"mousedown":case"mouseup":case"paste":case"pause":case"play":case"pointercancel":case"pointerdown":case"pointerup":case"ratechange":case"reset":case"seeked":case"submit":case"toggle":case"touchcancel":case"touchend":case"touchstart":case"volumechange":case"change":case"selectionchange":case"textInput":case"compositionstart":case"compositionend":case"compositionupdate":case"beforeblur":case"afterblur":case"beforeinput":case"blur":case"fullscreenchange":case"fullscreenerror":case"focus":case"hashchange":case"popstate":case"select":case"selectstart":return 2;case"drag":case"dragenter":case"dragexit":case"dragleave":case"dragover":case"mousemove":case"mouseout":case"mouseover":case"pointermove":case"pointerout":case"pointerover":case"resize":case"scroll":case"touchmove":case"wheel":case"mouseenter":case"mouseleave":case"pointerenter":case"pointerleave":return 8;case"message":switch(H1()){case ih:return 2;case rh:return 8;case es:case I1:return 32;case sh:return 268435456;default:return 32}default:return 32}}var pf=!1,Aa=null,La=null,Oa=null,Oi=new Map,Ni=new Map,ya=[],T_="mousedown mouseup touchcancel touchend touchstart auxclick dblclick pointercancel pointerdown pointerup dragend dragstart drop compositionend compositionstart keydown keypress keyup input textInput copy cut paste click change contextmenu reset".split(" ");function jg(e,t){switch(e){case"focusin":case"focusout":Aa=null;break;case"dragenter":case"dragleave":La=null;break;case"mouseover":case"mouseout":Oa=null;break;case"pointerover":case"pointerout":Oi.delete(t.pointerId);break;case"gotpointercapture":case"lostpointercapture":Ni.delete(t.pointerId)}}function Zl(e,t,n,a,o,l){return e===null||e.nativeEvent!==l?(e={blockedOn:t,domEventName:n,eventSystemFlags:a,nativeEvent:l,targetContainers:[o]},t!==null&&(t=bl(t),t!==null&&Fv(t)),e):(e.eventSystemFlags|=a,t=e.targetContainers,o!==null&&t.indexOf(o)===-1&&t.push(o),e)}function R_(e,t,n,a,o){switch(t){case"focusin":return Aa=Zl(Aa,e,t,n,a,o),!0;case"dragenter":return La=Zl(La,e,t,n,a,o),!0;case"mouseover":return Oa=Zl(Oa,e,t,n,a,o),!0;case"pointerover":var l=o.pointerId;return Oi.set(l,Zl(Oi.get(l)||null,e,t,n,a,o)),!0;case"gotpointercapture":return l=o.pointerId,Ni.set(l,Zl(Ni.get(l)||null,e,t,n,a,o)),!0}return!1}function Qv(e){var t=Za(e.target);if(t!==null){var n=Di(t);if(n!==null){if(t=n.tag,t===13){if(t=$g(n),t!==null){e.blockedOn=t,vy(e.priority,function(){qg(n)});return}}else if(t===31){if(t=eh(n),t!==null){e.blockedOn=t,vy(e.priority,function(){qg(n)});return}}else if(t===3&&n.stateNode.current.memoizedState.isDehydrated){e.blockedOn=n.tag===3?n.stateNode.containerInfo:null;return}}}e.blockedOn=null}function Qr(e){if(e.blockedOn!==null)return!1;for(var t=e.targetContainers;0<t.length;){var n=ff(e.nativeEvent);if(n===null){n=e.nativeEvent;var a=new n.constructor(n.type,n);yd=a,n.target.dispatchEvent(a),yd=null}else return t=bl(n),t!==null&&Fv(t),e.blockedOn=n,!1;t.shift()}return!0}function Fg(e,t,n){Qr(e)&&n.delete(t)}function C_(){pf=!1,Aa!==null&&Qr(Aa)&&(Aa=null),La!==null&&Qr(La)&&(La=null),Oa!==null&&Qr(Oa)&&(Oa=null),Oi.forEach(Fg),Ni.forEach(Fg)}function Lr(e,t){e.blockedOn===t&&(e.blockedOn=null,pf||(pf=!0,Ye.unstable_scheduleCallback(Ye.unstable_NormalPriority,C_)))}var Or=null;function Xg(e){Or!==e&&(Or=e,Ye.unstable_scheduleCallback(Ye.unstable_NormalPriority,function(){Or===e&&(Or=null);for(var t=0;t<e.length;t+=3){var n=e[t],a=e[t+1],o=e[t+2];if(typeof a!="function"){if(fp(a||n)===null)continue;break}var l=bl(n);l!==null&&(e.splice(t,3),t-=3,Od(l,{pending:!0,data:o,method:n.method,action:a},a,o))}}))}function Sl(e){function t(s){return Lr(s,e)}Aa!==null&&Lr(Aa,e),La!==null&&Lr(La,e),Oa!==null&&Lr(Oa,e),Oi.forEach(t),Ni.forEach(t);for(var n=0;n<ya.length;n++){var a=ya[n];a.blockedOn===e&&(a.blockedOn=null)}for(;0<ya.length&&(n=ya[0],n.blockedOn===null);)Qv(n),n.blockedOn===null&&ya.shift();if(n=(e.ownerDocument||e).$$reactFormReplay,n!=null)for(a=0;a<n.length;a+=3){var o=n[a],l=n[a+1],i=o[gt]||null;if(typeof l=="function")i||Xg(n);else if(i){var r=null;if(l&&l.hasAttribute("formAction")){if(o=l,i=l[gt]||null)r=i.formAction;else if(fp(o)!==null)continue}else r=i.action;typeof r=="function"?n[a+1]=r:(n.splice(a,3),a-=3),Xg(n)}}}function Zv(){function e(l){l.canIntercept&&l.info==="react-transition"&&l.intercept({handler:function(){return new Promise(function(i){return o=i})},focusReset:"manual",scroll:"manual"})}function t(){o!==null&&(o(),o=null),a||setTimeout(n,20)}function n(){if(!a&&!navigation.transition){var l=navigation.currentEntry;l&&l.url!=null&&navigation.navigate(l.url,{state:l.getState(),info:"react-transition",history:"replace"})}}if(typeof navigation=="object"){var a=!1,o=null;return navigation.addEventListener("navigate",e),navigation.addEventListener("navigatesuccess",t),navigation.addEventListener("navigateerror",t),setTimeout(n,100),function(){a=!0,navigation.removeEventListener("navigate",e),navigation.removeEventListener("navigatesuccess",t),navigation.removeEventListener("navigateerror",t),o!==null&&(o(),o=null)}}}function pp(e){this._internalRoot=e}Vs.prototype.render=pp.prototype.render=function(e){var t=this._internalRoot;if(t===null)throw Error(k(409));var n=t.current,a=xt();jv(n,a,e,t,null,null)};Vs.prototype.unmount=pp.prototype.unmount=function(){var e=this._internalRoot;if(e!==null){this._internalRoot=null;var t=e.containerInfo;jv(e.current,2,null,e,null,null),Us(),t[vl]=null}};function Vs(e){this._internalRoot=e}Vs.prototype.unstable_scheduleHydration=function(e){if(e){var t=mh();e={blockedOn:null,target:e,priority:t};for(var n=0;n<ya.length&&t!==0&&t<ya[n].priority;n++);ya.splice(n,0,e),n===0&&Qv(e)}};var Qg=Zg.version;if(Qg!=="19.3.1")throw Error(k(527,Qg,"19.3.1"));J.findDOMNode=function(e){var t=e._reactInternals;if(t===void 0)throw typeof e.render=="function"?Error(k(188)):(e=Object.keys(e).join(","),Error(k(268,e)));return e=w1(t),e=e!==null?th(e):null,e=e===null?null:e.stateNode,e};var w_={bundleType:0,version:"19.3.1",rendererPackageName:"react-dom",currentDispatcherRef:Y,reconcilerVersion:"19.3.1"};if(typeof __REACT_DEVTOOLS_GLOBAL_HOOK__<"u"&&(Jl=__REACT_DEVTOOLS_GLOBAL_HOOK__,!Jl.isDisabled&&Jl.supportsFiber))try{Mi=Jl.inject(w_),Ct=Jl}catch{}var Jl;Ws.createRoot=function(e,t){if(!Jg(e))throw Error(k(299));var n=!1,a="",o=OS,l=NS,i=DS;return t!=null&&(t.unstable_strictMode===!0&&(n=!0),t.identifierPrefix!==void 0&&(a=t.identifierPrefix),t.onUncaughtError!==void 0&&(o=t.onUncaughtError),t.onCaughtError!==void 0&&(l=t.onCaughtError),t.onRecoverableError!==void 0&&(i=t.onRecoverableError)),t=Wv(e,1,!1,null,null,n,a,null,o,l,i,Zv),e[vl]=t.current,op(e),new pp(t)};Ws.hydrateRoot=function(e,t,n){if(!Jg(e))throw Error(k(299));var a=!1,o="",l=OS,i=NS,r=DS,s=null;return n!=null&&(n.unstable_strictMode===!0&&(a=!0),n.identifierPrefix!==void 0&&(o=n.identifierPrefix),n.onUncaughtError!==void 0&&(l=n.onUncaughtError),n.onCaughtError!==void 0&&(i=n.onCaughtError),n.onRecoverableError!==void 0&&(r=n.onRecoverableError),n.formState!==void 0&&(s=n.formState)),t=Wv(e,1,!0,t,n??null,a,o,s,l,i,r,Zv),t.context=qv(null),n=t.current,a=xt(),a=hf(a),o=Ra(a),o.callback=null,Ca(n,o,a),n=a,t.current.lanes=n,Bi(t,n),Rn(t),e[vl]=t.current,op(e),new Vs(t)};Ws.version="19.3.1"});var tb=cn((W2,eb)=>{"use strict";function $v(){if(!(typeof __REACT_DEVTOOLS_GLOBAL_HOOK__>"u"||typeof __REACT_DEVTOOLS_GLOBAL_HOOK__.checkDCE!="function"))try{__REACT_DEVTOOLS_GLOBAL_HOOK__.checkDCE($v)}catch(e){console.error(e)}}$v(),eb.exports=Jv()});var Ik=cn(pc=>{"use strict";var TA=Symbol.for("react.transitional.element"),RA=Symbol.for("react.fragment");function Hk(e,t,n){var a=null;if(n!==void 0&&(a=""+n),t.key!==void 0&&(a=""+t.key),"key"in t){n={};for(var o in t)o!=="key"&&(n[o]=t[o])}else n=t;return t=n.ref,{$$typeof:TA,type:e,key:a,ref:t!==void 0?t:null,props:n}}pc.Fragment=RA;pc.jsx=Hk;pc.jsxs=Hk});var x=cn((LD,zk)=>{"use strict";zk.exports=Ik()});function Dm(e){let t,n=!1,a=async r=>{if(!(document.hidden||n&&!r)){n=!0;try{await e(r)}finally{n=!1}}},o=()=>{a(!0)},l=()=>{clearInterval(t),document.hidden||(t=setInterval(()=>{a(!1)},3e3))},i=()=>{l(),o()};return window.addEventListener("focus",o),document.addEventListener("visibilitychange",i),l(),()=>{clearInterval(t),window.removeEventListener("focus",o),document.removeEventListener("visibilitychange",i)}}function Mm(e,t){return e!==null&&t!==void 0&&e.updatedAt===t?"hit":e!==null?"stale":"miss"}var ra=new Map;function Ym(e,t){return ra.get(e)?.get(t)??null}function su(e,t){let n=ra.get(e);if(n===void 0){for(;ra.size>=5;){let a=ra.keys().next().value;if(a===void 0)break;ra.delete(a)}n=new Map,ra.set(e,n)}for(n.delete(t.ref),n.set(t.ref,{detail:t,updatedAt:t.updatedAt});n.size>100;){let a=n.keys().next().value;if(a===void 0)break;n.delete(a)}}function cu(e){e===void 0?ra.clear():ra.delete(e)}var rn=T(P(),1),qC=T(tb(),1);function nb(e){let t=new Map;return n=>{let a=t.get(n);if(a!==void 0)return a;let o=e.readAvatar(n).then(l=>l.ok?l.result.dataUrl:null,()=>null);return t.set(n,o),o.finally(()=>{t.get(n)===o&&t.delete(n)}),o}}function qs(){let e=typeof navigator<"u"&&typeof navigator.clipboard?.writeText=="function",t=typeof document<"u"&&typeof document.execCommand=="function";return e||t}async function za(e){let t=typeof navigator>"u"?void 0:navigator.clipboard;if(typeof t?.writeText=="function")try{return await t.writeText(e),{status:"copied",reason:null}}catch{}return x_(e)?{status:"copied",reason:null}:{status:"failed",reason:"unavailable"}}function x_(e){if(typeof document>"u"||typeof document.execCommand!="function")return!1;let t=document.activeElement,n=typeof document.getSelection=="function"?document.getSelection():null,a=[];if(n!==null)for(let i=0;i<n.rangeCount;i+=1)a.push(n.getRangeAt(i));let o=document.createElement("textarea");o.value=e,o.readOnly=!0,o.tabIndex=-1,o.style.position="fixed",o.style.top="0",o.style.left="0",o.style.width="1px",o.style.height="1px",o.style.padding="0",o.style.border="0",o.style.opacity="0",o.style.pointerEvents="none",(document.body??document.documentElement).appendChild(o);try{return o.focus({preventScroll:!0}),o.select(),o.setSelectionRange(0,e.length),document.execCommand("copy")}catch{return!1}finally{o.remove();let i=t?.focus;if(typeof i=="function"&&i.call(t,{preventScroll:!0}),n!==null)try{n.removeAllRanges();for(let r of a)n.addRange(r)}catch{}}}var __=["panel-bridge","clipboard","worker"];async function ab(){return{bridge:typeof window<"u"&&typeof window.alma?.postMessage=="function"&&typeof window.alma.onMessage=="function",clipboard:await A_()}}async function A_(){if(!qs())return!1;let e=typeof navigator>"u"?void 0:navigator.permissions;if(typeof e?.query=="function")try{if((await e.query({name:"clipboard-write"})).state==="denied")return!1}catch{}return!0}function ob(e,t){let n={"panel-bridge":e.bridge,clipboard:e.clipboard,worker:t};return __.map(a=>({id:a,category:"host-service",status:n[a]?"present":"missing"}))}function L_(e){let t=new Map,n=new Map,a=Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-"),o=0;e.onMessage(s=>{if(!s||typeof s!="object"||!("type"in s))return;if(s.type==="event"&&"event"in s&&typeof s.event=="string"){let d="payload"in s?s.payload:void 0;n.get(s.event)?.forEach(m=>m(d))}if(s.type!=="response"||!("id"in s)||typeof s.id!="string")return;let c=t.get(s.id);"error"in s&&typeof s.error=="string"?c?.({error:s.error}):"result"in s&&c?.({result:s.result})});function l(s,c,{timeoutMs:d=12e4}={}){let m=a+"-"+ ++o;return new Promise((f,p)=>{let S=({result:R,error:g})=>{t.delete(m),clearTimeout(E),g!==void 0?p(new Error(g)):f(R)},E=setTimeout(()=>S({error:s+" timeout"}),d);t.set(m,S);try{e.postMessage({type:"request",id:m,method:s,params:c})}catch(R){S({error:String(R)})}})}function i(s,c){let d=n.get(s)??new Set;return n.set(s,d),d.add(c),{dispose(){d.delete(c)}}}let r={get:s=>l("storage.get",{key:s},{timeoutMs:3e3}),async set(s,c){await l("storage.set",{key:s,value:c},{timeoutMs:5e3})}};return{plugin:{request:l,on:i},storage:r,settings:{...r,onDidChange:s=>i("settings.changed",c=>{c&&typeof c=="object"&&"key"in c&&typeof c.key=="string"&&s({key:c.key})})},locale:e.locale??navigator.language,on:i}}var lb=new WeakMap;function $t(){let e=typeof window>"u"?void 0:window.alma;if(typeof e?.postMessage!="function"||typeof e.onMessage!="function")return;let t=lb.get(e);return t||(t=L_(e),lb.set(e,t)),t}var Ge=T(P(),1);var O_=["zh-CN","en"],js="language",ib=["auto",...O_],N_={"bot.bound":"\\u5173\\u8054\\u4ED3\\u5E93","bot.unbound":"\\u672A\\u7ED1\\u5B9A\\u5DE5\\u7A0B\\uFF0C\\u4F7F\\u7528\\u672C\\u5730\\u5DE5\\u5355","bot.choose":"\\u8BF7\\u9009\\u62E9\\u5DE5\\u7A0B\\u4ED3\\u5E93","bot.identity":"Bot \\u8EAB\\u4EFD\\u6216\\u5DE5\\u7A0B\\u7ED1\\u5B9A\\u4E0D\\u5339\\u914D","bot.profile":"\\u65E0\\u6CD5\\u53EA\\u8BFB\\u6838\\u9A8C Alma \\u914D\\u7F6E\\uFF0C\\u8BF7\\u68C0\\u67E5\\u6743\\u9650\\u6216\\u7EF4\\u62A4\\u72B6\\u6001","bot.format":"\\u4E0D\\u652F\\u6301\\u5F53\\u524D Alma \\u6570\\u636E\\u683C\\u5F0F","bot.host":"\\u65E0\\u6CD5\\u6838\\u9A8C\\u672C\\u673A\\u4ED3\\u5E93\\u6216\\u4E3B\\u673A","bot.setup":"\\u672C\\u673A\\u4ED3\\u5E93\\u672A\\u5C31\\u7EEA\\u6216\\u5DE5\\u7A0B\\u67E5\\u8BE2\\u5931\\u8D25","bot.catalog":"\\u5DE5\\u4F5C\\u533A\\u6E05\\u5355\\u4E0D\\u5B8C\\u6574\\u6216\\u4ED3\\u5E93\\u4E0D\\u5339\\u914D","bot.remote":"Git \\u8FDC\\u7AEF\\u4E0E\\u5DE5\\u7A0B\\u4E0D\\u5339\\u914D","bot.disabled":"\\u5DF2\\u5173\\u95ED Bot \\u5DE5\\u7A0B\\u8BFB\\u53D6","common.viewGroup":"\\u89C6\\u56FE","common.comma":"\\uFF0C","common.listSeparator":"\\u3001","common.period":"\\u3002","common.loadingTickets":"\\u6B63\\u5728\\u8BFB\\u53D6\\u5DE5\\u5355\\u2026","common.live":"\\u5B9E\\u65F6","common.cache":"\\u672C\\u5730\\u7F13\\u5B58","common.identifyingRepository":"\\u6B63\\u5728\\u8BC6\\u522B\\u4ED3\\u5E93\\u2026","common.unknownRepository":"\\u672A\\u8BC6\\u522B\\u5230\\u4ED3\\u5E93","common.noSnapshot":"\\u5C1A\\u65E0\\u5FEB\\u7167","common.refresh":"\\u5237\\u65B0","common.refreshBusy":"\\u5237\\u65B0\\u4E2D\\u2026","common.recheck":"\\u91CD\\u65B0\\u68C0\\u67E5","common.recheckBusy":"\\u68C0\\u67E5\\u4E2D\\u2026","common.retry":"\\u91CD\\u8BD5","common.cancel":"\\u53D6\\u6D88","common.dismiss":"\\u6536\\u8D77","common.add":"\\u6DFB\\u52A0","common.copied":"\\u5DF2\\u590D\\u5236","view.tickets":"\\u5217\\u8868","view.overview":"\\u6982\\u89C8","view.env":"\\u73AF\\u5883\\u68C0\\u67E5","view.help":"\\u6D41\\u7A0B\\u5E2E\\u52A9","language.label":"\\u8BED\\u8A00","language.effective":"\\u5F53\\u524D\\uFF1A{language}","language.autoEffective":"\\u8DDF\\u968F\\u5BBF\\u4E3B\\uFF08{language}\\uFF09","language.zhCN":"\\u4E2D\\u6587","language.en":"English","time.justNow":"\\u521A\\u521A","time.minutesAgo":"{n} \\u5206\\u949F\\u524D","time.hoursAgo":"{n} \\u5C0F\\u65F6\\u524D","time.daysAgo":"{n} \\u5929\\u524D","backend.markdown":"\\u672C\\u5730","backend.markdownFull":"\\u672C\\u5730 Markdown","backend.unknown":"\\u672A\\u5224\\u5B9A","status.ready":"\\u53EF\\u63A5","status.blocked":"\\u963B\\u585E","status.open":"\\u5F00\\u653E","status.closed":"\\u5DF2\\u5173\\u95ED","category.bug":"bug","category.enhancement":"enhancement","category.untriaged":"\\u672A\\u5B9A\\u7EA7","tickets.loadedTotal":"\\u5DF2\\u52A0\\u8F7D {loaded} / \\u5171 {total}","tickets.emptyRepo":"\\u8FD9\\u4E2A\\u4ED3\\u5E93\\u8FD8\\u6CA1\\u6709\\u5DE5\\u5355\\u3002","tickets.emptyFiltered":"\\u6CA1\\u6709\\u7B26\\u5408\\u7B5B\\u9009\\u6761\\u4EF6\\u7684\\u5DE5\\u5355\\u3002","tickets.emptySearch":"\\u6CA1\\u6709\\u5339\\u914D\\u300C{keyword}\\u300D\\u7684\\u5DE5\\u5355\\u3002","tickets.search.label":"\\u641C\\u7D22\\u5DE5\\u5355","tickets.search.placeholder":"\\u641C\\u7D22\\u5DE5\\u5355","tickets.search.clear":"\\u6E05\\u9664\\u641C\\u7D22","tickets.loadMoreRemaining":"\\u8FD8\\u6709 {count} \\u5F20\\u672A\\u52A0\\u8F7D","tickets.loadMoreHint":"\\u7EE7\\u7EED\\u52A0\\u8F7D\\u540E\\u9762\\u7684\\u5DE5\\u5355","tickets.loadingMore":"\\u52A0\\u8F7D\\u4E2D\\u2026","tickets.loadMore":"\\u52A0\\u8F7D\\u66F4\\u591A","tickets.refreshTitle":"\\u5237\\u65B0\\uFF08Shift+\\u70B9\\u51FB\\uFF1A\\u5FFD\\u7565\\u672C\\u5730\\u7F13\\u5B58\\u5168\\u91CF\\u91CD\\u62C9\\uFF09","tickets.newFeature":"\\u65B0\\u5EFA\\u9700\\u6C42","tickets.newFeatureHint":"\\u628A\\u9700\\u6C42\\u5165\\u6C60\\u63D0\\u793A\\u8BCD\\u590D\\u5236\\u5230\\u526A\\u8D34\\u677F","tickets.newFeatureLabel":"\\u65B0\\u5EFA\\u9700\\u6C42\\uFF1A\\u590D\\u5236\\u63D0\\u793A\\u8BCD","tickets.newBug":"bug","tickets.newBugHint":"\\u628A\\u7F3A\\u9677\\u5165\\u6C60\\u63D0\\u793A\\u8BCD\\u590D\\u5236\\u5230\\u526A\\u8D34\\u677F","tickets.newBugLabel":"bug\\uFF1A\\u590D\\u5236\\u63D0\\u793A\\u8BCD","tickets.filterGroup":"\\u72B6\\u6001\\u8FC7\\u6EE4","tickets.layoutGroup":"\\u5E03\\u5C40","tickets.layout.flat":"\\u5E73\\u94FA","tickets.layout.hierarchy":"\\u7236\\u5B50","tickets.layout.flatHint":"\\u5E73\\u94FA\\uFF1A\\u6240\\u6709\\u7968\\u6309\\u5F53\\u524D\\u6392\\u5E8F\\u6392\\u6210\\u4E00\\u6761\\u7EBF","tickets.layout.nativeHint":"\\u7236\\u5B50\\uFF1A\\u7236\\u5B50\\u5173\\u7CFB\\u6765\\u81EA GitHub \\u539F\\u751F\\u5B50\\u5DE5\\u5355","tickets.layout.conventionHint":"\\u7236\\u5B50\\uFF1A\\u7236\\u5B50\\u5173\\u7CFB\\u6765\\u81EA\\u672C\\u5730\\u5DE5\\u5355\\u7684 Parent: \\u884C","tickets.layout.giteaHint":"\\u7236\\u5B50\\uFF1A\\u7236\\u5B50\\u5173\\u7CFB\\u6765\\u81EA Gitea \\u5DE5\\u5355\\u6B63\\u6587\\u9996\\u884C\\u7684 Part of \\u7EA6\\u5B9A","tickets.layout.gitlabHint":"\\u7236\\u5B50\\uFF1A\\u7236\\u5B50\\u5173\\u7CFB\\u6765\\u81EA GitLab \\u5DE5\\u4F5C\\u9879\\u5C42\\u7EA7\\uFF1Bepic \\u5206\\u7EC4\\u4E0D\\u5728\\u5217\\u8868\\u91CC","tickets.layout.unavailableGitlab":"\\u8FD9\\u6B21\\u6CA1\\u6709\\u53D6\\u5230 GitLab \\u5DE5\\u4F5C\\u9879\\u5C42\\u7EA7\\uFF0C\\u7236\\u5B50\\u5E03\\u5C40\\u6682\\u4E0D\\u53EF\\u7528\\uFF1B\\u4E0B\\u6B21\\u5237\\u65B0\\u4F1A\\u91CD\\u8BD5","tickets.layout.unavailable":"\\u5F53\\u524D\\u540E\\u7AEF\\u4E0D\\u63D0\\u4F9B\\u7236\\u5B50\\u5173\\u7CFB\\uFF0C\\u7236\\u5B50\\u5E03\\u5C40\\u4E0D\\u53EF\\u7528","tickets.layout.fallback":"\\u5F53\\u524D\\u5FEB\\u7167\\u6CA1\\u6709\\u7236\\u5B50\\u5173\\u7CFB\\uFF0C\\u5DF2\\u6309\\u5E73\\u94FA\\u663E\\u793A\\uFF1B\\u504F\\u597D\\u5DF2\\u4FDD\\u7559\\uFF0C\\u5237\\u65B0\\u6210\\u529F\\u6216\\u6362\\u56DE\\u652F\\u6301\\u7684\\u540E\\u7AEF\\u540E\\u81EA\\u52A8\\u6062\\u590D\\u3002","tickets.layout.coverage":"\\u7236\\u5B50\\u5173\\u7CFB\\u53EA\\u8986\\u76D6\\u5DF2\\u52A0\\u8F7D\\u7684 {loaded} / \\u5171 {total} \\u5F20\\u7968\\uFF1B\\u7EE7\\u7EED\\u52A0\\u8F7D\\u66F4\\u591A\\u4F1A\\u8865\\u9F50\\u3002","tickets.childCount":"{count} \\u5F20\\u5B50\\u7968","tickets.collapse":"\\u6536\\u8D77\\u5B50\\u7968","tickets.expand":"\\u5C55\\u5F00\\u5B50\\u7968","tickets.parentOutside":"\\u7236\\u7EA7 {parent}\\uFF08\\u4E0D\\u5728\\u5217\\u8868\\uFF09","tickets.parentOutsideHint":"\\u7236\\u7EA7\\u53EF\\u80FD\\u88AB\\u7B5B\\u9009\\u6389\\u3001\\u8FD8\\u6CA1\\u52A0\\u8F7D\\u3001\\u5728\\u522B\\u7684\\u4ED3\\u5E93\\uFF0C\\u6216\\u662F GitLab epic\\uFF1B\\u7EE7\\u7EED\\u52A0\\u8F7D\\u6216\\u8C03\\u6574\\u7B5B\\u9009\\u53EF\\u80FD\\u8865\\u9F50\\u3002","tickets.sortGroup":"\\u6392\\u5E8F","tickets.sortField":"\\u6392\\u5E8F\\u5B57\\u6BB5","tickets.sortAscHint":"\\u5347\\u5E8F\\uFF0C\\u70B9\\u51FB\\u6539\\u4E3A\\u964D\\u5E8F","tickets.sortDescHint":"\\u964D\\u5E8F\\uFF0C\\u70B9\\u51FB\\u6539\\u4E3A\\u5347\\u5E8F","tickets.filter.all":"\\u5168\\u90E8","tickets.filter.open":"Open","tickets.filter.closed":"\\u5DF2\\u5173\\u95ED","tickets.filter.blocked":"\\u963B\\u585E","tickets.filter.ready":"\\u53EF\\u63A5","tickets.people.group":"\\u6211\\u7684\\u5DE5\\u5355\\u7B5B\\u9009","tickets.people.assigned":"\\u5206\\u914D\\u7ED9\\u6211","tickets.people.assignedHint":"\\u53EA\\u663E\\u793A\\u5206\\u914D\\u7ED9\\u6211\\u7684\\u5DE5\\u5355\\uFF1B\\u6570\\u5B57\\u6309\\u5F53\\u524D\\u72B6\\u6001\\u7B5B\\u9009\\u7EDF\\u8BA1","tickets.people.created":"\\u6211\\u521B\\u5EFA\\u7684","tickets.people.createdHint":"\\u53EA\\u663E\\u793A\\u6211\\u521B\\u5EFA\\u7684\\u5DE5\\u5355\\uFF1B\\u6570\\u5B57\\u6309\\u5F53\\u524D\\u72B6\\u6001\\u7B5B\\u9009\\u7EDF\\u8BA1","tickets.people.clear":"\\u6E05\\u9664","tickets.people.viewer":"@{login}","tickets.people.viewerHint":"\\u4EBA\\u5458\\u7B5B\\u9009\\u6309\\u5F53\\u524D\\u767B\\u5F55\\u7528\\u6237 @{login} \\u5339\\u914D","tickets.sort.status":"\\u72B6\\u6001","tickets.sort.updated":"\\u66F4\\u65B0","tickets.sort.created":"\\u521B\\u5EFA","tickets.sort.number":"\\u7F16\\u53F7","tickets.sort.title":"\\u6807\\u9898","tickets.row.trigger":"\\u884C\\u5185\\u663E\\u793A","tickets.row.author":"\\u521B\\u5EFA\\u4EBA","tickets.row.createdAt":"\\u521B\\u5EFA\\u65F6\\u95F4","tickets.row.updatedAt":"\\u66F4\\u65B0\\u65F6\\u95F4","tickets.row.assignees":"\\u5206\\u914D\\u4EBA","tickets.row.created":"\\u521B\\u5EFA {age}","tickets.row.updated":"\\u66F4\\u65B0 {age}","tickets.row.timeSeparator":" \\xB7 ","tickets.row.assigneesLabel":"\\u5206\\u914D\\u4EBA\\uFF1A{names}","tickets.row.assigneesSeparator":", ","tickets.hover.labels":"\\u6807\\u7B7E","tickets.hover.created":"\\u521B\\u5EFA","tickets.hover.updated":"\\u66F4\\u65B0","tickets.hover.commentsLabel":"\\u8BC4\\u8BBA","tickets.hover.blockedLabel":"\\u963B\\u585E","tickets.hover.blocked":"{count} \\u4E2A\\u672A\\u5173\\u95ED\\u963B\\u585E","tickets.hover.blockedRefs":"{count} \\u4E2A\\u672A\\u5173\\u95ED\\u963B\\u585E\\uFF1A{refs}","tickets.hover.parentLabel":"\\u7236\\u7EA7","tickets.hover.parentOutside":"{parent}\\uFF08\\u4E0D\\u5728\\u5217\\u8868\\uFF09","tickets.hover.openHint":"\\u70B9\\u51FB\\u6253\\u5F00\\u8BE6\\u60C5","tickets.refCopyLabel":"\\u590D\\u5236\\u5DE5\\u5355\\u94FE\\u63A5 {ref}","tickets.refCopyHint":"\\u590D\\u5236\\u5DE5\\u5355\\u94FE\\u63A5\\uFF1A{url}","tickets.refCopiedNotice":"\\u5DF2\\u590D\\u5236\\u5DE5\\u5355\\u94FE\\u63A5 {ref}\\u3002","overview.loadedTickets":"\\u5DF2\\u52A0\\u8F7D {loaded} / \\u5171 {total} \\u5F20","overview.noTicketsLoaded":"\\u672A\\u8BFB\\u53D6\\u5230\\u5DE5\\u5355","overview.section.flow":"\\u6D41\\u91CF","overview.opened30":"\\u8FD1 30 \\u5929\\u65B0\\u5F00","overview.closed30":"\\u8FD1 30 \\u5929\\u5173\\u95ED","overview.netFlow":"\\u51C0\\u6D41\\u5165","overview.count":"{n} \\u5F20","overview.underestimate":"\\u53EF\\u80FD\\u4F4E\\u4F30","overview.overestimate":"\\u53EF\\u80FD\\u9AD8\\u4F30","overview.section.age":"\\u65F6\\u6548","overview.ageCaption":"\\u5F00\\u653E\\u7968\\u8DDD\\u4E0A\\u6B21\\u66F4\\u65B0","overview.section.composition":"\\u6784\\u6210","overview.statusDistribution":"\\u72B6\\u6001\\u5206\\u5E03","overview.categoryDistribution":"\\u5206\\u7C7B\\u5206\\u5E03","overview.section.attention":"\\u5173\\u6CE8\\u6E05\\u5355","overview.attentionCount":"{n} \\u5F20","overview.attentionEmpty":"\\u6CA1\\u6709\\u9700\\u8981\\u7279\\u522B\\u5173\\u6CE8\\u7684\\u7968\\u3002","overview.metricUnavailable":"\\u4E0D\\u53EF\\u7528","overview.sampleNote":"\\u6837\\u672C {loaded}/{total}","overview.pressure":"\\u538B\\u529B\\u603B\\u89C8","overview.pressureTierHint":"\\u6574\\u4F53\\u6863\\u4F4D\\u53D6\\u4E09\\u4E2A\\u7EF4\\u5EA6\\u91CC\\u6700\\u91CD\\u7684\\u4E00\\u6863","overview.pressureNote":"\\u6574\\u4F53\\u6863\\u4F4D\\u53D6\\u4E09\\u4E2A\\u7EF4\\u5EA6\\u91CC\\u6700\\u91CD\\u7684\\u4E00\\u6863","overview.pressureCoverage":"\\uFF1B\\u6309\\u5DF2\\u52A0\\u8F7D\\u7684 {loaded} / \\u5171 {total} \\u5F20\\u5224\\u5B9A\\u3002","overview.provisional":"\\u6682\\u4F30","overview.dimensionHint":"\\u770B{basis}","overview.tierMeterLabel":"{name}\\uFF1A{tier}","overview.metric.backlog":"\\u5F00\\u653E\\u79EF\\u538B","overview.metric.ready":"\\u53EF\\u63A5\\u5BB9\\u91CF","overview.metric.triage":"\\u5F85 triage","overview.metric.blockedRatio":"\\u963B\\u585E\\u5360\\u6BD4","overview.metric.chain":"\\u6700\\u957F\\u963B\\u585E\\u94FE","overview.metric.stalled":"\\u505C\\u6EDE\\u7968","overview.metric.stale":"\\u9648\\u65E7\\u7968","overview.metric.oldest":"\\u6700\\u4E45\\u672A\\u52A8","overview.unit.layers":"{n} \\u5C42","overview.unit.days":"{n} \\u5929","pressure.tier.light":"\\u8F7B\\u677E","pressure.tier.normal":"\\u6B63\\u5E38","pressure.tier.tight":"\\u5403\\u7D27","pressure.dimension.scale":"\\u89C4\\u6A21","pressure.dimension.blocking":"\\u963B\\u585E","pressure.dimension.freshness":"\\u65F6\\u6548","pressure.basis.scale":"\\u5F00\\u653E\\u79EF\\u538B\\u4E0E\\u8FD1 30 \\u5929\\u51C0\\u6D41\\u5165","pressure.basis.blocking":"\\u963B\\u585E\\u7968\\u5360\\u5F00\\u653E\\u7968\\u7684\\u6BD4\\u4F8B","pressure.basis.freshness":"\\u9648\\u65E7\\u7387\\u4E0E\\u505C\\u6EDE\\u7968","pressure.gap.no-timestamps":"\\u540E\\u7AEF\\u4E0D\\u63D0\\u4F9B\\u5DE5\\u5355\\u65F6\\u95F4\\uFF0C\\u65F6\\u6548\\u4E0E\\u6D41\\u91CF\\u6307\\u6807\\u4E0D\\u53EF\\u7528\\u3002","pressure.gap.no-closed-time":"\\u540E\\u7AEF\\u4E0D\\u63D0\\u4F9B\\u5173\\u95ED\\u65F6\\u95F4\\uFF0C\\u5173\\u95ED\\u901F\\u5EA6\\u4E0E\\u51C0\\u6D41\\u5165\\u4E0D\\u53EF\\u7528\\u3002","pressure.gap.no-dependency-edges":"\\u540E\\u7AEF\\u4E0D\\u63D0\\u4F9B\\u963B\\u585E\\u4F9D\\u8D56\\u8FB9\\uFF0C\\u6700\\u957F\\u963B\\u585E\\u94FE\\u4E0D\\u53EF\\u7528\\u3002","pressure.facts.none":"\\u6682\\u65E0\\u53EF\\u5224\\u5B9A\\u7684\\u6307\\u6807\\u3002","pressure.signal.backlog":"\\u5F00\\u653E\\u79EF\\u538B {n} \\u5F20","pressure.signal.netFlow":"\\u8FD1 30 \\u5929\\u51C0\\u6D41\\u5165 {sign}{n} \\u5F20","pressure.signal.blockedRatio":"\\u963B\\u585E\\u5360\\u6BD4 {percent}","pressure.signal.staleRatio":"\\u9648\\u65E7\\u7387 {percent}","pressure.signal.stalled":"\\u505C\\u6EDE\\u7968 {n} \\u5F20","pressure.gapNote.no-timestamps":"\\u7F3A\\u65F6\\u95F4\\u6570\\u636E","pressure.gapNote.no-closed-time":"\\u7F3A\\u5173\\u95ED\\u65F6\\u95F4","pressure.gapNote.no-dependency-edges":"\\u7F3A\\u4F9D\\u8D56\\u8FB9","attention.untriagedBug":"\\u7F3A\\u9677\\u8FD8\\u6CA1\\u5B9A\\u6027","attention.stale":"\\u9648\\u65E7 {n} \\u5929\\u672A\\u66F4\\u65B0","attention.mostBlocking":"\\u88AB {n} \\u5F20\\u672A\\u5173\\u95ED\\u7968\\u6321\\u4F4F","attention.oldestStalled":"\\u505C\\u6EDE {n} \\u5929\\u6CA1\\u4EBA\\u7BA1","distribution.ready":"\\u53EF\\u63A5","distribution.blocked":"\\u963B\\u585E","distribution.open":"\\u5176\\u4ED6\\u5F00\\u653E","distribution.closed":"\\u5DF2\\u5173\\u95ED","distribution.bug":"bug","distribution.enhancement":"enhancement","distribution.untriaged":"\\u672A\\u5B9A\\u7EA7","chart.opened":"\\u65B0\\u5F00","chart.closed":"\\u5173\\u95ED","chart.thisWeek":"\\u672C\\u5468","chart.readoutOpened":"\\u65B0\\u5F00","chart.readoutClosed":"\\u5173\\u95ED","chart.flowSummary":"{range}\\uFF1A\\u65B0\\u5F00 {opened} \\u5F20{closed}","chart.flowSummaryClosed":"\\uFF0C\\u5173\\u95ED {n} \\u5F20","chart.ageTooltip":"{label}\\uFF1A{count} \\u5F20","chart.segmentSummaryItem":"{label} {count}\\uFF08{percent}\\uFF09","chart.segmentTitle":"{title}\\uFF1A{summary}","chart.segmentTooltip":"{label}\\uFF1A{count} \\u5F20\\uFF08{percent}\\uFF09","age.week":"7 \\u5929\\u5185","age.fortnight":"8\\u201314 \\u5929","age.month":"15\\u201330 \\u5929","age.older":"\\u8D85\\u8FC7 30 \\u5929","env.summary":"\\u73AF\\u5883\\u68C0\\u67E5 {passed}/{total}","env.checkedAt":"\\u68C0\\u67E5\\u4E8E {time}","env.loading":"\\u6B63\\u5728\\u68C0\\u67E5\\u73AF\\u5883\\u2026","env.noWorkspace":"\\u5F53\\u524D\\u4F1A\\u8BDD\\u6CA1\\u6709\\u5DE5\\u4F5C\\u533A\\u76EE\\u5F55\\uFF0C\\u65E0\\u6CD5\\u68C0\\u67E5\\u73AF\\u5883\\u3002\\u8BF7\\u5728\\u6253\\u5F00\\u7684\\u5DE5\\u4F5C\\u533A\\u91CC\\u91CD\\u65B0\\u6253\\u5F00\\u9762\\u677F\\u3002","env.title.home":"\\u7528\\u6237\\u4E3B\\u76EE\\u5F55\\u53EF\\u89E3\\u6790","env.title.backend":"\\u5DF2\\u9009\\u62E9\\u5DE5\\u5355\\u540E\\u7AEF","env.title.backendWith":"\\u5DF2\\u9009\\u62E9\\u5DE5\\u5355\\u540E\\u7AEF\\uFF08{backend}\\uFF09","env.title.cli.github":"GitHub CLI (gh) \\u5DF2\\u5B89\\u88C5","env.title.cli.gitlab":"GitLab CLI (glab) \\u5DF2\\u5B89\\u88C5","env.title.cli.gitea":"Gitea CLI (tea) \\u5DF2\\u5B89\\u88C5","env.title.cliFallback":"\\u547D\\u4EE4\\u884C\\u5DE5\\u5177\\u5DF2\\u5B89\\u88C5","env.title.auth.github":"gh \\u5DF2\\u767B\\u5F55","env.title.auth.gitlab":"glab \\u5DF2\\u767B\\u5F55\\u8FDC\\u7AEF\\u5B9E\\u4F8B","env.title.auth.gitea":"tea \\u5DF2\\u767B\\u5F55\\u8FDC\\u7AEF\\u5B9E\\u4F8B","env.title.authFallback":"\\u547D\\u4EE4\\u884C\\u5DE5\\u5177\\u5DF2\\u767B\\u5F55","env.title.repository.github":"GitHub \\u4ED3\\u5E93\\u53EF\\u8FBE","env.title.repository.gitlab":"GitLab \\u4ED3\\u5E93\\u53EF\\u8FBE","env.title.repository.gitea":"Gitea \\u4ED3\\u5E93\\u53EF\\u8FBE","env.title.repositoryFallback":"\\u4ED3\\u5E93\\u53EF\\u8FBE","env.title.alma":"Alma \\u547D\\u4EE4\\u884C\\u53EF\\u7528","env.title.workspace":"\\u5DE5\\u4F5C\\u533A\\u5DF2\\u521D\\u59CB\\u5316","env.title.localIssues":"\\u672C\\u5730\\u5DE5\\u5355\\u76EE\\u5F55\\u53EF\\u7528","env.title.skill":"\\u6280\\u80FD {skill} \\u5DF2\\u5B89\\u88C5","env.status.pass":"\\u901A\\u8FC7","env.status.fail":"\\u5931\\u8D25","env.status.skipped":"\\u8DF3\\u8FC7","env.blockedBecause":"\\u56E0\\u4E3A\\u300C{title}\\u300D\\u672A\\u901A\\u8FC7","env.jumpTo":"\\u8DF3\\u5230\\u300C{title}\\u300D","env.capabilities":"\\u80FD\\u529B\\u8BCA\\u65AD \\xB7 present {present} / missing {missing}","env.capability.impact":"\\u5F71\\u54CD\\uFF1A{impact}","env.capability.fix":"\\u8865\\u6CD5\\uFF1A{fix}","env.category.hostService":"\\u5BBF\\u4E3B\\u670D\\u52A1","env.category.uiExtension":"\\u754C\\u9762\\u6269\\u5C55\\u70B9","env.state.present":"\\u53EF\\u7528","env.state.missing":"\\u7F3A\\u5931","env.cap.cli.gh":"GitHub CLI (gh) \\u5DF2\\u5B89\\u88C5","env.cap.cli.gh.impact":"\\u8BFB\\u4E0D\\u5230 GitHub \\u4ED3\\u5E93\\u7684\\u5DE5\\u5355\\uFF0C\\u5217\\u8868\\u4E0E\\u8BE6\\u60C5\\u90FD\\u4E0D\\u53EF\\u7528\\u3002","env.cap.cli.gh.fix":"\\u5B89\\u88C5 gh\\uFF1Abrew install gh","env.cap.cli.ghAuth":"gh \\u5DF2\\u767B\\u5F55","env.cap.cli.ghAuth.impact":"gh \\u6CA1\\u767B\\u5F55\\u65F6\\u8BFB\\u4E0D\\u5230\\u8FDC\\u7AEF\\u5DE5\\u5355\\u3002","env.cap.cli.ghAuth.fix":"\\u8FD0\\u884C gh auth login","env.cap.cli.glab":"GitLab CLI (glab) \\u5DF2\\u5B89\\u88C5","env.cap.cli.glab.impact":"\\u8BFB\\u4E0D\\u5230 GitLab \\u4ED3\\u5E93\\u7684\\u5DE5\\u5355\\u3002","env.cap.cli.glab.fix":"\\u5B89\\u88C5 glab\\uFF1Abrew install glab","env.cap.cli.glabAuth":"glab \\u5DF2\\u767B\\u5F55\\u8FDC\\u7AEF\\u5B9E\\u4F8B","env.cap.cli.glabAuth.impact":"glab \\u6CA1\\u767B\\u5F55\\u65F6\\u8BFB\\u4E0D\\u5230\\u8FDC\\u7AEF\\u5DE5\\u5355\\u3002","env.cap.cli.glabAuth.fix":"\\u8FD0\\u884C glab auth login\\uFF1B\\u81EA\\u5EFA\\u5B9E\\u4F8B\\u8981\\u5728\\u767B\\u5F55\\u65F6\\u586B\\u5B9E\\u4F8B\\u5730\\u5740","env.cap.cli.tea":"Gitea CLI (tea) \\u5DF2\\u5B89\\u88C5","env.cap.cli.tea.impact":"\\u8BFB\\u4E0D\\u5230 Gitea \\u4ED3\\u5E93\\u7684\\u5DE5\\u5355\\u3002","env.cap.cli.tea.fix":"\\u5B89\\u88C5 tea\\uFF1Abrew install tea","env.cap.cli.teaAuth":"tea \\u5DF2\\u767B\\u5F55\\u8FDC\\u7AEF\\u5B9E\\u4F8B","env.cap.cli.teaAuth.impact":"tea \\u6CA1\\u767B\\u5F55\\u65F6\\u8BFB\\u4E0D\\u5230\\u8FDC\\u7AEF\\u5DE5\\u5355\\u3002","env.cap.cli.teaAuth.fix":"\\u8FD0\\u884C tea login add","env.cap.remote":"\\u8FDC\\u7AEF\\u5730\\u5740\\u53EF\\u89E3\\u6790","env.cap.remote.impact":"\\u8BA4\\u4E0D\\u51FA\\u4ED3\\u5E93\\u7528\\u54EA\\u4E2A\\u540E\\u7AEF\\uFF0C\\u5217\\u8868\\u8BFB\\u4E0D\\u5230\\u5DE5\\u5355\\u3002","env.cap.remote.fix":"\\u6838\\u5BF9 origin \\u6307\\u5411\\u7684\\u8FDC\\u7AEF\\u5730\\u5740\\uFF1Agit remote -v","env.cap.workspace":"\\u5DE5\\u4F5C\\u533A\\u53EF\\u521D\\u59CB\\u5316","env.cap.workspace.impact":"\\u5DE5\\u4F5C\\u533A\\u6CA1\\u6309\\u63D2\\u4EF6\\u8981\\u6C42\\u521D\\u59CB\\u5316\\uFF0C\\u672C\\u5730\\u5DE5\\u5355\\u76EE\\u5F55\\u4E0E\\u6280\\u80FD\\u90FD\\u4E0D\\u53EF\\u7528\\u3002","env.cap.workspace.fix":"\\u8BA9 agent \\u8FD0\\u884C setup-matt-pocock-skills \\u521D\\u59CB\\u5316\\u5F53\\u524D\\u5DE5\\u4F5C\\u533A","env.cap.localIssues":"\\u672C\\u5730\\u5DE5\\u5355\\u76EE\\u5F55\\u53EF\\u8BFB","env.cap.localIssues.impact":"\\u672C\\u5730 Markdown \\u540E\\u7AEF\\u8BFB\\u4E0D\\u5230 .scratch \\u91CC\\u7684\\u5DE5\\u5355\\u3002","env.cap.localIssues.fix":"\\u6309 docs/local-issues.md \\u7684\\u7EA6\\u5B9A\\u653E\\u597D\\u5DE5\\u5355\\u6587\\u4EF6","env.cap.panelBridge":"\\u9762\\u677F\\u6865","env.cap.panelBridge.impact":"\\u9762\\u677F\\u53D1\\u4E0D\\u51FA\\u8BF7\\u6C42\\uFF0C\\u5DE5\\u5355\\u5217\\u8868\\u4E0E\\u73AF\\u5883\\u68C0\\u67E5\\u90FD\\u6253\\u4E0D\\u5F00\\u3002","env.cap.panelBridge.fix":"\\u5347\\u7EA7\\u5BBF\\u4E3B\\u5230\\u63D0\\u4F9B\\u63D2\\u4EF6\\u6865\\u7684\\u7248\\u672C\\u540E\\u91CD\\u542F\\u9762\\u677F","env.cap.clipboard":"\\u526A\\u8D34\\u677F","env.cap.clipboard.impact":"\\u9762\\u677F\\u5185\\u4E00\\u952E\\u590D\\u5236\\u53EF\\u80FD\\u88AB\\u5BBF\\u4E3B\\u7B56\\u7565\\u62D2\\u7EDD\\uFF0C\\u4F1A\\u81EA\\u52A8\\u5C1D\\u8BD5\\u517C\\u5BB9\\u5199\\u5165\\uFF0C\\u4ECD\\u5931\\u8D25\\u65F6\\u53EA\\u80FD\\u7528\\u624B\\u52A8\\u590D\\u5236\\u533A\\u3002","env.cap.clipboard.fix":"\\u70B9\\u63D0\\u793A\\u8BCD\\u6309\\u94AE\\uFF1B\\u5199\\u5165\\u5931\\u8D25\\u65F6\\u9762\\u677F\\u4F1A\\u81EA\\u52A8\\u5C55\\u5F00\\u624B\\u52A8\\u590D\\u5236\\u533A\\uFF0C\\u6309 \\u2318C \\u590D\\u5236","env.cap.worker":"worker \\u53EF\\u8FBE","env.cap.worker.impact":"\\u9762\\u677F\\u53D1\\u4E0D\\u51FA\\u4E1A\\u52A1\\u8BF7\\u6C42\\uFF0C\\u5DE5\\u5355\\u5217\\u8868\\u4E0E\\u73AF\\u5883\\u68C0\\u67E5\\u90FD\\u6253\\u4E0D\\u5F00\\u3002","env.cap.worker.fix":"\\u786E\\u8BA4\\u63D2\\u4EF6\\u7684 worker \\u5DF2\\u542F\\u52A8\\uFF1A\\u67E5\\u770B\\u5BBF\\u4E3B\\u65E5\\u5FD7\\u91CC\\u7684\\u63D2\\u4EF6\\u542F\\u52A8\\u62A5\\u9519","env.cap.skill":"\\u6280\\u80FD {skill} \\u5DF2\\u5B89\\u88C5","env.cap.skill.impact":"\\u76F8\\u5173\\u7684\\u624B\\u52BF\\u4E0E\\u63D0\\u793A\\u8BCD\\u5728\\u4F1A\\u8BDD\\u91CC\\u4E0D\\u53EF\\u7528\\u3002","env.cap.skill.fix":"\\u628A {skill} \\u88C5\\u5230 Alma \\u626B\\u63CF\\u7684\\u6280\\u80FD\\u76EE\\u5F55\\uFF08~/.claude/skills\\u3001~/.codex/skills\\u3001~/.agents/skills \\u6216\\u4ED3\\u5E93\\u7684 .agents/skills\\uFF09","env.cache.title":"\\u672C\\u5730\\u5FEB\\u7167\\u5E93","env.cache.loading":"\\u6B63\\u5728\\u8BFB\\u53D6\\u672C\\u5730\\u5FEB\\u7167\\u5E93\\u2026","env.cache.entriesUnknown":"\\u6761\\u76EE\\u6570\\u672A\\u77E5","env.cache.entries":"\\u6309\\u4ED3\\u5E93\\u8BA1\\uFF1A{n} \\u4EFD\\u7F13\\u5B58","env.cache.writtenUnknown":"\\u5199\\u5165\\u65F6\\u95F4\\u672A\\u77E5","env.cache.neverWritten":"\\u8FD8\\u6CA1\\u6709\\u5199\\u5165\\u8BB0\\u5F55","env.cache.lastWritten":"\\u6700\\u8FD1\\u5199\\u5165\\uFF1A{time}","env.cache.clear":"\\u6E05\\u9664\\u672C\\u5730\\u5FEB\\u7167\\u5E93","env.cache.clearing":"\\u6E05\\u9664\\u4E2D\\u2026","env.cache.cleared":"\\u5DF2\\u6E05\\u9664 {n} \\u6761\\u672C\\u5730\\u5FEB\\u7167\\u3002","env.cache.failed":"\\u672C\\u5730\\u5FEB\\u7167\\u5E93\\u64CD\\u4F5C\\u5931\\u8D25\\uFF1A{detail}","env.cache.unknownError":"\\u672A\\u77E5\\u9519\\u8BEF","env.remedy.installCli.named":"\\u5B89\\u88C5 {cli}\\uFF1A\\u547D\\u4EE4\\u5728\\u672C\\u673A\\u7EC8\\u7AEF\\u8FD0\\u884C\\uFF0C\\u88C5\\u597D\\u540E\\u91CD\\u65B0\\u68C0\\u67E5\\u3002","env.remedy.installCli.unnamed":"\\u5B89\\u88C5\\u540E\\u7AEF\\u5BF9\\u5E94\\u7684\\u547D\\u4EE4\\u884C\\u5DE5\\u5177\\uFF08gh / glab / tea\\uFF09\\uFF0C\\u88C5\\u597D\\u540E\\u91CD\\u65B0\\u68C0\\u67E5\\u3002","env.remedy.installCli.link":"{cli} \\u5B89\\u88C5\\u8BF4\\u660E","env.remedy.installAlma.summary":"\\u5B89\\u88C5 Alma\\uFF0C\\u6216\\u628A ALMA_CLI_COMMAND \\u6307\\u5230 Alma \\u81EA\\u5E26\\u7684\\u547D\\u4EE4\\u884C\\uFF1B\\u6539\\u597D\\u540E\\u91CD\\u65B0\\u68C0\\u67E5\\u3002","env.remedy.installAlma.link":"Alma \\u4E0B\\u8F7D\\u4E0E\\u6587\\u6863","env.remedy.loginCli.named":"\\u767B\\u5F55 {cli}\\uFF1B\\u81EA\\u5EFA\\u5B9E\\u4F8B\\u8981\\u5728\\u767B\\u5F55\\u65F6\\u586B\\u5B9E\\u4F8B\\u5730\\u5740\\uFF0C\\u767B\\u5F55\\u540E\\u91CD\\u65B0\\u68C0\\u67E5\\u3002","env.remedy.loginCli.unnamed":"\\u767B\\u5F55\\u540E\\u7AEF\\u5BF9\\u5E94\\u7684\\u547D\\u4EE4\\u884C\\u5DE5\\u5177\\uFF08gh / glab / tea\\uFF09\\uFF0C\\u767B\\u5F55\\u540E\\u91CD\\u65B0\\u68C0\\u67E5\\u3002","env.remedy.installSkill.summary":"\\u628A {skill} \\u6280\\u80FD\\u88C5\\u5230 Alma \\u626B\\u63CF\\u7684\\u6280\\u80FD\\u76EE\\u5F55\\uFF1B\\u88C5\\u597D\\u540E\\u91CD\\u65B0\\u68C0\\u67E5\\u3002","env.remedy.installSkill.unknown":"\\u7F3A\\u5931\\u6280\\u80FD","env.remedy.installSkill.link":"mattpocock/skills \\u4ED3\\u5E93","env.remedy.initWorkspace.summary":"\\u8BA9 agent \\u8FD0\\u884C {skill}\\uFF0C\\u628A\\u5DE5\\u4F5C\\u533A\\u6309\\u9762\\u677F\\u8981\\u6C42\\u521D\\u59CB\\u5316\\u3002","env.remedy.initWorkspace.prompt":"\\u521D\\u59CB\\u5316\\u5F53\\u524D\\u5DE5\\u4F5C\\u533A\\u3002\\u73AF\\u5883\\u68C0\\u67E5\\u9879\\u300C{title}\\u300D\\u672A\\u901A\\u8FC7\\uFF1A{detail}\\u3002","env.remedy.initWorkspace.promptTail":"\\u6309\\u6280\\u80FD\\u5B8C\\u6210\\u521D\\u59CB\\u5316\\u540E\\u544A\\u8BC9\\u6211\\uFF0C\\u6211\\u518D\\u91CD\\u65B0\\u68C0\\u67E5\\u3002","env.remedy.placeLocalIssues.summary":"\\u628A\\u5DE5\\u5355\\u653E\\u8FDB\\u5DE5\\u4F5C\\u533A\\u7684 .scratch/<feature>/issues/\\uFF0C\\u6BCF\\u4E2A\\u6587\\u4EF6\\u5F00\\u5934\\u5199 Status: \\u884C\\uFF1B\\u7EA6\\u5B9A\\u89C1 docs/local-issues.md\\u3002","env.remedy.placeLocalIssues.prompt":"\\u73AF\\u5883\\u68C0\\u67E5\\u9879\\u300C{title}\\u300D\\u672A\\u901A\\u8FC7\\uFF1A{detail}\\u3002\\u6309 docs/local-issues.md \\u7684\\u7EA6\\u5B9A\\uFF0C\\u5728\\u5F53\\u524D\\u5DE5\\u4F5C\\u533A\\u7684 .scratch/<feature>/issues/ \\u4E0B\\u8865\\u4E0A\\u672C\\u5730\\u5DE5\\u5355\\u6587\\u4EF6\\uFF08\\u6587\\u4EF6\\u540D\\u4EE5\\u7F16\\u53F7\\u5F00\\u5934\\uFF0C\\u5F00\\u5934\\u5199 # \\u6807\\u9898 \\u4E0E Status: \\u884C\\uFF09\\u3002\\u653E\\u597D\\u540E\\u544A\\u8BC9\\u6211\\uFF0C\\u6211\\u518D\\u91CD\\u65B0\\u68C0\\u67E5\\u3002","env.remedy.checkRepositoryAccess.summary":"\\u6838\\u5BF9\\u5F53\\u524D\\u8D26\\u53F7\\u5BF9 {repository} \\u7684\\u8BBF\\u95EE\\u6743\\u9650\\uFF1B\\u547D\\u4EE4\\u53EA\\u8BFB\\uFF0C\\u4E0D\\u4F1A\\u6539\\u52A8\\u4ED3\\u5E93\\u3002","env.remedy.remoteRepository":"\\u8FDC\\u7AEF\\u4ED3\\u5E93","env.remedy.checkRemoteAddress.summary":"\\u6838\\u5BF9 origin \\u6307\\u5411\\u7684\\u4ED3\\u5E93\\u5730\\u5740\\uFF1B\\u8FDC\\u7AEF\\u5199\\u9519\\u65F6\\u5148\\u6539\\u6B63\\uFF0C\\u518D\\u91CD\\u65B0\\u68C0\\u67E5\\u3002","env.remedy.checkNetwork.summary":"\\u7F51\\u7EDC\\u4E0D\\u53EF\\u8FBE\\uFF1A\\u68C0\\u67E5\\u4EE3\\u7406\\u4E0E\\u7F51\\u7EDC\\u8BBE\\u7F6E\\uFF0C\\u786E\\u8BA4\\u80FD\\u8BBF\\u95EE\\u4EE3\\u7801\\u6258\\u7BA1\\u670D\\u52A1\\u540E\\u91CD\\u65B0\\u68C0\\u67E5\\u3002","env.remedy.checkHome.summary":"\\u5BBF\\u4E3B\\u8FDB\\u7A0B\\u6CA1\\u6709\\u53EF\\u7528\\u7684\\u7528\\u6237\\u4E3B\\u76EE\\u5F55\\u3002\\u5728\\u542F\\u52A8 Alma \\u7684\\u7EC8\\u7AEF\\u6216\\u670D\\u52A1\\u914D\\u7F6E\\u91CC\\u8BBE\\u7F6E HOME\\uFF0C\\u7136\\u540E\\u91CD\\u542F Alma\\uFF1B\\u547D\\u4EE4\\u53EA\\u6838\\u5BF9\\u5F53\\u524D\\u73AF\\u5883\\u3002","env.remedy.hostLogs":"Alma \\u7684\\u63D2\\u4EF6\\u65E5\\u5FD7\\u76EE\\u5F55","env.remedy.checkLogs.summary":"\\u63A2\\u6D4B\\u6CA1\\u6709\\u8FD4\\u56DE\\u7ED3\\u679C\\u3002\\u5BBF\\u4E3B\\u65E5\\u5FD7\\u5728 {logs} \\u4E0B\\uFF0C\\u6700\\u65B0\\u4E00\\u4EFD\\u5C31\\u662F\\u672C\\u6B21\\u542F\\u52A8\\u7684\\u62A5\\u544A\\u3002","env.remedy.fixBackend.summary":"\\u4FEE\\u597D\\u540E\\u7AEF\\u9009\\u62E9\\uFF1A\\u6838\\u5BF9 origin \\u8FDC\\u7AEF\\uFF0C\\u6216\\u8865\\u4E0A glab / tea \\u7684\\u5B89\\u88C5\\u4E0E\\u767B\\u5F55\\u3002","env.remedy.fixBackend.prompt":"\\u73AF\\u5883\\u68C0\\u67E5\\u9879\\u300C{title}\\u300D\\u672A\\u901A\\u8FC7\\uFF1A{detail}\\u3002\\u68C0\\u67E5\\u5F53\\u524D\\u4ED3\\u5E93\\u7684 origin \\u8FDC\\u7AEF\\uFF1AGitHub \\u4ED3\\u5E93\\u8981\\u6307\\u5411 github.com\\uFF1BGitLab \\u81EA\\u5EFA\\u5B9E\\u4F8B\\u9700\\u8981\\u5B89\\u88C5\\u5E76\\u767B\\u5F55 glab\\uFF1BGitea \\u5B9E\\u4F8B\\u9700\\u8981\\u5B89\\u88C5\\u5E76\\u767B\\u5F55 tea\\u3002\\u4FEE\\u597D\\u540E\\u544A\\u8BC9\\u6211\\uFF0C\\u6211\\u518D\\u91CD\\u65B0\\u68C0\\u67E5\\u3002","env.remedy.retry.summary":"\\u91CD\\u65B0\\u68C0\\u67E5\\u4E00\\u6B21\\uFF0C\\u786E\\u8BA4\\u662F\\u5426\\u4E3A\\u5076\\u53D1\\u5931\\u8D25\\uFF1B\\u4ECD\\u7136\\u5931\\u8D25\\u65F6\\u770B {logs} \\u4E0B\\u6700\\u65B0\\u7684\\u542F\\u52A8\\u62A5\\u544A\\u3002","env.remedy.copyCommand":"\\u590D\\u5236\\u547D\\u4EE4","env.remedy.commandNoun":"\\u547D\\u4EE4","env.remedy.copied":"\\u5DF2\\u590D\\u5236","env.remedy.copyFailed":"\\u590D\\u5236\\u5931\\u8D25\\uFF0C\\u8BF7\\u624B\\u52A8\\u9009\\u62E9{noun}\\u3002","env.remedy.copyPrompt":"\\u590D\\u5236\\u63D0\\u793A\\u8BCD","env.remedy.copyPromptAria":"\\u590D\\u5236\\u63D0\\u793A\\u8BCD","env.remedy.manualPrompt":"\\u624B\\u52A8\\u590D\\u5236","env.remedy.manualPromptAria":"\\u624B\\u52A8\\u590D\\u5236\\u63D0\\u793A\\u8BCD","env.remedy.installing":"\\u5B89\\u88C5\\u4E2D\\u2026","env.remedy.install":"\\u5B89\\u88C5 {skill}","env.remedy.installFailed":"\\u5B89\\u88C5\\u5931\\u8D25\\uFF1A{detail}","env.remedy.installSummary":"\\u5DF2\\u5B89\\u88C5 {count} \\u4E2A\\u6280\\u80FD\\u3002","env.remedy.installSummaryPartial":"\\u5DF2\\u5B89\\u88C5 {installed} \\u4E2A\\u6280\\u80FD\\uFF0C{failed} \\u4E2A\\u5931\\u8D25\\uFF1A{reason}","env.remedy.unknownReason":"\\u672A\\u77E5\\u539F\\u56E0","detail.loading":"\\u6B63\\u5728\\u8BFB\\u53D6\\u5DE5\\u5355\\u8BE6\\u60C5\\u2026","detail.back":"\\u8FD4\\u56DE\\u5217\\u8868","detail.backHint":"\\u8FD4\\u56DE\\u5217\\u8868\\uFF08Esc\\uFF09","detail.backTo":"\\u8FD4\\u56DE {ref}","detail.backToTitle":"\\u8FD4\\u56DE {ref}\\uFF08Esc\\uFF09","detail.blockers.title":"\\u963B\\u585E\\u9879","detail.blockers.expand":"\\u5C55\\u5F00\\u67E5\\u770B\\u963B\\u585E\\u9879","detail.blockers.collapse":"\\u6536\\u8D77\\u963B\\u585E\\u9879","detail.blockers.unloaded":"\\u672A\\u52A0\\u8F7D","detail.blockers.unloadedTitle":"\\u8FD9\\u5F20\\u963B\\u585E\\u7968\\u4E0D\\u5728\\u5F53\\u524D\\u5217\\u8868\\u5FEB\\u7167\\u91CC","detail.blockers.hint":"{hint}\\uFF1B{action}","detail.blockers.openTitle":"\\u6253\\u5F00 {ref}\\uFF1A{title}","detail.blockers.toggle":"{label}\\uFF1A{hint}","detail.openInBrowser":"\\u6253\\u5F00 {url}\\uFF08\\u9ED8\\u8BA4 Alma\\uFF0CShift+Cmd/Ctrl \\u5916\\u90E8\\u6D4F\\u89C8\\u5668\\uFF09","detail.createdAt":"\\u521B\\u5EFA\\u4E8E {time}","detail.updatedAt":"\\u66F4\\u65B0\\u4E8E {time}","detail.commentCount":"{n} \\u6761\\u8BC4\\u8BBA","detail.loadFailed":"\\u8BFB\\u53D6\\u5DE5\\u5355\\u8BE6\\u60C5\\u5931\\u8D25\\u3002","detail.refresh":"\\u5237\\u65B0\\u5DE5\\u5355","detail.refreshing":"\\u6B63\\u5728\\u5237\\u65B0\\u5DE5\\u5355\\u2026","detail.refreshFailed":"\\u5237\\u65B0\\u5931\\u8D25\\uFF1A{detail}","detail.close":"\\u5173\\u95ED\\u5DE5\\u5355","detail.reopen":"\\u91CD\\u65B0\\u6253\\u5F00","detail.copyLink":"\\u590D\\u5236\\u94FE\\u63A5","detail.copyLinkWithUrl":"\\u590D\\u5236\\u94FE\\u63A5 {url}","detail.copiedLinkNotice":"\\u5DF2\\u590D\\u5236\\u94FE\\u63A5\\u5730\\u5740\\u3002","detail.linkLabel":"\\u5DE5\\u5355\\u94FE\\u63A5","detail.labels":"\\u6807\\u7B7E","detail.addLabels":"\\u6DFB\\u52A0\\u6807\\u7B7E","detail.removeLabel":"\\u79FB\\u9664\\u6807\\u7B7E {value}","detail.noLabels":"\\u65E0\\u6807\\u7B7E","detail.searchLabels":"\\u641C\\u7D22\\u6216\\u8F93\\u5165\\u6807\\u7B7E","detail.assignees":"\\u5206\\u914D\\u4EBA","detail.addAssignees":"\\u6DFB\\u52A0\\u5206\\u914D\\u4EBA","detail.removeAssignee":"\\u79FB\\u9664\\u5206\\u914D\\u4EBA {value}","detail.unassigned":"\\u672A\\u5206\\u914D","detail.searchAssignees":"\\u641C\\u7D22\\u6216\\u8F93\\u5165\\u7528\\u6237\\u540D","detail.assignSelf":"\\u5206\\u914D\\u7ED9\\u6211","detail.unsupported":"\\u5F53\\u524D\\u540E\\u7AEF\\uFF08{backend}\\uFF09\\u4E0D\\u652F\\u6301{actions}\\u3002","detail.unsupported.labels":"\\u4FEE\\u6539\\u6807\\u7B7E","detail.unsupported.assignees":"\\u4FEE\\u6539\\u5206\\u914D\\u4EBA","detail.unsupported.state":"\\u5173\\u95ED\\u6216\\u91CD\\u5F00","detail.unsupported.link":"\\u63D0\\u4F9B\\u94FE\\u63A5\\u5730\\u5740","detail.body":"\\u6B63\\u6587","detail.noBody":"\\u8FD9\\u5F20\\u5DE5\\u5355\\u6CA1\\u6709\\u6B63\\u6587\\u3002","detail.comments":"\\u8BC4\\u8BBA\\uFF08{n}\\uFF09","detail.noComments":"\\u8FD8\\u6CA1\\u6709\\u8BC4\\u8BBA\\u3002","detail.commentBy":"{author}\\u7684\\u8BC4\\u8BBA","detail.unnamed":"\\u672A\\u7F72\\u540D","detail.verb.created":"\\u521B\\u5EFA\\u4E8E","detail.verb.commented":"\\u8BC4\\u8BBA\\u4E8E","detail.authorBadge":"\\u4F5C\\u8005","detail.more":"\\u66F4\\u591A\\u64CD\\u4F5C","detail.delete.menu":"\\u5220\\u9664\\u5DE5\\u5355\\u2026","detail.delete.title":"\\u6C38\\u4E45\\u5220\\u9664 {ref}\\uFF1F","detail.delete.body":"\\u300C{title}\\u300D\\u548C\\u5B83\\u7684\\u5168\\u90E8\\u8BC4\\u8BBA\\u4F1A\\u4ECE {backend} \\u4E0A\\u5220\\u9664\\uFF0C\\u65E0\\u6CD5\\u6062\\u590D\\u3002","detail.delete.confirmPrefix":"\\u8F93\\u5165 ","detail.delete.confirmSuffix":" \\u786E\\u8BA4\\uFF1A","detail.delete.deleting":"\\u6B63\\u5728\\u5220\\u9664\\u2026","detail.delete.confirm":"\\u6C38\\u4E45\\u5220\\u9664","detail.combobox.aria":"\\u8981\\u6DFB\\u52A0\\u7684{name}","detail.combobox.suggestions":"\\u5019\\u9009","detail.combobox.loading":"\\u6B63\\u5728\\u8BFB\\u53D6\\u5019\\u9009\\u2026","detail.combobox.unavailable":"{reason}\\u53EF\\u4EE5\\u76F4\\u63A5\\u8F93\\u5165\\u540E\\u56DE\\u8F66\\u6DFB\\u52A0\\u3002","detail.combobox.noMore":"\\u6CA1\\u6709\\u66F4\\u591A\\u5019\\u9009\\u3002","detail.combobox.noMatch":"\\u6CA1\\u6709\\u5339\\u914D\\u7684\\u5019\\u9009\\uFF0C\\u56DE\\u8F66\\u6DFB\\u52A0\\u201C{query}\\u201D\\u3002","detail.optionsFailed":"\\u8BFB\\u53D6\\u5019\\u9009\\u5931\\u8D25\\uFF1A{detail}","avatar.role.creator":"\\u521B\\u5EFA\\u4EBA","avatar.role.commenter":"\\u8BC4\\u8BBA\\u4F5C\\u8005","avatar.role.assignee":"\\u5206\\u914D\\u4EBA","avatar.role.candidate":"\\u53EF\\u5206\\u914D\\u7528\\u6237","avatar.unnamed":"\\u672A\\u7F72\\u540D","avatar.label":"{role}\\uFF1A{name}","author.title":"{name}\\uFF08@{login}\\uFF09","skill.action.closed":"\\u5DF2\\u5173\\u95ED","skill.action.blocked":"\\u963B\\u585E {n}","skill.action.wontfix":"wontfix","skill.action.readyForHuman":"\\u9700\\u4EBA\\u5DE5\\u5B9E\\u73B0","skill.hint.closed":"\\u5DE5\\u5355\\u5DF2\\u5173\\u95ED\\uFF0C\\u4E0D\\u518D\\u5F00\\u5DE5","skill.hint.blocked":"\\u8FD8\\u6709\\u672A\\u5173\\u95ED\\u7684\\u963B\\u585E\\u5DE5\\u5355\\uFF0C\\u4F9D\\u8D56\\u89E3\\u5F00\\u540E\\u624D\\u5F00\\u5DE5","skill.hint.wontfix":"\\u5DF2\\u6807\\u8BB0 wontfix\\uFF0C\\u4E0D\\u518D\\u5904\\u7406","skill.hint.readyForHuman":"\\u5DF2\\u6807\\u8BB0 ready-for-human\\uFF0C\\u7531\\u4EBA\\u5DE5\\u5B9E\\u73B0","skill.hint.needsTriage":"\\u5E26 needs-triage\\uFF0C\\u5148\\u6309 triage \\u72B6\\u6001\\u673A\\u5B9A\\u6027\\u5E76\\u8865\\u6807\\u7B7E","skill.hint.needsInfo":"\\u5E26 needs-info\\uFF0C\\u5148\\u8FFD\\u95EE\\u7F3A\\u5931\\u4FE1\\u606F","skill.hint.bug":"\\u5E26 ready-for-agent \\u4E14\\u5206\\u7C7B\\u4E3A bug\\uFF0C\\u5148\\u5EFA\\u7ACB\\u590D\\u73B0\\u56DE\\u8DEF\\u518D\\u5B9A\\u4F4D\\u6839\\u56E0","skill.hint.readyForAgent":"\\u5E26 ready-for-agent\\uFF0C\\u6309\\u89C4\\u683C\\u5B9E\\u73B0","skill.hint.untriaged":"\\u6CA1\\u6709 triage \\u72B6\\u6001\\u6807\\u7B7E\\uFF0C\\u5148\\u6309\\u72B6\\u6001\\u673A\\u5206\\u7C7B","skill.badge.aria":"{label}\\uFF1A{hint}","skill.badge.copiedHint":"{hint}\\uFF1B\\u63D0\\u793A\\u8BCD\\u5DF2\\u590D\\u5236","worktree.reason.closed":"\\u5DE5\\u5355\\u5DF2\\u5173\\u95ED","worktree.reason.blocked":"\\u8FD8\\u6709\\u672A\\u5173\\u95ED\\u7684\\u963B\\u585E\\u7968","worktree.reason.blockedCount":"\\u8FD8\\u6709 {n} \\u5F20\\u672A\\u5173\\u95ED\\u7684\\u963B\\u585E\\u7968","worktree.reason.localOnly":"\\u672C\\u5730\\u5DE5\\u5355\\u6CA1\\u6709\\u8FDC\\u7AEF\\u94FE\\u63A5\\uFF0C\\u65E0\\u6CD5\\u6302\\u5230 worktree","worktree.action":"\\u5EFA worktree","worktree.actionCompact":"worktree","worktree.busy":"\\u521B\\u5EFA\\u4E2D\\u2026","worktree.busyHint":"\\u6B63\\u5728\\u67E5\\u627E\\u6216\\u521B\\u5EFA worktree\\uFF0C\\u8BF7\\u7A0D\\u5019","worktree.hint":"\\u521B\\u5EFA\\u6216\\u5B9A\\u4F4D\\u5DE5\\u5355\\u7684 Git \\u5DE5\\u4F5C\\u6811\\uFF0C\\u4E0D\\u542F\\u52A8\\u4F1A\\u8BDD","worktree.aria":"{action}\\uFF1A{hint}","worktree.notice.created":"\\u5DF2\\u521B\\u5EFA Git \\u5DE5\\u4F5C\\u6811\\uFF0C\\u672A\\u786E\\u8BA4 Alma \\u767B\\u8BB0\\u3002\\u53EF\\u4F7F\\u7528\\u4E0B\\u65B9\\u8DEF\\u5F84\\u3002","worktree.notice.registered":"\\u5DF2\\u767B\\u8BB0\\u5230 Alma\\u3002\\u53EF\\u5728\\u8F93\\u5165\\u680F\\u5DE6\\u4E0B\\u89D2\\u7684\\u9879\\u76EE\\u9009\\u62E9\\u5668\\u4E2D\\u5C55\\u5F00\\u7236\\u5DE5\\u7A0B\\u67E5\\u770B\\u5DE5\\u4F5C\\u6811\\u3002","worktree.notice.existing":"\\u5DF2\\u627E\\u5230\\u8FD9\\u5F20\\u5DE5\\u5355\\u5173\\u8054\\u7684 Git \\u5DE5\\u4F5C\\u6811\\u3002","worktree.herdr":"\\u65B0\\u5EFA Herdr \\u4F1A\\u8BDD\\uFF08Codex\\uFF09","worktree.herdrHint":"\\u5728\\u6B64\\u5DE5\\u4F5C\\u6811\\u4E2D\\u65B0\\u5EFA\\u7A7A\\u767D Codex \\u4F1A\\u8BDD\\uFF0C\\u4E0D\\u53D1\\u9001\\u4EFB\\u52A1","worktree.herdrBusy":"\\u6B63\\u5728\\u65B0\\u5EFA\\u4F1A\\u8BDD\\u2026","worktree.herdrStarted":"\\u5DF2\\u5728 Herdr \\u4E2D\\u65B0\\u5EFA\\u7A7A\\u767D Codex \\u4F1A\\u8BDD\\u3002","worktree.branch":"\\u5206\\u652F","worktree.path":"\\u8DEF\\u5F84","worktree.reference":"\\u5DE5\\u5355","worktree.copyPath":"\\u590D\\u5236\\u8DEF\\u5F84","worktree.copiedPath":"\\u5DF2\\u590D\\u5236\\u8DEF\\u5F84","worktree.copyFailed":"\\u590D\\u5236\\u5931\\u8D25\\uFF0C\\u8BF7\\u624B\\u52A8\\u9009\\u4E2D\\u8DEF\\u5F84\\u3002","worktree.openEnvCheck":"\\u67E5\\u770B\\u73AF\\u5883\\u68C0\\u67E5","copy.copied":"\\u63D0\\u793A\\u8BCD\\u5DF2\\u590D\\u5236\\u5230\\u526A\\u8D34\\u677F\\uFF0C\\u7C98\\u8D34\\u5230\\u4F1A\\u8BDD\\u91CC\\u5373\\u53EF\\u4F7F\\u7528\\u3002","copy.manualHint":"\\u4E0B\\u9762\\u7684\\u6587\\u672C\\u6846\\u5DF2\\u5168\\u9009\\uFF0C\\u6309 \\u2318C \\u590D\\u5236\\u3002","copy.manualNotice":"{reason}\\u4E0B\\u9762\\u7684\\u6587\\u672C\\u6846\\u5DF2\\u5168\\u9009\\uFF0C\\u6309 \\u2318C \\u590D\\u5236\\u3002","copy.clipboardUnavailable":"\\u590D\\u5236\\u5931\\u8D25\\uFF1A\\u5F53\\u524D\\u73AF\\u5883\\u4E0D\\u5141\\u8BB8\\u5199\\u5165\\u526A\\u8D34\\u677F\\u3002","copy.fieldAria":"\\u63D0\\u793A\\u8BCD\\uFF0C\\u624B\\u52A8\\u590D\\u5236","error.gh-missing":"\\u672A\\u627E\\u5230 gh \\u547D\\u4EE4\\uFF0C\\u8BF7\\u5148\\u5B89\\u88C5 GitHub CLI\\uFF08https://cli.github.com\\uFF09\\u3002","error.gh-unauthenticated":"gh \\u672A\\u767B\\u5F55\\uFF0C\\u8BF7\\u8FD0\\u884C gh auth login \\u540E\\u91CD\\u8BD5\\u3002","error.glab-missing":"\\u672A\\u627E\\u5230 glab \\u547D\\u4EE4\\uFF0C\\u8BF7\\u5148\\u5B89\\u88C5 GitLab CLI\\uFF08https://gitlab.com/gitlab-org/cli\\uFF09\\u3002","error.glab-unauthenticated":"glab \\u672A\\u767B\\u5F55\\u6216\\u4EE4\\u724C\\u5DF2\\u5931\\u6548\\uFF0C\\u8BF7\\u8FD0\\u884C glab auth login \\u540E\\u91CD\\u8BD5\\u3002","error.tea-missing":"\\u672A\\u627E\\u5230 tea \\u547D\\u4EE4\\uFF0C\\u8BF7\\u5148\\u5B89\\u88C5 Gitea CLI\\uFF08https://gitea.com/gitea/tea\\uFF09\\u3002","error.tea-unauthenticated":"tea \\u672A\\u767B\\u5F55\\u8BE5\\u5B9E\\u4F8B\\u6216\\u4EE4\\u724C\\u5DF2\\u5931\\u6548\\uFF0C\\u8BF7\\u8FD0\\u884C tea login add \\u540E\\u91CD\\u8BD5\\u3002","error.markdown-read-failed":"\\u8BFB\\u53D6 .scratch \\u91CC\\u7684\\u5DE5\\u5355\\u5931\\u8D25\\uFF0C\\u8BF7\\u68C0\\u67E5\\u6587\\u4EF6\\u8BFB\\u53D6\\u6743\\u9650\\u3002","error.ticket-not-found":"\\u627E\\u4E0D\\u5230\\u8FD9\\u5F20\\u5DE5\\u5355\\uFF0C\\u5B83\\u53EF\\u80FD\\u5DF2\\u88AB\\u5220\\u9664\\u3002","error.alma-missing":"\\u672A\\u627E\\u5230 Alma \\u547D\\u4EE4\\u884C\\uFF0C\\u8BF7\\u5148\\u5728\\u73AF\\u5883\\u68C0\\u67E5\\u91CC\\u786E\\u8BA4\\u5B89\\u88C5\\u6216\\u8BBE\\u7F6E ALMA_CLI_COMMAND\\u3002","error.viewEnvCheck":"\\u67E5\\u770B\\u73AF\\u5883\\u68C0\\u67E5","error.noWorkspaceTickets":"\\u5F53\\u524D\\u4F1A\\u8BDD\\u6CA1\\u6709\\u5DE5\\u4F5C\\u533A\\u76EE\\u5F55\\uFF0C\\u65E0\\u6CD5\\u8BFB\\u53D6\\u5DE5\\u5355\\u3002","error.staleData":"\\u6570\\u636E\\u53EF\\u80FD\\u4E0D\\u662F\\u6700\\u65B0\\u7684","error.bridgeUnavailable":"Alma \\u63D2\\u4EF6\\u6865\\u4E0D\\u53EF\\u7528","error.badResponse":"worker \\u8FD4\\u56DE\\u7684\\u54CD\\u5E94\\u683C\\u5F0F\\u4E0D\\u6B63\\u786E\\u3002","error.requestFailedUnknown":"\\u8BF7\\u6C42 worker \\u5931\\u8D25\\uFF1A\\u672A\\u77E5\\u9519\\u8BEF","error.requestFailed":"\\u8BF7\\u6C42 worker \\u5931\\u8D25\\uFF1A{message}{suffix}","error.requestCodeSuffix":"\\uFF08{code}\\uFF09","workspace.pickerTitle":"\\u8BA4\\u4E0D\\u5230\\u5F53\\u524D\\u5DE5\\u4F5C\\u533A\\uFF0C\\u70B9\\u300C\\u4F7F\\u7528\\u300D\\u9009\\u4E00\\u4E2A\\u4ED3\\u5E93\\u76EE\\u5F55\\uFF1A","workspace.use":"\\u4F7F\\u7528","workspace.useAria":"\\u4F7F\\u7528 {label}","help.back":"\\u2190 \\u8FD4\\u56DE","help.title":"\\u6D41\\u7A0B\\u5E2E\\u52A9","help.intro":"\\u5165\\u6C60\\u53EA\\u5EFA\\u7968\\u3001\\u4E0D\\u5904\\u7406\\uFF1B\\u5904\\u7406\\u4ECE\\u7968\\u51FA\\u53D1\\uFF0C\\u6BCF\\u4E00\\u6B65\\u90FD\\u5728\\u547D\\u4EE4\\u4E4B\\u95F4\\u505C\\u4E0B\\uFF0C\\u7B49\\u4F60\\u53D1\\u4E0B\\u4E00\\u6761\\u547D\\u4EE4\\u3002","help.tabsAria":"\\u573A\\u666F","help.legend.plugin":"mattwf- \\u63D2\\u4EF6\\u547D\\u4EE4","help.legend.matt":"matt \\u6280\\u80FD","help.legend.stop":"agent \\u505C\\u4E0B\\uFF0C\\u7B49\\u4F60\\u53D1\\u4E0B\\u4E00\\u6761\\u547D\\u4EE4","manualSkill.title":"\\u624B\\u52A8\\u6280\\u80FD\\uFF08\\u4E0D\\u81EA\\u52A8\\u63A8\\u8350\\uFF09","manualSkill.help.intro":"\\u9762\\u677F\\u53EA\\u5728\\u80FD\\u4ECE\\u6807\\u7B7E\\u6216\\u9636\\u6BB5\\u63A8\\u5BFC\\u65F6\\u63A8\\u8350\\u6280\\u80FD\\u3002\\u4E0B\\u9762\\u8FD9\\u4E9B\\u53D6\\u51B3\\u4E8E\\u5F53\\u524D\\u95EE\\u9898\\uFF0C\\u7531\\u4F60\\u51B3\\u5B9A\\u4F55\\u65F6\\u89E6\\u53D1\\uFF1B\\u5728\\u5DE5\\u5355\\u884C\\u6216\\u5DE5\\u5355\\u8BE6\\u60C5\\u5934\\u90E8\\u7684\\u300C\\u624B\\u52A8\\u6280\\u80FD\\u300D\\u83DC\\u5355\\u91CC\\u9009\\u4E00\\u9879\\uFF0C\\u628A\\u624B\\u52BF\\u548C\\u5DE5\\u5355\\u5F15\\u7528\\u590D\\u5236\\u5230\\u526A\\u8D34\\u677F\\uFF0C\\u518D\\u7C98\\u5230\\u4F60\\u8981\\u7528\\u7684\\u4F1A\\u8BDD\\u91CC\\u3002","manualSkill.research":"\\u9700\\u8981\\u5916\\u90E8\\u4F9D\\u636E\\uFF08\\u5B98\\u65B9\\u6587\\u6863\\u3001API \\u884C\\u4E3A\\u3001\\u540C\\u7C7B\\u5B9E\\u73B0\\uFF09\\u624D\\u80FD\\u51B3\\u5B9A\\u505A\\u6CD5\\u65F6\\uFF0C\\u5148\\u67E5\\u8BC1\\u5E76\\u628A\\u5E26\\u51FA\\u5904\\u7684\\u7ED3\\u8BBA\\u6574\\u7406\\u6210\\u4ED3\\u5E93\\u91CC\\u7684 Markdown\\u3002","manualSkill.codebaseDesign":"\\u5B9E\\u73B0\\u524D\\u8981\\u5B9A\\u6A21\\u5757\\u843D\\u70B9\\u3001\\u63A5\\u53E3\\u5F62\\u72B6\\u6216 seam \\u65F6\\uFF0C\\u5148\\u7528\\u6DF1\\u6A21\\u5757\\u8BCD\\u6C47\\u628A\\u8BBE\\u8BA1\\u8BB2\\u6E05\\u695A\\uFF0C\\u518D\\u52A8\\u624B\\u3002","manualSkill.prototype":"\\u72B6\\u6001\\u6A21\\u578B\\u3001\\u4E1A\\u52A1\\u903B\\u8F91\\u6216\\u4EA4\\u4E92\\u5916\\u89C2\\u5728\\u7EB8\\u4E0A\\u5B9A\\u4E0D\\u4E0B\\u6765\\u65F6\\uFF0C\\u5148\\u5199\\u4E00\\u4E2A\\u53EF\\u4E22\\u5F03\\u7684\\u539F\\u578B\\uFF0C\\u7528\\u4E00\\u4E2A\\u80FD\\u8FD0\\u884C\\u6216\\u80FD\\u770B\\u89C1\\u7684\\u7B54\\u6848\\u518D\\u8BA8\\u8BBA\\u3002","manualSkill.copy":"\\u590D\\u5236\\u5230\\u526A\\u8D34\\u677F\\uFF1A{prompt}","manualSkill.copiedTitle":"\\u5DF2\\u590D\\u5236\\uFF1A{prompt}","manualSkill.label":"\\u624B\\u52A8\\u6280\\u80FD","manualSkill.menuHint":"\\u6309\\u5F53\\u524D\\u95EE\\u9898\\u9009\\u62E9","manualSkill.triggerHint":"\\u9762\\u677F\\u4E0D\\u81EA\\u52A8\\u63A8\\u8350\\uFF1B\\u6309\\u5F53\\u524D\\u95EE\\u9898\\u9009\\u62E9\\u8981\\u590D\\u5236\\u7684\\u6280\\u80FD\\u624B\\u52BF","flow.command.intakeBug.summary":"\\u628A\\u7F3A\\u9677\\u62A5\\u544A\\u5199\\u6210\\u539F\\u59CB\\u5DE5\\u5355","flow.command.intakeFeature.summary":"\\u628A\\u9700\\u6C42\\u5199\\u6210\\u539F\\u59CB\\u5DE5\\u5355","flow.command.triage.summary":"\\u5B9A\\u6027\\u539F\\u59CB\\u5DE5\\u5355","flow.command.toSpec.summary":"\\u5199\\u6210\\u89C4\\u683C","flow.command.toTickets.summary":"\\u62C6\\u6210\\u53EF\\u63A5\\u7684\\u5DE5\\u5355","flow.command.grillWithDocs.summary":"\\u8BBF\\u8C08\\u9700\\u6C42","flow.command.wayfinder.summary":"\\u753B\\u51B3\\u7B56\\u5730\\u56FE","flow.command.diagnosingBugs.summary":"\\u8BCA\\u65AD\\u96BE\\u67E5\\u7684\\u7F3A\\u9677","flow.command.implement.summary":"\\u6309\\u89C4\\u683C\\u5B9E\\u73B0","flow.command.codeReview.summary":"\\u4E24\\u8F74\\u8BC4\\u5BA1\\u6539\\u52A8","flow.command.pr.summary":"\\u5199 PR \\u6B63\\u6587","flow.command.intakeBug.description":"\\u628A\\u7F3A\\u9677\\u62A5\\u544A\\u5199\\u6210\\u539F\\u59CB\\u5DE5\\u5355\\uFF1B\\u53EA\\u5165\\u6C60\\uFF0C\\u4E0D\\u5904\\u7406\\u3002","flow.command.intakeFeature.description":"\\u628A\\u9700\\u6C42\\u5199\\u6210\\u539F\\u59CB\\u5DE5\\u5355\\uFF1B\\u53EA\\u5165\\u6C60\\uFF0C\\u4E0D\\u5904\\u7406\\u3002","intake.bug.slot1":"\\u73B0\\u8C61\\uFF1A","intake.bug.slot2":"\\u590D\\u73B0\\u6B65\\u9AA4\\uFF1A","intake.bug.slot3":"\\u9884\\u671F\\u884C\\u4E3A\\uFF1A","intake.feature.slot1":"\\u9700\\u6C42\\uFF08\\u4E00\\u53E5\\u8BDD\\uFF09\\uFF1A","flow.diagram.intake-triage.title":"\\u5165\\u6C60\\u4E0E triage","flow.diagram.intake-triage.summary":"\\u539F\\u59CB\\u62A5\\u544A\\u5148\\u53D8\\u6210\\u6C60\\u91CC\\u7684\\u7968\\uFF0C\\u518D\\u7531 triage \\u5B9A\\u6027\\u3002","flow.diagram.feature-chain.title":"\\u9700\\u6C42\\u94FE","flow.diagram.feature-chain.summary":"\\u9700\\u6C42\\u5148\\u5165\\u6C60\\uFF0C\\u518D\\u6309\\u60C5\\u51B5\\u8D70\\u5B9A\\u6027\\u3001\\u8BBF\\u8C08\\u6216\\u753B\\u56FE\\uFF1B\\u4E4B\\u540E\\u5199\\u89C4\\u683C\\u3001\\u62C6\\u7968\\u3001\\u5B9E\\u73B0\\u3002","flow.diagram.bug-chain.title":"\\u7F3A\\u9677\\u94FE","flow.diagram.bug-chain.summary":"\\u7F3A\\u9677\\u4E00\\u5F8B\\u5148 triage\\uFF1B\\u96BE\\u67E5\\u7684\\u518D\\u8BCA\\u65AD\\uFF0C\\u6839\\u56E0\\u6E05\\u695A\\u7684\\u76F4\\u63A5\\u5B9E\\u73B0\\u3002","flow.diagram.choose-interview.title":"\\u8BBF\\u8C08\\u8FD8\\u662F\\u753B\\u56FE","flow.diagram.choose-interview.summary":"\\u9700\\u6C42\\u9700\\u8981\\u8BA8\\u8BBA\\u65F6\\uFF0C\\u6309\\u4E00\\u4E2A\\u4F1A\\u8BDD\\u88C5\\u4E0D\\u88C5\\u5F97\\u4E0B\\u6765\\u9009\\u3002","flow.node.defect":"\\u7F3A\\u9677","flow.node.feature":"\\u9700\\u6C42","flow.node.triage":"\\u5B9A\\u6027","flow.node.feature-chain.intakeFeature":"\\u4E00\\u53E5\\u8BDD\\u9700\\u6C42","flow.node.feature-chain.triage":"\\u9ED8\\u8BA4","flow.node.feature-chain.toSpec":"\\u8BA8\\u8BBA\\u5DF2\\u6E05\\u695A","flow.node.feature-chain.grillWithDocs":"\\u9700\\u6C42\\u8FD8\\u6A21\\u7CCA","flow.node.feature-chain.wayfinder":"\\u4E00\\u4E2A\\u4F1A\\u8BDD\\u88C5\\u4E0D\\u4E0B","flow.node.feature-chain.toSpecAfter":"\\u8D70\\u5B8C\\u4E4B\\u540E","flow.node.bug-chain.intakeBug":"\\u4E09\\u884C\\u69FD\\u4F4D","flow.node.bug-chain.diagnose":"\\u786E\\u5B9E\\u96BE\\u67E5","flow.node.bug-chain.implement":"\\u6839\\u56E0\\u5DF2\\u7ECF\\u6E05\\u695A","flow.node.bug-chain.implementAfter":"\\u8BCA\\u65AD\\u4E4B\\u540E","flow.node.choose-interview.state":"\\u9700\\u6C42\\u9700\\u8981\\u8BA8\\u8BBA","flow.node.choose-interview.grill":"\\u4E00\\u4E2A\\u4F1A\\u8BDD\\u88C5\\u5F97\\u4E0B","flow.node.choose-interview.wayfinder":"\\u4E00\\u4E2A\\u4F1A\\u8BDD\\u88C5\\u4E0D\\u4E0B","flow.diagram.after-implement.title":"\\u5B9E\\u73B0\\u4E4B\\u540E","flow.diagram.after-implement.summary":"\\u5B9E\\u73B0\\u5B8C\\u6210\\u540E\\u5148\\u8BC4\\u5BA1\\uFF1B\\u8BC4\\u5BA1\\u610F\\u89C1\\u4FEE\\u5B8C\\u518D\\u5199 PR \\u6B63\\u6587\\uFF0C\\u5408\\u5E76\\u540E\\u5173\\u7968\\u3002","flow.node.after-implement.done":"\\u5B9E\\u73B0\\u5B8C\\u6210","flow.node.after-implement.codeReview":"\\u4E24\\u8F74\\u8BC4\\u5BA1","flow.node.after-implement.reviewed":"\\u8BC4\\u5BA1\\u610F\\u89C1\\u5DF2\\u4FEE\\u5B8C","flow.node.after-implement.pr":"\\u5199 PR \\u6B63\\u6587","flow.node.after-implement.merged":"\\u5DF2\\u5408\\u5E76\\u3001\\u7968\\u5DF2\\u5173\\u95ED"},D_={"bot.bound":"Linked repository","bot.unbound":"No project linked. Using local tickets.","bot.choose":"Select a project repository","bot.identity":"Bot or project identity mismatch","bot.profile":"Cannot read Alma profile. Check permissions or maintenance status.","bot.format":"Unsupported Alma profile format","bot.host":"Cannot verify local host","bot.setup":"Local repository unavailable or setup lookup failed","bot.catalog":"Incomplete workspace list or repository mismatch","bot.remote":"Git remote differs from project","bot.disabled":"Bot project lookup disabled","common.viewGroup":"View","common.comma":", ","common.listSeparator":", ","common.period":".","common.loadingTickets":"Loading tickets\\u2026","common.live":"Live","common.cache":"Local cache","common.identifyingRepository":"Identifying repository\\u2026","common.unknownRepository":"No repository identified","common.noSnapshot":"No snapshot yet","common.refresh":"Refresh","common.refreshBusy":"Refreshing\\u2026","common.recheck":"Check again","common.recheckBusy":"Checking\\u2026","common.retry":"Retry","common.cancel":"Cancel","common.dismiss":"Dismiss","common.add":"Add","common.copied":"Copied","view.tickets":"Tickets","view.overview":"Overview","view.env":"Environment","view.help":"Workflow help","language.label":"Language","language.effective":"Current: {language}","language.autoEffective":"Follow host ({language})","language.zhCN":"\\u4E2D\\u6587","language.en":"English","time.justNow":"just now","time.minutesAgo":"{n} minutes ago","time.hoursAgo":"{n} hours ago","time.daysAgo":"{n} days ago","backend.markdown":"Local","backend.markdownFull":"Local Markdown","backend.unknown":"Not determined","status.ready":"Ready","status.blocked":"Blocked","status.open":"Open","status.closed":"Closed","category.bug":"bug","category.enhancement":"enhancement","category.untriaged":"Untriaged","tickets.loadedTotal":"Loaded {loaded} of {total}","tickets.emptyRepo":"No tickets in this repository yet.","tickets.emptyFiltered":"No tickets match the current filter.","tickets.emptySearch":"No tickets match \\u201C{keyword}\\u201D.","tickets.search.label":"Search tickets","tickets.search.placeholder":"Search tickets","tickets.search.clear":"Clear search","tickets.loadMoreRemaining":"{count} more not loaded","tickets.loadMoreHint":"Load more tickets","tickets.loadingMore":"Loading\\u2026","tickets.loadMore":"Load more","tickets.refreshTitle":"Refresh (Shift+click: refetch all, ignoring the local store)","tickets.newFeature":"New feature","tickets.newFeatureHint":"Copy the feature intake prompt to the clipboard","tickets.newFeatureLabel":"New feature: copy prompt","tickets.newBug":"bug","tickets.newBugHint":"Copy the bug intake prompt to the clipboard","tickets.newBugLabel":"bug: copy prompt","tickets.filterGroup":"Status filter","tickets.layoutGroup":"Layout","tickets.layout.flat":"Flat","tickets.layout.hierarchy":"Hierarchy","tickets.layout.flatHint":"Flat: every ticket follows the current sort in one list","tickets.layout.nativeHint":"Hierarchy: relationships come from GitHub sub-issues","tickets.layout.conventionHint":"Hierarchy: relationships come from the Parent: line in local tickets","tickets.layout.giteaHint":"Hierarchy: relationships come from the first-line Part of convention in Gitea issue bodies","tickets.layout.gitlabHint":"Hierarchy: relationships come from GitLab work item hierarchy; epic groups are not in the list","tickets.layout.unavailableGitlab":"This refresh could not read the GitLab work item hierarchy, so hierarchy layout is unavailable; the next refresh retries","tickets.layout.unavailable":"This backend does not provide parent-child relationships, so hierarchy layout is unavailable","tickets.layout.fallback":"This snapshot has no parent-child relationships, so the list is flat. Your preference is kept and returns when a refresh succeeds or you switch back to a capable backend.","tickets.layout.coverage":"Parent-child relationships cover only the {loaded} loaded of {total} tickets; load more to fill the rest.","tickets.childCount":"{count} sub-tickets","tickets.collapse":"Collapse sub-tickets","tickets.expand":"Expand sub-tickets","tickets.parentOutside":"Parent {parent} (not in list)","tickets.parentOutsideHint":"The parent may be filtered out, not loaded yet, in another repository, or a GitLab epic; loading more or changing the filter may fill it in.","tickets.sortGroup":"Sort","tickets.sortField":"Sort field","tickets.sortAscHint":"Ascending; click for descending","tickets.sortDescHint":"Descending; click for ascending","tickets.filter.all":"All","tickets.filter.open":"Open","tickets.filter.closed":"Closed","tickets.filter.blocked":"Blocked","tickets.filter.ready":"Ready","tickets.people.group":"My ticket filters","tickets.people.assigned":"Assigned to me","tickets.people.assignedHint":"Show only tickets assigned to me; counts follow the status filter","tickets.people.created":"Created by me","tickets.people.createdHint":"Show only tickets I created; counts follow the status filter","tickets.people.clear":"Clear","tickets.people.viewer":"@{login}","tickets.people.viewerHint":"People filters match the current login @{login}","tickets.sort.status":"Status","tickets.sort.updated":"Updated","tickets.sort.created":"Created","tickets.sort.number":"Number","tickets.sort.title":"Title","tickets.row.trigger":"Row details","tickets.row.author":"Author","tickets.row.createdAt":"Created time","tickets.row.updatedAt":"Updated time","tickets.row.assignees":"Assignees","tickets.row.created":"Created {age}","tickets.row.updated":"Updated {age}","tickets.row.timeSeparator":" \\xB7 ","tickets.row.assigneesLabel":"Assignees: {names}","tickets.row.assigneesSeparator":", ","tickets.hover.labels":"Labels","tickets.hover.created":"Created","tickets.hover.updated":"Updated","tickets.hover.commentsLabel":"Comments","tickets.hover.blockedLabel":"Blocked","tickets.hover.blocked":"{count} open blockers","tickets.hover.blockedRefs":"{count} open blockers: {refs}","tickets.hover.parentLabel":"Parent","tickets.hover.parentOutside":"{parent} (not in list)","tickets.hover.openHint":"Click to open details","tickets.refCopyLabel":"Copy link to {ref}","tickets.refCopyHint":"Copy link: {url}","tickets.refCopiedNotice":"Copied ticket link {ref}.","overview.loadedTickets":"Loaded {loaded} of {total}","overview.noTicketsLoaded":"No tickets loaded","overview.section.flow":"Flow","overview.opened30":"Opened in 30 days","overview.closed30":"Closed in 30 days","overview.netFlow":"Net flow","overview.count":"{n}","overview.underestimate":"may be underestimated","overview.overestimate":"may be overestimated","overview.section.age":"Freshness","overview.ageCaption":"Open tickets since last update","overview.section.composition":"Composition","overview.statusDistribution":"Status distribution","overview.categoryDistribution":"Category distribution","overview.section.attention":"Attention","overview.attentionCount":"{n}","overview.attentionEmpty":"Nothing needs special attention.","overview.metricUnavailable":"N/A","overview.sampleNote":"Sample {loaded}/{total}","overview.pressure":"Pressure","overview.pressureTierHint":"Overall tier is the heaviest of the three dimensions","overview.pressureNote":"Overall tier is the heaviest of the three dimensions","overview.pressureCoverage":"; judged on {loaded} of {total} loaded tickets.","overview.provisional":"Provisional","overview.dimensionHint":"Based on {basis}","overview.tierMeterLabel":"{name}: {tier}","overview.metric.backlog":"Open backlog","overview.metric.ready":"Ready capacity","overview.metric.triage":"Needs triage","overview.metric.blockedRatio":"Blocked share","overview.metric.chain":"Longest blocker chain","overview.metric.stalled":"Stalled","overview.metric.stale":"Stale","overview.metric.oldest":"Oldest update","overview.unit.layers":"{n} levels","overview.unit.days":"{n} days","pressure.tier.light":"Light","pressure.tier.normal":"Normal","pressure.tier.tight":"Tight","pressure.dimension.scale":"Scale","pressure.dimension.blocking":"Blocking","pressure.dimension.freshness":"Freshness","pressure.basis.scale":"open backlog and 30-day net flow","pressure.basis.blocking":"share of open tickets that are blocked","pressure.basis.freshness":"stale rate and stalled tickets","pressure.gap.no-timestamps":"The backend provides no ticket timestamps; freshness and flow metrics are unavailable.","pressure.gap.no-closed-time":"The backend provides no close time; close rate and net flow are unavailable.","pressure.gap.no-dependency-edges":"The backend provides no blocking edges; the longest blocker chain is unavailable.","pressure.facts.none":"No metric can be judged yet.","pressure.signal.backlog":"Open backlog: {n}","pressure.signal.netFlow":"30-day net flow: {sign}{n}","pressure.signal.blockedRatio":"Blocked share: {percent}","pressure.signal.staleRatio":"Stale rate: {percent}","pressure.signal.stalled":"Stalled: {n}","pressure.gapNote.no-timestamps":"no timestamp data","pressure.gapNote.no-closed-time":"no close time","pressure.gapNote.no-dependency-edges":"no dependency edges","attention.untriagedBug":"Bug not classified yet","attention.stale":"Stale: no update for {n} days","attention.mostBlocking":"Blocked by {n} open tickets","attention.oldestStalled":"Stalled: no activity for {n} days","distribution.ready":"Ready","distribution.blocked":"Blocked","distribution.open":"Other open","distribution.closed":"Closed","distribution.bug":"bug","distribution.enhancement":"enhancement","distribution.untriaged":"Untriaged","chart.opened":"Opened","chart.closed":"Closed","chart.thisWeek":"This week","chart.readoutOpened":"opened","chart.readoutClosed":"closed","chart.flowSummary":"{range}: {opened} opened{closed}","chart.flowSummaryClosed":", {n} closed","chart.ageTooltip":"{label}: {count}","chart.segmentSummaryItem":"{label} {count} ({percent})","chart.segmentTitle":"{title}: {summary}","chart.segmentTooltip":"{label}: {count} ({percent})","age.week":"Within 7 days","age.fortnight":"8\\u201314 days","age.month":"15\\u201330 days","age.older":"Over 30 days","env.summary":"Environment check {passed}/{total}","env.checkedAt":"Checked {time}","env.loading":"Checking environment\\u2026","env.noWorkspace":"This session has no workspace folder, so the environment cannot be checked. Reopen the panel inside a workspace.","env.title.home":"Home directory resolves","env.title.backend":"Ticket backend selected","env.title.backendWith":"Ticket backend selected ({backend})","env.title.cli.github":"GitHub CLI (gh) installed","env.title.cli.gitlab":"GitLab CLI (glab) installed","env.title.cli.gitea":"Gitea CLI (tea) installed","env.title.cliFallback":"Command-line tool installed","env.title.auth.github":"gh signed in","env.title.auth.gitlab":"glab signed in to the remote instance","env.title.auth.gitea":"tea signed in to the remote instance","env.title.authFallback":"Command-line tool signed in","env.title.repository.github":"GitHub repository reachable","env.title.repository.gitlab":"GitLab repository reachable","env.title.repository.gitea":"Gitea repository reachable","env.title.repositoryFallback":"Repository reachable","env.title.alma":"Alma command line available","env.title.workspace":"Workspace initialized","env.title.localIssues":"Local issues directory available","env.title.skill":"Skill {skill} installed","env.status.pass":"Pass","env.status.fail":"Fail","env.status.skipped":"Skipped","env.blockedBecause":"Blocked by \\u201C{title}\\u201D","env.jumpTo":"Go to \\u201C{title}\\u201D","env.capabilities":"Capabilities \\xB7 present {present} / missing {missing}","env.capability.impact":"Impact: {impact}","env.capability.fix":"Fix: {fix}","env.category.hostService":"Host services","env.category.uiExtension":"UI extension points","env.state.present":"Available","env.state.missing":"Missing","env.cap.cli.gh":"GitHub CLI (gh) installed","env.cap.cli.gh.impact":"GitHub tickets cannot be read; lists and details are unavailable.","env.cap.cli.gh.fix":"Install gh: brew install gh","env.cap.cli.ghAuth":"gh signed in","env.cap.cli.ghAuth.impact":"Remote tickets cannot be read while gh is signed out.","env.cap.cli.ghAuth.fix":"Run gh auth login","env.cap.cli.glab":"GitLab CLI (glab) installed","env.cap.cli.glab.impact":"GitLab tickets cannot be read.","env.cap.cli.glab.fix":"Install glab: brew install glab","env.cap.cli.glabAuth":"glab signed in to the remote instance","env.cap.cli.glabAuth.impact":"Remote tickets cannot be read while glab is signed out.","env.cap.cli.glabAuth.fix":"Run glab auth login; enter the instance address when signing in to a self-hosted instance","env.cap.cli.tea":"Gitea CLI (tea) installed","env.cap.cli.tea.impact":"Gitea tickets cannot be read.","env.cap.cli.tea.fix":"Install tea: brew install tea","env.cap.cli.teaAuth":"tea signed in to the remote instance","env.cap.cli.teaAuth.impact":"Remote tickets cannot be read while tea is signed out.","env.cap.cli.teaAuth.fix":"Run tea login add","env.cap.remote":"Remote address resolves","env.cap.remote.impact":"The ticket backend cannot be determined, so tickets cannot be read.","env.cap.remote.fix":"Check the origin remote: git remote -v","env.cap.workspace":"Workspace can be initialized","env.cap.workspace.impact":"The workspace is not initialized for this plugin; local issues and skills are unavailable.","env.cap.workspace.fix":"Have the agent run setup-matt-pocock-skills for the current workspace","env.cap.localIssues":"Local issues directory readable","env.cap.localIssues.impact":"The local Markdown backend cannot read tickets under .scratch.","env.cap.localIssues.fix":"Place ticket files as described in docs/local-issues.md","env.cap.panelBridge":"Panel bridge","env.cap.panelBridge.impact":"The panel cannot send requests; tickets and the environment check cannot open.","env.cap.panelBridge.fix":"Upgrade the host to a version with the plugin bridge, then reopen the panel","env.cap.clipboard":"Clipboard","env.cap.clipboard.impact":"One-click copy may be refused by host policy; a compatible write is attempted, and manual copy remains when that fails.","env.cap.clipboard.fix":"Use the prompt button; if the write fails the panel opens a manual copy area, then press \\u2318C","env.cap.worker":"Worker reachable","env.cap.worker.impact":"The panel cannot send business requests; tickets and the environment check cannot open.","env.cap.worker.fix":"Confirm the plugin worker started: check the plugin startup error in the host log","env.cap.skill":"Skill {skill} installed","env.cap.skill.impact":"The related gestures and prompts are unavailable in sessions.","env.cap.skill.fix":"Install {skill} into a skill directory Alma scans (~/.claude/skills, ~/.codex/skills, ~/.agents/skills, or the repository\\u2019s .agents/skills)","env.cache.title":"Local snapshot cache","env.cache.loading":"Reading the local snapshot cache\\u2026","env.cache.entriesUnknown":"Entry count unknown","env.cache.entries":"Per repository: {n} caches","env.cache.writtenUnknown":"Write time unknown","env.cache.neverWritten":"No writes yet","env.cache.lastWritten":"Last written: {time}","env.cache.clear":"Clear local snapshot cache","env.cache.clearing":"Clearing\\u2026","env.cache.cleared":"Cleared {n} local snapshots.","env.cache.failed":"Local snapshot cache operation failed: {detail}","env.cache.unknownError":"Unknown error","env.remedy.installCli.named":"Install {cli}: run the command in a local terminal, then check again.","env.remedy.installCli.unnamed":"Install the command-line tool for the backend (gh / glab / tea), then check again.","env.remedy.installCli.link":"{cli} installation guide","env.remedy.installAlma.summary":"Install Alma, or point ALMA_CLI_COMMAND at the command line bundled with Alma; then check again.","env.remedy.installAlma.link":"Alma downloads and docs","env.remedy.loginCli.named":"Sign in to {cli}; enter the instance address for a self-hosted instance, then check again.","env.remedy.loginCli.unnamed":"Sign in to the command-line tool for the backend (gh / glab / tea), then check again.","env.remedy.installSkill.summary":"Install the {skill} skill into a skill directory Alma scans, then check again.","env.remedy.installSkill.unknown":"missing skill","env.remedy.installSkill.link":"mattpocock/skills repository","env.remedy.initWorkspace.summary":"Have the agent run {skill} to initialize the workspace as the panel expects.","env.remedy.initWorkspace.prompt":"Initialize the current workspace. Environment check \\u201C{title}\\u201D failed: {detail}.","env.remedy.initWorkspace.promptTail":"Tell me when the skill has finished, and I will check again.","env.remedy.placeLocalIssues.summary":"Put tickets under the workspace\\u2019s .scratch/<feature>/issues/, with a Status: line at the top of each file; see docs/local-issues.md.","env.remedy.placeLocalIssues.prompt":"Environment check \\u201C{title}\\u201D failed: {detail}. Following docs/local-issues.md, add the local ticket files under the current workspace\\u2019s .scratch/<feature>/issues/ (file names start with the number, and each file starts with a # title and a Status: line). Tell me when they are in place, and I will check again.","env.remedy.checkRepositoryAccess.summary":"Check this account\\u2019s access to {repository}; the command is read-only and does not change the repository.","env.remedy.remoteRepository":"the remote repository","env.remedy.checkRemoteAddress.summary":"Check the repository address origin points at; fix a wrong remote, then check again.","env.remedy.checkNetwork.summary":"Network unreachable: check proxy and network settings, confirm the code host is reachable, then check again.","env.remedy.checkHome.summary":"The host process has no usable home directory. Set HOME in the terminal or service configuration that starts Alma, then restart Alma; the command only inspects the current environment.","env.remedy.hostLogs":"Alma\\u2019s plugin log directory","env.remedy.checkLogs.summary":"The probe returned no result. Host logs are under {logs}; the newest one is this startup\\u2019s report.","env.remedy.fixBackend.summary":"Fix the backend choice: check the origin remote, or install and sign in to glab / tea.","env.remedy.fixBackend.prompt":"Environment check \\u201C{title}\\u201D failed: {detail}. Check the current repository\\u2019s origin remote: GitHub repositories must point at github.com; self-hosted GitLab instances need glab installed and signed in; Gitea instances need tea installed and signed in. Tell me when it is fixed, and I will check again.","env.remedy.retry.summary":"Check once more in case the failure was transient; if it persists, read the newest startup report under {logs}.","env.remedy.copyCommand":"Copy command","env.remedy.commandNoun":"command","env.remedy.copied":"Copied","env.remedy.copyFailed":"Copy failed; select the {noun} manually.","env.remedy.copyPrompt":"Copy prompt","env.remedy.copyPromptAria":"Copy prompt","env.remedy.manualPrompt":"Copy manually","env.remedy.manualPromptAria":"Copy prompt manually","env.remedy.installing":"Installing\\u2026","env.remedy.install":"Install {skill}","env.remedy.installFailed":"Installation failed: {detail}","env.remedy.installSummary":"Installed {count} skills.","env.remedy.installSummaryPartial":"Installed {installed} skills; {failed} failed: {reason}","env.remedy.unknownReason":"Unknown reason","detail.loading":"Loading ticket details\\u2026","detail.back":"Back to list","detail.backHint":"Back to list (Esc)","detail.backTo":"Back to {ref}","detail.backToTitle":"Back to {ref} (Esc)","detail.blockers.title":"Blocking tickets","detail.blockers.expand":"Show blocking tickets","detail.blockers.collapse":"Hide blocking tickets","detail.blockers.unloaded":"Not loaded","detail.blockers.unloadedTitle":"This blocking ticket is outside the current list snapshot","detail.blockers.hint":"{hint}; {action}","detail.blockers.openTitle":"Open {ref}: {title}","detail.blockers.toggle":"{label}: {hint}","detail.openInBrowser":"Open {url} (Alma by default, Shift+Cmd/Ctrl for external browser)","detail.createdAt":"Created {time}","detail.updatedAt":"Updated {time}","detail.commentCount":"{n} comments","detail.loadFailed":"Failed to load ticket details.","detail.refresh":"Refresh ticket","detail.refreshing":"Refreshing ticket\\u2026","detail.refreshFailed":"Refresh failed: {detail}","detail.close":"Close ticket","detail.reopen":"Reopen","detail.copyLink":"Copy link","detail.copyLinkWithUrl":"Copy link {url}","detail.copiedLinkNotice":"Link copied.","detail.linkLabel":"Ticket link","detail.labels":"Labels","detail.addLabels":"Add labels","detail.removeLabel":"Remove label {value}","detail.noLabels":"No labels","detail.searchLabels":"Search or type a label","detail.assignees":"Assignees","detail.addAssignees":"Add assignees","detail.removeAssignee":"Remove assignee {value}","detail.unassigned":"Unassigned","detail.searchAssignees":"Search or type a username","detail.assignSelf":"Assign to me","detail.unsupported":"The current backend ({backend}) does not support {actions}.","detail.unsupported.labels":"editing labels","detail.unsupported.assignees":"editing assignees","detail.unsupported.state":"closing or reopening","detail.unsupported.link":"providing a link","detail.body":"Body","detail.noBody":"This ticket has no body.","detail.comments":"Comments ({n})","detail.noComments":"No comments yet.","detail.commentBy":"{author}\'s comment","detail.unnamed":"Unnamed","detail.verb.created":"created","detail.verb.commented":"commented","detail.authorBadge":"Author","detail.more":"More actions","detail.delete.menu":"Delete ticket\\u2026","detail.delete.title":"Permanently delete {ref}?","detail.delete.body":"\\u201C{title}\\u201D and all its comments will be deleted from {backend}; this cannot be undone.","detail.delete.confirmPrefix":"Type ","detail.delete.confirmSuffix":" to confirm:","detail.delete.deleting":"Deleting\\u2026","detail.delete.confirm":"Delete permanently","detail.combobox.aria":"Add {name}","detail.combobox.suggestions":"Suggestions","detail.combobox.loading":"Loading suggestions\\u2026","detail.combobox.unavailable":"{reason} You can type a value and press Enter to add it.","detail.combobox.noMore":"No more suggestions.","detail.combobox.noMatch":"No matching suggestions; press Enter to add \\u201C{query}\\u201D.","detail.optionsFailed":"Failed to load suggestions: {detail}","avatar.role.creator":"Creator","avatar.role.commenter":"Commenter","avatar.role.assignee":"Assignee","avatar.role.candidate":"Assignable user","avatar.unnamed":"Unnamed","avatar.label":"{role}: {name}","author.title":"{name} (@{login})","skill.action.closed":"Closed","skill.action.blocked":"Blocked {n}","skill.action.wontfix":"wontfix","skill.action.readyForHuman":"Needs a human","skill.hint.closed":"The ticket is closed; no work starts.","skill.hint.blocked":"Open blockers remain; work starts after they clear.","skill.hint.wontfix":"Marked wontfix; no further work.","skill.hint.readyForHuman":"Marked ready-for-human; a person implements it.","skill.hint.needsTriage":"Carries needs-triage; classify it with the triage state machine first.","skill.hint.needsInfo":"Carries needs-info; ask for the missing information first.","skill.hint.bug":"Ready-for-agent and classified as bug; build a reproduction before locating the root cause.","skill.hint.readyForAgent":"Carries ready-for-agent; implement to spec.","skill.hint.untriaged":"No triage status label; classify it with the state machine first.","skill.badge.aria":"{label}: {hint}","skill.badge.copiedHint":"{hint}; prompt copied","worktree.reason.closed":"The ticket is closed","worktree.reason.blocked":"Open blockers remain","worktree.reason.blockedCount":"{n} open blockers remain","worktree.reason.localOnly":"Local tickets have no remote link, so they cannot back a worktree","worktree.action":"Create worktree","worktree.actionCompact":"worktree","worktree.busy":"Creating\\u2026","worktree.busyHint":"Looking for or creating a worktree\\u2026","worktree.hint":"Create or locate the Git worktree without starting a session","worktree.aria":"{action}: {hint}","worktree.notice.created":"Git worktree ready. Alma registration is unconfirmed. Use the path below.","worktree.notice.registered":"Worktree registered in Alma. Find it under the parent project in the project picker below the composer.","worktree.notice.existing":"Found the Git worktree linked to this ticket.","worktree.herdr":"New Herdr session (Codex)","worktree.herdrHint":"Start an empty Codex session in this worktree without sending a task","worktree.herdrBusy":"Starting session\\u2026","worktree.herdrStarted":"Started an empty Codex session in Herdr.","worktree.branch":"Branch","worktree.path":"Path","worktree.reference":"Ticket","worktree.copyPath":"Copy path","worktree.copiedPath":"Path copied","worktree.copyFailed":"Copy failed; select the path manually.","worktree.openEnvCheck":"View environment check","copy.copied":"Prompt copied to the clipboard; paste it into a session.","copy.manualHint":"The text below is selected; press \\u2318C to copy.","copy.manualNotice":"{reason} The text below is selected; press \\u2318C to copy.","copy.clipboardUnavailable":"Copy failed: this environment does not allow writing to the clipboard.","copy.fieldAria":"Prompt, copy manually","error.gh-missing":"gh was not found. Install GitHub CLI first (https://cli.github.com).","error.gh-unauthenticated":"gh is not signed in. Run gh auth login and try again.","error.glab-missing":"glab was not found. Install GitLab CLI first (https://gitlab.com/gitlab-org/cli).","error.glab-unauthenticated":"glab is not signed in or its token expired. Run glab auth login and try again.","error.tea-missing":"tea was not found. Install Gitea CLI first (https://gitea.com/gitea/tea).","error.tea-unauthenticated":"tea is not signed in to this instance or its token expired. Run tea login add and try again.","error.markdown-read-failed":"Failed to read tickets under .scratch. Check file read permissions.","error.ticket-not-found":"This ticket was not found; it may have been deleted.","error.alma-missing":"Alma command line not found. Confirm the installation or set ALMA_CLI_COMMAND in the environment check.","error.viewEnvCheck":"View environment check","error.noWorkspaceTickets":"This session has no workspace folder, so tickets cannot be read.","error.staleData":"Data may be out of date","error.bridgeUnavailable":"Alma plugin bridge unavailable","error.badResponse":"The worker returned a malformed response.","error.requestFailedUnknown":"Worker request failed: unknown error","error.requestFailed":"Worker request failed: {message}{suffix}","error.requestCodeSuffix":" ({code})","workspace.pickerTitle":"Could not identify the current workspace; click \\u201CUse\\u201D to pick a repository folder:","workspace.use":"Use","workspace.useAria":"Use {label}","help.back":"\\u2190 Back","help.title":"Workflow help","help.intro":"Intake only files tickets. Work starts from a ticket and stops between commands, waiting for your next command.","help.tabsAria":"Scenarios","help.legend.plugin":"mattwf- plugin commands","help.legend.matt":"matt skills","help.legend.stop":"The agent stops and waits for your next command","manualSkill.title":"Manual skills (not auto-recommended)","manualSkill.help.intro":\'The panel only recommends skills it can derive from labels or phases. The ones below depend on the question at hand; you decide when to reach for them. Pick one from the "Manual skills" menu in a row or in the ticket detail header: the gesture plus ticket reference is copied to the clipboard for you to paste into whichever session you are using.\',"manualSkill.research":"When the decision needs outside evidence (official docs, API behavior, a comparable implementation), research first and keep the cited findings as Markdown in the repo.","manualSkill.codebaseDesign":"When module placement, interface shape or a seam has to be settled before implementing, design it with the deep-module vocabulary first.","manualSkill.prototype":"When a state model, business logic or UI cannot be settled on paper, build a throwaway prototype for an answer you can run or see.","manualSkill.copy":"Copy to clipboard: {prompt}","manualSkill.copiedTitle":"Copied: {prompt}","manualSkill.label":"Manual skills","manualSkill.menuHint":"Pick by the question","manualSkill.triggerHint":"Not auto-recommended; pick the skill gesture to copy","flow.command.intakeBug.summary":"Write bug reports as raw tickets","flow.command.intakeFeature.summary":"Write feature requests as raw tickets","flow.command.triage.summary":"Classify raw tickets","flow.command.toSpec.summary":"Write the spec","flow.command.toTickets.summary":"Split into ready tickets","flow.command.grillWithDocs.summary":"Interview the requirement","flow.command.wayfinder.summary":"Draw the decision map","flow.command.diagnosingBugs.summary":"Diagnose hard bugs","flow.command.implement.summary":"Implement to spec","flow.command.codeReview.summary":"Review the change on two axes","flow.command.pr.summary":"Write the PR body","flow.command.intakeBug.description":"Write bug reports as raw tickets; intake only.","flow.command.intakeFeature.description":"Write feature requests as raw tickets; intake only.","intake.bug.slot1":"Symptom:","intake.bug.slot2":"Reproduction steps:","intake.bug.slot3":"Expected behavior:","intake.feature.slot1":"Feature (one line):","flow.diagram.intake-triage.title":"Intake and triage","flow.diagram.intake-triage.summary":"A raw report becomes a ticket, then triage classifies it.","flow.diagram.feature-chain.title":"Feature chain","flow.diagram.feature-chain.summary":"A feature enters intake, then goes through triage, interview or mapping as needed; then spec, split and implement.","flow.diagram.bug-chain.title":"Bug chain","flow.diagram.bug-chain.summary":"Every bug goes through triage first; hard ones are diagnosed, and a clear root cause goes straight to implementation.","flow.diagram.choose-interview.title":"Interview or map","flow.diagram.choose-interview.summary":"When a requirement needs discussion, choose by whether it fits in one session.","flow.node.defect":"Bug","flow.node.feature":"Feature","flow.node.triage":"Classify","flow.node.feature-chain.intakeFeature":"One-line feature","flow.node.feature-chain.triage":"Default","flow.node.feature-chain.toSpec":"Already clear","flow.node.feature-chain.grillWithDocs":"Still vague","flow.node.feature-chain.wayfinder":"Too big for one session","flow.node.feature-chain.toSpecAfter":"After the detour","flow.node.bug-chain.intakeBug":"Three-line prompt","flow.node.bug-chain.diagnose":"Genuinely hard","flow.node.bug-chain.implement":"Root cause clear","flow.node.bug-chain.implementAfter":"After diagnosis","flow.node.choose-interview.state":"Requirement needs discussion","flow.node.choose-interview.grill":"Fits in one session","flow.node.choose-interview.wayfinder":"Too big for one session","flow.diagram.after-implement.title":"After implementation","flow.diagram.after-implement.summary":"Review first once implementation is done; write the PR body after the review feedback is fixed, then close the ticket once merged.","flow.node.after-implement.done":"Implementation done","flow.node.after-implement.codeReview":"Two-axis review","flow.node.after-implement.reviewed":"Review feedback fixed","flow.node.after-implement.pr":"Write the PR body","flow.node.after-implement.merged":"Merged, ticket closed"},Fs={"zh-CN":N_,en:D_};var Wi="zh-CN",M_=/\\{([A-Za-z0-9_.-]+)\\}/g;function Y_(e,t){return t===void 0?e:e.replace(M_,(n,a)=>{if(!Object.prototype.hasOwnProperty.call(t,a))return n;let o=t[a];return o===void 0||typeof o=="number"&&!Number.isFinite(o)?n:String(o)})}function rb(e){let t=Fs[e];return(a,...o)=>{let l=t[a],i=o[0];return Y_(l,i)}}function sb(e){if(typeof e=="string"){let t=e.trim();if(ib.includes(t))return t}return"auto"}function B_(e,t){let n=sb(e);if(n!=="auto")return n;let a=typeof t=="string"?t.trim().toLowerCase():"";return a.startsWith("zh")?"zh-CN":a.startsWith("en")?"en":Wi}var mp={"zh-CN":rb("zh-CN"),en:rb("en")},cb=Wi;function H_(e){cb=e}function Xs(){return mp[cb]}var I_={locale:Wi,messages:Fs[Wi],t:mp[Wi],setting:"auto",setSetting:()=>{}},yp=Ge.createContext(I_);function ub(){return Ge.useContext(yp)}function b(){return Ge.useContext(yp).t}function db(e){let t=$t(),n=t?.settings,a=t?.locale??"",[o,l]=Ge.useState(n===void 0?"auto":null);Ge.useEffect(()=>{if(n===void 0||typeof n.get!="function"){l("auto");return}let d=!0,m=()=>{n.get(js).then(p=>{d&&l(sb(p))},()=>{d&&l("auto")})};m();let f=typeof n.onDidChange=="function"?n.onDidChange(p=>{p.key===js&&m()}):void 0;return()=>{d=!1,f?.dispose()}},[n]);let i=B_(o??"auto",a),r=Ge.useMemo(()=>mp[i],[i]);Ge.useLayoutEffect(()=>{H_(i),typeof document<"u"&&(document.documentElement.lang=i)},[i]);let s=Ge.useCallback(d=>{l(d),n!==void 0&&typeof n.set=="function"&&n.set(js,d).catch(()=>{})},[n]),c=Ge.useMemo(()=>({locale:i,messages:Fs[i],t:r,setting:o??"auto",setSetting:s}),[i,s,o,r]);return o===null?null:Ge.createElement(yp.Provider,{value:c},e.children)}var wl=T(P(),1);function z_(){return{get canCopy(){return qs()},copy:async e=>{let t=await za(e);return t.status==="copied"?{outcome:"copied",reason:null}:{outcome:"manual",reason:t.reason}}}}var fb=z_();function Qs(e){let t=b(),[n,a]=wl.useState({notice:null,noticeTone:null,manual:null}),o=wl.useCallback(r=>e.copy(r).then(s=>(a({notice:s.outcome==="copied"?t("copy.copied"):t("copy.manualNotice",{reason:t("copy.clipboardUnavailable")}),noticeTone:s.outcome==="copied"?"info":"error",manual:s.outcome==="manual"?r:null}),s)),[e,t]),l=wl.useCallback(r=>{a({notice:t("copy.manualHint"),noticeTone:"info",manual:r})},[t]),i=wl.useCallback(()=>{a({notice:null,noticeTone:null,manual:null})},[]);return{state:n,copy:o,showManual:l,dismiss:i}}var pb="bot-target:",mb=["bound","unbound","choose","identity","profile","format","host","setup","catalog","remote","disabled"];var yb="link.open";var gp=["claude","omp","codex"],hp={claude:"/",omp:"/skill:",codex:"$"},Sp="claude";var iD=["auto",...gp],gb=["setting","detected","remembered","default"],hb="skill.command";var Lt={readyForAgent:"ready-for-agent",needsTriage:"needs-triage",needsInfo:"needs-info",readyForHuman:"ready-for-human",wontfix:"wontfix",bug:"bug",enhancement:"enhancement"},Sb=[Lt.needsTriage,Lt.needsInfo,Lt.readyForAgent,Lt.readyForHuman,Lt.wontfix],vb=["implement","diagnose","triage","none"],bb=["closed","blocked","wontfix","ready-for-human","needs-triage","needs-info","bug","ready-for-agent","untriaged"];var Ot={snapshotGet:"snapshot.get",snapshotRefresh:"snapshot.refresh",snapshotLoadMore:"snapshot.loadMore",snapshotResolveBlockers:"snapshot.resolveBlockers",snapshotCache:"snapshot.cache",envCheck:"env.check",ticketGet:"ticket.get",ticketUpdate:"ticket.update",ticketOptions:"ticket.options",ticketDelete:"ticket.delete",ticketWorktree:"ticket.worktree",ticketHerdr:"ticket.herdr"},kb="avatar.read",Eb="clear-cache",qi="delete",Cn={ghMissing:"gh-missing",ghUnauthenticated:"gh-unauthenticated",glabMissing:"glab-missing",glabUnauthenticated:"glab-unauthenticated",teaMissing:"tea-missing",teaUnauthenticated:"tea-unauthenticated",markdownReadFailed:"markdown-read-failed",fetchFailed:"fetch-failed",ticketNotFound:"ticket-not-found",capabilityUnsupported:"capability-unsupported",almaMissing:"alma-missing",worktreeCreateFailed:"worktree-create-failed",invalidParams:"invalid-params",unknownMethod:"unknown-method",invalidRequest:"invalid-request",internal:"internal"},vp={[Cn.ghMissing]:"github",[Cn.ghUnauthenticated]:"github",[Cn.glabMissing]:"gitlab",[Cn.glabUnauthenticated]:"gitlab",[Cn.teaMissing]:"gitea",[Cn.teaUnauthenticated]:"gitea"},Tb=[...Object.keys(vp),Cn.almaMissing];var wb="workspace.current",P_="skills.install";function kp(e=Ep,t){let n=(a,o)=>e(a,t!==void 0&&o&&typeof o=="object"&&"workspaceRoot"in o?{...o,contextKey:t}:o);return{get:a=>Je(n,Ot.snapshotGet,{workspaceRoot:a},bp),refresh:(a,o)=>{let l={workspaceRoot:a,...o?.full===!0?{full:!0}:{},...o?.storeRevision===void 0?{}:{storeRevision:o.storeRevision}};return Je(n,Ot.snapshotRefresh,l,G_)},loadMore:a=>Je(n,Ot.snapshotLoadMore,{workspaceRoot:a},bp),cache:(a,o)=>{let l=o?.clear===!0?{workspaceRoot:a,clear:!0,confirm:Eb}:{workspaceRoot:a};return Je(n,Ot.snapshotCache,l,X_)},resolveBlockers:a=>Je(n,Ot.snapshotResolveBlockers,{workspaceRoot:a},bp),envCheck:(a,o)=>Je(n,Ot.envCheck,o?.force===!0?{workspaceRoot:a,force:!0}:{workspaceRoot:a},$_),getDetail:(a,o,l)=>Je(n,Ot.ticketGet,{workspaceRoot:a,ref:o,number:l},tA),updateTicket:(a,o,l,i)=>Je(n,Ot.ticketUpdate,{workspaceRoot:a,ref:o,number:l,patch:i},iA),getOptions:a=>Je(n,Ot.ticketOptions,{workspaceRoot:a},cA),deleteTicket:(a,o,l)=>Je(n,Ot.ticketDelete,{workspaceRoot:a,ref:o,number:l,confirm:qi},sA),createWorktree:(a,o,l)=>Je(n,Ot.ticketWorktree,{workspaceRoot:a,ref:o,number:l},Cb),startHerdr:(a,o,l,i)=>Je(n,Ot.ticketHerdr,{workspaceRoot:a,ref:o,number:l,worktreeId:i},Cb),currentWorkspace:(a={})=>Je(n,wb,a,j_),readAvatar:a=>Je(n,kb,{url:a},nA),skillCommand:()=>Je(n,hb,{},mA)}}function xb(e=Ep){return Je(e,P_,{},fA)}function _b(e,t,n=Ep){return Je(n,yb,{url:e,destination:t},dA)}var U_=12e4;function Ep(e,t){let n=$t()?.plugin;return n===void 0||typeof n.request!="function"?Promise.reject(new Error(Xs()("error.bridgeUnavailable"))):n.request(e,t,{timeoutMs:e===wb?15e3:U_})}async function Je(e,t,n,a){try{let o=await e(t,n);return a(o)?o:Rb(Cn.fetchFailed,Xs()("error.badResponse"))}catch(o){return Rb(Cn.fetchFailed,K_(o,Xs()))}}function K_(e,t){if(!(e instanceof Error))return t("error.requestFailedUnknown");let n="code"in e&&typeof e.code=="string"?e.code:null,a=n===null?"":t("error.requestCodeSuffix",{code:n});return t("error.requestFailed",{message:e.message,suffix:a})}function Rb(e,t){return{ok:!1,error:{code:e,message:t}}}function ht(e,t){if(typeof e!="object"||e===null||!("ok"in e))return!1;if(e.ok===!1){if(!("error"in e))return!1;let n=e.error;return typeof n!="object"||n===null?!1:"code"in n&&typeof n.code=="string"&&"message"in n}return e.ok!==!0||!("result"in e)?!1:t(e.result)}function bp(e){return ht(e,Ab)}function G_(e){return ht(e,V_)}function V_(e){return typeof e!="object"||e===null||!("kind"in e)?!1:e.kind==="snapshot"?"snapshot"in e&&Ab(e.snapshot):e.kind==="not-modified"?"revision"in e&&(e.revision===null||typeof e.revision=="string")&&"storeRevision"in e&&typeof e.storeRevision=="number"&&"fetchedAt"in e&&typeof e.fetchedAt=="number":e.kind!=="delta"?!1:W_(e)}function W_(e){return!("backend"in e)||typeof e.backend!="string"||!("repository"in e)||typeof e.repository!="string"||!("repositoryHost"in e)||e.repositoryHost!==null&&typeof e.repositoryHost!="string"||!("revision"in e)||e.revision!==null&&typeof e.revision!="string"||!("storeRevision"in e)||typeof e.storeRevision!="number"||!("fetchedAt"in e)||typeof e.fetchedAt!="number"||!("loaded"in e)||typeof e.loaded!="number"||!("total"in e)||typeof e.total!="number"||!("hasMore"in e)||typeof e.hasMore!="boolean"||!("viewer"in e)||e.viewer!==null&&(typeof e.viewer!="string"||e.viewer.length===0)||!("hierarchy"in e)||typeof e.hierarchy!="string"||!("metrics"in e)||typeof e.metrics!="object"||e.metrics===null||!("blockersFinalized"in e)||typeof e.blockersFinalized!="boolean"||!("source"in e)||!(e.source==="live"||e.source==="cache")||!("stale"in e)||typeof e.stale!="boolean"||!("refreshError"in e)||e.refreshError!==null&&!Lb(e.refreshError)||!("changed"in e)||!Array.isArray(e.changed)||!e.changed.every(Ob)||!("removed"in e)||!Array.isArray(e.removed)?!1:e.removed.every(t=>typeof t=="string"&&t.length>0)}function Ab(e){return!(typeof e!="object"||e===null||!("backend"in e)||typeof e.backend!="string"||!("repository"in e)||typeof e.repository!="string"||!("repositoryHost"in e)||e.repositoryHost!==null&&typeof e.repositoryHost!="string"||!("fetchedAt"in e)||typeof e.fetchedAt!="number"||!("loaded"in e)||typeof e.loaded!="number"||!("total"in e)||typeof e.total!="number"||!("hasMore"in e)||typeof e.hasMore!="boolean"||!("tickets"in e)||!Array.isArray(e.tickets)||!e.tickets.every(Ob)||!("viewer"in e)||e.viewer!==null&&(typeof e.viewer!="string"||e.viewer.length===0)||!("metrics"in e)||typeof e.metrics!="object"||e.metrics===null||!("blockersFinalized"in e)||typeof e.blockersFinalized!="boolean"||!("source"in e)||!(e.source==="live"||e.source==="cache")||!("stale"in e)||typeof e.stale!="boolean"||!("refreshError"in e)||e.refreshError!==null&&!Lb(e.refreshError)||!("revision"in e)||e.revision!==null&&typeof e.revision!="string"||!("storeRevision"in e)||typeof e.storeRevision!="number")}function q_(e){return!(typeof e!="object"||e===null||!("id"in e)||typeof e.id!="string"||!("name"in e)||typeof e.name!="string"||!("path"in e)||typeof e.path!="string"||!("branch"in e)||typeof e.branch!="string"||!("project"in e)||typeof e.project!="string"||!("kind"in e)||typeof e.kind!="string")}function j_(e){return ht(e,F_)}function F_(e){if(typeof e!="object"||e===null)return!1;if("bot"in e){let t=e.bot;if(!t||typeof t!="object"||!("state"in t)||!mb.some(n=>n===t.state)||!("selected"in t)||!(t.selected===null||typeof t.selected=="string")||!("choices"in t)||!Array.isArray(t.choices)||!t.choices.every(n=>n&&typeof n.id=="string"&&typeof n.name=="string"))return!1}return!("root"in e)||!(e.root===null||typeof e.root=="string")||!("contextKey"in e)||typeof e.contextKey!="string"||!("candidates"in e)||!Array.isArray(e.candidates)?!1:e.candidates.every(q_)}function Lb(e){return!(typeof e!="object"||e===null||!("code"in e)||typeof e.code!="string"||!("message"in e)||typeof e.message!="string")}function X_(e){return ht(e,Q_)}function Q_(e){return!(typeof e!="object"||e===null||!("location"in e)||typeof e.location!="string"||!("entries"in e)||typeof e.entries!="number"||!("lastWrittenAt"in e)||e.lastWrittenAt!==null&&typeof e.lastWrittenAt!="number"||!("cleared"in e)||typeof e.cleared!="number")}function Ob(e){return typeof e!="object"||e===null||!("skillAction"in e)||!Z_(e.skillAction)||!("skillActionReason"in e)||!J_(e.skillActionReason)||!("assignees"in e)||!Array.isArray(e.assignees)||"url"in e&&(typeof e.url!="string"||e.url.length===0)||"excerpt"in e&&(typeof e.excerpt!="string"||e.excerpt.length===0)||"commentCount"in e&&(typeof e.commentCount!="number"||!Number.isInteger(e.commentCount)||e.commentCount<0)?!1:e.assignees.every(Zs)}function Z_(e){return vb.some(t=>t===e)}function J_(e){return bb.some(t=>t===e)}function $_(e){return ht(e,eA)}function eA(e){return!(typeof e!="object"||e===null||!("checkedAt"in e)||typeof e.checkedAt!="number"||!("backend"in e)||!(e.backend===null||typeof e.backend=="string")||!("repository"in e)||e.repository!==null&&typeof e.repository!="string"||!("items"in e)||!Array.isArray(e.items)||!("capabilities"in e)||!Array.isArray(e.capabilities))}function tA(e){return ht(e,aA)}function nA(e){return ht(e,t=>xl(t)&&typeof t.dataUrl=="string"&&t.dataUrl.startsWith("data:image/"))}function aA(e){return typeof e!="object"||e===null||!("ref"in e)||typeof e.ref!="string"||!("number"in e)||!(e.number===null||typeof e.number=="number")||!("title"in e)||typeof e.title!="string"||!("state"in e)||!(e.state==="open"||e.state==="closed")||!("author"in e)||!(e.author===null||Zs(e.author))||!("body"in e)||typeof e.body!="string"||!("labels"in e)||!Array.isArray(e.labels)||!("assignees"in e)||!Array.isArray(e.assignees)||!e.assignees.every(Zs)||!("comments"in e)||!Array.isArray(e.comments)||!e.comments.every(oA)||!("url"in e)||!(e.url===null||typeof e.url=="string")||!("createdAt"in e)||typeof e.createdAt!="string"||!("updatedAt"in e)||typeof e.updatedAt!="string"||!("backend"in e)||typeof e.backend!="string"||!("capabilities"in e)||typeof e.capabilities!="object"||e.capabilities===null?!1:lA(e.capabilities)}function Zs(e){return!xl(e)||typeof e.login!="string"||e.login.length===0||!("displayName"in e)||e.displayName!==null&&typeof e.displayName!="string"||!("avatarUrl"in e)?!1:e.avatarUrl===null||typeof e.avatarUrl=="string"}function oA(e){return!xl(e)||!("author"in e)||!(e.author===null||Zs(e.author))||!("body"in e)||typeof e.body!="string"||!("createdAt"in e)?!1:e.createdAt===null||typeof e.createdAt=="string"}function lA(e){let t=new Map(Object.entries(e));return["labels","assignees","state","link","delete"].every(n=>typeof t.get(n)=="boolean")}function iA(e){return ht(e,t=>typeof t=="object"&&t!==null&&"applied"in t&&t.applied===!0)}function Cb(e){return ht(e,rA)}function rA(e){return!(typeof e!="object"||e===null||!("id"in e)||typeof e.id!="string"||!("path"in e)||typeof e.path!="string"||!("branch"in e)||typeof e.branch!="string"||!("name"in e)||typeof e.name!="string"||!("reference"in e)||typeof e.reference!="string"||!("created"in e)||typeof e.created!="boolean"||"registered"in e&&typeof e.registered!="boolean")}function sA(e){return ht(e,t=>typeof t=="object"&&t!==null&&"deleted"in t&&t.deleted===!0)}function cA(e){return ht(e,uA)}function uA(e){if(typeof e!="object"||e===null||!("labels"in e)||!Array.isArray(e.labels)||!("assignees"in e)||!Array.isArray(e.assignees))return!1;let t=e.labels.every(a=>xl(a)&&typeof a.name=="string"&&(a.color===null||typeof a.color=="string")&&(a.description===null||typeof a.description=="string")),n=e.assignees.every(a=>xl(a)&&typeof a.username=="string"&&(a.name===null||typeof a.name=="string"));return t&&n}function dA(e){return ht(e,t=>typeof t=="object"&&t!==null&&typeof t.opened=="boolean"&&(t.destination==="alma"||t.destination==="external"))}function fA(e){return ht(e,pA)}function pA(e){return!(typeof e!="object"||e===null||!("targets"in e)||!Array.isArray(e.targets)||!("installed"in e)||!Array.isArray(e.installed)||!("failed"in e)||!Array.isArray(e.failed))}function xl(e){return typeof e=="object"&&e!==null}function mA(e){return ht(e,yA)}function yA(e){return xl(e)&&gA(e.style)&&hA(e.source)}function gA(e){return gp.some(t=>t===e)}function hA(e){return gb.some(t=>t===e)}var Ul=T(P(),1);var $s=T(P(),1);function Js(e,t){return e?.find(n=>n.ref===t)??null}function Nb(e){let t=/^#(\\d+)$/.exec(e);if(t===null)return null;let n=Number.parseInt(t[1]??"",10);return Number.isSafeInteger(n)?n:null}var Tp={open:null,stack:[]};function Db(e){let[t,n]=$s.useState(Tp);$s.useEffect(()=>{n(o=>o.stack.length===0?o:{...o,stack:[]})},[e]);let a=t.open!==null&&t.open.workspaceRoot===e?t.open:null;return{open:a,backRef:a===null?null:t.stack.at(-1)?.target.ref??null,openFromList:o=>{e!==void 0&&n({open:{workspaceRoot:e,target:{ref:o.ref,number:o.number,ticket:o}},stack:[]})},openBlocker:(o,l)=>{e!==void 0&&n(i=>{let r=i.open;if(r?.workspaceRoot!==e)return i;let s=Js(l?.tickets,o);return{open:{workspaceRoot:e,target:{ref:o,number:s?.number??Nb(o),ticket:s}},stack:[...i.stack,r]}})},back:()=>{n(o=>{let l=o.stack.at(-1);return l===void 0?Tp:{open:l,stack:o.stack.slice(0,-1)}})},close:()=>{n(Tp)}}}var Se=T(P(),1);var So="ui-monospace, SFMono-Regular, Menlo, monospace",u={text:"var(--mwf-text, var(--alma-foreground, #1f2328))",secondary:"var(--mwf-text-secondary, var(--alma-muted-foreground, #57606a))",tertiary:"var(--mwf-text-tertiary, var(--alma-muted-foreground, #6e7781))",border:"var(--mwf-border, var(--alma-border, rgba(128, 128, 128, 0.25)))",borderStrong:"var(--mwf-border-strong, var(--alma-border, rgba(128, 128, 128, 0.4)))",surface:"var(--mwf-surface, var(--alma-background, transparent))",surfaceActive:"var(--mwf-surface-active, var(--alma-accent, rgba(128, 128, 128, 0.18)))",surfaceRaised:"var(--mwf-surface-raised, var(--alma-card, Canvas))",track:"var(--mwf-track, var(--alma-muted, rgba(128, 128, 128, 0.12)))",accent:"var(--mwf-accent, var(--alma-primary, #0969da))",accentForeground:"var(--mwf-accent-foreground, var(--alma-primary-foreground, #fff))",success:"var(--mwf-success, #1a7f37)",warn:"var(--mwf-warn, #9a6700)",error:"var(--mwf-error, var(--alma-destructive, #cf222e))"},Yb={display:"flex",flexDirection:"column",height:"100%",minHeight:0,color:u.text,fontSize:13,lineHeight:1.55},Bb={display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,padding:"10px 12px 2px"},tc={display:"inline-flex",alignItems:"center",gap:6,minWidth:0,color:u.text,fontSize:13,fontWeight:600},nc={overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"},ac={color:u.tertiary,fontSize:11,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",minWidth:0,maxWidth:"35%"},xn={border:`1px solid ${u.border}`,borderRadius:999,padding:"0 7px",color:u.secondary,fontSize:11,lineHeight:"19px",whiteSpace:"nowrap",flex:"none"},oc={color:u.tertiary,fontSize:12,whiteSpace:"nowrap"},lc={display:"inline-flex",alignItems:"center",gap:4,border:"none",borderRadius:6,padding:"3px 6px",color:u.secondary,cursor:"pointer",font:"inherit",fontSize:12,whiteSpace:"nowrap"},ie={borderWidth:1,borderStyle:"solid",borderColor:u.border,color:u.text,borderRadius:6,padding:"4px 8px",cursor:"pointer",font:"inherit",whiteSpace:"nowrap"},ic={...ie,display:"inline-flex",alignItems:"center",justifyContent:"center",padding:"3px 5px",color:u.secondary},Hb={...ie,display:"inline-flex",alignItems:"center",gap:4,padding:"4px 10px 4px 8px",fontSize:12,fontWeight:500,lineHeight:"18px"},Rp={...Hb,borderColor:u.accent,background:u.accent,color:u.accentForeground},Cp={...Hb,borderColor:u.borderStrong,color:u.error},wp={border:"none",borderRadius:6,color:u.secondary,padding:"2px 10px",cursor:"pointer",fontFamily:"inherit",fontSize:12,lineHeight:"20px",whiteSpace:"nowrap"},rc={color:u.text,fontWeight:500,background:u.surfaceRaised,boxShadow:"0 1px 2px rgba(0, 0, 0, 0.12), 0 0 0 0.5px rgba(0, 0, 0, 0.08)"},Ib={...wp,padding:"2px 7px"},zb={display:"inline-flex",flexWrap:"wrap",alignItems:"center",gap:2,padding:2,borderRadius:8,background:u.track},Pb={display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,padding:"0 12px",borderBottom:`1px solid ${u.border}`},Ub={display:"flex",gap:16,alignSelf:"flex-end",marginBottom:-1,overflowX:"auto",overflowY:"hidden",scrollbarWidth:"none",minWidth:0,flex:"0 1 auto"},Kb={position:"relative",borderWidth:"0 0 2px",borderStyle:"solid",borderColor:"transparent",padding:"9px 0 7px",color:u.secondary,cursor:"pointer",fontFamily:"inherit",fontSize:13,whiteSpace:"nowrap"},Gb={borderColor:`transparent transparent ${u.accent}`,color:u.text,fontWeight:600},Vb={display:"flex",flexWrap:"wrap",alignItems:"center",gap:8,padding:"6px 12px 8px"},Wb={display:"flex",marginLeft:"auto",flex:"none"},qb={display:"inline-flex",alignItems:"center",gap:1,padding:2,borderRadius:8,background:u.track,maxWidth:"100%",minWidth:0,boxSizing:"border-box",overflowX:"auto",scrollbarWidth:"none"},jb={display:"inline-flex",alignItems:"center",gap:2,padding:2,borderRadius:8,background:u.track,marginLeft:"auto",flex:"none"},Fb={appearance:"none",border:"none",borderRadius:6,padding:"2px 22px 2px 10px",color:u.text,backgroundColor:u.surfaceRaised,backgroundImage:"linear-gradient(45deg, transparent 50%, currentColor 50%), linear-gradient(135deg, currentColor 50%, transparent 50%)",backgroundPosition:"right 11px center, right 7px center",backgroundSize:"4px 4px, 4px 4px",backgroundRepeat:"no-repeat",boxShadow:"0 1px 2px rgba(0, 0, 0, 0.12), 0 0 0 0.5px rgba(0, 0, 0, 0.08)",cursor:"pointer",font:"inherit",fontSize:12,fontWeight:500,lineHeight:"20px"},Xb={border:"none",borderRadius:6,minWidth:24,padding:"2px 6px",color:u.secondary,cursor:"pointer",font:"inherit",fontSize:12,lineHeight:"20px"},Qb={display:"flex",flexWrap:"wrap",alignItems:"center",gap:6,padding:"0 12px 6px",minWidth:0},Zb={display:"inline-flex",alignItems:"center",gap:4,border:`1px solid ${u.border}`,borderRadius:999,color:u.secondary,padding:"1px 9px",cursor:"pointer",fontFamily:"inherit",fontSize:11,lineHeight:"18px",whiteSpace:"nowrap"},Jb={color:u.accent,borderColor:`color-mix(in srgb, ${u.accent} 45%, transparent)`,background:`color-mix(in srgb, ${u.accent} 10%, transparent)`,fontWeight:500},$b={fontVariantNumeric:"tabular-nums",color:u.tertiary},ek={color:u.accent},tk={border:"none",background:"transparent",color:u.tertiary,padding:0,cursor:"pointer",font:"inherit",fontSize:11,lineHeight:"18px"},nk={marginLeft:"auto",color:u.tertiary,fontSize:11,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",minWidth:0,maxWidth:"100%"},ak={position:"relative",display:"flex",flexWrap:"wrap",alignItems:"center",justifyContent:"space-between",gap:8,padding:"0 12px 6px",minWidth:0},ok={display:"flex",flexWrap:"wrap",alignItems:"center",justifyContent:"flex-end",gap:8,marginLeft:"auto",maxWidth:"100%",minWidth:0,flex:"none"},lk={color:u.tertiary,fontSize:11,fontVariantNumeric:"tabular-nums"},_n={padding:"16px 12px",color:u.secondary},ik={position:"relative",display:"flex",flexDirection:"column",gap:6,flex:1,minHeight:0,overflow:"auto",padding:"0 12px 12px"},rk={display:"grid",gridTemplateColumns:"minmax(0, 1fr) auto",alignItems:"start",columnGap:10,padding:"7px 10px 8px",borderWidth:1,borderStyle:"solid",borderColor:u.border,borderRadius:8,color:u.text,cursor:"pointer"},sk={borderColor:u.accent,background:`color-mix(in srgb, ${u.accent} 7%, transparent)`},ck={display:"grid",gridTemplateColumns:"minmax(0, 1fr)",alignItems:"start",rowGap:2,minWidth:0,flex:"1",padding:0,border:"none",background:"transparent",color:"inherit",cursor:"pointer",font:"inherit",textAlign:"left"},xp={float:"left",marginRight:6,color:u.tertiary,fontSize:12,fontWeight:400,fontVariantNumeric:"tabular-nums",lineHeight:"20px",whiteSpace:"nowrap"},_p={...xp,color:`var(--mwf-ref-copy-color, ${u.tertiary})`,padding:0,border:"none",borderRadius:4,background:"transparent",fontFamily:"inherit",textAlign:"left",textUnderlineOffset:2,cursor:"copy"},uk={display:"flow-root",minWidth:0,fontWeight:500,lineHeight:"20px",overflowWrap:"anywhere"},dk={display:"block",fontWeight:"inherit",overflowWrap:"anywhere",cursor:"pointer"},ec={display:"inline-flex",alignItems:"center",gap:4,fontSize:11,lineHeight:"18px",whiteSpace:"nowrap"},wn={display:"inline-flex",alignItems:"center",gap:5,border:"1px solid currentColor",borderRadius:999,padding:"0 7px",fontSize:11,lineHeight:"18px",whiteSpace:"nowrap"},sc={ready:{...ec,color:u.success,fontWeight:500},blocked:{...ec,color:u.warn},closed:{...ec,color:u.tertiary},open:{...ec,color:u.tertiary}},_l={width:6,height:6,borderRadius:"50%",background:"currentColor"},Mb={...wn,border:"none",borderRadius:4,padding:"0 5px",lineHeight:"17px"},cc={bug:{...Mb,color:u.error,background:`color-mix(in srgb, ${u.error} 10%, transparent)`},enhancement:{...Mb,color:u.accent,background:`color-mix(in srgb, ${u.accent} 10%, transparent)`}},fk="data-markdown",SA=`\n[data-markdown] { font-size: 13px; line-height: 1.6; overflow-wrap: anywhere; }\n[data-markdown] > :first-child { margin-top: 0 !important; }\n[data-markdown] > :last-child { margin-bottom: 0 !important; }\n[data-markdown] p, [data-markdown] ul, [data-markdown] ol, [data-markdown] blockquote, [data-markdown] pre, [data-markdown] table, [data-markdown] details { margin: 0 0 12px; }\n[data-markdown] h1, [data-markdown] h2, [data-markdown] h3, [data-markdown] h4, [data-markdown] h5, [data-markdown] h6 { margin: 20px 0 10px; font-weight: 600; line-height: 1.3; }\n[data-markdown] h1 { font-size: 17px; padding-bottom: 0.3em; border-bottom: 1px solid ${u.border}; }\n[data-markdown] h2 { font-size: 15px; padding-bottom: 0.3em; border-bottom: 1px solid ${u.border}; }\n[data-markdown] h3 { font-size: 14px; }\n[data-markdown] h4 { font-size: 13px; }\n[data-markdown] h5, [data-markdown] h6 { font-size: 12px; color: ${u.secondary}; }\n[data-markdown] ul, [data-markdown] ol { padding-left: 2em; }\n[data-markdown] li + li { margin-top: 0.25em; }\n[data-markdown] li > p { margin: 0; }\n[data-markdown] li > ul, [data-markdown] li > ol { margin: 0.25em 0 0; }\n[data-markdown] li:has(> input[type="checkbox"]) { list-style: none; }\n[data-markdown] li > input[type="checkbox"] { margin: 0 0.35em 0.2em -1.5em; vertical-align: middle; accent-color: ${u.accent}; }\n[data-markdown] a { color: ${u.accent}; text-decoration: none; }\n[data-markdown] a:hover { text-decoration: underline; text-underline-offset: 2px; }\n[data-markdown] strong { font-weight: 600; }\n[data-markdown] code { font-family: ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace; font-size: 85%; padding: 0.2em 0.4em; border-radius: 6px; background: rgba(128, 128, 128, 0.15); }\n[data-markdown] pre { padding: 12px; border-radius: 6px; background: rgba(128, 128, 128, 0.1); overflow-x: auto; font-size: 85%; line-height: 1.45; }\n[data-markdown] pre code { padding: 0; font-size: 100%; background: none; overflow-wrap: normal; white-space: pre; }\n[data-markdown] blockquote { padding: 0 1em; border-left: 0.25em solid ${u.borderStrong}; color: ${u.secondary}; }\n[data-markdown] hr { height: 0.25em; margin: 20px 0; border: none; background: ${u.border}; }\n[data-markdown] img { max-width: 100%; height: auto; border-radius: 6px; }\n[data-markdown] table { display: block; width: max-content; max-width: 100%; overflow-x: auto; border-collapse: collapse; font-size: 12px; }\n[data-markdown] th, [data-markdown] td { padding: 5px 12px; border: 1px solid ${u.border}; text-align: left; }\n[data-markdown] th { font-weight: 600; }\n[data-markdown] tr:nth-child(2n) { background: rgba(128, 128, 128, 0.06); }\n[data-markdown] kbd { padding: 2px 5px; font: 11px ui-monospace, Menlo, monospace; border: 1px solid ${u.borderStrong}; border-bottom-width: 2px; border-radius: 6px; }\n`,en={closed:u.tertiary,blocked:u.warn,wontfix:u.tertiary,"ready-for-human":u.secondary,"needs-triage":u.warn,"needs-info":u.warn,untriaged:u.warn,bug:u.error,"ready-for-agent":u.accent},uc={closed:{...wn,color:en.closed},blocked:{...wn,color:en.blocked},wontfix:{...wn,color:en.wontfix},"ready-for-human":{...wn,color:en["ready-for-human"]},"needs-triage":{...wn,color:en["needs-triage"]},"needs-info":{...wn,color:en["needs-info"]},untriaged:{...wn,color:en.untriaged},bug:{...wn,color:en.bug},"ready-for-agent":{...wn,color:en["ready-for-agent"]}},pk={justifySelf:"end",marginTop:-1},dc={display:"inline-flex",alignItems:"center",gap:4,boxSizing:"border-box",borderWidth:1,borderStyle:"solid",borderRadius:6,height:22,padding:"0 8px 0 5px",fontSize:12,fontWeight:500,lineHeight:"20px",fontFamily:"inherit",whiteSpace:"nowrap",cursor:"pointer"},mk=`\n[data-mattwf-panel] button { background: transparent; transition: background-color 150ms ease-out, border-color 150ms ease-out, color 150ms ease-out; }\n[data-mattwf-panel] [data-hover="card"] { transition: background-color 150ms ease-out, border-color 150ms ease-out; }\n[data-mattwf-panel] button:disabled { cursor: default; opacity: 0.5; }\n[data-mattwf-panel] input { transition: border-color 150ms ease-out; }\n[data-mattwf-panel] [data-scroll-x]::-webkit-scrollbar { display: none; }\n[data-mattwf-panel] select option { background: ${u.surfaceRaised}; color: ${u.text}; }\n[data-mattwf-panel] select:focus { outline: none; }\n[data-mattwf-panel] select:focus-visible { outline: 2px solid ${u.accent}; outline-offset: 1px; }\n[data-mattwf-panel] input::placeholder { color: ${u.tertiary}; opacity: 1; }\n[data-mattwf-panel] input:disabled { opacity: 0.6; }\n[data-mattwf-panel] input:focus { outline: none; }\n[data-mattwf-panel] input:focus-visible { border-color: ${u.accent}; box-shadow: 0 0 0 1px ${u.accent}; }\n[data-mattwf-panel] button:focus { outline: none; }\n[data-mattwf-panel] button:focus-visible { outline: 2px solid ${u.accent}; outline-offset: 1px; }\n[data-mattwf-panel] [data-hover="soft"]:not(:disabled):not([aria-pressed="true"]):hover { background: ${u.surfaceActive}; color: ${u.text}; }\n[data-mattwf-panel] [data-hover="tab"]:not([aria-pressed="true"]):hover { color: ${u.text}; }\n[data-mattwf-panel] [data-hover="card"]:hover { border-color: ${u.borderStrong}; background: rgba(128, 128, 128, 0.06); }\n[data-mattwf-panel] [data-hover="primary"]:not(:disabled):hover { filter: brightness(1.08); }\n[data-mattwf-panel] [data-hover="secondary"]:not(:disabled):hover { background: color-mix(in srgb, ${u.error} 8%, transparent); }\n[data-mattwf-panel] [data-hover="action"] { border-color: color-mix(in srgb, currentColor 30%, transparent); background: color-mix(in srgb, currentColor 12%, transparent); }\n[data-mattwf-panel] [data-hover="action"]:not(:disabled):not([data-copied="true"]):hover { border-color: color-mix(in srgb, currentColor 55%, transparent); background: color-mix(in srgb, currentColor 20%, transparent); }\n[data-mattwf-panel] [data-hover="action"]:not(:disabled):active { border-color: color-mix(in srgb, currentColor 65%, transparent); background: color-mix(in srgb, currentColor 28%, transparent); }\n[data-mattwf-panel] [data-hover="action"][data-copied="true"]:not(:disabled) { border-color: color-mix(in srgb, currentColor 55%, transparent); background: color-mix(in srgb, currentColor 20%, transparent); }\n[data-mattwf-panel] [data-hover="action"]:disabled { border-color: ${u.border}; background: transparent; }\n[data-mattwf-panel] [data-hover="person"]:not(:disabled):hover { background: color-mix(in srgb, currentColor 8%, transparent); }\n[data-mattwf-panel] [data-hover="link"]:hover { text-decoration: underline; }\n[data-mattwf-panel] [data-hover="ref"]:not(:disabled):hover { --mwf-ref-copy-color: ${u.accent}; text-decoration: underline; text-underline-offset: 2px; }\n[data-mattwf-panel] a:focus { outline: none; }\n[data-mattwf-panel] a:focus-visible { outline: 2px solid ${u.accent}; outline-offset: 1px; border-radius: 2px; }\n${SA}\n@media (prefers-reduced-motion: reduce) { [data-mattwf-panel] button, [data-mattwf-panel] [data-hover="card"], [data-mattwf-panel] input { transition: none; } }\n`,vo={margin:"0 12px 8px",padding:"8px 10px",border:`1px solid ${u.error}`,borderRadius:8,color:u.error,fontSize:12},yk=["all","open","closed","blocked","ready"],gk=["status","updated","created","number","title"];var hk={display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,padding:"10px 12px 8px"},Sk={color:u.text,fontSize:13,fontWeight:600,whiteSpace:"nowrap"},vk={color:u.tertiary,fontSize:11,whiteSpace:"nowrap"},bk=xn,kk={display:"flex",flexDirection:"column",gap:8,flex:1,minHeight:0,overflow:"auto",padding:"0 12px 12px"},Ek={display:"grid",gridTemplateColumns:"auto minmax(0, 1fr)",columnGap:10,rowGap:4,alignItems:"start",padding:"9px 12px",border:`1px solid ${u.border}`,borderRadius:10,background:u.surface,color:u.text},Tk={borderColor:u.accent,boxShadow:`0 0 0 1px ${u.accent}`},Ap={fontWeight:500,overflowWrap:"anywhere"},bo={color:u.secondary,fontSize:12,overflowWrap:"anywhere"},Lp={color:u.tertiary,fontSize:12,overflowWrap:"anywhere"},Rk={border:`1px solid ${u.border}`,background:"transparent",color:u.secondary,borderRadius:6,padding:"0 6px",cursor:"pointer",font:"inherit",fontSize:12,whiteSpace:"nowrap"},Ck={display:"flex",flexDirection:"column",alignItems:"flex-start",gap:6,marginTop:6,paddingTop:6,borderTop:`1px dashed ${u.border}`},wk={margin:0,padding:"6px 8px",border:`1px solid ${u.border}`,borderRadius:6,background:u.surfaceActive,color:u.text,fontFamily:So,fontSize:12,overflowX:"auto",maxWidth:"100%",userSelect:"text"},xk={color:u.accent,fontSize:12,overflowWrap:"anywhere"},_k={display:"flex",flexDirection:"column",gap:6,alignItems:"flex-start"},fc={display:"flex",flexWrap:"wrap",alignItems:"center",gap:6},Op={color:u.warn,fontSize:12},Ak={pass:u.success,fail:u.error,skipped:u.tertiary},Lk={border:`1px solid ${u.border}`,borderRadius:8,padding:"6px 10px",color:u.secondary,fontSize:12},Ok={display:"grid",gridTemplateColumns:"minmax(0, 1fr) auto auto",gap:8,padding:"2px 0",alignItems:"center"},Nk={gridColumn:"1 / -1",color:u.tertiary,fontSize:12,overflowWrap:"anywhere",paddingBottom:2};var Np={github:"GitHub",gitlab:"GitLab",gitea:"Gitea",markdown:"\\u672C\\u5730"};function Vt(e,t){return e==="markdown"?t("backend.markdown"):Np[e]}function Dk(e,t){return e===null?t("backend.unknown"):e==="markdown"?t("backend.markdownFull"):Np[e]}function Yk(e,t){return Dk(e,t)}var Mk={github:{cli:"env.title.cli.github",auth:"env.title.auth.github"},gitlab:{cli:"env.title.cli.gitlab",auth:"env.title.auth.gitlab"},gitea:{cli:"env.title.cli.gitea",auth:"env.title.auth.gitea"}},vA={github:"env.title.repository.github",gitlab:"env.title.repository.gitlab",gitea:"env.title.repository.gitea"};function bA(e,t){return e==="github"||e==="gitlab"||e==="gitea"?Vt(e,t):e==="markdown"?Vt("markdown",t):e}function ji(e,t){switch(e.id){case"home":return t("env.title.home");case"backend":return e.subject===null?t("env.title.backend"):t("env.title.backendWith",{backend:bA(e.subject,t)});case"cli":{let n=Mk[e.subject??""];return t(n===void 0?"env.title.cliFallback":n.cli)}case"auth":{let n=Mk[e.subject??""];return t(n===void 0?"env.title.authFallback":n.auth)}case"repository":return t(vA[e.subject??""]??"env.title.repositoryFallback");case"alma":return t("env.title.alma");case"workspace":return t("env.title.workspace");case"local-issues":return t("env.title.localIssues");case"skill":return t("env.title.skill",{skill:e.subject??""})}}var kA={"cli.gh":{label:"env.cap.cli.gh",impact:"env.cap.cli.gh.impact",fix:"env.cap.cli.gh.fix"},"cli.gh.auth":{label:"env.cap.cli.ghAuth",impact:"env.cap.cli.ghAuth.impact",fix:"env.cap.cli.ghAuth.fix"},"cli.glab":{label:"env.cap.cli.glab",impact:"env.cap.cli.glab.impact",fix:"env.cap.cli.glab.fix"},"cli.glab.auth":{label:"env.cap.cli.glabAuth",impact:"env.cap.cli.glabAuth.impact",fix:"env.cap.cli.glabAuth.fix"},"cli.tea":{label:"env.cap.cli.tea",impact:"env.cap.cli.tea.impact",fix:"env.cap.cli.tea.fix"},"cli.tea.auth":{label:"env.cap.cli.teaAuth",impact:"env.cap.cli.teaAuth.impact",fix:"env.cap.cli.teaAuth.fix"},remote:{label:"env.cap.remote",impact:"env.cap.remote.impact",fix:"env.cap.remote.fix"},workspace:{label:"env.cap.workspace",impact:"env.cap.workspace.impact",fix:"env.cap.workspace.fix"},"local-issues":{label:"env.cap.localIssues",impact:"env.cap.localIssues.impact",fix:"env.cap.localIssues.fix"},"panel-bridge":{label:"env.cap.panelBridge",impact:"env.cap.panelBridge.impact",fix:"env.cap.panelBridge.fix"},clipboard:{label:"env.cap.clipboard",impact:"env.cap.clipboard.impact",fix:"env.cap.clipboard.fix"},worker:{label:"env.cap.worker",impact:"env.cap.worker.impact",fix:"env.cap.worker.fix"}};function EA(e,t){if(!e.startsWith("skill."))return null;let n=e.slice(6);return{label:t("env.cap.skill",{skill:n}),impact:t("env.cap.skill.impact"),fix:t("env.cap.skill.fix",{skill:n})}}function Bk(e,t){let n=kA[e.id],a=n===void 0?EA(e.id,t):{label:t(n.label),impact:t(n.impact),fix:t(n.fix)},o=e.status==="missing";return{label:a?.label??e.id,category:t(e.category==="host-service"?"env.category.hostService":"env.category.uiExtension"),state:t(o?"env.state.missing":"env.state.present"),impact:o?a?.impact??null:null,fix:o?a?.fix??null:null}}var Nl=T(P(),1);var Qn=T(P(),1),Kk=T(ur(),1);var Al=T(x(),1),CA=/^(https?:|mailto:)/i,Gk=/^https?:/i;function wA(){if(typeof navigator>"u")return!1;let e=navigator.userAgentData?.platform??navigator.platform;return/mac/i.test(e)}function xA(e,t){return e.shiftKey&&(t?e.metaKey:e.ctrlKey)}function _A(e,t){return Gk.test(e)?xA(t,wA())?"external":"alma":"external"}function An(e){let{onClick:t,onAuxClick:n,href:a,children:o,...l}=e,i=Qn.useRef(null),r=Qn.useRef(!1),[s,c]=Qn.useState(null);if(Qn.useEffect(()=>{if(s===null)return;let m=()=>{c(null)},f=p=>{p.key==="Escape"&&(p.stopPropagation(),c(null),i.current?.focus())};return document.addEventListener("pointerdown",m),document.addEventListener("keydown",f),()=>{document.removeEventListener("pointerdown",m),document.removeEventListener("keydown",f)}},[s]),!/^(?:https?:\\/\\/|mailto:|#|\\/(?![\\/\\\\]))/i.test(a)||/[\\x00-\\x1f\\x7f]/.test(a))return(0,Al.jsx)("span",{children:o});let d=(m,f)=>{if(r.current)return;r.current=!0;let p=AA(f);_b(a,m).then(S=>{S.ok||c({message:S.error.message,x:p.x,y:p.y})}).finally(()=>{r.current=!1})};return(0,Al.jsxs)(Qn.Fragment,{children:[(0,Al.jsx)("a",{...l,ref:i,href:a,target:"_blank",rel:"noopener noreferrer",onClick:m=>{if(t?.(m),m.defaultPrevented||!CA.test(a))return;let f=$t()?.plugin;f===void 0||typeof f.request!="function"||(m.preventDefault(),d(_A(a,m.nativeEvent),m.nativeEvent))},onAuxClick:m=>{if(n?.(m),m.defaultPrevented||m.button!==1||!Gk.test(a))return;let f=$t()?.plugin;f===void 0||typeof f.request!="function"||(m.preventDefault(),d("external",m.nativeEvent))},children:o}),s===null||typeof document>"u"?null:(0,Kk.createPortal)((0,Al.jsx)("div",{role:"alert","data-testid":"link-open-error",style:{...OA,...LA(s.x,s.y)},children:s.message}),document.body)]})}function AA(e){let t=e.currentTarget,n=t instanceof HTMLElement?t.getBoundingClientRect():null;return e.detail===0||e.clientX===0&&e.clientY===0?{x:n?.left??8,y:(n?.bottom??0)+4}:{x:e.clientX,y:e.clientY}}var Vk=260,Pk=64,Uk=4,mc=8;function LA(e,t){let n=typeof window>"u"?1024:window.innerWidth,a=typeof window>"u"?768:window.innerHeight,o=Math.max(mc,Math.min(e,n-Vk-mc)),l=t+Pk+mc>a,i=Math.max(mc,l?t-Pk-Uk:t+Uk);return{left:o,top:i}}var OA={position:"fixed",zIndex:30,maxWidth:Vk,padding:"6px 8px",border:`1px solid ${u.border}`,borderRadius:6,background:"var(--alma-popover, var(--mwf-surface-raised, Canvas))",boxShadow:"0 6px 16px rgba(0, 0, 0, 0.18)",color:u.error,fontSize:12,lineHeight:1.4,whiteSpace:"normal"};var yc=T(P(),1);var ko=T(x(),1),NA={display:"flex",flexDirection:"column",gap:6,padding:"8px 12px",borderTop:`1px solid ${u.border}`},Wk={color:u.secondary,fontSize:12,overflowWrap:"anywhere"},DA={...Wk,color:u.warn},MA={width:"100%",minHeight:"5em",padding:"6px 8px",border:`1px solid ${u.borderStrong}`,borderRadius:6,background:u.surface,color:u.text,font:"inherit",fontSize:12,lineHeight:1.5,resize:"vertical",userSelect:"text"};function Ll(e){let t=b(),{state:n}=e;return n.notice===null&&n.manual===null?null:(0,ko.jsxs)("div",{style:NA,children:[n.notice===null?null:(0,ko.jsx)("div",{role:"status","data-testid":"copy-notice",style:n.noticeTone==="error"?DA:Wk,children:n.notice}),n.manual===null?null:(0,ko.jsx)(YA,{text:n.manual}),e.onDismiss===void 0?null:(0,ko.jsx)("button",{type:"button","data-testid":"copy-dismiss","data-hover":"soft",onClick:e.onDismiss,style:BA,children:t("common.dismiss")})]})}function YA(e){let t=b(),n=yc.useRef(null);return yc.useEffect(()=>{let a=n.current;a!==null&&(a.focus(),a.select())},[]),(0,ko.jsx)("textarea",{ref:n,"data-testid":"manual-copy",readOnly:!0,spellCheck:!1,value:e.text,"aria-label":t("copy.fieldAria"),onFocus:a=>{a.currentTarget.select()},style:MA})}var BA={alignSelf:"flex-start",border:`1px solid ${u.border}`,borderRadius:6,padding:"2px 8px",background:"transparent",color:u.secondary,cursor:"pointer",font:"inherit",fontSize:12};var de={setup:"setup-matt-pocock-skills",grillWithDocs:"grill-with-docs",toSpec:"to-spec",toTickets:"to-tickets",triage:"triage",diagnosingBugs:"diagnosing-bugs",wayfinder:"wayfinder",implement:"implement",codeReview:"code-review",pr:"pr",research:"research",codebaseDesign:"codebase-design",prototype:"prototype"},ID=[de.setup,de.grillWithDocs,de.toSpec,de.toTickets,de.triage,de.diagnosingBugs,de.implement,de.codeReview],Ol={implement:de.implement,diagnose:de.diagnosingBugs,triage:de.triage};var qk={github:{label:"GitHub CLI (gh)",install:"brew install gh",login:"gh auth login",installUrl:"https://cli.github.com"},gitlab:{label:"GitLab CLI (glab)",install:"brew install glab",login:"glab auth login",installUrl:"https://gitlab.com/gitlab-org/cli"},gitea:{label:"Gitea CLI (tea)",install:"brew install tea",login:"tea login add",installUrl:"https://gitea.com/gitea/tea"}},HA="https://github.com/mattpocock/skills",IA="https://alma.now";function gc(e){return e==="github"||e==="gitlab"||e==="gitea"?qk[e]:void 0}function jk(e){return Object.values(qk).map(t=>`${e(t)}  # ${t.label}`).join(`\n`)}function zA(e){return gc(e)?.install??jk(t=>t.install)}function PA(e){return gc(e)?.login??jk(t=>t.login)}var UA=/^[A-Za-z0-9_.-]+(?:\\/[A-Za-z0-9_.-]+)*$/;function KA(e){return e!==null&&UA.test(e)?` ${e}`:""}function GA(e){let t=KA(e.repository);return e.backend==="github"?`gh repo view${t} --json nameWithOwner,viewerPermission`:e.backend==="gitlab"?`glab repo view${t}`:"git remote -v"}var VA={"install-cli":(e,t)=>{let n=gc(e.subject);return{summary:n===void 0?t("env.remedy.installCli.unnamed"):t("env.remedy.installCli.named",{cli:n.label}),action:{kind:"command",command:zA(e.subject)},...n===void 0?{}:{link:{href:n.installUrl,label:t("env.remedy.installCli.link",{cli:n.label})}}}},"install-alma":(e,t)=>({summary:t("env.remedy.installAlma.summary"),action:{kind:"command",command:"export ALMA_CLI_COMMAND=/path/to/alma"},link:{href:IA,label:t("env.remedy.installAlma.link")}}),"login-cli":(e,t)=>{let n=gc(e.subject);return{summary:n===void 0?t("env.remedy.loginCli.unnamed"):t("env.remedy.loginCli.named",{cli:n.label}),action:{kind:"command",command:PA(e.subject)}}},"install-skill":(e,t)=>{let n=e.subject??t("env.remedy.installSkill.unknown");return{summary:t("env.remedy.installSkill.summary",{skill:n}),action:{kind:"install-skill",skill:n},link:{href:HA,label:t("env.remedy.installSkill.link")}}},"init-workspace":(e,t)=>({summary:t("env.remedy.initWorkspace.summary",{skill:de.setup}),action:{kind:"prompt",prompt:[`/${de.setup}`,"",t("env.remedy.initWorkspace.prompt",{title:e.title,detail:e.detail}),t("env.remedy.initWorkspace.promptTail")].join(`\n`)}}),"place-local-issues":(e,t)=>({summary:t("env.remedy.placeLocalIssues.summary"),action:{kind:"prompt",prompt:t("env.remedy.placeLocalIssues.prompt",{title:e.title,detail:e.detail})}}),"check-repository-access":(e,t)=>({summary:t("env.remedy.checkRepositoryAccess.summary",{repository:e.repository??t("env.remedy.remoteRepository")}),action:{kind:"command",command:GA(e)}}),"check-remote-address":(e,t)=>({summary:t("env.remedy.checkRemoteAddress.summary"),action:{kind:"command",command:"git remote -v"}}),"check-network":(e,t)=>({summary:t("env.remedy.checkNetwork.summary"),action:{kind:"retry"}}),"check-home":(e,t)=>({summary:t("env.remedy.checkHome.summary"),action:{kind:"command",command:"printenv HOME"}}),"check-logs":(e,t)=>({summary:t("env.remedy.checkLogs.summary",{logs:t("env.remedy.hostLogs")}),action:{kind:"retry"}}),"fix-backend":(e,t)=>({summary:t("env.remedy.fixBackend.summary"),action:{kind:"prompt",prompt:t("env.remedy.fixBackend.prompt",{title:e.title,detail:e.detail})}}),retry:(e,t)=>({summary:t("env.remedy.retry.summary",{logs:t("env.remedy.hostLogs")}),action:{kind:"retry"}})};function Fk(e,t,n){return VA[e](t,n)}var Te=T(x(),1);function Xk(e){let t=b(),n=e.item.remedy;if(n===null)return null;let a=Fk(n.code,{backend:e.report.backend,repository:e.report.repository,subject:n.subject??e.item.subject,title:ji(e.item,t),detail:e.item.detail},t);return(0,Te.jsxs)("div",{"data-testid":"env-remedy","data-code":n.code,style:Ck,children:[(0,Te.jsx)("div",{"data-testid":"env-remedy-summary",style:bo,children:a.summary}),(0,Te.jsx)(WA,{action:a.action,handlers:e.handlers}),a.link===void 0?null:(0,Te.jsx)(An,{"data-testid":"env-remedy-link",href:a.link.href,style:xk,children:a.link.label})]})}function WA(e){let t=b();switch(e.action.kind){case"command":return(0,Te.jsxs)("div",{style:_k,children:[(0,Te.jsx)("pre",{"data-testid":"env-remedy-command",tabIndex:0,style:wk,children:(0,Te.jsx)("code",{children:e.action.command})}),(0,Te.jsx)(XA,{text:e.action.command,label:t("env.remedy.copyCommand"),noun:t("env.remedy.commandNoun"),testId:"env-remedy-copy-command"})]});case"prompt":return(0,Te.jsx)(FA,{prompt:e.action.prompt,copy:e.handlers.copy});case"install-skill":return(0,Te.jsx)(qA,{skill:e.action.skill});case"retry":return(0,Te.jsx)("button",{type:"button","data-testid":"env-remedy-retry",disabled:e.handlers.busy,onClick:e.handlers.onRetry,style:ie,children:e.handlers.busy?t("common.recheckBusy"):t("common.recheck")})}}function qA(e){let t=b(),[n,a]=Nl.useState(!1),[o,l]=Nl.useState(null);return(0,Te.jsxs)("div",{style:fc,children:[(0,Te.jsx)("button",{type:"button","data-testid":"env-remedy-install-skill",disabled:n,onClick:()=>{a(!0),xb().then(i=>{a(!1),l(jA(i,t))})},style:ie,children:n?t("env.remedy.installing"):t("env.remedy.install",{skill:e.skill})}),o===null?null:(0,Te.jsx)("span",{role:"status","data-testid":"env-remedy-install-result",style:Op,children:o})]})}function jA(e,t){if(!e.ok)return t("env.remedy.installFailed",{detail:e.error.message});let{installed:n,failed:a}=e.result;if(a.length===0)return t("env.remedy.installSummary",{count:n.length});let o=a[0]?.reason??t("env.remedy.unknownReason");return t("env.remedy.installSummaryPartial",{installed:n.length,failed:a.length,reason:o})}function FA(e){let t=b(),{state:n,copy:a,showManual:o,dismiss:l}=Qs(e.copy);return(0,Te.jsxs)("div",{style:fc,children:[(0,Te.jsx)("button",{type:"button","data-testid":"env-remedy-copy-prompt","aria-label":t("env.remedy.copyPromptAria"),disabled:!e.copy.canCopy,onClick:()=>{a(e.prompt)},style:ie,children:t("env.remedy.copyPrompt")}),(0,Te.jsx)("button",{type:"button","data-testid":"env-remedy-manual-prompt","aria-label":t("env.remedy.manualPromptAria"),onClick:()=>{o(e.prompt)},style:ie,children:t("env.remedy.manualPrompt")}),(0,Te.jsx)("div",{style:{flexBasis:"100%"},children:(0,Te.jsx)(Ll,{state:n,onDismiss:l})})]})}function XA(e){let t=b(),[n,a]=Nl.useState("idle");return Nl.useEffect(()=>{if(n==="idle")return;let o=window.setTimeout(()=>{a("idle")},1500);return()=>{window.clearTimeout(o)}},[n]),(0,Te.jsxs)("div",{style:fc,children:[(0,Te.jsx)("button",{type:"button","data-testid":e.testId,onClick:()=>{za(e.text).then(o=>{a(o.status==="copied"?"copied":"failed")})},style:ie,children:n==="copied"?t("env.remedy.copied"):e.label}),n==="failed"?(0,Te.jsx)("span",{role:"status","data-testid":`${e.testId}-failed`,style:Op,children:t("env.remedy.copyFailed",{noun:e.noun})}):null]})}function Ln(e,t,n){let a=typeof e=="number"?e:Date.parse(e);if(!Number.isFinite(a))return"";let o=Math.max(0,Math.floor((t-a)/1e3));if(o<60)return n("time.justNow");let l=Math.floor(o/60);if(l<60)return n("time.minutesAgo",{n:l});let i=Math.floor(l/60);return i<24?n("time.hoursAgo",{n:i}):n("time.daysAgo",{n:Math.floor(i/24)})}var M=T(x(),1),QA={display:"flex",flexDirection:"column",alignItems:"flex-start",gap:4,margin:"0 12px 12px",padding:"9px 12px",border:`1px solid ${u.border}`,borderRadius:10,background:u.surface,color:u.text},ZA={color:u.error,fontSize:12,overflowWrap:"anywhere"};function Zk(e){let t=b(),{report:n,error:a,phase:o,recheck:l}=eL(e.client,e.workspaceRoot),i=o==="loading"||o==="refreshing",r=[...n?.capabilities??[],...e.clientCapabilities()],{highlighted:s,registerCard:c,jumpTo:d}=nL();tL(n,e.focusBackend??null,d);let m=JA(e.client,e.workspaceRoot),f={copy:e.copy,busy:i,onRetry:l};return(0,M.jsxs)("div",{"data-testid":"env-check-view",style:{display:"flex",flexDirection:"column",flex:1,minHeight:0},children:[(0,M.jsxs)("header",{style:hk,children:[(0,M.jsx)("span",{"data-testid":"env-summary",style:Sk,children:t("env.summary",{passed:n?.items.filter(p=>p.status==="pass").length??0,total:n?.items.length??0})}),n===null?null:(0,M.jsx)("span",{"data-testid":"env-checked-at",style:vk,children:t("env.checkedAt",{time:Ln(n.checkedAt,Date.now(),t)})}),(0,M.jsx)("span",{"data-testid":"env-backend",style:bk,children:Yk(n?.backend??null,t)}),(0,M.jsx)("button",{type:"button","data-testid":"env-recheck",disabled:i,onClick:l,"data-hover":"soft",style:ie,children:t(i?"common.recheckBusy":"common.recheck")})]}),a===null?null:(0,M.jsx)(aL,{error:a,busy:i,canRetry:e.workspaceRoot!==void 0,onRetry:l}),n===null&&o==="loading"?(0,M.jsx)("div",{"data-testid":"env-loading",style:_n,children:t("env.loading")}):null,n===null?null:(0,M.jsxs)("div",{style:kk,children:[(0,M.jsx)(oL,{report:n,highlighted:s,registerCard:c,onJump:d,handlers:f}),(0,M.jsx)(sL,{capabilities:r})]}),e.workspaceRoot===void 0?null:(0,M.jsx)($A,{state:m})]})}function JA(e,t){let n=b(),[a,o]=Se.useState(null),[l,i]=Se.useState(null),[r,s]=Se.useState(null),[c,d]=Se.useState(!1),m=Se.useCallback(async()=>{if(t===void 0)return;let S=await Qk(e,t,!1,n);if(!S.ok){i(S.error);return}o(S.result)},[e,t,n]);Se.useEffect(()=>{o(null),i(null),s(null),m()},[m]);let f=Se.useCallback(async()=>{if(t===void 0)return;d(!0),i(null),s(null);let S=await Qk(e,t,!0,n);if(d(!1),!S.ok){i(S.error);return}s(n("env.cache.cleared",{n:S.result.cleared})),await m()},[e,t,m,n]),p=Se.useCallback(()=>{f()},[f]);return{info:a,error:l,notice:r,busy:c,clear:p}}async function Qk(e,t,n,a){try{return await e.cache(t,n?{clear:!0}:void 0)}catch(o){let l=o instanceof Error?o.message:a("env.cache.unknownError");return{ok:!1,error:{code:"fetch-failed",message:a("env.cache.failed",{detail:l})}}}}function $A(e){let t=b(),n=e.state.info;return(0,M.jsxs)("section",{"data-testid":"env-cache",style:QA,children:[(0,M.jsx)("div",{style:Ap,children:t("env.cache.title")}),(0,M.jsx)("div",{"data-testid":"env-cache-location",style:bo,children:n===null?t("env.cache.loading"):n.location}),(0,M.jsx)("div",{"data-testid":"env-cache-entries",style:bo,children:n===null?t("env.cache.entriesUnknown"):t("env.cache.entries",{n:n.entries})}),(0,M.jsx)("div",{"data-testid":"env-cache-written",style:bo,children:n===null?t("env.cache.writtenUnknown"):n.lastWrittenAt===null?t("env.cache.neverWritten"):t("env.cache.lastWritten",{time:Ln(n.lastWrittenAt,Date.now(),t)})}),(0,M.jsx)("button",{type:"button","data-testid":"env-cache-clear","data-hover":"soft",disabled:e.state.busy,onClick:e.state.clear,style:ie,children:e.state.busy?t("env.cache.clearing"):t("env.cache.clear")}),e.state.notice===null?null:(0,M.jsx)("div",{"data-testid":"env-cache-notice",style:Lp,children:e.state.notice}),e.state.error===null?null:(0,M.jsx)("div",{role:"alert","data-testid":"env-cache-error",style:ZA,children:e.state.error.message})]})}function eL(e,t){let n=b(),[a,o]=Se.useState(null),[l,i]=Se.useState(null),[r,s]=Se.useState("loading"),c=Se.useRef(0),d=Se.useCallback(async f=>{let p=c.current+1;if(c.current=p,t===void 0){o(null),i({code:"invalid-params",message:n("env.noWorkspace")}),s("error");return}s(f?"refreshing":"loading"),i(null);let S=await e.envCheck(t,f?{force:!0}:void 0);p===c.current&&(S.ok?(o(S.result),i(null),s("ready")):(i(S.error),s("error")))},[e,t,n]);Se.useEffect(()=>{o(null),i(null),d(!1)},[d]);let m=Se.useCallback(()=>{r==="loading"||r==="refreshing"||d(!0)},[r,d]);return{report:a,error:l,phase:r,recheck:m}}function tL(e,t,n){Se.useEffect(()=>{if(e===null||t===null)return;let a=e.items.find(o=>o.status==="fail"&&o.subject===t);a!==void 0&&n(a)},[e,t,n])}function nL(){let e=Se.useRef(new Map),[t,n]=Se.useState(null),a=Se.useCallback((l,i)=>{i===null?e.current.delete(l):e.current.set(l,i)},[]),o=Se.useCallback(l=>{let i=Dp(l),r=e.current.get(i);r!==void 0&&(typeof r.scrollIntoView=="function"&&r.scrollIntoView({block:"nearest"}),r.focus(),n(i))},[]);return Se.useEffect(()=>{if(t===null)return;let l=window.setTimeout(()=>{n(null)},1600);return()=>{window.clearTimeout(l)}},[t]),{highlighted:t,registerCard:a,jumpTo:o}}function Dp(e){return`${e.id}:${e.subject??""}`}function aL(e){let t=b();return(0,M.jsxs)("div",{role:"alert","data-testid":"env-error",style:vo,children:[(0,M.jsx)("div",{children:e.error.message}),e.canRetry?(0,M.jsx)("button",{type:"button","data-testid":"env-error-retry",disabled:e.busy,onClick:e.onRetry,style:{...ie,marginTop:6},children:e.busy?t("common.recheckBusy"):t("common.recheck")}):null]})}function oL(e){return(0,M.jsx)("div",{role:"list","data-testid":"env-items",style:{display:"flex",flexDirection:"column",gap:8},children:e.report.items.map(t=>{let n=Dp(t);return(0,M.jsx)("div",{role:"listitem",children:(0,M.jsx)(lL,{item:t,items:e.report.items,report:e.report,highlighted:e.highlighted===n,handlers:e.handlers,registerCard:e.registerCard,onJump:e.onJump})},n)})})}function lL(e){let t=b(),{item:n}=e,a=Dp(n),o=n.blockedBy,l=o===null?void 0:e.items.find(r=>r.id===o.id&&r.subject===o.subject),i=l===void 0?null:ji(l,t);return(0,M.jsxs)("div",{ref:r=>{e.registerCard(a,r)},"data-testid":"env-item","data-id":n.id,"data-subject":n.subject??"","data-status":n.status,"data-highlighted":e.highlighted?"true":void 0,tabIndex:-1,style:{...Ek,...e.highlighted?Tk:void 0},children:[(0,M.jsx)(iL,{status:n.status}),(0,M.jsxs)("div",{style:{minWidth:0},children:[(0,M.jsx)("div",{"data-testid":"env-item-title",style:Ap,children:ji(n,t)}),(0,M.jsx)("div",{"data-testid":"env-item-detail",style:bo,children:n.detail}),n.status==="fail"?(0,M.jsx)(Xk,{item:n,report:e.report,handlers:e.handlers}):null,i===null||o===null?null:(0,M.jsxs)("div",{"data-testid":"env-item-blocked",style:Lp,children:[t("env.blockedBecause",{title:i}),(0,M.jsx)("button",{type:"button","data-testid":"env-jump","aria-label":t("env.jumpTo",{title:i}),onClick:()=>{e.onJump(o)},style:{...Rk,marginLeft:6},children:t("env.jumpTo",{title:i})})]})]})]})}function iL(e){let t=b(),n=Ak[e.status],a=e.status==="pass"?"M4.5 8.5l2.5 2.5 4.5-5":e.status==="fail"?"M5 5l6 6M11 5l-6 6":"M4.5 8h7";return(0,M.jsxs)("svg",{width:"16",height:"16",viewBox:"0 0 16 16",fill:"none",role:"img","aria-label":t(rL[e.status]),style:{color:n,flex:"none",marginTop:1},children:[(0,M.jsx)("circle",{cx:"8",cy:"8",r:"6.25",stroke:"currentColor",strokeWidth:"1.3"}),(0,M.jsx)("path",{d:a,stroke:"currentColor",strokeWidth:"1.5",strokeLinecap:"round",fill:"none"})]})}var rL={pass:"env.status.pass",fail:"env.status.fail",skipped:"env.status.skipped"};function sL(e){let t=b(),n=e.capabilities.filter(o=>o.status==="present").length,a=e.capabilities.length-n;return(0,M.jsxs)("details",{"data-testid":"capabilities",style:Lk,children:[(0,M.jsx)("summary",{"data-testid":"capabilities-summary",style:{cursor:"pointer"},children:t("env.capabilities",{present:n,missing:a})}),(0,M.jsx)("div",{style:{paddingTop:4},children:e.capabilities.map(o=>(0,M.jsx)(cL,{diagnostic:o},`${o.category}:${o.id}`))})]})}function cL(e){let t=b(),n=Bk(e.diagnostic,t);return(0,M.jsxs)("div",{"data-testid":"capability","data-id":e.diagnostic.id,"data-status":e.diagnostic.status,style:Ok,children:[(0,M.jsx)("span",{style:{overflowWrap:"anywhere"},children:n.label}),(0,M.jsx)("span",{style:{color:u.tertiary},children:n.category}),(0,M.jsx)("span",{style:{color:e.diagnostic.status==="present"?u.success:u.error},children:n.state}),n.impact===null?null:(0,M.jsxs)("div",{"data-testid":"capability-impact",style:Nk,children:[(0,M.jsx)("div",{children:t("env.capability.impact",{impact:n.impact})}),n.fix===null?null:(0,M.jsx)("div",{children:t("env.capability.fix",{fix:n.fix})})]})]})}var hE=T(P(),1);var Fi={intakeBug:{name:"mattwf-bug",owner:"plugin",summaryKey:"flow.command.intakeBug.summary"},intakeFeature:{name:"mattwf-feature",owner:"plugin",summaryKey:"flow.command.intakeFeature.summary"},triage:{name:de.triage,owner:"matt",summaryKey:"flow.command.triage.summary"},toSpec:{name:de.toSpec,owner:"matt",summaryKey:"flow.command.toSpec.summary"},toTickets:{name:de.toTickets,owner:"matt",summaryKey:"flow.command.toTickets.summary"},grillWithDocs:{name:de.grillWithDocs,owner:"matt",summaryKey:"flow.command.grillWithDocs.summary"},wayfinder:{name:de.wayfinder,owner:"matt",summaryKey:"flow.command.wayfinder.summary"},diagnosingBugs:{name:de.diagnosingBugs,owner:"matt",summaryKey:"flow.command.diagnosingBugs.summary"},implement:{name:de.implement,owner:"matt",summaryKey:"flow.command.implement.summary"},codeReview:{name:de.codeReview,owner:"matt",summaryKey:"flow.command.codeReview.summary"},pr:{name:de.pr,owner:"matt",summaryKey:"flow.command.pr.summary"}},Mp={bug:{kind:"bug",command:"intakeBug",descriptionKey:"flow.command.intakeBug.description",slots:["intake.bug.slot1","intake.bug.slot2","intake.bug.slot3"],labelRoles:["bug","needsTriage"]},feature:{kind:"feature",command:"intakeFeature",descriptionKey:"flow.command.intakeFeature.description",slots:["intake.feature.slot1"],labelRoles:["needsTriage"]}},Be={command:null,state:null,noteKey:null,stops:!0},Xi=[{id:"intake-triage",titleKey:"flow.diagram.intake-triage.title",summaryKey:"flow.diagram.intake-triage.summary",rows:[{nodes:[{...Be,command:"intakeBug",noteKey:"flow.node.defect"},{...Be,command:"intakeFeature",noteKey:"flow.node.feature"}]},{nodes:[{command:null,state:{label:Lt.needsTriage},noteKey:null,stops:!1}]},{nodes:[{...Be,command:"triage",noteKey:"flow.node.triage"}]},{nodes:[{command:null,state:{label:Lt.readyForAgent},noteKey:null,stops:!1},{command:null,state:{label:Lt.readyForHuman},noteKey:null,stops:!1},{command:null,state:{label:Lt.needsInfo},noteKey:null,stops:!1},{command:null,state:{label:Lt.wontfix},noteKey:null,stops:!1}]}]},{id:"feature-chain",titleKey:"flow.diagram.feature-chain.title",summaryKey:"flow.diagram.feature-chain.summary",rows:[{nodes:[{...Be,command:"intakeFeature",noteKey:"flow.node.feature-chain.intakeFeature"}]},{nodes:[{command:null,state:{label:Lt.needsTriage},noteKey:null,stops:!1}]},{nodes:[{...Be,command:"triage",noteKey:"flow.node.feature-chain.triage"},{...Be,command:"toSpec",noteKey:"flow.node.feature-chain.toSpec"},{...Be,command:"grillWithDocs",noteKey:"flow.node.feature-chain.grillWithDocs"},{...Be,command:"wayfinder",noteKey:"flow.node.feature-chain.wayfinder"}]},{nodes:[{...Be,command:"toSpec",noteKey:"flow.node.feature-chain.toSpecAfter"}]},{nodes:[{...Be,command:"toTickets",noteKey:null}]},{nodes:[{...Be,command:"implement",noteKey:null,stops:!1}]}]},{id:"bug-chain",titleKey:"flow.diagram.bug-chain.title",summaryKey:"flow.diagram.bug-chain.summary",rows:[{nodes:[{...Be,command:"intakeBug",noteKey:"flow.node.bug-chain.intakeBug"}]},{nodes:[{command:null,state:{label:Lt.needsTriage},noteKey:null,stops:!1}]},{nodes:[{...Be,command:"triage",noteKey:null}]},{nodes:[{...Be,command:"diagnosingBugs",noteKey:"flow.node.bug-chain.diagnose"},{command:"implement",state:null,noteKey:"flow.node.bug-chain.implement",stops:!1}]},{nodes:[{command:"implement",state:null,noteKey:"flow.node.bug-chain.implementAfter",stops:!1}]}]},{id:"choose-interview",titleKey:"flow.diagram.choose-interview.title",summaryKey:"flow.diagram.choose-interview.summary",rows:[{nodes:[{command:null,state:{key:"flow.node.choose-interview.state"},noteKey:null,stops:!1}]},{nodes:[{...Be,command:"grillWithDocs",noteKey:"flow.node.choose-interview.grill"},{...Be,command:"wayfinder",noteKey:"flow.node.choose-interview.wayfinder"}]},{nodes:[{...Be,command:"toSpec",noteKey:null}]}]},{id:"after-implement",titleKey:"flow.diagram.after-implement.title",summaryKey:"flow.diagram.after-implement.summary",rows:[{nodes:[{command:null,state:{key:"flow.node.after-implement.done"},noteKey:null,stops:!1}]},{nodes:[{...Be,command:"codeReview",noteKey:"flow.node.after-implement.codeReview"}]},{nodes:[{command:null,state:{key:"flow.node.after-implement.reviewed"},noteKey:null,stops:!1}]},{nodes:[{...Be,command:"pr",noteKey:"flow.node.after-implement.pr"}]},{nodes:[{command:null,state:{key:"flow.node.after-implement.merged"},noteKey:null,stops:!1}]}]}],Yp=["research","codebaseDesign","prototype"],Pa={research:{name:de.research},codebaseDesign:{name:de.codebaseDesign},prototype:{name:de.prototype}};var tn=T(P(),1);var dM=T(P(),1),D=T(x(),1);function hc(){return(0,D.jsx)("svg",{width:"13",height:"13",viewBox:"0 0 16 16",fill:"none","aria-hidden":"true",style:{flex:"none"},children:(0,D.jsx)("path",{d:"M1.8 4.2A1.2 1.2 0 0 1 3 3h3.1l1.4 1.5H13a1.2 1.2 0 0 1 1.2 1.2v6.1A1.2 1.2 0 0 1 13 13H3a1.2 1.2 0 0 1-1.2-1.2V4.2Z",stroke:"currentColor",strokeWidth:"1.2",strokeLinejoin:"round"})})}function Jk(){return(0,D.jsxs)("svg",{width:"13",height:"13",viewBox:"0 0 16 16",fill:"none","aria-hidden":"true",style:{flex:"none"},children:[(0,D.jsx)("circle",{cx:"8",cy:"5",r:"2.6",stroke:"currentColor",strokeWidth:"1.3"}),(0,D.jsx)("path",{d:"M3.2 13.2c.5-2.5 2.4-4 4.8-4s4.3 1.5 4.8 4",stroke:"currentColor",strokeWidth:"1.3",strokeLinecap:"round"})]})}function Dl(){return(0,D.jsx)("svg",{width:"12",height:"12",viewBox:"0 0 16 16",fill:"none","aria-hidden":"true",children:(0,D.jsx)("path",{d:"M13.5 8a5.5 5.5 0 1 1-1.6-3.9M13.5 2.5v3.2h-3.2",stroke:"currentColor",strokeWidth:"1.4",strokeLinecap:"round",strokeLinejoin:"round"})})}function Ml(){return(0,D.jsx)("svg",{width:"12",height:"12",viewBox:"0 0 12 12",fill:"none","aria-hidden":"true",children:(0,D.jsx)("path",{d:"M6 2.5v7M2.5 6h7",stroke:"currentColor",strokeWidth:"1.5",strokeLinecap:"round"})})}function Sc(){return(0,D.jsxs)("svg",{width:"12",height:"12",viewBox:"0 0 16 16",fill:"none","aria-hidden":"true",style:{flex:"none"},children:[(0,D.jsx)("rect",{x:"5.4",y:"5.4",width:"8.1",height:"8.1",rx:"1.6",stroke:"currentColor",strokeWidth:"1.3"}),(0,D.jsx)("path",{d:"M10.6 5.4V4a1.4 1.4 0 0 0-1.4-1.4H4A1.4 1.4 0 0 0 2.6 4v5.2A1.4 1.4 0 0 0 4 10.6h1.4",stroke:"currentColor",strokeWidth:"1.3",strokeLinecap:"round"})]})}function On(){return(0,D.jsx)("svg",{width:"12",height:"12",viewBox:"0 0 16 16",fill:"none","aria-hidden":"true",style:{flex:"none"},children:(0,D.jsx)("path",{d:"m3.2 8.4 3.2 3.2 6.4-6.8",stroke:"currentColor",strokeWidth:"1.6",strokeLinecap:"round",strokeLinejoin:"round"})})}function vc(){return(0,D.jsx)("svg",{width:"12",height:"12",viewBox:"0 0 16 16",fill:"none","aria-hidden":"true",children:(0,D.jsx)("path",{d:"M10 3.5 5.5 8l4.5 4.5",stroke:"currentColor",strokeWidth:"1.6",strokeLinecap:"round",strokeLinejoin:"round"})})}function bc(){return(0,D.jsx)("svg",{width:"10",height:"10",viewBox:"0 0 16 16",fill:"none","aria-hidden":"true",children:(0,D.jsx)("path",{d:"M4 4l8 8M12 4l-8 8",stroke:"currentColor",strokeWidth:"1.8",strokeLinecap:"round"})})}function Bp(){return(0,D.jsxs)("svg",{width:"12",height:"12",viewBox:"0 0 16 16",fill:"none","aria-hidden":"true",children:[(0,D.jsx)("circle",{cx:"7",cy:"7",r:"4.2",stroke:"currentColor",strokeWidth:"1.4"}),(0,D.jsx)("path",{d:"m10.3 10.3 2.9 2.9",stroke:"currentColor",strokeWidth:"1.4",strokeLinecap:"round"})]})}function $k(){return(0,D.jsxs)("svg",{width:"13",height:"13",viewBox:"0 0 16 16",fill:"none","aria-hidden":"true",children:[(0,D.jsx)("path",{d:"M2 3.2A1.2 1.2 0 0 1 3.2 2h4.1l6.4 6.4a1.2 1.2 0 0 1 0 1.7l-3.6 3.6a1.2 1.2 0 0 1-1.7 0L2 7.3V3.2Z",stroke:"currentColor",strokeWidth:"1.2",strokeLinejoin:"round"}),(0,D.jsx)("circle",{cx:"5.2",cy:"5.2",r:"1",fill:"currentColor"})]})}function eE(){return(0,D.jsxs)("svg",{width:"13",height:"13",viewBox:"0 0 16 16",fill:"none","aria-hidden":"true",children:[(0,D.jsx)("circle",{cx:"8",cy:"5.5",r:"2.7",stroke:"currentColor",strokeWidth:"1.2"}),(0,D.jsx)("path",{d:"M2.8 13.6c.6-2.5 2.7-4 5.2-4s4.6 1.5 5.2 4",stroke:"currentColor",strokeWidth:"1.2",strokeLinecap:"round"})]})}function tE(){return(0,D.jsx)("svg",{width:"12",height:"12",viewBox:"0 0 16 16",fill:"none","aria-hidden":"true",children:(0,D.jsx)("path",{d:"M6.8 9.2a2.8 2.8 0 0 0 4 0l2.2-2.2a2.8 2.8 0 0 0-4-4l-.8.8M9.2 6.8a2.8 2.8 0 0 0-4 0L3 9a2.8 2.8 0 0 0 4 4l.8-.8",stroke:"currentColor",strokeWidth:"1.4",strokeLinecap:"round"})})}function nE(){return(0,D.jsxs)("svg",{width:"14",height:"14",viewBox:"0 0 16 16",fill:"currentColor","aria-hidden":"true",children:[(0,D.jsx)("circle",{cx:"3.5",cy:"8",r:"1.3"}),(0,D.jsx)("circle",{cx:"8",cy:"8",r:"1.3"}),(0,D.jsx)("circle",{cx:"12.5",cy:"8",r:"1.3"})]})}function aE(){return(0,D.jsx)("svg",{width:"12",height:"12",viewBox:"0 0 16 16",fill:"none","aria-hidden":"true",children:(0,D.jsx)("path",{d:"M2.5 4h11M6.2 4V2.6h3.6V4M4 4l.7 9.2a1 1 0 0 0 1 .8h4.6a1 1 0 0 0 1-.8L12 4",stroke:"currentColor",strokeWidth:"1.3",strokeLinecap:"round",strokeLinejoin:"round"})})}function oE(){return(0,D.jsxs)("svg",{width:"13",height:"13",viewBox:"0 0 16 16",fill:"none","aria-hidden":"true",children:[(0,D.jsx)("path",{d:"M2.5 5h2M7.5 5h6M2.5 11h6M11.5 11h2",stroke:"currentColor",strokeWidth:"1.2",strokeLinecap:"round"}),(0,D.jsx)("circle",{cx:"6",cy:"5",r:"1.6",stroke:"currentColor",strokeWidth:"1.2"}),(0,D.jsx)("circle",{cx:"10",cy:"11",r:"1.6",stroke:"currentColor",strokeWidth:"1.2"})]})}function lE(){return(0,D.jsx)("svg",{width:"13",height:"13",viewBox:"0 0 16 16",fill:"none","aria-hidden":"true",children:(0,D.jsx)("path",{d:"M2.5 4h11M2.5 8h11M2.5 12h11",stroke:"currentColor",strokeWidth:"1.3",strokeLinecap:"round"})})}function iE(){return(0,D.jsx)("svg",{width:"13",height:"13",viewBox:"0 0 16 16",fill:"none","aria-hidden":"true",children:(0,D.jsx)("path",{d:"M2.5 3.5h5M2.5 8h11M5.5 12.5h8",stroke:"currentColor",strokeWidth:"1.3",strokeLinecap:"round"})})}function rE(){return(0,D.jsxs)("svg",{width:"14",height:"14",viewBox:"0 0 16 16",fill:"none","aria-hidden":"true",children:[(0,D.jsx)("circle",{cx:"8",cy:"8",r:"6.2",stroke:"currentColor",strokeWidth:"1.3"}),(0,D.jsx)("path",{d:"M1.9 8h12.2M8 1.8c1.7 1.7 2.6 3.8 2.6 6.2S9.7 12.5 8 14.2C6.3 12.5 5.4 10.4 5.4 8S6.3 3.5 8 1.8Z",stroke:"currentColor",strokeWidth:"1.2",strokeLinecap:"round"})]})}function Hp(){return(0,D.jsxs)("svg",{width:"12",height:"12",viewBox:"0 0 16 16",fill:"none","aria-hidden":"true",style:{flex:"none"},children:[(0,D.jsx)("path",{d:"M6.5 2.1c.5 2.4 1.6 3.5 4 4-2.4.5-3.5 1.6-4 4-.5-2.4-1.6-3.5-4-4 2.4-.5 3.5-1.6 4-4Z",stroke:"currentColor",strokeWidth:"1.2",strokeLinejoin:"round"}),(0,D.jsx)("path",{d:"M12 9.4c.25 1.25.8 1.8 2.05 2.05-1.25.25-1.8.8-2.05 2.05-.25-1.25-.8-1.8-2.05-2.05 1.25-.25 1.8-.8 2.05-2.05Z",fill:"currentColor"})]})}function sE(){return(0,D.jsx)("svg",{width:"10",height:"10",viewBox:"0 0 16 16",fill:"none","aria-hidden":"true",style:{flex:"none"},children:(0,D.jsx)("path",{d:"m4 6 4 4 4-4",stroke:"currentColor",strokeWidth:"1.6",strokeLinecap:"round",strokeLinejoin:"round"})})}var ve=T(x(),1),cE={research:"manualSkill.research",codebaseDesign:"manualSkill.codebaseDesign",prototype:"manualSkill.prototype"},uL={display:"flex",flexDirection:"column",gap:8,padding:"12px 14px",border:`1px solid ${u.border}`,borderRadius:10},dL={display:"flex",alignItems:"center",gap:5,margin:0,fontSize:13,fontWeight:600,color:u.text},fL={margin:0,color:u.secondary,fontSize:12,lineHeight:1.6},pL={display:"flex",flexDirection:"column",gap:8,margin:0,padding:0,listStyle:"none"},mL={display:"flex",flexDirection:"column",gap:2},yL={fontFamily:So,fontSize:12,color:u.text},gL={fontSize:12,color:u.secondary,lineHeight:1.6},hL={position:"relative",display:"inline-flex"},SL={display:"inline-flex",alignItems:"center",gap:4,boxSizing:"border-box",borderWidth:1,borderStyle:"solid",borderRadius:6,height:22,padding:"0 8px 0 5px",color:u.secondary,cursor:"pointer",fontSize:12,fontWeight:500,fontFamily:"inherit",lineHeight:"20px",whiteSpace:"nowrap"},vL={borderColor:"color-mix(in srgb, currentColor 55%, transparent)",background:"color-mix(in srgb, currentColor 20%, transparent)",color:u.text},bL={display:"inline-flex",alignItems:"center",flex:"none",transition:"transform 120ms cubic-bezier(0.2, 0.8, 0.2, 1)"},uE=560,kL={position:"absolute",right:0,zIndex:20,display:"flex",flexDirection:"column",gap:4,width:252,boxSizing:"border-box",maxHeight:`min(80vh, ${String(uE)}px)`,overflowY:"auto",overflowX:"hidden",padding:6,border:`1px solid ${u.border}`,borderRadius:10,background:u.surfaceRaised,boxShadow:"0 12px 28px rgba(0, 0, 0, 0.18), 0 0 0 0.5px rgba(0, 0, 0, 0.06)"},EL={margin:0,padding:"2px 6px 2px",color:u.tertiary,fontSize:11,lineHeight:1.4},TL={display:"flex",alignItems:"center",gap:8,width:"100%",boxSizing:"border-box",padding:"7px 9px",borderWidth:1,borderStyle:"solid",borderRadius:8,color:u.text,cursor:"pointer",font:"inherit",textAlign:"left"},RL={display:"flex",flexDirection:"column",gap:2,flex:1,minWidth:0},CL={fontFamily:So,fontSize:12,fontWeight:500,whiteSpace:"nowrap"},wL={color:u.secondary,fontSize:11,lineHeight:1.45},xL={display:"inline-flex",flex:"none",color:u.tertiary};function dE(){let e=b();return(0,ve.jsxs)("section",{"data-testid":"manual-skills-help",style:uL,children:[(0,ve.jsxs)("h3",{style:dL,children:[(0,ve.jsx)(Hp,{}),e("manualSkill.title")]}),(0,ve.jsx)("p",{style:fL,children:e("manualSkill.help.intro")}),(0,ve.jsx)("ul",{style:pL,children:Yp.map(t=>(0,ve.jsxs)("li",{"data-manual-skill":Pa[t].name,style:mL,children:[(0,ve.jsxs)("code",{style:yL,children:["/",Pa[t].name]}),(0,ve.jsx)("span",{style:gL,children:e(cE[t])})]},t))})]})}function _L(e){let t=Math.min(window.innerHeight*.7,uE)+8,n=window.innerHeight-e.bottom;return n<t&&e.top>n}function kc(e){let t=b(),[n,a]=tn.useState(!1),[o,l]=tn.useState(!1),i=tn.useRef(null),r=tn.useRef(null),s=tn.useId();return LL(n,i,r,a),(0,ve.jsxs)("div",{ref:i,"data-testid":"manual-skills-menu",onClick:c=>{c.stopPropagation()},style:hL,children:[(0,ve.jsxs)("button",{ref:r,type:"button","data-testid":"manual-skills-trigger","data-ref":e.refText,"data-manual-skill-trigger":"","data-hover":"action","aria-label":t("manualSkill.label"),title:t("manualSkill.triggerHint"),"aria-haspopup":"menu","aria-expanded":n,"aria-controls":n?s:void 0,onClick:()=>{if(!n){let c=r.current?.getBoundingClientRect();c!==void 0&&l(_L(c))}a(c=>!c)},style:{...SL,...n?vL:void 0},children:[(0,ve.jsx)(Hp,{}),t("manualSkill.label"),(0,ve.jsx)("span",{"data-manual-skill-chevron":"",style:{...bL,transform:n?"rotate(180deg)":void 0},children:(0,ve.jsx)(sE,{})})]}),n?(0,ve.jsxs)("div",{id:s,role:"menu","aria-label":t("manualSkill.label"),"data-manual-skill-menu":"","data-side":o?"up":"down",style:{...kL,...o?{bottom:"calc(100% + 6px)"}:{top:"calc(100% + 6px)"}},children:[(0,ve.jsx)("p",{style:EL,children:t("manualSkill.menuHint")}),Yp.map(c=>(0,ve.jsx)(AL,{id:c,refText:e.refText,onPick:e.onPick},c))]}):null]})}function AL(e){let t=b(),[n,a]=tn.useState(!1),o=`/${Pa[e.id].name} ${e.refText}`,l=t(cE[e.id]),i=n?t("manualSkill.copiedTitle",{prompt:o}):`${l}${t("common.comma")}${t("manualSkill.copy",{prompt:o})}`;return(0,ve.jsxs)("button",{type:"button",role:"menuitem","data-testid":`row-manual-skill-${Pa[e.id].name}`,"data-ref":e.refText,"data-manual-skill-item":"",...n?{"data-copied":"true"}:{},"data-hover":"action",title:i,"aria-label":i,onClick:()=>{e.onPick(e.id).then(r=>{r.outcome==="copied"&&a(!0)})},style:TL,children:[(0,ve.jsxs)("span",{style:RL,children:[(0,ve.jsxs)("span",{style:CL,children:["/",Pa[e.id].name]}),(0,ve.jsx)("span",{style:wL,children:l})]}),(0,ve.jsx)("span",{style:xL,children:n?(0,ve.jsx)(On,{}):(0,ve.jsx)(Sc,{})})]})}function LL(e,t,n,a){tn.useEffect(()=>{if(!e)return;let o=i=>{t.current?.contains(i.target)!==!0&&a(!1)},l=i=>{i.key==="Escape"&&(a(!1),n.current?.focus())};return document.addEventListener("pointerdown",o),document.addEventListener("keydown",l),()=>{document.removeEventListener("pointerdown",o),document.removeEventListener("keydown",l)}},[e,t,n,a])}var I=T(x(),1),Pp=300,Yl=10,Ip=38,fE=8,pE=8,mE=24,Ec=4,zp={display:"inline-flex",alignItems:"center",gap:5},OL={width:7,height:7,borderRadius:"50%",background:u.warn,display:"inline-block"},NL=360,Up="flow-diagrams";function SE(e){let t=b(),[n,a]=hE.useState(e.initialDiagramId??Xi[0]?.id??""),o=Xi.find(l=>l.id===n)??Xi[0];return(0,I.jsxs)("div",{"data-testid":"help-view",style:{display:"flex",flexDirection:"column",flex:1,minHeight:0},children:[(0,I.jsxs)("header",{style:{display:"flex",alignItems:"center",gap:8,flex:"none",padding:"10px 12px",borderBottom:`1px solid ${u.border}`},children:[(0,I.jsx)("button",{type:"button","data-testid":"help-back",onClick:e.onBack,style:ie,children:t("help.back")}),(0,I.jsx)("span",{style:{fontSize:13,fontWeight:600},children:t("help.title")})]}),(0,I.jsxs)("div",{style:{display:"flex",flexDirection:"column",gap:12,flex:1,minHeight:0,overflow:"auto",padding:"12px 12px 16px"},children:[(0,I.jsx)("p",{style:{margin:0,color:u.secondary,fontSize:12,lineHeight:1.6},children:t("help.intro")}),(0,I.jsx)(DL,{activeId:o?.id,onSelect:l=>{a(l)}}),o===void 0?null:(0,I.jsxs)("div",{id:Up,"data-testid":Up,role:"tabpanel","aria-labelledby":`flow-tab-${o.id}`,style:{display:"flex",flexDirection:"column",gap:12,padding:"12px 14px 14px",border:`1px solid ${u.border}`,borderRadius:10},children:[(0,I.jsx)(YL,{diagram:o},o.id),(0,I.jsx)(ML,{})]}),(0,I.jsx)(dE,{})]})]})}function DL(e){let t=b();return(0,I.jsx)("div",{role:"tablist","aria-label":t("help.tabsAria"),style:{...zb,alignSelf:"flex-start"},children:Xi.map(n=>{let a=n.id===e.activeId;return(0,I.jsx)("button",{type:"button",role:"tab",id:`flow-tab-${n.id}`,"data-testid":`flow-tab-${n.id}`,"aria-selected":a,"aria-controls":Up,"data-hover":"soft",onClick:()=>{e.onSelect(n.id)},style:{...wp,...a?rc:void 0},children:t(n.titleKey)},n.id)})})}function ML(){let e=b();return(0,I.jsxs)("div",{"data-testid":"flow-legend",style:{display:"flex",flexWrap:"wrap",justifyContent:"center",gap:"4px 14px",paddingTop:10,borderTop:`1px solid ${u.border}`,color:u.tertiary,fontSize:11},children:[(0,I.jsxs)("span",{"data-testid":"legend-plugin",style:zp,children:[(0,I.jsx)(yE,{color:u.accent,filled:!0}),e("help.legend.plugin")]}),(0,I.jsxs)("span",{"data-testid":"legend-matt",style:zp,children:[(0,I.jsx)(yE,{color:u.borderStrong}),e("help.legend.matt")]}),(0,I.jsxs)("span",{"data-testid":"legend-stop",style:zp,children:[(0,I.jsx)("span",{style:OL}),e("help.legend.stop")]})]})}function yE(e){return(0,I.jsx)("span",{style:{width:12,height:8,borderRadius:3,border:`1.5px solid ${e.color}`,background:e.filled===!0?u.surfaceActive:"transparent",display:"inline-block"}})}function YL(e){let t=b(),n=zL(e.diagram),a=`flow-arrow-${e.diagram.id}`,o=t(e.diagram.titleKey);return(0,I.jsxs)("section",{style:{display:"flex",flexDirection:"column",gap:10},children:[(0,I.jsxs)("div",{style:{display:"flex",flexDirection:"column",gap:3},children:[(0,I.jsx)("h3",{style:{margin:0,fontSize:13,fontWeight:600,color:u.text},children:o}),(0,I.jsx)("p",{style:{margin:0,color:u.secondary,fontSize:12,lineHeight:1.6},children:t(e.diagram.summaryKey)})]}),(0,I.jsxs)("svg",{role:"img","aria-label":o,viewBox:`0 0 ${String(Pp)} ${String(n.height)}`,width:"100%",style:{display:"block",overflow:"visible",maxWidth:NL,margin:"0 auto"},children:[(0,I.jsx)("defs",{children:(0,I.jsx)("marker",{id:a,viewBox:"0 0 8 8",refX:"7",refY:"4",markerWidth:"6",markerHeight:"6",orient:"auto-start-reverse",children:(0,I.jsx)("path",{d:"M0,0 L8,4 L0,8 z",fill:u.borderStrong})})}),n.rows.map((l,i)=>l.frame===null?null:(0,I.jsx)("rect",{x:l.frame.x,y:l.frame.y,width:l.frame.width,height:l.frame.height,rx:10,fill:"none",stroke:u.border,strokeDasharray:"4 3"},`frame-${String(i)}`)),(0,I.jsx)(BL,{rows:n.rows,markerId:a}),n.rows.flatMap(l=>l.lines.flat()).map((l,i)=>(0,I.jsx)(HL,{placed:l},`${String(i)}-${l.node.command??l.node.noteKey??"state"}`))]})]})}function BL(e){let t=[];for(let n=1;n<e.rows.length;n+=1){let a=e.rows[n-1],o=e.rows[n];if(a===void 0||o===void 0)continue;let l=gE(a,"bottom"),i=gE(o,"top");if(l.length===0||i.length===0)continue;let r=Math.min(...l.map(S=>S.y)),s=Math.max(...i.map(S=>S.y)),c=r+(s-r)/2,d=[...l.map(S=>S.x),...i.map(S=>S.x)],m=Math.min(...d),f=Math.max(...d);if(l.length===1&&i.length===1){let S=l[0],E=i[0];if(S===void 0||E===void 0)continue;t.push((0,I.jsx)("line",{x1:S.x,y1:S.y,x2:E.x,y2:E.y,stroke:u.borderStrong,strokeWidth:1.2,markerEnd:`url(#${e.markerId})`},`line-${String(n)}`));continue}let p=[...l.map(S=>(0,I.jsx)("line",{x1:S.x,y1:S.y,x2:S.x,y2:c,stroke:u.borderStrong,strokeWidth:1.2},`from-${String(n)}-${String(S.x)}`)),(0,I.jsx)("line",{x1:m,y1:c,x2:f,y2:c,stroke:u.borderStrong,strokeWidth:1.2,strokeLinecap:"round"},`bar-${String(n)}`),...i.map(S=>(0,I.jsx)("line",{x1:S.x,y1:c,x2:S.x,y2:S.y,stroke:u.borderStrong,strokeWidth:1.2,markerEnd:`url(#${e.markerId})`},`to-${String(n)}-${String(S.x)}`))];t.push((0,I.jsx)("g",{children:p},`connector-${String(n)}`))}return(0,I.jsx)("g",{children:t})}function gE(e,t){let n=t==="top"?e.edgeTop:e.edgeBottom;return e.frame!==null?[{x:e.frame.x+e.frame.width/2,y:n}]:((t==="top"?e.lines[0]:e.lines.at(-1))??[]).map(o=>({x:o.x+o.width/2,y:n}))}function HL(e){let t=b(),{placed:n}=e,{node:a}=n,o=a.command===null?null:Fi[a.command],l=n.x+n.width/2,i=IL(a,t),r=a.noteKey===null?null:t(a.noteKey),s=o===null?null:t(o.summaryKey),c=o?.owner==="plugin";return(0,I.jsxs)("g",{"data-command":o?.name,"data-owner":o?.owner,"data-stops":a.stops?"true":"false",children:[s===null?null:(0,I.jsx)("title",{children:s}),(0,I.jsx)("rect",{x:n.x,y:n.y,width:n.width,height:n.height,rx:7,fill:c?u.surfaceActive:u.surface,stroke:c?u.accent:u.borderStrong,strokeWidth:1.2,strokeDasharray:o===null?"3 3":void 0}),(0,I.jsx)("text",{x:l,y:n.y+(r===null?23:17),textAnchor:"middle",fontFamily:So,fontSize:o===null?9.5:n.width<100?8.5:10,fill:u.text,children:i}),r===null?null:(0,I.jsx)("text",{x:l,y:n.y+31,textAnchor:"middle",fontSize:8.5,fill:u.secondary,children:r}),a.stops?(0,I.jsx)("circle",{"data-testid":"flow-stop",cx:n.x+n.width,cy:n.y,r:3.5,fill:u.warn}):null]})}function IL(e,t){return e.command!==null?Fi[e.command].name:e.state===null?"":"label"in e.state?e.state.label:t(e.state.key)}function zL(e){let t=Yl,n=[];for(let l of e.rows){let i=PL(l.nodes),r=i.length*Ip+(i.length-1)*pE,s=i.map((m,f)=>{let p=(Pp-Yl*2-fE*(m.length-1))/m.length;return m.map((S,E)=>({node:S,x:Yl+E*(p+fE),y:t+f*(Ip+pE),width:p,height:Ip}))}),d=l.nodes.length>3?{x:Yl-Ec,y:t-Ec,width:Pp-Yl*2+Ec*2,height:r+Ec*2}:null;n.push({top:t,bottom:t+r,lines:s,edgeTop:d?.y??t,edgeBottom:d===null?t+r:d.y+d.height,frame:d}),t+=r+mE}let a=n.at(-1)?.frame,o=(a==null?t-mE:a.y+a.height)+Yl;return{rows:n,height:o}}function PL(e){if(e.length<=3)return[e];let t=[];for(let n=0;n<e.length;n+=2)t.push(e.slice(n,n+2));return t}var Jn=T(P(),1);var Zn=T(x(),1);function vE(){let e=b(),{setting:t,setSetting:n,locale:a}=ub(),[o,l]=Jn.useState(!1),i=Jn.useRef(null),r=Jn.useRef(null),s=Jn.useId(),c=e(a==="zh-CN"?"language.zhCN":"language.en"),d=[{value:"auto",label:e("language.autoEffective",{language:c})},{value:"zh-CN",label:e("language.zhCN")},{value:"en",label:e("language.en")}];Jn.useEffect(()=>{if(!o)return;let p=S=>{i.current?.contains(S.target)!==!0&&l(!1)};return document.addEventListener("mousedown",p),()=>{document.removeEventListener("mousedown",p)}},[o]);let m=()=>{l(!1),r.current?.focus()},f=e("language.effective",{language:c});return(0,Zn.jsxs)("div",{ref:i,style:UL,onKeyDown:p=>{p.key==="Escape"&&o&&(p.stopPropagation(),m())},children:[(0,Zn.jsx)("button",{ref:r,type:"button","data-testid":"language-menu","data-hover":"soft","aria-label":e("language.label"),"aria-haspopup":"menu","aria-expanded":o,"aria-controls":o?s:void 0,title:f,onClick:()=>{l(p=>!p)},style:KL,children:(0,Zn.jsx)(rE,{})}),o?(0,Zn.jsx)("div",{id:s,role:"menu","aria-label":e("language.label"),style:GL,children:d.map(p=>{let S=p.value===t;return(0,Zn.jsxs)("button",{type:"button",role:"menuitemradio","data-testid":`language-option-${p.value}`,"data-hover":"soft","aria-checked":S,autoFocus:S,onClick:()=>{n(p.value),m()},style:VL,children:[(0,Zn.jsx)("span",{"aria-hidden":"true",style:WL,children:S?(0,Zn.jsx)(On,{}):null}),p.label]},p.value)})}):null]})}var UL={position:"relative",flex:"none"},KL=ic,GL={position:"absolute",top:"calc(100% + 4px)",right:0,zIndex:10,minWidth:150,padding:4,border:`1px solid ${u.border}`,borderRadius:8,background:u.surfaceRaised,boxShadow:"0 6px 16px rgba(0, 0, 0, 0.12)"},VL={display:"flex",alignItems:"center",gap:6,width:"100%",border:"none",borderRadius:4,padding:"5px 8px",color:u.text,cursor:"pointer",fontFamily:"inherit",fontSize:12,textAlign:"left",whiteSpace:"nowrap"},WL={display:"inline-flex",alignItems:"center",justifyContent:"center",flex:"none",width:12,height:12,color:u.accent};var iY=T(P(),1);var AM=T(P(),1);var qL={"gh-missing":"error.gh-missing","gh-unauthenticated":"error.gh-unauthenticated","glab-missing":"error.glab-missing","glab-unauthenticated":"error.glab-unauthenticated","tea-missing":"error.tea-missing","tea-unauthenticated":"error.tea-unauthenticated","markdown-read-failed":"error.markdown-read-failed","ticket-not-found":"error.ticket-not-found","alma-missing":"error.alma-missing"};function Wt(e,t){let n=qL[e.code];return n===void 0?e.message:t(n)}function Tc(e){return Tb.includes(e)}var Qi=T(x(),1);function Rc(e){let t=b();return(0,Qi.jsxs)("div",{role:"alert","data-testid":"error",style:vo,children:[(0,Qi.jsx)("div",{children:Wt(e.error,t)}),Tc(e.error.code)?(0,Qi.jsx)("button",{type:"button","data-testid":"open-env-check","data-hover":"soft",onClick:()=>{e.onOpenEnvCheck(e.error.code)},style:{...ie,marginTop:6},children:t("error.viewEnvCheck")}):null]})}function bE(e,t,n){let a=t-n.weeks*6048e5,o=new Array(n.weeks).fill(0),l=new Array(n.weeks).fill(0),i=r=>{if(r===void 0)return null;let s=Date.parse(r);return Number.isNaN(s)||s<a||s>t?null:Math.min(n.weeks-1,Math.floor((s-a)/6048e5))};for(let r of e){let s=i(r.createdAt);if(s!==null&&(o[s]=(o[s]??0)+1),r.state!=="closed")continue;let c=i(r.closedAt);c!==null&&(l[c]=(l[c]??0)+1)}return o.map((r,s)=>({start:a+s*6048e5,end:a+(s+1)*6048e5,opened:r,closed:n.closedAvailable?l[s]??0:null}))}function kE(e,t,n){let a={week:0,fortnight:0,month:0,older:0};for(let o of e){if(o.state!=="open")continue;let l=Date.parse(o.updatedAt);if(Number.isNaN(l))continue;let i=Math.max(0,Math.floor((t-l)/864e5));i<=7?a.week+=1:i<=14?a.fortnight+=1:i<=30?a.month+=1:a.older+=1}return[{key:"week",label:n("age.week"),count:a.week},{key:"fortnight",label:n("age.fortnight"),count:a.fortnight},{key:"month",label:n("age.month"),count:a.month},{key:"older",label:n("age.older"),count:a.older}]}var jL={light:1,normal:2,tight:3};function EE(e){return e===null?0:jL[e]}function Cc(e){let t=new Date(e);return`${String(t.getMonth()+1)}/${String(t.getDate())}`}var Zi="rgba(128, 128, 128, 0.45)",wc={display:"flex",flexDirection:"column",gap:10,padding:"10px 12px",border:`1px solid ${u.border}`,borderRadius:10,minWidth:0},TE={color:u.tertiary,fontSize:11},RE={display:"flex",gap:2,width:"100%"},CE={flex:1,height:6,borderRadius:3},wE={position:"relative",display:"flex",alignItems:"flex-end",height:96,borderBottom:`1px solid ${u.borderStrong}`},xE={position:"absolute",left:0,right:0,top:0,borderTop:`1px solid ${u.border}`,pointerEvents:"none"},_E={position:"absolute",left:0,top:-14,color:u.tertiary,fontSize:10,fontVariantNumeric:"tabular-nums"},AE={flex:1,minWidth:0,height:"100%",display:"flex",alignItems:"flex-end",justifyContent:"center",gap:2,borderRadius:4,outline:"none",cursor:"default"},LE={width:"32%",maxWidth:12,minHeight:0,borderRadius:"4px 4px 0 0",transition:"opacity 120ms ease"},OE={display:"flex",color:u.tertiary,fontSize:10,fontVariantNumeric:"tabular-nums"},NE={flex:1,minWidth:0,textAlign:"center",whiteSpace:"nowrap",overflow:"hidden"},DE={display:"flex",flexWrap:"wrap",alignItems:"baseline",gap:"2px 12px",minHeight:18,color:u.secondary,fontSize:11},Kp={color:u.text,fontWeight:600,fontVariantNumeric:"tabular-nums"},Gp={display:"inline-block",width:8,height:8,borderRadius:2,marginRight:4,verticalAlign:"middle"},ME={display:"grid",gridTemplateColumns:"auto minmax(0, 1fr) auto",alignItems:"center",columnGap:8,rowGap:6,fontSize:11},YE={color:u.secondary,whiteSpace:"nowrap"},BE={height:10,borderRadius:4,background:u.track,overflow:"hidden"},HE={height:"100%",borderRadius:4},IE={color:u.text,fontWeight:600,fontVariantNumeric:"tabular-nums",textAlign:"right",minWidth:28},zE={week:u.accent,fortnight:u.accent,month:u.accent,older:u.warn},PE={display:"flex",gap:2,height:24,width:"100%"},UE={display:"flex",alignItems:"center",minWidth:0,paddingLeft:6,borderRadius:4,fontSize:11,fontWeight:600,fontVariantNumeric:"tabular-nums",whiteSpace:"nowrap",transition:"opacity 120ms ease"},KE={height:24,borderRadius:4,background:u.track};var Nc=T(P(),1);var _c={light:u.success,normal:u.secondary,tight:u.error},GE={display:"flex",flexDirection:"column",gap:12,flex:1,minHeight:0,overflow:"auto",padding:"12px 12px 16px"},VE={display:"flex",flexDirection:"column",gap:4,flex:"none",padding:"10px 12px 8px",borderBottom:`1px solid ${u.border}`},WE={display:"flex",alignItems:"center",gap:8,minWidth:0},qE={display:"flex",alignItems:"center",gap:6,flexWrap:"wrap",paddingLeft:19,color:u.tertiary,fontSize:11},jE={color:u.tertiary,opacity:.6},Eo={display:"flex",flexDirection:"column",gap:8},To={display:"flex",alignItems:"baseline",justifyContent:"space-between",gap:8,color:u.text,fontSize:12,fontWeight:600},xc={display:"inline-flex",alignItems:"center",border:"1px solid currentColor",borderRadius:999,padding:"0 7px",fontSize:11,lineHeight:"17px",whiteSpace:"nowrap",flex:"none"},FE={light:{...xc,color:u.success},normal:{...xc,color:u.secondary},tight:{...xc,color:u.error}},XE={display:"grid",gridTemplateColumns:"repeat(auto-fit, minmax(176px, 1fr))",gap:8},QE={display:"flex",flexDirection:"column",gap:8,padding:"10px 12px 12px",border:`1px solid ${u.border}`,borderRadius:10,minWidth:0},ZE={display:"flex",alignItems:"center",gap:6,minWidth:0},JE={color:u.text,fontSize:13,fontWeight:600},$E={display:"inline-flex",alignItems:"center",gap:5,color:u.text,fontSize:12,fontWeight:600,whiteSpace:"nowrap"},eT={width:8,height:8,borderRadius:"50%",flex:"none"},tT={color:u.text,fontSize:13,fontWeight:500,overflowWrap:"anywhere"},nT={color:u.tertiary,fontSize:11},aT={display:"grid",gridTemplateColumns:"minmax(0, 1fr) auto",alignItems:"baseline",columnGap:8,rowGap:4,margin:0,paddingTop:8,borderTop:`1px solid ${u.border}`},oT={margin:0,color:u.secondary,fontSize:12,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"},lT={margin:0,color:u.text,fontSize:13,fontWeight:600,fontVariantNumeric:"tabular-nums",textAlign:"right",whiteSpace:"nowrap"},iT={gridColumn:"1 / -1",margin:"-2px 0 0",color:u.tertiary,fontSize:10,textAlign:"right"},zM={...xc,color:u.tertiary},rT={color:u.warn,fontSize:11,whiteSpace:"nowrap"};var sT={color:u.tertiary,fontSize:11},PM={color:u.text,fontSize:12,overflowWrap:"anywhere"},cT={display:"grid",gridTemplateColumns:"repeat(3, minmax(0, 1fr))",gap:8},uT={display:"flex",flexDirection:"column",gap:1,minWidth:0},dT={color:u.secondary,fontSize:11,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"},fT={color:u.text,fontSize:18,fontWeight:600,lineHeight:1.3,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"},pT={color:u.tertiary,fontSize:10,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"},Ji={color:u.tertiary,fontSize:11,overflowWrap:"anywhere"},Vp={display:"flex",flexWrap:"wrap",gap:"2px 10px",color:u.secondary,fontSize:11},Ac={display:"inline-flex",alignItems:"center",gap:4,whiteSpace:"nowrap"},mT={width:7,height:7,borderRadius:"50%",flex:"none"},Wp={ready:u.success,blocked:u.warn,open:u.accent,closed:Zi,bug:u.error,enhancement:u.accent,untriaged:Zi},yT={ready:"#ffffff",blocked:"#ffffff",open:"#ffffff",closed:u.text,bug:"#ffffff",enhancement:"#ffffff",untriaged:u.text},gT={display:"flex",flexDirection:"column",gap:6},hT={display:"grid",gridTemplateColumns:"auto minmax(0, 1fr)",gridTemplateRows:"auto auto",columnGap:8,alignItems:"center",width:"100%",padding:"7px 9px",borderWidth:1,borderStyle:"solid",borderColor:u.border,borderRadius:8,color:u.text,cursor:"pointer",font:"inherit",textAlign:"left"},ST={gridColumn:"1",gridRow:"1 / span 2",alignSelf:"start",color:u.tertiary,fontSize:11,fontVariantNumeric:"tabular-nums",whiteSpace:"nowrap"},vT={gridColumn:"2",gridRow:"1",minWidth:0,fontWeight:500,fontSize:12,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"},bT={gridColumn:"2",gridRow:"2",color:u.warn,fontSize:11,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"};function qp(e,t){return t(FL[e])}var FL={light:"pressure.tier.light",normal:"pressure.tier.normal",tight:"pressure.tier.tight"};function kT(e,t){return t(XL[e])}var XL={scale:"pressure.dimension.scale",blocking:"pressure.dimension.blocking",freshness:"pressure.dimension.freshness"};function ET(e,t){return t(QL[e])}var QL={scale:"pressure.basis.scale",blocking:"pressure.basis.blocking",freshness:"pressure.basis.freshness"};function ZL(e,t){return t(JL[e])}var JL={"no-timestamps":"pressure.gap.no-timestamps","no-closed-time":"pressure.gap.no-closed-time","no-dependency-edges":"pressure.gap.no-dependency-edges"};function TT(e,t){let n=0,a=0,o=0,l=0;for(let i of e)i.status==="ready"?n+=1:i.status==="blocked"?a+=1:i.status==="closed"?l+=1:o+=1;return[{key:"ready",label:t("distribution.ready"),count:n},{key:"blocked",label:t("distribution.blocked"),count:a},{key:"open",label:t("distribution.open"),count:o},{key:"closed",label:t("distribution.closed"),count:l}]}function RT(e,t){let n=0,a=0,o=0;for(let l of e)l.category==="bug"?n+=1:l.category==="enhancement"?a+=1:o+=1;return[{key:"bug",label:t("distribution.bug"),count:n},{key:"enhancement",label:t("distribution.enhancement"),count:a},{key:"untriaged",label:t("distribution.untriaged"),count:o}]}function Lc(e,t){return t===0?0:e.count/t}function Ua(e,t,n){return e.value===null?n("overview.metricUnavailable"):t(e.value)}function $n(e){return`${String(Math.round(e*100))}%`}function CT(e,t){let n=jp(e);return n.length===0?t("pressure.facts.none"):n.map(a=>$L(a.metric,a.value,t)).join(t("common.comma"))}function jp(e){return e.triggers.length===0?e.signals:e.signals.filter(t=>e.triggers.includes(t.metric))}function wT(e,t){return e.gaps.map(n=>ZL(n,t))}function xT(e,t){switch(e.reason){case"untriaged-bug":return t("attention.untriagedBug");case"stale":return t("attention.stale",{n:e.evidence??0});case"most-blocking":return t("attention.mostBlocking",{n:e.evidence??0});case"oldest-stalled":return t("attention.oldestStalled",{n:e.evidence??0})}}function $L(e,t,n){switch(e){case"backlog":return n("pressure.signal.backlog",{n:t});case"netFlow":return n("pressure.signal.netFlow",{sign:t>0?"+":"",n:t});case"blockedRatio":return n("pressure.signal.blockedRatio",{percent:$n(t)});case"staleRatio":return n("pressure.signal.staleRatio",{percent:$n(t)});case"stalled":return n("pressure.signal.stalled",{n:t})}}var eO={"no-timestamps":"pressure.gapNote.no-timestamps","no-closed-time":"pressure.gapNote.no-closed-time","no-dependency-edges":"pressure.gapNote.no-dependency-edges"};function Ka(e,t){return e.gap===null?void 0:t(eO[e.gap])}function Oc(...e){let t=e.filter(n=>n!==void 0);return t.length===0?void 0:t.join(" \\xB7 ")}function _T(e,t){return e.metrics.coverage.truncated?t("overview.sampleNote",{loaded:e.loaded,total:e.total}):void 0}var K=T(x(),1);function LT(e){let t=EE(e.tier),n=e.tier===null?u.track:_c[e.tier];return(0,K.jsx)("span",{role:"img","aria-label":e.label,title:e.label,style:RE,children:[1,2,3].map(a=>(0,K.jsx)("span",{style:{...CE,background:a<=t?n:u.track}},a))})}var OT=u.accent,NT=Zi;function DT(e){let t=b(),{buckets:n}=e,[a,o]=Nc.useState(null),l=n.some(s=>s.closed!==null),i=Math.max(1,...n.map(s=>Math.max(s.opened,s.closed??0))),r=n[a??n.length-1];return(0,K.jsxs)("div",{"data-testid":"flow-chart",style:{display:"flex",flexDirection:"column",gap:6},children:[(0,K.jsx)(tO,{hasClosed:l}),(0,K.jsxs)("div",{style:{...wE,marginTop:14},onPointerLeave:()=>{o(null)},children:[(0,K.jsx)("div",{"aria-hidden":"true",style:xE,children:(0,K.jsx)("span",{style:_E,children:String(i)})}),n.map((s,c)=>(0,K.jsxs)("div",{"data-testid":"flow-week",tabIndex:0,"aria-label":oO(s,t),onPointerEnter:()=>{o(c)},onFocus:()=>{o(c)},onBlur:()=>{o(null)},style:{...AE,background:a===c?u.track:"transparent"},children:[(0,K.jsx)(AT,{value:s.opened,peak:i,color:OT,dim:a,index:c}),s.closed===null?null:(0,K.jsx)(AT,{value:s.closed,peak:i,color:NT,dim:a,index:c})]},s.start))]}),(0,K.jsx)("div",{"aria-hidden":"true",style:OE,children:n.map((s,c)=>(0,K.jsx)("span",{style:NE,children:aO(s,n.length-1-c,t)},s.start))}),r===void 0?null:(0,K.jsx)(nO,{bucket:r})]})}function AT(e){return(0,K.jsx)("span",{style:{...LE,height:e.value===0?1:`${String(e.value/e.peak*100)}%`,background:e.value===0?u.borderStrong:e.color,opacity:e.dim===null||e.dim===e.index?1:.45}})}function tO(e){let t=b();return(0,K.jsxs)("div",{style:Vp,children:[(0,K.jsxs)("span",{style:Ac,children:[(0,K.jsx)("span",{"aria-hidden":"true",style:{...Gp,background:OT}}),t("chart.opened")]}),e.hasClosed?(0,K.jsxs)("span",{style:Ac,children:[(0,K.jsx)("span",{"aria-hidden":"true",style:{...Gp,background:NT}}),t("chart.closed")]}):null]})}function nO(e){let t=b(),{bucket:n}=e;return(0,K.jsxs)("div",{"data-testid":"flow-readout","aria-live":"polite",style:DE,children:[(0,K.jsx)("span",{children:MT(n)}),(0,K.jsxs)("span",{children:[(0,K.jsx)("span",{style:Kp,children:String(n.opened)})," ",t("chart.readoutOpened")]}),n.closed===null?null:(0,K.jsxs)("span",{children:[(0,K.jsx)("span",{style:Kp,children:String(n.closed)})," ",t("chart.readoutClosed")]})]})}function aO(e,t,n){return t===0?n("chart.thisWeek"):t%2===0?Cc(e.start):""}function MT(e){return`${Cc(e.start)}\\u2013${Cc(e.end-1)}`}function oO(e,t){let n=e.closed===null?"":t("chart.flowSummaryClosed",{n:e.closed});return t("chart.flowSummary",{range:MT(e),opened:e.opened,closed:n})}function YT(e){let t=b(),n=Math.max(1,...e.buckets.map(a=>a.count));return(0,K.jsx)("div",{"data-testid":"age-histogram",style:ME,children:e.buckets.map(a=>(0,K.jsxs)(Nc.Fragment,{children:[(0,K.jsx)("span",{style:YE,children:a.label}),(0,K.jsx)("span",{style:BE,title:t("chart.ageTooltip",{label:a.label,count:a.count}),children:(0,K.jsx)("span",{style:{...HE,display:"block",width:`${String(a.count/n*100)}%`,background:zE[a.key]}})}),(0,K.jsx)("span",{"data-testid":`age-${a.key}`,style:IE,children:String(a.count)})]},a.key))})}var lO=.12;function Fp(e){let t=b(),n=e.segments.reduce((l,i)=>l+i.count,0),a=e.segments.filter(l=>l.count>0),o=e.segments.map(l=>t("chart.segmentSummaryItem",{label:l.label,count:l.count,percent:$n(Lc(l,n))})).join(t("common.comma"));return(0,K.jsxs)("div",{"data-testid":e.testId,style:{display:"flex",flexDirection:"column",gap:6},children:[(0,K.jsx)("span",{style:{color:u.secondary,fontSize:11},children:e.title}),a.length===0?(0,K.jsx)("div",{style:KE}):(0,K.jsx)("div",{role:"img","aria-label":t("chart.segmentTitle",{title:e.title,summary:o}),style:PE,children:a.map(l=>{let i=Lc(l,n);return(0,K.jsx)("span",{title:t("chart.segmentTooltip",{label:l.label,count:l.count,percent:$n(i)}),style:{...UE,flex:`${String(l.count)} 1 0`,background:Wp[l.key],color:yT[l.key]},children:i>=lO?$n(i):null},l.key)})}),(0,K.jsx)("div",{style:Vp,children:e.segments.map(l=>(0,K.jsxs)("span",{"data-testid":`${e.testId}-${l.key}`,style:Ac,children:[(0,K.jsx)("span",{"aria-hidden":"true",style:{...mT,background:Wp[l.key]}}),t("chart.segmentSummaryItem",{label:l.label,count:l.count,percent:$n(Lc(l,n))})]},l.key))})]})}var QM=T(P(),1);var fe=T(x(),1);function BT(e){let t=b(),{snapshot:n}=e,{pressure:a,coverage:o}=n.metrics;return(0,fe.jsxs)("section",{"data-testid":"pressure-overview",style:Eo,children:[(0,fe.jsxs)("div",{style:To,children:[(0,fe.jsx)("span",{children:t("overview.pressure")}),(0,fe.jsx)("span",{"data-testid":"pressure-tier",title:t("overview.pressureTierHint"),style:FE[a.tier],children:qp(a.tier,t)})]}),(0,fe.jsx)("div",{"data-testid":"metric-grid",style:XE,children:a.dimensions.map(l=>(0,fe.jsx)(iO,{report:l,rows:rO(l,n,t)},l.dimension))}),(0,fe.jsxs)("div",{style:Ji,children:[t("overview.pressureNote"),o.truncated?(0,fe.jsx)("span",{"data-testid":"pressure-coverage",children:t("overview.pressureCoverage",{loaded:n.loaded,total:n.total})}):t("common.period")]})]})}function iO(e){let t=b(),{report:n}=e,a=kT(n.dimension,t),o=ET(n.dimension,t),l=n.tier===null?t("overview.metricUnavailable"):qp(n.tier,t);return(0,fe.jsxs)("div",{"data-testid":`pressure-${n.dimension}`,"data-tier":n.tier,style:QE,children:[(0,fe.jsxs)("div",{style:ZE,children:[(0,fe.jsx)("span",{style:JE,title:t("overview.dimensionHint",{basis:o}),children:a}),n.provisional?(0,fe.jsx)("span",{"data-testid":`pressure-provisional-${n.dimension}`,style:rT,children:t("overview.provisional")}):null,(0,fe.jsxs)("span",{style:{...$E,marginLeft:"auto"},children:[(0,fe.jsx)("span",{"aria-hidden":"true",style:{...eT,background:n.tier===null?u.tertiary:_c[n.tier]}}),(0,fe.jsx)("span",{"data-testid":`pressure-tier-${n.dimension}`,children:l})]})]}),(0,fe.jsx)(LT,{tier:n.tier,label:t("overview.tierMeterLabel",{name:a,tier:l})}),(0,fe.jsxs)("div",{children:[(0,fe.jsx)("div",{"data-testid":`pressure-facts-${n.dimension}`,style:tT,children:CT(n,t)}),(0,fe.jsx)("div",{style:nT,children:t("overview.dimensionHint",{basis:o})}),wT(n,t).map(i=>(0,fe.jsx)("div",{"data-testid":`pressure-gap-${n.dimension}`,style:Ji,children:i},i))]}),(0,fe.jsx)("dl",{style:aT,children:e.rows.map(i=>(0,fe.jsxs)("div",{"data-testid":i.testId,style:{display:"contents"},children:[(0,fe.jsx)("dt",{style:oT,children:i.label}),(0,fe.jsx)("dd",{style:lT,children:i.value}),i.note===void 0?null:(0,fe.jsx)("dd",{style:iT,children:i.note})]},i.testId))})]})}function rO(e,t,n){let a=new Set(jp(e).map(o=>o.metric));return sO(e.dimension,t,n).filter(o=>o.signal===void 0||!a.has(o.signal))}function sO(e,t,n){let{metrics:a}=t,o=l=>n("overview.count",{n:l});switch(e){case"scale":return[{testId:"metric-backlog",label:n("overview.metric.backlog"),value:o(a.openBacklog),signal:"backlog"},{testId:"metric-ready",label:n("overview.metric.ready"),value:o(a.readyCapacity)},{testId:"metric-triage",label:n("overview.metric.triage"),value:o(a.needsTriage)}];case"blocking":return[{testId:"metric-blocked-ratio",label:n("overview.metric.blockedRatio"),value:$n(a.blockedRatio),signal:"blockedRatio"},{testId:"metric-chain",label:n("overview.metric.chain"),value:Ua(a.longestBlockerChain,l=>n("overview.unit.layers",{n:l}),n),note:Ka(a.longestBlockerChain,n)}];case"freshness":return[{testId:"metric-stalled",label:n("overview.metric.stalled"),value:o(a.stalled),signal:"stalled"},{testId:"metric-stale",label:n("overview.metric.stale"),value:Ua(a.staleCount,o,n),note:Ka(a.staleCount,n)},{testId:"metric-oldest-update",label:n("overview.metric.oldest"),value:Ua(a.oldestUpdateDays,l=>n("overview.unit.days",{n:l}),n),note:Ka(a.oldestUpdateDays,n)}]}}var Dc=T(P(),1),cO=3e4;function Mc(e){let[t,n]=Dc.useState(()=>e());return Dc.useEffect(()=>{let a=setInterval(()=>{n(e())},cO);return()=>{clearInterval(a)}},[e]),t}function HT(e,t,n){let a=Math.max(0,Math.floor((t-e)/1e3));if(a<60)return n("time.justNow");let o=Math.floor(a/60);if(o<60)return n("time.minutesAgo",{n:o});let l=Math.floor(o/60);return l<24?n("time.hoursAgo",{n:l}):n("time.daysAgo",{n:Math.floor(l/24)})}var $=T(P(),1);var uO=6e4,dO=6e4;function Yc(e,t,n){if(t!==null)return t.message;let a=e?.refreshError?.message;return a!==void 0?a:e?.stale===!0?n("error.staleData"):null}function fO(e,t){let n=new Set(t.removed),a=new Map(t.changed.map(i=>[i.ref,i])),o=e.tickets.flatMap(i=>n.has(i.ref)?[]:[a.get(i.ref)??i]),l=new Set(o.map(i=>i.ref));for(let i of t.changed)l.has(i.ref)||(o.push(i),l.add(i.ref));return{backend:t.backend,repository:t.repository,repositoryHost:t.repositoryHost,fetchedAt:t.fetchedAt,viewer:t.viewer,loaded:t.loaded,total:t.total,hasMore:t.hasMore,hierarchy:t.hierarchy,metrics:t.metrics,blockersFinalized:t.blockersFinalized,source:t.source,stale:t.stale,refreshError:t.refreshError,revision:t.revision,storeRevision:t.storeRevision,tickets:o}}function IT(e,t){return t.kind==="snapshot"?t.snapshot:t.kind==="not-modified"?e===null?null:{...e,source:"live",stale:!1,refreshError:null,fetchedAt:t.fetchedAt,revision:t.revision??e.revision,storeRevision:t.storeRevision}:e===null?null:fO(e,t)}function Xp(e){return e===null||e.storeRevision<=0?null:{storeRevision:e.storeRevision}}function zT(e,t,n=0,a={}){let{snapshot:o,error:l,refreshError:i,phase:r,appending:s,load:c,applyRefresh:d,append:m}=pO(e,t),f=a.intervalMs??uO,p=a.focusMinMs??dO,S=$.useRef(0),E=$.useRef(!0);E.current=r==="loading"||r==="refreshing"||s;let R=$.useRef(!1);R.current=o!==null;let g=$.useCallback(async O=>{S.current=Date.now();let w=await c(O);O!=="get"||w===null||w.snapshot===null||w.settled||(S.current=Date.now(),await c("refresh"))},[c]);$.useEffect(()=>{g("get")},[g,n]);let y=$.useCallback(()=>{E.current||g(R.current?"refresh":"get")},[g]);$.useEffect(()=>{if(t===void 0||f<=0)return;let O=setInterval(()=>{document.visibilityState!=="hidden"&&y()},f);return()=>{clearInterval(O)}},[y,f,t]),$.useEffect(()=>{if(t===void 0)return;let O=()=>{document.visibilityState!=="hidden"&&(Date.now()-S.current<p||y())};return document.addEventListener("visibilitychange",O),window.addEventListener("focus",O),()=>{document.removeEventListener("visibilitychange",O),window.removeEventListener("focus",O)}},[y,p,t]);let h=$.useCallback(()=>{r==="loading"||r==="refreshing"||g("refresh")},[r,g]),v=$.useCallback(()=>{r==="loading"||r==="refreshing"||g("refresh-full")},[r,g]),C=$.useCallback(()=>{r==="loading"||r==="refreshing"||s||m()},[s,m,r]);return{snapshot:o,error:l,refreshError:i,phase:r,refresh:h,refreshFull:v,applyRefresh:d,appending:s,loadMore:C}}function pO(e,t){let n=b(),[a,o]=$.useState(null),[l,i]=$.useState(null),[r,s]=$.useState(null),[c,d]=$.useState("loading"),[m,f]=$.useState(!1),p=$.useRef(0),S=$.useRef(null),E=$.useRef(!1),R=$.useRef(t);R.current=t;let g=$.useRef(!1),y=$.useCallback(w=>{S.current=w,E.current=!0,o(w),i(null),s(null),d("ready")},[]),h=$.useCallback(async w=>{let _=p.current+1;if(p.current=_,t===void 0)return S.current=null,E.current=!1,o(null),i({code:"invalid-params",message:n("error.noWorkspaceTickets")}),d("error"),null;d(w==="get"?"loading":"refreshing"),i(null);let Q=Xp(S.current),G={...w==="refresh-full"?{full:!0}:{},...Q??{}},Re=w==="get"?await e.get(t):Object.keys(G).length===0?await e.refresh(t):await e.refresh(t,G);if(_!==p.current)return null;if(!Re.ok)return w==="get"||!E.current?(i(Re.error),d("error"),null):(s(Re.error),d("ready"),{snapshot:S.current,settled:!1});let xo="kind"in Re.result?IT(S.current,Re.result):Re.result;if(xo===null){let sn=await e.get(t);return _!==p.current?null:sn.ok?(y(sn.result),{snapshot:sn.result,settled:!0}):(i(sn.error),d("error"),null)}y(xo);let ia=xo;if(!ia.blockersFinalized){let sn=await e.resolveBlockers(t);if(_!==p.current)return null;sn.ok&&(y(sn.result),ia=sn.result)}return{snapshot:ia,settled:w!=="get"||ia.source==="live"}},[e,y,t,n]);$.useEffect(()=>{S.current=null,E.current=!1,o(null),i(null),s(null)},[t]);let v=$.useCallback(async()=>{if(g.current||t===void 0)return;let w=p.current;g.current=!0,f(!0);try{let _=await e.loadMore(t);if(w!==p.current)return;if(!_.ok){E.current&&s(_.error);return}y(_.result)}finally{g.current=!1,f(!1)}},[e,y,t]),C=$.useCallback((w,_=p.current)=>{w.blockersFinalized||t===void 0||e.resolveBlockers(t).then(Q=>{Q.ok&&(R.current!==t||p.current!==_||y(Q.result))})},[e,y,t]),O=$.useCallback(w=>{if(t===void 0||R.current!==t)return;let _=p.current,Q=IT(S.current,w);Q!==null&&(y(Q),C(Q,_))},[C,y,t]);return{snapshot:a,error:l,refreshError:r,phase:c,appending:m,load:h,applyRefresh:O,append:v}}var L=T(x(),1),mO={color:u.error,fontSize:11,maxWidth:160,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"};function PT(e){let t=b(),n=e.now??Date.now,{snapshot:a,error:o,refreshError:l,phase:i,refresh:r}=e.request,s=Mc(n);return(0,L.jsxs)("div",{"data-testid":"overview-view",style:{display:"flex",flexDirection:"column",flex:1,minHeight:0},children:[(0,L.jsx)(gO,{snapshot:a,now:s,loading:i==="loading",busy:i==="loading"||i==="refreshing",notice:Yc(a,l,t),onRefresh:r}),o===null?null:(0,L.jsx)(Rc,{error:o,onOpenEnvCheck:e.onOpenEnvCheck}),a===null?i==="loading"?(0,L.jsx)("div",{"data-testid":"overview-loading",style:_n,children:t("common.loadingTickets")}):null:(0,L.jsxs)("div",{style:GE,children:[(0,L.jsx)(BT,{snapshot:a}),(0,L.jsx)(SO,{snapshot:a}),(0,L.jsx)(vO,{snapshot:a}),(0,L.jsx)(bO,{snapshot:a}),(0,L.jsx)(kO,{items:a.metrics.attention,onOpenTicket:e.onOpenTicket})]})]})}function yO(e){let t=b();return(0,L.jsx)("span",{"data-testid":"overview-source",style:{...xn,color:e.source==="cache"?u.warn:u.secondary},children:e.source==="cache"?t("common.cache"):t("common.live")})}function gO(e){let t=b(),n=e.snapshot,a=n?.repositoryHost??null;return(0,L.jsxs)("header",{style:VE,children:[(0,L.jsxs)("div",{style:WE,children:[(0,L.jsxs)("div",{style:tc,children:[(0,L.jsx)(hc,{}),(0,L.jsx)("span",{"data-testid":"overview-repo",style:nc,...n===null?{}:{title:n.repository},children:n?.repository??(e.loading?t("common.identifyingRepository"):t("common.unknownRepository"))})]}),n===null?null:(0,L.jsx)("span",{"data-testid":"overview-backend",style:xn,children:Vt(n.backend,t)}),n===null?null:(0,L.jsx)(yO,{source:n.source}),a===null?null:(0,L.jsx)("span",{"data-testid":"overview-host",title:a,style:ac,children:a})]}),(0,L.jsxs)("div",{style:qE,children:[(0,L.jsx)("span",{"data-testid":"overview-age",style:{...oc,fontSize:"inherit"},children:n===null?t("common.noSnapshot"):HT(n.fetchedAt,e.now,t)}),e.notice===null?null:(0,L.jsx)("span",{"data-testid":"overview-refresh-error",title:e.notice,style:mO,children:e.notice}),(0,L.jsx)("span",{"aria-hidden":"true",style:jE,children:"\\xB7"}),(0,L.jsx)("span",{"data-testid":"overview-loaded",children:n===null?e.loading?t("common.loadingTickets"):t("overview.noTicketsLoaded"):t("overview.loadedTickets",{loaded:n.loaded,total:n.total})}),(0,L.jsxs)("button",{type:"button","data-testid":"overview-refresh","data-hover":"soft",disabled:e.busy,onClick:e.onRefresh,style:{...lc,margin:"-3px -6px -3px auto",opacity:e.busy?.6:1},children:[(0,L.jsx)(Dl,{}),e.busy?t("common.refreshBusy"):t("common.refresh")]})]})]})}var hO=8;function SO(e){let t=b(),{metrics:n,tickets:a,fetchedAt:o}=e.snapshot,l=n.coverage.truncated,i=_T(e.snapshot,t),r=s=>t("overview.count",{n:s});return(0,L.jsxs)("section",{"data-testid":"flow",style:Eo,children:[(0,L.jsx)("div",{style:To,children:t("overview.section.flow")}),(0,L.jsxs)("div",{style:wc,children:[(0,L.jsxs)("div",{style:cT,children:[(0,L.jsx)(Qp,{testId:"metric-opened",label:t("overview.opened30"),value:Ua(n.openedLast30Days,r,t),note:Oc(Ka(n.openedLast30Days,t),i)}),(0,L.jsx)(Qp,{testId:"metric-closed",label:t("overview.closed30"),value:Ua(n.closedLast30Days,r,t),note:Oc(Ka(n.closedLast30Days,t),l?t("overview.underestimate"):void 0,i)}),(0,L.jsx)(Qp,{testId:"metric-net-flow",label:t("overview.netFlow"),value:Ua(n.netFlow,s=>`${s>0?"+":""}${String(s)}`,t),note:Oc(Ka(n.netFlow,t),l?t("overview.overestimate"):void 0,i)})]}),UT(e.snapshot)?(0,L.jsx)(DT,{buckets:bE(a,o,{weeks:hO,closedAvailable:n.closedLast30Days.value!==null})}):null]})]})}function UT(e){return e.metrics.openedLast30Days.value!==null}function vO(e){let t=b(),{tickets:n,fetchedAt:a}=e.snapshot;return UT(e.snapshot)?(0,L.jsxs)("section",{"data-testid":"age",style:Eo,children:[(0,L.jsxs)("div",{style:To,children:[(0,L.jsx)("span",{children:t("overview.section.age")}),(0,L.jsx)("span",{style:TE,children:t("overview.ageCaption")})]}),(0,L.jsx)("div",{style:wc,children:(0,L.jsx)(YT,{buckets:kE(n,a,t)})})]}):null}function Qp(e){return(0,L.jsxs)("div",{"data-testid":e.testId,style:uT,children:[(0,L.jsx)("span",{style:dT,children:e.label}),(0,L.jsx)("span",{style:fT,children:e.value}),e.note===void 0?null:(0,L.jsx)("span",{style:pT,title:e.note,children:e.note})]})}function bO(e){let t=b();return(0,L.jsxs)("section",{"data-testid":"composition",style:Eo,children:[(0,L.jsx)("div",{style:To,children:t("overview.section.composition")}),(0,L.jsxs)("div",{style:{...wc,gap:14},children:[(0,L.jsx)(Fp,{testId:"status-distribution",title:t("overview.statusDistribution"),segments:TT(e.snapshot.tickets,t)}),(0,L.jsx)(Fp,{testId:"category-distribution",title:t("overview.categoryDistribution"),segments:RT(e.snapshot.tickets,t)})]})]})}function kO(e){let t=b();return(0,L.jsxs)("section",{"data-testid":"attention",style:Eo,children:[(0,L.jsxs)("div",{style:To,children:[(0,L.jsx)("span",{children:t("overview.section.attention")}),(0,L.jsx)("span",{style:sT,children:t("overview.attentionCount",{n:e.items.length})})]}),e.items.length===0?(0,L.jsx)("div",{"data-testid":"attention-empty",style:Ji,children:t("overview.attentionEmpty")}):(0,L.jsx)("div",{style:gT,children:e.items.map(n=>(0,L.jsxs)("button",{type:"button","data-testid":"attention-item","data-ref":n.ref,"data-reason":n.reason,"data-hover":"card",onClick:()=>{e.onOpenTicket(n.ref)},style:hT,children:[(0,L.jsx)("span",{style:ST,title:n.ref,children:EO(n)}),(0,L.jsx)("span",{style:vT,title:n.title,children:n.title}),(0,L.jsx)("span",{style:bT,children:xT(n,t)})]},n.ref))})]})}function EO(e){if(!e.ref.includes("/"))return e.ref;let t=e.ref.slice(e.ref.lastIndexOf("/")+1);return t.length>0?t:e.ref}var lu=T(P(),1);function ct(e){return e.displayName??e.login}function Ga(e,t){return e.displayName===null?`@${e.login}`:t("author.title",{name:e.displayName,login:e.login})}var RY=T(P(),1);var TO={closed:"skill.hint.closed",blocked:"skill.hint.blocked",wontfix:"skill.hint.wontfix","ready-for-human":"skill.hint.readyForHuman","needs-triage":"skill.hint.needsTriage","needs-info":"skill.hint.needsInfo",bug:"skill.hint.bug","ready-for-agent":"skill.hint.readyForAgent",untriaged:"skill.hint.untriaged"};function Bc(e,t){switch(e.skillActionReason){case"closed":return t("skill.action.closed");case"blocked":return t("skill.action.blocked",{n:e.openBlockers});case"wontfix":return t("skill.action.wontfix");case"ready-for-human":return t("skill.action.readyForHuman");case"needs-triage":case"needs-info":case"untriaged":return Ol.triage;case"bug":return Ol.diagnose;case"ready-for-agent":return Ol.implement}}function Hc(e,t){return t(TO[e.skillActionReason])}var Bl=T(x(),1);function Ic(e){let t=b(),{ticket:n}=e,a=Bc(n,t),o=Hc(n,t);if(n.skillAction==="none")return(0,Bl.jsx)("span",{"data-testid":"action-reason","data-ref":n.ref,title:o,"aria-label":t("skill.badge.aria",{label:a,hint:o}),style:{...uc[n.skillActionReason],...e.style},children:a});let l=e.copied?t("skill.badge.copiedHint",{hint:o}):o;return(0,Bl.jsxs)("button",{type:"button","data-testid":"skill-badge","data-ref":n.ref,...e.copied?{"data-copied":"true"}:{},"data-hover":"action",title:l,"aria-label":t("skill.badge.aria",{label:a,hint:l}),onClick:i=>{i.stopPropagation(),e.onSkillAction(n)},style:{...dc,color:en[n.skillActionReason],...e.style},children:[e.copied?(0,Bl.jsx)(On,{}):(0,Bl.jsx)(Sc,{}),a]})}var NY=T(P(),1);var Zp="18px",KT={display:"flex",flexDirection:"column",flex:1,minHeight:0},GT={position:"relative",display:"flex",flexWrap:"wrap",alignItems:"center",columnGap:6,rowGap:4,minWidth:0,padding:"6px 8px 6px 6px",borderBottom:`1px solid ${u.border}`},Jp={display:"inline-flex",alignItems:"center",gap:2,border:"none",borderRadius:6,padding:"3px 8px 3px 4px",color:u.secondary,cursor:"pointer",font:"inherit",fontSize:12,lineHeight:Zp,whiteSpace:"nowrap"},VT={overflow:"hidden",textOverflow:"ellipsis",maxWidth:160},$p={color:u.tertiary,fontSize:12,fontVariantNumeric:"tabular-nums",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",minWidth:0},WT={...$p,color:u.accent,textDecoration:"none",textUnderlineOffset:2},em={position:"relative",display:"flex",flexDirection:"column",gap:14,flex:1,minHeight:0,overflowY:"auto",padding:"12px 12px 20px"},qT={margin:0,fontSize:17,lineHeight:1.35,fontWeight:600,overflowWrap:"anywhere",textWrap:"pretty"},$i={display:"flex",flexDirection:"column",gap:6},jT={display:"flex",flexWrap:"wrap",alignItems:"center",columnGap:16,rowGap:6},tm={display:"inline-flex",flexWrap:"wrap",alignItems:"center",gap:4,minWidth:0},FT={display:"inline-flex",flex:"none",marginRight:2,color:u.tertiary},XT={display:"inline-flex",alignItems:"center",gap:1,maxWidth:"100%",border:`1px solid ${u.border}`,borderRadius:999,padding:"0 2px 0 8px",fontSize:12,lineHeight:"20px",color:u.text,overflowWrap:"anywhere"},QT={color:u.tertiary,fontSize:12,lineHeight:"22px"},ZT={display:"inline-flex",alignItems:"center",justifyContent:"center",flex:"none",width:16,height:16,border:"none",borderRadius:999,padding:0,color:u.tertiary,cursor:"pointer"},JT={display:"inline-flex",alignItems:"center",justifyContent:"center",flex:"none",width:22,height:22,border:`1px dashed ${u.borderStrong}`,borderRadius:999,padding:0,color:u.secondary,cursor:"pointer"},$T={width:"8em",minWidth:0,padding:"2px 8px",border:`1px solid ${u.borderStrong}`,borderRadius:999,background:u.surface,color:u.text,font:"inherit",fontSize:12,lineHeight:"16px"},nm={...ie,borderColor:u.borderStrong,borderRadius:999,padding:"2px 9px",fontSize:12,lineHeight:"16px"},zc={flex:1,minWidth:"8em",padding:"3px 8px",border:`1px solid ${u.borderStrong}`,borderRadius:6,background:u.surface,color:u.text,font:"inherit",fontSize:12,lineHeight:Zp},Pc={...ie,display:"inline-flex",alignItems:"center",gap:4,borderColor:u.borderStrong,padding:"3px 10px",fontSize:12,lineHeight:Zp},eR={color:u.tertiary,fontSize:12},Uc={padding:"8px 10px",border:`1px solid ${u.error}`,borderRadius:8,color:u.error,fontSize:12},am={...Jp,padding:"3px 8px"},tR={...am,color:u.error},nR={display:"inline-flex",alignItems:"center",gap:4,boxSizing:"border-box",height:24,borderWidth:1,borderStyle:"solid",borderColor:u.border,borderRadius:6,padding:"0 10px 0 8px",color:u.text,cursor:"pointer",fontFamily:"inherit",fontSize:12,lineHeight:"20px",whiteSpace:"nowrap"},Va={display:"inline-flex",alignItems:"center",justifyContent:"center",flex:"none",width:24,height:24,border:"none",borderRadius:6,padding:0,color:u.secondary,cursor:"pointer"},aR={...uc.blocked,font:"inherit",fontSize:11,background:"transparent",cursor:"pointer"},oR={display:"inline-flex",transition:"transform 150ms ease-out"},lR={display:"flex",flexDirection:"column",gap:4,padding:"8px 10px 6px",border:`1px solid ${u.border}`,borderRadius:8},iR={margin:0,color:u.tertiary,fontSize:12,fontWeight:600},rR={display:"flex",flexDirection:"column",gap:2},sR={display:"flex",alignItems:"center",gap:8,width:"100%",minWidth:0,border:"none",borderRadius:6,padding:"3px 6px",color:u.text,cursor:"pointer",font:"inherit",fontSize:12,textAlign:"left"},cR={flex:"none",color:u.accent,fontVariantNumeric:"tabular-nums",whiteSpace:"nowrap"},uR={flex:1,minWidth:0,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"},dR={flex:"none",fontSize:11,whiteSpace:"nowrap"},fR={flex:1,color:u.tertiary,fontSize:11},Kc={position:"absolute",width:1,height:1,margin:-1,padding:0,overflow:"hidden",clipPath:"inset(50%)",whiteSpace:"nowrap",border:0};var $e=T(x(),1),pR="detail-blockers";function mR(e,t){let n=e?.blockedBy;if(n===void 0)return[];let a=new Map(t.map(i=>[i.ref,i])),o=new Set,l=[];for(let i of n){if(o.has(i))continue;o.add(i);let r=a.get(i);r?.state!=="closed"&&l.push({ref:i,ticket:r??null})}return l}function yR(e){let t=b(),n=t(e.expanded?"detail.blockers.collapse":"detail.blockers.expand"),a=t("detail.blockers.hint",{hint:e.hint,action:n});return(0,$e.jsxs)("button",{type:"button","data-testid":"blockers-toggle","data-hover":"action","aria-expanded":e.expanded,"aria-controls":pR,title:a,"aria-label":t("detail.blockers.toggle",{label:e.label,hint:a}),onClick:e.onToggle,style:aR,children:[e.label,(0,$e.jsx)("span",{style:{...oR,transform:e.expanded?"rotate(90deg)":"rotate(-90deg)"},"aria-hidden":"true",children:(0,$e.jsx)(vc,{})})]})}function gR(e){let t=b();return(0,$e.jsxs)("section",{id:pR,"data-testid":"detail-blockers","aria-label":t("detail.blockers.title"),style:lR,children:[(0,$e.jsx)("h3",{style:iR,children:t("detail.blockers.title")}),(0,$e.jsx)("div",{style:rR,children:e.items.map(n=>(0,$e.jsx)(RO,{item:n,onOpen:e.onOpen},n.ref))})]})}function RO(e){let t=b(),n=e.item.ticket,a=n===null?t("detail.blockers.unloadedTitle"):t("detail.blockers.openTitle",{ref:e.item.ref,title:n.title});return(0,$e.jsxs)("button",{type:"button","data-testid":"blocker-item","data-ref":e.item.ref,"data-hover":"soft",title:a,onClick:()=>{e.onOpen(e.item.ref)},style:sR,children:[(0,$e.jsx)("span",{"data-testid":"blocker-ref",style:cR,children:e.item.ref}),n===null?(0,$e.jsx)("span",{"data-testid":"blocker-unloaded",style:fR,children:t("detail.blockers.unloaded")}):(0,$e.jsxs)($e.Fragment,{children:[(0,$e.jsx)("span",{"data-testid":"blocker-title",style:uR,children:n.title}),(0,$e.jsx)("span",{"data-testid":"blocker-state",style:{...dR,color:n.state==="closed"?u.tertiary:u.success},children:t(n.state==="closed"?"status.closed":"status.open")})]})]})}var nn=T(P(),1);var CO="rgba(128, 128, 128, 0.07)",SR={open:hR(u.success),closed:hR(u.tertiary)};function hR(e){return{display:"inline-flex",alignItems:"center",gap:5,flex:"none",borderRadius:999,padding:"0 10px 0 8px",background:e,color:"#fff",fontSize:12,fontWeight:500,lineHeight:"22px",whiteSpace:"nowrap"}}var vR={display:"flex",flexWrap:"wrap",alignItems:"center",columnGap:5,rowGap:2,color:u.tertiary,fontSize:12,fontVariantNumeric:"tabular-nums"},bR={color:u.secondary,fontWeight:600},kR={display:"flex",flexDirection:"column"},ER={border:`1px solid ${u.border}`,borderRadius:8,overflow:"hidden"},om={display:"flex",alignItems:"center",gap:8,minWidth:0,padding:"6px 10px",background:CO,borderBottom:`1px solid ${u.border}`},TR={background:`color-mix(in srgb, ${u.accent} 8%, transparent)`,borderBottomColor:`color-mix(in srgb, ${u.accent} 25%, transparent)`},RR={padding:"10px 12px 12px"},CR={minWidth:0,flex:1,color:u.tertiary,fontSize:12,fontVariantNumeric:"tabular-nums",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"},wR={color:u.text,fontWeight:600},xR={flex:"none",border:`1px solid ${u.borderStrong}`,borderRadius:999,padding:"0 7px",color:u.secondary,fontSize:11,lineHeight:"18px"},lm={width:2,height:14,marginLeft:19,background:u.border},im={color:u.tertiary,fontSize:12},_R={flexBasis:"100%",margin:"2px 0 0",padding:4,listStyle:"none",border:`1px solid ${u.border}`,borderRadius:8,background:u.surfaceRaised,boxShadow:"0 4px 12px rgba(0, 0, 0, 0.08)"},rm={display:"flex",alignItems:"center",gap:8,minWidth:0,padding:"4px 8px",borderRadius:6,fontSize:12,lineHeight:"18px",cursor:"pointer"},AR={background:u.surfaceActive},LR={minWidth:0,flex:1,color:u.tertiary,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"},OR={flex:"none",width:12,height:12,borderRadius:"50%",boxShadow:"inset 0 0 0 1px rgba(128, 128, 128, 0.35)"},NR={padding:"4px 8px",color:u.tertiary,fontSize:12},DR={...Pc,borderColor:u.error,background:u.error,color:"#fff",fontWeight:500},Gc={position:"relative",flex:"none"},MR=Va,Vc={position:"absolute",top:"calc(100% + 4px)",right:0,zIndex:10,minWidth:140,padding:4,border:`1px solid ${u.border}`,borderRadius:8,background:u.surfaceRaised,boxShadow:"0 6px 16px rgba(0, 0, 0, 0.12)"},YR={...ie,display:"flex",alignItems:"center",gap:6,width:"100%",border:"none",padding:"5px 8px",color:u.error,fontSize:12,textAlign:"left"},BR={display:"flex",flexDirection:"column",gap:8,padding:"10px 12px 12px",border:`1px solid color-mix(in srgb, ${u.error} 50%, transparent)`,borderRadius:8,background:`color-mix(in srgb, ${u.error} 5%, transparent)`},HR={margin:0,color:u.error,fontSize:13,fontWeight:600},Wc={margin:0,color:u.text,fontSize:12,overflowWrap:"anywhere"},IR={display:"flex",justifyContent:"flex-end",gap:6};var He=T(x(),1);function zR(e){let t=b(),[n,a]=nn.useState(!1),o=nn.useRef(null),l=nn.useId();return nn.useEffect(()=>{if(!n)return;let i=r=>{o.current?.contains(r.target)!==!0&&a(!1)};return document.addEventListener("mousedown",i),()=>{document.removeEventListener("mousedown",i)}},[n]),(0,He.jsxs)("div",{ref:o,style:Gc,onKeyDown:i=>{i.key==="Escape"&&n&&(i.stopPropagation(),a(!1))},children:[(0,He.jsx)("button",{type:"button","data-testid":"detail-more","data-hover":"soft","aria-label":t("detail.more"),title:t("detail.more"),"aria-haspopup":"menu","aria-expanded":n,"aria-controls":n?l:void 0,onClick:()=>{a(i=>!i)},style:MR,children:(0,He.jsx)(nE,{})}),n?(0,He.jsx)("div",{id:l,role:"menu","aria-label":t("detail.more"),style:Vc,children:(0,He.jsxs)("button",{type:"button",role:"menuitem","data-testid":"detail-delete","data-hover":"secondary",autoFocus:!0,onClick:()=>{a(!1),e.onDelete()},style:YR,children:[(0,He.jsx)(aE,{}),t("detail.delete.menu")]})}):null]})}function PR(e){let t=b(),[n,a]=nn.useState(""),o=nn.useId(),l=nn.useId(),i=n.trim()===qi;return(0,He.jsxs)("section",{role:"alertdialog","aria-labelledby":o,"data-testid":"delete-confirm",onKeyDown:r=>{r.key==="Escape"&&!e.deleting&&(r.stopPropagation(),e.onCancel())},style:BR,children:[(0,He.jsx)("h3",{id:o,style:HR,children:t("detail.delete.title",{ref:e.refText})}),(0,He.jsx)("p",{style:Wc,children:t("detail.delete.body",{title:e.title,backend:e.backendLabel})}),(0,He.jsxs)("label",{htmlFor:l,style:Wc,children:[t("detail.delete.confirmPrefix"),(0,He.jsx)("code",{children:qi}),t("detail.delete.confirmSuffix")]}),(0,He.jsx)("input",{id:l,"data-testid":"delete-confirm-input",autoFocus:!0,autoComplete:"off",spellCheck:!1,value:n,disabled:e.deleting,onChange:r=>{a(r.target.value)},onKeyDown:r=>{r.key==="Enter"&&i&&!e.deleting&&e.onConfirm()},style:zc}),e.error===null?null:(0,He.jsx)("div",{role:"alert","data-testid":"delete-error",style:Wc,children:Wt(e.error,t)}),(0,He.jsx)(wO,{confirmed:i,deleting:e.deleting,onCancel:e.onCancel,onConfirm:e.onConfirm})]})}function wO(e){let t=b();return(0,He.jsxs)("div",{style:IR,children:[(0,He.jsx)("button",{type:"button","data-testid":"delete-cancel","data-hover":"soft",disabled:e.deleting,onClick:e.onCancel,style:Pc,children:t("common.cancel")}),(0,He.jsx)("button",{type:"button","data-testid":"delete-submit","data-hover":"primary",disabled:!e.confirmed||e.deleting,onClick:e.onConfirm,style:DR,children:e.deleting?t("detail.delete.deleting"):t("detail.delete.confirm")})]})}var w0=T(P(),1);var tr=T(P(),1);var ta=T(P(),1);var UR={display:"flex",flexWrap:"wrap",alignItems:"center",columnGap:8,rowGap:2,minWidth:0},Ro={display:"inline-flex",alignItems:"center",borderRadius:4,padding:"0 5px",color:u.secondary,background:"rgba(128, 128, 128, 0.12)",fontSize:11,lineHeight:"17px",whiteSpace:"nowrap"},KR={display:"inline-block",width:16,height:16,borderRadius:"50%",objectFit:"cover",flex:"none",verticalAlign:"middle"},GR={color:"#fff",fontSize:9,fontWeight:600,lineHeight:"16px",textAlign:"center",textTransform:"uppercase",userSelect:"none"},er=["#0550ae","#116329","#6639ba","#a40e6b","#953800","#424a53"],sm={color:u.tertiary,fontSize:11,lineHeight:"18px",whiteSpace:"nowrap"},cm={display:"inline-flex",alignItems:"center",gap:4,minWidth:0},VR={display:"inline-flex",alignItems:"center",gap:6,minWidth:0},um={maxWidth:"12ch",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",color:u.secondary,fontSize:11,lineHeight:"18px"},WR={color:u.tertiary,fontSize:11,lineHeight:"18px",whiteSpace:"nowrap"},qR={display:"inline-flex",alignItems:"center",flexWrap:"wrap",gap:6,minWidth:0},jR={color:u.tertiary,fontSize:11,lineHeight:"18px",whiteSpace:"nowrap",cursor:"default"},FR={...Gc,display:"inline-flex"},XR={...Vc,display:"flex",flexDirection:"column",gap:2,minWidth:132},QR={display:"flex",alignItems:"center",justifyContent:"space-between",gap:12,width:"100%",border:"none",borderRadius:6,padding:"4px 8px",background:"transparent",color:u.text,cursor:"pointer",font:"inherit",fontSize:12,lineHeight:"18px",textAlign:"left",whiteSpace:"nowrap"},dm={display:"inline-flex",color:u.accent,flex:"none"},ZR={...dm,visibility:"hidden"},JR={display:"inline-flex",alignItems:"center",justifyContent:"center",flex:"none",width:18,height:20,padding:0,border:"none",borderRadius:4,background:"transparent",color:u.secondary,cursor:"pointer",font:"inherit",fontSize:10,lineHeight:"20px"},$R={width:18,height:20,flex:"none"},e0={display:"flex",alignItems:"flex-start",gap:4,minWidth:0},t0={...Ro,maxWidth:"26ch",overflow:"hidden",textOverflow:"ellipsis"},n0={position:"fixed",zIndex:30,boxSizing:"border-box",width:360,maxWidth:"calc(100vw - 16px)",maxHeight:"calc(100vh - 16px)",overflowY:"auto",padding:"10px 12px 9px",border:`1px solid ${u.border}`,borderRadius:8,background:u.surfaceRaised,boxShadow:"0 8px 24px rgba(0, 0, 0, 0.18)",color:u.text,cursor:"default"},a0={display:"flex",alignItems:"center",flexWrap:"wrap",gap:6,marginBottom:6},o0={color:u.tertiary,fontSize:12,fontWeight:500,fontVariantNumeric:"tabular-nums",overflowWrap:"anywhere"},l0={display:"-webkit-box",WebkitBoxOrient:"vertical",WebkitLineClamp:2,overflow:"hidden",marginBottom:8,fontWeight:600,lineHeight:"1.45",overflowWrap:"anywhere"},i0={display:"-webkit-box",WebkitBoxOrient:"vertical",WebkitLineClamp:4,overflow:"hidden",marginBottom:8,color:u.secondary,fontSize:12,lineHeight:"18px",overflowWrap:"anywhere"},r0={display:"grid",gridTemplateColumns:"auto minmax(0, 1fr)",columnGap:8,rowGap:4,alignItems:"start",fontSize:12,lineHeight:"18px"},ea={color:u.tertiary,fontSize:11,lineHeight:"18px",whiteSpace:"nowrap"},Co={color:u.secondary,minWidth:0,overflowWrap:"anywhere"},s0={display:"flex",flexWrap:"wrap",gap:4,minWidth:0},c0={display:"flex",flexWrap:"wrap",alignItems:"center",gap:"2px 8px",minWidth:0},u0={display:"inline-flex",alignItems:"center",gap:4,minWidth:0},d0={color:u.secondary,overflowWrap:"anywhere"},f0={color:u.tertiary,fontSize:11},p0={marginTop:8,paddingTop:6,borderTop:`1px solid ${u.border}`,color:u.tertiary,fontSize:11,lineHeight:"16px"};var xO={creator:"avatar.role.creator",commenter:"avatar.role.commenter",assignee:"avatar.role.assignee",candidate:"avatar.role.candidate"},m0=er[er.length-1]??"#424a53";function y0(e){if(e===null)return null;try{let t=new URL(e);return t.protocol==="http:"||t.protocol==="https:"?t.toString():null}catch{return null}}function g0(e,t,n){return n("avatar.label",{role:n(xO[e]),name:t===null?n("avatar.unnamed"):ct(t)})}function h0(e,t){return e===null?t("avatar.unnamed"):Ga(e,t)}function S0(e){if(e===null)return m0;let t=2166136261;for(let n of e)t^=n.codePointAt(0)??0,t=Math.imul(t,16777619);return er[Math.abs(t)%er.length]??m0}function v0(e){if(e===null)return"?";let t=new Intl.Segmenter().segment(e.login)[Symbol.iterator]().next();return t.done===!0?"?":t.value.segment.trim().toUpperCase()}var qc=T(x(),1),_O=()=>Promise.resolve(null),b0=ta.createContext(_O);function k0(e){return(0,qc.jsx)(b0.Provider,{value:e.loader,children:e.children})}function an(e){let t=b(),[n,a]=ta.useState(null),o=ta.useContext(b0),{user:l,size:i}=e,r=g0(e.role,l,t),s=h0(l,t),c=y0(l?.avatarUrl??null),[d,m]=ta.useState(null);ta.useEffect(()=>{if(c===null){m(null);return}let E=!0;return o(c).then(R=>{E&&m({src:c,dataUrl:R})},()=>{E&&m({src:c,dataUrl:null})}),()=>{E=!1}},[o,c]);let f=d!==null&&d.src===c?d.dataUrl:null,p={...KR,width:i,height:i},S=e.testId??"user-avatar";return c!==null&&f!==null&&c!==n?(0,qc.jsx)("img",{"data-testid":S,src:f,alt:r,"aria-label":r,title:s,style:p,onError:()=>{a(c)}}):(0,qc.jsx)("span",{"data-testid":S,role:"img","aria-label":r,title:s,style:{...p,...GR,fontSize:Math.round(i*.56),lineHeight:`${String(i)}px`,background:S0(l?.login??null)},children:v0(l)})}var Ie=T(x(),1),AO=8;function E0(e){let t=b(),{kind:n,busy:a}=e,o=tr.useId(),[l,i]=tr.useState(""),[r,s]=tr.useState(0),c=l.trim(),d=MO(e.source,e.selected,c),m=d[r],f=S=>{S.length!==0&&(e.onAdd(S),e.onClose())},p=LO({count:d.length,setActive:s,onSubmit:()=>{f(m?.value??c)},onClose:e.onClose});return(0,Ie.jsxs)(Ie.Fragment,{children:[(0,Ie.jsx)("input",{"data-testid":`${n}-input`,role:"combobox","aria-label":t("detail.combobox.aria",{name:e.name}),"aria-expanded":!0,"aria-controls":o,"aria-autocomplete":"list","aria-activedescendant":m===void 0?void 0:T0(o,r),placeholder:e.placeholder,autoFocus:!0,value:l,disabled:a,onChange:S=>{i(S.target.value),s(0)},onKeyDown:p,onBlur:S=>{let E=S.currentTarget.closest(\'[role="group"]\');c.length>0||E?.contains(S.relatedTarget)===!0||e.onClose()},style:$T}),(0,Ie.jsx)(OO,{kind:n,busy:a,canAdd:c.length>0,onAdd:()=>{f(c)},onAssignSelf:e.onAssignSelf,onClose:e.onClose}),(0,Ie.jsx)(NO,{listId:o,kind:n,source:e.source,matches:d,active:r,query:c,onHover:s,onPick:f})]})}function LO(e){return t=>{if(t.key==="ArrowDown"||t.key==="ArrowUp"){if(t.preventDefault(),e.count===0)return;let n=t.key==="ArrowDown"?1:-1;e.setActive(a=>(a+n+e.count)%e.count)}else t.key==="Enter"?(t.preventDefault(),e.onSubmit()):t.key==="Escape"&&(t.stopPropagation(),e.onClose())}}function OO(e){let t=b(),n=e.onAssignSelf;return(0,Ie.jsxs)(Ie.Fragment,{children:[(0,Ie.jsx)("button",{type:"button","data-testid":`${e.kind}-add`,"data-hover":"soft",disabled:e.busy||!e.canAdd,onMouseDown:fm,onClick:e.onAdd,style:nm,children:t("common.add")}),n===void 0?null:(0,Ie.jsx)("button",{type:"button","data-testid":"assign-self","data-hover":"soft",disabled:e.busy,onMouseDown:fm,onClick:()=>{n(),e.onClose()},style:nm,children:t("detail.assignSelf")})]})}function NO(e){let t=b(),n=DO(e.source,e.matches.length,e.query,t);return(0,Ie.jsxs)("ul",{id:e.listId,role:"listbox","data-testid":`${e.kind}-suggestions`,"aria-label":t("detail.combobox.suggestions"),style:_R,children:[e.matches.map((a,o)=>(0,Ie.jsxs)("li",{id:T0(e.listId,o),role:"option","aria-selected":o===e.active,"data-testid":`${e.kind}-option`,onMouseDown:fm,onMouseEnter:()=>{e.onHover(o)},onClick:()=>{e.onPick(a.value)},style:o===e.active?{...rm,...AR}:rm,children:[a.color===null?(0,Ie.jsx)(an,{user:{login:a.value,displayName:a.detail,avatarUrl:null},role:"candidate",size:18}):(0,Ie.jsx)("span",{style:{...OR,background:a.color}}),(0,Ie.jsx)("span",{"data-option-name":"",style:{minWidth:0},children:a.value}),a.detail===null?null:(0,Ie.jsx)("span",{style:LR,children:a.detail})]},a.value)),n===null?null:(0,Ie.jsx)("li",{role:"presentation",style:NR,children:n})]})}function DO(e,t,n,a){return e.status==="loading"?a("detail.combobox.loading"):e.status==="unavailable"?a("detail.combobox.unavailable",{reason:e.reason}):t>0?null:n.length===0?a("detail.combobox.noMore"):a("detail.combobox.noMatch",{query:n})}function MO(e,t,n){if(e.status!=="ready")return[];let a=n.toLowerCase(),o=e.items.filter(i=>t.includes(i.value)?!1:a.length===0?!0:i.value.toLowerCase().includes(a)||(i.detail?.toLowerCase().includes(a)??!1)),l=i=>i.value.toLowerCase().startsWith(a)?0:1;return[...o].sort((i,r)=>l(i)-l(r)).slice(0,AO)}function T0(e,t){return`${e}-${String(t)}`}function fm(e){e.preventDefault()}var jc={ready:"status.ready",blocked:"status.blocked",closed:"status.closed",open:"status.open"};function R0(e){if(e===null)return{};let t=YO(e);return{background:`color-mix(in srgb, ${e} 18%, transparent)`,borderColor:`color-mix(in srgb, ${e} 50%, transparent)`,color:`color-mix(in srgb, ${e} ${String(t)}%, ${u.text})`}}function YO(e){let t=BO(e);return t===null?55:t>.6?25:t>.3?45:65}function BO(e){let t=/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(e);if(t===null)return null;let[n,a,o]=[t[1],t[2],t[3]].map(l=>{let i=Number.parseInt(l??"0",16)/255;return i<=.04045?i/12.92:((i+.055)/1.055)**2.4});return .2126*(n??0)+.7152*(a??0)+.0722*(o??0)}var ee=T(x(),1);function x0(e){let t=b(),{detail:n,busy:a}=e,o=n.state==="open"?"closed":"open",l=e.copy.status==="copied";return(0,ee.jsxs)(ee.Fragment,{children:[n.capabilities.state?(0,ee.jsx)("button",{type:"button","data-testid":"detail-state-toggle","data-hover":o==="closed"?"secondary":"soft",disabled:a,onClick:()=>{e.onApply({state:o})},style:o==="closed"?tR:am,children:t(o==="closed"?"detail.close":"detail.reopen")}):null,e.afterState,n.url===null?null:(0,ee.jsx)("button",{type:"button","data-testid":"detail-copy","data-hover":"soft","aria-label":t("detail.copyLink"),title:l?t("common.copied"):t("detail.copyLinkWithUrl",{url:n.url}),onClick:e.onCopy,style:l?{...Va,color:u.success}:Va,children:l?(0,ee.jsx)(On,{}):(0,ee.jsx)(tE,{})}),l?(0,ee.jsx)("span",{role:"status","data-testid":"copy-notice",style:Kc,children:t("detail.copiedLinkNotice")}):null]})}function Fc(e){let t=b(),{copy:n,url:a}=e;return n.status!=="failed"||a===null?null:(0,ee.jsxs)("div",{role:"alert","data-testid":e.errorTestId??"copy-error",style:{...Uc,...$i},children:[n.message,(0,ee.jsx)("input",{"data-testid":e.inputTestId??"detail-link","aria-label":t("detail.linkLabel"),readOnly:!0,value:a,onFocus:o=>{o.currentTarget.select()},style:zc})]})}function _0(e){let t=b(),{detail:n,busy:a,options:o}=e,l=IO(n).map(i=>t(i));return(0,ee.jsxs)("div",{style:$i,children:[(0,ee.jsxs)("div",{style:jT,children:[(0,ee.jsx)(C0,{kind:"label",name:t("detail.labels"),addLabel:t("detail.addLabels"),icon:(0,ee.jsx)($k,{}),values:n.labels.map(i=>({kind:"label",name:i,color:o.labelColors.get(i)??null})),emptyText:t("detail.noLabels"),placeholder:t("detail.searchLabels"),editable:n.capabilities.labels,busy:a,source:o.labels,onOpen:o.request,onChange:i=>{e.onApply({labels:i})}}),(0,ee.jsx)(C0,{kind:"assignee",name:t("detail.assignees"),addLabel:t("detail.addAssignees"),icon:(0,ee.jsx)(eE,{}),values:n.assignees.map(i=>({kind:"assignee",user:i})),emptyText:t("detail.unassigned"),placeholder:t("detail.searchAssignees"),editable:n.capabilities.assignees,busy:a,source:o.assignees,onOpen:o.request,onChange:i=>{e.onApply({assignees:i})},onAssignSelf:()=>{e.onApply({assignSelf:!0})}})]}),l.length===0?null:(0,ee.jsx)("div",{"data-testid":"detail-unsupported-note",style:eR,children:t("detail.unsupported",{backend:Vt(n.backend,t),actions:l.join(t("common.listSeparator"))})})]})}function pm(e){return e.kind==="label"?e.name:e.user.login}function C0(e){let{kind:t,values:n,busy:a}=e,[o,l]=w0.useState(!1),i=n.map(pm);return(0,ee.jsxs)("div",{role:"group","aria-label":e.name,"data-testid":t==="label"?"detail-labels":"detail-assignees",style:o?{...tm,flexBasis:"100%"}:tm,children:[(0,ee.jsx)("span",{title:e.name,style:FT,children:e.icon}),n.length===0&&!o?(0,ee.jsx)("span",{style:QT,children:e.emptyText}):null,n.map(r=>(0,ee.jsx)(HO,{kind:t,name:e.name,item:r,editable:e.editable,busy:a,onRemove:()=>{e.onChange(i.filter(s=>s!==pm(r)))}},pm(r))),e.editable?o?(0,ee.jsx)(E0,{kind:t,name:e.name,placeholder:e.placeholder,busy:a,selected:i,source:e.source,onAdd:r=>{i.includes(r)||e.onChange([...i,r])},onAssignSelf:e.onAssignSelf,onClose:()=>{l(!1)}}):(0,ee.jsx)("button",{type:"button","data-testid":`${t}-edit`,"data-hover":"soft","aria-label":e.addLabel,title:e.addLabel,disabled:a,onClick:()=>{e.onOpen(),l(!0)},style:JT,children:(0,ee.jsx)(Ml,{})}):null]})}function HO(e){let t=b(),{item:n}=e,a=n.kind==="assignee",o=a?ct(n.user):n.name,l=a?t("detail.removeAssignee",{value:o}):t("detail.removeLabel",{value:o}),i={...XT,...a?{paddingLeft:2}:R0(n.color),...e.editable?{}:{paddingRight:9}};return(0,ee.jsxs)("span",{"data-testid":`${e.kind}-chip`,style:i,...a?{title:Ga(n.user,t)}:{},children:[a?(0,ee.jsx)(an,{user:n.user,role:"assignee",size:16}):null,(0,ee.jsx)("span",{"data-token-name":"",style:a?{marginLeft:3}:void 0,children:o}),e.editable?(0,ee.jsx)("button",{type:"button","data-testid":`${e.kind}-remove`,"data-hover":"soft","aria-label":l,title:l,disabled:e.busy,onClick:e.onRemove,style:{...ZT,color:"inherit",opacity:.7},children:(0,ee.jsx)(bc,{})}):null]})}function IO(e){let t=[];return e.capabilities.labels||t.push("detail.unsupported.labels"),e.capabilities.assignees||t.push("detail.unsupported.assignees"),e.capabilities.state||t.push("detail.unsupported.state"),e.url===null&&t.push("detail.unsupported.link"),t}var F=T(P(),1);function A0(e,t,n,a,o){let[l,i]=F.useState(null),[r,s]=F.useState(null),[c,d]=F.useState("loading"),[m,f]=F.useState(0),p=F.useRef(0);return F.useEffect(()=>{let S=p.current+1;p.current=S,s(null);let E=Ym(t,n),R=Mm(E,o);return R==="hit"&&E!==null?(i(E.detail),d("ready"),()=>{p.current+=1}):(R==="stale"&&E!==null?(i(E.detail),d("ready")):(i(null),d("loading")),e.getDetail(t,n,a).then(g=>{if(p.current===S){if(g.ok){su(t,g.result),i(g.result),d("ready");return}R!=="stale"&&(s(g.error),d("error"))}}),()=>{p.current+=1})},[e,t,n,a,o,m]),{detail:l,error:r,phase:c,reload:()=>{f(S=>S+1)},replace:S=>{su(t,S),i(S),s(null),d("ready")}}}function zO(e){if(e===null)return;let t={};return e.storeRevision!==void 0&&(t.storeRevision=e.storeRevision),Object.keys(t).length===0?void 0:t}function mm(e,t,n){let a=zO(n);return a===void 0?e.refresh(t):e.refresh(t,a)}function PO(e,t,n,a=null){let o=e.getDetail(t.workspaceRoot,t.ref,t.number).then(i=>{n.isCurrent()&&(i.ok?n.onDetail(i.result):n.onError(i.error))}),l=mm(e,t.workspaceRoot,a).then(i=>{!n.isCurrent()||!i.ok||n.onSnapshot(i.result)});return Promise.all([o,l]).then(()=>{})}function L0(e,t,n,a,o){let[l,i]=F.useState(!1),[r,s]=F.useState(null),c=F.useRef(!1),d=F.useRef(!0),m=`${t.workspaceRoot}\n${t.ref}\n${String(t.number)}`,f=F.useRef(m);return f.current=m,F.useEffect(()=>(d.current=!0,()=>{d.current=!1}),[]),F.useEffect(()=>{s(null)},[m]),{refreshing:l,error:r,refresh:()=>{if(c.current)return;c.current=!0,i(!0);let S=m;PO(e,t,{isCurrent:()=>d.current&&f.current===S,onDetail:R=>{s(null),n(R)},onSnapshot:a,onError:s},o).finally(()=>{c.current=!1,d.current&&i(!1)})}}}function O0(e,t){let[n,a]=F.useState(!1),[o,l]=F.useState(null),i=F.useRef(!1);return{busy:n,error:o,apply:s=>{i.current||(i.current=!0,a(!0),l(null),(async()=>{try{let c=await e.updateTicket(t.workspaceRoot,t.ref,t.number,s);if(!c.ok){l(c.error);return}let[d,m]=await Promise.all([e.getDetail(t.workspaceRoot,t.ref,t.number),mm(e,t.workspaceRoot,t.baseline)]);if(m.ok&&t.onSnapshot(m.result),!d.ok){l(d.error);return}t.onUpdated(d.result)}finally{i.current=!1,a(!1)}})())}}}function N0(e){let t=F.useRef(e);t.current=e,F.useEffect(()=>{let n=a=>{a.key==="Escape"&&t.current()};return window.addEventListener("keydown",n),()=>{window.removeEventListener("keydown",n)}},[])}function D0(e,t,n){let a=b(),[o,l]=F.useState({status:"idle"}),i=F.useRef(!1),r=F.useRef(!0);F.useEffect(()=>(r.current=!0,()=>{r.current=!1}),[]);let s=F.useCallback(()=>{i.current||(i.current=!0,l({status:"loading"}),e.getOptions(t).then(c=>{r.current&&l(c.ok?{status:"ready",options:c.result}:{status:"failed",error:c.error})}))},[e,t]);return F.useEffect(()=>{n&&s()},[n,s]),F.useMemo(()=>UO(o,s,a),[o,s,a])}function UO(e,t,n){if(e.status!=="ready"){let i=e.status==="failed"?{status:"unavailable",reason:n("detail.optionsFailed",{detail:Wt(e.error,n)})}:{status:"loading"};return{labels:i,assignees:i,labelColors:new Map,request:t}}let a=e.options.labels.map(i=>({value:i.name,detail:i.description,color:i.color??"transparent"})),o=e.options.assignees.map(i=>({value:i.username,detail:i.name,color:null})),l=new Map;for(let i of e.options.labels)i.color!==null&&l.set(i.name,i.color);return{labels:{status:"ready",items:a},assignees:{status:"ready",items:o},labelColors:l,request:t}}function M0(e,t){let[n,a]=F.useState(!1),[o,l]=F.useState(!1),[i,r]=F.useState(null);return{confirming:n,deleting:o,error:i,open:()=>{r(null),a(!0)},cancel:()=>{a(!1),r(null)},confirm:()=>{o||(l(!0),r(null),(async()=>{let c=await e.deleteTicket(t.workspaceRoot,t.ref,t.number);if(!c.ok){r(c.error),l(!1);return}let d=await mm(e,t.workspaceRoot,t.baseline);d.ok&&t.onSnapshot(d.result),t.onDeleted()})())}}}var KO=2e3;function Xc(e){let t=b(),[n,a]=F.useState({status:"idle"});return F.useEffect(()=>{if(n.status!=="copied")return;let o=setTimeout(()=>{a({status:"idle"})},KO);return()=>{clearTimeout(o)}},[n]),{copy:n,onCopy:()=>{e!==null&&za(e).then(o=>{a(o.status==="copied"?{status:"copied"}:{status:"failed",message:t("copy.clipboardUnavailable")})})}}}var AB=T(P(),1);var Hl=T(P(),1);var re=T(x(),1);function GO(){return/(!\\[[^\\]]*\\]\\((?:[^()\\s]|\\([^()\\s]*\\))*\\))|(`[^`]+`)|(\\*\\*[^*]+\\*\\*)|(__[^_]+__)|(\\*[^*\\n]+\\*)|(_[^_\\n]+_)|(~~[^~]+~~)|(\\[[^\\]]*\\]\\((?:[^()\\s]|\\([^()\\s]*\\))*\\))|(<https?:\\/\\/[^>\\s]+>)/g}var VO=/^(https?:|mailto:)/i,WO=/^data:image\\/(?:png|jpeg|gif|webp|bmp);base64,[A-Za-z0-9+/]+={0,2}$/;function hm(e){let t=e.allowInlineImages===!0,n=Hl.useMemo(()=>B0(e.source,t),[e.source,t]);return(0,re.jsx)("div",{"data-testid":e.testId,[fk]:"",children:n})}function B0(e,t){let n=e.replace(/\\r\\n?/g,`\n`).split(`\n`),a=[],o=0;for(;o<n.length;){let l=n[o]??"";if(l.trim().length===0){o+=1;continue}let i=/^```(.*)$/.exec(l);if(i!==null){let c=(i[1]??"").trim(),d=[];for(o+=1;o<n.length&&!/^```/.test(n[o]??"");)d.push(n[o]??""),o+=1;o+=1,a.push((0,re.jsx)("pre",{children:(0,re.jsx)("code",{"data-language":c,children:d.join(`\n`)})},`code-${String(o)}`));continue}let r=/^(#{1,6})\\s+(.*)$/.exec(l);if(r!==null){let c=(r[1]??"#").length,d=r[2]??"";a.push(Hl.createElement(`h${String(c)}`,{key:`h-${String(o)}`},Wa(d,t))),o+=1;continue}if(/^\\s*([-*_])\\s*\\1\\s*\\1[\\s-*_]*$/.test(l)){a.push((0,re.jsx)("hr",{},`hr-${String(o)}`)),o+=1;continue}if(/^\\s*>/.test(l)){let c=[];for(;o<n.length&&/^\\s*>/.test(n[o]??"");)c.push((n[o]??"").replace(/^\\s*>\\s?/,"")),o+=1;a.push((0,re.jsx)("blockquote",{children:B0(c.join(`\n`),t)},`quote-${String(o)}`));continue}if(gm(l)&&gm(n[o+1]??"")){let c=qO(n,o,t);if(c!==null){a.push(c.node),o=c.next;continue}}if(Qc(l)){let c=jO(n,o,t);a.push(c.node),o=c.next;continue}let s=[];for(;o<n.length;){let c=n[o]??"";if(c.trim().length===0||Qc(c)||/^(#{1,6})\\s/.test(c)||/^```/.test(c))break;s.push(c),o+=1}a.push((0,re.jsx)("p",{children:Wa(s.join(`\n`),t)},`p-${String(o)}`))}return a}function qO(e,t,n){let a=ym(e[t]??""),o=ym(e[t+1]??"");if(a.length===0||o.length!==a.length||!o.every(r=>/^:?-{1,}:?$/.test(r)))return null;let l=[],i=t+2;for(;i<e.length&&gm(e[i]??"");)l.push(ym(e[i]??"")),i+=1;return{node:(0,re.jsxs)("table",{children:[(0,re.jsx)("thead",{children:(0,re.jsx)("tr",{children:a.map((r,s)=>(0,re.jsx)("th",{children:Wa(r,n)},`th-${String(s)}`))})}),(0,re.jsx)("tbody",{children:l.map((r,s)=>(0,re.jsx)("tr",{children:r.map((c,d)=>(0,re.jsx)("td",{children:Wa(c,n)},`td-${String(d)}`))},`tr-${String(s)}`))})]},`table-${String(t)}`),next:i}}function gm(e){return e.trim().startsWith("|")&&e.trim().endsWith("|")}function ym(e){return e.trim().replace(/^\\|/,"").replace(/\\|$/,"").split("|").map(t=>t.trim())}function jO(e,t,n){let a=/^\\s*\\d+[.)]\\s/.test(e[t]??""),o=[],l=t;for(;l<e.length;){let r=e[l]??"";if(r.trim().length===0){let s=e[l+1]??"";if(!Qc(s)||/^\\s*\\d+[.)]\\s/.test(s)!==a)break;o.push(""),l+=1;continue}if(!Qc(r)||/^\\s*\\d+[.)]\\s/.test(r)!==a)break;o.push(r.replace(/^\\s*(?:[-*+]|\\d+[.)])\\s+/,"")),l+=1}let i=o.map((r,s)=>{let c=/^\\s*\\[([ xX])\\](?:\\s+|$)/.exec(r),d=c===null?r:r.slice(c[0].length);return(0,re.jsxs)("li",{children:[c===null?null:(0,re.jsx)("input",{type:"checkbox",disabled:!0,readOnly:!0,checked:(c[1]??" ")!==" "}),d.trim().length===0?null:Wa(d,n)]},`li-${String(s)}`)});return{node:a?(0,re.jsx)("ol",{children:i},`ol-${String(t)}`):(0,re.jsx)("ul",{children:i},`ul-${String(t)}`),next:l}}function Qc(e){return/^\\s*(?:[-*+]|\\d+[.)])\\s+/.test(e)}function Wa(e,t){let n=[],a=0,o=0,l=GO(),i=l.exec(e);for(;i!==null;){i.index>a&&n.push(e.slice(a,i.index));let r=i[0],s=FO(r,o,t);s!==null&&n.push(s),o+=1,a=i.index+r.length,i=l.exec(e)}return a<e.length&&n.push(e.slice(a)),n}function FO(e,t,n){if(e.startsWith("![")){let a=/^!\\[([^\\]]*)\\]\\((.*)\\)$/.exec(e);if(a===null)return e;let o=a[1]??"",l=(a[2]??"").trim();return n&&WO.test(l)?(0,re.jsx)("img",{src:l,alt:o},`i-${String(t)}`):(0,re.jsxs)(Hl.Fragment,{children:["!",Y0(l)?(0,re.jsx)(An,{href:l,children:o}):o]},`i-${String(t)}`)}if(e.startsWith("`")&&e.endsWith("`"))return(0,re.jsx)("code",{children:e.slice(1,-1)},`i-${String(t)}`);if(e.startsWith("**")||e.startsWith("__"))return(0,re.jsx)("strong",{children:Wa(e.slice(2,-2),n)},`i-${String(t)}`);if(e.startsWith("~~"))return(0,re.jsx)("del",{children:Wa(e.slice(2,-2),n)},`i-${String(t)}`);if(e.startsWith("*")||e.startsWith("_"))return(0,re.jsx)("em",{children:Wa(e.slice(1,-1),n)},`i-${String(t)}`);if(e.startsWith("<")){let a=e.slice(1,-1);return(0,re.jsx)(An,{href:a,children:a},`i-${String(t)}`)}if(e.startsWith("[")){let a=/^\\[([^\\]]*)\\]\\((.*)\\)$/.exec(e);if(a===null)return e;let o=a[1]??"",l=(a[2]??"").trim();return Y0(l)?(0,re.jsx)(An,{href:l,children:o},`i-${String(t)}`):o}return e}function Y0(e){return e.length===0?!1:e.startsWith("/")||e.startsWith("#")?!0:VO.test(e)}var be=T(x(),1);function H0(e){let t=b(),{detail:n}=e,a=n.comments.length,o=n.backend==="gitlab";return(0,be.jsxs)("div",{style:kR,children:[(0,be.jsx)(I0,{testId:"detail-body-section",authorTestId:"detail-author",author:n.author,avatarRole:"creator",verb:t("detail.verb.created"),time:n.createdAt,isTicketAuthor:!1,ariaLabel:t("detail.body"),children:n.body.trim().length===0?(0,be.jsx)("div",{"data-testid":"detail-no-body",style:im,children:t("detail.noBody")}):(0,be.jsx)(hm,{testId:"detail-body",source:n.body,allowInlineImages:o})}),(0,be.jsx)("section",{"data-testid":"detail-comments","aria-label":t("detail.comments",{n:a}),children:a===0?(0,be.jsxs)(be.Fragment,{children:[(0,be.jsx)("div",{style:lm}),(0,be.jsx)("div",{"data-testid":"detail-no-comments",style:im,children:t("detail.noComments")})]}):n.comments.map((l,i)=>(0,be.jsx)(XO,{comment:l,ticketAuthor:n.author,allowInlineImages:o},`${l.author?.login??""}:${l.createdAt??""}:${String(i)}`))})]})}function XO(e){let t=b(),{comment:n}=e,a=n.author!==null&&e.ticketAuthor!==null&&n.author.login===e.ticketAuthor.login;return(0,be.jsxs)(be.Fragment,{children:[(0,be.jsx)("div",{style:lm}),(0,be.jsx)(I0,{testId:"detail-comment",authorTestId:"comment-author",author:n.author,avatarRole:"commenter",verb:t("detail.verb.commented"),time:n.createdAt,isTicketAuthor:a,ariaLabel:t("detail.commentBy",{author:n.author===null?t("detail.unnamed"):ct(n.author)}),children:(0,be.jsx)(hm,{source:n.body,allowInlineImages:e.allowInlineImages})})]})}function I0(e){let t=b(),n=e.isTicketAuthor?{...om,...TR}:om;return(0,be.jsxs)("article",{"data-testid":e.testId,"aria-label":e.ariaLabel,style:ER,children:[(0,be.jsxs)("header",{style:n,children:[(0,be.jsx)(an,{user:e.author,role:e.avatarRole,size:20}),(0,be.jsxs)("span",{"data-testid":e.authorTestId,style:CR,children:[(0,be.jsx)("span",{style:wR,...e.author===null?{}:{title:Ga(e.author,t)},children:e.author===null?t("detail.unnamed"):ct(e.author)}),e.time===null?"":` ${e.verb} ${Il(e.time)}`]}),e.isTicketAuthor?(0,be.jsx)("span",{"data-testid":"author-badge",style:xR,children:t("detail.authorBadge")}):null]}),(0,be.jsx)("div",{style:RR,children:e.children})]})}function Il(e){let t=/^(\\d{4}-\\d{2}-\\d{2})T(\\d{2}:\\d{2})/.exec(e);return t===null?e:`${t[1]??""} ${t[2]??""}`}var Jc=T(P(),1);function z0(e,t){return e.skillAction==="none"?null:Sm(e.ref,Ol[e.skillAction],t)}function Sm(e,t,n){return`${hp[n]}${t} ${e}`}function P0(e,t){return K0(Mp.feature,e,t)}function U0(e,t){return K0(Mp.bug,e,t)}function K0(e,t,n){let a=`${hp[n]}${Fi[e.command].name}`,o=e.slots.map(l=>t(l));return n==="omp"?[a+" ",...o].join(`\n`):[a,"",...o].join(`\n`)}async function Zc(e){try{let t=await e.skillCommand();return t.ok?t.result.style:Sp}catch{return Sp}}function $c(e,t,n){let[a,o]=Jc.useState(null),{state:l,copy:i,dismiss:r}=Qs(t);return Jc.useEffect(()=>{o(null)},[e]),{copied:a,copyState:l,copy:i,dismiss:r,onSkillAction:m=>{(async()=>{let f=await Zc(n),p=z0(m,f);if(p===null)return;let S=await i(p);o(S.outcome==="copied"?m.ref:null)})()},onManualSkill:async(m,f)=>{let p=await Zc(n);return i(Sm(m.ref,Pa[f].name,p))},copyPrompt:async m=>{let f=await Zc(n);await i(m(f))}}}var Nt=T(P(),1);function G0(e,t){return e>0?t("worktree.reason.blockedCount",{n:e}):t("worktree.reason.blocked")}function V0(e,t,n){return n(e?"worktree.busy":t?"worktree.actionCompact":"worktree.action")}function W0(e,t,n){return e!==null?e:n(t?"worktree.busyHint":"worktree.hint")}function q0(e,t){return e.created?e.registered===!0?t("worktree.notice.registered"):t("worktree.notice.created"):t("worktree.notice.existing")}var pe=T(x(),1);function tu(e,t,n,a){return n===void 0?{visible:!1,enabled:!1,reason:null}:t==="markdown"?{visible:!0,enabled:!1,reason:a("worktree.reason.localOnly")}:e.status==="closed"?{visible:!0,enabled:!1,reason:a("worktree.reason.closed")}:e.status==="blocked"?{visible:!0,enabled:!1,reason:G0(e.openBlockers,a)}:{visible:!0,enabled:!0,reason:null}}function nu(e,t,n){let[a,o]=Nt.useState(!1),[l,i]=Nt.useState(null),[r,s]=Nt.useState(null),[c,d]=Nt.useState("idle"),m=Nt.useRef(!1),f=Nt.useRef(0),p=n?.ref;Nt.useLayoutEffect(()=>{f.current+=1,o(!1),i(null),s(null),d("idle"),m.current=!1},[e,t,p]);let S=E=>{if(E!==void 0&&(!r||c!=="idle")||m.current||t===void 0||n===null)return;m.current=!0;let R=f.current+1;f.current=R,E===void 0?(o(!0),s(null),d("idle")):d("starting"),i(null),(async()=>{try{let g=E===void 0?await e.createWorktree(t,n.ref,n.number):await e.startHerdr(t,n.ref,n.number,E);if(f.current!==R)return;if(g.ok){E===void 0?s(g.result):d("started");return}d("idle"),i(g.error)}finally{f.current===R&&(m.current=!1,o(!1))}})()};return{busy:a,error:l,result:r,herdr:c,create:()=>S(),startHerdr:()=>{r&&S(r.id)}}}function au(e){let t=b();if(!e.availability.visible)return null;let n=V0(e.busy,e.compact===!0,t),a=W0(e.availability.reason,e.busy,t);return(0,pe.jsxs)("button",{type:"button","data-testid":"worktree-create","data-hover":"soft",disabled:!e.availability.enabled||e.busy||e.startingSession,title:a,"aria-label":t("worktree.aria",{action:t("worktree.action"),hint:a}),onClick:o=>{o.stopPropagation(),e.onClick()},style:{...e.compact===!0?JO:nR,...e.availability.enabled?void 0:$O},children:[(0,pe.jsx)(Ml,{}),n]})}function ou(e){let t=b(),{error:n,result:a,herdr:o,startHerdr:l}=e.worktree;return(0,pe.jsxs)(pe.Fragment,{children:[a&&(0,pe.jsx)(QO,{result:a,compact:e.compact===!0,herdr:o,startHerdr:l}),n&&(0,pe.jsxs)("div",{role:"alert","data-testid":"worktree-error",style:{...oN,...e.compact===!0?aN:void 0},children:[(0,pe.jsx)("div",{children:Wt(n,t)}),Tc(n.code)&&e.onOpenEnvCheck!==void 0?(0,pe.jsx)("button",{type:"button","data-testid":"worktree-open-env","data-hover":"soft",onClick:()=>{e.onOpenEnvCheck?.(n.code)},style:{...ie,marginTop:4},children:t("worktree.openEnvCheck")}):null]})]})}function QO(e){let t=b(),{result:n}=e,a=ZO(n.path);return(0,pe.jsxs)("div",{"data-testid":"worktree-result",style:e.compact?eN:Q0,children:[(0,pe.jsx)("div",{"data-testid":"worktree-notice",style:j0,children:q0(n,t)}),(0,pe.jsxs)("div",{style:eu,children:[(0,pe.jsx)("span",{style:vm,children:t("worktree.branch")}),(0,pe.jsx)("code",{"data-testid":"worktree-branch",style:F0,children:n.branch})]}),(0,pe.jsxs)("div",{style:eu,children:[(0,pe.jsx)("span",{style:vm,children:t("worktree.path")}),(0,pe.jsx)("code",{"data-testid":"worktree-path",style:F0,children:n.path})]}),(0,pe.jsxs)("div",{style:eu,children:[(0,pe.jsx)("span",{style:vm,children:t("worktree.reference")}),(0,pe.jsx)(An,{"data-testid":"worktree-reference",href:n.reference,style:tN,children:n.reference})]}),(0,pe.jsxs)("div",{style:eu,children:[(0,pe.jsx)("button",{type:"button","data-testid":"worktree-copy-path","data-hover":"soft",onClick:()=>{za(n.path).then(o=>{a.set(o.status==="copied"?"copied":"failed")})},style:X0,children:a.state==="copied"?t("worktree.copiedPath"):t("worktree.copyPath")}),e.herdr==="started"?(0,pe.jsx)("span",{role:"status","data-testid":"worktree-herdr-started",style:j0,children:t("worktree.herdrStarted")}):(0,pe.jsx)("button",{type:"button","data-testid":"worktree-herdr","data-hover":"soft",title:t("worktree.herdrHint"),disabled:e.herdr==="starting",onClick:e.startHerdr,style:X0,children:e.herdr==="starting"?t("worktree.herdrBusy"):t("worktree.herdr")}),a.state==="failed"?(0,pe.jsx)("span",{role:"status","data-testid":"worktree-copy-error",style:nN,children:t("worktree.copyFailed")}):null]})]})}function ZO(e){let[t,n]=Nt.useState("idle");return Nt.useEffect(()=>{if(t!=="copied")return;let a=window.setTimeout(()=>{n("idle")},2e3);return()=>{window.clearTimeout(a)}},[t,e]),{state:t,set:n}}var JO={...dc,color:u.secondary,gap:3,padding:"0 7px 0 5px"},$O={opacity:.5,cursor:"not-allowed"},Q0={display:"flex",flexDirection:"column",gap:4,padding:"7px 10px",border:`1px solid ${u.border}`,borderRadius:8,background:u.surface,color:u.text,fontSize:12},eN={...Q0,margin:"0 12px 6px"},j0={color:u.success},eu={display:"flex",alignItems:"baseline",flexWrap:"wrap",gap:6,minWidth:0},vm={color:u.tertiary,flex:"none"},F0={overflowWrap:"anywhere",fontFamily:"ui-monospace, SFMono-Regular, Menlo, monospace",fontSize:11},tN={color:u.accent,overflowWrap:"anywhere"},X0={...ie,padding:"0 6px",fontSize:11,lineHeight:"18px"},nN={color:u.warn},aN={margin:"0 12px 6px"},oN={display:"flex",flexDirection:"column",alignItems:"flex-start",gap:2,padding:"6px 10px",border:`1px solid ${u.error}`,borderRadius:8,color:u.error,fontSize:12,overflowWrap:"anywhere"};var B=T(x(),1);function Z0(e){let t=b(),{client:n,workspaceRoot:a}=e,{ref:o,number:l,ticket:i}=e.target,r=A0(n,a,o,l,e.target.ticket?.updatedAt),s=r.detail,c=mR(i,e.snapshotTickets),d=i!==null&&i.skillActionReason==="blocked"&&c.length>0,[m,f]=lu.useState(null);lu.useEffect(()=>{f(null)},[o]);let p=m===o&&d,S=O0(n,{workspaceRoot:a,ref:o,number:l,onUpdated:r.replace,onSnapshot:e.onSnapshot,baseline:e.baseline}),E=L0(n,{workspaceRoot:a,ref:o,number:l},r.replace,e.onSnapshot,e.baseline),R=M0(n,{workspaceRoot:a,ref:o,number:l,onSnapshot:e.onSnapshot,onDeleted:e.onBack,baseline:e.baseline}),g=D0(n,a,s?.capabilities.labels===!0),y=$c(a,e.copy,n),h=nu(n,a,i),v=s===null||i===null?{visible:!1,enabled:!1,reason:null}:tu(i,s.backend,a,t),C=Xc(s?.url??null),O=S.busy||R.deleting||E.refreshing;return N0(e.onBack),(0,B.jsxs)("div",{"data-testid":"ticket-detail",style:KT,children:[(0,B.jsxs)(iN,{refText:o,detail:s,backRef:e.backRef,onBack:e.onBack,children:[i===null?null:d?(0,B.jsx)(yR,{label:Bc(i,t),hint:Hc(i,t),expanded:p,onToggle:()=>{f(p?null:o)}}):(0,B.jsx)(Ic,{ticket:i,copied:y.copied===i.ref&&i.skillAction!=="none",onSkillAction:y.onSkillAction}),i!==null&&i.state==="open"?(0,B.jsx)(kc,{refText:o,onPick:w=>y.onManualSkill(i,w)}):null,(0,B.jsx)(au,{availability:v,busy:h.busy,startingSession:h.herdr==="starting",onClick:h.create}),s===null?null:(0,B.jsx)(x0,{detail:s,busy:O,onApply:S.apply,copy:C.copy,onCopy:C.onCopy,afterState:(0,B.jsx)(lN,{refreshing:E.refreshing,disabled:S.busy||R.deleting||R.confirming,onRefresh:E.refresh})}),s?.capabilities.delete===!0?(0,B.jsx)(zR,{onDelete:R.open}):null]}),E.error===null?null:(0,B.jsx)("div",{role:"alert","data-testid":"detail-refresh-error",style:vo,children:t("detail.refreshFailed",{detail:Wt(E.error,t)})}),s!==null?(0,B.jsx)(rN,{detail:s,busy:O,mutationError:S.error,copy:C.copy,copyState:y.copyState,onDismissCopy:y.dismiss,options:g,deletion:R,blockers:c,blockersExpanded:p,onOpenBlocker:e.onOpenBlocker,onApply:S.apply,worktree:h,onOpenEnvCheck:e.onOpenEnvCheck}):r.phase==="error"?(0,B.jsx)(cN,{error:r.error,onRetry:r.reload}):(0,B.jsx)("div",{"data-testid":"detail-loading",style:_n,children:t("detail.loading")})]})}function lN(e){let t=b(),n=e.refreshing?t("detail.refreshing"):t("detail.refresh");return(0,B.jsx)("button",{type:"button","data-testid":"detail-refresh","data-hover":"soft",disabled:e.disabled||e.refreshing,"aria-label":n,title:n,onClick:e.onRefresh,style:e.refreshing?{...Va,opacity:.5}:Va,children:(0,B.jsx)(Dl,{})})}function iN(e){let t=b(),{detail:n,backRef:a}=e,o=n?.url??null,l=a===null?t("detail.back"):t("detail.backTo",{ref:a}),i=a===null?t("detail.backHint"):t("detail.backToTitle",{ref:a});return(0,B.jsxs)("header",{style:GT,children:[(0,B.jsxs)("button",{type:"button","data-testid":"detail-back","data-hover":"soft",title:i,onClick:e.onBack,style:Jp,children:[(0,B.jsx)(vc,{}),(0,B.jsx)("span",{style:VT,children:l})]}),o===null?(0,B.jsx)("span",{"data-testid":"detail-ref",title:e.refText,style:$p,children:e.refText}):(0,B.jsx)(An,{"data-testid":"detail-ref","data-hover":"link",href:o,title:t("detail.openInBrowser",{url:o}),style:WT,children:e.refText}),n===null?null:(0,B.jsx)("span",{"data-testid":"detail-backend",style:xn,children:Vt(n.backend,t)}),(0,B.jsx)("span",{style:{flex:1}}),e.children]})}function rN(e){let t=b(),{detail:n,deletion:a}=e,o={detail:n,busy:e.busy,onApply:e.onApply};return(0,B.jsxs)("div",{"data-testid":"detail-content","aria-busy":e.busy,style:em,children:[e.blockersExpanded&&e.blockers.length>0?(0,B.jsx)(gR,{items:e.blockers,onOpen:e.onOpenBlocker}):null,a.confirming?(0,B.jsx)(PR,{refText:n.ref,title:n.title,backendLabel:Vt(n.backend,t),deleting:a.deleting,error:a.error,onCancel:a.cancel,onConfirm:a.confirm}):null,(0,B.jsx)(Fc,{copy:e.copy,url:n.url}),(0,B.jsx)(ou,{worktree:e.worktree,onOpenEnvCheck:e.onOpenEnvCheck}),(0,B.jsx)(Ll,{state:e.copyState,onDismiss:e.onDismissCopy}),(0,B.jsx)(sN,{detail:n}),(0,B.jsx)(_0,{...o,options:e.options}),e.mutationError===null?null:(0,B.jsx)("div",{role:"alert","data-testid":"detail-error",style:Uc,children:Wt(e.mutationError,t)}),(0,B.jsx)(H0,{detail:n})]})}var bm={whiteSpace:"nowrap"};function sN(e){let t=b(),{detail:n}=e;return(0,B.jsxs)("div",{style:$i,children:[(0,B.jsx)("h2",{"data-testid":"detail-title",title:n.title,style:qT,children:n.title}),(0,B.jsxs)("div",{"data-testid":"detail-meta",style:vR,children:[(0,B.jsxs)("span",{"data-testid":"detail-state",style:SR[n.state],children:[(0,B.jsx)("span",{style:_l,"aria-hidden":"true"}),n.state==="open"?t("status.open"):t("status.closed")]}),(0,B.jsxs)("span",{style:bm,children:[n.author===null?null:(0,B.jsxs)("span",{style:bR,title:Ga(n.author,t),children:[ct(n.author)," "]}),t("detail.createdAt",{time:Il(n.createdAt)})," \\xB7"]}),(0,B.jsxs)("span",{style:bm,children:[t("detail.updatedAt",{time:Il(n.updatedAt)})," \\xB7"]}),(0,B.jsx)("span",{style:bm,children:t("detail.commentCount",{n:n.comments.length})})]})]})}function cN(e){let t=b();return(0,B.jsx)("div",{style:em,children:(0,B.jsxs)("div",{role:"alert","data-testid":"detail-load-error",style:vo,children:[(0,B.jsx)("div",{children:e.error===null?t("detail.loadFailed"):Wt(e.error,t)}),(0,B.jsx)("button",{type:"button","data-testid":"detail-retry","data-hover":"soft",onClick:e.onRetry,style:{...ie,marginTop:6},children:t("common.retry")})]})})}var St=T(P(),1);function J0(e,t,n){return t==="none"?e==="gitlab"?{available:!1,hint:n("tickets.layout.unavailableGitlab")}:{available:!1,hint:n("tickets.layout.unavailable")}:t==="convention"?e==="gitea"?{available:!0,hint:n("tickets.layout.giteaHint")}:{available:!0,hint:n("tickets.layout.conventionHint")}:e==="gitlab"?{available:!0,hint:n("tickets.layout.gitlabHint")}:{available:!0,hint:n("tickets.layout.nativeHint")}}var CH=T(P(),1);var km=T(x(),1);function eC(e){let t=b();return e.preference.layout==="hierarchy"&&e.layout!=="hierarchy"?(0,km.jsx)("div",{"data-testid":"hierarchy-fallback",style:$0,children:t("tickets.layout.fallback")}):e.layout==="hierarchy"&&e.snapshot.total>e.snapshot.loaded?(0,km.jsx)("div",{"data-testid":"hierarchy-coverage",style:$0,children:t("tickets.layout.coverage",{loaded:e.snapshot.loaded,total:e.snapshot.total})}):null}var $0={color:u.secondary,fontSize:12,lineHeight:"18px",padding:"0 12px 6px"};var NH=T(P(),1);var AH=T(P(),1);var Em=T(x(),1);function tC(e){return(0,Em.jsx)("div",{role:"group","aria-label":e.label,style:uN,children:e.children})}function nr(e){let t=e.disabled===!0,n="pressed"in e?e.pressed:void 0,a="expanded"in e?e.expanded:void 0;return(0,Em.jsx)("button",{ref:e.ref,type:"button","data-testid":e.testId,"aria-pressed":n,"aria-expanded":a,"aria-disabled":t?"true":void 0,"data-disabled":t?"true":void 0,"data-hover":t?void 0:"soft",title:e.label,"aria-label":e.label,onClick:()=>{t||e.onClick()},style:{...dN,...n===!0||a===!0?fN:void 0,...t?pN:void 0},children:e.children})}var uN={display:"inline-flex",alignItems:"center",gap:1,padding:1,border:`1px solid ${u.border}`,borderRadius:6,background:u.track,flex:"none"},dN={display:"inline-flex",alignItems:"center",justifyContent:"center",width:26,height:22,padding:0,border:"none",borderRadius:4,background:"transparent",color:u.tertiary,cursor:"pointer",font:"inherit"},fN={color:u.text,background:u.surfaceRaised,boxShadow:"0 1px 2px rgba(0, 0, 0, 0.12), 0 0 0 0.5px rgba(0, 0, 0, 0.08)"},pN={opacity:.45,cursor:"default"};var na=T(x(),1);function nC(e){let t=b();return(0,na.jsxs)(na.Fragment,{children:[(0,na.jsx)(nr,{testId:"layout-flat",pressed:e.layout==="flat",label:t("tickets.layout.flatHint"),onClick:()=>{e.onLayout("flat")},children:(0,na.jsx)(lE,{})}),(0,na.jsx)(nr,{testId:"layout-hierarchy",pressed:e.layout==="hierarchy",label:e.hierarchy.hint,disabled:!e.hierarchy.available,onClick:()=>{e.onLayout("hierarchy")},children:(0,na.jsx)(iE,{})})]})}var Ne=T(P(),1);var zl=T(P(),1),iC=T(ur(),1);function aC(e,t,n){let a=e.top+e.height+6,o=e.top-6-t.height,l=n.height-8,i,r;a+t.height<=l?(i=a,r="below"):o>=8?(i=o,r="above"):(i=8,r="below");let s=n.width-8-t.width,c=s<=8?8:Math.max(8,Math.min(e.left,s));return{top:i,left:c,side:r}}var H=T(x(),1);function rC(e){let t=b(),n=zl.useRef(null),[a,o]=zl.useState(null);zl.useLayoutEffect(()=>{let c=n.current;if(c===null)return;let d=c.getBoundingClientRect();o(aC(e.anchor,{width:d.width,height:d.height},{width:window.innerWidth,height:window.innerHeight}))},[e.anchor,e.ticket.ref,e.ticket.updatedAt]);let{ticket:l}=e,i=l.labels.filter(c=>c!==l.category),r=l.parent,s=r!==void 0&&!e.rows.some(c=>c.ticket.ref===r);return(0,iC.createPortal)((0,H.jsxs)("div",{ref:n,"data-testid":"ticket-hover-card","aria-hidden":"true",style:{...n0,top:a?.top??0,left:a?.left??0,visibility:a===null?"hidden":"visible"},onPointerEnter:e.onPointerEnter,onPointerLeave:e.onPointerLeave,children:[(0,H.jsxs)("div",{style:a0,children:[(0,H.jsx)("span",{"data-testid":"hover-ref",style:o0,children:l.number===null?l.ref:`#${String(l.number)}`}),(0,H.jsxs)("span",{style:sc[l.status],children:[(0,H.jsx)("span",{style:_l}),t(jc[l.status])]}),l.category===null?null:(0,H.jsx)("span",{style:cc[l.category],children:l.category})]}),(0,H.jsx)("div",{style:l0,children:l.title}),l.excerpt===void 0?null:(0,H.jsx)("div",{"data-testid":"hover-excerpt",style:i0,children:l.excerpt}),(0,H.jsxs)("div",{style:r0,children:[i.length===0?null:(0,H.jsxs)(H.Fragment,{children:[(0,H.jsx)("span",{style:ea,children:t("tickets.hover.labels")}),(0,H.jsx)("span",{style:s0,children:i.map(c=>(0,H.jsx)("span",{"data-testid":"hover-label",style:Ro,children:c},c))})]}),l.author===null?null:(0,H.jsxs)(H.Fragment,{children:[(0,H.jsx)("span",{style:ea,children:t("tickets.row.author")}),(0,H.jsx)("span",{style:Co,children:(0,H.jsx)(oC,{user:l.author,role:"creator",testId:"hover-author-avatar"})})]}),l.assignees.length===0?null:(0,H.jsxs)(H.Fragment,{children:[(0,H.jsx)("span",{style:ea,children:t("tickets.row.assignees")}),(0,H.jsx)("span",{style:c0,children:l.assignees.map(c=>(0,H.jsx)(oC,{user:c,role:"assignee",testId:"hover-assignee-avatar"},c.login))})]}),(0,H.jsx)("span",{style:ea,children:t("tickets.hover.created")}),(0,H.jsx)("span",{style:Co,children:lC(l.createdAt,e.now,t)}),(0,H.jsx)("span",{style:ea,children:t("tickets.hover.updated")}),(0,H.jsx)("span",{style:Co,children:lC(l.updatedAt,e.now,t)}),l.commentCount===void 0||l.commentCount===0?null:(0,H.jsxs)(H.Fragment,{children:[(0,H.jsx)("span",{style:ea,children:t("tickets.hover.commentsLabel")}),(0,H.jsx)("span",{"data-testid":"hover-comments",style:Co,children:String(l.commentCount)})]}),l.openBlockers===0?null:(0,H.jsxs)(H.Fragment,{children:[(0,H.jsx)("span",{style:ea,children:t("tickets.hover.blockedLabel")}),(0,H.jsx)("span",{style:Co,children:l.blockedBy===void 0||l.blockedBy.length===0?t("tickets.hover.blocked",{count:l.openBlockers}):t("tickets.hover.blockedRefs",{count:l.openBlockers,refs:l.blockedBy.join(t("tickets.row.assigneesSeparator"))})})]}),r===void 0?null:(0,H.jsxs)(H.Fragment,{children:[(0,H.jsx)("span",{style:ea,children:t("tickets.hover.parentLabel")}),(0,H.jsx)("span",{style:Co,children:s?t("tickets.hover.parentOutside",{parent:r}):r})]})]}),(0,H.jsx)("div",{style:p0,children:t("tickets.hover.openHint")})]}),document.body)}function oC(e){return(0,H.jsxs)("span",{style:u0,children:[(0,H.jsx)(an,{user:e.user,role:e.role,size:16,testId:e.testId}),(0,H.jsx)("span",{style:d0,children:ct(e.user)}),e.user.displayName===null?null:(0,H.jsxs)("span",{style:f0,children:["@",e.user.login]})]})}function lC(e,t,n){let a=Ln(e,t,n),o=Il(e);return a===""?o:`${o}${n("tickets.row.timeSeparator")}${a}`}var N=T(x(),1),Tm=40,mN=3,yN=2,gN=350,hN=120;function aa(e){e.current!==null&&(window.clearTimeout(e.current),e.current=null)}function cC(e){let[t,n]=Ne.useState(null),a=Ne.useRef(null),o=Ne.useRef(null),l=Ne.useRef(null),i=Ne.useRef(null),r=Ne.useCallback(()=>{aa(o),aa(l),i.current=null,n(null)},[]),s=Ne.useCallback(()=>{aa(l),l.current=window.setTimeout(()=>{l.current=null,i.current=null,n(null)},hN)},[]),c=Ne.useCallback((R,g)=>{aa(o),aa(l),i.current!==null&&i.current!==R&&(i.current=null,n(null)),o.current=window.setTimeout(()=>{o.current=null,i.current=R,n({ref:R,anchor:g})},gN)},[]),d=Ne.useCallback(R=>{aa(o),i.current===R&&s()},[s]),m=Ne.useCallback(()=>{aa(l)},[]),f=Ne.useCallback(()=>{s()},[s]);Ne.useEffect(()=>()=>{aa(o),aa(l)},[]);let p=t!==null;if(Ne.useEffect(()=>{if(!p)return;let R=a.current,g=()=>{r()},y=()=>{r()},h=O=>{O.key==="Escape"&&r()},v=()=>{r()},C=()=>{r()};return R?.addEventListener("scroll",g,{passive:!0}),window.addEventListener("resize",y),window.addEventListener("blur",C),document.addEventListener("keydown",h),document.addEventListener("pointerdown",v),()=>{R?.removeEventListener("scroll",g),window.removeEventListener("resize",y),window.removeEventListener("blur",C),document.removeEventListener("keydown",h),document.removeEventListener("pointerdown",v)}},[p,r]),Ne.useEffect(()=>{t!==null&&(e.rows.some(R=>R.ticket.ref===t.ref)||r())},[e.rows,t,r]),e.rows.length===0)return(0,N.jsx)("div",{"data-testid":"empty",style:_n,children:e.emptyText});let S=e.layout==="hierarchy"&&e.rows.some(R=>R.hasChildren),E=t===null?void 0:e.rows.find(R=>R.ticket.ref===t.ref);return(0,N.jsxs)(N.Fragment,{children:[(0,N.jsx)("div",{ref:a,role:"list","data-testid":"ticket-list",style:ik,children:e.rows.map(R=>(0,N.jsx)(vN,{row:R,layout:e.layout,reserveCollapseSlot:S&&(R.hasChildren||R.depth>0),copied:R.ticket.ref===e.copied&&R.ticket.skillAction!=="none",focused:R.ticket.ref===e.focused,now:e.now,rowFields:e.rowFields,backend:e.backend,workspaceRoot:e.workspaceRoot,client:e.client,onOpenEnvCheck:e.onOpenEnvCheck,onPick:e.onPick,onSkillAction:e.onSkillAction,onManualSkill:e.onManualSkill,onToggleCollapse:e.onToggleCollapse,onHoverStart:c,onHoverEnd:d},R.ticket.ref))}),t===null||E===void 0?null:(0,N.jsx)(rC,{ticket:E.ticket,rows:e.rows,anchor:t.anchor,now:e.now,onPointerEnter:m,onPointerLeave:f},E.ticket.ref)]})}var SN=12,vN=Ne.memo(function(t){let{ticket:n}=t.row,a=b(),o=_N(n),l=Xc(n.url??null),i=nu(t.client,t.workspaceRoot,n),r=tu(n,t.backend,t.workspaceRoot,a),s=t.layout==="hierarchy",c=s?t.row.depth*SN:0;return(0,N.jsxs)("div",{role:"listitem","data-testid":"ticket-row-item","data-depth":t.row.depth,"data-parent-outside":s&&t.row.parentOutsideView?"true":void 0,style:c===0?void 0:{paddingLeft:c},children:[(0,N.jsxs)("div",{"data-hover":"card",onClick:()=>{t.onPick(n)},style:{...rk,...t.focused?sk:void 0},children:[t.reserveCollapseSlot?(0,N.jsxs)("div",{style:e0,children:[(0,N.jsx)(kN,{row:t.row,onToggle:()=>{t.onToggleCollapse(n.ref)}}),(0,N.jsx)(sC,{ticket:n,display:o,focused:t.focused,now:t.now,rowFields:t.rowFields,row:t.row,hierarchy:s,onHoverStart:t.onHoverStart,onHoverEnd:t.onHoverEnd,copy:l.copy,onCopy:l.onCopy,onOpen:()=>{t.onPick(n)}})]}):(0,N.jsx)(sC,{ticket:n,display:o,focused:t.focused,now:t.now,rowFields:t.rowFields,row:t.row,hierarchy:s,onHoverStart:t.onHoverStart,onHoverEnd:t.onHoverEnd,copy:l.copy,onCopy:l.onCopy,onOpen:()=>{t.onPick(n)}}),(0,N.jsxs)("div",{style:EN,children:[(0,N.jsx)(Ic,{ticket:n,copied:t.copied,onSkillAction:t.onSkillAction,style:pk}),n.state==="open"?(0,N.jsx)(kc,{refText:n.ref,onPick:d=>t.onManualSkill(n,d)}):null,(0,N.jsx)(au,{availability:r,busy:i.busy,startingSession:i.herdr==="starting",onClick:i.create,compact:!0})]})]}),(0,N.jsx)(ou,{worktree:i,onOpenEnvCheck:t.onOpenEnvCheck,compact:!0}),(0,N.jsx)(Fc,{copy:l.copy,url:n.url??null,errorTestId:"ticket-copy-error",inputTestId:"ticket-link"})]})});function sC(e){return(0,N.jsxs)("div",{"data-testid":"ticket-row-content",style:ck,onPointerEnter:t=>{if(t.pointerType==="touch")return;let a=(t.currentTarget.closest(\'[data-hover="card"]\')??t.currentTarget).getBoundingClientRect();e.onHoverStart(e.ticket.ref,{top:a.top,left:a.left,width:a.width,height:a.height})},onPointerLeave:t=>{t.pointerType!=="touch"&&e.onHoverEnd(e.ticket.ref)},children:[(0,N.jsxs)("span",{style:uk,children:[(0,N.jsx)(bN,{ticket:e.ticket,display:e.display,copy:e.copy,onCopy:e.onCopy}),(0,N.jsx)("span",{role:"button",tabIndex:0,"data-testid":"ticket-row","data-ref":e.ticket.ref,"data-focused":e.focused?"true":void 0,style:dk,onKeyDown:t=>{t.key!=="Enter"&&t.key!==" "||(t.preventDefault(),e.onOpen())},children:e.ticket.title})]}),(0,N.jsx)(TN,{ticket:e.ticket,now:e.now,rowFields:e.rowFields,row:e.row,hierarchy:e.hierarchy})]})}function bN(e){let t=b(),n=e.ticket.url;if(n===void 0)return(0,N.jsx)("span",{"data-testid":"ticket-ref",style:xp,...e.display.full===void 0?{}:{title:e.display.full},children:e.display.text});let a=e.copy.status==="copied";return(0,N.jsxs)(N.Fragment,{children:[(0,N.jsx)("button",{type:"button","data-testid":"ticket-ref","data-ref":e.ticket.ref,"data-hover":a?void 0:"ref","aria-label":a?t("tickets.refCopiedNotice",{ref:e.ticket.ref}):t("tickets.refCopyLabel",{ref:e.ticket.ref}),title:a?t("common.copied"):t("tickets.refCopyHint",{url:n}),style:a?{..._p,color:u.success}:_p,onClick:o=>{o.stopPropagation(),e.onCopy()},children:a?t("common.copied"):e.display.text}),(0,N.jsx)("span",{role:"status","data-testid":"ticket-ref-copied",style:Kc,children:a?t("tickets.refCopiedNotice",{ref:e.ticket.ref}):""})]})}function kN(e){let t=b();if(!e.row.hasChildren)return(0,N.jsx)("span",{"data-testid":"ticket-collapse-spacer","aria-hidden":"true",style:$R});let n=e.row.expanded?t("tickets.collapse"):t("tickets.expand");return(0,N.jsx)("button",{type:"button","data-testid":"ticket-collapse","data-ref":e.row.ticket.ref,"data-expanded":e.row.expanded?"true":"false","aria-expanded":e.row.expanded,"aria-label":n,title:n,style:JR,onClick:a=>{a.stopPropagation(),e.onToggle()},children:e.row.expanded?"\\u25BE":"\\u25B8"})}var EN={display:"flex",flexDirection:"column",alignItems:"flex-end",gap:4,flex:"none"};function TN(e){let t=b(),{ticket:n}=e,a=n.labels.filter(m=>m!==n.category),{shown:o,hidden:l}=xN(a,mN),i=n.parent,r=i===void 0?void 0:uC(i),s=e.rowFields.showAssignees&&n.assignees.length>0,c=e.rowFields.showAuthor&&n.author!==null,d=s&&c;return(0,N.jsxs)("span",{style:UR,children:[(0,N.jsxs)("span",{style:sc[n.status],children:[(0,N.jsx)("span",{style:_l}),t(jc[n.status])]}),n.category===null?null:(0,N.jsx)("span",{style:cc[n.category],children:n.category}),e.hierarchy&&e.row.hasChildren?(0,N.jsx)("span",{"data-testid":"ticket-children",style:Ro,children:t("tickets.childCount",{count:e.row.descendantCount})}):null,e.hierarchy&&e.row.parentOutsideView&&r!==void 0?(0,N.jsx)("span",{"data-testid":"ticket-parent",style:t0,title:`${r.full??r.text} \\xB7 ${t("tickets.parentOutsideHint")}`,children:t("tickets.parentOutside",{parent:r.text})}):null,o.map(m=>(0,N.jsx)("span",{"data-testid":"ticket-label",style:Ro,children:m},m)),l>0?(0,N.jsxs)("span",{"data-testid":"ticket-label-more",style:Ro,children:["+",String(l)]}):null,s?(0,N.jsx)(RN,{assignees:n.assignees,showRole:d}):null,c&&n.author!==null?(0,N.jsx)(CN,{author:n.author,showRole:d}):null,(0,N.jsx)(wN,{createdAt:n.createdAt,updatedAt:n.updatedAt,now:e.now,fields:e.rowFields,authorShown:c})]})}function RN(e){let t=b(),n=t("tickets.row.assigneesSeparator"),a=e.assignees.map(i=>ct(i)).join(n),o=e.assignees.slice(0,yN),l=e.assignees.length-o.length;return(0,N.jsxs)("span",{role:"group","data-testid":"ticket-assignees","aria-label":t("tickets.row.assigneesLabel",{names:a}),style:qR,children:[e.showRole?(0,N.jsx)("span",{"data-testid":"ticket-assignee-role","aria-hidden":"true",style:sm,children:t("tickets.row.assignees")}):null,o.map(i=>(0,N.jsxs)("span",{style:cm,children:[(0,N.jsx)(an,{user:i,role:"assignee",size:16,testId:"ticket-assignee-avatar"}),(0,N.jsx)("span",{"data-testid":"ticket-assignee",style:um,children:ct(i)})]},i.login)),l>0?(0,N.jsxs)("span",{"data-testid":"ticket-assignee-more",style:jR,children:["+",String(l)]}):null]})}function CN(e){let t=b(),{author:n}=e,a=ct(n);return(0,N.jsxs)("span",{"data-testid":"ticket-author-group",style:VR,children:[e.showRole?(0,N.jsx)("span",{"data-testid":"ticket-author-role","aria-hidden":"true",style:sm,children:t("tickets.row.author")}):null,(0,N.jsxs)("span",{style:cm,children:[(0,N.jsx)(an,{user:n,role:"creator",size:16,testId:"ticket-avatar"}),(0,N.jsx)("span",{"data-testid":"ticket-author",style:um,children:a})]})]})}function wN(e){let t=b(),n=e.fields.showCreatedAt?Ln(e.createdAt,e.now,t):"",a=e.fields.showUpdatedAt?Ln(e.updatedAt,e.now,t):"",o=[];if(n.length>0){let l=!e.fields.showUpdatedAt&&e.authorShown;o.push(l?n:t("tickets.row.created",{age:n}))}return a.length>0&&o.push(t("tickets.row.updated",{age:a})),o.length===0?null:(0,N.jsx)("span",{"data-testid":"ticket-age",style:WR,children:o.join(t("tickets.row.timeSeparator"))})}function xN(e,t){let n=i=>Sb.includes(i),a=new Set,o=i=>{for(let[r,s]of e.entries()){if(a.size>=t)return;i(s)&&a.add(r)}};o(n),o(i=>!n(i));let l=e.filter((i,r)=>a.has(r));return{shown:l,hidden:e.length-l.length}}function _N(e){return e.number!==null?{text:`#${String(e.number)}`}:uC(e.ref)}function uC(e){if(e.length<=Tm)return{text:e};let t=Math.ceil((Tm-1)/2),n=Tm-1-t;return{text:`${e.slice(0,t)}\\u2026${e.slice(e.length-n)}`,full:e}}var at=T(P(),1);var dC={display:"inline-flex",alignItems:"center",justifyContent:"center",boxSizing:"border-box",height:26,border:`1px solid ${u.border}`,borderRadius:6,padding:"0 6px",color:u.secondary,background:u.surfaceRaised,cursor:"pointer",font:"inherit"},fC={display:"inline-flex",flex:"none"},pC={display:"inline-flex",flex:"none",width:260,maxWidth:"100%"},mC={boxSizing:"border-box",display:"flex",alignItems:"center",gap:5,height:26,width:"100%",padding:"0 2px 0 6px",border:`1px solid ${u.border}`,borderRadius:6,background:u.surfaceRaised,minWidth:0,transition:"border-color 120ms ease"},yC={borderColor:u.accent,boxShadow:`0 0 0 1px ${u.accent}`},gC={display:"inline-flex",alignItems:"center",color:u.tertiary,flex:"none"},hC={flex:1,minWidth:0,padding:0,border:"none",background:"transparent",color:u.text,font:"inherit",fontSize:12,lineHeight:"18px",outline:"none"},SC={display:"inline-flex",alignItems:"center",justifyContent:"center",width:16,height:16,padding:0,border:"none",borderRadius:4,background:"transparent",color:u.tertiary,cursor:"pointer",flex:"none"};var on=T(x(),1);function vC(e){let t=b(),[n,a]=at.useState(!1),o=at.useRef(null),l=at.useRef(null),i=at.useRef(null),r=at.useRef(!1),s=at.useCallback(()=>{e.onKeyword(""),r.current=!0,e.onOpenChange(!1)},[e.onKeyword,e.onOpenChange]);at.useEffect(()=>{if(!e.open)return;let d=i.current;d?.focus(),d?.select()},[e.open]),at.useEffect(()=>{e.open||!r.current||(r.current=!1,l.current?.focus())},[e.open]),at.useEffect(()=>{e.onOpenChange(!1)},[e.workspaceRoot]),at.useEffect(()=>{if(!e.open)return;let d=f=>{o.current?.contains(f.target)!==!0&&s()},m=f=>{f.isComposing||f.key!=="Escape"||f.altKey||f.ctrlKey||f.metaKey||f.shiftKey||(f.preventDefault(),s())};return document.addEventListener("pointerdown",d),document.addEventListener("keydown",m),()=>{document.removeEventListener("pointerdown",d),document.removeEventListener("keydown",m)}},[e.open,s]);let c=at.useRef(e.onOpenChange);return c.current=e.onOpenChange,at.useEffect(()=>{let d=m=>{if(m.altKey||m.shiftKey||!m.metaKey&&!m.ctrlKey||m.key.toLowerCase()!=="f")return;m.preventDefault(),c.current(!0);let f=i.current;f?.focus(),f?.select()};return window.addEventListener("keydown",d,!0),()=>{window.removeEventListener("keydown",d,!0)}},[]),(0,on.jsx)("div",{ref:o,style:e.open?pC:fC,children:e.open?(0,on.jsxs)("div",{style:{...mC,...n?yC:void 0},children:[(0,on.jsx)("span",{style:gC,children:(0,on.jsx)(Bp,{})}),(0,on.jsx)("input",{ref:i,type:"text",role:"searchbox","data-testid":"ticket-search","aria-label":t("tickets.search.label"),placeholder:t("tickets.search.placeholder"),value:e.keyword,onChange:d=>{e.onKeyword(d.target.value)},onFocus:()=>{a(!0)},onBlur:()=>{a(!1)},style:hC}),e.keyword===""?null:(0,on.jsx)("button",{type:"button","data-testid":"ticket-search-clear","aria-label":t("tickets.search.clear"),title:t("tickets.search.clear"),"data-hover":"soft",onClick:()=>{e.onKeyword(""),i.current?.focus()},style:SC,children:(0,on.jsx)(bc,{})})]}):(0,on.jsx)("button",{ref:l,type:"button","data-testid":"ticket-search-trigger","data-hover":"soft","aria-label":t("tickets.search.label"),title:t("tickets.search.label"),onClick:()=>{e.onOpenChange(!0)},style:dC,children:(0,on.jsx)(Bp,{})})})}function bC(e,t,n){if(t==="flat")return e.map(d=>({ticket:d,depth:0,hasChildren:!1,expanded:!0,parentOutsideView:!1,descendantCount:0}));let a=new Map(e.map(d=>[d.ref,d])),o=new Map;for(let d of e)d.parent!==void 0&&o.set(d.ref,d.parent);let l=LN(e,a,o),i=[],r=new Map;for(let d of e){let m=o.get(d.ref);if(m===void 0||m===d.ref||l.has(d.ref)||!a.has(m)){i.push(d);continue}let f=r.get(m);f===void 0?r.set(m,[d]):f.push(d)}let s=[],c=(d,m)=>{let f=r.get(d.ref)??[],p=!n.has(d.ref),S=o.get(d.ref);if(s.push({ticket:d,depth:m,hasChildren:f.length>0,expanded:f.length===0?!0:p,parentOutsideView:S!==void 0&&S!==d.ref&&!l.has(d.ref)&&!a.has(S),descendantCount:EC(d.ref,r)}),!!p)for(let E of f)c(E,m+1)};for(let d of i)c(d,0);return s}function AN(e,t){if(t==null)return[];let n=new Map(e.map(r=>[r.ref,r])),a=n.get(t);if(a===void 0)return[];let o=[],l=new Set([t]),i=a.parent;for(;i!==void 0&&n.has(i)&&!l.has(i);)l.add(i),o.push(i),i=n.get(i)?.parent;return o}function kC(e,t,n){let a=AN(e,n),o;for(let l of a)t.has(l)&&(o??=new Set(t),o.delete(l));return o??t}function LN(e,t,n){let a=new Set;for(let o of e){let l=new Map,i=[],r=o.ref;for(;r!==void 0&&t.has(r);){let s=l.get(r);if(s!==void 0){for(let c=s;c<i.length;c+=1){let d=i[c];d!==void 0&&a.add(d)}break}l.set(r,i.length),i.push(r),r=n.get(r)}}return a}function EC(e,t){let n=0;for(let a of t.get(e)??[])n+=1+EC(a.ref,t);return n}function CC(e){let t=0,n=0,a=0,o=0;for(let l of e)l.status==="ready"?t+=1:l.status==="blocked"?n+=1:l.status==="closed"?o+=1:a+=1;return{ready:t,blocked:n,open:a,closed:o}}function wC(e){let t=e.ready+e.blocked+e.open+e.closed;return{all:t,open:t-e.closed,closed:e.closed,blocked:e.blocked,ready:e.ready}}function ON(e,t){switch(t){case"all":return[...e];case"open":return e.filter(n=>n.state==="open");case"closed":return e.filter(n=>n.status==="closed");case"blocked":return e.filter(n=>n.status==="blocked");case"ready":return e.filter(n=>n.status==="ready")}}function xC(e,t){let n=ON(e,t.filter);return{visible:BN(DN(NN(n,t.viewer,t.people),t.keyword),t.sortKey,t.direction),counts:YN(n,t.viewer)}}function NN(e,t,n){if(t===null||!n.assignedToMe&&!n.createdByMe)return[...e];let a=t.toLowerCase();return e.filter(o=>n.assignedToMe&&_C(o,a)?!0:n.createdByMe&&AC(o,a))}function DN(e,t){let n=t.trim().toLowerCase();return n===""?[...e]:e.filter(a=>MN(a,n))}function MN(e,t){let n=[e.title,e.ref,...e.labels];return e.number!==null&&n.push(`#${String(e.number)}`),e.excerpt!==void 0&&n.push(e.excerpt),n.join(`\n`).toLowerCase().includes(t)}function YN(e,t){if(t===null)return{assignedToMe:0,createdByMe:0};let n=t.toLowerCase(),a=0,o=0;for(let l of e)_C(l,n)&&(a+=1),AC(l,n)&&(o+=1);return{assignedToMe:a,createdByMe:o}}function _C(e,t){return e.assignees.some(n=>n.login.toLowerCase()===t)}function AC(e,t){return e.author===null?!1:e.author.login.toLowerCase()===t}function BN(e,t,n){let a=n==="asc"?1:-1;return[...e].sort((o,l)=>t==="number"?OC(o,l,a):t==="status"?HN(o,l,a):a*IN(o,l,t))}function LC(e){return e==="title"||e==="status"?"asc":"desc"}function OC(e,t,n){let a=TC(e)-TC(t);return a!==0?a:e.number!==null&&t.number!==null?n*(e.number-t.number):n*e.ref.localeCompare(t.ref,"en")}function TC(e){return e.number===null?1:0}var RC={ready:0,blocked:1,open:2,closed:3};function HN(e,t,n){let a=RC[e.status]-RC[t.status];return a!==0?n*a:OC(e,t,n)}function IN(e,t,n){switch(n){case"title":return e.title.localeCompare(t.title,"zh-Hans");case"created":return iu(e.createdAt)-iu(t.createdAt);case"updated":return iu(e.updatedAt)-iu(t.updatedAt)}}function iu(e){let t=Date.parse(e);return Number.isNaN(t)?0:t}var wo=T(P(),1);var Nn=T(x(),1),zN=[{field:"showAssignees",testId:"display-assignees",messageId:"tickets.row.assignees"},{field:"showAuthor",testId:"display-author",messageId:"tickets.row.author"},{field:"showCreatedAt",testId:"display-created",messageId:"tickets.row.createdAt"},{field:"showUpdatedAt",testId:"display-updated",messageId:"tickets.row.updatedAt"}];function NC(e){let t=b(),[n,a]=wo.useState(!1),o=wo.useRef(null),l=wo.useRef(null);return wo.useEffect(()=>{if(!n)return;let i=s=>{o.current?.contains(s.target)!==!0&&a(!1)},r=s=>{s.key==="Escape"&&(a(!1),l.current?.focus())};return document.addEventListener("pointerdown",i),document.addEventListener("keydown",r),()=>{document.removeEventListener("pointerdown",i),document.removeEventListener("keydown",r)}},[n]),(0,Nn.jsxs)("div",{ref:o,style:FR,children:[(0,Nn.jsx)(nr,{ref:l,testId:"display-settings",label:t("tickets.row.trigger"),expanded:n,onClick:()=>{a(i=>!i)},children:(0,Nn.jsx)(oE,{})}),n?(0,Nn.jsx)("div",{role:"group","data-testid":"display-menu","aria-label":t("tickets.row.trigger"),style:XR,children:zN.filter(i=>i.field!=="showAssignees"||e.assigneesAvailable).map(i=>(0,Nn.jsx)(PN,{testId:i.testId,label:t(i.messageId),pressed:e.fields[i.field],onToggle:()=>{e.onToggleField(i.field)}},i.field))}):null]})}function PN(e){return(0,Nn.jsxs)("button",{type:"button","data-testid":e.testId,"data-hover":"soft","aria-pressed":e.pressed,onClick:e.onToggle,style:QR,children:[e.label,(0,Nn.jsx)("span",{"aria-hidden":"true",style:e.pressed?dm:ZR,children:(0,Nn.jsx)(On,{})})]})}var Dn=T(P(),1);var UN={showAuthor:!0,showCreatedAt:!0,showUpdatedAt:!1,showAssignees:!1},ln={filter:"open",sortKey:"status",direction:"asc",assignedToMe:!1,createdByMe:!1,layout:"flat",...UN},MC="view-preferences",YC=1,DC=50,KN={all:!0,open:!0,closed:!0,blocked:!0,ready:!0},GN={updated:!0,created:!0,number:!0,title:!0,status:!0},VN={asc:!0,desc:!0},WN={flat:!0,hierarchy:!0},Rm=Promise.resolve();function qN(e,t){if(e===null||t===void 0)return;if(t.startsWith(pb))return t.split(":").slice(0,2).join(":");if(e.backend==="markdown")return t;let n=e.repositoryHost===null?"":`@${e.repositoryHost}`;return`${e.backend}${n}/${e.repository}`}async function jN(e,t,n){if(e===void 0||t===void 0)return ln;let a=await BC(e),o=a[t]??(n===void 0?void 0:a[n]);return o===void 0?ln:{filter:o.filter,sortKey:o.sortKey,direction:o.direction,assignedToMe:o.assignedToMe,createdByMe:o.createdByMe,layout:o.layout,showAuthor:o.showAuthor,showCreatedAt:o.showCreatedAt,showUpdatedAt:o.showUpdatedAt,showAssignees:o.showAssignees}}function FN(e,t,n,a=Date.now){return e===void 0||t===void 0?Promise.resolve():(Rm=Rm.then(async()=>{let i={...await BC(e)};i[t]={filter:n.filter,sortKey:n.sortKey,direction:n.direction,assignedToMe:n.assignedToMe,createdByMe:n.createdByMe,layout:n.layout,showAuthor:n.showAuthor,showCreatedAt:n.showCreatedAt,showUpdatedAt:n.showUpdatedAt,showAssignees:n.showAssignees,savedAt:a()};let r={version:YC,entries:QN(i)};await e.set(MC,JSON.stringify(r))}).catch(()=>{}),Rm)}async function BC(e){let t;try{t=await e.get(MC)}catch{return{}}if(typeof t!="string")return{};let n;try{n=JSON.parse(t)}catch{return{}}if(typeof n!="object"||n===null)return{};if(!("version"in n)||n.version!==YC)return{};if(!("entries"in n)||typeof n.entries!="object"||n.entries===null)return{};let a={};for(let[o,l]of Object.entries(n.entries)){let i=XN(l);i!==null&&(a[o]=i)}return a}function XN(e){if(typeof e!="object"||e===null)return null;let t=e;return!ZN(t.filter)||!JN(t.sortKey)||!$N(t.direction)?null:{filter:t.filter,sortKey:t.sortKey,direction:t.direction,assignedToMe:Pl(t.assignedToMe)?t.assignedToMe:ln.assignedToMe,createdByMe:Pl(t.createdByMe)?t.createdByMe:ln.createdByMe,layout:e2(t.layout)?t.layout:ln.layout,showAuthor:Pl(t.showAuthor)?t.showAuthor:ln.showAuthor,showCreatedAt:Pl(t.showCreatedAt)?t.showCreatedAt:ln.showCreatedAt,showUpdatedAt:Pl(t.showUpdatedAt)?t.showUpdatedAt:ln.showUpdatedAt,showAssignees:Pl(t.showAssignees)?t.showAssignees:ln.showAssignees,savedAt:typeof t.savedAt=="number"?t.savedAt:0}}function QN(e){let t=Object.keys(e);if(t.length<=DC)return e;let n=t.sort((o,l)=>{let i=e[o]?.savedAt??0,r=e[l]?.savedAt??0;return i-r}),a={};for(let o of n.slice(n.length-DC)){let l=e[o];l!==void 0&&(a[o]=l)}return a}function ZN(e){return typeof e=="string"&&Object.hasOwn(KN,e)}function JN(e){return typeof e=="string"&&Object.hasOwn(GN,e)}function $N(e){return typeof e=="string"&&Object.hasOwn(VN,e)}function e2(e){return typeof e=="string"&&Object.hasOwn(WN,e)}function Pl(e){return typeof e=="boolean"}function HC(e,t){let n=Dn.useMemo(t2,[]),a=qN(t,e),[o,l]=Dn.useState(ln),i=Dn.useRef(0);Dn.useEffect(()=>{let c=i.current+1;if(i.current=c,a===void 0||e===void 0){l(ln);return}let d=!0;return jN(n,a,e).then(m=>{!d||i.current!==c||l(m)}),()=>{d=!1}},[n,a,e]);let r=Dn.useCallback(c=>{i.current+=1,l(c),FN(n,a,c)},[n,a]),s=c=>{r({...o,[c]:!o[c]})};return{preference:o,setFilter:c=>{r({...o,filter:c})},toggleSort:c=>{if(c===o.sortKey){r({...o,direction:o.direction==="asc"?"desc":"asc"});return}r({...o,sortKey:c,direction:LC(c)})},togglePerson:s,clearPeople:()=>{r({...o,assignedToMe:!1,createdByMe:!1})},setLayout:c=>{r({...o,layout:c})},toggleRowField:s}}function t2(){let e=$t()?.storage;if(e!==void 0&&!(typeof e.get!="function"||typeof e.set!="function"))return{get:t=>e.get(t),set:(t,n)=>e.set(t,n)}}var A=T(x(),1),n2={...ie,padding:"2px 6px",fontSize:12,color:u.secondary},a2={color:u.error,fontSize:12,maxWidth:160,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"},o2={display:"flex",justifyContent:"center",padding:"6px 12px 10px",flex:"none"};function UC(e){let t=b(),n=e.now??Date.now,{snapshot:a,error:o,refreshError:l,phase:i,refresh:r,refreshFull:s,appending:c,loadMore:d}=e.request,{preference:m,setFilter:f,toggleSort:p,togglePerson:S,clearPeople:E,setLayout:R,toggleRowField:g}=HC(e.workspaceRoot,a),y=Mc(n),h=$c(e.workspaceRoot,e.copy,e.client),[v,C]=St.useState(""),O=a?.tickets??[],w=wC(CC(O)),_=xC(O,{filter:m.filter,sortKey:m.sortKey,direction:m.direction,viewer:a?.viewer??null,people:m,keyword:v}),Q=_.visible,G=i==="loading"||i==="refreshing"||c,Re=l2(e.focusRef,e.onFocusHandled,e.workspaceRoot),ar=Re.ref,xo=a===null?{available:!1,hint:t("tickets.layout.unavailable")}:J0(a.backend,a.hierarchy,t),ia=m.layout==="hierarchy"&&xo.available?"hierarchy":"flat",[sn,ru]=St.useState(new Set),Am=St.useRef(0);St.useEffect(()=>{ru(new Set),C("")},[e.workspaceRoot]),St.useEffect(()=>{Re.ref===null||Am.current===Re.token||O.some(qt=>qt.ref===Re.ref)&&(Am.current=Re.token,ru(qt=>kC(O,qt,Re.ref)))},[Re,O]);let FC=bC(Q,ia,sn),XC=qt=>{ru(QC=>{let or=new Set(QC);return or.has(qt)?or.delete(qt):or.add(qt),or})},Lm=()=>{h.copyPrompt(qt=>P0(t,qt))},Om=()=>{h.copyPrompt(qt=>U0(t,qt))};return(0,A.jsxs)("div",{"data-testid":"tickets-view",style:{display:"flex",flexDirection:"column",flex:1,minHeight:0},children:[(0,A.jsx)(s2,{snapshot:a,now:y,loading:i==="loading",busy:G,notice:Yc(a,l,t),onRefresh:r,onRefreshFull:s}),(0,A.jsx)(u2,{counts:a===null?null:w,filter:m.filter,sortKey:m.sortKey,direction:m.direction,onFilter:f,onSort:p,onNewFeature:Lm,onNewBug:Om}),o!==null?(0,A.jsx)(Rc,{error:o,onOpenEnvCheck:e.onOpenEnvCheck}):null,a!==null?(0,A.jsxs)(A.Fragment,{children:[(0,A.jsx)(y2,{viewer:a.viewer,people:m,counts:_.counts,onToggle:S,onClear:E}),(0,A.jsx)(eC,{snapshot:a,preference:m,layout:ia}),(0,A.jsx)(i2,{snapshot:a,rows:FC,layout:ia,hierarchy:xo,ticketCount:O.length,keyword:v,onKeyword:C,appending:c,copied:h.copied,onManualSkill:h.onManualSkill,focused:ar,now:y,rowFields:m,client:e.client,workspaceRoot:e.workspaceRoot,onOpenEnvCheck:e.onOpenEnvCheck,onLoadMore:d,onNewFeature:Lm,onNewBug:Om,onToggleRowField:g,onPick:e.onOpenTicket,onSkillAction:h.onSkillAction,onToggleCollapse:XC,onLayout:R})]}):i==="loading"?(0,A.jsx)("div",{"data-testid":"loading",style:_n,children:t("common.loadingTickets")}):null,(0,A.jsx)(Ll,{state:h.copyState,onDismiss:h.dismiss})]})}function l2(e,t,n){let[a,o]=St.useState({ref:null,token:0}),l=St.useRef(0);St.useEffect(()=>{e!=null&&(l.current+=1,o({ref:e,token:l.current}),t?.())},[e,t]);let i=St.useRef(n);return St.useEffect(()=>{i.current!==n&&(i.current=n,o(r=>r.ref===null?r:{ref:null,token:l.current}))},[n]),a}function i2(e){let t=b(),[n,a]=St.useState(!1),o=Math.max(0,e.snapshot.total-e.snapshot.loaded),l=e.keyword.trim(),i=e.ticketCount===0?t("tickets.emptyRepo"):l===""?t("tickets.emptyFiltered"):t("tickets.emptySearch",{keyword:l});return(0,A.jsxs)(A.Fragment,{children:[(0,A.jsxs)("div",{style:ak,children:[(0,A.jsx)("span",{"data-testid":"loaded-total",style:lk,children:t("tickets.loadedTotal",{loaded:e.snapshot.loaded,total:e.snapshot.total})}),(0,A.jsxs)("div",{style:ok,children:[n?null:(0,A.jsx)(KC,{compact:!0,onNewFeature:e.onNewFeature,onNewBug:e.onNewBug}),(0,A.jsx)(vC,{keyword:e.keyword,onKeyword:e.onKeyword,workspaceRoot:e.workspaceRoot,open:n,onOpenChange:a}),n?null:(0,A.jsxs)(tC,{label:t("tickets.layoutGroup"),children:[(0,A.jsx)(NC,{fields:e.rowFields,assigneesAvailable:e.snapshot.backend!=="markdown",onToggleField:e.onToggleRowField}),(0,A.jsx)(nC,{layout:e.layout,hierarchy:e.hierarchy,onLayout:e.onLayout})]})]})]}),(0,A.jsx)(cC,{rows:e.rows,layout:e.layout,emptyText:i,copied:e.copied,onManualSkill:e.onManualSkill,focused:e.focused,now:e.now,rowFields:e.rowFields,backend:e.snapshot.backend,workspaceRoot:e.workspaceRoot,client:e.client,onOpenEnvCheck:e.onOpenEnvCheck,onPick:e.onPick,onSkillAction:e.onSkillAction,onToggleCollapse:e.onToggleCollapse}),e.snapshot.hasMore?(0,A.jsx)("div",{style:o2,children:(0,A.jsx)("button",{type:"button","data-testid":"load-more","data-hover":"soft",disabled:e.appending,title:o>0?t("tickets.loadMoreRemaining",{count:o}):t("tickets.loadMoreHint"),onClick:e.onLoadMore,style:{...n2,opacity:e.appending?.6:1},children:e.appending?t("tickets.loadingMore"):t("tickets.loadMore")})}):null]})}function r2(e){let t=b();return(0,A.jsx)("span",{"data-testid":"snapshot-source",style:{...xn,color:e.source==="cache"?u.warn:u.secondary},children:e.source==="cache"?t("common.cache"):t("common.live")})}function s2(e){let t=b();return(0,A.jsxs)("header",{style:Bb,children:[(0,A.jsxs)("div",{style:{display:"flex",alignItems:"center",gap:8,minWidth:0},children:[(0,A.jsxs)("div",{style:tc,children:[(0,A.jsx)(hc,{}),(0,A.jsx)("span",{"data-testid":"repo-name",style:nc,...e.snapshot===null?{}:{title:e.snapshot.repository},children:e.snapshot?.repository??(e.loading?t("common.identifyingRepository"):t("common.unknownRepository"))})]}),e.snapshot===null?null:(0,A.jsx)("span",{"data-testid":"backend-badge",style:xn,children:Vt(e.snapshot.backend,t)}),e.snapshot===null?null:(0,A.jsx)(r2,{source:e.snapshot.source}),e.snapshot?.backend==="gitea"&&e.snapshot.repositoryHost!==null?(0,A.jsx)("span",{"data-testid":"repo-host",title:e.snapshot.repositoryHost,style:ac,children:e.snapshot.repositoryHost}):null]}),(0,A.jsxs)("div",{style:{display:"flex",alignItems:"center",gap:4,flex:"none"},children:[(0,A.jsx)("span",{"data-testid":"snapshot-age",style:oc,children:e.snapshot===null?t("common.noSnapshot"):Ln(e.snapshot.fetchedAt,e.now,t)}),e.notice===null?null:(0,A.jsx)("span",{"data-testid":"refresh-error",title:e.notice,style:a2,children:e.notice}),(0,A.jsxs)("button",{type:"button","data-testid":"refresh","data-hover":"soft",disabled:e.busy,title:t("tickets.refreshTitle"),onClick:n=>{if(n.shiftKey){e.onRefreshFull();return}e.onRefresh()},style:{...lc,opacity:e.busy?.6:1},children:[(0,A.jsx)(Dl,{}),e.busy?t("common.refreshBusy"):t("common.refresh")]})]})]})}function IC(e){return(0,A.jsxs)("button",{type:"button","data-testid":e.testId,"data-hover":e.hover,title:e.title,"aria-label":e.ariaLabel,onClick:e.onCopy,style:{...e.style,flex:"none"},children:[(0,A.jsx)(Ml,{}),e.label]})}function KC(e){let t=b(),n=e.compact===!0;return(0,A.jsxs)("div",{style:c2,children:[(0,A.jsx)(IC,{testId:"new-feature",label:t("tickets.newFeature"),title:t("tickets.newFeatureHint"),ariaLabel:t("tickets.newFeatureLabel"),style:n?{...Rp,...zC}:Rp,hover:"primary",onCopy:e.onNewFeature}),(0,A.jsx)(IC,{testId:"new-bug",label:t("tickets.newBug"),title:t("tickets.newBugHint"),ariaLabel:t("tickets.newBugLabel"),style:n?{...Cp,...zC}:Cp,hover:"secondary",onCopy:e.onNewBug})]})}var zC={padding:"2px 8px 2px 6px"},c2={display:"flex",alignItems:"center",gap:6,flex:"none"};function u2(e){let t=b(),n=e.direction==="asc",a=e.counts;return(0,A.jsxs)("div",{style:Vb,children:[a===null?null:(0,A.jsx)("div",{role:"group","aria-label":t("tickets.filterGroup"),"data-scroll-x":"",style:qb,children:yk.map(o=>(0,A.jsx)(m2,{testId:`filter-${o}`,label:t(d2[o]),count:a[o],active:e.filter===o,onClick:()=>{e.onFilter(o)}},o))}),a===null?(0,A.jsx)("div",{style:Wb,children:(0,A.jsx)(KC,{onNewFeature:e.onNewFeature,onNewBug:e.onNewBug})}):(0,A.jsxs)("div",{role:"group","aria-label":t("tickets.sortGroup"),style:jb,children:[(0,A.jsx)("select",{"data-testid":"sort-key","aria-label":t("tickets.sortField"),value:e.sortKey,onChange:o=>{e.onSort(o.target.value)},style:Fb,children:gk.map(o=>(0,A.jsx)("option",{value:o,children:t(f2[o])},o))}),(0,A.jsx)("button",{type:"button","data-testid":"sort-direction","data-hover":"soft",title:t(n?"tickets.sortAscHint":"tickets.sortDescHint"),"aria-label":t(n?"tickets.sortAscHint":"tickets.sortDescHint"),onClick:()=>{e.onSort(e.sortKey)},style:Xb,children:n?"\\u2191":"\\u2193"})]})]})}var d2={all:"tickets.filter.all",open:"tickets.filter.open",closed:"tickets.filter.closed",blocked:"tickets.filter.blocked",ready:"tickets.filter.ready"},f2={status:"tickets.sort.status",updated:"tickets.sort.updated",created:"tickets.sort.created",number:"tickets.sort.number",title:"tickets.sort.title"},p2={color:u.text,fontWeight:600,fontVariantNumeric:"tabular-nums"};function m2(e){return(0,A.jsxs)("button",{type:"button","data-testid":e.testId,"aria-pressed":e.active,"data-hover":"soft",onClick:e.onClick,style:{...Ib,...e.active?rc:void 0},children:[e.label," ",(0,A.jsx)("span",{style:p2,children:e.count})]})}function y2(e){let t=e.viewer;if(t===null)return null;let n=b(),a=e.people.assignedToMe||e.people.createdByMe,o=n("tickets.people.viewerHint",{login:t});return(0,A.jsxs)("div",{role:"group","aria-label":n("tickets.people.group"),"data-testid":"people-filter",style:Qb,children:[(0,A.jsx)("span",{"aria-hidden":"true",style:{color:u.tertiary,display:"inline-flex"},children:(0,A.jsx)(Jk,{})}),(0,A.jsx)(PC,{testId:"people-assigned",label:n("tickets.people.assigned"),title:n("tickets.people.assignedHint"),count:e.counts.assignedToMe,active:e.people.assignedToMe,onClick:()=>{e.onToggle("assignedToMe")}}),(0,A.jsx)(PC,{testId:"people-created",label:n("tickets.people.created"),title:n("tickets.people.createdHint"),count:e.counts.createdByMe,active:e.people.createdByMe,onClick:()=>{e.onToggle("createdByMe")}}),a?(0,A.jsx)("button",{type:"button","data-testid":"people-clear","data-hover":"link",onClick:e.onClear,style:tk,children:n("tickets.people.clear")}):null,(0,A.jsx)("span",{"data-testid":"people-viewer",title:o,style:nk,children:n("tickets.people.viewer",{login:t})})]})}function PC(e){return(0,A.jsxs)("button",{type:"button","data-testid":e.testId,"data-hover":"person","aria-pressed":e.active,title:e.title,onClick:e.onClick,style:{...Zb,...e.active?Jb:void 0},children:[e.label,(0,A.jsx)("span",{style:{...$b,...e.active?ek:void 0},children:e.count})]})}var se=T(x(),1),g2=()=>[];function GC(e){let[t,n]=Ul.useState("tickets"),[a,o]=Ul.useState(null),l=Db(e.workspaceRoot),[i,r]=Ul.useState(null),s=Ul.useRef("tickets"),c=e.clientCapabilities??g2,d=zT(e.client,e.workspaceRoot,e.refreshToken??0),m=l.open;return(0,se.jsxs)("div",{"data-testid":"task-panel","data-mattwf-panel":"",style:Yb,children:[(0,se.jsx)("style",{children:mk}),(0,se.jsx)(b2,{view:t,onOpenTickets:()=>{n("tickets"),l.close()},onOpenOverview:()=>{l.close(),n("overview")},onOpenEnvCheck:()=>{o(null),n("env")},onOpenHelp:()=>{t!=="help"&&(s.current=t),n("help")}}),(0,se.jsx)(h2,{panel:e,request:d,view:t,open:m,backRef:l.backRef,focusBackend:a,focusTicket:i,clientCapabilities:c,onOpenEnvCheck:p=>{o(vp[p]??null),n("env")},onOpenTicket:p=>{l.openFromList(p)},onOpenBlocker:p=>{l.openBlocker(p,d.snapshot)},onFocusHandled:()=>{r(null)},onBackDetail:l.back,onLocateTicket:p=>{r(p),l.close(),n("tickets")},onBack:()=>{n(s.current)}})]})}function h2(e){let t=e.panel;return e.view==="tickets"?(0,se.jsx)(v2,{client:t.client,request:e.request,workspaceRoot:t.workspaceRoot,copy:t.copy,now:t.now,open:e.open,backRef:e.backRef,focusTicket:e.focusTicket,onOpenEnvCheck:e.onOpenEnvCheck,onOpenTicket:e.onOpenTicket,onOpenBlocker:e.onOpenBlocker,onFocusHandled:e.onFocusHandled,onBackDetail:e.onBackDetail}):e.view==="overview"?(0,se.jsx)(S2,{request:e.request,workspaceRoot:t.workspaceRoot,now:t.now,onOpenTicket:e.onLocateTicket,onOpenEnvCheck:e.onOpenEnvCheck}):e.view==="env"?(0,se.jsx)(Zk,{client:t.client,workspaceRoot:t.workspaceRoot,copy:t.copy,clientCapabilities:e.clientCapabilities,focusBackend:e.focusBackend}):(0,se.jsx)(SE,{onBack:e.onBack})}function S2(e){return(0,se.jsx)(PT,{request:e.request,workspaceRoot:e.workspaceRoot,now:e.now,onOpenTicket:e.onOpenTicket,onOpenEnvCheck:e.onOpenEnvCheck})}function v2(e){if(e.workspaceRoot!==void 0&&e.open!==null){let t=e.open,n=e.request.snapshot,a=Js(n?.tickets,t.target.ref)??t.target.ticket;return(0,se.jsx)(Z0,{client:e.client,workspaceRoot:e.workspaceRoot,target:{...t.target,ticket:a},snapshotTickets:n?.tickets??[],copy:e.copy,backRef:e.backRef,onBack:e.onBackDetail,onOpenBlocker:e.onOpenBlocker,onSnapshot:e.request.applyRefresh,baseline:Xp(n),onOpenEnvCheck:e.onOpenEnvCheck},t.target.ref)}return(0,se.jsx)(UC,{client:e.client,request:e.request,workspaceRoot:e.workspaceRoot,copy:e.copy,now:e.now,focusRef:e.focusTicket,onFocusHandled:e.onFocusHandled,onOpenEnvCheck:e.onOpenEnvCheck,onOpenTicket:e.onOpenTicket})}function b2(e){let t=b();return(0,se.jsxs)("div",{style:Pb,children:[(0,se.jsxs)("div",{role:"group","aria-label":t("common.viewGroup"),style:Ub,children:[(0,se.jsx)(Cm,{testId:"view-tickets",label:t("view.tickets"),active:e.view==="tickets",onClick:e.onOpenTickets}),(0,se.jsx)(Cm,{testId:"view-overview",label:t("view.overview"),active:e.view==="overview",onClick:e.onOpenOverview}),(0,se.jsx)(Cm,{testId:"view-env",label:t("view.env"),active:e.view==="env",onClick:e.onOpenEnvCheck})]}),(0,se.jsxs)("div",{style:k2,children:[(0,se.jsx)(vE,{}),(0,se.jsx)(E2,{label:t("view.help"),onClick:e.onOpenHelp})]})]})}var k2={display:"flex",alignItems:"center",gap:4,flex:"none"};function Cm(e){return(0,se.jsx)("button",{type:"button","data-testid":e.testId,"aria-pressed":e.active,onClick:e.onClick,"data-hover":"tab",style:{...Kb,...e.active?Gb:void 0},children:e.label})}function E2(e){return(0,se.jsx)("button",{type:"button","data-testid":"tips","aria-label":e.label,title:e.label,onClick:e.onClick,style:ic,children:(0,se.jsx)(T2,{})})}function T2(){return(0,se.jsxs)("svg",{width:14,height:14,viewBox:"0 0 16 16","aria-hidden":"true",fill:"none",stroke:"currentColor",strokeWidth:1.4,strokeLinecap:"round",strokeLinejoin:"round",children:[(0,se.jsx)("path",{d:"M8 1.8a4.1 4.1 0 0 0-2.5 7.4c.3.2.5.5.5.9v.4h4v-.4c0-.4.2-.7.5-.9A4.1 4.1 0 0 0 8 1.8Z"}),(0,se.jsx)("path",{d:"M6.4 12.6h3.2"}),(0,se.jsx)("path",{d:"M7.2 14.4h1.6"})]})}var s3=T(P(),1);var oa=T(x(),1),R2={display:"flex",flexDirection:"column",overflowY:"auto",gap:6,padding:"8px 12px",borderBottom:`1px solid ${u.border}`,color:u.text,fontSize:12},C2={color:u.secondary},w2={display:"flex",flexDirection:"column",alignItems:"flex-start",gap:1,width:"100%",border:`1px solid ${u.border}`,borderRadius:6,padding:"5px 8px",background:"transparent",color:u.text,cursor:"pointer",font:"inherit",fontSize:12,textAlign:"left"},x2={display:"flex",alignItems:"center",gap:8,width:"100%"},_2={flex:1,minWidth:0,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"},A2={flex:"none",color:u.accent},L2={color:u.tertiary,fontSize:11,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",maxWidth:"100%"};function WC(e){let t=b();return(0,oa.jsxs)("div",{"data-testid":"workspace-picker",style:R2,children:[(0,oa.jsx)("span",{style:C2,children:t("workspace.pickerTitle")}),e.candidates.map(n=>(0,oa.jsxs)("button",{type:"button","data-testid":"workspace-candidate","data-hover":"soft","aria-label":t("workspace.useAria",{label:VC(n)}),onClick:()=>{e.onPick(n.path)},style:w2,children:[(0,oa.jsxs)("span",{style:x2,children:[(0,oa.jsx)("span",{style:_2,children:VC(n)}),(0,oa.jsx)("span",{"data-testid":"workspace-candidate-use",style:A2,children:t("workspace.use")})]}),(0,oa.jsx)("span",{style:L2,children:n.path})]},n.id))]})}function VC(e){return[e.project,e.name,e.branch].filter(t=>t.length>0).join(" \\xB7 ")}var Ve=T(x(),1),Dt={error:"",bot:null,pending:!0,candidates:null,workspaceRoot:"",contextKey:"",refreshToken:0,epoch:0},xm=new Set;function Kl(e){Dt={...Dt,...e};for(let t of xm)t()}function O2(e){return xm.add(e),()=>{xm.delete(e)}}function N2(){return Dt}var wm=0;async function la(e,t={}){let n=wm+1;wm=n;let a=await e.currentWorkspace(t.choice===void 0?t:{...t,contextKey:Dt.contextKey});if(n!==wm)return;if(!a.ok||!a.result.contextKey){cu(Dt.workspaceRoot),Kl({pending:!1,candidates:null,workspaceRoot:"",contextKey:"",error:a.ok?"":a.error.message,bot:null});return}let o=a.result,l=o.candidates.length>0?o.candidates:null,i=Dt.contextKey.length>0&&o.contextKey!==Dt.contextKey,r=(Dt.candidates??[]).map(m=>m.id).join(`\n`),s=(l??[]).map(m=>m.id).join(`\n`),c=o.root??"",d=i||c!==Dt.workspaceRoot||s!==r;d&&cu(Dt.workspaceRoot),Kl({pending:!1,error:"",bot:o.bot??null,candidates:l,contextKey:o.contextKey,workspaceRoot:c,...d?{refreshToken:Dt.refreshToken+1,...i?{epoch:Dt.epoch+1}:{}}:{}})}function D2(e){let t=$t();if(t===void 0)return;t.plugin.on("workspace.candidates",()=>{la(e)}),t.plugin.on("snapshot.refreshed",()=>{Kl({refreshToken:Dt.refreshToken+1})});let n=()=>{la(e,{force:!0})};t.plugin.on("bot.changed",n),t.settings?.onDidChange(({key:a})=>{a==="botProjects"&&n()}),t.on("workspace.changed",()=>{Kl({pending:!0,candidates:null}),la(e)})}function M2(e){let t=rn.useSyncExternalStore(O2,N2),[n,a]=rn.useState(null),o=b(),l=!t.pending&&t.bot?.state!=="profile";rn.useEffect(()=>{let d=!0;return ab().then(m=>{d&&a(m)}),()=>{d=!1}},[]),rn.useEffect(()=>{if(!t.pending)return Dm(d=>la(e.client,{force:d}))},[e.client,t.pending]);let i=rn.useMemo(()=>n===null?[]:ob(n,l),[n,l]),r=rn.useMemo(()=>nb(e.client),[e.client]),s=rn.useMemo(()=>kp(void 0,t.contextKey),[t.contextKey]),c=t.candidates;return(0,Ve.jsxs)("div",{"data-mattwf-panel":"",style:{display:"flex",flexDirection:"column",height:"100%",minHeight:0},children:[c===null||c.length===0?null:(0,Ve.jsx)(WC,{candidates:c,onPick:d=>{Kl({candidates:null,pending:!0}),la(e.client,{choice:d,force:!0})}}),t.pending?(0,Ve.jsx)("div",{role:"status",children:o("common.identifyingRepository")}):null,!t.pending&&t.bot&&(t.bot.state!=="bound"||t.bot.choices.length>0)?(0,Ve.jsxs)("div",{style:{display:"flex",gap:8,alignItems:"center",padding:8},children:[(0,Ve.jsx)("span",{role:"status",children:o(`bot.${t.bot.state}`)}),t.bot.choices.length>0?(0,Ve.jsxs)("select",{"aria-label":o("bot.choose"),value:t.bot.selected??"",style:{minWidth:0,flex:1},onChange:d=>{Kl({pending:!0}),la(e.client,{choice:d.target.value,force:!0})},children:[(0,Ve.jsx)("option",{value:"",disabled:!0,children:o("bot.choose")}),t.bot.choices.map(d=>(0,Ve.jsx)("option",{value:d.id,children:d.name},d.id))]}):null,t.workspaceRoot?null:(0,Ve.jsx)("button",{onClick:()=>{la(e.client,{force:!0})},children:o("common.recheck")})]}):null,!t.pending&&!t.bot&&!t.workspaceRoot?(0,Ve.jsxs)("div",{style:{padding:8},children:[!c&&(0,Ve.jsx)("div",{role:"alert",children:t.error||o("error.noWorkspaceTickets")}),(0,Ve.jsx)("button",{onClick:()=>{la(e.client,{force:!0})},children:o("common.recheck")})]}):null,!t.pending&&t.workspaceRoot?(0,Ve.jsx)(k0,{loader:r,children:(0,Ve.jsx)(GC,{client:s,workspaceRoot:t.workspaceRoot,copy:fb,refreshToken:t.refreshToken,clientCapabilities:()=>i},`${t.workspaceRoot}:${String(t.epoch)}`)}):null]})}var jC=document.getElementById("root");if(jC===null)throw new Error("panel root #root is missing");var _m=kp();D2(_m);la(_m);(0,qC.createRoot)(jC).render((0,Ve.jsx)(db,{children:(0,Ve.jsx)(M2,{client:_m})}));})();\n/*! Bundled license information:\n\nreact/cjs/react.production.js:\n  (**\n   * @license React\n   * react.production.js\n   *\n   * Copyright (c) Meta Platforms, Inc. and affiliates.\n   *\n   * This source code is licensed under the MIT license found in the\n   * LICENSE file in the root directory of this source tree.\n   *)\n\nscheduler/cjs/scheduler.production.js:\n  (**\n   * @license React\n   * scheduler.production.js\n   *\n   * Copyright (c) Meta Platforms, Inc. and affiliates.\n   *\n   * This source code is licensed under the MIT license found in the\n   * LICENSE file in the root directory of this source tree.\n   *)\n\nreact-dom/cjs/react-dom.production.js:\n  (**\n   * @license React\n   * react-dom.production.js\n   *\n   * Copyright (c) Meta Platforms, Inc. and affiliates.\n   *\n   * This source code is licensed under the MIT license found in the\n   * LICENSE file in the root directory of this source tree.\n   *)\n\nreact-dom/cjs/react-dom-client.production.js:\n  (**\n   * @license React\n   * react-dom-client.production.js\n   *\n   * Copyright (c) Meta Platforms, Inc. and affiliates.\n   *\n   * This source code is licensed under the MIT license found in the\n   * LICENSE file in the root directory of this source tree.\n   *)\n\nreact/cjs/react-jsx-runtime.production.js:\n  (**\n   * @license React\n   * react-jsx-runtime.production.js\n   *\n   * Copyright (c) Meta Platforms, Inc. and affiliates.\n   *\n   * This source code is licensed under the MIT license found in the\n   * LICENSE file in the root directory of this source tree.\n   *)\n*/\n\n},{once:true})</script></body></html>', icon });
  const resources = [panel];
  const handlers = /* @__PURE__ */ new Map();
  const controller = new AbortController();
  const api = {
    api: { major: 1, minor: 0 },
    grantedCapabilities: host.has("agents.list") ? ["agent:read"] : [],
    log: (message) => c.logger.info(message),
    storage,
    host: {
      has: (method) => host.has(method),
      async call(method, params, options) {
        if (method === "settings.get") return { settings: { skillCommand: await c.settings.get("skillCommand") } };
        if (isRecord(params) && typeof params.key === "string") {
          if (method === "storage.get") return { value: await storage.get(params.key) };
          if (method === "storage.set") return storage.set(params.key, params.value);
        }
        return host.call(method, params, options);
      }
    },
    commands: {
      register(id, handler) {
        const item = c.commands.register(id, () => handler(void 0, { signal: controller.signal }));
        resources.push(item);
        return item;
      }
    },
    events: {
      on(event, handler) {
        const item = c.events.on("thread.activated", () => {
          void handler(void 0);
          panel.postMessage({ type: "event", event });
        });
        resources.push(item);
        return item;
      }
    },
    panels: {
      handle(name, handler) {
        handlers.set(name, handler);
        return { dispose() {
          handlers.delete(name);
        } };
      },
      post(event, payload) {
        panel.postMessage({ type: "event", event, payload });
      }
    }
  };
  async function request(method, params) {
    if (method === "storage.get" || method === "storage.set") {
      if (!isRecord(params) || params.key !== "language" && params.key !== "view-preferences") {
        throw new Error("\u65E0\u6548\u504F\u597D\u952E");
      }
      if (method === "storage.get") return await storage.get(params.key) ?? null;
      await storage.set(params.key, params.value);
      return null;
    }
    const handler = handlers.get(method);
    if (!handler) throw new Error("\u672A\u77E5\u9762\u677F\u8BF7\u6C42");
    return handler(params, {
      panel: { id: "tickets", surface: "panel", contributionId: "tickets" },
      signal: controller.signal
    });
  }
  function dispose() {
    controller.abort();
    handlers.clear();
    for (const item of resources.splice(0).reverse()) item?.dispose();
  }
  try {
    activate(api);
    resources.push(panel.onMessage(async (message) => {
      if (!isRecord(message) || message.type !== "request" || typeof message.id !== "string" || typeof message.method !== "string" || controller.signal.aborted) return;
      const { id, method, params } = message;
      try {
        const result = await request(method, params);
        if (!controller.signal.aborted) panel.postMessage({ type: "response", id, result });
      } catch (error) {
        if (!controller.signal.aborted) panel.postMessage({
          type: "response",
          id,
          error: error instanceof Error ? error.message : "\u9762\u677F\u8BF7\u6C42\u5931\u8D25"
        });
      }
    }));
    resources.push(c.ui.createToolbarButton({
      id: "tickets",
      tooltip: "MattWorkflow",
      icon,
      onClick: () => panel.toggle()
    }));
    return { dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  activate
});
