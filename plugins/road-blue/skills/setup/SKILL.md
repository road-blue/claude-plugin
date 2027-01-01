---
name: setup
description: Set up road.blue on the current GitHub repository, end to end. Walks the customer through checking the repository is supported, installing the road.blue GitHub App, choosing which services road.blue sets up (automatic checks in CI, a SonarQube Cloud code quality and security review, Dependabot dependency updates), connecting their own SonarQube Cloud organization if they chose it, reviewing and merging the "Add code quality checks" pull request, and seeing the services work on a pull request. It checks every step with git and the GitHub CLI and resumes wherever the customer left off. Use whenever someone wants to install, set up, connect, finish setting up, or fix the setup of road.blue (also called SafeDeployGithub), its services, or its code quality checks and PR comments, or asks why road.blue has not commented on their pull requests yet.
---

# Set up road.blue on this repository

road.blue brings cutting-edge pipeline tools to the customer's project to raise its quality, robustness and security, and makes them easy: it sets them up and interprets what they find. For each repository, the customer chooses which services road.blue sets up:

- **Automatic checks on every change** (CI): the repository's lint, tests and build run in its own GitHub Actions on every pull request.
- **Code quality and security review** (SonarQube Cloud, in an organization the customer owns): a road.blue comment and a "Code quality" check on every pull request, with what to fix and how.
- **Dependency updates and security alerts** (Dependabot, by GitHub): pull requests that keep the project's packages up to date.

Your job is to get the customer from nothing to the services they chose working on a pull request, with as little effort and confusion on their side as possible. Some steps happen in their browser (GitHub, SonarQube Cloud, the road.blue platform), so you can't click them yourself: say exactly what to click, open the page for them, then check the result yourself instead of taking their word for it.

## Links

- road.blue platform: https://app.road.blue (sign in, install, choose services, connect SonarQube Cloud, see each repository's status)
- GitHub App page: https://github.com/apps/road-blue
- SonarQube Cloud: https://sonarcloud.io/login, tokens at https://sonarcloud.io/account/access-tokens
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
  | `first_analysis_running` | SonarQube Cloud only: its workflow is on the default branch; the first analysis has not finished |
  | `first_analysis_failed` | SonarQube Cloud only: the first analysis on the default branch failed |
  | `active` | Set up. With SonarQube Cloud, the first analysis succeeded and pull requests now get comments; without it, the setup pull request is merged |

  `status` also says which services are set up: `servicesOnDefault` (files on the default branch) and `setupPr.services` (files in the setup pull request), each a list of `ci`, `sonarqube` and `dependabot`.

- **Resume where they are.** If `status` shows the repository is already further along, say so and skip ahead. Don't make anyone repeat steps that are already done.
- **Ask before any change.** Merging a pull request, creating a branch, pushing, or opening a pull request all change the customer's repository. Say what you are about to do and wait for a yes. Reading is always fine.
- **Keep secrets out of the chat.** The SonarQube Cloud token goes into the road.blue platform's form, not here. Don't ask for it, and don't run commands that print it. If the customer pastes a token into the chat anyway, don't use it: tell them it is now in the conversation history, suggest they revoke it on SonarQube Cloud and create a new one for the form.
- **One step at a time.** Give the customer one browser task, with the exact buttons to click, then wait for them to say it's done. Long lists of instructions get skipped.
- **Plain language.** The customer may not know SonarQube, Dependabot or GitHub Apps well. Briefly explain why each step is needed.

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

- `supported: true`: tell the customer what was detected (framework, package manager, tests) and pass on any `notes` in plain words. Keep two fields for step 3: `ci.runs` (what CI would run: `lint`, `test`, `build`) and `dependabot.existingConfig` (a Dependabot configuration the repository already has). No tests or coverage is fine: SonarQube Cloud still analyzes the code.
- `supported: false`: automatic setup won't work for this repository yet. Explain the `message` and read [references/troubleshooting.md](references/troubleshooting.md), "Unsupported repositories", for what they can do. Some reasons can be fixed in a minute, such as `ambiguous_lockfiles`. For the others (monorepo, bun, no package.json), stop the guided setup and say so honestly; installing would only end in "Needs manual setup".

