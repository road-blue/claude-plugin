#!/usr/bin/env node
// road.blue setup helper for the /road-blue:setup skill. Read-only: it never changes the
// repository, GitHub or SonarQube Cloud. Needs Node 18+, git and the GitHub CLI (gh).
//
//   node roadblue.mjs preflight                 repository, gh access and compatibility
//   node roadblue.mjs status                    where the setup is, from what GitHub shows
//   node roadblue.mjs status --wait <phases> [--timeout <seconds>]
//                                               polls every 15 s until the phase is one of
//                                               <phases> (comma-separated) or the timeout passes
//
// Prints one JSON object on stdout. Exit code 0 unless the arguments are wrong.
//
// Maintainers: the compatibility rules mirror apps/api/src/modules/setup/detect.ts in the
// road.blue repository; the names below, and what CI runs (ciRuns), mirror
// apps/api/src/modules/setup/templates.ts and apps/api/src/modules/report/render.ts. Change them
// together (docs/claude-plugin.md in the road.blue repository lists every copy).

import { execFileSync } from "node:child_process";

const APP_SLUG = "road-blue";
const SETUP_BRANCH = "safe-deploy-github/setup";
const QUALITY_WORKFLOW = "safe-deploy-github-quality.yml";
const QUALITY_WORKFLOW_PATH = `.github/workflows/${QUALITY_WORKFLOW}`;
const CI_WORKFLOW = "safe-deploy-github-ci.yml";
const CI_WORKFLOW_PATH = `.github/workflows/${CI_WORKFLOW}`;
const DEPENDABOT_CONFIG_PATHS = [".github/dependabot.yml", ".github/dependabot.yaml"];
// The first line of every file setup adds: tells road.blue's Dependabot configuration from the customer's.
const ROAD_BLUE_HEADER = "# Added by road.blue";
const DEPENDABOT_LOGIN = "dependabot[bot]";
const CHECK_RUN_NAME = "Code quality";
const COMMENT_MARKERS = ["<!-- road.blue:quality-comment -->", "<!-- safe-deploy-github:quality-comment -->"];

const LOCKFILES = [
  ["package-lock.json", "npm"],
  ["npm-shrinkwrap.json", "npm"],
  ["pnpm-lock.yaml", "pnpm"],
  ["yarn.lock", "yarn"],
];
const BUN_LOCKFILES = ["bun.lockb", "bun.lock"];
const MONOREPO_MARKERS = ["turbo.json", "nx.json", "lerna.json", "rush.json"];

function run(cmd, args, { allowFail = false } = {}) {
  try {
    return execFileSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 }).trim();
  } catch (error) {
    if (allowFail) return null;
    throw error;
  }
}

function gh(args) {
  return run("gh", args, { allowFail: true });
}

function ghJson(args) {
  const out = gh(args);
  if (out === null || out === "") return null;
  try {
    return JSON.parse(out);
  } catch {
    return null;
  }
}

function parseRemote(url) {
  // Also matches SSH host aliases such as git@github.com-work:owner/repo.git.
  const match = /github\.com[^:/]*[:/]+([^/]+)\/([^/]+?)(?:\.git)?\/?$/.exec(url ?? "");
  return match ? { owner: match[1], repo: match[2] } : null;
}

/** The repository this folder belongs to, as GitHub knows it. */
function repoContext() {
  const ctx = { gitRepo: false, remote: null, owner: null, repo: null, problems: [] };
  if (run("git", ["rev-parse", "--is-inside-work-tree"], { allowFail: true }) !== "true") {
    ctx.problems.push("not_a_git_repository");
    return ctx;
  }
  ctx.gitRepo = true;
  const remotes = (run("git", ["remote"], { allowFail: true }) ?? "").split("\n").filter(Boolean);
  const name = remotes.includes("origin") ? "origin" : remotes[0];
  const url = name ? run("git", ["remote", "get-url", name], { allowFail: true }) : null;
  const parsed = parseRemote(url);
  if (!parsed) {
    ctx.problems.push("no_github_remote");
    return ctx;
  }
  ctx.remote = name;
  Object.assign(ctx, parsed);
  return ctx;
}

