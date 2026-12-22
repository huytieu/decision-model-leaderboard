# QE factory

The factory runs the whole QE pass for one pull request, without you in the loop. It builds the PR head in a cloud sandbox, plans and runs the tests, reviews the screenshots, grades every failure and posts a check run. Starting it is your consent to all of that.

The factory is not part of this plugin. It lives in the repository at `pr-review/qe/run.mjs`, so you need a clone of that repository. The plugin only describes it.

## 1. Factory or playbook

| Use | When |
|---|---|
| The factory | You want an unattended run, a check run on the pull request, and evidence pushed to a branch |
| The playbook in `references/qe-playbook.md` | You run the tests yourself in this session, on this machine, and nothing may leave it |

The factory always uses a cloud sandbox. It sends source and test files to that sandbox, sends diffs and screenshots to model providers, and writes to GitHub. The playbook sends nothing out unless you ask.

## 2. What it needs

- `node`, `git`, `tar` and `ffmpeg` on this machine, plus the Node package manager when the runbook sets `node_dirs`, and `bash` for the cross-review script.
- `gh`, signed in, to read the pull request.
- `boat`, signed in, to create and delete sandboxes.
- The `claude` command line, for the plan, runbook, look, critique and grade stages.
- `agy` for the markup stage. Set `YOLO_MERGE_MARKUP` to use another image model command. The `{prompt}` token stands for the prompt, and the command splits on single spaces.
- For `confirm`: a cross-review script that the factory runs with `bash <script> <prompt-file> <output-file>`. The script writes `VERDICT: product defect`, `VERDICT: test defect` or `VERDICT: unsure` into the output file, and may add a line `REVIEWER: <name>`. Exit code 2 means no reviewer answered.
- Optional, for the `runner` stage: an external runner on this machine. It is a command that takes one natural-language case and drives a browser by itself. Section 6 has its contract.
- A worktree checked out at the PR head, passed as `--dir`.
- For a real check run: a credential file for the check-posting app under the yolo-merge config folder in your home directory, and git credentials that can push to the repository.

## 3. The command

```
node pr-review/qe/run.mjs <stage> --repo acme/shop-web --pr 42 --dir ~/code/shop-web-pr42
```

`<stage>` is the first argument and is required. Use `all`, `show`, one stage name, or a comma list such as `grade,report`. A list still runs every `always` stage, so `cleanup` runs. Reuse of earlier results applies only to `all`. An unknown name stops the run.

Run `show` first. It prints the stage table and exits 0. Any call, `show` included, creates `.yolo-merge/runs/<short commit>/evidence/` in `--dir`.

Every flag takes the next word as its value. There are no bare flags.

| Flag | Meaning |
|---|---|
| `--repo`, `--pr`, `--dir` | Required. A missing one prints usage and exits 2 |
| `--sandbox <id>` | Reuse a sandbox a run started |
| `--model <name>` | Model for the `claude` stages. Default `sonnet` |
| `--level self-contained` | Plan unit or component tests plus one `run_command`, not Playwright specs |
| `--related <pr>` | Sibling pull requests to test against |
| `--tools <list>` | With `self-contained`: the tools the sandbox has. The plan agent assumes no others |
| `--also <specs>` | Comma list of extra Playwright test paths to run besides the `yolo-merge-qe` specs |
| `--crossreview <script>` | Turn on `confirm` with this script |
| `--track experimental` | Run stages marked experimental. None are today |
| `--dry <word>` | Same as `show`: print the stage table and exit |

Any `env.yml` key also works as a flag. A flag wins over the file.

