# QE factory

The factory runs the whole QE pass for one pull request, without you in the loop. It builds the PR head in a cloud sandbox, plans and runs the tests, reviews the screenshots, grades every failure and posts a check run. Starting it is your consent to all of that.

The factory is not part of this plugin. It lives in the repository at `pr-review/qe/run.mjs`, so you need a clone of that repository. The plugin only describes it.

## 1. Factory or playbook

| Use | When |
|---|---|
| The factory | You want an unattended run, a check run on the pull request, and evidence pushed to a branch |
| The playbook in `references/qe-playbook.md` | You run the tests yourself in this session, and code cases stay on this machine |

To run only the screen cases, use `cases` (section 3). It runs them on one target, with no check run and no full factory run, and `references/screen-targets.md` picks that target.

The factory always uses a cloud sandbox. It sends source and test files to that sandbox, sends diffs and screenshots to model providers, and writes to GitHub. The playbook asks before anything sends data out, with two exceptions: screen cases with AI Runner send page text and pictures to its model, which you allowed in setup, and a proved preview of the same repo is opened for `reads` and `own` cases.

## 2. What it needs

Run these probes before every factory run. When setup asks about the factory, run them and stop: setup never starts a run. Run one name per `command -v` call. Mark each row `✓` ready, `!` needs the user, `-` not needed, or `?` could not check. A network error is `?`, never missing.

| Need | Probe | Remedy |
|---|---|---|
| A clone of the repository that holds `pr-review/qe/run.mjs` | Ask for its path, then `test -f <clone>/pr-review/qe/run.mjs` | The user clones it, or gives the right path |
| A clone as new as this file | `git -C <clone> log -1 --format=%cs` for its date, then `git diff --no-index --quiet <this file> <clone>/plugins-src/yolo-merge/skills/yolo-merge/references/qe-factory.md` | Exit 1: `git -C <clone> pull --ff-only` after a yes |
| `node`, `git`, `tar`, `ffmpeg`. Also the Node package manager when the runbook sets `node_dirs`, and `bash` for cross-review | `command -v <name>` | Name the tool. Install it only from its own documented source, after a yes |
| `gh`, signed in, to read the pull request | `gh auth status` | The user runs `gh auth login`. Several accounts: ask which one |
| `boat`, signed in, to create and delete sandboxes | `boat list --json` exits 0 | `command -v boat` finds nothing: the user installs it from its vendor's page, linked in `docs/yolo-merge-setup.md` of the repository under "Install boat". Never install a package with that name from a registry: it is another program. Signed out: the user runs `boat login`. A key limited to one named environment also needs `BOAT_ENVIRONMENT` set on this machine: ask for the name, never guess it |
| The `claude` command line, for the plan, runbook, look, critique and grade stages | `command -v claude`, then `claude --version` | Not found: the user installs it. A version does not prove a sign-in, so report "sign-in unknown" |
| Optional: a cross-review script, for `confirm` | `test -f <script>` | Run without it. Bugs then stay single-family |
| Optional: AI Runner, a command that takes a plain-language case and drives a browser, for `runner` and `cases` | The factory reads `QE_RUNNER`. `cases` looks there, then in `yolo-merge.runner`, then in `~/.config/yolo-merge/runner/`. Say missing only after all three | Run without it. The stage skips |
| A worktree at the PR head, passed as `--dir` | `git -C <dir> rev-parse HEAD` equals `headRefOid` from `gh pr view <n> --repo <owner/name> --json headRefOid` | After a yes: `git -C <repo> fetch <remote> pull/<n>/head`, where `<remote>` is the one whose address names `<owner/name>`, then `git -C <repo> worktree add --detach <dir> FETCH_HEAD` |
| Files that look like secrets | No probe. The run sends tracked files, and untracked files that git does not ignore | None needed. The run leaves such a file here and names it: `not sent, looks like a secret`. If the build needs a committed one, show its name, get a yes, and set `QE_SHIP_ALLOW` to its path |
| Private packages, from GitHub Packages only | `test -f ~/.config/yolo-merge/gh-packages-token` | The user saves a token with package read access in that file. A package from another private registry cannot be installed (section 5) |
| A real check run | `test -f ~/.config/yolo-merge/app.json`, which holds `id` and `pem` for an app installed on the repo, and `gh api repos/<owner/name> --jq .permissions.push` prints `true` | Tell the user the run posts no check. You set `QE_PREVIEW=1` |

Never open `app.json` or the token file. Only the report stage can tell whether the app is installed. A sign-in is the user's step: show it as `references/setup.md` shows one.

The optional contracts:

- `confirm`: the factory runs the script with `bash <script> <prompt-file> <output-file>`. The script writes `VERDICT: product defect`, `VERDICT: test defect` or `VERDICT: unsure` into the output file, and may add a line `REVIEWER: <name>`. Exit code 2 means no reviewer answered.
- `runner`: AI Runner takes one case and drives a browser by itself. Section 6 has its contract.