function ghContext(ctx) {
  const info = { ghInstalled: false, ghAuthenticated: false, login: null };
  if (run("gh", ["--version"], { allowFail: true }) === null) {
    ctx.problems.push("gh_not_installed");
    return info;
  }
  info.ghInstalled = true;
  const login = gh(["api", "user", "-q", ".login"]);
  if (!login) {
    ctx.problems.push("gh_not_authenticated");
    return info;
  }
  info.ghAuthenticated = true;
  info.login = login;
  return info;
}

function repoInfo(ctx) {
  const data = ghJson(["api", `repos/${ctx.owner}/${ctx.repo}`]);
  if (!data) {
    ctx.problems.push("repository_not_found_on_github");
    return null;
  }
  return {
    fullName: data.full_name,
    defaultBranch: data.default_branch,
    private: data.private,
    archived: data.archived,
    ownerType: data.owner?.type === "Organization" ? "organization" : "user",
    canAdmin: Boolean(data.permissions?.admin),
    canPush: Boolean(data.permissions?.push),
    mergeMethods: [
      data.allow_squash_merge !== false && "squash",
      data.allow_merge_commit !== false && "merge",
      data.allow_rebase_merge !== false && "rebase",
    ].filter(Boolean),
  };
}

/** Files and package.json of the default branch as GitHub has it (setup reads GitHub, not this folder). */
function defaultBranchSnapshot(ctx, defaultBranch) {
  run("git", ["fetch", "--quiet", ctx.remote, defaultBranch], { allowFail: true });
  const ref = `${ctx.remote}/${defaultBranch}`;
  let files = run("git", ["ls-tree", "-r", "--name-only", ref], { allowFail: true });
  let source = `GitHub's ${defaultBranch} branch`;
  let readRef = ref;
  if (files === null) {
    files = run("git", ["ls-files"], { allowFail: true }) ?? "";
    source = "this folder (could not read the default branch from GitHub)";
    readRef = "HEAD";
  }
  const read = (path) => run("git", ["show", `${readRef}:${path}`], { allowFail: true });
  return { files: files.split("\n").filter(Boolean), packageJsonText: read("package.json"), read, source };
}

const isRecord = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
const hasScript = (scripts, name) => typeof scripts[name] === "string" && scripts[name].trim() !== "";
const addedByRoadBlue = (text) => (text ?? "").startsWith(ROAD_BLUE_HEADER);

