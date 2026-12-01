# Multiplayer readback service

The game uses independent, stateless model requests. Behind the Scene sends the player's cue and current working set. Take It Literally sends only the cue: its private rule, demonstrations and five new tests stay in a per-player server session. References, generation seeds, score checks and other players' history are never sent to the model. A stale reply cannot change a later shot.

TIL sessions hold one fixed hidden rule, three demonstrations and the test history. They expire after six hours of inactivity; up to 500 sessions are retained in memory. Restarting the service loses TIL progress. The case ID and attempt number prevent crossed or duplicate commits. A cancelled pending read does not advance the case; if a test finishes just before cancellation arrives, the client reconciles and displays that completed result. BTS continues to store its round locally.

## Local run

Use Node.js 24 or later. Set server-side environment variables, then run:

```sh
node studio-server.cjs
```

Open http://127.0.0.1:8767. On a managed Windows network, `node --use-system-ca studio-server.cjs` uses the operating system's trusted certificate store. Certificate verification remains enabled.

Use `MIDNIGHT_PROVIDER=nebius` with `NEBIUS_API_KEY` and `MIDNIGHT_MODEL=zai-org/GLM-5.3-Flash`. No credential is included in this package. The local launcher and encrypted key are deliberately outside it.

For an independent TIL reader, set `MIDNIGHT_INDUCTION_MODEL` to a model available to your Nebius account. It overrides only induction requests. If Nebius refuses the override with HTTP 403, the reader tries `MIDNIGHT_MODEL` once for that guess. If omitted, both modes use the shared model.

### OpenRouter backup

Set the server secret `OPENROUTER_API_KEY` to enable the backup for TIL and BTS. The default `MIDNIGHT_OPENROUTER_MODEL` is `qwen/qwen3-30b-a3b-instruct-2507`. The backup requires JSON support, excludes Nebius routes, and caps prompt and completion prices at $0.50 and $2 per million tokens respectively.

Nebius remains the first choice. The server gives it up to 11 seconds within the existing request deadline. A billing rejection, throttling, service error, or unusable response can trigger one OpenRouter attempt. A valid unclear answer, an invalid input, or a cancelled request does not trigger a switch. Every upstream attempt counts toward the same hourly limit. The next request can use Nebius again.

OpenRouter credit limits and automatic recharge are account settings. The game can see when a provider rejects a read, but it does not read either account's payment details or configure charges. On Cloudflare, add `OPENROUTER_API_KEY` as a Secret on the `midnight-takes-kiroween` Worker.

Supported adapters:

| Provider | Required server environment |
| --- | --- |
| Nebius Token Factory | `MIDNIGHT_PROVIDER=nebius`, `NEBIUS_API_KEY`, optional `MIDNIGHT_MODEL` |
| Amazon Bedrock Converse | `MIDNIGHT_PROVIDER=bedrock`, `AWS_REGION`, `MIDNIGHT_MODEL`, `AWS_BEARER_TOKEN_BEDROCK` |
| Local Kiro CLI | `MIDNIGHT_PROVIDER=kiro`, optional `MIDNIGHT_KIRO_CLI`, `MIDNIGHT_KIRO_ENGINE`, `MIDNIGHT_MODEL` |

Kiro is a local development option. The installed CLI must support the selected model and engine; account login alone does not prove inference works. The CLI adapter has finite deadlines and kills its owned process tree. Public hosting with this adapter is refused. Nebius and Bedrock are separate services with their own usage charges and limits.

## How Kiro was used

Custom Kiro CLI agents define what a cue can change in each mode. The local CLI uses those profiles directly, and the hosted reader uses the same cue formats. Kiro also reviewed recorded playtests for two tricky cases. When a player says “move the chair halfway back,” the ghost needs the direction of the earlier move and permission to touch only the chair. When a player is close to a match, the price of a tiny correction should sometimes outweigh the gain. Both cases are covered by regression tests. [Reader profiles](.kiro/agents/) · [Cue tests](tests/providers.test.cjs) · [Scoring tests](tests/late-directions.test.cjs) · [Project specification](.kiro/specs/midnight-takes/requirements.md)

## Cloudflare Workers

The Wrangler configuration serves the game assets directly and routes the API through a single SQLite-backed Durable Object. The object keeps TIL rounds and the hourly model-call counter across restarts. Browser sessions are anonymous and signed. BTS rounds stay in the browser. The model adapter is Nebius, and model usage is billed separately from hosting.

Set `NEBIUS_API_KEY` and a random `MIDNIGHT_SESSION_SECRET` of at least 32 characters as Worker secrets. Use `wrangler secret bulk` to set them, then `wrangler deploy` from this directory. The build command copies only game assets into `.wrangler/public`. For local development, supply the secrets as environment variables and run `wrangler dev --var MIDNIGHT_PUBLIC_ORIGIN:http://localhost:8787`.

The Worker allows up to four simultaneous readbacks. It returns a busy response when all slots are occupied, and stops starting model readbacks at 120 per hour. Check provider-side credit limits separately.

