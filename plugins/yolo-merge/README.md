# yolo-merge (v0.8.1)

YOLO or no YOLO? Run /yolo on a branch. A fresh reviewer, which did not write the change, looks for the bugs that it introduces. Claude opens each line that the reviewer cites, drops what the code disproves, and prints one panel with the verdict, risk by area, and the bugs with file and line.

## What it checks

- Verdict: YOLO, merge it; YOLO after a skim; NO YOLO, read it line by line; or NO YOLO, do not merge.
- Risk by area: auth, payments, data and migrations, API contract, concurrency, infra and CI, dependencies, UI.
- Hotspots: each bug or open question, with its file and line range, and a review skill for a closer look.
- Kind of change, who must look at it, asked-for behavior that is missing, and whether tests and CI ran.
- Tests needed.
- Proof level: each hotspot says whether a run showed it, the lines show it, or it is a question that the repo cannot answer. A NO YOLO panel lists the steps to reach YOLO.
- QE route, when you ask for tests: sorts the change into frontend only, backend only or full flow, and loads that playbook. Frontend: every UI state with worst-case mock data, layout shift on a slow connection, a UI critique. Backend: every caller, a contract diff, old clients and data, deploy order. Full flow: the seam between front and back end first, then both.
- QE pass: maps each change to the behaviors it can alter, then picks scenarios by verdict and bug type (wrong role, hostile input, concurrent calls, shared state, boundaries, old request shapes, migration up and down). Code scenarios run with the repo's own tests; screen scenarios run through AI Runner (a command that takes a plain-language case and drives a browser) or its own browser, on a preview, this computer or a cloud sandbox, or through the QE factory. Every pass and every bug needs a machine check and saved evidence, and each bug comes with a card: severity, steps, expected, actual, snapshot and evidence.

## Example

```
╭─ yolo-merge  feat/session-ttl vs main
│ Sessions renew without a role check, and users gets a new column
│
│ ✗ NO YOLO · read it line by line  71%
│ kind     backend, sign-in and a migration · must look: @acme/auth
│ tests    41 ran, all passed · CI not looked up
│ ! missing  "sign out everywhere" is asked for and not in the diff
│
│ Risk by area
│ auth/permissions  ██████████████░░  0.88  src/auth/session.ts
│ data/migrations   █████████░░░░░░░  0.54  db/migrate/0042_users.sql
│
│ Hotspots
│ missing authz check  0.95  src/auth/session.ts:118-140  → /security-review
│   ran: a viewer whose role was removed keeps access after a renewal
│ unsafe migration     0.57  db/migrate/0042_users.sql:3-9  → /code-review
│   unknown: does users hold rows in production? If so, the deploy fails
│ ! also  src/auth/cookie.ts:31  a renewed cookie loses its SameSite flag
│
│ Tests needed  0.93
│
│ To reach YOLO
│ 1 settle  missing authz check  src/auth/session.ts:118-140
│ 2 settle  unsafe migration  db/migrate/0042_users.sql:3-9
│ 3 add     a test: an expired session is refused
│
│ yolo merge 0.03  ·  light review 0.12  ·  deep review 0.71  ·  block 0.14
╰─ 14 files · 37 hunks · checked by a fresh agent
```

## Setup

None is needed: /yolo works on any git branch. Right after an install in an open session, type /reload-plugins first. To see what works here and what needs you, say "set up yolo-merge" or run /yolo setup. Its core checks only read and use no network. Extras stay off until you pick one: a push check, a GitHub check, the QE factory and cloud coding agents. AI Runner is optional too. It is not public and not in this plugin. If you have it, say "add AI Runner".

The skill also tells Claude to run the check on its own before it says a change is done, once per diff. That check stays local.

## Time and cost

On real pull requests one check took 2 to 4 minutes and cost about 1.30 US dollars at API prices, with the bug finder on Opus. Tests start only when you ask for them, and they add time and model use.

## Known limits

- The check is strict. In our tests it stopped 3 of 12 clean changes for small points.
- It finds about as many bugs as asking Claude Opus directly, or slightly fewer. What it adds is the verdict, the setup, the tests and the proof.
- These results come from pull requests in two repos. Your repo can give other results.

## Turn off and remove

- Push check: `git config yolo-merge.pushcheck off` turns it off in one repo; add `--global` for every repo. To remove it, tell Claude "remove the push check", or delete its entry in .claude/settings.local.json and the copied script, then run `git config --unset yolo-merge.pushcheck`. Removing the plugin does not remove these.
- Rules and saved runs: delete .yolo-merge.md and .yolo-merge/. Your team may share the rules file.
- GitHub check: remove it in GitHub's settings, under installed apps.
- Cloud copy: delete the committed skill folder.
- AI Runner settings, one command each: `git config --global --unset yolo-merge.runner`, `git config --global --unset yolo-merge.factory`, `git config --global --unset yolo-merge.runner-model` and `git config --global --unset yolo-merge.runner-values`.
- Plugin: `claude plugin uninstall yolo-merge@decision-model-leaderboard`. A copy from the plugin directory: remove it on the /plugin screen.

## Results of the command-line version

The separate command-line version works another way. There a fixed set of reviewer questions, answered by a decision model on 200 merged public pull requests from 17 open-source repositories (100 later reverted, 100 clean), flagged NO YOLO on 59% of the reverted ones and 34% of the clean ones, and gave YOLO to 1% of the reverted ones. These numbers come from a decision model, so they do not measure this plugin. The plugin homepage has the method, the data and an animated demo.

## Data

The plugin runs in your Claude Code session on your local git checkout. The reviewer runs on Opus, whatever model your session uses. The plugin installs nothing by itself. The panel and the code cases send nothing beyond what Claude Code already sends to its own model.

Screen cases are different once you add AI Runner. You allow it one time, when you add it. It then sends page text and pictures to its model, which can differ from the model in your session. It runs on a preview or on this computer. A cloud run also sends the source at one commit to a boat sandbox. A tunnel keeps your source here, and sends page text and pictures to the model and the AI Runner program to boat. A cloud run, a tunnel and any fork ask first. Without AI Runner, your agent's own browser drives the screen cases.

The push check is a small local hook, added only when you ask for it. The GitHub check and the QE factory are separate, and you turn each one on yourself. The GitHub check sends a model provider the pull request's diff, title and description, the repo name, the pull request number, the names of the changed files, and the text of custom rules. The QE factory lives in the repository, outside the plugin. It builds the product in a cloud sandbox, so it sends code and screenshots out and writes a check run.

License: MIT.
