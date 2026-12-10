# Troubleshooting road.blue setup

Read the section that matches what you see. The platform's **Repositories** page (https://app.road.blue/repositories) shows each repository's status. For a failed or manual setup it also shows "What happened", the exact reason road.blue recorded. Ask the customer to read it to you when GitHub alone doesn't explain the problem.

| Platform status | Meaning |
| --- | --- |
| Choose services | Nothing runs until the customer chooses what to set up on this repository, on the same page: step 3. |
| Queued | Setup starts shortly. |
| Waiting for SonarQube Cloud | SonarQube Cloud was chosen, and the GitHub account has no working connection yet: do steps 4 and 5. |
| Setting up | road.blue is preparing the setup pull request with the chosen services (with SonarQube Cloud, also its project, webhook and secret). It retries a few times on its own if a step fails. |
| Setup pull request open | Merge the "Add code quality checks" pull request. With SonarQube Cloud, this status stays until the first analysis on the default branch arrives. |
| Active | Done: the chosen services run on every pull request. |
| Setup failed | A step failed. "What happened" says which; fix the cause, then click **Retry setup**. |
| Needs manual setup | The repository isn't supported (see below), or the automatic checks were chosen with nothing to run. **Retry setup** is offered after a fix. |

While the status is Choose services, Waiting for SonarQube Cloud, Setup failed or Needs manual setup, **Change services** on the Repositories page changes the chosen services and starts the setup again. Once the setup pull request is open, the choice is fixed.

## Contents

- Unsupported repositories
- Nothing for the automatic checks to run
- Setup did not open a pull request
- SonarQube Cloud rejects the token
- The SonarQube Cloud scan fails in the workflow
- The "CI" check fails
- The repository stays "Setup pull request open" after merging
- A pull request has no road.blue comment
- Dependabot
- Several GitHub accounts or organizations

## Unsupported repositories

Automatic setup supports one JavaScript or TypeScript app per repository: Next.js, Vite or plain Node, with npm, pnpm or yarn, and a `package.json` at the root.

| Reason (`compatibility.reason`) | What the customer can do |
| --- | --- |
| `ambiguous_lockfiles` | Lockfiles for several package managers. Offer, with their go-ahead, to delete the unused lockfiles or set `"packageManager": "<name>@<version>"` in `package.json`. The fix must reach the default branch (through a pull request if they work that way) before setup reads it. If road.blue already marked the repository "Needs manual setup", they click **Retry setup** afterwards. |
| `invalid_package_json` | Fix the JSON syntax of the root `package.json` on the default branch, then retry. |
| `unsupported_package_manager` | bun, or another manager declared in `packageManager`. Not supported yet. |
| `monorepo` | Workspaces, turbo/nx/lerna/rush, or packages under `apps/` or `packages/`. Not supported yet. |
| `no_package_json` | Not a JavaScript/TypeScript project at the root. Not supported yet. |

For the unsupported cases, the honest answer is: automatic setup can't do this repository today. They can ask on the road.blue Discord server (https://discord.gg/J5MRdmk24W) for help with a manual setup, or add SonarQube Cloud's scanner to their own workflow by following SonarQube Cloud's documentation (road.blue's comments won't appear then). Don't try to make the repository look supported, for example by hiding workspaces: setup would fail later, or analyze the wrong code.

## Nothing for the automatic checks to run

"Needs manual setup" with "We found nothing for CI to run": the automatic checks were chosen, but the root `package.json` has no `lint`, `test` or `build` script and there are no tests. The `ci.runs` list from `preflight` is empty. Either add one of these scripts on the default branch, or use **Change services** to choose other services. Either starts the setup again.

## Setup did not open a pull request

`status` stays at `not_set_up` after choosing the services (or after connecting SonarQube Cloud). Go through these in order:

1. **Is this repository in the app's access?** If they chose "Only select repositories" without this one, setup never starts. They add it on GitHub: Settings → Applications (or the organization's Settings → GitHub Apps) → road.blue → Configure → Repository access. Adding it puts it on the Repositories page.
2. **Were the services chosen?** A repository showing "Choose services" waits for the customer: step 3.
3. **With SonarQube Cloud: was the connection saved for the right account?** The connection belongs to the GitHub account or organization where the app is installed. If they have several, the platform lists the accounts that still need SonarQube Cloud; this repository's owner must show "SonarQube Cloud: Connected".
4. **What does the Repositories page say?** "Setting up" for more than a few minutes means road.blue is retrying a failing step: the "What happened" text says which. "Setup failed" or "Needs manual setup": see the other sections.
5. **The files are already on the default branch.** If `status.servicesOnDefault` shows the chosen services, there's no pull request to merge: continue at step 7 (with SonarQube Cloud) or step 8.
6. **Only Dependabot, and the repository already has a configuration.** road.blue keeps the existing `.github/dependabot.yml` and has nothing to add, so it marks the repository Active without a pull request (`status.existingDependabotConfig: true`). Only the Dependabot settings from step 6 are left.

