# The result file

One file per run, for a bot, a pipeline or another agent that started the run: `.yolo-merge/runs/<short commit>/result.json`. The QE panel and this file come from the same facts. When a number differs, fix the one that does not match the evidence.

Write it before you print the last message, so that nothing comes after the panel. Then check it and fix each problem it lists:
```
node <skill folder>/scripts/result.mjs <run folder>
```

```json
{
  "schema": 1,
  "state": "done",
  "reason": null,
  "repo": "acme/shop",
  "pull_request": 214,
  "base": "9f8e7d6",
  "commit": "a1b2c3d",
  "verdict": "deep_review",
  "requirements": [
    { "id": "R1", "quote": "Viewers cannot invite people.", "source": "PROJ-12", "date": "2026-12-18", "outcome": "not_met", "cases": ["S3"] }
  ],
  "cases": [
    { "id": "S3", "behavior": "a viewer cannot invite a member", "outcome": "bug", "bug": "B1", "engine": "AI Runner", "target": "preview", "mocked": [], "evidence": ["evidence/runner/S3/step-2.png"] },
    { "id": "S4", "behavior": "an owner can revoke an invite", "outcome": "could_not_check", "reason": "sign-in failed for TEST_OWNER" }
  ],
  "bugs": [
    { "id": "B1", "severity": "high", "title": "A viewer can invite a member", "workflow": "Team admin: invite a colleague", "steps": ["Sign in as a viewer and open the team page", "Invite qe-1@example.test as Editor"], "expected": "A message says viewers cannot invite", "actual": "The person is in the member list as an Editor", "code": "src/team/invite.ts:40-52", "evidence": ["evidence/runner/S3/step-2.png"] }
  ],
  "not_asked_for": ["src/team/format.ts:3-9"],
  "graded_by": "a fresh agent, same model as the author",
  "seconds": 372,
  "model_usd": 0.41
}
```

- `verdict`: `yolo_merge`, `light_review`, `deep_review` or `block` (a path rule said do not merge). It is the verdict after the tests.
- Case `outcome`: `passed`, `bug`, `not_settled`, `could_not_check`, `not_tested` or `skipped`. The last four need a `reason`.
- Cases of one behavior carry the same `behavior` text. A behavior is proved when every case on it passed on real parts.
- Requirement `outcome`: `met`, `not_met`, `not_tested` or `no_change_found`. `met` needs every case it names to pass.
- Evidence paths start at the run folder and stay inside it.
- A value that no tool reported is `null`. Never estimate a cost.
- `state` is `blocked` when the run could not start or finish, with one `reason`. Keep the cases that did finish.
- No secret, token or password goes in this file. A quote from a private source stays out when readers of the file cannot open that source. Write the source and a short summary of yours in `quote`.

## A run with nobody to answer
A bot or a scheduled job has no one to ask. Take the default of each question, and list the open ones under `not_tested` cases with the reason `needs a yes`. Never start paid or outward work that needs a yes. End with the file above, then print its path as the last line.
