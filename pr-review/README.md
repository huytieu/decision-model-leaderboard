# decision.land PR review

A GitHub App that posts a check run, `yolo-merge`, on every pull request within seconds. A decision model reads the diff and picks from typed options. It writes no text; every word in the check is a template.

## Install

Install the app on a repo or an org. One click. On install it reviews every open PR in the added repos at once.

## What the check shows

- YOLO or NO YOLO: merge it, merge after a skim, read it line by line, do not merge, with the probability of each.
- Risk by area, only for areas the PR touches, with the top file.
- Likely bug types with file and line range (p at or above 0.3).
- Whether tests are needed.
- An agent handoff: one line per hotspot with a skill, a JSON block, and a prompt to paste into any coding agent.
- Annotations on the hotspot lines.

## Rule packs

Engineering principles become yes/no questions that a decision model answers for each hunk. A broken rule shows as `breaks <rule>: <file>:<line>` with its pack. A `high` rule at 0.8 or more pushes the verdict to NO YOLO.

- Packs in `pr-review/rules/`: `twelve-factor`, `lean-code`, `lean-architecture`.
- Off by default. Turn them on in `.decision-land.yaml` (or `.decision-land.json`) at the repo root, or with `--packs twelve-factor,lean-code`:

```yaml
packs: [twelve-factor, lean-code]
ignore: [vendor/, "**/*.generated.ts"]
rules:
  - id: no-moment
    title: moment.js import
    question: Does this hunk import moment or moment-timezone?
    severity: low
```

- Cost cap: top 20 hunks, rules filtered by `applies_to`, 100 questions per request (SubQ Snap, Gemini Decision and Jev all answered 200 in one request) (`PR_REVIEW_RULE_BATCH`), requests run in parallel. A violation needs p of 0.6 (`PR_REVIEW_RULE_MIN_P`).
- Rules marked `"status": "experimental"` are labelled so and never change the verdict. Measured recall and false alarms: `bench/rules-seeded/`.

## Privacy

- Public repo: the diff goes to SubQ Snap.
- Private repo: the diff goes to an OpenRouter decision model (Gemini Decision by default, `PR_REVIEW_PRIVATE_MODEL=jev` for Jev). The SubQ key never carries private code.
- The diff is sent per request and not stored.

## Run it

```
node pr-review/cli.js owner/repo#123      # dry run on a public PR, needs gh and SUBQ_API_KEY
node pr-review/server.js                  # webhook server
```

Env: `APP_ID`, `PRIVATE_KEY` (PEM), `WEBHOOK_SECRET`, `SUBQ_API_KEY`, `OPENROUTER_API_KEY`, `PORT`. Register with `app.yml`. Build the image from the repo root: `docker build -f pr-review/Dockerfile .`
