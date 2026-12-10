# 567-labs/instructor

Instructor · SDKs & integrations · 14,176 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Pydantic-typed structured outputs from LLM APIs with validation and retries.

From the catalog entry in `data/entries.json`.

## Use case

A developer extracts typed fields from text into a Pydantic model and retries when validation fails. Instructor 1.18 adds classification and scoring through the OpenAI Decisions API and Jev.

Source: https://github.com/567-labs/instructor/blob/main/README.md

## Screenshots

![567-labs/instructor homepage](media/567-labs__instructor.png)

Source: https://python.useinstructor.com/

## Quickstart

From the README section "Install in seconds":

```bash
pip install instructor
uv add instructor
poetry add instructor
```

Source: https://github.com/567-labs/instructor/blob/main/README.md

## For coding agents

Extracts a typed record from text.

```python
# Extract it from natural language
client = instructor.from_provider("openai/gpt-6-luna")
user = client.chat.completions.create(
    response_model=User,
    reasoning_effort="none",
    messages=[{"role": "user", "content": "John is 25 years old"}],
)

print(user)  # User(name='John', age=25)
```

Source: https://github.com/567-labs/instructor/blob/main/README.md

## Links

- Repository: https://github.com/567-labs/instructor
- Catalog entry: https://github.com/567-labs/instructor
- Homepage: https://python.useinstructor.com/
- Fetched: 2026-12-10

[Back to the showcase](README.md)
