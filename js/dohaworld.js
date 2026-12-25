// City: Doha and Lusail at life size, built from OpenStreetMap (see dohadata.js and tools/build_doha.py).
// Every road is where it really is, with its lanes, width, speed limit, flyovers, ramps and tunnels; every building
// footprint is real, with its height where the map knows it. Street lights, traffic lights, zebra crossings, speed
// limit signs and the fixed speed radars are placed along the real roads. Traffic drives the real network.
// The big roads, the tall buildings and the ground are built once; the rest is built in 500 m tiles as you drive
// near and dropped again as you leave, so only the streets round you cost anything.
(function (G) {
  const T = THREE, M = G.Models, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const Q = () => G.DohaData.Q;
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const KMH = 3.6, GRAV = 9.81;

  // ---------- geometry ----------
  class Builder {
    constructor() { this.pos = []; this.nor = []; this.uv = []; this.idx = []; this.col = []; this.c = [1, 1, 1]; }
    get empty() { return !this.idx.length; }
    tint(c) { this.c = c; return this; }
    v(x, y, z, nx, ny, nz, u, w) { this.pos.push(x, y, z); this.nor.push(nx, ny, nz); this.uv.push(u, w); this.col.push(this.c[0], this.c[1], this.c[2]); return this.pos.length / 3 - 1; }
    quad(a, b, c, d, n, uv) { const i = this.v(...a, ...n, ...uv[0]), j = this.v(...b, ...n, ...uv[1]), k = this.v(...c, ...n, ...uv[2]), l = this.v(...d, ...n, ...uv[3]); this.idx.push(i, j, k, i, k, l); }
    // a ribbon along 3D points [x,y,z] between lateral offsets w0..w1 (+ = right of travel), lifted by dy
    ribbon(pts, w0, w1, dy, sc, down) {
      const n = pts.length; let along = 0;
      const nrm = i => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], tx = b[0] - a[0], tz = b[2] - a[2], l = Math.hypot(tx, tz) || 1; return [-tz / l, tx / l]; };
      let prev = null;
      for (let i = 0; i < n; i++) {
        const [nx, nz] = nrm(i), p = pts[i];
        if (i) along += Math.hypot(p[0] - pts[i - 1][0], p[2] - pts[i - 1][2]);
        const L = [p[0] + nx * w0, p[1] + dy, p[2] + nz * w0], R = [p[0] + nx * w1, p[1] + dy, p[2] + nz * w1];
        const a = this.v(...L, 0, down ? -1 : 1, 0, w0 / sc, along / sc), b = this.v(...R, 0, down ? -1 : 1, 0, w1 / sc, along / sc);
        if (prev) { if (down) this.idx.push(prev[0], a, prev[1], prev[1], a, b); else this.idx.push(prev[0], prev[1], b, prev[0], b, a); }
        prev = [a, b];
      }
    }
    // an upright wall along the points at lateral offset w, between heights given per point; faces the side f (+1 right)
    wall(pts, w, y0, y1, f, sc) {
      const n = pts.length; let along = 0, prev = null;
      for (let i = 0; i < n; i++) {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], p = pts[i], tx = b[0] - a[0], tz = b[2] - a[2], l = Math.hypot(tx, tz) || 1, nx = -tz / l, nz = tx / l;
        if (i) along += Math.hypot(p[0] - pts[i - 1][0], p[2] - pts[i - 1][2]);
        const x = p[0] + nx * w, z = p[2] + nz * w, lo = typeof y0 === 'function' ? y0(p) : p[1] + y0, hi = typeof y1 === 'function' ? y1(p) : p[1] + y1;
        const A = this.v(x, lo, z, nx * f, 0, nz * f, along / sc, lo / sc), B = this.v(x, hi, z, nx * f, 0, nz * f, along / sc, hi / sc);
        if (prev) { if (f > 0) this.idx.push(prev[0], A, B, prev[0], B, prev[1]); else this.idx.push(prev[0], B, A, prev[0], prev[1], B); }
        prev = [A, B];
      }
    }
    tri(a, b, c, n) { const i = this.v(...a, ...n, 0, 0), j = this.v(...b, ...n, 0, 0), k = this.v(...c, ...n, 0, 0); this.idx.push(i, j, k); }
    // any geometry, scaled, turned and moved, in the current tint
    geo(g, x, y, z, sx, sy, sz, yaw) {
      const p = g.attributes.position, nn = g.attributes.normal, base = this.pos.length / 3, c = Math.cos(yaw || 0), s = Math.sin(yaw || 0);
      for (let i = 0; i < p.count; i++) {
        const px = p.getX(i) * sx, pz = p.getZ(i) * sz, nx = nn.getX(i), nz = nn.getZ(i);
        this.pos.push(x + px * c - pz * s, y + p.getY(i) * sy, z + px * s + pz * c); this.nor.push(nx * c - nz * s, nn.getY(i), nx * s + nz * c); this.uv.push(0, 0); this.col.push(this.c[0], this.c[1], this.c[2]);
      }
      if (g.index) for (let i = 0; i < g.index.count; i++) this.idx.push(base + g.index.getX(i)); else for (let i = 0; i < p.count; i++) this.idx.push(base + i);
    }
    mesh(mat) {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
      if (mat.vertexColors) g.setAttribute('color', new T.Float32BufferAttribute(this.col, 3));
      g.setIndex(this.idx.length > 65535 ? new T.Uint32BufferAttribute(this.idx, 1) : new T.Uint16BufferAttribute(this.idx, 1)); g.computeBoundingSphere();
      const m = new T.Mesh(g, mat); m.receiveShadow = true; return m;
    }
  }
  // a set of builders keyed by material name
  class BSet {
    constructor() { this.b = {}; }
    get(k) { return this.b[k] || (this.b[k] = new Builder()); }
    meshes(mats, into) { const out = []; for (const k in this.b) if (!this.b[k].empty) { const m = this.b[k].mesh(mats[k]); into.add(m); out.push(m); } return out; }
  }
  // many small parts of one object merged into one mesh per material (far fewer draw calls)
  function mergeVehicle(g, all) {
    g.updateMatrixWorld(true);
    const keep = new Set(all ? [] : g.userData.blink || []), by = new Map(), v = new T.Vector3(), n = new T.Vector3(), nm = new T.Matrix3(), inv = new T.Matrix4().copy(g.matrixWorld).invert(), mx = new T.Matrix4();
    const meshes = []; g.traverse(o => { if (o.isMesh && !keep.has(o)) meshes.push(o); });
    for (const m of meshes) { let a = by.get(m.material); if (!a) by.set(m.material, a = []); a.push(m); }
    for (const m of meshes) m.parent.remove(m);
    for (const [mat, list] of by) {
      const pos = [], nor = [];
      for (const m of list) {
        mx.multiplyMatrices(inv, m.matrixWorld);
        const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry, p = geo.attributes.position, nn = geo.attributes.normal; nm.getNormalMatrix(mx);
        for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(mx); n.fromBufferAttribute(nn, i).applyMatrix3(nm).normalize(); pos.push(v.x, v.y, v.z); nor.push(n.x, n.y, n.z); }
        if (geo !== m.geometry) geo.dispose();
      }
      const bg = new T.BufferGeometry(); bg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); bg.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); bg.computeBoundingSphere();
      g.add(new T.Mesh(bg, mat));
    }
    return g;
  }
  const rep = t => { t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; return t; };
  const hex = h => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];

  // ---------- textures and materials ----------
  let TEX = null;
  function textures() {
    if (TEX) return TEX;
    const win = (bg, cols, rows, wins, off, onP, frame) => {
      const cells = []; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cells.push(rnd() < onP ? wins[(rnd() * wins.length) | 0] : null);
      const draw = night => x => { x.fillStyle = night ? '#000' : bg; x.fillRect(0, 0, 256, 256); cells.forEach((w, i) => { const c = i % cols, r = (i / cols) | 0; if (night && !w) return; x.fillStyle = night ? w : off; x.fillRect(c * 256 / cols + 256 / cols * 0.16, r * 256 / rows + 256 / rows * 0.2, 256 / cols * 0.68, 256 / rows * 0.56); });
        if (!night && frame) { x.fillStyle = frame; for (let r = 0; r <= rows; r++) x.fillRect(0, r * 256 / rows - 2, 256, 4); } };
      return [rep(M.canvasTexture(256, 256, draw(false))), rep(M.canvasTexture(256, 256, draw(true)))];
    };
    const sign = (draw) => { const t = M.canvasTexture(128, 128, draw); t.colorSpace = T.SRGBColorSpace; return t; };
    TEX = {
      villa: win('#ffffff', 4, 3, ['#ffd38a', '#fff0c8'], '#4d4235', 0.3),
      flats: win('#ffffff', 6, 6, ['#ffd38a', '#ffe8c0', '#e8f2ff'], '#3f3a33', 0.28, 'rgba(0,0,0,.08)'),
      glass: win('#8aa4be', 8, 8, ['#ffd38a', '#cfe6ff', '#fff2d6'], '#2c4560', 0.4, 'rgba(255,255,255,.16)'),
      tower: win('#7f9bb8', 10, 12, ['#fff2d6', '#cfe6ff', '#ffe2b0'], '#23384f', 0.3, 'rgba(255,255,255,.2)'),
      shed: win('#ffffff', 2, 2, ['#ffd38a'], '#6a6258', 0.15),
      industrial: win('#d9dde2', 6, 2, ['#ffe8c0'], '#5a6068', 0.2, 'rgba(0,0,0,.1)'),
      mall: win('#efe3c8', 8, 3, ['#ffe2a8'], '#6a5232', 0.6),
      pool: (() => { const t = M.canvasTexture(64, 64, x => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,236,200,1)'); g.addColorStop(0.5, 'rgba(255,220,170,.35)'); g.addColorStop(1, 'rgba(255,210,150,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }); return t; })(),
      limit: {},
      radarSign: sign(x => { x.fillStyle = '#fff'; x.fillRect(0, 0, 128, 128); x.lineWidth = 8; x.strokeStyle = '#d01818'; x.strokeRect(6, 6, 116, 116); x.fillStyle = '#111'; x.fillRect(30, 50, 58, 36); x.fillRect(46, 42, 22, 10); x.beginPath(); x.arc(59, 68, 12, 0, 7); x.fillStyle = '#fff'; x.fill(); x.beginPath(); x.arc(59, 68, 7, 0, 7); x.fillStyle = '#111'; x.fill(); x.fillStyle = '#111'; x.font = 'bold 15px Arial'; x.textAlign = 'center'; x.fillText('RADAR', 64, 112); })
    };
    return TEX;
  }
  // a speed limit sign as Qatar has them: a red ring, the number in Arabic-Indic figures above and Western figures below
  function limitTex(v) {
    const L = textures().limit; if (L[v]) return L[v];
    const ar = String(v).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
    const t = M.canvasTexture(128, 128, x => { x.clearRect(0, 0, 128, 128); x.beginPath(); x.arc(64, 64, 62, 0, 7); x.fillStyle = '#d01818'; x.fill(); x.beginPath(); x.arc(64, 64, 49, 0, 7); x.fillStyle = '#fff'; x.fill();
      x.fillStyle = '#111'; x.textAlign = 'center'; x.font = 'bold 30px Arial'; x.fillText(ar, 64, 58); x.font = 'bold 32px Arial'; x.fillText(String(v), 64, 92); });
    t.colorSpace = T.SRGBColorSpace; return L[v] = t;
  }

  // ---------- shared shapes ----------
  const SH = (() => {
    const dome = new T.SphereGeometry(1, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), cyl = new T.CylinderGeometry(1, 1, 1, 10), cone = new T.ConeGeometry(1, 1, 10), box = new T.BoxGeometry(1, 1, 1);
    cyl.translate(0, 0.5, 0); cone.translate(0, 0.5, 0); box.translate(0, 0.5, 0);
    return { dome, cyl, cone, box };
  })();
  // building kinds in the data: villa, flats, glass, industrial, mosque, tower, small, mall, public
  const KIND = ['villa', 'flats', 'glass', 'industrial', 'mosque', 'tower', 'shed', 'mall', 'flats'];
  const MAT = { villa: 'low', flats: 'low', mall: 'low', glass: 'glass', tower: 'glass', industrial: 'plain', shed: 'plain', mosque: 'plain' };
  const TINT = {
    villa: [0xf2e6cc, 0xe8dcc6, 0xffffff, 0xeedcbc, 0xe2d2b4, 0xf5ecd8, 0xd8ccb4].map(hex), flats: [0xf0e4cc, 0xe6dccc, 0xffffff, 0xd8d4cc, 0xf0d8bc, 0xe2d6c4].map(hex),
    glass: [0xc8dcf0, 0xb8e0e0, 0xe8d8b8, 0xd8e0ea, 0xb0d0e0].map(hex), tower: [0xd0e4f8, 0xc0e8e8, 0xf0dcb8, 0xe0e8f2, 0xb8d8e8, 0xe8e0d0].map(hex),
    industrial: [0xd8dce0, 0xc8ccd2, 0xe8e8e8].map(hex), mosque: [[1, 1, 1]], shed: [0xe8dcc8, 0xd8d0c4].map(hex), mall: [0xf4e8d0, 0xece0c8].map(hex)
  };
  const CROWNS = [0x6ab8ff, 0xffd36a, 0x7affd0, 0xffffff, 0xff9ad6, 0xa8c8ff].map(hex);

  // ---------- the world ----------
  class CityWorld {
    constructor(core, o) {
      const D = this.D = G.DohaData.data; if (!D) throw new Error('Doha map not loaded');
      this.core = core; this.o = o; this.mode = 'traffic'; this.tmode = 'free'; this.freeRoam = true; this.city = true; this.lapRace = true;
      this.def = { theme: 'city', weather: 'night', name: 'Doha' };
      this.state = 'intro'; this.stateT = 0; this.t = 0; this.over = false;
      seed = 7;
      this.FAR = G.pc ? 4200 : 3000; this.NEAR = G.pc ? 1500 : 1050; this.DETAIL = G.pc ? 650 : 450;
      const root = this.root = new T.Group(); core.scene.add(root);
      this.lit = []; this.lod = []; this.tiles = new Map(); this.queue = []; this.sfo = {}; this.tmpA = {}; this.tmpB = {};
      this.mats = this.materials();
      this.prep();
      this.ground();
      this.staticRoads();
      this.skyline();
      { const list = G.DohaPlaces.MODELS.map(m => { const [x, z] = D.P(...m.at), l = Object.assign({}, m, { x, z }); if (m.towers) l.towers = m.towers.map(([a, b, h]) => { const [tx, tz] = D.P(a, b); return [tx - x, tz - z, h]; }); return l; });
        const lm = G.DohaLandmarks.build(root, list); this.lmCols = lm.cols; this.lit.push(...lm.lit);
        for (const g of lm.groups) { mergeVehicle(g, true); this.lod.push({ m: g, x: g.position.x, z: g.position.z, range: g.userData.tall ? this.FAR : 2200 }); } }
      this.radars();
      this.timeSet = o.time || 'night'; this.weatherSet = o.weather || 'clear';
      this.timeNow = this.timeSet === 'dynamic' ? 'sunset' : this.timeSet; this.wetNow = this.weatherSet === 'rain';
      this.envT = 0; this.nextTime = 100; this.nextWeather = 80 + rnd() * 120;
      // the player
      const d = o.field[0];
      this.st = G.Tuning.kartStats(d.id, d.tune);
      const k = this.player = { id: d.id, human: true, def: d, paint: d.paint, x: 0, z: 0, y: 0, yaw: 0, fs: 0, ls: 0, grounded: true, prog: 0, loc: { f: 0, lat: 0 }, place: 1, finished: false, steerOut: 0, vy: 0, air: false };
      k.soundId = G.Tuning.soundId(d.id, d.tune);
      this.karts = [k];
      this.startAt(o.startAt || (core.save.race && core.save.race.cityStart) || 'corniche');
      this.applyEnv();
      const car = this.car = M.car(d.id, d.paint, d.up, d.style), group = this.carGroup = new T.Group(); group.add(car); core.scene.add(group);
      const shadow = this.shadow = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ color: 0, alphaMap: core.blobMap, transparent: true, depthWrite: false, opacity: 0.6 }));
      shadow.rotation.x = -Math.PI / 2; const bb = new T.Box3().setFromObject(car), sz = bb.getSize(new T.Vector3()); shadow.scale.set(sz.x * 1.2, sz.z * 1.15, 1); core.scene.add(shadow);
      this.geom = G.car(d.id).geom;
      { const lv = G.Damage.level(core.save, d.id); if (lv > 0) { G.Damage.restore(car, lv); this.st.top *= 1 - 0.06 * lv; } }
      { const p = G.Tuning.perf(d.id, d.tune || {}); this.veh = new G.Vehicle(p.fig, p.st.top, this.geom); k.r = 0; }
      // the streets round the start, then traffic
      this.stream(true);
      this.traffic = { score: 0, mult: 1, comboT: 0, nearCount: 0, bestMult: 1, crashes: 0 };
      this.cars = [];
      this.npc = new G.DohaTraffic(this, G.pc ? 90 : 60); this.cars = this.npc.cars;
      this.npc.lights(this.timeNow === 'day' ? 1 : 2.2);
      for (let i = 0; i < this.npc.cars.length; i++) this.npc.spawn(this.npc.cars[i], k, 40, 600);
      this.fun = new G.CityFun(this);
      this.camYaw = k.yaw; this.orbit = 0; this.orbitP = 0; this.orbitIdle = 9; this.camPos = new T.Vector3(); this.camLook = new T.Vector3(); this.snap = true;
      this.snd = { v: 0 }; this.placeT = 0; this.seen = {}; this.limit = 0; this.limT = 0; this.lightK = 1;
      core.Music.update(null);
    }

    // ---------- materials ----------
    materials() {
      const Tx = G.Textures, tx = textures(), std = o => new T.MeshStandardMaterial(o);
      const bmat = (key, o) => { const [map, em] = tx[key]; const m = std(Object.assign({ map, emissive: 0xffffff, emissiveMap: em, vertexColors: true, roughness: 0.85 }, o)); this.lit.push([m, key === 'tower' || key === 'glass' ? 0.6 : 0.65]); return m; };
      const m = {
        road: std({ color: 0x8a8a92, roughness: 1, map: rep(Tx.colour('asphalt')), normalMap: rep(Tx.relief('asphalt')), roughnessMap: rep(Tx.gloss('asphalt')) }),
        roadT: std({ color: 0x55555c, roughness: 0.9, map: rep(Tx.colour('asphalt')), emissive: 0x302418, emissiveIntensity: 0.6 }),
        pave: std({ color: 0xc4bcae, roughness: 0.9, map: rep(Tx.colour('concrete')), polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
        kerb: std({ color: 0xe6e4de, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: 0.5, polygonOffsetUnits: 0.5 }),
        conc: std({ color: 0xc8c4bc, roughness: 0.85, map: rep(Tx.colour('concrete')) }),
        tunnel: std({ color: 0xd8d4c8, roughness: 0.6, emissive: 0x6a5a40, emissiveIntensity: 0.55 }),
        ceil: std({ color: 0x3a3c40, roughness: 0.9, side: T.DoubleSide }),
        tlight: std({ color: 0xfff0d0, emissive: 0xffe4b0, emissiveIntensity: 3 }),
        markW: std({ color: 0xeeeee8, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
        markY: std({ color: 0xf0c030, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
        sand: std({ color: 0xbcae94, roughness: 1, map: rep(Tx.colour('sand')), polygonOffset: true, polygonOffsetFactor: 3, polygonOffsetUnits: 3 }),
        grass: std({ color: 0x7aa050, roughness: 1, map: rep(Tx.colour('grass')), polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
        lot: std({ color: 0x77777f, roughness: 1, map: rep(Tx.colour('asphalt')), polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 }),
        sea: std({ color: 0x0f4a5e, roughness: 0.08, metalness: 0.1, envMapIntensity: 1.4, normalMap: rep(Tx.relief('asphalt')), normalScale: new T.Vector2(0.18, 0.18) }),
        seabed: new T.MeshBasicMaterial({ color: 0x082430 }),
        low: bmat('flats'), glass: bmat('tower', { roughness: 0.16, metalness: 0.58 }),
        plain: std({ color: 0xffffff, roughness: 0.85, vertexColors: true }),
        crown: new T.MeshBasicMaterial({ color: 0xffffff, vertexColors: true }),
        steel: std({ color: 0x9aa0a8, roughness: 0.45, metalness: 0.7 }),
        lampHead: std({ color: 0xfff6e8, emissive: 0xfff0d8, emissiveIntensity: 3 }),
        pool: new T.MeshBasicMaterial({ map: textures().pool, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0.5, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
        sigBox: std({ color: 0x1a1c20, roughness: 0.6 }),
        bulb: new T.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
        palm: std({ color: 0xffffff, roughness: 0.9, vertexColors: true }),
        radar: std({ color: 0x8c939b, roughness: 0.45, metalness: 0.45 }), radarDark: std({ color: 0x101418, roughness: 0.15, metalness: 0.7 }),
        flash: std({ color: 0x222222, emissive: 0xffffff, emissiveIntensity: 0 })
      };
      m.mosque = m.plain;
      return m;
    }

    // ---------- per-edge facts used everywhere ----------
    prep() {
      const D = this.D, E = D.e;
      // the half width of the widest road at each vertex: markings and pavements stop short of it
      this.vHalf = new Float32Array(D.nV);
      for (let i = 0; i < D.nE; i++) { const h = E.w[i] / 2; if (h > this.vHalf[E.v0[i]]) this.vHalf[E.v0[i]] = h; if (h > this.vHalf[E.v1[i]]) this.vHalf[E.v1[i]] = h; }
      // edges by 500 m tile (of their middle), to build the streets tile by tile
      const H = D.H; this.tileOf = (x, z) => [Math.floor((x - H.x0) / H.btile), Math.floor((z - H.z0) / H.btile)];
      this.tileEdges = new Map();
      const o = {};
      for (let i = 0; i < D.nE; i++) { Q().at(D, i, E.len[i] / 2, o); const [ti, tj] = this.tileOf(o.x, o.z), key = ti * 10000 + tj; (this.tileEdges.get(key) || this.tileEdges.set(key, []).get(key)).push(i); }
      // traffic lights: which of a junction's two phases each approach belongs to, and the controller's offset
      const nS = D.sig.length / 6; this.sigGroup = new Uint8Array(nS * 2); this.ctrlOff = new Float32Array(D.ctrlCount); const axis = new Float32Array(D.ctrlCount).fill(NaN);
      for (let c = 0; c < D.ctrlCount; c++) this.ctrlOff[c] = rnd() * 62;
      for (let k = 0; k < nS; k++) {
        const e = D.sig[k * 6 + 2], s = D.sig[k * 6 + 3], c = D.sig[k * 6 + 5]; Q().at(D, e, s, o);
        const b = Math.atan2(o.tx, -o.tz), a = ((b % Math.PI) + Math.PI) % Math.PI;
        if (isNaN(axis[c])) axis[c] = a;
        let d = Math.abs(a - axis[c]); d = Math.min(d, Math.PI - d);
        this.sigGroup[k * 2] = this.sigGroup[k * 2 + 1] = d > Math.PI / 4 ? 1 : 0;
      }
      // signals and crossings by tile
      this.tileSig = new Map(); for (let k = 0; k < nS; k++) { const [ti, tj] = this.tileOf(D.sig[k * 6], D.sig[k * 6 + 1]), key = ti * 10000 + tj; (this.tileSig.get(key) || this.tileSig.set(key, []).get(key)).push(k); }
      this.tileX = new Map(); for (let k = 0; k < D.xing.length / 2; k++) { const e = D.xing[k * 2]; Q().at(D, e, D.xing[k * 2 + 1], o); const [ti, tj] = this.tileOf(o.x, o.z), key = ti * 10000 + tj; (this.tileX.get(key) || this.tileX.set(key, []).get(key)).push(k); }
    }
    // the points of edge e between distances s0 and s1 along it, as [x, y, z]
    pts(e, s0, s1) {
      const D = this.D, E = D.e, P = D.pts, a = E.p0[e], n = E.pn[e], out = [], o = this.tmpA;
      s0 = Math.max(0, s0); s1 = Math.min(E.len[e], s1); if (s1 - s0 < 0.5) return out;
      Q().at(D, e, s0, o); out.push([o.x, o.y, o.z]);
      for (let k = 0; k < n; k++) { const c = D.cum[a + k]; if (c > s0 + 0.05 && c < s1 - 0.05) out.push([P[(a + k) * 3], P[(a + k) * 3 + 1], P[(a + k) * 3 + 2]]); }
      Q().at(D, e, s1, o); out.push([o.x, o.y, o.z]);
      return out;
    }
    // how far from each end of an edge the junction (if any) takes up
    cuts(e) { const D = this.D, E = D.e; return [D.deg[E.v0[e]] >= 3 ? this.vHalf[E.v0[e]] + 1.5 : 0, D.deg[E.v1[e]] >= 3 ? this.vHalf[E.v1[e]] + 1.5 : 0]; }

    // ---------- the ground: land, sea, lawns, car parks; one mesh per layer per 8 km ----------
    ground() {
      const D = this.D, H = D.H, gd = D.gDir, gv = D.gV, gi = D.gI, groups = new Map();
      this.seaTris = new Map();      // for "is this the sea": triangles by 100 m bin
      for (let r = 0; r < gd.length; r += 18) {
        const i = gd[r], j = gd[r + 1], ox = H.x0 + i * H.gtile, oz = H.z0 + j * H.gtile, sk = Math.floor(i / 4) * 100 + Math.floor(j / 4);
        let grp = groups.get(sk); if (!grp) groups.set(sk, grp = [new Builder(), new Builder(), new Builder(), new Builder(), ox, oz]);
        for (let L = 0; L < 4; L++) {
          const vo = gd[r + 2 + L * 4], vc = gd[r + 3 + L * 4], io = gd[r + 4 + L * 4], ic = gd[r + 5 + L * 4]; if (!ic) continue;
          const B = grp[L], base = B.pos.length / 3, y = [0, -0.35, 0.03, 0.025][L], sc = [14, 30, 6, 8][L];
          for (let v = 0; v < vc; v++) { const x = ox + gv[(vo + v) * 2] / 10, z = oz + gv[(vo + v) * 2 + 1] / 10; B.v(x, y, z, 0, 1, 0, x / sc, z / sc); }
          for (let t = 0; t < ic; t += 3) {
            const a = gi[io + t], b = gi[io + t + 1], c = gi[io + t + 2];
            // face up: counter-clockwise seen from above
            const ax = gv[(vo + a) * 2], az = gv[(vo + a) * 2 + 1], bx = gv[(vo + b) * 2], bz = gv[(vo + b) * 2 + 1], cx = gv[(vo + c) * 2], cz = gv[(vo + c) * 2 + 1];
            const cr = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
            if (cr > 0) B.idx.push(base + a, base + b, base + c); else B.idx.push(base + a, base + c, base + b);
            if (L === 1) {
              const tri = [ox + ax / 10, oz + az / 10, ox + bx / 10, oz + bz / 10, ox + cx / 10, oz + cz / 10];
              const x0 = Math.min(tri[0], tri[2], tri[4]), x1 = Math.max(tri[0], tri[2], tri[4]), z0 = Math.min(tri[1], tri[3], tri[5]), z1 = Math.max(tri[1], tri[3], tri[5]);
              for (let bi = Math.floor(x0 / 100); bi <= Math.floor(x1 / 100); bi++) for (let bj = Math.floor(z0 / 100); bj <= Math.floor(z1 / 100); bj++) { const key = bi * 100003 + bj; (this.seaTris.get(key) || this.seaTris.set(key, []).get(key)).push(tri); }
            }
          }
        }
      }
      const mats = [this.mats.sand, this.mats.sea, this.mats.grass, this.mats.lot];
      for (const grp of groups.values()) for (let L = 0; L < 4; L++) if (!grp[L].empty) { const m = grp[L].mesh(mats[L]); if (L === 1) m.receiveShadow = false; this.root.add(m); }
      // a dark sea floor far below, so no gap ever shows the sky
      const bed = new T.Mesh(new T.PlaneGeometry(80000, 80000), this.mats.seabed); bed.rotation.x = -Math.PI / 2; bed.position.y = -18; this.root.add(bed);
    }
    isSea(x, z) {
      const l = this.seaTris.get(Math.floor(x / 100) * 100003 + Math.floor(z / 100)); if (!l) return false;
      for (const t of l) {
        const d1 = (x - t[2]) * (t[1] - t[3]) - (t[0] - t[2]) * (z - t[3]), d2 = (x - t[4]) * (t[3] - t[5]) - (t[2] - t[4]) * (z - t[5]), d3 = (x - t[0]) * (t[5] - t[1]) - (t[4] - t[0]) * (z - t[1]);
        if (!((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0))) return true;
      }
      return false;
    }

    // ---------- roads ----------
    // the surface, kerbs, walls, tunnels and bridges of one edge, into a builder set
    road(S, e, opt) {
      const D = this.D, E = D.e, cls = E.cls[e], fl = E.fl[e], half = E.w[e] / 2, rk = Q().rank(cls), tunnel = fl & 2, bridge = fl & 4;
      const all = this.pts(e, 0, E.len[e]); if (all.length < 2) return;
      const lift = 0.012 * (6 - rk) + (e % 4) * 0.003;
      S.get(tunnel ? 'roadT' : 'road').ribbon(all, -half, half, lift, 7);
      const minY = Math.min(...all.map(p => p[1])), maxY = Math.max(...all.map(p => p[1]));
      if (tunnel) {
        // walls, a roof with a strip of lights, and the portals where the tunnel meets daylight
        S.get('tunnel').wall(all, -half - 0.4, 0, 5.8, 1, 4); S.get('tunnel').wall(all, half + 0.4, 0, 5.8, -1, 4);
        S.get('ceil').ribbon(all, -half - 0.4, half + 0.4, 5.8, 8, true);
        for (const w of [-half * 0.5, half * 0.5]) S.get('tlight').ribbon(all, w - 0.25, w + 0.25, 5.75, 4, true);
        for (const [end, v] of [[0, E.v0[e]], [1, E.v1[e]]]) {
          let open = false; const o = D.out;
          for (let q = o.off[v]; q < o.off[v + 1]; q++) if (!(E.fl[Math.abs(o.list[q]) - 1] & 2)) open = true;
          if (!open && D.deg[v] <= 1) open = true;
          const p = all[end ? all.length - 1 : 0]; if (!open || p[1] + 5.8 >= -0.05) continue;
          const q = all[end ? all.length - 2 : 1], tx = p[0] - q[0], tz = p[2] - q[2], l = Math.hypot(tx, tz) || 1, nx = -tz / l, nz = tx / l, w = half + 0.6;
          const A = [p[0] - nx * w, p[1] + 5.8, p[2] - nz * w], B = [p[0] + nx * w, p[1] + 5.8, p[2] + nz * w];
          S.get('conc').quad([A[0], A[1], A[2]], [B[0], B[1], B[2]], [B[0], 0.9, B[2]], [A[0], 0.9, A[2]], [tx / l, 0, tz / l], [[0, 0], [1, 0], [1, 1], [0, 1]]);
          S.get('conc').quad([B[0], A[1], B[2]], [A[0], A[1], A[2]], [A[0], 0.9, A[2]], [B[0], 0.9, B[2]], [-tx / l, 0, -tz / l], [[0, 0], [1, 0], [1, 1], [0, 1]]);
        }
        return;
      }
      const low = all.filter(p => p[1] < -0.25), high = all.filter(p => p[1] > 0.25);
      if (low.length > 1) {
        // an open cut down to an underpass: retaining walls up to the ground, with a barrier along the top
        S.get('conc').wall(low, -half - 0.2, 0, () => 0, 1, 4); S.get('conc').wall(low, half + 0.2, 0, () => 0, -1, 4);
        for (const w of [-half - 0.2, half + 0.2]) { S.get('conc').wall(low, w, () => 0, () => 1.0, 1, 4); S.get('conc').wall(low, w, () => 0, () => 1.0, -1, 4); }
      }
      if (high.length > 1 && maxY > 0.4) {
        const all2 = all; { const all = high;
        // up on a bridge or a ramp: parapets; a bridge has a deck and piers, a ramp has walls down to the ground
        S.get('conc').wall(all, -half - 0.25, 0, 1.0, -1, 4); S.get('conc').wall(all, -half - 0.05, 0, 1.0, 1, 4);
        S.get('conc').wall(all, half + 0.25, 0, 1.0, 1, 4); S.get('conc').wall(all, half + 0.05, 0, 1.0, -1, 4);
        S.get('conc').ribbon(all, -half - 0.25, -half - 0.05, 1.0, 4); S.get('conc').ribbon(all, half + 0.05, half + 0.25, 1.0, 4);
        if (bridge) {
          S.get('conc').ribbon(all, -half - 0.25, half + 0.25, -1.4, 8, true);
          S.get('conc').wall(all, -half - 0.25, -1.4, 0, -1, 4); S.get('conc').wall(all, half + 0.25, -1.4, 0, 1, 4);
          const o = this.tmpB;
          for (let s = 18; s < E.len[e] - 10; s += 32) {
            Q().at(D, e, s, o); if (o.y < 3) continue;
            const yaw = Math.atan2(o.tx, o.tz), w = Math.min(half * 0.7, 6);
            S.get('conc').geo(SH.box, o.x, 0, o.z, w * 2, o.y - 1.4, 1.6, yaw);
          }
        } else {
          S.get('conc').wall(all, -half - 0.25, p => 0, p => p[1], -1, 4); S.get('conc').wall(all, half + 0.25, p => 0, p => p[1], 1, 4);
        }
        }
      }
      // raised pavements with a kerb on town roads, broken at junctions
      if (opt && opt.pave && rk >= 2 && rk <= 4 && maxY < 0.4 && minY > -0.4 && !(fl & 16)) {
        const [c0, c1] = this.cuts(e), seg = this.pts(e, c0, E.len[e] - c1);
        if (seg.length > 1) for (const s of [1, -1]) { S.get('pave').ribbon(seg, s > 0 ? half : -half - 2.6, s > 0 ? half + 2.6 : -half, 0.004, 5); S.get('kerb').ribbon(seg, s > 0 ? half : -half - 0.22, s > 0 ? half + 0.22 : -half, 0.006, 2); }
      }
    }
    // lane lines, stop lines and zebra crossings for one edge (only built near the car)
    marks(S, e) {
      const D = this.D, E = D.e, rk = Q().rank(E.cls[e]), fl = E.fl[e], half = E.w[e] / 2, ow = fl & 1, lf = E.lf[e], lb = E.lb[e];
      if (rk >= 5 && !ow) return;                   // residential streets have no lines
      const lw = Math.min(3.65, E.w[e] / Math.max(1, lf + lb)), [c0, c1] = this.cuts(e), L = E.len[e];
      const lift = 0.012 * (6 - rk) + (e % 4) * 0.003 + 0.01;
      const solid = (w, key, s0, s1) => { const p = this.pts(e, s0, s1); if (p.length > 1) S.get(key).ribbon(p, w - 0.08, w + 0.08, lift, 4); };
      const dashed = (w, key) => { for (let s = c0 + 2; s < L - c1 - 4; s += 12) solid(w, key, s, s + 4); };
      if (ow) {
        const span = lf * lw / 2;
        solid(-span + 0.25, rk <= 2 ? 'markY' : 'markW', c0, L - c1); solid(span - 0.25, 'markW', c0, L - c1);
        for (let i = 1; i < lf; i++) dashed(-span + i * lw, 'markW');
      } else {
        if (rk <= 3) { solid(-0.15, 'markY', c0, L - c1); solid(0.15, 'markY', c0, L - c1); } else dashed(0, 'markW');
        for (let i = 1; i < lf; i++) dashed(i * lw, 'markW');
        for (let i = 1; i < lb; i++) dashed(-i * lw, 'markW');
        if (rk <= 3) { solid(lf * lw - 0.2, 'markW', c0, L - c1); solid(-lb * lw + 0.2, 'markW', c0, L - c1); }
      }
    }
    // the major roads (motorway to secondary and their links), built once for the whole map, in 1 km groups
    staticRoads() {
      const D = this.D, E = D.e, groups = new Map(), o = {};
      for (let e = 0; e < D.nE; e++) {
        if (Q().rank(E.cls[e]) > 3) continue;
        Q().at(D, e, E.len[e] / 2, o);
        const key = Math.floor(o.x / 2000) * 1000 + Math.floor(o.z / 2000) + 500000;
        let g = groups.get(key); if (!g) groups.set(key, g = { S: new BSet(), x: (Math.floor(o.x / 2000) + 0.5) * 2000, z: (Math.floor(o.z / 2000) + 0.5) * 2000 });
        this.road(g.S, e, { pave: true });
      }
      for (const g of groups.values()) { const grp = new T.Group(); g.S.meshes(this.mats, grp); this.root.add(grp); this.lod.push({ m: grp, x: g.x, z: g.z, range: this.FAR + 1000 }); }
    }

    // ---------- buildings ----------
    // records from the data for 500 m tile (ti, tj): calls fn(x[], z[], h, minh, kind) in world metres
    eachBuilding(ti, tj, fn) {
      const D = this.D, H = D.H, d = D.bTiles.get(ti * 10000 + tj); if (!d) return;
      const ox = H.x0 + ti * H.btile, oz = H.z0 + tj * H.btile, r = D.bRec; let p = d[0];
      for (let b = 0; b < d[1]; b++) {
        const n = r[p], h = r[p + 1] / 10, mn = r[p + 2] / 10, ty = r[p + 3], xs = new Float32Array(n), zs = new Float32Array(n);
        for (let k = 0; k < n; k++) { xs[k] = ox + r[p + 4 + k * 2] / 10; zs[k] = oz + r[p + 5 + k * 2] / 10; }
        p += 4 + n * 2;
        fn(xs, zs, h, mn, ty);
      }
    }
    // one building: walls with windows, a flat roof, and for some kinds a crown of light, a dome and a minaret
    building(S, xs, zs, h, mn, ty) {
      const kind = KIND[ty], n = xs.length, B = S.get(MAT[kind]), tints = TINT[kind] || TINT.flats;
      const r1 = rnd(), tint = tints[(r1 * tints.length) | 0]; B.tint(tint);
      const us = kind === 'tower' || kind === 'glass' ? 30 : kind === 'flats' ? 20 : kind === 'villa' ? 11 : kind === 'mall' ? 34 : 14, vs = kind === 'tower' || kind === 'glass' ? 36 : kind === 'villa' ? 7 : kind === 'mall' ? 12 : 21;
      let per = 0;
      for (let k = 0; k < n; k++) {
        const a = k, b = (k + 1) % n, dx = xs[b] - xs[a], dz = zs[b] - zs[a], l = Math.hypot(dx, dz) || 1, nx = dz / l, nz = -dx / l;
        B.quad([xs[b], mn, zs[b]], [xs[a], mn, zs[a]], [xs[a], h, zs[a]], [xs[b], h, zs[b]], [nx, 0, nz], [[(per + l) / us, mn / vs], [per / us, mn / vs], [per / us, h / vs], [(per + l) / us, h / vs]]);
        per += l;
      }
      // the roof
      const R = S.get('plain'); R.tint([tint[0] * 0.82, tint[1] * 0.82, tint[2] * 0.84]);
      const contour = []; for (let k = 0; k < n; k++) contour.push(new T.Vector2(xs[k], zs[k]));
      const tris = T.ShapeUtils.triangulateShape(contour, []);
      for (const [a, b, c] of tris) {
        const cr = (zs[b] - zs[a]) * (xs[c] - xs[a]) - (xs[b] - xs[a]) * (zs[c] - zs[a]);
        if (cr > 0) R.tri([xs[a], h, zs[a]], [xs[b], h, zs[b]], [xs[c], h, zs[c]], [0, 1, 0]); else R.tri([xs[a], h, zs[a]], [xs[c], h, zs[c]], [xs[b], h, zs[b]], [0, 1, 0]);
      }
      let cx = 0, cz = 0; for (let k = 0; k < n; k++) { cx += xs[k]; cz += zs[k]; } cx /= n; cz /= n;
      if (kind === 'tower' && h > 50) {
        const C = S.get('crown'); C.tint(CROWNS[(rnd() * CROWNS.length) | 0]);
        for (let k = 0; k < n; k++) { const a = k, b = (k + 1) % n, dx = xs[b] - xs[a], dz = zs[b] - zs[a], l = Math.hypot(dx, dz) || 1, nx = dz / l, nz = -dx / l, ex = nx * 0.12, ez = nz * 0.12; C.quad([xs[b] + ex, h - 2, zs[b] + ez], [xs[a] + ex, h - 2, zs[a] + ez], [xs[a] + ex, h - 0.6, zs[a] + ez], [xs[b] + ex, h - 0.6, zs[b] + ez], [nx, 0, nz], [[0, 0], [1, 0], [1, 1], [0, 1]]); }
      } else if (kind === 'mosque') {
        // a dome in the middle, a minaret at the far corner with a green light at the gallery
        let far = 0, fk = 0; for (let k = 0; k < n; k++) { const d = Math.hypot(xs[k] - cx, zs[k] - cz); if (d > far) { far = d; fk = k; } }
        const r = clamp(far * 0.38, 3, 11), mx = cx + (xs[fk] - cx) * 0.86, mz = cz + (zs[fk] - cz) * 0.86, mh = clamp(far * 1.6, 18, 38);
        R.tint(rnd() < 0.6 ? [0.97, 0.97, 0.95] : rnd() < 0.5 ? hex(0x6fb8b0) : hex(0xd8b45a)); R.geo(SH.dome, cx, h, cz, r, r * 0.95, r, 0); R.geo(SH.cyl, cx, h - 0.5, cz, r * 1.02, 1.2, r * 1.02, 0);
        R.tint([0.96, 0.95, 0.92]); R.geo(SH.cyl, mx, 0, mz, 1.6, mh, 1.6, 0); R.geo(SH.cyl, mx, mh * 0.78, mz, 2.3, 1.1, 2.3, 0); R.geo(SH.cone, mx, mh, mz, 1.7, 5, 1.7, 0);
        S.get('crown').tint(hex(0x40ff88)); S.get('crown').geo(SH.cyl, mx, mh * 0.78 + 1.1, mz, 2.0, 0.5, 2.0, 0);
      } else if ((kind === 'villa' || kind === 'flats') && h < 30 && rnd() < 0.5) {
        R.tint([0.92, 0.92, 0.94]); R.geo(SH.cyl, cx + (xs[0] - cx) * 0.4, h, cz + (zs[0] - cz) * 0.4, 0.7, 1.3, 0.7, 0);   // a water tank on the roof
      }
    }
    // the tall buildings (over 30 m), built once for the whole skyline
    skyline() {
      const D = this.D, groups = new Map();
      for (let k = 0; k < D.bDir.length; k += 4) {
        const ti = D.bDir[k], tj = D.bDir[k + 1];
        this.eachBuilding(ti, tj, (xs, zs, h, mn, ty) => {
          if (h <= 30) return;
          const key = Math.floor(ti / 4) * 1000 + Math.floor(tj / 4);
          let g = groups.get(key); if (!g) groups.set(key, g = { S: new BSet(), x: D.H.x0 + (Math.floor(ti / 4) + 0.5) * 2000, z: D.H.z0 + (Math.floor(tj / 4) + 0.5) * 2000 });
          this.building(g.S, xs, zs, h, mn, ty);
        });
      }
      for (const g of groups.values()) { const grp = new T.Group(); g.S.meshes(this.mats, grp); this.root.add(grp); this.lod.push({ m: grp, x: g.x, z: g.z, range: this.FAR + 1400 }); }
    }

    // ---------- the 500 m street tiles round the car ----------
    stream(now) {
      const k = this.player, D = this.D, H = D.H, R = this.NEAR, [ci, cj] = this.tileOf(k.x, k.z), n = Math.ceil(R / H.btile) + 1, want = [];
      for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) {
        const x = H.x0 + (i + 0.5) * H.btile, z = H.z0 + (j + 0.5) * H.btile, d = Math.hypot(x - k.x, z - k.z);
        if (d < R + H.btile * 0.7) want.push([d, i, j]);
      }
      want.sort((a, b) => a[0] - b[0]);
      const keep = new Set();
      for (const [d, i, j] of want) { const key = i * 10000 + j; keep.add(key); if (!this.tiles.has(key)) { if (now) this.buildTile(i, j); else if (!this.queue.some(q => q[0] === key)) this.queue.push([key, i, j, d]); } }
      // drop tiles well out of range
      for (const [key, t] of this.tiles) {
        const x = H.x0 + (t.i + 0.5) * H.btile, z = H.z0 + (t.j + 0.5) * H.btile;
        if (Math.hypot(x - k.x, z - k.z) > R + H.btile * 1.6) this.dropTile(key);
      }
      this.queue = this.queue.filter(q => keep.has(q[0]) && !this.tiles.has(q[0])).sort((a, b) => a[3] - b[3]);
    }
    buildTile(i, j) {
      const D = this.D, E = D.e, H = D.H, key = i * 10000 + j, S = new BSet(), F = new BSet(), grp = new T.Group();
      const t = { i, j, grp, cols: [], heads: [], lamps: 0 };
      const edges = this.tileEdges.get(key) || [];
      // streets
      for (const e of edges) { if (Q().rank(E.cls[e]) > 3) this.road(S, e, { pave: true }); this.marks(F, e); }
      // low buildings (the tall ones are in the skyline), and every building's outline for collisions
      seed = key % 2147483646 + 1;
      this.eachBuilding(i, j, (xs, zs, h, mn, ty) => {
        if (h <= 30) this.building(S, xs, zs, h, mn, ty);
        let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let q = 0; q < xs.length; q++) { x0 = Math.min(x0, xs[q]); x1 = Math.max(x1, xs[q]); z0 = Math.min(z0, zs[q]); z1 = Math.max(z1, zs[q]); }
        if (mn < 3) t.cols.push({ xs, zs, h, x0, x1, z0, z1 });
      });
      // stop lines and zebra crossings
      const xings = this.tileX.get(key) || [], o = this.tmpA;
      for (const q of xings) {
        const e = D.xing[q * 2], s = D.xing[q * 2 + 1], half = E.w[e] / 2, lift = 0.012 * (6 - Q().rank(E.cls[e])) + (e % 4) * 0.003 + 0.012;
        for (let w = -half + 0.6; w < half - 0.4; w += 1.1) { const p = this.pts(e, s - 1.8, s + 1.8); if (p.length > 1) F.get('markW').ribbon(p, w - 0.25, w + 0.25, lift, 4); }
      }
      t.detail = new T.Group(); grp.add(t.detail);
      this.furniture(t, edges, F);
      S.meshes(this.mats, grp); F.meshes(this.mats, t.detail);
      this.signals(t, key);
      this.root.add(grp); this.tiles.set(key, t);
    }
    dropTile(key) {
      const t = this.tiles.get(key); if (!t) return;
      this.root.remove(t.grp);
      t.grp.traverse(o => { if (o.geometry && !o.userData.shared) o.geometry.dispose(); });
      this.tiles.delete(key);
    }

    // ---------- street lights, palms, speed limit signs ----------
    furniture(t, edges, F) {
      const D = this.D, E = D.e, o = this.tmpA, poles = [], heads = [], pools = [], palms = [], signs = {};
      for (const e of edges) {
        const rk = Q().rank(E.cls[e]), fl = E.fl[e], half = E.w[e] / 2, L = E.len[e], ow = fl & 1, [c0, c1] = this.cuts(e);
        if (fl & 2) continue;                              // tunnels have their own lights
        const gap = rk <= 1 ? 45 : rk <= 3 ? 40 : rk === 4 ? 40 : 45, hgt = rk <= 1 ? 12 : rk <= 3 ? 10.5 : rk === 4 ? 9 : 7.5;
        // dual carriageways: lamps down the median (left edge); two-way roads: both sides in turn; small roads: one side
        for (let s = c0 + gap * 0.5, n = 0; s < L - c1 - 4; s += gap, n++) {
          Q().at(D, e, s, o);
          const side = ow ? (rk <= 3 && !(fl & 16) ? -1 : 1) : rk <= 3 ? (n % 2 ? 1 : -1) : 1, off = side * (half + (ow && side < 0 ? 1.2 : 1.6));
          const nx = -o.tz, nz = o.tx, x = o.x + nx * off, z = o.z + nz * off, y = o.y + (o.y > 0.4 ? 1 : o.y < -0.4 ? 0 : 0);
          if (o.y < -0.4) continue;                        // the open cuts have their lights on the walls above
          poles.push([x, y, z, hgt]);
          const ax = x - nx * side * 2.2, az = z - nz * side * 2.2; heads.push([ax, y + hgt, az, Math.atan2(nx, nz)]);
          pools.push([x - nx * side * 3.5, o.y + 0.05, z - nz * side * 3.5, rk <= 3 ? 11 : 8]);
        }
        // palms down the median of the big avenues, and the length of the Corniche
        const corn = /Corniche/i.test(D.names[E.name[e]]);
        if ((ow && rk <= 2 && !(fl & 22)) || corn) for (let s = c0 + 8; s < L - c1 - 6; s += corn ? 16 : 28) {
          Q().at(D, e, s, o); if (Math.abs(o.y) > 0.3) continue;
          const side = ow ? -1 : -1, x = o.x - o.tz * side * (half + 4), z = o.z + o.tx * side * (half + 4);
          if (!Q().surface(D, x, z, 0, this.tmpB, 1.5) && !this.isSea(x, z)) palms.push([x, z]);
        }
        // a speed limit sign near the start of each long main road
        if (rk <= 3 && L > 260 && !(fl & 8)) for (let s = 45; s < L - 100; s += 1100) {
          Q().at(D, e, s, o); if (Math.abs(o.y) > 6) continue;
          const x = o.x - o.tz * (half + 1.8), z = o.z + o.tx * (half + 1.8); (signs[E.ms[e]] || (signs[E.ms[e]] = [])).push([x, o.y, z, Math.atan2(o.tx, o.tz)]);
          if (!ow) { Q().at(D, e, L - s, o); const x2 = o.x + o.tz * (half + 1.8), z2 = o.z - o.tx * (half + 1.8); signs[E.ms[e]].push([x2, o.y, z2, Math.atan2(-o.tx, -o.tz)]); }
        }
      }
      const d = new T.Object3D(), inst = (geo, mat, list, set, shared) => {
        if (!list.length) return null;
        const im = new T.InstancedMesh(geo, mat, list.length); list.forEach((p, i) => { set(p); d.updateMatrix(); im.setMatrixAt(i, d.matrix); }); im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); im.userData.shared = shared; t.detail.add(im); return im;
      };
      const G2t = {
        trunk: (() => { const g = new T.CylinderGeometry(0.22, 0.34, 9, 6); g.translate(0, 4.5, 0); return g; })(),
        frond: (() => { const pos = [], idx = []; for (let f = 0; f < 8; f++) { const a = f / 8 * Math.PI * 2 + (f % 2) * 0.2, ca = Math.cos(a), sa = Math.sin(a), px = -sa, pz = ca; const pts = [[0, 9.3, 0], [2.2, 9.7, 0.55], [4.4, 8.4, 0.25], [5.2, 7.2, 0]]; const base = pos.length / 3; for (const [r, y, w] of pts) pos.push(ca * r + px * w, y, sa * r + pz * w, ca * r - px * w, y, sa * r - pz * w); for (let q = 0; q < 3; q++) { const i = base + q * 2; idx.push(i, i + 2, i + 1, i + 1, i + 2, i + 3); } } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; })()
      };
      const G2 = this.shapes || (this.shapes = {
        pole: (() => { const g = new T.CylinderGeometry(0.1, 0.17, 1, 6); g.translate(0, 0.5, 0); return g; })(), head: new T.BoxGeometry(0.55, 0.22, 1.5), arm: new T.BoxGeometry(0.1, 0.1, 2.4),
        pool: (() => { const g = new T.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); return g; })(),
        trunk: (() => { const g = new T.CylinderGeometry(0.22, 0.34, 9, 6); g.translate(0, 4.5, 0); return g; })(),
        frond: (() => { const pos = [], idx = []; for (let f = 0; f < 8; f++) { const a = f / 8 * Math.PI * 2 + (f % 2) * 0.2, ca = Math.cos(a), sa = Math.sin(a), px = -sa, pz = ca; const pts = [[0, 9.3, 0], [2.2, 9.7, 0.55], [4.4, 8.4, 0.25], [5.2, 7.2, 0]]; const base = pos.length / 3; for (const [r, y, w] of pts) pos.push(ca * r + px * w, y, sa * r + pz * w, ca * r - px * w, y, sa * r - pz * w); for (let q = 0; q < 3; q++) { const i = base + q * 2; idx.push(i, i + 2, i + 1, i + 1, i + 2, i + 3); } } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; })(),
        palm: (() => { const b = new Builder(); b.tint(hex(0x6a5238)); b.geo(G2t.trunk, 0, 0, 0, 1, 1, 1, 0); b.tint(hex(0x3f7030)); b.geo(G2t.frond, 0, 0, 0, 1, 1, 1, 0); b.tint(hex(0x3f7030)); const f2 = G2t.frond.clone(); f2.index.array.reverse(); f2.computeVertexNormals(); b.geo(f2, 0, 0, 0, 1, 1, 1, 0.2); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(b.pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(b.nor, 3)); g.setAttribute('color', new T.Float32BufferAttribute(b.col, 3)); g.setIndex(b.idx); return g; })(),
        sign: (() => { const g = new T.CircleGeometry(0.45, 20); return g; })(), post: (() => { const g = new T.CylinderGeometry(0.04, 0.04, 2.4, 5); g.translate(0, 1.2, 0); return g; })()
      });
      inst(G2.pole, this.mats.steel, poles, p => { d.position.set(p[0], p[1], p[2]); d.rotation.set(0, 0, 0); d.scale.set(1, p[3], 1); }, true);
      inst(G2.head, this.mats.lampHead, heads, p => { d.position.set(p[0], p[1], p[2]); d.rotation.set(0, p[3], 0); d.scale.set(1, 1, 1); }, true);
      t.pools = inst(G2.pool, this.mats.pool, pools, p => { d.position.set(p[0], p[1], p[2]); d.rotation.set(0, 0, 0); d.scale.set(p[3] * 2, 1, p[3] * 2); }, true);
      if (t.pools) t.pools.visible = this.timeNow !== 'day';
      inst(G2.palm, this.mats.palm, palms, p => { const s = 0.85 + ((p[0] * 7 + p[1] * 3) % 1 + 1) % 1 * 0.35; d.position.set(p[0], 0, p[1]); d.rotation.set(0, p[0] % 6, 0); d.scale.setScalar(s); }, true);
      for (const v in signs) {
        const m = this.signMats || (this.signMats = {}); const mat = m[v] || (m[v] = new T.MeshStandardMaterial({ map: limitTex(+v), transparent: true, alphaTest: 0.5, roughness: 0.6, emissive: 0xffffff, emissiveMap: limitTex(+v), emissiveIntensity: 0.25, side: T.DoubleSide }));
        inst(G2.post, this.mats.steel, signs[v], p => { d.position.set(p[0], p[1], p[2]); d.rotation.set(0, p[3], 0); d.scale.set(1, 1, 1); }, true);
        inst(G2.sign, mat, signs[v], p => { d.position.set(p[0], p[1] + 2.4, p[2]); d.rotation.set(0, p[3] + Math.PI, 0); d.scale.set(1, 1, 1); }, true);
      }
    }
    // traffic lights: a pole on the right-hand corner with an arm over the lanes, a signal head on the pole and two on the arm
    signals(t, key) {
      const D = this.D, E = D.e, list = this.tileSig.get(key); if (!list) return;
      const o = this.tmpA, poles = [], arms = [], heads = [];
      for (const k of list) {
        const e = D.sig[k * 6 + 2], s = D.sig[k * 6 + 3], mask = D.sig[k * 6 + 4], half = E.w[e] / 2, L = E.len[e];
        for (const dir of [1, -1]) {
          if (!(mask & (dir > 0 ? 1 : 2))) continue;
          // at a junction node the lights stand back from the crossing road
          const atEnd = (dir > 0 && s > L - 1) || (dir < 0 && s < 1), back = atEnd ? this.vHalf[dir > 0 ? E.v1[e] : E.v0[e]] + 2 : 0;
          Q().at(D, e, s - dir * back, o);
          const tx = o.tx * dir, tz = o.tz * dir, nx = -tz, nz = tx, lanes = dir > 0 ? E.lf[e] : E.lb[e], ow = E.fl[e] & 1, right = ow ? half : Math.min(half, lanes * 3.4);
          const px = o.x + nx * (right + 1.2), pz = o.z + nz * (right + 1.2), y = o.y, yaw = Math.atan2(-tx, -tz), arm = Math.min(lanes * 3.4, 10.5);
          poles.push([px, y, pz]); arms.push([px - nx * arm / 2, y + 6.4, pz - nz * arm / 2, Math.atan2(nx, nz), arm]);
          for (const a of [0.2, arm * 0.45, arm * 0.9]) heads.push([px - nx * a, y + (a < 1 ? 3.6 : 5.6), pz - nz * a, yaw, k, dir > 0 ? 0 : 1]);
        }
      }
      const d = new T.Object3D(), add = (geo, mat, list, set) => { const im = new T.InstancedMesh(geo, mat, list.length); list.forEach((p, i) => { set(p); d.updateMatrix(); im.setMatrixAt(i, d.matrix); }); im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); im.userData.shared = true; t.detail.add(im); return im; };
      const SG = this.sigShapes || (this.sigShapes = { pole: (() => { const g = new T.CylinderGeometry(0.15, 0.2, 6.6, 8); g.translate(0, 3.3, 0); return g; })(), arm: new T.BoxGeometry(0.16, 0.16, 1), head: new T.BoxGeometry(0.42, 1.15, 0.3), bulb: new T.CircleGeometry(0.13, 10) });
      add(SG.pole, this.mats.steel, poles, p => { d.position.set(p[0], p[1], p[2]); d.rotation.set(0, 0, 0); d.scale.set(1, 1, 1); });
      add(SG.arm, this.mats.steel, arms, p => { d.position.set(p[0], p[1], p[2]); d.rotation.set(0, p[3], 0); d.scale.set(1, 1, p[4]); });
      add(SG.head, this.mats.sigBox, heads, p => { d.position.set(p[0], p[1], p[2]); d.rotation.set(0, p[3], 0); d.scale.set(1, 1, 1); });
      // the bulbs: red, amber, green from the top, lit by the junction's controller
      const bulbs = new T.InstancedMesh(SG.bulb, this.mats.bulb, heads.length * 3); bulbs.userData.shared = true;
      heads.forEach((p, i) => { for (let q = 0; q < 3; q++) { d.position.set(p[0] - Math.sin(p[3]) * 0.16, p[1] + 0.35 - q * 0.35, p[2] - Math.cos(p[3]) * 0.16); d.rotation.set(0, p[3] + Math.PI, 0); d.updateMatrix(); bulbs.setMatrixAt(i * 3 + q, d.matrix); bulbs.setColorAt(i * 3 + q, new T.Color(0x202020)); } });
      bulbs.instanceMatrix.needsUpdate = true; bulbs.computeBoundingSphere(); t.detail.add(bulbs);
      t.heads = heads; t.bulbs = bulbs; t.headState = new Array(heads.length).fill('');
    }
    updateSignals() {
      const D = this.D, now = this.npc ? this.npc.t : this.t, col = new T.Color(), ON = { r: 0xff2a1a, a: 0xffb020, g: 0x30ff80 }, OFF = 0x1a1a1a;
      for (const t of this.tiles.values()) {
        if (!t.bulbs) continue; let dirty = false;
        t.heads.forEach((h, i) => {
          const k = h[4], st = G.DohaTraffic.lightState(this, D.sig[k * 6 + 5], this.sigGroup[k * 2 + h[5]], now);
          if (t.headState[i] === st) return; t.headState[i] = st; dirty = true;
          ['r', 'a', 'g'].forEach((c, q) => t.bulbs.setColorAt(i * 3 + q, col.setHex(st === c ? ON[c] : OFF).multiplyScalar(st === c ? 2.6 : 1)));
        });
        if (dirty) t.bulbs.instanceColor.needsUpdate = true;
      }
    }

    // ---------- speed radars ----------
    // Qatar's fixed radars: a grey column in the median watching both carriageways, or a camera box on a roadside
    // pole; a warning sign with the speed limit 150 m before each
    radars() {
      const D = this.D, E = D.e, o = {}, mats = this.mats;
      this.cams = [];
      for (let k = 0; k < D.cam.length / 6; k++) {
        const x = D.cam[k * 6], z = D.cam[k * 6 + 1], e = D.cam[k * 6 + 2], s = D.cam[k * 6 + 3], mask = D.cam[k * 6 + 4], ms = D.cam[k * 6 + 5], half = E.w[e] / 2, ow = E.fl[e] & 1;
        Q().at(D, e, s, o);
        const cx = o.x, cz = o.z, g = new T.Group(), nx = -o.tz, nz = o.tx;
        // a dual carriageway has a median to its left: the column goes there
        const median = ow && Q().rank(E.cls[e]) <= 3, side = median ? -1 : 1, off = side * (half + (median ? 1.4 : 1.8));
        const px = o.x + nx * off, pz = o.z + nz * off, y = Math.max(0, o.y);
        g.position.set(px, y, pz); g.rotation.y = Math.atan2(o.tx, o.tz);
        const add = (geo, mat, X, Y, Z, rx) => { const m = new T.Mesh(geo, mat); m.position.set(X, Y, Z); if (rx) m.rotation.x = rx; g.add(m); return m; };
        const flashes = [];
        if (median) {
          add(new T.BoxGeometry(1.1, 0.3, 0.9), mats.conc, 0, 0.15, 0);
          add(new T.CylinderGeometry(0.34, 0.38, 4.4, 8), mats.radar, 0, 2.5, 0).scale.set(1, 1, 0.82);
          add(new T.CylinderGeometry(0.36, 0.34, 0.25, 8), mats.radarDark, 0, 4.8, 0);
          for (const f of [-1, 1]) { add(new T.BoxGeometry(0.42, 0.8, 0.05), mats.radarDark, 0, 3.55, f * 0.3); flashes.push(add(new T.BoxGeometry(0.3, 0.18, 0.05), mats.flash, 0, 4.25, f * 0.3)); }
          for (const yy of [0.7, 1.1]) add(new T.CylinderGeometry(0.39, 0.39, 0.1, 8), new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0x666666, roughness: 0.4 }), 0, yy, 0).scale.set(1, 1, 0.84);
        } else {
          add(new T.CylinderGeometry(0.12, 0.16, 5.6, 8), mats.steel, 0, 2.8, 0);
          const box = add(new T.BoxGeometry(0.5, 0.55, 0.95), mats.radar, -0.5 * side, 5.3, 0, 0); box.rotation.x = 0;
          add(new T.BoxGeometry(0.36, 0.34, 0.06), mats.radarDark, -0.5 * side, 5.3, -0.49);
          flashes.push(add(new T.BoxGeometry(0.3, 0.2, 0.3), mats.flash, -0.5 * side, 5.75, -0.3));
          add(new T.BoxGeometry(0.8, 0.08, 0.08), mats.steel, -0.25 * side, 5.1, 0);
        }
        this.root.add(g); this.lod.push({ m: g, x: px, z: pz, range: 900 });
        // the warning sign 150 m before, on the right of each watched direction
        for (const dir of [1, -1]) {
          if (!(mask & (dir > 0 ? 1 : 2))) continue;
          Q().at(D, e, s - dir * 150, o); if (Math.abs(o.y) > 4) continue;
          const tx = o.tx * dir, tz = o.tz * dir, sx = o.x - tz * (half + 2), sz = o.z + tx * (half + 2), sg = new T.Group();
          sg.position.set(sx, o.y, sz); sg.rotation.y = Math.atan2(-tx, -tz);
          const post = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 2.8, 6), mats.steel); post.position.y = 1.4; sg.add(post);
          const r1 = new T.Mesh(new T.PlaneGeometry(1.0, 1.0), new T.MeshStandardMaterial({ map: textures().radarSign, roughness: 0.6, emissive: 0xffffff, emissiveMap: textures().radarSign, emissiveIntensity: 0.25 })); r1.position.set(0, 2.5, 0.04); sg.add(r1);
          const lm = new T.Mesh(new T.CircleGeometry(0.45, 24), new T.MeshStandardMaterial({ map: limitTex(ms), transparent: true, alphaTest: 0.5, roughness: 0.6, emissive: 0xffffff, emissiveMap: limitTex(ms), emissiveIntensity: 0.25 })); lm.position.set(0, 3.45, 0.04); sg.add(lm);
          this.root.add(sg); this.lod.push({ m: sg, x: sx, z: sz, range: 700 });
        }
        this.cams.push({ e, s, mask, ms, x: cx, z: cz, flashes, last: null });
      }
    }
    // a radar sees you cross its line going faster than the limit allows
    radarCheck(k) {
      const D = this.D, E = D.e, o = this.tmpB;
      for (const c of this.cams) {
        if (Math.abs(k.x - c.x) > 160 || Math.abs(k.z - c.z) > 160) { c.last = null; continue; }
        Q().at(D, c.e, c.s, o);
        const dx = k.x - o.x, dz = k.z - o.z, along = dx * o.tx + dz * o.tz, lat = Math.abs(dx * -o.tz + dz * o.tx);
        if (lat > E.w[c.e] / 2 + 5 || Math.abs((k.y || 0) - o.y) > 3) { c.last = null; continue; }
        if (c.last !== null && Math.sign(along) !== Math.sign(c.last) && Math.abs(along - c.last) < 20) {
          const dir = along > c.last ? 1 : -1;
          if (c.mask & (dir > 0 ? 1 : 2)) this.radarFlash(c, k);
        }
        c.last = along;
      }
      for (const c of this.cams) if (c.flashT > 0) { c.flashT -= 1 / 60; for (const f of c.flashes) f.material = c.flashT > 0 ? this.flashOn || (this.flashOn = new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 14 })) : this.mats.flash; }
    }
    radarFlash(c, k) {
      const kmh = Math.round(Math.abs(k.fs) * KMH), over = kmh - c.ms, R = this.core.save.race;
      R.cityCams = R.cityCams || {}; const id = 'r' + c.e + ':' + Math.round(c.s); if (kmh > (R.cityCams[id] || 0)) R.cityCams[id] = kmh;
      if (over < 10) { R.radarClean = (R.radarClean || 0) + 1; G.Achievements && G.Achievements.event('radar'); return; }
      // Qatar's published schedule: QR 500 at 10 km/h over, QR 100 more for every further 10, up to QR 1,000; points from 30 over
      const step = Math.min(5, Math.floor(over / 10) - 1), fine = 500 + step * 100, pts = [0, 0, 1, 2, 3, 4][step];
      const F = R.qatarFines = R.qatarFines || { count: 0, total: 0, points: 0 };
      F.count++; F.total += fine; F.points += pts;
      this.core.save.coins = Math.max(0, this.core.save.coins - Math.round(fine / 10)); this.core.write();   // the game takes a tenth in coins
      c.flashT = 0.25; for (const f of c.flashes) f.material = this.flashOn || (this.flashOn = new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 14 }));
      this.banner('SPEED RADAR  ' + kmh + ' km/h in a ' + c.ms + ' zone  ·  QR ' + fine + (pts ? '  ·  ' + pts + (pts > 1 ? ' points' : ' point') : ''), 'bad');
      this.core.Sound.play('ring'); this.screenFlash = 1;
      G.Achievements && G.Achievements.event('radar');
    }

    // ---------- where the drive starts ----------
    startAt(id) {
      const D = this.D, E = D.e, st = G.DohaPlaces.STARTS.find(s => s.id === id) || G.DohaPlaces.STARTS[0], [x, z] = D.P(...st.at), o = {};
      let best = null, bd = 1e9;
      for (const R of [80, 200, 400, 800]) {
        for (let gx = -R; gx <= R; gx += 30) for (let gz = -R; gz <= R; gz += 30) {
          Q().near(D, x + gx, z + gz, p => {
            const e = D.segEdge[p], rk = Q().rank(E.cls[e]);
            if (E.fl[e] & 6 || E.lf[e] < 1 || rk > 5 || (st.minor && rk <= 1) || (st.road && !st.road.test(D.names[E.name[e]]))) return;
            const ax = D.pts[p * 3], az = D.pts[p * 3 + 2], d = Math.hypot(ax - x, az - z);
            if (d < bd && Math.abs(D.pts[p * 3 + 1]) < 0.3) { bd = d; best = [e, D.cum[p]]; }
          });
        }
        if (best) break;
      }
      const k = this.player;
      if (!best) { k.x = x; k.z = z; k.y = 0; k.yaw = 0; return; }
      const [e, s] = best, n = E.lf[e], ow = E.fl[e] & 1, lw = Math.min(3.4, E.w[e] / Math.max(1, E.lf[e] + E.lb[e]));
      Q().at(D, e, Math.min(E.len[e] - 2, Math.max(2, s)), o);
      const off = ow ? (n - 1) / 2 * lw : (n - 0.5) * lw;
      k.x = o.x - o.tz * off; k.z = o.z + o.tx * off; k.y = o.y; k.yaw = Math.atan2(o.tx, -o.tz); k.fs = 0; k.vy = 0; k.air = false;
      this.startName = st.name;
    }

    // ---------- light and weather ----------
    applyEnv() {
      const core = this.core, tm = this.timeNow, wet = this.wetNow;
      let look;
      if (wet && tm !== 'night') look = core.look('city', 'rain');
      else if (tm === 'day') look = core.look('desert', 'day');
      else if (tm === 'sunset') look = core.look('city', 'day');
      else look = core.look('desert', 'night');
      this.rainOn = wet; core.rain.on = wet;
      if (core.tune) core.tune(Object.assign({ ssr: wet ? 1 : 0 }, tm === 'night' ? { flare: 0 } : {}));
      const cam = core.camera; cam.far = this.FAR; cam.updateProjectionMatrix();
      const air = look && look.air ? look.air : new T.Color(tm === 'night' ? 0x101936 : 0xbcd4ee);
      core.scene.fog = new T.Fog(air, tm === 'night' ? 1200 : 1000, this.FAR);
      const lit = tm === 'night' ? 1 : tm === 'sunset' ? 0.45 : 0.04;
      for (const [m, s] of this.lit) m.emissiveIntensity = s * lit;
      this.mats.crown.color.setScalar(tm === 'night' ? 2.2 : tm === 'sunset' ? 1.3 : 0.75);
      this.mats.lampHead.emissiveIntensity = tm === 'day' ? 0.3 : 3.2;
      this.mats.pool.opacity = tm === 'night' ? 0.55 : tm === 'sunset' ? 0.25 : 0;
      for (const t of this.tiles.values()) if (t.pools) t.pools.visible = tm !== 'day';
      this.mats.tlight.emissiveIntensity = 3; this.mats.tunnel.emissiveIntensity = tm === 'day' ? 0.35 : 0.55;
      this.mats.road.roughness = wet ? 0.45 : 1;
      if (this.npc) this.npc.lights(tm === 'day' ? 1 : 2.2);
      this.def.weather = tm === 'night' ? 'night' : wet ? 'rain' : 'day';
      const L = core.lights; if (L) this.baseLight = { sun: L.sun.intensity, sky: L.sky.intensity, fill: L.fill.intensity };
      if (this.carGroup) this.banner((tm === 'day' ? 'Daytime' : tm === 'sunset' ? 'Sunset' : 'Night') + (wet ? ' · rain' : ''), 'cool', true);
    }

    // ---------- driving ----------
    // ground under the car: the road surface nearest below, a jump ramp, or the sand
    groundAt(x, z, y) {
      const sf = Q().surface(this.D, x, z, y, this.sfo, 0.6);
      let h = sf ? sf.h : 0;
      const rp = this.fun && this.fun.rampAt(x, z); if (rp && rp.h > h - 0.5) h = Math.max(h, rp.h);
      return { h, sf, ramp: rp };
    }
    collide(k, rad) {
      const r = rad || 1.1, D = this.D, E = D.e; let hit = 0;
      // walls of tunnels and open cuts, and bridge parapets: keep within the road while down in it or up on it
      const sf = Q().surface(D, k.x, k.z, k.y || 0, this.tmpB, 2.5);
      if (sf && (Math.abs(sf.h) > 0.5) && Math.abs((k.y || 0) - sf.h) < 2.5 && !this.onRamp) {
        const lim = sf.half - r * 0.85;
        if (Math.abs(sf.lat) > lim) {
          // unless another road at this level carries on there (a slip road splitting off)
          const nx = -sf.tz, nz = sf.tx, tx = k.x + nx * Math.sign(sf.lat) * 1.5, tz = k.z + nz * Math.sign(sf.lat) * 1.5;
          const other = Q().surface(D, tx, tz, k.y || 0, this.tmpA, 0);
          if (!other || Math.abs(other.h - sf.h) > 1 || other.edge === sf.edge) { const push = Math.sign(sf.lat) * lim - sf.lat; k.x += nx * push; k.z += nz * push; hit = 1; }
        }
      }
      // buildings (not when down in a tunnel under them)
      if ((k.y || 0) > -1) {
        const [ti, tj] = this.tileOf(k.x, k.z);
        for (let i = ti - 1; i <= ti + 1; i++) for (let j = tj - 1; j <= tj + 1; j++) {
          const t = this.tiles.get(i * 10000 + j); if (!t) continue;
          for (const b of t.cols) {
            if (k.x < b.x0 - r || k.x > b.x1 + r || k.z < b.z0 - r || k.z > b.z1 + r || (k.y || 0) > b.h) continue;
            if (this.pushPoly(k, b.xs, b.zs, r)) hit = 1;
          }
        }
        for (const c of this.lmCols) {
          if (Math.abs(k.x - c.x) > 400 || Math.abs(k.z - c.z) > 400) continue;
          if (c.box) { const dx = k.x - c.x, dz = k.z - c.z; if (Math.abs(dx) < c.hx + r && Math.abs(dz) < c.hz + r) { const pu = c.hx + r - Math.abs(dx), pv = c.hz + r - Math.abs(dz); if (pu < pv) k.x = c.x + Math.sign(dx || 1) * (c.hx + r); else k.z = c.z + Math.sign(dz || 1) * (c.hz + r); hit = 1; } }
          else { const dx = k.x - c.x, dz = k.z - c.z, d = Math.hypot(dx, dz); if (d < c.r + r) { k.x = c.x + dx / (d || 1) * (c.r + r); k.z = c.z + dz / (d || 1) * (c.r + r); hit = 1; } }
        }
      }
      return hit;
    }
    // push a circle out of a polygon
    pushPoly(k, xs, zs, r) {
      const n = xs.length; let inside = false, bd = 1e9, bx = 0, bz = 0;
      for (let a = 0, b = n - 1; a < n; b = a++) {
        if ((zs[a] > k.z) !== (zs[b] > k.z) && k.x < (xs[b] - xs[a]) * (k.z - zs[a]) / (zs[b] - zs[a]) + xs[a]) inside = !inside;
        const dx = xs[b] - xs[a], dz = zs[b] - zs[a], L2 = dx * dx + dz * dz || 1e-6, t = clamp(((k.x - xs[a]) * dx + (k.z - zs[a]) * dz) / L2, 0, 1), px = xs[a] + dx * t, pz = zs[a] + dz * t, d = Math.hypot(k.x - px, k.z - pz);
        if (d < bd) { bd = d; bx = px; bz = pz; }
      }
      if (!inside && bd >= r) return false;
      const dx = k.x - bx, dz = k.z - bz, d = Math.hypot(dx, dz) || 1e-6, s = inside ? -1 : 1;
      k.x = bx + dx / d * s * r; k.z = bz + dz / d * s * r;
      return true;
    }
    vertical(k, dt) {
      const g = this.groundAt(k.x, k.z, k.y || 0);
      this.onRamp = !!(g.ramp && g.ramp.h > 0.05);
      if (k.air) {
        k.vy -= GRAV * dt; k.y += k.vy * dt;
        if (k.y <= g.h) {
          const fall = -k.vy; k.y = g.h; k.air = false; k.vy = 0; this.lastVy = 0;
          this.core.Sound.play('land', Math.min(1, fall / 20)); this.core.Haptics.buzz('land', fall); this.shake = Math.min(0.6, fall / 30); k.fs *= fall > 16 ? 0.8 : 0.96;
          this.fun.landed(k, Math.hypot(k.x - k.jx, k.z - k.jz));
        }
      } else {
        const vy = (g.h - k.y) / Math.max(dt, 1e-3);
        if (g.h < k.y - 0.9 || ((this.lastVy || 0) > 3 && vy < this.lastVy - 6)) {
          k.air = true; k.vy = Math.max(0, this.lastVy || 0); k.jx = k.x; k.jz = k.z; if (k.vy > 3) this.core.Sound.play('takeoff');
        } else { k.y = g.h; this.lastVy = vy; }
      }
      // gravity along the slope; the body follows the road's pitch
      let slope = 0;
      if (!k.air && g.sf && !this.onRamp) { const hx = Math.sin(k.yaw), hz = -Math.cos(k.yaw); slope = g.sf.gy * (hx * g.sf.tx + hz * g.sf.tz); k.fs -= GRAV * slope * dt * 0.95; }
      if (this.onRamp) slope = g.ramp.slope * ((Math.sin(k.yaw) * g.ramp.ramp.dir[0] - Math.cos(k.yaw) * g.ramp.ramp.dir[1]) >= 0 ? 1 : -1);
      this.groundPitch = Math.atan(slope);
      this.rs = g.sf;
    }
    update(dt, ctl) {
      this.stateT += dt;
      if (this.state === 'intro' && this.stateT > 0.8) { this.state = 'race'; this.stateT = 0; }
      const k = this.player, S = this.core.Sound;
      dt = Math.min(dt, 0.05);
      if (this.state === 'race') {
        this.t += dt;
        this.steerS = (this.steerS || 0) + (clamp(ctl.steer, -1, 1) - (this.steerS || 0)) * Math.min(1, dt * (Math.abs(ctl.steer) < 0.05 ? 18 : 16));
        const gas = ctl.gas ? 1 : 0, brake = ctl.brake || ctl.pedalBrake; this.braking = !!brake;
        const ox = k.x, oz = k.z;
        if (k.air) {
          const fx = Math.sin(k.yaw), fz = -Math.cos(k.yaw), rx = Math.cos(k.yaw), rz = Math.sin(k.yaw);
          k.x += (fx * k.fs + rx * k.ls) * dt; k.z += (fz * k.fs + rz * k.ls) * dt; k.yaw += (k.r || 0) * dt * 0.98;
        } else this.veh.step(k, { steer: this.steerS, gas, brake: !!brake, surface: this.rs || this.onRamp ? 'road' : 'grass', wet: this.wetNow }, dt);
        const fs = k.fs;
        // the sea: you can't drive into it (a bridge over it is fine)
        if (this.isSea(k.x, k.z) && !Q().surface(this.D, k.x, k.z, k.y, this.tmpA, 0)) { k.x = ox; k.z = oz; k.fs *= 0.3; k.ls = 0; }
        if (this.collide(k)) {
          const moved = Math.hypot(k.x - ox, k.z - oz) / Math.max(1e-3, dt);
          if (Math.abs(fs) > 9 && moved < Math.abs(fs) * 0.8) { S.play('bump', Math.min(1, Math.abs(fs) / 30)); this.shake = Math.min(0.5, Math.abs(fs) / 60); if (Math.abs(fs) > 16) G.Damage.hit(this.car, new T.Vector3(k.x + Math.sin(k.yaw) * 2, (k.y || 0) + 0.7, k.z - Math.cos(k.yaw) * 2), clamp(Math.abs(fs) / 500, 0.02, 0.12)); }
          k.fs *= 0.55; k.ls *= 0.5; k.r = (k.r || 0) * 0.4;
        }
        this.vertical(k, dt);
        k.prog += Math.hypot(k.x - ox, k.z - oz) / 2;
        k.vx = (k.x - ox) / dt; k.vz = (k.z - oz) / dt;
        this.crashCheck(k);
        this.radarCheck(k);
        this.where(dt, k);
        this.fun.update(dt, k);
      }
      if (this.state === 'race' && (this.timeSet === 'dynamic' || this.weatherSet === 'dynamic')) {
        this.envT += dt;
        if (this.timeSet === 'dynamic' && this.envT > this.nextTime) { this.nextTime = this.envT + 100; this.timeNow = { day: 'sunset', sunset: 'night', night: 'day' }[this.timeNow]; this.applyEnv(); }
        if (this.weatherSet === 'dynamic' && this.envT > this.nextWeather) { this.nextWeather = this.envT + 70 + rnd() * 150; this.wetNow = !this.wetNow; this.applyEnv(); }
      }
      this.npc.update(dt, k);
      // streets in and out, one tile at a time
      this.streamT = (this.streamT || 0) - dt; if (this.streamT <= 0) { this.streamT = 0.3; this.stream(false); }
      if (this.queue.length) { const t0 = performance.now(); while (this.queue.length && performance.now() - t0 < 7) { const [, i, j] = this.queue.shift(); this.buildTile(i, j); } }
      this.sigT = (this.sigT || 0) - dt; if (this.sigT <= 0) { this.sigT = 0.2; this.updateSignals(); }
      this.lodT = (this.lodT || 0) - dt; if (this.lodT <= 0) { this.lodT = 0.25; const c = this.core.camera.position; for (const t of this.lod) t.m.visible = Math.hypot(t.x - c.x, t.z - c.z) < t.range; for (const t of this.tiles.values()) if (t.detail) { const H = this.D.H; t.detail.visible = Math.hypot(H.x0 + (t.i + 0.5) * H.btile - c.x, H.z0 + (t.j + 0.5) * H.btile - c.z) < this.DETAIL + 360; } }
      this.tunnelLight(dt);
      this.pose(dt);
      this.camera(dt, ctl);
      if (this.mats.sea.normalMap) this.mats.sea.normalMap.offset.set(this.t * 0.01, this.t * 0.007);
      // the speed limit where you are
      this.limT -= dt; if (this.limT <= 0) { this.limT = 0.25; this.limit = this.rs ? this.D.e.ms[this.rs.edge] : 0; this.roadName = this.rs ? this.D.names[this.D.e.name[this.rs.edge]] : ''; }
      this.speeding = this.limit && Math.abs(k.fs) * KMH > this.limit + 5;
      if (!this.warmed) this.warmed = S.warm(k.soundId || k.id);
      this.snd.v += ((this.state === 'race' ? Math.abs(k.fs) / 1.9 : 0) - this.snd.v) * Math.min(1, dt * 7);
      const donut = this.veh && this.veh.donut > 0.3;
      S.drive({ car: k.soundId || k.id, theme: 'city', weather: 'night', dt, mode: donut ? 'ready' : 'run', charge: donut ? 1 : 0, speed: this.snd.v, grounded: !k.air, boost: false, spin: false, crashed: false, air: 0.6, slow: false,
        slip: k.air ? 0 : clamp(((this.veh.slip || 0) - 0.09) / 0.12, 0, 1) + (this.braking && Math.abs(k.fs) > 25 ? 0.3 : 0) });
      this.core.Music.update(this.core.muted ? null : 'city', 0.8);
      if (G.RaceUI && G.RaceUI.hud) G.RaceUI.hud(this);
    }
    // down in a covered tunnel the sun can't reach: only the tunnel lights
    tunnelLight(dt) {
      const L = this.core.lights, k = this.player; if (!L || !this.baseLight) return;
      const inT = this.rs && (this.D.e.fl[this.rs.edge] & 2) && (k.y || 0) < -1;
      this.lightK += ((inT ? 0.12 : 1) - this.lightK) * Math.min(1, dt * 4);
      L.sun.intensity = this.baseLight.sun * this.lightK; L.sky.intensity = this.baseLight.sky * (0.35 + 0.65 * this.lightK); L.fill.intensity = this.baseLight.fill * (0.4 + 0.6 * this.lightK);
      this.inTunnel = inT;
    }
    // bumping into traffic
    crashCheck(k) {
      const tf = this.traffic, ps = Math.abs(k.fs);
      for (const c of this.npc.cars) {
        if (!c.on) continue;
        const dx = c.x - k.x, dz = c.z - k.z; if (Math.abs(dx) > 14 || Math.abs(dz) > 14 || Math.abs((k.y || 0) - c.y) > 2.5) continue;
        const cf = Math.sin(c.yaw) * -dx - Math.cos(c.yaw) * -dz, cl = Math.cos(c.yaw) * -dx + Math.sin(c.yaw) * -dz;
        const along = -(dx * Math.sin(k.yaw) - dz * Math.cos(k.yaw)), lat = dx * Math.cos(k.yaw) + dz * Math.sin(k.yaw);
        if (Math.abs(cf) < c.kind.len / 2 + 1.0 && Math.abs(cl) < c.kind.wid / 2 + 0.95) {
          if (c.hit > 0) continue;
          c.hit = 1.5; tf.crashes++; tf.mult = 1; tf.comboT = 0;
          k.fs *= 0.35; k.ls += (lat > 0 ? -1 : 1) * 4; c.v *= 0.4;
          this.core.Sound.play('bump', Math.min(1, ps / 25)); this.core.Sound.play('horn');
          G.Damage.hit(this.car, new T.Vector3((c.x + k.x) / 2, (k.y || 0) + 0.7, (c.z + k.z) / 2), clamp(ps / 260, 0.03, 0.12)); this.shake = 0.4; this.banner('CRASH', 'bad');
        } else if (along < -2 && along > -12 && !c.passed && Math.abs(lat) < 3.6 && ps > c.v + 5 && c.hit <= 0) {
          c.passed = true; const close = Math.abs(lat) < 2.6, pts = Math.round((close ? 400 : 200) * tf.mult);
          tf.score += pts; tf.nearCount++; tf.mult = Math.min(10, tf.mult + (close ? 0.5 : 0.25)); tf.bestMult = Math.max(tf.bestMult, tf.mult); tf.comboT = 6;
          this.banner((close ? 'CLOSE CALL' : 'NEAR MISS') + '  +' + pts, close ? 'gold' : 'cool', true); this.core.Sound.play('near');
        } else if (along > 4) c.passed = false;
      }
      if (tf.mult > 1) { tf.comboT -= 1 / 60; if (tf.comboT <= 0) { tf.mult = Math.max(1, Math.round((tf.mult - 0.5) * 2) / 2); tf.comboT = tf.mult > 1 ? 2.5 : 0; } }
    }
    where(dt, k) {
      this.placeT -= dt; if (this.placeT > 0) return; this.placeT = 0.5;
      const D = this.D, P = G.DohaPlaces;
      let best = null, bd = 1e9; for (const d of P.DISTRICTS) { const [x, z] = D.P(d[1], d[2]), q = Math.hypot(k.x - x, k.z - z) / d[3]; if (q < 1 && q < bd) { bd = q; best = d[0]; } }
      if (best && best !== this.district) { this.district = best; if (this.t > 1) this.banner(best.toUpperCase(), 'cool'); }
      for (const l of P.MODELS.map(m => [m.name, m.at[0], m.at[1], 260]).concat(P.NAMED)) {
        const [x, z] = D.P(l[1], l[2]);
        if (Math.hypot(k.x - x, k.z - z) < l[3] && !(this.seen[l[0]] > this.t - 120)) { this.seen[l[0]] = this.t; if (this.t > 1) this.banner(l[0], 'gold', true); break; }
      }
    }
    banner(text, kind, small) { G.RaceUI.banner && G.RaceUI.banner(text, kind, small); }
    pose(dt) {
      const k = this.player, v = this.carGroup, g = this.geom;
      v.position.set(k.x, g.r - g.wy + (k.y || 0), k.z);
      const want = k.air ? clamp(Math.atan2(k.vy, Math.max(8, Math.abs(k.fs))) * 0.8, -0.5, 0.5) : (this.groundPitch || 0);
      this.airPitch = (this.airPitch || 0) + (want - (this.airPitch || 0)) * Math.min(1, dt * 8); v.rotation.set(this.airPitch, -k.yaw, 0, 'YXZ');
      const pitch = clamp(-(k.fs - (this.lastFs || 0)) / Math.max(dt, 1e-3) * 0.0015, -0.04, 0.04); this.lastFs = k.fs;
      this.pitch = (this.pitch || 0) + (pitch - (this.pitch || 0)) * Math.min(1, dt * 6);
      this.roll = (this.roll || 0) + (clamp(-(k.steerOut || 0) * Math.abs(k.fs) / 600, -0.05, 0.05) - (this.roll || 0)) * Math.min(1, dt * 5);
      this.car.rotation.set(this.pitch, 0, this.roll);
      const wheels = this.car.userData.wheels;
      if (wheels) for (let i = 0; i < 4; i++) { wheels[i].userData.spin.rotation.x -= k.fs / g.r * dt; if (i < 2) wheels[i].rotation.y = -clamp(k.steerOut || 0, -1, 1) * 0.4; }
      M.brake(this.car, this.braking && k.fs > 0.5 && !k.air);
      if (this.veh && this.veh.donut > 0.4) {
        this.smokeT = (this.smokeT || 0) - dt;
        if (this.smokeT <= 0) { this.smokeT = 0.05; const bx = -Math.sin(k.yaw) * 1.3, bz = Math.cos(k.yaw) * 1.3, sx = Math.cos(k.yaw) * 0.8, sz = Math.sin(k.yaw) * 0.8;
          for (const s of [-1, 1]) this.core.fx.smoke({ x: k.x + bx + sx * s, y: (k.y || 0) + 0.4, z: k.z + bz + sz * s }, 0); }
      }
      if (this.car.userData.dmg > 0.5) G.Damage.smoke(this.core.fx, this.car, { x: k.x + Math.sin(k.yaw) * 1.7, y: (k.y || 0) + 1.0, z: k.z - Math.cos(k.yaw) * 1.7 }, dt);
      const gy = k.air ? this.groundAt(k.x, k.z, k.y).h : (k.y || 0);
      this.shadow.position.set(k.x, gy + 0.12, k.z); this.shadow.rotation.z = -k.yaw; this.shadow.material.opacity = 0.6 / (1 + (k.air ? (k.y - gy) * 0.3 : 0));
    }
    camera(dt, ctl) {
      const cam = this.core.camera, k = this.player; ctl = (G.RaceUI && G.RaceUI.ctl) || ctl;
      if (cam.far !== this.FAR) { cam.far = this.FAR; cam.updateProjectionMatrix(); }
      if (ctl.camDX || ctl.camDY) { this.orbit += ctl.camDX * 0.008; this.orbitP = clamp(this.orbitP + ctl.camDY * 0.004, -0.2, 0.9); this.orbitIdle = 0; ctl.camDX = ctl.camDY = 0; }
      else this.orbitIdle += dt;
      if (this.orbitIdle > 1.6 && !ctl.camHold) { this.orbit *= Math.exp(-dt * 2.2); this.orbitP *= Math.exp(-dt * 2.2); }
      let d = k.yaw - this.camYaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
      this.camYaw += d * Math.min(1, dt * (this.snap ? 60 : 5));
      const a = this.camYaw + this.orbit, spd = Math.abs(k.fs), dist = (this.inTunnel ? 5.6 : 6.6) + spd * 0.035, h = 2.3 + this.orbitP * (this.inTunnel ? 1 : 6) + spd * 0.01;
      const want = new T.Vector3(k.x - Math.sin(a) * dist, (k.y || 0) + h, k.z + Math.cos(a) * dist);
      if (this.inTunnel) want.y = Math.min(want.y, (k.y || 0) + 4.4);
      if (this.snap) { this.camPos.copy(want); this.snap = false; } else { this.camPos.x += (want.x - this.camPos.x) * Math.min(1, dt * 8); this.camPos.z += (want.z - this.camPos.z) * Math.min(1, dt * 8); this.camPos.y += (want.y - this.camPos.y) * Math.min(1, dt * 10); }
      this.camLook.set(k.x + Math.sin(k.yaw) * 2, 1.1 + (k.y || 0), k.z - Math.cos(k.yaw) * 2);
      const sh = this.shake || 0; this.shake = Math.max(0, sh - dt);
      cam.position.copy(this.camPos); if (sh) cam.position.x += (Math.random() - 0.5) * sh * 0.4;
      cam.lookAt(this.camLook);
      const fov = 62 + clamp((spd - 20) / 30, 0, 1) * 10; if (Math.abs(cam.fov - fov) > 0.1) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 3); cam.updateProjectionMatrix(); }
    }
    cameraSnap() { this.snap = true; }

    // ---------- minimap: north up, round the car; the coast drawn once, the roads near you drawn live ----------
    drawMini() {
      if (CityWorld.land) return { sc: 1, ox: 0, oy: 0 };
      const D = this.D, H = D.H, S = 1 / 25, W = Math.ceil((H.x1 - H.x0) * S), Hh = Math.ceil((H.z1 - H.z0) * S);
      const c = document.createElement('canvas'); c.width = W; c.height = Hh; const x = c.getContext('2d');
      x.fillStyle = '#0f3550'; x.fillRect(0, 0, W, Hh);
      const gd = D.gDir, gv = D.gV, gi = D.gI;
      for (const [L, col] of [[0, '#2c2b31'], [2, '#26402a'], [3, '#36363e']]) {
        x.fillStyle = col; x.beginPath();
        for (let r = 0; r < gd.length; r += 18) {
          const ox = gd[r] * H.gtile, oz = gd[r + 1] * H.gtile, vo = gd[r + 2 + L * 4], io = gd[r + 4 + L * 4], ic = gd[r + 5 + L * 4];
          for (let t = 0; t < ic; t += 3) for (let q = 0; q < 3; q++) { const v = vo + gi[io + t + q], px = (ox + gv[v * 2] / 10) * S, pz = (oz + gv[v * 2 + 1] / 10) * S; q ? x.lineTo(px, pz) : x.moveTo(px, pz); }
        }
        x.fill();
      }
      CityWorld.land = { c, S };
      return { sc: 1, ox: 0, oy: 0 };
    }
    miniLive(x, W, Hh) {
      const D = this.D, H = D.H, E = D.e, k = this.player, L = CityWorld.land || (this.drawMini(), CityWorld.land);
      const sc = 0.12 / (1 + clamp(Math.abs(k.fs) / 50, 0, 1) * 0.5), ox = W / 2 - k.x * sc, oy = Hh / 2 - k.z * sc;
      const spanX = W / sc, spanZ = Hh / sc;
      x.drawImage(L.c, (k.x - spanX / 2 - H.x0) * L.S, (k.z - spanZ / 2 - H.z0) * L.S, spanX * L.S, spanZ * L.S, 0, 0, W, Hh);
      // roads: each edge in view once, the big ones last and widest
      const stamp = this.miniStamp = (this.miniStamp || 0) + 1, seen = this.miniSeen || (this.miniSeen = new Uint32Array(D.nE)), byRank = [[], [], [], [], [], [], []];
      const g = D.grid, i0 = Math.max(0, Math.floor((k.x - spanX / 2 - g.x0) / 40)), i1 = Math.min(g.nx - 1, Math.floor((k.x + spanX / 2 - g.x0) / 40)), j0 = Math.max(0, Math.floor((k.z - spanZ / 2 - g.z0) / 40)), j1 = Math.min(g.nz - 1, Math.floor((k.z + spanZ / 2 - g.z0) / 40));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const c = j * g.nx + i; for (let q = g.off[c]; q < g.off[c + 1]; q++) { const e = D.segEdge[g.list[q]]; if (seen[e] !== stamp) { seen[e] = stamp; byRank[Q().rank(E.cls[e])].push(e); } } }
      x.lineCap = 'round'; x.lineJoin = 'round';
      const COL = ['#ffc45a', '#ffd88a', '#f2f4fa', '#dfe4f0', '#b9c2d6', '#8e98ae', '#8e98ae'], WID = [3.4, 3.2, 2.8, 2.3, 1.8, 1.2, 1.2];
      for (let r = 6; r >= 0; r--) {
        if (!byRank[r].length) continue; x.strokeStyle = COL[r]; x.lineWidth = WID[r]; x.beginPath();
        for (const e of byRank[r]) { const a = E.p0[e]; for (let q = 0; q < E.pn[e]; q++) { const px = D.pts[(a + q) * 3] * sc + ox, pz = D.pts[(a + q) * 3 + 2] * sc + oy; q ? x.lineTo(px, pz) : x.moveTo(px, pz); } }
        x.stroke();
      }
      // radars, landmarks and traffic
      x.fillStyle = '#ff4a4a'; for (const c of this.cams) { const px = c.x * sc + ox, pz = c.z * sc + oy; if (px > -4 && px < W + 4 && pz > -4 && pz < Hh + 4) { x.beginPath(); x.arc(px, pz, 2.6, 0, 7); x.fill(); } }
      x.fillStyle = '#ff7ab0'; for (const m of G.DohaPlaces.MODELS) { const [mx, mz] = D.P(...m.at), px = mx * sc + ox, pz = mz * sc + oy; if (px > -4 && px < W + 4 && pz > -4 && pz < Hh + 4) { x.beginPath(); x.arc(px, pz, 2.8, 0, 7); x.fill(); } }
      this.npc.draw(x, { sc, ox, oy });
      return { sc, ox, oy };
    }
    end() { }
    dispose() {
      if (this.fun) this.fun.dispose();
      G.Damage.store(this.core.save, this.player.id, this.car.userData.dmg || 0);
      G.Achievements.event('km', this.player.prog * 2 / 1000);
      this.core.write(); G.Board.submit(this.core.save);
      const scene = this.core.scene, L = this.core.lights;
      if (L && this.baseLight) { L.sun.intensity = this.baseLight.sun; L.sky.intensity = this.baseLight.sky; L.fill.intensity = this.baseLight.fill; }
      this.core.rain.on = false; scene.fog = null;
      scene.remove(this.carGroup); M.dispose(this.car); scene.remove(this.shadow); this.shadow.geometry.dispose(); this.shadow.material.dispose();
      for (const key of [...this.tiles.keys()]) this.dropTile(key);
      this.root.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { m.dispose(); }); });
      for (const k in this.shapes || {}) this.shapes[k].dispose(); for (const k in this.sigShapes || {}) this.sigShapes[k].dispose();
      scene.remove(this.root);
      this.core.Sound.drive({});
    }
  }
  CityWorld.mergeVehicle = mergeVehicle;
  G.CityWorld = CityWorld;
})(globalThis.G = globalThis.G || {});
