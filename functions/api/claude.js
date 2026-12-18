// Passes the design agents' requests to Claude. The key stays here, in the ANTHROPIC_API_KEY secret.
const TOOLS = new Set(["set_requirements", "ask_engineer", "similar_designs", "recommend_route", "check_design", "submit_design", "verdict", "add_risks"]);
const START = "You are part of an engineering design team.";
const out = (body, status = 200) => new Response(JSON.stringify(body), {status, headers: {"content-type": "application/json", "cache-control": "no-store"}});

export async function onRequestPost({request, env}) {
  if (!env.ANTHROPIC_API_KEY) return out({error: "The AI agents are not set up yet. Use Enter numbers for now."}, 503);
  const here = new URL(request.url).host, from = request.headers.get("origin");
  if (from && new URL(from).host !== here) return out({error: "Not allowed"}, 403);
  if (+(request.headers.get("content-length") || 0) > 300000) return out({error: "Request too large"}, 413);
  let b; try { b = await request.json(); } catch { return out({error: "Bad request"}, 400); }
  const {messages, tools} = b || {};
  const ok = Array.isArray(messages) && messages.length >= 1 && messages.length <= 30 && Array.isArray(tools) && tools.length >= 1 && tools.length <= 6
    && tools.every(t => t && TOOLS.has(t.name) && typeof t.input_schema === "object") && messages[0].role === "user" && typeof messages[0].content === "string" && messages[0].content.startsWith(START);
  if (!ok) return out({error: "Bad request"}, 400);

  // Daily limits, per visitor and for the whole site. Each design uses about 15 to 25 calls.
  if (env.LIMITS) {
    const day = new Date().toISOString().slice(0, 10), ip = request.headers.get("cf-connecting-ip") || "unknown";
    const k1 = `ip:${day}:${ip}`, k2 = `all:${day}`, [a, c] = await Promise.all([env.LIMITS.get(k1), env.LIMITS.get(k2)]);
    if (+a >= +(env.PER_VISITOR_DAY || 150)) return out({error: "You have reached today's limit for the AI agents. Use Enter numbers, or come back tomorrow."}, 429);
    if (+c >= +(env.PER_SITE_DAY || 3000)) return out({error: "The AI agents are busy today. Use Enter numbers, or come back tomorrow."}, 429);
    await Promise.all([env.LIMITS.put(k1, String(+a + 1), {expirationTtl: 172800}), env.LIMITS.put(k2, String(+c + 1), {expirationTtl: 172800})]);
  }

  const r = await fetch("https://api.anthropic.com/v1/messages", {method: "POST",
    headers: {"x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json"},
    body: JSON.stringify({model: env.MODEL || "claude-sonnet-5-5", max_tokens: 1500, messages, tools})});
  if (!r.ok) { console.log("anthropic", r.status, (await r.text()).slice(0, 300)); return out({error: r.status === 429 || r.status === 529 ? "The AI service is busy. Please try again in a minute." : "The AI service did not answer. Please try again."}, 502); }
  const d = await r.json();
  return out({content: d.content, stop_reason: d.stop_reason});
}
export const onRequest = () => out({error: "Use POST"}, 405);
