# yolo-merge (v0.7.1)

YOLO or no YOLO? Run /yolo on a branch. Claude reads the diff and answers a fixed set of reviewer questions with probabilities. It prints one panel with the verdict, risk by area, likely bug types pinned to file and line, and the skill to run on each hotspot. Then it reads those lines first.

## What it checks

- Verdict: YOLO, merge it; YOLO after a skim; NO YOLO, read it line by line; or NO YOLO, do not merge.
- Risk by area: auth, payments, data and migrations, API contract, concurrency, infra and CI, dependencies, UI.
- Hotspots: missing authz, injection, race, null handling, off by one, breaking API, unsafe migration, swallowed error, performance, secret leak. Each has a file and line range and the review skill to run.
- Tests needed.
- QE route: sorts the change into frontend only, backend only or full flow, and loads that playbook. Frontend: every UI state with worst-case mock data, layout shift on a slow connection, a UI critique. Backend: every caller, a contract diff, old clients and data, deploy order. Full flow: the seam between front and back end first, then both.
- QE pass: maps each change to the behaviors it can alter, then picks scenarios by verdict and bug type (wrong role, hostile input, concurrent calls, shared state, boundaries, old request shapes, migration up and down). Code scenarios run with the repo's own tests; screen scenarios run through your test runner CLI, the agent's own browser and computer use, or the QE factory. Every pass and every bug needs a machine check and saved evidence, and each bug comes with a card: steps, expected, actual, snapshot and evidence.

## Example

```
╭─ yolo-merge  feature/admin-routes vs main
│ Adds two admin routes
│
│ ✗ NO YOLO · do not merge  62%
│
│ Risk by area
│ auth/permissions  ████████████████  1.00  demo/admin.js
│ data/migrations   ███████████████░  0.97  demo/admin.js
│
│ Hotspots
│ injection            0.90  demo/admin.js:5-8    → /security-review
│ missing authz check  0.85  demo/admin.js:10-13  → /security-review
│
│ Tests needed  0.80
╰─ 1 file · 2 hunks
```

## Results

The same reviewer questions, answered by a decision model on 200 merged public pull requests from 17 open-source repositories (100 later reverted, 100 clean), flagged NO YOLO on 59% of the reverted ones and 34% of the clean ones, and gave YOLO to 1% of the reverted ones. The plugin homepage has the method, the data and an animated demo.

## Data

The plugin itself runs in your Claude Code session on your local git checkout. It sends nothing to any other service and installs nothing. The QE factory is separate: it lives in the repository, not in the plugin, and you start it yourself. It builds the product in a cloud sandbox, so it sends code and screenshots out and writes a check run. The plugin only describes it.

License: MIT.
