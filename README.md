# Decision models atlas

A curated, benchmarked list of decision models (hosted APIs that answer typed questions with probabilities and no text) and the open-source work around them: reward models, LLM judges, guard classifiers, routers, typed-output libraries, datasets and benchmarks.

## How the list stays current

A weekly GitHub Action (`.github/workflows/refresh.yml`, Monday 01:17 UTC) runs four steps and opens a pull request:

1. `scripts/discover.py` pulls new candidates from Hugging Face, GitHub search, arXiv, the OpenRouter model list, the awesome-decision-models README, and vendor doc pages (a hash change flags a pricing or limits update).
2. `scripts/triage.py` asks a decision model (`google/gemini-decision-1` through OpenRouter decisions) whether each candidate is in scope, notable, and which category fits. Spam and off-topic repos drop here.
3. `scripts/linkcheck.py` re-checks every entry. Three failed weeks in a row mark a link dead.
4. Claude (`anthropics/claude-code-action`) opens each accepted candidate, writes the entry, and updates hosted-model rows when a vendor page changed.

A human merges the PR. `pages.yml` then deploys `site/` to GitHub Pages.

## Secrets

- `OPENROUTER_API_KEY`: triage only. Calls `/api/alpha/decisions`, never chat models.
- `ANTHROPIC_API_KEY`: the curation step.
