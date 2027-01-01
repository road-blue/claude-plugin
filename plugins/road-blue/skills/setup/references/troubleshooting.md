# Troubleshooting road.blue setup

Read the section that matches what you see. The platform's **Repositories** page (https://app.road.blue/repositories) shows each repository's status. For a failed or manual setup it also shows "What happened", the exact reason road.blue recorded. Ask the customer to read it to you when GitHub alone doesn't explain the problem.

| Platform status | Meaning |
| --- | --- |
| Choose services | Nothing runs until the customer chooses what to set up on this repository: step 3. |
| Queued | Setup starts shortly. |
| Waiting for SonarQube Cloud | They chose SonarQube Cloud, and the GitHub account has no working SonarQube Cloud connection yet: steps 4 and 5. |
| Setting up | road.blue is preparing the setup pull request with the services they chose (and, with SonarQube Cloud, the project, webhook and secret). It retries a few times on its own if a step fails. |
| Setup pull request open | Merge the "Add code quality checks" pull request. With SonarQube Cloud, this status stays until the first analysis on the default branch arrives. |
| Active | Done: the services they chose run on every pull request. "AI reviews only" means only AI services were chosen: nothing was set up. |
| Setup failed | A step failed. "What happened" says which; fix the cause, then click **Retry setup**. |
| Needs manual setup | road.blue can't set up this repository automatically with the services they chose. "What happened" says why: an unsupported repository (see below), or CI with nothing to run. |

The platform's **Services** line on each repository lists what was chosen: CI checks, SonarQube Cloud, Dependabot, and any AI services.

## Contents

- Unsupported repositories
- Changing the services
- CI has nothing to run
- Setup did not open a pull request
- SonarQube Cloud rejects the token
- The SonarQube Cloud scan fails in the workflow
- The repository stays "Setup pull request open" after merging
- A pull request has no road.blue comment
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

## Changing the services

On the platform's **Repositories** page, **Change services** under the repository opens the same form as step 3. What can change depends on the status:

| Status | Setup services (CI, SonarQube Cloud, Dependabot) |
| --- | --- |
| Choose services, Waiting for SonarQube Cloud, Setup failed, Needs manual setup | Can change: setup hasn't run to the end, and the choice may be what blocked it. Saving queues the setup again. |
| Setup pull request open | Can't change: "The setup pull request is open, so the services cannot change now. Merge or close it first." After closing it, they click **Retry setup**, or change the services if the status allows it. |
| Active | Can't change yet: "This repository is already set up. Changing its services is not available yet." (A repository with AI reviews only can still add setup services.) To add a service by hand, they can follow the tool's own documentation; ask on the Discord server for help. |

AI services can be turned on or off in any status, on the Pro plan, with **Change services** (or **Change AI reviews** when the setup services can't change). Turning them on or off never touches the repository's files.

Dropping SonarQube Cloud from a repository in **Waiting for SonarQube Cloud** starts its setup at once, without a SonarQube connection.

## CI has nothing to run

"What happened" says: "We found nothing for CI to run: the repository's package.json has no lint, test or build script, and we found no tests. Add one of these scripts, or choose other services, then set the repository up again."

`preflight` shows the same thing as an empty `ci.runs`. CI runs only what the project already has: a non-empty `lint` script, a `test` script (or Jest or Vitest with test files), a non-empty `build` script. The customer can:

- add one of these scripts to `package.json` on the default branch (offer to help, with their go-ahead; through a pull request if they work that way), then click **Retry setup**; or
- change the services (see above) and drop CI.

## Setup did not open a pull request

`status` stays at `not_set_up`. Go through these in order:

1. **Are the services chosen?** A repository in **Choose services** waits for the choice (step 3). One in **Waiting for SonarQube Cloud** waits for the connection (steps 4 and 5).
2. **Is this repository in the app's access?** If they chose "Only select repositories" without this one, setup never starts. They add it on GitHub: Settings → Applications (or the organization's Settings → GitHub Apps) → road.blue → Configure → Repository access. Adding it starts setup.
3. **Was the SonarQube connection saved for the right account?** The connection belongs to the GitHub account or organization where the app is installed. If they have several, the platform lists the accounts that still need SonarQube Cloud; this repository's owner must show "SonarQube Cloud: Connected".
4. **What does the Repositories page say?** "Setting up" for more than a few minutes means road.blue is retrying a failing step: the "What happened" text says which. "Setup failed" or "Needs manual setup": see the other sections.
5. **The files are already on the default branch.** If `status.servicesOnDefault` isn't empty, there's no pull request to merge: with SonarQube Cloud continue at step 7, otherwise the repository is set up.
6. **Only Dependabot was chosen, and the repository already has a Dependabot configuration.** road.blue keeps the existing file, has nothing to add, and marks the repository **Active** without a pull request. `status` can't tell this from a repository that isn't set up, so ask what the platform shows. The existing configuration is what Dependabot uses: road.blue doesn't change it.

## SonarQube Cloud rejects the token

