# yolo-merge (v0.1.0)

YOLO or no YOLO? The `/yolo` command and the `yolo-merge` skill run decision models on your branch's diff in about a second. They print the verdict (YOLO or NO YOLO), risk by area, likely bug types with file and line, and the skill to run on each hotspot. Your agent then reads those lines first.

The command runs `npx -y yolo-merge` (npm package `yolo-merge`, MIT). It needs `OPENROUTER_API_KEY`; get one at https://openrouter.ai/keys .

## Data

Your diff goes from your machine to a decision model on OpenRouter (Gemini Decision by default) under your own key. decision.land receives nothing and keeps nothing.

## Attribution in results

The panel header reads `yolo-merge · decision.land`, and the `--markdown` output ends with a link to https://decision.land/pr/ . decision.land is the open project that builds this check and publishes its benchmark on 350 public PRs. The results carry no ads, affiliate links or offers.

Source: https://github.com/huytieu/decision-model-leaderboard . Privacy: https://decision.land/privacy/ . License: MIT.
