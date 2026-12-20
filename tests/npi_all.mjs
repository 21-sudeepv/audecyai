import { buildArchive, archiveSearch, decide, dfm, processPlan, shouldCost, dfmea, pfmea, controlPlan } from '../public/js/core/npi.js';
import { PRODUCTS } from '../public/js/core/catalog.js';
import { makeContext, evaluate, fam } from '../public/js/core/engine.js';
const t0=Date.now(); const A = buildArchive(); console.log('archive', A.length, 'records', Date.now()-t0,'ms');
const st={}; for(const r of A) st[r.status]=(st[r.status]||0)+1; console.log(st);
let dec={reuse:0,modify:0,new:0}, gaps=0, n=0, errs=0; const t1=Date.now();
for (const prod of PRODUCTS) for (const m of prod.models) { const ctx=makeContext(prod.id,m.id,{parts:{}});
  for (const pt of ctx.parts) { if(!pt.fam) continue; n++; try{
    const r=ctx.req(pt.id); const d=ctx.design(pt.id); const ev=evaluate(pt.fam,d.params,r,d.mat);
    const c=archiveSearch(pt.fam,r,{...d.params,_mat:d.mat}); dec[decide(c).decision]++;
    const f=dfm(pt.fam,ev,r); const ops=processPlan(pt.fam,ev,r); gaps+=ops.filter(o=>o.gap).length;
    const cost=shouldCost(pt.fam,ev,ops,m.v.vol*pt.qty); dfmea(pt.fam,ev); pfmea(ops); controlPlan(pt.fam,ev,ops);
    if(!(cost.total>0)) throw new Error('cost '+cost.total);
    if (process.argv[2]===pt.id) console.log(pt.id, m.id, JSON.stringify(f), ops.map(o=>o.op+':'+o.min+(o.gap?' GAP '+o.why:'')).join(' | '), Math.round(cost.total), JSON.stringify(c.slice(0,3).map(x=>[x.rec.pn,x.rec.status,x.verdict,x.score.toFixed(2)])));
  }catch(e){errs++; console.log('ERR',m.id,pt.id,e.stack.split('\n').slice(0,3).join(' '));} } }
console.log({n,dec,gaps,errs, ms:Date.now()-t1});
