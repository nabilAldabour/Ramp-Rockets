// Shared car parts: basic shapes, wheels, and the visual parts from the Style tab.
// Car coordinates: x sideways, y up, z backwards (front at negative z).
(function (G) {
  const T = THREE, M = G.Models, L = G.Loft, mesh = M.mesh, std = M.std;
  const P = G.Parts = {};
  const PI = Math.PI;

  // ---------- basic shapes ----------
  // box with rounded edges
  const rbox = P.rbox = (p, mat, w, h, l, x, y, z, r) => {
    r = Math.min(r === undefined ? 0.04 : r, w / 2 - 0.002, h / 2 - 0.002, l / 2 - 0.002);
    const s = new T.Shape(), a = w / 2 - r, b = h / 2 - r;
    s.moveTo(-a, -b - r * 0.999); s.lineTo(a, -b - r * 0.999); s.absarc(a, -b, r * 0.999, -PI / 2, 0);
    s.absarc(a, b, r * 0.999, 0, PI / 2); s.absarc(-a, b, r * 0.999, PI / 2, PI); s.absarc(-a, -b, r * 0.999, PI, PI * 1.5);
    const g = new T.ExtrudeGeometry(s, { depth: l - 2 * r, bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelOffset: -r, bevelSegments: 2, curveSegments: 3 });
    g.translate(0, 0, -(l - 2 * r) / 2);
    return mesh(g, mat, p, x, y, z);
  };
  P.box = (p, mat, w, h, l, x, y, z) => mesh(new T.BoxGeometry(w, h, l), mat, p, x, y, z);
  // side profile of [z, y] points, extruded across the width
  P.profile = (p, mat, pts, width, bevel, x) => {
    const s = new T.Shape();
    pts.forEach((q, i) => {
      if (q.length === 4) s.quadraticCurveTo(-q[0], q[1], -q[2], q[3]);
      else if (i) s.lineTo(-q[0], q[1]);
      else s.moveTo(-q[0], q[1]);
    });
    const g = new T.ExtrudeGeometry(s, { depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 10 });
    g.translate(0, 0, -(width - bevel * 2) / 2); g.rotateY(PI / 2);
    return mesh(g, mat, p, x || 0);
  };
  const tube = P.tube = (p, mat, a, b, r, r2) => {
    const va = new T.Vector3(...a), dir = new T.Vector3(...b).sub(va);
    const m = mesh(new T.CylinderGeometry(r2 === undefined ? r : r2, r, dir.length(), 12), mat, p);
    m.position.copy(va).addScaledVector(dir, 0.5);
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize());
    return m;
  };
  // bent tube through points
  const bar = P.bar = (p, mat, pts, r, tight) => {
    const c = new T.CatmullRomCurve3(pts.map(q => new T.Vector3(...q)), false, 'catmullrom', tight === undefined ? 0.12 : tight);
    const m = mesh(new T.TubeGeometry(c, Math.max(8, pts.length * 12), r, 8), mat, p);
    for (const q of [pts[0], pts[pts.length - 1]]) P.ball(p, mat, r, q[0], q[1], q[2]);
    return m;
  };
  P.ball = (p, mat, r, x, y, z, sx, sy, sz) => {
    const m = mesh(new T.SphereGeometry(r, r > 0.12 ? 28 : 12, r > 0.12 ? 18 : 8), mat, p, x, y, z);
    m.scale.set(sx || 1, sy || 1, sz || 1); return m;
  };
  // cylinder along an axis ('x', 'y' or 'z')
  const cyl = P.cyl = (p, mat, r, len, x, y, z, axis, open, r2, seg) => {
    const g = new T.CylinderGeometry(r2 === undefined ? r : r2, r, len, seg || 24, 1, !!open);
    if (axis === 'x') g.rotateZ(-PI / 2); else if (axis === 'z') g.rotateX(PI / 2);
    return mesh(g, mat, p, x, y, z);
  };

  // ---------- surfaces that hug the body ----------
  // textured patch on one side of the car; fn(z, y) gives the surface half-width
  P.sidePatch = (p, mat, fn, z0, z1, y0, y1, side, readable) => {
    const rows = [], nz = 24, ny = 8;
    for (let i = 0; i <= nz; i++) {
      const z = z0 + (z1 - z0) * i / nz, row = [];
      for (let j = 0; j <= ny; j++) {
        const y = y0 + (y1 - y0) * (side > 0 ? j : ny - j) / ny;
        row.push([side * (fn(z, y) + 0.008), y, z]);
      }
      rows.push(row);
    }
    const g = L.grid(rows), uv = g.attributes.uv;
    for (let i = 0; i <= nz; i++) for (let j = 0; j <= ny; j++) {
      const front = 1 - i / nz, up = (side > 0 ? j : ny - j) / ny;
      uv.setXY(i * (ny + 1) + j, readable && side < 0 ? 1 - front : front, up);
    }
    return mesh(g, mat, p, 0, 0, 0, false);
  };
  // ribbon along the top of a surface between x0 and x1
  P.topRibbon = (p, mat, surf, z0, z1, x0, x1, lift) => {
    const rows = [], n = Math.max(2, Math.ceil((z1 - z0) / 0.07));
    for (let i = n; i >= 0; i--) {
      const z = z0 + (z1 - z0) * i / n, row = [];
      for (let j = 0; j <= 4; j++) { const x = x0 + (x1 - x0) * j / 4; row.push([x, surf.topY(z, x) + (lift || 0.007), z]); }
      rows.push(row);
    }
    return mesh(L.grid(rows), mat, p, 0, 0, 0, false);
  };
  // thin dark gap line along points on a surface
  P.line = (p, mat, pts, r) => {
    const c = new T.CatmullRomCurve3(pts.map(q => new T.Vector3(...q)), false, 'catmullrom', 0.05);
    return mesh(new T.TubeGeometry(c, pts.length * 5, r || 0.007, 5), mat, p, 0, 0, 0, false);
  };
  // curved wheel arch cover: from the inner to the outer x, above a wheel at (z, y)
  P.fender = (p, mat, side, z, y, r, xIn, xOut, from, to) => {
    const sec = [[xIn, 0], [xIn, 0.035], [(xIn + xOut) / 2, 0.07], [xOut - 0.03, 0.055], [xOut, 0.01], [xOut - 0.02, -0.025], [xIn, 0]];
    const rows = [], n = 18, a0 = from === undefined ? 0.12 : from, a1 = to === undefined ? PI - 0.12 : to;
    for (let i = 0; i <= n; i++) {
      const a = a0 + (a1 - a0) * i / n;
      const row = sec.map(([x, h]) => [side * x, y + Math.sin(a) * (r + h), z - Math.cos(a) * (r + h)]);
      rows.push(side > 0 ? row : row.reverse());
    }
    const m = mesh(L.grid(rows), mat, p);
    m.material.side = T.DoubleSide;
    return m;
  };

  // ---------- wheels ----------
  const RIM_COLORS = { black: 0x15161a, gold: 0xd9a93a, red: 0xc61f1f, cyan: 0x24d6d0, white: 0xeef1f5, bronze: 0x9a6a2e, purple: 0x6b2fd6 };
  const STOCK_RIMS = { coupe: 'five', buggy: 'beadlock', truck: 'steel', wedge: 'twin', jet: 'dish', jeep: 'beadlock', hotrod: 'wire', rover: 'steel', dragster: 'blade' };
  const OFFROAD = { truck: 1, buggy: 1, jeep: 1, rover: 1 };

  // small shared data textures (made once, never disposed with a car)
  const dataTex = (w, h, draw) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c); t.wrapS = T.RepeatWrapping; t.anisotropy = 4;
    return t;
  };
  let treadTex = null, discTex = null;
  // tyre: red = height for bump (tread sipes, sidewall rings), green = roughness. v: 0-.28 and .72-1 sidewalls, .3-.7 tread
  function tyreTexture() {
    if (treadTex) return treadTex;
    treadTex = dataTex(256, 256, (x, w, h) => {
      x.fillStyle = 'rgb(128,190,0)'; x.fillRect(0, 0, w, h);
      for (const v of [0.045, 0.2, 0.8, 0.955]) { x.fillStyle = 'rgb(175,150,0)'; x.fillRect(0, v * h - 2, w, 4); }
      for (const [v0, v1] of [[0.23, 0.27], [0.73, 0.77]]) { x.fillStyle = 'rgb(110,200,0)'; x.fillRect(0, v0 * h, w, (v1 - v0) * h); }
      x.fillStyle = 'rgb(210,235,0)'; x.fillRect(0, 0.29 * h, w, 0.42 * h);
      x.strokeStyle = 'rgb(40,245,0)'; x.lineWidth = 3;
      for (let i = 0; i < 8; i++) for (const s of [-1, 1]) {       // angled sipes running out from the centre rib
        const u = (i + 0.5) / 8 * w;
        x.beginPath(); x.moveTo(u, h * (0.5 + s * 0.05)); x.lineTo(u + 9, h * (0.5 + s * 0.15)); x.lineTo(u + 24, h * (0.5 + s * 0.22)); x.stroke();
      }
    });
    treadTex.repeat.set(6, 1);
    return treadTex;
  }
  // brake disc face: machined steel with cross-drilling and a dark hat
  function discTexture() {
    if (discTex) return discTex;
    discTex = M.canvasTexture(128, 128, (x) => {
      x.fillStyle = '#b9bec4'; x.fillRect(0, 0, 128, 128);
      for (let r = 62; r > 30; r -= 2) { x.strokeStyle = r % 4 ? 'rgba(255,255,255,.12)' : 'rgba(0,0,0,.10)'; x.lineWidth = 1; x.beginPath(); x.arc(64, 64, r, 0, PI * 2); x.stroke(); }
      x.fillStyle = '#26292d';
      for (let i = 0; i < 36; i++) {
        const a = i / 36 * PI * 2, r = [40, 47, 54][i % 3];
        x.beginPath(); x.arc(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 2.1, 0, PI * 2); x.fill();
      }
      x.fillStyle = '#3c4046'; x.beginPath(); x.arc(64, 64, 32, 0, PI * 2); x.fill();
    });
    return discTex;
  }
  // lathe around the wheel axis (x); pts are [radius, x]
  const lathe = (pts, seg) => {
    const g = new T.LatheGeometry(pts.map(([r, a]) => new T.Vector2(r, a)), seg || 40);
    g.rotateZ(-PI / 2);
    return g;
  };
  function rimMaterial(color, black, design) {
    if (black) return new T.MeshPhysicalMaterial({ color, roughness: 0.42, metalness: 0.5, clearcoat: 1, clearcoatRoughness: 0.07 });
    const steel = design === 'steel' || design === 'beadlock';
    return new T.MeshPhysicalMaterial({ color, roughness: steel ? 0.42 : 0.24, metalness: steel ? 0.8 : 1, clearcoat: steel ? 0.3 : 0.6, clearcoatRoughness: 0.1 });
  }

  let blockA = null;
  P.wheel = function (def, up, style, front, side, mats) {
    const geom = def.geom, kind = def.base || def.style, g = new T.Group(), spin = new T.Group(); g.add(spin);
    const R = geom.r, wide = { truck: 1.45, buggy: 1.2, jeep: 1.35, rover: 1.25 }[kind] || (kind === 'hotrod' && !front ? 1.45 : 1) * (kind === 'dragster' ? (front ? 0.8 : 1.7) : 1);
    const w = (0.34 + up.wheels * 0.022) * wide, off = !!OFFROAD[kind];
    const Rr = R * (off ? 0.58 : kind === 'wedge' ? 0.74 : 0.67), h = R - Rr;

    // ---- tyre: bead, bulging sidewall, rounded shoulder, grooved tread ----
    const top = off ? R - 0.035 : R;
    const half = [[Rr - 0.015, -0.4], [Rr + 0.004, -0.455], [Rr + h * 0.14, -0.495], [Rr + h * 0.32, -0.517], [Rr + h * 0.5, -0.525], [Rr + h * 0.68, -0.517],
      [top - h * 0.17, -0.49], [top - h * 0.075, -0.458], [top - h * 0.02, -0.42], [top, -0.38]];
    const tread = off ? [] : [-0.17, 0.17].flatMap(c => [[R, c - 0.032], [R - 0.022, c - 0.022], [R - 0.022, c + 0.022], [R, c + 0.032]]);
    const prof = half.concat(tread, half.slice().reverse().map(([r, a]) => [r, -a])).map(([r, a]) => [Math.min(r, top), a * w]);
    const tv = prof.map(([, a], j) => j < half.length ? j / (half.length - 1) * 0.28 : j >= prof.length - half.length ? 1 - (prof.length - 1 - j) / (half.length - 1) * 0.28 : 0.5 + a / (0.38 * w) * 0.2);
    const tyreGeo = new T.LatheGeometry(prof.map(([r, a]) => new T.Vector2(r, a)), 48), uv = tyreGeo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, tv[i % prof.length]);
    tyreGeo.rotateZ(-PI / 2);
    if (!mats.tread) mats.tread = new T.MeshStandardMaterial({ color: mats.tyre.color, roughness: 1, metalness: 0, bumpMap: tyreTexture(), bumpScale: 1.2, roughnessMap: tyreTexture() });
    mesh(tyreGeo, mats.tread, spin);
    if (off) for (let i = 0; i < 22; i++) for (const s of [-1, 1]) {                 // chunky tread blocks with stepped shoulders
      const a = (i + (s > 0 ? 0.5 : 0)) / 22 * PI * 2;
      // plain boxes (12 triangles each): bevelled blocks cost ~13k triangles per wheel
      mesh(blockA || (blockA = new T.BoxGeometry(1, 1, 1)), mats.tyre, spin, s * w * 0.23, Math.cos(a) * (R - 0.03), Math.sin(a) * (R - 0.03), false).scale.set(w * 0.46, 0.06, R * 0.16);
      spin.children[spin.children.length - 1].rotation.x = a;
      if (i % 2 === 0) { const q = mesh(blockA, mats.tyre, spin, s * w * 0.47, Math.cos(a) * (R - 0.06), Math.sin(a) * (R - 0.06), false); q.scale.set(w * 0.12, 0.05, R * 0.12); q.rotation.x = a; }
    }

    // ---- rim, built facing +x and turned round for the left side ----
    const o = new T.Group(); o.rotation.y = side > 0 ? 0 : PI; spin.add(o);
    const design = style.rims === 'stock' ? STOCK_RIMS[kind] : style.rims;
    let color = RIM_COLORS[style.rimColor];
    if (color === undefined) color = up.wheels >= 5 ? 0x35e0d0 : up.wheels >= 3 ? 0xd9b34a :
      design === 'wire' ? 0xe8edf3 : design === 'beadlock' || design === 'steel' ? 0x9097a1 : 0xc3cad3;
    if (!mats.rim) mats.rim = rimMaterial(color, style.rimColor === 'black', design);
    if (!mats.barrel) mats.barrel = std(0x3a3e44, 0.5, 0.75, { side: T.BackSide });
    if (!mats.disc) mats.disc = std(0xffffff, 0.36, 0.85, { map: discTexture() });
    const rim = mats.rim, fx = w * 0.43, ri = Rr - 0.034;
    // lip: a solid ring with a flat polished face and a rolled outer edge
    mesh(lathe([[ri, fx - 0.03], [Rr + 0.012, fx - 0.03], [Rr + 0.017, fx - 0.008], [Rr + 0.01, fx + 0.004], [Rr - 0.016, fx + 0.004], [ri + 0.002, fx - 0.006], [ri, fx - 0.03]], 48), rim, o, 0, 0, 0, false);
    const barrel = new T.CylinderGeometry(ri, ri, w * 0.72, 32, 1, true); barrel.rotateZ(PI / 2);
    mesh(barrel, mats.barrel, o, fx - 0.03 - w * 0.36, 0, 0, false);
    cyl(o, mats.well, ri, 0.02, fx - w * 0.74, 0, 0, 'x', false, undefined, 32);             // closes the back
    // brake disc and its hat spin with the wheel
    cyl(o, mats.disc, Rr * 0.8, 0.028, fx - 0.155, 0, 0, 'x', false, undefined, 36);
    cyl(o, mats.steel, Rr * 0.4, 0.07, fx - 0.12, 0, 0, 'x', false, undefined, 24);
    tube(o, mats.chrome, [fx - 0.03, ri + 0.004, 0.03], [fx + 0.002, ri - 0.012, 0.03], 0.006);   // valve stem

    // spokes are drawn flat in (sideways, radial), stood up facing outwards, then dished so the hub sits deeper than the lip
    const e = Rr - 0.02, hub = Rr * 0.28;
    let dishK = { five: 0.05, twin: 0.045, mesh: 0.035, blade: 0.04 }[design] || 0;
    const spoke = (pts, angle, depth, inset, mat) => {
      const s = new T.Shape();
      pts.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y));
      const geo = new T.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.007, bevelOffset: -0.007, bevelSegments: 2 });
      geo.translate(0, 0, -depth / 2); geo.rotateY(PI / 2); geo.rotateX(angle);
      if (dishK) {
        const p = geo.attributes.position, n = geo.attributes.normal;
        for (let i = 0; i < p.count; i++) {
          const y = p.getY(i), z = p.getZ(i), r = Math.hypot(y, z) || 1e-4;
          if (r >= e) continue;
          p.setX(i, p.getX(i) - dishK * (1 - r / e));
          const k = dishK / e, nx = n.getX(i), v = new T.Vector3(nx, n.getY(i) - k * y / r * nx, n.getZ(i) - k * z / r * nx).normalize();
          n.setXYZ(i, v.x, v.y, v.z);
        }
      }
      mesh(geo, mat || rim, o, fx - (inset || 0.035), 0, 0, false);
    };
    const ring = (n, fn) => { for (let i = 0; i < n; i++) fn(i / n * PI * 2); };
    if (design === 'five') ring(5, a => {
      spoke([[-hub * 0.45, hub * 0.5], [hub * 0.45, hub * 0.5], [Rr * 0.24, e], [Rr * 0.07, e], [0, Rr * 0.55], [-Rr * 0.07, e], [-Rr * 0.24, e]], a, 0.05);
    });
    else if (design === 'twin') ring(6, a => {
      for (const s of [-1, 1]) spoke([[s * 0.018, hub * 0.6], [s * 0.05, hub * 0.6], [s * Rr * 0.2, e], [s * Rr * 0.11, e]], a, 0.045);
    });
    else if (design === 'mesh') ring(10, a => {
      for (const s of [-1, 1]) spoke([[-0.012, hub * 0.7], [0.012, hub * 0.7], [s * Rr * 0.34 + 0.012, e * 0.96], [s * Rr * 0.34 - 0.012, e * 0.96]], a, 0.03, 0.045 + s * 0.008);
    });
    else if (design === 'blade') ring(11, a => {
      spoke([[-0.02, hub * 0.7], [0.03, hub * 0.7], [Rr * 0.28, Rr * 0.62], [Rr * 0.24, e * 0.98], [Rr * 0.1, e], [Rr * 0.08, Rr * 0.62]], a, 0.035, 0.04);
    });
    else if (design === 'wire') {
      ring(24, a => spoke([[-0.005, hub * 0.6], [0.005, hub * 0.6], [Rr * 0.12 + 0.005, e], [Rr * 0.12 - 0.005, e]], a, 0.01, 0.05));
      ring(24, a => spoke([[-0.005, hub * 0.6], [0.005, hub * 0.6], [-Rr * 0.12 + 0.005, e], [-Rr * 0.12 - 0.005, e]], a, 0.01, 0.03));
    } else {                                            // dish, steel and beadlock: a pressed or drilled disc
      const dish = design === 'dish', outer = dish ? Rr * 0.66 : e, holes = dish ? 8 : design === 'steel' ? 8 : 6;
      const s = new T.Shape(); s.absarc(0, 0, outer, 0, PI * 2);
      ring(holes, a => { const q = new T.Path(); q.absarc(Math.cos(a) * outer * 0.66, Math.sin(a) * outer * 0.66, outer * (design === 'beadlock' ? 0.22 : 0.17), 0, PI * 2, true); s.holes.push(q); });
      const geo = new T.ExtrudeGeometry(s, { depth: 0.035, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelOffset: -0.012, bevelSegments: 2, curveSegments: 12 });
      geo.translate(0, 0, -0.018); geo.rotateY(PI / 2);
      mesh(geo, rim, o, fx - (dish ? 0.1 : 0.05), 0, 0, false);
      if (dish) {                                       // deep polished lip
        const cone = new T.CylinderGeometry(Rr * 0.97, Rr * 0.66, 0.1, 40, 1, true); cone.rotateZ(-PI / 2);
        mesh(cone, mats.dish || (mats.dish = std(0xe8edf3, 0.1, 1, { side: T.DoubleSide })), o, fx - 0.05);
      }
      if (design === 'beadlock') ring(16, a => cyl(o, mats.chrome, 0.014, 0.03, fx + 0.006, Math.cos(a) * (Rr - 0.014), Math.sin(a) * (Rr - 0.014), 'x', false, undefined, 6));
      dishK = dish ? 0.06 : 0.02;
    }
    // hub: domed boss, five lug nuts on their seats and a centre cap
    const hx = fx - 0.035 - dishK * 0.85;
    mesh(lathe([[hub * 0.9, hx - 0.05], [hub * 0.9, hx - 0.004], [hub * 0.78, hx + 0.012], [hub * 0.45, hx + 0.02], [0.001, hx + 0.021]], 28), rim, o);
    const nuts = design === 'steel' || design === 'beadlock' ? 6 : 5;
    if (design === 'wire') {                            // knock-off spinner
      cyl(o, mats.chrome, hub * 0.42, 0.05, hx + 0.03, 0, 0, 'x', false, undefined, 8);
      for (const s of [-1, 1]) rbox(o, mats.chrome, 0.02, 0.025, hub * 1.5, hx + 0.045, 0, s * hub * 0.45, 0.008).rotation.x = s * 0.3;
    } else {
      ring(nuts, a => {
        const y = Math.cos(a + 0.3) * hub * 0.6, z = Math.sin(a + 0.3) * hub * 0.6;
        cyl(o, mats.well, 0.021, 0.012, hx + 0.014, y, z, 'x', false, undefined, 12);
        cyl(o, mats.chrome, 0.0145, 0.03, hx + 0.028, y, z, 'x', false, undefined, 6);
      });
      cyl(o, mats.trim, hub * 0.34, 0.018, hx + 0.024, 0, 0, 'x', false, undefined, 20);
      const capRing = new T.TorusGeometry(hub * 0.34, 0.005, 6, 24); capRing.rotateY(PI / 2); mesh(capRing, mats.chrome, o, hx + 0.033, 0, 0, false);
    }

    // brake caliper straddles the disc and does not spin
    const c = new T.Group(); c.rotation.y = side > 0 ? 0 : PI; g.add(c);
    const at = front ? 0.55 : PI - 0.55, mid = side > 0 ? at : PI - at, span = front ? 0.5 : 0.38, co = Rr * 0.86, cin = Rr * 0.52;
    const cs = new T.Shape();
    for (let i = 0; i <= 8; i++) { const a = mid - span + 2 * span * i / 8; i ? cs.lineTo(-Math.cos(a) * co, Math.sin(a) * co) : cs.moveTo(-Math.cos(a) * co, Math.sin(a) * co); }
    for (let i = 8; i >= 0; i--) { const a = mid - span * 0.8 + 1.6 * span * i / 8; cs.lineTo(-Math.cos(a) * cin, Math.sin(a) * cin); }
    const cg = new T.ExtrudeGeometry(cs, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelOffset: -0.012, bevelSegments: 2, curveSegments: 4 });
    cg.translate(0, 0, -0.03); cg.rotateY(PI / 2);
    mesh(cg, mats.caliper, c, fx - 0.15, 0, 0, false);
    g.userData.spin = spin; g.userData.width = w;
    return g;
  };

  // ---------- visual parts ----------
  // deck: {z: tail of the car, w: half width, topY(z, x)}
  P.wing = function (p, kind, deck, mats, level) {
    const y = deck.topY(deck.z - 0.3, 0);
    if (kind === 'lip') {
      const rows = [], w = deck.w * 0.96, chord = deck.chord || 0.32;
      for (let i = 4; i >= 0; i--) {
        const t = i / 4, row = [];
        for (let j = 0; j <= 12; j++) {
          const x = -w + 2 * w * j / 12, z = deck.z - 0.02 - chord + chord * t;
          row.push([x, deck.topY(z, x * 0.95) + 0.006 + 0.13 * t * t, z + 0.03 * t * t]);
        }
        rows.push(row);
      }
      mats.paint.side = T.DoubleSide;
      mesh(L.grid(rows), mats.paint, p);
      P.line(p, mats.carbon, rows[0], 0.014);
      return;
    }
    const gt = kind === 'gt', drag = kind === 'drag', carbonWing = kind === 'light';
    const h = drag ? 0.6 : gt ? 0.42 : 0.18 + level * 0.05, w = drag ? 2.15 : gt ? 2.0 : Math.min(1.9, deck.w * 2.1);
    const z = deck.z - (drag ? 0.18 : 0.26), top = y + h;
    const foil = (dy, dz, chord, mat, tilt) => {
      const g = new T.Group(); g.position.set(0, top + dy, z + dz); g.rotation.x = -tilt; p.add(g);
      P.profile(g, mat, [[-chord / 2, 0], [-chord / 2, 0.05, -chord * 0.2, 0.055], [chord * 0.15, 0.05, chord / 2, 0.004], [chord * 0.1, -0.006, -chord * 0.3, -0.012], [-chord * 0.52, -0.016, -chord / 2, 0]], w, 0.006);
    };
    foil(0, 0, 0.46, mats.carbon, 0.1);
    if (drag) { foil(0.2, 0.17, 0.3, mats.paint, 0.35); foil(-0.24, -0.02, 0.28, mats.carbon, 0.12); }
    for (const s of [-1, 1]) {
      const x = s * Math.min(0.55, deck.w * 0.7), base = deck.topY(z - 0.1, x) - 0.02;
      P.profile(p, mats.carbon, [[z - 0.2, base], [z - 0.02, base], [z + 0.12, top - 0.02], [z + 0.02, top - 0.02]], 0.045, 0.012, x);
      const ex = s * (w / 2 + 0.015), tall = drag ? 0.52 : gt ? 0.28 : 0.2;
      P.profile(p, mats.paint, [[z - 0.28, top - tall * 0.45], [z + 0.2, top - tall * 0.55], [z + 0.32, top + tall * 0.55], [z - 0.16, top + tall * 0.35]], 0.04, 0.012, ex);
    }
    if (drag) tube(p, mats.chrome, [-w / 2 + 0.1, top + 0.1, z + 0.05], [w / 2 - 0.1, top + 0.1, z + 0.05], 0.016);
  };

  // hood: {z, topY(z, x)}
  P.hood = function (p, kind, hood, mats, level) {
    const z = hood.z, y = (dz, x) => hood.topY(z + dz, x || 0);
    if (kind === 'scoop') {
      const base = Math.min(y(-0.35), y(0.35)) - 0.03, rise = Math.max(y(-0.35), y(0), y(0.35)) - base;
      L.body(p, { keys: [[z - 0.4, base, base + rise + 0.07, 0.3, base + rise + 0.15, 0.24], [z - 0.05, base, base + rise + 0.08, 0.31, base + rise + 0.17, 0.23],
        [z + 0.5, base, base + 0.04, 0.2, base + rise + 0.03, 0.12]], round: [0.08, 0.1], crown: 0.025, inner: 0.1, flare: 0 }, mats.paint, mats.carbon);
      rbox(p, mats.carbon, 0.47, 0.085, 0.03, 0, base + rise + 0.075, z - 0.405, 0.025);
      for (const x of [-0.12, 0, 0.12]) rbox(p, mats.chrome, 0.012, 0.08, 0.012, x, base + rise + 0.075, z - 0.42, 0.004);
    } else if (kind === 'vents') {
      for (const s of [-1, 1]) {
        const x0 = s > 0 ? 0.17 : -0.47;
        P.topRibbon(p, mats.carbon, hood, z - 0.36, z + 0.34, x0, x0 + 0.3, 0.012);
        for (let i = 0; i < 5; i++) {
          const a = z - 0.28 + i * 0.14;
          const r = rbox(p, mats.paint, 0.27, 0.022, 0.075, x0 + 0.15, hood.topY(a, x0 + 0.15) + 0.04, a, 0.009); r.rotation.x = 0.45;
        }
        P.line(p, mats.chrome, [[x0, y(-0.36, x0) + 0.018, z - 0.36], [x0 + 0.3, y(-0.36, x0 + 0.3) + 0.018, z - 0.36], [x0 + 0.3, y(0.34, x0 + 0.3) + 0.018, z + 0.34], [x0, y(0.34, x0) + 0.018, z + 0.34], [x0, y(-0.36, x0) + 0.018, z - 0.36]], 0.012);
      }
    } else {                                           // supercharger poking through the hood
      const k = 0.72 + Math.min(level, 5) * 0.075, base = y(0) - 0.02;
      const g = new T.Group(); g.position.set(0, base, z); g.scale.setScalar(k); p.add(g);
      rbox(g, mats.carbon, 0.62, 0.08, 0.74, 0, 0.04, 0, 0.03);
      rbox(g, mats.steel, 0.4, 0.14, 0.6, 0, 0.14, 0, 0.05);
      rbox(g, mats.chrome, 0.46, 0.17, 0.52, 0, 0.28, 0, 0.08);
      for (let i = 0; i < 6; i++) rbox(g, mats.steel, 0.49, 0.026, 0.03, 0, 0.3, -0.2 + i * 0.08, 0.008);
      rbox(g, mats.accent, 0.44, 0.15, 0.3, 0, 0.45, -0.05, 0.06);
      for (const x of [-0.12, 0, 0.12]) { cyl(g, mats.chrome, 0.058, 0.07, x, 0.46, -0.22, 'z', true); cyl(g, mats.well, 0.048, 0.01, x, 0.46, -0.215, 'z'); }
      for (const [r, h] of [[0.1, 0.27], [0.065, 0.09]]) { cyl(g, mats.steel, r, 0.06, 0, h, -0.34, 'z'); cyl(g, mats.chrome, r * 0.35, 0.07, 0, h, -0.35, 'z'); }
      bar(g, mats.tyre, [[0, 0.372, -0.36], [0.1, 0.27, -0.36], [0.065, 0.08, -0.36], [-0.065, 0.08, -0.36], [-0.1, 0.27, -0.36], [0, 0.372, -0.36]], 0.012);
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) bar(g, mats.chrome, [[s * 0.2, 0.12, -0.22 + i * 0.15], [s * 0.34, 0.13, -0.2 + i * 0.15], [s * 0.38, -0.02, -0.14 + i * 0.15]], 0.035);
    }
  };

  // skirt: {z0, z1, x, y}
  P.skirts = function (p, kind, sk, mats) {
    const len = sk.z1 - sk.z0, zc = (sk.z0 + sk.z1) / 2, aero = kind === 'aero';
    for (const s of [-1, 1]) {
      const x = s * sk.x;
      rbox(p, mats.paint, 0.15, 0.15, len, x + s * 0.01, sk.y + 0.07, zc, 0.06);
      rbox(p, mats.carbon, aero ? 0.34 : 0.19, 0.035, len + (aero ? 0.08 : -0.06), x + s * (aero ? 0.07 : 0.04), sk.y - 0.012, zc, 0.012);
      if (aero) {
        for (const [dz, hgt] of [[len / 2 - 0.07, 0.24], [-len / 2 + 0.07, 0.15]])
          P.profile(p, mats.carbon, [[zc + dz - 0.12, sk.y], [zc + dz + 0.1, sk.y], [zc + dz + 0.14, sk.y + hgt], [zc + dz + 0.04, sk.y + hgt * 0.8]], 0.03, 0.008, x + s * 0.23);
        rbox(p, mats.accent, 0.012, 0.022, len * 0.7, x + s * 0.092, sk.y + 0.08, zc, 0.005);
      } else for (let i = 0; i < 3; i++) rbox(p, mats.carbon, 0.025, 0.06, 0.13, x + s * 0.085, sk.y + 0.065, sk.z1 - 0.18 - i * 0.2, 0.01);
    }
  };

  // front: {z, y, w}
  P.front = function (p, kind, f, mats) {
    const { z, y, w } = f;
    if (kind === 'splitter') {
      const s = new T.Shape(), x = w + 0.1;
      s.moveTo(-x, -0.3); s.lineTo(-x, 0.1); s.quadraticCurveTo(-x * 0.85, 0.25, 0, 0.27); s.quadraticCurveTo(x * 0.85, 0.25, x, 0.1); s.lineTo(x, -0.3);
      const geo = new T.ExtrudeGeometry(s, { depth: 0.035, bevelEnabled: false, curveSegments: 14 }); geo.rotateX(-PI / 2);
      mesh(geo, mats.carbon, p, 0, y - 0.04, z);
      P.line(p, mats.accent, [[-x, y - 0.02, z - 0.1], [-x * 0.8, y - 0.02, z - 0.225], [0, y - 0.02, z - 0.275], [x * 0.8, y - 0.02, z - 0.225], [x, y - 0.02, z - 0.1]], 0.012);
      for (const d of [-1, 1]) {
        tube(p, mats.chrome, [d * w * 0.5, y - 0.02, z - 0.18], [d * w * 0.45, y + 0.2, z + 0.02], 0.012);
        for (const [dy, a] of [[0.12, 0.28], [0.27, 0.36]]) { const c = rbox(p, mats.carbon, 0.3, 0.022, 0.22, d * (w - 0.02), y + dy, z + 0.12, 0.01); c.rotation.set(-a, 0, -d * 0.3); }
        P.profile(p, mats.carbon, [[z - 0.14, y - 0.04], [z + 0.24, y - 0.04], [z + 0.24, y + 0.15], [z + 0.06, y + 0.12]], 0.025, 0.008, d * (x - 0.012));
      }
    } else {
      const a = w * 0.78, zf = z - 0.2;
      bar(p, mats.chrome, [[-a, y - 0.02, z + 0.15], [-a, y, zf + 0.02], [-a * 0.55, y + 0.38, zf], [a * 0.55, y + 0.38, zf], [a, y, zf + 0.02], [a, y - 0.02, z + 0.15]], 0.05, 0.05);
      bar(p, mats.chrome, [[-a * 0.88, y + 0.14, zf - 0.01], [0, y + 0.14, zf - 0.05], [a * 0.88, y + 0.14, zf - 0.01]], 0.035);
      for (const s of [-1, 1]) {
        tube(p, mats.chrome, [s * a * 0.3, y - 0.04, zf], [s * a * 0.3, y + 0.38, zf], 0.032);
        tube(p, mats.well, [s * a * 0.3, y - 0.02, zf], [s * a * 0.3, y - 0.02, z + 0.2], 0.04);
        cyl(p, mats.well, 0.085, 0.08, s * a * 0.6, y + 0.24, zf - 0.02, 'z');
        cyl(p, mats.head, 0.07, 0.02, s * a * 0.6, y + 0.24, zf - 0.065, 'z');
      }
    }
  };

  // tail: {z, y, w}
  P.diffuser = function (p, t, mats) {
    const { z, y, w } = t;
    const plate = rbox(p, mats.carbon, w * 1.7, 0.035, 0.55, 0, y + 0.02, z - 0.12, 0.012); plate.rotation.x = -0.3;
    for (let i = -3; i <= 3; i++) P.profile(p, mats.carbon, [[z - 0.36, y - 0.08], [z + 0.2, y + 0.02], [z + 0.2, y + 0.17], [z - 0.36, y]], 0.028, 0.008, i * w * 0.25);
    rbox(p, mats.accent, w * 1.6, 0.025, 0.025, 0, y + 0.18, z + 0.1, 0.008);
    rbox(p, mats.tail, 0.14, 0.08, 0.04, 0, y + 0.08, z + 0.19, 0.015);
  };

  // exhaust tip; returns where the flame starts
  P.exhaust = function (p, mats, x, y, z, r) {
    const tip = std(0xc7cfd8, 0.16, 1, { side: T.DoubleSide });
    cyl(p, tip, r, 0.4, x, y, z, 'z', true, r * 1.04);
    const ring = new T.TorusGeometry(r * 1.01, r * 0.12, 8, 24); mesh(ring, tip, p, x, y, z + 0.2);
    cyl(p, mats.well, r * 0.9, 0.02, x, y, z + 0.1, 'z');
    return new T.Vector3(x, y, z + 0.25);
  };

  // roof: {z, y}
  P.roof = function (p, kind, r, mats) {
    const { z, y } = r;
    if (kind === 'scoop') {
      L.body(p, { keys: [[z - 0.32, y - 0.04, y + 0.1, 0.24, y + 0.17, 0.18], [z + 0.1, y - 0.05, y + 0.08, 0.22, y + 0.15, 0.15], [z + 0.55, y - 0.1, y - 0.06, 0.1, y - 0.01, 0.06]],
        round: [0.07, 0.08], crown: 0.02, inner: 0.1, flare: 0 }, mats.paint, mats.carbon);
      rbox(p, mats.carbon, 0.36, 0.1, 0.03, 0, y + 0.07, z - 0.325, 0.03);
    } else {
      for (const s of [-1, 1]) tube(p, mats.carbon, [s * 0.5, y - 0.12, z], [s * 0.5, y + 0.09, z], 0.03);
      rbox(p, mats.carbon, 1.22, 0.15, 0.15, 0, y + 0.14, z, 0.05);
      for (let i = 0; i < 6; i++) {
        const x = -0.47 + i * 0.188;
        cyl(p, mats.chrome, 0.066, 0.03, x, y + 0.14, z - 0.075, 'z', true);
        cyl(p, mats.head, 0.055, 0.015, x, y + 0.14, z - 0.077, 'z');
      }
    }
  };

  // ---------- decals and underglow ----------
  function flameTexture() {
    return M.canvasTexture(512, 128, (x, w, h) => {
      const draw = (scale, colors) => {
        const grad = x.createLinearGradient(w, 0, w * (1 - scale), 0);
        colors.forEach((c, i) => grad.addColorStop(i / (colors.length - 1), c));
        x.fillStyle = grad; x.beginPath(); x.moveTo(w, h * 0.04);
        const tips = [[0.62, 0.14], [0.98, 0.36], [0.7, 0.57], [0.9, 0.8]];
        let prev = h * 0.04;
        tips.forEach(([len, at], i) => {
          const tx = w - w * len * scale, ty = h * at, next = h * (i < 3 ? (at + tips[i + 1][1]) / 2 : 0.96);
          x.bezierCurveTo(w - w * len * scale * 0.35, prev - h * 0.02, w - w * len * scale * 0.6, ty + h * 0.09, tx, ty - h * 0.03);
          x.bezierCurveTo(w - w * len * scale * 0.65, ty + h * 0.19, w - w * len * scale * 0.3, ty - h * 0.02, w - w * 0.2 * scale, next);
          prev = next;
        });
        x.lineTo(w, h * 0.96); x.closePath(); x.fill();
      };
      draw(1, ['#ff3b0a', '#ff6a00', '#d81c00']);
      draw(0.72, ['#ffd21a', '#ffa000', '#ff5a00']);
      draw(0.4, ['#fff6c0', '#ffe14a', '#ffb000']);
    });
  }
  function numberTexture(n) {
    return M.canvasTexture(256, 256, (x) => {
      x.fillStyle = '#f7f9fc'; x.beginPath(); x.arc(128, 128, 116, 0, PI * 2); x.fill();
      x.lineWidth = 12; x.strokeStyle = '#14161a'; x.stroke();
      x.fillStyle = '#14161a'; x.font = 'italic 900 140px "Barlow Condensed", "Arial Narrow", sans-serif';
      x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(n, 124, 138);
    });
  }
  // liveries painted along the whole side
  function liveryTexture(kind, paint) {
    const dark = new T.Color(paint || 0x333333).getHSL({}).l > 0.5;
    return M.canvasTexture(512, 128, (x, w, h) => {
      x.clearRect(0, 0, w, h);
      if (kind === 'swoosh') {
        for (const [c, o] of [['#ff5a1f', 0], ['#ffc43a', 18]]) { x.fillStyle = c; x.beginPath(); x.moveTo(w, h * 0.2 + o); x.bezierCurveTo(w * 0.6, h * 0.15 + o, w * 0.35, h * 0.95, 0, h * 0.7 + o * 0.4); x.lineTo(0, h * 0.84 + o * 0.4); x.bezierCurveTo(w * 0.4, h * 1.05, w * 0.62, h * 0.32 + o, w, h * 0.38 + o); x.closePath(); x.fill(); }
      } else if (kind === 'chequer') {
        const s = h / 4; for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? '#111317' : '#f4f6f8'; x.globalAlpha = 1 - i / 9; x.fillRect(w - (i + 1) * s, j * s, s, s); }
        x.globalAlpha = 1;
      } else if (kind === 'sponsor') {
        x.fillStyle = dark ? '#14161a' : '#f4f6f8'; x.fillRect(0, h * 0.56, w, h * 0.3);
        x.font = 'italic 900 46px "Barlow Condensed", "Arial Narrow", sans-serif'; x.textBaseline = 'middle';
        x.fillStyle = '#e8262d'; x.fillText('APEX', w * 0.08, h * 0.32);
        x.fillStyle = dark ? '#f4f6f8' : '#14161a'; x.font = '800 30px "Barlow Condensed", "Arial Narrow", sans-serif'; x.fillText('TURBO OIL  \u00b7  FASTLANE', w * 0.1, h * 0.72);
        x.fillStyle = '#ffcf2a'; x.fillRect(w * 0.62, h * 0.12, w * 0.3, h * 0.36); x.fillStyle = '#14161a'; x.font = 'italic 900 36px "Barlow Condensed", sans-serif'; x.fillText('VOLT', w * 0.67, h * 0.31);
      } else if (kind === 'camo') {
        let s = 3; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
        for (const c of ['#3c4a2e', '#6b6a48', '#232a1e', '#8a835a']) for (let i = 0; i < 22; i++) { x.fillStyle = c; x.beginPath(); const cx = r() * w, cy = r() * h; x.ellipse(cx, cy, 16 + r() * 40, 8 + r() * 18, r() * 3, 0, Math.PI * 2); x.fill(); }
      } else if (kind === 'twotone') {
        x.fillStyle = dark ? '#1a1c22' : '#e9edf2'; x.fillRect(0, h * 0.52, w, h * 0.48); x.fillStyle = '#ffb020'; x.fillRect(0, h * 0.5, w, h * 0.05);
      }
    });
  }
  const LIVERIES = ['swoosh', 'chequer', 'sponsor', 'camo', 'twotone'];
  const decalMat = map => new T.MeshStandardMaterial({ map, transparent: true, roughness: 0.3, metalness: 0.3, polygonOffset: true, polygonOffsetFactor: -2 });

  // at: {tops: [[surface, z0, z1]], side: {fn, z0, z1, y0, y1}}
  P.decals = function (p, kind, at, number, stripeColor, paint) {
    if (LIVERIES.includes(kind)) {
      const s = at.side, mat = decalMat(liveryTexture(kind, paint));
      for (const side of [-1, 1]) P.sidePatch(p, mat, s.fn, s.z0, s.z1, s.y0, s.y1, side, kind === 'sponsor');   // writing reads the right way on both sides
      return;
    }
    if (kind === 'stripes') {
      const mat = std(stripeColor, 0.3, 0.35);
      for (const [surf, z0, z1] of at.tops) for (const [a, b] of [[-0.27, -0.09], [0.09, 0.27]]) P.topRibbon(p, mat, surf, z0, z1, a, b);
      return;
    }
    const s = at.side, mat = decalMat(kind === 'flames' ? flameTexture() : numberTexture(number));
    for (const side of [-1, 1]) {
      if (kind === 'flames') P.sidePatch(p, mat, s.fn, s.z0, s.z1, s.y0, s.y1, side);
      else {
        const n = at.number || s, size = n.y1 - n.y0, zc = (n.z0 + n.z1) / 2;
        P.sidePatch(p, mat, s.fn, zc - size / 2, zc + size / 2, n.y0, n.y1, side, true);
      }
    }
  };

  P.neon = function (p, color, skirt, groundY) {
    const mat = G.Models.glow(color, 2.6);
    for (const s of [-1, 1]) rbox(p, mat, 0.05, 0.04, skirt.z1 - skirt.z0, s * (skirt.x - 0.06), skirt.y - 0.045, (skirt.z0 + skirt.z1) / 2, 0.015).castShadow = false;
    const tex = M.canvasTexture(128, 128, x => {
      const g = x.createRadialGradient(64, 64, 4, 64, 64, 64);
      g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(0.55, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    });
    const glow = mesh(new T.PlaneGeometry(4.2, 6.2), G.Models.glow(color, 2.2, { map: tex, transparent: true, depthWrite: false, blending: T.AdditiveBlending }), p, 0, groundY, 0, false);
    glow.rotation.x = -PI / 2; glow.renderOrder = 1;
  };
})(globalThis.G);
