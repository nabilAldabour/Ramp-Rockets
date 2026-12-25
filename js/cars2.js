// Car bodies, set 2: replaces body styles in G.CarKit.STYLES (see carmodels.js for the builder kit).
// Falcon GT, Aurelio GT, Lumen E, Viper RS and Vesper V10 remade with realistic proportions.
(function (G) {
  const K = G.CarKit;
  const { STYLES, L, M, P, T, mesh, std, rbox, tube, bar, ball, cyl, line, plate, seat, driver, diffuser, profile } = K;
  const PI = Math.PI;

  // visual proportions: smaller wheels on a longer wheelbase, narrower track (all within 8%)
  const patch = (id, o) => { const c = G.CARS.find(q => q.id === id); if (c) Object.assign(c.geom, o); };
  patch('falcon', { r: 0.43, ws: 1.54, track: 1.0 });
  patch('viper', { r: 0.45, ws: 1.5, track: 1.0 });
  patch('tempest', { track: 0.96 });

  // ---------- extra materials, one set per car build ----------
  let hexTex = null;
  function hexTexture() {
    const a = 15, h = Math.round(Math.sqrt(3) * a);
    return M.canvasTexture(a * 3, h, (x, w) => {
      x.fillStyle = '#060607'; x.fillRect(0, 0, w, h);
      x.strokeStyle = '#4a4e55'; x.lineWidth = 2.4;
      const hexAt = (cx, cy) => {
        x.beginPath();
        for (let i = 0; i <= 6; i++) { const t = i / 6 * PI * 2; x[i ? 'lineTo' : 'moveTo'](cx + Math.cos(t) * a * 0.9, cy + Math.sin(t) * a * 0.9); }
        x.stroke();
      };
      for (const [cx, cy] of [[0, 0], [w, 0], [0, h], [w, h], [1.5 * a, h / 2], [1.5 * a, -h / 2], [1.5 * a, 1.5 * h]]) hexAt(cx, cy);
    }, 1, 1);
  }
  function kit(m) {
    if (m.c2) return m.c2;
    hexTex = hexTexture();
    const D = { side: T.DoubleSide };
    return (m.c2 = {
      hole: std(0x040405, 0.95, 0, D),
      hex: std(0xffffff, 0.55, 0.5, Object.assign({ map: hexTex }, D)),
      housing: std(0x101216, 0.22, 0.85, D),
      chromeD: std(0x5c636c, 0.2, 1, D),
      led: M.glow(0xf4f9ff, 2.6),
      red: M.glow(0xff2216, 2.3),
      redLens: std(0x4a0405, 0.15, 0.4, Object.assign({ emissive: 0x6a0606, emissiveIntensity: 0.9 }, D)),
      amber: M.glow(0xffa11e, 1.8),
      glassDark: std(0x0b0f14, 0.05, 0.9, D),
      paintD: null
    });
  }

  // ---------- placing things on the body surface ----------
  // z of the front (or back) face of a body at (x, y)
  function faceZ(s, x, y, back) {
    let a = back ? s.z1 : s.z0, b = back ? s.z1 - 1.0 : s.z0 + 1.0;
    if (s.sideX(a, y) >= Math.abs(x)) return a;
    if (s.sideX(b, y) < Math.abs(x)) return b;
    for (let i = 0; i < 16; i++) { const c = (a + b) / 2; if (s.sideX(c, y) < Math.abs(x)) a = c; else b = c; }
    return (a + b) / 2;
  }
  // projections from 2D surface coordinates to points just above a surface
  const on = {
    top: (surf, lift) => ({ f: (a, b) => [a, surf.topY(b, a) + lift, b], want: [0, 1, 0], uv: p => [p[0], p[2]] }),
    side: (surf, s, lift) => ({ f: (a, b) => [s * (surf.sideX(a, b) + lift), b, a], want: [s, 0, 0], uv: p => [p[2], p[1]] }),
    front: (surf, lift) => ({ f: (a, b) => [a, b, faceZ(surf, a, b, false) - lift], want: [0, 0, -1], uv: p => [p[0], p[1]] }),
    back: (surf, lift) => ({ f: (a, b) => [a, b, faceZ(surf, a, b, true) + lift], want: [0, 0, 1], uv: p => [p[0], p[1]] })
  };
  // grid of points rows[i][j] turned to face `want`, uv from world coordinates (cell = texture tile size)
  function sheet(p, mat, rows, pr, cell) {
    const i = rows.length >> 1, j = rows[0].length >> 1;
    const a = rows[Math.max(0, i - 1)][Math.max(0, j - 1)], b = rows[Math.max(0, i - 1)][j], c = rows[i][Math.max(0, j - 1)];
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if (n[0] * pr.want[0] + n[1] * pr.want[1] + n[2] * pr.want[2] < 0) rows.forEach(r => r.reverse());
    const g = L.grid(rows);
    if (cell) {
      const pos = g.attributes.position, uv = g.attributes.uv;
      for (let k = 0; k < pos.count; k++) { const q = pr.uv([pos.getX(k), pos.getY(k), pos.getZ(k)]); uv.setXY(k, q[0] / cell, q[1] / cell * 1.0); }
    }
    return mesh(g, mat, p, 0, 0, 0, false);
  }
  // outline of a polygon, sampled n points per edge
  function outline(pts, n) {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      for (let k = 0; k < n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
    }
    out.push(out[0].slice());
    return out;
  }
  const centre = pts => [pts.reduce((s, q) => s + q[0], 0) / pts.length, pts.reduce((s, q) => s + q[1], 0) / pts.length];
  // filled polygon on a surface
  function poly(p, mat, pr, pts, cell, n) {
    const ring = outline(pts, n || 5), c = centre(pts), rows = [];
    for (let v = 0; v <= 3; v++) rows.push(ring.map(q => pr.f(c[0] + (q[0] - c[0]) * v / 3, c[1] + (q[1] - c[1]) * v / 3)));
    return sheet(p, mat, rows, pr, cell);
  }
  // band around a polygon, from the outline out by `grow` (absolute, in surface units)
  function band(p, mat, pr, pts, grow, n) {
    const ring = outline(pts, n || 5), c = centre(pts);
    const out = ring.map(q => { const dx = q[0] - c[0], dy = q[1] - c[1], d = Math.hypot(dx, dy) || 1; return [q[0] + dx / d * grow, q[1] + dy / d * grow]; });
    return sheet(p, mat, [ring.map(q => pr.f(q[0], q[1])), out.map(q => pr.f(q[0], q[1]))], pr);
  }
  // polyline on a surface
  function trace(p, mat, pr, pts, r, n) {
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < (n || 4); k++) {
      const t = k / (n || 4); out.push(pr.f(pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t));
    }
    const e = pts[pts.length - 1]; out.push(pr.f(e[0], e[1]));
    return line(p, mat, out, r || 0.006);
  }
  const mx = (pts, s) => pts.map(q => [s * q[0], q[1]]);         // mirror x for top/front/back coordinates

  // thin plate following the plan shape of the nose at height y (front splitter)
  function splitter(p, mat, surf, y, zBack, out, thick) {
    const s = new T.Shape(), pts = [];
    for (let i = 0; i <= 12; i++) { const z = surf.z0 + (zBack - surf.z0) * i / 12; pts.push([surf.sideX(z, y + 0.03) + out * (1 - i / 14), z]); }
    const z0 = surf.z0 - out;
    s.moveTo(0, z0);
    for (const [x, z] of pts) s.lineTo(x, Math.max(z0, z - out * (1 - (z - surf.z0) / (zBack - surf.z0))));
    s.lineTo(pts[12][0] * 0.8, zBack); s.lineTo(-pts[12][0] * 0.8, zBack);
    for (let i = 12; i >= 0; i--) { const [x, z] = pts[i]; s.lineTo(-x, Math.max(z0, z - out * (1 - (z - surf.z0) / (zBack - surf.z0)))); }
    const g = new T.ExtrudeGeometry(s, { depth: thick || 0.025, bevelEnabled: false, curveSegments: 4 });
    g.rotateX(PI / 2);
    return mesh(g, mat, p, 0, y, 0);
  }
  // shut lines and seams
  const sideLine = (p, m, surf, s, pts, r) => trace(p, m.well, on.side(surf, s, 0.002), pts, r || 0.005);
  const topLine = (p, m, surf, pts, r) => trace(p, m.well, on.top(surf, 0.002), pts, r || 0.005);
  // wing mirror: arm from the door top, aero housing, dark glass facing back
  function mirror(p, m, s, x, y, z, k) {
    k = k || 1;
    const hx = s * (x + 0.2 * k), hy = y + 0.1 * k;
    bar(p, m.carbon, [[s * (x - 0.02), y, z + 0.06], [s * (x + 0.1 * k), y + 0.07 * k, z + 0.05], [hx - s * 0.06, hy, z + 0.04]], 0.018);
    const h = rbox(p, m.paint, 0.22 * k, 0.105 * k, 0.12 * k, hx, hy, z, 0.045 * k); h.rotation.y = -s * 0.12;
    const gl = rbox(p, m.chrome, 0.185 * k, 0.078 * k, 0.012, hx + s * 0.006, hy, z + 0.06 * k, 0.03 * k); gl.rotation.y = -s * 0.12;
  }
  // flush door handle
  const fHandle = (p, m, surf, s, z, y) => rbox(p, m.trim, 0.02, 0.028, 0.16, s * (surf.sideX(z, y) + 0.004), y, z, 0.01);
  // black sill blade along the lower side
  function sillBlade(p, m, surf, s, z0, z1, y0, y1) {
    poly(p, m.carbon, on.side(surf, s, 0.004), [[z0, y0], [z1, y0], [z1 - 0.04, y1], [z0 + 0.04, y1]], 0, 8);
    rbox(p, m.carbon, 0.05, 0.03, z1 - z0 - 0.06, s * (surf.sideX((z0 + z1) / 2, y0 + 0.02) + 0.02), y0 + 0.01, (z0 + z1) / 2, 0.012);
  }
  // exhaust surround on the back face
  function tipRing(p, x, y, z, r, mat, sx, sy) {
    const t = new T.TorusGeometry(r, 0.016, 8, 28); const o = mesh(t, mat, p, x, y, z, false); o.scale.set(sx || 1, sy || 1, 1); return o;
  }
  // seat + driver low in the tub; head stays below `roof`
  function crew(p, m, body, z, k, roofY, x) {
    x = x === undefined ? 0.3 : x;
    const y = Math.min(body.topY(z, x) - 0.06, roofY - 0.08 - 0.62 * k);
    seat(p, m, -x, y, z, k); seat(p, m, x, y, z, k);
    driver(p, m, -x, y, z - 0.04, k);
    return y;
  }
  function tub(p, m, body, z0, z1, w, dashY) {
    K.topRibbon(p, m.well, body, z0, z1, -w, w, 0.006);
    rbox(p, m.trim, w * 1.85, 0.08, 0.26, 0, dashY, z0 + 0.2, 0.035);
    rbox(p, m.carbon, w * 1.4, 0.03, 0.2, 0, dashY + 0.045, z0 + 0.22, 0.01);
  }

  // ======================================================================
  // 1. Falcon GT: mid-engine V10 supercar, sharp wedge, Y light signatures
  STYLES.wedge = (b, m, g) => {
    const x = kit(m), ay = g.wy + 0.11, ar = g.r + 0.06;
    const body = L.body(b, { keys: [
      [-2.5, -0.31, -0.22, 0.78, -0.12, 0.6, 0.02], [-2.3, -0.36, -0.12, 0.98, 0.02, 0.84, 0.0], [-1.95, -0.39, -0.03, 1.06, 0.24, 0.92, -0.05],
      [-1.54, -0.4, 0.02, 1.08, 0.42, 0.9, -0.09], [-1.0, -0.41, 0.04, 1.06, 0.38, 0.84, -0.03], [-0.2, -0.41, 0.03, 1.04, 0.34, 0.82, 0.0],
      [0.6, -0.41, 0.08, 1.08, 0.4, 0.86, 0.0], [1.54, -0.4, 0.14, 1.1, 0.47, 0.92, 0.0], [2.1, -0.36, 0.18, 1.07, 0.5, 0.9, 0.0], [2.44, -0.27, 0.2, 1.0, 0.48, 0.84, 0.0]],
      arches: [{ z: -g.ws, y: ay, r: ar }, { z: g.ws, y: ay, r: ar }], inner: g.track - 0.28, flare: 0.1, round: [0.42, 0.2], crown: 0.02, sharp: 0.55 }, m.paint, m.well);
    const cab = L.cabin(b, body, { roof: [[-1.05, 0.37], [-0.62, 0.6], [-0.2, 0.77], [0.15, 0.82], [0.5, 0.8], [1.0, 0.7], [1.6, 0.6], [2.15, 0.52]],
      base: 0.76, top: 0.5, paintRoof: [-0.12, 2.3], solid: 0.62, frame: 0.022, crown: 0.03, sharp: 0.4 }, m);
    tub(b, m, body, -1.0, 0.6, 0.66, body.topY(-0.8, 0.3) + 0.0);
    crew(b, m, body, -0.02, 0.74, cab.topY(0));

    // nose: Y-signature lamps lying on the bonnet corners
    for (const s of [-1, 1]) {
      const pr = on.top(body, 0.006), house = mx([[0.42, -2.36], [0.7, -2.31], [0.88, -2.06], [0.6, -2.1]], s);
      poly(b, x.housing, pr, house);
      band(b, m.trim, on.top(body, 0.004), house, 0.025);
      const c = [s * 0.63, -2.2];
      trace(b, x.led, on.top(body, 0.016), [[s * 0.47, -2.33], c, [s * 0.83, -2.1]], 0.011);
      trace(b, x.led, on.top(body, 0.016), [c, [s * 0.7, -2.31]], 0.011);
      ball(b, x.led, 0.032, s * 0.7, body.topY(-2.15, s * 0.7) + 0.01, -2.15, 1, 0.4, 1);
      // hexagonal side intakes in the bumper, carbon blade across them
      const intake = mx([[0.38, -0.34], [0.84, -0.33], [0.92, -0.2], [0.8, -0.1], [0.46, -0.16]], s);
      poly(b, x.hex, on.front(body, 0.004), intake, 0.07);
      band(b, m.carbon, on.front(body, 0.006), intake, 0.022);
      trace(b, m.paint, on.front(body, 0.02), [[s * 0.42, -0.25], [s * 0.88, -0.24]], 0.014);
    }
    const mouth = [[-0.3, -0.33], [0.3, -0.33], [0.24, -0.22], [-0.24, -0.22]];
    poly(b, x.hex, on.front(body, 0.004), mouth, 0.07); band(b, m.carbon, on.front(body, 0.006), mouth, 0.018);
    splitter(b, m.carbon, body, -0.37, -2.0, 0.06, 0.025);
    // bonnet: two creases and a shut line
    topLine(b, m, body, [[-0.44, -2.38], [-0.52, -1.9], [-0.56, -1.2]]); topLine(b, m, body, [[0.44, -2.38], [0.52, -1.9], [0.56, -1.2]]);
    topLine(b, m, body, [[-0.56, -1.2], [0, -1.16], [0.56, -1.2]]);
    for (let i = 0; i < 3; i++) trace(b, x.hole, on.top(body, 0.004), [[-0.3, -1.52 + i * 0.07], [0.3, -1.52 + i * 0.07]], 0.008);

    // sides: door, big scoop ahead of the rear wheel, shoulder intake, sill, mirrors
    for (const s of [-1, 1]) {
      sideLine(b, m, body, s, [[-0.97, 0.34], [-1.0, 0.1], [-0.98, -0.2], [-0.9, -0.33], [0.3, -0.33], [0.36, -0.1], [0.42, 0.18], [0.52, 0.38]]);
      const scoop = [[0.44, -0.24], [0.96, -0.22], [0.98, 0.22], [0.66, 0.3]];
      poly(b, x.hole, on.side(body, s, 0.004), scoop);
      poly(b, x.hex, on.side(body, s, 0.006), [[0.56, -0.2], [0.94, -0.18], [0.95, 0.12], [0.7, 0.16]], 0.07);
      trace(b, m.paint, on.side(body, s, 0.012), [[0.42, -0.24], [0.5, 0.05], [0.64, 0.31]], 0.016);
      poly(b, x.hole, on.top(body, 0.004), mx([[0.7, 0.74], [0.8, 0.78], [0.82, 1.12], [0.68, 1.08]], s));
      sillBlade(b, m, body, s, -1.0, 1.0, -0.41, -0.3);
      mirror(b, m, s, 0.8, 0.39, -0.72, 0.9);
      fHandle(b, m, body, s, 0.12, 0.25);
      // tail: Y lamps and mesh grille
      const tl = mx([[0.5, 0.28], [0.82, 0.29], [0.84, 0.43], [0.54, 0.43]], s);
      poly(b, x.redLens, on.back(body, 0.004), tl);
      band(b, m.trim, on.back(body, 0.004), tl, 0.02);
      trace(b, x.red, on.back(body, 0.014), [[s * 0.56, 0.41], [s * 0.68, 0.36], [s * 0.81, 0.41]], 0.012);
      trace(b, x.red, on.back(body, 0.014), [[s * 0.68, 0.36], [s * 0.72, 0.3]], 0.012);
      trace(b, x.red, on.back(body, 0.014), [[s * 0.55, 0.31], [s * 0.64, 0.31]], 0.01);
    }
    poly(b, x.hex, on.back(body, 0.004), [[-0.48, 0.27], [0.48, 0.27], [0.5, 0.43], [-0.5, 0.43]], 0.06);
    // central quad exhaust in a hexagonal surround
    const ez = faceZ(body, 0.3, -0.12, true);
    const hexS = [[-0.44, -0.12], [-0.38, -0.24], [0.38, -0.24], [0.44, -0.12], [0.38, 0.0], [-0.38, 0.0]];
    poly(b, x.hole, on.back(body, 0.003), hexS); band(b, m.carbon, on.back(body, 0.004), hexS, 0.025);
    plate(b, 0.15, faceZ(body, 0, 0.15, true), 1, 'FALCON');
    diffuser(b, m, 2.42, -0.31, 0.72, 6);
    // engine cover: louvres over a dark recess, centre spine
    poly(b, x.hole, on.top(cab, 0.004), [[-0.36, 0.9], [0.36, 0.9], [0.4, 1.95], [-0.4, 1.95]]);
    for (let i = 0; i < 8; i++) { const z = 0.97 + i * 0.13; trace(b, m.paint, on.top(cab, 0.012), [[-0.36 - i * 0.005, z], [0.36 + i * 0.005, z]], 0.014, 3); }
    trace(b, m.paint, on.top(cab, 0.016), [[0, 0.9], [0, 1.95]], 0.02);
    topLine(b, m, body, [[-0.82, 2.22], [0, 2.24], [0.82, 2.22]]);
    return {
      surf: body, deck: { z: 2.42, w: 0.84, chord: 0.24, topY: body.topY }, hood: { z: -1.75, topY: body.topY }, roof: { z: 0.2, y: cab.topY(0.2) },
      skirt: { z0: -0.95, z1: 0.95, x: 1.02, y: -0.4 }, front: { z: -2.48, y: -0.37, w: 0.86 }, rear: { z: 2.42, y: -0.3, w: 0.8 },
      nozzles: [[-0.29, -0.12, ez - 0.17], [-0.1, -0.12, ez - 0.17], [0.1, -0.12, ez - 0.17], [0.29, -0.12, ez - 0.17]],
      tops: [[body, -2.42, -1.2], [cab, -0.12, 2.1]], side: { fn: body.sideX, z0: -0.95, z1: 0.3, y0: -0.25, y1: 0.25 },
      stockWing: 'lip'
    };
  };
  // ======================================================================
  // 2. Aurelio GT: front-engine V12 grand tourer, long bonnet, fastback, ducktail
  STYLES.tempest = (b, m, g) => {
    const x = kit(m), ay = g.wy + 0.11, ar = g.r + 0.06;
    const body = L.body(b, { keys: [
      [-2.55, -0.34, -0.2, 0.8, -0.04, 0.58, 0.03], [-2.35, -0.39, -0.1, 0.98, 0.12, 0.82, 0.05], [-1.95, -0.42, -0.02, 1.06, 0.28, 0.9, 0.05],
      [-1.55, -0.43, 0.02, 1.07, 0.38, 0.9, 0.045], [-0.9, -0.44, 0.04, 1.04, 0.36, 0.86, 0.05], [-0.2, -0.44, 0.05, 1.03, 0.34, 0.84, 0.04],
      [0.7, -0.44, 0.08, 1.06, 0.36, 0.86, 0.04], [1.55, -0.43, 0.14, 1.1, 0.42, 0.88, 0.04], [2.15, -0.39, 0.16, 1.06, 0.42, 0.86, 0.03], [2.5, -0.3, 0.14, 0.96, 0.38, 0.76, 0.03]],
      arches: [{ z: -g.ws, y: ay, r: ar }, { z: g.ws, y: ay, r: ar }], inner: g.track - 0.28, flare: 0.08, round: [0.4, 0.3], crown: 0.04, sharp: 0.1 }, m.paint, m.well);
    const cab = L.cabin(b, body, { roof: [[-0.62, 0.36], [-0.25, 0.62], [0.15, 0.77], [0.55, 0.78], [1.05, 0.67], [1.6, 0.53], [2.05, 0.45]],
      base: 0.78, top: 0.56, paintRoof: [0.05, 0.85], solid: 1.2, frame: 0.024, crown: 0.045 }, m);
    tub(b, m, body, -0.6, 1.05, 0.7, body.topY(-0.4, 0.3));
    crew(b, m, body, 0.38, 0.78, cab.topY(0.4));
    // big mesh grille with a bright surround
    const gr = [[-0.46, -0.37], [0.46, -0.37], [0.6, -0.27], [0.56, -0.1], [-0.56, -0.1], [-0.6, -0.27]];
    poly(b, x.hex, on.front(body, 0.004), gr, 0.06, 6); band(b, m.chrome, on.front(body, 0.006), gr, 0.018, 6);
    for (let i = 0; i < 4; i++) trace(b, x.chromeD, on.front(body, 0.012), [[-0.5, -0.32 + i * 0.055], [0.5, -0.32 + i * 0.055]], 0.006, 6);
    splitter(b, m.carbon, body, -0.4, -2.1, 0.04, 0.02);
    for (const s of [-1, 1]) {
      // slim swept lamps along the wing tops
      const lp = mx([[0.48, -2.38], [0.8, -2.3], [0.95, -2.04], [0.9, -1.98], [0.62, -2.22]], s);
      poly(b, x.housing, on.top(body, 0.006), lp); band(b, m.trim, on.top(body, 0.004), lp, 0.02);
      trace(b, x.led, on.top(body, 0.016), [[s * 0.52, -2.36], [s * 0.78, -2.29], [s * 0.92, -2.03]], 0.01);
      ball(b, x.led, 0.035, s * 0.74, body.topY(-2.22, s * 0.74) + 0.012, -2.22, 1, 0.45, 1);
      poly(b, x.hex, on.front(body, 0.004), mx([[0.7, -0.36], [0.92, -0.33], [0.9, -0.24], [0.72, -0.26]], s), 0.06);
      lineAmber(b, x, body, s);
      // side gill behind the front wheel with a chrome strake
      const gill = [[-1.0, -0.06], [-0.66, -0.02], [-0.7, 0.2], [-0.98, 0.17]];
      poly(b, x.hole, on.side(body, s, 0.004), gill);
      for (let i = 0; i < 3; i++) trace(b, m.paint, on.side(body, s, 0.012), [[-0.98, -0.01 + i * 0.07], [-0.68, 0.03 + i * 0.07]], 0.01);
      trace(b, m.chrome, on.side(body, s, 0.006), [[-0.98, 0.08], [-0.1, 0.12]], 0.008);
      sideLine(b, m, body, s, [[-0.5, 0.32], [-0.52, 0.0], [-0.5, -0.36], [0.9, -0.36], [0.94, 0.0], [0.98, 0.33]]);
      fHandle(b, m, body, s, 0.72, 0.24);
      sillBlade(b, m, body, s, -1.0, 1.0, -0.44, -0.36);
      mirror(b, m, s, 0.82, 0.37, -0.42, 0.95);
      // slim tail lamps
      const tl = mx([[0.36, 0.25], [0.8, 0.22], [0.84, 0.3], [0.42, 0.33]], s);
      poly(b, x.redLens, on.back(body, 0.004), tl); band(b, m.trim, on.back(body, 0.004), tl, 0.015);
      trace(b, x.red, on.back(body, 0.013), [[s * 0.42, 0.29], [s * 0.81, 0.26]], 0.012);
      // bonnet vents near the scuttle
      poly(b, x.hex, on.top(body, 0.004), mx([[0.3, -1.25], [0.6, -1.3], [0.62, -1.1], [0.32, -1.05]], s), 0.05);
    }
    topLine(b, m, body, [[-0.66, -2.36], [-0.72, -1.6], [-0.7, -0.8], [0, -0.7], [0.7, -0.8], [0.72, -1.6], [0.66, -2.36]]);
    topLine(b, m, body, [[-0.25, -2.2], [-0.2, -1.0]]); topLine(b, m, body, [[0.25, -2.2], [0.2, -1.0]]);
    // ducktail and boot lid
    const lip = []; for (let i = 0; i <= 10; i++) { const xx = -0.74 + i * 0.148; lip.push([xx, body.topY(2.4, xx) + 0.022, 2.4 - Math.abs(xx) * 0.04]); }
    line(b, m.paint, lip, 0.03);
    topLine(b, m, body, [[-0.72, 2.0], [0, 1.96], [0.72, 2.0]]);
    poly(b, m.carbon, on.back(body, 0.002), [[-0.6, -0.28], [0.6, -0.28], [0.64, -0.13], [-0.64, -0.13]], 0, 8);
    plate(b, 0.06, faceZ(body, 0, 0.06, true), 1, 'AURELIO');
    diffuser(b, m, 2.48, -0.34, 0.66, 5);
    const ez = faceZ(body, 0.5, -0.24, true);
    return {
      surf: body, deck: { z: 2.45, w: 0.74, topY: body.topY }, hood: { z: -1.5, topY: body.topY }, roof: { z: 0.4, y: cab.topY(0.4) },
      skirt: { z0: -0.95, z1: 0.95, x: 1.0, y: -0.43 }, front: { z: -2.53, y: -0.4, w: 0.86 }, rear: { z: 2.48, y: -0.33, w: 0.74 },
      nozzles: [[-0.54, -0.22, ez - 0.17], [-0.36, -0.22, ez - 0.17], [0.36, -0.22, ez - 0.17], [0.54, -0.22, ez - 0.17]],
      tops: [[body, -2.45, -0.7], [cab, 0.05, 0.85], [body, 2.0, 2.45]], side: { fn: body.sideX, z0: -0.5, z1: 0.9, y0: -0.28, y1: 0.24 },
      stockWing: 'none'
    };
  };
  function lineAmber(b, x, body, s) {
    trace(b, x.amber, on.front(body, 0.008), [[s * 0.74, -0.08], [s * 0.88, -0.07]], 0.008);
  }

  // ======================================================================
  // 3. Lumen E: electric hypercar, teardrop canopy, light bars, aero blades, rear venturi tunnels
  STYLES.prism = (b, m, g) => {
    const x = kit(m), ay = g.wy + 0.11, ar = g.r + 0.06;
    const white = M.glow(0xeaf6ff, 2.8), ice = M.glow(0x5fd8ff, 2.2);
    const body = L.body(b, { keys: [
      [-2.45, -0.34, -0.25, 0.8, -0.14, 0.6, 0.02], [-2.22, -0.39, -0.16, 1.0, -0.02, 0.86, 0.0], [-1.85, -0.41, -0.06, 1.08, 0.2, 0.96, -0.06],
      [-1.5, -0.42, 0.0, 1.08, 0.4, 0.96, -0.15], [-0.9, -0.42, -0.02, 1.0, 0.24, 0.9, -0.08], [0.0, -0.42, -0.02, 0.98, 0.2, 0.88, -0.02],
      [0.8, -0.42, 0.04, 1.04, 0.3, 0.92, -0.06], [1.5, -0.41, 0.1, 1.1, 0.42, 0.96, -0.14], [2.05, -0.37, 0.12, 1.07, 0.38, 0.92, -0.06], [2.4, -0.3, 0.1, 1.0, 0.32, 0.84, -0.02]],
      arches: [{ z: -g.ws, y: ay, r: ar }, { z: g.ws, y: ay, r: ar }], inner: g.track - 0.28, flare: 0.1, round: [0.4, 0.16], crown: 0.02, sharp: 0.15 }, m.paint, m.well);
    const cab = L.cabin(b, body, { roof: [[-1.35, 0.22], [-0.8, 0.5], [-0.2, 0.67], [0.35, 0.68], [0.9, 0.57], [1.5, 0.43], [2.05, 0.33]],
      base: 0.62, top: 0.38, paintRoof: [-0.05, 2.2], solid: 0.75, frame: 0.02, crown: 0.05 }, m);
    tub(b, m, body, -1.3, 0.7, 0.56, body.topY(-1.0, 0.3) + 0.01);
    crew(b, m, body, -0.12, 0.72, cab.topY(-0.1), 0.27);
    // full-width front light bar along the nose edge, hairline below
    trace(b, white, on.top(body, 0.014), [[-0.9, -2.12], [-0.6, -2.26], [0, -2.33], [0.6, -2.26], [0.9, -2.12]], 0.016, 6);
    trace(b, ice, on.front(body, 0.008), [[-0.6, -0.2], [0.6, -0.2]], 0.006, 6);
    const mouth = [[-0.62, -0.38], [0.62, -0.38], [0.7, -0.26], [-0.7, -0.26]];
    poly(b, x.hole, on.front(body, 0.004), mouth, 0, 6); band(b, m.carbon, on.front(body, 0.006), mouth, 0.02, 6);
    splitter(b, m.carbon, body, -0.39, -1.9, 0.1, 0.022);
    for (const s of [-1, 1]) {
      // lamp pods in the light bar ends
      const pod = mx([[0.62, -2.24], [0.9, -2.12], [0.92, -2.0], [0.7, -2.08]], s);
      poly(b, x.housing, on.top(body, 0.006), pod); band(b, m.trim, on.top(body, 0.004), pod, 0.015);
      for (let i = 0; i < 3; i++) ball(b, white, 0.022, s * (0.7 + i * 0.07), body.topY(-2.1 + i * 0.02, s * (0.7 + i * 0.07)) + 0.01, -2.1 + i * 0.02, 1, 0.5, 1);
      // bonnet ducts behind the lamps
      const duct = mx([[0.14, -1.98], [0.36, -1.98], [0.42, -1.66], [0.2, -1.62]], s);
      poly(b, x.hex, on.top(body, 0.004), duct, 0.05); band(b, m.carbon, on.top(body, 0.005), duct, 0.016);
      // aero blades behind the front wheels
      const bz = -g.ws + ar + 0.05, bx = body.sideX(bz + 0.2, 0.0);
      poly(b, x.hole, on.side(body, s, 0.004), [[bz, -0.26], [bz + 0.16, -0.26], [bz + 0.24, 0.2], [bz + 0.08, 0.2]]);
      for (let i = 0; i < 3; i++) profile(b, m.carbon, [[bz + 0.02 + i * 0.07, -0.25], [bz + 0.07 + i * 0.07, -0.25], [bz + 0.15 + i * 0.07, 0.19], [bz + 0.1 + i * 0.07, 0.19]], 0.05, 0.006, s * (bx - 0.005));
      // side channel into the rear haunch
      poly(b, x.hole, on.side(body, s, 0.004), [[0.35, -0.3], [0.95, -0.26], [0.98, 0.12], [0.55, 0.08]]);
      trace(b, ice, on.side(body, s, 0.008), [[0.35, -0.31], [0.96, -0.27]], 0.006);
      sideLine(b, m, body, s, [[-0.95, 0.2], [-1.0, -0.36], [0.3, -0.36], [0.4, 0.15]]);
      sillBlade(b, m, body, s, -0.98, 0.98, -0.42, -0.33);
      mirror(b, m, s, 0.7, 0.33, -0.95, 0.7);
      // rear venturi tunnels ringed with red light
      const tun = mx([[0.3, -0.25], [0.76, -0.24], [0.78, 0.1], [0.33, 0.09]], s);
      poly(b, x.hole, on.back(body, 0.004), tun); band(b, m.tail, on.back(body, 0.006), tun, 0.012);
      for (let i = 0; i < 3; i++) trace(b, m.carbon, on.back(body, 0.012), [[s * 0.32, -0.16 + i * 0.09], [s * 0.77, -0.155 + i * 0.09]], 0.014, 3);
    }
    // full-width tail light bar
    poly(b, m.carbon, on.back(body, 0.002), [[-0.82, -0.29], [0.82, -0.29], [0.84, 0.16], [-0.84, 0.16]], 0, 8);
    trace(b, M.glow(0xff1408, 1.5), on.back(body, 0.012), [[-0.84, 0.22], [0, 0.24], [0.84, 0.22]], 0.014, 6);
    // dorsal fin on the canopy tail
    profile(b, m.paint, [[0.7, cab.topY(0.7) - 0.03], [2.1, body.topY(2.1, 0) - 0.03], [2.2, body.topY(2.2, 0) + 0.06], [1.5, cab.topY(1.5) + 0.06], [0.9, cab.topY(0.9) + 0.01]], 0.02, 0.006, 0);
    plate(b, 0.0, faceZ(body, 0, 0.0, true) + 0.004, 1, 'LUMEN');
    diffuser(b, m, 2.38, -0.31, 0.74, 7);
    topLine(b, m, body, [[-0.86, 2.08], [0, 2.1], [0.86, 2.08]]);
    const tz = faceZ(body, 0.58, -0.08, true);
    return {
      surf: body, deck: { z: 2.38, w: 0.84, topY: body.topY }, hood: { z: -1.8, topY: body.topY }, roof: { z: 0.2, y: cab.topY(0.2) },
      skirt: { z0: -0.95, z1: 0.95, x: 1.02, y: -0.41 }, front: { z: -2.43, y: -0.39, w: 0.86 }, rear: { z: 2.38, y: -0.31, w: 0.8 },
      nozzles: [[-0.58, -0.08, tz - 0.3], [0.58, -0.08, tz - 0.3]],
      tops: [[body, -2.4, -1.4], [cab, -0.05, 1.8]], side: { fn: body.sideX, z0: -0.9, z1: 0.3, y0: -0.28, y1: 0.16 },
      stockWing: 'none'
    };
  };

  // ======================================================================
  // 4. Viper RS: American V10 front-mid-engine track coupe
  STYLES.viper = (b, m, g) => {
    const x = kit(m), ay = g.wy + 0.11, ar = g.r + 0.06;
    const body = L.body(b, { keys: [
      [-2.45, -0.38, -0.25, 0.84, -0.08, 0.6, 0.02], [-2.25, -0.44, -0.16, 1.0, 0.07, 0.84, 0.04], [-1.9, -0.46, -0.06, 1.08, 0.28, 0.92, 0.0],
      [-1.5, -0.47, 0.0, 1.1, 0.42, 0.94, -0.03], [-0.9, -0.48, 0.02, 1.06, 0.36, 0.88, 0.03], [-0.2, -0.48, 0.04, 1.02, 0.33, 0.84, 0.04],
      [0.6, -0.48, 0.08, 1.04, 0.35, 0.84, 0.03], [1.5, -0.47, 0.14, 1.12, 0.45, 0.9, 0.03], [2.05, -0.43, 0.18, 1.08, 0.48, 0.88, 0.02], [2.4, -0.34, 0.18, 1.0, 0.46, 0.8, 0.02]],
      arches: [{ z: -g.ws, y: ay, r: ar }, { z: g.ws, y: ay, r: ar }], inner: g.track - 0.28, flare: 0.1, round: [0.36, 0.22], crown: 0.03, sharp: 0.2 }, m.paint, m.well);
    // power bulge down the long bonnet
    const hb = z => body.topY(z, 0);
    const bulge = L.body(b, { keys: [[-2.05, hb(-2.05) - 0.04, hb(-2.05) - 0.03, 0.12, hb(-2.05) - 0.012, 0.08], [-1.6, hb(-1.6) - 0.05, hb(-1.6) + 0.0, 0.34, hb(-1.6) + 0.035, 0.26],
      [-0.6, hb(-0.6) - 0.05, hb(-0.6) + 0.0, 0.36, hb(-0.6) + 0.04, 0.28], [-0.25, hb(-0.25) - 0.06, hb(-0.25) - 0.02, 0.36, hb(-0.25) + 0.0, 0.28]],
      flare: 0, round: [0.12, 0.05], crown: 0.015, inner: 0.1, sharp: 0.2 }, m.paint, m.well);
    const cab = L.cabin(b, body, { roof: [[-0.28, 0.34], [0.1, 0.62], [0.45, 0.8], [0.85, 0.81], [1.3, 0.68], [1.75, 0.54], [2.05, 0.5]],
      base: 0.74, top: 0.56, paintRoof: [0.36, 1.02], solid: 1.05, frame: 0.024, crown: -0.02 }, m);
    tub(b, m, body, -0.25, 1.2, 0.68, body.topY(-0.05, 0.3));
    crew(b, m, body, 0.72, 0.78, cab.topY(0.7));
    // wide mouth, splitter with canards
    const mouth = [[-0.56, -0.42], [0.56, -0.42], [0.66, -0.3], [0.5, -0.14], [-0.5, -0.14], [-0.66, -0.3]];
    poly(b, x.hex, on.front(body, 0.004), mouth, 0.07, 6); band(b, m.carbon, on.front(body, 0.006), mouth, 0.02, 6);
    splitter(b, m.carbon, body, -0.45, -1.95, 0.14, 0.028);
    for (const s of [-1, 1]) {
      // long swept headlamps
      const lp = mx([[0.5, -2.32], [0.8, -2.22], [0.97, -1.92], [0.9, -1.86], [0.6, -2.12]], s);
      poly(b, x.housing, on.top(body, 0.006), lp); band(b, m.trim, on.top(body, 0.004), lp, 0.02);
      trace(b, x.led, on.top(body, 0.016), [[s * 0.55, -2.29], [s * 0.82, -2.18], [s * 0.94, -1.92]], 0.01);
      for (let i = 0; i < 2; i++) ball(b, x.led, 0.04, s * (0.7 + i * 0.12), body.topY(-2.14 + i * 0.1, s * (0.7 + i * 0.12)) + 0.012, -2.14 + i * 0.1, 1, 0.45, 1);
      poly(b, x.hex, on.front(body, 0.004), mx([[0.74, -0.4], [0.94, -0.36], [0.9, -0.22], [0.76, -0.26]], s), 0.06);
      const cz = faceZ(body, 0.9, -0.36);
      const cn = rbox(b, m.carbon, 0.26, 0.018, 0.16, s * 0.9, -0.34, cz + 0.02, 0.006); cn.rotation.set(0.05, -s * 0.25, s * 0.18);
      // big heat extractors on the bonnet
      const v = mx([[0.24, -1.82], [0.62, -1.86], [0.64, -1.36], [0.28, -1.32]], s);
      poly(b, x.hole, on.top(body, 0.004), v);
      for (let i = 0; i < 6; i++) trace(b, m.paint, on.top(body, 0.012), [[s * 0.26, -1.78 + i * 0.085], [s * 0.62, -1.82 + i * 0.085]], 0.012, 3);
      band(b, m.carbon, on.top(body, 0.005), v, 0.02);
      // side gills behind the front wheels
      const gill = [[-0.98, -0.12], [-0.58, -0.08], [-0.62, 0.22], [-0.95, 0.2]];
      poly(b, x.hole, on.side(body, s, 0.004), gill);
      for (let i = 0; i < 4; i++) trace(b, m.paint, on.side(body, s, 0.012), [[-0.96, -0.06 + i * 0.07], [-0.6, -0.03 + i * 0.07]], 0.011);
      sideLine(b, m, body, s, [[-0.25, 0.3], [-0.32, 0.0], [-0.3, -0.38], [0.95, -0.38], [0.98, 0.0], [1.0, 0.33]]);
      fHandle(b, m, body, s, 0.8, 0.23);
      // side exhausts in a heat-shielded sill, ending ahead of the rear wheels
      const sx = body.sideX(0.4, -0.38);
      rbox(b, m.carbon, 0.1, 0.12, 1.5, s * (sx + 0.03), -0.38, 0.15, 0.04);
      rbox(b, m.steel, 0.07, 0.07, 0.95, s * (sx + 0.075), -0.35, 0.25, 0.03);
      for (let i = 0; i < 9; i++) cyl(b, m.trim, 0.008, 0.075, s * (sx + 0.11), -0.35, -0.12 + i * 0.09, 'y', false, undefined, 6);
      mirror(b, m, s, 0.8, 0.37, -0.12, 0.95);
      // snake-eye tail lamps
      const tl = mx([[0.46, 0.27], [0.84, 0.25], [0.86, 0.36], [0.52, 0.37]], s);
      poly(b, x.redLens, on.back(body, 0.004), tl); band(b, m.trim, on.back(body, 0.004), tl, 0.015);
      trace(b, x.red, on.back(body, 0.013), [[s * 0.52, 0.32], [s * 0.7, 0.29], [s * 0.83, 0.31]], 0.012);
      ball(b, x.red, 0.03, s * 0.76, 0.31, faceZ(body, 0.76, 0.31, true) + 0.008, 1, 1, 0.4);
    }
    topLine(b, m, body, [[-0.7, -2.36], [-0.78, -1.6], [-0.72, -0.4], [0, -0.32], [0.72, -0.4], [0.78, -1.6], [0.7, -2.36]]);
    // rear: hatch line, ducktail, fixed GT wing on swan necks
    topLine(b, m, body, [[-0.8, 2.1], [0, 2.08], [0.8, 2.1]]);
    poly(b, x.hex, on.back(body, 0.004), [[-0.42, 0.24], [0.42, 0.24], [0.44, 0.36], [-0.44, 0.36]], 0.06);
    poly(b, m.carbon, on.back(body, 0.002), [[-0.6, -0.31], [0.6, -0.31], [0.64, -0.13], [-0.64, -0.13]], 0, 8);
    plate(b, 0.08, faceZ(body, 0, 0.08, true), 1, 'VIPER');
    diffuser(b, m, 2.38, -0.36, 0.76, 7);
    const deck = { z: 2.4, w: 0.8, topY: body.topY };
    P.wing(b, 'gt', deck, m, 0);
    const nz = 0.66;
    return {
      surf: body, deck, hood: { z: -1.1, topY: body.topY }, roof: { z: 0.65, y: cab.topY(0.65) },
      skirt: { z0: -0.95, z1: 0.95, x: 1.04, y: -0.47 }, front: { z: -2.5, y: -0.44, w: 0.9 }, rear: { z: 2.38, y: -0.36, w: 0.78 },
      nozzles: [[-(body.sideX(nz, -0.35) + 0.08), -0.35, nz], [body.sideX(nz, -0.35) + 0.08, -0.35, nz]],
      tops: [[body, -2.4, -2.07], [bulge, -2.03, -0.3], [cab, 0.36, 1.02], [body, 2.1, 2.38]], side: { fn: body.sideX, z0: -0.25, z1: 0.95, y0: -0.28, y1: 0.24 },
      stockDecal: 'stripes', stockWing: 'none'
    };
  };

  // ======================================================================
  // 5. Vesper V10: mid-engine everyday supercar, rounded, side blades, glass engine cover
  STYLES.vesper = (b, m, g) => {
    const x = kit(m), ay = g.wy + 0.11, ar = g.r + 0.055;
    const body = L.body(b, { keys: [
      [-2.36, -0.4, -0.22, 0.8, -0.08, 0.6, 0.03], [-2.15, -0.45, -0.14, 0.95, 0.06, 0.8, 0.05], [-1.75, -0.47, -0.06, 0.99, 0.2, 0.86, 0.05],
      [-1.42, -0.48, -0.02, 0.99, 0.32, 0.84, 0.03], [-0.9, -0.48, 0.0, 0.97, 0.3, 0.8, 0.035], [-0.1, -0.48, 0.0, 0.96, 0.27, 0.78, 0.03],
      [0.7, -0.48, 0.05, 0.98, 0.32, 0.8, 0.03], [1.42, -0.47, 0.1, 1.0, 0.38, 0.84, 0.04], [2.0, -0.43, 0.12, 0.97, 0.38, 0.82, 0.04], [2.34, -0.33, 0.1, 0.9, 0.34, 0.74, 0.03]],
      arches: [{ z: -g.ws, y: ay, r: ar }, { z: g.ws, y: ay, r: ar }], inner: g.track - 0.26, flare: 0.09, round: [0.38, 0.26], crown: 0.04, sharp: 0 }, m.paint, m.well);
    const cab = L.cabin(b, body, { roof: [[-1.0, 0.3], [-0.55, 0.55], [-0.1, 0.71], [0.35, 0.73], [0.75, 0.66], [1.25, 0.5], [1.9, 0.4]],
      base: 0.72, top: 0.5, paintRoof: [-0.02, 0.62], solid: 0.7, frame: 0.024, crown: 0.05 }, m);
    tub(b, m, body, -0.98, 0.65, 0.62, body.topY(-0.75, 0.3));
    crew(b, m, body, 0.1, 0.72, cab.topY(0.1), 0.28);
    // single-frame hexagonal grille and corner intakes
    const gr = [[-0.4, -0.44], [0.4, -0.44], [0.52, -0.3], [0.4, -0.12], [-0.4, -0.12], [-0.52, -0.3]];
    poly(b, x.hex, on.front(body, 0.004), gr, 0.055, 6); band(b, x.chromeD, on.front(body, 0.006), gr, 0.02, 6);
    splitter(b, m.carbon, body, -0.46, -2.0, 0.04, 0.02);
    for (const s of [-1, 1]) {
      const it = mx([[0.6, -0.42], [0.88, -0.36], [0.86, -0.2], [0.64, -0.26]], s);
      poly(b, x.hex, on.front(body, 0.004), it, 0.055); band(b, m.carbon, on.front(body, 0.006), it, 0.015);
      // headlamps with an LED strip along the lower edge and dotted indicators
      const lp = mx([[0.46, -2.26], [0.8, -2.16], [0.9, -1.98], [0.56, -2.06]], s);
      poly(b, x.housing, on.top(body, 0.006), lp); band(b, m.trim, on.top(body, 0.004), lp, 0.02);
      trace(b, x.led, on.top(body, 0.016), [[s * 0.48, -2.24], [s * 0.8, -2.14], [s * 0.88, -2.0]], 0.01);
      for (let i = 0; i < 2; i++) ball(b, x.led, 0.038, s * (0.62 + i * 0.12), body.topY(-2.11 + i * 0.03, s * (0.62 + i * 0.12)) + 0.012, -2.11 + i * 0.03, 1, 0.45, 1);
      // side blade behind the door with an intake in its top
      const bl = [[0.56, -0.38], [0.8, -0.38], [0.88, 0.3], [0.64, 0.3]];
      poly(b, m.carbon, on.side(body, s, 0.006), bl); band(b, m.trim, on.side(body, s, 0.006), bl, 0.012);
      poly(b, x.hex, on.side(body, s, 0.01), [[0.66, 0.02], [0.82, 0.02], [0.85, 0.24], [0.69, 0.25]], 0.05);
      sideLine(b, m, body, s, [[-0.92, 0.26], [-0.98, 0.0], [-0.92, -0.4], [0.5, -0.4], [0.56, 0.0], [0.6, 0.3]]);
      fHandle(b, m, body, s, 0.35, 0.18);
      sillBlade(b, m, body, s, -0.95, 0.95, -0.48, -0.4);
      mirror(b, m, s, 0.72, 0.31, -0.78, 0.85);
      // slim tail lamps over a full-width mesh panel
      const tl = mx([[0.4, 0.19], [0.78, 0.17], [0.8, 0.27], [0.44, 0.28]], s);
      poly(b, x.redLens, on.back(body, 0.005), tl); band(b, m.trim, on.back(body, 0.005), tl, 0.012);
      trace(b, x.red, on.back(body, 0.014), [[s * 0.44, 0.24], [s * 0.77, 0.22]], 0.011);
      for (let i = 0; i < 4; i++) trace(b, x.red, on.back(body, 0.014), [[s * (0.5 + i * 0.07), 0.2], [s * (0.53 + i * 0.07), 0.215]], 0.006, 1);
      // big oval exhaust surrounds
      const ez = faceZ(body, 0.5, -0.24, true);
      tipRing(b, s * 0.5, -0.24, ez + 0.004, 0.1, m.chrome, 1.55, 1);
      poly(b, x.hole, on.back(body, 0.004), mx([[0.36, -0.3], [0.64, -0.3], [0.65, -0.18], [0.35, -0.18]], s));
    }
    poly(b, x.hex, on.back(body, 0.004), [[-0.74, -0.02], [0.74, -0.02], [0.76, 0.15], [-0.76, 0.15]], 0.05, 8);
    poly(b, m.carbon, on.back(body, 0.002), [[-0.58, -0.31], [0.58, -0.31], [0.62, -0.08], [-0.62, -0.08]], 0, 8);
    plate(b, 0.06, faceZ(body, 0, 0.06, true) + 0.004, 1, 'VESPER');
    diffuser(b, m, 2.32, -0.37, 0.7, 6);
    topLine(b, m, body, [[-0.58, -2.28], [-0.66, -1.7], [-0.62, -1.08], [0, -1.02], [0.62, -1.08], [0.66, -1.7], [0.58, -2.28]]);
    topLine(b, m, body, [[-0.76, 2.05], [0, 2.07], [0.76, 2.05]]);
    // V10 under the glass engine cover
    K.topRibbon(b, m.well, body, 0.75, 1.95, -0.5, 0.5, 0.008);
    for (const s of [-1, 1]) {
      const eb = rbox(b, m.carbon, 0.2, 0.08, 0.95, s * 0.17, body.topY(1.3, 0.17) + 0.04, 1.3, 0.035); eb.rotation.z = s * 0.25;
      rbox(b, std(0x9a1414, 0.35, 0.4), 0.06, 0.03, 0.7, s * 0.17, body.topY(1.3, 0.17) + 0.09, 1.3, 0.015);
    }
    rbox(b, m.steel, 0.14, 0.06, 0.3, 0, body.topY(0.95, 0) + 0.05, 0.95, 0.025);
    for (let i = 0; i < 4; i++) trace(b, m.trim, on.top(cab, 0.008), [[-0.5, 0.95 + i * 0.3], [0.5, 0.95 + i * 0.3]], 0.008, 3);
    const ez = faceZ(body, 0.5, -0.24, true);
    return {
      surf: body, deck: { z: 2.3, w: 0.74, topY: body.topY }, hood: { z: 1.5, topY: body.topY }, roof: { z: 0.2, y: cab.topY(0.2) },
      skirt: { z0: -0.9, z1: 0.9, x: 0.98, y: -0.48 }, front: { z: -2.34, y: -0.46, w: 0.84 }, rear: { z: 2.32, y: -0.37, w: 0.76 },
      nozzles: [[-0.5, -0.24, ez - 0.17], [0.5, -0.24, ez - 0.17]],
      tops: [[body, -2.3, -1.05], [cab, -0.02, 0.62], [body, 2.05, 2.32]], side: { fn: body.sideX, z0: -0.9, z1: 0.5, y0: -0.3, y1: 0.2 },
      stockWing: 'none'
    };
  };
})(globalThis.G);