Rules for starting a run:

- Say what it sends (section 1) and that it costs sandbox time and model use. Wait for the user to start it. Never start it in an unattended session, unless the user started that job.
- One run per pull request head. Look first for a live run or a kept sandbox: `state.json` in the run folder, `boat list --all --json` for the name `yolo-merge-qe-<owner>-<name>-<n>`, and `gh api "repos/<owner/name>/commits/<sha>/check-runs?check_name=yolo-merge%20QE"`.
- When the yolo-merge check has run on this same commit, pass its saved panel: `--check_result <full path of panel.txt>`. The plan then tests each of its points.
- Start it in the background, because a run takes about 40 minutes. Report a stage change only when it matters: a stop, a bug, the end.
- On a quota or limit, print the report first. It names the stages still to run. Then offer once: wait and run the same command again, which keeps the finished stages, or run the local playbook. Never switch key, account or sandbox environment to get past a limit.
- Never edit the factory to get past a failure.

## 3. The command

```
node pr-review/qe/run.mjs <stage> --repo acme/shop-web --pr 42 --dir ~/code/shop-web-pr42
```

`<stage>` is the first argument and is required. Use `all`, `show`, one stage name, or a comma list such as `grade,report`. A list still runs every `always` stage, so `cleanup` runs. Only `all` goes on after a stop (section 8). An unknown name stops the run.

Run `show` first. It prints the stage table and exits 0. Any call, `show` included, creates `.yolo-merge/runs/<short commit>/evidence/` in `--dir`.

Every flag takes the next word as its value. There are no bare flags.

| Flag | Meaning |
|---|---|
| `--repo`, `--pr`, `--dir` | Required. A missing one prints usage and exits 2 |
| `--sandbox <id>` | Reuse a sandbox a run started |
| `--model <name>` | Model for the `claude` stages. Default `sonnet` |
| `--level self-contained` | Plan unit or component tests plus one `run_command`, not Playwright specs. These tests still run when the build fails (section 5). With no level set, the run takes this one when `start` or `port` is missing and the repo root has no Playwright config |
| `--check_result <file>` | The panel of a check of this same commit. The plan takes its points as leads that may be wrong: each point about behavior gets a scenario, or a line in `not_tested` with the reason. With `QE_UNTRUSTED=1` the file must be inside `--dir` |
| `--related <pr>` | Sibling pull requests to test against |
| `--tools <list>` | With `self-contained`: the tools the sandbox has. The plan agent assumes no others |
| `--also <specs>` | Comma list of extra Playwright test paths to run besides the `yolo-merge-qe` specs |
| `--crossreview <script>` | Turn on `confirm` with this script |
| `--fresh yes` | With `all`: keep nothing of a run that stopped on this commit, and start from the first stage |
| `--as-of <file>` | Test an earlier commit with the pull request text of that time. The file holds that text. A first line `Title: ...` is the title, and without it the title is the first line of the commit message. Needs `QE_PREVIEW=1`. The rules are below |
| `--track experimental` | Run stages marked experimental. None are today |
| `--dry <word>` | Same as `show`: print the stage table and exit |

Any `env.yml` key also works as a flag. A flag wins over the file.

`--as-of` lets no newer text reach the agents:

- The factory asks GitHub only for the address and the base of the pull request. It reads no title, text, branch name or stack of today, and it changes no ref in the clone.
- Git shows the agents the tested commit and its history, and no other branch, tag, remote or stash. They get no `gh`, no web and none of this machine's Claude settings.
- The checkout must be clean, and `.yolo-merge/runs/` must hold no run made from another text. If not, the run stops and names what to move out.
- `confirm` does not run, because the cross-review script uses its own tools.
- Pass the same file for a stage you name by hand.

