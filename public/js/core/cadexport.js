// Exports for real CAD systems.
//  stepFaceted: STEP AP214 file with one faceted B-rep per solid (opens in Creo, SolidWorks, NX, CATIA as a solid body of planar facets)
//  creosonScript: Python script for CREOSON (creopyson) that opens the family's Creo template part, sets its dimensions,
//                 regenerates, saves under the new part number and exports STEP and the drawing PDF. This is how Creo is driven
//                 in production: template parts with named dimensions, not geometry pushed from outside.
//  familyTable: Creo family table (generic plus one instance per product model), ready to paste into Tools > Family Table.

export function stepFaceted(meshes, meta) {
  // meshes: [{tris: [[ [x,y,z],[x,y,z],[x,y,z] ], ...], name}]
  let id = 0; const L = []; const E = (s) => { id++; L.push(`#${id}=${s};`); return id; };
  const q = (t) => String(t).replace(/'/g, "''").replace(/[^\x20-\x7e]/g, '');
  const ctx = E("APPLICATION_CONTEXT('automotive design')");
  E(`APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2000,#${ctx})`);
  const pc = E(`PRODUCT_CONTEXT('',#${ctx},'mechanical')`);
  const prod = E(`PRODUCT('${q(meta.pn)}','${q(meta.name)}','${q(meta.desc || '')}',(#${pc}))`);
  const pdf = E(`PRODUCT_DEFINITION_FORMATION('','',#${prod})`);
  const pdc = E(`PRODUCT_DEFINITION_CONTEXT('part definition',#${ctx},'design')`);
  const pd = E(`PRODUCT_DEFINITION('design','',#${pdf},#${pdc})`);
  const pds = E(`PRODUCT_DEFINITION_SHAPE('','',#${pd})`);
  const u1 = E('(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(.MILLI.,.METRE.))');
  const u2 = E('(NAMED_UNIT(*)PLANE_ANGLE_UNIT()SI_UNIT($,.RADIAN.))');
  const u3 = E('(NAMED_UNIT(*)SI_UNIT($,.STERADIAN.)SOLID_ANGLE_UNIT())');
  const unc = E(`UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-05),#${u1},'distance_accuracy_value','')`);
  const gctx = E(`(GEOMETRIC_REPRESENTATION_CONTEXT(3)GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((#${unc}))GLOBAL_UNIT_ASSIGNED_CONTEXT((#${u1},#${u2},#${u3}))REPRESENTATION_CONTEXT('',''))`);
  const o = E('CARTESIAN_POINT(\'\',(0.,0.,0.))'), dz = E("DIRECTION('',(0.,0.,1.))"), dx = E("DIRECTION('',(1.,0.,0.))");
  const ax = E(`AXIS2_PLACEMENT_3D('',#${o},#${dz},#${dx})`);
  const f = (v) => { const s = (Math.round(v * 1e4) / 1e4).toString(); return s.includes('.') || s.includes('e') ? s : s + '.'; };
  const breps = [];
  for (const m of meshes) {
    const pmap = new Map(); const pid = (p) => { const k = p.map((v) => v.toFixed(4)).join(','); if (!pmap.has(k)) pmap.set(k, E(`CARTESIAN_POINT('',(${p.map(f).join(',')}))`)); return pmap.get(k); };
    const faces = [];
    for (const [a, b, c] of m.tris) {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      const ar = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx); if (ar < 1e-6) continue;
      const ia = pid(a), ib = pid(b), ic = pid(c); if (ia === ib || ib === ic || ia === ic) continue;
      const lp = E(`POLY_LOOP('',(#${ia},#${ib},#${ic}))`); const fb = E(`FACE_OUTER_BOUND('',#${lp},.T.)`); faces.push(E(`FACE('',(#${fb}))`));
    }
    if (!faces.length) continue;
    const sh = E(`CLOSED_SHELL('',(${faces.map((x) => '#' + x).join(',')}))`); breps.push(E(`FACETED_BREP('${q(m.name || '')}',#${sh})`));
  }
  const rep = E(`FACETED_BREP_SHAPE_REPRESENTATION('${q(meta.pn)}',(${breps.map((x) => '#' + x).join(',')},#${ax}),#${gctx})`);
  E(`SHAPE_DEFINITION_REPRESENTATION(#${pds},#${rep})`);
  const now = new Date().toISOString().slice(0, 19);
  return `ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('Audecy NPI Studio, faceted solid model'),'2;1');\nFILE_NAME('${q(meta.pn)}.step','${now}',('Audecy NPI Studio'),('Audecy AI Technologies'),'Audecy NPI Studio','Audecy NPI Studio','');\nFILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));\nENDSEC;\nDATA;\n${L.join('\n')}\nENDSEC;\nEND-ISO-10303-21;\n`;
}