function compatibility(snapshot) {
  const files = snapshot.files.filter((p) => !p.split("/").includes("node_modules"));
  const fileSet = new Set(files);
  const notes = [];
  const unsupported = (reason, message) => ({ supported: false, reason, message, notes, checked: snapshot.source });

  let pkg = null;
  if (snapshot.packageJsonText !== null) {
    try {
      pkg = JSON.parse(snapshot.packageJsonText);
    } catch {
      pkg = null;
    }
  }
  if (!isRecord(pkg)) {
    return fileSet.has("package.json")
      ? unsupported("invalid_package_json", "The package.json at the root of the repository is not valid JSON.")
      : unsupported(
          "no_package_json",
          "There is no package.json at the root of the repository. road.blue sets up JavaScript and TypeScript projects (Next.js, Vite or Node) with a package.json at the root.",
        );
  }
  const deps = { ...(isRecord(pkg.dependencies) ? pkg.dependencies : {}), ...(isRecord(pkg.devDependencies) ? pkg.devDependencies : {}) };
  const scripts = isRecord(pkg.scripts) ? pkg.scripts : {};

  // Monorepo
  const ws = pkg.workspaces;
  const nested = files.filter((p) => p !== "package.json" && p.endsWith("/package.json"));
  let monorepo = null;
  if (Array.isArray(ws) || (isRecord(ws) && Array.isArray(ws.packages))) monorepo = "package.json declares workspaces";
  else if (MONOREPO_MARKERS.find((f) => fileSet.has(f))) monorepo = `${MONOREPO_MARKERS.find((f) => fileSet.has(f))} found`;
  else if (nested.some((p) => /^(apps|packages)\/[^/]+\/package\.json$/.test(p))) monorepo = "packages found under apps/ or packages/";
  else if (fileSet.has("pnpm-workspace.yaml") && nested.length > 0) monorepo = "pnpm-workspace.yaml and nested packages found";
  if (monorepo) {
    return unsupported(
      "monorepo",
      `This repository looks like a monorepo (${monorepo}). Automatic setup supports one app per repository.`,
    );
  }

  // Package manager
  let declared = null;
  if (typeof pkg.packageManager === "string" && pkg.packageManager.trim()) {
    const m = /^([a-z]+)@([^+\s]+)/.exec(pkg.packageManager.trim());
    declared = m ? m[1] : pkg.packageManager.trim();
  } else if (isRecord(pkg.devEngines) && isRecord(pkg.devEngines.packageManager) && typeof pkg.devEngines.packageManager.name === "string") {
    declared = pkg.devEngines.packageManager.name;
  }
  const lockfiles = LOCKFILES.filter(([f]) => fileSet.has(f));
  let manager;
  if (declared) {
    if (!["npm", "pnpm", "yarn"].includes(declared)) {
      return unsupported("unsupported_package_manager", `This repository uses ${declared}. Automatic setup supports npm, pnpm and yarn.`);
    }
    manager = declared;
    const others = lockfiles.filter(([, m]) => m !== manager).map(([f]) => f);
    if (others.length) notes.push(`package.json declares ${manager}; ${others.join(", ")} will be ignored.`);
  } else {
    const managers = [...new Set(lockfiles.map(([, m]) => m))];
    if (managers.length > 1) {
      return unsupported(
        "ambiguous_lockfiles",
        `This repository has lockfiles for several package managers (${lockfiles.map(([f]) => f).join(", ")}). Remove the unused ones, or set the "packageManager" field in package.json.`,
      );
    }
    if (managers[0]) manager = managers[0];
    else if (BUN_LOCKFILES.some((f) => fileSet.has(f))) {
      return unsupported("unsupported_package_manager", "This repository uses bun. Automatic setup supports npm, pnpm and yarn.");
    } else {
      manager = "npm";
      notes.push("No lockfile found: the checks will use npm install instead of npm ci.");
    }
  }

  const framework = "next" in deps ? "Next.js" : "vite" in deps ? "Vite" : "Node";
  const runner = "vitest" in deps ? "vitest" : "jest" in deps ? "jest" : null;
  const testFiles = files.filter((p) => /(^|\/)__tests__\/|\.(test|spec)\.[cm]?[jt]sx?$/.test(p)).length;
  const testScript = typeof scripts.test === "string" && !/no test specified/i.test(scripts.test);
  const coverage =
    runner === "jest" || (runner === "vitest" && ("@vitest/coverage-v8" in deps || "@vitest/coverage-istanbul" in deps));
  if (!runner || testFiles === 0) notes.push("No Jest or Vitest tests found: the SonarQube Cloud analysis runs without tests or coverage.");
  else if (!coverage) notes.push("Vitest is used without @vitest/coverage-v8 (or -istanbul): tests run, but SonarQube Cloud gets no coverage.");

  // What the "CI" workflow would run: lint and build need their script; tests need a test script, or a
  // known runner with test files (ciTestCommand in templates.ts). Nothing at all: choosing CI ends in
  // "Needs manual setup" (nothing_to_run).
  const ciRuns = [
    hasScript(scripts, "lint") && "lint",
    (testScript || (runner && testFiles > 0)) && "test",
    hasScript(scripts, "build") && "build",
  ].filter(Boolean);
  if (ciRuns.length === 0) notes.push("No lint, test or build script and no tests: CI would have nothing to run, so don't choose it.");

  // An existing Dependabot configuration is kept as it is (planSetupFiles in templates.ts).
  const dependabotConfig = DEPENDABOT_CONFIG_PATHS.find((p) => fileSet.has(p)) ?? null;
  const dependabot = {
    existingConfig: dependabotConfig,
    addedByRoadBlue: dependabotConfig ? addedByRoadBlue(snapshot.read(dependabotConfig)) : false,
  };
  if (dependabotConfig && !dependabot.addedByRoadBlue) {
    notes.push(`${dependabotConfig} already exists: choosing Dependabot keeps it as it is and adds nothing for it.`);
  }

  return {
    supported: true,
    framework,
    packageManager: manager,
    tests: { runner, testFiles, testScript, coverage },
    ci: { runs: ciRuns },
    dependabot,
    notes,
    checked: snapshot.source,
  };
}

