# nokia-applied-research/AnyJev

AnyJev (MorrisZJ) · Open decision models · 1,717 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Library that turns any open transformers or vLLM model into a Jev-style Choice/Score/Noul decision from one prefill with no training, using cyclic-shift marginalization.

From the catalog entry in `data/entries.json`.

## Use case

A support team classifies a customer message about a late package into an intent such as track_order or refund. AnyJev returns the answer and each option's probability from one forward pass.

Decision shape: choice, score, yes/no.

Source: https://github.com/nokia-applied-research/AnyJev/blob/main/README.md

## Screenshots

![nokia-applied-research/AnyJev GitHub card](https://opengraph.githubassets.com/1/nokia-applied-research/AnyJev)

Source: https://github.com/nokia-applied-research/AnyJev

## For coding agents

Loads Tacit-9B and decides one question over four options in Python.

```python
tacit = Tacit.from_pretrained("morriszjm/Tacit-9B")          # transformers, one GPU
d = tacit.decide(state="Customer: my package was due last Monday and it still has not arrived.",
                 question="What does the customer want?",
                 options=["track_order", "cancel_order", "refund", "change_address"])
d["answer"], d["probs"], d["route"]    # an option, {option: probability}, "one_forward" or "cot"
```

Source: https://github.com/nokia-applied-research/AnyJev/blob/main/README.md

## Links

- Repository: https://github.com/nokia-applied-research/AnyJev
- Catalog entry: https://github.com/MorrisZJ/AnyJev
- Homepage: https://pypi.org/project/anyjev/
- Fetched: 2026-12-10

[Back to the showcase](README.md)
