# Setup
## 1. What setup does
The check works on any git branch with no setup, so never make it wait for setup. These checks only read and are safe to repeat. The user confirms choices, clicks install and signs in; you run every other command. Run setup when the user says `/yolo setup` or "set up yolo-merge", or when a missing piece stopped something they asked for. In a remote shell, CI, container or restricted sandbox the core checks still run: start no browser sign-in (section 6). In a cloud task also follow "Base branch in the cloud" in `references/cloud-agents.md`.
## 2. Core checks
Run all seven, in order, every time, with no question and no network. Only a failed check 1 ends the pass. Name each tool call, such as `Checking the base branch · 2 of 7`. A failed check becomes one row with one reply or remedy.

| # | Row label | Probe | Ready when | If not |
|---|---|---|---|---|
| 1 | git repo | `git rev-parse --show-toplevel` | It prints a folder. Run the other checks there | Print the block below and stop |
| 2 | base branch | `node <skill folder>/scripts/facts.mjs`, which prints `shallow`, `base` and `merge base`. Without Node: `git rev-parse --abbrev-ref origin/HEAD`, `git rev-parse --is-shallow-repository`, then `git merge-base <base> HEAD` | A merge base prints. Name the base. It is a guess when `facts.mjs` prints a `base note` row or, without Node, when that first command fails: say so, with `reply with another branch if it merges elsewhere` | `!` First that applies. `<remote>` is the name that `git remote` prints. Shallow with no merge base: reply "fetch", for `git fetch --unshallow <remote>`. Base not here: reply "fetch", for `git fetch <remote> <base>:refs/remotes/<remote>/<base>`, then use `<remote>/<base>`. Still none: reply with the branch it merges into; `next:` reads `/yolo-merge:yolo <branch>` |
| 3 | /yolo command | Read this session's command and skill names | One name is `yolo` or ends `:yolo`, or the host has no commands and plain words work | `!` None listed: type `/reload-plugins`. Two: name the plugin or file that each comes from, and say which one is this check. The one from the `decision-models` plugin sends the diff to a model provider under the user's key. The user removes one, a plugin on the `/plugin` screen |
| 4 | rules file | Read `.yolo-merge.md` at the repo root | Each line starting with `-` or `handoff:` is `handoff: claude`, `codex`, `none`, or `@name` for another agent; `- yolo`, `skim`, `light`, `deep` or `block: <glob>`; or `- ignore`, `seen` or `declined: <type> in <glob>`. A glob takes `*`, `**`, `?` and `{a,b}`, and stands in quotes when it has a space. Braces with no comma, such as `{id}`, are plain characters. A note needs ` #` before it. A `test:` line is fine. 500 rules at most | No file: `-`, offered now or after the first confirmed bug. `!` Bad line or a rule past 500: quote it, reply "fix it" to see a diff. Say what the GitHub check does with it. A `yolo`, `skim`, `light`, `deep`, `block` or `ignore` rule that it cannot use: it says so and gives no green check. Any other bad line: it skips it without a word |
| 5 | review skills | Look for `/security-review` and `/code-review` among this session's skills | Both are there | `-` Name what is missing; you read those lines yourself. Install nothing |
| 6 | test command | The first of these that names a command: a `test:` line in `.yolo-merge.md`, the repo's task file or manifest (not a placeholder), a CI step, the README, the contributing guide, the standard test command of the build tool. Do not run it | One command, or one for each part of the repo that has its own. Name each source | `!` None names one: reply with the command, or "none" |
| 7 | screen tests | The steps below | No web pages, or a start command and something to drive a browser | The row table below |
```
╭─ yolo-merge setup  <folder>
│ ? COULD NOT CHECK · this folder is not a git repo
│ tried            git rev-parse --show-toplevel
│ means            no verdict, so do not read this as a pass
╰─ do: open this session in the repo
```
After a reply, run that check again. Offer to keep a test command as a line `test: <command>` in `.yolo-merge.md`: show the diff, write on a yes. The verdict ignores it. Do not create `.yolo-merge/env.yml` for it; the QE factory reads that file as its runbook.

The GitHub check tests path rules against every file name that GitHub lists, also when it cannot read the text of all files. A path rule that it could not test counts as met.

