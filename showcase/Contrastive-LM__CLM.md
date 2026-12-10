# Contrastive-LM/CLM

CLM · Open decision models · 3,261 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> An 8B System One model that answers the same `Choice` and `Noul` questions behind a TypeSafe-compatible API, matching Jev across computer-use, gaming and tool-calling.

From the catalog entry in `data/entries.json`.

## Use case

A support agent sends a customer message to CLM-8B. It returns urgency, the right team and a frustration score as typed answers.

Decision shape: choice, yes/no, score.

Source: https://github.com/Contrastive-LM/CLM/blob/main/README.md

## Screenshots

![Contrastive-LM/CLM GitHub card](https://opengraph.githubassets.com/1/Contrastive-LM/CLM)

Source: https://github.com/Contrastive-LM/CLM

## Quickstart

From the README section "Installation":

```bash
pip install contrastive-lm
pip install -e .
```

Source: https://github.com/Contrastive-LM/CLM/blob/main/README.md

## For coding agents

Sends a state and three typed questions to the CLM API through the Python client.

```python
from clm import CLMClient, Choice, Noul, Score

client = CLMClient()                          # CLM_BASE_URL (default http://127.0.0.1:8700), CLM_API_KEY
r = client.system_one(
    state="Customer: my invoice was charged twice and nobody answers the phone!",
    questions={
        "urgency": Noul(instructions="Is this urgent?"),
        "department": Choice(instructions="Which team should handle this?",
                             criteria={"billing": "Charges, invoices, refunds",
                                       "technical": "Bugs and outages"}),
        "frustration": Score(instructions="How frustrated is the customer?",
                             criteria=["Calm", "Frustrated", "Very angry"]),
    },
)
print(r.answers["urgency"].noul)                # 0.41022     probability the statement is true
```

Source: https://github.com/Contrastive-LM/CLM/blob/main/README.md

## Links

- Repository: https://github.com/Contrastive-LM/CLM
- Catalog entry: https://github.com/Contrastive-LM/CLM
- Fetched: 2026-12-10

[Back to the showcase](README.md)