function preflight() {
  const ctx = repoContext();
  const result = { repository: null, gh: null, compatibility: null, problems: ctx.problems };
  if (!ctx.gitRepo || !ctx.owner) return result;
  result.gh = ghContext(ctx);
  if (!result.gh.ghAuthenticated) {
    result.repository = { owner: ctx.owner, repo: ctx.repo };
    return result;
  }
  const info = repoInfo(ctx);
  result.repository = { owner: ctx.owner, repo: ctx.repo, ...(info ?? {}) };
  if (!info) return result;
  if (info.archived) ctx.problems.push("repository_archived");
  if (!info.canAdmin) ctx.problems.push("not_repository_admin");
  result.compatibility = compatibility(defaultBranchSnapshot(ctx, info.defaultBranch));
  return result;
}

/** The services whose files are among `paths` (the setup pull request's, for example). */
function servicesIn(paths) {
  return [
    paths.includes(CI_WORKFLOW_PATH) && "ci",
    paths.includes(QUALITY_WORKFLOW_PATH) && "sonarqube",
    paths.some((p) => DEPENDABOT_CONFIG_PATHS.includes(p)) && "dependabot",
  ].filter(Boolean);
}

/** gh shows a GitHub App author as `app/<slug>`; the REST API as `<slug>[bot]`. */
function isDependabot(author) {
  const login = author?.login ?? "";
  return login === DEPENDABOT_LOGIN || login === "app/dependabot" || login === "dependabot";
}

function roadBlueOnPullRequest(full, pr) {
  const checks = ghJson(["api", `repos/${full}/commits/${pr.headRefOid}/check-runs?check_name=${encodeURIComponent(CHECK_RUN_NAME)}`]);
  const check = checks?.check_runs?.find((c) => c.app?.slug === APP_SLUG) ?? null;
  const comments = ghJson(["api", `repos/${full}/issues/${pr.number}/comments?per_page=100`]) ?? [];
  const comment = comments.find((c) => COMMENT_MARKERS.some((m) => (c.body ?? "").includes(m))) ?? null;
  if (!check && !comment) return null;
  return {
    number: pr.number,
    url: pr.url,
    check: check ? { status: check.status, conclusion: check.conclusion, title: check.output?.title ?? null, url: check.html_url } : null,
    commentUrl: comment?.html_url ?? null,
  };
}

