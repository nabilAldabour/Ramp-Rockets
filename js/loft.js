// Smooth car surfaces. A body is described by a few cross-sections along its length;
// everything between them is interpolated, wheel arches are cut out, and the same
// description is used to place decals and parts exactly on the surface.
// Car coordinates: x sideways, y up, z backwards (the front of the car is at negative z).
(function (G) {
  const T = THREE;
  const L = G.Loft = {};
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  // Smooth, overshoot-free interpolation through rows [z, v1, v2, ...].
  L.curve = function (keys) {
    const n = keys.length, cols = keys[0].length - 1;
    const slopes = [];
    for (let c = 1; c <= cols; c++) {
      const d = [];
      for (let i = 0; i < n - 1; i++) d.push((keys[i + 1][c] - keys[i][c]) / (keys[i + 1][0] - keys[i][0]));
      slopes[c] = keys.map((k, i) => {
        if (i === 0) return d[0];
        if (i === n - 1) return d[n - 2];
        return d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i]);
      });
    }
    return z => {
      z = clamp(z, keys[0][0], keys[n - 1][0]);
      let i = 0;
      while (i < n - 2 && z > keys[i + 1][0]) i++;
      const a = keys[i], b = keys[i + 1], w = b[0] - a[0], t = (z - a[0]) / w, t2 = t * t, t3 = t2 * t;
      const out = [];
      for (let c = 1; c <= cols; c++)
        out.push((2 * t3 - 3 * t2 + 1) * a[c] + (t3 - 2 * t2 + t) * w * slopes[c][i] +
          (-2 * t3 + 3 * t2) * b[c] + (t3 - t2) * w * slopes[c][i + 1]);
      return out;
    };
  };

  // Catmull-Rom through 2D points; `sharp` (0..1) blends towards straight segments.
  function spline(p, steps, sharp) {
    const out = [];
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)];
      for (let s = 0; s < steps; s++) {
        const t = s / steps, t2 = t * t, t3 = t2 * t;
        out.push([0, 1].map(k => lerp(0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 +
          (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t3), lerp(b[k], c[k], t), sharp || 0)));
      }
    }
    out.push(p[p.length - 1].slice());
    return out;
  }

  // Surface through rows of [x, y, z] points. Faces point towards cross(column step, row step).
  function grid(rows, keep) {
    const nr = rows.length, nc = rows[0].length, pos = [], uv = [], idx = [];
    rows.forEach((r, i) => r.forEach((p, j) => { pos.push(p[0], p[1], p[2]); uv.push(i / (nr - 1), j / (nc - 1)); }));
    for (let i = 0; i < nr - 1; i++) for (let j = 0; j < nc - 1; j++) {
      const a = i * nc + j, b = a + nc;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    if (!keep) return g;
    // split into the quads for which keep(row, column) is true and the rest, sharing smooth normals
    return keep.map(test => {
      const part = [];
      for (let i = 0; i < nr - 1; i++) for (let j = 0; j < nc - 1; j++)
        if (test(i, j)) part.push(...idx.slice((i * (nc - 1) + j) * 6, (i * (nc - 1) + j) * 6 + 6));
      const p = g.clone(); p.setIndex(part); return p;
    });
  }
  L.grid = grid;

  function stations(z0, z1, extra, step) {
    const list = [];
    for (let i = 0, n = Math.ceil((z1 - z0) / step); i <= n; i++) list.push(lerp(z0, z1, i / n));
    list.push(...extra.filter(z => z > z0 && z < z1));
    list.sort((a, b) => a - b);
    return list.filter((z, i) => !i || z - list[i - 1] > 0.0015);
  }

  const mirrorX = p => [-p[0], p[1]];

  // interpolate along a polyline of [x, y] points: find the other coordinate where `key` equals v
  function along(list, key, v) {
    const o = 1 - key;
    for (let i = 0; i < list.length - 1; i++) {
      const a = list[i], b = list[i + 1];
      if ((v - a[key]) * (v - b[key]) <= 0 && a[key] !== b[key]) return lerp(a[o], b[o], (v - a[key]) / (b[key] - a[key]));
    }
    return Math.abs(v - list[0][key]) < Math.abs(v - list[list.length - 1][key]) ? list[0][o] : list[list.length - 1][o];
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
    G.Models.mesh(g, mat, parent);
  }

  // spec: keys [z, bottom, waistHeight, halfWidth, deckHeight, deckHalfWidth], front to back.
  //   arches [{z, y, r}], flare (fender bulge), inner (wheel-well half width),
  //   round [front, back] plan-view corner radius, crown, sharp (boxy 0..1)
  L.body = function (parent, spec, paint, under) {
    const f = L.curve(spec.keys), z0 = spec.keys[0][0], z1 = spec.keys[spec.keys.length - 1][0];
    const arches = spec.arches || [], flare = spec.flare === undefined ? 0.06 : spec.flare;
    const [rf, rr] = spec.round || [0.2, 0.15], crown = spec.crown === undefined ? 0.05 : spec.crown;

    function section(z) {
      let [yb, ys, w, yd, wd, cr] = f(z);
      if (cr === undefined) cr = crown;
      for (const [r, d] of [[rf, z - z0], [rr, z1 - z]]) {
        if (!r || d >= r) continue;
        const cut = r - Math.sqrt(Math.max(0, r * r - (r - d) * (r - d)));
        w = Math.max(0.03, w - cut); wd = Math.max(0.02, wd - cut);
      }
      let ya = yb, bulge = 0;
      for (const a of arches) {
        const dz = Math.abs(z - a.z);
        if (dz < a.r) ya = Math.max(ya, a.y + Math.sqrt(a.r * a.r - dz * dz));
        const u = dz / (a.r * 1.45);
        if (u < 1) bulge = Math.max(bulge, (1 - u * u) * (1 - u * u));
      }
      w += flare * bulge; wd += flare * bulge * 0.6;
      yd = Math.max(yd, ya + 0.11);
      ys = clamp(ys, ya + 0.04, yd - 0.05);
      const side = spline([[w * 0.945, ya], [w * 0.995, lerp(ya, ys, 0.45)], [w, ys], [lerp(w, wd, 0.2), lerp(ys, yd, 0.68)], [wd, yd]], 4, spec.sharp);
      const half = [[0, yd + cr], [wd * 0.42, yd + cr * 0.9], [wd * 0.78, yd + cr * 0.55], [wd, yd]];
      const top = spline(half.slice(1).reverse().map(mirrorX).concat(half), 3, spec.sharp);
      const xi = Math.min(spec.inner || 0.75, w * 0.9);
      const floor = [[-w * 0.945, ya], [-xi, ya], [-xi, yb], [xi, yb], [xi, ya], [w * 0.945, ya]];
      return { side, top, floor, ya, yb, yd, w, wd };
    }

    const edges = [];
    for (const a of arches) for (let i = 0; i <= 16; i++) edges.push(a.z - a.r * Math.cos(Math.PI * i / 16));
    for (const a of arches) edges.push(a.z - a.r - 0.004, a.z - a.r + 0.004, a.z + a.r - 0.004, a.z + a.r + 0.004);
    for (let i = 0; i <= 6; i++) {
      const c = 1 - Math.cos(Math.PI / 2 * i / 6);
      edges.push(z0 + rf * c, z1 - rr * c);
    }
    const zs = stations(z0, z1, edges, 0.09), S = zs.map(section);
    const at = (z, list) => list.map(p => [p[0], p[1], z]);
    const mesh = G.Models.mesh;
    mesh(grid(zs.map((z, i) => at(z, S[i].side))), paint, parent);                                 // right
    mesh(grid(zs.map((z, i) => at(z, S[i].side.map(mirrorX).reverse()))), paint, parent);          // left
    // top: columns run left to right
    mesh(grid(zs.map((z, i) => at(z, S[i].top)).reverse()), paint, parent);
    for (let k = 0; k < 5; k++)                                                                    // underside, flat shaded
      mesh(grid(zs.map((z, i) => at(z, [S[i].floor[k], S[i].floor[k + 1]]))), under, parent);
    for (const [i, front] of [[0, true], [zs.length - 1, false]]) {
      const s = S[i];
      cap(parent, paint, s.side.concat(s.top.slice().reverse(), s.side.map(mirrorX).reverse()), zs[i], front);
      cap(parent, under, s.floor, zs[i], front);
    }

    return {
      z0, z1, section,
      sideX: (z, y) => along(section(z).side, 1, y),       // surface half-width at height y
      topY: (z, x) => along(section(z).top, 0, x)          // surface height at sideways position x
    };
  };

  // Greenhouse on top of a body.
  // spec: roof [[z, height]], base / top half widths, glassTop (all glass) or paintRoof [z, z],
  //   pillar [z, z] (dark centre pillar), solid z (side is painted behind this), crown
  L.cabin = function (parent, body, spec, mats) {
    const f = L.curve(spec.roof), z0 = spec.roof[0][0], z1 = spec.roof[spec.roof.length - 1][0];
    const crown = spec.crown === undefined ? 0.04 : spec.crown;
    const tallest = Math.max(...spec.roof.map(k => k[1])) - body.topY((z0 + z1) / 2, spec.base);
    function section(z) {
      const belt = body.topY(z, spec.base) - 0.015, top = Math.max(f(z)[0], belt + 0.004);
      const rise = clamp((top - belt) / tallest, 0, 1);
      const bw = Math.min(spec.base, body.section(z).wd);
      const ex = lerp(bw, spec.top, rise), ey = top - 0.03 * rise;
      const side = spline([[bw, belt], [lerp(bw, ex, 0.4) + 0.025 * rise, lerp(belt, ey, 0.5)], [ex, ey]], 4, spec.sharp);
      const half = [[0, top + crown * rise], [ex * 0.55, top + crown * 0.75 * rise], [ex, ey]];
      const roof = spline(half.slice(1).reverse().map(mirrorX).concat(half), 4, spec.sharp);
      return { side, roof, belt, ex, ey, bw, top };
    }
    const marks = [].concat(spec.paintRoof || [], spec.pillar || [], spec.solid === undefined ? [] : [spec.solid]);
    const zs = stations(z0, z1, marks, 0.1), S = zs.map(section);
    const at = (z, list) => list.map(p => [p[0], p[1], z]);
    const mid = i => (zs[i] + zs[i + 1]) / 2;
    const within = (z, r) => !!r && z > r[0] && z < r[1];
    const painted = z => spec.solid !== undefined && z > spec.solid;
    const mesh = G.Models.mesh;
    const glaze = (geo) => { const m = mesh(geo, mats.glass, parent, 0, 0, 0, false); m.renderOrder = 2; return m; };
    for (const dir of [1, -1]) {
      const rows = zs.map((z, i) => at(z, dir > 0 ? S[i].side : S[i].side.map(mirrorX).reverse()));
      const [pane, dark, body_] = grid(rows, [
        i => !painted(mid(i)) && !within(mid(i), spec.pillar), i => !painted(mid(i)) && within(mid(i), spec.pillar), i => painted(mid(i))]);
      glaze(pane); mesh(dark, mats.trim, parent); mesh(body_, mats.paint, parent);
    }
    const rows = zs.map((z, i) => at(z, S[i].roof)).reverse();
    const n = zs.length;
    const [shell, glass] = grid(rows, [i => within(mid(n - 2 - i), spec.paintRoof), i => !within(mid(n - 2 - i), spec.paintRoof)]);
    mesh(shell, mats.paint, parent); glaze(glass);
    // pillars and trim follow the edges
    const line = (pts, r, mat) => mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), Math.max(8, pts.length * 2), r, 7), mat, parent);
    const every = (fn) => zs.filter((z, i) => i % 2 === 0 || i === n - 1).map(z => fn(section(z), z));
    for (const s of [1, -1]) {
      line(every((c, z) => new T.Vector3(s * c.ex, c.ey, z)), spec.frame || 0.032, mats.paint);
      line(every((c, z) => new T.Vector3(s * (c.bw + 0.004), c.belt + 0.012, z)), 0.017, mats.trim);
    }
    for (const z of (spec.paintRoof || []).concat([z0 + 0.03, z1 - 0.03])) {
      const c = section(z);
      line(c.roof.filter((p, i) => i % 2 === 0).map(p => new T.Vector3(p[0], p[1] + 0.003, z)), 0.018, mats.trim);
    }
    return {
      z0, z1, section,
      topY: (z, x) => along(section(z).roof, 0, x || 0)
    };
  };

  // Joins all still meshes below `root` that share a material, to keep draw calls low.
  L.merge = function (root) {
    root.updateMatrixWorld(true);
    const back = new T.Matrix4().copy(root.matrixWorld).invert(), groups = new Map(), old = [];
    root.traverse(o => {
      if (!o.isMesh) return;
      old.push(o);
      let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      g.applyMatrix4(new T.Matrix4().multiplyMatrices(back, o.matrixWorld));
      const key = o.material.uuid;
      if (!groups.has(key)) groups.set(key, { mat: o.material, shadow: o.castShadow, order: o.renderOrder, parts: [] });
      groups.get(key).parts.push(g);
    });
    old.forEach(o => { o.geometry.dispose(); o.parent.remove(o); });
    for (const { mat, shadow, order, parts } of groups.values()) {
      if (!parts.some(p => p.attributes.position.count)) continue;
      const geo = new T.BufferGeometry();
      for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]]) {
        const total = parts.reduce((a, p) => a + p.attributes.position.count, 0), data = new Float32Array(total * size);
        let at = 0;
        for (const p of parts) {
          if (p.attributes[name]) data.set(p.attributes[name].array, at);
          at += p.attributes.position.count * size;
        }
        geo.setAttribute(name, new T.BufferAttribute(data, size));
      }
      parts.forEach(p => p.dispose());
      const m = new T.Mesh(geo, mat); m.castShadow = shadow; m.renderOrder = order;
      root.add(m);
    }
  };
})(globalThis.G);