| Variable | Effect |
|---|---|
| `QE_PREVIEW` | Any non-empty value: push nothing, post nothing, write `check-run.md` and `check-run.json` in the run folder. The JSON holds `title`, `summary`, `conclusion` and `annotations`, the values a check run would carry. With `QE_UNTRUSTED` the two files go to `QE_VERDICT_DIR` instead |
| `QE_UNTRUSTED` | `1` runs the factory on a pull request you do not trust, on a runner that holds keys. It implies `QE_PREVIEW`. Section 5 lists what it changes. Set it in the process environment only |
| `QE_VERDICT_DIR` | With `QE_UNTRUSTED`: the folder that receives `check-run.md` and `check-run.json`. Default is a folder named `qe-verdict` next to `--dir`. It must be outside `--dir`, and its parent must exist. Ignored without `QE_UNTRUSTED` |
| `QE_SKIP` | Comma list of stage names to skip, such as `look,confirm`. It applies after the repo `factory.yml`, so a repo cannot turn a stage back on. `report` and `cleanup` never skip. `show` prints a skipped stage as `skipped by QE_SKIP`. An unknown name stops the run. With `QE_UNTRUSTED`, `markup` and `confirm` skip without it |
| `QE_MINUTES` | The run stops after this many minutes and still reports, for a CI step with its own limit. The stage that was cut counts as not finished, and `report` and `cleanup` still run. Unset: no limit. `cases` ignores it |
| `QE_EVIDENCE_URL` | With a preview: every evidence link in the report points to this address, and each picture becomes a link. Use it when the evidence lives on one page, such as a CI artifact |
| `QE_KEEP_SANDBOX` | `1` keeps the sandbox for debugging (section 8) |
| `QE_RUNNER` | Command of AI Runner. Unset: the factory's `runner` stage skips and the plan holds code tests only |
| `QE_RUNNER_ARGS` | Extra arguments for that command, split on spaces |
| `QE_RUNNER_ENV` | `KEY=VALUE` lines that only the runner process gets, such as its model settings |
| `QE_RUNNER_MODEL` | `claude-cli`: the factory starts a local model endpoint for the run and points the runner at it. The endpoint answers the chat completions protocol through the `claude` command with no tools |
| `QE_RUNNER_VALUES` | The test account file of AI Runner, kept outside the repo. A case may then name its values. Never for a fork |
| `QE_RUNNER_MAX`, `QE_RUNNER_TIMEOUT` | Most cases per run (default 12, limit 12) and seconds per case (default 600) |
| `QE_RUNNER_KEEP` | `1` also copies the runner's whole output folder into the evidence, for debugging. Ignored with `QE_UNTRUSTED`. Default: the case file and one picture per step |
| `YOLO_MERGE_CROSS_REVIEW` | Cross-review script, same as `--crossreview` |

Exit 0 is a clean run. Exit 1 means a stage with `on_fail=stop` failed. Exit 2 means a missing flag. Exit 130 means a signal, after cleanup.

### Screen cases only: `cases`

Example: `node pr-review/qe/run.mjs cases --on here --dir ~/code/shop-web --start "make dev" --port 3000`. It reads `plan.json` and `flows/` in `.yolo-merge/runs/<short commit>/`, and writes `cases.json` and `runner-results.json` there. `--dir` is required. Every flag takes a value.

| Flag | Meaning |
|---|---|
| `--on` | `preview`, `here`, `cloud` or `tunnel` |
| `--app-url` | Preview only: the full secure address. A base path is kept |
| `--start`, `--port`, `--setup`, `--build`, `--health`, `--version` | Same names as in `env.yml`. A flag wins. `none` turns the key off, in the file and as a flag |
| `--allow` | `reads`, `own` (default) or `shared`. A case above it is skipped |
| `--only` | Case ids with commas, such as `S1,S3`. Runs those again and keeps the results of the others |
| `--whose yours` | Mark the code as the user's own. Without it, `cases` installs no `node_dirs` package on this computer |
| `--accounts yes`, `--fork yes` | Allow test account names. Apply the fork rules, which refuse `here` and `tunnel` |
| `--ship-allow` | Cloud only: committed paths that look like secrets and that the user said yes to, separated by commas |
| `--probe` | `only` runs the free checks, with no sandbox and no model. `setup` prints the setup rows |

It reads `yolo-merge.runner`, `yolo-merge.runner-model` and `yolo-merge.runner-values` from the global git config, never from a repo. Exit 0: every allowed case has a result. Exit 1: the last line says why. Exit 2: wrong flags. Exit 130: a signal, after cleanup.

## 4. The stages

`show` prints these 19 stages in this order.

| Stage | What it does |
|---|---|
| `detect` | Reads the pull request, walks stacked bases, routes by file path. Finds the run that stopped on this commit, or a run with the same patch on another commit |
| `runbook` | Uses `.yolo-merge/env.yml`, or drafts `env.yml` and `QE.md` from the repo's own files |
| `plan` | Writes 8 to 14 scenarios and their tests |
| `env` | Builds the PR head in a fresh sandbox, starts the app once to prove the `start` command, and runs the `check` command. For Playwright specs on the repo's own Playwright config, it installs every browser of Playwright. In every other case it installs Chromium only |
| `runner` | AI Runner drives the plan's natural-language cases against the app in the sandbox (section 6) |
| `run` | Runs the plan with video, trace and screenshots. A `run_command` that gives no result gets one repair, and one that fails runs again |
| `collect` | Copies results back into `evidence/` |
| `look` | One reviewer for each screen width reads the screenshots and frames, whatever the Playwright projects are called. Of two projects with the same width, only the first is read, and the log names the other. No page opened: it skips |
| `critique` | A coordinator keeps issues that two sizes report, or that it confirms on the screenshot, and writes round-2 tests for suspects. With `self-contained` it also fixes our own tests that were wrong |
| `run2` | Runs round 2 |
| `collect2` | Copies round 2 back |
| `failfirst` | Runs every test on the base commit. The base gets its own `setup` and `build`. When its setup fails, it runs with the packages of this pull request, and the log says so. A product defect that fails there with the same message at every failing size becomes a `pre-existing defect` |
| `fullapp` | Runs the whole product with mocked backends and your driver |
| `markup` | Off by default |
| `grade` | Sorts each failure: product defect, test defect, environment, needs confirmation. Wrong handling of a valid input is a defect, and how seldom the input comes only lowers the severity. A failure that rests on an assumed answer of a mocked part (`unproved`) needs confirmation. Failures with one cause are linked with `same_as` |
| `prove` | Settles up to six of those assumed links, worst first. Each gets a small program that runs in the sandbox against the real browser, library or server, with no mock of the part in question. Output that shows the bug makes it a product defect. Output that shows the opposite makes it a test defect. A program that stops before its end gets one repair. Anything else stays open |
| `confirm` | A model from another family rechecks each product defect blind |
| `known` | Compares each finding with the description, reviews and comments of the pull request. It reads them only now, so they steer no test. The report marks a finding as `Already reported` with a link, and the title counts it apart. A match needs a word-for-word quote from the earlier text. With `--as-of` it reads only the description |
| `report` | Pushes evidence to the `yolo-merge-qe` branch and posts the check run |
| `cleanup` | Deletes the sandbox and records its usage. Always runs |

