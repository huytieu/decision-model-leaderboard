# shcherbak-ai/contextgem

contextgem · Browser & OS action · 2,105 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Document-extraction framework that added decision-model support, with typed readouts for extraction schemas.

From the catalog entry in `data/entries.json`.

## Use case

A developer extracts termination clauses from a contract. A decision model answers closed questions such as yes/no, one of your labels or a level of a scale.

Decision shape: yes/no, choice, score.

Source: https://github.com/shcherbak-ai/contextgem/blob/main/README.md

## Screenshots

![What the example above extracts from its contract. The aspect Payment terms gives back the paragraph on payments as it is written in the document. The concept Anomalies gives two new values, each with a justification and the sentence it was found in: the purple elephant that danced on the moon, and the time-traveling dinosaurs that will review the deliverables.](https://raw.githubusercontent.com/shcherbak-ai/contextgem/main/docs/source/_static/contextgem_readme_aspects_concepts.svg)

![What the example above extracts from its contract. For the aspect Termination, the decision model gives each paragraph the probability of a yes: 0.26 for the title, 0.99 for the paragraph on termination for any reason with 30 days](https://raw.githubusercontent.com/shcherbak-ai/contextgem/main/docs/source/_static/contextgem_readme_decision_model.svg)

![What the example above extracts from its PDF file, converted with Docling. From the table of fees on page 1, the concept Fees gives three JSON objects, one for each row of the table, e.g. the service Hosting with a monthly fee of 1200.0 EUR, each cited on page 1. From section 3 on page 2, the aspect Termination gives back the heading and clauses 3.1 and 3.2, cited on page 2.](https://raw.githubusercontent.com/shcherbak-ai/contextgem/main/docs/source/_static/contextgem_docling.svg)

Source: https://github.com/shcherbak-ai/contextgem/blob/main/README.md

## Quickstart

From the README section "Quick start":

```bash
uv add contextgem             # or: pip install -U contextgem
uv add "contextgem[docling]"  # with Docling, to convert PDF, DOCX and other files
```

Source: https://github.com/shcherbak-ai/contextgem/blob/main/README.md

## For coding agents

Installs ContextGem, with an optional Docling extra to convert PDF and DOCX files.

```bash
uv add contextgem             # or: pip install -U contextgem
uv add "contextgem[docling]"  # with Docling, to convert PDF, DOCX and other files
```

Source: https://github.com/shcherbak-ai/contextgem/blob/main/README.md

## Links

- Repository: https://github.com/shcherbak-ai/contextgem
- Catalog entry: https://github.com/shcherbak-ai/contextgem
- Homepage: https://contextgem.shcherbak.ai/
- Fetched: 2026-12-10

[Back to the showcase](README.md)
