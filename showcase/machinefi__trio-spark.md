# machinefi/trio-spark

Trio-Spark · Hosted decision APIs · 5 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> A hosted System One-compatible API whose demos ship checked-in evidence, 75.7 m flown and zero collisions, and a robot arm that finished in 13 calls with zero forbidden contacts.

From the catalog entry in `data/entries.json`.

## Use case

A developer sends a machine's temperature, load and vibration to Trio-Spark. It picks continue, slow or stop and returns a probability for each choice.

Decision shape: choice.

Source: https://github.com/machinefi/trio-spark/blob/main/README.md

## Screenshots

![Trio-Spark accuracy on thirteen benchmarks against Jev 1.14, Clef-Flash and Clef](https://raw.githubusercontent.com/machinefi/trio-spark/main/assets/benchmarks/trio-spark-benchmarks-2026-10-28.png)

![Trio-Spark v1.3 routes 1,000 support tickets](https://raw.githubusercontent.com/machinefi/trio-spark/main/assets/demos/Trio-Spark-v1.3-Ticket-Rush-poster.jpg)

![Trio-Spark v1.3 moderates 600 comments](https://raw.githubusercontent.com/machinefi/trio-spark/main/assets/demos/Trio-Spark-v1.3-Comment-Bouncer-poster.jpg)

Source: https://github.com/machinefi/trio-spark/blob/main/README.md

## For coding agents

Calls the hosted API through the Python client to pick one of three moves.

```python
from clients.python.trio_spark import decide

result = decide(
    task="Keep the machine safe while completing the current operation.",
    state={"temperature_c": 84, "load_pct": 91, "vibration": "rising"},
    choices={
        "continue": "Continue at the current speed",
        "slow": "Reduce speed and keep observing",
        "stop": "Stop the machine now",
    },
    session_id="machine-line:shift-42",
)

print(result["choice_id"])
print(result["probabilities"])
```

Source: https://github.com/machinefi/trio-spark/blob/main/README.md

## Links

- Repository: https://github.com/machinefi/trio-spark
- Catalog entry: https://github.com/machinefi/trio-spark
- Homepage: https://platform.machinefi.com/spark
- Fetched: 2026-12-10

[Back to the showcase](README.md)