Check 7, screen tests. AI Runner is a command that takes a plain-language case and drives a browser.
1. Does a person open this product in a browser? Decide from the README, the start command, the manifest or compose file, and the files that hold page markup, in any language. A page that only documents the code does not count. No: `- screen tests   not needed · no web pages`, and stop here. Not clear: go on, and say in the row what is not known.
2. `git config --get yolo-merge.factory`, then `git config --get yolo-merge.runner-model`. Both print a value: run `node <clone>/pr-review/qe/run.mjs cases --probe setup --dir <repo>`, where `<clone>` is the first value. It answers `no stage cases` or a usage line: the clone is too old, so reply "update", for `git -C <clone> pull --ff-only`.
3. Start command and port: `start:` and `port:` in `.yolo-merge/env.yml` first, then the repo's task file, manifest or compose file, the README. Several apps: take the one that the change touches, and name it.
4. Ready when a start command is known and AI Runner or a browser or computer use tool is here. Never install one to get there.

| Row | `✓` | `!` | `-` | `?` |
|---|---|---|---|---|
| screen tests | `AI Runner · model sign-in shows at the first case` when the probe's `runner`, `model` and `browser` lines read `ready`. With a browser tool here: `this agent's browser · no AI Runner set` (a config key is not set), or `this agent's browser · AI Runner failed: <reason>` (a line reads `missing` or `failed`, or the probe did not run) | One reply, the first that applies. No start command or port: `reply with it, such as "make dev"`. No browser here at all: `no browser tool here · screen cases stay not tested`, then `reply "add AI Runner"` if the user has it, or "none" | `not needed · no web pages` | |
| preview | Never in setup | | The finder's `why`, after section 8 looked | `looked up for each pull request` |
| this computer | `make dev · port 3000` | | `start command missing, named above` | |
| cloud | Never in setup | | `off · asks first, costs money` | |
| tunnel | Never in setup | | `off · only when AI Runner cannot run here` | |