The public game address is `https://midnight-takes.pages.dev`. Build the Pages entry with `node cloudflare/build-pages.cjs` and deploy it with `wrangler pages deploy --cwd cloudflare/pages --branch main`. The Pages entry forwards requests through a service binding. Direct Worker routes are disabled, and the game Worker accepts only the configured Pages origin. For another Pages project, set `PUBLIC_ORIGIN` and `MIDNIGHT_PUBLIC_ORIGIN` to the same HTTPS origin, and update the Pages service binding to the deployed Worker name.

## A single public Node server

Use one Node process behind an HTTPS reverse proxy. Example environment, with secrets supplied by the hosting platform rather than committed files:

```sh
MIDNIGHT_PROVIDER=nebius
MIDNIGHT_MODEL=zai-org/GLM-5.3-Flash
MIDNIGHT_ORIGIN=https://your-game.example
MIDNIGHT_BIND=127.0.0.1
MIDNIGHT_PORT=8767
MIDNIGHT_CONCURRENCY=8
MIDNIGHT_MAX_QUEUE=24
MIDNIGHT_QUEUE_MS=15000
MIDNIGHT_TIMEOUT_MS=25000
MIDNIGHT_PLAYER_PER_MINUTE=12
MIDNIGHT_IP_PER_MINUTE=120
MIDNIGHT_HOURLY_CALLS=300
```

Also set `NEBIUS_API_KEY` and `MIDNIGHT_SESSION_SECRET` (a random secret at least 32 characters long). The service refuses an external origin unless HTTPS, an API provider and a session secret are configured. It does not obtain a certificate or publish the website itself.

The proxy must preserve the configured Host and allow at least 45 seconds for readback responses. If the proxy is on the same machine, set `MIDNIGHT_TRUST_PROXY=loopback` and make the proxy **overwrite** `X-Forwarded-For` with the single actual client address. Incoming headers from the public internet must not be passed through unchanged. Without this opt-in, address limits use the direct socket address; a reverse proxy then shares one address bucket across its visitors. Never expose the loopback-trusting backend directly to untrusted local peers. If using a container gateway or multiple proxy hops, leave this option off and enforce address limits at the edge until a specific proxy trust policy is implemented.

The defaults permit eight active requests and 24 waiting requests, not eight total players. Each signed browser session can have only one request active or queued. A full queue returns a retry message. Queued work expires after 15 seconds, running work after 25 seconds. Disconnects cancel queued or running work. The browser also has a total deadline and a Cancel button. The TIL fallback runs only after an explicit HTTP 403 rejection, within the original request's deadline.

Rate limits are per browser session and per network address. The hourly call ceiling includes failed attempts once inference has started, but excludes cache hits and expired queued requests. It is a call ceiling, not an exact currency budget. Nebius replies are capped at 2,560 output tokens for BTS and 1,536 for other modes. Bedrock replies are capped at 512. Set provider-side spend controls too. A new browser session cannot bypass the address bucket, but these controls are not a substitute for authentication or edge abuse protection on a large public service.

Cached decisions last five minutes, are isolated per player, and include the current working state. The cache is capped at 500 entries. Credentials, session signing secrets, prompts and full upstream errors are not exposed by the status endpoint or static file server.

## Scaling beyond one process

This build intentionally supports **one Node instance**. Queue state, rate counters, cache and hourly budget are in memory and reset on restart. Do not run multiple replicas and assume these limits remain global. Before adding replicas:

1. Use the same session signing secret on every instance and put account-based admission at the edge if appropriate.
2. Move admission counters, budget reservations, TIL case sessions and job ownership to a shared store such as Redis.
3. Use a shared bounded queue with cancellation, finite worker leases and idempotent completion. No player should have multiple outstanding jobs across replicas.
4. Tune worker concurrency against measured provider rate limits and latency, not just website visitors.
5. Export aggregated latency, queue depth, errors and provider usage metrics without logging private player text by default.

A useful first estimate: required concurrent calls = arriving readbacks per second × average model response seconds. Eight slots at one second average is approximately eight completions per second before provider and network constraints. It is not a guarantee of throughput or player capacity. The current test suite verifies 20 simulated players and four worker slots with fake inference; live multi-request checks are recorded separately in the project verification notes.

## Validation and remaining limits

Run `node --test` for engine, provider boundaries, same-origin sessions, queue, cancellation, timeout recovery, cache isolation and budget checks. Invalid or unsupported model output never mutates the stage. The model is an interpreter, not the score judge.

BTS scores and rounds live in browser storage; TIL cases are server-owned. This is a playable prototype, not a secure competitive leaderboard. A public BTS leaderboard would need server-issued rounds and server-side score verification. Procedural references use continuous positions and lighting. BTS requests may carry up to three validated previous changes from that player; this context is included in cache identity and never includes the target. The interpreter supports natural descriptions within the stage's available objects and light controls.

Official integration references:
- https://dev.nebius.com/token-factory
- https://docs.aws.amazon.com/bedrock/latest/userguide/api-keys-use.html
- https://kiro.dev/docs/custom-agents/configuration-reference/
