(function () {
  window.AudecyTwin = function (canvas, getMode, reduce) {
    var T = window.THREE;
    var r = new T.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.outputEncoding = T.sRGBEncoding;
    r.toneMapping = T.ACESFilmicToneMapping;
    r.toneMappingExposure = 0.82;
    var scene = new T.Scene();
    var pm = new T.PMREMGenerator(r);
    scene.environment = pm.fromScene(new T.RoomEnvironment(), 0.04).texture;
    var cam = new T.PerspectiveCamera(28, 2, 0.1, 100);
    var key = new T.DirectionalLight(0xfff1d6, 2.2); key.position.set(3, 6, 5); scene.add(key);
    scene.add(new T.HemisphereLight(0xffffff, 0xb8ad98, 0.35));

    var M = function (o) { return new T.MeshStandardMaterial(o); };
    var paint = M({ color: 0xe9e7e1, roughness: 0.35, metalness: 0.0, envMapIntensity: 0.7 });
    var steel = M({ color: 0xb9bec4, roughness: 0.25, metalness: 1.0 });
    var dark = M({ color: 0x1b1d21, roughness: 0.6, metalness: 0.4, envMapIntensity: 0.35 });
    var cast = M({ color: 0x77736b, roughness: 0.45, metalness: 0.75, envMapIntensity: 0.6 });
    var gold = M({ color: 0xc29a3a, roughness: 0.3, metalness: 1.0, envMapIntensity: 0.8 });
    var bed = M({ color: 0x6d7178, roughness: 0.55, metalness: 0.6 });

    var groups = {};
    var root = new T.Group(); scene.add(root);
    var add = function (geo, mat, tag, parent) {
      var m = new T.Mesh(geo, tag ? mat.clone() : mat);
      (parent || root).add(m);
      if (tag) { m.material.userData.c0 = m.material.color.getHex(); (groups[tag] = groups[tag] || []).push(m.material); }
      return m;
    };
    var cylX = function (r0, r1, len, x, mat, tag, seg, parent) {
      var g = new T.CylinderGeometry(r1, r0, len, seg || 64, 1); g.rotateZ(-Math.PI / 2); g.translate(x + len / 2, 0, 0);
      return add(g, mat, tag, parent);
    };

    // tower
    var tw = new T.CylinderGeometry(0.34, 0.5, 9, 64); tw.translate(0.2, -5.4, 0); add(tw, paint);

    // nacelle shell (lathe along x)
    var prof = [];
    var Ls = [[0, 0.62], [0.15, 0.78], [0.5, 0.86], [3.6, 0.86], [4.0, 0.8], [4.25, 0.62], [4.35, 0.0]];
    for (var i = 0; i < Ls.length; i++) prof.push(new T.Vector2(Ls[i][1], Ls[i][0]));
    var shellG = new T.LatheGeometry(prof, 96); shellG.rotateZ(-Math.PI / 2); shellG.translate(-1.95, 0, 0);
    var glass = new T.MeshBasicMaterial({ color: 0xc9a84c, transparent: true, opacity: 0.035, depthWrite: false, side: T.DoubleSide });
    var edgeM0 = new T.LineBasicMaterial({ color: 0xc9a84c, transparent: true, opacity: 0.25 });
    var shell = new T.Mesh(shellG, glass); shell.renderOrder = 10; root.add(shell);
    var topLine = new T.LineSegments(new T.EdgesGeometry(shellG, 25), edgeM0); root.add(topLine);
    var lowG = new T.LatheGeometry(prof, 96, Math.PI * 0.5, Math.PI); lowG.rotateZ(-Math.PI / 2); lowG.translate(-1.95, 0, 0);
    var low = add(lowG, new T.MeshStandardMaterial({ color: 0xe9e7e1, roughness: 0.35, side: T.DoubleSide, envMapIntensity: 0.7 }));
    var edgeM = new T.LineBasicMaterial({ color: 0xc9a84c, transparent: true, opacity: 0.35 });
    var ring = function (x, rr) { var c = new T.EllipseCurve(0, 0, rr, rr); var p = c.getPoints(96).map(function (v) { return new T.Vector3(x, v.x, v.y); }); root.add(new T.Line(new T.BufferGeometry().setFromPoints(p), edgeM)); };
    ring(-1.8, 0.8); ring(1.65, 0.87); ring(2.05, 0.82);

    // bedplate
    var bp = new T.BoxGeometry(3.7, 0.12, 0.9); bp.translate(0.05, -0.52, 0); add(bp, bed);
    // main shaft
    cylX(0.13, 0.13, 1.8, -2.25, steel, null, 40);
    // main bearing housing
    var mb = new T.Group(); root.add(mb);
    cylX(0.34, 0.34, 0.42, -1.75, gold, 'mainbearing', 64);
    var mbFoot = new T.BoxGeometry(0.46, 0.4, 0.7); mbFoot.translate(-1.54, -0.3, 0); add(mbFoot, gold, 'mainbearing');
    // gearbox
    cylX(0.42, 0.56, 0.22, -0.95, cast, 'gearbox', 72);
    cylX(0.56, 0.56, 0.95, -0.73, cast, 'gearbox', 72);
    for (i = 0; i < 4; i++) { var tg = new T.TorusGeometry(0.565, 0.035, 12, 72); tg.rotateY(Math.PI / 2); tg.translate(-0.6 + i * 0.24, 0, 0); add(tg, cast, 'gearbox'); }
    cylX(0.56, 0.36, 0.25, 0.22, cast, 'gearbox', 72);
    var gbFoot = new T.BoxGeometry(1.1, 0.25, 0.95); gbFoot.translate(-0.25, -0.42, 0); add(gbFoot, cast, 'gearbox');
    // brake disc and coupling
    cylX(0.4, 0.4, 0.06, 0.5, steel, null, 64);
    cylX(0.09, 0.09, 0.4, 0.56, steel, null, 24);
    cylX(0.2, 0.2, 0.14, 0.68, gold, null, 40);
    // generator
    cylX(0.44, 0.44, 1.3, 0.96, dark, 'generator', 72);
    for (i = 0; i < 6; i++) { var fg = new T.TorusGeometry(0.455, 0.03, 10, 72); fg.rotateY(Math.PI / 2); fg.translate(1.1 + i * 0.2, 0, 0); add(fg, dark, 'generator'); }
    cylX(0.44, 0.3, 0.12, 2.26, dark, 'generator', 72);
    var gFoot = new T.BoxGeometry(1.1, 0.2, 0.8); gFoot.translate(1.6, -0.44, 0); add(gFoot, dark, 'generator');

    // rotor
    var rotor = new T.Group(); rotor.position.set(-2.25, 0, 0); root.add(rotor);
    var sp = []; for (i = 0; i <= 24; i++) { var u = i / 24; sp.push(new T.Vector2(0.52 * Math.sqrt(Math.sin(u * Math.PI / 2)), -1.05 * (1 - u))); }
    sp.push(new T.Vector2(0.54, 0.0)); sp.push(new T.Vector2(0.54, 0.35)); sp.push(new T.Vector2(0.0, 0.35));
    var spin = new T.LatheGeometry(sp, 96); spin.rotateZ(-Math.PI / 2); add(spin, paint, 'blade', rotor);
    var bladeGeo = function () {
      var span = 7.2, ns = 40, nc = 24, pos = [], idx = [];
      for (var s = 0; s <= ns; s++) {
        var v = s / ns, rr = 0.35 + v * span;
        var chord = v < 0.12 ? 0.32 + v * 2.2 : 0.58 * Math.pow(1 - v, 0.85) + 0.06;
        var th = v < 0.12 ? 0.3 - v * 1.2 : chord * 0.22;
        var tw = (1 - v) * 0.55;
        for (var c = 0; c < nc; c++) {
          var a = c / nc * Math.PI * 2;
          var cx = Math.cos(a) * chord * 0.5, cz = Math.sin(a) * th * 0.5 * (Math.cos(a) > 0 ? 0.6 : 1.0);
          var x = cx * Math.cos(tw) - cz * Math.sin(tw), z = cx * Math.sin(tw) + cz * Math.cos(tw);
          pos.push(z, rr, x);
        }
      }
      for (s = 0; s < ns; s++) for (c = 0; c < nc; c++) { var a0 = s * nc + c, a1 = s * nc + (c + 1) % nc, b0 = a0 + nc, b1 = a1 + nc; idx.push(a0, b0, a1, a1, b0, b1); }
      var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
    };
    var bg = bladeGeo();
    for (i = 0; i < 3; i++) { var b = add(bg, paint, 'blade', rotor); b.position.x = -0.35; b.rotation.x = i * Math.PI * 2 / 3; }

    // sensors
    var sensDefs = [['blade', -2.6, 0.62, 0.0], ['mainbearing', -1.54, 0.4, 0.12], ['gearbox', -0.3, 0.64, 0.12], ['generator', 1.55, 0.52, 0.12]];
    var sens = sensDefs.map(function (d) {
      var m = new T.Mesh(new T.SphereGeometry(0.085, 24, 16), new T.MeshStandardMaterial({ color: 0xc9a84c, emissive: 0xc9a84c, emissiveIntensity: 0.8, metalness: 0.3, roughness: 0.3 }));
      var halo = new T.Mesh(new T.SphereGeometry(0.2, 24, 16), new T.MeshBasicMaterial({ color: 0xc9a84c, transparent: true, opacity: 0.3, depthWrite: false }));
      m.position.set(d[1], d[2], d[3]); halo.position.copy(m.position); root.add(m); root.add(halo);
      return { tag: d[0], m: m, h: halo };
    });

    var copper = new T.Color(0xc4553a), black = new T.Color(0x000000), goldC = new T.Color(0xc9a84c);
    var raf = 0, last = 0, ang = 0, w = 0, h = 0;
    var frame = function (t) {
      raf = requestAnimationFrame(frame);
      var W = canvas.clientWidth, H = canvas.clientHeight; if (!W || !H) return;
      if (W !== w || H !== h) { w = W; h = H; r.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); }
      var mode = getMode() || 'ok';
      var dt = last ? Math.min(50, t - last) : 16; last = t;
      if (!reduce) ang += dt * (mode === 'blade' ? 0.0016 : 0.0011);
      rotor.rotation.x = ang;
      rotor.position.y = mode === 'blade' && !reduce ? Math.sin(ang * 3) * 0.02 : 0;
      var orbit = reduce ? 0 : Math.sin(t * 0.00022) * 0.28;
      var az = 0.62 + orbit, el = 0.36, dist = 9.0;
      cam.position.set(Math.sin(az) * dist * Math.cos(el) + 0.1, Math.sin(el) * dist, Math.cos(az) * dist * Math.cos(el));
      cam.lookAt(-0.35, -0.1, 0);
      var pulse = reduce ? 1 : 0.6 + 0.4 * Math.sin(t * 0.006);
      for (var k in groups) { var on = k === mode; groups[k].forEach(function (mt) { mt.emissive.copy(on ? copper : black); mt.emissiveIntensity = on ? 1.6 * pulse : 0; if (on) mt.color.setHex(0x8a3a24); else if (mt.userData.c0 != null) mt.color.setHex(mt.userData.c0); }); }
      sens.forEach(function (s, i) {
        var bad = s.tag === mode, c = bad ? copper : goldC;
        s.m.material.color.copy(c); s.m.material.emissive.copy(c);
        var sc = 1 + (reduce ? 0 : 0.25 * Math.sin(t * 0.004 + i * 1.7)) + (bad ? 0.5 : 0);
        s.h.scale.setScalar(sc); s.h.material.color.copy(c);
      });
      r.render(scene, cam);
    };
    raf = requestAnimationFrame(frame);
    return function () { cancelAnimationFrame(raf); r.dispose(); };
  };
})();
(function () {
  window.AudecyPump = function (canvas, reduce) {
    var T = window.THREE;
    var r = new T.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.outputEncoding = T.sRGBEncoding; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 0.8;
    var scene = new T.Scene();
    var pm = new T.PMREMGenerator(r);
    scene.environment = pm.fromScene(new T.RoomEnvironment(), 0.04).texture;
    var cam = new T.PerspectiveCamera(30, 1.6, 0.1, 100);
    var k1 = new T.DirectionalLight(0xffe7b8, 2.4); k1.position.set(4, 6, 6); scene.add(k1);
    var k2 = new T.DirectionalLight(0xc9a84c, 1.6); k2.position.set(-6, 2, -5); scene.add(k2);
    scene.add(new T.HemisphereLight(0x9aa3b0, 0x1a1712, 0.35));
    var M = function (o) { return new T.MeshStandardMaterial(o); };
    var graphite = M({ color: 0x23262b, roughness: 0.4, metalness: 0.6, envMapIntensity: 0.3 });
    var goldPaint = M({ color: 0xb08a36, roughness: 0.3, metalness: 0.9, envMapIntensity: 0.55 });
    var steel = M({ color: 0xc3c8ce, roughness: 0.22, metalness: 1.0, envMapIntensity: 0.6 });
    var skid = M({ color: 0x34363a, roughness: 0.6, metalness: 0.5, envMapIntensity: 0.25 });
    var root = new T.Group(); scene.add(root);
    var add = function (g, m) { var x = new T.Mesh(g, m); root.add(x); return x; };
    var cylX = function (r0, r1, len, x, m, seg, y, z) { var g = new T.CylinderGeometry(r1, r0, len, seg || 64); g.rotateZ(-Math.PI / 2); g.translate(x + len / 2, y || 0, z || 0); return add(g, m); };
    var box = function (w, h, d, x, y, z, m) { var g = new T.BoxGeometry(w, h, d); g.translate(x, y, z); return add(g, m); };
    // skid
    box(5.6, 0.16, 1.9, 0, -1.2, 0, skid);
    box(5.6, 0.22, 0.12, 0, -1.03, 0.85, skid); box(5.6, 0.22, 0.12, 0, -1.03, -0.85, skid);
    // motor
    cylX(0.74, 0.74, 2.0, -2.6, graphite, 72);
    for (var i = 0; i < 28; i++) { var a = i / 28 * Math.PI * 2; if (Math.abs(Math.sin(a) + 1) < 0.25) continue; var f = new T.BoxGeometry(1.7, 0.12, 0.035); f.translate(0, 0.78, 0); f.rotateX(a); f.translate(-1.6, 0, 0); add(f, graphite); }
    cylX(0.7, 0.62, 0.55, -3.15, graphite, 72);
    var cap = new T.SphereGeometry(0.62, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2); cap.scale(0.35, 1, 1); cap.rotateZ(Math.PI / 2); cap.translate(-3.15, 0, 0); add(cap, graphite);
    cylX(0.78, 0.78, 0.12, -0.72, graphite, 72);
    box(0.62, 0.36, 0.56, -1.7, 0.92, 0, graphite);
    box(1.6, 0.5, 0.3, -1.6, -0.86, 0.45, graphite); box(1.6, 0.5, 0.3, -1.6, -0.86, -0.45, graphite);
    // shaft, coupling
    cylX(0.1, 0.1, 1.0, -0.6, steel, 32);
    cylX(0.3, 0.3, 0.36, -0.25, goldPaint, 48);
    for (i = 0; i < 6; i++) { var b = i / 6 * Math.PI * 2; cylX(0.035, 0.035, 0.44, -0.29, steel, 12, Math.cos(b) * 0.22, Math.sin(b) * 0.22); }
    // bearing frame
    cylX(0.28, 0.34, 0.9, 0.15, goldPaint, 64);
    box(0.7, 0.75, 0.8, 0.6, -0.7, 0, goldPaint);
    // volute casing
    var vol = new T.TorusGeometry(0.72, 0.4, 32, 96); vol.rotateY(Math.PI / 2); vol.translate(1.55, 0.02, 0); add(vol, goldPaint);
    cylX(0.78, 0.78, 0.55, 1.28, goldPaint, 96);
    cylX(0.5, 0.36, 0.25, 1.83, goldPaint, 64);
    box(0.9, 0.5, 1.0, 1.55, -0.82, 0, goldPaint);
    // suction nozzle and flange
    cylX(0.3, 0.3, 0.75, 2.05, goldPaint, 64);
    cylX(0.52, 0.52, 0.1, 2.8, steel, 64);
    for (i = 0; i < 8; i++) { var c = i / 8 * Math.PI * 2; cylX(0.035, 0.035, 0.2, 2.75, steel, 10, Math.cos(c) * 0.43, Math.sin(c) * 0.43); }
    // discharge nozzle and flange
    var dn = new T.CylinderGeometry(0.26, 0.3, 0.9, 64); dn.translate(1.55, 1.15, 0); add(dn, goldPaint);
    var fl = new T.CylinderGeometry(0.46, 0.46, 0.1, 64); fl.translate(1.55, 1.62, 0); add(fl, steel);
    for (i = 0; i < 8; i++) { var d = i / 8 * Math.PI * 2; var bt = new T.CylinderGeometry(0.035, 0.035, 0.18, 10); bt.translate(1.55 + Math.cos(d) * 0.37, 1.64, Math.sin(d) * 0.37); add(bt, steel); }
    // sensors
    var sd = [[-1.6, 0.84, 0.3], [0.55, 0.36, 0.2], [1.55, 0.8, 0.42]];
    var sens = sd.map(function (p) {
      var m = new T.Mesh(new T.SphereGeometry(0.075, 24, 16), new T.MeshStandardMaterial({ color: 0xffe2a0, emissive: 0xe6c980, emissiveIntensity: 1.4 }));
      var h = new T.Mesh(new T.SphereGeometry(0.2, 24, 16), new T.MeshBasicMaterial({ color: 0xe6c980, transparent: true, opacity: 0.28, depthWrite: false, blending: T.AdditiveBlending }));
      m.position.set(p[0], p[1], p[2]); h.position.copy(m.position); root.add(m); root.add(h); return h;
    });
    // ground glow
    var gl = new T.Mesh(new T.CircleGeometry(4.2, 64), new T.MeshBasicMaterial({ color: 0xc9a84c, transparent: true, opacity: 0.07, depthWrite: false }));
    gl.rotation.x = -Math.PI / 2; gl.position.y = -1.29; gl.scale.set(1, 0.55, 1); root.add(gl);
    var raf = 0, w = 0, h = 0;
    var frame = function (t) {
      raf = requestAnimationFrame(frame);
      var W = canvas.clientWidth, H = canvas.clientHeight; if (!W || !H) return;
      if (W !== w || H !== h) { w = W; h = H; r.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); }
      var az = 0.42 + (reduce ? 0 : Math.sin(t * 0.00018) * 0.45), el = 0.3, dist = 10.2;
      cam.position.set(Math.sin(az) * dist * Math.cos(el), Math.sin(el) * dist, Math.cos(az) * dist * Math.cos(el));
      cam.lookAt(-0.15, -0.9, 0);
      sens.forEach(function (s, i) { s.scale.setScalar(1 + (reduce ? 0 : 0.3 * Math.sin(t * 0.004 + i * 1.9))); });
      r.render(scene, cam);
    };
    raf = requestAnimationFrame(frame);
    return function () { cancelAnimationFrame(raf); r.dispose(); };
  };
})();