## SonarQube Cloud rejects the token

Messages like "The saved SonarQube Cloud token is not allowed to administer projects in the organization …", or the platform showing "Token not working":

- The token must be a **personal access token** of a user who **administers** the SonarQube Cloud organization. A token from someone with fewer rights can't create projects or webhooks.
- The organization key must be the one the token's user administers. Keys are lower case; check it with the `organizations/search` call from step 3.
- Tokens can expire or be revoked. They create a new one at https://sonarcloud.io/account/access-tokens, with **Expires in** set to **No expiration**, and paste it on the platform: the home page while it asks for a connection, otherwise Settings → **Replace the token**. Then click **Retry setup** on the repository if it shows "Setup failed".

## The SonarQube Cloud scan fails in the workflow

Open the failed run: `gh run view <id> --repo <owner/repo> --log-failed`. The usual causes:

- **"You are running CI analysis while Automatic Analysis is enabled"**: the project was imported in SonarQube Cloud with Automatic Analysis on. Setup normally turns it off. If the error persists, they turn it off in SonarQube Cloud: the project → Administration → Analysis Method → turn off Automatic Analysis. Then re-run the workflow (`gh run rerun <id> --repo <owner/repo>`, after asking).
- **Missing or rejected `SONAR_TOKEN`**: road.blue writes this Actions secret during setup. If someone deleted it or the token was revoked, update the token on the platform and retry setup, which writes the secret again. Never ask the customer to paste the token here so you can set the secret yourself.
- **Dependency install fails** (`npm ci`, `pnpm install --frozen-lockfile`, `yarn install --frozen-lockfile` or `--immutable`, always with lifecycle scripts off): usually the lockfile is out of date with `package.json`. That's the customer's project to fix: suggest updating and committing the lockfile.
- **Failing tests do not fail the workflow.** The test step continues on error, and road.blue lists the failing tests in the pull request comment.
- **Pull requests from forks are skipped on purpose**: they can't read the secret.

## The "CI" check fails

The "CI" workflow runs the repository's own lint, tests and build, and a failing step fails the check: that's its job. Open the run: `gh run view <id> --repo <owner/repo> --log-failed` (`status.ciRun` has the latest on the default branch). The cause is in the project, not in road.blue: a lint error, a failing test, a build error, or dependencies that won't install from the lockfile. Help the customer fix it like any other failing build. Unlike the "Code quality" workflow, CI installs dependencies with their lifecycle scripts on, as the project's own build needs them.

## The repository stays "Setup pull request open" after merging

That status lasts until SonarQube Cloud's analysis of the default branch reaches road.blue. Check `status.defaultBranchRun`:

- Still running: wait (`status --wait active,first_analysis_failed`).
- Failed: see the scan section above.
- Succeeded, but the platform still shows "Setup pull request open" after ~10 minutes: SonarQube Cloud's webhook may not have reached road.blue. Pushing another commit to the default branch triggers a new analysis. If that doesn't help, it's on road.blue's side: tell the customer to contact road.blue support, and don't try to fix it from the repository.

## A pull request has no road.blue comment

- The repository must be **Active** (or at least have the workflow on the default branch).
- The pull request must come from a branch in the same repository, not a fork.
- The "Code quality" workflow must have run on the pull request's latest commit: `gh pr checks <number> --repo <owner/repo>`. The comment comes a little after the SonarQube scan finishes, once SonarQube Cloud has processed the analysis.
- A "Code quality" check from the road.blue app with no comment yet usually means the analysis is still processing: wait a minute and run `status` again.
- Pull requests opened before the setup was merged get the comment on their next push.
- The comment comes only with the code quality review. With only the automatic checks or Dependabot, pull requests get the "CI" check and no road.blue comment.
- Dependabot's pull requests never get the comment: GitHub doesn't give them the `SONAR_TOKEN` secret, so the analysis is skipped and road.blue posts a neutral "Code quality" check, "Analysis skipped for a Dependabot pull request". The automatic checks still run on them.

## Dependabot

- **No Dependabot pull requests yet.** Dependabot checks once a week, and waits three days after a release before proposing it. Nothing to update means no pull request. The repository's **Insights → Dependency graph → Dependabot** tab shows when it last checked and any errors.
- **No alerts.** Alerts and security updates are a repository setting road.blue can't change: `status.dependabot` shows them, and `status.dependabot.settingsUrl` is where the customer turns them on.
- **The repository already had a `dependabot.yml`.** road.blue keeps it as it is. Its own configuration starts with "Added by road.blue"; `status.existingDependabotConfig: true` means the one on the default branch is the customer's.
- **Dependabot pull requests have a neutral "Code quality" check.** On purpose: see "A pull request has no road.blue comment".

## Several GitHub accounts or organizations

Each GitHub account or organization gets its own installation and its own SonarQube Cloud connection. To add another, they use **Add another GitHub account** on the platform home page, then connect SonarQube Cloud for it (one at a time; the platform asks which). Repositories in an account that is already connected need no further SonarQube steps.
