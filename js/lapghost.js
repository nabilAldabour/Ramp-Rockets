// Ghost racing for Lap races and time trials: your best lap on each circuit is recorded and replayed as a see-through
// car that starts with you at every lap. Laps are stored per circuit in localStorage (about 10 KB each).
(function (G) {
  const T = THREE, STEP = 0.1;
  const key = track => 'rr-ghost-' + track;
  function load(track) {
    try { const g = JSON.parse(localStorage.getItem(key(track)) || 'null'); return g && g.t > 0 && Array.isArray(g.p) && g.p.length >= 8 ? g : null; } catch (e) { return null; }
  }
  function store(track, g) { try { localStorage.setItem(key(track), JSON.stringify(g)); } catch (e) { /* storage full or blocked */ } }

  class LapGhost {
    constructor(race, track, enabled) {
      this.race = race; this.track = track; this.rec = []; this.acc = 0; this.data = enabled ? load(track) : null; this.enabled = enabled;
      // a friend's ghost picked on the leaderboard replaces your own on that circuit (Lap races)
      const f = LapGhost.friend;
      if (enabled && f && track === f.track + ':lap') { this.data = f.data; this.friend = f.name; }
      if (this.data) this.build(this.data.car);
    }
    build(carId) {
      const id = G.CARS.some(c => c.id === carId) ? carId : this.race.player.id;
      const car = G.Models.car(id, 0x9fd8ff, { engine: 0, turbo: 0, wheels: 0, suspension: 0, weight: 0 }, {});
      // see-through, glowing blue, never casting shadows
      const mat = new T.MeshBasicMaterial({ color: 0x7cc8ff, transparent: true, opacity: 0.28, depthWrite: false, blending: T.AdditiveBlending });
      car.traverse(o => { if (o.isMesh) { o.material = mat; o.castShadow = o.receiveShadow = false; } });
      this.mesh = new T.Group(); this.inner = car; this.mesh.add(car); this.mesh.visible = false;
      this.race.core.scene.add(this.mesh);
      const g = G.car(id).geom; this.lift = g ? g.r - g.wy : 0.4;
    }
    // every frame while racing: record the player, move the ghost
    update(dt, k, lapT) {
      this.acc += dt;
      while (this.acc >= STEP) { this.acc -= STEP; this.rec.push(+k.x.toFixed(2), +k.y.toFixed(2), +k.z.toFixed(2), +k.yaw.toFixed(3)); }
      if (!this.mesh || !this.data) return;
      const p = this.data.p, n = p.length / 4, f = lapT / STEP, i = Math.floor(f);
      if (i >= n - 1 || lapT <= 0) { this.mesh.visible = false; return; }
      const a = i * 4, b = a + 4, u = f - i;
      let dy = p[b + 3] - p[a + 3]; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      this.mesh.position.set(p[a] + (p[b] - p[a]) * u, p[a + 1] + (p[b + 1] - p[a + 1]) * u + this.lift, p[a + 2] + (p[b + 2] - p[a + 2]) * u);
      this.mesh.rotation.set(0, -(p[a + 3] + dy * u), 0);
      // hide it when it sits right on top of you
      const d = Math.hypot(this.mesh.position.x - k.x, this.mesh.position.z - k.z);
      this.mesh.visible = d > 2.2;
    }
    // a lap is done: keep it if it beats the stored ghost. Returns the gap to the old ghost in seconds (negative = faster)
    lap(time) {
      const old = this.data ? this.data.t : 0, rec = this.rec; this.rec = []; this.acc = 0;
      if (!this.enabled || time <= 0) return null;
      const mine = load(this.track);
      if (!mine || time < mine.t) {
        const g = { t: +time.toFixed(3), car: this.race.player.id, p: rec };
        store(this.track, g);
        if (!this.friend) { const first = !this.data; this.data = g; if (first) this.build(g.car); }
      }
      return old ? time - old : null;
    }
    dispose() {
      if (!this.mesh) return;
      this.race.core.scene.remove(this.mesh);
      G.Models.dispose(this.inner);
      this.mesh = null;
    }
  }
  LapGhost.load = load;
  LapGhost.best = track => { const g = load(track); return g ? g.t : 0; };
  LapGhost.clear = track => { try { localStorage.removeItem(key(track)); } catch (e) { } };
  G.LapGhost = LapGhost;
})(globalThis.G);