| Variable | Effect |
|---|---|
| `QE_PREVIEW` | Any non-empty value: push nothing, post nothing, write `check-run.md` and `check-run.json` in the run folder. The JSON holds `title`, `summary`, `conclusion` and `annotations`, the values a check run would carry. With `QE_UNTRUSTED` the two files go to `QE_VERDICT_DIR` instead |
| `QE_UNTRUSTED` | `1` runs the factory on a pull request you do not trust, on a runner that holds keys. It implies `QE_PREVIEW`. Section 5 lists what it changes. Set it in the process environment only |
| `QE_VERDICT_DIR` | With `QE_UNTRUSTED`: the folder that receives `check-run.md` and `check-run.json`. Default is a folder named `qe-verdict` next to `--dir`. It must be outside `--dir`, and its parent must exist. Ignored without `QE_UNTRUSTED` |
| `QE_SKIP` | Comma list of stage names to skip, such as `markup,confirm`. It applies after the repo `factory.yml`, so a repo cannot turn a stage back on. `report` and `cleanup` never skip. `show` prints a skipped stage as `skipped by QE_SKIP`. An unknown name stops the run. With `QE_UNTRUSTED`, `markup` and `confirm` skip without it |
| `QE_EVIDENCE_URL` | With a preview: every evidence link in the report points to this address, and each picture becomes a link. Use it when the evidence lives on one page, such as a CI artifact |
| `QE_KEEP_SANDBOX` | `1` keeps the sandbox for debugging (section 8) |
| `YOLO_MERGE_MARKUP` | Command for the markup stage |
| `QE_RUNNER` | Command of the external runner. Unset: the `runner` stage skips and the plan holds code tests only |
| `QE_RUNNER_ARGS` | Extra arguments for that command, split on spaces |
| `QE_RUNNER_ENV` | `KEY=VALUE` lines that only the runner process gets, such as its model settings |
| `QE_RUNNER_MODEL` | `claude-cli`: the factory starts a local model endpoint for the run and points the runner at it. The endpoint answers the chat completions protocol through the `claude` command with no tools |
| `QE_RUNNER_MAX`, `QE_RUNNER_TIMEOUT` | Most cases per run (default 6, limit 12) and seconds per case (default 600) |
| `QE_RUNNER_KEEP` | `1` also copies the runner's whole output folder into the evidence, for debugging. Ignored with `QE_UNTRUSTED`. Default: the case file and one picture per step |
| `YOLO_MERGE_CROSS_REVIEW` | Cross-review script, same as `--crossreview` |

Exit 0 is a clean run. Exit 1 means a stage with `on_fail=stop` failed. Exit 2 means a missing flag. Exit 130 means a signal, after cleanup.

## 4. The stages

`show` prints these 18 stages in this order.

| Stage | What it does |
|---|---|
| `detect` | Reads the pull request, walks stacked bases, routes by file path, finds an earlier run with the same patch |
| `runbook` | Uses `.yolo-merge/env.yml`, or drafts `env.yml` and `QE.md` from the repo's own files |
| `plan` | Writes 8 to 14 scenarios and their tests |
| `env` | Builds the PR head in a fresh sandbox, starts the app once to prove the `start` command, and runs the `check` command |
| `runner` | An external runner drives the plan's natural-language cases against the app in the sandbox (section 6) |
| `run` | Runs the plan with video, trace and screenshots |
| `collect` | Copies results back into `evidence/` |
| `look` | One reviewer per size reads every screenshot and frame. It finds sizes only in Playwright projects whose names end in `-mobile`, `-tablet` or `-desktop` |
| `critique` | A coordinator keeps issues that two sizes report, or that it confirms on the screenshot, and writes round-2 tests for suspects |
| `run2` | Runs round 2 |
| `collect2` | Copies round 2 back |
| `failfirst` | Runs every test on the base commit. A product defect that fails there with the same message at every failing size becomes a `pre-existing defect` |
| `fullapp` | Runs the whole product with mocked backends and your driver |
| `markup` | An image model marks up the full-app screenshots |
| `grade` | Sorts each failure: product defect, test defect, environment, needs confirmation |
| `confirm` | A model from another family rechecks each product defect blind |
| `report` | Pushes evidence to the `yolo-merge-qe` branch and posts the check run |
| `cleanup` | Deletes the sandbox and records its usage. Always runs |

`runner` skips with a log line unless `QE_RUNNER` is set and the runbook has `start` and `port`. A failure in it does not stop the run. `fullapp` skips with a log line unless `fullapp_scenarios` is set. `markup` skips when `fullapp` produced nothing. `confirm` does nothing without a cross-review script, so bugs then stay single-family. With `QE_UNTRUSTED=1`, `markup` and `confirm` never run, and `show` prints them as `skipped by QE_UNTRUSTED`. A repo `.yolo-merge/factory.yml` can skip stages with `skip: [look, critique]`, narrow `writes` and tune `on_fail` or `reuse` for existing stages. It cannot add stages or skip `cleanup`.