`runner` skips with a log line unless `QE_RUNNER` is set and the runbook has `start` and `port`. A failure in it does not stop the run. A usage limit stops the run at any stage, because every later model stage would fail too. When the limit stops `runner`, the same command later keeps each case that has a verdict and runs the rest. `prove` does nothing with `QE_UNTRUSTED=1`. When a stopped run goes on and has a question to settle, `prove` builds a new cloud sandbox, which can cost money. `fullapp` skips with a log line unless `fullapp_scenarios` is set. `confirm` does nothing without a cross-review script, so bugs then stay single-family. With `QE_UNTRUSTED=1`, `markup` and `confirm` never run, and `show` prints them as `skipped by QE_UNTRUSTED`. A repo `.yolo-merge/factory.yml` counts from the base commit, so a pull request cannot change its own stages. It can skip stages with `skip: [look, critique]`, narrow `writes` and tune `on_fail` or `reuse` for existing stages. It cannot add stages or skip `cleanup`.

## 5. The runbook

`.yolo-merge/env.yml` holds flat `key: value` lines at column 0. Indented lines are ignored, so nested lists do not work. Lists are written `[a, b]`. A `#` comment needs a space before it, and inside quotes a `#` is part of the value. The first line of a key wins. The values `none`, `n/a`, `-`, `[]`, `false`, `no`, `off` and `0`, without quotes, mean that the key is off. For `setup` that differs from no key at all.

| Key | Meaning |
|---|---|
| `setup` | Install command in the sandbox. Without the key, the run installs from `package-lock.json`, or the shrinkwrap file, at the repo root. With no such file it installs nothing, and the log says so: set the key when the app needs packages. `cases --on cloud` stops there instead. `setup: none` installs nothing. A drafted command that fails gets one repair, which may change only the `setup`, `build` and `check` lines. After that, a failure stops `env` |
| `build` | Build command. Also builds the base for `failfirst`. A drafted command that fails gets one repair. After that, a failure stops `env`, except at level `self-contained` (see below) |
| `check` | Pre-test command. It runs after the build and before any app starts, so it must not need a running server. A nonzero exit stops the run and posts a blocked report |
| `start`, `port` | Command that starts the app in the sandbox, and the port it listens on. The `runner` stage needs both. The `env` stage starts the app once and waits up to 180 seconds for an answer below 500 on that port, or a 2xx status on `health`. If a drafted runbook fails this, the agent repairs its `start` and `port` lines once from the app's output. If the app still does not answer, or its first page is empty, the `runner` stage skips and the log gives the reason. When either key is missing and the repo root has no Playwright config, the plan writes tests for the repo's own runner (`--level`, section 3). A repo with no Playwright config also gets one that starts the app with `start` and sets the base address to that port |
| `health`, `version` | The path that itself answers with a 2xx status when the app is ready (`/` means the start page, the same as no `health`), and the path that returns the commit (preview only). Each starts with `/` and holds no host. `cases` reads both from the base commit. A 5xx answer is never ready |
| `node_dirs` | Folders whose packages install on this machine for Linux and ship to the sandbox |
| `legacy_peer_deps` | Any real value adds the legacy peer-dependency flag to that install |
| `viewports`, `covered` | `viewports` lists the sizes the product supports: `phone`, `tablet`, `laptop`. The repo's own Playwright projects run, and two that open the browser in the same way count once. The factory reads their widths: under 600 is `phone`, under 1024 is `tablet`, the rest is `laptop`. It adds a project for each size in `viewports` that none of them has. `covered` is optional and has no default: a size in it is never added |
| `level`, `tools`, `model`, `also`, `related` | Same as the flags of that name |
| `fullapp_scenarios` | Scenario names, one driver run each. Letters, digits, `_` and `-` only. Required for `fullapp` |
| `fullapp_driver` | Driver path. Default `.yolo-merge/fullapp.mjs` |
| `fullapp_cwd` | Folder in the app where the driver runs. Default `.` |
| `fullapp_start` | Command that starts every dev server. It runs detached |
| `fullapp_ready` | Addresses that must answer with a 2xx status, with no redirect. Write each with the http scheme, host and port |
| `fullapp_wait` | Seconds to wait per `fullapp_ready` address. Default 1200, minimum 60. Without `fullapp_ready`, the factory does not wait and runs the driver at once |
| `fullapp_logs` | Sandbox log files whose last 60 lines go into the evidence |
| `fullapp_with` | `[name=path]`: extra worktrees, shipped to the sandbox and set up by their own `env.yml` |

