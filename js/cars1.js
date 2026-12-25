// Car bodies, set 1: replaces body styles in G.CarKit.STYLES (see carmodels.js for the builder kit).
// Comet (late-60s fastback), Bison XL (full-size crew-cab pickup), Raptor 4x4 (classic two-door off-roader),
// Inferno (32-style highboy hot rod) and Mega Mauler (monster truck on a tube chassis).
(function (G) {
  const K = G.CarKit;
  const { STYLES, edgeZ, lamp, roundLamp, plate, door, seam, seams, seat, driver, cockpit, arches, well, grille,
    rbox, tube, bar, ball, cyl, line, fender, topRibbon, profile, L, M, P, T, mesh, std, coil } = K;
  const PI = Math.PI;

  // ---------- helpers ----------
  // Sweeps a closed cross-section along a smooth path. sec: [[out, up]] in the path's frame,
  // where "out" is horizontal and to the right of the direction of travel, "up" is roughly +y.
  function sweep(p, mat, path, sec, opt) {
    opt = opt || {};
    const curve = new T.CatmullRomCurve3(path.map(q => new T.Vector3(...q)), !!opt.closed, 'catmullrom', opt.tension === undefined ? 0.35 : opt.tension);
    const n = opt.steps || Math.max(6, path.length * 6), ref = new T.Vector3(...(opt.up || [0, 1, 0]));
    const ring = sec.concat([sec[0]]);
    const rows = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n, q = curve.getPointAt(u), t = curve.getTangentAt(u);
      const side = new T.Vector3().crossVectors(t, ref).normalize(), up = new T.Vector3().crossVectors(side, t).normalize();
      rows.push(ring.map(([a, b]) => [q.x + side.x * a + up.x * b, q.y + side.y * a + up.y * b, q.z + side.z * a + up.z * b]));
    }
    // make the faces point away from the section centre
    const r0 = rows[0], r1 = rows[1], c = [0, 1, 2].map(k => sec.reduce((s, _, j) => s + r0[j][k], 0) / sec.length);
    const v = k => [r0[1][k] - r0[0][k], r1[0][k] - r0[0][k]];
    const [ax, bx] = v(0), [ay, by] = v(1), [az, bz] = v(2);
    const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    const mid = [(r0[0][0] + r0[1][0]) / 2 - c[0], (r0[0][1] + r0[1][1]) / 2 - c[1], (r0[0][2] + r0[1][2]) / 2 - c[2]];
    if (nx * mid[0] + ny * mid[1] + nz * mid[2] < 0) rows.forEach(r => r.reverse());
    const m = mesh(L.grid(rows), mat, p, 0, 0, 0, opt.shadow);
    if (opt.caps !== false && !opt.closed) for (const [r, end] of [[rows[0], 0], [rows[n], 1]]) {
      const ctr = [0, 1, 2].map(k => r.slice(0, -1).reduce((s, q) => s + q[k], 0) / (r.length - 1)), pos = [];
      for (let j = 0; j < r.length - 1; j++) {
        const a = r[j], b = r[j + 1];
        if (end) pos.push(...ctr, ...a, ...b); else pos.push(...ctr, ...b, ...a);
      }
      const gg = new T.BufferGeometry(); gg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); gg.computeVertexNormals();
      mesh(gg, mat, p, 0, 0, 0, false);
    }
    return m;
  }
  // rounded-rectangle cross-section [w x h] for sweep, centred on the path (or offset by ox, oy)
  function rsec(w, h, r, ox, oy) {
    const out = [], a = w / 2 - r, b = h / 2 - r;
    for (const [cx, cy, a0] of [[a, b, 0], [-a, b, PI / 2], [-a, -b, PI], [a, -b, PI * 1.5]])
      for (let i = 0; i <= 3; i++) { const t = a0 + PI / 2 * i / 3; out.push([(ox || 0) + cx + Math.cos(t) * r, (oy || 0) + cy + Math.sin(t) * r]); }
    return out;
  }
  // points on the body side at height y, from z0 to z1, pushed out by d
  const sidePts = (body, s, z0, z1, y, d, n) => {
    const pts = [];
    for (let i = 0; i <= (n || 10); i++) { const z = z0 + (z1 - z0) * i / (n || 10); pts.push([s * (body.sideX(z, y) + d), y, z]); }
    return pts;
  };
  // a moulding around a wheel arch on the body side
  function archTrim(p, mat, body, s, a, d, r, from, to) {
    const pts = [];
    for (let i = 0; i <= 14; i++) {
      const t = (from === undefined ? 0.08 : from) + ((to === undefined ? PI - 0.08 : to) - (from === undefined ? 0.08 : from)) * i / 14;
      const z = a.z - Math.cos(t) * (a.r + (d || 0)), y = a.y + Math.sin(t) * (a.r + (d || 0));
      pts.push([s * (body.sideX(z, y) + 0.004), y, z]);
    }
    return line(p, mat, pts, r || 0.012);
  }
  // chrome bullet mirror on a short stalk
  function bulletMirror(p, mats, s, x, y, z) {
    bar(p, mats.chrome, [[s * (x - 0.03), y - 0.02, z + 0.04], [s * (x + 0.05), y + 0.04, z + 0.02], [s * (x + 0.08), y + 0.07, z]], 0.014);
    ball(p, mats.chrome, 0.06, s * (x + 0.1), y + 0.08, z, 1.05, 0.85, 1.25);
    cyl(p, mats.mirrorGlass, 0.05, 0.01, s * (x + 0.1), y + 0.08, z + 0.07, 'z');
  }
  // squared door mirror of a modern truck
  function truckMirror(p, mats, s, x, y, z, big) {
    const k = big || 1;
    rbox(p, mats.trim, 0.12, 0.08, 0.1, s * (x + 0.04), y, z, 0.03);
    bar(p, mats.trim, [[s * (x + 0.06), y, z], [s * (x + 0.16), y + 0.04, z + 0.01]], 0.025);
    rbox(p, mats.paint, 0.2 * k, 0.3 * k, 0.1, s * (x + 0.24 * k), y + 0.1, z + 0.01, 0.04);
    rbox(p, mats.mirrorGlass, 0.17 * k, 0.26 * k, 0.012, s * (x + 0.24 * k), y + 0.1, z + 0.062, 0.006);
    rbox(p, mats.amber, 0.12 * k, 0.025, 0.02, s * (x + 0.25 * k), y + 0.24 * k, z - 0.04, 0.008);
  }
  // wiper arm lying on the windscreen base
  function wiper(p, mats, x0, y0, z0, x1, y1, z1) { bar(p, mats.trim, [[x0, y0, z0], [x1, y1, z1]], 0.009); }
  // flat-faced rectangular lamp with a chrome or dark bezel and lit lens set into a vertical face
  function rectLamp(p, bezel, lens, x, y, z, w, h, dir, r) {
    rbox(p, bezel, w + 0.04, h + 0.04, 0.06, x, y, z - dir * 0.015, r === undefined ? 0.02 : r);
    rbox(p, lens, w, h, 0.04, x, y, z + dir * 0.008, r === undefined ? 0.015 : r * 0.8);
  }
  // round lamp facing along z with a bezel ring, reflector and domed lens
  function headlamp(p, mats, x, y, z, r, dir, bezel) {
    const ring = new T.TorusGeometry(r * 1.08, r * 0.16, 8, 28); mesh(ring, bezel || mats.chrome, p, x, y, z + dir * 0.012);
    cyl(p, mats.well, r * 1.05, 0.06, x, y, z - dir * 0.02, 'z', false, undefined, 24);
    cyl(p, mats.reflector, r * 0.98, 0.012, x, y, z + dir * 0.006, 'z', false, undefined, 24);
    ball(p, mats.lensGlass, r * 0.96, x, y, z + dir * 0.004, 1, 1, 0.28);
    ball(p, mats.head, r * 0.3, x, y, z + dir * 0.012, 1, 1, 0.4);
  }
  // extra materials shared by these cars (made per build so dispose() can free them)
  function extras(m) {
    m.mirrorGlass = m.mirrorGlass || std(0xc8d4e0, 0.05, 1);
    m.reflector = m.reflector || std(0xe9eef3, 0.12, 1);
    m.lensGlass = m.lensGlass || new T.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.02, metalness: 0, transmission: 0, transparent: true, opacity: 0.38, clearcoat: 1, depthWrite: false });
    m.rubber = m.rubber || std(0x101113, 0.9, 0);
    m.plastic = m.plastic || std(0x1a1c1f, 0.62, 0.05);
    m.engine = m.engine || std(0x2a2d33, 0.45, 0.6);
    m.drl = m.drl || M.glow(0xeaf4ff, 2.2);
    m.fog = m.fog || std(0xfff6d8, 0.1, 0.2, { emissive: 0xfff0c0, emissiveIntensity: 0.6 });
    return m;
  }

  // visual-only track tweaks (track is not used by the physics): wheels tucked into the arches
  const geomPatch = (id, o) => { const c = G.CARS.find(q => q.id === id); if (c) Object.assign(c.geom, o); };
  geomPatch('comet', { track: 0.95 });

  // ---------- 1. Comet: late-60s American fastback ----------
  STYLES.coupe = (b, m, g) => {
    extras(m);
    const body = L.body(b, { keys: [[-2.45, -0.3, 0.1, 0.9, 0.3, 0.8, 0.015], [-2.32, -0.37, 0.19, 0.97, 0.36, 0.84, 0.025], [-1.45, -0.4, 0.23, 1.0, 0.41, 0.86, 0.04],
      [-0.75, -0.41, 0.24, 0.98, 0.45, 0.86, 0.04], [0.25, -0.42, 0.24, 0.97, 0.46, 0.86, 0.04], [1.15, -0.41, 0.27, 1.05, 0.48, 0.86, 0.035], [1.95, -0.39, 0.28, 1.03, 0.49, 0.83, 0.03], [2.42, -0.3, 0.27, 0.97, 0.48, 0.79, 0.02]],
      arches: arches(g, -0.25, 0.555), inner: well(g), flare: 0.045, round: [0.14, 0.1], crown: 0.035, sharp: 0.3 }, m.paint, m.well);
    const cab = L.cabin(b, body, { roof: [[-0.8, 0.46], [-0.35, 0.82], [-0.08, 0.955], [0.45, 0.985], [0.9, 0.9], [1.45, 0.69], [1.86, 0.52]], base: 0.8, top: 0.62, paintRoof: [-0.07, 0.8], solid: 0.6, frame: 0.024, crown: 0.045 }, m);
    cockpit(b, m, body, -0.75, 1.05, 0.76, 0.32, 0.86, 0.15);
    const zf = -2.45, zr = 2.42;
    // full-width grille with the quad headlamps set inside it
    rbox(b, m.chrome, 1.66, 0.3, 0.06, 0, 0.12, zf + 0.012, 0.05);
    rbox(b, m.well, 1.58, 0.24, 0.05, 0, 0.12, zf - 0.006, 0.04);
    for (let i = 0; i < 6; i++) rbox(b, m.steel, 0.66, 0.012, 0.02, 0, 0.025 + i * 0.038, zf - 0.03, 0.004);
    for (let i = -3; i <= 3; i++) rbox(b, m.steel, 0.012, 0.2, 0.02, i * 0.1, 0.12, zf - 0.03, 0.004);
    rbox(b, m.chrome, 0.16, 0.05, 0.03, 0, 0.12, zf - 0.04, 0.015);
    for (const s of [-1, 1]) for (const x of [0.5, 0.67]) headlamp(b, m, s * x, 0.12, zf - 0.03, 0.068, -1);
    // chrome blade bumpers that wrap round the corners
    const bladeF = rsec(0.07, 0.11, 0.03), bumpF = [];
    for (let i = 0; i <= 10; i++) { const x = -0.92 + i * 0.184; bumpF.push([x, -0.07, zf - 0.07 + Math.pow(Math.abs(x) / 0.92, 3) * 0.12]); }
    sweep(b, m.chrome, [[-0.96, -0.07, -2.18], ...bumpF, [0.96, -0.07, -2.18]], bladeF, { steps: 40 });
    for (const s of [-1, 1]) {
      rectLamp(b, m.chrome, m.amber, s * 0.56, -0.22, edgeZ(body, 0.6, -0.22) + 0.012, 0.16, 0.045, -1, 0.01);   // parking lamps in the valance
      rbox(b, m.amber, 0.03, 0.05, 0.1, s * (body.sideX(-2.15, 0.2) + 0.005), 0.2, -2.15, 0.012);               // side markers
      rbox(b, m.tail, 0.03, 0.05, 0.1, s * (body.sideX(2.2, 0.2) + 0.005), 0.2, 2.2, 0.012);
    }
    plate(b, -0.24, zf - 0.005, -1, 'COMET');
    // tail: black panel with three vertical lamps a side, fuel cap, bumper and plate
    rbox(b, m.trim, 1.62, 0.2, 0.05, 0, 0.3, zr + 0.003, 0.04);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) rectLamp(b, m.chrome, m.tail, s * (0.32 + i * 0.165), 0.3, zr + 0.02, 0.12, 0.14, 1, 0.012);
    cyl(b, m.chrome, 0.06, 0.03, 0, 0.3, zr + 0.03, 'z'); cyl(b, m.trim, 0.04, 0.03, 0, 0.3, zr + 0.04, 'z');
    const bumpR = [];
    for (let i = 0; i <= 10; i++) { const x = -0.92 + i * 0.184; bumpR.push([x, 0.06, zr + 0.06 - Math.pow(Math.abs(x) / 0.92, 3) * 0.1]); }
    sweep(b, m.chrome, [[-0.95, 0.06, 2.2], ...bumpR, [0.95, 0.06, 2.2]].reverse(), rsec(0.07, 0.1, 0.03), { steps: 40 });
    plate(b, -0.12, zr, 1, 'COMET');
    rbox(b, m.trim, 1.5, 0.08, 0.16, 0, -0.33, zr - 0.06, 0.03);
    // body side: door, handle, quarter scoop, rocker moulding, arch lips, mirror, antenna
    door(b, m, body, -0.72, 0.62, -0.32, 0.4);
    for (const s of [-1, 1]) {
      for (const a of arches(g, -0.25, 0.555)) archTrim(b, m.chrome, body, s, a, 0.008, 0.01);
      line(b, m.chrome, sidePts(body, s, -0.8, 0.8, -0.33, 0.006), 0.014);
      // side scoop ahead of the rear wheel
      P.sidePatch(b, m.well, body.sideX, 0.66, 0.84, 0.06, 0.2, s);
      line(b, m.chrome, [[s * (body.sideX(0.64, 0.21) + 0.01), 0.21, 0.64], [s * (body.sideX(0.84, 0.21) + 0.008), 0.21, 0.84]], 0.008);
      bulletMirror(b, m, s, 0.86, 0.43, -0.62);
      wiper(b, m, s * 0.05 - 0.2, cab.topY(-0.74, 0) + 0.02, -0.72, s * 0.05 + 0.25, cab.topY(-0.62, 0) + 0.02, -0.6);
      rbox(b, m.chrome, 0.03, 0.012, 0.02, s * 0.72, body.topY(-2.3, 0.72) + 0.005, -2.3, 0.004);   // hood pins
    }
    tube(b, m.chrome, [0.92, 0.42, -1.9], [0.95, 0.95, -1.94], 0.006);
    topRibbon(b, m.paint, cab, 1.52, 1.86, -0.66, 0.66, 0.006);                      // painted tail of the fastback below the rear glass
    line(b, m.chrome, [-0.6, -0.3, 0, 0.3, 0.6].map(x => [x, cab.topY(1.52, x) + 0.012, 1.52]), 0.01);
    seams(b, m, body, -2.36, -0.82, 0.78); seam(b, m, body, -0.81, 0.82);
    seams(b, m, body, 1.88, 2.38, 0.7); seam(b, m, body, 1.88, 0.7);
    return {
      surf: body, deck: { z: 2.42, w: 0.76, chord: 0.28, topY: body.topY }, hood: { z: -1.6, topY: body.topY }, roof: { z: 0.3, y: cab.topY(0.3) },
      skirt: { z0: -0.8, z1: 0.8, x: 0.98, y: -0.41 }, front: { z: -2.45, y: -0.32, w: 0.86 }, rear: { z: 2.42, y: -0.32, w: 0.76 },
      nozzles: [[-0.55, -0.34, 2.32], [0.55, -0.34, 2.32]],
      tops: [[body, -2.4, -0.82], [cab, -0.05, 0.78], [body, 1.88, 2.4]], side: { fn: body.sideX, z0: -0.85, z1: 0.85, y0: -0.25, y1: 0.3 },
      stockDecal: 'stripes', stockWing: 'lip'
    };
  };

  // ---------- pickup pieces shared by Bison and Mauler ----------
  // open load bed sitting on a body whose deck drops to the bed floor behind the cab
  function bed(p, m, body, o) {
    const { z0, z1, floor, top, x, t } = o;
    for (const s of [-1, 1]) {
      rbox(p, m.paint, t, top - floor + 0.02, z1 - z0, s * (x - t / 2), (top + floor) / 2, (z0 + z1) / 2, 0.02);
      rbox(p, m.plastic, t + 0.03, 0.035, z1 - z0 + 0.02, s * (x - t / 2), top + 0.012, (z0 + z1) / 2, 0.012);   // rail caps
      for (const z of [z0 + 0.25, z1 - 0.2]) cyl(p, m.steel, 0.018, 0.02, s * (x - t - 0.005), top - 0.08, z, 'x', false, undefined, 8);   // tie-down hooks
    }
    rbox(p, m.paint, 2 * x - 0.02, top - floor + 0.02, t, 0, (top + floor) / 2, z0 + t / 2, 0.02);                  // front wall
    rbox(p, m.plastic, 2 * x + 0.01, 0.035, t + 0.03, 0, top + 0.012, z0 + t / 2, 0.012);
    rbox(p, m.liner, 2 * x - 2 * t, 0.02, z1 - z0 - t, 0, floor + 0.012, (z0 + z1 + t) / 2, 0.005);                  // liner floor
    for (let i = -4; i <= 4; i++) rbox(p, m.liner, 0.05, 0.03, z1 - z0 - t - 0.1, i * (x - t) / 4.6, floor + 0.03, (z0 + z1 + t) / 2, 0.01);
    if (o.wz !== undefined) for (const s of [-1, 1]) rbox(p, m.liner, 0.28, 0.2, 0.62, s * (x - t - 0.14), floor + 0.1, o.wz, 0.06);               // wheel tubs inside the bed
  }
  // tailgate with handle and lettered recess
  function tailgate(p, m, z, y0, y1, x) {
    rbox(p, m.paint, 2 * x - 0.03, y1 - y0, 0.08, 0, (y0 + y1) / 2, z, 0.03);
    rbox(p, m.plastic, 2 * x + 0.0, 0.035, 0.11, 0, y1 + 0.01, z, 0.012);
    rbox(p, m.plastic, 0.3, 0.07, 0.03, 0, y1 - 0.12, z + 0.045, 0.02);
    rbox(p, m.chrome, 0.2, 0.025, 0.02, 0, y1 - 0.12, z + 0.06, 0.008);
    for (const s of [-1, 1]) line(p, m.well, [[s * (x - 0.01), y0 + 0.02, z + 0.042], [s * (x - 0.01), y1 - 0.01, z + 0.042]], 0.006);
  }

  // ---------- 2. Bison XL: modern full-size crew-cab pickup ----------
  geomPatch('bison', { track: 1.13 });
  STYLES.truck = (b, m, g) => {
    extras(m); m.liner = m.liner || std(0x1b1c1e, 0.95, 0);
    const ay = g.wy + 0.1, ar = g.r + 0.09;
    const body = L.body(b, { keys: [[-2.66, -0.16, 0.5, 1.06, 0.76, 0.98, 0.015], [-2.55, -0.2, 0.56, 1.1, 0.82, 1.02, 0.03], [-1.05, -0.24, 0.6, 1.11, 0.86, 1.03, 0.04],
      [-0.9, -0.25, 0.58, 1.1, 0.84, 1.04, 0.02], [0.84, -0.25, 0.58, 1.1, 0.84, 1.04, 0.02], [0.96, -0.25, 0.58, 1.1, 0.62, 1.06, 0.0], [2.62, -0.2, 0.56, 1.1, 0.62, 1.06, 0.0]],
      arches: arches(g, ay, ar), inner: g.track - 0.36, flare: 0.02, round: [0.12, 0.05], crown: 0.02, sharp: 0.75 }, m.paint, m.well);
    const cab = L.cabin(b, body, { roof: [[-1.0, 0.86], [-0.55, 1.36], [-0.32, 1.5], [0.55, 1.52], [0.82, 1.49], [0.9, 0.86]], base: 1.0, top: 0.9, paintRoof: [-0.32, 0.86], pillar: [-0.04, 0.08], solid: 0.66, sharp: 0.6, frame: 0.035, crown: 0.03 }, m);
    cockpit(b, m, body, -0.95, 0.82, 0.96, -0.2, 1.0, 0.12);
    seat(b, m, -0.32, 0.72, 0.55, 0.95); seat(b, m, 0.32, 0.72, 0.55, 0.95);
    rbox(b, m.trim, 1.46, 0.36, 0.02, 0, 1.22, 0.895, 0.04);
    rbox(b, m.glass, 1.4, 0.3, 0.02, 0, 1.22, 0.91, 0.04).renderOrder = 2;                    // rear window
    bed(b, m, body, { z0: 0.94, z1: 2.56, floor: 0.62, top: 0.98, x: 1.08, t: 0.08, wz: g.ws });
    tailgate(b, m, 2.62, 0.3, 0.97, 1.08);
    const zf = -2.66;
    // big grille: chrome frame, dark mesh, two heavy bars and a blank badge
    rbox(b, m.chrome, 1.62, 0.56, 0.08, 0, 0.42, zf + 0.0, 0.07);
    rbox(b, m.well, 1.48, 0.44, 0.06, 0, 0.42, zf - 0.02, 0.05);
    for (let i = 0; i < 8; i++) P.box(b, m.plastic, 1.44, 0.018, 0.02, 0, 0.23 + i * 0.054, zf - 0.04);
    for (let j = 0; j < 13; j++) P.box(b, m.plastic, 0.018, 0.42, 0.03, -0.66 + j * 0.11, 0.42, zf - 0.035);
    for (const y of [0.36, 0.52]) rbox(b, m.chrome, 1.5, 0.045, 0.04, 0, y, zf - 0.065, 0.015);
    rbox(b, m.steel, 0.26, 0.13, 0.04, 0, 0.44, zf - 0.08, 0.04);
    for (const s of [-1, 1]) {
      // headlamp units with an LED strip
      rbox(b, m.trim, 0.3, 0.22, 0.06, s * 0.96, 0.5, zf - 0.005, 0.04);
      rbox(b, m.reflector, 0.13, 0.13, 0.03, s * 0.91, 0.52, zf - 0.03, 0.05);
      ball(b, m.lensGlass, 0.065, s * 0.91, 0.52, zf - 0.04, 1, 1, 0.3);
      rbox(b, m.reflector, 0.08, 0.13, 0.03, s * 1.03, 0.52, zf - 0.03, 0.03);
      rbox(b, m.drl, 0.26, 0.022, 0.02, s * 0.96, 0.42, zf - 0.04, 0.008);
      rbox(b, m.amber, 0.05, 0.12, 0.04, s * (body.sideX(-2.5, 0.52) - 0.01), 0.52, -2.5, 0.01);
      // fender flares, mirrors, step bars, mud flaps
      for (const z of [-g.ws, g.ws]) fender(b, m.plastic, s, z, ay, ar + 0.02, 0.98, 1.24, 0.08, PI - 0.08);
      truckMirror(b, m, s, 1.02, 0.92, -0.86, 1.1);
      sweep(b, m.plastic, [[s * 1.2, -0.26, -0.88], [s * 1.21, -0.26, 0.72]], rsec(0.2, 0.06, 0.025));
      for (const z of [-0.6, 0.0, 0.5]) tube(b, m.trim, [s * 1.12, -0.27, z], [s * 0.9, -0.22, z], 0.03);
      handleBar(b, m, body, s, -0.3, 0.5); handleBar(b, m, body, s, 0.52, 0.5);
      rectLamp(b, m.trim, m.tail, s * 1.04, 0.72, 2.63, 0.1, 0.36, 1, 0.02);
      rbox(b, m.head, 0.08, 0.06, 0.02, s * 1.04, 0.6, 2.665, 0.01);
      rectLamp(b, m.trim, m.fog, s * 0.72, -0.06, zf - 0.14, 0.12, 0.06, -1, 0.02);
    }
    // front bumper, skid plate, tow hooks
    sweep(b, m.chrome, [[-1.12, 0.0, -2.4], [-1.08, 0.0, -2.74], [-0.6, 0.0, -2.8], [0.6, 0.0, -2.8], [1.08, 0.0, -2.74], [1.12, 0.0, -2.4]], rsec(0.1, 0.26, 0.04), { steps: 40 });
    rbox(b, m.plastic, 1.9, 0.12, 0.2, 0, -0.18, -2.7, 0.04);
    rbox(b, m.trim, 0.9, 0.05, 0.04, 0, -0.105, -2.85, 0.02);
    rbox(b, m.steel, 1.1, 0.04, 0.5, 0, -0.26, -2.5, 0.015).rotation.x = 0.3;
    for (const s of [-1, 1]) cyl(b, m.accent, 0.05, 0.12, s * 0.42, -0.18, -2.82, 'y', false, undefined, 10);
    plate(b, -0.0, -2.851, -1, 'BISON');
    // rear bumper with step pads, hitch receiver and ball
    sweep(b, m.chrome, [[1.1, 0.12, 2.42], [1.08, 0.12, 2.72], [0.6, 0.12, 2.76], [-0.6, 0.12, 2.76], [-1.08, 0.12, 2.72], [-1.1, 0.12, 2.42]], rsec(0.1, 0.24, 0.04), { steps: 40 });
    for (const s of [-1, 1]) rbox(b, m.plastic, 0.3, 0.02, 0.06, s * 0.75, 0.245, 2.73, 0.008);
    rbox(b, m.trim, 0.12, 0.12, 0.3, 0, -0.12, 2.75, 0.015);
    rbox(b, m.steel, 0.08, 0.025, 0.18, 0, -0.1, 2.92, 0.006);
    cyl(b, m.steel, 0.012, 0.06, 0, -0.06, 2.97, 'y'); ball(b, m.chrome, 0.04, 0, -0.01, 2.97);
    plate(b, 0.08, 2.8, 1, 'BISON');
    // hood: power dome and vents
    topRibbon(b, m.paint, body, -2.45, -1.1, -0.42, 0.42, 0.025);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) rbox(b, m.plastic, 0.18, 0.014, 0.025, s * 0.62, body.topY(-1.55 + i * 0.06, s * 0.62) + 0.006, -1.55 + i * 0.06, 0.005);
    for (const x of [-0.5, -0.25, 0, 0.25, 0.5]) rbox(b, m.amber, 0.1, 0.03, 0.05, x, cab.topY(-0.3, x) + 0.012, -0.3, 0.012);   // cab marker lamps
    tube(b, m.trim, [-0.95, 0.86, -0.95], [-0.97, 1.6, -0.97], 0.006);
    for (const s of [-1, 1]) wiper(b, m, s * 0.1 - 0.35, 0.9, -0.96, s * 0.1 + 0.15, 1.0, -0.86);
    door(b, m, body, -0.88, -0.05, -0.2, 0.82); door(b, m, body, 0.02, 0.7, -0.2, 0.82);
    seams(b, m, body, -2.5, -1.05, 0.98); seam(b, m, body, -1.04, 0.98);
    for (const s of [-1, 1]) line(b, m.well, sidePts(body, s, 0.95, 2.6, 0.62, 0.003), 0.006);
    return {
      surf: body, deck: { z: 2.6, w: 1.0, chord: 0.14, topY: () => 0.99 }, hood: { z: -1.75, topY: body.topY }, roof: { z: 0.2, y: cab.topY(0.2) },
      skirt: { z0: -0.84, z1: 0.68, x: 1.14, y: -0.24 }, front: { z: -2.82, y: -0.1, w: 1.05 }, rear: { z: 2.75, y: -0.12, w: 0.95 },
      nozzles: [[0.72, -0.22, 2.56]],
      tops: [[body, -2.6, -1.05], [cab, -0.3, 0.84]], side: { fn: body.sideX, z0: -0.86, z1: 0.68, y0: 0.0, y1: 0.55 }
    };
  };
  function handleBar(p, m, body, s, z, y) {
    rbox(p, m.trim, 0.04, 0.05, 0.22, s * (body.sideX(z, y) + 0.008), y, z, 0.02);
    rbox(p, m.chrome, 0.03, 0.03, 0.18, s * (body.sideX(z, y) + 0.025), y, z, 0.012);
  }

  // ---------- 3. Raptor 4x4: classic two-door off-roader with a hard top ----------
  geomPatch('raptor', { track: 1.04 });
  STYLES.jeep = (b, m, g) => {
    extras(m);
    const ay = g.wy + 0.1, zf = -2.08, zr = 2.06;
    // narrow engine box between flat fenders, and a slab-sided tub
    const nose = L.body(b, { keys: [[zf, -0.04, 0.3, 0.64, 0.56, 0.61, 0.012], [-0.7, -0.04, 0.3, 0.66, 0.6, 0.63, 0.02]], flare: 0, round: [0.03, 0.02], inner: 0.4, crown: 0.02, sharp: 0.85 }, m.paint, m.well);
    const tub = L.body(b, { keys: [[-0.8, -0.1, 0.3, 0.92, 0.56, 0.9, 0.0], [zr, -0.1, 0.3, 0.92, 0.56, 0.9, 0.0]],
      arches: [{ z: g.ws, y: ay, r: g.r + 0.08 }], inner: g.track - 0.36, flare: 0, round: [0.03, 0.07], crown: 0.0, sharp: 0.9 }, m.paint, m.well);
    const cab = L.cabin(b, tub, { roof: [[-0.72, 0.57], [-0.61, 1.17], [-0.53, 1.22], [1.92, 1.23], [2.01, 1.18], [2.05, 0.57]], base: 0.89, top: 0.84, paintRoof: [-0.52, 1.98], pillar: [0.5, 0.64], sharp: 0.85, frame: 0.03, crown: 0.02 }, m);
    cockpit(b, m, tub, -0.72, 1.95, 0.86, 0.2, 0.98, 0.08);
    seat(b, m, -0.3, 0.46, 1.25, 0.9); seat(b, m, 0.3, 0.46, 1.25, 0.9);
    rbox(b, m.glass, 1.5, 0.42, 0.02, 0, 0.95, 2.065, 0.04).renderOrder = 2;
    for (const s of [-1, 1]) {
      // flat fenders over the front wheels
      profile(b, m.paint, [[zf + 0.01, 0.3], [zf + 0.01, 0.42], [-1.93, 0.53], [-0.98, 0.53], [-0.84, 0.36], [-0.79, -0.08], [-0.9, -0.08], [-0.96, 0.3], [-1.07, 0.43], [-1.86, 0.43], [-1.97, 0.3]], 0.62, 0.02, s * 0.94);
      rbox(b, m.plastic, 0.02, 0.06, 0.88, s * 1.255, 0.48, -1.45, 0.01);
      fender(b, m.plastic, s, g.ws, ay, g.r + 0.08, 0.88, 1.3, 0.04, PI - 0.04);
      // round headlamp, turn signal, slotted grille is drawn below
      headlamp(b, m, s * 0.45, 0.3, zf - 0.005, 0.095, -1);
      rectLamp(b, m.chrome, m.amber, s * 0.45, 0.1, zf - 0.005, 0.07, 0.05, -1, 0.02);
      rectLamp(b, m.trim, m.amber, s * 1.1, 0.48, zf + 0.1, 0.08, 0.04, -1, 0.012);
      // exposed door hinges, handle, hood latches
      for (const y of [0.1, 0.42]) {
        rbox(b, m.steel, 0.03, 0.07, 0.1, s * 0.935, y, -0.66, 0.01);
        cyl(b, m.steel, 0.016, 0.09, s * 0.95, y, -0.69, 'y', false, undefined, 8);
      }
      rbox(b, m.trim, 0.03, 0.035, 0.12, s * 0.935, 0.44, 0.38, 0.012);
      bar(b, m.rubber, [[s * 0.63, 0.5, -1.55], [s * 0.68, 0.5, -1.55], [s * 0.7, 0.45, -1.56]], 0.018);
      bar(b, m.rubber, [[s * 0.63, 0.5, -1.15], [s * 0.68, 0.5, -1.15], [s * 0.7, 0.45, -1.16]], 0.018);
      // mirror on an arm from the windscreen frame
      bar(b, m.trim, [[s * 0.9, 0.6, -0.68], [s * 1.04, 0.72, -0.7]], 0.014);
      rbox(b, m.trim, 0.04, 0.2, 0.15, s * 1.08, 0.76, -0.7, 0.03).rotation.y = s * 0.3;
      // rock sliders
      sweep(b, m.trim, [[s * 0.98, -0.14, -0.76], [s * 0.98, -0.14, 0.62]], rsec(0.08, 0.08, 0.035));
      for (const z of [-0.5, 0.0, 0.45]) tube(b, m.trim, [s * 0.98, -0.14, z], [s * 0.8, -0.1, z], 0.025);
      // tail lamps, fuel filler
      rectLamp(b, m.trim, m.tail, s * 0.78, 0.3, zr + 0.01, 0.12, 0.2, 1, 0.015);
      cyl(b, m.chrome, 0.05, 0.03, s * 0.93, 0.36, 1.85, 'x');
      // roof rack rails
      sweep(b, m.trim, [[s * 0.76, 1.35, -0.42], [s * 0.76, 1.35, 1.86]], rsec(0.04, 0.04, 0.015));
      for (const z of [-0.3, 0.6, 1.5]) tube(b, m.trim, [s * 0.76, 1.35, z], [s * 0.78, cab.topY(z, s * 0.78) - 0.01, z], 0.018);
    }
    for (const z of [-0.42, 0.1, 0.62, 1.14, 1.66]) tube(b, m.trim, [-0.76, 1.35, z], [0.76, 1.35, z], 0.018);
    rbox(b, m.plastic, 0.5, 0.12, 0.22, 0.3, 1.42, 1.1, 0.03);                             // strapped stowage box
    // slotted grille
    rbox(b, m.trim, 0.5, 0.42, 0.02, 0, 0.26, zf - 0.004, 0.02);
    for (let i = -4; i <= 4; i++) rbox(b, m.paint, 0.035, 0.4, 0.04, i * 0.055, 0.26, zf - 0.012, 0.012);
    seam(b, m, nose, -0.74, 0.6);
    for (const s of [-1, 1]) line(b, m.well, [[s * 0.62, 0.57, -2.05], [s * 0.64, 0.61, -0.76]], 0.006);
    // windscreen hinges and wipers
    for (const s of [-1, 1]) { cyl(b, m.steel, 0.025, 0.12, s * 0.72, 0.6, -0.72, 'x', false, undefined, 8); wiper(b, m, s * 0.1 - 0.3, 0.62, -0.715, s * 0.1 + 0.15, 0.85, -0.68); }
    // steel bumpers with shackles and a winch
    rbox(b, m.trim, 2.1, 0.17, 0.2, 0, -0.08, -2.2, 0.025);
    cyl(b, m.trim, 0.09, 0.5, 0, 0.08, -2.2, 'x', false, undefined, 16);
    cyl(b, m.steel, 0.07, 0.4, 0, 0.08, -2.2, 'x', false, undefined, 16);
    for (const s of [-1, 1]) {
      const sh = mesh(new T.TorusGeometry(0.05, 0.016, 6, 14), m.accent, b, s * 0.62, -0.08, -2.32); sh.rotation.y = PI / 2;
      rbox(b, m.trim, 0.12, 0.16, 0.25, s * 0.85, -0.1, -2.0, 0.02);
    }
    rbox(b, m.trim, 1.9, 0.15, 0.18, 0, -0.1, 2.18, 0.025);
    rbox(b, m.trim, 0.1, 0.1, 0.2, 0, -0.1, 2.3, 0.01);
    plate(b, 0.08, zr, 1, 'RAPTOR');
    // spare wheel on a swing carrier
    bar(b, m.trim, [[-0.7, -0.02, 2.12], [-0.3, 0.42, 2.16], [0.3, 0.42, 2.16], [0.4, 0.0, 2.12]], 0.025);
    const spare = new T.Group(); spare.position.set(0, 0.52, 2.33); b.add(spare);
    const tyreG = new T.TorusGeometry(0.37, 0.16, 12, 32); mesh(tyreG, m.tyre, spare);
    for (let i = 0; i < 22; i++) { const a = i / 22 * PI * 2, blk = P.box(spare, m.tyre, 0.05, 0.08, 0.22, Math.cos(a) * 0.52, Math.sin(a) * 0.52, 0); blk.rotation.z = a; }
    cyl(spare, m.steel, 0.25, 0.14, 0, 0, 0.0, 'z', false, undefined, 24);
    for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; cyl(spare, m.well, 0.04, 0.15, Math.cos(a) * 0.15, Math.sin(a) * 0.15, 0.0, 'z', false, undefined, 10); }
    cyl(spare, m.chrome, 0.06, 0.2, 0, 0, 0.02, 'z', false, undefined, 12);
    // snorkel up the right-hand screen pillar
    bar(b, m.plastic, [[0.96, 0.45, -1.05], [1.0, 0.6, -0.86], [1.0, 1.1, -0.72], [0.98, 1.28, -0.66]], 0.045);
    rbox(b, m.plastic, 0.11, 0.1, 0.18, 0.98, 1.32, -0.72, 0.04);
    door(b, m, tub, -0.7, 0.45, -0.06, 0.5);
    return {
      surf: nose, deck: { z: 2.0, w: 0.82, chord: 0.2, topY: () => 1.24 }, hood: { z: -1.35, topY: nose.topY }, roof: { z: 0.6, y: 1.39 },
      skirt: { z0: -0.66, z1: 0.6, x: 0.96, y: -0.08 }, front: { z: -2.2, y: -0.12, w: 0.94 }, rear: { z: 2.18, y: -0.14, w: 0.82 },
      nozzles: [[0.6, -0.16, 1.98]],
      tops: [[nose, -2.04, -0.74], [cab, -0.5, 1.95]], side: { fn: tub.sideX, z0: -0.6, z1: 0.45, y0: 0.0, y1: 0.45 }
    };
  };

  // ---------- 4. Inferno: 32-style highboy hot rod (chopped three-window coupe) ----------
  STYLES.hotrod = (b, m, g) => {
    extras(m);
    const ay = g.wy + 0.1, ws = g.ws;
    const body = L.body(b, { keys: [[-0.8, -0.1, 0.18, 0.55, 0.44, 0.5, 0.025], [-0.1, -0.13, 0.2, 0.62, 0.45, 0.57, 0.03], [1.15, -0.13, 0.2, 0.63, 0.45, 0.58, 0.03], [1.9, 0.02, 0.17, 0.56, 0.38, 0.48, 0.03]],
      flare: 0, round: [0.04, 0.32], inner: 0.36, crown: 0.03, sharp: 0.35 }, m.paint, m.well);
    const cab = L.cabin(b, body, { roof: [[-0.74, 0.45], [-0.67, 0.84], [-0.6, 0.88], [0.42, 0.9], [0.78, 0.82], [1.12, 0.44]], base: 0.56, top: 0.5, paintRoof: [-0.6, 1.12], solid: 0.3, frame: 0.026, crown: 0.035, sharp: 0.3 }, m);
    cockpit(b, m, body, -0.75, 0.85, 0.56, 0.2, 0.84, 0.24);
    // small rear window in the back of the roof
    const rw = rbox(b, m.glass, 0.46, 0.11, 0.02, 0, cab.topY(0.86) + 0.005, 0.86, 0.05); rw.rotation.x = -0.75; rw.renderOrder = 2;
    // ladder frame with a kick-up over the rear axle
    for (const s of [-1, 1]) {
      sweep(b, m.carbon, [[s * 0.3, -0.18, -2.02], [s * 0.38, -0.2, -1.4], [s * 0.45, -0.2, -0.6], [s * 0.46, -0.2, 0.9], [s * 0.46, -0.04, ws - 0.1], [s * 0.46, -0.06, ws + 0.35], [s * 0.44, -0.16, 2.05]], rsec(0.06, 0.12, 0.015), { steps: 50 });
    }
    // grille shell with chrome bars and a radiator behind
    const shell = [];
    for (let i = 0; i < 24; i++) {
      const a = i / 24 * PI * 2, c = Math.cos(a), sn = Math.sin(a);
      const w = 0.29 * (sn < 0 ? 1 - 0.18 * -sn : 1), h = sn > 0 ? 0.33 : 0.36;
      shell.push([Math.sign(c) * Math.pow(Math.abs(c), 0.45) * w, 0.2 + Math.sign(sn) * Math.pow(Math.abs(sn), 0.45) * h, -2.02]);
    }
    sweep(b, m.paint, shell, rsec(0.06, 0.16, 0.025), { closed: true, up: [0, 0, 1], steps: 72 });
    rbox(b, m.well, 0.52, 0.64, 0.05, 0, 0.19, -1.99, 0.08);
    for (let i = -6; i <= 6; i++) rbox(b, m.chrome, 0.014, 0.6 - Math.abs(i) * 0.008, 0.02, i * 0.038, 0.19, -2.02, 0.006);
    ball(b, m.chrome, 0.03, 0, 0.56, -2.0);
    rbox(b, m.trim, 0.5, 0.5, 0.08, 0, 0.12, -1.85, 0.02);
    cyl(b, m.trim, 0.2, 0.03, 0, 0.1, -1.79, 'z', false, undefined, 16);
    // exposed V8: block, chrome valve covers, oil pan, pulleys; the blower sits on top (stockHood)
    rbox(b, m.engine, 0.46, 0.32, 0.8, 0, 0.06, -1.32, 0.05);
    rbox(b, m.engine, 0.3, 0.12, 0.7, 0, -0.13, -1.32, 0.03);
    for (const s of [-1, 1]) { const vc = rbox(b, m.chrome, 0.14, 0.08, 0.74, s * 0.2, 0.27, -1.32, 0.035); vc.rotation.z = -s * 0.55; }
    cyl(b, m.chrome, 0.1, 0.04, 0, 0.12, -1.74, 'z', false, undefined, 18);
    cyl(b, m.steel, 0.06, 0.05, 0.12, -0.05, -1.74, 'z', false, undefined, 14);
    bar(b, m.rubber, [[0, 0.22, -1.76], [0.13, 0.02, -1.76], [0, 0.02, -1.76]], 0.012);
    rbox(b, m.trim, 0.9, 0.02, 0.06, 0, 0.32, -0.77, 0.01);                           // firewall lip
    for (const s of [-1, 1]) {
      // headers sweeping down into side pipes that run under the doors
      for (let i = 0; i < 4; i++) {
        const z = -1.62 + i * 0.18;
        bar(b, m.chrome, [[s * 0.22, 0.1, z], [s * 0.42, 0.08, z + 0.03], [s * 0.6, -0.06, z + 0.12], [s * 0.7, -0.18, -0.85]], 0.028, 0.02);
      }
      sweep(b, m.chrome, [[s * 0.7, -0.18, -0.88], [s * 0.72, -0.18, -0.4], [s * 0.72, -0.18, 0.5]], rsec(0.11, 0.11, 0.05));
      sweep(b, m.trim, [[s * 0.77, -0.18, -0.35], [s * 0.77, -0.18, 0.35]], rsec(0.012, 0.06, 0.005));
      // headlamps on chrome stalks
      bar(b, m.chrome, [[s * 0.32, -0.16, -1.98], [s * 0.42, 0.1, -2.0], [s * 0.48, 0.32, -2.0]], 0.02);
      ball(b, m.chrome, 0.12, s * 0.5, 0.42, -1.96, 1, 1, 1.15);
      headlamp(b, m, s * 0.5, 0.42, -2.08, 0.1, -1);
      rectLamp(b, m.chrome, m.amber, s * 0.5, 0.25, -2.0, 0.05, 0.04, -1, 0.015);
      // hairpin radius rods to the front axle, ladder bars to the rear
      bar(b, m.chrome, [[s * 0.86, ay + 0.02, -ws], [s * 0.45, -0.2, -0.9]], 0.022);
      bar(b, m.chrome, [[s * 0.86, ay - 0.06, -ws], [s * 0.45, -0.2, -0.9]], 0.022);
      bar(b, m.chrome, [[s * 0.62, ay, ws], [s * 0.46, -0.2, 0.75]], 0.024);
      cyl(b, m.steel, 0.07, 0.24, s * 0.93, ay, -ws, 'x', false, undefined, 14);    // spindle and drum
      // teardrop tail lamps and a door mirror
      ball(b, m.chrome, 0.07, s * 0.42, 0.18, 1.86, 1, 0.75, 1.2);
      ball(b, m.tail, 0.058, s * 0.42, 0.18, 1.91, 0.9, 0.62, 0.7);
      bulletMirror(b, m, s, 0.55, 0.48, -0.66);
      rbox(b, m.chrome, 0.025, 0.03, 0.12, s * (body.sideX(0.25, 0.32) + 0.012), 0.32, 0.25, 0.01);
    }
    // dropped I-beam front axle with a transverse leaf spring
    bar(b, m.chrome, [[-0.82, ay, -ws], [-0.55, ay + 0.1, -ws], [0.55, ay + 0.1, -ws], [0.82, ay, -ws]], 0.04, 0.2);
    for (let i = 0; i < 3; i++) bar(b, m.steel, [[-0.6 + i * 0.08, ay + 0.15, -ws], [0, ay + 0.24 + i * 0.022, -ws], [0.6 - i * 0.08, ay + 0.15, -ws]], 0.012, 0.3);
    // banjo rear axle with a chrome cover
    tube(b, m.engine, [-0.86, ay, ws], [0.86, ay, ws], 0.05);
    ball(b, m.engine, 0.17, 0, ay, ws, 1, 1, 0.9); cyl(b, m.chrome, 0.12, 0.04, 0, ay, ws + 0.15, 'z');
    bar(b, m.chrome, [[0, ay, ws - 0.15], [0, ay + 0.02, 0.4]], 0.035);                  // driveshaft
    // nerf bar and plate at the back, fuel filler
    bar(b, m.chrome, [[-0.46, -0.14, 1.95], [-0.42, -0.13, 2.12], [0.42, -0.13, 2.12], [0.46, -0.14, 1.95]], 0.025, 0.2);
    plate(b, 0.02, 1.92, 1, 'INFERNO');
    cyl(b, m.chrome, 0.05, 0.03, 0, body.topY(1.68, 0) + 0.01, 1.68, 'y');
    for (const s of [-1, 1]) wiper(b, m, s * 0.04 - 0.18, 0.47, -0.73, s * 0.04 + 0.2, 0.6, -0.71);
    door(b, m, body, -0.6, 0.3, -0.08, 0.38);
    seam(b, m, body, 1.2, 0.44); seams(b, m, body, 1.2, 1.8, 0.44);
    return {
      surf: body, deck: { z: 1.88, w: 0.5, topY: body.topY }, hood: { z: -1.33, topY: () => 0.32 }, roof: { z: 0.3, y: cab.topY(0.3) },
      skirt: { z0: -0.7, z1: 0.9, x: 0.64, y: -0.13 }, front: { z: -2.05, y: -0.22, w: 0.5 }, rear: { z: 1.92, y: -0.08, w: 0.55 },
      nozzles: [[-0.72, -0.18, 0.62], [0.72, -0.18, 0.62]],
      tops: [[body, 1.22, 1.85], [cab, -0.58, 0.75]], side: { fn: body.sideX, z0: -0.78, z1: 0.6, y0: -0.08, y1: 0.4 },
      stockDecal: 'flames', stockHood: 'blower', number: { z0: 0.45, z1: 0.95, y0: -0.05, y1: 0.38 }
    };
  };

  // ---------- 5. Mega Mauler: monster truck, fibreglass pickup body on a tube chassis ----------
  // the body sits higher than the old one, so the roof contact points move up with it
  { const c = G.CARS.find(q => q.id === 'mauler'); if (c) c.geom.body = c.geom.body.map(p => p[3] ? [p[0], 1.62, p[2], p[3]] : p); }
  // long-travel shock: chrome body on top, shaft below, remote reservoir
  function shock(p, m, a, b2, spring) {
    const d = new T.Vector3(...b2).sub(new T.Vector3(...a)), mid = [a[0] + d.x * 0.45, a[1] + d.y * 0.45, a[2] + d.z * 0.45];
    tube(p, m.steel, a, mid, 0.022);
    tube(p, m.chrome, mid, b2, 0.055);
    tube(p, spring, [a[0] + d.x * 0.5, a[1] + d.y * 0.5, a[2] + d.z * 0.5], [a[0] + d.x * 0.9, a[1] + d.y * 0.9, a[2] + d.z * 0.9], 0.075);
    for (const q of [a, b2]) ball(p, m.trim, 0.04, ...q);
    cyl(p, m.chrome, 0.04, 0.22, b2[0] + Math.sign(b2[0]) * 0.1, b2[1] - 0.1, b2[2], 'y', false, undefined, 10);
  }
  STYLES.mauler = (b, m, g) => {
    extras(m); m.liner = m.liner || std(0x1b1c1e, 0.95, 0);
    const ay = g.wy + 0.1, ws = g.ws, zf = -2.28, zr = 2.28;
    const body = L.body(b, { keys: [[zf, 0.24, 0.56, 0.93, 0.8, 0.86, 0.015], [-2.17, 0.2, 0.58, 0.98, 0.86, 0.9, 0.03], [-0.95, 0.2, 0.58, 1.0, 0.9, 0.92, 0.04],
      [-0.85, 0.2, 0.57, 1.0, 0.9, 0.94, 0.02], [0.62, 0.2, 0.57, 1.0, 0.9, 0.94, 0.02], [0.72, 0.2, 0.56, 1.0, 0.64, 0.96, 0.0], [zr, 0.24, 0.55, 1.0, 0.64, 0.96, 0.0]],
      flare: 0, round: [0.12, 0.06], inner: 0.7, crown: 0.02, sharp: 0.75 }, m.paint, m.well);
    const cab = L.cabin(b, body, { roof: [[-0.95, 0.9], [-0.56, 1.46], [-0.36, 1.58], [0.42, 1.6], [0.58, 1.56], [0.66, 0.9]], base: 0.92, top: 0.84, paintRoof: [-0.36, 0.66], solid: 0.4, sharp: 0.6, frame: 0.035, crown: 0.03 }, m);
    rbox(b, m.trim, 1.3, 0.34, 0.02, 0, 1.22, 0.665, 0.04);
    rbox(b, m.glass, 1.24, 0.28, 0.02, 0, 1.22, 0.68, 0.04).renderOrder = 2;
    // single centre seat, driver and an internal roll cage seen through the glass
    topRibbon(b, m.well, body, -0.85, 0.62, -0.9, 0.9, 0.006);
    seat(b, m, 0, 0.74, 0.2, 1.0); driver(b, m, 0, 0.76, 0.14, 1.0);
    rbox(b, m.trim, 1.6, 0.1, 0.2, 0, 0.98, -0.7, 0.04);
    for (const s of [-1, 1]) {
      bar(b, m.cage, [[s * 0.78, 0.9, 0.5], [s * 0.74, 1.5, 0.48], [s * 0.6, 1.54, 0.46]], 0.035, 0.1);
      bar(b, m.cage, [[s * 0.78, 0.9, -0.82], [s * 0.72, 1.42, -0.5], [s * 0.7, 1.52, -0.3], [s * 0.74, 1.5, 0.46]], 0.035, 0.1);
      bar(b, m.cage, [[s * 0.84, 0.92, -0.6], [s * 0.82, 1.2, 0.48]], 0.03);
      bar(b, m.cage, [[s * 0.7, 1.5, 0.5], [s * 0.72, 0.68, 1.6]], 0.035);           // rear braces into the bed
    }
    bar(b, m.cage, [[-0.6, 1.54, 0.46], [0.6, 1.54, 0.46]], 0.035);
    bar(b, m.cage, [[-0.74, 1.0, 0.5], [0.74, 1.4, 0.48]], 0.03);
    // bed with a fuel cell, tailgate
    bed(b, m, body, { z0: 0.72, z1: 2.22, floor: 0.64, top: 0.92, x: 0.98, t: 0.07 });
    tailgate(b, m, zr - 0.02, 0.32, 0.91, 0.98);
    rbox(b, m.steel, 0.7, 0.26, 0.42, 0, 0.8, 1.35, 0.04);
    cyl(b, m.accent, 0.06, 0.04, 0.2, 0.94, 1.35, 'y');
    // face: grille, square headlamps, light pod on the roof
    rbox(b, m.trim, 1.3, 0.34, 0.06, 0, 0.56, zf + 0.0, 0.05);
    for (let i = 0; i < 6; i++) P.box(b, m.chrome, 1.18, 0.02, 0.02, 0, 0.44 + i * 0.048, zf - 0.035);
    for (const s of [-1, 1]) {
      rbox(b, m.trim, 0.26, 0.2, 0.06, s * 0.82, 0.62, zf + 0.02, 0.03);
      headlamp(b, m, s * 0.82, 0.62, zf - 0.02, 0.075, -1, m.trim);
      rectLamp(b, m.trim, m.amber, s * 0.82, 0.42, zf - 0.0, 0.14, 0.05, -1, 0.012);
      rectLamp(b, m.trim, m.tail, s * 0.94, 0.66, zr + 0.0, 0.08, 0.32, 1, 0.012);
      truckMirror(b, m, s, 0.98, 0.98, -0.84, 0.9);
      handleBar(b, m, body, s, 0.18, 0.78);
    }
    rbox(b, m.carbon, 1.3, 0.12, 0.14, 0, cab.topY(-0.25) + 0.09, -0.25, 0.03);
    for (let i = 0; i < 6; i++) rbox(b, m.drl, 0.16, 0.07, 0.02, -0.55 + i * 0.22, cab.topY(-0.25) + 0.09, -0.325, 0.02);
    for (const s of [-1, 1]) tube(b, m.carbon, [s * 0.6, cab.topY(-0.25, 0.6), -0.25], [s * 0.6, cab.topY(-0.25) + 0.05, -0.25], 0.02);
    plate(b, 0.48, zr + 0.015, 1, 'MAULER');
    // tube chassis: rails, cross members, body mounts
    for (const s of [-1, 1]) {
      sweep(b, m.cage, [[s * 0.5, -0.02, -2.25], [s * 0.55, -0.04, -1.0], [s * 0.55, -0.04, 1.0], [s * 0.5, -0.02, 2.25]], rsec(0.09, 0.09, 0.04), { steps: 30 });
      sweep(b, m.cage, [[s * 0.55, 0.14, -2.0], [s * 0.6, 0.14, -0.6], [s * 0.6, 0.14, 0.6], [s * 0.55, 0.14, 2.0]], rsec(0.06, 0.06, 0.028), { steps: 30 });
      for (let i = 0; i < 9; i++) { const z = -2.0 + i * 0.5; tube(b, m.cage, [s * 0.55, -0.02, z], [s * 0.6, 0.14, z + (i % 2 ? 0.25 : -0.25)], 0.022); }
      for (const z of [-1.9, -0.8, 0.8, 1.9]) rbox(b, m.rubber, 0.1, 0.08, 0.1, s * 0.6, 0.18, z, 0.02);
    }
    for (const z of [-2.2, -1.0, 0.0, 1.0, 2.2]) tube(b, m.cage, [-0.55, -0.03, z], [0.55, -0.03, z], 0.035);
    rbox(b, m.engine, 0.5, 0.36, 0.8, 0, 0.0, -0.1, 0.05);                              // transmission and transfer case
    // solid axles with big differentials, four-link bars, long-travel shocks, steering
    const spring = m.caliper;
    for (const z of [-ws, ws]) {
      const f = z < 0 ? -1 : 1;
      tube(b, m.steel, [-1.02, ay, z], [1.02, ay, z], 0.075);
      ball(b, m.steel, 0.24, 0.16, ay, z, 1, 1, 0.85);
      cyl(b, m.chrome, 0.15, 0.05, 0.16, ay, z - f * 0.19, 'z', false, undefined, 18);
      bar(b, m.cage, [[0.16, ay, z - f * 0.2], [0.05, -0.08, -f * 0.05]], 0.035);         // driveshaft
      for (const s of [-1, 1]) {
        for (const dy of [-0.12, 0.12]) bar(b, m.cage, [[s * 0.55, ay + dy, z], [s * 0.52, -0.04 + dy * 0.3, z - f * 0.85]], 0.03);
        for (const dz of [-0.24, 0.24]) shock(b, m, [s * 0.86, ay + 0.08, z + dz], [s * 0.72, 0.45, z + dz * 1.6], spring);
        rbox(b, m.rubber, 0.12, 0.1, 0.12, s * 0.7, ay + 0.2, z, 0.03);                // bump stop
        cyl(b, m.steel, 0.12, 0.16, s * 1.0, ay, z, 'x', false, undefined, 16);
      }
    }
    bar(b, m.steel, [[-0.95, ay + 0.1, -ws - 0.2], [0.95, ay + 0.1, -ws - 0.2]], 0.03);       // tie rod
    // tubular bumpers
    for (const [zb, d] of [[zf - 0.15, -1], [zr + 0.15, 1]]) {
      bar(b, m.cage, [[-0.5, -0.02, zb - d * 0.18], [-0.78, 0.05, zb], [0.78, 0.05, zb], [0.5, -0.02, zb - d * 0.18]], 0.05, 0.15);
      bar(b, m.cage, [[-0.6, 0.05, zb], [-0.45, 0.32, zb - d * 0.05], [0.45, 0.32, zb - d * 0.05], [0.6, 0.05, zb]], 0.04, 0.15);
    }
    door(b, m, body, -0.82, 0.38, 0.28, 0.86);
    seams(b, m, body, -2.2, -0.98, 0.84); seam(b, m, body, -0.97, 0.84);
    return {
      surf: body, deck: { z: 2.25, w: 0.92, chord: 0.14, topY: () => 0.93 }, hood: { z: -1.6, topY: body.topY }, roof: { z: 0.1, y: cab.topY(0.1) },
      skirt: { z0: -0.84, z1: 0.6, x: 1.02, y: 0.22 }, front: { z: zf - 0.1, y: 0.05, w: 0.9 }, rear: { z: zr + 0.05, y: 0.15, w: 0.9 },
      nozzles: [[-0.75, 0.12, 2.15], [0.75, 0.12, 2.15]],
      tops: [[body, -2.2, -0.98], [cab, -0.34, 0.64]], side: { fn: body.sideX, z0: -0.82, z1: 0.62, y0: 0.3, y1: 0.85 },
      number: { z0: 1.1, z1: 1.8, y0: 0.28, y1: 0.86 }, stockDecal: 'number', stockHood: 'blower'
    };
  };
})(globalThis.G);
