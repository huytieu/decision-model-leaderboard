# NandhaKishorM/laya

Laya · Open decision models · 36,281 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Convai Innovations' open multilingual decision models.

From the catalog entry in `data/entries.json`.

## Use case

A support workflow sends a customer message to Laya. It chooses the department that should handle it and returns probabilities, a prediction set and an abstain signal.

Decision shape: choice.

Source: https://github.com/NandhaKishorM/laya/blob/main/README.md

## Screenshots

![NandhaKishorM/laya GitHub card](https://opengraph.githubassets.com/1/NandhaKishorM/laya)

Source: https://github.com/NandhaKishorM/laya

## Quickstart

From the README section "Quickstart":

```python
import laya

agent = laya.Agent(vegaml=True)   # the new engine with a 0.8B reader

# Switching the model underneath is one string. Every option keeps the same engine, questions and fields:
#   laya.Agent(vegaml="4b")                                # the Qwen3.5-4B reader from the same Hub repo
#   laya.Agent(vegaml="gemma-1b")                          # the gemma-3-1b-it reader, same repo
#   laya.Agent(vegaml="nandakishorm/vega-U")               # any Hub repo id holding a vega-U checkpoint
#   laya.Agent(vegaml="./my-reader/")                      # a local dir from VegaAgent.attach(...), your own LLM ported in
#   laya.Agent(vegaml=True, backbone="Qwen/Qwen3.5-0.8B")  # name the reader weights explicitly, e.g. a mirror
# Without vegaml=, one of laya's own encoders loads instead; laya.Agent() is the English one:
#   laya.Agent("convaiinnovations/laya")                   # English, 39.5 ms on a T4
```

Source: https://github.com/NandhaKishorM/laya/blob/main/README.md

## For coding agents

Loads the Laya agent and asks which department should handle a billing complaint.

```python
agent = laya.Agent(vegaml=True)
out = agent.predict("We were billed twice for March. Refund it today or we cancel.",
                    {"department": {"type": "choice", "instructions": "Which department should handle this?",
                                    "criteria": {"billing": "invoices, refunds", "technical": "bugs, outages"}}})
out["answers"]["department"]["choice"]     # 'billing', with probabilities, a prediction set and abstain
```

Source: https://github.com/NandhaKishorM/laya/blob/main/README.md

## Links

- Repository: https://github.com/NandhaKishorM/laya
- Catalog entry: https://github.com/NandhaKishorM/laya
- Homepage: https://huggingface.co/convaiinnovations/laya
- Fetched: 2026-12-10

[Back to the showcase](README.md)