export const creoName = (k, label) => (label ? label.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 31) : k.toUpperCase());

export function creosonScript(o) {
  // o: {fam, famName, pn, name, params, matName, mass, template}
  const params = Object.entries(o.params).filter(([, v]) => typeof v === 'number');
  return `"""
Audecy NPI Studio: build ${o.pn} (${o.name}) in PTC Creo through CREOSON.

How it works
  Creo is driven from a template part for each part family (${o.template}). The template is a normal Creo part
  whose driving dimensions are named after the parameters below (Tools > Relations, or rename dimensions d0, d1...).
  This script opens the template, sets every dimension, regenerates, saves the part under its new number,
  and exports STEP and the drawing. Windchill check in is left to the engineer.

Needs
  Creo Parametric 7 or later, CREOSON server running (creoson.com), Python 3 with:  pip install creopyson
"""
import creopyson

TEMPLATE_DIR = r"C:\\Audecy\\creo_templates"
OUT_DIR      = r"C:\\Audecy\\npi_out"
TEMPLATE     = "${o.template}"
NEW_NAME     = "${o.pn.toLowerCase()}.prt"

# Driving dimensions from the NPI Studio design (mm). Checks passed in the studio: ${o.checks}
DIMS = {
${params.map(([k, v]) => `    "${creoName(k, (o.defs.find((d) => d.k === k) || {}).l)}": ${v},`).join('\n')}
}
PARAMS = {  # Creo parameters carried to Windchill
    "PART_NUMBER": "${o.pn}",
    "DESCRIPTION": "${o.name.replace(/"/g, '')}",
    "MATERIAL": "${o.matName.replace(/"/g, '')}",
    "MASS_KG_DESIGN": ${o.mass.toFixed(3)},
    "DESIGNED_BY": "Audecy NPI Studio",
}

c = creopyson.Client(ip_adress="localhost", port=9056)
c.connect()
c.creo_cd(TEMPLATE_DIR)
c.file_open(TEMPLATE, display=True)

for name, value in DIMS.items():
    try:
        c.dimension_set(name, value)
    except Exception as e:
        print("Dimension not found in template, skip:", name, e)

for name, value in PARAMS.items():
    c.parameter_set(name, value, type_="DOUBLE" if isinstance(value, float) else "STRING", no_create=False)

c.file_regenerate()
c.file_rename(NEW_NAME)
c.creo_cd(OUT_DIR)
c.file_save()
c.interface_export_file("STEP", dirname=OUT_DIR)
print("Built", NEW_NAME, "in", OUT_DIR)

# Drawing: open the template drawing that references the template, swap the model, export PDF
try:
    drw = TEMPLATE.replace(".prt", ".drw")
    c.file_open(drw, dirname=TEMPLATE_DIR, display=True)
    c.drawing_replace_model(NEW_NAME.replace(".prt", ""), drawing=drw)
    c.interface_export_pdf(file_=drw, dirname=OUT_DIR)
except Exception as e:
    print("Drawing step skipped:", e)
`;
}

export function familyTable(o) {
  // o: {generic, rows:[{instance, params}]}
  const keys = Object.keys(o.rows[0].params).filter((k) => typeof o.rows[0].params[k] === 'number');
  const head = ['Type', 'Instance name', 'Common name', ...keys.map((k) => creoName(k, (o.defs.find((d) => d.k === k) || {}).l))];
  const lines = [head, ['Generic', o.generic.toUpperCase(), o.generic, ...keys.map(() => '*')]];
  for (const r of o.rows) lines.push(['Instance', r.instance.toUpperCase(), r.label, ...keys.map((k) => r.params[k])]);
  return lines.map((l) => l.join(',')).join('\n');
}