## 5. The runbook

`.yolo-merge/env.yml` holds flat `key: value` lines at column 0. Indented lines are ignored, so nested lists do not work. Lists are written `[a, b]`. A `#` comment needs a space before it. The values `none`, `n/a`, `-`, `[]`, `false`, `no`, `off` and `0` mean unset.

| Key | Meaning |
|---|---|
| `setup` | Install command in the sandbox. Default is a clean install |
| `build` | Build command. Failure stops `env`. Also builds the base for `failfirst` |
| `check` | Pre-test command. It runs after the build and before any app starts, so it must not need a running server. A nonzero exit stops the run and posts a blocked report |
| `start`, `port` | Command that starts the app in the sandbox, and the port it listens on. The `runner` stage needs both. The `env` stage starts the app once and waits up to 180 seconds for an answer on that port. If a drafted runbook fails this, the agent repairs its `start` and `port` lines once from the app's output. If the app still does not answer, the `runner` stage skips and the log gives the reason. A repo with no Playwright config also gets one that starts the app with `start` and sets the base address to that port |
| `node_dirs` | Folders whose packages install on this machine for Linux and ship to the sandbox |
| `legacy_peer_deps` | Any real value adds the legacy peer-dependency flag to that install |
| `viewports`, `covered` | Sizes the product supports (`phone`, `tablet`, `laptop`), and sizes the repo's own tests already run. The repo's own Playwright projects always run. The factory adds a project for each size in `viewports` that `covered` does not list. `covered` defaults to `phone,laptop`. The added projects are named `phone`, `tablet` and `laptop`, so only `tablet` gets a `look` reviewer |
| `level`, `tools`, `model`, `also`, `related` | Same as the flags of that name |
| `fullapp_scenarios` | Scenario names, one driver run each. Letters, digits, `_` and `-` only. Required for `fullapp` |
| `fullapp_driver` | Driver path. Default `.yolo-merge/fullapp.mjs` |
| `fullapp_cwd` | Folder in the app where the driver runs. Default `.` |
| `fullapp_start` | Command that starts every dev server. It runs detached |
| `fullapp_ready` | Addresses that must answer 200. Write each with the http scheme, host and port |
| `fullapp_wait` | Seconds to wait per `fullapp_ready` address. Default 1200, minimum 60. Without `fullapp_ready`, the factory does not wait and runs the driver at once |
| `fullapp_logs` | Sandbox log files whose last 60 lines go into the evidence |
| `fullapp_with` | `[name=path]`: extra worktrees, shipped to the sandbox and set up by their own `env.yml` |

The package token never reaches the sandbox. For each folder in `node_dirs`, the factory installs on this machine and ships the installed packages, so private packages arrive as installed code. The sandbox only rebuilds native parts. Without `node_dirs`, `setup` runs in the sandbox with no token, and private packages fail there. The key `secrets` appears in drafted runbooks, but nothing reads it.

The runbook comes from the pull request. By default the factory trusts it, so several keys reach this machine. `crossreview` runs a script here. `sandbox` picks the sandbox that `cleanup` deletes. `fullapp_driver`, `fullapp_with` and `node_dirs` read paths here. The package install for `node_dirs` runs here with your environment and the repo's own registry settings. A `claude` stage that reads the pull request text can also read files here. Without `QE_UNTRUSTED=1`, run the factory only on pull requests you trust, on a machine or runner whose tokens you can replace.

With `QE_UNTRUSTED=1` the repo cannot widen what the factory does on this machine:

