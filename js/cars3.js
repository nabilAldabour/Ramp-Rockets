// Car bodies, set 3: replaces body styles in G.CarKit.STYLES (see carmodels.js for the builder kit).
// Realistic road and rally cars: Corvo HT hot hatch (kite), Sable S2 light coupe (sable), Arden S6 sport saloon (arden),
// Baron GT8 front-engine V8 GT (baron) and the Halden R4 rally hatch (yeti).
(function (G) {
  const K = G.CarKit;
  const { L, M, P, T, mesh, std, rbox, tube, bar, ball, cyl, line, plate } = K;
  const PI = Math.PI;
  const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  // ---------- geometry helpers ----------
  function along(list, key, v) {
    const o = 1 - key;
    for (let i = 0; i < list.length - 1; i++) {
      const a = list[i], b = list[i + 1];
      if ((v - a[key]) * (v - b[key]) <= 0 && a[key] !== b[key]) return lerp(a[o], b[o], (v - a[key]) / (b[key] - a[key]));
    }
    return Math.abs(v - list[0][key]) < Math.abs(v - list[list.length - 1][key]) ? list[0][o] : list[list.length - 1][o];
  }
  // Catmull-Rom through 2D points, segments from..to-1 (neighbours taken from the whole list)
  function spline(p, steps, from, to) {
    const out = [];
    from = from || 0; to = to === undefined ? p.length - 1 : to;
    for (let i = from; i < to; i++) {
      const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)];
      for (let s = 0; s < steps; s++) {
        const t = s / steps, t2 = t * t, t3 = t2 * t;
        out.push([0, 1].map(k => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t3)));
      }
    }
    out.push(p[to].slice());
    return out;
  }
  // n points evenly spaced along a polyline
  function resample(pts, n) {
    if (pts.length < 2) return Array.from({ length: n }, () => pts[0].slice());
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const total = cum[cum.length - 1], out = [];
    let k = 0;
    for (let i = 0; i < n; i++) {
      const d = total * i / (n - 1);
      while (k < pts.length - 2 && cum[k + 1] < d) k++;
      const t = cum[k + 1] > cum[k] ? clamp((d - cum[k]) / (cum[k + 1] - cum[k]), 0, 1) : 0;
      out.push([lerp(pts[k][0], pts[k + 1][0], t), lerp(pts[k][1], pts[k + 1][1], t)]);
    }
    return out;
  }
  // part of a polyline (increasing y) at or above y = v
  function clipAbove(pts, v) {
    if (pts[0][1] >= v) return pts.slice();
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      if (b[1] >= v) {
        const t = (v - a[1]) / (b[1] - a[1] || 1);
        return [[lerp(a[0], b[0], t), v]].concat(pts.slice(i + 1));
      }
    }
    return [pts[pts.length - 1].slice()];
  }
  function stations(z0, z1, extra, step) {
    const list = [];
    for (let i = 0, n = Math.ceil((z1 - z0) / step); i <= n; i++) list.push(lerp(z0, z1, i / n));
    list.push(...extra.filter(z => z > z0 && z < z1));
    list.sort((a, b) => a - b);
    return list.filter((z, i) => !i || z - list[i - 1] > 0.0015);
  }
  function cap(parent, mat, outline, z, front) {
    const pts = outline.filter((p, i) => {
      const q = outline[(i + outline.length - 1) % outline.length];
      return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-4;
    }).map(p => new T.Vector2(p[0], p[1]));
    if (pts.length < 3) return;
    const faces = T.ShapeUtils.triangulateShape(pts, []), pos = [];
    for (let f of faces) {
      const [a, b, c] = f.map(i => pts[i]);
      const ccw = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) > 0;
      if (ccw === front) f = [f[0], f[2], f[1]];
      for (const i of f) pos.push(pts[i].x, pts[i].y, z);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    mesh(g, mat, parent);
  }

  // Body shell with a crisp shoulder crease, a tucked-in sill and a crowned top.
  // keys rows: [z, bottom, shoulder (crease) height, half width at the crease, belt / deck height, deck half width]
  // spec: arches, inner, flare, round [front, back] plan radius, crown, tuck (sill width fraction), soft (0 crisp .. 1 round shoulder),
  //       chin [front, back]: lower edge lifts this much at the very ends (rounded bumper bottoms)
  function loft(parent, spec, paint, under) {
    const f = L.curve(spec.keys), z0 = spec.keys[0][0], z1 = spec.keys[spec.keys.length - 1][0];
    const arches = spec.arches || [], flare = spec.flare === undefined ? 0.05 : spec.flare;
    const [rf, rr] = spec.round || [0.2, 0.15], crown = spec.crown === undefined ? 0.04 : spec.crown;
    const tuck = spec.tuck === undefined ? 0.93 : spec.tuck, soft = spec.soft || 0, [cf, cb] = spec.chin || [0.12, 0.1];
    const NL = 7, NU = 12, memo = new Map();
    function section(z) {
      const key = Math.round(z * 1e4);
      if (memo.has(key)) return memo.get(key);
      let [yb, ys, w, yd, wd] = f(z);
      for (const [r, d] of [[rf, z - z0], [rr, z1 - z]]) {
        if (!r || d >= r) continue;
        const cut = r - Math.sqrt(Math.max(0, r * r - (r - d) * (r - d)));
        w = Math.max(0.03, w - cut); wd = Math.max(0.02, wd - cut);
      }
      for (const [r, d] of [[cf, z - z0], [cb, z1 - z]]) {
        if (!r || d >= r) continue;
        yb += r - Math.sqrt(Math.max(0, r * r - (r - d) * (r - d)));
      }
      let ya = yb, bulge = 0;
      const yd0 = yd;
      for (const a of arches) {
        const dz = Math.abs(z - a.z);
        if (dz < a.r) ya = Math.max(ya, a.y + Math.sqrt(a.r * a.r - dz * dz));
        const u = dz / (a.r * (a.spread || 1.5));
        if (u < 1) bulge = Math.max(bulge, (1 - u * u) * (1 - u * u) * (a.k === undefined ? 1 : a.k));
      }
      w += flare * bulge; wd += flare * bulge * 0.4;
      const smax = (p, q, kk) => (p + q + Math.sqrt((p - q) * (p - q) + kk * kk)) / 2;
      if (ya > yb + 0.01) ys = smax(ys, ya + 0.035, 0.05);
      yd = smax(yd, Math.max(ya + (spec.lift === undefined ? 0.08 : spec.lift), ys + 0.045), 0.05);
      ys = Math.min(ys, yd - 0.03);
      const cr = crown;
      const low = [];
      for (let i = 0; i <= 10; i++) { const t = i / 10; low.push([w * (tuck + (1 - tuck) * (1 - Math.pow(1 - t, 2.4))), lerp(yb, ys, t)]); }
      const yc = yd0 + cr, ym = yc - (yc - yd) * 0.2;
      const ctrl = [[w, ys], [lerp(w, wd, lerp(0.55, 0.22, soft)), lerp(ys, yd, lerp(0.45, 0.72, soft))], [wd, yd], [wd * 0.55, ym], [0, yc], [-wd * 0.55, ym]];
      const up = spline(ctrl, 5, 0, 4);
      let lower, upper;
      if (ya < ys - 0.004) { lower = resample(clipAbove(low, ya), NL); upper = resample(up, NU); }
      else { upper = resample(clipAbove(up, ya), NU); lower = Array.from({ length: NL }, () => upper[0].slice()); }
      const side = lower.concat(upper.slice(1));
      const s = { lower, upper, side, ya, yb, ys, yd, w, wd, top: Math.max(...upper.map(q => q[1])) };
      memo.set(key, s);
      return s;
    }
    const edges = [];
    for (const a of arches) for (let i = 0; i <= 16; i++) edges.push(a.z - a.r * Math.cos(PI * i / 16));
    for (const a of arches) edges.push(a.z - a.r - 0.004, a.z - a.r + 0.004, a.z + a.r - 0.004, a.z + a.r + 0.004);
    for (let i = 0; i <= 6; i++) {
      const c = 1 - Math.cos(PI / 2 * i / 6);
      edges.push(z0 + rf * c, z1 - rr * c, z0 + cf * c, z1 - cb * c);
    }
    const zs = stations(z0, z1, edges.concat(spec.extra || []), 0.09), S = zs.map(section);
    const at = (z, list) => list.map(p => [p[0], p[1], z]);
    const mx = p => [-p[0], p[1]];
    mesh(L.grid(zs.map((z, i) => at(z, S[i].lower))), paint, parent);
    mesh(L.grid(zs.map((z, i) => at(z, S[i].lower.map(mx).reverse()))), paint, parent);
    mesh(L.grid(zs.map((z, i) => at(z, S[i].upper.concat(S[i].upper.slice(0, -1).reverse().map(mx))))), paint, parent);
    const floor = s => { const xo = s.lower[0][0], xi = Math.min(spec.inner || 0.6, xo * 0.92); return [[-xo, s.ya], [-xi, s.ya], [-xi, s.yb], [xi, s.yb], [xi, s.ya], [xo, s.ya]]; };
    const F = S.map(floor);
    for (let k = 0; k < 5; k++) mesh(L.grid(zs.map((z, i) => at(z, [F[i][k], F[i][k + 1]]))), under, parent);
    for (const [i, front] of [[0, true], [zs.length - 1, false]]) {
      const s = S[i], full = s.upper.concat(s.upper.slice(0, -1).reverse().map(mx));
      cap(parent, paint, s.lower.concat(full.slice(1), s.lower.map(mx).reverse().slice(1)), zs[i], front);
      cap(parent, under, F[i], zs[i], front);
    }
    const inside = (z, x, y) => {
      const s = section(Math.round(z * 500) / 500);
      if (y < s.side[0][1] - 1e-4 || y > s.top) return false;
      return Math.abs(x) <= along(s.side, 1, y);
    };
    return {
      z0, z1, section, inside,
      sideX: (z, y) => along(section(z).side, 1, y),
      topY: (z, x) => along(section(z).upper, 0, Math.abs(x))
    };
  }

  // z where the surface is first met at (x, y), coming from the front or the back
  function ez(body, x, y, back) {
    const s0 = back ? body.z1 : body.z0, d = back ? -1 : 1;
    if (body.inside(s0, x, y)) return s0;
    let a = s0, b = null, best = s0, gap = 1e9;
    for (let k = 1; k <= 18; k++) {
      const z = s0 + d * k * 0.035;
      if (body.inside(z, x, y)) { b = z; break; }
      const q = Math.abs(Math.abs(x) - body.sideX(z, y));
      if (q < gap) { gap = q; best = z; }
      a = z;
    }
    if (b === null) return best;
    for (let k = 0; k < 11; k++) { const c = (a + b) / 2; if (body.inside(c, x, y)) b = c; else a = c; }
    return b;
  }

  // a surface patch through rows of points, lifted off the body along its normal and facing `hint`
  function patch(p, mat, rows, lift, hint) {
    const nr = rows.length, nc = rows[0].length, P3 = (i, j) => rows[clamp(i, 0, nr - 1)][clamp(j, 0, nc - 1)];
    const out = rows.map((r, i) => r.map((q, j) => {
      const a = P3(i, j + 1), b = P3(i, j - 1), c = P3(i + 1, j), d = P3(i - 1, j);
      const u = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], v = [c[0] - d[0], c[1] - d[1], c[2] - d[2]];
      let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const h = typeof hint === 'function' ? hint(q) : hint;
      const len = Math.hypot(...n) || 1;
      n = n.map(x => x / len);
      if (n[0] * h[0] + n[1] * h[1] + n[2] * h[2] < 0) n = n.map(x => -x);
      return [q[0] + n[0] * lift, q[1] + n[1] * lift, q[2] + n[2] * lift];
    }));
    // faces point along cross(column step, row step); flip the columns if that is away from the hint
    const i = Math.floor(nr / 2), j = Math.floor(nc / 2);
    const a = out[Math.min(i, nr - 2)][Math.min(j, nc - 2)], b = out[Math.min(i, nr - 2)][Math.min(j, nc - 2) + 1], c = out[Math.min(i, nr - 2) + 1][Math.min(j, nc - 2)];
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const h = typeof hint === 'function' ? hint(a) : hint;
    if (n[0] * h[0] + n[1] * h[1] + n[2] * h[2] < 0) out.forEach(r => r.reverse());
    return mesh(L.grid(out), mat, p, 0, 0, 0, false);
  }
  // patch on the nose (dir -1) or tail (dir 1) between x0..x1, from bot(x) to top(x)
  function face(p, mat, body, dir, x0, x1, bot, top, lift, nx, ny) {
    nx = nx || 12; ny = ny || 3;
    const rows = [];
    for (let i = 0; i <= nx; i++) {
      const x = lerp(x0, x1, 0.5 - 0.5 * Math.cos(PI * i / nx)), row = [];
      for (let j = 0; j <= ny; j++) { const y = lerp(bot(x), top(x), j / ny); row.push([x, y, ez(body, x, y, dir > 0)]); }
      rows.push(row);
    }
    return patch(p, mat, rows, lift, q => [Math.sign(q[0]) * 0.5, 0.25, dir]);
  }
  // patch on side s between z0..z1, from bot(z) to top(z)
  function side(p, mat, body, s, z0, z1, bot, top, lift, nz, ny) {
    nz = nz || 12; ny = ny || 3;
    const rows = [];
    for (let i = 0; i <= nz; i++) {
      const z = lerp(z0, z1, i / nz), row = [];
      for (let j = 0; j <= ny; j++) { const y = lerp(bot(z), top(z), j / ny); row.push([s * body.sideX(z, y), y, z]); }
      rows.push(row);
    }
    return patch(p, mat, rows, lift, [s, 0, 0]);
  }
  // patch on top of a surface between xa(z)..xb(z)
  function top(p, mat, surf, z0, z1, xa, xb, lift, nz, nx) {
    nz = nz || 10; nx = nx || 6;
    const rows = [];
    for (let i = 0; i <= nz; i++) {
      const z = lerp(z0, z1, i / nz), row = [];
      for (let j = 0; j <= nx; j++) { const x = lerp(xa(z), xb(z), j / nx); row.push([x, surf.topY(z, x), z]); }
      rows.push(row);
    }
    return patch(p, mat, rows, lift, [0, 1, 0]);
  }
  const k = v => () => v;                                 // constant edge for patches
  // thin line on the nose / tail through [x, y] points
  function faceLine(p, mat, body, dir, pts, lift, r) {
    return line(p, mat, pts.map(([x, y]) => [x, y, ez(body, x, y, dir > 0) + dir * (lift || 0.004)]), r || 0.006);
  }
  // thin line on side s through [z, y] points
  function sideLine(p, mat, body, s, pts, lift, r) {
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const [za, ya] = pts[i], [zb, yb] = pts[i + 1], n = Math.max(1, Math.ceil(Math.hypot(zb - za, yb - ya) / 0.08));
      for (let j = 0; j < n; j++) out.push([lerp(za, zb, j / n), lerp(ya, yb, j / n)]);
    }
    out.push(pts[pts.length - 1]);
    return line(p, mat, out.map(([z, y]) => [s * (body.sideX(z, y) + (lift || 0.003)), y, z]), r || 0.0035);
  }
  // shut line across the top at z, from -w to w
  function topSeam(p, mat, surf, z, w, r) {
    const pts = [];
    for (let i = -8; i <= 8; i++) { const x = w * i / 8; pts.push([x, surf.topY(z, x) + 0.003, z]); }
    return line(p, mat, pts, r || 0.0035);
  }
  // shut line along the top at |x| = w between z0 and z1, both sides
  function topSeams(p, mat, surf, z0, z1, w, r) {
    for (const s of [-1, 1]) {
      const pts = [];
      for (let i = 0; i <= 12; i++) { const z = lerp(z0, z1, i / 12), x = s * (typeof w === 'function' ? w(z) : w); pts.push([x, surf.topY(z, x) + 0.003, z]); }
      line(p, mat, pts, r || 0.0035);
    }
  }
  // points around a wheel arch, as [z, y] from the front foot to the rear foot
  function archPts(a, grow, from, to) {
    const pts = [], r = a.r + (grow || 0), a0 = from === undefined ? 0 : from, a1 = to === undefined ? PI : to;
    for (let i = 0; i <= 14; i++) { const t = lerp(a0, a1, i / 14); pts.push([a.z - Math.cos(t) * r, a.y + Math.sin(t) * r]); }
    return pts;
  }

  // ---------- shared detail parts ----------
  function mats3(m) {
    if (m.c3) return m.c3;
    const hex = M.canvasTexture(128, 128, x => {
      x.fillStyle = '#050607'; x.fillRect(0, 0, 128, 128);
      x.strokeStyle = '#3a3e45'; x.lineWidth = 3.2;
      const r = 10.5, h = r * Math.sqrt(3);
      for (let row = -1; row < 9; row++) for (let col = -1; col < 8; col++) {
        const cx = col * r * 3 + (row % 2 ? r * 1.5 : 0), cy = row * h / 2;
        x.beginPath();
        for (let i = 0; i <= 6; i++) { const a = i * PI / 3; x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
        x.stroke();
      }
    }, 6, 2);
    const slots = M.canvasTexture(64, 64, x => {
      x.fillStyle = '#060708'; x.fillRect(0, 0, 64, 64);
      x.fillStyle = '#2c3036'; for (let i = 0; i < 4; i++) x.fillRect(0, i * 16 + 2, 64, 5);
    }, 1, 3);
    return (m.c3 = {
      hex: std(0xffffff, 0.55, 0.3, { map: hex }),
      hexMap: hex,
      slots: std(0xffffff, 0.5, 0.3, { map: slots }),
      cover: new T.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.03, metalness: 0, transparent: true, opacity: 0.16, depthWrite: false, clearcoat: 1, envMapIntensity: 1.6 }),
      reflector: std(0x8d949d, 0.28, 1),
      housing: std(0x121418, 0.25, 0.6),
      tailDark: std(0x240303, 0.08, 0.3, { emissive: 0x420402, emissiveIntensity: 0.5 }),
      led: M.glow(0xf4f8ff, 2.2),
      shut: std(0x24272b, 0.6, 0.2),
      red: std(0xd8141a, 0.35, 0.2),
      rubber: std(0x0c0d0f, 0.9, 0),
      plastic: std(0x16181b, 0.75, 0.05),
      amberLed: M.glow(0xffa21a, 1.6)
    });
  }
  // door mirror on a short stalk, glass facing back
  function mirror3(p, m, s, x, y, z, k) {
    k = k || 1;
    rbox(p, m.trim, 0.06, 0.07 * k, 0.16, s * (x - 0.01), y - 0.05, z + 0.02, 0.02);
    tube(p, m.trim, [s * (x - 0.01), y - 0.04, z + 0.03], [s * (x + 0.08 * k), y, z + 0.02], 0.018);
    ball(p, m.paint, 0.1 * k, s * (x + 0.13 * k), y + 0.02, z, 1.05, 0.62, 0.5);
    const g = cyl(p, m.chrome, 0.088 * k, 0.012, s * (x + 0.13 * k), y + 0.02, z + 0.043 * k, 'z', false, undefined, 18);
    g.scale.set(1, 1, 0.6); g.geometry.scale(1, 1, 1);
    const glass = cyl(p, m.trim, 0.09 * k, 0.01, s * (x + 0.13 * k), y + 0.02, z + 0.04 * k, 'z', false, undefined, 18);
    glass.scale.set(1.05, 0.6, 1);
    g.scale.set(1.0, 0.55, 1);
  }
  // flush door handle
  function handle3(p, m, body, s, z, y, mat) {
    rbox(p, m.trim, 0.012, 0.045, 0.2, s * (body.sideX(z, y) + 0.002), y - 0.004, z, 0.008);
    rbox(p, mat || m.paint, 0.03, 0.032, 0.18, s * (body.sideX(z, y) + 0.012), y, z, 0.012);
  }
  // window surround: a thin dark trim along the top of the side glass
  function dlo(p, m, cab, z0, z1, r) {
    for (const s of [-1, 1]) {
      const pts = [];
      for (let i = 0; i <= 16; i++) { const z = lerp(z0, z1, i / 16), c = cab.section(z); pts.push([s * (c.ex - 0.004), c.ey - 0.012, z]); }
      line(p, m.trim, pts, r || 0.014);
    }
  }
  // interior seen through the glass: dark tub, dash, seats, a properly seated driver who always clears the roof
  function interior(p, m, body, cab, o) {
    const belt = body.topY(o.seatZ, o.w * 0.7);
    K.topRibbon(p, m.well, body, o.z0, o.z1, -o.w, o.w, 0.004);
    const dashZ = o.dash, dashY = body.topY(dashZ, 0.4);
    rbox(p, m.carbon, o.w * 2 - 0.08, 0.1, 0.32, 0, dashY + 0.035, dashZ + 0.1, 0.04);
    rbox(p, m.trim, 0.36, 0.06, 0.12, -o.x, dashY + 0.09, dashZ + 0.16, 0.02);      // instrument binnacle
    // the highest points (helmet, headrests) must stay under the roof glass where they are
    let hip = belt - 0.36;
    for (const [dz, x, h] of [[-0.06, o.x, 0.71], [0.2, o.x, 0.82], [0.2, o.x + 0.12, 0.8], [0.12, o.x - 0.2, 0.7]]) {
      const roof = cab.topY(o.seatZ + dz, x) - 0.06;
      if (hip + h > roof) hip = roof - h;
      if (o.rear) { const rr = cab.topY(o.rear + 0.17, x) - 0.06; if (hip + 0.7 > rr) hip = Math.min(hip, rr - 0.7); }
    }
    for (const s of [-1, 1]) {
      const x = s * o.x;
      const back = rbox(p, m.leather, 0.44, 0.62, 0.13, x, hip + 0.36, o.seatZ + 0.12, 0.06); back.rotation.x = 0.2;
      rbox(p, m.leather, 0.24, 0.16, 0.1, x, hip + 0.73, o.seatZ + 0.2, 0.04);
      if (o.rear) {
        const rb = rbox(p, m.leather, 0.5, 0.5, 0.13, x, hip + 0.33, o.rear + 0.1, 0.06); rb.rotation.x = 0.22;
        rbox(p, m.leather, 0.22, 0.14, 0.1, x, hip + 0.63, o.rear + 0.17, 0.04);
      }
    }
    // driver, left seat: torso, arms to the wheel, helmet with a visor
    const x = -o.x, z = o.seatZ;
    const torso = rbox(p, m.suit, 0.38, 0.5, 0.24, x, hip + 0.3, z - 0.02, 0.1); torso.rotation.x = 0.16;
    ball(p, m.suit, 0.075, x, hip + 0.5, z - 0.02, 1.4, 0.8, 1);
    const hy = hip + 0.58;
    ball(p, m.accent, 0.12, x, hy, z - 0.06, 0.95, 1.0, 1.08);
    rbox(p, m.trim, 0.17, 0.065, 0.06, x, hy + 0.005, z - 0.16, 0.025);
    const wz = dashZ + 0.38, wy = dashY + 0.13;
    for (const s of [-1, 1]) bar(p, m.suit, [[x + s * 0.17, hip + 0.47, z], [x + s * 0.2, hip + 0.3, z - 0.22], [x + s * 0.13, wy, wz + 0.04]], 0.04);
    const wheel = mesh(new T.TorusGeometry(0.165, 0.02, 8, 28), m.trim, p, x, wy, wz, false); wheel.rotation.x = -0.4;
    tube(p, m.trim, [x, wy - 0.02, wz + 0.01], [x, dashY + 0.06, dashZ + 0.15], 0.03);
    return hip;
  }
  // wiper arms resting at the base of the windscreen
  function wipers(p, m, cab, z, xs) {
    for (const x of xs) {
      const y = cab.topY(z, x) + 0.012;
      const a = rbox(p, m.trim, 0.56, 0.016, 0.03, x, y, z, 0.006); a.rotation.y = -0.08;
    }
  }
  // number plate that sits on a curved nose or tail
  function plate3(p, m, body, dir, y) {
    const z = ez(body, 0, y, dir > 0);
    rbox(p, m.trim, 0.5, 0.16, 0.02, 0, y, z + dir * 0.006, 0.01);
    plate(p, y, z + dir * 0.004, dir);
  }
  // exhaust surround cut into a bumper: dark oval at the tail
  function pipeCut(p, m, body, x, y, rx, ry) {
    face(p, m.well, body, 1, x - rx, x + rx, xx => y - ry * Math.sqrt(Math.max(0, 1 - ((xx - x) / rx) ** 2)), xx => y + ry * Math.sqrt(Math.max(0, 1 - ((xx - x) / rx) ** 2)), 0.004, 8, 2);
  }
  // nozzle z so the tip ring sits just out of the bumper
  const nozzleZ = (body, x, y, out) => ez(body, x, y, true) - 0.2 + (out || 0.03);

  // headlight / tail lamp on the nose (dir -1) or tail (dir 1); x0 < x1 are distances from the centre line on side s
  function lampFace(p, m, c, body, dir, s, x0, x1, bot, top, o) {
    o = o || {};
    const xa = s > 0 ? x0 : -x1, xb = s > 0 ? x1 : -x0, head = dir < 0, n = o.n || 10;
    if (head) face(p, c.housing, body, dir, xa, xb, bot, top, 0.003, n, 3);
    else {
      face(p, m.trim, body, dir, s > 0 ? xa - 0.012 : xa, s > 0 ? xb : xb + 0.012, x => bot(x) - 0.012, x => top(x) + 0.012, 0.003, n, 3);
      face(p, c.tailDark, body, dir, xa, xb, bot, top, 0.006, n, 3);
    }
    if (head) face(p, c.reflector, body, dir, lerp(xa, xb, 0.12), lerp(xa, xb, 0.88), x => lerp(bot(x), top(x), 0.2), x => lerp(bot(x), top(x), 0.8), 0.006, 6, 2);
    const pts = t => Array.from({ length: 7 }, (_, i) => { const x = s * lerp(x0 + 0.01, x1 - 0.008, i / 6); return [x, lerp(bot(x), top(x), t)]; });
    for (const t of o.strips || (head ? [0.16] : [0.2, 0.8])) faceLine(p, head ? c.led : m.tail, body, dir, pts(t), 0.012, o.r || 0.009);
    if (head) for (const t of o.pods || [0.45, 0.72]) {
      const x = s * lerp(x0, x1, t), y = lerp(bot(x), top(x), 0.58), z = ez(body, x, y, false);
      cyl(p, c.reflector, 0.034, 0.03, x, y, z + 0.004, 'z'); cyl(p, m.head, 0.025, 0.012, x, y, z - 0.014, 'z');
    }
    face(p, c.cover, body, dir, xa, xb, bot, top, o.domed || 0.02, n, 3);
  }
  // lamp lying on a sloped surface (swept headlights on a long bonnet); xin(z) < xout(z) on side s
  function lampTop(p, m, c, surf, s, z0, z1, xin, xout, o) {
    o = o || {};
    const lim = z => surf.section(z).w - 0.02, xo = z => Math.min(xout(z), lim(z)), xi = z => Math.min(xin(z), xo(z) - 0.06);
    const xa = z => s > 0 ? xi(z) : -xo(z), xb = z => s > 0 ? xo(z) : -xi(z);
    top(p, c.housing, surf, z0, z1, xa, xb, 0.003, 8, 5);
    const edge = [];
    for (let i = 0; i <= 8; i++) { const z = lerp(z0 + 0.012, z1 - 0.02, i / 8), x = lerp(xa(z), xb(z), s > 0 ? 0.08 : 0.92); edge.push([x, surf.topY(z, x) + 0.012, z]); }
    if (o.ledIn !== false) line(p, c.led, edge, 0.009);
    const fr = [];
    for (let i = 0; i <= 6; i++) { const z = z0 + 0.03 + i * 0.002, x = lerp(xa(z), xb(z), 0.1 + 0.8 * i / 6); fr.push([x, surf.topY(z, x) + 0.012, z]); }
    line(p, c.led, fr, 0.008);
    for (const t of o.pods || [0.35, 0.65]) {
      const z = lerp(z0, z1, t), x = lerp(xa(z), xb(z), 0.55), y = surf.topY(z, x);
      ball(p, c.reflector, 0.038, x, y + 0.002, z, 1, 0.45, 1); ball(p, m.head, 0.026, x, y + 0.01, z - 0.003, 1, 0.4, 1);
    }
    top(p, c.cover, surf, z0, z1, xa, xb, o.domed || 0.022, 8, 5);
  }

  const KIT3 = G.CarKit3 = { lampFace, lampTop, loft, ez, patch, face, side, top, faceLine, sideLine, topSeam, topSeams, archPts, mats3, mirror3, handle3, dlo, interior, wipers, plate3, pipeCut, nozzleZ };

  // =====================================================================================
  // Corvo HT: modern five-door hot hatch
  K.STYLES.kite = (b, m, g) => {
    const c = mats3(m), a = K.arches(g, -0.215, 0.425);
    const body = loft(b, { keys: [[-2.08, -0.42, -0.04, 0.86, 0.06, 0.7], [-1.96, -0.45, 0.06, 0.9, 0.18, 0.76], [-1.5, -0.46, 0.16, 0.92, 0.29, 0.79],
      [-0.95, -0.46, 0.22, 0.92, 0.36, 0.79], [0.3, -0.46, 0.24, 0.92, 0.385, 0.79], [1.3, -0.45, 0.25, 0.93, 0.39, 0.78], [1.86, -0.44, 0.24, 0.9, 0.38, 0.74], [2.0, -0.42, 0.22, 0.86, 0.35, 0.69]],
      arches: a, inner: K.well(g), flare: 0.06, round: [0.3, 0.16], crown: 0.035, tuck: 0.9, chin: [0.1, 0.06] }, m.paint, m.well);
    const cab = L.cabin(b, body, { roof: [[-0.98, 0.36], [-0.55, 0.66], [-0.25, 0.8], [0.3, 0.855], [1.0, 0.835], [1.42, 0.79], [1.72, 0.64], [1.96, 0.38]],
      base: 0.78, top: 0.63, paintRoof: [-0.24, 1.48], pillar: [0.26, 0.38], solid: 1.12, frame: 0.018, crown: 0.035 }, m);
    interior(b, m, body, cab, { z0: -0.95, z1: 1.6, w: 0.74, seatZ: 0.42, x: 0.36, dash: -0.72, rear: 1.2 });
    dlo(b, m, cab, -0.9, 1.2);
    wipers(b, m, cab, -0.88, [-0.32, 0.25]);

    // --- nose: slim LED lamps, honeycomb grille with a red accent line, big lower intake
    const fz = x => ez(body, x, 0.0);
    face(b, c.hex, body, -1, -0.5, 0.5, x => -0.03 + Math.abs(x) * 0.03, x => 0.09 - Math.abs(x) * 0.02, 0.004, 10, 2);
    faceLine(b, c.red, body, -1, [[-0.5, 0.098], [-0.25, 0.091], [0, 0.088], [0.25, 0.091], [0.5, 0.098]], 0.008, 0.007);
    face(b, c.hex, body, -1, -0.62, 0.62, x => -0.36 + Math.abs(x) * 0.05, x => -0.15 - Math.abs(x) * 0.07, 0.004, 14, 2);
    faceLine(b, m.trim, body, -1, [[-0.63, -0.36 + 0.032], [-0.3, -0.37], [0, -0.372], [0.3, -0.37], [0.63, -0.36 + 0.032]], 0.006, 0.012);
    for (const s of [-1, 1]) {
      const xl = x => Math.abs(x);
      // headlight: black housing, chrome reflector, LED strip and a clear cover, wrapping round the corner
      const hb = x => 0.02 + (xl(x) - 0.5) * 0.17, ht = x => 0.13 + (xl(x) - 0.5) * 0.13;
      const x0 = s > 0 ? 0.5 : -0.84, x1 = s > 0 ? 0.84 : -0.5;
      face(b, c.housing, body, -1, x0, x1, hb, ht, 0.003, 10, 3);
      face(b, c.reflector, body, -1, s > 0 ? 0.6 : -0.78, s > 0 ? 0.78 : -0.6, x => hb(x) + 0.025, x => ht(x) - 0.02, 0.005, 6, 2);
      faceLine(b, c.led, body, -1, [0.52, 0.6, 0.7, 0.8, 0.835].map(x => [s * x, hb(s * x) + 0.016]), 0.01, 0.009);
      for (const x of [0.62, 0.72]) { const y = (hb(s * x) + ht(s * x)) / 2 + 0.005, z = ez(body, s * x, y); cyl(b, c.reflector, 0.032, 0.03, s * x, y, z - 0.004, 'z'); cyl(b, m.head, 0.024, 0.01, s * x, y, z - 0.02, 'z'); }
      face(b, c.cover, body, -1, x0, x1, hb, ht, 0.022, 10, 3);
      // corner intakes with a vertical LED fog lamp
      face(b, c.hex, body, -1, s > 0 ? 0.66 : -0.84, s > 0 ? 0.84 : -0.66, x => -0.36 + (xl(x) - 0.66) * 0.4, x => -0.13, 0.004, 5, 3);
      faceLine(b, c.led, body, -1, [[s * 0.8, -0.3], [s * 0.81, -0.18]], 0.01, 0.008);
      faceLine(b, m.trim, body, -1, [[s * 0.64, -0.37], [s * 0.64, -0.12], [s * 0.85, -0.1]], 0.005, 0.008);
    }
    rbox(b, c.plastic, 1.3, 0.025, 0.16, 0, -0.44, fz(0) + 0.12, 0.01);                       // splitter lip
    plate3(b, m, body, -1, -0.26);

    // --- sides: shut lines, arch lips, sill trim, handles, mirrors, fuel flap
    for (const s of [-1, 1]) {
      sideLine(b, c.shut, body, s, [[-0.84, 0.365], [-0.84, 0.05], [-0.8, -0.4]]);                // fender / front door
      sideLine(b, c.shut, body, s, [[-0.82, -0.4], [0.28, -0.4]]);
      sideLine(b, c.shut, body, s, [[0.3, 0.37], [0.3, -0.4]]);                                   // B-pillar line
      sideLine(b, c.shut, body, s, [[0.32, -0.4], [0.78, -0.4], [0.86, -0.3], [0.88, -0.1], [0.98, 0.12], [1.12, 0.37]]);
      for (const ar of a) sideLine(b, m.trim, body, s, archPts(ar, 0.004, 0.05, PI - 0.05), 0.001, 0.012);
      K.sill(b, c.plastic, s, -0.78, 0.8, 0.88, -0.43);
      handle3(b, m, body, s, 0.12, 0.27); handle3(b, m, body, s, 1.0, 0.28);
      mirror3(b, m, s, 0.8, 0.45, -0.74);
    }
    topSeams(b, c.shut, body, -1.98, -0.98, z => 0.64 + (z + 1.98) * 0.1);
    topSeam(b, c.shut, body, -0.97, 0.78);

    // --- tail: wraparound lamps, tailgate, roof spoiler, black diffuser with twin centre pipes
    for (const s of [-1, 1]) {
      const tb = x => 0.17 + (Math.abs(x) - 0.42) * 0.12, tt = x => 0.33 - (Math.abs(x) - 0.42) * 0.06;
      const x0 = s > 0 ? 0.42 : -0.86, x1 = s > 0 ? 0.86 : -0.42;
      face(b, c.tailDark, body, 1, x0, x1, tb, tt, 0.004, 10, 3);
      faceLine(b, m.tail, body, 1, [0.44, 0.55, 0.68, 0.8, 0.85].map(x => [s * x, tt(s * x) - 0.025]), 0.012, 0.01);
      faceLine(b, m.tail, body, 1, [0.44, 0.55, 0.68, 0.8, 0.85].map(x => [s * x, tb(s * x) + 0.025]), 0.012, 0.01);
      faceLine(b, m.tail, body, 1, [[s * 0.75, tb(s * 0.75) + 0.03], [s * 0.75, tt(s * 0.75) - 0.03]], 0.012, 0.009);
      face(b, c.cover, body, 1, x0, x1, tb, tt, 0.02, 10, 3);
      face(b, m.amber, body, 1, s > 0 ? 0.6 : -0.74, s > 0 ? 0.74 : -0.6, k(-0.19), k(-0.17), 0.006, 3, 1);   // reflectors
    }
    faceLine(b, c.shut, body, 1, [[-0.42, 0.36], [-0.43, 0.15], [-0.5, -0.12], [0.5, -0.12], [0.43, 0.15], [0.42, 0.36]], 0.003);   // tailgate
    face(b, c.plastic, body, 1, -0.74, 0.74, k(-0.355), x => -0.23 + Math.abs(x) * 0.04, 0.005, 14, 3);
    for (let i = -3; i <= 3; i++) if (i) faceLine(b, c.plastic, body, 1, [[i * 0.1 + Math.sign(i) * 0.12, -0.355], [i * 0.1 + Math.sign(i) * 0.12, -0.26]], 0.02, 0.012);
    for (const x of [-0.15, 0.15]) pipeCut(b, m, body, x, -0.3, 0.11, 0.065);
    plate3(b, m, body, 1, -0.03);
    // roof spoiler over the hatch, with a brake light
    const sy = cab.topY(1.45), sz = 1.45;
    const spoiler = new T.Group(); spoiler.position.set(0, sy - 0.005, sz); spoiler.rotation.x = 0.1; b.add(spoiler);
    K.profile(spoiler, m.paint, [[0, 0.02], [0, 0.005], [0.34, -0.04], [0.37, -0.012], [0.3, 0.028]], 1.24, 0.012);
    K.profile(spoiler, m.carbon, [[0.2, -0.026], [0.37, -0.046], [0.38, -0.03], [0.2, -0.012]], 1.2, 0.006);
    rbox(b, m.tail, 0.36, 0.018, 0.02, 0, sy - 0.045, sz + 0.36, 0.006);
    ball(b, m.paint, 0.07, 0, cab.topY(1.2) + 0.012, 1.2, 0.5, 0.55, 1.7);                     // shark-fin antenna

    return {
      surf: body, deck: { z: 1.84, w: 0.62, chord: 0.18, topY: () => sy + 0.02 }, hood: { z: -1.45, topY: body.topY }, roof: { z: 0.55, y: cab.topY(0.55) },
      skirt: { z0: -0.8, z1: 0.8, x: 0.9, y: -0.44 }, front: { z: fz(0) + 0.05, y: -0.4, w: 0.84 }, rear: { z: ez(body, 0, -0.34, true), y: -0.36, w: 0.78 },
      nozzles: [-0.15, 0.15].map(x => [x, -0.3, nozzleZ(body, x, -0.3)]),
      tops: [[body, -2.0, -1.0], [cab, -0.24, 1.45]], side: { fn: body.sideX, z0: -0.8, z1: 0.8, y0: -0.3, y1: 0.22 },
      number: { z0: -0.1, z1: 0.6, y0: -0.25, y1: 0.2 },
      stockWing: 'none'
    };
  };

  // =====================================================================================
  // Sable S2: Japanese-style lightweight 2+2 sports coupe: long bonnet, low roof, short ducktail deck
  K.STYLES.sable = (b, m, g) => {
    const c = mats3(m), a = K.arches(g, -0.215, 0.425);
    const body = loft(b, { keys: [[-2.15, -0.41, -0.12, 0.84, -0.04, 0.64], [-2.02, -0.45, -0.02, 0.9, 0.08, 0.76], [-1.4, -0.465, 0.1, 0.93, 0.2, 0.8],
      [-0.6, -0.465, 0.15, 0.92, 0.27, 0.79], [0.4, -0.465, 0.17, 0.92, 0.29, 0.78], [1.3, -0.455, 0.19, 0.95, 0.3, 0.79], [1.9, -0.44, 0.19, 0.92, 0.32, 0.75], [2.1, -0.42, 0.17, 0.86, 0.34, 0.68]],
      arches: [Object.assign({}, a[0], { k: 1 }), Object.assign({}, a[1], { k: 1.3 })], inner: K.well(g), flare: 0.06, round: [0.32, 0.2], crown: 0.03, tuck: 0.9, soft: 0.35, lift: 0.07, chin: [0.1, 0.07] }, m.paint, m.well);
    const cab = L.cabin(b, body, { roof: [[-0.62, 0.285], [-0.25, 0.56], [0.05, 0.69], [0.45, 0.71], [0.9, 0.66], [1.3, 0.52], [1.72, 0.36], [1.86, 0.32]],
      base: 0.76, top: 0.6, paintRoof: [0.04, 0.95], solid: 1.02, frame: 0.016, crown: 0.04 }, m);
    interior(b, m, body, cab, { z0: -0.6, z1: 1.3, w: 0.7, seatZ: 0.62, x: 0.35, dash: -0.38 });
    dlo(b, m, cab, -0.56, 1.02);
    wipers(b, m, cab, -0.55, [-0.3, 0.24]);
    // nose: wide hexagonal mouth, swept lamps lying on the wings, small corner vents
    const mouthT = x => -0.07 - Math.abs(x) * 0.12, mouthB = x => -0.37 + Math.abs(x) * 0.06;
    face(b, c.hex, body, -1, -0.6, 0.6, mouthB, mouthT, 0.004, 14, 3);
    faceLine(b, m.trim, body, -1, [-0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6].map(x => [x, mouthT(x) + 0.006]), 0.006, 0.01);
    faceLine(b, m.trim, body, -1, [-0.6, -0.3, 0, 0.3, 0.6].map(x => [x, mouthB(x) - 0.006]), 0.006, 0.01);
    for (const s of [-1, 1]) {
      lampFace(b, m, c, body, -1, s, 0.42, 0.84, x => -0.03 + (Math.abs(x) - 0.42) * 0.2, x => 0.05 + (Math.abs(x) - 0.42) * 0.17, { pods: [0.4, 0.68], strips: [0.2, 0.92], n: 12 });
      face(b, c.hex, body, -1, s > 0 ? 0.66 : -0.82, s > 0 ? 0.82 : -0.66, x => -0.34, x => -0.2 + (Math.abs(x) - 0.66) * 0.3, 0.004, 4, 2);
      faceLine(b, m.amber, body, -1, [[s * 0.68, -0.15], [s * 0.8, -0.1]], 0.01, 0.008);
    }
    rbox(b, c.plastic, 1.45, 0.025, 0.14, 0, -0.43, ez(body, 0, -0.38) + 0.1, 0.01);
    plate3(b, m, body, -1, -0.24);
    // sides
    for (const s of [-1, 1]) {
      sideLine(b, c.shut, body, s, [[-0.88, 0.28], [-0.9, 0.0], [-0.84, -0.42]]);
      sideLine(b, c.shut, body, s, [[-0.84, -0.43], [0.72, -0.43]]);
      sideLine(b, c.shut, body, s, [[0.76, 0.3], [0.78, 0.05], [0.74, -0.42]]);
      for (const ar of a) sideLine(b, m.trim, body, s, archPts(ar, 0.004, 0.05, PI - 0.05), 0.001, 0.012);
      // fender vent behind the front wheel with a fin
      side(b, c.slots, body, s, -0.84, -0.66, z => -0.02 + (z + 0.84) * 0.25, z => 0.1 - (z + 0.84) * 0.1, 0.004, 4, 2);
      sideLine(b, m.chrome, body, s, [[-0.84, 0.04], [-0.66, 0.06]], 0.008, 0.006);
      K.sill(b, c.plastic, s, -0.82, 0.82, 0.87, -0.44);
      handle3(b, m, body, s, 0.55, 0.2);
      mirror3(b, m, s, 0.76, 0.36, -0.42, 0.9);
    }
    topSeams(b, c.shut, body, -2.02, -0.62, z => 0.6 + (z + 2.02) * 0.08);
    topSeam(b, c.shut, body, -0.61, 0.74);
    topSeam(b, c.shut, body, 1.62, 0.66); topSeams(b, c.shut, body, 1.62, 2.06, 0.66);
    // tail: slim wraparound lamps joined by a dark bar, ducktail, diffuser, twin outer pipes
    for (const s of [-1, 1]) lampFace(b, m, c, body, 1, s, 0.36, 0.82, x => 0.12 + (Math.abs(x) - 0.36) * 0.1, x => 0.29 - (Math.abs(x) - 0.36) * 0.03, { strips: [0.22, 0.55, 0.85] });
    face(b, m.trim, body, 1, -0.36, 0.36, k(0.15), k(0.26), 0.005, 8, 1);
    const duck = []; for (let i = 0; i <= 10; i++) { const x = -0.66 + i * 0.132; duck.push([x, body.topY(2.04, x) + 0.018, 2.04]); }
    line(b, m.paint, duck, 0.024);
    face(b, c.plastic, body, 1, -0.7, 0.7, k(-0.33), x => -0.24 + Math.abs(x) * 0.03, 0.006, 14, 3);
    for (const x of [-0.25, -0.12, 0, 0.12, 0.25]) faceLine(b, c.plastic, body, 1, [[x, -0.33], [x, -0.26]], 0.025, 0.012);
    for (const x of [-0.55, 0.55]) pipeCut(b, m, body, x, -0.29, 0.1, 0.06);
    plate3(b, m, body, 1, -0.1);
    ball(b, m.paint, 0.06, 0, cab.topY(0.9) + 0.01, 0.9, 0.5, 0.5, 1.6);
    return {
      surf: body, deck: { z: 2.06, w: 0.66, topY: body.topY }, hood: { z: -1.35, topY: body.topY }, roof: { z: 0.45, y: cab.topY(0.45) },
      skirt: { z0: -0.82, z1: 0.82, x: 0.89, y: -0.45 }, front: { z: ez(body, 0, -0.35) + 0.04, y: -0.4, w: 0.84 }, rear: { z: ez(body, 0, -0.32, true), y: -0.35, w: 0.74 },
      nozzles: [-0.55, 0.55].map(x => [x, -0.29, nozzleZ(body, x, -0.29)]),
      tops: [[body, -2.1, -0.62], [cab, 0.04, 0.95], [body, 1.62, 2.08]], side: { fn: body.sideX, z0: -0.6, z1: 0.6, y0: -0.3, y1: 0.12 },
      number: { z0: -0.2, z1: 0.5, y0: -0.28, y1: 0.12 },
      stockWing: 'none'
    };
  };

  // =====================================================================================
  // Arden S6: German-style four-door sport saloon: split grille, flared arches, sharp shoulder, boot lip, quad pipes
  K.STYLES.arden = (b, m, g) => {
    const c = mats3(m), a = K.arches(g, -0.225, 0.44);
    const body = loft(b, { keys: [[-2.4, -0.43, -0.03, 0.86, 0.08, 0.7], [-2.28, -0.46, 0.08, 0.92, 0.2, 0.79], [-1.6, -0.475, 0.19, 0.94, 0.31, 0.82],
      [-0.95, -0.475, 0.24, 0.94, 0.37, 0.81], [0.3, -0.475, 0.26, 0.94, 0.39, 0.8], [1.55, -0.47, 0.28, 0.95, 0.42, 0.8], [2.2, -0.46, 0.28, 0.92, 0.43, 0.77], [2.44, -0.43, 0.26, 0.86, 0.41, 0.7]],
      arches: [Object.assign({}, a[0], { k: 1 }), Object.assign({}, a[1], { k: 1.15 })], inner: K.well(g), flare: 0.065, round: [0.28, 0.2], crown: 0.035, tuck: 0.9, lift: 0.06, chin: [0.1, 0.08] }, m.paint, m.well);
    const cab = L.cabin(b, body, { roof: [[-0.98, 0.37], [-0.55, 0.66], [-0.25, 0.8], [0.25, 0.85], [0.8, 0.83], [1.15, 0.76], [1.5, 0.56], [1.72, 0.43]],
      base: 0.79, top: 0.64, paintRoof: [-0.24, 1.1], pillar: [0.2, 0.32], solid: 1.3, frame: 0.016, crown: 0.035 }, m);
    interior(b, m, body, cab, { z0: -0.95, z1: 1.55, w: 0.74, seatZ: 0.34, x: 0.36, dash: -0.72, rear: 1.12 });
    dlo(b, m, cab, -0.92, 1.3);
    wipers(b, m, cab, -0.9, [-0.32, 0.26]);
    // nose: split grille with vertical slats, slim angular lamps, three lower intakes
    for (const s of [-1, 1]) {
      const gi = 0.04, go = 0.27, gb = x => -0.12 + (Math.abs(x) - gi) * 0.12, gt = x => 0.1 - (Math.abs(x) - gi) * 0.12;
      const xa = s > 0 ? gi : -go, xb = s > 0 ? go : -gi;
      face(b, m.chrome, body, -1, xa - 0.012, xb + 0.012, x => gb(x) - 0.014, x => gt(x) + 0.014, 0.004, 8, 2);
      face(b, c.slots, body, -1, xa, xb, gb, gt, 0.008, 8, 2).material = c.vslots || (c.vslots = vslots());
      for (let i = 1; i < 8; i++) { const x = s * lerp(gi, go, i / 8); faceLine(b, m.carbon, body, -1, [[x, gb(x) + 0.008], [x, gt(x) - 0.008]], 0.016, 0.007); }
      lampFace(b, m, c, body, -1, s, 0.36, 0.84, x => 0.02 + (Math.abs(x) - 0.36) * 0.1, x => 0.12 + (Math.abs(x) - 0.36) * 0.04, { pods: [0.35, 0.6], strips: [0.82] });
      face(b, c.hex, body, -1, s > 0 ? 0.52 : -0.83, s > 0 ? 0.83 : -0.52, x => -0.38 + (Math.abs(x) - 0.52) * 0.1, x => -0.13 - (Math.abs(x) - 0.52) * 0.15, 0.004, 6, 2);
      faceLine(b, m.trim, body, -1, [[s * 0.52, -0.38], [s * 0.52, -0.13], [s * 0.83, -0.18]], 0.006, 0.009);
    }
    face(b, c.hex, body, -1, -0.46, 0.46, x => -0.38 + Math.abs(x) * 0.02, x => -0.2, 0.004, 10, 2);
    faceLine(b, m.trim, body, -1, [[-0.46, -0.2], [0, -0.2], [0.46, -0.2]], 0.006, 0.009);
    rbox(b, c.plastic, 1.55, 0.025, 0.14, 0, -0.455, ez(body, 0, -0.4) + 0.1, 0.01);
    plate3(b, m, body, -1, -0.29);
    // bonnet with two creases
    for (const s of [-1, 1]) { const pts = []; for (let i = 0; i <= 8; i++) { const z = lerp(-2.2, -1.0, i / 8), x = s * (0.3 + i * 0.012); pts.push([x, body.topY(z, x) + 0.003, z]); } line(b, c.shut, pts, 0.0025); }
    // sides: four doors, gills behind the front wheels, sills, handles, mirrors
    for (const s of [-1, 1]) {
      sideLine(b, c.shut, body, s, [[-1.0, 0.37], [-1.02, 0.05], [-0.98, -0.45]]);
      sideLine(b, c.shut, body, s, [[-0.98, -0.455], [1.0, -0.455]]);
      sideLine(b, c.shut, body, s, [[0.22, 0.385], [0.24, -0.45]]);
      sideLine(b, c.shut, body, s, [[0.26, -0.45], [0.92, -0.45], [1.04, -0.25], [1.08, 0.05], [1.22, 0.2], [1.34, 0.41]]);
      for (const ar of a) sideLine(b, m.trim, body, s, archPts(ar, 0.004, 0.05, PI - 0.05), 0.001, 0.012);
      side(b, c.slots, body, s, -0.97, -0.78, z => 0.06 + (z + 0.97) * 0.1, z => 0.11 + (z + 0.97) * 0.05, 0.004, 4, 2);
      sideLine(b, m.chrome, body, s, [[-0.97, 0.115], [-0.78, 0.125]], 0.006, 0.006);
      K.sill(b, c.plastic, s, -0.92, 0.95, 0.88, -0.46);
      handle3(b, m, body, s, -0.12, 0.29); handle3(b, m, body, s, 0.95, 0.31);
      mirror3(b, m, s, 0.79, 0.46, -0.78);
    }
    topSeams(b, c.shut, body, -2.3, -0.98, z => 0.66 + (z + 2.3) * 0.08);
    topSeam(b, c.shut, body, -0.97, 0.8);
    topSeam(b, c.shut, body, 1.72, 0.74); topSeams(b, c.shut, body, 1.72, 2.4, 0.72);
    // tail: L-shaped wraparound lamps, boot lip spoiler, diffuser with quad pipes
    for (const s of [-1, 1]) {
      lampFace(b, m, c, body, 1, s, 0.4, 0.86, x => 0.21 + (Math.abs(x) - 0.4) * 0.03, x => 0.355 - (Math.abs(x) - 0.4) * 0.02, { strips: [0.25, 0.8] });
      faceLine(b, m.tail, body, 1, [[s * 0.7, 0.235], [s * 0.66, 0.33]], 0.014, 0.009);
    }
    faceLine(b, c.shut, body, 1, [[-0.42, 0.41], [-0.4, 0.2], [-0.36, -0.06], [0, -0.07], [0.36, -0.06], [0.4, 0.2], [0.42, 0.41]], 0.003);
    faceLine(b, c.shut, body, 1, [-0.84, -0.6, -0.3, 0, 0.3, 0.6, 0.84].map(x => [x, -0.15 + Math.abs(x) * 0.02]), 0.003);
    const lip = []; for (let i = 0; i <= 10; i++) { const x = -0.7 + i * 0.14; lip.push([x, body.topY(2.36, x) + 0.016 + 0.012 * (1 - (x / 0.7) ** 2), 2.36]); }
    line(b, m.paint, lip, 0.022);
    face(b, c.plastic, body, 1, -0.76, 0.76, k(-0.37), x => -0.24 + Math.abs(x) * 0.03, 0.004, 14, 2);
    for (const x of [-0.24, -0.12, 0, 0.12, 0.24]) faceLine(b, c.plastic, body, 1, [[x, -0.375], [x, -0.27]], 0.025, 0.012);
    for (const x of [-0.585, 0.585]) pipeCut(b, m, body, x, -0.3, 0.17, 0.058);
    plate3(b, m, body, 1, 0.02);
    ball(b, m.paint, 0.065, 0, cab.topY(1.0) + 0.01, 1.0, 0.5, 0.55, 1.7);
    return {
      surf: body, deck: { z: 2.4, w: 0.72, topY: body.topY }, hood: { z: -1.6, topY: body.topY }, roof: { z: 0.4, y: cab.topY(0.4) },
      skirt: { z0: -0.92, z1: 0.92, x: 0.9, y: -0.47 }, front: { z: ez(body, 0, -0.38) + 0.04, y: -0.42, w: 0.86 }, rear: { z: ez(body, 0, -0.35, true), y: -0.38, w: 0.78 },
      nozzles: [-0.665, -0.505, 0.505, 0.665].map(x => [x, -0.3, nozzleZ(body, x, -0.3)]),
      tops: [[body, -2.38, -0.98], [cab, -0.24, 1.1], [body, 1.72, 2.42]], side: { fn: body.sideX, z0: -0.9, z1: 0.9, y0: -0.3, y1: 0.2 },
      number: { z0: -0.6, z1: 0.1, y0: -0.3, y1: 0.18 },
      stockWing: 'none'
    };
  };
  function vslots() {
    const t = M.canvasTexture(64, 64, x => {
      x.fillStyle = '#050607'; x.fillRect(0, 0, 64, 64);
      x.fillStyle = '#26292e'; for (let i = 0; i < 6; i++) x.fillRect(0, i * 10.6 + 2, 64, 2.5);
    }, 3, 1);
    return std(0xffffff, 0.5, 0.3, { map: t });
  }

  // =====================================================================================
  // Baron GT8: long-bonnet front-mid V8 sports GT: wide haunches, fastback glass, short tail, quad round lamps, gills
  K.STYLES.baron = (b, m, g) => {
    const c = mats3(m), a = K.arches(g, -0.22, 0.44);
    const body = loft(b, { keys: [[-2.42, -0.42, -0.15, 0.84, -0.06, 0.62], [-2.3, -0.455, -0.05, 0.92, 0.06, 0.76], [-1.6, -0.47, 0.08, 0.95, 0.19, 0.8],
      [-0.7, -0.47, 0.13, 0.93, 0.26, 0.78], [0.3, -0.47, 0.15, 0.94, 0.28, 0.77], [1.25, -0.465, 0.19, 1.0, 0.31, 0.82], [1.95, -0.45, 0.2, 0.96, 0.33, 0.78], [2.32, -0.42, 0.2, 0.88, 0.35, 0.68]],
      arches: [Object.assign({}, a[0], { k: 1 }), Object.assign({}, a[1], { k: 1.5, spread: 1.7 })], inner: K.well(g), flare: 0.07, round: [0.36, 0.24], crown: 0.035, tuck: 0.9, soft: 0.7, lift: 0.07, chin: [0.12, 0.08] }, m.paint, m.well);
    const cab = L.cabin(b, body, { roof: [[-0.5, 0.27], [-0.15, 0.54], [0.15, 0.665], [0.5, 0.68], [0.9, 0.62], [1.3, 0.5], [1.7, 0.38], [1.95, 0.34]],
      base: 0.74, top: 0.56, paintRoof: [0.12, 0.82], solid: 1.0, frame: 0.016, crown: 0.045 }, m);
    interior(b, m, body, cab, { z0: -0.5, z1: 1.2, w: 0.7, seatZ: 0.66, x: 0.34, dash: -0.28 });
    dlo(b, m, cab, -0.44, 1.0);
    wipers(b, m, cab, -0.44, [-0.3, 0.24]);
    // power bulge and bonnet vents
    top(b, m.paint, body, -2.0, -0.55, z => -0.3 + (z + 2.0) * 0.04, z => 0.3 - (z + 2.0) * 0.04, 0.018, 10, 6);
    for (const s of [-1, 1]) {
      top(b, c.slots, body, -1.25, -0.95, z => s > 0 ? 0.44 : -0.66, z => s > 0 ? 0.66 : -0.44, 0.004, 3, 3);
      for (let i = 0; i < 4; i++) { const z = -1.22 + i * 0.075; line(b, m.trim, [[s * 0.45, body.topY(z, s * 0.45) + 0.008, z], [s * 0.65, body.topY(z, s * 0.65) + 0.008, z]], 0.006); }
    }
    // nose: wide mesh mouth with a chrome bar, swept lamps on the wings
    const mt = x => -0.08 - (Math.abs(x) / 0.62) ** 2 * 0.06, mb = x => -0.38 + (Math.abs(x) / 0.62) ** 2 * 0.1;
    face(b, m.chrome, body, -1, -0.63, 0.63, x => mb(x) - 0.015, x => mt(x) + 0.015, 0.003, 16, 3);
    face(b, c.hex, body, -1, -0.6, 0.6, mb, mt, 0.006, 16, 3);
    faceLine(b, m.chrome, body, -1, [-0.55, -0.3, 0, 0.3, 0.55].map(x => [x, -0.22]), 0.016, 0.008);
    for (const s of [-1, 1]) {
      lampFace(b, m, c, body, -1, s, 0.42, 0.84, x => -0.09 + (Math.abs(x) - 0.42) * 0.16, x => -0.01 + (Math.abs(x) - 0.42) * 0.22, { pods: [0.38, 0.66], strips: [0.18, 0.9], n: 12 });
      face(b, c.hex, body, -1, s > 0 ? 0.68 : -0.84, s > 0 ? 0.84 : -0.68, k(-0.34), k(-0.16), 0.004, 4, 2);
    }
    rbox(b, c.plastic, 1.4, 0.025, 0.16, 0, -0.44, ez(body, 0, -0.38) + 0.11, 0.01);
    plate3(b, m, body, -1, -0.27);
    // sides: long door, gills, sills, flush handles, mirrors
    for (const s of [-1, 1]) {
      sideLine(b, c.shut, body, s, [[-0.62, 0.26], [-0.64, 0.0], [-0.6, -0.44]]);
      sideLine(b, c.shut, body, s, [[-0.6, -0.45], [0.68, -0.45]]);
      sideLine(b, c.shut, body, s, [[0.98, 0.3], [0.9, 0.05], [0.72, -0.44]]);
      for (const ar of a) sideLine(b, m.trim, body, s, archPts(ar, 0.004, 0.05, PI - 0.05), 0.001, 0.012);
      side(b, c.hex, body, s, -0.92, -0.68, z => -0.08 + (z + 0.92) * 0.12, z => 0.1 + (z + 0.92) * 0.05, 0.004, 4, 2);
      for (let i = 0; i < 3; i++) sideLine(b, m.chrome, body, s, [[-0.92, -0.04 + i * 0.06], [-0.7, -0.01 + i * 0.065]], 0.01, 0.006);
      K.sill(b, c.plastic, s, -0.86, 0.86, 0.87, -0.45);
      handle3(b, m, body, s, 0.55, 0.18);
      mirror3(b, m, s, 0.74, 0.34, -0.34, 0.92);
    }
    topSeams(b, c.shut, body, -2.36, -0.52, z => 0.68 + (z + 2.36) * 0.04);
    topSeam(b, c.shut, body, -0.5, 0.72);
    topSeam(b, c.shut, body, 1.98, 0.62);
    // tail: quad round lamps on a dark band, integrated ducktail, diffuser with quad pipes
    for (const s of [-1, 1]) for (const x of [0.42, 0.66]) {
      const y = 0.22, z = ez(body, s * x, y, true);
      cyl(b, m.chrome, 0.085, 0.04, s * x, y, z - 0.008, 'z', false, undefined, 24);
      cyl(b, c.tailDark, 0.072, 0.03, s * x, y, z + 0.006, 'z', false, undefined, 24);
      mesh(new T.TorusGeometry(0.05, 0.011, 8, 24), m.tail, b, s * x, y, z + 0.024);
      ball(b, c.cover, 0.075, s * x, y, z + 0.01, 1, 1, 0.3);
    }
    const duck = []; for (let i = 0; i <= 10; i++) { const x = -0.6 + i * 0.12; duck.push([x, body.topY(2.24, x) + 0.02 + 0.012 * (1 - (x / 0.6) ** 2), 2.24]); }
    line(b, m.paint, duck, 0.026);
    face(b, c.plastic, body, 1, -0.74, 0.74, k(-0.345), x => -0.2 + Math.abs(x) * 0.02, 0.005, 14, 3);
    for (const x of [-0.3, -0.15, 0, 0.15, 0.3]) faceLine(b, c.plastic, body, 1, [[x, -0.35], [x, -0.24]], 0.03, 0.012);
    for (const x of [-0.58, 0.58]) pipeCut(b, m, body, x, -0.28, 0.17, 0.058);
    plate3(b, m, body, 1, -0.04);
    return {
      surf: body, deck: { z: 2.22, w: 0.64, topY: body.topY }, hood: { z: -1.45, topY: body.topY }, roof: { z: 0.5, y: cab.topY(0.5) },
      skirt: { z0: -0.86, z1: 0.86, x: 0.89, y: -0.46 }, front: { z: ez(body, 0, -0.38) + 0.04, y: -0.42, w: 0.86 }, rear: { z: ez(body, 0, -0.33, true), y: -0.36, w: 0.74 },
      nozzles: [-0.66, -0.5, 0.5, 0.66].map(x => [x, -0.28, nozzleZ(body, x, -0.28)]),
      tops: [[body, -2.38, -0.52], [cab, 0.12, 0.82], [body, 1.98, 2.3]], side: { fn: body.sideX, z0: -0.55, z1: 0.65, y0: -0.3, y1: 0.12 },
      number: { z0: -0.3, z1: 0.4, y0: -0.3, y1: 0.12 },
      stockWing: 'none'
    };
  };

  // =====================================================================================
  // Halden R4: WRC-style four-wheel-drive rally hatch: blistered arches, roof scoop, big wing, mud flaps, bonnet light pod
  const yetiGeom = G.CARS.find(c => c.id === 'yeti');
  if (yetiGeom) yetiGeom.geom.track = 0.94;                 // tyres sit inside the arch blisters (was 1.0)
  K.STYLES.yeti = (b, m, g) => {
    const c = mats3(m), a = K.arches(g, -0.215, 0.5).map(q => Object.assign(q, { spread: 1.3 }));
    const body = loft(b, { keys: [[-2.0, -0.38, 0.0, 0.84, 0.12, 0.68], [-1.86, -0.44, 0.12, 0.9, 0.26, 0.76], [-1.2, -0.46, 0.24, 0.92, 0.36, 0.79],
      [-0.85, -0.46, 0.28, 0.92, 0.42, 0.79], [0.4, -0.46, 0.31, 0.92, 0.45, 0.79], [1.4, -0.45, 0.32, 0.93, 0.46, 0.78], [1.86, -0.43, 0.31, 0.9, 0.45, 0.74], [1.98, -0.4, 0.29, 0.86, 0.42, 0.69]],
      arches: a, inner: g.track - 0.32, flare: 0.21, round: [0.26, 0.12], crown: 0.035, tuck: 0.92, lift: 0.05, chin: [0.1, 0.06] }, m.paint, m.well);
    const cab = L.cabin(b, body, { roof: [[-0.86, 0.43], [-0.45, 0.72], [-0.2, 0.855], [0.3, 0.915], [0.85, 0.905], [1.15, 0.86], [1.5, 0.67], [1.86, 0.45]],
      base: 0.78, top: 0.64, paintRoof: [-0.18, 1.2], pillar: [0.26, 0.38], solid: 1.0, frame: 0.018, crown: 0.035 }, m);
    interior(b, m, body, cab, { z0: -0.85, z1: 1.5, w: 0.74, seatZ: 0.45, x: 0.37, dash: -0.62 });
    // roll cage seen through the glass
    for (const s of [-1, 1]) bar(b, m.cage, [[s * 0.66, 0.44, -0.5], [s * 0.58, cab.topY(0.2, 0.58) - 0.05, 0.2], [s * 0.58, cab.topY(0.9, 0.58) - 0.05, 0.9], [s * 0.66, 0.46, 1.25]], 0.024);
    bar(b, m.cage, [[-0.58, cab.topY(0.55, 0.58) - 0.05, 0.55], [0.58, cab.topY(0.55, 0.58) - 0.05, 0.55]], 0.024);
    dlo(b, m, cab, -0.82, 1.0);
    wipers(b, m, cab, -0.8, [-0.32, 0.26]);
    top(b, m.trim, cab, -0.36, -0.22, z => -0.6, z => 0.6, 0.004, 3, 8);                     // sun strip
    // nose: big honeycomb grille, rectangular lamps, skid plate, orange tow hook
    face(b, c.hex, body, -1, -0.5, 0.5, x => -0.12 + Math.abs(x) * 0.04, x => 0.12 - Math.abs(x) * 0.04, 0.004, 12, 3);
    faceLine(b, m.trim, body, -1, [[-0.51, -0.1], [-0.51, 0.1], [0, 0.125], [0.51, 0.1], [0.51, -0.1]], 0.006, 0.012);
    face(b, c.hex, body, -1, -0.66, 0.66, x => -0.38 + Math.abs(x) * 0.04, x => -0.19, 0.004, 14, 2);
    for (const s of [-1, 1]) {
      lampFace(b, m, c, body, -1, s, 0.54, 0.84, x => 0.02 + (Math.abs(x) - 0.54) * 0.12, x => 0.17 - (Math.abs(x) - 0.54) * 0.04, { pods: [0.35, 0.7], strips: [0.14] });
      face(b, c.hex, body, -1, s > 0 ? 0.7 : -0.84, s > 0 ? 0.84 : -0.7, k(-0.36), k(-0.14), 0.004, 4, 2);
    }
    const sp = ez(body, 0, -0.4);
    rbox(b, m.steel, 1.3, 0.025, 0.5, 0, -0.47, sp + 0.2, 0.01).rotation.x = 0.28;          // skid plate
    rbox(b, c.orange || (c.orange = std(0xe86a12, 0.45, 0.1)), 0.05, 0.1, 0.1, 0.42, -0.36, ez(body, 0.42, -0.36) - 0.04, 0.02);
    plate3(b, m, body, -1, -0.26);
    // bonnet louvres and a four-lamp light pod
    for (let i = 0; i < 5; i++) { const z = -1.25 + i * 0.07; line(b, m.trim, [[-0.28, body.topY(z, 0.28) + 0.006, z], [0.28, body.topY(z, 0.28) + 0.006, z]], 0.008); }
    top(b, c.slots, body, -1.28, -0.94, z => -0.3, z => 0.3, 0.003, 3, 4);
    const py = body.topY(-1.72, 0) + 0.1, pz = -1.72;
    rbox(b, m.carbon, 1.3, 0.16, 0.2, 0, py, pz, 0.06);
    for (const x of [-0.48, -0.16, 0.16, 0.48]) {
      cyl(b, m.chrome, 0.075, 0.05, x, py, pz - 0.1, 'z', false, undefined, 20);
      cyl(b, c.led, 0.062, 0.02, x, py, pz - 0.125, 'z', false, undefined, 20);
      ball(b, c.cover, 0.064, x, py, pz - 0.13, 1, 1, 0.25);
    }
    for (const s of [-1, 1]) tube(b, m.carbon, [s * 0.5, py - 0.06, pz + 0.04], [s * 0.5, body.topY(pz + 0.1, 0.5) - 0.01, pz + 0.12], 0.02);
    // sides: black arch extensions, sill, doors, mirrors, mud flaps
    for (const s of [-1, 1]) {
      for (const ar of a) K.fender(b, c.plastic, s, ar.z, ar.y, ar.r - 0.01, g.track + 0.07, g.track + 0.2, 0.2, PI - 0.2);
      sideLine(b, c.shut, body, s, [[-0.8, 0.44], [-0.82, 0.05], [-0.76, -0.45]]);
      sideLine(b, c.shut, body, s, [[-0.76, -0.45], [0.3, -0.45]]);
      sideLine(b, c.shut, body, s, [[0.3, 0.45], [0.3, -0.45]]);
      sideLine(b, c.shut, body, s, [[0.32, -0.45], [0.72, -0.45], [0.8, -0.1], [0.92, 0.2], [1.02, 0.45]]);
      K.sill(b, c.plastic, s, -0.74, 0.76, 0.9, -0.44);
      handle3(b, m, body, s, 0.12, 0.34); handle3(b, m, body, s, 0.86, 0.36);
      mirror3(b, m, s, 0.78, 0.5, -0.66);
      for (const z of [-g.ws + 0.56, g.ws + 0.56]) {
        rbox(b, c.rubber, 0.36, 0.26, 0.02, s * (g.track + 0.02), -0.5, z, 0.01);
        rbox(b, c.orange, 0.34, 0.045, 0.026, s * (g.track + 0.02), -0.57, z, 0.008);
        rbox(b, m.carbon, 0.36, 0.03, 0.05, s * (g.track + 0.02), -0.37, z - 0.01, 0.01);
      }
    }
    topSeams(b, c.shut, body, -1.9, -0.88, z => 0.62 + (z + 1.9) * 0.1);
    topSeam(b, c.shut, body, -0.87, 0.78);
    // roof scoop
    const ry = cab.topY(-0.05);
    L.body(b, { keys: [[-0.2, ry - 0.03, ry + 0.07, 0.17, ry + 0.11, 0.13], [0.05, ry - 0.03, ry + 0.06, 0.16, ry + 0.1, 0.12], [0.35, ry - 0.02, ry - 0.02, 0.08, ry + 0.005, 0.05]],
      round: [0.05, 0.06], crown: 0.015, inner: 0.06, flare: 0 }, m.paint, m.carbon);
    rbox(b, m.trim, 0.27, 0.07, 0.02, 0, ry + 0.06, -0.205, 0.02);
    // tail: tall lamps, hatch line, black bumper with diffuser and a single big pipe
    for (const s of [-1, 1]) lampFace(b, m, c, body, 1, s, 0.5, 0.86, x => 0.1 + (Math.abs(x) - 0.5) * 0.06, x => 0.38 - (Math.abs(x) - 0.5) * 0.08, { strips: [0.3, 0.75] });
    faceLine(b, c.shut, body, 1, [[-0.5, 0.44], [-0.5, 0.0], [-0.52, -0.12], [0.52, -0.12], [0.5, 0.0], [0.5, 0.44]], 0.003);
    face(b, c.plastic, body, 1, -0.74, 0.74, k(-0.35), x => -0.2 + Math.abs(x) * 0.03, 0.006, 14, 3);
    for (const x of [-0.3, -0.15, 0, 0.15]) faceLine(b, c.plastic, body, 1, [[x, -0.35], [x, -0.26]], 0.025, 0.012);
    pipeCut(b, m, body, 0.42, -0.29, 0.11, 0.07);
    plate3(b, m, body, 1, 0.04);
    // big rally wing on stalks off the roof
    const wz = 1.62, wy = cab.topY(1.2) + 0.03;
    const wing = new T.Group(); wing.position.set(0, wy, wz); wing.rotation.x = 0.06; b.add(wing);
    K.profile(wing, m.carbon, [[-0.2, 0], [-0.2, 0.025, -0.05, 0.03], [0.1, 0.026, 0.24, 0.005], [0.06, -0.012, -0.1, -0.015], [-0.21, -0.012, -0.2, 0]], 1.5, 0.008);
    K.profile(wing, m.paint, [[0.14, 0.04], [0.2, 0.05, 0.26, 0.09], [0.28, 0.1], [0.24, 0.05, 0.16, 0.02]], 1.46, 0.006);
    for (const s of [-1, 1]) {
      K.profile(wing, m.carbon, [[-0.26, -0.1], [0.3, -0.12], [0.32, 0.14], [-0.2, 0.08]], 0.02, 0.006, s * 0.76);
      K.profile(b, m.carbon, [[1.15, cab.topY(1.15, 0.5) - 0.01], [1.42, cab.topY(1.42, 0.5) - 0.01], [wz + 0.05, wy - 0.02], [wz - 0.12, wy - 0.02]], 0.025, 0.008, s * 0.5);
    }
    rbox(b, m.tail, 0.3, 0.025, 0.02, 0, wy - 0.06, wz - 0.17, 0.008);
    return {
      surf: body, deck: { z: 1.86, w: 0.68, chord: 0.18, topY: () => wy + 0.06 }, hood: { z: -1.35, topY: body.topY }, roof: { z: 0.55, y: cab.topY(0.55) },
      skirt: { z0: -0.74, z1: 0.76, x: 0.92, y: -0.45 }, front: { z: sp + 0.04, y: -0.42, w: 0.86 }, rear: { z: ez(body, 0, -0.34, true), y: -0.37, w: 0.78 },
      nozzles: [[0.42, -0.29, nozzleZ(body, 0.42, -0.29)]],
      tops: [[body, -1.98, -0.9], [cab, -0.18, 1.2]], side: { fn: body.sideX, z0: -0.7, z1: 0.28, y0: -0.36, y1: 0.36 },
      number: { z0: -0.62, z1: 0.18, y0: -0.3, y1: 0.36 },
      stockDecal: 'number', stockWing: 'none'
    };
  };
})(globalThis.G);