The last four rows form the target section, in the order of use (`references/screen-targets.md`). A missing AI Runner never reads `!`. With no AI Runner set, cloud and tunnel read `off · needs AI Runner`. `✓` on `this computer` says that the command and port are known; setup runs no case. The probe's `cloud` line changes no row.
## 3. Extras
All start off. In setup only, after the panel, ask once: header `Extras`, preselect `None for now`. A dialog holds four choices, so it offers None, Push check, GitHub check and Cloud agents, explained as below, and its question ends: `Reply "factory" for the QE factory.` With no dialog, print this. Drop the push check outside Claude Code, and the GitHub check with no GitHub remote.
```
yolo-merge works now. Add an extra? Reply with numbers, or "none".

0 None for now    The default. Say "set up yolo-merge" any time.
1 Push check      Asks you before an agent pushes an unchecked change.
                  Claude Code on this machine only. Adds a script and a hook.
2 GitHub check    Puts a verdict on every pull request in repos you pick.
                  Sends the diff to a model provider. You click install.
3 Cloud agents    Gives a cloud coding agent the same check.
                  Commits one folder to this repo, after you approve it.
4 QE factory      Tests a pull request in a cloud sandbox, unattended.
                  Sends code and costs money. Setup starts nothing.
```
If the user asks about one, answer, then ask the rest again. A number, or a yes to the one extra just explained, starts that extra's steps. "none" ends setup with no write and no network call. Each step only the user can do follows section 5: one card, then your own look before any check mark. Probe only a picked extra, or one already on. Push check: `references/push-check.md`. GitHub check: section 4. Cloud agents: `references/cloud-agents.md`. QE factory: run the probes in `references/qe-factory.md` section 2 and stop.
### AI Runner
For "add AI Runner" or a wrong path. AI Runner is not public and not part of this plugin. Never install it or look for it in a package registry: a public package can share its command name and is another program. Run `claude --version`, then print this once, with the sentence that fits. The reply is the consent for every later run on a preview and on this computer.
```
AI Runner drives a browser for your screen cases. It is not public and does
not come with this plugin, so this needs a copy you already have.
In each run it sends page text and pictures to its model, up to 24 runs of a
case per check.
The model: <Claude Sonnet, on your claude sign-in, which pays. | The model
that AI Runner's own key names, billed to that key.>
Have it? Reply with the path of your clone of the decision-model-leaderboard
repo. No copy? Reply "none": <I use my own browser. | your screen cases stay
not tested, and the rest works.>
```
On a path, run `test -f <clone>/pr-review/qe/run.mjs`, then the probe in check 7, step 2, with that clone. Its first line says `missing`: ask for the path of the AI Runner command and check it with `test -x <path>`. It says `failed`: the command there is another program or does not start. No path: treat it as "none". Then show these lines and run them one by one. Leave out the first when AI Runner is in its standard folder, `~/.config/yolo-merge/runner/`. Keep `claude-cli` when `claude --version` worked; otherwise ask for `own-key`.
```
git config --global yolo-merge.runner <path>
git config --global yolo-merge.factory <clone>
git config --global yolo-merge.runner-model claude-cli
```
Run the probe again and print the row. Offer the test account file only when a case needs a sign-in: the user creates a JSON file with `variables` and `secrets` outside the repo, then `git config --global yolo-merge.runner-values <path>`. Never open it.
## 4. GitHub check
1. `git remote -v` shows no GitHub remote: say the check needs GitHub, and stop. Then `gh auth status`. Signed out: show a step card (section 5). Without `gh` the user can still install from the page, and the row stays `?`.
2. Look before asking: `gh pr list --state open --limit 1 --json number,headRefOid`, then `gh api "repos/{owner}/{repo}/commits/<sha>/check-runs?check_name=yolo-merge" --jq '.check_runs[] | [.app.slug, .status, .conclusion, .output.title] | @tsv'`.
3. Slug `yolo-merge-check`: `✓` on. Title "Review unavailable": installed, but the model call failed, so push again or comment `/yolo`. No row or no open pull request: `?` unknown, never "not installed", because a draft or an older pull request has no check.
4. Before install, say once what it sends: the diff, title and description, the repo name, the pull request number, the names of the changed files, and the text of custom rules. For a public repo they go to SubQ, for a private repo to a decision model on OpenRouter. It can write checks and pull request comments, and read code and issues. It reviews up to 30 open pull requests at once, then every push.
5. The user's step: the page `/apps/yolo-merge-check/installations/new`, with GitHub's site address in front. They pick repos and click install; an organization may need an owner to approve. Never click it yourself.
6. After "done", ask them to comment `/yolo` on an open pull request. Repeat step 2 every 30 seconds, four times at most, each call named `Looking for the check · n of 4`. Still no row: report unknown, with `reply "check the GitHub check"`.
## 5. Steps only the user can do
One card at a time, only for a picked extra; the count is that extra's user steps. For a page, the last card line is `open this page and click install:` and the page stands alone. Never show `✓` before your own look succeeds. A failed look after "done": say what you saw and show the same card once more. It fails again: the extra reads `-` off. "Skip" or no: the extra reads `-` off, setup goes on, and no file records it. Do not call a needed step optional, or an extra required.
```
╭─ Your step 1 of 2: sign in to GitHub
│ why              The GitHub check shows its result on pull requests.
│                  Only you can sign in to your account.
│ to undo          gh auth logout
╰─ run this in your own terminal:
```
```
gh auth login
```
```
Say "done" and I look with gh auth status, then find your open pull requests.
Say "skip" and the GitHub check stays off. Everything else still works.
```
## 6. When a check fails
Ask the host for network permission before the first `gh`, `boat` or `git fetch` call.

