# decision.land PR review

A GitHub App that posts a check run, `yolo-merge`, on every pull request within seconds. A decision model reads the diff and picks from typed options. It writes no text; every word in the check is a template.

## Install

Install the app on a repo or an org at <https://github.com/apps/yolo-merge-check/installations/new>. Pick the repos. An organization may need an owner to approve. On install it reviews up to 30 open PRs in each added repo, drafts excluded.

Permissions of the hosted app:

| Permission | Access | What it is for |
|---|---|---|
| Checks | write | The `yolo-merge` check run |
| Pull requests | write | The summary and the comments on hotspot lines |
| Contents | read | Rule files on the base branch |
| Issues | read | Required by the `issue_comment` event |
| Metadata | read | Required by GitHub |

PR comments need `pull_requests: write`. `app.yml` asks for `read`, so an app you register from it posts only the check until you raise that permission in its settings.

Check the install: comment `/yolo` on an open pull request. The server answers only the pull request's author, or someone whose `author_association` is `OWNER`, `MEMBER` or `COLLABORATOR`. Another comment gets no reply. A check named `yolo-merge` appears. The title "Review unavailable" means the app is installed and the model call failed.

## What the check shows

- YOLO or NO YOLO: merge it, merge after a skim, read it line by line, do not merge, with the probability of each.
- Risk by area, only for areas the PR touches, with the top file.
- Likely bug types with file and line range (p at or above 0.3).
- Whether tests are needed.
- An agent handoff: one line per hotspot with a skill, a JSON block, and a prompt to paste into any coding agent.
- Annotations on the hotspot lines.

## Rule packs

Engineering principles become yes/no questions that a decision model answers for each hunk. A broken rule shows as `breaks <rule>: <file>:<line>` with its pack. A `high` rule at 0.8 or more pushes the verdict to NO YOLO.

- Packs in `pr-review/rules/`: `twelve-factor`, `lean-code`, `lean-architecture`.
- Off by default. Turn them on in `.decision-land.yaml` (or `.decision-land.json`) at the repo root, or with `--packs twelve-factor,lean-code`:

```yaml
packs: [twelve-factor, lean-code]
ignore: [vendor/, "**/*.generated.ts"]
rules:
  - id: no-moment
    title: moment.js import
    question: Does this hunk import moment or moment-timezone?
    severity: low
```

- The check reads `.decision-land.yaml` and `.yolo-merge.md` on the base branch, so a pull request cannot loosen the rules that judge it. A first rules file counts after it merges.
- When the check could not read a rules file, a rules file is over 1 MB, a config file is not valid, or GitHub sent no diff for a changed file, a green check turns neutral with the title "Partly checked". The notes name the cause.
- When a path rule in `.yolo-merge.md` raises the verdict, the check and the comment name that rule and show no percentage beside the verdict.
- A webhook delivery that the server saw in the last six hours is not handled twice. The ids live in memory, so a restart forgets them.
- GitHub shows one check per commit. When open pull requests share a commit, the check judges each base branch and shows the strictest verdict.
- Cost cap: top 20 hunks, rules filtered by `applies_to`, 100 questions per request (SubQ Snap, Gemini Decision and Jev all answered 200 in one request) (`PR_REVIEW_RULE_BATCH`), requests run in parallel. A violation needs p of 0.6 (`PR_REVIEW_RULE_MIN_P`).
- Over 20 hunks, the review takes the largest hunk of each file first, and the check says how many it read, such as `20 of 143 hunks`.
- Path rules in `.yolo-merge.md` take `*`, `**`, `?` and `{a,b}`. Braces with no comma, such as `{id}`, are plain characters. A rule checks every file name that GitHub lists, 3,000 at most, and a path that has a space goes in quotes. A note goes after ` #`. The check names a rule line it cannot read and gives no green check. It uses the first 500 rules and says so when there are more.
- All matching of rules and patterns from a repository shares 250 ms for each review. When a pattern is too slow, the check names the rules it did not check and gives no green check. A `deep` or `block` rule that was not checked counts as met, because the author of a pull request picks the file names. The same holds past 3,000 files.
- Only `deep` and `block` path rules are a hard gate. The model judges the rules in `.decision-land.yaml`: a `high` one can give NO YOLO, but one that was not checked never fails the check, and rules see only the 20 hunks that the review reads.
- `handoff: claude` or `handoff: codex` in `.yolo-merge.md` tags that agent once on a NO YOLO pull request. For another agent, write its GitHub name with an @, such as `handoff: @my-agent`.
- Rules marked `"status": "experimental"` are off until the config file has `experimental: true`. They are labelled so and never change the verdict. Every rule in `lean-architecture` is experimental. Measured recall and false alarms: `bench/rules-seeded/`.

## QE runs from a comment

A comment that starts with `/yolo qe` starts one QE factory run on the PR's current head. It runs as a GitHub Actions workflow in this repo on a fresh CI machine, takes about 40 minutes, and ends by completing the check `yolo-merge QE` on the PR. Plain `/yolo` keeps its review behaviour. Design and threat model: [qe/APP-TRIGGER.md](qe/APP-TRIGGER.md).

The flag is off by default. With `QE_ENABLED` unset, the comment is ignored and the server makes no API call. Before this feature, `/yolo qe` started a plain review. It no longer does, with the flag on or off.

