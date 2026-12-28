# Screen targets
A screen case is a plain-language test that a person could run by hand on a screen. One case can run on a preview of the pull request, on this computer, in a cloud rebuild, or on this computer through a tunnel. This file picks the target and runs the cases. `references/qe-playbook.md` says how to write and grade them.

## 1. Who runs the cases
AI Runner is a command that takes a plain-language case and drives a browser. It is turned on when both `git config --get yolo-merge.factory` and `git config --get yolo-merge.runner-model` print a value. The second is the user's consent, given in setup.

| State | Engine | Panel line |
|---|---|---|
| AI Runner is turned on and starts | AI Runner | `screens by       AI Runner · 5 cases · picture per step, no video` |
| AI Runner is not turned on | This agent's own browser (section 8) | `screens by       this agent's browser · AI Runner not set` |
| AI Runner is turned on and does not start | This agent's own browser, this run only (section 8) | `screens by       this agent's browser · AI Runner failed: <reason>` |
| Neither | Nobody | `- not tested · no browser here`. Add `reply "add AI Runner"` only when the user has it: it is not public |

- `<clone>` below is the value of `yolo-merge.factory`. When AI Runner is turned on, run `node <clone>/pr-review/qe/run.mjs cases --probe setup --dir <repo>` before you pick a target. It prints five rows: runner, model, browser, here, cloud. It uses no network.
- The command looks for AI Runner in `QE_RUNNER`, then `yolo-merge.runner`, then `~/.config/yolo-merge/runner/node_modules/.bin/flow-run`. Say "missing" only after all three.
- Stay on the pinned runner build. It makes a picture per step and no video. Some cases also give a replay recipe. Name it only when its folder exists.
- These stay code cases, labelled `code by`: API calls, exact timing, mocked replies, keyboard-only use, phone and tablet width.
- AI Runner and the four targets are for web pages. For a screen of a mobile app, a desktop app or a terminal, run the repo's own UI tests as code cases, or use this agent's computer use tool. Neither here: `- not tested · not a web page`.
- Count the engines apart. Never add a browser pass or a code pass to the AI Runner count.

## 2. Pick the target

Take the first row that holds. One run uses one target.

| Order | Target | Word | Holds when |
|---|---|---|---|
| 0 | The one the user named | any below | Its own row holds. If not, say why and stop. Never move to another target |
| 1 | Preview | `preview` | The finder (section 3) says `proved` with one address, or says `confirm` and the user said yes to one address. That address answers. The `cases` command checks that; without AI Runner, open it in the browser |
| 2 | This computer | `here` | An engine from section 1 runs here, the start command and port are known, and the code is the user's own or got a yes |
| 3 | Cloud rebuild | `cloud` | AI Runner starts here, `boat` is ready, and the user said yes |
| 4 | This computer, runner in the cloud | `tunnel` | AI Runner cannot start here but the app runs here, or the user asks for it. Always after a yes |
| 5 | None | | Each screen case reads `- not tested`, with the reason and one reply |

- The agent's browser is an engine for rows 1 and 2. So an AI Runner that does not start moves to row 4 only when there is no browser here either.
- Start command and port: flags come from `.yolo-merge/env.yml` at the head, else from the repo's own files.
- Uncommitted changes rule out a preview and a cloud rebuild, because both hold a commit. Only a user who names `cloud` gets it anyway, and the question says which files are left out.
- A proved or confirmed preview that does not answer: take the next row and print why. The user named it: stop.

A target that needs a yes is asked about first. Offer only words that can work: never `here` for a fork, no `cloud` without AI Runner. The `cases` command prints where the cases run, then a line for each case. Without AI Runner, print that line yourself: `yolo-merge QE · Screen cases run on this computer · this agent's browser · 3 cases`. The `because` row of the QE panel gives the real reason for the target, such as `3 uncommitted files are in no preview`.

## 3. Prove a preview

One read-only command: `node <skill folder>/scripts/find-preview.mjs <repo>`. It prints JSON and always exits 0. When this checkout is on no branch, add the number of the pull request after `<repo>`. Without Node, print `? preview not looked at`, take the next row, and treat the code as `not proved yours`.

Fields: `state` (`proved`, `confirm`, `pending`, `none`, or `unknown` when it could not look: `gh` is missing, cannot read this repo, or has no sign-in on its host), `previews` (`url`, `source`, `name`, `built_from`, `proof`; several: ask which one), `confirm` (`url`, `source`, `name`, `doubt`), `refused` (every address it dropped, with `why`), `whose` (`yours`, `another author`, `fork`, `not proved yours`) and `why` (one line for the panel).