| Outcome | One action |
|---|---|
| Tool missing | Name it. After a yes, install from the tool's own documented source. Never swap in another build or an older version |
| Signed out | The user signs in from a step card. Then check again |
| Signed in, no access to the repo | Say who can grant it and stop this extra. A second sign-in will not fix it |
| Several accounts or sandbox environments | List them and ask. Never pick by a similar name |
| Network error or timeout | Retry once, then `? <extra>  unknown · network failed twice` with `reply "check my setup"`. Never report "missing" |
| Interrupted | Run the checks again. Finished pieces show as ready |
| Unsupported host or service | Say so, list what is supported, offer to stop |
| Remote shell, CI or container | Start no browser sign-in. Core checks still run. An extra that needs a person reads `!` needs you |
## 7. Status panel
On a surface that redraws, show a live form: the same header, `│ > checking       3 of 7 checks done`, one row per check marked `✓` done, `>` running (`reading .yolo-merge.md`) or `.` waiting, and `╰─ these checks only read`. An append-only chat prints that at most once, and only after 10 seconds. Always print the final form once, in a code block, with no text before it that repeats it.
```
╭─ yolo-merge setup  shop
│ ✓ ready          /yolo-merge:yolo works here now · 7 of 7 checks done
│
│ Checks
│ ✓ git repo       ~/code/shop
│ ✓ base branch    main
│ ✓ /yolo command  loaded, one copy
│ - rules file     off · say "create the rules file"
│ ✓ review skills  /security-review, /code-review
│ ✓ test command   make test · from README.md
│ ✓ screen tests   AI Runner · model sign-in shows at the first case
│
│ Screen tests run on, in this order
│ ? preview        looked up for each pull request
│ ✓ this computer  make dev · port 3000
│ - cloud          off · asks first, costs money
│ - tunnel         off · only when AI Runner cannot run here
│
│ Extras
│ - push check     off
│ - cloud agents   off
│ ? GitHub check   not looked at · needs the network
│ - QE factory     off · runs only when you ask
╰─ next: /yolo-merge:yolo
```
- Change only the values. Each `!` check moves from `Checks` to a section `Needs you  <count>` above it; with none, leave that section out. Example row: `! screen tests   no command found that starts the app`, then `reply with it, such as "make dev"` under it.
- Second line: `✓ ready` with `7 of 7 checks done`, `! ready` with `after 1 step from you` (count the rows), or the block in section 2. Marks: `✓` ready, `!` needs you, `-` off, `?` could not check. 78 characters a line at most; continue a long value on a `│` line under it. `next:` and `do:` name the command this host lists, or "ask: can I yolo merge this". AI Runner not set: add the extra `- AI Runner      off · not public · if you have it, say "add AI Runner"`. Set and failed: `- AI Runner      not running · say "add AI Runner"`. No web pages: leave the target section out.
- Push check is on when `grep -q yolo-push-check .claude/settings.local.json` and `test -f <config>/hooks/yolo-push-check.mjs` pass (`<config>` as in `references/push-check.md`) and `git config --get yolo-merge.pushcheck` is not `off`. An entry with no script: `! push check`, `reply "turn on the push check"`.
- Cloud agents: one row per folder that `git ls-files '*skills/yolo-merge/SKILL.md'` finds, such as `? cloud agents   .claude · added, not proved`, never on until you saw a cloud panel. If `git diff --no-index <folder> <this skill's folder>` prints anything, add `differs from the installed skill`.
## 8. After setup
If only setup was asked for, stop at the panel: no run, and no file without a yes. If setup interrupted a task, go back to it without being asked. After an extra is done, print three lines: the header, its row (such as `✓ push check     on · a sample push was held`) and `╰─ next: /yolo-merge:yolo`. "Check my setup" runs the same pass and skips the extras question. After network permission it may also run `node <skill folder>/scripts/find-preview.mjs <repo>`. That changes the `preview` row only: `state` `proved` reads `? found for <commit>, not opened yet`, `confirm` reads `? found for <commit>, not proved`, `pending` reads `? still building`, `unknown` reads `? could not look · <why>`, and `none` reads `- <why>`. Never write `no open pull request` for `unknown`.
## 9. Turn off or remove
Push check first (`references/push-check.md`). Delete `.yolo-merge.md` and `.yolo-merge/` only after the user confirms, because the team may share them. GitHub check: the user removes it in GitHub's settings, under installed apps. Cloud copy: remove its folder in a commit the user approves. Plugin: `claude plugin uninstall yolo-merge@decision-model-leaderboard`. AI Runner settings, one command each: `git config --global --unset yolo-merge.runner`, `git config --global --unset yolo-merge.factory`, `git config --global --unset yolo-merge.runner-model`, `git config --global --unset yolo-merge.runner-values`.
**Never:** read or print a credential file (`test -f` only); ask for a password, key or token in chat; write during a check; install without a yes; start a check, a factory run or a paid sandbox from setup; start an app, a tunnel or a case from setup; edit product code or settings to make a check pass; narrate which file you are reading.
