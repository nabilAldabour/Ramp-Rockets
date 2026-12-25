// Lucky boxes and the gadgets they hand out: what each one does, how they fly, and what they look like.
(function (G) {
  const T = THREE, M = G.Models, std = M.std, glow = M.glow;

  const ICON = {
    nitro: '<path d="M36 6 14 36h14l-6 22 28-34H35z" fill="#ffd23f" stroke="#c4561a" stroke-width="3" stroke-linejoin="round"/>',
    nitro3: '<path d="M20 8 6 30h9l-4 18 18-24h-9z" fill="#ffd23f" stroke="#c4561a" stroke-width="2.4" stroke-linejoin="round"/><path d="M42 8 28 30h9l-4 18 18-24h-9z" fill="#ff9a2e" stroke="#c4561a" stroke-width="2.4" stroke-linejoin="round"/><path d="M31 30 22 44h6l-2 14 13-17h-7z" fill="#ffe27a" stroke="#c4561a" stroke-width="2" stroke-linejoin="round"/>',
    rocket: '<path d="M32 4c9 8 12 20 10 32H22C20 24 23 12 32 4z" fill="#f2f4f8" stroke="#35405a" stroke-width="3"/><circle cx="32" cy="22" r="5" fill="#35c4ff" stroke="#35405a" stroke-width="2"/><path d="M22 30 12 44l12-4zM42 30l10 14-12-4z" fill="#e5322d" stroke="#35405a" stroke-width="2.4" stroke-linejoin="round"/><path d="M26 40h12l-6 16z" fill="#ff9a2e"/>',
    bouncer: '<circle cx="32" cy="32" r="21" fill="#37d66a" stroke="#0d6a30" stroke-width="3.4"/><path d="M18 26c6-9 22-10 28 0" fill="none" stroke="#b6ffd0" stroke-width="3.4" stroke-linecap="round"/><path d="M12 54 24 42M52 54 40 42" stroke="#0d6a30" stroke-width="3.4" stroke-linecap="round"/>',
    oil: '<path d="M32 6C22 20 14 29 14 40a18 18 0 0 0 36 0C50 29 42 20 32 6z" fill="#1c1f27" stroke="#6a748c" stroke-width="3"/><path d="M24 40a8 8 0 0 0 7 8" fill="none" stroke="#8fd0ff" stroke-width="3.4" stroke-linecap="round"/>',
    mine: '<circle cx="32" cy="32" r="15" fill="#3b4150" stroke="#12151c" stroke-width="3"/><g stroke="#12151c" stroke-width="4" stroke-linecap="round"><path d="M32 6v10M32 48v10M6 32h10M48 32h10M14 14l7 7M43 43l7 7M50 14l-7 7M21 43l-7 7"/></g><circle cx="32" cy="32" r="5" fill="#ff3b30"/>',
    shield: '<path d="M32 5 12 13v16c0 14 8 25 20 30 12-5 20-16 20-30V13z" fill="#35c4ff" stroke="#0b5a8a" stroke-width="3.4" stroke-linejoin="round"/><path d="M32 12 19 18v11c0 9 5 17 13 21z" fill="#bff0ff"/>',
    shockwave: '<circle cx="32" cy="32" r="8" fill="#fff4a8" stroke="#a87a00" stroke-width="3"/><path d="M32 32m-16 0a16 16 0 1 0 32 0a16 16 0 1 0-32 0M32 32m-26 0a26 26 0 1 0 52 0a26 26 0 1 0-52 0" fill="none" stroke="#ffd23f" stroke-width="3.4" stroke-dasharray="9 7"/>',
    overdrive: '<path d="m32 4 8 18 19 2-14 13 4 19-17-10-17 10 4-19L5 24l19-2z" fill="#ffd23f" stroke="#c4561a" stroke-width="3.2" stroke-linejoin="round"/><circle cx="26" cy="30" r="2.4" fill="#4a2a00"/><circle cx="38" cy="30" r="2.4" fill="#4a2a00"/>',
    rail: '<path d="M8 32h30l-8-8h14l16 8-16 8H30l8-8z" fill="#ff5a3c" stroke="#7a1a10" stroke-width="3" stroke-linejoin="round"/><circle cx="46" cy="32" r="4" fill="#fff"/><path d="M4 22h14M2 32h8M4 42h14" stroke="#ffd23f" stroke-width="3.4" stroke-linecap="round"/>'
  };
  const ITEMS = G.RACE_ITEMS = [
    { id: 'nitro', name: 'Nitro Boost', tip: 'A short burst of speed' },
    { id: 'nitro3', name: 'Triple Nitro', tip: 'Three boosts to spend' },
    { id: 'rocket', name: 'Seeker Rocket', tip: 'Homes in on the next racer' },
    { id: 'bouncer', name: 'Bounce Ball', tip: 'Ricochets down the road' },
    { id: 'oil', name: 'Oil Slick', tip: 'Dropped behind you' },
    { id: 'mine', name: 'Proximity Mine', tip: 'Blows up near anyone' },
    { id: 'shield', name: 'Force Shield', tip: 'Blocks the next hit' },
    { id: 'shockwave', name: 'Shockwave', tip: 'Slows everyone ahead' },
    { id: 'overdrive', name: 'Overdrive', tip: 'Fast and unstoppable' },
    { id: 'rail', name: 'Rocket Rail', tip: 'Rides the road by itself' }
  ];
  G.raceItemIcon = id => `<svg viewBox="0 0 64 64" aria-hidden="true">${ICON[id] || ''}</svg>`;
  // chance of each item by place (first to eighth)
  const TABLE = {
    nitro: [14, 16, 18, 18, 16, 14, 12, 10], nitro3: [2, 6, 10, 12, 14, 14, 12, 10], rocket: [10, 14, 16, 14, 12, 10, 8, 6],
    bouncer: [20, 18, 14, 12, 10, 8, 6, 4], oil: [22, 16, 12, 8, 6, 4, 3, 2], mine: [18, 14, 10, 8, 6, 4, 3, 2],
    shield: [10, 10, 10, 10, 9, 8, 6, 4], shockwave: [0, 0, 2, 5, 8, 10, 12, 14], overdrive: [0, 2, 4, 8, 10, 12, 14, 16], rail: [0, 0, 2, 5, 9, 14, 20, 26]
  };
  G.rollItem = function (place, count, only) {
    const row = Math.min(7, Math.round((place - 1) / Math.max(1, count - 1) * 7));
    let total = 0; const w = ITEMS.map(it => { const v = only ? (only.includes(it.id) ? 1 : 0) : TABLE[it.id][row]; total += v; return v; });
    let r = Math.random() * total;
    for (let i = 0; i < ITEMS.length; i++) { r -= w[i]; if (r <= 0 && w[i] > 0) return ITEMS[i].id; }
    return 'nitro';
  };

  const boxTexture = () => M.canvasTexture(128, 128, (x) => {
    const g = x.createLinearGradient(0, 0, 128, 128);
    ['#ff4a6e', '#ffb03b', '#fff25a', '#47e08a', '#3db8ff', '#9a6bff', '#ff4a6e'].forEach((c, i, a) => g.addColorStop(i / (a.length - 1), c));
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    x.strokeStyle = 'rgba(255,255,255,.95)'; x.lineWidth = 9; x.strokeRect(5, 5, 118, 118);
    x.fillStyle = '#fff'; x.font = '900 86px Rajdhani, Arial Black, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = 8; x.fillText('?', 64, 70);
  });

  class Items {
    constructor(scene, track, fx) {
      this.scene = scene; this.track = track; this.fx = fx; this.hazards = []; this.shots = []; this.events = []; this.time = 0;
      this.root = new T.Group(); scene.add(this.root);
      const n = track.boxes.length;
      if (n) {
        const mat = new T.MeshBasicMaterial({ map: boxTexture(), transparent: true, opacity: 0.88, depthWrite: false });
        this.boxMesh = new T.InstancedMesh(new T.BoxGeometry(2.3, 2.3, 2.3), mat, n);
        this.boxMesh.frustumCulled = false; this.root.add(this.boxMesh);
        const inner = new T.InstancedMesh(new T.BoxGeometry(1.2, 1.2, 1.2), new T.MeshBasicMaterial({ color: new T.Color(3, 3, 3), transparent: true, opacity: 0.55 }), n);
        inner.frustumCulled = false; this.root.add(inner); this.inner = inner;
        this.boxPos = track.boxes.map(b => track.point(b.i, b.lat));
      }
      this.tmp = new T.Object3D();
      // shared bits for shots and hazards
      this.rocketGeo = (() => { const g = new T.Group(); const body = new T.Mesh(new T.CylinderGeometry(0.28, 0.28, 1.9, 12), std(0xf0f2f6, 0.3, 0.5)); body.rotation.x = Math.PI / 2; g.add(body);
        const nose = new T.Mesh(new T.ConeGeometry(0.28, 0.7, 12), std(0xe5322d, 0.4)); nose.rotation.x = -Math.PI / 2; nose.position.z = -1.3; g.add(nose);
        for (let k = 0; k < 4; k++) { const f = new T.Mesh(new T.BoxGeometry(0.06, 0.6, 0.5), std(0xe5322d, 0.5)); f.position.set(0, 0, 0.8); f.rotation.z = k * Math.PI / 2; const h = new T.Group(); h.add(f); g.add(h); f.position.y = 0.4; h.rotation.z = k * Math.PI / 2; f.rotation.z = 0; }
        const fl = new T.Mesh(new T.ConeGeometry(0.26, 1.2, 10), glow(0xff9a2e, 3)); fl.rotation.x = Math.PI / 2; fl.position.z = 1.6; g.add(fl); return g; })();
      this.oilMat = std(0x050608, 0.04, 0.6, { envMapIntensity: 2 });
      this.sheen = new T.MeshBasicMaterial({ color: 0x8cd0ff, transparent: true, opacity: 0.25, blending: T.AdditiveBlending, depthWrite: false });
    }

    update(dt, karts, field) {
      this.time += dt; const track = this.track, N = track.N;
      // boxes
      if (this.boxMesh) {
        const o = this.tmp;
        track.boxes.forEach((b, i) => {
          if (b.ready > 0) b.ready -= dt;
          const p = this.boxPos[i], on = b.ready <= 0, bob = Math.sin(this.time * 2.2 + i) * 0.25;
          o.position.set(p.x, p.y + 1.7 + bob, p.z); o.rotation.set(this.time * 0.9, this.time * 1.4 + i, 0); o.scale.setScalar(on ? 1 : 0.0001); o.updateMatrix();
          this.boxMesh.setMatrixAt(i, o.matrix);
          o.rotation.set(-this.time * 1.2, this.time * 0.7, 0); o.updateMatrix(); this.inner.setMatrixAt(i, o.matrix);
          if (!on) return;
          for (const k of karts) {
            if (k.out || k.item || k.roulette > 0 || k.fallT > 0) continue;
            if (Math.abs(k.y - p.y) < 6 && (k.x - p.x) ** 2 + (k.z - p.z) ** 2 < 11) {
              b.ready = 3.2; k.roulette = k.human ? 1.5 : 0.8; k.rouletteItem = null;
              this.events.push(['box', k]); for (const c of [0xff3b5c, 0xffe23a, 0x3be07a, 0x36b8ff, 0xc264ff, 0xff9a2e]) this.fx.burst({ x: p.x, y: p.y + 1.7, z: p.z }, c, 7, 9, 0);
              break;
            }
          }
        });
        this.boxMesh.instanceMatrix.needsUpdate = true; this.inner.instanceMatrix.needsUpdate = true;
      }
      for (const k of karts) {
        if (k.roulette > 0) { k.roulette -= dt; if (k.roulette <= 0) { const id = G.rollItem(k.place, karts.length, field.onlyItems); k.item = { id, uses: id === 'nitro3' ? 3 : 1 }; k.rouletteItem = null; this.events.push(['item', k]); for (const c of [0xffe23a, 0xff3b5c, 0x36b8ff, 0x3be07a]) this.fx.burst({ x: k.x, y: k.y + 2.2, z: k.z }, c, 8, 11, 0); } }
      }
      // hazards
      for (let i = this.hazards.length - 1; i >= 0; i--) {
        const h = this.hazards[i]; h.ttl -= dt; h.arm -= dt; let gone = h.ttl <= 0;
        if (h.mesh) { if (h.kind === 'mine') { h.mesh.rotation.y += dt; h.light.visible = Math.sin(this.time * 9) > 0; } }
        if (!gone && h.arm <= 0) for (const k of karts) {
          if (k.out || Math.abs(k.y - h.y) > 3 || !k.grounded) continue;
          const d2 = (k.x - h.x) ** 2 + (k.z - h.z) ** 2;
          if (h.kind === 'oil' && d2 < 7.5) { if (k.hit('spin', h.owner)) this.events.push(['oil', k]); gone = true; break; }
          if (h.kind === 'mine' && d2 < 9) { this.blast(h.x, h.y, h.z, 9, h.owner, karts); gone = true; break; }
        }
        if (gone) { this.removeMesh(h); this.hazards.splice(i, 1); }
      }
      // shots
      for (let i = this.shots.length - 1; i >= 0; i--) {
        const s = this.shots[i]; s.ttl -= dt; s.age += dt;
        if (s.kind === 'rocket') this.flyRocket(s, dt, karts); else this.flyBouncer(s, dt);
        s.mesh.position.set(s.x, s.y + 0.9, s.z);
        let hit = null;
        for (const k of karts) {
          if (k.out || (k === s.owner && s.age < 0.7) || k.fallT > 0) continue;
          if (Math.abs(k.y - s.y) < 3 && (k.x - s.x) ** 2 + (k.z - s.z) ** 2 < 5.4) { hit = k; break; }
        }
        if (hit) {
          this.events.push(['shot-hit', hit]);
          if (!hit.hit('blast', s.owner)) { if (hit.untouchable) this.fx.burst({ x: s.x, y: s.y + 1, z: s.z }, 0x7fdcff, 10, 6, 0); }
          else this.fx.burst({ x: s.x, y: s.y + 1, z: s.z }, 0xff9a2e, 18, 9, 0);
          this.events.push(['boom', { x: s.x, y: s.y, z: s.z }]);
        }
        if (hit || s.ttl <= 0) { this.removeMesh(s); this.shots.splice(i, 1); }
      }
    }

    flyRocket(s, dt, karts) {
      const track = this.track, N = track.N;
      s.f += s.speed * dt / track.ds;
      // lock on to the nearest racer ahead
      let best = null;
      for (const k of karts) {
        if (k === s.owner || k.out) continue;
        let d = k.loc.f - s.f; if (d < -N / 2) d += N; if (d > N / 2) d -= N;
        if (d > -6 && d < 70 && (!best || d < best.d)) best = { d, k };
      }
      const tl = best ? best.k.loc.lat : s.lat;
      s.lat += Math.max(-18 * dt, Math.min(18 * dt, tl - s.lat));
      const p = track.point(s.f, s.lat); s.x = p.x; s.z = p.z; s.y = p.y;
      const t = track.tangent(s.f); s.mesh.rotation.y = Math.atan2(-t.x, -t.z) + Math.PI;
      if (track.flag(s.f) & 1) s.ttl = Math.min(s.ttl, 0.2);
      if ((s.age * 6 | 0) !== ((s.age - dt) * 6 | 0)) this.fx.glow.emit({ x: s.x - t.x * 1.5, y: s.y + 0.9, z: s.z - t.z * 1.5 }, { color: 0xffb040, size: 0.7, grow: -0.3, life: 0.3, alpha: 0.8, jitter: 0.5 });
    }
    flyBouncer(s, dt) {
      const track = this.track;
      s.x += s.vx * dt; s.z += s.vz * dt;
      const loc = track.locate(s.x, s.z, s.f, track.scratch), sf = track.surface(loc); s.f = loc.f;
      const edge = track.wAt(loc.f) + track.shoulder - 1.2;
      if (Math.abs(loc.lat) > edge && !(sf.kind === 'void')) {
        const t = track.tangent(loc.f), sg = Math.sign(loc.lat), nx = t.z * sg, nz = -t.x * sg, vn = s.vx * nx + s.vz * nz;
        if (vn < 0) { s.vx -= 2 * vn * nx; s.vz -= 2 * vn * nz; s.bounces++; this.events.push(['bounce', s]); if (s.bounces > 6) s.ttl = 0; }
        const p = track.point(loc.f, sg * (edge - 0.3)); s.x = p.x; s.z = p.z;
      }
      const ground = sf.y > -1e3 ? sf.y : s.y - 60 * dt;
      s.vy = (s.vy || 0) - 40 * dt; s.y += s.vy * dt;
      if (s.y < ground) { s.y = ground; s.vy = 7.5; }
      if (s.y < track.yAt(loc.f) - 20) s.ttl = 0;
      s.mesh.rotation.x += dt * 9;
    }

    blast(x, y, z, r, owner, karts) {
      this.fx.burst({ x, y: y + 1, z }, 0xff9a2e, 30, 12, 0); this.fx.burst({ x, y: y + 1, z }, 0xffe27a, 16, 7, 0);
      for (let i = 0; i < 6; i++) this.fx.smoke({ x: x + (Math.random() - 0.5) * 3, y: y + 1, z: z + (Math.random() - 0.5) * 3 }, 0);
      this.events.push(['boom', { x, y, z }]);
      for (const k of karts) if (!k.out && (k.x - x) ** 2 + (k.z - z) ** 2 < r * r && Math.abs(k.y - y) < 6) { k.hit('blast', owner); this.events.push(['shot-hit', k]); }
    }

    removeMesh(o) { if (o.mesh) { this.root.remove(o.mesh); o.mesh.traverse(m => { if (m.geometry && !m.userData.shared) m.geometry.dispose(); }); o.mesh = null; } }

    // fire or drop whatever the kart is holding. returns true if something happened.
    use(k, karts, field) {
      if (!k.item || k.roulette > 0 || k.fallT > 0 || k.spinT > 0) return false;
      const id = k.item.id, track = this.track, fx = Math.sin(k.yaw), fz = -Math.cos(k.yaw);
      if (id === 'nitro' || id === 'nitro3') { k.boost(id === 'nitro' ? 1.7 : 1.25, 3); }
      else if (id === 'rocket') this.spawnShot(k, 'rocket');
      else if (id === 'bouncer') this.spawnShot(k, 'bouncer');
      else if (id === 'oil') this.drop(k, 'oil');
      else if (id === 'mine') this.drop(k, 'mine');
      else if (id === 'shield') k.shieldT = 9;
      else if (id === 'shockwave') {
        for (const o of karts) if (o !== k && !o.out && o.prog > k.prog) { o.hit('shock', k); this.events.push(['shock-hit', o]); }
        this.events.push(['shockwave', k]);
      } else if (id === 'overdrive') { k.starT = 7; k.boost(1.2, 3); }
      else if (id === 'rail') { k.railT = 4.8; k.invulnT = 0.5; }
      this.events.push(['use', { kart: k, id }]);
      k.item.uses--; if (k.item.uses <= 0) k.item = null;
      return true;
    }
    spawnShot(k, kind) {
      const track = this.track, fx = Math.sin(k.yaw), fz = -Math.cos(k.yaw);
      const s = { kind, owner: k, x: k.x + fx * 2.8, z: k.z + fz * 2.8, y: k.y, f: k.loc.f + 1.5, lat: k.loc.lat, speed: 64, ttl: kind === 'rocket' ? 9 : 8, age: 0, bounces: 0, vx: fx * 56 + k.vx * 0.2, vz: fz * 56 + k.vz * 0.2, vy: 2 };
      let m;
      if (kind === 'rocket') m = this.rocketGeo.clone(true);
      else { m = new T.Group(); const ball = new T.Mesh(new T.SphereGeometry(0.9, 18, 12), std(0x2ee06a, 0.15, 0.3, { emissive: 0x0a5a22, emissiveIntensity: 1 })); m.add(ball); m.add(new T.Mesh(new T.TorusGeometry(1.05, 0.12, 8, 24), glow(0xb6ffd0, 2.5))); }
      m.traverse(o => { if (o.geometry) o.userData.shared = kind === 'rocket'; });
      m.position.set(s.x, s.y + 0.9, s.z); this.root.add(m); s.mesh = m; this.shots.push(s);
    }
    drop(k, kind) {
      const track = this.track, fx = Math.sin(k.yaw), fz = -Math.cos(k.yaw), x = k.x - fx * 3.6, z = k.z - fz * 3.6;
      const loc = track.locate(x, z, k.loc.f, { f: 0, i: 0, lat: 0, d: 0 }), sf = track.surface(loc);
      const h = { kind, owner: k, x, z, y: sf.y > -1e3 ? sf.y : k.y, f: loc.f, lat: loc.lat, ttl: kind === 'oil' ? 22 : 45, arm: kind === 'mine' ? 0.9 : 0.35 };
      const g = new T.Group();
      if (kind === 'oil') {
        const d = new T.Mesh(new T.CircleGeometry(2.1, 24).rotateX(-Math.PI / 2), this.oilMat); d.position.y = 0.09; g.add(d);
        const s = new T.Mesh(new T.CircleGeometry(1.5, 24).rotateX(-Math.PI / 2), this.sheen); s.position.y = 0.11; s.scale.set(1, 1, 0.8); g.add(s);
        g.userData.shared = true;
      } else {
        const b = new T.Mesh(new T.SphereGeometry(0.85, 16, 12), std(0x3b4150, 0.4, 0.7)); b.position.y = 0.95; g.add(b);
        for (let i = 0; i < 10; i++) { const sp = new T.Mesh(new T.ConeGeometry(0.16, 0.6, 6), std(0x1a1d26, 0.5, 0.5)); const a = i / 10 * Math.PI * 2; sp.position.set(Math.cos(a) * 0.95, 0.95, Math.sin(a) * 0.95); sp.rotation.z = -Math.PI / 2 + 0; sp.rotation.y = -a; g.add(sp); }
        h.light = new T.Mesh(new T.SphereGeometry(0.28, 10, 8), glow(0xff3030, 4)); h.light.position.y = 1.85; g.add(h.light);
      }
      g.position.set(x, h.y, z); this.root.add(g); h.mesh = g; this.hazards.push(h);
      return h;
    }

    clear() {
      for (const h of this.hazards) this.removeMesh(h); for (const s of this.shots) this.removeMesh(s);
      this.hazards.length = 0; this.shots.length = 0;
    }
    dispose() { this.clear(); this.scene.remove(this.root); this.root.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.map) o.material.map.dispose(); }); }
  }
  G.RaceItems = Items;
})(globalThis.G);
