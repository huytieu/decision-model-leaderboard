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