**A failed build.** At level `self-contained` the code tests go on without the build and without `check`, and the report says that the build failed. `failfirst` then runs the same command on the base commit. The failure counts as a critical bug of this pull request, `BUILD`, only when the base builds, this commit fails a second time, the output holds a message of the compiler or the tool, and no file that only this commit has was kept out of the sandbox. In every other case the build counts as not tested, the report gives the reason, and the result is neutral. `evidence/env-setup.log` keeps the lines that name an error and the end of the output. A base commit that does not build still runs the code tests.

**Private packages.** They work for GitHub Packages only, and the token never reaches the sandbox. For each folder in `node_dirs`, the factory installs on this machine and ships the installed packages. The sandbox only rebuilds native parts. For the other folders, `setup` runs in the sandbox, and this machine passes on only the package files that the repo's own lock files name. A Gradle or Maven build has no such list, so this machine passes on package files, read only, from the GitHub Packages repositories that the build files name. When GitHub refuses a package, the report names it. With `QE_UNTRUSTED=1` neither way is open. The key `secrets` appears in drafted runbooks, but nothing reads it.

The runbook comes from the pull request. By default the factory trusts it, so several keys reach this machine. `crossreview` runs a script here. `sandbox` picks the sandbox that `cleanup` deletes. `fullapp_driver`, `fullapp_with` and `node_dirs` read paths here. The package install for `node_dirs` runs here with your environment and the repo's own registry settings. A `claude` stage that reads the pull request text can also read files here. Without `QE_UNTRUSTED=1`, run the factory only on pull requests you trust, on a machine or runner whose tokens you can replace.

With `QE_UNTRUSTED=1` the repo cannot widen what the factory does on this machine:

- A repo file may set only `setup`, `build`, `check`, `start`, `port`, `health`, `version`, `level`, `viewports`, `covered`, `fullapp_scenarios`, `fullapp_start`, `fullapp_ready`, `fullapp_wait`, `fullapp_cwd` and `fullapp_logs`. The factory drops every other key and logs the key name once. A flag on the command line still wins.
- Every repo path and every path in the plan must resolve, after symlinks, inside `--dir` and outside `.git`. A path that does not stops the stage with a plain error.
- A tarball from the sandbox is listed before anything is extracted, because the pull request's code wrote it. The listing may hold plain files and folders only. A link, a device, an absolute name or a `..` segment stops the stage. The archive then extracts into an empty folder next to its target. A second step still deletes any link.
- Every `claude` call runs with `--restricted`, `--strict-mcp-config`, `--setting-sources user` and the CLAUDE.md switch off. The repo's `CLAUDE.md`, hooks, settings and MCP servers do not load. `--bare` is not used, because it cuts the tool set to Bash, Read and Edit.
- Every `claude` call gets four file tools (`Read`, `Grep`, `Glob`, `Write`) and no `Bash`, not even a git prefix: `git log --output=<path>` writes a file anywhere. Reads stay inside `--dir` and the skill folder. Writes stay inside `--dir`, never touch `.git`, and never touch `state.json`, `cases.json`, `results.json`, `runner-results.json`, `timeline.jsonl` or `check-run.*` in the run folder. `/proc` is off limits. Permission mode is `dontAsk`, so anything no rule allows is denied. The agent sees the commit history of the changed files in `history.txt` in the run folder, and cannot read other pull requests named by `--related`.
- Every `claude` call gets an empty `HOME`, so no stored login is in reach. The model key is its only secret.
- Every child gets only `PATH`, `HOME`, `TMPDIR` and `LANG`: `claude`, and `tar`, `ffmpeg`, `find` and `git`. `claude` also gets `ANTHROPIC_API_KEY` or `CLAUDE_CODE_OAUTH_TOKEN`, `gh` gets its token, and `boat` keeps its own environment. `ffmpeg` reads videos from the sandbox as Matroska or WebM only, with no network or playlist input.
- No package install runs on this machine, no earlier run is reused, no drafted command is repaired, and an `all` run starts from an empty run folder.
- `markup` and `confirm` never run, with or without `QE_SKIP`.
- A stop before the report still writes `check-run.md` and `check-run.json`. They go to the verdict folder (`QE_VERDICT_DIR`, default `qe-verdict` next to `--dir`), which the agent cannot reach, and not to the run folder. A copy in the run folder is never real: the factory deletes it before the report runs and at exit. A killed run skips that exit step, so the CI job that builds the evidence must take the two files from the verdict folder and drop any copy from the run folder. The report stage and the exit step also delete a verdict the run did not finish writing. A name in `markup.json` counts only when the `markup` stage ran, and every name must be plain.
- A sandbox name carries the owner and the repo, and `cleanup` deletes only an id made of letters, digits, `_` and `-` that starts with a letter or a digit. An id such as `--all` would read as a flag.
- A repo `factory.yml` cannot set `track`, for the factory or for a stage.