A preview needs two facts: it was built from the head commit, and it was made for this pull request alone.

| Proof it accepts | Condition |
|---|---|
| Deployment | `sha` equals the head commit, the newest state is `success`, and one of these holds: GitHub lists the environment as temporary and its name does not hold `prod` or `live`; the Vercel app wrote the environment `Preview` and the address is on `vercel.app`; or the environment and its address both carry this pull request's number, such as `pr-42` |
| Commit status | On the head commit, state `success`, and Netlify's own address for this pull request: `deploy-preview-<number>--<site>.netlify.app` |
| Cloudflare comment | Written by the exact bot account, names the head commit, says success and says no failure. The address has a version or a branch in front of the project name. Without it, it can be the live site and proves nothing |
| Railway comment | Exactly one successful Railway deployment of the head commit that passes the deployment row, and exactly one address in the bot's comment |

It refuses uncommitted files, a checkout that is not at the head commit, another commit, a build that failed or still runs, any environment with production in its name or flag, the repo's homepage host, a host's dashboard, and any comment from another account.

- `unknown`: print `? preview not looked at` with `why`, then take the next row. It does not mean that there is no pull request.
- `confirm`: nothing proves that the address is a preview. Ask once for each address, and the default is no: `Is <url> the test copy of this pull request, and not a live site? <doubt>. It comes from <source>, "<name>". "yes" or "no"`. On a no, or with nobody there, do not open the address and take the next row. A yes counts for this address on this commit only.
- `pending`: run the code cases first, look once more, then take the next row. Do not poll. When the second look is still `pending` and `confirm` holds an address, ask about it as above.
- After the last case on a preview, run the finder again. If the same address is no longer under `previews`, or under `confirm` when the user confirmed it, print `? OUTDATED · the pull request moved during the run` and count no result.

## 4. Whose code and what it may do

The Preview column is for a proved address. A confirmed one already had its question, so `yours` and `another author` need no second one. A fork needs both answers.

| `whose` | Preview | This computer | Cloud |
|---|---|---|---|
| `yours` | Runs, no question | Runs, no question | Asks: it costs money and sends source |
| `another author` | Runs, no question, no test account | Asks once | Asks |
| `not proved yours` | No pull request, so no preview | Asks once | Asks |
| `fork` | Always asks. No test account | Never | Always asks. No test account |

- A fork: add `--fork yes` to the `preview` or `cloud` line. No test account, no install on this computer, and only the sandbox keys of a repo file count. It needs `CLAUDE_CODE_OAUTH_TOKEN` or `ANTHROPIC_API_KEY` in the environment. The user makes the first with `claude setup-token`. Never ask for its value.
- `yours`: add `--whose yours` to the `cloud` line. Only then may the run install the packages in `node_dirs` on this computer, with the package token. The cloud question names that install. For `another author` or `not proved yours`, leave the flag out: nothing installs here.
- Test accounts are off. Add `--accounts yes` only when a case signs in, and the code is `yours` or a yes named the accounts.
- Each case has `data`: `reads` changes nothing, `own` changes only what the case made, `shared` changes anything else. No `data` counts as `shared`. `--allow` sets the highest one that runs:

| Target and backend | Flag |
|---|---|
| Preview, `preview_backend: test` | `--allow own` |
| Preview, backend not known | `--allow reads`. Reply that opens more: `"the preview uses test data"` |
| This computer or tunnel, `backend: local` and disposable | `--allow shared` |
| This computer or tunnel, shared or unstated backend | `--allow own` |
| Cloud rebuild | `--allow shared`. With `backend: shared`: `--allow own` |
| Any target with a production backend | No case runs, also when the user names the target |

