# decision.land PR review

A GitHub App that posts a check run, `yolo-merge`, on every pull request within seconds. A decision model reads the diff and picks from typed options. It writes no text; every word in the check is a template.

## Install

Install the app on a repo or an org. One click. On install it reviews every open PR in the added repos at once.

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

- Cost cap: top 20 hunks, rules filtered by `applies_to`, 100 questions per request (SubQ Snap, Gemini Decision and Jev all answered 200 in one request) (`PR_REVIEW_RULE_BATCH`), requests run in parallel. A violation needs p of 0.6 (`PR_REVIEW_RULE_MIN_P`).
- Rules marked `"status": "experimental"` are labelled so and never change the verdict. Measured recall and false alarms: `bench/rules-seeded/`.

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
| `QE_DAILY_CAP` | 3 | Runs per repo per UTC day. |
| `QE_MAX_PARALLEL` | 2 | Active runs across all repos. |
| `QE_STALE_MINUTES` | 105 | A run older than this stops blocking a new one. The workflow allows 90 minutes for the factory job and 10 for the report job. |

- Who may run it: the comment author needs `admin`, `maintain` or `write` on the repo, read live from the API. Anyone else is ignored without a reply.
- v1 refuses fork PRs, private repos and closed PRs. A refusal for an allowed author posts a neutral check named `yolo-merge QE refusal` that says why.
- Limits live in server memory, so run exactly one instance. A refused or failed request does not use up the daily cap.
- Needs the `issue_comment` event and the Issues read permission, which GitHub requires for that event. A fresh registration from `app.yml` has both. An app registered earlier must add the permission and tick the event in its settings.
- A run that is old enough to stop blocking leaves the table. Its check closes as neutral only if it is still open. A finished verdict stays as it is.

Setup on the Actions side, in the repo that holds `qe.yml`:

- Variable `QE_ALLOWED_REPOS`: the same comma list as the server env. Change both together. If a repo is on the server list but not on the variable, the server posts the check and starts the run, the run stops in its first step, and the check stays in progress.
- Secrets `BOAT_TOKEN` and a model credential: used by the factory job only. The model credential is `ANTHROPIC_API_KEY`, or `CLAUDE_CODE_OAUTH_TOKEN` when no API key is set. Use an API key with a spend cap before you allow a repo you do not own. Optional secret `BOAT_ENVIRONMENT`: the named boat environment, when the boat key is limited to one.
- Optional, for natural-language cases: an external runner that the factory's `runner` stage calls. Secrets `QE_RUNNER_PACKAGE` (`@scope/name@exact-version` on GitHub Packages), `QE_RUNNER_BIN` (its command name) and `QE_RUNNER_PACKAGE_TOKEN` (read access to that package) install it. They are secrets because a public log prints every variable of a step. Secret `QE_RUNNER_ENV` holds `KEY=VALUE` lines for the runner process. Variables `QE_RUNNER_ARGS` and `QE_RUNNER_MODEL` (`claude-cli` serves the runner through the factory's model credential) set how it runs. With `QE_RUNNER_PACKAGE` empty, the stage is skipped. The runner's browser runs on the CI machine and reads pages the pull request wrote, so keep the allow-list to repos you own. Contract: `plugins/yolo-merge/skills/yolo-merge/references/qe-factory.md`, section 6.
- Secrets `QE_APP_ID` and `QE_APP_PRIVATE_KEY`: used by the report job only, in the environment `qe`, which allows only `main`. `QE_APP_ID` must be the same app as the server's `APP_ID`. Only the app that created a check can complete it.

Undo: unset `QE_ENABLED`, disable the `qe.yml` workflow, revoke `QE_DISPATCH_TOKEN`, and delete stray sandboxes by the `yolo-merge-qe-` name prefix.

## Privacy

- Public repo: the diff goes to SubQ Snap.
- Private repo: the diff goes to an OpenRouter decision model (Gemini Decision by default, `PR_REVIEW_PRIVATE_MODEL=jev` for Jev). The SubQ key never carries private code.
- The diff is sent per request and not stored.

## Run it

```
node pr-review/cli.js owner/repo#123      # dry run on a public PR, needs gh and SUBQ_API_KEY
node pr-review/server.js                  # webhook server
```

Env: `APP_ID`, `PRIVATE_KEY` (PEM), `WEBHOOK_SECRET`, `SUBQ_API_KEY`, `OPENROUTER_API_KEY`, `PORT`, plus the `QE_*` variables above. Register with `app.yml`. Build the image from the repo root: `docker build -f pr-review/Dockerfile .`
