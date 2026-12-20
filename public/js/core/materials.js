// Material library. Values are typical handbook minimums for design.
// Sy, Su in MPa. E in MPa. rho in kg/m3. cost in Rs per kg of raw stock.
// form: the stock or primary process the grade normally comes in.
export const MATERIALS = {
  EN8:    { name: 'EN8 / C45 normalised', std: 'IS 1570 40C8', Sy: 350, Su: 600, E: 210000, rho: 7850, cost: 85, mach: 0.70, weld: false, form: 'bar', hb: 200, ht: 'Normalised', sF: 200, sH: 550 },
  EN19:   { name: 'EN19 / 42CrMo4 QT', std: 'IS 1570 40Cr4Mo3', Sy: 650, Su: 900, E: 210000, rho: 7850, cost: 140, mach: 0.55, weld: false, form: 'bar', hb: 280, ht: 'Hardened and tempered, 28 to 32 HRC', sF: 350, sH: 1100 },
  EN24:   { name: 'EN24 / 34CrNiMo6 QT', std: 'IS 1570 40Ni6Cr4Mo3', Sy: 750, Su: 1000, E: 210000, rho: 7850, cost: 175, mach: 0.50, weld: false, form: 'bar', hb: 300, ht: 'Hardened and tempered, 30 to 34 HRC', sF: 380, sH: 1150 },
  EN353:  { name: 'EN353 / 20MnCr5 case hardened', std: 'IS 4432 15Ni5Cr4Mo1', Sy: 685, Su: 1000, E: 210000, rho: 7850, cost: 150, mach: 0.60, weld: false, form: 'forging', hb: 600, ht: 'Carburised, case 0.8 to 1.2 mm, 58 to 62 HRC', sF: 500, sH: 1500 },
  CK45:   { name: 'CK45 induction hardened chrome rod', std: 'DIN 17200 CK45', Sy: 420, Su: 650, E: 210000, rho: 7850, cost: 120, mach: 0.65, weld: true, form: 'bar', hb: 560, ht: 'Induction hardened 55 HRC, hard chrome 20 to 25 micron', sF: 220, sH: 700 },
  ST52T:  { name: 'E355 cold drawn honed tube', std: 'EN 10305 E355+SR', Sy: 460, Su: 580, E: 210000, rho: 7850, cost: 140, mach: 0.65, weld: true, form: 'tube', hb: 170, ht: 'Stress relieved', sF: 220, sH: 600 },
  ST52:   { name: 'E350 / S355 structural plate', std: 'IS 2062 E350', Sy: 355, Su: 490, E: 210000, rho: 7850, cost: 72, mach: 0.70, weld: true, form: 'plate', hb: 150, ht: 'As rolled', sF: 180, sH: 500 },
  S500MC: { name: 'S500MC cold forming high strength steel', std: 'EN 10149-2 S500MC', Sy: 500, Su: 580, E: 210000, rho: 7850, cost: 88, mach: 0.6, weld: true, form: 'plate', hb: 180, ht: 'Thermomechanically rolled', sF: 220, sH: 600 },
  R8T:    { name: 'ER8 / R8T wheel steel', std: 'EN 13262 ER8 / IRS R-19', Sy: 540, Su: 860, E: 210000, rho: 7850, cost: 96, mach: 0.5, weld: false, form: 'forging', hb: 250, ht: 'Rim quenched and tempered', sF: 260, sH: 820 },
  E250:   { name: 'E250 / S275 structural plate', std: 'IS 2062 E250', Sy: 250, Su: 410, E: 210000, rho: 7850, cost: 64, mach: 0.75, weld: true, form: 'plate', hb: 130, ht: 'As rolled', sF: 150, sH: 450 },
  HARDOX: { name: 'Wear plate 400 HB', std: 'HB400 class', Sy: 1000, Su: 1250, E: 210000, rho: 7850, cost: 210, mach: 0.25, weld: true, form: 'plate', hb: 400, ht: 'Quenched', sF: 450, sH: 1200 },
  B30:    { name: '30MnB5 boron steel QT', std: 'EN 10083 30MnB5', Sy: 900, Su: 1100, E: 210000, rho: 7850, cost: 120, mach: 0.40, weld: true, form: 'rolled', hb: 400, ht: 'Through hardened 40 to 45 HRC', sF: 400, sH: 1100 },
  CASTMN: { name: 'Alloy cast steel 48 HRC', std: 'Cast CrMoNi steel', Sy: 1000, Su: 1400, E: 205000, rho: 7800, cost: 185, mach: 0.20, weld: false, form: 'casting', hb: 470, ht: 'Hardened and tempered 47 to 52 HRC', sF: 420, sH: 1200 },
  GG25:   { name: 'Grey cast iron FG260', std: 'IS 210 FG260', Sy: 170, Su: 260, E: 110000, rho: 7200, cost: 95, mach: 0.90, weld: false, form: 'casting', hb: 200, ht: 'Stress relieved', sF: 90, sH: 450 },
  SG500:  { name: 'Ductile iron SG500/7', std: 'IS 1865 SG500/7', Sy: 320, Su: 500, E: 169000, rho: 7100, cost: 112, mach: 0.80, weld: false, form: 'casting', hb: 190, ht: 'As cast', sF: 220, sH: 600 },
  SS304:  { name: 'Stainless steel 304', std: 'IS 6911 X04Cr18Ni10', Sy: 215, Su: 505, E: 193000, rho: 8000, cost: 260, mach: 0.45, weld: true, form: 'bar', hb: 170, ht: 'Solution annealed', sF: 160, sH: 450 },
  CF8M:   { name: 'Stainless casting CF8M (316)', std: 'ASTM A351 CF8M', Sy: 205, Su: 485, E: 193000, rho: 8000, cost: 420, mach: 0.45, weld: true, form: 'casting', hb: 160, ht: 'Solution annealed', sF: 150, sH: 420 },
  BRONZE: { name: 'Tin bronze CuSn12', std: 'IS 318 LTB', Sy: 150, Su: 270, E: 100000, rho: 8800, cost: 950, mach: 0.85, weld: false, form: 'casting', hb: 90, ht: 'As cast', sF: 90, sH: 300, pMax: 60, pv: 2.8 },
  STBUSH: { name: 'Case hardened steel bush 20MnCr5', std: 'IS 4432', Sy: 685, Su: 1000, E: 210000, rho: 7850, cost: 150, mach: 0.60, weld: false, form: 'tube', hb: 600, ht: 'Carburised 58 to 62 HRC, grease grooves', sF: 450, sH: 1500, pMax: 120, pv: 3.0 },
  PA66:   { name: 'PA66 GF30', std: 'Glass filled nylon', Sy: 120, Su: 160, E: 8000, rho: 1350, cost: 420, mach: 0.90, weld: false, form: 'molding', hb: 0, ht: 'None', sF: 50, sH: 80, pMax: 20, pv: 0.4 },
  AL6061: { name: 'Aluminium 6061 T6', std: 'IS 733 64430 WP', Sy: 240, Su: 290, E: 69000, rho: 2700, cost: 320, mach: 0.95, weld: true, form: 'plate', hb: 95, ht: 'T6, hard anodised 25 micron', sF: 100, sH: 250 },
  AL7075: { name: 'Aluminium 7075 T6', std: 'AA 7075 T651', Sy: 480, Su: 560, E: 71000, rho: 2810, cost: 650, mach: 0.85, weld: false, form: 'plate', hb: 150, ht: 'T651, anodised', sF: 160, sH: 350 },
  CFRP:   { name: 'Carbon fibre tube / plate, 3K twill', std: 'T300 epoxy, quasi isotropic', Sy: 520, Su: 600, E: 70000, rho: 1550, cost: 4500, mach: 0.50, weld: false, form: 'layup', hb: 0, ht: 'Autoclave cured', sF: 200, sH: 200 },
  HDPE:   { name: 'HDPE, rotomoulding grade', std: 'LLDPE / HDPE', Sy: 20, Su: 25, E: 900, rho: 950, cost: 180, mach: 0.90, weld: true, form: 'rotomold', hb: 0, ht: 'None, UV stabilised', sF: 8, sH: 10 },
  SPRING: { name: 'Spring steel 55Si7 / SiCr', std: 'IS 4454 Part 1 SW', Sy: 1400, Su: 1600, E: 206000, rho: 7850, cost: 160, mach: 0.30, weld: false, form: 'wire', hb: 480, ht: 'Hardened and tempered, shot peened, preset', sF: 500, sH: 1200 },
  CRCA:   { name: 'CRCA sheet', std: 'IS 513 D', Sy: 210, Su: 330, E: 210000, rho: 7850, cost: 70, mach: 0.80, weld: true, form: 'sheet', hb: 110, ht: 'None, powder coated', sF: 120, sH: 350 },
};