Ask only what applies, in one message. Each question defaults to no. The cloud question, to which uncommitted changes add the line `Your 3 uncommitted files are not in it.`:
```
2 screen cases need a running app. No preview is proved for a1b2c3d, and
nothing here starts the app. Build this commit in a cloud sandbox?

1 Yes, run it      Sends the source at a1b2c3d to boat. Costs sandbox time.
                   AI Runner reads the pages on this computer and sends page
                   text and pictures to its model, <model>
2 No               Default. Both cases read not tested
```
The fork question, without the row that cannot apply:
```
This pull request comes from a fork. Its pages would open in a browser on
this computer, with no test account. Test it?

1 Yes, on its preview       Sends page text and pictures to <model>
2 Yes, in a cloud sandbox   Also sends its source to boat. Costs sandbox time
3 No                        Default. Screen cases read not tested
```
The tunnel question:
```
AI Runner cannot run on this computer: <reason>. Run it in a cloud sandbox
and let it reach your app through a tunnel?

1 Yes              Costs sandbox time. Copies AI Runner to boat. Sends page
                   text and pictures to <model>. Your source stays here.
                   You run one command
2 No               Default. Screen cases read not tested
```
- Code not proved to be the user's, once per pull request: `This runs <author>'s code on this computer, with your user rights. Run it here? "yes" or "no"`. Add `"cloud"` when `boat` is there.
- A repo env file (`.env` or a file like it), before any target starts the app with it: `Start the app with <file>? Its values stay on this computer and out of the evidence. "yes, use it" or "no"`.
- Nobody there: ask nothing. A target that needs a yes is not used, and its question becomes a `Q` item (`references/after-the-panel.md`, section 7).

## 5. Run the cases

1. Write `plan.json`, `cases.md` and `flows/<id>.flow.json` in `.yolo-merge/runs/<short commit>/`. If you create `runs/`, also write its `.gitignore` with the single line `*`.
2. Run the finder. Pick the target.
3. Ask what section 4 requires, or nothing.
4. Run the `cases` command in the foreground with the longest timeout of the host (in Claude Code `timeout: 600000`), so the user sees its lines while it runs. In the background nobody sees them. A full plan can take longer than that. Claude Code then moves the command to the background: wait for its end. Another host may stop it. The finished cases stay, so go on with `--only` and the ids that the last line names. With no such line, take each id with no row in `runner-results.json`, or with both `second` and `control` null. Name the call for its target, such as `Running 5 screen cases on this computer`.
5. Print one line per confirmed bug. The command prints the rest.
6. A tunnel only: run the command in the background and read its output until `waiting for the tunnel`. Print the step card at once. In the foreground you see that line only after the wait has ended.
7. Exit 0: read `runner-results.json` and `cases.json`. Exit 1: read the last line, apply its one remedy (section 6), and keep any row the file already holds. Exit 2: the flags were refused, often by an older clone, so reply "update", for `git -C <clone> pull --ff-only`, and run it again.
8. Preview only: run the finder again. On `here` and `cloud` the command restarts the app before every case, so no case sees another's data in memory. A database keeps its rows.
9. Hand the results to the grader (`references/qe-playbook.md`, "The grader").

Run the line for your target:
```
node <clone>/pr-review/qe/run.mjs cases --on preview --dir <repo> --app-url <address> --allow <level>
node <clone>/pr-review/qe/run.mjs cases --on here --dir <repo> --start "<command>" --port <port> --allow <level>
node <clone>/pr-review/qe/run.mjs cases --on cloud --dir <repo> --start "<command>" --port <port> --setup "<command>" --allow <level>
node <clone>/pr-review/qe/run.mjs cases --on tunnel --dir <repo> --port <port> --allow <level>
```
`<address>` is `previews[0].url` from the finder, or the address that the user confirmed. `<level>` comes from section 4. The command reads `health` and `version` from the base `env.yml` itself. Add `--build "<command>"` from the head one to the `cloud` line when set. To run cases again, add `--only S1,S3` with their ids. On a new commit it first takes the plan and the results from the newest earlier run of this branch. A preview or a cloud rebuild needs the fix committed. It leaves the results of the other cases in place, puts the new pictures in a new folder and keeps the old result of each case under `earlier`. Never rewrite `plan.json` or the case ids for a rerun. `--probe only` does the free checks and starts no sandbox and no model. Exit 0 means every allowed case has a result, 1 that it stopped, 2 wrong flags, 130 a signal.
When the command prints `waiting for the tunnel`, copy its `boat forward` command into this card:
```
╭─ Your step 1 of 1: open the tunnel
│ why              AI Runner is in a cloud sandbox and cannot reach
│                  port 3000 on your computer.
│ reaches          only that sandbox, as 127.0.0.1. No public address
│ to undo          press Ctrl+C in that terminal
╰─ run this in your own terminal and leave it open:
```
```
boat forward --reverse --local 3000 bx_1a2b3c4d
```
```
The cases start by themselves when your app answers from inside the sandbox.
I look for 10 minutes. Say "skip" and the screen cases read not tested.
```
After the last case, say `you can close the tunnel now`. The same task goes on: no new session, and no task text to paste again.

## 6. Not ready

Ready means that the health path itself answers with a 2xx status, or, with no health path or `/`, the start page of the first case answers below 400 on the same host. A 5xx answer is not ready. Free checks run first, then the sandbox, then the probe, then the first model call.

| Cause | Seen | Looked for | One remedy |
|---|---|---|---|
| `server-error` | 5xx the whole time | Preview 60 s, here 120 s, cloud 180 s | Next target. Named: `reply "again" when <address> works` |
| `no-answer` | Nothing answers | Same | Same |
| `not-found` | 404, or another 4xx | Once | Reply with the page the app starts on |
| `sign-in` | 401, 403, or sent to another host. Also a health path that leads to another page | Once | Reply "here" |
| `start-failed` | The start command ended | Until it ends | Reply with the command that starts the app |
| `port-busy` | Something already uses the port | Once | Reply with a free port. The command never tests a server it did not start |
| `tunnel-closed` | The app answers here, not in the sandbox | 10 minutes | Run the one command on the card |
| `app-down` | The app does not answer here | Once | Start the app on 127.0.0.1 and that port |
| `runner` | AI Runner is missing or gives no result | First case | The agent's own browser takes over, on a preview or here |
| `model` | No model setting, or no sign-in | First case | Not set: reply "add AI Runner". `claude-cli`: reply "done" after `claude` works in a terminal. `own-key`: set OPENAI_API_KEY yourself, then reply "done" |
| `cases` | No plan, no screen case, or none may run with these flags | Before anything | Read the `not run` lines, then fix the plan or add the flag they name, after its yes |
| `uncommitted` | `--only` on a preview or cloud, and the fix is not committed | Before anything | Commit first, after the user's yes, or run it here |
| `boat` | Not installed or signed out | Once | Not installed: the row `boat` in `references/qe-factory.md`, section 2. Signed out: the user runs `boat login` |
| `moved` | The version path names another commit | Before and after | Start the run again on the new commit |

## 7. Read the results

| Result in `runner-results.json` | State | Panel |
|---|---|---|
| Passed, and `can_fail` is true | proved | `✓` passed |
| Passed on mocked data only | proved with mocks | `✓` passed, with the words `with mocks`, counted apart |
| Passed, `can_fail` false or null | not settled | `~ the check was not shown able to fail` |
| Failed twice at the same step (`confirmed`) | failed. The grader sets the class | `✗` bug, only for a product defect |
| Failed once, then passed | not settled | `~ two runs differ` |
| Failed once, second run gave no result or failed at another step | needs confirmation | `~` |
| Blocked, unverified, timed out, no result | could not check | `?`, with the runner's reason |
| Skipped by `--allow`, by the limit or by a bad file | not tested | `-`, with the reason and the reply that runs it |

At most 12 cases, riskiest first. Each runs at most twice: a second run after a failure, or a control run after a pass. A full plan takes about 8 to 16 minutes.
Each row names its `code`: the commit, with a short code after `+` for uncommitted changes. `report.html` marks a result `older code` when the content of the code changed after it. A commit of the same content changes nothing, and a new file counts once it is committed. A result from this agent's own browser reads `code version not recorded`: after a change, run it again (section 8) before you cite it. Such a result says nothing about the new code: say so when you cite it.
Open every picture before you cite it. A spinner, a sign-in page or an error page proves nothing. `test -s <path>` must pass on each path you cite.

## 8. No AI Runner

- The targets are the preview and this computer. A cloud rebuild and a tunnel need AI Runner turned on. A tunnel runs it in the sandbox, for a computer where it cannot start.
- Drive each case with the browser or computer use tools of this session. Follow the case block step by step. Save one picture per step as `evidence/browser/<id>/step-<n>.png`.
- This computer: before the start, open 127.0.0.1 and the port in the browser; any answer means the port is busy. Start the app in the background and note its task or process id. Restart it before each case, by that id. Open the health path or the first page until it answers, within the time in section 6. Stop that id at the end. Never test a server you did not start.
- The rules of sections 3, 4, 6 and 7 hold. A failure runs twice. A pass needs one look for the wrong outcome in `control`: state what the page would show, and check that it is absent.
- A fresh agent grades from the pictures. The browser agent never grades its own run.
