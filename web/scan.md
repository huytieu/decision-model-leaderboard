# Scan this repo for LLM calls a decision model can take over

You are a coding agent working in the user's repository. You will find the LLM calls that only make a decision (yes or no, pick one, rate on a scale), pick a decision model for each, and report the monthly saving. Read only. Do not edit any file until the user says yes.

A decision model answers a fixed question with a probability per option and writes no text. Output tokens are free, so one call costs a small fraction of a chat model call. Typical candidates: routers, intent and ticket classifiers, moderation and guardrail checks, LLM-as-judge graders, lead or priority scoring, dedupe and "is this relevant" filters.

## 0. Tools

Check your tool list for `pick_model`, `benchmark`, `build_request` and `replay_check` from the `decision-models` MCP server.

If they are missing, tell the user to run this once and restart you:

```
claude mcp add decision-models -- npx -y decision-model-leaderboard mcp
```

Setup for Cursor, Codex, Gemini CLI, VS Code, Windsurf, Cline and Zed: https://decision.land/install/

If the user cannot install it now, continue in static mode. Fetch https://decision.land/bench-results.json (measured accuracy, latency and cost per model and task) and https://decision.land/usecases.json (61 worked use cases with ready questions). Mark every number from them "static". Never invent accuracy, thresholds or prices.

## 1. Find the call sites

Search the code from the repo root. These commands use `grep`, which every shell has. Keep the trailing `.`.

```
grep -rnE --exclude-dir={node_modules,.venv,venv,vendor,dist,build,.git} 'chat\.completions\.create|responses\.(create|parse)|messages\.create|generate_?[cC]ontent|generateText|generateObject|streamText|ChatOpenAI|ChatAnthropic|ChatGoogleGenerativeAI|litellm\.a?completion|invoke_model|\.converse\(|openrouter\.ai' .
```

Then search the prompts, including template files (`.prompt`, `.j2`, `.yaml`, `.md`):

```
grep -rniE --exclude-dir={node_modules,.venv,venv,vendor,dist,build,.git} -e 'answer (only )?(with )?(yes|no|true|false)' -e 'respond (only )?with (one|the label|a single)' -e 'one of the following' -e '(classify|categori[sz]e|label) (this|the)' -e 'rate .* (from|on a scale)' -e 'is this .* (relevant|spam|toxic|safe|duplicate)' .
```

Keep a call when its output is constrained to a fixed set of answers. Signs of that:

- The output schema is an enum, a boolean, a `Literal`, a zod enum, or a Pydantic or JSON schema whose fields are all booleans, enums or small integers.
- `response_format` or a forced `tool_choice` returns only such fields.
- The prompt says "answer yes or no", "reply with one of", "respond only with the label", or similar.
- `max_tokens` is 20 or less, or `temperature` is 0 with a short answer.
- The result goes straight into an `if`, a `switch`, a `match`, a filter, a sort key, or a dict or map lookup.

Skip free-text generation, summaries, rewriting, translation, code generation and chat. When one call returns a label and free text, mark it "partial": only the label part can move.

Mark a call "hot" when it runs inside a loop, a `.map`, a batch job, a queue consumer, a webhook handler or a per-request middleware. Hot calls carry most of the spend.

## 2. Describe each call site

For each kept call, write down:

- `file:line`
- The current model
- The question, in one line
- The type: `noul` for yes or no, `choice` for pick one of 2 or more labels, `score` for an ordered scale such as priority or 1 to 5 stars
- The options, using the labels the code already uses
- What triggers it and how often: per request, per ticket, batch size or cron schedule. Read config, cron files, queue setup and README for the volume. Mark a guess "estimated".

When one call asks several yes or no questions about the same item, keep it as one site: a decision request takes several named questions at once.

## 3. Pick the replacement

- Call `pick_model` with the job in plain words, for example "route support tickets to billing, bug or how-to". It returns the best model, a runner-up, an open-source option, a threshold, measured accuracy with its source, and cost per call.
- Call `benchmark` once for the measured accuracy and cost table.
- When `pick_model` returns `matched: false`, write "no measured match" for that call. Do not fill the gap with a guess.

Privacy: send only the question wording and the option names to the tools. Never send user data, secrets, file contents or customer text.

## 4. Estimate the cost

- Current cost per call: input tokens times the input price plus output tokens times the output price. Count the prompt template to estimate input tokens, and state the assumption, for example "about 800 input and 5 output tokens". Take the price from the provider's public pricing page and cite the URL. If you cannot get it, write "price unknown" and leave the saving blank.
- Decision-model cost per call: from `pick_model` or `benchmark`. Output is free.
- Monthly saving: (current cost minus decision-model cost) times the monthly volume.

## 5. Report

Start with one line: how many LLM call sites you found, how many are decisions, and the total estimated monthly saving.

Then one markdown table, ranked by estimated monthly saving:

| Call site | Current model | Question | Type | Options | Suggested model | Threshold | Measured accuracy | Est. monthly saving | Confidence |
|---|---|---|---|---|---|---|---|---|---|

Confidence is high when a measured pick matches the job and the volume is known, medium when one of the two is estimated, and low otherwise.

Then a short "Not a fit" list: each skipped LLM call with a reason of five words or fewer, so the user can see the scan was complete.

If no call qualifies, say so in one line and stop. Do not pad the report.

## 6. Offer the switch for the top call

1. Call `build_request` with the question, the options and the picked model to get the exact endpoint and body. Propose a diff that sends that request, reads the answer, and falls back to the current model when the top probability is below the threshold. The request is one POST with a bearer key:

   ```
   POST https://openrouter.ai/api/alpha/decisions   (key: OPENROUTER_API_KEY, model from pick_model, for example "google/gemini-decision-1")
   POST https://api.subq.ai/v1/systemone            (key: SUBQ_API_KEY, model "subq-snap-1.3")

   {"model": "<model>", "state": "<the item, as a string>",
    "questions": {"q": {"type": "choice", "instructions": "<the question>", "criteria": {"billing": "<what it means>", "bug": "<what it means>"}}}}
   ```

   Read the result at `answers.q`: `noul` returns the probability of yes, `choice` returns `choice` and `probabilities`, `score` returns `score` and `probabilities`. The model names above are examples; use the model and threshold from `pick_model`.
2. Call `replay_check` with the job, the current model and n of 50. It returns a script that runs both models on the user's own recent inputs with the user's keys and reports agreement and the share that would fall back. Recommend the switch only after that agreement is known.

Do not edit files until the user says yes.

Catalog, live benchmark and worked use cases: https://decision.land
