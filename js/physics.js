// Vehicle physics. No rendering code here.
// 2D rigid body in the (s = forward, y = up) plane with pitch, two spring-damper wheels,
// hard body contact points, aerodynamics, and a simple lateral (x) steering axis.
(function (G) {
  const GRAV = 9.81, DT = 1 / 240;
  // mass in kg, half extents [along track, across, up]
  const SOLID = {
    barrel: { mass: 28, half: [0.75, 0.75, 0.75] }, crate: { mass: 20, half: [0.7, 0.7, 0.7] },
    brick: { mass: 14, half: [0.6, 0.6, 0.6] }, cone: { mass: 5, half: [0.45, 0.45, 0.45] },
    cactus: { mass: 22, half: [0.5, 0.6, 1.4] }, rock: { mass: 70, half: [0.9, 0.9, 0.7] },
    log: { mass: 50, half: [0.6, 2.2, 0.6] }, barrier: { mass: 55, half: [0.4, 1.5, 0.6] },
    taxi: { mass: 130, half: [2.0, 1.1, 0.8] }, container: { mass: 300, half: [2.8, 1.3, 1.3] },
    drone: { mass: 18, half: [0.8, 1.4, 0.55] }, fist: { mass: 520, half: [1.8, 2.2, 2.2] }
  };
  // Tricks chained within COMBO_TIME seconds build a multiplier, one step for every three tricks.
  const COMBO_TIME = 2.4, COMBO_MAX = 5;
  // an obstacle passed this closely, at speed, counts as a near miss
  const NEAR_GAP = 1.5, NEAR_SPEED = 14;
  const comboLevel = n => Math.min(COMBO_MAX, 1 + Math.floor(n / 3));
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

  function Terrain(level) {
    const P = level.ramp;
    function ramp(s, wantSlope) {
      if (s <= P[0][0]) return wantSlope ? 0 : P[0][1];
      let i = 0;
      while (i < P.length - 2 && s > P[i + 1][0]) i++;
      const [x0, y0, m0] = P[i], [x1, y1, m1] = P[i + 1], w = x1 - x0, t = (s - x0) / w;
      const t2 = t * t, t3 = t2 * t;
      if (wantSlope) return ((6 * t2 - 6 * t) * y0 + (3 * t2 - 4 * t + 1) * m0 * w +
        (-6 * t2 + 6 * t) * y1 + (3 * t2 - 2 * t) * m1 * w) / w;
      return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * m0 * w +
        (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * m1 * w;
    }
    function ground(s, wantSlope) {
      let v = 0;
      for (const b of level.bumps) {
        const d = s - b.s;
        if (b.type === 'wedge') {
          if (d >= 0 && d < b.len) v += wantSlope ? b.h / b.len : b.h * d / b.len;
        } else if (Math.abs(d) < b.len / 2) {
          const k = 2 * Math.PI / b.len;
          v += wantSlope ? -b.h * 0.5 * k * Math.sin(k * d) : b.h * 0.5 * (1 + Math.cos(k * d));
        }
      }
      return v;
    }
    this.h = s => s <= 0 ? ramp(s, false) : ground(s, false);
    this.slope = s => s <= 0 ? ramp(s, true) : ground(s, true);
  }

  class Sim {
    // weather: an entry of G.WEATHER ('day' when left out)
    constructor(level, stats, weather) {
      this.level = level;
      this.st = stats;
      this.weather = weather || 'day';
      this.wx = (G.WEATHER && G.WEATHER[this.weather]) || { grip: 1, roll: 1, reward: 1 };
      this.terrain = new Terrain(level);
      this.reset();
    }

    reset() {
      const T = this.terrain, s = this.level.start, m = T.slope(s);
      Object.assign(this, {
        s, x: 0, y: T.h(s) + this.st.geom.r - this.st.geom.wy - 0.1, vs: 0, vy: 0, vx: 0, th: Math.atan(m), om: 0,
        comp: [0.1, 0.1], fuel: 1, power: 0, state: 'ready', time: 0, stopT: 0,
        grounded: true, bodyContact: false, crashed: false, boosting: false, spinning: false,
        airTime: 0, totalAir: 0, zone: false, zoneNow: false, gusting: 0, airRot: 0, distance: 0, bounces: 0, launched: false,
        events: []
      });
      this.tally = { coins: 0, rings: 0, smashed: 0, flips: 0, clean: 0, topSpeed: 0, near: 0, bestCombo: 1, comboBonus: 0, boostTime: 0 };
      this.combo = { n: 0, at: 0, mult: 1, smashAt: -1, nearAt: -1 };
      this.objects = this.level.objects.map(o => Object.assign({}, o, {
        y: o.y + T.h(o.s), hit: false, x0: o.x
      }));
      this.moveObjects();
    }

    // crosswind strength now, -1 (blowing left) to 1 (right); only depends on the run time
    gust() {
      const w = this.level.wind;
      return w ? Math.max(-1, Math.min(1, 1.25 * Math.sin(this.time * 2 * Math.PI / w.period + (w.phase || 0)) + (w.bias || 0))) : 0;
    }

    // swaying obstacles: their place depends only on the run time, so every run is the same
    moveObjects() {
      for (const o of this.objects) {
        if (o.move && !o.hit) o.x = o.x0 + o.move.amp * Math.sin(this.time * o.move.speed + (o.move.phase || 0));
      }
    }

    // A trick worth `points` extends the chain; later tricks in a chain earn extra.
    trick(points) {
      if (this.crashed) return;
      const c = this.combo;
      c.n++; c.at = this.time;
      const mult = comboLevel(c.n);
      this.tally.comboBonus += points * (mult - 1);
      if (mult > c.mult) this.events.push({ type: 'combo', mult });
      c.mult = mult;
      this.tally.bestCombo = Math.max(this.tally.bestCombo, mult);
    }
    // how much of the chain's time is left, 0..1
    comboLeft() { return this.combo.n ? Math.max(0, 1 - (this.time - this.combo.at) / COMBO_TIME) : 0; }
    breakCombo() { this.combo.n = 0; this.combo.mult = 1; }

    launch(power) {
      this.power = clamp(power, 0, 1);
      const v = 2 + 9 * this.power;
      this.vs = v * Math.cos(this.th);
      this.vy = v * Math.sin(this.th);
      this.state = 'run';
    }

    speed() { return Math.hypot(this.vs, this.vy); }

    // Impulse at an offset (rs, ry) from the centre of mass, along unit direction (ds, dy).
    invMass(rs, ry, ds, dy, I) {
      const c = rs * dy - ry * ds;
      return 1 / this.st.mass + c * c / I;
    }
    impulse(j, rs, ry, ds, dy, I) {
      this.vs += j * ds / this.st.mass;
      this.vy += j * dy / this.st.mass;
      this.om += j * (rs * dy - ry * ds) / I;
    }

    step(dt, input) {
      if (this.state !== 'run') return;
      const st = this.st, T = this.terrain, G_ = st.geom, m = st.mass, I = m * G_.inertia;
      const surf = this.level.surface, air = this.level.air;
      let g = this.level.gravity || GRAV;
      // low-gravity zones (crystal fields) pull less while the car is inside them
      for (const z of this.level.zones || []) if (this.s > z.from && this.s < z.to) { g = z.g; if (!this.zone) this.events.push({ type: 'zone', g }); this.zoneNow = true; }
      this.zone = this.zoneNow; this.zoneNow = false;
      const prevS = this.s;
      const c = Math.cos(this.th), sn = Math.sin(this.th);
      const slope = T.slope(this.s), k = 1 / Math.sqrt(1 + slope * slope);
      const ts = k, ty = slope * k;                      // ground tangent
      const normalV = -this.vs * ty + this.vy * ts;      // impact speed before contact forces
      let Fs = 0, Fy = -m * g, Tq = 0, contacts = 0;

      // Suspension
      for (let i = 0; i < 2; i++) {
        const lx = i ? -G_.ws : G_.ws;
        const cs = this.s + c * lx - sn * G_.wy, cy = this.y + sn * lx + c * G_.wy;
        const sl = T.slope(cs), q = 1 / Math.sqrt(1 + sl * sl), ns = -sl * q, ny = q;
        const comp = G_.r - (cy - T.h(cs)) * q;
        const upright = c * ny - sn * ns;                // wheel must face the ground
        if (comp <= 0 || comp > 1.3 || upright < 0.2) { this.comp[i] = 0; continue; }
        contacts++;
        const rs = cs - ns * G_.r - this.s, ry = cy - ny * G_.r - this.y;
        const vn = (this.vs - this.om * ry) * ns + (this.vy + this.om * rs) * ny;
        const cc = Math.min(comp, G_.travel);
        let F = m * (36 * cc + 1500 * cc * cc * cc) - m * st.damp * (vn < 0 ? 0.6 : 1) * vn;
        F = Math.max(0, F);
        Fs += ns * F; Fy += ny * F; Tq += rs * ny * F - ry * ns * F;
        if (comp > G_.travel) {                          // bump stop
          this.s += ns * (comp - G_.travel) * 0.4; this.y += ny * (comp - G_.travel) * 0.4;
          if (vn < 0) this.impulse(-vn * 0.5 / this.invMass(rs, ry, ns, ny, I), rs, ry, ns, ny, I);
        }
        this.comp[i] = cc;
      }
      this.grounded = contacts > 0;
      const airborne = !this.grounded && !this.bodyContact;
      const V = this.speed();
      const vt = this.vs * ts + this.vy * ty;

      // Engine and rolling resistance
      this.spinning = false;
      if (this.grounded) {
        if (this.s < 0.5) {
          let Fe = Math.min(st.force, st.power / Math.max(V, 4)) * (0.35 + 0.65 * this.power);
          const traction = st.grip * m * g * k * 0.75;
          if (Fe > traction) { Fe = traction + (Fe - traction) * 0.3; this.spinning = true; }
          Fe -= 0.012 * m * g;
          Fs += ts * Fe; Fy += ty * Fe;
        } else {
          const drag = Math.min(st.roll * surf.roll * this.wx.roll * m * g * contacts / 2, Math.abs(vt) * m / dt);
          Fs -= Math.sign(vt) * drag * ts; Fy -= Math.sign(vt) * drag * ty;
        }
      }

      // Turbo
      this.boosting = !!input.boost && this.fuel > 0 && !this.crashed;
      if (this.boosting) {
        const ds = this.grounded ? ts : c, dy = this.grounded ? ty : sn;
        Fs += ds * st.turboForce; Fy += dy * st.turboForce;
        this.fuel = Math.max(0, this.fuel - dt / st.turboTime);
        this.tally.boostTime += dt;
      }

      // Aerodynamics: drag always, lift depends on angle of attack
      if (V > 1) {
        const gamma = Math.atan2(this.vy, this.vs), alpha = wrap(this.th - gamma);
        const q = 0.6 * air * V * V, sa = Math.sin(alpha);
        const D = q * st.cda * (1 + 2.2 * sa * sa);
        Fs -= D * this.vs / V; Fy -= D * this.vy / V;
        if (airborne && Math.cos(alpha) > 0) {
          const stall = clamp(1.6 - Math.abs(alpha) * 1.6, 0, 1);
          const L = q * st.lift * Math.sin(2 * alpha) * stall;
          Fs -= L * this.vy / V; Fy += L * this.vs / V;
          if (!input.pitch) Tq += I * 0.35 * Math.sin(-alpha) * Math.min(1, V * V / 1200);
        }
      }

      // Steam vents push the car upwards
      for (const o of this.objects) {
        if (o.type !== 'vent' || this.crashed) continue;
        if (Math.abs(o.s - this.s) < 7 && Math.abs(o.x - this.x) < 4 && this.y - o.y < 18) {
          Fy += m * o.power;
          if (!o.hit) { o.hit = true; this.events.push({ type: 'vent', obj: o }); }
        }
      }

      // Rotation control and damping
      const pitch = clamp(input.pitch || 0, -1, 1);
      if (!this.crashed && this.s > 0) Tq += pitch * st.airTorque * I * (airborne ? 1 : 0.25);   // locked on the ramp
      Tq -= this.om * I * (airborne ? 0.55 + (pitch ? 0 : st.airSettle) : 2.5);

      this.vs += Fs / m * dt; this.vy += Fy / m * dt; this.om += Tq / I * dt;
      this.s += this.vs * dt; this.y += this.vy * dt; this.th += this.om * dt;

      this.collideBody(I, dt);
      this.steer(dt, input);
      this.landing(normalV, slope, dt);
      this.moveObjects();
      this.collideObjects(prevS);

      this.time += dt;
      if (this.combo.n && (this.crashed || this.time - this.combo.at > COMBO_TIME)) this.breakCombo();
      if (this.s > 0) {
        this.distance = Math.max(this.distance, this.s);
        if (!this.launched) { this.launched = true; this.events.push({ type: 'takeoff', speed: V }); }
      }
      this.tally.topSpeed = Math.max(this.tally.topSpeed, V);
      const resting = (this.grounded || this.bodyContact) && this.speed() < 1.3;
      this.stopT = resting ? this.stopT + dt : 0;
      if (this.stopT > (this.s > 0 ? 0.7 : 2) || this.time > (this.level.time || 75)) this.state = 'done';
    }

    collideBody(I, dt) {
      const T = this.terrain;
      const c = Math.cos(this.th), sn = Math.sin(this.th);
      this.bodyContact = false;
      for (const [lx, ly, mu, roof] of this.st.geom.body) {
        const rs = c * lx - sn * ly, ry = sn * lx + c * ly;
        const ps = this.s + rs, sl = T.slope(ps), q = 1 / Math.sqrt(1 + sl * sl), ns = -sl * q, ny = q;
        const d = (this.y + ry - T.h(ps)) * q;
        if (d >= 0 || d < -2.5) continue;
        this.bodyContact = true;
        if (roof && !this.crashed && this.s > 0) { this.crashed = true; this.events.push({ type: 'crash' }); }
        const vn = (this.vs - this.om * ry) * ns + (this.vy + this.om * rs) * ny;
        this.s += ns * -d * 0.35; this.y += ny * -d * 0.35;
        if (vn >= 0) continue;
        const j = -(1 + 0.15) * vn / this.invMass(rs, ry, ns, ny, I);
        this.impulse(j, rs, ry, ns, ny, I);
        const ds = ny, dy = -ns;
        const vt = (this.vs - this.om * ry) * ds + (this.vy + this.om * rs) * dy;
        const jt = clamp(-vt / this.invMass(rs, ry, ds, dy, I), -mu * j, mu * j);
        this.impulse(jt, rs, ry, ds, dy, I);
      }
      if (this.bodyContact) this.om *= 1 - 1.5 * dt;
    }

    steer(dt, input) {
      const st = this.st, onRamp = this.s < 0;
      let target = clamp(input.steer || 0, -1, 1), rate;
      const grip = st.grip * (onRamp ? 1 : this.level.surface.grip * this.wx.grip);
      if (this.grounded) { target *= onRamp ? 2 + grip * 2 : grip * 11; rate = grip * 5; }
      else { target *= st.airSteer; rate = st.airResponse; }
      if (this.crashed) target = 0;
      this.vx += (target - this.vx) * Math.min(1, rate * dt);
      // gusts: a crosswind that comes and goes, harder in the air than on the ground
      const w = this.level.wind;
      if (w && this.s > 0 && !this.crashed) {
        const gust = this.gust();
        this.vx += gust * w.force * (this.grounded ? 0.35 : 1) * dt;
        const now = Math.abs(gust) > 0.7 ? Math.sign(gust) : 0;
        if (now !== this.gusting) { this.gusting = now; if (now) this.events.push({ type: 'gust', dir: now }); }
      }
      this.x += this.vx * dt;
      const limit = onRamp ? 1.8 : this.level.width;
      if (Math.abs(this.x) > limit) { this.x = clamp(this.x, -limit, limit); this.vx = 0; }
    }

    landing(normalV, slope, dt) {
      const touching = this.grounded || this.bodyContact;
      if (!touching) {
        this.airTime += dt; this.airRot += this.om * dt;
        if (this.s > 0) this.totalAir += dt;
        return;
      }
      if (this.airTime > 0.3 && this.s > 2) {
        const st = this.st, impact = Math.max(0, -normalV);
        const angle = Math.abs(wrap(this.th - Math.atan(slope)));
        const excess = Math.max(0, impact - st.tolerance);
        const loss = impact * (0.12 + 0.85 * Math.min(angle, 1.5) * Math.max(0.35, 1.35 - st.grip * 0.6)) + excess * 0.7;
        // landing hard and badly tilted wrecks the car
        if (!this.crashed && angle > 0.85 && impact > st.tolerance) { this.crashed = true; this.events.push({ type: 'crash' }); }
        this.vs -= Math.sign(this.vs) * Math.min(loss, Math.abs(this.vs) * 0.6);
        const flips = Math.floor((Math.abs(this.airRot) + 1.0) / (Math.PI * 2));
        const clean = !this.crashed && angle < 0.25 && this.bounces === 0;
        if (!this.crashed) this.tally.flips += flips;
        if (clean) this.tally.clean = 1;
        this.bounces++;
        this.events.push({ type: 'land', impact, angle, clean, flips: this.crashed ? 0 : flips, bounce: this.bounces });
        if (!this.crashed) for (let i = 0; i < flips; i++) this.trick(100);
        if (clean) this.trick(60);
      }
      this.airTime = 0; this.airRot = 0;
    }

    collideObjects(prevS) {
      for (const o of this.objects) {
        if (o.hit || o.type === 'vent') continue;
        const ds = o.s - this.s;
        if (ds > 8 || ds < -8) continue;
        const dx = Math.abs(o.x - this.x), dy = Math.abs(o.y - this.y);
        const crossed = prevS < o.s && this.s >= o.s;
        if (o.type === 'coin') {
          if (Math.hypot(ds * 0.8, dx, dy) < 3.2) { o.hit = true; this.tally.coins++; this.events.push({ type: 'coin', obj: o }); this.trick(8); }
        } else if (o.type === 'ring') {
          if (crossed && Math.hypot(dx, dy) < o.r) {
            o.hit = true; this.tally.rings++; this.vs += 4; this.events.push({ type: 'ring', obj: o }); this.trick(50);
          }
        } else if (o.type === 'pad') {
          if (crossed && dx < 3 && this.y - o.y < 3.5 && !this.crashed) {
            o.hit = true; this.vs += o.power; this.vy += 2.5; this.events.push({ type: 'pad', obj: o }); this.trick(20);
          }
        } else {
          const d = SOLID[o.type], car = this.st.geom.hit;
          if (Math.abs(ds) < car[0] + d.half[0] && dx < car[1] + d.half[1] && dy < car[2] + d.half[2]) {
            o.hit = true; this.tally.smashed++;
            const speed = this.vs;
            this.vs *= this.st.mass / (this.st.mass + d.mass);   // momentum transfer
            this.om += (o.y > this.y ? 1 : -1) * d.mass / this.st.mass * 1.5;
            this.events.push({ type: 'smash', obj: o, speed });
            // a whole wall counts as one trick
            if (this.time - this.combo.smashAt > 0.35) { this.combo.smashAt = this.time; this.trick(4); }
          } else if (crossed && this.s > 0 && !this.crashed && this.speed() > NEAR_SPEED && this.time - this.combo.nearAt > 0.5) {
            const gap = Math.max(dx - car[1] - d.half[1], dy - car[2] - d.half[2]);
            if (gap >= 0 && gap < NEAR_GAP) {
              this.combo.nearAt = this.time; this.tally.near++;
              this.events.push({ type: 'near', obj: o }); this.trick(25);
            }
          }
        }
      }
    }

    // firstWin: true if this level has not been won before.
    reward(firstWin) {
      const t = this.tally, lines = [], mult = this.level.reward;
      const add = (label, v) => { if (v > 0) lines.push([label, Math.round(v)]); };
      add('Distance ' + Math.floor(this.distance) + ' m', this.distance * 0.7);
      add('Air time ' + this.totalAir.toFixed(1) + ' s', this.totalAir * 8);
      add('Coins grabbed ×' + t.coins, t.coins * 8);
      add('Fire rings ×' + t.rings, t.rings * 50);
      add('Flips ×' + t.flips, t.flips * 100);
      add('Smashed ×' + t.smashed, t.smashed * 4);
      add('Near misses ×' + t.near, t.near * 25);
      add('Combo bonus, best ×' + t.bestCombo, t.comboBonus);
      if (this.power >= 0.94) add('Perfect launch', 30);
      if (t.clean) add('Clean landing', 60);
      const base = lines.reduce((a, l) => a + l[1], 0);
      add('Level ' + (G.LEVELS.indexOf(this.level) + 1) + ' bonus ×' + mult, base * (mult - 1));
      add(this.wx.name + ' bonus ×' + this.wx.reward, base * mult * (this.wx.reward - 1));
      if (this.distance >= this.level.goal) add(firstWin ? 'FIRST WIN' : 'Level won', (firstWin ? 350 : 150) * mult);
      return { lines, total: lines.reduce((a, l) => a + l[1], 0) };
    }

    // A steady computer driver, used only by automated balance tests.
    autoInput() {
      const air = !this.grounded && !this.bodyContact;
      const gamma = Math.atan2(this.vy, Math.max(this.vs, 1));
      const high = this.y - this.terrain.h(this.s) > 7 || this.vy > 0;
      const target = high ? clamp(gamma + 0.18, -0.35, 0.35) : 0.06;
      return {
        pitch: air ? clamp(wrap(target - this.th) * 3 - this.om * 1.2, -1, 1) : 0,
        boost: air && this.s > 5 && Math.abs(wrap(this.th - 0.2)) < 0.4,
        steer: clamp(-this.x * 0.3, -1, 1)
      };
    }
  }

  G.Sim = Sim;
  G.DT = DT;
})(globalThis.G = globalThis.G || {});
