import { PRODUCTS, productById } from '../public/js/core/catalog.js';
import { makeContext, evaluate } from '../public/js/core/engine.js';
import { ASSEMBLIES, evalAssembly } from '../public/js/core/assembly.js';
import { FAMILIES } from '../public/js/core/families.js';
let bad = 0;
for (const asm of ASSEMBLIES) { const prod = productById(asm.prod);
  for (const m of prod.models) { const ctx = makeContext(prod.id, m.id, { parts: {} });
    const r = evalAssembly(asm, { s: ctx.s, evOf: (id) => { const d = ctx.design(id); return evaluate(ctx.part(id).fam, d.params, ctx.req(id), d.mat); }, reqOf: (id) => ctx.req(id), qtyOf: (id) => ctx.part(id).qty, nameOf: (id) => ctx.part(id).name, famOf: (id) => ctx.part(id).fam });
    const fails = r.checks.filter((c) => !c.pass);
    const nan = r.items.some((it) => [...it.p, ...it.c].some((v) => !Number.isFinite(v)));
    console.log(asm.id.padEnd(12), m.id.padEnd(7), 'items', String(r.items.length).padStart(3), 'mass', r.mass.toFixed(0).padStart(6), 'checks', r.checks.length, 'fail', fails.length, nan ? 'NaN!' : '', fails.map((c) => `${c.name} [${typeof c.value === 'number' ? c.value.toFixed(2) : c.value} ${c.op} ${c.limit}]`).join(' | '));
    if (fails.length || nan) bad++; } }
console.log('assemblies with problems', bad);
