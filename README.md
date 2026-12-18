# designagent.audecyai.com

The Audecy design agents website. Static page in `public/`, plus one Cloudflare Pages Function, `functions/api/claude.js`, that passes the agents' requests to Claude.

* The API key lives only in the Cloudflare secret `ANTHROPIC_API_KEY`. It is never in this repository or in the page.
* Daily limits per visitor and for the whole site are set in `wrangler.toml` and counted in the KV namespace `designagent-limits`.
* Set a monthly spending limit in the Anthropic console as well.
* `MODEL` (optional variable) picks the Claude model. Default `claude-sonnet-5-5`.

Built from the designcore project with `python3 build.py --site`.
