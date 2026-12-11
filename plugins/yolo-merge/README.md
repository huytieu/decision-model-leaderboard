# yolo-merge (v0.1.0)

YOLO or no YOLO? The `/yolo` command and the `yolo-merge` skill run decision models on your branch's diff in about a second. They print the verdict (YOLO or NO YOLO), risk by area, likely bug types with file and line, and the skill to run on each hotspot. Your agent then reads those lines first.

The command runs `npx -y yolo-merge` (npm package `yolo-merge`, MIT). It needs `OPENROUTER_API_KEY`; get one at https://openrouter.ai/keys .

## Real results

![yolo-merge on grafana/grafana#134997](assets/yolo-demo.gif)

grafana/grafana#134997 ("Authz: Honor existing alerting config permissions") was merged on 2026-10-16 and reverted in grafana/grafana#135224. yolo-merge returns NO YOLO, with auth/permissions at 1.00, in about half a second, for $0.0002.

![Replay results on 200 merged public PRs](assets/yolo-results.gif)

Replay on 200 merged public PRs from 17 large open-source repos (100 later reverted or fixed, 100 clean), default model Gemini Decision 1:

| | Reverted PRs | Clean PRs |
|---|---|---|
| NO YOLO | 59% | 34% |
| YOLO · merge it | 1% | 3% |

Median 0.58 s per PR, $0.16 for all 200. A reverted PR almost never gets YOLO; a NO YOLO is a pointer for where to read first, not proof of a bug. Method, data and the two other models: https://decision.land/pr/ and `bench/pr-replay/` in the source repo.

## Data

Your diff goes from your machine to a decision model on OpenRouter (Gemini Decision by default) under your own key. decision.land receives nothing and keeps nothing.

## Attribution in results

The panel header reads `yolo-merge · decision.land`, and the `--markdown` output ends with a link to https://decision.land/pr/ . decision.land is the open project that builds this check and publishes its benchmark on 350 public PRs. The results carry no ads, affiliate links or offers.

Source: https://github.com/huytieu/decision-model-leaderboard . Privacy: https://decision.land/privacy/ . License: MIT.
