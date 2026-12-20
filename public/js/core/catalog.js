// Industries, products, models and their part trees.
// Each part's req(s, L) turns the product specification s into loads for that part.
// L(partId, param) reads a designed parameter from another part of the same product,
// so interfaces carry through (bush bore follows the pin, gear bore follows the shaft).
const g = 9.81;
const cr = Math.cbrt;

export const INDUSTRIES = [
  { id: 'construction', name: 'Construction and mining', blurb: 'Excavators, loaders, dozers' },
  { id: 'automotive', name: 'Automotive', blurb: 'Trucks, buses, light commercial vehicles' },
  { id: 'agriculture', name: 'Agriculture', blurb: 'Tractors, implements, harvesters' },
  { id: 'fluid', name: 'Fluid power and pumps', blurb: 'Hydraulic cylinders, pumps, power packs' },
  { id: 'handling', name: 'Material handling', blurb: 'Conveyors, cranes, hoists' },
  { id: 'elevators', name: 'Elevators', blurb: 'Traction lifts, escalators' },
  { id: 'aero', name: 'Aerospace and drones', blurb: 'UAV airframes, payload systems' },
  { id: 'energy', name: 'Energy and power', blurb: 'Wind turbines, drivetrains' },
  { id: 'rail', name: 'Railways', blurb: 'Bogies, wheelsets, rolling stock' },
];

const spec = (k, l, u) => ({ k, l, u });

