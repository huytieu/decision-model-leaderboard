# Contributing

The fastest way to add an entry is the [Add an entry](https://github.com/huytieu/decision-model-leaderboard/issues/new?template=add-entry.yml) issue form. A decision model triages the issue, two decision models check the area, and a person merges the change. To report a dead link, an archived repo or a wrong number, use [Report a stale entry](https://github.com/huytieu/decision-model-leaderboard/issues/new?template=report-stale.yml).

## What belongs here

- Decision models: hosted APIs and open weights that take a state plus typed questions and return calibrated probabilities with no text.
- Runtimes, SDKs, agent tools, apps, benchmarks, papers and discussions built on or about those models.
- Public projects only. A link must open without a login.

Generic chatbots, prompt collections and projects that only mention a decision model in passing stay out.

## Entry template

Pull requests edit `data/entries.json`. Add one object per entry:

```json
{
 "name": "jev-router",
 "org": "owner",
 "kind": "library",
 "category": "router",
 "area": "Classification & routing",
 "what": "A Python router that asks Jev which model should handle each request.",
 "license": "MIT",
 "pricing": "free",
 "best_for": "model routing",
 "use_cases": ["model routing"],
 "url": "https://github.com/owner/jev-router",
 "verify": "Listed",
 "added": "2026-12-10"
}
```

- `area` is one of the 21 areas in the [README table](README.md#browse-by-area). The full list is in `scripts/catalog_areas.py`.
- `what` is one plain sentence with a verb. No marketing words and no em dashes. Put "Authors report" before any number the authors measured themselves.
- `verify` starts as `Listed`. The weekly link check sets `Checked` when the link resolves and its source matches the entry, and `Falsified` when the link is dead. `Verified` and `Weakened` are for entries a person checked against the source.
- Leave out `stars`, `pushed_at`, `link_status` and `checked`. `python3 scripts/quality.py links` fills them.

## Before you open the pull request

```bash
python3 -m json.tool data/entries.json > /dev/null
python3 scripts/quality.py dedupe
python3 scripts/areas.py
```

`areas.py` rewrites `areas/*.md` and the README tables. Do not edit those by hand.
