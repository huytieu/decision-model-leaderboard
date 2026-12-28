# yolo-merge: install, update and remove

yolo-merge prints YOLO or NO YOLO for a change and pins likely bugs to file and line. This page is for the person who installs it.

## Which one do I want

| You want | Use | What it sends out | What it needs |
|---|---|---|---|
| A verdict inside your coding agent, and tests when you ask for them | Plugin `yolo-merge@decision-model-leaderboard` | Nothing beyond what your agent already sends to its own model. Screen cases send page text and pictures to the AI Runner model when you add it. A [cloud or tunnel run](#screen-tests) sends more, after a yes | git |
| A verdict from decision models, in a terminal or Codex | npm package `yolo-merge`, or the Codex plugin `decision-land@decision-land` | The diff, to OpenRouter under your key | Node 18 or newer, `OPENROUTER_API_KEY` |
| A check on every pull request | GitHub App `yolo-merge-check` | The diff, title and description, the repo name, the pull request number, the names of the changed files, and the text of custom rules. Public repo: to SubQ. Private repo: to a decision model on OpenRouter | The right to install apps on the repo |
| An unattended test run in a cloud sandbox | The QE factory, from a clone of this repo | Code, diffs and screenshots | A boat account, `gh`, `claude` and [more](../plugins-src/yolo-merge/skills/yolo-merge/references/qe-factory.md). Costs money |

SubQ and OpenRouter are model providers, and [boat](#install-boat) is the cloud sandbox service. How data is used: [privacy](https://decision.land/privacy/) and [terms](https://decision.land/terms/).

You do not need the factory to run tests. When you ask for tests, the plugin's QE pass runs them in your own session, and needs no sandbox or account to do it. The factory is only for unattended runs.

This repo also holds a second Claude Code plugin, `decision-models`, which runs the command line version. Both plugins define `/yolo`, so keep one of them.

## Install

### Claude Code

Type these in a session:

```text
/plugin marketplace add huytieu/decision-model-leaderboard
/plugin install yolo-merge@decision-model-leaderboard
/reload-plugins
/yolo
```

You can skip `/reload-plugins` if you open a new session. The command is listed as `/yolo-merge:yolo`, and typing `/yolo` in a terminal session completes to it.

If `/yolo` is missing, type `/reload-plugins` or open a new session. If `/yolo` appears twice, keep one plugin and remove the other on the `/plugin` screen.

The panel is plain text with no colour codes. The terminal tool also takes `--json`.

### Claude apps and Cowork

Add [yolo-merge from the Claude plugin directory](https://claude.ai/customize/plugins/id/484ab375-3a40-4404-b7c7-c05460a2ebf2%40anthropic-plugin-directory?via=directory). The directory can hold an older version than this repo.

### Codex and other agents, no key

Clone this repo, then copy the folder `plugins/yolo-merge/skills/yolo-merge/` into your project:

| Agent | Copy it to | State |
|---|---|---|
| Codex | `.agents/skills/yolo-merge/` | Codex documents this folder for the app, the command line and the editor extension. Not tested with yolo-merge |
| Cursor | `.cursor/skills/yolo-merge/` | Its docs name this folder for automations. Not tested |

Then ask "can I yolo merge this". The agent's own model answers, so no key is needed. The copy does not hold the plugin's bug finder agent. The skill then asks a general subagent to review, or the agent reviews the change itself. Cloud agents: see [cloud-agents.md](../plugins-src/yolo-merge/skills/yolo-merge/references/cloud-agents.md).

### Codex, with decision models

This installs the decision-model version. It needs `OPENROUTER_API_KEY` and Node 18 or newer, and it sends the diff to OpenRouter:

```bash
codex plugin marketplace add huytieu/decision-model-leaderboard
codex plugin add decision-land@decision-land
```

Then ask "can I yolo merge this".

### Any terminal

```bash
OPENROUTER_API_KEY=... npx -y yolo-merge
```

### Setup

The verdict needs no setup. To see what works and what needs you, run `/yolo setup`. Where commands do not exist, say "set up yolo-merge". Setup also offers cloud coding agents as an extra.

The skill also tells the agent to run the check on its own before it says a change is done, once per diff. That check stays local. Each panel is saved to `.yolo-merge/runs/<commit>/panel.txt`, so you can reopen or share it.

### Time and cost

On real pull requests one check took 2 to 4 minutes and cost about 1.30 US dollars at API prices, with the bug finder on Opus. In Claude Code the bug finder runs on Opus, whatever model your session uses. Your own agent account pays for it. Tests start only when you ask, and they add time and model use.

### Known limits

- The check is strict. In our tests it stopped 3 of 12 clean changes for small points.
- It finds about as many bugs as asking Claude Opus directly, or slightly fewer. What it adds is the verdict, the setup, the tests and the proof.
- These results come from pull requests in two repos. Your repo can give other results.

## Screen tests

A screen case is a plain-language test that a person could run by hand. The QE pass starts when you ask for tests, and it can run a case in four places. The panel names the place and what drove the browser.

| Word | When it runs | What it asks you | What it sends |
|---|---|---|---|
| `preview` | A preview of the pull request is proved to be built from your commit | Nothing for a pull request from the same repo. A fork is always asked | With AI Runner, page text and pictures to its model |
| `here` | No proved preview, and the app starts on this computer | Nothing for your own code. A yes for another author's code, or to start the app with an env file from the repo | The same |
| `cloud` | No preview, nothing here starts the app, AI Runner starts here and `boat` is ready | A yes, because it costs money and sends source | Also the source at one commit, to boat |
| `tunnel` | The app runs here and AI Runner cannot, or you ask for it | A yes, then one command that you run | Page text and pictures to the model, and the AI Runner program to boat. Your source stays here |

The order of the rows is the order of choice. To choose a place yourself, type `/yolo preview`, `/yolo here`, `/yolo cloud` or `/yolo tunnel`. If that place cannot run, the agent says why and stops.

- A preview and a cloud run hold a commit, so uncommitted changes rule out both.
- On a preview whose backend is not stated, only cases that change nothing run.
- No case runs against a production backend.

### Add AI Runner

AI Runner is a command that takes a plain-language case and drives a browser. It is optional. Without it, your agent's own browser drives the screen cases on a preview or this computer, and the panel says so. The cloud and tunnel places need AI Runner.

AI Runner is not public, and this repo does not include it. The public npm package `flow-run` is another program, so do not install it for this. When you have AI Runner, say "add AI Runner". You also need a clone of this repo, Google Chrome, and either `claude` signed in or a model key for AI Runner.

Setup asks for the path of your clone. Your reply allows every later run on a preview and on this computer. In each run, AI Runner sends page text and pictures to its model, up to 24 runs of a case per check. Setup then shows these commands and runs them:

```bash
git config --global yolo-merge.runner <path>
git config --global yolo-merge.factory <clone>
git config --global yolo-merge.runner-model claude-cli
```

| Key | Value |
|---|---|
| `yolo-merge.runner` | The full path of the AI Runner command. Leave it unset when AI Runner is in `~/.config/yolo-merge/runner/` |
| `yolo-merge.factory` | The path of your clone |
| `yolo-merge.runner-model` | `claude-cli`: your `claude` sign-in answers. `own-key`: AI Runner uses its own model key |
| `yolo-merge.runner-values` | Optional. The path of the test account file |

The keys are global, so a repository cannot set them for you.

### Install boat

The `cloud` and `tunnel` places and the QE factory need the `boat` command and a boat account. Get both from [boat.dev](https://boat.dev/), then run `boat login`. Runs cost money. The npm package named `boat` is another program.

### Test accounts

A case that signs in reads its account from a file that you keep outside the repository:

```json
{ "variables": { "TEST_VIEWER_USER": "viewer@example.test" }, "secrets": { "TEST_VIEWER_PASSWORD": "change-me" } }
```

Point to it with `git config --global yolo-merge.runner-values <path>`. Use test accounts only. The agent never opens the file and never asks for a password in chat. Accounts are used for your own code, or after a yes that names them.

### The app file

`.yolo-merge/env.yml` tells the agent how your app starts and what is real in it. It is optional, with flat `key: value` lines:

```yaml
setup: make deps
build: make build
start: make dev
port: 3000
health: /api/health
version: /api/version
accounts: [owner=TEST_OWNER, viewer=TEST_VIEWER]
backend: local
preview_backend: test
mocked: [payments, email]
only_deployed: [sending mail]
not_proof: [/storybook]
seed: make seed
```

| Key | Read from | Meaning |
|---|---|---|
| `setup`, `build`, `start`, `port` | Your branch | How to install, build and start the app |
| `health` | Base branch | A path that answers 200 when the app is ready |
| `version` | Base branch | A path that returns the commit. Preview only |
| `accounts` | Base branch | Account names for each role. Names only, never values |
| `backend` | Base branch | What the start command talks to: `local`, `shared` or `production` |
| `preview_backend` | Base branch | What a preview talks to: `test`, `shared` or `production` |
| `mocked` | Base branch | The parts that are mocked. Write `nothing` when all is real |
| `only_deployed` | Base branch | Behaviors that only a deployed app can show. They read "not tested" here and in the cloud |
| `not_proof` | Base branch | Pages that never count as proof, such as a component preview |
| `seed` | Base branch | A command that runs only on a disposable local database |

"Base branch" means the file as it is where your branch started, so a change cannot lower its own bar. A repository that has the file only on your branch uses that copy, and the panel says `runbook new in this change`.

### Forks

A pull request from a fork is always asked about. Its code never runs on this computer, and it never gets a test account. After a yes, the agent tests its preview or builds it in a cloud sandbox. With `claude-cli`, AI Runner on a fork also needs `CLAUDE_CODE_OAUTH_TOKEN` or `ANTHROPIC_API_KEY` in your environment. `claude setup-token` makes the first. The agent never asks for its value.

## GitHub App

Install it at <https://github.com/apps/yolo-merge-check/installations/new>. Pick the repos. An organization may need an owner to approve.

- **It can write** check runs and pull request comments.
- **It can read** code, issues and repository metadata.
- **What it sends:** the diff, title and description, the repo name, the pull request number, the names of the changed files, and the text of custom rules. For a public repo they go to SubQ. For a private repo they go to a decision model on OpenRouter. The app does not store the diff. See [privacy](https://decision.land/privacy/) and [terms](https://decision.land/terms/).
- **On install** it reviews up to 30 open pull requests in each repo, drafts excluded. After that it runs on every push.
- **See it work:** comment `/yolo` on an open pull request. It works for the pull request's author, and for an owner, member or collaborator of the repo. A check named `yolo-merge` appears. The title "Review unavailable" means the app is installed and the model call failed: comment again.

To run your own server instead, see [pr-review/README.md](../pr-review/README.md).

## Optional parts

All of these are off until you turn them on.

- **Push check.** In Claude Code, asks you before an agent pushes a change that has no passing verdict. It stays on your machine. See [push-check.md](../plugins-src/yolo-merge/skills/yolo-merge/references/push-check.md).
- **Cloud agents.** A committed copy of the skill gives a cloud coding agent the same check. See [cloud-agents.md](../plugins-src/yolo-merge/skills/yolo-merge/references/cloud-agents.md).
- **QE factory.** Tests a pull request unattended and posts a check run. It runs only when you start it. See [qe-factory.md](../plugins-src/yolo-merge/skills/yolo-merge/references/qe-factory.md).

## Update

| Part | Command |
|---|---|
| Claude Code plugin | `claude plugin marketplace update decision-model-leaderboard`, then `claude plugin update yolo-merge@decision-model-leaderboard`, then `/reload-plugins` or a new session |
| Command line | `npx -y yolo-merge@latest --help`, which fetches the new version, prints help and sends nothing |
| Push check script | The plugin update leaves your copy as it was. Ask your agent to copy `scripts/push-check.mjs` over `hooks/yolo-push-check.mjs` again |
| Clone for the factory | `git pull` |
| Cloud copy | Ask your agent to compare it with the installed skill and show the diff |
| GitHub App (hosted) | Nothing to do |

## Remove

Work from the top. Removing the plugin does not remove the other pieces.

1. **Push check.** Tell your agent "remove the push check", or do it by hand. Delete its entry from `.claude/settings.local.json` in each repo where you turned it on. Then delete `settings.local.json.bak` beside it, and `hooks/yolo-push-check.mjs` in your Claude config folder (`~/.claude` unless `CLAUDE_CONFIG_DIR` names another). If you switched it off or on with git, run `git config --unset yolo-merge.pushcheck`, with `--global` too if you set it there.
2. **GitHub App.** Open <https://github.com/settings/installations>, or your organization's installed GitHub Apps, and uninstall `yolo-merge-check`.
3. **Cloud copy.** Remove `.claude/skills/yolo-merge/`, `.agents/skills/yolo-merge/` or `.cursor/skills/yolo-merge/` in a commit. If you added the plugin to your Claude account, remove it there.
4. **Rules and runs.** Delete `.yolo-merge.md` and `.yolo-merge/`. Ask your team first, because they may share the rules.
5. **Plugin.** `claude plugin uninstall yolo-merge@decision-model-leaderboard`. In Codex: `codex plugin remove decision-land@decision-land`, or delete the copied skill folder.
6. **AI Runner settings.** Run the ones you set:
   - `git config --global --unset yolo-merge.runner`
   - `git config --global --unset yolo-merge.factory`
   - `git config --global --unset yolo-merge.runner-model`
   - `git config --global --unset yolo-merge.runner-values`

### A factory you host yourself

1. Unset `QE_ENABLED` on the server and revoke the token in `QE_DISPATCH_TOKEN`.
2. `gh workflow disable qe.yml`
3. Delete the secrets and variables listed in [pr-review/README.md](../pr-review/README.md): `gh secret delete <NAME>`, with `--env qe` for the app secrets, and `gh variable delete <NAME>`.
4. `git push origin --delete yolo-merge-qe`. This deletes the pushed evidence, so links in old check runs stop working.
5. `boat list --all --json`, then `boat delete <id> --yes` for each sandbox whose name starts with `yolo-merge-qe-`.

## Git

| Path | Commit it? |
|---|---|
| `.yolo-merge.md` | Yes. The team and the GitHub App read the same rules. The check reads it from the base branch once its server runs this version, so a change counts after it merges |
| `.yolo-merge/env.yml` | Yes, if you use it |
| `.yolo-merge/runs/` | No. Saved panels and evidence. The folder ignores itself, so no edit is needed |
| `.claude/settings.local.json` | No. It is personal |