export const PRODUCTS = [
  // ------------------------------------------------------------------ excavator
  {
    id: 'excavator', ind: 'construction', name: 'Hydraulic crawler excavator', code: 'AX',
    desc: 'Tracked excavator with mono boom, arm and bucket, three main cylinders, swing drive and undercarriage.',
    spec: [spec('W', 'Operating weight', 't'), spec('bucket', 'Bucket capacity', 'm³'), spec('P', 'Main relief pressure', 'bar'), spec('kW', 'Engine power', 'kW'), spec('Fb', 'Bucket breakout force', 'kN'), spec('Lboom', 'Boom length', 'mm'), spec('Larm', 'Arm length', 'mm'), spec('pitch', 'Track link pitch', 'mm'), spec('Lt', 'Track length on ground', 'mm'), spec('gauge', 'Link assembly width', 'mm'), spec('gp', 'Ground pressure limit', 'kPa'), spec('vol', 'Annual volume', 'units')],
    models: [
      { id: 'AX140', name: 'AX140, 14 t class', v: { W: 14, bucket: 0.6, P: 343, kW: 75, Fb: 95, Lboom: 4600, Larm: 2500, pitch: 171, Lt: 2750, gauge: 180, gp: 50, vol: 600 } },
      { id: 'AX200', name: 'AX200, 20 t class', v: { W: 20.5, bucket: 0.9, P: 343, kW: 110, Fb: 138, Lboom: 5700, Larm: 2900, pitch: 190, Lt: 3370, gauge: 200, gp: 50, vol: 900 } },
      { id: 'AX300', name: 'AX300, 30 t class', v: { W: 30, bucket: 1.4, P: 350, kW: 170, Fb: 200, Lboom: 6250, Larm: 3200, pitch: 203, Lt: 3850, gauge: 230, gp: 55, vol: 300 } },
    ],
    subs: [
      { id: 'front', name: 'Boom and arm', parts: [
        { id: 'boom', name: 'Boom, box section', fam: 'beam', qty: 1, req: (s) => ({ F: 0.9 * s.Fb, L: s.Lboom, V: 1.6 * s.Fb, ss: 0, dr: 120, sf: 2 }) },
        { id: 'arm', name: 'Arm (stick), box section', fam: 'beam', qty: 1, req: (s) => ({ F: 1.0 * s.Fb, L: s.Larm, V: 1.4 * s.Fb, ss: 0, dr: 120, sf: 2 }) },
        { id: 'boompin', name: 'Boom foot pin', fam: 'pin', qty: 1, req: (s) => { const k = cr(s.W / 20); return { F: 2.6 * s.Fb, w: Math.round(300 * k), boss: Math.round(70 * k), pa: 90, sf: 2 }; } },
        { id: 'boombush', name: 'Boom foot bush', fam: 'bush', qty: 2, req: (s, L) => ({ F: 1.3 * s.Fb, d: L('boompin', 'd'), n: 3, sf: 1 }) },
        { id: 'armpin', name: 'Boom to arm pin', fam: 'pin', qty: 1, req: (s) => { const k = cr(s.W / 20); return { F: 2.0 * s.Fb, w: Math.round(250 * k), boss: Math.round(60 * k), pa: 90, sf: 2 }; } },
        { id: 'bucketpin', name: 'Bucket hinge pin', fam: 'pin', qty: 2, req: (s) => { const k = cr(s.W / 20); return { F: 1.3 * s.Fb, w: Math.round(260 * k), boss: Math.round(55 * k), pa: 90, sf: 2 }; } },
        { id: 'hlink', name: 'Bucket H link', fam: 'link', qty: 1, req: (s, L) => ({ F: 1.4 * s.Fb, c: Math.round(520 * cr(s.W / 20)), d1: L('bucketpin', 'd'), d2: L('bucketpin', 'd'), comp: 1, pa: 120, sf: 2 }) },
        { id: 'sidelink', name: 'Arm side link (pair)', fam: 'link', qty: 2, req: (s, L) => ({ F: 0.6 * s.Fb, c: Math.round(560 * cr(s.W / 20)), d1: L('bucketpin', 'd'), d2: L('bucketpin', 'd'), comp: 1, pa: 120, sf: 2 }) },
      ] },
      { id: 'cyl', name: 'Hydraulic cylinders', parts: [
        { id: 'bmbar', name: 'Boom cylinder barrel', fam: 'barrel', qty: 2, req: (s) => ({ F: 2.7 * s.Fb, P: s.P, stroke: Math.round(0.23 * s.Lboom / 10) * 10, sf: 2.5 }) },
        { id: 'bmrod', name: 'Boom cylinder rod', fam: 'rod', qty: 2, req: (s, L) => { const st = Math.round(0.23 * s.Lboom / 10) * 10, D = L('bmbar', 'D'); return { F: 2.7 * s.Fb, Lb: Math.round(1.6 * st + 0.6 * D + 300), K: 1, stroke: st, D, sfb: 3, sf: 2 }; } },
        { id: 'bmpis', name: 'Boom cylinder piston', fam: 'piston', qty: 2, req: (s, L) => ({ D: L('bmbar', 'D'), F: 2.7 * s.Fb, d: L('bmrod', 'd'), sf: 2 }) },
        { id: 'bmgl', name: 'Boom cylinder gland', fam: 'gland', qty: 2, req: (s, L) => ({ D: L('bmbar', 'D'), d: L('bmrod', 'd'), P: s.P, tw: L('bmbar', 't'), sf: 2.5 }) },
        { id: 'arbar', name: 'Arm cylinder barrel', fam: 'barrel', qty: 1, req: (s) => ({ F: 3.0 * s.Fb, P: s.P, stroke: Math.round(0.52 * s.Larm / 10) * 10, sf: 2.5 }) },
        { id: 'arrod', name: 'Arm cylinder rod', fam: 'rod', qty: 1, req: (s, L) => { const st = Math.round(0.52 * s.Larm / 10) * 10, D = L('arbar', 'D'); return { F: 3.0 * s.Fb, Lb: Math.round(1.6 * st + 0.6 * D + 300), K: 1, stroke: st, D, sfb: 3, sf: 2 }; } },
        { id: 'bkbar', name: 'Bucket cylinder barrel', fam: 'barrel', qty: 1, req: (s) => ({ F: 2.1 * s.Fb, P: s.P, stroke: Math.round(0.36 * s.Larm / 10) * 10, sf: 2.5 }) },
        { id: 'bkrod', name: 'Bucket cylinder rod', fam: 'rod', qty: 1, req: (s, L) => { const st = Math.round(0.36 * s.Larm / 10) * 10, D = L('bkbar', 'D'); return { F: 2.1 * s.Fb, Lb: Math.round(1.6 * st + 0.6 * D + 300), K: 1, stroke: st, D, sfb: 3, sf: 2 }; } },
        { id: 'sealkit', name: 'Cylinder seal kits', buy: 'Seal kit per cylinder: rod seal, buffer, wiper, piston seal, wear rings. From seal maker catalogue.', qty: 4 },
      ] },
      { id: 'under', name: 'Undercarriage', parts: [
        { id: 'shoe', name: 'Track shoe', fam: 'shoe', qty: 90, req: (s) => ({ Wm: s.W, Lt: s.Lt, gp: s.gp, p: s.pitch, gauge: s.gauge, sf: 1.5 }) },
        { id: 'idlershaft', name: 'Front idler shaft', fam: 'shaft', qty: 2, req: (s) => { const k = cr(s.W / 20), F = 1.0 * s.W * g, span = 280 * k; return { T: 0, M: (F * span) / 4, n: 30, Lspan: span, Ltot: Math.round(460 * k), sf: 2 }; } },
        { id: 'rollershaft', name: 'Track roller shaft', fam: 'shaft', qty: 14, req: (s) => { const k = cr(s.W / 20), F = (s.W * g * 1.8) / 14, span = 220 * k; return { T: 0, M: (F * span) / 4, n: 60, Lspan: span, Ltot: Math.round(340 * k), sf: 2 }; } },
        { id: 'rollerbush', name: 'Track roller bush', fam: 'bush', qty: 28, req: (s, L) => ({ F: (s.W * g * 1.8) / 28, d: L('rollershaft', 'dj'), n: 60, sf: 1 }) },
        { id: 'recoil', name: 'Track recoil spring', fam: 'spring', qty: 2, req: (s) => ({ F: 0.6 * s.W * g, k: Math.round((0.6 * s.W * g * 1000) / 110), sf: 1 }) },
        { id: 'travel', name: 'Travel motor and final drive', buy: 'Bought out travel motor with planetary final drive.', qty: 2 },
      ] },
      { id: 'swing', name: 'Swing drive', parts: [
        { id: 'swingpinion', name: 'Swing pinion', fam: 'gear', qty: 1, req: (s, L) => ({ T: 450 * s.W, n: 60, u: 6.5, z0: 17, bore: L('swingshaft', 'de'), sf: 1.5, sfh: 1.1 }) },
        { id: 'swingshaft', name: 'Swing drive output shaft', fam: 'shaft', qty: 1, req: (s) => { const k = cr(s.W / 20); return { T: 450 * s.W, M: 135 * s.W, n: 60, Lspan: Math.round(260 * k), Ltot: Math.round(440 * k), sf: 2 }; } },
        { id: 'slew', name: 'Slewing ring', buy: 'Single row ball slewing ring with internal gear, ground raceway.', qty: 1 },
      ] },
      { id: 'attach', name: 'Bucket and ground engaging tools', parts: [
        { id: 'bucket', name: 'Rock bucket', fam: 'bucket', qty: 1, req: (s, L) => ({ V: s.bucket, Wb: Math.round((1250 * cr(s.bucket)) / 10) * 10, F: s.Fb, d: L('bucketpin', 'd'), sf: 1.5 }) },
        { id: 'tooth', name: 'Bucket tooth', fam: 'tooth', qty: 5, req: (s) => ({ F: 0.5 * s.Fb, wv: Math.round(260 * s.W / 20), mmax: Math.round(14 * Math.pow(s.W / 20, 0.8)), sf: 1.5 }) },
        { id: 'edge', name: 'Bucket cutting edge', fam: 'plate', qty: 1, mat: 'HARDOX', req: (s) => { const k = cr(s.W / 20); return { F: 0.4 * s.Fb, span: Math.round(450 * k), W0: Math.round(250 * k / 10) * 10, hc: 0, wear: 6, dr: 200, sf: 1.5 }; } },
      ] },
      { id: 'frame', name: 'Upper frame and mounts', parts: [
        { id: 'cwbracket', name: 'Counterweight bracket', fam: 'bracket', qty: 2, req: (s) => ({ F: 0.18 * s.W * g, h: Math.round(180 * cr(s.W / 20)), ho: 33, sf: 2.5 }) },
        { id: 'engbracket', name: 'Engine mount bracket', fam: 'bracket', qty: 4, req: (s) => ({ F: (s.kW * 4.5 * g * 3) / 4 / 1000, h: 110, ho: 17, sf: 2.5 }) },
        { id: 'fueltank', name: 'Fuel tank', fam: 'tank', qty: 1, mat: 'CRCA', req: (s) => ({ V: Math.round(20 * s.W / 10) * 10, P: 0.3, tmin: 2.5, Dmax: 800, sf: 2 }) },
        { id: 'engine', name: 'Engine and pump group', buy: 'Bought out diesel engine with main hydraulic pump.', qty: 1 },
      ] },
    ],
  },
  // ------------------------------------------------------------------ truck
  {
    id: 'truck', ind: 'automotive', name: 'Commercial truck', code: 'CT',
    desc: 'Ladder frame truck: gearbox, propeller shaft, front axle and steering, rear axle, brakes and mounts.',
    spec: [spec('GVW', 'Gross vehicle weight', 't'), spec('Te', 'Engine torque', 'N·m'), spec('ig1', 'First gear ratio', ''), spec('i0', 'Axle ratio', ''), spec('Rw', 'Tyre rolling radius', 'mm'), spec('vmax', 'Top speed', 'km/h'), spec('Fa', 'Front axle load', 't'), spec('Ra', 'Rear axle load', 't'), spec('track', 'Front track', 'mm'), spec('Lw', 'Wheelbase', 'mm'), spec('vol', 'Annual volume', 'units')],
    models: [
      { id: 'CT35', name: 'CT35, 3.5 t GVW light truck', v: { GVW: 3.5, Te: 300, ig1: 5.0, i0: 4.1, Rw: 330, vmax: 110, Fa: 1.5, Ra: 2.3, track: 1450, Lw: 2600, vol: 12000 } },
      { id: 'CT12', name: 'CT12, 12 t GVW medium truck', v: { GVW: 12, Te: 650, ig1: 6.6, i0: 5.3, Rw: 440, vmax: 90, Fa: 4.2, Ra: 8.0, track: 1850, Lw: 3900, vol: 8000 } },
      { id: 'CT28', name: 'CT28, 28 t GVW heavy truck', v: { GVW: 28, Te: 1300, ig1: 9.0, i0: 4.9, Rw: 520, vmax: 80, Fa: 7.0, Ra: 10.5, track: 2000, Lw: 5200, vol: 3000 } },
    ],
    subs: [
      { id: 'gearbox', name: 'Gearbox', parts: [
        { id: 'mainshaft', name: 'Gearbox main shaft', fam: 'shaft', qty: 1, req: (s) => { const k = cr(s.GVW / 12); return { T: s.Te * s.ig1, M: 0.35 * s.Te * s.ig1, n: Math.round(3000 / s.ig1), Lspan: Math.round(300 * k), Ltot: Math.round(440 * k), sf: 1.8 }; } },
        { id: 'gear1', name: 'First speed gear', fam: 'gear', qty: 1, req: (s, L) => ({ T: s.Te * s.ig1, n: Math.round(3000 / s.ig1), u: 2.8, z0: 42, bore: L('mainshaft', 'd'), sf: 1.5, sfh: 1.1 }) },
        { id: 'cspinion', name: 'Countershaft first pinion', fam: 'gear', qty: 1, req: (s) => ({ T: (s.Te * s.ig1) / 2.8, n: Math.round((3000 / s.ig1) * 2.8), u: 2.8, z0: 17, bore: Math.round(35 * cr(s.GVW / 12)), sf: 1.5, sfh: 1.1 }) },
        { id: 'clutchspring', name: 'Clutch pressure spring', fam: 'spring', qty: 9, req: (s) => { const F = (s.Te * 1.3) / (0.3 * 2 * 0.12 * cr(s.GVW / 12)) / 9 / 1000; return { F, k: Math.round((F * 1000) / 9), sf: 1 }; } },
      ] },
      { id: 'driveline', name: 'Driveline and rear axle', parts: [
        { id: 'propshaft', name: 'Propeller shaft tube', fam: 'shaft', qty: 1, mat: 'EN8', req: (s) => { const k = cr(s.GVW / 12); return { T: s.Te * s.ig1, M: 0, n: Math.round((s.vmax / 3.6 / (s.Rw / 1000)) * (60 / (2 * Math.PI)) * s.i0), Lspan: Math.round(1300 * k), Ltot: Math.round(1300 * k), twist: 4, boreRatio: 0.82, kt: 1.3, nokey: 1, sf: 1.6 }; } },
        { id: 'halfshaft', name: 'Rear axle half shaft', fam: 'shaft', qty: 2, req: (s) => { const k = cr(s.GVW / 12); return { T: Math.min((s.Te * s.ig1 * s.i0) / 2, (s.Ra * 1000 * g * 0.8 * s.Rw) / 2000), M: 0, n: 0, Lspan: Math.round(750 * k), Ltot: Math.round(850 * k), twist: 10, kt: 1.6, nokey: 1, sf: 1.5 }; } },
        { id: 'diffgear', name: 'Differential and crown wheel', buy: 'Bought out hypoid set and differential.', qty: 1 },
      ] },
      { id: 'front', name: 'Front axle and steering', parts: [
        { id: 'kingpin', name: 'King pin', fam: 'pin', qty: 2, req: (s) => { const k = cr(s.GVW / 12); return { F: (s.Fa * 1000 * g * 2.5) / 2 / 1000, w: Math.round(70 * k), boss: Math.round(50 * k), pa: 35, sf: 2 }; } },
        { id: 'kpbush', name: 'King pin bush', fam: 'bush', qty: 4, mat: 'BRONZE', req: (s, L) => ({ F: (s.Fa * 1000 * g * 2.5) / 4 / 1000, d: L('kingpin', 'd'), n: 5, sf: 1 }) },
        { id: 'tierod', name: 'Steering tie rod', fam: 'rod', qty: 1, mat: 'EN19', req: (s) => ({ F: (s.Fa * 1000 * g * 0.5) / 1000, Lb: s.track - 250, K: 1, stroke: 0, D: 0, sfb: 3, sf: 2 }) },
        { id: 'steerarm', name: 'Steering arm', fam: 'link', qty: 2, req: (s) => { const k = cr(s.GVW / 12); return { F: (s.Fa * 1000 * g * 0.5) / 1000, c: Math.round(220 * k), d1: Math.round(24 * k), d2: Math.round(32 * k), comp: 1, pa: 120, sf: 2 }; } },
        { id: 'fhub', name: 'Front wheel hub', fam: 'hub', qty: 2, mat: 'SG500', req: (s) => ({ T: ((s.Fa * 1000) / 2) * g * 0.8 * (s.Rw / 1000), Fr: ((s.Fa * 1000) / 2) * g * 1.5 / 1000, bore: Math.round(55 * cr(s.GVW / 12)), keyed: 0, sf: 1.8 }) },
        { id: 'fdisc', name: 'Front brake disc', fam: 'disc', qty: 2, req: (s) => ({ E: (0.5 * s.GVW * 1000 * Math.pow(s.vmax / 3.6, 2) * 0.6) / 2 / 1000, T: ((s.Fa * 1000) / 2) * g * 0.8 * (s.Rw / 1000), pad: Math.round(55 * cr(s.GVW / 12)), dT: 160, bore: Math.round(80 * cr(s.GVW / 12)), sf: 1.5 }) },
        { id: 'caliper', name: 'Brake caliper', buy: 'Bought out floating caliper or air disc brake.', qty: 2 },
      ] },
      { id: 'chassis', name: 'Chassis and mounts', parts: [
        { id: 'siderail', name: 'Chassis side rail', fam: 'rail', qty: 2, req: (s) => ({ F: 0.5 * s.GVW * g * 0.85, L: Math.round((1.62 * s.Lw) / 50) * 50, span: s.Lw, kd: 2.5, dr: 500, sf: 1.5 }) },
        { id: 'crossmember', name: 'Frame cross member', fam: 'beam', qty: 5, req: (s, L) => ({ F: (s.GVW * 1000 * g * 0.15) / 1000, L: 862 - 2 * L('siderail', 't'), V: (s.GVW * 1000 * g * 0.1) / 1000, ss: 1, dr: 400, sf: 2 }) },
        { id: 'hanger', name: 'Leaf spring hanger bracket', fam: 'bracket', qty: 4, req: (s) => ({ F: (s.Ra * 1000 * g * 2.5) / 4 / 1000, h: Math.round(90 * cr(s.GVW / 12)), ho: Math.round(24 * cr(s.GVW / 12)), sf: 2 }) },
        { id: 'engmount', name: 'Engine mount bracket', fam: 'bracket', qty: 4, req: (s) => ({ F: (s.Te * 0.55 * g * 3) / 4 / 1000, h: 120, ho: 17, sf: 2.5 }) },
        { id: 'tank', name: 'Fuel tank', fam: 'tank', qty: 1, mat: 'CRCA', req: (s) => ({ V: Math.round(60 * Math.pow(s.GVW, 0.6) / 10) * 10, P: 0.3, tmin: 1.2, Dmax: 450 + 100 * Math.round(s.GVW / 12), sf: 2 }) },
        { id: 'engine', name: 'Engine', buy: 'Bought out diesel engine, BS VI.', qty: 1 },
      ] },
    ],
  },
  // ------------------------------------------------------------------ tractor
  {
    id: 'tractor', ind: 'agriculture', name: 'Agricultural tractor', code: 'TR',
    desc: 'Two wheel drive tractor: three point linkage with lift cylinder, PTO, rear axle and final drive, steering and front axle.',
    spec: [spec('hp', 'Engine power', 'hp'), spec('PTO', 'PTO power', 'kW'), spec('W', 'Tractor mass', 'kg'), spec('lift', 'Lift capacity at link ends', 'kg'), spec('P', 'Hydraulic pressure', 'bar'), spec('Rw', 'Rear tyre radius', 'mm'), spec('vol', 'Annual volume', 'units')],
    models: [
      { id: 'TR35', name: 'TR35, 35 hp utility', v: { hp: 35, PTO: 22, W: 1800, lift: 1200, P: 180, Rw: 620, vol: 30000 } },
      { id: 'TR50', name: 'TR50, 50 hp general purpose', v: { hp: 50, PTO: 32, W: 2300, lift: 1800, P: 190, Rw: 700, vol: 40000 } },
      { id: 'TR75', name: 'TR75, 75 hp heavy duty', v: { hp: 75, PTO: 48, W: 3200, lift: 2600, P: 200, Rw: 780, vol: 15000 } },
    ],
    subs: [
      { id: 'linkage', name: 'Three point linkage and lift', parts: [
        { id: 'lowerlink', name: 'Lower link', fam: 'link', qty: 2, req: (s) => { const cat = s.hp < 40 ? 22 : s.hp <= 90 ? 28 : 37; return { F: (s.lift * g * 1.6) / 2 / 1000, c: Math.round(800 * cr(s.hp / 50)), d1: cat + 4, d2: cat, comp: 1, pa: 120, sf: 2 }; } },
        { id: 'toplink', name: 'Top link screw', fam: 'rod', qty: 1, mat: 'EN8', req: (s) => ({ F: (s.lift * g * 1.2) / 1000, Lb: 620, K: 1, stroke: 0, D: 0, sfb: 3, sf: 2 }) },
        { id: 'liftarm', name: 'Lift arm', fam: 'link', qty: 2, req: (s) => { const k = cr(s.hp / 50); return { F: (s.lift * g * 2.2) / 2 / 1000, c: Math.round(260 * k), d1: Math.round(45 * k), d2: Math.round(22 * k), comp: 0, pa: 120, sf: 2 }; } },
        { id: 'liftbar', name: 'Lift cylinder barrel', fam: 'barrel', qty: 1, req: (s) => ({ F: (s.lift * g * 4.5) / 1000, P: s.P, stroke: Math.round(140 * cr(s.hp / 50)), sf: 2.5 }) },
        { id: 'liftrod', name: 'Lift cylinder rod', fam: 'rod', qty: 1, req: (s, L) => { const st = Math.round(140 * cr(s.hp / 50)), D = L('liftbar', 'D'); return { F: (s.lift * g * 4.5) / 1000, Lb: 2 * st + 120, K: 1, stroke: st, D, sfb: 3.5, sf: 2 }; } },
        { id: 'liftpis', name: 'Lift cylinder piston', fam: 'piston', qty: 1, req: (s, L) => ({ D: L('liftbar', 'D'), F: (s.lift * g * 4.5) / 1000, d: L('liftrod', 'd'), sf: 2 }) },
        { id: 'hitchpin', name: 'Hitch pin', fam: 'pin', qty: 2, req: (s) => ({ F: (s.lift * g * 1.6) / 2 / 1000, w: 25, boss: 22, pa: 100, sf: 2 }) },
        { id: 'drawbar', name: 'Drawbar', fam: 'plate', qty: 1, req: (s) => ({ F: (0.6 * s.W * g) / 1000, span: 260, W0: Math.round(90 * cr(s.hp / 50) / 5) * 5, hc: 32, wear: 0, dr: 200, sf: 2 }) },
      ] },
      { id: 'trans', name: 'Transmission and rear axle', parts: [
        { id: 'ptoshaft', name: 'PTO shaft', fam: 'shaft', qty: 1, req: (s) => ({ T: (s.PTO * 9550) / 540, M: (0.15 * s.PTO * 9550) / 540, n: 540, Lspan: 350, Ltot: 500, sf: 2 }) },
        { id: 'axleshaft', name: 'Rear axle shaft', fam: 'shaft', qty: 2, req: (s) => { const k = cr(s.hp / 50); const T = (s.W * 0.7 * g * 0.75 * s.Rw) / 2 / 1000; return { T, M: (s.W * 0.65 * g * 1.5) / 2 * 0.15, n: 40, Lspan: Math.round(600 * k), Ltot: Math.round(900 * k), twist: 6, kt: 1.6, nokey: 1, sf: 1.8 }; } },
        { id: 'bullgear', name: 'Final drive bull gear', fam: 'gear', qty: 2, req: (s, L) => ({ T: (s.W * 0.7 * g * 0.75 * s.Rw) / 2 / 1000, n: 40, u: 5.5, z0: 94, bore: L('axleshaft', 'de'), sf: 1.5, sfh: 1.1 }) },
        { id: 'fdpinion', name: 'Final drive pinion', fam: 'gear', qty: 2, req: (s) => ({ T: (s.W * 0.7 * g * 0.75 * s.Rw) / 2 / 1000 / 5.5, n: 220, u: 5.5, z0: 17, bore: Math.round(40 * cr(s.hp / 50)), sf: 1.5, sfh: 1.1 }) },
        { id: 'rhub', name: 'Rear wheel hub', fam: 'hub', qty: 2, req: (s, L) => ({ T: (s.W * 0.7 * g * 0.75 * s.Rw) / 2 / 1000, Fr: (s.W * 0.65 * g * 1.5) / 2 / 1000, bore: L('axleshaft', 'de'), keyed: 1, sf: 1.8 }) },
        { id: 'wetdisc', name: 'Wet brake disc', fam: 'disc', qty: 2, mat: 'ST52', req: (s) => ({ E: (0.5 * s.W * Math.pow(30 / 3.6, 2)) / 2 / 1000, T: (s.W * 0.7 * g * 0.75 * s.Rw) / 2 / 1000 / 5.5, pad: Math.round(35 * cr(s.hp / 50)), dT: 120, bore: Math.round(40 * cr(s.hp / 50)), sf: 1.5 }) },
      ] },
      { id: 'steer', name: 'Steering and front axle', parts: [
        { id: 'stbar', name: 'Steering cylinder barrel', fam: 'barrel', qty: 1, req: (s) => ({ F: (s.W * g * 0.55) / 1000, P: 140, stroke: Math.round(200 * cr(s.hp / 50)), sf: 2.5 }) },
        { id: 'strod', name: 'Steering cylinder rod', fam: 'rod', qty: 1, req: (s, L) => { const st = Math.round(200 * cr(s.hp / 50)), D = L('stbar', 'D'); return { F: (s.W * g * 0.55) / 1000, Lb: 2 * st + 150, K: 1, stroke: st, D, sfb: 3.5, sf: 2 }; } },
        { id: 'pivotpin', name: 'Front axle pivot pin', fam: 'pin', qty: 1, req: (s) => { const k = cr(s.hp / 50); return { F: (s.W * 0.45 * g * 2.5) / 1000, w: Math.round(120 * k), boss: Math.round(50 * k), pa: 35, sf: 2 }; } },
        { id: 'pivotbush', name: 'Front axle pivot bush', fam: 'bush', qty: 2, mat: 'BRONZE', req: (s, L) => ({ F: (s.W * 0.45 * g * 2.5) / 2 / 1000, d: L('pivotpin', 'd'), n: 2, sf: 1 }) },
      ] },
      { id: 'platform', name: 'Platform and protection', parts: [
        { id: 'tank', name: 'Fuel tank', fam: 'tank', qty: 1, req: (s) => ({ V: Math.round(45 * Math.pow(s.hp / 35, 0.9)), P: 0.2, tmin: 4, Dmax: 450, sf: 2 }) },
        { id: 'ropsbracket', name: 'ROPS mounting bracket', fam: 'bracket', qty: 2, req: (s) => ({ F: (s.W * g * 1.2) / 2 / 1000, h: 150, ho: 26, sf: 1.5 }) },
        { id: 'engine', name: 'Engine and clutch', buy: 'Bought out diesel engine with dual clutch.', qty: 1 },
      ] },
    ],
  },
  // ------------------------------------------------------------------ hydraulic cylinder
  {
    id: 'cylinder', ind: 'fluid', name: 'Welded hydraulic cylinder', code: 'HC',
    desc: 'Double acting welded cylinder with clevis ends, as built for agriculture, loaders and excavators.',
    spec: [spec('F', 'Push force', 'kN'), spec('P', 'Working pressure', 'bar'), spec('stroke', 'Stroke', 'mm'), spec('closed', 'Closed length allowance', 'mm'), spec('vol', 'Annual volume', 'units')],
    models: [
      { id: 'HC25', name: 'HC25, agri tipping 25 kN', v: { F: 25, P: 160, stroke: 250, closed: 200, vol: 20000 } },
      { id: 'HC90', name: 'HC90, loader 90 kN', v: { F: 90, P: 210, stroke: 450, closed: 260, vol: 8000 } },
      { id: 'HC400', name: 'HC400, excavator boom 400 kN', v: { F: 400, P: 300, stroke: 1250, closed: 450, vol: 1500 } },
    ],
    subs: [
      { id: 'body', name: 'Cylinder body', parts: [
        { id: 'barrel', name: 'Barrel with welded base', fam: 'barrel', qty: 1, req: (s) => ({ F: s.F, P: s.P, stroke: s.stroke, sf: 2.5 }) },
        { id: 'rod', name: 'Piston rod', fam: 'rod', qty: 1, req: (s, L) => { const D = L('barrel', 'D'); return { F: s.F, Lb: Math.round(1.6 * s.stroke + s.closed), K: 1, stroke: s.stroke, D, sfb: 3, sf: 2 }; } },
        { id: 'piston', name: 'Piston', fam: 'piston', qty: 1, req: (s, L) => ({ D: L('barrel', 'D'), F: s.F, d: L('rod', 'd'), sf: 2 }) },
        { id: 'gland', name: 'Gland', fam: 'gland', qty: 1, req: (s, L) => ({ D: L('barrel', 'D'), d: L('rod', 'd'), P: s.P, tw: L('barrel', 't'), sf: 2.5 }) },
        { id: 'seals', name: 'Seal kit', buy: 'Rod seal, buffer seal, wiper, piston seal, wear rings, O rings.', qty: 1 },
      ] },
      { id: 'mount', name: 'Mountings', parts: [
        { id: 'rodpin', name: 'Rod end pin', fam: 'pin', qty: 1, req: (s) => ({ F: s.F, w: Math.round(Math.max(25, 0.75 * Math.sqrt((4 * s.F * 1000) / (Math.PI * s.P / 10)))), boss: Math.round(Math.max(15, 0.3 * Math.sqrt((4 * s.F * 1000) / (Math.PI * s.P / 10)))), pa: 100, sf: 2 }) },
        { id: 'basepin', name: 'Base end pin', fam: 'pin', qty: 1, req: (s) => ({ F: s.F, w: Math.round(Math.max(25, 0.75 * Math.sqrt((4 * s.F * 1000) / (Math.PI * s.P / 10)))), boss: Math.round(Math.max(15, 0.3 * Math.sqrt((4 * s.F * 1000) / (Math.PI * s.P / 10)))), pa: 100, sf: 2 }) },
        { id: 'rodbush', name: 'Rod eye bush', fam: 'bush', qty: 1, req: (s, L) => ({ F: s.F, d: L('rodpin', 'd'), n: 5, sf: 1 }) },
        { id: 'basebush', name: 'Base eye bush', fam: 'bush', qty: 1, req: (s, L) => ({ F: s.F, d: L('basepin', 'd'), n: 5, sf: 1 }) },
      ] },
    ],
  },
  // ------------------------------------------------------------------ centrifugal pump
  {
    id: 'pump', ind: 'fluid', name: 'End suction centrifugal pump', code: 'CP',
    desc: 'Back pull out end suction pump with closed impeller, bearing housing, coupling and base plate.',
    spec: [spec('Q', 'Flow', 'm³/h'), spec('H', 'Head', 'm'), spec('n', 'Speed', 'rpm'), spec('eta', 'Expected efficiency', ''), spec('vol', 'Annual volume', 'units')],
    models: [
      { id: 'CP50', name: 'CP50, 50 m³/h at 32 m, 2900 rpm', v: { Q: 50, H: 32, n: 2900, eta: 0.7, vol: 3000 } },
      { id: 'CP150', name: 'CP150, 150 m³/h at 45 m, 1450 rpm', v: { Q: 150, H: 45, n: 1450, eta: 0.76, vol: 1500 } },
      { id: 'CP400', name: 'CP400, 400 m³/h at 60 m, 1450 rpm', v: { Q: 400, H: 60, n: 1450, eta: 0.8, vol: 400 } },
    ],
    subs: [
      { id: 'rotor', name: 'Rotating assembly', parts: [
        { id: 'impeller', name: 'Impeller', fam: 'impeller', qty: 1, req: (s, L) => ({ Q: s.Q, H: s.H, n: s.n, bore: Math.round(L('shaft', 'dj') * 0.8) }) },
        { id: 'shaft', name: 'Pump shaft', fam: 'shaft', qty: 1, mat: 'EN24', req: (s) => { const P = (1000 * g * (s.Q / 3600) * s.H) / s.eta / 1000; const k = cr(P / 15); const T = (9550 * P) / s.n; return { T, M: 0.8 * T + 60 * k, n: s.n, Lspan: Math.round(170 * k), Ltot: Math.round(430 * k), sf: 2.2 }; } },
        { id: 'coupling', name: 'Coupling hub', fam: 'hub', qty: 2, req: (s, L) => { const P = (1000 * g * (s.Q / 3600) * s.H) / s.eta / 1000; return { T: (9550 * P) / s.n, Fr: 0, bore: L('shaft', 'de'), keyed: 1, sf: 2.5 }; } },
        { id: 'sealspring', name: 'Mechanical seal spring', fam: 'spring', qty: 1, mat: 'SS304', req: (s, L) => ({ F: 0.08 + 0.002 * L('shaft', 'dj'), k: 12, sf: 1 }) },
      ] },
      { id: 'casing', name: 'Casing and bearing frame', parts: [
        { id: 'bhousing', name: 'Bearing housing', fam: 'housing', qty: 2, req: (s, L) => { const P = (1000 * g * (s.Q / 3600) * s.H) / s.eta / 1000; return { Fr: 1 + 0.18 * P, n: s.n, ds: L('shaft', 'dj'), life: 25000, sf: 2 }; } },
        { id: 'cover', name: 'Casing cover', fam: 'flange', qty: 1, mat: 'GG25', req: (s, L) => { const D2 = L('impeller', 'D2'); const p = (1000 * g * s.H * 1.5) / 1e6; return { F: (p * Math.PI * (D2 + 60) ** 2) / 4 / 1000, Di: L('shaft', 'dj') + 30, sf: 2.5 }; } },
        { id: 'volute', name: 'Volute casing', buy: 'Cast from pattern by foundry partner, machined in house.', qty: 1 },
        { id: 'mseal', name: 'Mechanical seal cartridge', buy: 'Bought out cartridge seal.', qty: 1 },
      ] },
      { id: 'base', name: 'Base and drive', parts: [
        { id: 'baseplate', name: 'Base plate', fam: 'plate', qty: 1, mat: 'E250', req: (s) => { const P = (1000 * g * (s.Q / 3600) * s.H) / s.eta / 1000; const k = cr(P / 15); return { F: ((P * 9 + 80) * g * 2) / 1000, span: Math.round(650 * k), W0: Math.round(380 * k / 10) * 10, hc: 0, wear: 0, dr: 1000, sf: 2 }; } },
        { id: 'motor', name: 'Electric motor', buy: 'IE3 induction motor, foot mounted.', qty: 1 },
      ] },
    ],
  },
  // ------------------------------------------------------------------ conveyor
  {
    id: 'conveyor', ind: 'handling', name: 'Troughed belt conveyor', code: 'BC',
    desc: 'Belt conveyor with head drive, gearbox, tail pulley, screw take up, troughed idlers and stringers.',
    spec: [spec('B', 'Belt width', 'mm'), spec('C', 'Capacity', 't/h'), spec('v', 'Belt speed', 'm/s'), spec('Lc', 'Conveyor length', 'm'), spec('H', 'Lift', 'm'), spec('vol', 'Annual volume', 'units')],
    models: [
      { id: 'BC650', name: 'BC650, 650 mm belt, 300 t/h', v: { B: 650, C: 300, v: 1.6, Lc: 60, H: 8, vol: 80 } },
      { id: 'BC1000', name: 'BC1000, 1000 mm belt, 900 t/h', v: { B: 1000, C: 900, v: 2.5, Lc: 120, H: 15, vol: 40 } },
      { id: 'BC1400', name: 'BC1400, 1400 mm belt, 2000 t/h', v: { B: 1400, C: 2000, v: 3.15, Lc: 200, H: 20, vol: 15 } },
    ],
    subs: [
      { id: 'head', name: 'Head drive', parts: [
        { id: 'drivepulley', name: 'Drive pulley', fam: 'roller', qty: 1, req: (s) => { const c = conv(s); return { F: (2.2 * c.Te) / 1000, T: (c.Te * c.Dmin) / 2000, Lf: s.B + 150, Dmin: c.Dmin, sf: 2 }; } },
        { id: 'pbhousing', name: 'Pulley bearing housing', fam: 'housing', qty: 2, req: (s, L) => { const c = conv(s); return { Fr: (1.1 * c.Te) / 1000, n: Math.round((s.v * 60000) / (Math.PI * c.Dmin)), ds: L('drivepulley', 'ds'), life: 50000, sf: 2 }; } },
        { id: 'outgear', name: 'Gearbox output gear', fam: 'gear', qty: 1, req: (s, L) => { const c = conv(s); return { T: (c.Te * c.Dmin) / 2000, n: Math.round((s.v * 60000) / (Math.PI * c.Dmin)), u: 4, z0: 80, bore: L('drivepulley', 'ds'), sf: 1.5, sfh: 1.1 }; } },
        { id: 'pinion', name: 'Gearbox pinion', fam: 'gear', qty: 1, req: (s) => { const c = conv(s); return { T: (c.Te * c.Dmin) / 2000 / 4, n: Math.round((4 * s.v * 60000) / (Math.PI * c.Dmin)), u: 4, z0: 20, bore: Math.round(40 * cr(c.P / 30)), sf: 1.5, sfh: 1.1 }; } },
        { id: 'coupling', name: 'Motor coupling hub', fam: 'hub', qty: 2, req: (s) => { const c = conv(s); return { T: (9550 * c.P) / 1480, Fr: 0, bore: Math.round(38 * cr(c.P / 30)), keyed: 1, sf: 2.5 }; } },
        { id: 'drivebase', name: 'Drive base plate', fam: 'plate', qty: 1, req: (s) => { const c = conv(s); return { F: (c.P * 15 * g * 2) / 1000, span: Math.round(700 * cr(c.P / 30)), W0: Math.round(450 * cr(c.P / 30) / 10) * 10, hc: 0, wear: 0, dr: 800, sf: 2 }; } },
        { id: 'motor', name: 'Motor and gearbox housing', buy: 'Bought out motor and cast gearbox housing.', qty: 1 },
      ] },
      { id: 'tail', name: 'Tail and take up', parts: [
        { id: 'tailpulley', name: 'Tail pulley', fam: 'roller', qty: 1, req: (s) => { const c = conv(s); return { F: (1.2 * c.Te) / 1000, T: 0, Lf: s.B + 150, Dmin: Math.round(c.Dmin * 0.8), sf: 2 }; } },
        { id: 'takeup', name: 'Take up screw', fam: 'rod', qty: 2, mat: 'EN8', req: (s) => { const c = conv(s); return { F: (0.6 * c.Te) / 1000, Lb: 900, K: 2, stroke: 0, D: 0, sfb: 3, sf: 2 }; } },
      ] },
      { id: 'carry', name: 'Carry side', parts: [
        { id: 'idler', name: 'Carry idler roller', fam: 'roller', qty: 150, req: (s) => { const c = conv(s); return { F: (0.65 * (c.q + c.qb) * 1.2 * g) / 1000, T: 0, Lf: Math.round(s.B / 3 + 20), Dmin: s.B <= 650 ? 89 : s.B <= 1000 ? 108 : 133, sf: 2 }; } },
        { id: 'idlerbracket', name: 'Idler frame bracket', fam: 'bracket', qty: 100, req: (s) => { const c = conv(s); return { F: ((c.q + c.qb) * 1.2 * g * 1.5) / 2 / 1000, h: 100, ho: 22, sf: 2 }; } },
        { id: 'stringer', name: 'Stringer, box section', fam: 'beam', qty: 40, req: (s) => { const c = conv(s); const w = ((c.q + 2 * c.qb + 25) * g) / 2; return { F: (w * 3) / 2 / 1000, L: 3000, V: (w * 3) / 2 / 1000, ss: 1, dr: 360, sf: 2 }; } },
        { id: 'belt', name: 'Conveyor belt', buy: 'EP fabric belt, M24 cover grade.', qty: 1 },
      ] },
    ],
  },
  // ------------------------------------------------------------------ elevator
  {
    id: 'elevator', ind: 'elevators', name: 'Machine room less traction elevator', code: 'EL',
    desc: 'Passenger lift with gearless machine, 2:1 roping, car frame, counterweight and safety components.',
    spec: [spec('Q', 'Rated load', 'kg'), spec('v', 'Rated speed', 'm/s'), spec('Pm', 'Car mass', 'kg'), spec('nr', 'Number of ropes', ''), spec('dr', 'Rope diameter', 'mm'), spec('travel', 'Travel', 'm'), spec('vol', 'Annual volume', 'units')],
    models: [
      { id: 'EL630', name: 'EL630, 8 passenger, 1.0 m/s', v: { Q: 630, v: 1.0, Pm: 750, nr: 5, dr: 8, travel: 30, vol: 1500 } },
      { id: 'EL1000', name: 'EL1000, 13 passenger, 1.6 m/s', v: { Q: 1000, v: 1.6, Pm: 1100, nr: 6, dr: 10, travel: 60, vol: 900 } },
      { id: 'EL1600', name: 'EL1600, 21 passenger, 2.5 m/s', v: { Q: 1600, v: 2.5, Pm: 1600, nr: 7, dr: 12, travel: 90, vol: 300 } },
    ],
    subs: [
      { id: 'machine', name: 'Traction machine', parts: [
        { id: 'sheave', name: 'Traction sheave', fam: 'sheave', qty: 1, req: (s, L) => ({ dr: s.dr, nr: s.nr, T1: elv(s).T1, v: 2 * s.v, ratio: 40, bore: L('mshaft', 'd'), sf: 2 }) },
        { id: 'mshaft', name: 'Machine shaft', fam: 'shaft', qty: 1, mat: 'EN24', req: (s) => { const e = elv(s), k = cr(s.Q / 1000); const D = 40 * s.dr; return { T: (0.5 * s.Q * g * (D / 2000)) / 2 * 1.5, M: (e.Fr * 1000 * 320 * k) / 4 / 1000, n: Math.round((2 * s.v * 60000) / (Math.PI * D)), Lspan: Math.round(320 * k), Ltot: Math.round(520 * k), sf: 3 }; } },
        { id: 'brakedisc', name: 'Machine brake disc', fam: 'disc', qty: 1, mat: 'SG500', req: (s, L) => { const e = elv(s); return { E: e.Estop, T: 2.5 * (0.5 * s.Q * g * (20 * s.dr / 1000)) / 2, pad: Math.round(45 * cr(s.Q / 1000)), dT: 120, bore: L('mshaft', 'de'), sf: 2 }; } },
        { id: 'bedplate', name: 'Machine bedplate', fam: 'plate', qty: 1, req: (s) => { const e = elv(s), k = cr(s.Q / 1000); return { F: e.Fr + 3, span: Math.round(600 * k), W0: Math.round(400 * k / 10) * 10, hc: 0, wear: 0, dr: 1000, sf: 3 }; } },
        { id: 'motor', name: 'Gearless PM motor and drive', buy: 'Permanent magnet synchronous motor with encoder and VVVF drive.', qty: 1 },
      ] },
      { id: 'car', name: 'Car frame and suspension', parts: [
        { id: 'crosshead', name: 'Car crosshead beam', fam: 'beam', qty: 1, req: (s) => ({ F: ((s.Pm + s.Q) * g * 1.25) / 1000, L: Math.round(1300 * cr(s.Q / 1000) / 10) * 10, V: ((s.Pm + s.Q) * g * 1.25) / 2000, ss: 1, dr: 1000, sf: 3 }) },
        { id: 'carsheave', name: 'Car diverter sheave', fam: 'sheave', qty: 2, req: (s) => ({ dr: s.dr, nr: s.nr, T1: elv(s).T1, v: s.v, ratio: 40, bore: Math.round(50 * cr(s.Q / 1000)), sf: 2 }) },
        { id: 'guideshoe', name: 'Guide shoe bracket', fam: 'bracket', qty: 4, req: (s) => ({ F: (0.12 * (s.Pm + s.Q) * g) / 1000, h: 80, ho: 13, sf: 3 }) },
        { id: 'hitchspring', name: 'Rope hitch spring', fam: 'spring', qty: 12, req: (s) => ({ F: elv(s).T1, k: 60, sf: 1 }) },
        { id: 'buffer', name: 'Car spring buffer', fam: 'spring', qty: 1, when: (s) => s.v <= 1.0, req: (s) => { const F = (2.5 * (s.Pm + s.Q) * g) / 1000, st = Math.max(65, 135 * s.v * s.v); return { F, k: Math.round((F * 1000) / st), sf: 1 }; } },
        { id: 'oilbuffer', name: 'Car oil buffer', buy: 'Type tested oil buffer, stroke to EN 81-20 for rated speed.', qty: 1, when: (s) => s.v > 1.0 },
        { id: 'safety', name: 'Safety gear', buy: 'Progressive safety gear, type tested.', qty: 1 },
      ] },
      { id: 'cw', name: 'Counterweight and governor', parts: [
        { id: 'cwupright', name: 'Counterweight frame upright', fam: 'beam', qty: 2, mat: 'E250', req: (s) => ({ F: ((s.Pm + 0.5 * s.Q) * g * 0.12) / 1000, L: 2400, V: ((s.Pm + 0.5 * s.Q) * g * 0.1) / 1000, ss: 1, dr: 500, sf: 2 }) },
        { id: 'govsheave', name: 'Overspeed governor sheave', fam: 'sheave', qty: 1, req: (s) => ({ dr: 6, nr: 1, T1: 0.6, v: 1.15 * s.v, ratio: 30, bore: 20, sf: 2 }) },
      ] },
    ],
  },
  // ------------------------------------------------------------------ spray drone
  {
    id: 'drone', ind: 'aero', name: 'Agricultural spraying drone', code: 'AG',
    desc: 'Multirotor spraying UAV with folding carbon arms, spray tank, boom and landing gear.',
    spec: [spec('MTOW', 'Take off mass', 'kg'), spec('tank', 'Tank capacity', 'L'), spec('arms', 'Number of arms', ''), spec('Larm', 'Arm length', 'mm'), spec('rpm', 'Hover rotor speed', 'rpm'), spec('mtip', 'Motor, prop and ESC mass', 'kg'), spec('vol', 'Annual volume', 'units')],
    models: [
      { id: 'AG10', name: 'AG10, 10 L quad', v: { MTOW: 26, tank: 10, arms: 4, Larm: 560, rpm: 3600, mtip: 0.9, vol: 2000 } },
      { id: 'AG16', name: 'AG16, 16 L hexa', v: { MTOW: 40, tank: 16, arms: 6, Larm: 650, rpm: 3300, mtip: 1.1, vol: 1200 } },
      { id: 'AG30', name: 'AG30, 30 L octo', v: { MTOW: 67, tank: 30, arms: 8, Larm: 800, rpm: 2900, mtip: 1.5, vol: 500 } },
    ],
    subs: [
      { id: 'airframe', name: 'Airframe', parts: [
        { id: 'arm', name: 'Folding arm tube', fam: 'tube', qty: 8, req: (s) => ({ F: (2 * s.MTOW * g) / s.arms, L: s.Larm, mtip: s.mtip, rpm: s.rpm, dmax: 2, sf: 2 }) },
        { id: 'leg', name: 'Landing gear leg', fam: 'tube', qty: 4, req: (s) => ({ F: (3 * s.MTOW * g * 0.35) / 4, L: Math.round(420 * cr(s.MTOW / 40)), mtip: 0, rpm: 0, dmax: 3, sf: 2 }) },
        { id: 'centreplate', name: 'Centre frame plate', fam: 'plate', qty: 2, mat: 'CFRP', req: (s) => { const k = cr(s.MTOW / 40); return { F: (s.MTOW * g * 2.5) / 2 / 1000, span: Math.round(300 * k), W0: Math.round(300 * k / 5) * 5, hc: 0, wear: 0, dr: 150, sf: 2 }; } },
        { id: 'motormount', name: 'Motor mount plate', fam: 'plate', qty: 8, mat: 'AL6061', req: (s) => ({ F: (2 * (2 * s.MTOW * g) / s.arms) / 1000, span: 50, W0: 60, hc: 12, wear: 0, dr: 300, sf: 2 }) },
        { id: 'hingepin', name: 'Arm fold hinge pin', fam: 'pin', qty: 8, mat: 'SS304', req: (s) => ({ F: (((2 * s.MTOW * g) / s.arms) * s.Larm) / 30 / 1000, w: 14, boss: 9, pa: 60, sf: 2 }) },
        { id: 'hingebush', name: 'Hinge bush', fam: 'bush', qty: 16, mat: 'PA66', req: (s, L) => ({ F: (((2 * s.MTOW * g) / s.arms) * s.Larm) / 30 / 2 / 1000, d: L('hingepin', 'd'), n: 0, sf: 1 }) },
        { id: 'prophub', name: 'Propeller hub adapter', fam: 'hub', qty: 8, mat: 'AL7075', req: (s) => ({ T: ((2 * s.MTOW * g) / s.arms) * 0.045, Fr: 0.05, bore: 12, keyed: 0, sf: 2.5 }) },
      ] },
      { id: 'spray', name: 'Spray system', parts: [
        { id: 'tank', name: 'Spray tank', fam: 'tank', qty: 1, req: (s) => ({ V: s.tank, P: 0.2, tmin: 2.5, Dmax: Math.round(300 * cr(s.tank / 16) / 5) * 5, sf: 2 }) },
        { id: 'boom', name: 'Spray boom tube', fam: 'tube', qty: 2, req: (s) => ({ F: 15, L: Math.round(600 * cr(s.MTOW / 40)), mtip: 0.3, rpm: 0, dmax: 3, sf: 2 }) },
        { id: 'pumpnoz', name: 'Pump and nozzles', buy: 'Brushless diaphragm pump and pressure nozzles.', qty: 1 },
      ] },
      { id: 'avionics', name: 'Power and avionics', parts: [
        { id: 'battbracket', name: 'Battery tray bracket', fam: 'bracket', qty: 2, mat: 'AL6061', req: (s) => ({ F: (s.MTOW * 0.3 * g * 3) / 2 / 1000, h: 60, ho: 9, sf: 2 }) },
        { id: 'motors', name: 'Motors, props, ESC', buy: 'Bought out propulsion set matched to thrust.', qty: 8 },
        { id: 'fc', name: 'Flight controller and RTK', buy: 'Bought out.', qty: 1 },
      ] },
    ],
  },
  // ------------------------------------------------------------------ EOT crane
  {
    id: 'crane', ind: 'handling', name: 'Double girder EOT crane', code: 'EC',
    desc: 'Electric overhead travelling crane: two box girders on end carriages with flanged wheels, and a crab with rope drum, hoist gear, brake and hook block.',
    spec: [spec('SWL', 'Safe working load', 't'), spec('span', 'Span', 'm'), spec('lift', 'Height of lift', 'm'), spec('vh', 'Hoist speed', 'm/min'), spec('vt', 'Long travel speed', 'm/min'), spec('dr', 'Wire rope diameter', 'mm'), spec('vol', 'Annual volume', 'units')],
    models: [
      { id: 'EC5', name: 'EC5, 5 t × 16 m span, M5', v: { SWL: 5, span: 16, lift: 9, vh: 8, vt: 40, dr: 12, vol: 120 } },
      { id: 'EC20', name: 'EC20, 20 t × 22 m span, M5', v: { SWL: 20, span: 22, lift: 12, vh: 5, vt: 32, dr: 18, vol: 60 } },
      { id: 'EC50', name: 'EC50, 50 t × 28 m span, M6', v: { SWL: 50, span: 28, lift: 15, vh: 3, vt: 25, dr: 26, vol: 20 } },
    ],
    subs: [
      { id: 'bridge', name: 'Bridge and long travel', parts: [
        { id: 'girder', name: 'Main girder, box section', fam: 'beam', qty: 2, req: (s) => { const c = crn(s); return { F: ((s.SWL * 1.25 + c.mc) * g) / 2, L: s.span * 1000, V: ((s.SWL * 1.25 + c.mc) * g) / 2, ss: 1, dr: 750, sf: 1.5 }; } },
        { id: 'endcarriage', name: 'End carriage', fam: 'beam', qty: 2, req: (s) => { const c = crn(s); return { F: ((s.SWL + c.mc) * g * 1.25) / 2 + (c.bm * g) / 4, L: c.Lec, V: ((s.SWL + c.mc) * g * 1.25) / 4, ss: 1, dr: 600, sf: 1.5 }; } },
        { id: 'ctwheel', name: 'Long travel wheel', fam: 'wheel', qty: 4, mat: 'EN19', req: (s, L) => { const c = crn(s); return { P: c.P, D0: c.D0, v: s.vt * 0.06, bore: L('ctshaft', 'd'), wr: c.wr, Rc: 600, mu: 0.15, sf: 2 }; } },
        { id: 'ctshaft', name: 'Wheel axle', fam: 'shaft', qty: 4, mat: 'EN19', req: (s) => { const c = crn(s); return { T: c.P * 1000 * 0.03 * (c.D0 / 2000), M: c.P * 1000 * 0.15, n: Math.round(s.vt / ((Math.PI * c.D0) / 1000)), Lspan: 260, Ltot: 460, sf: 2 }; } },
        { id: 'ctdrive', name: 'Long travel geared motor', buy: 'Helical bevel geared motor with brake, VFD controlled.', qty: 2 },
      ] },
      { id: 'crab', name: 'Crab and hoist', parts: [
        { id: 'drum', name: 'Rope drum', fam: 'roller', qty: 1, req: (s) => { const c = crn(s); return { F: 2 * c.T1 * 1.1, T: c.T1 * c.Dd, Lf: c.Lf, Dmin: c.Dd, sf: 2 }; } },
        { id: 'drumhousing', name: 'Drum bearing housing', fam: 'housing', qty: 2, mat: 'SG500', req: (s, L) => { const c = crn(s); return { Fr: 1.1 * c.T1, n: c.nd, ds: L('drum', 'ds'), life: 12500, sf: 2 }; } },
        { id: 'hoistgear', name: 'Hoist final gear', fam: 'gear', qty: 1, req: (s, L) => { const c = crn(s); return { T: c.T1 * c.Dd, n: c.nd, u: 5, z0: 90, bore: L('drum', 'ds'), sf: 1.5, sfh: 1.1 }; } },
        { id: 'hoistbrake', name: 'Hoist brake disc', fam: 'disc', qty: 1, req: (s) => { const c = crn(s); return { E: (0.5 * s.SWL * 1000 * (s.vh / 60) ** 2 + s.SWL * 1000 * g * 0.1) / 1000, T: (2 * c.T1 * c.Dd) / 30, pad: 40, dT: 120, bore: 45, sf: 1.5 }; } },
        { id: 'hooksheave', name: 'Hook block sheave', fam: 'sheave', qty: 2, req: (s, L) => { const c = crn(s); return { dr: s.dr, nr: 1, T1: c.T1, v: (2 * s.vh) / 60, ratio: 20, trac: 0, bore: L('hookpin', 'd'), sf: 2 }; } },
        { id: 'hookpin', name: 'Hook block sheave pin', fam: 'pin', qty: 1, mat: 'EN24', req: (s) => ({ F: s.SWL * g * 1.25, w: Math.round(2 * (2.2 * s.dr + 20)), boss: Math.round(1.2 * s.dr + 20), pa: 60, sf: 2 }) },
        { id: 'crabbeam', name: 'Crab frame beam', fam: 'beam', qty: 2, req: (s) => { const c = crn(s); return { F: ((s.SWL * 1.25 + c.mc) * g) / 2, L: c.gs + 400, V: ((s.SWL * 1.25 + c.mc) * g) / 4, ss: 1, dr: 600, sf: 2 }; } },
        { id: 'hook', name: 'Forged hook with nut and thrust bearing', buy: 'DIN 15401 ramshorn or single hook, proof tested.', qty: 1 },
        { id: 'hoistmotor', name: 'Hoist motor and gearbox', buy: 'Crane duty motor, S4 40%, with helical gearbox.', qty: 1 },
      ] },
    ],
  },
  // ------------------------------------------------------------------ wind turbine
  {
    id: 'wind', ind: 'energy', name: 'Geared wind turbine', code: 'WT',
    desc: 'Three blade upwind turbine: main shaft on two main bearings, rotor hub flange, brake, bedplate and yaw drive.',
    spec: [spec('P', 'Rated power', 'kW'), spec('Dr', 'Rotor diameter', 'm'), spec('nr', 'Rated rotor speed', 'rpm'), spec('H', 'Hub height', 'm'), spec('vr', 'Rated wind speed', 'm/s'), spec('vol', 'Annual volume', 'units')],
    models: [
      { id: 'WT100', name: 'WT100, 100 kW, 21 m rotor', v: { P: 100, Dr: 21, nr: 45, H: 30, vr: 11, vol: 60 } },
      { id: 'WT250', name: 'WT250, 250 kW, 30 m rotor', v: { P: 250, Dr: 30, nr: 35, H: 40, vr: 12, vol: 40 } },
      { id: 'WT500', name: 'WT500, 500 kW, 42 m rotor', v: { P: 500, Dr: 42, nr: 28, H: 50, vr: 12, vol: 25 } },
    ],
    subs: [
      { id: 'drive', name: 'Main shaft and bearings', parts: [
        { id: 'mainshaft', name: 'Main shaft', fam: 'shaft', qty: 1, mat: 'EN24', req: (s) => { const w = wnd(s); return { T: w.T * 1.5, M: (w.mr * g * (w.over / 1000) + w.Ft * 0.05 * s.Dr) * 1000, n: s.nr, Lspan: w.span, Ltot: w.Lsh, nokey: 1, kt: 1.4, sf: 2 }; } },
        { id: 'mainbearing', name: 'Main bearing housing', fam: 'housing', qty: 2, mat: 'SG500', req: (s, L) => { const w = wnd(s); return { Fr: w.mr * g * 1.3 + 0.3 * w.Ft, n: s.nr, ds: L('mainshaft', 'dj'), life: 175000, sf: 2 }; } },
        { id: 'rotorhub', name: 'Rotor hub flange', fam: 'hub', qty: 1, mat: 'SG500', req: (s, L) => { const w = wnd(s); return { T: w.T * 1.5, Fr: w.mr * g, bore: L('mainshaft', 'de'), keyed: 0, sf: 2 }; } },
        { id: 'hssdisc', name: 'High speed shaft brake disc', fam: 'disc', qty: 1, req: (s) => { const w = wnd(s); return { E: (0.5 * w.J * (s.nr * Math.PI / 30) ** 2) / 1000 * 0.3, T: (w.T * 1.5) / (1500 / s.nr), pad: 60, dT: 200, bore: Math.round(60 * Math.cbrt(s.P / 250)), sf: 1.5 }; } },
        { id: 'gearbox', name: 'Planetary gearbox', buy: 'Two stage planetary plus parallel stage, ratio to 1500 rpm.', qty: 1 },
        { id: 'generator', name: 'Generator', buy: '4 pole induction generator, 690 V.', qty: 1 },
      ] },
      { id: 'nacelle', name: 'Nacelle and yaw', parts: [
        { id: 'bedplate', name: 'Nacelle bedplate', fam: 'plate', qty: 1, req: (s) => { const w = wnd(s); return { F: (w.mr + w.mn) * g * 1.25, span: w.span, W0: Math.round((0.035 * s.Dr * 1000) / 10) * 10, hc: 0, wear: 0, dr: 1000, sf: 2 }; } },
        { id: 'yawpinion', name: 'Yaw drive pinion', fam: 'gear', qty: 4, req: (s) => { const w = wnd(s); return { T: (0.1 * w.Ft * (s.Dr / 2) * 1000) / 4 / 10, n: 2, u: 10, z0: 14, bore: 50, sf: 1.5, sfh: 1 }; } },
        { id: 'yawbracket', name: 'Yaw drive bracket', fam: 'bracket', qty: 4, req: (s) => { const w = wnd(s); return { F: ((w.mr + w.mn) * g * 0.1) / 4, h: 220, ho: 40, sf: 2 }; } },
        { id: 'blades', name: 'Rotor blades', buy: 'GFRP blades to IEC 61400-23 test.', qty: 3 },
      ] },
    ],
  },
  // ------------------------------------------------------------------ railway freight bogie
  {
    id: 'bogie', ind: 'rail', name: 'Freight wagon bogie', code: 'RB',
    desc: 'Three piece freight bogie for broad gauge: two wheelsets with axle boxes, side frames, bolster, load springs, centre pivot and brake beams.',
    spec: [spec('A', 'Axle load', 't'), spec('D0', 'Wheel diameter', 'mm'), spec('v', 'Maximum speed', 'km/h'), spec('gauge', 'Track gauge', 'mm'), spec('wb', 'Bogie wheelbase', 'mm'), spec('vol', 'Annual volume', 'units')],
    models: [
      { id: 'RB16', name: 'RB16, 16.3 t axle load, 75 km/h', v: { A: 16.3, D0: 840, v: 75, gauge: 1676, wb: 2000, vol: 900 } },
      { id: 'RB22', name: 'RB22, 22.9 t axle load, 100 km/h', v: { A: 22.9, D0: 840, v: 100, gauge: 1676, wb: 2000, vol: 2400 } },
      { id: 'RB25', name: 'RB25, 25 t axle load, 100 km/h', v: { A: 25, D0: 915, v: 100, gauge: 1676, wb: 2200, vol: 1200 } },
    ],
    subs: [
      { id: 'wheelset', name: 'Wheelsets', parts: [
        { id: 'axle', name: 'Axle', fam: 'shaft', qty: 2, mat: 'EN19', req: (s) => { const b = bog(s); return { T: 0.3 * b.P * 1000 * (s.D0 / 2000), M: b.P * 1000 * 1.3 * 0.21 + 0.4 * b.P * 1000 * (s.D0 / 2000), n: b.n, Lspan: s.gauge, Ltot: s.gauge + 560, nokey: 1, kt: 1.4, sf: 2 }; } },
        { id: 'wheel', name: 'Wheel', fam: 'wheel', qty: 4, req: (s, L) => { const b = bog(s); return { P: b.P, D0: s.D0, v: s.v, bore: L('axle', 'd'), wr: 135, Rc: 300, mu: 0.3, sf: 2 }; } },
        { id: 'axlebox', name: 'Axle box', fam: 'housing', qty: 4, mat: 'SG500', req: (s, L) => { const b = bog(s); return { Fr: b.P * 1.3, n: b.n, ds: L('axle', 'dj'), life: 15000, sf: 2 }; } },
      ] },
      { id: 'frame', name: 'Frame and suspension', parts: [
        { id: 'sideframe', name: 'Side frame', fam: 'beam', qty: 2, req: (s) => ({ F: s.A * g * 1.3, L: s.wb + 600, V: s.A * g * 0.65, ss: 1, dr: 800, sf: 2 }) },
        { id: 'bolster', name: 'Bolster', fam: 'beam', qty: 1, req: (s) => ({ F: 2 * s.A * g * 1.3, L: s.gauge + 500, V: s.A * g * 1.3, ss: 1, dr: 1000, sf: 2 }) },
        { id: 'loadspring', name: 'Load spring', fam: 'spring', qty: 8, req: (s) => { const F = (2 * s.A * g * 0.9 * 1.25) / 8; return { F, k: Math.round((F * 1000) / 45), sf: 1 }; } },
        { id: 'pivot', name: 'Centre pivot pin', fam: 'pin', qty: 1, req: (s) => ({ F: 2 * s.A * g * 0.25, w: 60, boss: 40, pa: 80, sf: 2 }) },
        { id: 'brakebeam', name: 'Brake beam', fam: 'beam', qty: 2, mat: 'E250', req: (s) => ({ F: 0.15 * s.A * g, L: s.gauge + 200, V: 0.08 * s.A * g, ss: 1, dr: 500, sf: 2 }) },
        { id: 'brakeblock', name: 'Composite brake block', buy: 'K type composite brake blocks to RDSO spec.', qty: 8 },
      ] },
    ],
  },
];