- A repo file may set only `setup`, `build`, `check`, `start`, `port`, `level`, `viewports`, `covered`, `fullapp_scenarios`, `fullapp_start`, `fullapp_ready`, `fullapp_wait`, `fullapp_cwd` and `fullapp_logs`. The factory drops every other key and logs the key name once. A flag on the command line still wins.
- Every repo path and every path in the plan must resolve, after symlinks, inside `--dir` and outside `.git`. A path that does not stops the stage with a plain error.
- A tarball from the sandbox is listed before anything is extracted, because the pull request's code wrote it. The listing may hold plain files and folders only. A link, a device, an absolute name or a `..` segment stops the stage. The archive then extracts into an empty folder next to its target. A second step still deletes any link.
- Every `claude` call runs with `--restricted`, `--strict-mcp-config`, `--setting-sources user` and the CLAUDE.md switch off. The repo's `CLAUDE.md`, hooks, settings and MCP servers do not load. `--bare` is not used, because it cuts the tool set to Bash, Read and Edit.
- Every `claude` call gets four file tools (`Read`, `Grep`, `Glob`, `Write`) and no `Bash`, not even a git prefix: `git log --output=<path>` writes a file anywhere. Reads stay inside `--dir` and the skill folder. Writes stay inside `--dir`, never touch `.git`, and never touch `state.json`, `results.json`, `runner-results.json`, `timeline.jsonl` or `check-run.*` in the run folder. `/proc` is off limits. Permission mode is `dontAsk`, so anything no rule allows is denied. The agent sees the commit history of the changed files in `history.txt` in the run folder, and cannot read other pull requests named by `--related`.
- Every `claude` call gets an empty `HOME`, so no stored login is in reach. The model key is its only secret.
- Every child gets only `PATH`, `HOME`, `TMPDIR` and `LANG`: `claude`, and `tar`, `ffmpeg`, `find` and `git`. `claude` also gets `ANTHROPIC_API_KEY` or `CLAUDE_CODE_OAUTH_TOKEN`, `gh` gets its token, and `boat` keeps its own environment. `ffmpeg` reads videos from the sandbox as Matroska or WebM only, with no network or playlist input.
- No package install runs on this machine, no earlier run is reused, and an `all` run starts from an empty run folder.
- `markup` and `confirm` never run, with or without `QE_SKIP`. `markup` starts an image-model command with its permission checks off, and `confirm` starts a script with `bash`. Both read text the pull request controls.
- A stop before the report still writes `check-run.md` and `check-run.json`. They go to the verdict folder (`QE_VERDICT_DIR`, default `qe-verdict` next to `--dir`), which the agent cannot reach, and not to the run folder. A copy in the run folder is never real: the factory deletes it before the report runs and at exit. A killed run skips that exit step, so the CI job that builds the evidence must take the two files from the verdict folder and drop any copy from the run folder. The report stage and the exit step also delete a verdict the run did not finish writing. A name in `markup.json` counts only when the `markup` stage ran, and every name must be plain.
- A sandbox name carries the owner and the repo, and `cleanup` deletes only an id made of letters, digits, `_` and `-` that starts with a letter or a digit. An id such as `--all` would read as a flag.
- A repo `factory.yml` cannot set `track`, for the factory or for a stage.

A small example:

