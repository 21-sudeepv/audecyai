import { PRODUCTS } from '../public/js/core/catalog.js';
import { makeContext, evaluate, fam } from '../public/js/core/engine.js';
import { makeDrawing, toDXF } from '../public/js/core/drawing.js';
import { writeFileSync, mkdirSync } from 'fs';
mkdirSync('/tmp/alldr',{recursive:true}); let n=0;
for (const prod of PRODUCTS) for (const m of prod.models) { const ctx=makeContext(prod.id,m.id,{parts:{}});
 for (const pt of ctx.parts) { if(!pt.fam) continue; const r=ctx.req(pt.id), d=ctx.design(pt.id), ev=evaluate(pt.fam,d.params,r,d.mat), f=fam(pt.fam);
  const dr=makeDrawing({solids:ev.solids,params:ev.params,fits:f.fits(ev.params),notes:f.notes(ev.params,ev.mat),title:pt.name,pn:'X',matName:ev.mat.name,ht:ev.mat.ht,mass:ev.mass,product:prod.name,sub:pt.subName,date:'d',snapshot:'data:image/jpeg;base64,AAAA',logo:'data:image/png;base64,AAAA'});
  toDXF(dr); writeFileSync(`/tmp/alldr/${m.id}_${pt.id}.svg`, dr.svg); n++; } }
console.log('drawings', n);
