# Hot dog or not: Gemini Decision 1 against Gemini Decision 2

Run 2026-12-16. 60 COCO 2017 validation photos: 20 with a labelled hot dog that fills at least 4% of the frame and 40 look-alikes (sandwich, dog the animal, pizza, donut, banana, carrot) with no hot dog label. Each call sends one photo and both questions. Both models go through OpenRouter `POST /api/alpha/decisions`. Gold comes from the COCO object labels. Harness: `bench/hotdog/run.py`; raw calls: `calls.jsonl`.

| Model | Answered | Hot dog yes/no accuracy | Brier | False hot dogs | Missed hot dogs | Main subject accuracy | p50 s | Cost USD |
|---|---|---|---|---|---|---|---|---|
| google/gemini-decision-1 | 60/60 | 0.883 | 0.098 | 0 | 7 | 0.867 | 1.41 | 0.0077 |
| google/gemini-decision-2 | 60/60 | 0.883 | 0.094 | 0 | 7 | 0.833 | 1.30 | 0.0076 |

Questions:

- `hotdog` (noul): Is there a hot dog (a sausage in a bun) in the photo?
- `subject` (choice): What is the main subject of the photo? Options: hot_dog, sandwich, pizza, donut, produce, dog, other.

This is a small sample: one photo moves accuracy by about 1.7 points. The two models ran minutes apart with the call order alternated, so the latency columns are comparable.

Photos: COCO 2017 validation via `detection-datasets/coco` on Hugging Face. Annotations CC BY 4.0 (COCO Consortium); images come from Flickr under the licence each photographer chose, see https://cocodataset.org/#termsofuse.
