# yolo-merge (v0.8.0)

YOLO or no YOLO? Run /yolo on a branch. Claude reads the diff and answers a fixed set of reviewer questions with probabilities. It prints one panel with the verdict, risk by area, likely bug types pinned to file and line, and the skill to run on each hotspot. Then it reads those lines first.

## What it checks

- Verdict: YOLO, merge it; YOLO after a skim; NO YOLO, read it line by line; or NO YOLO, do not merge.
- Risk by area: auth, payments, data and migrations, API contract, concurrency, infra and CI, dependencies, UI.
- Hotspots: missing authz, injection, race, null handling, off by one, breaking API, unsafe migration, swallowed error, performance, secret leak. Each has a file and line range and the review skill to run.
- Tests needed.
- Proof level: each hotspot says whether the agent read the lines, ran something, or predicted it from the diff. A NO YOLO panel lists the steps to reach YOLO.
- QE route: sorts the change into frontend only, backend only or full flow, and loads that playbook. Frontend: every UI state with worst-case mock data, layout shift on a slow connection, a UI critique. Backend: every caller, a contract diff, old clients and data, deploy order. Full flow: the seam between front and back end first, then both.
- QE pass: maps each change to the behaviors it can alter, then picks scenarios by verdict and bug type (wrong role, hostile input, concurrent calls, shared state, boundaries, old request shapes, migration up and down). Code scenarios run with the repo's own tests; screen scenarios run through AI Runner (a command that takes a plain-language case and drives a browser) or its own browser, on a preview, this computer or a cloud sandbox, or through the QE factory. Every pass and every bug needs a machine check and saved evidence, and each bug comes with a card: severity, steps, expected, actual, snapshot and evidence.

## Example

```
╭─ yolo-merge  feat/session-ttl vs main
│ Sessions renew without a role check, and users gets a new column
│
│ ✗ NO YOLO · read it line by line  71%
│
│ Risk by area
│ auth/permissions  ██████████████░░  0.88  src/auth/session.ts
│ data/migrations   █████████░░░░░░░  0.54  db/migrate/0042_users.sql
│
│ Hotspots
│ missing authz check  0.81  src/auth/session.ts:118-140  → /security-review
│   read: line 124 renews the token before any role check
│ unsafe migration     0.57  db/migrate/0042_users.sql:3-9  → /code-review
│   predicted: adds a required column, table size not known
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

The skill also tells Claude to run the check on its own before a push or a pull request, and before it says a change is done. That check stays local.

## Turn off and remove

- Push check: `git config yolo-merge.pushcheck off` turns it off in one repo; add `--global` for every repo. To remove it, tell Claude "remove the push check", or delete its entry in .claude/settings.local.json and the copied script, then run `git config --unset yolo-merge.pushcheck`. Removing the plugin does not remove these.
- Rules and saved runs: delete .yolo-merge.md and .yolo-merge/. Your team may share the rules file.
- GitHub check: remove it in GitHub's settings, under installed apps.
- Cloud copy: delete the committed skill folder.
- AI Runner settings, one command each: `git config --global --unset yolo-merge.runner`, `git config --global --unset yolo-merge.factory`, `git config --global --unset yolo-merge.runner-model` and `git config --global --unset yolo-merge.runner-values`.
- Plugin: `claude plugin uninstall yolo-merge@decision-model-leaderboard`. A copy from the plugin directory: remove it on the /plugin screen.

## Results

The same reviewer questions, answered by a decision model on 200 merged public pull requests from 17 open-source repositories (100 later reverted, 100 clean), flagged NO YOLO on 59% of the reverted ones and 34% of the clean ones, and gave YOLO to 1% of the reverted ones. These numbers come from a decision model, so they do not measure the agent in your session. The plugin homepage has the method, the data and an animated demo.

## Data

The plugin runs in your Claude Code session on your local git checkout. It installs nothing by itself. The panel and the code cases send nothing beyond what Claude Code already sends to its own model.

Screen cases are different once you add AI Runner. You allow it one time, when you add it. It then sends page text and pictures to its model, which can differ from the model in your session. It runs on a preview or on this computer. A cloud run also sends the source at one commit to a boat sandbox. A tunnel keeps your source here, and sends page text and pictures to the model and the AI Runner program to boat. A cloud run, a tunnel and any fork ask first. Without AI Runner, your agent's own browser drives the screen cases.

The push check is a small local hook, added only when you ask for it. The GitHub check and the QE factory are separate, and you turn each one on yourself. The GitHub check sends a model provider the pull request's diff, title and description, the repo name, the pull request number, the names of the changed files, and the text of custom rules. The QE factory lives in the repository, outside the plugin. It builds the product in a cloud sandbox, so it sends code and screenshots out and writes a check run.

License: MIT.
