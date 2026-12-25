// Doha and Lusail from OpenStreetMap: reads assets/doha.json (tools/build_doha.py, packed by tools/pack_doha.py) and answers questions
// about it: which road is under a point and how high it is, which roads are near, where the buildings are.
// Coordinates are metres from 25.34 N, 51.50 E: x runs east, z runs south, y is up.
// Map data (c) OpenStreetMap contributors, ODbL.
(function (G) {
  const CELL = 40;
  let loading = null, data = null;

  function decode(buf) {
    const dv = new DataView(buf), hl = dv.getUint32(4, true);
    const H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, hl))), base = 8 + hl;
    const A = { int32: Int32Array, uint32: Uint32Array, int16: Int16Array, uint16: Uint16Array, uint8: Uint8Array, float32: Float32Array };
    const sec = k => { const [off, len, dt] = H.sections[k], T = A[dt]; return new T(buf, base + off, len / T.BYTES_PER_ELEMENT); };
    const D = { H, eA: sec('eA'), eB: sec('eB'), eC: sec('eC'), pts: sec('ePts'), vtx: sec('vtx'), sig: sec('sig'), cam: sec('cam'), xing: sec('xing'), bDir: sec('bDir'), bRec: sec('bRec'), gDir: sec('gDir'), gV: sec('gV'), gI: sec('gI') };
    D.names = H.names; D.classes = H.classes; D.nE = D.eA.length / 3; D.nV = D.vtx.length / 3;
    D.P = (lat, lon) => [(lon - H.lon0) * H.kx, -(lat - H.lat0) * H.kz];
    // per edge: first point, point count, class, flags, lanes, width, speed limit, name, ends
    const nE = D.nE;
    D.e = { p0: new Int32Array(nE), pn: new Uint16Array(nE), v0: new Int32Array(nE), v1: new Int32Array(nE), w: new Float32Array(nE), name: new Uint16Array(nE), ms: new Uint16Array(nE), cls: new Uint8Array(nE), fl: new Uint8Array(nE), lf: new Uint8Array(nE), lb: new Uint8Array(nE), len: new Float32Array(nE) };
    const e = D.e, P = D.pts;
    D.cum = new Float32Array(P.length / 3);
    D.segEdge = new Int32Array(P.length / 3).fill(-1);
    for (let i = 0; i < nE; i++) {
      e.p0[i] = D.eA[i * 3]; e.v0[i] = D.eA[i * 3 + 1]; e.v1[i] = D.eA[i * 3 + 2];
      e.pn[i] = D.eB[i * 4]; e.w[i] = D.eB[i * 4 + 1] / 100; e.name[i] = D.eB[i * 4 + 2]; e.ms[i] = D.eB[i * 4 + 3];
      e.cls[i] = D.eC[i * 4]; e.fl[i] = D.eC[i * 4 + 1]; e.lf[i] = D.eC[i * 4 + 2]; e.lb[i] = D.eC[i * 4 + 3];
      let s = 0; const a = e.p0[i];
      for (let k = 0; k < e.pn[i]; k++) {
        if (k) s += Math.hypot(P[(a + k) * 3] - P[(a + k - 1) * 3], P[(a + k) * 3 + 2] - P[(a + k - 1) * 3 + 2]);
        D.cum[a + k] = s; if (k < e.pn[i] - 1) D.segEdge[a + k] = i;
      }
      e.len[i] = s;
    }
    // a grid of road segments: for each 40 m cell, the segments (by their first point) that come near it
    const x0 = H.x0, z0 = H.z0, nx = Math.ceil((H.x1 - x0) / CELL) + 1, nz = Math.ceil((H.z1 - z0) / CELL) + 1;
    const count = new Uint32Array(nx * nz + 1);
    const each = (fn) => {
      for (let p = 0; p < D.segEdge.length; p++) {
        const ei = D.segEdge[p]; if (ei < 0) continue;
        const pad = e.w[ei] / 2 + 2, ax = P[p * 3], az = P[p * 3 + 2], bx = P[p * 3 + 3], bz = P[p * 3 + 5];
        const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - pad - x0) / CELL)), i1 = Math.min(nx - 1, Math.floor((Math.max(ax, bx) + pad - x0) / CELL));
        const j0 = Math.max(0, Math.floor((Math.min(az, bz) - pad - z0) / CELL)), j1 = Math.min(nz - 1, Math.floor((Math.max(az, bz) + pad - z0) / CELL));
        for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) fn(j * nx + i, p);
      }
    };
    each(c => count[c + 1]++);
    for (let c = 0; c < nx * nz; c++) count[c + 1] += count[c];
    const fill = count.slice(), list = new Int32Array(count[nx * nz]);
    each((c, p) => { list[fill[c]++] = p; });
    D.grid = { nx, nz, off: count, list, x0, z0 };
    // graph: the edges leaving each vertex in each direction of travel (+1 along the edge, -1 against it)
    const outN = new Uint16Array(D.nV);
    for (let i = 0; i < nE; i++) { outN[e.v0[i]]++; if (!(e.fl[i] & 1)) outN[e.v1[i]]++; }
    const outOff = new Uint32Array(D.nV + 1); for (let v = 0; v < D.nV; v++) outOff[v + 1] = outOff[v] + outN[v];
    const outL = new Int32Array(outOff[D.nV]), fp = outOff.slice();
    for (let i = 0; i < nE; i++) { outL[fp[e.v0[i]]++] = i + 1; if (!(e.fl[i] & 1)) outL[fp[e.v1[i]]++] = -(i + 1); }
    D.out = { off: outOff, list: outL };
    // vertex degree (all roads touching it) and the biggest road at it
    D.deg = new Uint8Array(D.nV); D.vcls = new Uint8Array(D.nV).fill(99);
    for (let i = 0; i < nE; i++) for (const v of [e.v0[i], e.v1[i]]) { D.deg[v] = Math.min(255, D.deg[v] + 1); D.vcls[v] = Math.min(D.vcls[v], rank(e.cls[i])); }
    // traffic lights and cameras by edge
    D.sigByEdge = new Map(); for (let k = 0; k < D.sig.length / 6; k++) { const ei = D.sig[k * 6 + 2]; (D.sigByEdge.get(ei) || D.sigByEdge.set(ei, []).get(ei)).push(k); }
    D.ctrlCount = 0; for (let k = 0; k < D.sig.length / 6; k++) D.ctrlCount = Math.max(D.ctrlCount, D.sig[k * 6 + 5] + 1);
    D.bTiles = new Map(); for (let k = 0; k < D.bDir.length; k += 4) D.bTiles.set(D.bDir[k] * 10000 + D.bDir[k + 1], [D.bDir[k + 2], D.bDir[k + 3]]);
    return D;
  }
  // importance: 0 motorway .. 5 living street (links count as their road)
  function rank(c) { return c >= 8 ? [0, 1, 2, 3, 4][c - 8] : [0, 1, 2, 3, 4, 5, 5, 6][c]; }

  const Q = {
    rank,
    // point on edge i at distance s from its start: fills out {x, y, z, tx, tz} (tangent along the edge)
    at(D, i, s, out) {
      const e = D.e, P = D.pts, a = e.p0[i], n = e.pn[i];
      s = Math.max(0, Math.min(e.len[i], s));
      let lo = a, hi = a + n - 1;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (D.cum[m] <= s) lo = m; else hi = m; }
      const L = (D.cum[hi] - D.cum[lo]) || 1e-6, t = (s - D.cum[lo]) / L;
      out.x = P[lo * 3] + (P[hi * 3] - P[lo * 3]) * t; out.y = P[lo * 3 + 1] + (P[hi * 3 + 1] - P[lo * 3 + 1]) * t; out.z = P[lo * 3 + 2] + (P[hi * 3 + 2] - P[lo * 3 + 2]) * t;
      out.tx = (P[hi * 3] - P[lo * 3]) / L; out.tz = (P[hi * 3 + 2] - P[lo * 3 + 2]) / L; out.gy = (P[hi * 3 + 1] - P[lo * 3 + 1]) / L;
      return out;
    },
    // every road segment (by first point) near x,z
    near(D, x, z, fn) {
      const g = D.grid, i = Math.floor((x - g.x0) / CELL), j = Math.floor((z - g.z0) / CELL);
      if (i < 0 || j < 0 || i >= g.nx || j >= g.nz) return;
      const c = j * g.nx + i; for (let k = g.off[c]; k < g.off[c + 1]; k++) fn(g.list[k]);
    },
    // the road surface under x,z closest to height y: {edge, s, lat, half, h, gy (slope along), tx, tz}
    surface(D, x, z, y, out, slack) {
      const P = D.pts, e = D.e; let best = null, bs = 1e9;
      Q.near(D, x, z, p => {
        const ei = D.segEdge[p], ax = P[p * 3], az = P[p * 3 + 2], bx = P[p * 3 + 3], bz = P[p * 3 + 5], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1e-6;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2)), qx = ax + dx * t, qz = az + dz * t, d = Math.hypot(x - qx, z - qz), half = e.w[ei] / 2;
        if (d > half + (slack || 0)) return;
        const h = P[p * 3 + 1] + (P[p * 3 + 4] - P[p * 3 + 1]) * t;
        // prefer the surface just under y (stay on a bridge, or under it); a road far above doesn't count
        const score = h > y + 1.6 ? 1e6 + h : (y - h) + (d > half ? 50 : 0);
        if (score < bs) {
          bs = score; best = out || {};
          const L = Math.sqrt(L2);
          best.edge = ei; best.s = D.cum[p] + t * L; best.h = h; best.half = half; best.d = d; best.tx = dx / L; best.tz = dz / L; best.gy = (P[p * 3 + 4] - P[p * 3 + 1]) / L;
          best.lat = (x - qx) * -best.tz + (z - qz) * best.tx; best.seg = p;
        }
      });
      return bs < 1e6 ? best : null;
    }
  };

  G.DohaData = {
    Q,
    get ready() { return !!data; },
    get data() { return data; },
    load(onProgress) {
      if (data) return Promise.resolve(data);
      if (loading) return loading;
      loading = (async () => {
        // the map is the bytes of tools/build_doha.py's output, gzipped and base64-encoded in JSON (tools/pack_doha.py)
        const res = await fetch('assets/doha.json');
        if (!res.ok) throw new Error('Doha map ' + res.status);
        const total = +res.headers.get('content-length') || 8.38e6;
        let text;
        if (res.body && res.body.getReader && onProgress) {
          const rd = res.body.getReader(), dec = new TextDecoder(), parts = []; let got = 0;
          for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(dec.decode(value, { stream: true })); got += value.length; onProgress(Math.min(0.9, 0.9 * got / total)); }
          parts.push(dec.decode()); text = parts.join('');
        } else text = await res.text();
        const doc = JSON.parse(text); text = null;
        const b = atob(doc.data), z = new Uint8Array(b.length);
        for (let i = 0; i < b.length; i++) z[i] = b.charCodeAt(i);
        if (typeof DecompressionStream === 'undefined') throw new Error('This browser cannot unpack the Doha map');
        const buf = await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
        if (buf.byteLength !== doc.bytes) throw new Error('Doha map is incomplete');
        data = decode(buf); onProgress && onProgress(1);
        return data;
      })();
      loading.catch(() => { loading = null; });
      return loading;
    }
  };
})(globalThis.G = globalThis.G || {});
