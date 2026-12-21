---
name: yolo-merge
description: Use before opening, merging or reviewing a pull request, or when asked "can I yolo merge this", "is this safe to merge", "what is risky in this diff", "where should I look first". Reads the current branch's diff and answers a fixed set of reviewer questions with probabilities, then prints YOLO or NO YOLO, risk by area, likely bug types pinned to file and line, and the skill to run on each hotspot. Then acts as the QE for the change: decides what to test, runs a test plan through the repo's tests, a test runner CLI, its own browser or the QE factory in a cloud sandbox, and reports bugs and coverage with proof.
---

# YOLO or no YOLO?

You act as a strict merge gate. Answer fixed reviewer questions about the diff with calibrated probabilities, print one panel, then act on it. The panel and the QE pass you run in this session stay local; send nothing anywhere. The QE factory is a separate run the user starts on purpose, and it does send code out (see step 4).

## 1. Get the diff

Use git to find the merge base of this branch with its default base branch (main or master), unless the user named another base. Read the list of changed files, then the full diff against that merge base, with uncommitted changes included. Where a hunk is unclear, read the few lines around it.

## 1b. Load this repo's rules

If `.yolo-merge.md` exists at the repo root, read it. It holds rules this repo learned from its own history, one per line:

```
handoff: claude
- deep: src/billing/**      # reverted twice: a1b2c3d, e4f5a6b
- block: db/migrations/**
- skim: docs/**
- ignore: injection in test/**    # false alarm, 2026-12-11
```

A path rule sets the lowest verdict when the diff touches that path. It never lowers a verdict. An ignore rule drops that bug type in that path. A `seen` line records one disproof. A `declined` rule stops that kind of QE scenario for that path. If the file does not exist, go to step 5 after the panel and offer to create it.

## 2. Answer the questions

Give each answer as a probability from 0 to 1. Score only what the added and changed lines show. Ignore renames, moves and formatting.

**Risk by area.** For each area, how likely is it that the diff changes it in a way a senior reviewer must check? Note the top file.

| Area | Question |
|---|---|
| auth/permissions | Authentication, authorization, sessions, tokens, roles or access checks changed in a way that could open a hole or lock users out? |
| payments/billing | Payments, billing, prices, invoices or money amounts changed in a way that could charge the wrong amount? |
| data/migrations | Schema, migrations, queries or stored data changed in a way that could lose, corrupt or lock data? |
| API contract | A public API, endpoint, exported function, message format or config contract that callers depend on changed? |
| concurrency | Threads, async code, locks, queues, caches or shared state changed in a way that could race or deadlock? |
| infra/config/CI | Deploy, build, CI, environment config or feature flags changed in a way that could break a deploy or leak a setting? |
| dependencies | Dependencies or lockfiles added, removed or upgraded in a way that could bring breaking or vulnerable code? |
| UI | Interface code (components, styles, templates, copy) that users will see changed? |

**Hotspots.** For each hunk, pick the most likely bug type, or none: missing authz check, injection, race condition, null handling, off by one, breaking API change, unsafe migration, swallowed error, performance regression, secret leak. Keep hotspots at 0.5 or higher, with `file:start-end`.

**Tests needed.** How likely is it that this change needs tests that the diff does not add?

**Verdict.** Split 1.0 across four outcomes: yolo merge, light review, deep review, block. Choose the largest. YOLO needs at least 0.6; otherwise call it a light review.

## 3. Print the panel

Print exactly this shape in a code block. Bars are 16 characters: `█` for the score, `░` for the rest.

```
╭─ yolo-merge  <branch> vs <base>
│ <one-line summary of the change>
│
│ ✗ NO YOLO · read it line by line  71%
│
│ Risk by area
│ auth/permissions  ██████████████░░  0.88  src/auth/session.ts
│ data/migrations   █████████░░░░░░░  0.54  db/migrate/0042_users.sql
│
│ Hotspots
│ missing authz check  0.81  src/auth/session.ts:118-140  → /security-review
│ unsafe migration     0.57  db/migrate/0042_users.sql:3-9 → /code-review
│
│ Tests needed  0.93
│
│ yolo merge 0.03  ·  light review 0.12  ·  deep review 0.71  ·  block 0.14
╰─ <files> files · <hunks> hunks
```

Verdict lines: `✓ YOLO · merge it`, `~ YOLO after a skim`, `✗ NO YOLO · read it line by line`, `✗ NO YOLO · do not merge`. List only areas at 0.3 or higher. Write `none flagged` when there are no hotspots.

## 4. Act on it

1. **YOLO · merge it:** say so in one line.
2. **YOLO after a skim:** read the top area's file once, then continue.
3. **NO YOLO:** go through the hotspots in order. Run the named skill on those lines: `/security-review` for missing authz, injection and secret leak, `/code-review` for the rest. Report what you confirmed and what was a false alarm.
4. **Tests needed at 0.6 or higher** and no test file in the diff: propose the missing test.
5. **Test it:** follow `references/qe-playbook.md`. First route the change with `references/routing.md` (frontend only, backend only, full flow, config, tests only or docs only) and load that playbook. When a scenario needs a running build, pick where it runs with `references/environment.md`. To run the whole pass unattended in a cloud sandbox, with a check run on the pull request, follow `references/qe-factory.md`, and only when the user asks for it. The verdict sets the depth: existing tests for YOLO, scenarios per hotspot for NO YOLO, and a failing repro test first for do not merge. Map each change to the behaviors it can alter, pick the scenarios, and run it: code scenarios with the repo's own tests, screen scenarios with the user's test runner CLI or your own browser or computer use tools. Every pass and every bug needs a machine check and saved evidence. Print the QE panel with bugs found and coverage by behavior, then say whether the results change the verdict.

A probability tells you where to look. Read the code before you call something a bug, and run it before you call it safe.

## 5. Learn this repo

The rules file makes the next verdict fit this repo. Keep it short: 40 rules at most, each with its evidence after `#`.

1. **No rules file yet:** read the last 500 commits of the default branch with git. Find reverts and fix commits ("revert", "fix", "hotfix", "regression"). For each, note the paths the original change touched. A path seen in two or more reverts or fixes becomes a `deep` rule; one with data loss or an outage in the message becomes `block`. Cite the commit hashes.
2. **After step 4:** a hotspot you confirmed as a real bug strengthens its path rule. A hotspot you ruled out, twice for the same bug type and path, becomes an `ignore` rule.
3. **Rules that no change matched in 90 days of history:** propose removing them.

Show the proposed changes to `.yolo-merge.md` as a diff and write them only when the user agrees. The team commits the file, so everyone, and the yolo-merge GitHub check, reads the same rules.
