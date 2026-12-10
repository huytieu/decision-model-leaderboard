# jaredpalmer/kev

Kev · Open decision models · 10,646 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Apache-2.0 decision models for Choice, Score, and Noul in one forward pass.

From the catalog entry in `data/entries.json`.

## Use case

A support team sends a ticket to a local Kev server. It picks the handling team, flags urgent human attention and rates customer frustration in one request.

Decision shape: choice, yes/no, score.

Source: https://github.com/jaredpalmer/kev/blob/main/README.md

## Screenshots

![Accuracy by source for Kev and Jev](https://raw.githubusercontent.com/jaredpalmer/kev/main/docs/kev-family.png)

![Kev playground](https://raw.githubusercontent.com/jaredpalmer/kev/main/docs/playground.png)

Source: https://github.com/jaredpalmer/kev/blob/main/README.md

## Quickstart

From the README section "Run It Locally":

```bash
git clone https://github.com/jaredpalmer/kev.git && cd kev
uv sync --extra serve
uv run --extra serve python -m kev.serve --run jaredpalmer/kev-4b --port 8009
```

Source: https://github.com/jaredpalmer/kev/blob/main/README.md

## For coding agents

Posts a state and three typed questions to the local /v1/systemone endpoint.

```bash
curl -s localhost:8009/v1/systemone -H 'content-type: application/json' -d '{
  "state": "Shoes arrived two weeks late and in the wrong size. Also I see two charges on my card.",
  "model": "kev-latest",
  "questions": {
    "department":  {"type": "choice", "instructions": "Which team should handle this?",
                    "criteria": {"returns": "Exchanges, refunds, wrong or damaged items",
                                 "shipping": "Delivery status, delays, lost packages",
                                 "billing": "Charges, invoices, payment problems"}},
    "escalate":    {"type": "noul",  "instructions": "Does this need urgent human attention?"},
    "frustration": {"type": "score", "instructions": "How frustrated is the customer?",
                    "criteria": ["Calm", "Frustrated", "Very angry"]}
  }}'
```

Source: https://github.com/jaredpalmer/kev/blob/main/README.md

## Links

- Repository: https://github.com/jaredpalmer/kev
- Catalog entry: https://github.com/jaredpalmer/kev
- Fetched: 2026-12-10

[Back to the showcase](README.md)
