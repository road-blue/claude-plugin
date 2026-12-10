# road.blue for Claude Code

Set up [road.blue](https://road.blue) on a GitHub repository with Claude Code guiding you. road.blue brings cutting-edge pipeline tools to your project to raise its quality, robustness and security, and makes them easy: it sets them up and interprets what they find in a comment and a "Code quality" check on every pull request. For each repository you choose what road.blue sets up:

- **Automatic checks on every change**: your lint, tests and build, in GitHub Actions
- **Code quality and security review**: SonarQube Cloud, on your own free organization
- **Dependency updates and security alerts**: Dependabot, by GitHub

Everything runs in your own GitHub Actions.

## Install

In Claude Code:

```
/plugin marketplace add road-blue/claude-plugin
/plugin install road-blue@road-blue
```

## Use

Open Claude Code in a clone of the repository you want to set up and run:

```
/road-blue:setup
```

You can also just ask, for example "set up road.blue on this repo".

Claude checks that the repository is supported, then guides you through each step and checks the result:

1. Sign in to road.blue and install the road.blue GitHub App
2. Choose the services for the repository, with what each brings to your project and what it costs
3. If you chose the code quality review: create your free SonarQube Cloud organization and connect it to road.blue (you paste the token in road.blue, never in the chat)
4. Review and merge the "Add code quality checks" pull request; with Dependabot, turn on its alerts in the repository's settings
5. See the services working on a pull request

If you stop halfway, run `/road-blue:setup` again: it picks up where you left off. Claude asks before it changes anything in your repository, such as merging the setup pull request or opening a test pull request.

## Requirements

- [Claude Code](https://claude.com/claude-code)
- [GitHub CLI](https://cli.github.com), signed in with `gh auth login`, as an account with admin rights on the repository
- Node.js 18 or later and git
- A repository with one JavaScript or TypeScript app at its root (Next.js, Vite or Node, with npm, pnpm or yarn). Monorepos are not supported yet.

## Help, and engineers on demand

Questions, setup help and feature requests: the [road.blue Discord server](https://discord.gg/J5MRdmk24W).

road.blue's next services are AI reviews, then AI harness configuration (setting up the AI coding tools you build with so they write code that passes review), then AI fixes. Until they are in road.blue, you can order a top-tier engineer on the Discord server to do any of them on your repository, paid by the hour.

## Privacy

The plugin reads your repository and GitHub through `git` and `gh` on your machine. It sends nothing to road.blue itself. The SonarQube Cloud token, if you use it, goes from your browser straight to road.blue's platform. See [road.blue's security page](https://app.road.blue/security) for how road.blue handles your data.

## License

[MIT](LICENSE)
