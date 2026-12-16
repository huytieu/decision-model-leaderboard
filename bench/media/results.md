# Decision models on images and audio (public data)

Run 2026-12-16. Seed 42. One question per call, one media file per call. Concurrency 4 per provider. OpenRouter models called only through `POST /api/alpha/decisions`; SubQ Snap through `POST /v1/systemone`. Media files: 110, 3.6 MB in `bench/media/data/`.

## Modality support

Each cell is one live probe request (yes/no question about one tiny file) on the run date. "yes" means the call returned answers; the error code is shown otherwise.

| Model | image | audio | video | pdf |
|---|---|---|---|---|
| google/gemini-decision-1 | yes | yes | yes | yes |
| typesafe/jev-1.14 | yes | no (400) | no (400) | no (400) |
| openai/gpt-6-luna-decisions | yes | no (400) | no (400) | no (400) |
| subq-snap-1.3 | yes | no (unsupported-by-docs) | no (unsupported-by-docs) | no (unsupported-by-docs) |
| google/gemini-decision-2 | yes | yes | yes | yes |

Request shapes. OpenRouter: `state` is an array `["The attached photo.", <part>]`, with image part `{"type":"image_url","image_url":{"url":"data:image/jpeg;base64,..."}}`, audio part `{"type":"input_audio","input_audio":{"data":"<base64>","format":"wav"}}`, video part `{"type":"video_url","video_url":{"url":"data:video/mp4;base64,..."}}`, PDF part `{"type":"file","file":{"file_data":"data:application/pdf;base64,...","filename":"doc.pdf"}}`. SubQ: `state` is text and images go in a top-level `images: [{"mediaType":"image/jpeg","base64":"..."}]` (no `data:` prefix). SubQ documents no audio, video or file field, so those cells were not sent. gpt-6-luna-decisions rejected the video probe with the moderation 400 described below, not a capability 400; OpenAI documents the model as text and image input only. Sources: openrouter.ai/docs/guides/overview/multimodal/decisions, docs.subq.ai/markdown/endpoints/decisions-api.md, docs.subq.ai/markdown/using-the-api/documents-and-images.md.

## Datasets and questions

| Task | Modality | Dataset id (config/split) | Items | Question type | Question wording |
|---|---|---|---|---|---|
| food | image | ethz/food101/default/validation | 40 | choice | Which dessert is shown in the photo? Options: cheesecake, chocolate_cake, carrot_cake, red_velvet_cake, tiramisu |
| dog | image | microsoft/cats_vs_dogs/default/train | 40 | noul | Does this photo contain a dog? |
| speech | audio | mteb/speech-commands-mini/default/test | 30 | choice | Which single English command word is spoken in the audio clip? Options: yes, no, up, down, left, right, on, off, stop, go |

Sampling: food 8 images per class from 5 Food-101 dessert classes; dog 20 dogs and 20 cats; speech 3 clips for each of the 10 core Speech Commands words (1 s, 16 kHz WAV). Images were kept only when each side is 256 to 1,568 px (Jev limit), so every model sees the same set. Video: no benchmark task. A labelled public clip set small enough for this run was not set up; video support is shown by the probe only.

Errors: the run makes one pass, then one retry pass over failed calls (`run` is resumable and skips answered items). Metrics use the answered calls after the retry. gpt-6-luna-decisions returned HTTP 400 "This request requires moderation, and image moderation is not available on this endpoint" on 23 of 80 first-pass image calls; 21 of them passed on retry, so the error is intermittent. jev-1.14 returned HTTP 400 "Invalid image dimensions" on 2 images (512x256 and 350x262 px) on both passes, although both are inside the documented 256 to 1,568 px side and 78,400 px minimum area.

Metrics: accuracy; Brier (binary for noul, multi-class sum over options for choice); ECE over 10 equal-width confidence bins (confidence = max probability); latency is wall time per call including retries; cost is OpenRouter `usage.cost` or BYOK upstream cost. SubQ returns no cost.

## food

| Model | Answered | Accuracy | Brier | ECE | p50 s | p95 s | Input tokens | Cost USD | Refusals | Errors, first pass | Errors after 1 retry |
|---|---|---|---|---|---|---|---|---|---|---|---|
| google/gemini-decision-1 | 40/40 | 0.925 | 0.096 | 0.077 | 2.57 | 5.44 | 48670 | 0.0049 | 0 | 0 | 0 |
| google/gemini-decision-2 | 40/40 | 0.975 | 0.036 | 0.055 | 1.88 | 3.82 | 48150 | 0.0048 | 0 | 0 | 0 |
| typesafe/jev-1.14 | 39/40 | 0.923 | 0.143 | 0.071 | 1.23 | 1.56 | 40992 | 0.0017 | 0 | Invalid image dimensions x1 | {"400": 1} |
| openai/gpt-6-luna-decisions | 40/40 | 0.850 | 0.266 | 0.130 | 1.23 | 2.34 | 15040 | 0.0015 | 0 | requires moderation x10 | 0 |
| subq-snap-1.3 | 40/40 | 0.925 | 0.118 | 0.123 | 1.58 | 1.80 | 13984 | - | 0 | 0 | 0 |

## dog

| Model | Answered | Accuracy | Brier | ECE | p50 s | p95 s | Input tokens | Cost USD | Refusals | Errors, first pass | Errors after 1 retry |
|---|---|---|---|---|---|---|---|---|---|---|---|
| google/gemini-decision-1 | 40/40 | 1.000 | 0.025 | 0.156 | 2.18 | 13.50 | 47192 | 0.0047 | 0 | 0 | 0 |
| google/gemini-decision-2 | 40/40 | 1.000 | 0.000 | 0.006 | 1.88 | 2.88 | 46392 | 0.0046 | 0 | 0 | 0 |
| typesafe/jev-1.14 | 39/40 | 1.000 | 0.002 | 0.038 | 1.07 | 1.37 | 31315 | 0.0013 | 0 | Invalid image dimensions x1 | {"400": 1} |
| openai/gpt-6-luna-decisions | 40/40 | 1.000 | 0.000 | 0.000 | 1.22 | 2.09 | 13913 | 0.0014 | 0 | requires moderation x13 | 0 |
| subq-snap-1.3 | 40/40 | 1.000 | 0.000 | 0.003 | 1.68 | 2.11 | 10731 | - | 0 | 0 | 0 |

## speech

| Model | Answered | Accuracy | Brier | ECE | p50 s | p95 s | Input tokens | Cost USD | Refusals | Errors, first pass | Errors after 1 retry |
|---|---|---|---|---|---|---|---|---|---|---|---|
| google/gemini-decision-1 | 30/30 | 0.967 | 0.077 | 0.078 | 2.13 | 7.34 | 7170 | 0.0007 | 0 | 0 | 0 |
| google/gemini-decision-2 | 30/30 | 1.000 | 0.006 | 0.036 | 1.39 | 1.83 | 6960 | 0.0007 | 0 | 0 | 0 |
| typesafe/jev-1.14 | - | not run: modality rejected in probe | | | | | | | | | |
| openai/gpt-6-luna-decisions | - | not run: modality rejected in probe | | | | | | | | | |
| subq-snap-1.3 | - | not run: modality rejected in probe | | | | | | | | | |
