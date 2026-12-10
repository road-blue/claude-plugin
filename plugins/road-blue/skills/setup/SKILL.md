---
name: setup
description: Set up road.blue on the current GitHub repository, end to end. Walks the customer through checking the repository is supported, installing the road.blue GitHub App, choosing the services to set up (automatic lint, test and build checks; a SonarQube Cloud code quality and security review; Dependabot dependency updates and alerts), connecting their own SonarQube Cloud organization if they chose it, reviewing and merging the "Add code quality checks" pull request, and seeing it work on a pull request. It checks every step with git and the GitHub CLI and resumes wherever the customer left off. Use whenever someone wants to install, set up, connect, finish setting up, or fix the setup of road.blue (also called SafeDeployGithub) or its code quality checks, CI checks, Dependabot setup and PR comments, or asks why road.blue has not commented on their pull requests yet.
---

# Set up road.blue on this repository

road.blue brings cutting-edge pipeline tools to the customer's project to raise its quality, robustness and security, and makes them easy: it sets them up and interprets what they find in a comment and a "Code quality" check on every pull request. The customer chooses, for each repository, which of three services road.blue sets up:

| Service | Tool | What the setup pull request adds |
| --- | --- | --- |
| **Automatic checks on every change** | Lint, tests and build, in GitHub Actions | A "CI" workflow running the repository's own lint, test and build scripts on every push and pull request |
| **Code quality and security review** | SonarQube Cloud, in an organization the customer owns | A "Code quality" workflow and `sonar-project.properties`; road.blue comments on every pull request |
| **Dependency updates and security alerts** | Dependabot, by GitHub | `.github/dependabot.yml`; the customer turns on alerts in the repository's settings |

Everything runs in the repository's own GitHub Actions.

Your job is to get the customer from nothing to the services they chose working on a pull request, with as little effort and confusion on their side as possible. Some steps happen in their browser (GitHub, SonarQube Cloud, the road.blue platform), so you can't click them yourself: say exactly what to click, open the page for them, then check the result yourself instead of taking their word for it.

## Links

