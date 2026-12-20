import { PRODUCTS, allParts, modelSpec } from '../public/js/core/catalog.js';
import { makeContext, solve, evaluate, fam } from '../public/js/core/engine.js';
let n=0, bad=0; const rows=[];
for (const prod of PRODUCTS) for (const m of prod.models) {
  const ctx = makeContext(prod.id, m.id, { parts: {} });
  for (const pt of ctx.parts) { if (!pt.fam) continue; n++;
    const r = ctx.req(pt.id); const mk = pt.mat || fam(pt.fam).mat;
    const sol = solve(pt.fam, r, mk); const ev = evaluate(pt.fam, sol.params, r, mk);
    const ok = ev.pass && ev.mass>0 && ev.solids.length;
    if (!ok) { bad++; rows.push(`FAIL ${m.id} ${pt.id} (${pt.fam}) it=${sol.iterations} stuck=${(sol.stuck||[]).join(',')} ${ev.checks.filter(c=>!c.pass).map(c=>c.id+':'+(+c.value).toFixed(2)+' vs '+c.limit).join('; ')} params=${JSON.stringify(ev.params)}`); }
    else if (process.argv[2]==='v') rows.push(`ok ${m.id} ${pt.id} ${ev.mass.toFixed(2)}kg ${JSON.stringify(ev.params)}`);
  }
}
console.log(rows.join('\n')); console.log(`parts ${n}, failing ${bad}`);
