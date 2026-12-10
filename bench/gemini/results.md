# gemini-decision-1 large multimodal run

One model, `google/gemini-decision-1`, called only through OpenRouter `POST /api/alpha/decisions`. Each call sends one media file and several questions. Harness: `bench/gemini/run.py`; raw calls: `calls.jsonl`; items and gold labels: `items.json`.

Items: 2250. Answered: 2250. Decisions returned: 7650. Attempts (with retries): 2251. Wall time: 285 s. Throughput: 474 items per minute. p50 latency 1.73 s, p95 2.93 s. Cost: $0.3348.

| Task | Items | Answered | Questions per call | p50 s | p95 s | Mean input tokens | Cost USD | Errors |
|---|---|---|---|---|---|---|---|---|
| coco | 900 | 900 | 4 | 1.88 | 3.44 | 1354 | 0.1219 | {"503": 1} |
| food | 500 | 500 | 2 | 1.71 | 2.42 | 2139 | 0.1069 | 0 |
| product | 650 | 650 | 4 | 1.45 | 2.12 | 1360 | 0.0884 | 0 |
| video | 150 | 150 | 2 | 2.29 | 11.74 | 615 | 0.0092 | 0 |
| pdf | 50 | 50 | 3 | 2.07 | 2.87 | 1677 | 0.0084 | 0 |

## Accuracy per question

| Task | Question | Labelled items | Accuracy | Yes rate |
|---|---|---|---|---|
| coco | person | 900 | 0.982 | 0.543 |
| coco | vehicle | 900 | 0.973 | 0.221 |
| coco | animal | 900 | 0.977 | 0.210 |
| coco | food | 900 | 0.944 | 0.197 |
| food | dish | 500 | 0.912 | - |
| food | dessert | 500 | 0.958 | 0.238 |
| product | category | 650 | 0.977 | - |
| product | white_bg | 0 | - | 0.995 |
| product | text | 0 | - | 0.317 |
| product | model | 0 | - | 0.423 |
| video | action | 150 | 0.927 | - |
| video | outdoor | 0 | - | 0.313 |
| pdf | is_math | 50 | 0.940 | 0.560 |
| pdf | field | 50 | 0.980 | - |
| pdf | has_figure | 0 | - | 0.060 |

Questions without gold labels (product white_bg, text, model; video outdoor; pdf has_figure) show only the yes rate.

## Datasets and licences

| Task | Source | Licence | Items |
|---|---|---|---|
| coco | `detection-datasets/coco` val shard 0 (parquet) | COCO: annotations CC BY 4.0; images under their Flickr licences | 900 |
| food | `ethz/food101` validation shard 0 (34 of 101 classes present; question lists all 101) | HF card: unknown | 500 |
| product | `ashraq/fashion-product-images-small` train shard 0, masterCategory in Apparel/Accessories/Footwear/Personal Care | HF card: none; Kaggle source lists MIT (not verified) | 650 |
| video | `sayakpaul/ucf101-subset` (AVI converted to H.264 MP4, no audio) | Apache-2.0 | 150 |
| pdf | arXiv OAI-PMH listings from 2026-11-25, page 1 cut with qpdf; 25 primary math, 25 cs/physics/q-bio/stat | CC BY 4.0 (47), CC0 (3), checked per paper | 50 |

## Questions per call (sweep.jsonl, kind=questions)

12 COCO images per row, sequential calls.

| Questions | OK | Median input tokens | Mean cost per call | p50 s |
|---|---|---|---|---|
| 1 | 12 | 1188 | 0.000119 | 1.56 |
| 4 | 12 | 1329 | 0.000133 | 1.61 |
| 16 | 12 | 1897 | 0.000190 | 1.74 |
| 64 | 12 | 4162 | 0.000416 | 2.18 |
| 256 | 12 | 13225 | 0.001322 | 2.55 |
| 1000 | 12 | 48342 | 0.004834 | 3.49 |

## Throughput by concurrency (sweep.jsonl, kind=conc)

Same 240 COCO images, 4 questions each, no retries. The first concurrency-16 pass hit a local network failure (13 resets or timeouts); the row uses the second pass (later records).

| Concurrency | OK | Items per minute | p50 s | p95 s | Errors |
|---|---|---|---|---|---|
| 4 | 240/240 | 122 | 1.62 | 3.01 | 0 |
| 16 | 240/240 | 577 | 1.35 | 2.62 | 0 |
| 32 | 240/240 | 783 | 1.37 | 3.13 | 0 |
| 64 | 238/240 | 1132 | 1.34 | 2.52 | {"geo": 2} |

## Image detail low (sweep.jsonl, kind=lowres)

First 200 COCO items again with `image_url.detail = "low"`: 200 answered, mean input tokens 537, mean cost $0.0000537, accuracy 0.9700 over 800 labelled answers, p50 1.58 s.

Geo errors: HTTP 400 "User location is not supported for the API use." appeared on 2 sweep calls at concurrency 64 and on no main-run call. They are counted apart from model errors.
