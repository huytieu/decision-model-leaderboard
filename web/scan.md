# Scan this repo for LLM calls a decision model can take over

You are a coding agent working in the user's repository. Follow these steps. Do not edit any file until the user says yes.

## Goal

Find the LLM calls in this repo that only make a yes/no or pick-one decision. For each one, report whether it can move to a decision model and what that saves. A decision model answers a fixed question with a probability per option and writes no text, so it costs a small fraction of a chat model call.

## 1. Find the call sites

Search for calls through these SDKs and gateways: openai, anthropic, google genai or gemini, langchain, litellm, openrouter, the Vercel AI SDK (`ai`), and AWS Bedrock.

Keep a call when its output is constrained to a fixed set of answers. Signs of that:

- The output schema is an enum, a boolean, a `Literal`, a zod enum, or a tool schema with an enum field.
- The prompt says "answer yes or no", "reply with one of", "respond only with the label", or similar.
- `max_tokens` is 20 or less, or `temperature` is 0 with a short answer.
- The result goes straight into an `if`, a `switch`, a `match`, or a dict or map lookup.

Skip free-text generation, summaries, rewriting, translation, code generation and chat.

## 2. Describe each call site

For each kept call, write down:

- `file:line`
- The current model
- The question, in one line
- The option list
- What triggers the call and how often: per request, per ticket, batch size, or cron schedule. Give a volume estimate and mark it "estimated".

## 3. Pick the replacement

Use the `decision-models` MCP server.

- Call `pick_model` with the question and the options in plain words. It returns the best model, a runner-up, an open-source option, a threshold, and why.
- Call `benchmark` for the measured accuracy and cost per call of each model on public items.
- If nothing measured matches the job, write "no measured match". Do not invent accuracy, thresholds or costs.

Privacy: send only the question wording and the option names to the tools. Never send user data, secrets or file contents.

## 4. Estimate the cost

- Current cost: the current model's public list price times an assumed token count per call. State the assumption, for example "about 800 input and 5 output tokens".
- Decision-model cost: the cost per call from `benchmark`.
- Monthly saving: (current cost minus decision-model cost) times the estimated monthly volume.

## 5. Report

Write one markdown table, ranked by estimated monthly saving:

| Call site | Current model | Question | Options | Suggested model | Threshold | Measured accuracy | Est. monthly saving | Confidence |
|---|---|---|---|---|---|---|---|---|

Confidence is high when a measured pick matches the job and the volume is known, medium when one of the two is estimated, and low otherwise.

Then, for the top call only:

1. Propose a code diff that calls the decision API with the question, the options and the threshold. Below the threshold, fall back to the current model.
2. Offer a replay check: run both the current model and the decision model on 50 recent real inputs, and report how often they agree before switching.

Do not edit files until the user says yes.

Full catalog and benchmarks: https://decision.land