Messages like "The saved SonarQube Cloud token is not allowed to administer projects in the organization …", or the platform showing "Token not working":

- The token must be a **personal access token** of a user who **administers** the SonarQube Cloud organization. A token from someone with fewer rights can't create projects or webhooks.
- The organization key must be the one the token's user administers. Keys are lower case; check it with the `organizations/search` call from step 4.
- Tokens can expire or be revoked. They create a new one at https://sonarcloud.io/account/access-tokens, with **Expires in** set to **No expiration**, and paste it on the platform: the home page while it asks for a connection, otherwise Settings → **Replace the token**. Then click **Retry setup** on the repository if it shows "Setup failed".

## A "CI" step fails

Open the failed run: `gh run view <id> --repo <owner/repo> --log-failed`. The "CI" workflow runs the project's own scripts (`lint`, tests, `build`) with the project's package manager, so a failure is almost always in the project itself: a lint error, a failing test, or a build that also fails on their machine. Help them reproduce it locally with the same command, then fix it in a pull request.

Unlike the "Code quality" workflow, CI installs dependencies with their lifecycle scripts, because builds and tests often need them, and holds no secret. If the install step fails, the lockfile is usually out of date with `package.json`: suggest updating and committing it.

## The SonarQube Cloud scan fails in the workflow

Open the failed run: `gh run view <id> --repo <owner/repo> --log-failed`. The usual causes:

- **"You are running CI analysis while Automatic Analysis is enabled"**: the project was imported in SonarQube Cloud with Automatic Analysis on. Setup normally turns it off. If the error persists, they turn it off in SonarQube Cloud: the project → Administration → Analysis Method → turn off Automatic Analysis. Then re-run the workflow (`gh run rerun <id> --repo <owner/repo>`, after asking).
- **Missing or rejected `SONAR_TOKEN`**: road.blue writes this Actions secret during setup. If someone deleted it or the token was revoked, update the token on the platform and retry setup, which writes the secret again. Never ask the customer to paste the token here so you can set the secret yourself.
- **Dependency install fails** (`npm ci`, `pnpm install --frozen-lockfile`, `yarn install --frozen-lockfile` or `--immutable`, always with lifecycle scripts off): usually the lockfile is out of date with `package.json`. That's the customer's project to fix: suggest updating and committing the lockfile.
- **Failing tests do not fail the workflow.** The test step continues on error, and road.blue lists the failing tests in the pull request comment.
- **Pull requests from forks and from Dependabot are skipped on purpose**: they can't read the secret.

## The repository stays "Setup pull request open" after merging

Only with SonarQube Cloud: without it, merging the setup pull request makes the repository **Active**. The status lasts until SonarQube Cloud's analysis of the default branch reaches road.blue. Check `status.defaultBranchRun`:

- Still running: wait (`status --wait active,first_analysis_failed`).
- Failed: see the scan section above.
- Succeeded, but the platform still shows "Setup pull request open" after ~10 minutes: SonarQube Cloud's webhook may not have reached road.blue. Pushing another commit to the default branch triggers a new analysis. If that doesn't help, it's on road.blue's side: tell the customer to contact road.blue support, and don't try to fix it from the repository.

## Dependabot pull requests

- **They get a neutral "Code quality" check and no comment** (with SonarQube Cloud). The check is titled "Analysis skipped for a Dependabot pull request": GitHub doesn't share a repository's Actions secrets with workflows Dependabot starts, so the analysis, which needs `SONAR_TOKEN`, doesn't run. Neutral neither passes nor fails. The next analysis of the default branch covers the update once it's merged, and the "CI" check, if they chose it, still runs.
- **No Dependabot pull requests yet.** Dependabot opens them weekly, and only when an update exists; a new release waits three days first. The repository's **Insights → Dependency graph → Dependabot** tab shows when it last checked and any errors.
- **No security alerts.** Alerts and security updates are turned on separately, in the repository's security settings (`https://github.com/<owner>/<repo>/settings/security_analysis`), by an administrator. road.blue can't do it for them.

## A pull request has no road.blue comment

- The comment and the "Code quality" check come only with SonarQube Cloud. With CI only, pull requests get a "CI" check from GitHub Actions, and no comment.
- The repository must be **Active** (or at least have the "Code quality" workflow on the default branch).
- The pull request must come from a branch in the same repository, not a fork. Pull requests Dependabot opens get a neutral check and no comment (see above).
- The "Code quality" workflow must have run on the pull request's latest commit: `gh pr checks <number> --repo <owner/repo>`. The comment comes a little after the SonarQube scan finishes, once SonarQube Cloud has processed the analysis.
- A "Code quality" check from the road.blue app with no comment yet usually means the analysis is still processing: wait a minute and run `status` again.
- Pull requests opened before the setup was merged get the comment on their next push.

## Several GitHub accounts or organizations

Each GitHub account or organization gets its own installation and its own SonarQube Cloud connection. To add another, they use **Add another GitHub account** on the platform home page, then connect SonarQube Cloud for it (one at a time; the platform asks which). Repositories in an account that is already connected need no further SonarQube steps.
