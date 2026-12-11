# Rule packs on seeded violations

Does each rule in `pr-review/rules/*.json` fire on a real violation and stay quiet on clean code?

## Method

- Controls: 58 real hunks from `bench/pr-replay/fixseq.jsonl` (public code: 16 Python, 12 Go, 18 JS/TS, 4 Rust, 8 manifests). Each has 2 to 15 added lines and under 900 characters. `controls.jsonl`.
- Positives: 162 hunks. Per rule, three hand-written snippets (Python, JS, Go; `snippets.mjs`), each inserted into two different real host hunks of that language, after the host's last added line (imports go to the top). The hunk header is updated. `tf-unpinned-version` uses manifest snippets in `package.json` and `Cargo.toml` hosts. `positives.jsonl`.
- Every rule is asked about every hunk its `applies_to` allows, in batches of 100 questions per request, through the same `planRuleCalls` the product uses. A hit is p >= 0.6.
- Recall = hits on the rule's own positives. False alarm = hits on the controls that the rule applies to.
- Models: SubQ Snap (`subq-snap-1.3`), Gemini Decision (`google/gemini-decision-1`) and Jev (`typesafe/jev-1.14`) through OpenRouter's decisions endpoint only.
- A rule is `experimental` when recall < 0.6 or false alarms > 0.1 on its best model (best = highest recall minus false alarm). `--apply-status` writes the flag into the pack file. No rule met that bar in this run.

Run: `node build.mjs` (rebuild data), `node run.mjs [--models snap,gemini,jev] [--rules id] [--apply-status]`, `node latency.mjs --model snap` (added latency per PR). Results append to `results-<model>.jsonl`; a changed question text re-runs that rule only.

## Limits

- Seeded is not natural. The snippets are blunt, one idea each, and written by the person who wrote the questions. Recall near 1.00 shows the questions are understood, not that natural violations get caught at that rate.
- Several architecture rules (`la-circular-import`, `la-core-imports-framework`, `la-duplicated-config-schema`) need context outside one hunk. The seeded snippets carry that context in a comment or path line, which real code often lacks.
- 58 controls give a false-alarm resolution of about 0.02 per rule. A rule can still be noisy on code styles that are absent here (Rust only has 4 hosts, no Java or C#).
- Controls are PR diffs that were later fixed or not, not verified clean. A control hit is counted as a false alarm even if the rule has a point.
- Positive hosts keep their own surrounding code, so a positive can also trip other rules. Cross-fire on positives is in `results-*.jsonl` but not scored.
