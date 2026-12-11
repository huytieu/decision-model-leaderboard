# yolo-merge (v0.2.1)

YOLO or no YOLO? Run `/yolo` on a branch. Claude reads the diff with git and answers a fixed set of reviewer questions with probabilities. It prints one panel: the verdict, risk by area, likely bug types pinned to file and line, and the skill to run on each hotspot. Then it reads those lines first.

![yolo-merge panel](https://raw.githubusercontent.com/huytieu/decision-model-leaderboard/main/assets/yolo-demo.gif)

## What it checks

- **Verdict:** YOLO · merge it, YOLO after a skim, NO YOLO · read it line by line, or NO YOLO · do not merge.
- **Risk by area:** auth, payments, data and migrations, API contract, concurrency, infra and CI, dependencies, UI.
- **Hotspots:** missing authz, injection, race, null handling, off by one, breaking API, unsafe migration, swallowed error, performance, secret leak, each with `file:lines` and `/security-review` or `/code-review`.
- **Tests needed.**

## Results

![Replay results on 200 merged public PRs](https://raw.githubusercontent.com/huytieu/decision-model-leaderboard/main/assets/yolo-results.gif)

The same questions, answered by a decision model on 200 merged public PRs from 17 open-source repos (100 later reverted, 100 clean): NO YOLO on 59% of reverted PRs and 34% of clean ones; YOLO on 1% of reverted ones. The demo above is grafana/grafana#134997, merged and then reverted in #135224. Method and data: https://decision.land/pr/ .

## Data

Everything runs in your Claude Code session with `git diff`. The plugin sends nothing to any other service and installs nothing.

Source: https://github.com/huytieu/decision-model-leaderboard . Privacy: https://decision.land/privacy/ . License: MIT.
