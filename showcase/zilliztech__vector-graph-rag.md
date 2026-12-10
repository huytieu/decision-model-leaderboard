# zilliztech/vector-graph-rag

Vector Graph RAG · Scoring & ranking · 347 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Uses Jev Noul judgments to select graph relations and rerank full source passages alongside vector-search candidates.

From the catalog entry in `data/entries.json`.

## Use case

A developer builds multi-hop question answering over documents with Milvus and no graph database. Jev Noul judgments select graph relations and rerank full source passages.

Decision shape: yes/no, ranking.

Source: https://github.com/zilliztech/vector-graph-rag/blob/main/README.md

## Screenshots

![Vector Graph RAG Demo](https://github.com/user-attachments/assets/1185b651-ed72-4408-9dcd-25a74b12835b)

![Quality and additional model latency](https://raw.githubusercontent.com/zilliztech/vector-graph-rag/main/docs/assets/evaluation/quality-latency.png)

![Sign up and get API key](https://raw.githubusercontent.com/zilliztech/CodeIndexer/master/assets/signup_and_get_apikey.png)

Source: https://github.com/zilliztech/vector-graph-rag/blob/main/README.md

## Quickstart

From the README section "📦 Installation":

```bash
pip install vector-graph-rag
# or
uv add vector-graph-rag
pip install "vector-graph-rag[loaders]"
# or
uv add "vector-graph-rag[loaders]"
pip install "vector-graph-rag[hf]"       # HuggingFace transformers
pip install "vector-graph-rag[ollama]"   # Ollama
pip install "vector-graph-rag[jina]"     # Jina AI
pip install "vector-graph-rag[all]"      # all optional providers
# or
uv add "vector-graph-rag[all]"
```

Source: https://github.com/zilliztech/vector-graph-rag/blob/main/README.md

## For coding agents

Builds a graph from two texts and queries it.

```python
from vector_graph_rag import VectorGraphRAG

rag = VectorGraphRAG()  # reads OPENAI_API_KEY from environment

rag.rebuild_texts([
    "Albert Einstein developed the theory of relativity.",
    "The theory of relativity revolutionized our understanding of space and time.",
])

```

Source: https://github.com/zilliztech/vector-graph-rag/blob/main/README.md

## Links

- Repository: https://github.com/zilliztech/vector-graph-rag
- Catalog entry: https://github.com/zilliztech/vector-graph-rag
- Homepage: https://zilliztech.github.io/vector-graph-rag/
- Fetched: 2026-12-10

[Back to the showcase](README.md)
