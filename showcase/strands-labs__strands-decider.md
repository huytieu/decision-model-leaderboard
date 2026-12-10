# strands-labs/strands-decider

Strands Decider · Open decision models · 1,356 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> AWS Strands Labs' Apache-2.0 decision models. v2 offers five Gemma 4 sizes from E2B to 31B and reads option probabilities from token scores in one forward pass, with weights.

From the catalog entry in `data/entries.json`.

## Use case

An agent builder using the Strands Agents SDK routes a support message to billing, sales or retail. The model returns each option's probability and a confidence.

Decision shape: choice, yes/no, score.

Source: https://github.com/strands-labs/strands-decider/blob/main/README.md

## Screenshots

![strands-labs/strands-decider homepage](media/strands-labs__strands-decider.png)

Source: https://strandsagents.com/docs/labs/

## For coding agents

Asks a choice question about a support message from the command line.

```bash
strands-decider ask StrandsAgents/strands-decider-E2B-gemma4-v2-2611 \
  --state "Help! My payouts have been failing for 3 days! " \
  --choice "Which team should handle this?=billing,sales,retail" 
```

Source: https://github.com/strands-labs/strands-decider/blob/main/README.md

## Links

- Repository: https://github.com/strands-labs/strands-decider
- Catalog entry: https://github.com/strands-labs/strands-decider
- Homepage: https://strandsagents.com/docs/labs/
- Fetched: 2026-12-10

[Back to the showcase](README.md)
