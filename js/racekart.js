// The kart model of a car for racing: arcade handling with drifting and mini-turbos, boost pads, gliding over
// gaps, hits from items, and the computer drivers.
(function (G) {
  const T = THREE;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const CC = { easy: { name: '50cc', top: 0.84, ai: 0.88, rubber: 0.02, aggr: 0.3 }, normal: { name: '100cc', top: 0.93, ai: 0.95, rubber: 0.04, aggr: 0.6 }, hard: { name: '150cc', top: 1.14, ai: 1.0, rubber: 0.06, aggr: 1.0 } };
  G.RACE_CC = CC;
  const DRIFT_STAGES = [0.7, 1.5, 2.5], DRIFT_BOOST = [0, 0.9, 1.5, 2.2];

  // what a car and its upgrades mean on a race track
  G.kartStats = function (carId, up, cc) {
    const s = G.stats(up, carId), m = G.car(carId).mod, k = CC[cc] || CC.normal;
    return {
      top: (31 + 7.5 * (Math.sqrt(s.power / 1e5) - 1)) * k.top,
      accel: 11 + 6 * (Math.sqrt(s.force / 4200) - 1),
      turn: (1.2 + 0.085 * up.wheels) * Math.sqrt(m.grip),
      grip: 7.5 + 0.9 * up.wheels,
      boostMult: 1.2 + 0.035 * up.turbo + (m.boost - 1) * 0.1,
      boostLen: (s.turboTime / 0.9) * 0.95,
      mass: s.mass / 1400,
      rough: clamp(0.46 + 0.06 * up.suspension + m.tol * 0.012, 0.4, 0.85),
      sink: Math.max(1.8, 2.9 / Math.sqrt(m.lift) - 0.1 * up.weight),
      glideTurn: 0.9 + 0.09 * up.air * m.air + (m.air - 1) * 0.3,
      radius: 1.9
    };
  };

  const FLAG = G.RaceTrack.FLAG;
  let uid = 0;

  class Kart {
    constructor(o) {
      this.uid = ++uid; this.id = o.id; this.name = o.name; this.human = !!o.human; this.up = o.up; this.cc = o.cc || 'normal';
      this.st = o.tune ? G.Tuning.kartStats(o.id, o.tune) : G.kartStats(o.id, o.up, this.cc); this.tune = o.tune; if (o.tune && o.human) this.soundId = G.Tuning.soundId(o.id, o.tune); this.skill = o.skill || 1; this.lane = o.lane || 0; this.color = o.color; this.chute = o.chute || 'classic';
      this.paint = o.paint; this.style = o.style;
      this.rearAxle = ((G.car(o.id).geom || {}).ws || 1.35) * 0.9;     // the car turns about its rear wheels, not its middle
      this.reset();
    }
    reset() {
      Object.assign(this, {
        x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0, vy: 0, fs: 0, ls: 0, grounded: true, airT: 0, glideOK: false, gliding: false, glideT: 0,
        drifting: 0, driftT: 0, driftStage: 0, boostT: 0, boostKick: 0, spinT: 0, spin: 0, shockT: 0, shieldT: 0, starT: 0, railT: 0, invulnT: 0, fallT: 0,
        item: null, roulette: 0, rouletteItem: null, itemUses: 0, coins: 0, prog: 0, lastF: 0, lap: 0, finished: false, finishTime: 0, place: 0, tilt: 0, bump: 0,
        loc: { f: 0, i: 0, lat: 0, d: 0 }, safeF: 0, safeT: 0, surface: 'road', events: [], stuck: 0, wrong: 0, lean: 0, steerOut: 0, roughT: 0, out: false, hitBy: null, trail: 0
      });
    }
    // put the kart on the track at fractional sample f and lateral offset
    putOn(track, f, lat, speed) {
      const p = track.point(f, lat), t = track.tangent(f);
      this.x = p.x; this.z = p.z; this.y = p.y; this.yaw = Math.atan2(t.x, -t.z); this.vx = t.x * speed; this.vz = t.z * speed; this.fs = speed; this.ls = 0; this.vy = 0;
      this.grounded = true; this.gliding = false; this.airT = 0;
      track.locate(this.x, this.z, null, this.loc); this.lastF = this.loc.f; this.safeF = this.loc.f;
    }
    get fwdX() { return Math.sin(this.yaw); }
    get fwdZ() { return -Math.cos(this.yaw); }
    get boosting() { return this.boostT > 0 || this.starT > 0 || this.railT > 0; }
    get untouchable() { return this.shieldT > 0 || this.starT > 0 || this.railT > 0 || this.invulnT > 0 || this.fallT > 0; }
    emit(name, a) { this.events.push([name, a]); }

    boost(seconds, kick) { this.boostT = Math.max(this.boostT, seconds * this.st.boostLen); if (kick) { this.fs += kick; } this.emit('boost', seconds); }

    // hit by something: 'spin' (oil), 'blast' (rocket, mine), 'shock' (shockwave)
    hit(kind, by) {
      if (this.untouchable) { if (this.shieldT > 0 && kind !== 'shock') { this.shieldT = 0; this.emit('shield-pop'); } return false; }
      if (this.finished && !this.human) return false;
      this.hitBy = by || null; this.drifting = 0; this.driftT = 0; this.driftStage = 0; this.boostT = 0; this.gliding = false;
      if (kind === 'spin') { this.spinT = 1.15; this.fs *= 0.4; }
      else if (kind === 'blast') { this.spinT = 1.5; this.fs *= 0.15; if (this.grounded) { this.vy = 11; this.grounded = false; this.airT = 0; } }
      else if (kind === 'shock') { this.shockT = 4; this.spinT = 0.9; this.fs *= 0.5; this.item = null; this.roulette = 0; }
      this.emit('hit', kind);
      return true;
    }

    // one physics step. in: { steer -1..1, drift, brake, throttle }
    step(dt, track, input, ctx) {
      const st = this.st, loc = this.loc;
      track.locate(this.x, this.z, this.loc.f, loc);
      const surf = track.surface(loc);
      this.surface = surf.kind;
      // timers
      if (this.boostT > 0) this.boostT -= dt;
      if (this.spinT > 0) this.spinT -= dt;
      if (this.shockT > 0) this.shockT -= dt;
      if (this.shieldT > 0) this.shieldT -= dt;
      if (this.starT > 0) this.starT -= dt;
      if (this.invulnT > 0) this.invulnT -= dt;
      if (this.railT > 0) this.railT -= dt;
      const rail = this.railT > 0, spun = this.spinT > 0 || this.fallT > 0;
      let steer = spun || rail ? 0 : clamp(input.steer || 0, -1, 1);
      const gas = spun ? 0 : input.throttle === undefined ? 1 : input.throttle;
      const fx = Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = Math.sin(this.yaw);

      // ---- fallen into a gap: wait, then come back
      if (this.fallT > 0) {
        this.fallT -= dt;
        this.vy -= track.gravity * dt; this.y += this.vy * dt;
        if (this.fallT <= 0) this.respawn(track, ctx);
        return;
      }
      if (rail) {
        // a rocket on rails: follows the centre line at speed
        const f = loc.f + st.top * 1.5 * dt / track.ds * 1.0;
        const tgt = track.point(f + 4, clamp(loc.lat * 0.9, -4, 4));
        const dx = tgt.x - this.x, dz = tgt.z - this.z, want = Math.atan2(dx, -dz);
        let da = want - this.yaw; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
        this.yaw += clamp(da, -3 * dt, 3 * dt) * 4;
        this.fs += (st.top * 1.5 - this.fs) * Math.min(1, 3 * dt);
        this.ls = 0;
        this.vx = Math.sin(this.yaw) * this.fs; this.vz = -Math.cos(this.yaw) * this.fs;
        this.x += this.vx * dt; this.z += this.vz * dt;
        const s2 = track.surface(track.locate(this.x, this.z, loc.f, loc)); this.y += (s2.y > -1e3 ? s2.y - this.y : 0) * Math.min(1, 12 * dt);
        this.grounded = true; this.surface = 'road';
        return;
      }
      const ground = surf.y, voidBelow = surf.kind === 'void';

      // ---- ground handling
      let topNow = st.top * this.skill * (this.coins ? 1 + this.coins * 0.004 : 1);
      let gripK = 1, turnK = 1;
      const kind = surf.kind;
      if (kind === 'rough') { topNow *= st.rough; gripK = 0.5; }
      else if (kind === 'slow') { topNow *= 0.72; gripK = 0.7; }
      else if (kind === 'ice') { gripK = 0.14; turnK = 0.8; }
      if (this.shockT > 0) topNow *= 0.55;
      const boosting = this.boosting;
      if (boosting) topNow = st.top * this.skill * (this.starT > 0 ? 1.22 : st.boostMult) * (kind === 'rough' ? 0.9 : 1);

      if (this.grounded) {
        let fs = this.vx * fx + this.vz * fz, ls = this.vx * rx + this.vz * rz;
        if (gas > 0) {
          const room = 1 - fs / topNow;
          fs += st.accel * (boosting ? 2.6 : 1) * Math.max(0, room) * gas * dt;
        }
        if (fs > topNow) fs -= (fs - topNow) * (boosting ? 0.8 : 2.2) * dt;
        this.braking = !!input.brake && fs > 1;
        if (input.brake && !spun) { if (fs > 0.5) fs -= (st.brake || 42) * dt; else fs = Math.max(-9, fs - 14 * dt); }
        if (!gas && !input.brake) fs *= 1 - 0.5 * dt;
        fs *= 1 - 0.03 * dt;
        if (kind === 'rough') fs *= 1 - 0.9 * dt;
        // steering and drifting
        const dir = this.drifting;
        const spd = clamp(Math.abs(fs) / 9, 0, 1) * (1 - 0.28 * clamp(fs / st.top, 0, 1)) * (fs < 0 ? -1 : 1);
        if (input.drift && !dir && fs > 15 && Math.abs(steer) > 0.25 && kind !== 'ice' && !spun) {
          this.drifting = Math.sign(steer); this.driftT = 0; this.driftStage = 0; this.hop = 0.18; this.emit('drift-start');
          ls += this.drifting * 2.4;
        }
        if (this.drifting) {
          const d = this.drifting;
          if (!input.drift || fs < 11 || spun || kind === 'ice') this.endDrift();
          else {
            steer = clamp(0.6 + 0.5 * (steer * d), 0.4, 1.1) * d * 1.32 + (steer * d < 0 ? steer * 0.4 : 0);
            ls += d * (0.9 + 0.5 * Math.max(0, steer * d)) * dt * 3 * Math.min(1, fs / 30);   // the tail swings out and stays out
            this.driftT += dt * (0.85 + 0.35 * Math.max(0, input.steer * d));
            const stage = this.driftT > DRIFT_STAGES[2] ? 3 : this.driftT > DRIFT_STAGES[1] ? 2 : this.driftT > DRIFT_STAGES[0] ? 1 : 0;
            if (stage > this.driftStage) { this.driftStage = stage; this.emit('drift-stage', stage); }
          }
        }
        const rate = steer * st.turn * turnK * spd * (this.shockT > 0 ? 0.8 : 1);
        { const y0 = this.yaw; this.yaw += rate * dt; this.turnRate = rate;
          if (!this.drifting && fs > 0.5) {               // front-wheel steering: the rear axle stays on its line, the nose swings into the turn
            const b = this.rearAxle; this.x += b * (Math.sin(this.yaw) - Math.sin(y0)); this.z -= b * (Math.cos(this.yaw) - Math.cos(y0));
          } }
        // sideways slip fades at the grip rate; drifting keeps most of it
        const slipK = this.drifting ? 0.38 : gripK;
        ls *= Math.exp(-st.grip * slipK * dt);
        if (this.drifting) ls += this.drifting * 0.0;
        const nfx = Math.sin(this.yaw), nfz = -Math.cos(this.yaw), nrx = Math.cos(this.yaw), nrz = Math.sin(this.yaw);
        this.vx = nfx * fs + nrx * ls; this.vz = nfz * fs + nrz * ls;
        this.fs = fs; this.ls = ls;
      } else {
        // in the air: the glider steers, nothing else does much
        const gl = this.gliding;
        let fs = this.vx * fx + this.vz * fz, ls = this.vx * rx + this.vz * rz;
        // like Mario Kart: in the air the car is gently guided along the road, and the wheel still moves it from side to side
        let guide = 0;
        if (this.human) {
          const w = track.w[loc.i] || 8, look = gl ? 22 : 12;
          const tl = clamp(loc.lat * 0.55 + steer * (w - 3.5) * 0.85, -(w - 3), w - 3);
          const aim = track.point(loc.f + look / track.ds, tl);
          let da = Math.atan2(aim.x - this.x, -(aim.z - this.z)) - Math.atan2(this.vx, -this.vz);
          while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
          guide = clamp(da * 3.2, -1.6, 1.6) * (gl ? 1 : 0.6);
        }
        this.yaw += (this.human ? guide : steer * (gl ? 1.05 * st.glideTurn : 0.35)) * dt;
        ls *= Math.exp(-(gl ? 2.2 : 0.2) * dt);
        fs *= 1 - (gl ? 0.012 : 0.004) * dt;
        const nfx = Math.sin(this.yaw), nfz = -Math.cos(this.yaw), nrx = Math.cos(this.yaw), nrz = Math.sin(this.yaw);
        // the velocity swings round to the nose
        const keep = gl ? Math.exp(-2.4 * dt) : 1;
        const vfs = fs, wx = nfx * vfs + nrx * ls, wz = nfz * vfs + nrz * ls;
        this.vx = this.vx * keep + wx * (1 - keep); this.vz = this.vz * keep + wz * (1 - keep);
        this.fs = this.vx * nfx + this.vz * nfz; this.ls = this.vx * nrx + this.vz * nrz;
      }

      // ---- move
      this.x += this.vx * dt; this.z += this.vz * dt;
      track.locate(this.x, this.z, loc.f, loc);
      const here = track.surface(loc);
      // over a cliff jump the glider cannot leave the road sideways: soft invisible rails keep it above the track
      if (!this.grounded && (this.gliding || this.glideOK)) {
        const lim = track.wAt(loc.f) - 1.2;
        if (Math.abs(loc.lat) > lim) {
          const sg = Math.sign(loc.lat), p = track.point(loc.f, sg * lim), q = track.point(loc.f, sg * lim + 1);
          const rx = q.x - p.x, rz = q.z - p.z, rl = Math.hypot(rx, rz) || 1, nx = rx / rl * sg, nz = rz / rl * sg;   // points outward
          this.x = p.x; this.z = p.z;
          const vo = this.vx * nx + this.vz * nz;
          if (vo > 0) { this.vx -= vo * nx; this.vz -= vo * nz; }
          track.locate(this.x, this.z, loc.f, loc);
        }
      }

      // walls: slide along them and lose a little speed
      if (here.kind === 'wall' && this.grounded) {
        const edge = track.wAt(loc.f) + track.shoulder, sg = Math.sign(loc.lat);
        const p = track.point(loc.f, sg * (edge - 0.1)), t = track.tangent(loc.f);
        const nx = -t.z * -sg, nz = t.x * -sg;                     // normal pointing back into the track
        this.x = p.x; this.z = p.z;
        const vn = this.vx * nx + this.vz * nz;
        if (vn < 0) {
          this.vx -= (1.25) * vn * nx; this.vz -= (1.25) * vn * nz;
          const sev = -vn; this.fs *= 0.86; this.emit('wall', sev);
          if (this.drifting) this.endDrift(true);
          const nfx = Math.sin(this.yaw), nfz = -Math.cos(this.yaw);
          this.fs = this.vx * nfx + this.vz * nfz;
        }
        track.locate(this.x, this.z, loc.f, loc);
      }
      const s2 = here.kind === 'wall' ? track.surface(loc) : here;

      // ---- height
      const g = track.gravity;
      if (this.grounded) {
        const target = s2.y;
        const kicker = (track.flags[loc.i] & FLAG.RAMP || track.flag(loc.f - 4) & FLAG.RAMP) && this.vy > 1.5 && this.fs > 14 && this.y + this.vy * dt - 0.5 * g * dt * dt > target + 0.08;
        if (s2.kind === 'void' || kicker || this.y - target > 0.3 + Math.max(0, -this.vy * dt)) {
          // the ground fell away: take off with the speed we were climbing at
          this.grounded = false; this.airT = 0; this.glideT = 0;
          this.glideOK = !!(track.flags[loc.i] & FLAG.GLIDE) || !!(track.flag(loc.f - 6) & FLAG.GLIDE);
          // leave a ramp at the climb rate of the ramp, whatever the last frame of ground-following did
          if (track.flags[loc.i] & FLAG.RAMP || track.flag(loc.f - 3) & FLAG.RAMP) {
            const slope = (track.yAt(loc.f - 1) - track.yAt(loc.f - 5)) / (4 * track.ds);
            this.vy = Math.max(this.vy, slope * Math.max(0, this.fs));
          }
          if (this.vy > 14) this.vy = 14;
          this.emit('takeoff', this.vy);
        } else {
          const gv = (target - this.y) / dt; this.vy = clamp(this.vy * 0.5 + gv * 0.5, -30, 30);
          this.y = target;
          this.safeT -= dt;
          if (this.safeT <= 0 && (s2.kind === 'road' || s2.kind === 'ice' || s2.kind === 'slow') && !(track.flags[loc.i] & (FLAG.VOID | FLAG.RAMP))) { this.safeF = loc.f; this.safeT = 0.3; }
        }
      }
      if (!this.grounded) {
        this.airT += dt;
        if (this.glideOK && !this.gliding && this.airT > 0.22 && !(this.spinT > 0)) { this.gliding = true; this.glideT = 0; this.emit('glide');
          if (this.human) {   // leave the ramp pointing down the road, whatever the drift was doing
            const t = track.tangent(loc.f + 6), sp = Math.hypot(this.vx, this.vz) || 1;
            this.vx = this.vx * 0.15 + t.x * sp * 0.85; this.vz = this.vz * 0.15 + t.z * sp * 0.85; this.yaw = Math.atan2(t.x, -t.z);
            if (this.drifting) this.endDrift(true);
          }
        }
        if (this.gliding) {
          this.glideT += dt;
          // over the far side of a gap the canopy brings the car down onto the road without drifting past it
          let want = -st.sink;
          if (s2.y > -1e3 && s2.kind !== 'void' && !(track.flags[loc.i] & FLAG.VOID)) want = -Math.max(st.sink, Math.min(20, (this.y - s2.y) * 2.2));
          this.vy += (want - this.vy) * Math.min(1, 4 * dt);
        }
        else this.vy -= g * dt;
        this.y += this.vy * dt;
        const land = s2.y;
        if (s2.kind !== 'void' && s2.kind !== 'wall' && this.y <= land + 0.02 && (this.vy <= 0 || this.airT > 0.2)) {
          const impact = -this.vy, was = this.gliding;
          this.y = land; this.grounded = true;
          this.emit('land', impact);
          if (was) { this.emit('glide-land'); this.boost(0.7, 3); }
          else if (this.airT > 0.9 && impact > 7) { this.boost(0.35, 0); }
          this.gliding = false; this.glideOK = false;
          this.vy = 0;
          if (impact > 16 && !was) this.fs *= 0.9;
        } else if (this.y < track.yAt(loc.f) - 26 || this.y < -200) {
          this.fallT = 1.5; this.emit('fall'); this.drifting = 0; this.gliding = false;
        }
      }

      // ---- boost pads and drift boost
      const pad = this.grounded ? track.padAt(loc.f, loc.lat) : null;
      if (pad && this.padCool !== pad) { this.boost(1.0, 2); this.emit('pad'); this.padCool = pad; } else if (!pad) this.padCool = null;
      this.lean += (clamp((this.turnRate || 0) * -0.08, -0.12, 0.12) - this.lean) * Math.min(1, 6 * dt);
      if (this.hop > 0) this.hop -= dt * 0.9;
      // wrong way
      const dirDot = this.vx * track.tx[loc.i] + this.vz * track.tz[loc.i];
      this.wrong = dirDot < -3 && this.grounded ? this.wrong + dt : Math.max(0, this.wrong - dt * 2);
      // stuck for too long
      this.stuck = this.grounded && Math.abs(this.fs) < 2.5 && !spun ? this.stuck + dt : 0;
      // progress
      let df = loc.f - this.lastF; const N = track.N;
      if (df > N / 2) df -= N; else if (df < -N / 2) df += N;
      this.prog += df; this.lastF = loc.f;
      this.lap = Math.floor(this.prog / N);
      this.trail += dt;
    }

    endDrift(silent) {
      if (this.drifting && this.driftStage > 0 && !silent && !this.noTurbo) {
        this.boost(DRIFT_BOOST[this.driftStage], 0); this.emit('mini-turbo', this.driftStage); this.miniCount = (this.miniCount || 0) + 1;
      }
      this.drifting = 0; this.driftT = 0; this.driftStage = 0;
    }

    respawn(track, ctx) {
      const f = this.safeF - 14;
      this.putOn(track, f, clamp(this.loc.lat, -3, 3) * 0.3, 24);
      let np = Math.floor(this.prog / track.N) * track.N + this.loc.f;
      if (np - this.prog > track.N / 2) np -= track.N; else if (this.prog - np > track.N / 2) np += track.N;
      this.prog = np;
      this.lastF = this.loc.f; this.invulnT = 2.4; this.fallT = 0; this.vy = 0; this.spinT = 0; this.boostT = 0; this.boost(1.6, 0);
      this.emit('respawn');
    }
  }
  G.Kart = Kart;

  // ---------- computer drivers ----------
  G.RaceAI = {
    // a control for the kart this frame
    drive(k, track, field, dt) {
      const loc = k.loc, N = track.N, st = k.st, f = loc.f;
      const speed = Math.max(8, k.fs);
      const look = 7 + speed * 0.62;
      // where to aim: the racing line plus the driver's own lane, avoiding karts ahead
      const w = track.wAt(f) - 3.2;
      let want = clamp(k.lane * w, -w, w);
      // dodge hazards and slower karts in front
      for (const o of field.karts) {
        if (o === k) continue;
        let d = o.loc.f - f; if (d < -N / 2) d += N; if (d > N / 2) d -= N;
        if (d > 0 && d < 9 && Math.abs(o.loc.lat - loc.lat) < 3.8 && o.fs < k.fs + 4) want = o.loc.lat + (loc.lat >= o.loc.lat ? 4.2 : -4.2);
      }
      for (const h of field.hazards) {
        let d = h.f - f; if (d < -N / 2) d += N; if (d > N / 2) d -= N;
        if (d > 0 && d < 12 && Math.abs(h.lat - loc.lat) < 3.4 && h.owner !== k) want = h.lat + (loc.lat >= h.lat ? 4 : -4);
      }
      // lucky boxes in reach
      if (!k.item && !k.roulette) {
        let best = null;
        for (const b of track.boxes) {
          if (b.ready > 0) continue;
          let d = b.i - f; if (d < -N / 2) d += N; if (d > N / 2) d -= N;
          if (d > 6 && d < 34 && (!best || d < best.d)) best = { d, b };
        }
        if (best) want = clamp(best.b.lat, -w, w);
      }
      const aim = track.point(f + look / track.ds, 0), t = track.tangent(f + look / track.ds);
      const tx = aim.x + (-t.z) * want, tz = aim.z + t.x * want;
      const head = !k.grounded && Math.hypot(k.vx, k.vz) > 5 ? Math.atan2(k.vx, -k.vz) : k.yaw;      // in the air the car goes where it moves, not where it points
      let da = Math.atan2(tx - k.x, -(tz - k.z)) - head;
      while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
      const steer = clamp(da * (k.grounded ? 2.4 : 4.2), -1, 1);
      // how sharp is the bend ahead?
      let kmax = 0; const ahead = Math.round((18 + speed * 1.6) / track.ds);
      for (let i = 2; i < ahead; i += 3) kmax = Math.max(kmax, Math.abs(track.kappa[(Math.round(f) + i) % N]));
      const corner = 1.05 / Math.max(kmax, 1e-4);
      const brake = k.grounded && k.fs > corner * 1.16 && !(track.flags[loc.i] & FLAG.RAMP) && k.fs > 24;
      const bend = Math.abs(track.kappa[Math.round(f + 6) % N]);
      const wantDrift = k.grounded && k.fs > 22 && ((kmax > 1 / 80 && Math.abs(steer) > 0.45) || (k.drifting && kmax > 1 / 170)) && (field.cc !== 'easy' || k.skill > 0.9);
      const driftOK = wantDrift && !(track.flags[loc.i] & (FLAG.OPEN | FLAG.RAMP));
      return { steer, drift: driftOK, brake: brake && !k.drifting, throttle: 1 };
    },
    // use the held item when it makes sense; returns true to fire
    wantsItem(k, track, field, dt) {
      if (!k.item) { k.aiWait = 0; return false; }
      k.aiWait = (k.aiWait || 0) + dt;
      if (k.aiWait < (k.aiDelay === undefined ? (k.aiDelay = 0.6 + Math.random() * 2.2) : k.aiDelay)) return false;
      const N = track.N, f = k.loc.f, id = k.item.id;
      let ahead = null, behind = null;
      for (const o of field.karts) {
        if (o === k) continue;
        let d = o.loc.f - f; if (d < -N / 2) d += N; if (d > N / 2) d -= N;
        if (d > 0 && (!ahead || d < ahead.d)) ahead = { d, o };
        if (d < 0 && (!behind || d > behind.d)) behind = { d, o };
      }
      const near = ahead && ahead.d * track.ds < 70, back = behind && -behind.d * track.ds < 26;
      let go = false;
      if (id === 'rocket' || id === 'bouncer') go = !!near && ahead.d * track.ds > 10;
      else if (id === 'oil' || id === 'mine') go = !!back;
      else if (id === 'shield') go = k.aiWait > 3 || !!back;
      else if (id === 'shockwave') go = field.karts.some(o => o !== k && o.prog > k.prog + 20);
      else go = k.grounded;
      if (go) { k.aiDelay = undefined; k.aiWait = 0; }
      return go;
    }
  };
})(globalThis.G);