Compatibility is checked on the default branch as GitHub has it, which is what road.blue's setup reads. Local changes that aren't pushed don't count.

Also run `status` now and resume from the step matching its phase:

| Phase | Go to |
| --- | --- |
| `not_set_up` | Step 2 (ask whether the app is installed and the services are chosen, and skip what is done) |
| `setup_pr_open` | Step 6 |
| `setup_pr_closed` | Step 6 (a closed setup PR needs a retry from the platform) |
| `first_analysis_running` or `first_analysis_failed` | Step 7 |
| `active` | Step 8, or wrap up if a pull request already shows a road.blue comment (`reporting`) |

### 2. Sign in to road.blue and install the GitHub App

Explain: the GitHub App is what lets road.blue open the setup pull request, store the SonarQube token as an Actions secret if they use SonarQube Cloud, and comment on pull requests. The customer chooses which repositories it can see.

1. Open https://app.road.blue and ask them to **sign in with GitHub**, using the GitHub account that owns or administers this repository.
2. On the home page, ask them to click **Install the GitHub App**. On GitHub:
   - pick the account that owns this repository (`repository.owner` from `preflight`; for an organization, the organization itself, not their personal account),
   - choose **Only select repositories** and include this repository (or all repositories, if they prefer),
   - click **Install**, then **Authorize** when GitHub asks. This confirms to road.blue that they have access to the installation.
3. GitHub sends them back to the platform. The home page's first step, **Install the GitHub App**, should now show as done.

Starting from the platform matters: if they install from GitHub's app page directly, the platform asks them to confirm the installation when they come back. That's fine, but it's an extra screen.

