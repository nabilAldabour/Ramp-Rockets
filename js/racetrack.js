// Race circuits: a closed centre line sampled every two metres, with hills, glide gaps, boost pads, lucky boxes,
// and the meshes for the road, kerbs, walls and ground around it.
(function (G) {
  const T = THREE, M = G.Models, DS = 2;
  const smooth = (a, b, x) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
  const FLAG = { VOID: 1, OPEN: 2, ICE: 4, SLOW: 8, RAMP: 16, GLIDE: 32 };

  // A loop drawn as a radius that wobbles around a centre: always closes and never crosses itself.
  G.polarLoop = function (R, aspect, harmonics, count, turn) {
    const pts = [];
    for (let k = 0; k < count; k++) {
      const a = k / count * Math.PI * 2;
      let r = 1; for (const [amp, f, ph] of harmonics) r += amp * Math.sin(f * a + ph);
      pts.push([Math.cos(a + (turn || 0)) * R * r * aspect, Math.sin(a + (turn || 0)) * R * r]);
    }
    return pts;
  };

  class RaceTrack {
    constructor(def) {
      this.def = def;
      const pts = def.pts.map(p => new T.Vector3(p[0], 0, p[1]));
      const curve = new T.CatmullRomCurve3(pts, true, 'centripetal');
      this.length = curve.getLength();
      const N = this.N = Math.round(this.length / DS);
      this.ds = this.length / N;
      const sp = curve.getSpacedPoints(N);         // N + 1 points, the last repeats the first
      const px = this.px = new Float32Array(N), pz = this.pz = new Float32Array(N);
      for (let i = 0; i < N; i++) { px[i] = sp[i].x; pz[i] = sp[i].z; }
      const tx = this.tx = new Float32Array(N), tz = this.tz = new Float32Array(N), kappa = this.kappa = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        const a = (i + N - 2) % N, b = (i + 2) % N;
        let dx = px[b] - px[a], dz = pz[b] - pz[a]; const l = Math.hypot(dx, dz) || 1; tx[i] = dx / l; tz[i] = dz / l;
      }
      for (let i = 0; i < N; i++) {
        const a = (i + N - 3) % N, b = (i + 3) % N;
        let da = Math.atan2(tz[b], tx[b]) - Math.atan2(tz[a], tx[a]);
        while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
        kappa[i] = da / (6 * this.ds);
      }
      this.halfWidth = def.width / 2; this.shoulder = def.shoulder === undefined ? 9 : def.shoulder;
      this.gravity = def.gravity || 30;
      const frac = f => ((Math.round(f * N) % N) + N) % N, meters = m => Math.round(m / this.ds);
      this.flags = new Uint8Array(N);
      this.y = new Float32Array(N);
      this.w = new Float32Array(N).fill(this.halfWidth);
      // hills
      for (const h of def.hills || []) {
        const c = frac(h.at), half = meters(h.len) / 2;
        for (let k = -half; k <= half; k++) this.y[(c + k + N) % N] += h.rise * 0.5 * (1 + Math.cos(Math.PI * k / half));
      }
      if (def.rolling) for (let i = 0; i < N; i++) this.y[i] += def.rolling[0] * Math.sin(i / N * Math.PI * 2 * def.rolling[1] + 0.7);
      // glide gaps: a ramp, a chasm, and a landing lower down that climbs back by the end of the lap
      this.gaps = [];
      for (const g of def.gaps || []) {
        const a = frac(g.at), b = a + meters(g.len), ramp = meters(g.ramp || 30), recover = meters(g.recover || 120);
        this.gaps.push({ a, b, ramp });
        for (let i = a - ramp; i < a; i++) {
          const k = (i - (a - ramp)) / ramp;
          this.y[(i + N) % N] += (g.rise === undefined ? 10 : Math.max(g.rise, 8)) * k;
          this.flags[(i + N) % N] |= FLAG.RAMP | FLAG.GLIDE;
        }
        for (let i = a; i < b; i++) this.flags[i % N] |= FLAG.VOID;
        const rise = g.rise === undefined ? 10 : Math.max(g.rise, 8), drop = Math.max(-2, Math.min(-1, (g.drop || -3) * 0.4));
        for (let i = a; i < b + recover; i++) {
          const k = i < b ? 1 : 1 - smooth(0, recover, i - b);
          this.y[i % N] += (i < b ? rise : 0) + drop * k;
        }
      }
      // small kickers: a ramp that ends in thin air
      for (const h of def.hops || []) {
        const c = frac(h.at), len = meters(h.len || 14);
        for (let k = 0; k < len; k++) { this.y[(c + k) % N] += (h.rise || 2.2) * (k + 1) / len; this.flags[(c + k) % N] |= FLAG.RAMP; }
      }
      for (const r of def.open || []) for (let i = frac(r[0]); i !== frac(r[1]); i = (i + 1) % N) this.flags[i] |= FLAG.OPEN;
      for (const r of def.ice || []) for (let i = frac(r[0]); i !== frac(r[1]); i = (i + 1) % N) this.flags[i] |= FLAG.ICE;
      for (const r of def.slow || []) for (let i = frac(r[0]); i !== frac(r[1]); i = (i + 1) % N) this.flags[i] |= FLAG.SLOW;
      // a road that narrows or widens
      for (const r of def.widths || []) {
        const a = frac(r[0]), b = frac(r[1]), len = (b - a + N) % N || 1;
        for (let k = 0; k <= len; k++) this.w[(a + k) % N] = this.halfWidth * (1 + (r[2] - 1) * Math.sin(Math.PI * k / len));
      }
      // light smoothing so that hills have no creases
      for (let pass = 0; pass < 2; pass++) {
        const y2 = Float32Array.from(this.y);
        for (let i = 0; i < N; i++) {
          if (this.flags[i] & (FLAG.RAMP | FLAG.VOID)) continue;
          y2[i] = (this.y[(i + N - 1) % N] + this.y[i] * 2 + this.y[(i + 1) % N]) / 4;
        }
        this.y = y2;
      }
      this.pads = (def.pads || []).map(p => ({ i: frac(p.at), len: meters(p.len || 16), lat: p.lat || 0, half: p.half || 3.2 }));
      for (const g of this.gaps) this.pads.push({ i: g.a - g.ramp - meters(24), len: meters(16), lat: 0, half: 4.2 });
      this.boxes = [];
      for (const b of def.boxes || []) {
        const n = b.n || 4, i = frac(b.at);
        for (let k = 0; k < n; k++) this.boxes.push({ i, lat: (k - (n - 1) / 2) * (b.gap || 3.6) + (b.lat || 0), ready: 0, id: this.boxes.length });
      }
      this.bounds = new T.Box3();
      for (let i = 0; i < N; i++) this.bounds.expandByPoint(new T.Vector3(px[i], 0, pz[i]));
      // a hash of the samples makes "what is near this point" cheap
      this.cell = 24; this.hash = new Map();
      for (let i = 0; i < N; i++) {
        const key = Math.floor(px[i] / this.cell) + ',' + Math.floor(pz[i] / this.cell);
        (this.hash.get(key) || this.hash.set(key, []).get(key)).push(i);
      }
      this.scratch = { i: 0, f: 0, lat: 0, d: 0 };
    }

    // y and width of the road at a fractional sample, and the point on the centre line
    yAt(f) { const N = this.N, i = Math.floor(f), t = f - i, a = (i % N + N) % N, b = (a + 1) % N; return this.y[a] + (this.y[b] - this.y[a]) * t; }
    wAt(f) { const N = this.N, i = Math.floor(f), t = f - i, a = (i % N + N) % N, b = (a + 1) % N; return this.w[a] + (this.w[b] - this.w[a]) * t; }
    flag(f) { return this.flags[(Math.round(f) % this.N + this.N) % this.N]; }
    point(f, lat, out) {
      const N = this.N, i = Math.floor(f), t = f - i, a = (i % N + N) % N, b = (a + 1) % N;
      const x = this.px[a] + (this.px[b] - this.px[a]) * t, z = this.pz[a] + (this.pz[b] - this.pz[a]) * t;
      const dx = this.tx[a] + (this.tx[b] - this.tx[a]) * t, dz = this.tz[a] + (this.tz[b] - this.tz[a]) * t, l = Math.hypot(dx, dz) || 1;
      return (out || new T.Vector3()).set(x - dz / l * lat, this.y[a] + (this.y[b] - this.y[a]) * t, z + dx / l * lat);
    }
    // right-hand direction at a fractional sample
    tangent(f, out) {
      const N = this.N, a = ((Math.floor(f) % N) + N) % N;
      return (out || new T.Vector3()).set(this.tx[a], 0, this.tz[a]);
    }

    // Where a point is: sample (fractional) and signed distance from the centre line (+ is to the right).
    // hint is the last known sample; without one, the whole loop is searched.
    locate(x, z, hint, out) {
      const N = this.N, px = this.px, pz = this.pz;
      let best = Infinity, bi = 0;
      if (hint === undefined || hint === null) {
        for (let i = 0; i < N; i++) { const d = (px[i] - x) ** 2 + (pz[i] - z) ** 2; if (d < best) { best = d; bi = i; } }
      } else {
        const h = Math.round(hint);
        for (let k = -24; k <= 24; k++) {
          const i = ((h + k) % N + N) % N, d = (px[i] - x) ** 2 + (pz[i] - z) ** 2;
          if (d < best) { best = d; bi = i; }
        }
        if (best > 2500) return this.locate(x, z, null, out);       // lost: look everywhere
      }
      // refine between the neighbours of the nearest sample
      const a = (bi + N - 1) % N, b = (bi + 1) % N;
      const proj = (i, j) => {
        const ex = px[j] - px[i], ez = pz[j] - pz[i], l2 = ex * ex + ez * ez || 1;
        return Math.max(0, Math.min(1, ((x - px[i]) * ex + (z - pz[i]) * ez) / l2));
      };
      const ta = proj(a, bi), tb = proj(bi, b);
      let f;
      const dA = (px[a] + (px[bi] - px[a]) * ta - x) ** 2 + (pz[a] + (pz[bi] - pz[a]) * ta - z) ** 2;
      const dB = (px[bi] + (px[b] - px[bi]) * tb - x) ** 2 + (pz[bi] + (pz[b] - pz[bi]) * tb - z) ** 2;
      if (dA < dB) f = a + ta; else f = bi + tb;
      if (f < 0) f += N;
      const o = out || this.scratch;
      const fi = Math.floor(f) % N, ft = f - Math.floor(f), j = (fi + 1) % N;
      const cx = px[fi] + (px[j] - px[fi]) * ft, cz = pz[fi] + (pz[j] - pz[fi]) * ft;
      const dx = this.tx[fi] + (this.tx[j] - this.tx[fi]) * ft, dz = this.tz[fi] + (this.tz[j] - this.tz[fi]) * ft, l = Math.hypot(dx, dz) || 1;
      o.f = f % N; o.i = fi;
      // lateral = projection on the right-hand normal (+x when heading to -z)
      o.lat = (x - cx) * (-dz / l) + (z - cz) * (dx / l);
      o.d = Math.sqrt(Math.min(dA, dB));
      return o;
    }

    // the nearest distance from the centre line, searching only the neighbourhood (fast, for scenery)
    near(x, z) {
      const cx = Math.floor(x / this.cell), cz = Math.floor(z / this.cell);
      let best = Infinity, bi = -1;
      for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) {
        const l = this.hash.get((cx + a) + ',' + (cz + b)); if (!l) continue;
        for (const i of l) { const d = (this.px[i] - x) ** 2 + (this.pz[i] - z) ** 2; if (d < best) { best = d; bi = i; } }
      }
      return bi < 0 ? null : { i: bi, d: Math.sqrt(best) };
    }

    // The surface under a spot: the road's height and kind, or a void.
    surface(loc) {
      const f = loc.f, fl = this.flag(f), w = this.wAt(f), a = Math.abs(loc.lat);
      const y = this.yAt(f);
      if (fl & FLAG.VOID) return { y: -1e4, kind: 'void', fl };
      const open = fl & FLAG.OPEN;
      if (a <= w + 0.6) return { y, kind: fl & FLAG.ICE ? 'ice' : fl & FLAG.SLOW ? 'slow' : 'road', fl };
      if (open) return { y: -1e4, kind: 'void', fl };
      if (a <= w + this.shoulder) return { y, kind: 'rough', fl };
      return { y, kind: 'wall', fl };
    }
    padAt(f, lat) {
      for (const p of this.pads) {
        let d = f - p.i; if (d < -this.N / 2) d += this.N; if (d > this.N / 2) d -= this.N;
        if (d >= 0 && d <= p.len && Math.abs(lat - p.lat) < p.half) return p;
      }
      return null;
    }

    // ground height of the scenery around the road, with the road embedded
    envHeight(x, z) {
      const d = this.def, n = Math.sin(x * 0.0113 + 1.3) * Math.cos(z * 0.0127 - 0.4) * 0.5 + Math.sin(x * 0.0271 + z * 0.0193) * 0.3 + Math.sin(z * 0.0433 - x * 0.0311) * 0.2;
      return (d.envBase || 0) + (d.envAmp === undefined ? 6 : d.envAmp) * (0.5 + 0.5 * n);
    }
    terrainHeight(x, z) {
      const n = this.near(x, z), env = this.envHeight(x, z), edge = this.halfWidth + this.shoulder;
      if (!n) return env;
      const i = n.i, w = this.w[i], fl = this.flags[i], y = this.y[i], open = fl & (FLAG.OPEN | FLAG.VOID);
      let base = y - 0.55;
      if (fl & FLAG.VOID) {
        // the chasm: its floor drops away from both lips
        const g = this.gaps.find(q => i >= q.a % this.N && i < q.b % this.N) || this.gaps[0];
        const k = g ? smooth(0, 14, Math.min(i - g.a % this.N, g.b % this.N - i)) : 1;
        base = y - 0.55 - 70 * k;
      }
      const reach = open ? w + 1.2 : w + this.shoulder - 1;
      const fall = open ? 6 : 44;
      const t = smooth(reach, reach + fall, n.d);
      const lowEnv = open ? Math.min(env, y - 60) : Math.min(env, y + 4 + 0.35 * Math.max(0, env - y));
      return base + (lowEnv - base) * t;
    }
  }
  G.RaceTrack = RaceTrack; G.RaceTrack.FLAG = FLAG;

  // ---------- meshes ----------
  const tex = (name, repeatX, repeatY) => {
    const make = fn => { const t = fn(name); t.repeat.set(repeatX, repeatY); return t; };
    return { map: make(G.Textures.colour), normalMap: make(G.Textures.relief), rough: make(G.Textures.gloss) };
  };

  // a ribbon along runs of samples between two lateral offsets (u across, v along)
  function ribbon(track, runs, latA, latB, lift, uvScale, wide, uFull) {
    const pos = [], uv = [], idx = [], N = track.N;
    let base = 0;
    for (const [i0, i1] of runs) {
      for (let k = i0; k <= i1; k++) {
        const i = ((k % N) + N) % N, w = track.w[i], tx = track.tx[i], tz = track.tz[i];
        const rx = -tz, rz = tx;      // normal; the loop is clockwise in x/z so this points to the car's right
        const a = wide ? latA * w : latA, b = wide ? latB * w : latB;
        pos.push(track.px[i] + rx * a, track.y[i] + lift, track.pz[i] + rz * a, track.px[i] + rx * b, track.y[i] + lift, track.pz[i] + rz * b);
        const v = (k - i0) * track.ds / uvScale;
        uv.push(0, v, uFull ? 1 : Math.abs(b - a) / uvScale, v);
        if (k > i0) { const q = base + (k - i0 - 1) * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
      }
      base += (i1 - i0 + 1) * 2;
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  }
  // runs of road without a gap in it; each run stops one sample short of the void so the lip is square
  function solidRuns(track) {
    const N = track.N, runs = [];
    let start = -1;
    // begin just after a void so that runs do not straddle index 0 oddly
    let first = 0; for (let i = 0; i < N; i++) if (track.flags[i] & FLAG.VOID) { first = i; break; }
    for (let k = 0; k <= N; k++) {
      const i = (first + k) % N, solid = !(track.flags[i] & FLAG.VOID);
      if (solid && start < 0) start = first + k;
      if ((!solid || k === N) && start >= 0) { runs.push([start, first + k - 1 + (solid ? 1 : 0)]); start = -1; }
    }
    return runs.filter(r => r[1] > r[0]);
  }
  function flaggedRuns(track, mask) {
    const N = track.N, runs = []; let s = -1;
    for (let i = 0; i <= N; i++) {
      const on = i < N && (track.flags[i] & mask) && !(track.flags[i] & FLAG.VOID);
      if (on && s < 0) s = i;
      if (!on && s >= 0) { runs.push([s, i - 1]); s = -1; }
    }
    return runs.filter(r => r[1] > r[0]);
  }

  const canvasTex = (w, h, fn, repeat) => { const t = M.canvasTexture(w, h, fn); t.wrapS = t.wrapT = T.RepeatWrapping; if (repeat) t.repeat.set(...repeat); t.anisotropy = 8; return t; };

  // everything solid and visible for one circuit; returns { root, dispose }
  RaceTrack.prototype.build = function (scene, theme, wet) {
    const track = this, root = new T.Group(); scene.add(root);
    const N = this.N, def = this.def, scope = G.Textures.scope = [];
    const halfW = this.halfWidth, edge = halfW + this.shoulder;
    // road: photographed asphalt
    const road = def.road || { set: 'asphalt', tint: 0xb9b9b9, size: 8 };
    const rt = tex(road.set, 1, 1);
    const asphalt = new T.MeshStandardMaterial({ color: road.tint, map: rt.map, normalMap: rt.normalMap, roughnessMap: rt.rough, aoMap: rt.rough, roughness: 1, metalness: 0 });
    if (wet) { asphalt.envMapIntensity = 0.6; asphalt.roughness = 0.55; }
    const runs = solidRuns(this);
    const roadMesh = new T.Mesh(ribbon(this, runs, -1, 1, 0, road.size, true), asphalt);
    roadMesh.receiveShadow = true; root.add(roadMesh);
    // paint on the road: edge lines, a dashed centre, and the start grid
    const paintTex = canvasTex(256, 256, (x) => {
      x.clearRect(0, 0, 256, 256);
      x.fillStyle = '#f2f2ee';
      x.fillRect(10, 0, 5, 256); x.fillRect(241, 0, 5, 256);
      if (def.lanes) { for (let l = 1; l < def.lanes; l++) for (let k = 0; k < 2; k++) x.fillRect(10 + l * 236 / def.lanes - 2, k * 128 + 20, 4, 70); }
      else for (let k = 0; k < 2; k++) x.fillRect(126, k * 128 + 8, 4, 60);
    });
    paintTex.colorSpace = T.SRGBColorSpace;
    const paint = new T.MeshStandardMaterial({ map: paintTex, transparent: true, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false });
    const paintMesh = new T.Mesh(ribbon(this, runs, -1, 1, 0.025, 16, true, true), paint);
    root.add(paintMesh);
    // kerbs
    const kerbTex = canvasTex(32, 64, (x) => { x.fillStyle = '#e8e8e8'; x.fillRect(0, 0, 32, 32); x.fillStyle = def.kerb || '#d62b25'; x.fillRect(0, 32, 32, 32); });
    kerbTex.colorSpace = T.SRGBColorSpace;
    const kerbMat = new T.MeshStandardMaterial({ map: kerbTex, roughness: 0.6 });
    for (const s of def.highway ? [] : [-1, 1]) {
      const g = ribbon(this, runs, s > 0 ? halfW : -halfW - 1.4, s > 0 ? halfW + 1.4 : -halfW, 0.06, 6, false, true);
      const m = new T.Mesh(g, kerbMat);
      m.receiveShadow = true; root.add(m);
    }
    // ice patches on the road
    const iceRuns = flaggedRuns(this, FLAG.ICE);
    if (iceRuns.length) {
      const ice = new T.MeshStandardMaterial({ color: 0xaee4ff, roughness: 0.04, metalness: 0.2, transparent: true, opacity: 0.8, envMapIntensity: 1.8, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
      root.add(new T.Mesh(ribbon(this, iceRuns, -1, 1, 0.035, 8, true), ice));
    }
    const slowRuns = flaggedRuns(this, FLAG.SLOW);
    if (slowRuns.length) {
      const mud = new T.MeshStandardMaterial({ color: def.slowColor || 0x5a4128, roughness: 1, transparent: true, opacity: 0.88, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
      root.add(new T.Mesh(ribbon(this, slowRuns, -1, 1, 0.035, 8, true), mud));
    }
    // boost pads: a glowing chevron path laid on the road
    const padTex = canvasTex(64, 128, (x) => {
      x.fillStyle = '#06222c'; x.fillRect(0, 0, 64, 128);
      for (let k = 0; k < 3; k++) {
        x.fillStyle = k % 2 ? '#2ff3ff' : '#ffd23f';
        x.beginPath(); x.moveTo(6, 118 - k * 40); x.lineTo(32, 86 - k * 40); x.lineTo(58, 118 - k * 40); x.lineTo(58, 100 - k * 40); x.lineTo(32, 68 - k * 40); x.lineTo(6, 100 - k * 40); x.closePath(); x.fill();
      }
    });
    padTex.colorSpace = T.SRGBColorSpace;
    this.padMat = new T.MeshStandardMaterial({ map: padTex, emissiveMap: padTex, emissive: 0xffffff, emissiveIntensity: 1.1, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    for (const p of this.pads) {
      const g = new T.BufferGeometry(), pos = [], uvs = [], idx = [], n = Math.max(2, Math.ceil(p.len));
      for (let k = 0; k <= n; k++) {
        const f = p.i + k * p.len / n, c = this.point(f, 0), t = this.tangent(f), rx = -t.z, rz = t.x;
        for (const s of [-1, 1]) { const l = p.lat + s * p.half; pos.push(c.x + rx * l, this.yAt(f) + 0.05, c.z + rz * l); uvs.push(s < 0 ? 0 : 1, k / n * (p.len * this.ds / 8)); }
        if (k) { const q = (k - 1) * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
      }
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2)); g.setIndex(idx); g.computeVertexNormals();
      root.add(new T.Mesh(g, this.padMat));
    }
    // walls along the edge of the rough, except where the road is open to the drop
    const wallTex = canvasTex(64, 32, (x) => {
      x.fillStyle = '#c9ccd0'; x.fillRect(0, 0, 64, 32);
      if (!def.highway) { x.fillStyle = def.wallStripe || '#d62b25'; x.fillRect(0, 0, 32, 10); x.fillStyle = '#ffffff'; x.fillRect(32, 0, 32, 10); }   // a highway wall is plain concrete
      x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(0, 26, 64, 6);
    });
    wallTex.colorSpace = T.SRGBColorSpace;
    const wallMat = new T.MeshStandardMaterial({ map: wallTex, roughness: 0.7, side: T.DoubleSide });
    const wallRuns = []; { let s = -1; for (let i = 0; i <= N; i++) { const on = i < N && !(this.flags[i] & (FLAG.OPEN | FLAG.VOID)); if (on && s < 0) s = i; if (!on && s >= 0) { wallRuns.push([s, i - 1]); s = -1; } } }
    const wr = wallRuns.filter(r => r[1] > r[0]);
    if (wr.length === 1 && wr[0][0] === 0 && wr[0][1] === N - 1) wr[0][1] = N;
    for (const side of [-1, 1]) {
      const lat = side * (edge + 0.3), pos = [], uv = [], idx = []; let base = 0;
      for (const [i0, i1] of wr) {
        for (let k = i0; k <= i1; k++) {
          const i = k % N, rx = -this.tz[i], rz = this.tx[i], x = this.px[i] + rx * (lat + side * (this.w[i] - halfW)), z = this.pz[i] + rz * (lat + side * (this.w[i] - halfW));
          pos.push(x, this.y[i] - 0.2, z, x, this.y[i] + 1.15, z);
          uv.push(k * this.ds / 8, 0, k * this.ds / 8, 1);
          if (k > i0) { const q = base + (k - i0 - 1) * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
        }
        base += (i1 - i0 + 1) * 2;
      }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      const m = new T.Mesh(g, wallMat); m.castShadow = false; m.receiveShadow = true; root.add(m);
    }
    // ground around the road, shaped to it
    this.buildTerrain(root, theme, wet);
    this.scope = scope; G.Textures.scope = null;
    this.root = root;
    return root;
  };

  RaceTrack.prototype.buildTerrain = function (root, theme, wet) {
    const b = this.bounds, margin = 230, cell = this.def.cell || 4.5;
    const x0 = Math.floor((b.min.x - margin) / cell) * cell, z0 = Math.floor((b.min.z - margin) / cell) * cell;
    const nx = Math.ceil((b.max.x + margin - x0) / cell), nz = Math.ceil((b.max.z + margin - z0) / cell);
    const pos = new Float32Array((nx + 1) * (nz + 1) * 3), idx = [];
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const x = x0 + i * cell, z = z0 + j * cell, o = (j * (nx + 1) + i) * 3;
      pos[o] = x; pos[o + 1] = this.terrainHeight(x, z); pos[o + 2] = z;
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i, c = a + nx + 1;
      idx.push(a, c, a + 1, a + 1, c, c + 1);
    }
    const g = new T.BufferGeometry();
    const uvs = new Float32Array((nx + 1) * (nz + 1) * 2);
    for (let k = 0; k < pos.length / 3; k++) { uvs[k * 2] = pos[k * 3] / 100; uvs[k * 2 + 1] = -pos[k * 3 + 2] / 100; }
    g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('uv', new T.BufferAttribute(uvs, 2)); g.setIndex(idx); g.computeVertexNormals();
    const spec = Object.assign({}, theme.land, { lanes: false, seams: 0, grid: 0, stripes: !!theme.land.stripes });
    if (spec.layer) spec.layer = Object.assign({}, spec.layer, { near: -30 });
    const mat = G.Land.ground(spec, wet);
    const m = new T.Mesh(g, mat); m.receiveShadow = true; m.frustumCulled = false; root.add(m);
    // beyond the shaped ground: a wide flat floor so the horizon is always ground
    const far = new T.Mesh(new T.PlaneGeometry(6000, 6000), G.Land.ground(Object.assign({}, spec, { size: spec.size * 3 }), wet));
    far.rotation.x = -Math.PI / 2; let lowY = 1e9; for (let q = 0; q < this.N; q++) if (!(this.flags[q] & FLAG.VOID)) lowY = Math.min(lowY, this.y[q]);
    far.position.set((b.min.x + b.max.x) / 2, Math.min((this.def.envBase || 0) - 0.6, lowY - 1.5), (b.min.z + b.max.z) / 2); far.receiveShadow = true;
    root.add(far);
    this.terrainMesh = m; this.floorMesh = far;
  };

  RaceTrack.prototype.dispose = function () {
    if (this.root) { this.root.parent && this.root.parent.remove(this.root); this.root.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(mm => mm.dispose()); }); }
    if (this.scope) G.Textures.release(this.scope);
    this.root = null;
  };
})(globalThis.G);
