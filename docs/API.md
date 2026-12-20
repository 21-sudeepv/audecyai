# API

## GET /api/health
`{ ok: boolean, provider: "anthropic"|"openai"|null, model: string|null }`

## POST /api/agent
Request: `{ system: string (≤6000), messages: [{role, content}] (last 6, each ≤60000), max_tokens: 200..2400 }`
Response: `{ text: string, model: string }`
Errors: 403 origin not allowed, 413 too large, 429 rate limited, 502 provider error, 503 not configured.

Every agent replies with one JSON object. The browser validates it against the engine before use:
parameters are clamped to ranges, interfaces cannot change, a design step that breaks a passing design is
rejected, reuse of a design that fails a check is downgraded to modify, part numbers must exist.
