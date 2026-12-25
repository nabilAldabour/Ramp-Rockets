// Traffic mode: a night highway full of traffic. Weave through it flat out: near misses build a multiplier,
// speed earns points, a crash wipes the multiplier and a slice of the score.
(function (G) {
  const T = THREE, clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  // ---------- lightweight traffic vehicles (a few hundred triangles each) ----------
  const KINDS = [
    { id: 'sedan', len: 4.7, wid: 1.85, h: 1.45, cab: [0.18, 0.62], roofH: 0.55, speed: [17, 23], w: 4 },
    { id: 'hatch', len: 4.1, wid: 1.78, h: 1.5, cab: [0.1, 0.78], roofH: 0.6, speed: [16, 22], w: 3 },
    { id: 'suv', len: 4.9, wid: 1.95, h: 1.8, cab: [0.12, 0.85], roofH: 0.7, speed: [16, 21], w: 3 },
    { id: 'van', len: 5.2, wid: 2.0, h: 2.2, cab: [0.0, 1.0], roofH: 1.2, speed: [15, 19], w: 2 },
    { id: 'truck', len: 8.5, wid: 2.45, h: 3.3, cab: [0.0, 0.22], roofH: 0, box: true, speed: [13, 17], w: 2 },
    { id: 'bus', len: 11.5, wid: 2.5, h: 3.1, cab: [0.0, 1.0], roofH: 0, bus: true, speed: [12, 15], w: 1 }
  ];
  const COLORS = [0xd8dce2, 0x1c1f26, 0x8a9099, 0x2a3e66, 0x6b1a1e, 0xe6e6e0, 0x3a4a3a, 0x9a7a4a, 0x2b2f38, 0xb0b6be, 0x1e4b8a, 0xc23a28];
  let mats = null;
  function materials() {
    if (mats) return mats;
    mats = {
      glass: new T.MeshStandardMaterial({ color: 0x0c1118, roughness: 0.1, metalness: 0.6 }),
      tyre: new T.MeshStandardMaterial({ color: 0x15161a, roughness: 0.9 }),
      trim: new T.MeshStandardMaterial({ color: 0x0e0f12, roughness: 0.6 }),
      head: new T.MeshStandardMaterial({ color: 0xfff6e0, emissive: 0xfff2d0, emissiveIntensity: 2.2 }),
      tail: new T.MeshStandardMaterial({ color: 0x5a0000, emissive: 0xff1a10, emissiveIntensity: 2.4 }),
      blink: new T.MeshStandardMaterial({ color: 0x5a3000, emissive: 0xffa010, emissiveIntensity: 2.4 }),
      box: new T.MeshStandardMaterial({ color: 0xe4e6ea, roughness: 0.7 })
    };
    mats.paints = COLORS.map(c => new T.MeshStandardMaterial({ color: c, roughness: 0.35, metalness: 0.45 }));
    return mats;
  }
  const geoCache = {};
  const box = (w, h, l) => { const k = w + ',' + h + ',' + l; return geoCache[k] || (geoCache[k] = new T.BoxGeometry(w, h, l)); };
  const wheelGeo = new T.CylinderGeometry(0.36, 0.36, 0.26, 14).rotateZ(Math.PI / 2);
  function add(g, geo, mat, x, y, z) { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; }
  function vehicle(kind, paintMat) {
    const M = materials(), g = new T.Group(), L = kind.len, W = kind.wid, H = kind.h, paint = paintMat || M.paints[(Math.random() * M.paints.length) | 0];
    const base = 0.32, bodyH = kind.box || kind.bus ? H - base : (H - base) * 0.48;
    // lower body (nose is at -z)
    if (kind.box) {
      add(g, box(W, 2.0, 2.0), paint, 0, base + 1.0, -L / 2 + 1.0);                          // cab
      add(g, box(W * 0.98, 0.7, 0.05), M.glass, 0, base + 1.45, -L / 2 - 0.01);
      add(g, box(W, H - base - 0.2, L - 2.3), M.box, 0, base + (H - base) / 2 + 0.1, 1.1);   // box body
      add(g, box(W * 0.9, 0.3, L - 2.3), M.trim, 0, base + 0.1, 1.1);
    } else if (kind.bus) {
      add(g, box(W, bodyH, L), paint, 0, base + bodyH / 2, 0);
      for (const s of [-1, 1]) add(g, box(0.03, 0.9, L * 0.86), M.glass, s * (W / 2 + 0.01), base + bodyH * 0.66, 0.2);
      add(g, box(W * 0.94, 1.1, 0.04), M.glass, 0, base + bodyH * 0.62, -L / 2 - 0.01);
    } else {
      add(g, box(W, bodyH, L), paint, 0, base + bodyH / 2, 0);
      const c0 = -L / 2 + L * (0.22 + kind.cab[0] * 0.5), c1 = -L / 2 + L * Math.min(0.98, 0.55 + kind.cab[1] * 0.42), cl = c1 - c0;
      add(g, box(W * 0.9, kind.roofH, cl), paint, 0, base + bodyH + kind.roofH / 2, (c0 + c1) / 2);
      for (const s of [-1, 1]) add(g, box(0.02, kind.roofH * 0.72, cl * 0.92), M.glass, s * W * 0.452, base + bodyH + kind.roofH * 0.5, (c0 + c1) / 2);
      add(g, box(W * 0.84, kind.roofH * 0.72, 0.03), M.glass, 0, base + bodyH + kind.roofH * 0.5, c0 - 0.005);
      add(g, box(W * 0.84, kind.roofH * 0.7, 0.03), M.glass, 0, base + bodyH + kind.roofH * 0.5, c1 + 0.005);
    }
    // lamps and bumpers
    const ly = base + (kind.box ? 0.45 : bodyH * 0.62);
    for (const s of [-1, 1]) {
      add(g, box(W * 0.2, 0.12, 0.04), M.head, s * W * 0.34, ly, -L / 2 - 0.02);
      add(g, box(W * 0.22, 0.14, 0.04), M.tail, s * W * 0.36, ly + (kind.bus || kind.box ? 0.2 : 0), L / 2 + 0.02);
    }
    const blinkL = add(g, box(0.12, 0.1, 0.05), M.blink, -W * 0.47, ly, L / 2 + 0.03), blinkR = add(g, box(0.12, 0.1, 0.05), M.blink, W * 0.47, ly, L / 2 + 0.03);
    add(g, box(W * 1.01, 0.2, 0.12), M.trim, 0, base + 0.06, -L / 2); add(g, box(W * 1.01, 0.2, 0.12), M.trim, 0, base + 0.06, L / 2);
    // wheels
    const axles = kind.bus || kind.box ? [-L / 2 + 1.6, L / 2 - 1.7] : [-L / 2 + L * 0.19, L / 2 - L * 0.19];
    for (const z of axles) for (const s of [-1, 1]) add(g, wheelGeo, M.tyre, s * (W / 2 - 0.12), 0.36, z);
    g.userData.blink = [blinkL, blinkR];
    return g;
  }

  // ---------- the traffic system ----------
  class Traffic {
    constructor(race, track, scene) {
      this.race = race; this.tr = track; this.scene = scene; this.cars = [];
      const lanes = track.def.lanes || 4, laneW = track.halfWidth * 2 / lanes;
      this.lanes = Array.from({ length: lanes }, (_, i) => -track.halfWidth + laneW * (i + 0.5));
      this.laneW = laneW;
      const pool = []; for (const k of KINDS) for (let i = 0; i < k.w; i++) pool.push(k);
      const count = track.def.traffic || 34;
      for (let i = 0; i < count; i++) {
        const kind = pool[(Math.random() * pool.length) | 0], mesh = vehicle(kind);
        scene.add(mesh);
        this.cars.push({ kind, mesh, f: 0, lat: 0, lane: 0, want: 0, speed: 0, blinkT: 0, passed: false, hit: 0 });
      }
      this.score = 0; this.mult = 1; this.comboT = 0; this.nearCount = 0; this.bestMult = 1; this.crashes = 0; this.speedAcc = 0;
    }
    gap(a, b) { const N = this.tr.N; let d = (a - b) % N; if (d > N / 2) d -= N; if (d < -N / 2) d += N; return d * this.tr.ds; }   // metres a is ahead of b
    place(c, pf, minAhead, maxAhead) {
      for (let tries = 0; tries < 12; tries++) {
        const lane = (Math.random() * this.lanes.length) | 0, f = pf + (minAhead + Math.random() * (maxAhead - minAhead)) / this.tr.ds;
        const clash = this.cars.some(o => o !== c && o.placed && o.lane === lane && Math.abs(this.gap(o.f, f)) < 16);
        if (clash && tries < 11) continue;
        c.f = ((f % this.tr.N) + this.tr.N) % this.tr.N; c.lane = lane; c.lat = c.want = this.lanes[lane];
        c.speed = c.kind.speed[0] + Math.random() * (c.kind.speed[1] - c.kind.speed[0]) - lane * 0.6;   // right lanes a touch slower
        c.passed = false; c.hit = 0; c.placed = true; c.laneT = 4 + Math.random() * 10;
        return;
      }
    }
    spawn(pf, from) { this.cars.forEach((c, i) => this.place(c, pf, (from || 25) + i * 14, (from || 25) + 15 + i * 14)); }
    update(dt, k, race) {
      const tr = this.tr, pf = k.loc.f, plat = k.loc.lat, ps = Math.abs(k.fs), N = tr.N;
      for (const c of this.cars) {
        let d = this.gap(c.f, pf);
        if (d < -90 || d > 520) { this.place(c, pf, 280, 480); d = this.gap(c.f, pf); }
        // keep a safe distance to the car ahead in the lane; sometimes change lanes
        let lead = Infinity;
        for (const o of this.cars) if (o !== c && Math.abs(o.lat - c.lat) < this.laneW * 0.7) { const g = this.gap(o.f, c.f); if (g > 0 && g < lead) lead = g; }
        const target = lead < 18 ? Math.min(c.speed, c.speed * (lead - 8) / 10) : c.speed;
        c.v = c.v === undefined ? c.speed : c.v + (Math.max(0, target) - c.v) * Math.min(1, dt * 1.5);
        c.laneT -= dt;
        if (c.laneT <= 0 && Math.abs(c.lat - c.want) < 0.1) {
          c.laneT = 5 + Math.random() * 12;
          const nl = c.lane + (Math.random() < 0.5 ? -1 : 1);
          if (nl >= 0 && nl < this.lanes.length && !this.cars.some(o => o !== c && o.lane === nl && Math.abs(this.gap(o.f, c.f)) < 14)) { c.blinkT = 1.6; c.blinkDir = nl > c.lane ? 1 : -1; c.nextLane = nl; }
        }
        if (c.blinkT > 0) { c.blinkT -= dt; if (c.blinkT <= 0) { c.lane = c.nextLane; c.want = this.lanes[c.lane]; } }
        c.lat += clamp(c.want - c.lat, -1.6 * dt, 1.6 * dt);
        if (c.hit > 0) { c.hit -= dt; c.v *= 1 - dt * 1.5; }
        c.f = (c.f + c.v * dt / tr.ds) % N;
        // place the mesh on the road
        const p = tr.point(c.f, c.lat), t = tr.tangent(c.f), m = c.mesh;
        m.position.set(p.x, tr.yAt(c.f), p.z);
        m.rotation.y = Math.atan2(-t.x, -t.z) + (c.want - c.lat) * 0.05;
        const on = c.blinkT > 0 && (c.blinkT * 3 % 1) < 0.5;
        m.userData.blink[0].scale.setScalar(on && c.blinkDir < 0 ? 1.8 : 0.001);
        m.userData.blink[1].scale.setScalar(on && c.blinkDir > 0 ? 1.8 : 0.001);
        // the player: crash, near miss
        const dl = c.lat - plat, half = c.kind.len / 2 + 2.0, wid = c.kind.wid / 2 + 0.95;
        if (race.state === 'race' && Math.abs(d) < half && Math.abs(dl) < wid && c.hit <= 0 && k.grounded) {
          c.hit = 1.2; this.crash(k, c, dl, race);
        } else if (!c.passed && d < -c.kind.len / 2 - 1.5 && d > -c.kind.len / 2 - 12) {
          c.passed = true;
          if (race.state === 'race' && Math.abs(dl) < this.laneW * 1.05 && ps > c.v + 4 && c.hit <= 0) this.near(Math.abs(dl), ps, race);
        } else if (d > 0) c.passed = false;
      }
      if (this.gate && race.state === 'race' && k.prog >= this.cpNext) {
        const add = Math.max(12, 25 - this.cpCount); race.timeLeft += add; this.cpCount++; this.score += Math.round(1000 * this.mult);
        race.banner('CHECKPOINT  +' + add + 's', 'cool'); race.core.Sound.play('lap');
        this.cpNext += this.cpEvery; this.placeGate();
      }
      // speed points while flat out, the combo timer runs down
      const kmh = ps * 3.6 * 1.9;
      if (race.state === 'race') {
        if (kmh > 160) { this.speedAcc += (kmh - 160) * dt * 0.6 * this.mult; const n = Math.floor(this.speedAcc); this.score += n; this.speedAcc -= n; }
        if (this.mult > 1) { this.comboT -= dt; if (this.comboT <= 0) { this.mult = Math.max(1, Math.round((this.mult - 0.5) * 2) / 2); this.comboT = this.mult > 1 ? 2.5 : 0; } }
      }
    }
    near(dl, ps, race) {
      const close = dl < this.laneW * 0.62, pts = Math.round((close ? 400 : 200) * this.mult);
      this.score += pts; this.nearCount++; G.Achievements.event('near');
      this.mult = Math.min(10, this.mult + (close ? 0.5 : 0.25)); this.bestMult = Math.max(this.bestMult, this.mult); this.comboT = 6;
      race.banner((close ? 'CLOSE CALL' : 'NEAR MISS') + '  +' + pts, close ? 'gold' : 'cool', true);
      race.core.Sound.play('near'); if (close && Math.random() < 0.45) race.core.Sound.play('horn', 0.4);   // the driver you just squeezed past lets you know
      race.fovKick = Math.max(race.fovKick || 0, close ? 6 : 4);
    }
    crash(k, c, dl, race) {
      this.crashes++; race.core.Sound.play('horn');
      const tm = race.tmode, lost = tm === 'attack' ? Math.round(this.score * 0.25) : 0;
      this.score -= lost; this.mult = 1; this.comboT = 0;
      if (tm === 'check') race.timeLeft = Math.max(0, race.timeLeft - 4);
      k.fs = Math.min(k.fs, c.v * 0.7); k.ls += (dl > 0 ? -1 : 1) * 6; k.spinT = Math.max(k.spinT || 0, 0.35);
      c.v *= 0.6;
      race.banner(race.tmode === 'attack' ? 'CRASH  -' + lost : race.tmode === 'check' ? 'CRASH  -4s' : 'CRASH', 'bad');
      race.core.Sound.play('bump', 1); race.shake = Math.max(race.shake || 0, 0.4);
      if (race.dmgCar) G.Damage.hit(race.dmgCar, new T.Vector3(k.x + (k.fwdX || 0) * 2.1 - (k.fwdZ || 0) * (dl > 0 ? -0.8 : 0.8), k.y + 0.6, k.z + (k.fwdZ || 0) * 2.1 + (k.fwdX || 0) * (dl > 0 ? -0.8 : 0.8)), 0.1);
      race.core.fx.burst(new T.Vector3(k.x, k.y + 0.8, k.z), 0xffd27a, 30, 8, 0);
    }
    // a local frame on the road: origin at sample f, x across (right), z along
    frame(f) { const tr = this.tr, p = tr.point(f, 0), t = tr.tangent(f), g = new T.Group(); g.position.set(p.x, tr.yAt(f), p.z); g.rotation.y = Math.atan2(-t.x, -t.z); return g; }
    // checkpoint rush: gates every 800 m add time
    checkpoints(k) { this.cpEvery = 800 / this.tr.ds; this.cpNext = k.prog + this.cpEvery; this.cpCount = 0; this.gate = this.makeGate(); this.placeGate(); }
    makeGate() {
      const g = new T.Group(), w = this.tr.halfWidth + 1.5, M = materials();
      const post = new T.MeshStandardMaterial({ color: 0x20283c, roughness: 0.5 }), glow = new T.MeshStandardMaterial({ color: 0x103020, emissive: 0x3dff9a, emissiveIntensity: 2 });
      for (const s of [-1, 1]) { add(g, box(0.6, 6.5, 0.6), post, s * w, 3.25, 0); add(g, box(0.18, 6, 0.7), glow, s * (w - 0.4), 3.25, 0); }
      add(g, box(w * 2 + 0.6, 1.2, 0.5), post, 0, 6.8, 0); add(g, box(w * 2 - 1, 0.5, 0.55), glow, 0, 6.8, 0);
      this.race.root.add(g); return g;
    }
    placeGate() { const f = ((this.cpNext % this.tr.N) + this.tr.N) % this.tr.N, fr = this.frame(f); this.gate.position.copy(fr.position); this.gate.rotation.copy(fr.rotation); }
    // free roam starts inside a two-storey parking garage built over the start of the highway
    garage(k) {
      const tr = this.tr, f0 = k.loc.f + 8 / tr.ds, g = this.frame(f0), M = materials(), halfW = tr.halfWidth, W = halfW + 7, L0 = -30, L1 = 16, H = 4.4;
      const conc = new T.MeshStandardMaterial({ color: 0x8a8e96, roughness: 0.9, emissive: 0x3a3e46, emissiveIntensity: 0.9 }), dark = new T.MeshStandardMaterial({ color: 0x3a3f4a, roughness: 0.95, emissive: 0x1c1f25, emissiveIntensity: 1 });
      const stripe = new T.MeshStandardMaterial({ color: 0xf2c230, roughness: 0.6 }), lamp = new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xf4f8ff, emissiveIntensity: 2.2 });
      const exitM = new T.MeshStandardMaterial({ color: 0x0a3018, emissive: 0x2dff7a, emissiveIntensity: 2.4 }), line = new T.MeshStandardMaterial({ color: 0xe8e8e0, roughness: 0.7 });
      const len = L1 - L0, mid = (L0 + L1) / 2;                 // z runs backwards in the car frame: ahead is -z
      for (const fl of [1, 2]) {
        add(g, box(W * 2, 0.45, len), conc, 0, H * fl, -mid);                                   // decks
        add(g, box(W * 2 + 0.2, 0.9, 0.3), dark, 0, H * fl + 0.6, -L1);                         // parapets at the open end
        for (let z = L0 + 2; z <= L1; z += 6) for (const s of [-1, 1]) add(g, box(4.2, 0.03, 0.08), line, s * (halfW + 3.4), H * fl + 0.24, -z);
        for (let z = L0 + 4; z < L1; z += 3) add(g, box(4, 0.06, 0.25), lamp, 0, H * fl - 0.26, -z);   // ceiling lights
      }
      for (let z = L0 + 4; z < L1; z += 3) for (const s of [-1, 1]) add(g, box(1.8, 0.06, 0.22), lamp, s * (halfW + 3), H - 0.26, -z);
      // columns with yellow guard stripes, kept outside the lanes
      for (let z = L0; z <= L1; z += 7.6) for (const s of [-1, 1]) for (const x of [halfW + 1.2, W - 0.4]) {
        add(g, box(0.7, H * 2 + 0.9, 0.7), conc, s * x, H + 0.45, -z); add(g, box(0.74, 0.9, 0.74), stripe, s * x, 0.45, -z);
      }
      // back wall, side walls with window openings, a roof edge, and the green exit sign over the way out
      add(g, box(W * 2, H * 3, 0.4), conc, 0, H * 1.5, -L0 + 0.2);
      for (const s of [-1, 1]) for (const fl of [0, 1, 2]) add(g, box(0.35, fl === 0 ? 1.1 : 1.0, len), dark, s * W, H * fl + 0.55 + (fl ? 0.2 : 0), -mid);
      add(g, box(5, 0.9, 0.2), exitM, 0, H - 0.9, -L1 + 0.4);
      const pSign = new T.MeshStandardMaterial({ color: 0x0a2a6a, emissive: 0x3a8cff, emissiveIntensity: 2 });
      for (const s of [-1, 1]) add(g, box(1.6, 1.6, 0.2), pSign, s * (halfW + 4), H * 2 + 1.8, -L1 - 0.1);
      // light pools on the floor under the ceiling lamps, so the deck reads as lit
      const pool = new T.MeshBasicMaterial({ color: 0xbfc8d8, transparent: true, opacity: 0.08, depthWrite: false });
      for (let z = L0 + 4; z < L1; z += 6) add(g, box(W * 1.6, 0.01, 4), pool, 0, 0.06, -z);
      // parked cars on both floors and the shoulders
      for (const fl of [0, 1, 2]) for (let z = L0 + 3; z < L1 - 2; z += 6) for (const s of [-1, 1]) {
        if (Math.random() < 0.25) continue;
        const kind = KINDS[(Math.random() * 3) | 0], v = vehicle(kind); v.scale.setScalar(0.95);
        v.position.set(s * (halfW + 3.4), H * fl + (fl ? 0.23 : 0.02), -z); v.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
        v.userData.blink.forEach(b => b.scale.setScalar(0.001)); g.add(v);
      }
      // a ramp up to the first floor beside the road (scenery: the road itself runs through the ground floor)
      const ramp = add(g, box(5, 0.4, 16), conc, W + 3, H / 2, -L0 - 12); ramp.rotation.x = Math.atan2(H, 16);
      this.race.root.add(g); this.garageObj = g;
    }
    dispose() { for (const c of this.cars) this.scene.remove(c.mesh); this.cars = []; }
  }
  G.Traffic = Traffic;
  G.TrafficKit = { vehicle, KINDS };
  G.TRAFFIC_TIME = 180;
})(globalThis.G = globalThis.G || {});