```yaml
setup: true
build: none
check: test -d frontend/node_modules/.bin
level: self-contained
node_dirs: [frontend]
viewports: laptop
covered: laptop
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

The plan sorts every scenario by `engine` when three things hold: `QE_RUNNER` is set, the runbook has `start` and `port`, and the level is not `self-contained`. A `runner` scenario is a user goal that a tester would check by hand on the screen. A `code` scenario is everything else: API calls, exact data states, timing, mocked replies, keyboard use and narrow screens. At least two scenarios stay `code`, and a `runner` scenario gets no Playwright test.

Each `runner` scenario is one case file, `flows/<id>.flow.json` in the run folder:

```json
{
  "version": "1.0.0",
  "context": { "application_url": "<address of the page the case starts on>" },
  "steps": [
    {
      "id": "step-1",
      "name": "Invite ana@example.test to the team as an Editor",
      "context": { "metadata": { "expected_result": "Ana is in the member list as an Editor, and the member count is 1." } }
    }
  ]
}
```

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

- a step or an expected result is empty, is longer than 600 characters, or holds a value token in double braces;
- the start address is not a plain http address, or its path holds braces, an `@` or a backslash.

A case keeps its first 12 steps. The stage keeps only the steps, the expected results and the path and query of the start address. No other field reaches the runner.

The stage forwards the runbook's `port` from the sandbox to this machine once. Then, for every case:

1. It starts the app in the sandbox with the runbook's `start` command. The app restarts before every case, so a case never sees another case's data.
2. It runs the runner command with `--flow <case file>` and `--output <new folder>`, plus `QE_RUNNER_ARGS`. The start address in that file points at the forwarded port.
3. It reads `run.json` from the output folder: `result` is `FLOW_PASSED`, `FLOW_FAILED`, `FLOW_BLOCKED` or `FLOW_UNVERIFIED`, and `steps` holds one verdict per step id.
4. It reads `evidence/events.jsonl` there for the last picture of each step and the stated reason. A picture is a file in `artifacts/`, named by its SHA-256.
5. It writes the evidence itself: `evidence/runner/<id>/inputs/flow.json`, the case with the app's own port, and one `step-<n>.png` per step. The runner's output folder stays outside the checkout and is deleted.

`grade` then treats each case as one result. The runner judges its own steps, so the grade agent opens the pictures before it calls a failed case a product defect. A case that ends blocked, unverified, timed out or without a result is an environment result unless a picture shows the defect. `failfirst` does not run cases on the base commit, so their `base` column stays empty.

Know these limits before you turn the stage on:

- The runner's browser runs on this machine and reads pages the pull request wrote. That machine also holds the model key. The key never enters the sandbox. Allow only repositories you own until the runner has a machine of its own.
- The runner's command, arguments and settings come from this machine's environment only. With `QE_RUNNER_MODEL` set to `claude-cli`, the model name is the factory's `model`, which a trusted runbook may set. With `QE_UNTRUSTED=1` a repo file cannot set it.
- With `QE_UNTRUSTED=1` the runner gets an empty home folder, and the local model endpoint uses the API key when one is set.
- There is no video of a case and no replay recipe yet. The evidence is the case file and one picture per step.

## 7. The report

The check run opens with a count table. Its columns are `Bugs from this PR`, `Already on base`, `Passed`, `Test defects`, `Needs confirmation` and `Not tested`. These sections follow, each only when it has content:

1. `Bugs this PR adds`: where, steps, expected, actual, source, likely fix, evidence, second opinion.
2. `Bugs already on the base branch`.
3. `In the running app`: driver checks that failed, then numbered notes on marked screenshots.
4. `Cases for QE`: each natural-language case with its steps, expected results, the runner's verdict per step and a link to the case file.
5. `Coverage`: a text panel, then a table of every check with its evidence.
6. `Not counted against the merge`: test defects, environment results and needs-confirmation items. Product defects that `confirm` moved to needs confirmation also land here.

The conclusion is `failure` when any product defect exists, `neutral` when anything was graded or any check did not run, and `success` only when every check ran and passed.

Read `In the running app` with one rule. Driver checks are exact: a check has `pass` true or false, and the report lists the failed ones by id. Markup notes are suggestions from a model that reads pictures. They carry no pass or fail, and they never count against the merge. A note on a measured element sits on that element's box. A note without one uses the model's own box.

Set `QE_PREVIEW` to read the report first. It writes `check-run.md`, `check-run.json` and a `report-evidence/` folder in the run folder and posts nothing. With `QE_UNTRUSTED` the two report files go to the verdict folder, and `report-evidence/` stays in the run folder.

## 8. Debugging

Look in `.yolo-merge/runs/<short commit>/`. `state.json` holds when each stage finished, why a run stopped and the sandbox id. `evidence/fullapp-start.log` holds dev server output. `evidence/fullapp-out/<scenario>/driver.log` holds the driver output.

Run one stage again by name. Earlier stages keep their saved state, and `--sandbox <id>` reuses a live sandbox.

Set `QE_KEEP_SANDBOX=1` to keep the sandbox after `cleanup`. The log prints the id and the delete command. Delete the sandbox when you finish, then confirm it is gone:

```
boat delete <id> --yes
```

A kept sandbox keeps running until its 90 minute time limit ends. Delete it by id when you finish.
