// Surface detail made in the browser: tiling noise, speckle for painted things, and rough shapes for rocks
// and mountains.
(function (G) {
  const T = THREE;
  const S = G.Surfaces = {};

  // a repeatable random stream, so a level looks the same every visit
  const random = seed => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  // Tiling value noise on an n x n grid. cells: features across the picture. Result is about 0..1.
  S.noise = function (n, cells, octaves, seed, gain) {
    const out = new Float32Array(n * n), rnd = random(seed || 1), fall = gain || 0.5;
    let amp = 1, total = 0;
    for (let o = 0; o < (octaves || 1); o++, cells *= 2, amp *= fall) {
      const c = Math.min(n, cells), grid = Float32Array.from({ length: c * c }, rnd);
      const at = new Int32Array(n), next = new Int32Array(n), mix = new Float32Array(n);
      for (let i = 0; i < n; i++) { const p = i / n * c, k = p | 0, f = p - k; at[i] = k; next[i] = (k + 1) % c; mix[i] = f * f * (3 - 2 * f); }
      for (let y = 0; y < n; y++) {
        const a = at[y] * c, b = next[y] * c, fy = mix[y];
        for (let x = 0; x < n; x++) {
          const top = grid[a + at[x]] + (grid[a + next[x]] - grid[a + at[x]]) * mix[x];
          const low = grid[b + at[x]] + (grid[b + next[x]] - grid[b + at[x]]) * mix[x];
          out[y * n + x] += (top + (low - top) * fy) * amp;
        }
      }
      total += amp;
    }
    for (let i = 0; i < out.length; i++) out[i] /= total;
    return out;
  };

  const finish = t => { t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = S.anisotropy || 8; t.needsUpdate = true; return t; };
  const dataTexture = (n, data) => {
    const t = new T.DataTexture(data, n, n, T.RGBAFormat);
    t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter;
    return finish(t);
  };

  // relief: a height field turned into a normal map
  S.normalMap = function (n, h, strength) {
    const d = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++) {
      const up = ((y + 1) % n) * n, down = ((y + n - 1) % n) * n, row = y * n;
      for (let x = 0; x < n; x++) {
        const dx = (h[row + (x + 1) % n] - h[row + (x + n - 1) % n]) * strength, dy = (h[up + x] - h[down + x]) * strength;
        const l = 127.5 / Math.sqrt(dx * dx + dy * dy + 1), i = (row + x) * 4;
        d[i] = 127.5 - dx * l; d[i + 1] = 127.5 - dy * l; d[i + 2] = 127.5 + l; d[i + 3] = 255;
      }
    }
    return dataTexture(n, d);
  };
  const grey = (n, values) => {
    const d = new Uint8Array(n * n * 4);
    for (let i = 0; i < n * n; i++) { const v = Math.max(0, Math.min(1, values[i])) * 255; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
    return dataTexture(n, d);
  };

  // fine speckle and relief shared by painted surfaces: hills, ramps and walls
  let detail = null;
  S.detail = function () {
    if (detail) return detail;
    const n = 256, fine = S.noise(n, 64, 3, 91, 0.65), soft = S.noise(n, 8, 4, 92), h = new Float32Array(n * n), c = new Float32Array(n * n);
    for (let i = 0; i < h.length; i++) { h[i] = fine[i] * 0.55 + soft[i] * 0.6; c[i] = 0.9 + (fine[i] - 0.5) * 0.34 + (soft[i] - 0.5) * 0.3; }
    const map = grey(n, c); map.colorSpace = T.SRGBColorSpace;
    return (detail = { map, normalMap: S.normalMap(n, h, 2.2) });
  };
  // a copy for materials that are disposed with their level
  S.detailSet = function () { const d = S.detail(); const map = d.map.clone(), normalMap = d.normalMap.clone(); map.needsUpdate = normalMap.needsUpdate = true; return { map, normalMap }; };

  // two independent soft noise fields, for clouds and large-scale variation
  let clouds = null;
  S.clouds = function () {
    if (clouds) return clouds;
    const n = 512, a = S.noise(n, 6, 6, 41, 0.55), b = S.noise(n, 16, 5, 43, 0.58), d = new Uint8Array(n * n * 4);
    for (let i = 0; i < n * n; i++) { d[i * 4] = Math.max(0, Math.min(255, (a[i] - 0.5) * 1.7 * 255 + 128)); d[i * 4 + 1] = Math.max(0, Math.min(255, (b[i] - 0.5) * 1.8 * 255 + 128)); d[i * 4 + 3] = 255; }
    return (clouds = dataTexture(n, d));
  };

  // smooth 3D noise for shaping meshes
  const hash = (x, y, z) => { const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return v - Math.floor(v); };
  function lumpy(x, y, z) {
    const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), f = v => v * v * (3 - 2 * v);
    const fx = f(x - ix), fy = f(y - iy), fz = f(z - iz), l = (a, b, t) => a + (b - a) * t;
    const plane = dz => l(l(hash(ix, iy, iz + dz), hash(ix + 1, iy, iz + dz), fx), l(hash(ix, iy + 1, iz + dz), hash(ix + 1, iy + 1, iz + dz), fx), fy);
    return l(plane(0), plane(1), fz);
  }
  const fbm = (x, y, z) => lumpy(x, y, z) * 0.57 + lumpy(x * 2.1, y * 2.1, z * 2.1) * 0.29 + lumpy(x * 4.3, y * 4.3, z * 4.3) * 0.14;

  // pushes every point in or out by the noise field (points that share a place move together)
  function roughen(geo, amount, scale, seed, radialOnly) {
    const p = geo.attributes.position, v = new T.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const k = 1 + (fbm(v.x * scale + seed, v.y * scale + seed * 2, v.z * scale + seed * 3) - 0.5) * amount;
      p.setXYZ(i, v.x * k, radialOnly ? v.y : v.y * k, v.z * k);
    }
    geo.computeVertexNormals();
    return geo;
  }
  S.roughen = roughen;
  S.rock = (radius, seed, detailLevel) => roughen(new T.IcosahedronGeometry(radius, detailLevel === undefined ? 3 : detailLevel), 0.75, 1.5 / radius, seed || 1);

  const paintHeights = (geo, fn) => {
    const p = geo.attributes.position, cols = new Float32Array(p.count * 3), c = new T.Color();
    for (let i = 0; i < p.count; i++) { fn(c, p.getX(i), p.getY(i), p.getZ(i)); cols.set([c.r, c.g, c.b], i * 3); }
    geo.setAttribute('color', new T.BufferAttribute(cols, 3));
    return geo;
  };

  // A craggy peak one unit wide and high (base at -0.5). snow: height 0..1 above which it lies.
  S.peak = function (seed, rockColor, snowColor, snow) {
    const g = roughen(new T.ConeGeometry(1, 1, 56, 20, true), 0.62, 3.1, seed, true);
    const rock = new T.Color(rockColor), white = new T.Color(snowColor);
    return paintHeights(g, (c, x, y, z) => {
      const h = y + 0.5, ragged = h + (fbm(x * 7 + seed, y * 9, z * 7) - 0.5) * 0.36;
      c.copy(rock).multiplyScalar(0.7 + fbm(x * 11, y * 15 + seed, z * 11) * 0.65);
      c.lerp(white, Math.max(0, Math.min(1, (ragged - snow) * 14)));
    });
  };
  // A flat-topped mesa with bands of rock.
  S.mesa = function (seed, colors) {
    const g = new T.CylinderGeometry(0.72, 1, 1, 48, 22), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {                // ledges
      const y = p.getY(i), k = 1 + (Math.floor((y + 0.5) * 7) % 2) * 0.055 - Math.max(0, -y) * 0.08;
      p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k);
    }
    roughen(g, 0.5, 2.6, seed, true);
    const list = colors.map(c => new T.Color(c));
    return paintHeights(g, (c, x, y, z) => {
      const band = (y + 0.5) * 9 + fbm(x * 4, y * 3 + seed, z * 4) * 1.6;
      c.copy(list[Math.abs(Math.floor(band)) % list.length]).multiplyScalar(0.82 + fbm(x * 9 + seed, y * 22, z * 9) * 0.4);
    });
  };
})(globalThis.G);
