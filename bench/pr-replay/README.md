# PR replay benchmark

Two ground truths. **fixseq** (primary): fixes made inside the same PR after its first commit. **revert** (secondary): PRs later reverted or blamed for a regression.

Question: would a PR triage check (verdict `yolo_merge`, `light_review`, `deep_review`, `block`) have flagged PRs that later turned out bad?

## Dataset

`dataset.jsonl` holds merged public PRs from 18 well-known repos in TS/JS, Python, Go and Rust (see `collect.py` for the list). Each row has repo, number, url, title, body (2k chars), merged_at, additions, deletions, files (at most 40, patch cut at 4k chars) and a label.

Bad PRs are merged PRs that a later merged PR reverted (a `Revert "..."` PR whose body says `Reverts #N` or whose title carries `(#N)`), or that a later merged PR names as the cause of a regression ("regression introduced in #N", "broken by #N" and similar). `evidence_url` points at the reverting or fixing PR. `bug_kind` is a keyword guess from that text.

Clean PRs are drawn from random 10-day windows in the same repos, merged at least 60 days before collection. Each clean PR is paired with a bad PR from the same repo in a similar size bucket (log2 of changed lines, within one bucket where possible). A clean candidate is dropped when its GitHub timeline shows a later cross-reference or commit that mentions it with revert, regress, broke, introduced, caused or bug wording.

Excluded everywhere: bot authors, more than 3000 changed lines, docs-only diffs (kept for bad only when the revert is a docs revert), PRs without patches.

## Primary set: fixseq (`fixseq.jsonl`)

Merged PRs with 3 to 25 commits, sampled at random from the same repos (bots, docs-only and over 3000 changed lines excluded). The reviewer sees only the first commit's diff against the PR base (`compare/BASE...FIRST_SHA`, same truncation as above). Ground truth is every later commit, classified by `collect_fixseq.py`:

- `review_fix`: a review comment by someone other than the author, on a file the commit touches, was posted before the commit (line match within 15 lines of a touched hunk), or the message says "address review" style text with a file-level comment.
- `self_fix`: message with fix-like words (fix, bug, handle, null, regression, missing, crash, ...) and no preceding review comment.
- `feature_add`: everything else that is not skipped, including test-only commits. These are the line-level negatives.
- Skipped: merges, rebases, branch updates, formatting, lint, typo, changelog and bump commits. PRs left with no later commit are dropped.

Each later commit stores message, kind, whether a comment preceded it, `adds_tests`, and per file the old-side line ranges from its hunk headers. For the second commit these ranges are in the first commit's version of the file. For commits further down they drift by whatever earlier later-commits changed; the +-5 line slack absorbs small drift only. Only fix ranges in files that the first commit touched are scored.

`node run.mjs --set fixseq` writes `results-fixseq.jsonl` and `summary-fixseq.json`:

- Hotspot precision: share of predicted hotspots (file plus lines, +-5 lines) that overlap a later review_fix or self_fix range. PRs with no fix count as zero hits.
- Hotspot recall: share of later fix ranges covered by a hotspot.
- Baseline: the same number of random hunks per PR from the first-commit diff, 50 trials. The model must beat this, since many fixes land in big hunks anyway. The baseline samples all hunks while the reviewer scans the 20 largest, which slightly favors the baseline.
- Area hit: for areas with p >= 0.5, share where a later fix touched a file matching that area's regex. The base rate over all areas is reported next to it.
- Verdict: share of PRs with at least one review_fix that were not labeled yolo_merge, plus the same for self_fix and for no-fix PRs (yolo rate).
- tests_needed: confusion matrix at p >= 0.5 against "a later commit adds tests".

Caveats: a fix commit shows that someone spotted a problem, not that the first commit was wrong in the flagged place; reviewers also ask for style and naming changes that classify as review_fix. Commit classification is heuristic (keywords and comment timing), so expect label noise in both directions. Force-pushed and squashed branches lose history, which biases the sample toward PRs with plain commit trails.

## Running

```
python3 collect.py            # revert set; needs authenticated gh; cached (gzip) in cache/, safe to rerun
python3 collect_fixseq.py     # fixseq set
node run.mjs [--set revert|fixseq] [--limit N] [--concurrency 4] [--resume]
```

`run.mjs` imports `reviewPR` from `../../pr-review/lib/review.js`, writes `results.jsonl` and `summary.json`. Reported: catch rate (bad PRs labeled deep_review or block), false alarm rate (clean PRs labeled deep_review or block), yolo-on-bad rate, median latency, total cost, and catch and false alarm rates when `p(deep_review)+p(block) > t` for t from 0.3 to 0.7.

## Caveats

Reverts are a proxy for bad PRs. They over-represent changes that broke something visible fast, in repos with active maintainers and revert culture, and under-represent bugs fixed by a normal follow-up commit that never names the cause. Many reverts happen for non-quality reasons (release freeze, a dependency not ready, a merge-order problem), so some "bad" PRs are fine code at the wrong time.

The clean set is contaminated by unknown bugs: absence of a later mention does not prove a PR was good, and recent PRs have had less time to be blamed (the 60-day floor only partly corrects that). Size matching controls one confound; author seniority, area and review depth are not matched. Search covers PRs merged since 2024-01-01 and GitHub search returns at most 1000 hits per query, so old or high-volume repos are sampled, not enumerated. The reviewer sees the truncated diff, not the repo, so large PRs lose context.
