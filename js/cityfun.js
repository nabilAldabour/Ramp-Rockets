// City extras: hidden collectibles at the landmarks and jump ramps in three big car parks.
// Owned by a CityWorld; it reads the player kart and adds its own meshes to the world's root.
(function (G) {
  const T = THREE, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const Q = () => G.DohaData.Q;

  class CityFun {
    constructor(world) {
      this.w = world; this.root = world.root;
      const save = world.core.save, R = save.race, D = world.D;
      R.cityFound = Array.isArray(R.cityFound) ? R.cityFound : [];
      R.cityCams = R.cityCams && typeof R.cityCams === 'object' ? R.cityCams : {};
      R.cityJump = R.cityJump || 0;
      this.save = save; this.R = R;
      // collectibles: on the roadside nearest each place, 1.3 m up
      const o = {};
      this.spots = G.DohaPlaces.TOKENS.map(([la, lo]) => {
        const [x, z] = D.P(la, lo); let best = null, bd = 1e9;
        for (let gx = -240; gx <= 240; gx += 40) for (let gz = -240; gz <= 240; gz += 40) Q().near(D, x + gx, z + gz, p => {
          const e = D.segEdge[p]; if (D.e.fl[e] & 6 || Q().rank(D.e.cls[e]) <= 1) return;
          const d = Math.hypot(D.pts[p * 3] - x, D.pts[p * 3 + 2] - z); if (d < bd) { bd = d; best = [e, D.cum[p]]; }
        });
        if (!best) return [x, 1.3, z];
        Q().at(D, best[0], best[1], o); const off = D.e.w[best[0]] / 2 - 1.5;
        return [o.x - o.tz * off, o.y + 1.3, o.z + o.tx * off];
      });
      this.ramps = G.DohaPlaces.RAMPS.map(([la, lo, hd, mega]) => { const [x, z] = D.P(la, lo), a = hd * Math.PI / 180; return { x, z, dir: [Math.sin(a), -Math.cos(a)], L: mega ? 22 : 14, W: mega ? 11 : 9, H: mega ? 5.5 : 3.2, mega }; });
      this.buildRamps(); this.buildTokens();
    }
    // ---------- ramps ----------
    buildRamps() {
      const mat = new T.MeshStandardMaterial({ color: 0x40464f, roughness: 0.75, metalness: 0.3 });
      const stripe = new T.MeshStandardMaterial({ color: 0xffb020, emissive: 0xffa000, emissiveIntensity: 0.6, roughness: 0.6 });
      for (const r of this.ramps) {
        const g = new T.BufferGeometry(), L = r.L, W = r.W / 2, H = r.H;
        const v = [-W, 0, 0, W, 0, 0, W, H, -L, -W, H, -L, -W, 0, -L, W, 0, -L];
        const idx = [0, 1, 2, 0, 2, 3, 1, 5, 2, 0, 3, 4, 3, 2, 5, 3, 5, 4, 0, 4, 5, 0, 5, 1];
        g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.setIndex(idx); g.computeVertexNormals();
        const m = new T.Mesh(g, mat); m.castShadow = m.receiveShadow = true;
        const grp = new T.Group(); grp.position.set(r.x, 0, r.z); grp.rotation.y = Math.atan2(-r.dir[0], -r.dir[1]); grp.add(m);
        for (const s of [-1, 1]) { const b = new T.Mesh(new T.BoxGeometry(0.4, 0.06, Math.hypot(L, H)), stripe); b.position.set(s * (W - 0.5), H / 2 + 0.05, -L / 2); b.rotation.x = Math.atan2(H, L); grp.add(b); }
        this.root.add(grp);
      }
    }
    // the ramp surface under x,z: {h, slope, ramp}
    rampAt(x, z) {
      for (const r of this.ramps) {
        const dx = x - r.x, dz = z - r.z, u = dx * r.dir[0] + dz * r.dir[1], v = -dx * r.dir[1] + dz * r.dir[0];
        if (u >= 0 && u <= r.L && Math.abs(v) <= r.W / 2) return { h: r.H * u / r.L, slope: r.H / r.L, ramp: r };
      }
      return null;
    }
    // back on the ground after a flight
    landed(k, dist) {
      if (!(dist > 12)) return;
      const best = dist > this.R.cityJump; if (best) this.R.cityJump = Math.round(dist);
      const pay = Math.round(dist * (best ? 4 : 1));
      this.save.coins += pay; this.w.core.write();
      this.w.banner((best ? 'BEST JUMP  ' : 'JUMP  ') + Math.round(dist) + ' m  +' + pay, best ? 'gold' : 'cool');
      G.Achievements && G.Achievements.event('cityjump', dist);
    }
    // ---------- collectibles ----------
    buildTokens() {
      const geo = new T.OctahedronGeometry(0.85, 0), mat = new T.MeshStandardMaterial({ color: 0xffd36a, emissive: 0xffb020, emissiveIntensity: 2.2, metalness: 0.6, roughness: 0.25 });
      this.tokens = new T.InstancedMesh(geo, mat, this.spots.length); this.tokens.frustumCulled = false;
      const ring = new T.MeshBasicMaterial({ color: 0xffc040, transparent: true, opacity: 0.35, depthWrite: false });
      this.halos = new T.InstancedMesh(new T.TorusGeometry(1.4, 0.06, 6, 24), ring, this.spots.length); this.halos.frustumCulled = false;
      this.root.add(this.tokens, this.halos); this.spin = 0; this.placeTokens();
    }
    placeTokens() {
      const d = new T.Object3D();
      this.spots.forEach(([x, y, z], i) => {
        const got = this.R.cityFound.includes(i);
        d.position.set(x, y + Math.sin(this.spin * 2 + i) * 0.25, z); d.rotation.set(0, this.spin + i, 0); d.scale.setScalar(got ? 0.0001 : 1); d.updateMatrix();
        this.tokens.setMatrixAt(i, d.matrix);
        d.rotation.set(Math.PI / 2, 0, this.spin * 0.7); d.updateMatrix(); this.halos.setMatrixAt(i, d.matrix);
      });
      this.tokens.instanceMatrix.needsUpdate = true; this.halos.instanceMatrix.needsUpdate = true;
    }
    update(dt, k) {
      this.spin += dt * 1.6; this.placeTokens();
      if (this.w.state !== 'race') return;
      this.spots.forEach(([x, y, z], i) => {
        if (this.R.cityFound.includes(i)) return;
        if (Math.hypot(k.x - x, k.z - z) < 3.4 && Math.abs((k.y || 0) + 0.8 - y) < 2.6) {
          this.R.cityFound.push(i); const n = this.R.cityFound.length, all = n === this.spots.length, pay = all ? 5000 : 150;
          this.save.coins += pay; this.w.core.write();
          this.w.banner((all ? 'ALL ' + n + ' FOUND' : 'COLLECTIBLE ' + n + ' / ' + this.spots.length) + '  +' + pay, 'gold');
          this.w.core.Sound.play(all ? 'record' : 'coin'); this.w.core.Haptics.buzz('ring');
          G.Achievements && G.Achievements.event('token', n);
        }
      });
    }
    hudLine() { const F = this.R.qatarFines || { count: 0, total: 0 }; return { found: this.R.cityFound.length, total: this.spots.length, jump: this.R.cityJump || 0, fines: F.count, fineTotal: F.total }; }
    drawMini(x, mini) {
      const dot = (px, pz, c, r) => { x.beginPath(); x.arc(px * mini.sc + mini.ox, pz * mini.sc + mini.oy, r, 0, Math.PI * 2); x.fillStyle = c; x.fill(); };
      for (const r of this.ramps) dot(r.x, r.z, 'rgba(255,176,32,.95)', 2.4);
    }
    pitch() { return 0; }
    vertical() { }
    dispose() { }
  }
  G.CityFun = CityFun;
})(globalThis.G);
