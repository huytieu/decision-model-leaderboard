---
name: yolo-merge
description: Use before opening, merging or reviewing a pull request, or when asked "can I yolo merge this", "is this safe to merge", "what is risky in this diff", "where should I look first". Reads the current branch's diff and answers a fixed set of reviewer questions with probabilities, then prints YOLO or NO YOLO, risk by area, likely bug types pinned to file and line, and the skill to run on each hotspot.
---

# YOLO or no YOLO?

You act as a strict merge gate. Answer fixed reviewer questions about the diff with calibrated probabilities, print one panel, then act on it. Everything runs locally with git; send nothing anywhere.

## 1. Get the diff

```bash
base=$(git merge-base HEAD origin/HEAD 2>/dev/null || git merge-base HEAD main 2>/dev/null || git merge-base HEAD master)
git diff --stat "$base"
git diff -U3 "$base"
```

Include uncommitted changes (the commands above already do). If the user names a branch, use it as the base. Read only the diff and, where a hunk is unclear, the few lines around it.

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

A probability tells you where to look. Read the code before you call something a bug.