A small example:

```yaml
setup: none
build: none
check: test -d frontend/node_modules/.bin
level: self-contained
node_dirs: [frontend]
viewports: laptop
fullapp_scenarios: [checkout-total, checkout-empty]
fullapp_cwd: frontend/shop-web
fullapp_start: bash .yolo-merge/fullapp-start.sh
fullapp_ready: [<full local address of the app, with scheme and port 5173>]
fullapp_wait: 600
fullapp_logs: [/home/user/shop-dev.log]
```

### The driver

The factory runs your driver once per scenario, in `fullapp_cwd`, as `node .yolo-merge-fullapp.mjs <scenario> <outDir>`. Every file in `.yolo-merge/` whose name starts with `fullapp` ships with it. The driver must mock every backend call, write screenshots to `outDir`, and write `marks.json` and `checks.json` there. A nonzero exit marks the scenario `driver failed`. The stage fails only when every scenario fails.

```js
import { chromium } from '@playwright/test';
import fs from 'fs';

const [scenario = 'checkout-total', out = '/home/user/shots'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
// The address of your dev server, written in parts so this file holds no web address.
const ORIGIN = ['http:', '', '127.0.0.1:5173/'].join('/');

const browser = await chromium.launch({ args: ['--disable-dev-shm-usage'] });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
// Answer every API call. The first matching pattern wins.
const mocks = [[/\/api\/cart/, () => ({ items: [{ sku: 'A1', price: 12 }], total: 12 })]];
await context.route('**/*', route => {
  const req = route.request();
  if (!['xhr', 'fetch'].includes(req.resourceType())) return route.continue();
  const hit = mocks.find(([re]) => re.test(new URL(req.url()).pathname));
  return route.fulfill({ json: hit ? hit[1]() : {} });
});
const page = await context.newPage();
await page.goto(ORIGIN, { waitUntil: 'domcontentloaded' });

// Boxes are [left, top, right, bottom] in screenshot pixels, so multiply by the scale factor.
const box = async sel => {
  const b = await page.locator(sel).first().boundingBox().catch(() => null);
  return b && [b.x, b.y, b.x + b.width, b.y + b.height].map(v => Math.round(v * 2));
};
const marks = { shots: {} }, checks = [];
const shot = async (name, note, selectors) => {
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${out}/${name}.png` });
  const elements = {};
  for (const [k, sel] of Object.entries(selectors)) { const b = await box(sel); if (b) elements[k] = b; }
  marks.shots[`${name}.png`] = { note, elements };
};

if (scenario === 'checkout-total') {
  const total = (await page.locator('[data-test=total]').innerText()).trim();
  await shot('1-total', 'Cart page with one item.', { total: '[data-test=total]' });
  checks.push({ id: 'total-is-12', pass: total === '$12.00' });
}

fs.writeFileSync(`${out}/marks.json`, JSON.stringify(marks, null, 2));
fs.writeFileSync(`${out}/checks.json`, JSON.stringify({ checks }, null, 2));
await browser.close();
```

The code reads this exact shape. `marks.json` is `{"shots": {"<file>.png": {"note": "...", "elements": {"<name>": [x0, y0, x1, y1]}}}}`. File names match `[A-Za-z0-9._-]+.png` and the file must exist. `note` and `elements` are optional. `checks.json` is `{"checks": [{"id": "...", "pass": true}]}`. Only `id` and `pass` are read. Extra fields are allowed and ignored. A missing file counts as no checks.

## 6. Natural-language cases

The plan sorts every scenario by `engine` when three things hold: `QE_RUNNER` is set, the runbook has `start` and `port`, and the level is not `self-contained`. `runner` is for every scenario a person can do and check on the screen at laptop size. `code` is for API calls, exact data states, timing, mocked replies, keyboard-only use, and phone or tablet width. A `runner` scenario gets no Playwright test. With no `code` scenario, the plan writes no spec, and `run`, `run2` and `failfirst` log `no code scenarios`.

Each `runner` scenario is one case file, `flows/<id>.flow.json` in the run folder:

```json
{ "context": { "application_url": "/team" },
  "steps": [
    { "id": "step-1", "name": "Invite ana-<run>@example.test to the team as an Editor",
      "context": { "metadata": { "expected_result": "ana-<run>@example.test is in the member list as an Editor." } } } ],
  "version": "1.0.0" }