function status() {
  const ctx = repoContext();
  if (!ctx.gitRepo || !ctx.owner) return { phase: "unknown", problems: ctx.problems };
  const ghInfo = ghContext(ctx);
  if (!ghInfo.ghAuthenticated) return { phase: "unknown", problems: ctx.problems };
  const info = repoInfo(ctx);
  if (!info) return { phase: "unknown", problems: ctx.problems };
  const full = info.fullName;
  const branch = info.defaultBranch;

  const setupPrs = ghJson(["pr", "list", "--repo", full, "--head", SETUP_BRANCH, "--state", "all", "--limit", "5", "--json", "number,state,url,title,mergedAt,createdAt,files"]) ?? [];
  const found = setupPrs.find((p) => p.state === "OPEN") ?? setupPrs.find((p) => p.state === "MERGED") ?? setupPrs[0] ?? null;
  const setupPr = found ? { ...found, files: undefined, services: servicesIn((found.files ?? []).map((f) => f.path)) } : null;

  // Which services' files are on the default branch. road.blue's Dependabot configuration starts
  // with its header; a customer's own configuration doesn't count (setup keeps it and adds nothing).
  const onDefault = (path) => gh(["api", `repos/${full}/contents/${path}?ref=${encodeURIComponent(branch)}`, "-q", ".path"]) !== null;
  const dependabotText = gh(["api", `repos/${full}/contents/${DEPENDABOT_CONFIG_PATHS[0]}?ref=${encodeURIComponent(branch)}`, "-H", "Accept: application/vnd.github.raw+json"]);
  const servicesOnDefault = [
    onDefault(CI_WORKFLOW_PATH) && "ci",
    onDefault(QUALITY_WORKFLOW_PATH) && "sonarqube",
    addedByRoadBlue(dependabotText) && "dependabot",
  ].filter(Boolean);
  const setUpOnDefault = servicesOnDefault.length > 0;
  const sonarOnDefault = servicesOnDefault.includes("sonarqube");

  const runs = sonarOnDefault
    ? ghJson(["run", "list", "--repo", full, "--workflow", QUALITY_WORKFLOW, "--branch", branch, "--limit", "1", "--json", "databaseId,status,conclusion,url,createdAt,event"]) ?? []
    : [];
  const defaultBranchRun = runs[0] ?? null;
  const ciRuns = servicesOnDefault.includes("ci")
    ? ghJson(["run", "list", "--repo", full, "--workflow", CI_WORKFLOW, "--limit", "1", "--json", "databaseId,status,conclusion,url,createdAt,event,headBranch"]) ?? []
    : [];
  const latestCiRun = ciRuns[0] ?? null;

  let setupPrChecks = null;
  if (setupPr?.state === "OPEN") {
    setupPrChecks = ghJson(["pr", "checks", String(setupPr.number), "--repo", full, "--json", "name,state,bucket,link"]);
  }

  // road.blue's comment and "Code quality" check come only with SonarQube Cloud. Dependabot's pull
  // requests get a neutral check and no comment, so they don't prove anything here.
  let reporting = null;
  if (sonarOnDefault || setupPr?.services.includes("sonarqube")) {
    const prs = ghJson(["pr", "list", "--repo", full, "--state", "all", "--limit", "10", "--json", "number,url,headRefOid,headRefName,author"]) ?? [];
    for (const pr of prs.filter((p) => !isDependabot(p.author))) {
      reporting = roadBlueOnPullRequest(full, pr);
      if (reporting) break;
    }
  }

  let phase;
  if (!setupPr && !setUpOnDefault) phase = "not_set_up";
  else if (setupPr?.state === "OPEN" && !setUpOnDefault) phase = "setup_pr_open";
  else if (setupPr?.state === "CLOSED" && !setUpOnDefault) phase = "setup_pr_closed";
  else if (!sonarOnDefault) phase = "active"; // Without SonarQube Cloud, merging the setup pull request is the end.
  else if (!defaultBranchRun || defaultBranchRun.status !== "completed") phase = "first_analysis_running";
  else if (defaultBranchRun.conclusion !== "success") phase = "first_analysis_failed";
  else phase = "active";

  return {
    phase,
    repository: full,
    defaultBranch: branch,
    mergeMethods: info.mergeMethods,
    setupPr,
    setupPrChecks,
    servicesOnDefault,
    workflowOnDefault: sonarOnDefault,
    defaultBranchRun,
    latestCiRun,
    reporting,
    problems: ctx.problems,
  };
}

function arg(name) {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const command = process.argv[2];
  if (command === "preflight") {
    console.log(JSON.stringify(preflight(), null, 2));
    return;
  }
  if (command === "status") {
    const wait = arg("--wait")?.split(",").map((s) => s.trim()).filter(Boolean);
    const timeout = Math.min(Number(arg("--timeout") ?? 300), 540) * 1000;
    const started = Date.now();
    let result = status();
    while (wait?.length && !wait.includes(result.phase) && result.phase !== "unknown" && Date.now() - started < timeout) {
      await new Promise((resolve) => setTimeout(resolve, 15_000));
      result = status();
    }
    if (wait?.length) result.waited = { for: wait, seconds: Math.round((Date.now() - started) / 1000), reached: wait.includes(result.phase) };
    console.log(JSON.stringify(result, null, 2));
    return;
  }
  console.error("usage: roadblue.mjs preflight | status [--wait <phases>] [--timeout <seconds>]");
  process.exit(2);
}

await main();
