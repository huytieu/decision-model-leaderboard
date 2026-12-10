# Valen-Team/Valen

Valen · Open decision models · 971 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Independent Apache-2.0 multimodal decision models (Valen-Decision-1.5, 0.8B to 27B on Qwen bases) that answer yes/no, Choice, and Score questions about text, images, and video.

From the catalog entry in `data/entries.json`.

## Use case

A developer asks Valen-Decision yes/no, Choice or Score questions about text, images and video. It returns probabilities over the candidates the developer supplies.

Decision shape: yes/no, choice, score.

Source: https://github.com/Valen-Team/Valen/blob/main/README.md

## Screenshots

![Valen-Decision-1.0 image and video decision demo. Click to watch the full video.](https://raw.githubusercontent.com/Valen-Team/Valen/main/assets/demos/valen-demo-preview.gif)

![Valen-Decision-1.0 game rollouts: Sokoban, Frozen Lake, Maze and Parkour Runner. Click to watch the full video.](https://raw.githubusercontent.com/Valen-Team/Valen/main/assets/demos/valen-decision-1.0-games.gif)

![Valen-Decision-1.5-27B against WeMM-JEV-27B, Xing-VL2.0-Decision, Pplx-Decider, vLLM-SR d3-turbo and Amos 1 Large: Decision Index Vision 82.8, Decision Index Text 74.6, TypedDecisions 79.4, VisualDecisionBench-Image 89.9, JevAltBench 95.2, DecisionBench 84.1, Procedural Typed Decisions 97.2, ZhDecisionBench 91.9.](https://raw.githubusercontent.com/Valen-Team/Valen/main/assets/figures/evaluation-20261108/valen-decision-1.5-27b.png)

Source: https://github.com/Valen-Team/Valen/blob/main/README.md

## Quickstart

From the README section "Quick start":

```bash
claude plugin marketplace add Valen-Team/skills && claude plugin install valen@valen-team  # Claude Code
npx skills add Valen-Team/skills --skill valen                                             # other agents
```

Source: https://github.com/Valen-Team/Valen/blob/main/README.md

## Links

- Repository: https://github.com/Valen-Team/Valen
- Catalog entry: https://github.com/Valen-Team/Valen
- Homepage: https://valen-team.github.io
- Fetched: 2026-12-10

[Back to the showcase](README.md)
