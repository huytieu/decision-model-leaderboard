# App trigger for the QE factory (design, 2026-12-21)

A comment on a pull request works like an order slip handed to a restaurant. The app checks who wrote the slip and whether the kitchen may cook for that table. It then passes the slip to a separate kitchen, a fresh CI machine, that cooks for 40 minutes and writes the result on the PR.

Status: approved 2026-12-21 and built, flag off. Setup steps are in `pr-review/README.md`.

## Trigger
- A PR comment that starts with `/yolo qe` starts one QE run on the PR's current head. The `/yolo` regex in `server.js` gets a lookahead `(?!\s+qe\b)` so the plain review keeps its meaning.
- No label trigger: a label needs only triage rights and can fire twice. No run on push: each run costs about 40 minutes of sandbox and model time. Revisit after the first cost numbers.

## Who may run it
- `QE_ENABLED=1` turns the feature on. `QE_ALLOWED_REPOS` is a comma list of `owner/name`. Empty means no repo.
- The author needs `admin`, `maintain` or `write` from `GET /repos/{repo}/collaborators/{login}/permission`. `author_association` is not trusted.
- A comment from a repo off the list or a user without write access is ignored silently. v1 also refuses fork PRs and private repos.
- A refusal for an allowed user (run active, daily cap) posts a `neutral` check named `yolo-merge QE refusal`, so it never replaces a real `yolo-merge QE` result.

## Where it runs
| Option | Crash behaviour | Secrets | Cost |
|---|---|---|---|
| Railway worker | A restart loses the job. Needs a queue. | One long-lived host holds all code and keys | New image, queue, idle container |
| Actions `workflow_dispatch` in this repo | Fresh VM per run. `always` steps still run. | Per-job secrets, gone with the VM | One workflow, free minutes |
| Boat sandbox runs the factory | Dies at its TTL with no cleanup. Child sandbox orphaned. | Keys must enter a sandbox | Boat client, poller, double sandbox hours |

**Recommendation: Actions.** The VM starts clean and dies after the run. Railway keeps only a token that can dispatch one workflow.
- The server calls `POST /repos/{this-repo}/actions/workflows/qe.yml/dispatches` with inputs `repo`, `pr`, `sha`, `check_run_id`. The first step validates every input by pattern and against `QE_ALLOWED_REPOS`. Inputs reach steps through `env:`, never inline in `run:`.
- Two jobs. The **factory** job holds no app key. It clones the PR head into `$RUNNER_TEMP/target`, checks out the exact sha, and runs `node pr-review/qe/run.mjs all --dir` on it with `QE_PREVIEW=1`. It then scrubs secret values and uploads the evidence artifact. The **report** job runs on a fresh VM from `main`, downloads the artifact, mints the app token and completes the check run. PR code never reaches the app key.
- Timeouts: 70 minutes on the factory step, 90 on the job, so cleanup has its own budget. The factory stops itself after 62 minutes (`QE_MINUTES`) and writes a stopped report with every result it has. If it was killed before that, the cleanup step writes the same report from the files on disk.

## What it needs
| Secret | Lives in | Used by |
|---|---|---|
| `QE_DISPATCH_TOKEN` (fine-grained, Actions write on this repo only) | Railway | Server |
| `APP_ID`, `PRIVATE_KEY` (exist today) | Railway | Server |
| The same app key, in Actions environment `qe` (`main` only) | Actions | Report job only |
| `ANTHROPIC_API_KEY` (dedicated, spend-capped), or `CLAUDE_CODE_OAUTH_TOKEN` for own repos only | Actions | Factory job |
| Boat token (dedicated account) | Actions | Factory job |
- One app: a check run can be completed only by the app that created it.
- Nothing goes into a sandbox. The factory creates sandboxes with `--no-env`.
- `agy` is not installed on the runner, so `markup` and `confirm` are off in v1 through a new `QE_SKIP` env var.
- `report.mjs` needs one small change: preview mode also writes `check-run.json` for the report job.

## Untrusted code in a pull request
- `.yolo-merge/env.yml` and the `fullapp` driver come from the PR author. `setup`, `build`, `check` and the driver run in the sandbox, which has no secrets.
- Some runbook keys reach the runner itself: `sandbox`, `crossreview` (run with `bash`), `fullapp_with`, `fullapp_driver`, `node_dirs`, `model`, `track`. The PR's `CLAUDE.md`, hooks and `.mcp.json` also load into every `claude -p` call.
- Fix in `run.mjs`: with `QE_UNTRUSTED=1` only an allow-list of keys is read (`setup`, `build`, `check`, `start`, `port`, `viewports`, `fullapp_scenarios`), and every path must resolve inside `--dir`. Every `claude -p` call runs with no shell tool, an empty home folder, `--strict-mcp-config`, and read and write rules scoped to the checkout. The verdict files are written beside the checkout, where the agents cannot write.
- Residual risk: an injection in PR text could read the model key or the boat token in the factory job. Both are dedicated and capped. Agent transcripts stay out of the artifact.
- Added after v1: the optional `runner` stage. An external runner on the CI machine drives natural-language cases in its own browser, against the app in the sandbox through a forwarded port. Its browser reads pages the PR wrote, on the machine that holds the model key. The runner gets a rebuilt case file with steps and expected results only, a small environment, and a model endpoint that has no tools. This adds to the residual risk above, so the stage is for repos on the owner's own allow-list.

## Limits
- One run per PR, a daily cap per repo (`QE_DAILY_CAP`, default 3) and a global cap (`QE_MAX_PARALLEL`, default 2). The server counts them in memory before the dispatch, so Railway runs exactly one instance. The workflow `concurrency` group per PR is the second layer.
- An `in_progress` check older than 105 minutes is stale and no longer blocks a new run.
- Cleanup: an `if: always()` step runs the factory's `cleanup` stage. If `state.json` has no sandbox id, the step deletes by exact sandbox name. The sandbox TTL of 90 minutes is the last backstop.

## Feedback on the pull request
- Start: the server posts an `in_progress` check `yolo-merge QE` on the head sha. The report job adds the run URL when it completes the check.
- End: the report job completes the check with the factory report. Evidence links go to the run page and the artifact.
- Failure: the check turns `neutral` with "The QE run did not finish. Last finished step: X. Comment /yolo qe to retry. Log: URL".

## Rollout and undo
- Files: `server.js`, new `lib/qe-dispatch.js`, `app.yml` (add `issue_comment` and `issues: read`), `qe/run.mjs`, `qe/report.mjs`, new `qe/post-check.mjs`, new `.github/workflows/qe.yml`.
- Merge with the flag off. Add the secrets. Dispatch by hand on one PR of an own repo, including a PR that carries a hook and an `.mcp.json` to prove neither acts. Then set `QE_ENABLED=1` and `QE_ALLOWED_REPOS` to that one repo.
- Undo: unset `QE_ENABLED`, disable the workflow, revoke `QE_DISPATCH_TOKEN`, and delete stray sandboxes by the `yolo-merge-qe-` name prefix.

## Open decisions
1. Runner: Actions in this public repo, public targets only. Logs are public. The alternative is a private runner repo for private targets.
2. Evidence home: Actions artifact kept 14 days. The alternative is the `yolo-merge-qe` branch, which needs `contents: write` on every install.
3. Trigger: comment only. No label, no automatic run.
4. Caps: 3 runs per repo per day, 2 in parallel.
5. Accounts: a dedicated boat account and a dedicated Anthropic key, both with spend limits.
6. Markup and cross-review: off in v1.
