# zilliztech/memsearch

MemSearch Jev reranking · Evaluation & benchmarks · 3,028 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> An optional Jev reranker asks Noul questions about retrieved Markdown chunks and sorts them by relevance to the query, with bilingual evaluation results.

From the catalog entry in `data/entries.json`.

## Use case

A memory-search user reranks retrieved Markdown chunks with Jev, which asks whether each candidate passage could be a source for the query. The evaluation compares Jev with Voyage rerank-3 on Chinese and English queries.

Decision shape: yes/no, ranking.

Source: https://github.com/zilliztech/memsearch/blob/main/evaluation/reranking-evaluation.md

## Screenshots

![MemSearch reranking quality and estimated API cost](https://raw.githubusercontent.com/zilliztech/memsearch/main/docs/assets/evaluation/memsearch-reranking-comparison.png)

Source: https://github.com/zilliztech/memsearch/blob/main/evaluation/reranking-evaluation.md

## For coding agents

Sets the Jev reranker model for memsearch.

```bash
export TYPESAFE_API_KEY="your-key"
memsearch config set reranker.model jev:jev-1.13.0
```

Source: https://github.com/zilliztech/memsearch/blob/main/evaluation/reranking-evaluation.md

## Links

- Repository: https://github.com/zilliztech/memsearch
- Catalog entry: https://github.com/zilliztech/memsearch/blob/main/evaluation/reranking-evaluation.md
- Homepage: https://zilliztech.github.io/memsearch/
- Fetched: 2026-12-10

[Back to the showcase](README.md)
