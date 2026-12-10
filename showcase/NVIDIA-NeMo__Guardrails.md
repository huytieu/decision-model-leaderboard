# NVIDIA-NeMo/Guardrails

NeMo Guardrails · Verification & guardrails · 7,671 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Programmable safety and security controls for LLM and agent apps.

From the catalog entry in `data/entries.json`.

## Use case

A developer adds safety and security controls to an LLM or agent app. A tool-call rail checks a refund call and blocks an amount over 500.

Source: https://github.com/NVIDIA-NeMo/Guardrails/blob/develop/README.md

## Screenshots

![Check mode: your application calls the LLM and tools directly and requests checks through the Python SDK, Guardrails server, or hooks server. Configured rails return a result and can call a guardrail model.](https://raw.githubusercontent.com/NVIDIA-NeMo/Guardrails/develop/docs/_static/images/guardrails-check-mode.png)

![Latency added by IORails and LLMRails at concurrency 64](https://raw.githubusercontent.com/NVIDIA-NeMo/Guardrails/develop/docs/_static/images/benchmark/added-latency-concurrency-64.png)

![Sessions by library feature](https://raw.githubusercontent.com/NVIDIA-NeMo/Guardrails/develop/docs/_static/images/community-telemetry/sessions-by-built-in-feature.png)

Source: https://github.com/NVIDIA-NeMo/Guardrails/blob/develop/README.md

## Quickstart

From the README section "Quickstart":

```bash
pip install "nemoguardrails[cel]"
```

Source: https://github.com/NVIDIA-NeMo/Guardrails/blob/develop/README.md

## For coding agents

Defines a tool-call rail that checks the refund amount with a CEL expression.

```python
config = RailsConfig.from_content(yaml_content="""
models: []
rails:
  tool_call:
    flows: [tool call validation]
    per_tool:
      issue_refund: [cel check tool call]
  config:
    cel:
      tool_call:
        issue_refund:
          expressions: ["args.amount > 500"]
""")
```

Source: https://github.com/NVIDIA-NeMo/Guardrails/blob/develop/README.md

## Links

- Repository: https://github.com/NVIDIA-NeMo/Guardrails
- Catalog entry: https://github.com/NVIDIA-NeMo/Guardrails
- Homepage: https://docs.nvidia.com/nemo/guardrails/latest/index.html
- Fetched: 2026-12-10

[Back to the showcase](README.md)