| Env | Default | Meaning |
|---|---|---|
| `QE_ENABLED` | off | `1` turns the feature on. Anything else is off. |
| `QE_ALLOWED_REPOS` | empty | Comma list of `owner/name`. Empty means no repo. Keep it equal to the Actions variable of the same name. |
| `QE_DISPATCH_TOKEN` | none | Fine-grained token with Actions write on the dispatch repo only. |
| `QE_DISPATCH_REPO` | `huytieu/decision-model-leaderboard` | Repo that holds the workflow. |
| `QE_WORKFLOW` | `qe.yml` | Workflow file name. |
| `QE_DISPATCH_REF` | `main` | Branch of that repo the workflow runs from. Allow the same branch in the environment `qe`. |
| `QE_DAILY_CAP` | 3 | Runs per repo per UTC day. |
| `QE_MAX_PARALLEL` | 2 | Active runs across all repos. |
| `QE_STALE_MINUTES` | 105 | A run older than this stops blocking a new one. The workflow allows 90 minutes for the factory job and 10 for the report job. |

- Who may run it: the comment author needs `admin`, `maintain` or `write` on the repo, read live from the API. Anyone else is ignored without a reply.
- v1 refuses fork PRs, private repos and closed PRs. A refusal for an allowed author posts a neutral check named `yolo-merge QE refusal` that says why.
- Limits live in server memory, so run exactly one instance. A refused or failed request does not use up the daily cap.
- Needs the `issue_comment` event and the Issues read permission, which GitHub requires for that event. A fresh registration from `app.yml` has both. An app registered earlier must add the permission and tick the event in its settings.
- A run that is old enough to stop blocking leaves the table. Its check closes as neutral only if it is still open. A finished verdict stays as it is.

Setup on the Actions side, in the repo that holds `qe.yml`. Create the environment `qe` in the repository settings first, and allow only `main` in it.

| Name | Kind | Where it goes | What it is for |
|---|---|---|---|
| `QE_ALLOWED_REPOS` | variable | server environment and repository | The same comma list on both sides. Change both together |
| `BOAT_TOKEN` | secret | repository | Factory job: creates and deletes sandboxes |
| `ANTHROPIC_API_KEY` | secret | repository | Factory job: the model credential. Use a key with a spend cap before you allow a repo you do not own |
| `CLAUDE_CODE_OAUTH_TOKEN` | secret | repository | Used when no API key is set |
| `BOAT_ENVIRONMENT` | secret | repository | Optional: the named boat environment, when the boat key is limited to one |
| `QE_APP_ID` | secret | environment `qe` | Report job. Must be the same app as the server's `APP_ID`, because only the app that created a check can complete it |
| `QE_APP_PRIVATE_KEY` | secret | environment `qe` | Report job: that app's private key |
| `QE_RUNNER_PACKAGE` | secret | repository | Optional runner, `@scope/name@exact-version` on GitHub Packages. Empty: the `runner` stage is skipped |
| `QE_RUNNER_BIN` | secret | repository | Its command name |
| `QE_RUNNER_PACKAGE_TOKEN` | secret | repository | Read access to that package |
| `QE_RUNNER_ENV` | secret | repository | `KEY=VALUE` lines for the runner process |
| `QE_RUNNER_ARGS` | variable | repository | Extra arguments for the runner |
| `QE_RUNNER_MODEL` | variable | repository | `claude-cli` serves the runner through the factory's model credential |

Set each one you need. `gh` reads the value at its prompt or from a file, so it never goes on the command line. Add `-R owner/name` when your shell is not in that repo.

```
gh variable set QE_ALLOWED_REPOS
gh secret set BOAT_TOKEN
gh secret set ANTHROPIC_API_KEY
gh secret set CLAUDE_CODE_OAUTH_TOKEN
gh secret set BOAT_ENVIRONMENT
gh secret set QE_APP_ID --env qe
gh secret set QE_APP_PRIVATE_KEY --env qe < path/to/downloaded-app-key
gh secret set QE_RUNNER_PACKAGE
gh secret set QE_RUNNER_BIN
gh secret set QE_RUNNER_PACKAGE_TOKEN
gh secret set QE_RUNNER_ENV < path/to/runner-settings
gh variable set QE_RUNNER_ARGS
gh variable set QE_RUNNER_MODEL
```

The app key and the runner settings have several lines, so feed them from a file. Keep both files outside the repo.

Check the setup:

1. `gh variable list` shows names and values. Compare `QE_ALLOWED_REPOS` with the server's value. A repo on the server list but not on the variable gets a check, the run stops in its first step, and the check stays in progress.
2. `gh secret list` and `gh secret list --env qe` show names only.
3. A secret cannot be read back, so confirm that `QE_APP_ID` equals the server's `APP_ID` with the person who set it.
4. If a query fails, report the state as unknown.

The secrets for the runner hold its package name and command because a public log prints every variable of a step. The runner's browser runs on the CI machine and reads pages the pull request wrote, so keep the allow-list to repos you own. Contract: `plugins/yolo-merge/skills/yolo-merge/references/qe-factory.md`, section 6.

Undo: unset `QE_ENABLED`, disable the `qe.yml` workflow, revoke `QE_DISPATCH_TOKEN`, and delete stray sandboxes by the `yolo-merge-qe-` name prefix.

## Privacy

- Each review sends the diff, title and description, the repo name, the pull request number, the names of the changed files, and the text of custom rules.
- Public repo: all of it goes to SubQ Snap.
- Private repo: all of it goes to an OpenRouter decision model (Gemini Decision by default, `PR_REVIEW_PRIVATE_MODEL=jev` for Jev). The SubQ key never carries private code.
- The diff is sent per request and not stored.

## Run it

```
node pr-review/cli.js owner/repo#123      # dry run on a public PR, needs gh and SUBQ_API_KEY
node pr-review/server.js                  # webhook server
```

Env: `APP_ID`, `PRIVATE_KEY` (PEM), `WEBHOOK_SECRET`, `SUBQ_API_KEY`, `OPENROUTER_API_KEY`, `PORT`, plus the `QE_*` variables above. Register with `app.yml`. Build the image from the repo root: `docker build -f pr-review/Dockerfile .`