- road.blue platform: https://app.road.blue (sign in, install, connect SonarQube Cloud, see each repository's status)
- GitHub App page: https://github.com/apps/road-blue
- SonarQube Cloud: https://sonarcloud.io/login, tokens at https://sonarcloud.io/account/access-tokens
- Repositories page (choose services, see each repository's status): https://app.road.blue/repositories
- Security and data handling: https://app.road.blue/security
- road.blue Discord server (help, feature requests, Engineer on demand): https://discord.gg/J5MRdmk24W

To open a link for the customer, use `open <url>` on macOS, `xdg-open <url>` on Linux or `start <url>` on Windows. Always print the link as well, in case the browser does not open.

## How to work

- **Check, don't assume.** The helper script reads what GitHub shows. Run it at the start, and after every browser step, to know where things stand:

  ```sh
  node <this skill's directory>/scripts/roadblue.mjs preflight
  node <this skill's directory>/scripts/roadblue.mjs status
  node <this skill's directory>/scripts/roadblue.mjs status --wait <phase>[,<phase>…] --timeout 300
  ```

  The script is read-only and prints JSON. `status --wait` polls every 15 seconds until the phase is one of those listed or the timeout passes. Give its Bash call a timeout a little longer than `--timeout`, e.g. 360000 ms for `--timeout 300`. The phases are:

  | Phase | Meaning |
  | --- | --- |
  | `not_set_up` | No setup pull request yet, and none of road.blue's files on the default branch |
  | `setup_pr_open` | The "Add code quality checks" pull request is open |
  | `setup_pr_closed` | The setup pull request was closed without merging |
  | `first_analysis_running` | The SonarQube Cloud workflow is on the default branch; the first analysis has not finished |
  | `first_analysis_failed` | The first analysis on the default branch failed |
  | `active` | Set up. With SonarQube Cloud: the first analysis succeeded and pull requests now get comments. Without it: the setup pull request is merged |

  `status` also says which services are on the default branch (`servicesOnDefault`), the files of an open setup pull request (`setupPrFiles`), the latest CI run (`ciRun`), and, with Dependabot, whether alerts and security updates are on (`dependabot`). The platform knows which services the customer chose before any of this shows on GitHub; the script doesn't, so ask the customer when you need to know.

- **Resume where they are.** If `status` shows the repository is already further along, say so and skip ahead. Don't make anyone repeat steps that are already done.
- **Ask before any change.** Merging a pull request, creating a branch, pushing, or opening a pull request all change the customer's repository. Say what you are about to do and wait for a yes. Reading is always fine.
- **Keep secrets out of the chat.** The SonarQube Cloud token goes into the road.blue platform's form, not here. Don't ask for it, and don't run commands that print it. If the customer pastes a token into the chat anyway, don't use it: tell them it is now in the conversation history, suggest they revoke it on SonarQube Cloud and create a new one for the form.
- **One step at a time.** Give the customer one browser task, with the exact buttons to click, then wait for them to say it's done. Long lists of instructions get skipped.
- **Plain language.** The customer may not know SonarQube or GitHub Apps well. Briefly explain why each step is needed.

## Steps

### 1. Check the repository

Run `preflight`. Handle `problems` first:

| Problem | What to do |
| --- | --- |
| `not_a_git_repository`, `no_github_remote` | Ask the customer to open Claude Code in a clone of the GitHub repository they want to set up. |
| `gh_not_installed` | Ask them to install the GitHub CLI (https://cli.github.com), then run `gh auth login`. |
| `gh_not_authenticated` | Ask them to run `gh auth login` in their terminal (it is interactive, so they run it themselves; suggest typing `! gh auth login` here). |
| `repository_not_found_on_github` | Their GitHub account can't see the repository: check that `gh auth status` shows the right account. |
| `not_repository_admin` | Installing the app and merging the setup PR need admin rights on the repository (or an organization owner for an organization). Explain this; they may need to ask an owner. They can still continue if someone else will do those steps. |
| `repository_archived` | An archived repository can't be set up. Stop here. |

Then read `compatibility`:

- `supported: true`: tell the customer what was detected (framework, package manager, tests, and what the automatic checks would run: `ci.runs`) and pass on any `notes` in plain words. No tests or coverage is fine: the analysis still runs. An empty `ci.runs` means the automatic checks would have nothing to run: they should choose the other services, or add a lint, test or build script first.
- `supported: false`: automatic setup won't work for this repository yet. Explain the `message` and read [references/troubleshooting.md](references/troubleshooting.md), "Unsupported repositories", for what they can do. Some reasons can be fixed in a minute, such as `ambiguous_lockfiles`. For the others (monorepo, bun, no package.json), stop the guided setup and say so honestly; installing would only end in "Needs manual setup".

Compatibility is checked on the default branch as GitHub has it, which is what road.blue's setup reads. Local changes that aren't pushed don't count.

Also run `status` now and resume from the step matching its phase:

| Phase | Go to |
| --- | --- |
| `not_set_up` | Step 2. If the app is already installed, ask what the platform's Repositories page shows for this repository: "Choose services" is step 3, "Waiting for SonarQube Cloud" is step 4 |
| `setup_pr_open` | Step 6 |
| `setup_pr_closed` | Step 6 (a closed setup PR needs a retry from the platform) |
| `first_analysis_running` or `first_analysis_failed` | Step 7 |
| `active` | Step 8, or wrap up if a pull request already shows a road.blue comment (`reporting`). With Dependabot, check `dependabot` first: alerts off means step 6's settings task is still to do |

### 2. Sign in to road.blue and install the GitHub App

Explain: the GitHub App is what lets road.blue add the setup pull request, store the SonarQube token as an Actions secret when they use SonarQube Cloud, and comment on pull requests. The customer chooses which repositories it can see.

1. Open https://app.road.blue and ask them to **sign in with GitHub**, using the GitHub account that owns or administers this repository.
2. On the home page, ask them to click **Install the GitHub App**. On GitHub:
   - pick the account that owns this repository (`repository.owner` from `preflight`; for an organization, the organization itself, not their personal account),
   - choose **Only select repositories** and include this repository (or all repositories, if they prefer),
   - click **Install**, then **Authorize** when GitHub asks. This confirms to road.blue that they have access to the installation.
3. GitHub sends them back to the platform. The home page's first step, **Install the GitHub App**, should now show as done.

Starting from the platform matters: if they install from GitHub's app page directly, the platform asks them to confirm the installation when they come back. That's fine, but it's an extra screen.

If the app was already installed on that account without this repository, they add it on GitHub under Settings → Applications (for an organization: the organization's Settings → GitHub Apps) → road.blue → Configure → Repository access.

You can't see the installation from here. Ask the customer what the platform shows. Setup itself waits for step 3, so the repository won't change yet.

### 3. Choose the services

Nothing runs on a repository until the customer chooses what road.blue sets up there. Explain the three services in plain words, from the table at the top, and help them decide:

- **Automatic checks** catch broken code before it reaches users: every change must still build, pass its tests and follow the code style. Free for public repositories; private ones use the Actions minutes in their GitHub plan. It runs the lint, test and build scripts the project already has (`compatibility.ci.runs` from step 1). If that list is empty, it has nothing to run: leave it out.
- **Code quality and security review** flags bugs, security weaknesses and hard-to-maintain code on every pull request, with a clear pass or fail and what to fix. It needs a SonarQube Cloud account, which has a free plan: steps 4 and 5.
- **Dependency updates and security alerts** keep the packages the project is built on up to date, in small regular pull requests, and warn about known vulnerabilities. Free from GitHub; its pull requests run the other checks, which use Actions minutes on private repositories.

All three work together, and the platform ticks all three by default. Unless the customer has a reason to leave one out, suggest keeping them.

1. Open https://app.road.blue/repositories. Each repository waiting for a choice shows "Choose services" with the three services, their benefits and costs.
2. For this repository, they tick the services they want and click **Set up <repository>**.

Ask which services they chose: the rest of the steps depend on it. If SonarQube Cloud is among them and not connected yet, the repository shows "Waiting for SonarQube Cloud": go to step 4. Otherwise setup starts right away. Wait for the setup pull request, then go to step 6:

```sh
node <skill dir>/scripts/roadblue.mjs status --wait setup_pr_open,first_analysis_running,active --timeout 300
```

If the phase is still `not_set_up` after the wait, ask what the Repositories page shows for this repository, and see [references/troubleshooting.md](references/troubleshooting.md), "Setup did not open a pull request". With only Dependabot chosen and a Dependabot configuration already in the repository, there's nothing to add: the platform shows **Active** with no pull request, and `status` stays `not_set_up`. Skip to the Dependabot settings in step 6.

They can change the choice later with **Change services** on the same page, until the setup pull request opens.

### 4. Create a SonarQube Cloud organization

Only if they chose the code quality and security review, and haven't connected SonarQube Cloud for this GitHub account yet. Otherwise skip to step 6.

Explain: SonarQube Cloud does the code analysis. The organization is the customer's own, on the free plan, so their code analysis stays in their account. road.blue only gets a token to create the project and its webhook.

Guide them through these steps one at a time. The platform shows the same steps.

1. Open https://sonarcloud.io/login and click **GitHub**, with the same GitHub account they signed in to road.blue with.
2. Click **+** (top right) → **Create new organization**, then **GitHub**. GitHub asks where to install SonarQube Cloud's own app: pick **the same account that owns this repository** (where they installed road.blue) and allow it on the same repositories. Back in SonarQube Cloud, choose the **Free** plan and click **Create organization**.
3. **Important:** on the next screen, **Analyze projects**, they should *not* import or analyze the repository. road.blue creates the project itself. Importing it there turns on SonarQube's *Automatic Analysis*, which blocks the analysis road.blue runs in GitHub Actions. If they already did it, that's usually fine: setup turns Automatic Analysis off again.
4. Ask for the **organization key**. It's in the address bar of the organization's pages, `sonarcloud.io/organizations/<key>`, and in the organization's menu under **Organization settings**, in the **Key** field. The key isn't secret, so they can paste it here. Check that it exists:

   ```sh
   curl -s "https://sonarcloud.io/api/organizations/search?organizations=<key>"
   ```

   An entry under `organizations` means it exists. An empty list usually means a typo. Keys are lower case.

If they already have a SonarQube Cloud organization for this GitHub account, they can reuse it: skip to the key.

### 5. Connect SonarQube Cloud on the platform

1. Ask them to create a personal access token at https://sonarcloud.io/account/access-tokens (My account → Access tokens). Under **Personal Tokens**, they type a name such as `road.blue`, set **Expires in** to **No expiration** and click **Generate Token**. A token that expires stops their reports when it does. SonarQube shows it only once, so they copy it right away.
2. On the road.blue platform home page, under **Connect SonarQube Cloud**, they paste the **organization key** and the **token**, then save. The token must belong to an administrator of that organization, which they are if they created it.
3. Remind them: paste the token in the platform, not in this chat.

When it's saved, road.blue starts setting up the repositories that were waiting for it. Wait for the setup pull request:

```sh
node <skill dir>/scripts/roadblue.mjs status --wait setup_pr_open,first_analysis_running,active --timeout 300
```

Setup usually takes under a minute. If the phase is still `not_set_up` after the wait, ask the customer what the platform's **Repositories** page shows for this repository, and see [references/troubleshooting.md](references/troubleshooting.md), "Setup did not open a pull request".

### 6. Review and merge the setup pull request

`status.setupPr` has the pull request and `status.setupPrFiles` its files: they depend on the services chosen. Show the customer what it adds, from `gh pr diff <number> --repo <owner/repo>`:

- `.github/workflows/safe-deploy-github-ci.yml` (automatic checks): a "CI" workflow that runs on pushes to the default branch and on pull requests. It installs dependencies, then runs the repository's lint, tests and build, those it has. A failing step fails the pull request's check. It uses no secret, so it runs on pull requests from forks and Dependabot too.
- `sonar-project.properties` (code quality review): which folders SonarQube analyzes and which files are tests.
- `.github/workflows/safe-deploy-github-quality.yml` (code quality review): a "Code quality" workflow that runs on pushes to the default branch and on pull requests. It installs dependencies with lifecycle scripts turned off, runs the tests with coverage if there are any, and runs the SonarQube Cloud scan with the `SONAR_TOKEN` secret road.blue added. Pull requests from forks and from Dependabot are skipped, because GitHub doesn't give them the secret.
- `.github/dependabot.yml` (dependency updates): once a week, Dependabot opens pull requests updating the packages, and the GitHub Actions the workflows use, with minor and patch updates grouped. A new release waits three days before Dependabot proposes it, so a compromised release is usually caught first. If the repository already had a Dependabot configuration, road.blue keeps it and adds nothing (`status.existingDependabotConfig`).

Summarize this briefly in your own words. Don't paste the whole diff unless they ask.

Then look at the pull request's own checks (`status.setupPrChecks`, or `gh pr checks <number> --repo <owner/repo>`). The workflows run on the setup pull request itself. If the SonarQube scan step fails there, see the troubleshooting reference before merging. Failing tests don't fail the "Code quality" workflow: road.blue lists them in the comment instead. They do fail the "CI" check: that's its job. If CI fails on the setup pull request, the problem is already on the default branch (a lint error, a failing test, a broken build). Explain it; they can merge anyway and fix it next, or fix it first.

Ask whether to merge. If they agree, merge with a method the repository allows (`status.mergeMethods`; prefer `squash` if it's in the list):

```sh
gh pr merge <number> --repo <owner/repo> --squash
```

If branch protection requires a review or checks, `gh` refuses. Explain what's needed (an approving review from someone else, or waiting for checks). Don't use `--admin` to bypass protection unless the customer explicitly asks for it.

If the phase was `setup_pr_closed`, the pull request was closed without merging. They can reopen it on GitHub, or retry setup from the platform's **Repositories** page, which opens a new one.

**With Dependabot**, one more browser task, which road.blue can't do because it doesn't ask for administration rights on the repository: turn on **Dependabot alerts** and **Dependabot security updates** in the repository's security settings (`status.dependabot.settingsUrl`, `https://github.com/<owner>/<repo>/settings/security_analysis`, also linked in the pull request). Alerts warn them about known vulnerabilities in their packages; security updates open the pull request that fixes one. Run `status` afterwards: `dependabot.alerts` and `dependabot.securityUpdates` should be `true` (`null` means GitHub didn't say, usually because the account isn't an admin of the repository).

### 7. Wait for the first analysis

Only with the code quality review. Without it, merging is the end of the setup: the repository is **Active** in road.blue, and `status` says `active`. Go to step 8.

Merging runs the workflow on the default branch. This first analysis is what turns the repository **Active** in road.blue.

```sh
node <skill dir>/scripts/roadblue.mjs status --wait active,first_analysis_failed --timeout 480
```

It usually takes a few minutes, mostly installing dependencies. While waiting, tell them what happens next. On `first_analysis_failed`, open the run (`defaultBranchRun.url`, or `gh run view <databaseId> --repo <owner/repo> --log-failed`) and use the troubleshooting reference.

### 8. See it working on a pull request

When the phase is `active`, every new or updated pull request runs the services they chose: the "CI" check with the automatic checks, and the road.blue comment and "Code quality" check with the code quality review. Offer to prove it with a small test pull request. They may prefer to wait for their next real one, which is fine.

If they want the test, ask first, then:

1. Create a branch from the default branch, e.g. `road-blue/try-it`, with a harmless change. Suggest adding a line to the README. Any change triggers the workflow, no matter what the file is.
2. Push it and open a pull request titled e.g. "Try road.blue".
3. With the code quality review, wait for the comment: run `status` every minute or so for up to ~8 minutes, until `reporting` shows this pull request with a `commentUrl` and a completed `check`. Then share the comment link and the check's result. With the automatic checks, show the "CI" check from `gh pr checks <number> --repo <owner/repo>` once it finishes.
4. Offer to close the test pull request and delete the branch afterwards.

Dependabot's own pull requests come later, on its weekly schedule, so there's nothing to test there now. When they come, the automatic checks run on them as on any pull request, but the code quality review doesn't: GitHub doesn't give Dependabot's pull requests the `SONAR_TOKEN` secret. road.blue gives them a neutral "Code quality" check ("Analysis skipped for a Dependabot pull request") and no comment, so they aren't left waiting.

What the comment contains depends on the installation's plan. **Free** shows SonarQube Cloud's own issue messages, with copyable lists of issues and failing tests. **Pro** adds AI interpretation of the top issues: why each one matters and how to fix it. Either way, the "Code quality" check passes or fails with the SonarQube quality gate.

### 9. Wrap up

Briefly tell the customer:

- what is now set up: the app, and for the services they chose, the "CI" workflow; their SonarQube Cloud organization and project, the "Code quality" workflow and the `SONAR_TOKEN` secret; the Dependabot configuration and alerts,
- that other repositories under the same account need only steps 1, 3, 6 and 7: the app and the SonarQube connection are already done. Adding a repository to the app's access puts it on the Repositories page, where they choose its services,
- where to see status and settings: https://app.road.blue (Repositories and Settings pages),
- how to remove road.blue: uninstall the app on GitHub, and delete the files the setup added (`.github/workflows/safe-deploy-github-ci.yml`, `.github/workflows/safe-deploy-github-quality.yml`, `sonar-project.properties`, `.github/dependabot.yml`, those that are there); https://app.road.blue/security says what happens to their data,
- where to get help: the road.blue Discord server, https://discord.gg/J5MRdmk24W. Mention once, without pushing it, that they can also order a top-tier engineer there to review their code, configure their AI coding tools or fix what the review finds, paid by the hour, until road.blue does these itself.

## When something goes wrong

Read [references/troubleshooting.md](references/troubleshooting.md). It covers unsupported repositories, setup that doesn't start or fails, a token SonarQube rejects, scan and CI failures (including Automatic Analysis), Dependabot, and pull requests without a comment. If nothing there helps, say so plainly and point the customer to the repository's status on the platform and to the road.blue Discord server (https://discord.gg/J5MRdmk24W) for help. Don't guess at fixes inside road.blue's own systems.
