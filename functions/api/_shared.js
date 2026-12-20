// Shared helpers for the agent API. The API key lives only in the Pages project's
// environment variables (ANTHROPIC_API_KEY or OPENAI_API_KEY), never in the browser.
export const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
export function provider(env) {
  const p = (env.AGENT_PROVIDER || (env.ANTHROPIC_API_KEY ? 'anthropic' : env.OPENAI_API_KEY ? 'openai' : '')).toLowerCase();
  const model = env.AGENT_MODEL || env.MODEL || (p === 'openai' ? 'gpt-5' : 'claude-sonnet-5-5');
  return { p, model, ok: (p === 'anthropic' && !!env.ANTHROPIC_API_KEY) || (p === 'openai' && !!env.OPENAI_API_KEY) };
}
