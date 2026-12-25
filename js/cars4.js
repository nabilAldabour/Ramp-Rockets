// Car bodies, set 4: replaces body styles in G.CarKit.STYLES (see carmodels.js for the builder kit).
// Dune Hopper (sand rail), Starjet (land-speed jet car), Nebula Rocket (twin-rocket prototype),
// Lunar One (Apollo-era style moon buggy) and Titan V12 (Top Fuel dragster).
(function (G) {
  const K = G.CarKit;
  const { L, M, P, T, mesh, std, rbox, tube, bar, ball, cyl, line, profile, seat, driver, plate, lamp } = K;
  const PI = Math.PI;

  // ---------- helpers ----------
  const pw = (c, e) => Math.sign(c) * Math.pow(Math.abs(c), 2 / e);
  // Smooth closed skin along z. keys: [z, yCentre, halfWidth, upperHeight, lowerHeight, exponent]
  // (exponent 2 = ellipse, higher = boxier). opts: nose / tail rounding lengths, x offset,
  // t0..t1 to draw only part of the section (angles from +x towards +y), cols, rows, cap0 / cap1.
  function shell(p, mat, keys, o) {
    o = o || {};
    const f = L.curve(keys), z0 = keys[0][0], z1 = keys[keys.length - 1][0], xo = o.x || 0;
    const sec = z => {
      const v = f(z);
      let k = 1;
      if (o.nose && z - z0 < o.nose) { const d = (o.nose - (z - z0)) / o.nose; k = Math.sqrt(Math.max(0, 1 - d * d)); }
      if (o.tail && z1 - z < o.tail) { const d = (o.tail - (z1 - z)) / o.tail; k = Math.min(k, Math.sqrt(Math.max(0, 1 - d * d))); }
      const kk = o.min === undefined ? k : Math.max(k, o.min);
      return { y: v[0], rx: Math.max(0.002, v[1] * kk), ryT: Math.max(0.002, v[2] * kk), ryB: Math.max(0.002, v[3] * kk), e: v[4] || o.e || 2 };
    };
    const n = o.rows || Math.max(10, Math.ceil((z1 - z0) / 0.07)), cols = o.cols || 28;
    const t0 = o.t0 === undefined ? -PI / 2 : o.t0, t1 = o.t1 === undefined ? PI * 1.5 : o.t1;
    const pt = (s, t, z) => { const c = Math.cos(t), si = Math.sin(t); return [xo + s.rx * pw(c, s.e), s.y + (si >= 0 ? s.ryT : s.ryB) * pw(si, s.e), z]; };
    const rows = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n, z = z0 + (z1 - z0) * (0.45 * u + 0.55 * (1 - Math.cos(PI * u)) / 2), s = sec(z), row = [];
      for (let j = 0; j <= cols; j++) row.push(pt(s, t0 + (t1 - t0) * j / cols, z));
      rows.push(row);
    }
    const m = mesh(L.grid(rows), mat, p, 0, 0, 0, o.shadow);
    if (o.order) m.renderOrder = o.order;
    for (const [end, z, want] of [[0, z0, o.cap0], [1, z1, o.cap1]]) {
      if (!want) continue;
      const s = sec(z), sh = new T.Shape();
      for (let j = 0; j < 32; j++) { const q = pt(s, -PI / 2 + j / 32 * PI * 2, z); j ? sh.lineTo(q[0] - xo, q[1]) : sh.moveTo(q[0] - xo, q[1]); }
      const g = new T.ShapeGeometry(sh, 2);
      if (!end) g.rotateY(PI);
      mesh(g, want === true ? mat : want, p, xo, 0, z, false);
    }
    return {
      z0, z1, sec,
      topY: (z, x) => { const s = sec(z), u = Math.min(1, Math.abs((x || 0) - xo) / s.rx); return s.y + s.ryT * Math.pow(1 - Math.pow(u, s.e), 1 / s.e); },
      sideX: (z, y) => { const s = sec(z), d = y - s.y, u = Math.min(1, Math.abs(d) / (d >= 0 ? s.ryT : s.ryB)); return s.rx * Math.pow(1 - Math.pow(u, s.e), 1 / s.e); }
    };
  }
  // round part turned about the z axis: pts [[radius, z]]
  function lathe(p, mat, pts, x, y, z, seg) {
    const g = new T.LatheGeometry(pts.map(q => new T.Vector2(q[0], q[1])), seg || 32);
    g.rotateX(PI / 2);
    return mesh(g, mat, p, x || 0, y || 0, z || 0);
  }
  // wing section seen from the side, extruded across the span. z, y: leading edge
  function airfoil(p, mat, z, y, chord, thick, camber, angle, span, x) {
    const up = [], lo = [], N = 10, ca = Math.cos(angle), sa = Math.sin(angle);
    for (let i = 0; i <= N; i++) {
      const u = (1 - Math.cos(PI * i / N)) / 2;
      const t = 5 * thick * (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u * u * u - 0.1036 * u * u * u * u);
      const c = -camber * 4 * u * (1 - u);
      up.push([u * chord, c + t]); lo.push([u * chord, c - t]);
    }
    const pts = up.reverse().concat(lo.slice(1)).map(([a, b]) => [z + a * ca - b * sa, y + a * sa + b * ca]);
    return profile(p, mat, pts.slice(0, -1), span, Math.min(0.006, thick * chord * 0.2), x || 0);
  }
  // flat plate given by a side outline [[z, y]]
  const plateSide = (p, mat, pts, thick, x) => profile(p, mat, pts, thick, Math.min(0.006, thick * 0.3), x || 0);

  // flat plate seen from above: pts [[x, z]], thickness, height
  function hplate(p, mat, pts, thick, y) {
    const sh = new T.Shape();
    pts.forEach(([x, z], i) => i ? sh.lineTo(x, z) : sh.moveTo(x, z));
    const g = new T.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: true, bevelThickness: thick * 0.3, bevelSize: thick * 0.3, bevelOffset: -thick * 0.3, bevelSegments: 1 });
    g.rotateX(PI / 2);
    return mesh(g, mat, p, 0, y + thick / 2, 0);
  }
  // light bent tube for frames and pipes: fewer segments than K.bar, with ball joints at the ends
  function pipe(p, mat, pts, r, tight, joints) {
    const c = new T.CatmullRomCurve3(pts.map(q => new T.Vector3(...q)), false, 'catmullrom', tight === undefined ? 0.05 : tight);
    let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]);
    mesh(new T.TubeGeometry(c, Math.max(3, Math.round(pts.length * 2 + len * 6)), r, 7), mat, p);
    if (joints !== false) for (const q of [pts[0], pts[pts.length - 1]]) mesh(new T.SphereGeometry(r, 7, 5), mat, p, q[0], q[1], q[2]);
  }
  // helical spring wound around the line a -> b
  function helix(p, mat, a, b, r, turns, wire) {
    const A = new T.Vector3(...a), B = new T.Vector3(...b), d = B.clone().sub(A), len = d.length();
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize()), pts = [];
    for (let i = 0; i <= turns * 12; i++) { const t = i / (turns * 12), a2 = t * turns * PI * 2; pts.push(new T.Vector3(Math.cos(a2) * r, t * len, Math.sin(a2) * r).applyQuaternion(q).add(A)); }
    return mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), turns * 14, wire, 5), mat, p, 0, 0, 0, false);
  }
  // remote-reservoir coilover from the body mount a down to the arm b
  function coilover(p, mats, spring, a, b, r) {
    const A = new T.Vector3(...a), B = new T.Vector3(...b), mid = A.clone().lerp(B, 0.55).toArray(), lo = A.clone().lerp(B, 0.9).toArray();
    tube(p, mats.steel, a, mid, r);
    tube(p, mats.chrome, mid, b, r * 0.42);
    helix(p, spring, A.clone().lerp(B, 0.12).toArray(), lo, r * 1.75, 6, r * 0.32);
    for (const q of [a, b]) ball(p, mats.trim, r * 1.05, q[0], q[1], q[2]);
    cyl(p, spring, r * 1.9, r * 0.5, ...A.clone().lerp(B, 0.1).toArray(), 'y');
  }
  // perforated metal sheet: an alpha-tested texture
  let meshMat = null;
  function perforated() {
    if (meshMat) return meshMat;
    const tex = M.canvasTexture(128, 128, x => {
      x.fillStyle = '#3a3f46'; x.fillRect(0, 0, 128, 128);
      x.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { x.beginPath(); x.arc(8 + i * 16 + (j % 2) * 8, 8 + j * 16, 5.5, 0, PI * 2); x.fill(); }
    }, 1, 1);
    tex.repeat.set(7, 7);
    return (meshMat = std(0xffffff, 0.45, 0.75, { map: tex, alphaTest: 0.5, side: T.DoubleSide }));
  }
  // Adjust the road wheels as M.car adds them (they are built after the body style).
  // fn(wheel, index, front, side) may return [dx, dy]: the suspension parts drawn for that front wheel move by it.
  function onWheels(b, fn) {
    const car = b.parent, chassis = car && car.children.find(c => c !== b);
    if (!car || !chassis) return;
    const add = T.Object3D.prototype.add;
    let n = 0, target = null;
    car.add = function (...objs) {
      for (const w of objs) if (w && w.userData && w.userData.spin) {
        target = null;
        const off = fn(w, n, n < 2, w.position.x < 0 ? -1 : 1);
        if (off && n < 2) { target = new T.Group(); target.position.set(off[0], off[1], 0); add.call(chassis, target); }
        n++;
        if (n >= 3) delete chassis.add;
        if (n >= 4) delete car.add;
      }
      return add.apply(this, objs);
    };
    chassis.add = function (...objs) { return add.apply(target || this, objs); };
  }
  // scale a wheel about its contact patch and slide it sideways (visual only)
  function resizeWheel(w, k, R, dx) {
    w.scale.setScalar(k);
    for (const c of w.children) { c.position.y += -R * (1 - k) / k; c.position.x += (dx || 0) / k; }
  }
  // seated figure in a racing suit, optionally in a white space suit
  function pilot(p, mats, x, y, z, k, suit, helmet, visor) {
    rbox(p, suit, 0.36 * k, 0.4 * k, 0.24 * k, x, y + 0.24 * k, z + 0.03, 0.1 * k);
    ball(p, helmet, 0.15 * k, x, y + 0.56 * k, z, 1, 1.02, 1.08);
    const v = ball(p, visor, 0.128 * k, x, y + 0.57 * k, z - 0.04 * k, 1.04, 0.78, 1);
    for (const s of [-1, 1]) {
      bar(p, suit, [[x + s * 0.18 * k, y + 0.36 * k, z], [x + s * 0.19 * k, y + 0.2 * k, z - 0.16 * k], [x + s * 0.1 * k, y + 0.24 * k, z - 0.34 * k]], 0.05 * k);
      bar(p, suit, [[x + s * 0.09 * k, y + 0.06 * k, z - 0.02], [x + s * 0.1 * k, y + 0.12 * k, z - 0.34 * k], [x + s * 0.1 * k, y - 0.14 * k, z - 0.5 * k]], 0.06 * k);
    }
    return v;
  }

  // ======================================================================
  // Titan V12: Top Fuel dragster. Long slender chassis, small spoked front wheels, giant rear slicks,
  // blown fuel engine behind the driver with zoomie headers, enclosed canopy, big rear wing on struts.
  const titanGeom = G.CARS.find(c => c.id === 'titan');
  if (titanGeom) Object.assign(titanGeom.geom, { ws: 2.04 });
  K.STYLES.dragster = (b, m, g) => {
    const R = g.r, yc = g.wy + 0.1, kF = 0.5, kR = 1.12, dxF = 0.56;
    const yR = yc + R * (kR - 1), yF = yc - R * (1 - kF), zF = -g.ws, zR = g.ws;
    onWheels(b, (w, i, front, side) => {
      if (front) { resizeWheel(w, kF, R, -side * dxF); return [-side * (dxF - 0.06), -R * (1 - kF) + 0.04]; }
      resizeWheel(w, kR, R, 0);
    });
    const alu = std(0xc5cbd3, 0.28, 0.9), moly = std(0x3a3f47, 0.35, 0.8), header = std(0x9a8f86, 0.3, 0.95);
    const mag = std(0x222428, 0.5, 0.55), blue = std(0x6f7aa0, 0.25, 0.95);
    // body: needle nose running back into the cockpit tub
    const nose = shell(b, m.paint, [[-3.32, -0.49, 0.03, 0.03, 0.02], [-3.05, -0.48, 0.1, 0.06, 0.05], [-2.3, -0.46, 0.15, 0.09, 0.06],
      [-1.3, -0.43, 0.2, 0.13, 0.08], [-0.65, -0.39, 0.27, 0.21, 0.11], [0.0, -0.34, 0.31, 0.31, 0.15], [0.62, -0.33, 0.3, 0.3, 0.15]],
      { nose: 0.12, e: 2.4, cols: 30, cap1: m.carbon });
    // canopy: clear bubble with a carbon spine behind it
    shell(b, m.glass, [[-0.62, -0.02, 0.2, 0.04, 0.01], [-0.3, -0.02, 0.25, 0.22, 0.01], [0.05, -0.02, 0.25, 0.3, 0.01], [0.35, -0.02, 0.23, 0.29, 0.01]],
      { nose: 0.25, t0: -0.05, t1: PI + 0.05, cols: 22, order: 2, shadow: false });
    const spine = shell(b, m.paint, [[0.3, -0.03, 0.23, 0.29, 0.01], [0.55, -0.03, 0.2, 0.25, 0.01], [0.75, -0.03, 0.1, 0.12, 0.01]],
      { tail: 0.1, t0: -0.05, t1: PI + 0.05, cols: 22, cap0: m.carbon });
    rbox(b, m.carbon, 0.06, 0.05, 0.62, 0, 0.28, -0.12, 0.02);                          // canopy frame spine
    for (const z of [-0.45, -0.1, 0.25]) {                                               // canopy frame hoops
      const pts = [];
      for (let i = 0; i <= 8; i++) { const a = i / 8 * PI, s = spine; pts.push([Math.cos(a) * 0.245, -0.02 + Math.sin(a) * (z < 0 ? (z < -0.3 ? 0.21 : 0.29) : 0.29), z]); }
      line(b, m.carbon, pts, 0.014);
    }
    const seatY = -0.24;
    seat(b, m, 0, seatY, 0.05, 0.72);
    pilot(b, m, 0, seatY - 0.02, -0.05, 0.78, m.suit, m.accent, m.trim);
    const sw = mesh(new T.TorusGeometry(0.09, 0.016, 8, 20), m.well, b, 0, -0.02, -0.38, false); sw.rotation.x = -0.5;
    // chassis tubes around the engine
    for (const s of [-1, 1]) {
      pipe(b, moly, [[s * 0.24, -0.45, 0.55], [s * 0.34, -0.42, 1.2], [s * 0.4, yR - 0.08, zR - 0.15]], 0.032);
      pipe(b, moly, [[s * 0.22, -0.02, 0.6], [s * 0.42, 0.02, 1.2], [s * 0.42, yR + 0.1, zR - 0.12]], 0.028);
      for (const z of [0.95, 1.5]) tube(b, moly, [s * 0.32, -0.42, z], [s * 0.42, 0.02, z + 0.05], 0.022);
      tube(b, moly, [s * 0.18, -0.5, -0.65], [s * 0.21, -0.48, zF], 0.02);            // front rails under the nose skin
    }
    // engine: billet block, angled heads, magnesium valve covers, intake (the blower sits on top: stock hood part)
    const ze = 1.08;
    rbox(b, alu, 0.4, 0.3, 1.0, 0, -0.36, ze, 0.05);
    rbox(b, mag, 0.36, 0.12, 0.9, 0, -0.55, ze, 0.04);                                   // dry sump pan
    for (const s of [-1, 1]) {
      const head = rbox(b, alu, 0.2, 0.22, 0.98, s * 0.25, -0.13, ze, 0.04); head.rotation.z = -s * 0.55;
      const cover = rbox(b, mag, 0.15, 0.08, 0.92, s * 0.32, -0.02, ze, 0.03); cover.rotation.z = -s * 0.55;
      for (let i = 0; i < 5; i++) cyl(b, m.chrome, 0.012, 0.03, s * (0.3 + 0.03), 0.02, ze - 0.4 + i * 0.2, 'y', false, undefined, 6);
      // zoomie headers: four per bank, bent up and back
      for (let i = 0; i < 4; i++) {
        const z = ze - 0.36 + i * 0.24;
        pipe(b, header, [[s * 0.37, -0.16, z], [s * 0.5, -0.12, z + 0.03], [s * 0.58, 0.0, z + 0.12], [s * 0.62, 0.16, z + 0.3]], 0.04, 0.1, false);
        cyl(b, m.well, 0.03, 0.012, s * 0.62, 0.163, z + 0.302, 'y');
      }
      // magneto and fuel lines
      tube(b, m.chrome, [s * 0.14, 0.04, ze - 0.45], [s * 0.3, -0.25, ze - 0.55], 0.012);
    }
    rbox(b, alu, 0.32, 0.1, 0.86, 0, 0.06, ze, 0.03);                                    // intake manifold
    cyl(b, m.accent, 0.07, 0.12, -0.12, 0.08, ze - 0.58, 'z');                           // magneto
    rbox(b, moly, 0.5, 0.05, 0.05, 0, -0.08, ze + 0.53, 0.015);
    // rear end, axle housing and wheelie bar
    ball(b, alu, 0.17, 0, yR, zR, 1.1, 1, 1);
    cyl(b, moly, 0.065, 1.7, 0, yR, zR, 'x');
    for (const s of [-1, 1]) {
      pipe(b, moly, [[s * 0.15, yR - 0.05, zR + 0.1], [s * 0.2, -0.55, zR + 0.9], [s * 0.18, -0.62, zR + 1.25]], 0.025);
      cyl(b, m.tyre, 0.08, 0.05, s * 0.18, -0.68, zR + 1.28, 'x');
      cyl(b, alu, 0.04, 0.06, s * 0.18, -0.68, zR + 1.28, 'x');
    }
    tube(b, moly, [-0.2, -0.55, zR + 0.9], [0.2, -0.55, zR + 0.9], 0.02);
    // chute pack behind the axle
    rbox(b, m.carbon, 0.34, 0.18, 0.26, 0, yR + 0.12, zR + 0.3, 0.06);
    rbox(b, m.accent, 0.36, 0.03, 0.27, 0, yR + 0.16, zR + 0.3, 0.01);
    // rear wing: steep twin-element wing on struts high above the slicks
    const wy0 = 1.12, wz0 = zR + 0.1, span = 1.8;
    airfoil(b, m.carbon, wz0, wy0, 0.62, 0.12, 0.06, 0.34, span);
    airfoil(b, m.paint, wz0 + 0.58, wy0 + 0.3, 0.34, 0.1, 0.04, 0.75, span);
    for (const s of [-1, 1]) {
      plateSide(b, m.carbon, [[wz0 - 0.1, wy0 - 0.12], [wz0 + 0.88, wy0 + 0.02], [wz0 + 0.94, wy0 + 0.6], [wz0 + 0.5, wy0 + 0.58], [wz0 - 0.08, wy0 + 0.16]], 0.035, s * (span / 2 + 0.02));
      tube(b, moly, [s * 0.28, yR + 0.1, zR + 0.05], [s * 0.3, wy0 + 0.04, wz0 + 0.25], 0.035);
      tube(b, moly, [s * 0.42, 0.02, zR - 0.7], [s * 0.3, wy0 + 0.02, wz0 + 0.12], 0.025);
      tube(b, moly, [s * 0.3, wy0 + 0.04, wz0 + 0.25], [s * 0.6, wy0 + 0.12, wz0 + 0.3], 0.02);
    }
    // front wing on the nose and the front axle
    const fz = -3.1, fy = -0.43;
    airfoil(b, m.carbon, fz, fy + 0.02, 0.26, 0.1, 0.03, 0.22, 0.9);
    for (const s of [-1, 1]) {
      plateSide(b, m.paint, [[fz - 0.05, fy - 0.06], [fz + 0.3, fy - 0.06], [fz + 0.32, fy + 0.16], [fz + 0.05, fy + 0.1]], 0.025, s * 0.46);
      tube(b, moly, [s * 0.08, -0.47, zF + 0.05], [s * (g.track - dxF - 0.05), yF, zF], 0.026);
      cyl(b, alu, 0.04, 0.1, s * (g.track - dxF - 0.06), yF, zF, 'x');
    }
    // nose detail: pin line, NACA duct, lamps are not used on a dragster
    line(b, m.well, Array.from({ length: 9 }, (_, i) => { const z = -2.9 + i * 0.32; return [0, nose.topY(z, 0) + 0.003, z]; }), 0.005);
    plate(b, -0.58, -0.2, 1, 'TITAN');
    return {
      surf: nose, deck: { z: wz0 + 0.62, w: 0.9, chord: 0.3, topY: (z) => wy0 + 0.2 + (z - wz0) * 0.33 }, hood: { z: ze, topY: () => 0.1 },
      roof: { z: -0.1, y: 0.3 },
      skirt: { z0: -1.6, z1: 0.3, x: 0.3, y: -0.5 }, front: { z: -3.25, y: -0.5, w: 0.3 }, rear: { z: zR + 0.4, y: -0.45, w: 0.35 },
      nozzles: [[-0.6, 0.16, ze + 0.52], [0.6, 0.16, ze + 0.52]],
      tops: [[nose, -3.0, -0.7]], side: { fn: nose.sideX, z0: -1.8, z1: -0.45, y0: -0.45, y1: -0.3 }, number: { z0: -0.35, z1: 0.0, y0: -0.44, y1: -0.2 },
      stockHood: 'blower', stockWing: 'none'
    };
  };

  // ======================================================================
  // Starjet: land-speed-record jet car. Pencil fuselage, fighter canopy, dorsal intake feeding a jet with
  // a big afterburner nozzle, tall swept fin, nose canards, all four wheels in streamlined fairings.
  K.STYLES.jet = (b, m, g) => {
    const yc = g.wy + 0.1, heat = std(0x6d6862, 0.32, 0.95, { side: T.DoubleSide }), alu = std(0xc5cbd3, 0.28, 0.9);
    const fus = shell(b, m.paint, [[-3.05, 0.0, 0.02, 0.02, 0.02], [-2.6, 0.0, 0.14, 0.13, 0.12], [-1.8, 0.03, 0.25, 0.24, 0.2], [-1.0, 0.05, 0.31, 0.29, 0.23],
      [0.0, 0.08, 0.34, 0.32, 0.25], [1.0, 0.12, 0.36, 0.34, 0.29], [1.9, 0.14, 0.37, 0.37, 0.36], [2.32, 0.14, 0.37, 0.37, 0.37]], { nose: 0.12, cols: 32 });
    tube(b, alu, [0, 0.0, -3.4], [0, 0.0, -3.0], 0.008, 0.02);                              // pitot boom
    // canopy
    shell(b, m.glass, [[-1.85, 0.2, 0.2, 0.2, 0.01], [-1.4, 0.2, 0.23, 0.3, 0.01], [-0.9, 0.2, 0.22, 0.31, 0.01], [-0.5, 0.2, 0.18, 0.22, 0.01]],
      { nose: 0.35, tail: 0.2, t0: 0, t1: PI, cols: 20, order: 2, shadow: false });
    for (const z of [-1.62, -1.0]) { const pts = []; for (let i = 0; i <= 8; i++) { const a = i / 8 * PI, h = z < -1.3 ? 0.27 : 0.3; pts.push([Math.cos(a) * 0.225, 0.2 + Math.sin(a) * h, z]); } line(b, m.trim, pts, 0.013); }
    seat(b, m, 0, -0.05, -1.05, 0.72);
    pilot(b, m, 0, -0.06, -1.15, 0.76, m.suit, std(0xf2f4f6, 0.35, 0.2), m.trim);
    // dorsal intake duct behind the canopy
    const duct = shell(b, m.paint, [[-0.6, 0.47, 0.25, 0.19, 0.3, 2.3], [0.1, 0.46, 0.28, 0.2, 0.32, 2.3], [0.9, 0.4, 0.27, 0.16, 0.3, 2.3], [1.7, 0.28, 0.2, 0.1, 0.2, 2.3]], { tail: 0.4, cols: 26 });
    { const lip = [], s0 = duct.sec(-0.6); for (let i = 0; i <= 32; i++) { const t = i / 32 * PI * 2, c = Math.cos(t), si = Math.sin(t); lip.push([s0.rx * pw(c, s0.e) * 0.97, s0.y + (si > 0 ? s0.ryT : s0.ryB) * pw(si, s0.e) * 0.97, -0.598]); }
      line(b, m.chrome, lip, 0.014); }
    shell(b, m.well, [[-0.585, 0.47, 0.215, 0.155, 0.155, 2.3], [-0.45, 0.47, 0.215, 0.155, 0.155, 2.3]], { cols: 20, cap1: true, shadow: false });
    lathe(b, m.chrome, [[0.001, -0.62], [0.05, -0.56], [0.08, -0.46]], 0, 0.47, 0, 16);
    for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2, bl = rbox(b, alu, 0.012, 0.14, 0.02, Math.cos(a) * 0.11, 0.47 + Math.sin(a) * 0.08, -0.47, 0.004); bl.rotation.z = a + PI / 2; }
    // tail fin with a coloured tip and the jet nozzle
    plateSide(b, m.paint, [[1.15, 0.38], [2.3, 0.42], [2.52, 1.5], [2.05, 1.5]], 0.05);
    plateSide(b, m.accent, [[2.03, 1.42], [2.5, 1.42], [2.52, 1.51], [2.05, 1.51]], 0.056);
    plateSide(b, m.trim, [[2.3, 0.6], [2.42, 0.6], [2.5, 1.35], [2.42, 1.35]], 0.054);       // rudder line
    lathe(b, heat, [[0.372, 2.3], [0.37, 2.42], [0.35, 2.56], [0.33, 2.6], [0.3, 2.6], [0.27, 2.5], [0.23, 2.4]], 0, 0.14, 0, 36);
    const petal = std(0x4a4542, 0.4, 0.9);
    for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2; const r = P.box(b, petal, 0.012, 0.02, 0.26, Math.cos(a) * 0.36, 0.14 + Math.sin(a) * 0.36, 2.46); r.rotation.z = a; }
    cyl(b, m.well, 0.235, 0.03, 0, 0.14, 2.39, 'z');
    mesh(new T.CircleGeometry(0.2, 24), m.glow, b, 0, 0.14, 2.41, false);
    lathe(b, heat, [[0.001, 2.48], [0.08, 2.43], [0.1, 2.4]], 0, 0.14, 0, 16);
    // canards
    for (const s of [-1, 1]) hplate(b, m.paint, [[s * 0.12, -2.45], [s * 0.42, -2.2], [s * 0.44, -2.08], [s * 0.15, -2.1]], 0.02, -0.02);
    // wheel fairings and their wings
    const pods = [];
    for (const s of [-1, 1]) for (const z of [-g.ws, g.ws]) {
      const x = s * g.track, rear = z > 0;
      pods.push(shell(b, m.paint, [[z - 0.7, -0.05, 0.25, 0.24, 0.2, 2.7], [z - 0.1, -0.03, 0.27, 0.35, 0.22, 2.7], [z + 0.45, 0.0, 0.24, 0.29, 0.18, 2.6], [z + 1.05, 0.08, 0.03, 0.04, 0.03, 2.3]],
        { x, nose: 0.3, tail: 0.1, cols: 22 }));
      hplate(b, m.paint, rear ? [[s * 0.3, z - 0.55], [s * (g.track - 0.15), z - 0.3], [s * (g.track - 0.15), z + 0.25], [s * 0.3, z + 0.35]]
        : [[s * 0.25, z - 0.4], [s * (g.track - 0.15), z - 0.25], [s * (g.track - 0.15), z + 0.15], [s * 0.28, z + 0.25]], 0.05, rear ? 0.02 : -0.04);
      if (rear) plateSide(b, m.paint, [[z + 0.1, 0.25], [z + 0.75, 0.3], [z + 0.85, 0.62], [z + 0.6, 0.62]], 0.035, x);
      lamp(b, m, rear ? m.tail : m.head, x, rear ? 0.09 : -0.03, rear ? z + 0.98 : z - 0.69, 0.06, 0.03, rear ? 1 : -1);
    }
    // livery: pin stripe along the fuselage and a flash on the duct
    for (const s of [-1, 1]) {
      const pts = [];
      for (let i = 0; i <= 14; i++) { const z = -2.7 + i * 0.33; pts.push([s * (fus.sideX(z, 0.06) + 0.004), 0.06, z]); }
      line(b, m.accent, pts, 0.012);
    }
    K.topRibbon(b, m.trim, fus, -2.5, -1.8, -0.1, 0.1, 0.006);                                    // anti-glare panel
    shell(b, m.accent, [[0.3, 0.1, 0.357, 0.336, 0.273], [0.5, 0.105, 0.361, 0.339, 0.278]], { cols: 32, shadow: false });   // painted band
    const name = M.canvasTexture(512, 128, x => {
      x.fillStyle = '#e8471c'; x.font = 'italic 900 92px "Barlow Condensed", "Arial Narrow", sans-serif';
      x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('STARJET', 256, 68);
    });
    const nm = new T.MeshStandardMaterial({ map: name, transparent: true, roughness: 0.4, metalness: 0.2, polygonOffset: true, polygonOffsetFactor: -2 });
    for (const s of [-1, 1]) { const q = mesh(new T.PlaneGeometry(0.7, 0.175), nm, b, s * 0.03, 0.82, 1.95, false); q.rotation.y = s * PI / 2; q.rotation.z = s * 0.0; }
    return {
      surf: fus, deck: { z: 2.25, w: 0.5, topY: fus.topY }, hood: { z: 0.75, topY: duct.topY }, roof: { z: -1.2, y: 0.5 },
      skirt: { z0: -1.0, z1: 0.9, x: 0.36, y: -0.12 }, front: { z: -3.0, y: -0.1, w: 0.3 }, rear: { z: 2.35, y: -0.2, w: 0.4 },
      nozzles: [[0, 0.14, 2.5]], jet: true,
      tops: [[fus, -2.85, -1.9]], side: { fn: fus.sideX, z0: -2.7, z1: -1.75, y0: -0.08, y1: 0.16 }, number: { z0: -0.35, z1: 0.05, y0: -0.1, y1: 0.25 },
      stockWing: 'none'
    };
  };

  // ======================================================================
  // Nebula Rocket: low lifting-body prototype with covered wheels, a fighter canopy and two big
  // rocket motors on pylons, each with canted fins and a glowing bell nozzle.
  K.STYLES.nebula = (b, m, g) => {
    const blue = M.glow(0x4fb8ff, 3.0), white = M.glow(0xe8f6ff, 2.6), heat = std(0x5f5a66, 0.3, 0.95, { side: T.DoubleSide });
    const casing = std(0xd8dde4, 0.25, 0.85);
    const body = L.body(b, { keys: [[-2.8, -0.21, -0.17, 0.5, -0.14, 0.32], [-2.35, -0.27, -0.06, 0.88, 0.0, 0.66], [-1.55, -0.29, 0.1, 1.15, 0.24, 0.84],
      [-0.75, -0.3, 0.02, 0.98, 0.17, 0.78], [0.45, -0.3, 0.04, 1.0, 0.19, 0.8], [1.55, -0.29, 0.14, 1.17, 0.3, 0.88], [2.3, -0.22, 0.12, 1.06, 0.27, 0.82]],
      arches: K.arches(g, -0.2, 0.53), inner: K.well(g), flare: 0.07, round: [0.55, 0.2], crown: 0.06 }, m.paint, m.well);
    // canopy and spine
    shell(b, m.glass, [[-1.5, 0.13, 0.26, 0.2, 0.01], [-0.9, 0.13, 0.32, 0.38, 0.01], [-0.3, 0.13, 0.31, 0.4, 0.01], [0.15, 0.13, 0.26, 0.3, 0.01]],
      { nose: 0.45, t0: -0.05, t1: PI + 0.05, cols: 22, order: 2, shadow: false });
    shell(b, m.paint, [[0.05, 0.12, 0.27, 0.33, 0.06], [0.8, 0.12, 0.26, 0.26, 0.06], [2.0, 0.12, 0.16, 0.12, 0.06], [2.3, 0.12, 0.1, 0.06, 0.06]], { tail: 0.2, cols: 24, t0: -0.1, t1: PI + 0.1 });
    for (const z of [-1.1, -0.45]) { const pts = []; for (let i = 0; i <= 8; i++) { const a = i / 8 * PI; pts.push([Math.cos(a) * 0.315, 0.13 + Math.sin(a) * (z < -0.8 ? 0.36 : 0.4), z]); } line(b, m.carbon, pts, 0.014); }
    seat(b, m, 0, -0.1, -0.5, 0.75);
    pilot(b, m, 0, -0.11, -0.6, 0.8, std(0xe9ecf0, 0.6, 0.05), m.paint, std(0x1a1c22, 0.1, 0.9));
    // rocket motors on pylons
    const zs = 0.35, ze = 2.2, yM = 0.42, xM = 0.58, rM = 0.2;
    for (const s of [-1, 1]) {
      const x = s * xM;
      shell(b, casing, [[zs, yM, rM, rM, rM], [zs + 0.8, yM, rM, rM, rM], [ze, yM, rM * 0.96, rM * 0.96, rM * 0.96]], { x, nose: 0.55, cols: 26, cap1: m.carbon });
      // nacelle fairing blending the motor into the rear deck
      shell(b, m.paint, [[-0.2, yM - 0.1, 0.16, 0.12, 0.3, 2.4], [0.5, yM, 0.25, 0.25, 0.4, 2.4], [1.4, yM, 0.255, 0.255, 0.42, 2.4], [1.75, yM, 0.25, 0.25, 0.4, 2.4]], { x, nose: 0.6, cols: 28, cap1: m.carbon });
      cyl(b, m.carbon, 0.05, 0.02, x, yM + 0.03, -0.18, 'z');
      for (const z of [1.05, 1.6, 2.1]) mesh(new T.TorusGeometry(rM + 0.004, 0.012, 6, 28), m.trim, b, x, yM, z, false);
      // bell nozzle with a glowing throat
      lathe(b, heat, [[rM * 0.8, ze], [0.13, ze + 0.12], [0.14, ze + 0.2], [0.2, ze + 0.38], [0.255, ze + 0.55], [0.265, ze + 0.56]], x, yM, 0, 30);
      mesh(new T.TorusGeometry(0.262, 0.014, 6, 30), m.chrome, b, x, yM, ze + 0.555, false);
      mesh(new T.CircleGeometry(0.125, 20), blue, b, x, yM, ze + 0.13, false);
      lathe(b, M.glow(0x9fdcff, 2.2, { side: T.DoubleSide, transparent: true, opacity: 0.55, depthWrite: false }), [[0.13, ze + 0.14], [0.19, ze + 0.36], [0.24, ze + 0.53]], x, yM, 0, 24);
      // pylon and canted fins
      const fin = new T.Group(); fin.position.set(x, yM, 0); fin.rotation.z = -s * 0.35; b.add(fin);
      plateSide(fin, m.paint, [[1.0, 0.2], [1.75, 0.2], [2.05, 0.78], [1.75, 0.8]], 0.045);
      plateSide(fin, m.accent, [[1.72, 0.72], [2.03, 0.72], [2.05, 0.8], [1.75, 0.8]], 0.05);
      // nose: canards, slim LED lamps, intake
      hplate(b, m.carbon, [[s * 0.35, -2.75], [s * 1.05, -2.45], [s * 1.08, -2.3], [s * 0.35, -2.4]], 0.025, -0.26);
      plateSide(b, m.carbon, [[-2.5, -0.27], [-2.25, -0.27], [-2.25, -0.05], [-2.4, -0.1]], 0.025, s * 1.07);
      K.noseLamp(b, m, body, s, 0.42, 0.78, -2.42, -2.2, 0.12);
      lamp(b, m, m.tail, s * 0.55, 0.12, K.edgeZ(body, 0.55, 0.12, true) - 0.01, 0.4, 0.04, 1);
      P.sidePatch(b, m.well, body.sideX, -0.75, 0.6, -0.16, 0.0, s);                                      // side channel
      rbox(b, blue, 0.02, 0.02, 1.1, s * (body.sideX(-0.1, 0.0) + 0.012), 0.0, -0.1, 0.006);
      K.sill(b, m.carbon, s, -0.85, 0.85, 1.0, -0.29);
    }
    rbox(b, m.carbon, 1.4, 0.035, 0.42, 0, -0.29, -2.45, 0.012);                                      // splitter
    K.diffuser(b, m, 2.3, -0.2, 0.75, 6);
    K.seams(b, m, body, -2.5, -1.6, 0.42);
    return {
      surf: body, deck: { z: 2.32, w: 0.3, topY: body.topY }, hood: { z: -2.0, topY: body.topY }, roof: { z: -0.6, y: 0.55 },
      skirt: { z0: -0.85, z1: 0.85, x: 1.0, y: -0.29 }, front: { z: -2.7, y: -0.22, w: 0.8 }, rear: { z: 2.3, y: -0.2, w: 0.75 },
      nozzles: [[-xM, yM, ze + 0.3], [xM, yM, ze + 0.3]],
      tops: [[body, -2.6, -1.6]], side: { fn: body.sideX, z0: 0.6, z1: 1.35, y0: -0.1, y1: 0.22 }, number: { z0: 0.6, z1: 1.1, y0: -0.12, y1: 0.2 },
      stockWing: 'none'
    };
  };

  // ======================================================================
  // Dune Hopper: long-travel desert sand rail. Tube-frame chassis and cage, fibreglass nose, roof and door panels,
  // perforated side panels, A-arm front and trailing-arm rear suspension with tall coilovers, rear V8 with
  // headers and twin mufflers, roof LED bar, spare wheel and a whip light.
  K.STYLES.buggy = (b, m, g) => {
    const yc = g.wy + 0.1, zF = -g.ws, zR = g.ws, frame = m.cage, alu = std(0xbfc5cd, 0.3, 0.9);
    const spring = std(0xe8471c, 0.35, 0.5), led = M.glow(0xfff6e0, 2.4), amber = M.glow(0xffa21a, 2.2);
    const perf = perforated(), hdr = std(0x9a8f86, 0.3, 0.95);
    const F = (pts, r) => pipe(b, frame, pts, r || 0.032);
    const hubX = g.track - 0.22;
    // ----- body panels -----
    const nose = shell(b, m.paint, [[-2.1, -0.08, 0.3, 0.1, 0.18, 3.2], [-1.75, -0.04, 0.4, 0.17, 0.24, 3.2], [-1.2, 0.02, 0.46, 0.24, 0.32, 3.2], [-0.92, 0.04, 0.5, 0.28, 0.36, 3.2]],
      { nose: 0.12, cols: 30, cap1: m.carbon });
    rbox(b, m.carbon, 0.96, 0.1, 0.3, 0, 0.3, -0.82, 0.04);                                            // dash cowl
    const roof = shell(b, m.paint, [[-0.42, 1.02, 0.5, 0.035, 0.015, 4], [0.62, 1.06, 0.5, 0.035, 0.015, 4]], { nose: 0.06, tail: 0.06, cols: 24 });
    for (const sd of [-1, 1]) {
      const x = sd * 0.545;
      plateSide(b, m.paint, [[-0.92, -0.36], [0.55, -0.36], [0.55, 0.12], [-0.6, 0.12], [-0.92, 0.02]], 0.025, x);           // door panel
      plateSide(b, perf, [[-0.6, 0.16], [0.52, 0.16], [0.52, 0.5], [-0.42, 0.5]], 0.008, x);                                  // mesh window net
      plateSide(b, perf, [[0.62, -0.25], [1.55, -0.2], [1.6, 0.4], [0.62, 0.95]], 0.008, sd * 0.47);                         // engine bay mesh
    }
    rbox(b, m.carbon, 0.95, 0.03, 1.5, 0, -0.38, -0.15, 0.01);                                         // floor pan
    rbox(b, alu, 0.6, 0.025, 0.7, 0, -0.33, -1.85, 0.01).rotation.x = 0.35;                             // skid plate
    // ----- frame and cage -----
    for (const sd of [-1, 1]) {
      const s = sd;
      F([[s * 0.3, -0.34, -2.05], [s * 0.44, -0.37, -0.95], [s * 0.53, -0.38, 0.55], [s * 0.44, -0.3, 1.5], [s * 0.3, -0.18, 2.06]], 0.036);
      F([[s * 0.24, 0.0, -2.08], [s * 0.4, 0.22, -0.95]]);
      F([[s * 0.24, 0.0, -2.08], [s * 0.3, -0.34, -2.05]]);
      F([[s * 0.44, -0.37, -0.95], [s * 0.5, 0.25, -0.92], [s * 0.47, 0.98, -0.42], [s * 0.48, 1.02, 0.55]], 0.036);          // A pillar and roof rail
      F([[s * 0.53, -0.38, 0.55], [s * 0.5, 0.5, 0.55], [s * 0.48, 1.02, 0.55]], 0.038);                                    // main hoop leg
      F([[s * 0.48, 1.02, 0.55], [s * 0.44, 0.62, 1.55], [s * 0.36, 0.22, 2.06], [s * 0.3, -0.18, 2.06]], 0.034);           // rear cage
      F([[s * 0.5, 0.2, -0.92], [s * 0.53, 0.14, 0.55]], 0.03);                                                             // door bar
      F([[s * 0.5, 0.5, 0.55], [s * 0.44, 0.62, 1.55]], 0.026);
      F([[s * 0.44, -0.3, 1.5], [s * 0.44, 0.62, 1.55]], 0.026);
      F([[s * 0.4, 0.22, -0.95], [s * 0.38, 0.56, -1.22], [s * 0.46, 0.85, -0.6]], 0.028);                                  // front shock tower
    }
    for (const [y, z, w] of [[1.0, -0.42, 0.47], [1.04, 0.55, 0.48], [0.62, 1.55, 0.44], [0.22, 2.06, 0.36], [-0.18, 2.06, 0.3], [0.22, -0.95, 0.4], [0.0, -2.08, 0.24], [0.5, 0.55, 0.5]])
      F([[-w, y, z], [w, y, z]], 0.03);
    F([[-0.48, 0.5, 0.55], [0.48, 1.02, 0.55]], 0.026);                                                                       // harness bar diagonal
    // bumper with tow hook
    bar(b, frame, [[-0.32, -0.3, -2.0], [-0.38, -0.25, -2.2], [0.38, -0.25, -2.2], [0.32, -0.3, -2.0]], 0.035, 0.05);
    mesh(new T.TorusGeometry(0.05, 0.016, 6, 14), m.accent, b, 0, -0.27, -2.25).rotation.y = PI / 2;
    // ----- suspension -----
    for (const sd of [-1, 1]) {
      const s = sd;
      // front: upper and lower A-arms, upright, coilover and bypass shock
      for (const [y0, y1, sp] of [[0.08, -0.08, 0.2], [-0.3, -0.38, 0.26]])
        pipe(b, m.steel, [[s * 0.36, y0, zF - sp], [s * hubX, y1, zF], [s * 0.36, y0, zF + sp]], 0.026, 0.0);
      rbox(b, alu, 0.06, 0.38, 0.1, s * (hubX + 0.02), -0.23, zF, 0.02);
      coilover(b, m, spring, [s * 0.38, 0.56, zF + 0.12], [s * (hubX - 0.14), -0.33, zF + 0.04], 0.04);
      tube(b, m.steel, [s * 0.42, 0.5, zF - 0.1], [s * (hubX - 0.2), -0.3, zF - 0.08], 0.032);
      // rear: long trailing arm, coilover to the cage, CV shaft
      pipe(b, m.steel, [[s * 0.5, -0.28, 0.35], [s * 0.72, -0.26, 0.9], [s * hubX, -0.25, zR]], 0.045, 0.1);
      pipe(b, m.steel, [[s * 0.5, -0.05, 0.6], [s * hubX, -0.12, zR - 0.1]], 0.02);
      rbox(b, alu, 0.06, 0.36, 0.14, s * (hubX + 0.02), -0.25, zR, 0.02);
      coilover(b, m, spring, [s * 0.46, 0.9, 0.78], [s * (hubX - 0.12), -0.22, zR - 0.18], 0.045);
      tube(b, m.steel, [s * 0.46, 0.8, 0.95], [s * (hubX - 0.18), -0.2, zR - 0.02], 0.035);
      tube(b, m.chrome, [s * 0.16, -0.18, zR], [s * hubX, -0.25, zR], 0.035);
      // headers into the muffler
      for (let i = 0; i < 4; i++) {
        const z = 0.78 + i * 0.15;
        pipe(b, hdr, [[s * 0.25, -0.05, z], [s * 0.36, -0.04, z + 0.02], [s * 0.4, 0.1, z + 0.2], [s * 0.34, 0.36, 1.62]], 0.025, 0.1, false);
      }
      cyl(b, m.steel, 0.1, 0.5, s * 0.34, 0.42, 1.82, 'z', false, undefined, 18);
      cyl(b, m.chrome, 0.103, 0.04, s * 0.34, 0.42, 1.6, 'z', false, undefined, 18);
      cyl(b, m.chrome, 0.103, 0.04, s * 0.34, 0.42, 2.05, 'z', false, undefined, 18);
      // lights: nose pods and tail lamps
      cyl(b, m.trim, 0.075, 0.1, s * 0.2, 0.15, -2.12, 'z');
      cyl(b, led, 0.06, 0.02, s * 0.2, 0.15, -2.175, 'z');
      lamp(b, m, m.tail, s * 0.3, 0.05, 2.1, 0.08, 0.12, 1);
    }
    // ----- engine: V8 behind the seats, transaxle at the rear axle -----
    const ze = 1.0;
    rbox(b, alu, 0.34, 0.3, 0.68, 0, -0.18, ze, 0.04);
    for (const sd of [-1, 1]) { const h = rbox(b, alu, 0.16, 0.18, 0.66, sd * 0.2, 0.02, ze, 0.03); h.rotation.z = -sd * 0.6; const c = rbox(b, m.carbon, 0.12, 0.06, 0.62, sd * 0.25, 0.1, ze, 0.025); c.rotation.z = -sd * 0.6; }
    rbox(b, alu, 0.26, 0.12, 0.6, 0, 0.2, ze, 0.03);                                                  // intake manifold
    rbox(b, m.steel, 0.3, 0.26, 0.32, 0, -0.16, zR + 0.02, 0.05);                                     // transaxle
    cyl(b, m.trim, 0.12, 0.1, 0, 0.15, ze - 0.38, 'z');                                               // front pulley
    rbox(b, m.trim, 0.5, 0.36, 0.06, 0, 0.82, 1.68, 0.02).rotation.x = -0.6;                          // radiator
    rbox(b, perf, 0.46, 0.32, 0.01, 0, 0.82, 1.72, 0.005).rotation.x = -0.6;
    rbox(b, m.trim, 0.36, 0.28, 0.16, 0, 0.7, 1.74, 0.04);                                            // fuel cell / filter box
    // ----- spare wheel on the rear cage -----
    const sp = new T.Group(); sp.position.set(0, 0.92, 1.08); sp.rotation.x = -0.95; b.add(sp);
    const tyre = new T.TorusGeometry(0.3, 0.12, 10, 24); mesh(tyre, m.tyre, sp);
    for (let i = 0; i < 20; i++) { const a = i / 20 * PI * 2, k = P.box(sp, m.tyre, 0.07, 0.05, 0.19, Math.cos(a) * 0.405, Math.sin(a) * 0.405, 0); k.rotation.z = a; }
    cyl(sp, alu, 0.22, 0.12, 0, 0, 0, 'z', false, undefined, 20);
    for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; cyl(sp, m.steel, 0.012, 0.15, Math.cos(a) * 0.19, Math.sin(a) * 0.19, 0, 'z', false, undefined, 6); }
    cyl(sp, m.trim, 0.05, 0.16, 0, 0, 0, 'z');
    for (const sd of [-1, 1]) tube(b, frame, [sd * 0.2, 0.86, 1.25], [sd * 0.44, 0.7, 1.4], 0.02);
    // ----- cockpit -----
    for (const sd of [-1, 1]) {
      seat(b, m, sd * 0.25, -0.33, 0.12, 1.05);
      for (const dx of [-0.07, 0.07]) line(b, std(0xd8261c, 0.6, 0.1), [[sd * 0.25 + dx, 0.42, 0.18], [sd * 0.25 + dx * 0.6, 0.2, 0.02], [sd * 0.25, -0.12, -0.05]], 0.016);
    }
    pilot(b, m, -0.25, -0.33, 0.02, 1.22, m.suit, m.accent, std(0x14161a, 0.08, 0.9));
    const wheel = mesh(new T.TorusGeometry(0.15, 0.022, 8, 24), m.well, b, -0.25, 0.32, -0.42, false); wheel.rotation.x = -0.5;
    tube(b, m.steel, [-0.25, 0.3, -0.42], [-0.25, 0.3, -0.8], 0.02);
    rbox(b, m.trim, 0.2, 0.06, 0.02, 0, 0.92, -0.38, 0.01);                                           // rear-view mirror
    // ----- roof LED bar, front lights and whip -----
    rbox(b, m.carbon, 1.0, 0.09, 0.1, 0, 1.13, -0.38, 0.03);
    rbox(b, led, 0.92, 0.05, 0.01, 0, 1.13, -0.432, 0.005);
    for (const sd of [-1, 1]) { rbox(b, m.carbon, 0.12, 0.1, 0.1, sd * 0.3, 1.13, 0.5, 0.03); rbox(b, amber, 0.1, 0.06, 0.01, sd * 0.3, 1.13, 0.552, 0.005); }
    tube(b, m.trim, [-0.42, 0.62, 1.55], [-0.46, 0.7, 1.58], 0.025);
    tube(b, M.glow(0xff3a1a, 2.6), [-0.46, 0.7, 1.58], [-0.5, 2.0, 1.72], 0.012, 0.016);
    plate(b, -0.05, 2.1, 1, 'HOPPER');
    K.seams(b, m, nose, -1.95, -1.0, 0.22);
    const panelX = () => 0.56;
    return {
      surf: nose, deck: { z: 2.05, w: 0.5, chord: 0.2, topY: (z) => 0.68 }, hood: { z: ze, topY: () => 0.24 }, roof: { z: 0.1, y: 1.1 },
      skirt: { z0: -0.9, z1: 0.5, x: 0.6, y: -0.34 }, front: { z: -2.12, y: -0.2, w: 0.42 }, rear: { z: 2.12, y: -0.25, w: 0.4 },
      nozzles: [[-0.34, 0.42, 2.12], [0.34, 0.42, 2.12]],
      tops: [[nose, -2.0, -0.95], [roof, -0.35, 0.55]], side: { fn: panelX, z0: -0.88, z1: 0.5, y0: -0.32, y1: 0.08 }, number: { z0: -0.4, z1: 0.0, y0: -0.3, y1: 0.08 }
    };
  };

  // ======================================================================
  // Lunar One: open moon buggy in the spirit of the Apollo-era rover. Flat aluminium chassis in three bays,
  // wire-mesh wheels with chevron treads and hub motors, big fenders, two webbed seats with a console and
  // hand controller, comms unit with a high-gain umbrella dish, helical low-gain antenna, TV camera and a tool pallet.
  let weave = null;
  function wireMesh() {
    if (weave) return weave;
    const tex = M.canvasTexture(64, 64, x => {
      x.clearRect(0, 0, 64, 64); x.strokeStyle = '#c9ccd0'; x.lineWidth = 5;
      for (const d of [-1, 1]) for (let i = -64; i <= 128; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + d * 64, 64); x.stroke(); }
    }, 1, 1);
    tex.repeat.set(26, 2);
    return (weave = std(0xffffff, 0.4, 0.85, { map: tex, alphaTest: 0.45, side: T.DoubleSide }));
  }
  function moonWheel(w, mats, R) {
    const spin = w.userData.spin, width = w.userData.width, alu = mats.lunarAlu, ti = mats.lunarTi;
    const rubber = c => c.material && (c.material === mats.tyre || c.material === mats.tread || (mats.tyre && c.material.color && c.material.color.equals(mats.tyre.color) && c.material.metalness === 0));
    for (const c of spin.children.slice()) if (rubber(c)) spin.remove(c);
    const hw = width / 2, prof = [[0.74, -hw], [0.9, -hw * 0.9], [0.985, -hw * 0.62], [1, -hw * 0.3], [1, hw * 0.3], [0.985, hw * 0.62], [0.9, hw * 0.9], [0.74, hw]];
    const g = new T.LatheGeometry(prof.map(([r, a]) => new T.Vector2(r * (R - 0.02), a)), 40); g.rotateZ(-PI / 2);
    mesh(g, wireMesh(), spin, 0, 0, 0, false);
    const inner = new T.LatheGeometry(prof.map(([r, a]) => new T.Vector2(r * (R - 0.02) * 0.82, a * 0.8)), 24); inner.rotateZ(-PI / 2);
    mesh(inner, std(0x2a2c30, 0.8, 0.3, { side: T.DoubleSide }), spin, 0, 0, 0, false);         // inner bump-stop frame
    for (const s of [-1, 1]) {
      const ring = new T.TorusGeometry(R * 0.73, 0.014, 6, 36); ring.rotateY(PI / 2); mesh(ring, alu, spin, s * hw, 0, 0, false);
      const disc = new T.RingGeometry(R * 0.5, R * 0.73, 36, 1); disc.rotateY(s * PI / 2); mesh(disc, std(0xb9bfc7, 0.35, 0.85, { side: T.DoubleSide }), spin, s * (hw - 0.01), 0, 0, false);
    }
    for (let i = 0; i < 22; i++) {                                                 // titanium chevrons
      const a = i / 22 * PI * 2, a2 = a + 0.07, r = R - 0.016, P3 = (x, t) => [x, Math.cos(t) * r, Math.sin(t) * r];
      tube(spin, ti, P3(-hw * 0.62, a), P3(0, a2), 0.009);
      tube(spin, ti, P3(0, a2), P3(hw * 0.62, a), 0.009);
    }
  }
  K.STYLES.rover = (b, m, g) => {
    const R = g.r, zF = -g.ws, zR = g.ws, yc = g.wy + 0.1;
    m.lunarAlu = std(0xc4cad2, 0.32, 0.9); m.lunarTi = std(0x8f949b, 0.35, 0.9);
    onWheels(b, (w) => moonWheel(w, m, R));
    const alu = m.lunarAlu, white = std(0xeef0f2, 0.55, 0.05), foil = m.foil, dark = std(0x26282c, 0.6, 0.4);
    const web = std(0x9fb3c8, 0.85, 0.0, { side: T.DoubleSide }), gold = std(0xd9a520, 0.12, 1);
    const yF = -0.36, xr = 0.62;
    // ----- chassis: rails, cross members, floor and bays -----
    for (const s of [-1, 1]) {
      rbox(b, alu, 0.06, 0.08, 3.2, s * xr, yF, 0, 0.012);
      rbox(b, alu, 0.05, 0.06, 3.0, s * (xr - 0.12), yF + 0.07, 0, 0.01);
      for (const z of [zF, zR]) {
        // double wishbones, damper and the wheel's hub motor
        for (const [y0, y1] of [[yF + 0.05, yc + 0.1], [yF - 0.03, yc - 0.12]]) pipe(b, alu, [[s * xr, y0, z - 0.32], [s * 0.93, y1, z], [s * xr, y0, z + 0.32]], 0.02, 0);
        tube(b, m.steel, [s * xr, yF + 0.18, z - 0.15], [s * 0.88, yc - 0.1, z - 0.04], 0.03);
        cyl(b, foil, 0.15, 0.12, s * 0.91, yc, z, 'x', false, undefined, 18);
        cyl(b, alu, 0.08, 0.14, s * 0.91, yc, z, 'x', false, undefined, 14);
        // fender with an extension flap
        K.fender(b, m.paint, s, z, yc, R + 0.08, 0.93, 1.44, 0.45, PI - 0.45);
      }
      // footrest and seat frames
      rbox(b, alu, 0.32, 0.02, 0.32, s * 0.3, yF + 0.12, -0.72, 0.008).rotation.x = -0.6;
    }
    for (const z of [-1.55, -0.62, 0.55, 1.55]) rbox(b, alu, 1.3, 0.06, 0.06, 0, yF, z, 0.01);
    rbox(b, alu, 1.2, 0.02, 1.15, 0, yF + 0.02, -0.04, 0.005);                       // centre floor
    // ----- forward bay: batteries and electronics under white dust covers, mirrors on top -----
    rbox(b, white, 1.1, 0.2, 0.85, 0, yF + 0.13, -1.1, 0.02);
    for (const x of [-0.3, 0.3]) rbox(b, std(0xe6edf5, 0.05, 1), 0.4, 0.012, 0.5, x, yF + 0.235, -1.1, 0.004);
    rbox(b, foil, 1.12, 0.06, 0.2, 0, yF + 0.05, -1.48, 0.01);
    // comms unit, TV camera and antennas
    rbox(b, white, 0.36, 0.24, 0.3, 0, yF + 0.38, -1.38, 0.03);
    rbox(b, dark, 0.38, 0.03, 0.32, 0, yF + 0.51, -1.38, 0.01);
    tube(b, alu, [0, yF + 0.52, -1.45], [0, 0.55, -1.5], 0.018);
    const cam = new T.Group(); cam.position.set(0, 0.6, -1.52); cam.rotation.x = 0.12; b.add(cam);
    rbox(cam, white, 0.14, 0.14, 0.24, 0, 0, 0, 0.02); cyl(cam, dark, 0.05, 0.12, 0, 0, -0.17, 'z'); cyl(cam, std(0x0c0e14, 0.05, 0.9), 0.04, 0.01, 0, 0, -0.235, 'z');
    tube(b, alu, [-0.22, yF + 0.25, -1.3], [-0.35, 1.05, -1.35], 0.018);              // high-gain mast
    const dish = new T.Group(); dish.position.set(-0.36, 1.12, -1.36); dish.rotation.set(-0.6, 0, 0.25); b.add(dish);
    mesh(new T.SphereGeometry(0.33, 20, 6, 0, PI * 2, 0, 0.62), std(0xe4e7ea, 0.4, 0.6, { side: T.DoubleSide }), dish, 0, -0.33, 0).scale.y = 0.6;
    for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2; tube(dish, alu, [0, -0.3 * 0.6 + 0.12, 0], [Math.cos(a) * 0.19, -0.33 * 0.6 + 0.33 * Math.cos(0.62) * 0.6 * -1 + 0.2, Math.sin(a) * 0.19], 0.004); }
    tube(dish, alu, [0, -0.08, 0], [0, 0.12, 0], 0.012);
    helix(b, alu, [0.3, yF + 0.36, -1.42], [0.3, 0.95, -1.42], 0.03, 14, 0.006);      // low-gain helical antenna
    tube(b, alu, [0.3, yF + 0.3, -1.42], [0.3, 0.97, -1.42], 0.008);
    // ----- crew bay: console, hand controller, webbed seats, astronaut -----
    rbox(b, alu, 0.06, 0.5, 0.06, 0, yF + 0.27, -0.55, 0.01);
    const con = rbox(b, white, 0.3, 0.26, 0.08, 0, yF + 0.6, -0.55, 0.02); con.rotation.x = 0.35;
    for (const [x, y] of [[-0.07, 0.65], [0.07, 0.65], [0, 0.55]]) cyl(b, dark, 0.04, 0.02, x, yF + y, -0.6, 'z');
    tube(b, alu, [0, yF + 0.22, -0.32], [0, yF + 0.36, -0.3], 0.015);
    rbox(b, dark, 0.12, 0.03, 0.03, 0, yF + 0.37, -0.3, 0.01);                      // T-handle
    for (const s of [-1, 1]) {
      const x = s * 0.3;
      pipe(b, alu, [[x - 0.2, yF + 0.12, -0.3], [x - 0.2, yF + 0.12, 0.2], [x - 0.2, yF + 0.55, 0.32]], 0.014, 0.05);
      pipe(b, alu, [[x + 0.2, yF + 0.12, -0.3], [x + 0.2, yF + 0.12, 0.2], [x + 0.2, yF + 0.55, 0.32]], 0.014, 0.05);
      rbox(b, web, 0.38, 0.012, 0.48, x, yF + 0.13, -0.05, 0.004);
      const back = rbox(b, web, 0.38, 0.4, 0.012, x, yF + 0.34, 0.26, 0.004); back.rotation.x = -0.3;
      tube(b, alu, [x - 0.2, yF + 0.55, 0.32], [x + 0.2, yF + 0.55, 0.32], 0.014);
      tube(b, alu, [x - 0.2, yF + 0.12, -0.3], [x + 0.2, yF + 0.12, -0.3], 0.014);
    }
    pilot(b, m, -0.3, yF + 0.1, -0.08, 1.28, white, white, gold);
    rbox(b, white, 0.4, 0.5, 0.2, -0.3, yF + 0.5, 0.16, 0.05);                       // life-support backpack
    rbox(b, std(0xa4b3c2, 0.7, 0.1), 0.42, 0.1, 0.2, -0.3, yF + 0.82, 0.14, 0.04);
    for (const s of [-1, 1]) line(b, std(0xd0d4d8, 0.8, 0.05), [[0.3 + s * 0.16, yF + 0.5, 0.26], [0.3 + s * 0.05, yF + 0.2, 0.0], [0.3, yF + 0.14, -0.2]], 0.012);
    // ----- aft bay: tool pallet with sample bags and tongs -----
    rbox(b, alu, 1.0, 0.03, 0.75, 0, yF + 0.06, 1.2, 0.008);
    rbox(b, white, 0.8, 0.34, 0.3, 0, yF + 0.25, 1.08, 0.02);
    rbox(b, foil, 0.5, 0.2, 0.25, -0.15, yF + 0.2, 1.4, 0.02);
    for (const x of [-0.42, -0.3, 0.3, 0.42]) tube(b, alu, [x, yF + 0.05, 1.45], [x - 0.04, 0.55, 1.55], 0.012);
    for (const x of [0.12, 0.3]) rbox(b, std(0xd9d2c2, 0.85, 0), 0.14, 0.18, 0.12, x, yF + 0.17, 1.42, 0.03);
    tube(b, alu, [-0.36, 0.4, 1.5], [0.42, 0.4, 1.52], 0.01);
    for (const s of [-1, 1]) { lamp(b, m, m.tail, s * 0.5, yF + 0.04, 1.6, 0.08, 0.04, 1); lamp(b, m, m.head, s * 0.48, yF + 0.04, -1.6, 0.1, 0.05, -1); }
    plate(b, yF + 0.16, 1.24, 1, 'LUNAR');
    const deck = { topY: () => yF + 0.43 }, flat = { topY: () => yF + 0.24 };
    return {
      surf: flat, deck: { z: 1.6, w: 0.5, chord: 0.2, topY: deck.topY }, hood: { z: -1.05, topY: () => yF + 0.24 }, roof: { z: -1.38, y: yF + 0.64 },
      skirt: { z0: -0.6, z1: 0.6, x: xr + 0.04, y: yF - 0.02 }, front: { z: -1.6, y: yF - 0.02, w: 0.6 }, rear: { z: 1.6, y: yF - 0.02, w: 0.55 },
      nozzles: [[-0.4, yF + 0.0, 1.55], [0.4, yF + 0.0, 1.55]],
      tops: [[flat, -1.5, -0.7]], side: { fn: () => xr + 0.03, z0: -0.6, z1: 0.6, y0: yF - 0.04, y1: yF + 0.04 }, number: { z0: -1.45, z1: -1.2, y0: yF + 0.04, y1: yF + 0.22 }
    };
  };
})(globalThis.G);
