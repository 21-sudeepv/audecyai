import { makeContext, evaluate, fam } from '../public/js/core/engine.js';
import { makeDrawing } from '../public/js/core/drawing.js';
import { writeFileSync } from 'fs';
const list = (process.argv[2]||'excavator/AX200/boompin').split(',');
for (const it of list) { const [p,m,id]=it.split('/'); const ctx=makeContext(p,m,{parts:{}}); const pt=ctx.part(id); const r=ctx.req(id); const d=ctx.design(id); const ev=evaluate(pt.fam,d.params,r,d.mat); const f=fam(pt.fam);
 const dr=makeDrawing({solids:ev.solids,params:ev.params,fits:f.fits(ev.params),notes:f.notes(ev.params,ev.mat),title:pt.name,pn:'AX-TEST-001',matName:ev.mat.name,ht:ev.mat.ht,mass:ev.mass,product:'Excavator',sub:pt.subName,date:'20 Dec 2026'});
 writeFileSync(`/tmp/dr/${id}.svg`, dr.svg); console.log(id, dr.scaleLabel); }