```

The start address is a path, never a host. Keep the keys in the order `context`, `steps`, `version`: in another order AI Runner builds no replay recipe. `<run>` becomes a new short id in every attempt. A signed-in case names its account as `{{variable:NAME}}` and `{{secret:NAME}}`.

The plan agent writes each case the way a QE engineer writes a manual test case for a colleague who knows the product:

- One behavior and one condition per case, in 3 to 8 steps.
- A step is a user goal. It names the object, the feature and the data.
- A step is never a click path. It has no "click" or "type into", no place on the screen, and no step per field of one form.
- A step names a button or a field only when that control is what the case tests.
- An expected result is one outcome the tester can observe: a name in a list, a count, a status or a message.
- An expected result quotes the words on the screen only when the wording itself is under test.
- No selectors, no code and no internal names.

The runner works out the clicks by itself. A case in this style still passes after the screen layout changes.

These files are the cases a QE team takes over after the run. The report links each one.

The `runner` stage first reads the case files. It runs at most `QE_RUNNER_MAX` cases. A case is dropped, with a log line, when:

- a step or an expected result is empty, is longer than 600 characters, or holds double braces other than a value name from the test account file;
- the start address is not a plain path, or it holds braces, an `@` or a backslash.

A case keeps its first 12 steps. The stage keeps only the steps, the expected results and the path and query of the start address. No other field reaches the runner.

The browser reaches the app on the sandbox's hosted address, which carries an access token. When the app refuses that name, the stage forwards the port instead. With `QE_UNTRUSTED=1` it only forwards the port. The token never reaches a log or the evidence, and the address is never public. Then, for every case:

1. The stage starts the app in the sandbox with the runbook's `start` command. The app restarts before every case, so a case never sees another case's data.
2. It runs AI Runner with `--flow <case file>` and `--output <new folder>`, plus `QE_RUNNER_ARGS`.
3. It reads `run.json` there: `result` is `FLOW_PASSED`, `FLOW_FAILED`, `FLOW_BLOCKED` or `FLOW_UNVERIFIED`, and `steps` holds one verdict per step id. The exit code decides nothing.
4. It reads `evidence/events.jsonl` there for the last picture of each step and the stated reason. A picture is a file in `artifacts/`, named by its SHA-256.
5. It writes `evidence/runner/<id>/inputs/flow.json`, the case with the app's own port, and one `step-<n>.png` per step. The runner's output folder stays outside the checkout and is deleted.

A case that does not pass runs once more. It is confirmed when both runs fail at the same step. A pass after a failure makes it `UNSTABLE`. A passed case with a `control` outcome, a wrong one, runs once with it in place of the last expected result. The check can fail when that run fails at that step.

`grade` then treats each case as one result. The runner judges its own steps, so the grade agent opens the pictures before it calls a failed case a product defect. An `UNSTABLE` case, or a failure that the second run did not confirm, needs confirmation. A case that ends blocked, unverified, timed out or without a result is an environment result unless a picture shows the defect. `failfirst` does not run cases on the base commit, so their `base` column stays empty.

Know these limits before you turn the stage on:

- The runner's browser runs on this machine and reads pages the pull request wrote. That machine also holds the model key. The key never enters the sandbox. Allow only repositories you own until the runner has a machine of its own.
- The runner's command, arguments and settings come from this machine's environment only. With `QE_RUNNER_MODEL` set to `claude-cli`, the model name is the factory's `model`, which a trusted runbook may set. With `QE_UNTRUSTED=1` a repo file cannot set it.
- With `QE_UNTRUSTED=1` the runner gets an empty home folder, and the local model endpoint uses the API key when one is set.
- There is no video of a case, and the factory keeps no replay recipe yet. The evidence is the case file and one picture per step.

## 7. The report

The check run opens with a count table. Its columns are `Bugs from this PR`, `Already on base`, `Passed`, `Test defects`, `Needs confirmation` and `Not tested`. These sections follow, each only when it has content:

1. `Asked for`: each requirement with its quote and its state. A requirement without a case reads `not tested` with the reason, and the title counts it.
2. `Coverage by behavior`: each behavior with its state.
3. `Bugs this PR adds`, worst first. Critical and high: severity, workflow, the output line of `prove`, why reading the diff misses it, where, steps, expected, actual, source, likely fix, evidence, second opinion. `Shown by` says when only a code test showed the bug and nobody saw it in the running product. Medium and low: one line each.
4. `Bugs already on the base branch`.
5. `In the running app`: driver checks that failed.
6. `Seen in the screenshots and the tests`: what `critique` saw on the screen, graded broken, ugly or fragile, and the checks that prove less than their title.
7. `Cases for QE`: each case with its steps, expected results, the verdict per step, the second run, whether the check was seen to fail, and the case file.
8. `Coverage`: a text panel, then a table of every check with its evidence.
9. `Not counted against the merge`: test defects, environment results and needs-confirmation items. Product defects that `confirm` moved to needs confirmation also land here.

A failure is a bug from this PR only with evidence that the change caused it. Either the same test passes on the base commit and fails here, or the grade names a changed line that produces the fault and no note says that the fault is older. A failure with the same message on the base commit is already on base, unless the pull request text asks for that behavior: then it needs confirmation. So is one on an unchanged line that the reviewer calls older. Every other failure needs confirmation, and the report says why.

Failures with one cause count as one bug, and the report names the others beside it. When `grade` or `confirm` moves one of them to another class, the ones that stay are still counted as one.

The title starts with the result:

| Title starts with | When |
|---|---|
| `2 bugs from this PR` | A product defect exists |
| `1 bug already on the base branch` | The only bugs are on the base too. `No bugs from this PR` stands before it when nothing is open |
| `Nothing tested` | No check ran to a result |
| `Not settled` | No bug, and at least one point is open. The title names each point, such as `1 needs a decision (high)` |
| `No check passed` | No check passed, and nothing else is open |
| `No bugs found` | At least one check passed and nothing is open. Read the count of checks that did not run beside it |

A run that stops writes a stopped report instead. Its title starts with `Stopped at <stage>`, or `Testing blocked at <stage>` when no result came back. It lists every check that ran with its result, the failures as not graded, the reason, and under `TO RUN` the stages still to run. Never read a failure there as a bug, and never read the report as a clean run. The `report` stage writes the same report for a folder that has no grades.

The conclusion is `failure` when any product defect exists. It is `success` only when every stage finished, every check ran and passed, and nothing below holds. It is `neutral` when there is no product defect and one of these holds:

- A failure was graded as anything else: already on the base, needs confirmation, environment or a wrong test.
- A failure has no grade.
- A check did not run, or no check exists.
- A case passed with a wrong expected result too, so its check cannot fail.
- A driver check failed in the running app, or `critique` graded an issue on the screen as broken.
- The build failed, and it does not count as a bug.
- A stage did not finish, or the run stopped.

Driver checks are exact: a check has `pass` true or false, and the report lists the failed ones by id.

Set `QE_PREVIEW` to read the report first. It writes `check-run.md`, `check-run.json` and a `report-evidence/` folder in the run folder and posts nothing. With `QE_UNTRUSTED` the two report files go to the verdict folder, and `report-evidence/` stays in the run folder.

## 8. Debugging

Look in `.yolo-merge/runs/<short commit>/`. `state.json` holds when each stage finished, why a run stopped and the sandbox id. `evidence/fullapp-start.log` holds dev server output. `evidence/fullapp-out/<scenario>/driver.log` holds the driver output.

After an interrupted run, look before you start again. A `cases` run keeps `cases.json` instead, and deletes its own sandbox, also on Ctrl-C.

1. Read `state.json`. Then look for a finished `yolo-merge QE` check run on the head commit (the command is in section 2). Found: report it, and do not run again.
2. A sandbox that is still there: reuse it with `--sandbox <id>`, or delete it by that id.
3. Read the exit code as section 3 lists it: 0 clean, 1 a stop stage failed, 2 a missing flag, 130 a signal, after cleanup.

To go on after a stop, run the same command again on the same commit:

- `all` keeps the finished stages from `plan` up to the first one that did not finish, and runs the rest. `detect` and `runbook` always run, and cost almost nothing.
- `env` runs again only when a stage that is left needs a sandbox. After a stop at `env` the plan is kept. After a stop at `confirm` or `report` no sandbox starts.
- A stage is kept only when its evidence is on disk and nothing it came from changed: the commit, the base, the pull request title and text, the local changes to tracked files, the `--check_result` file, and the flags that shape the plan. Any difference keeps nothing.
- Results never come from another commit. An earlier commit with the same patch lends only its plan and tests, which run again.
- After a finished run, `all` starts from the first stage. So does `--fresh yes`: use it when the plan itself is wrong.
- A new start moves the old files to `earlier-<n>/` in the run folder. A stage that writes a new answer moves the old one to `before-<name>`.
- A run with `QE_UNTRUSTED=1` always starts from the first stage.

To run one stage again, name it. Earlier stages keep their saved state, and `--sandbox <id>` reuses a live sandbox.

Set `QE_KEEP_SANDBOX=1` to keep the sandbox after `cleanup`. The log prints the id and the delete command. Delete the sandbox when you finish, then confirm it is gone:

```
boat delete <id> --yes
```

A kept sandbox keeps running until its 90 minute time limit ends. Delete it by id when you finish.
