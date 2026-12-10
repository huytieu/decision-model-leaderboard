# Paid API over x402 (design, not deployed)

Agents pay per call in USDC over [x402](https://www.x402.org/) (HTTP 402). Two paid routes on `api.decision.land`:

| Route | Price | Does |
|---|---|---|
| `POST /pick` `{task}` | $0.01 | Best decision model for a task, from the same table as the CLI |
| `POST /arena` `{items, question}` | $0.05 | Live run of every decision model on up to 20 of the caller's items; pick and accuracy per model |
| `GET /stats?day=` | free | Paid calls and unique payers for a day |

## Flow

1. The agent calls a paid route without payment. The Worker answers `402` with `accepts: [paymentRequirements]` (scheme `exact`, network `base`, USDC asset, amount in 6-decimal units, `payTo`).
2. The agent signs a USDC transfer authorization and retries with an `X-PAYMENT` header (base64 JSON).
3. The Worker sends the payload to the facilitator `/verify`. On a valid payment it runs the call. A bad request returns 400 and is not settled, so the caller pays nothing.
4. The Worker calls `/settle`, counts the call, and returns the result with `X-PAYMENT-RESPONSE`.

## Counting

Most x402 volume comes from scripts that loop one wallet. The Worker counts paid calls per day and **unique payer addresses per day**, and keeps each payer's first-seen date. Judge demand by unique payers and repeat payers, never by raw call count.

## What Huy must do before it goes live

- A USDC receiving address on Base: set `PAY_TO` in `wrangler.toml`. Or swap x402 for Stripe's pay-per-use for agents, which needs a Stripe account.
- A Cloudflare account with `decision.land` on it, then `wrangler kv namespace create LEDGER` and paste the id.
- `wrangler secret put OPENROUTER_API_KEY` and `SUBQ_API_KEY`. The `/arena` price covers model cost: 20 items times 4 models costs well under $0.01 at listed prices.
- `wrangler deploy`. Test first with `NETWORK = "base-sepolia"`.

Until `PAY_TO` is set, every paid route answers 503 with a link to the pricing page.