export const G_OF = (m) => (m.G || m.E / 2.6);

// Rolling bearings. C in kN (dynamic). Values approximate catalogue figures.
export const BEARINGS = [
  ['6205', 25, 52, 15, 14.8, 'ball'], ['6206', 30, 62, 16, 20.3, 'ball'], ['6207', 35, 72, 17, 27.0, 'ball'],
  ['6208', 40, 80, 18, 32.5, 'ball'], ['6209', 45, 85, 19, 35.1, 'ball'], ['6210', 50, 90, 20, 37.1, 'ball'],
  ['6211', 55, 100, 21, 46.2, 'ball'], ['6212', 60, 110, 22, 55.3, 'ball'], ['6214', 70, 125, 24, 63.7, 'ball'],
  ['6216', 80, 140, 26, 72.8, 'ball'], ['6218', 90, 160, 30, 101, 'ball'], ['6220', 100, 180, 34, 124, 'ball'],
  ['22208 E', 40, 80, 23, 96.5, 'roller'], ['22210 E', 50, 90, 23, 104, 'roller'], ['22211 E', 55, 100, 25, 125, 'roller'],
  ['22212 E', 60, 110, 28, 156, 'roller'], ['22214 E', 70, 125, 31, 208, 'roller'], ['22216 E', 80, 140, 33, 236, 'roller'],
  ['22218 E', 90, 160, 40, 325, 'roller'], ['22220 E', 100, 180, 46, 405, 'roller'], ['22222 E', 110, 200, 53, 490, 'roller'],
  ['22224 E', 120, 215, 58, 560, 'roller'], ['22226 E', 130, 230, 64, 600, 'roller'], ['22228 E', 140, 250, 68, 720, 'roller'], ['AP E 5½×10 CTRB', 100, 210, 140, 900, 'roller'], ['AP F 6×11 CTRB', 115, 230, 150, 1150, 'roller'], ['AP K 6½×12 CTRB', 130, 250, 160, 1450, 'roller'], ['22232 E', 160, 290, 80, 1100, 'roller'], ['22236 E', 180, 320, 86, 1290, 'roller'], ['22240 E', 200, 360, 98, 1600, 'roller'], ['22244 E', 220, 400, 108, 1960, 'roller'], ['22248 E', 240, 440, 120, 2320, 'roller'], ['22252 E', 260, 480, 130, 2750, 'roller'], ['22256 E', 280, 500, 130, 2900, 'roller'],
];

// ISO metric coarse thread tensile stress area, mm2
export const BOLT_AS = { 6: 20.1, 8: 36.6, 10: 58, 12: 84.3, 16: 157, 20: 245, 24: 353, 30: 561, 36: 817, 42: 1120 };
export const boltFor = (hole) => { // clearance hole to bolt size
  const sizes = [6, 8, 10, 12, 16, 20, 24, 30, 36, 42];
  let b = 6; for (const s of sizes) if (s + 1 <= hole + 0.01) b = s; return b;
};
export const PROOF_88 = 600; // MPa, property class 8.8 proof stress