function conv(s) {
  const P = ((s.C * (0.025 * s.Lc + s.H)) / 367 + 0.5) * 1.25;
  const Te = (P * 1000) / s.v; const Dmin = Math.round(400 * Math.pow(s.B / 650, 0.7) / 10) * 10;
  return { P, Te, Dmin, q: s.C / (3.6 * s.v), qb: (15 * s.B) / 1000 };
}
function elv(s) {
  const T1 = ((s.Pm + s.Q) * g * 1.25) / (2 * s.nr) / 1000;
  const cw = s.Pm + 0.5 * s.Q; const Fr = ((s.Pm + s.Q + cw) * g * 1.25) / 2 / 1000;
  const Estop = (0.5 * (s.Pm + 1.25 * s.Q + cw) * Math.pow(1.15 * s.v, 2)) / 1000;
  return { T1, Fr, Estop };
}

function crn(s) {
  const mc = 1.2 + 0.18 * s.SWL, T1 = (s.SWL * g) / (4 * 0.97), gs = 1400 + 40 * s.SWL, Dd = Math.ceil((22 * s.dr) / 10) * 10;
  const nd = Math.round(((2 * s.vh) / ((Math.PI * Dd) / 1000)) * 10) / 10, turns = (s.lift * 1000 * 2) / (Math.PI * Dd) + 3, Lf = Math.round((2 * turns * 1.15 * s.dr + 150) / 10) * 10;
  const bm = 2 * s.span * (0.1 + 0.012 * s.SWL), P = (((s.SWL + mc) * 0.9 + bm / 2) * g) / 2, D0 = s.SWL <= 5 ? 315 : s.SWL <= 25 ? 630 : 800, wr = s.SWL <= 5 ? 80 : s.SWL <= 25 ? 100 : 110;
  return { mc, T1, gs, Dd, nd, turns, Lf, bm, P, D0, wr, Lec: Math.max(2500, Math.round((s.span * 1000) / 6.5 / 100) * 100) };
}
function wnd(s) {
  const A = (Math.PI * s.Dr * s.Dr) / 4, Ft = (0.5 * 1.225 * A * s.vr * s.vr * 0.8) / 1000, mr = 0.0025 * Math.pow(s.Dr, 2.4), mn = 0.4 * Math.pow(s.P, 0.6), T = (s.P * 1000) / ((2 * Math.PI * s.nr) / 60);
  const Lsh = Math.round(0.09 * s.Dr * 1000 / 10) * 10; return { A, Ft, mr, mn, T, Lsh, span: Math.round(0.5 * Lsh), over: Math.round(0.25 * Lsh), J: mr * 1000 * ((0.2 * s.Dr) / 2) ** 2 };
}
function bog(s) { const P = (s.A * g) / 2; return { P, n: Math.round(((s.v / 3.6) / (s.D0 / 2000)) * (60 / (2 * Math.PI))) }; }

export const productById = (id) => PRODUCTS.find((p) => p.id === id);
export const allParts = (prod, s) => prod.subs.flatMap((sub) => sub.parts.filter((pt) => !pt.when || pt.when(s)).map((pt) => ({ ...pt, sub: sub.id, subName: sub.name })));
export const modelSpec = (prod, modelId) => ({ ...(prod.models.find((m) => m.id === modelId) || prod.models[0]).v });
