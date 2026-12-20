import { productById } from '../public/js/core/catalog.js';
import { ASSEMBLIES, resolveAssembly } from '../public/js/core/assembly.js';
let bad = 0;
for (const asm of ASSEMBLIES) for (const m of productById(asm.prod).models) {
  const ps = { spec: {}, parts: {} }; const { log, res } = resolveAssembly(asm, asm.prod, m.id, ps);
  const f = res.checks.filter((c) => !c.pass); if (f.length) bad++;
  console.log(asm.id.padEnd(12), m.id.padEnd(7), 'fixes', log.filter((x) => x.kind === 'fix').length, 'resized', log.filter((x) => x.kind === 'part' && x.round).length, f.length ? 'FAIL ' + f.map((c) => c.name + ' ' + (+c.value).toFixed(2) + c.op + c.limit).join(' | ') : 'ok', log.filter((x) => x.kind === 'fix').map((x) => x.msg).join(' ; ').slice(0, 200));
}
console.log('unresolved', bad);