If the app was already installed on that account without this repository, they add it on GitHub under Settings → Applications (for an organization: the organization's Settings → GitHub Apps) → road.blue → Configure → Repository access.

You can't see the installation from here. Ask the customer what the platform shows. Nothing changes in the repository until they choose its services in step 3.

### 3. Choose what to set up

Explain: road.blue sets up only what they choose, for each repository, and nothing runs until they do. The platform explains each service's benefits and costs too; help them decide, using what `preflight` found:

| Service | What the project gains | What it costs or needs | From `preflight` |
| --- | --- | --- | --- |
| **Automatic checks on every change** (CI) | Broken code is caught before it reaches users: every change must still build, pass its tests and follow the code style. Problems show up within minutes, and reviewers don't spend time on what a machine can find. | Free for public repositories; private ones use the GitHub Actions minutes in their GitHub plan. Uses the lint, test and build scripts the project already has. | `ci.runs` lists what it would run. If it's empty, don't choose it: setup would stop at "Needs manual setup". They can add a script first. |
| **Code quality and security review** (SonarQube Cloud) | An expert review of every change: bugs, security weaknesses and code that will be hard to maintain are flagged before they are merged. A clear pass or fail on every pull request, with what to fix and how, in a comment they can paste into their AI coding tool. Shows how much of the code the tests cover. | A SonarQube Cloud account, which has a free plan (steps 4 and 5). The analysis runs in their GitHub Actions, like CI. | No tests is fine: the analysis runs without coverage. |
| **Dependency updates and security alerts** (Dependabot) | Keeps the third-party packages up to date, so known security holes get fixed instead of piling up. Warns when a package has a known vulnerability and proposes the fix. Small, regular updates instead of a risky big upgrade. | Free from GitHub. Its update pull requests run the checks, which use Actions minutes on private repositories. Alerts are turned on with one click in the repository's settings; the setup pull request links there. | If `dependabot.existingConfig` is set, road.blue keeps that file as it is and adds nothing for Dependabot. |

All three work well together, and most projects want all three. Don't push: if they only want one, that's fine.

1. Open https://app.road.blue/repositories. This repository shows **Choose services**, with the question "What should road.blue set up on <repository>?".
2. They tick the services they want and click **Set up <repository>**.

The same form lists **AI services** (AI reviews, AI harness configuration, AI fixes). They are on the Pro plan, each run is requested from the repository's page, and nothing is set up for them, so they are not part of this guide. Mention them only if the customer asks.

The choice can change until the setup pull request opens: under **Change services** on the same page (see [references/troubleshooting.md](references/troubleshooting.md), "Changing the services").

Next:

- They chose SonarQube Cloud and their GitHub account has no SonarQube Cloud connection yet (the repository shows **Waiting for SonarQube Cloud**): go to step 4.
- They chose SonarQube Cloud and the account is already connected: setup starts now; wait as in step 5.
- They didn't choose SonarQube Cloud: setup starts now. Skip steps 4 and 5 and wait for the setup pull request:

  ```sh
  node <skill dir>/scripts/roadblue.mjs status --wait setup_pr_open,active --timeout 300
  ```

  Then go to step 6. If the phase is still `not_set_up` after the wait, see [references/troubleshooting.md](references/troubleshooting.md), "Setup did not open a pull request".

### 4. Create a SonarQube Cloud organization

Only if they chose the code quality and security review.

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

When it's saved, road.blue starts setting up every repository of that account that was waiting for SonarQube Cloud. Wait for the setup pull request:

```sh
node <skill dir>/scripts/roadblue.mjs status --wait setup_pr_open,first_analysis_running,active --timeout 300
```

Setup usually takes under a minute. If the phase is still `not_set_up` after the wait, ask the customer what the platform's **Repositories** page shows for this repository, and see [references/troubleshooting.md](references/troubleshooting.md), "Setup did not open a pull request".

### 6. Review and merge the setup pull request

`status.setupPr` has the pull request, and `setupPr.services` says which services it sets up. Show the customer what it adds, from `gh pr diff <number> --repo <owner/repo>`. Depending on what they chose:

- **CI:** `.github/workflows/safe-deploy-github-ci.yml`, a workflow named "CI" that installs the dependencies and runs the project's lint, tests and build (those that exist) on every pull request and every push to the default branch. It holds no secret and can only read the repository, so pull requests from forks and from Dependabot run it too. A failing step fails the pull request's "CI" check.
- **SonarQube Cloud:** `sonar-project.properties`, which folders SonarQube analyzes and which files are tests; and `.github/workflows/safe-deploy-github-quality.yml`, a "Code quality" workflow that runs on pushes to the default branch and on pull requests. It installs dependencies with lifecycle scripts turned off, runs the tests with coverage if there are any, and runs the SonarQube Cloud scan with the `SONAR_TOKEN` secret road.blue added. Pull requests from forks and from Dependabot are skipped, because they can't read the secret.
- **Dependabot:** `.github/dependabot.yml`, weekly update pull requests for the packages, and for the GitHub Actions in the workflows if there are any, with minor and patch updates grouped together. A new release waits three days before Dependabot proposes it. If the repository already had a Dependabot configuration, the pull request doesn't touch it.

The workflows pin each GitHub Action to an exact commit, with the version in a comment next to it.

Summarize this briefly in your own words. Don't paste the whole diff unless they ask.

Then look at the pull request's own checks (`status.setupPrChecks`, or `gh pr checks <number> --repo <owner/repo>`). The workflows run on the setup pull request itself. If a "CI" step fails there, the project's own lint, tests or build are failing: merging is still fine, but every pull request will show the failure until they fix it. If the SonarQube scan step fails, see the troubleshooting reference before merging. Failing tests don't fail the "Code quality" workflow: road.blue lists them in the comment instead.

Ask whether to merge. If they agree, merge with a method the repository allows (`status.mergeMethods`; prefer `squash` if it's in the list):

```sh
gh pr merge <number> --repo <owner/repo> --squash
```

If branch protection requires a review or checks, `gh` refuses. Explain what's needed (an approving review from someone else, or waiting for checks). Don't use `--admin` to bypass protection unless the customer explicitly asks for it.

If they chose Dependabot, the pull request's "What you need to do" section asks them to turn on **Dependabot alerts** and **Dependabot security updates** in the repository's security settings (`https://github.com/<owner>/<repo>/settings/security_analysis`). road.blue can't do it for them: it needs administrator access to the repository, which road.blue doesn't ask for. Open the page and walk them through it after the merge.

If the phase was `setup_pr_closed`, the pull request was closed without merging. They can reopen it on GitHub, or retry setup from the platform's **Repositories** page, which opens a new one.

### 7. Wait for the first analysis

Only with SonarQube Cloud. Without it, the repository is **Active** as soon as the setup pull request is merged: go to step 8.

Merging runs the "Code quality" workflow on the default branch. This first analysis is what turns the repository **Active** in road.blue.

```sh
node <skill dir>/scripts/roadblue.mjs status --wait active,first_analysis_failed --timeout 480
```

It usually takes a few minutes, mostly installing dependencies. While waiting, tell them what happens next. On `first_analysis_failed`, open the run (`defaultBranchRun.url`, or `gh run view <databaseId> --repo <owner/repo> --log-failed`) and use the troubleshooting reference.

### 8. See it working on a pull request

When the phase is `active`, every new or updated pull request gets what they chose:

- **CI:** a "CI" check that passes only when the lint, tests and build pass. `status.latestCiRun` has the latest run.
- **SonarQube Cloud:** the road.blue comment and the "Code quality" check.
- **Dependabot:** nothing on their own pull requests. Dependabot opens its update pull requests on its own, weekly, starting soon after the merge, and only when there is something to update. With SonarQube Cloud, those pull requests get a neutral "Code quality" check titled "Analysis skipped for a Dependabot pull request", and no comment: GitHub doesn't give pull requests Dependabot opens the repository's secrets, so the analysis can't run. The check neither passes nor fails, the next analysis of the default branch covers the update once it's merged, and the "CI" check, if they chose it, still runs.

Offer to prove it with a small test pull request, if they chose CI or SonarQube Cloud. They may prefer to wait for their next real one, which is fine.

If they want the test, ask first, then:

1. Create a branch from the default branch, e.g. `road-blue/try-it`, with a harmless change. Suggest adding a line to the README. Any change triggers the workflows, no matter what the file is.
2. Push it and open a pull request titled e.g. "Try road.blue".
3. Wait for the results. Run `status` every minute or so for up to ~8 minutes. With SonarQube Cloud, wait until `reporting` shows this pull request with a `commentUrl` and a completed `check`, then share the comment link and the check's result. With CI only, wait until `gh pr checks <number> --repo <owner/repo>` shows the "CI" check completed, and share its result.
4. Offer to close the test pull request and delete the branch afterwards.

What the road.blue comment contains depends on the installation's plan. **Free** shows SonarQube Cloud's own issue messages, with copyable lists of issues and failing tests. **Pro** adds AI interpretation of the top issues: why each one matters and how to fix it. Either way, the "Code quality" check passes or fails with the SonarQube quality gate.

### 9. Wrap up

Briefly tell the customer:

- what is now set up: the app and, for each service they chose, its files (and for SonarQube Cloud, their organization and project and the `SONAR_TOKEN` secret),
- that other repositories under the same account need only steps 1, 3, 6 and 7: the app, and the SonarQube Cloud connection if they made one, are already done; adding a repository to the app's access puts it in **Choose services** on the platform,
- where to see status and settings: https://app.road.blue (Repositories and Settings pages),
- how to remove road.blue: uninstall the app on GitHub, and delete the files the setup pull request added (the workflow files, `sonar-project.properties`, `.github/dependabot.yml`); https://app.road.blue/security says what happens to their data,
- where to get help: the road.blue Discord server, https://discord.gg/J5MRdmk24W. Mention once, without pushing it, that they can also order a top-tier engineer there to review their code, configure their AI coding tools or fix what the review finds, paid by the hour.

## When something goes wrong

Read [references/troubleshooting.md](references/troubleshooting.md). It covers unsupported repositories, changing the services, setup that doesn't start or fails, CI with nothing to run, a token SonarQube rejects, scan failures (including Automatic Analysis), Dependabot pull requests, and pull requests without a comment. If nothing there helps, say so plainly and point the customer to the repository's status on the platform and to the road.blue Discord server (https://discord.gg/J5MRdmk24W) for help. Don't guess at fixes inside road.blue's own systems.
