// A race: builds one circuit, puts eight cars on the grid, runs the countdown, the laps, the gadgets and the finish.
(function (G) {
  const T = THREE, M = G.Models;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const POINTS = [15, 12, 10, 8, 6, 4, 2, 1];
  const NAMES = ['Nova', 'Blaze', 'Rex', 'Vega', 'Kira', 'Drift', 'Echo', 'Tank', 'Luna', 'Bolt', 'Zed', 'Mako', 'Pixel', 'Rogue', 'Sable', 'Turbo', 'Juno', 'Axel'];
  const STAGE = [0x000000, 0x35c4ff, 0xff9a2e, 0xd06bff];
  const MODES = {
    gp: { name: 'Grand Prix', note: 'Three or four races for points, best cup wins', cup: true },
    single: { name: 'Single Race', note: 'Pick any circuit, three laps against seven rivals' },
    time: { name: 'Time Trial', note: 'Alone on the road with three nitros every lap' },
    elim: { name: 'Last One Standing', note: 'The racer in last place is knocked out every 18 seconds' },
    lap: { name: 'Lap Race', note: 'Pure racing: no gadgets, no jumps, a light start and a chequered flag', lap: true }
  };
  G.RACE_MODES = MODES;
  G.RACE_POINTS = POINTS;

  // the cars the player may drive: every car whose level has been reached
  G.ownedCars = save => G.CARS.filter(c => c.lap ? false : c.race ? (save.race.garage || []).includes(c.id) : G.LEVELS.some(l => l.car === c.id && G.unlocked(l, save.best)));
  const paintOf = (save, id) => { const p = G.PAINTS.find(q => q.id === G.Save.car(save, id).paint); return p ? p.color : 0xffffff; };

  // eight racers: the player, then rivals with cars and tuning matched to the engine size
  G.makeField = function (save, carId, cc, solo) {
    const mine = G.Save.car(save, carId), R = save.race;
    const field = [{ human: true, id: carId, name: save.nickname || 'You', up: { ...mine.upgrades }, paint: paintOf(save, carId), style: mine.style, chute: R.chute, skill: 1, lane: 0 }];
    if (solo) return field;
    const pool = G.CARS.filter(c => c.id !== carId && !c.lap).sort(() => Math.random() - 0.5);
    const names = NAMES.slice().sort(() => Math.random() - 0.5), base = { easy: 1.5, normal: 3.5, hard: 5.5 }[cc] || 3.5;
    for (let i = 0; i < 7; i++) {
      const c = pool[i % pool.length], lv = () => clamp(Math.round(base + (Math.random() - 0.4) * 3), 0, G.MAX_LEVEL);
      const paint = G.PAINTS[(Math.random() * G.PAINTS.length) | 0];
      field.push({
        human: false, id: c.id, name: names[i], up: { engine: lv(), turbo: lv(), wheels: lv(), suspension: lv(), weight: lv(), air: lv() }, paint: paint.color, style: G.Save.car({ cars: {} }, c.id).style,
        chute: G.RaceChutes.list[(Math.random() * G.RaceChutes.list.length) | 0].id, skill: 0.84 + Math.random() * 0.18 + (cc === 'hard' ? 0.05 : 0), lane: (Math.random() * 2 - 1) * 0.75
      });
    }
    return field;
  };

  // Lap Race field: the player's tuned lap car, and the other lap cars tuned to about the same PI
  G.makeLapField = function (save, carId, cc) {
    const T = G.Tuning, fit = T.fitted(save, carId), mine = G.Save.car(save, carId), pi = T.perf(carId, fit).pi;
    const field = [{ human: true, id: carId, name: save.nickname || 'You', up: { ...mine.upgrades }, tune: fit, paint: paintOf(save, carId), style: mine.style, chute: 'classic', skill: 1, lane: 0 }];
    // class racing: only cars whose stock PI fits under the player's, each tuned up to about the same PI
    const names = NAMES.slice().sort(() => Math.random() - 0.5);
    const fits = T.cars().filter(c => T.perf(c.id, {}).pi <= pi + 30);
    const pool = (fits.length ? fits : [G.car(carId)]).slice().sort(() => Math.random() - 0.5);
    for (let i = 0; i < 7; i++) {
      const c = pool[i % pool.length], target = pi + (Math.random() - 0.5) * 30;
      const paint = G.PAINTS[(Math.random() * G.PAINTS.length) | 0];
      field.push({ human: false, id: c.id, name: names[i], up: { engine: 0, turbo: 0, wheels: 0, suspension: 0, weight: 0, air: 0 }, tune: T.autoTune(c.id, target), paint: paint.color,
        style: G.Save.car({ cars: {} }, c.id).style, chute: 'classic', skill: ({ easy: 0.86, normal: 0.93, hard: 0.99 }[cc] || 0.93) + Math.random() * 0.06, lane: (Math.random() * 2 - 1) * 0.75 });
    }
    return field;
  };

  class Race {
    // core: { scene, camera, fx, sky, sun, Sound, Music, look(themeName, weather) }
    // o: { track, cc, mode, field, start (array of grid order), onFinish }
    constructor(core, o) {
      this.core = core; this.o = o; this.mode = o.mode || 'single'; this.cc = o.cc || 'normal';
      const base = G.raceTrack(o.track), scene = core.scene;
      // a lap race is the same circuit closed up and cleaned: no lucky boxes, boost pads, hops or cliff jumps
      const cond = ['night', 'rain'].includes(o.weather) ? o.weather : null;          // chosen conditions override the circuit's own
      const def = this.def = Object.assign({}, base, this.mode === 'lap' ? { boxes: [], pads: [], gaps: [], hops: [], lapRace: true } : {}, cond ? { weather: cond } : {});
      this.cond = cond || 'day';
      this.lapRace = this.mode === 'lap' || this.mode === 'traffic';
      this.track = new G.RaceTrack(def);
      this.theme = G.themeFor(def.theme, def.weather);
      this.root = new T.Group(); scene.add(this.root);
      G.Textures.scope = this.textures = [];
      this.track.build(this.root, this.theme, def.weather === 'rain');
      G.buildRaceScenery(this.root, this.track, def.theme);
      G.Textures.scope = null;
      core.look(def.theme, def.weather);
      if (def.weather === 'rain') { core.rain.on = true; this.rainOn = true; }
      this.lamps = def.weather === 'night' || def.weather === 'rain' || this.theme.dark;
      this.items = new G.RaceItems(scene, this.track, core.fx);
      this.laps = this.mode === 'elim' ? 99 : def.laps;
      this.field = { karts: [], hazards: this.items.hazards, cc: this.cc, onlyItems: null };
      this.karts = this.field.karts;
      this.visual = new Map();
      this.t = 0; this.state = 'intro'; this.stateT = 0; this.count = 3; this.over = false;
      this.stats = { near: 0, overtakes: 0, items: 0, glides: 0 }; this.order = []; this.elimT = 18; this.elimCount = 0; this.camYaw = 0; this.shake = 0; this.noteT = 0; this.bannerT = 0;
      this.pressedAt = -9; this.steerS = 0; this.snd = { v: 0, g: 1 }; this.drifting = false; this.beep = 3;
      this.camPos = new T.Vector3(); this.camLook = new T.Vector3(); this.tmp = new T.Vector3();
      const grid = o.start || o.field.map((_, i) => i);
      o.field.forEach((d, i) => {
        const k = new G.Kart({ ...d, cc: this.cc });
        if (this.def.weather === 'rain') k.st.grip *= 0.82;                 // wet tarmac
        k.topBase = k.st.top; k.def = d;
        if (!d.human) k.st.top *= (G.RACE_CC[this.cc].ai || 1) * (0.96 + 0.06 * d.skill), k.topBase = k.st.top;
        k.grid = grid[i]; k.human = !!d.human; k.out = false; k.noTurbo = this.lapRace;
        this.karts.push(k);
        if (this.mode === 'time' && !d.human) k.out = true;
        this.addVisual(k);
      });
      if (this.mode === 'time') this.karts.splice(1);
      this.karts.forEach(k => this.toGrid(k));
      this.player = this.karts.find(k => k.human);
      if (this.mode === 'time') { this.track.boxes.forEach(b => { b.ready = 1e9; }); this.player.item = { id: 'nitro3', uses: 3 }; }
      this.lapT = 0; this.bestLap = 0; this.lapTimes = []; this.lastLap = 0;
      if (this.mode === 'lap' || this.mode === 'time') this.ghost = new G.LapGhost(this, o.track + (this.mode === 'lap' ? ':lap' : ':time'), o.ghost !== false);
      if (this.mode === 'traffic') {                     // a highway full of traffic and a three-minute clock
        this.traffic = new G.Traffic(this, this.track, this.root); this.tmode = o.tmode || 'attack'; this.freeRoam = this.tmode === 'free';
        const pl = this.player; this.track.locate(pl.x, pl.z, null, pl.loc);
        this.traffic.spawn(pl.loc.f, this.freeRoam ? 70 : 25); this.traffic.update(0, pl, this);
        this.timeLeft = this.tmode === 'free' ? Infinity : this.tmode === 'check' ? 45 : G.TRAFFIC_TIME;
        if (this.tmode === 'check') this.traffic.checkpoints(this.player);
        if (this.tmode === 'free') this.traffic.garage(this.player);
      }
      this.cameraSnap(true);
      this.rank();
      core.Music.update(null);
    }

    toGrid(k) {
      const tr = this.track, row = k.grid >> 1, side = k.grid & 1 ? 1 : -1, back = 5 + row * 9.5 + (side > 0 ? 4.5 : 0);
      const f = ((-back / tr.ds) % tr.N + tr.N) % tr.N;
      k.reset(); k.putOn(tr, f, side * 3.4, 0);
      k.prog = -back / tr.ds; k.lastF = k.loc.f;
      k.safeF = k.loc.f;
    }

    addVisual(k) {
      const group = new T.Group(), inner = new T.Group(), car = M.car(k.id, k.paint, k.up, k.style);
      inner.add(car); group.add(inner); this.core.scene.add(group);
      const shadow = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ color: 0, alphaMap: this.core.blobMap, transparent: true, depthWrite: false, opacity: 0.6, polygonOffset: true, polygonOffsetFactor: -3 }));
      shadow.rotation.x = -Math.PI / 2; this.core.scene.add(shadow);
      const b = new T.Box3().setFromObject(car), s = b.getSize(new T.Vector3()); shadow.scale.set(s.x * 1.2, s.z * 1.15, 1);
      // a shield bubble
      const bubble = new T.Mesh(new T.SphereGeometry(2.6, 24, 16), new T.MeshBasicMaterial({ color: 0x4fd0ff, transparent: true, opacity: 0.22, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
      bubble.visible = false; bubble.position.y = 1.0; group.add(bubble);
      const v = { group, inner, car, shadow, bubble, chute: null, open: 0, spinVis: 0, pitch: 0, roll: 0, geom: G.car(k.id).geom, dyaw: 0, name: null };
      if (k.human) v.chute = G.RaceChutes.build(k.chute);
      if (k.human && this.core.save) {        // dents and scuffs from earlier races stay until the car is repaired
        const lv = G.Damage.level(this.core.save, k.id);
        if (lv > 0) { G.Damage.restore(car, lv); k.st.top *= 1 - 0.06 * lv; k.topBase = k.st.top; }
        this.dmgCar = car;
      }
      if (k.human && this.lamps) {             // night and rain: the player's headlights light the road
        const spot = new T.SpotLight(0xfff0cf, this.def.weather === 'rain' && !this.theme.dark ? 260 : 700, 95, 0.55, 0.6, 1.3);
        spot.position.set(0, 0.8, -2.0); spot.target.position.set(0, -2.4, -26); inner.add(spot, spot.target); v.spot = spot;
      }
      if (v.chute) group.add(v.chute.root);
      this.visual.set(k, v);
    }

    // ---------- control ----------
    // ctl: { steer, drift, brake, item (true on the frame the button went down) }
    update(dt, ctl) {
      this.ctl = ctl;
      if (this.ghost && this.state === 'race' && this.player && !this.player.finished) this.ghost.update(dt, this.player, this.t - (this.lapStartT || 0));
      if (this.state === 'race' && this.player) this.driven = (this.driven || 0) + Math.abs(this.player.fs) * dt * 1.9;   // HUD-scale metres for the profile
      this.stateT += dt;
      this.items.events.length = 0;
      if (this.state === 'intro' && this.freeRoam) {                       // free roam: no countdown, just drive out of the garage
        if (this.stateT > 1.2) { this.state = 'race'; this.stateT = 0; this.t = 0; }
      } else if (this.state === 'intro') {
        if (this.stateT > 2.6) { this.state = 'count'; this.stateT = 0; this.count = 3; this.core.Sound.play('beep'); UIcall('count', 3); }
      } else if (this.state === 'count') {
        const n = 3 - Math.floor(this.stateT / 0.95);
        if (ctl.drift && !this.held) this.pressedAt = this.stateT;
        this.held = ctl.drift;
        if (n !== this.count && n > 0) { this.count = n; this.core.Sound.play('beep'); UIcall('count', n); }
        if (this.stateT >= 2.85) { this.go(); }
      } else if (this.state === 'race' || this.state === 'done') {
        // crossing the line: a moment of slow motion, then back up to speed
        let d = dt;
        if (this.slowT > 0) { this.slowT -= dt; const e = clamp(this.slowT / 1.2, 0, 1); d = dt * (1 - 0.72 * Math.min(1, e * 1.6)); }
        this.run(d, ctl);
      }
      this.waveFlag(dt);
      this.pose(dt);
      this.camera(dt);
      this.sound(dt);
      UIcall('hud', this);
    }
    // the chequered flag on the start gantry waves all race long
    waveFlag(dt) {
      const f = this.track.flagMesh; if (!f) return;
      this.flagT = (this.flagT || 0) + dt * (this.state === 'done' ? 1.6 : 1);
      const p = f.geometry.attributes.position, b = f.userData.base;
      for (let i = 0; i < p.count; i++) { const x = b[i * 3], u = x / 3.2; p.setZ(i, Math.sin(x * 1.9 - this.flagT * 7) * 0.32 * u + Math.sin(b[i * 3 + 1] * 2 + this.flagT * 4) * 0.08 * u); }
      p.needsUpdate = true;
    }
    go() {
      this.state = 'race'; this.stateT = 0; this.t = 0; this.core.Sound.play('go'); UIcall('count', 0);
      this.core.Music.update(null);
      const p = this.player, early = this.pressedAt - 2.85;
      if (p && this.held && this.pressedAt > 2.5) { p.boost(1.15, 3); this.banner(this.lapRace ? 'PERFECT START!' : 'ROCKET START!', 'cool'); this.core.Sound.play('pad'); }
      else if (p && this.pressedAt > 1.2 && this.pressedAt < 2.4) { p.spinT = 0.4; this.banner('TOO EARLY', 'bad'); }
      for (const k of this.karts) if (!k.human && Math.random() < 0.55 * k.skill) k.boost(0.9 + Math.random() * 0.6, 2);
    }

    run(dt, ctl) {
      const tr = this.track, steps = Math.max(1, Math.ceil(dt / (1 / 55))), h = dt / steps, field = this.field;
      this.t += dt;
      const p = this.player;
      for (let s = 0; s < steps; s++) {
        for (const k of this.karts) {
          if (k.out) continue;
          let input;
          if (k.human && !k.finished) { this.steerS += (clamp(ctl.steer, -1, 1) - this.steerS) * Math.min(1, h * (Math.abs(ctl.steer) < 0.05 ? 14 : 9)); k.steerOut = this.steerS; let dr = ctl.drift;
            if (ctl.auto) {   // corners: the car starts a drift by itself when you steer hard at speed, and lets go when you straighten
              const hard = k.grounded && k.fs > 24 && !(k.spinT > 0) && !ctl.brake && Math.abs(this.steerS) > 0.5;
              this.autoT = hard ? (this.autoT || 0) + h : 0;
              dr = ctl.drift || k.drifting ? (ctl.drift || this.steerS * k.drifting > 0.1 && k.fs > 14 && !ctl.brake) : this.autoT > 0.08;
            }
            if (this.traffic) dr = false;                                     // traffic: grip driving, no drifting
            input = this.freeRoam ? { steer: this.steerS, drift: false, brake: !!(ctl.brake || ctl.pedalBrake), throttle: ctl.gas ? 1 : 0 } : { steer: this.steerS, drift: dr, brake: ctl.brake, throttle: 1 }; }
          else input = G.RaceAI.drive(k, tr, field, h);
          if (this.mode === 'time' && k.finished) input = { steer: 0, drift: false, brake: true, throttle: 0 };
          else if (k.finished) { input.drift = false; if (Math.abs(k.fs) > 17) { input.throttle = 0; input.brake = Math.abs(k.fs) > 26; } }   // cool-down lap: everyone over the line eases off
          k.step(h, tr, input, this);
        }
        this.collide();
      }
      if (this.traffic) {
        this.traffic.update(dt, p, this);
        if (this.state === 'race' && this.tmode !== 'free') {
          this.timeLeft -= dt;
          if (this.timeLeft <= 10 && Math.ceil(this.timeLeft) !== this.tick10) { this.tick10 = Math.ceil(this.timeLeft); if (this.tick10 > 0) this.core.Sound.play('beep'); }
          if (this.timeLeft <= 0) {
            this.timeLeft = 0; p.finished = true; p.finishTime = this.t; this.order.push(p);
            this.state = 'done'; this.stateT = 0; this.slowT = 1.2; this.finCam = 0; this.core.Sound.play('finish');
            this.banner('TIME UP  ' + this.traffic.score.toLocaleString(), 'gold');
          }
        }
      }
      // rubber band, items, laps
      const N = tr.N;
      for (const k of this.karts) {
        if (k.out) continue;
        if (!k.human && p) {
          const gap = clamp((p.prog - k.prog) * tr.ds / 380, -1, 1) * G.RACE_CC[this.cc].rubber;
          k.st.top = k.topBase * (1 + gap);
        }
        if (k.human && !k.finished) {
          // a little help when you are at the back, small enough not to notice
          if (!k.topBase) k.topBase = k.st.top;
          k.st.top = k.topBase * (1 + (this.lapRace ? 0 : 0.04) * clamp(((k.place || 1) - 4) / 4, 0, 1));
          this.fun(k, h);
          if (ctl.item && this.items.use(k, this.karts, field)) { this.core.Sound.play('use'); this.stats.items++; }
        } else if (!k.human && G.RaceAI.wantsItem(k, tr, field, h)) this.items.use(k, this.karts, field);
        // laps
        const lap = Math.floor(k.prog / N);
        if (lap > (k.lapSeen === undefined ? -1 : k.lapSeen)) {
          if (k.lapSeen !== undefined && lap >= 1) {
            if (k.human) this.newLap(k, lap);
          }
          k.lapSeen = lap;
        }
        if (!k.finished && this.mode !== 'elim' && k.prog >= this.laps * N) this.cross(k);
      }
      this.items.update(dt, this.karts, field);
      this.events();
      this.rank();
      // elimination
      if (this.mode === 'elim' && this.state === 'race') {
        this.elimT -= dt;
        if (this.elimT <= 0) this.eliminate();
      }
      // after the player is done, the race ends when everyone is in or a few seconds have passed
      if (this.state === 'done') {
        const wait = this.stateT;
        if (wait > (this.lapRace ? 4.2 : 3.4) || this.karts.every(k => k.finished || k.out)) this.end();
      }
    }

    // little rewards while driving: near misses, taking the lead, air time
    fun(k, h) {
      if (this.state !== 'race') return;
      const S = this.core.Sound, fx = this.core.fx;
      this.nmT = (this.nmT || 0) - h;
      if (this.nmT <= 0 && k.grounded && k.fs > 25) {
        for (const q of this.karts) {
          if (q === k || q.out || q.fallT > 0) continue;
          const dx = q.x - k.x, dz = q.z - k.z, d2 = dx * dx + dz * dz, r = k.st.radius + q.st.radius;
          if (d2 > (r + 0.35) * (r + 0.35) && d2 < (r + 3.4) * (r + 3.4) && Math.abs(q.y - k.y) < 2) {
            const rel = Math.hypot(q.vx - k.vx, q.vz - k.vz);
            if (rel > 9) { this.nmT = 2.2; this.stats.near++; this.banner('NEAR MISS!', 'hot', true); S.play('near'); this.fovKick = Math.max(this.fovKick || 0, 5); k.boost(0.35, 0); fx.burst({ x: k.x, y: k.y + 1, z: k.z }, 0xffd21f, 10, 7, 0); break; }
          }
        }
      }
      if (this.lastPlace && k.place === 1 && this.lastPlace > 1 && this.t > 4) {
        this.banner('1ST!', 'first'); S.play('lead'); this.fovKick = Math.max(this.fovKick || 0, 7); this.core.Haptics.buzz('tap');
        for (let i = 0; i < 6; i++) fx.burst({ x: k.x + (i - 3) * 1.4, y: k.y + 3.5, z: k.z }, [0xffd21f, 0x35e0ff, 0xff4d6d][i % 3], 14, 9, 0);
      } else if (this.lastPlace && k.place < this.lastPlace && k.place > 1 && this.t > 4) this.banner('OVERTAKE!', 'cool', true);
      if (this.lastPlace && k.place < this.lastPlace && this.t > 4) this.stats.overtakes += this.lastPlace - k.place;
      this.lastPlace = k.place;
      if (k.gliding) this.airFlag = true;
      else if (this.airFlag && k.grounded) { this.airFlag = false; this.stats.glides++; this.banner('SMOOTH LANDING!', 'cool', true); S.play('perfect'); }
    }

    newLap(k, lap) {
      if (lap >= this.laps && this.mode !== 'elim') return;          // crossing the line for the last time is handled by cross()
      const now = this.t, lt = now - (this.lapStartT || 0); this.lapStartT = now;
      this.lapTimes.push(lt); this.lastLap = lt; if (!this.bestLap || lt < this.bestLap) this.bestLap = lt;
      this.ghostGap(lt);
      if (this.mode === 'time' && !k.finished) { k.item = { id: 'nitro3', uses: 3 }; }
      if (lap + 1 === this.laps && this.mode !== 'elim') { this.banner('FINAL LAP', 'hot'); this.core.Sound.play('final'); }
      else if (this.mode !== 'elim') { this.banner('LAP ' + (lap + 1) + ' / ' + this.laps, 'cool'); this.core.Sound.play('lap'); }
      else { this.banner('LAP ' + (lap + 1), 'cool'); this.core.Sound.play('lap'); }
    }
    // tell the player how the lap compared with their ghost
    ghostGap(lt) {
      if (!this.ghost) return;
      const gap = this.ghost.lap(lt);
      if (gap === null) return;
      setTimeout(() => this.banner(gap < 0 ? (this.ghost.friend ? 'BEAT ' + this.ghost.friend.toUpperCase() + '  ' : 'NEW BEST LAP  ') + gap.toFixed(2) + 's' : '+' + gap.toFixed(2) + 's  vs ' + (this.ghost.friend ? this.ghost.friend + '\u2019s' : 'your') + ' ghost', gap < 0 ? 'gold' : 'cool', true), 1100);
    }
    cross(k) {
      k.finished = true; k.finishTime = this.t - (k.prog - this.laps * this.track.N) * this.track.ds / Math.max(10, k.fs);
      this.order.push(k); k.place = this.order.length;
      if (k.human) {
        const lt = this.t - (this.lapStartT || 0); this.lapTimes.push(lt); if (!this.bestLap || lt < this.bestLap) this.bestLap = lt;
        this.ghostGap(lt);
        this.state = 'done'; this.stateT = 0; this.core.Sound.play('finish'); this.banner(k.place === 1 ? 'YOU WIN!' : 'FINISH  ' + ordinal(k.place), k.place <= 3 ? 'gold' : 'cool');
        if (this.mode !== 'time') { this.slowT = 1.2; this.finCam = 0; this.finYaw = k.yaw; }
        const lead = this.order[0];
        if (k.place > 1 && lead) setTimeout(() => this.banner('+' + (k.finishTime - lead.finishTime).toFixed(2) + 's behind ' + lead.def.name, 'cool', true), 900);
        const cols = this.lapRace ? [0xffffff, 0x15171c, 0xffd21f] : [0xffd21f, 0x35e0ff, 0xff4d6d];
        for (let i = 0; i < 12; i++) this.core.fx.burst(this.tmp.set(k.x + (i - 6) * 1.5, k.y + 4, k.z), cols[i % 3], 22, 11, 0);
      } else if (this.player && this.player.finished && this.state === 'done' && this.order[0]) {
        this.banner(ordinal(k.place) + '  ' + k.def.name + '  +' + (k.finishTime - this.order[0].finishTime).toFixed(2) + 's', 'cool', true);
      }
      if (this.mode === 'time') this.end();
    }
    eliminate() {
      this.elimT = 18;
      const alive = this.karts.filter(k => !k.out && !k.finished).sort((a, b) => a.prog - b.prog);
      if (alive.length <= 1) return;
      const k = alive[0]; k.out = true; k.place = alive.length; k.elimAt = this.t; this.order.unshift(k);
      this.elimCount++;
      const v = this.visual.get(k); v.group.visible = false; v.shadow.visible = false; if (v.chute) v.chute.root.visible = false;
      this.core.fx.burst({ x: k.x, y: k.y + 1.4, z: k.z }, 0xff6a2e, 40, 14, 0); this.core.fx.dust({ x: k.x, y: k.y + 1, z: k.z }, 14, 8);
      this.core.Sound.play('boom');
      if (k.human) { this.banner('ELIMINATED', 'bad'); this.state = 'done'; this.stateT = 5; this.finishHuman = true; }
      else this.banner(k.def.name + ' is out', 'warn');
      if (alive.length - 1 === 1) { const w = alive[1]; w.finished = true; w.place = 1; this.order.push(w); if (w.human) { this.state = 'done'; this.stateT = 0; this.banner('LAST ONE STANDING', 'gold'); this.core.Sound.play('finish'); } this.end(); }
    }
    end() {
      if (this.over) return; this.over = true;
      // everyone who did not finish is placed by distance covered
      const rest = this.karts.filter(k => !this.order.includes(k)).sort((a, b) => b.prog - a.prog);
      let list;
      if (this.mode === 'elim') {
        const alive = rest, out = this.order.filter(k => k.out).reverse();     // first knocked out is last
        const finished = this.order.filter(k => !k.out);
        list = [...finished, ...alive, ...out];
      } else list = [...this.order, ...rest];
      // the knocked-out ordering: later eliminated is better
      if (this.mode === 'elim') list = [...list.filter(k => !k.out), ...list.filter(k => k.out).sort((a, b) => b.elimAt - a.elimAt)];
      list.forEach((k, i) => { k.place = i + 1; });
      this.result = { list, player: this.player, time: this.player.finishTime || this.t, best: this.bestLap, laps: this.lapTimes, stats: Object.assign({ boosts: this.player.miniCount || 0 }, this.stats), cond: this.cond, night: this.def.weather === 'night', cc: this.cc };
      if (this.traffic) this.result.traffic = { score: this.traffic.score, near: this.traffic.nearCount, mult: this.traffic.bestMult, crashes: this.traffic.crashes, cps: this.traffic.cpCount || 0 };
      UIcall('end', this);
      setTimeout(() => { if (this.o.onFinish) this.o.onFinish(this.result); }, this.mode === 'time' ? 500 : 650);
    }

    rank() {
      const alive = this.karts.filter(k => !k.out);
      alive.sort((a, b) => (b.finished - a.finished) || (a.finished && b.finished ? a.finishTime - b.finishTime : b.prog - a.prog));
      alive.forEach((k, i) => { if (!k.finished || !k.place) k.place = i + 1; });
      this.sorted = alive;
    }

    // karts push each other apart a little and bump
    collide() {
      const ks = this.karts;
      for (let i = 0; i < ks.length; i++) {
        const a = ks[i]; if (a.out || a.fallT > 0) continue;
        for (let j = i + 1; j < ks.length; j++) {
          const b = ks[j]; if (b.out || b.fallT > 0) continue;
          if (Math.abs(a.y - b.y) > 2.2) continue;
          const dx = b.x - a.x, dz = b.z - a.z, r = a.st.radius + b.st.radius, d2 = dx * dx + dz * dz;
          if (d2 >= r * r || d2 < 1e-4) continue;
          const d = Math.sqrt(d2), nx = dx / d, nz = dz / d, over = r - d;
          const ma = a.st.mass, mb = b.st.mass, ta = mb / (ma + mb), tb = ma / (ma + mb);
          a.x -= nx * over * ta; a.z -= nz * over * ta; b.x += nx * over * tb; b.z += nz * over * tb;
          // the one hit from behind loses a little speed, the one in front gains a little
          const af = a.fwdX * nx + a.fwdZ * nz, bf = b.fwdX * nx + b.fwdZ * nz;
          if (af > 0.4 && a.fs > b.fs) { a.fs -= 1.2; b.fs += 0.9; } else if (bf < -0.4 && b.fs > a.fs) { b.fs -= 1.2; a.fs += 0.9; }
          a.bump = 0.25; b.bump = 0.25;
          if (a.human || b.human) {
            if ((!this.dentT || this.t - this.dentT > 0.6) && this.dmgCar) { this.dentT = this.t; const rel = Math.abs(a.fs - b.fs) + 4; G.Damage.hit(this.dmgCar, new T.Vector3((a.x + b.x) / 2, (a.y + b.y) / 2 + 0.6, (a.z + b.z) / 2), clamp(rel / 220, 0.015, 0.06)); }
            if (!this.bumpCool || this.t - this.bumpCool > 0.25) { this.bumpCool = this.t; this.core.Sound.play('bump'); this.shake = Math.min(0.5, this.shake + 0.18); this.core.Haptics.buzz('tap'); }
            this.core.fx.burst({ x: (a.x + b.x) / 2, y: a.y + 0.7, z: (a.z + b.z) / 2 }, 0xffd9a0, 5, 5, 0);
          }
        }
      }
    }

    // ---------- events: sound, particles and banners ----------
    events() {
      const S = this.core.Sound, fx = this.core.fx, H = this.core.Haptics;
      for (const k of this.karts) {
        if (!k.events.length) continue;
        const v = this.visual.get(k), you = k.human;
        for (const [name, a] of k.events) {
          const at = { x: k.x, y: k.y + 0.5, z: k.z };
          switch (name) {
            case 'drift-start': if (you) S.play('skid'); break;
            case 'drift-stage': if (you) { S.play('mini'); this.fovKick = Math.max(this.fovKick || 0, 2.5); } break;
            case 'mini-turbo': if (you) { S.play('whoosh'); this.banner(['', 'MINI TURBO', 'SUPER TURBO', 'ULTRA TURBO'][a], 'cool', true); H.buzz('tap'); } fx.burst(at, STAGE[a] || 0xffffff, 16, 9, 0); break;
            case 'boost': if (you) { S.play('whoosh'); this.fovKick = Math.max(this.fovKick || 0, 6); this.shake = Math.max(this.shake, 0.12); } break;
            case 'pad': if (you) { S.play('pad'); this.banner('SPEED PAD!', 'cool', true); this.fovKick = Math.max(this.fovKick || 0, 8); H.buzz('tap'); } fx.burst(at, 0x35e0ff, 14, 10, 0); break;
            case 'takeoff': if (you) { S.play('takeoff'); this.shake = Math.min(0.6, this.shake + 0.25); } break;
            case 'glide':
              k.glides = (k.glides || 0) + 1; (k.gs = k.gs || []).push(+k.fs.toFixed(0));
              if (!v.chute) v.chute = this.makeChute(k, v);
              v.openT = 0; v.chute.root.visible = true;
              if (you) { S.play('chute'); this.banner('GLIDE!', 'cool'); H.buzz('tap'); }
              else if (this.near(k, 140)) S.play('chute', 0.4);
              fx.burst({ x: k.x, y: k.y + 3, z: k.z }, v.chute.trail, 18, 7, 0);
              break;
            case 'glide-land': if (you) { this.banner('GLIDE BOOST', 'cool', true); } fx.burst(at, v.chute ? v.chute.trail : 0xffffff, 22, 9, 0); break;
            case 'land': fx.dust(at, Math.min(24, 4 + (a || 0) * 1.4 | 0), 5); if (you && a > 8) { S.play('land', a); this.shake = Math.min(0.7, this.shake + a * 0.02); } break;
            case 'wall': if (you && this.dmgCar && (!this.dentT || this.t - this.dentT > 0.6)) { this.dentT = this.t; G.Damage.hit(this.dmgCar, new T.Vector3(at.x, at.y + 0.6, at.z), clamp(Math.abs(k.fs) / 900, 0.015, 0.05)); }
              if (you) { S.play('bump'); this.shake = Math.min(0.5, this.shake + 0.15); H.buzz('tap'); } fx.burst(at, 0xffd9a0, 6, 6, 0); break;
            case 'fall': k.falls = (k.falls || 0) + 1; if (you) { S.play('crash'); this.banner('OFF THE EDGE', 'bad'); } break;
            case 'respawn': if (you) S.play('whoosh'); break;
            case 'hit': if (you) { H.buzz('tap'); this.shake = 0.7; } fx.dust(at, 12, 7); if (a === 'shock' && you) this.banner('SHOCKED!', 'bad'); break;
            case 'shield-pop': if (you) { S.play('pop'); } fx.burst({ x: k.x, y: k.y + 1.2, z: k.z }, 0x7fdcff, 24, 9, 0); break;
          }
        }
        k.events.length = 0;
      }
      for (const [name, a] of this.items.events) {
        const S = this.core.Sound, H = this.core.Haptics;
        switch (name) {
          case 'box': if (a.human) { S.play('lucky'); this.rtick = 0; this.shake = Math.max(this.shake, 0.15); H.buzz('tap'); } break;
          case 'item': if (a.human) { S.play('reveal'); H.buzz('tap'); } break;
          case 'oil': if (a.human) { S.play('splat'); this.banner('SLIPPED!', 'bad'); } break;
          case 'shot-hit': if (a.human) this.banner('HIT!', 'bad'); break;
          case 'shock-hit': if (a.human) this.banner('SHOCKED!', 'bad'); break;
          case 'shockwave': if (a.human) S.play('shock'); else if (this.player && this.player.prog < a.prog) S.play('shock'); break;
          case 'boom': { const p = this.player; if (p && (p.x - a.x) ** 2 + (p.z - a.z) ** 2 < 90 * 90) { S.play('boom'); this.shake = Math.min(0.9, this.shake + 0.35); } break; }
          case 'bounce': if (this.near(this.player, 40, a)) S.play('bump'); break;
          case 'use': {
            const id = a.id, k = a.kart;
            if (k.human) {
              if (id === 'rocket' || id === 'bouncer') S.play('launch'); else if (id === 'oil') S.play('splat'); else if (id === 'shield') S.play('shield'); else if (id === 'overdrive') S.play('perfect'); else if (id === 'rail') S.play('ring');
              this.banner(G.RACE_ITEMS.find(i => i.id === id).name, 'item', true);
            }
            break;
          }
        }
      }
      this.items.events.length = 0;
    }
    near(k, d, at) { const p = this.player; if (!p) return false; const q = at || k; return (p.x - q.x) ** 2 + (p.z - q.z) ** 2 < d * d; }
    makeChute(k, v) { const c = G.RaceChutes.build(k.chute); v.group.add(c.root); return c; }
    banner(text, kind, small) { UIcall('banner', text, kind, small); }

    // ---------- looks ----------
    pose(dt) {
      const tr = this.track, fx = this.core.fx;
      for (const k of this.karts) {
        const v = this.visual.get(k);
        if (k.out) continue;
        const g = v.group, geom = v.geom;
        // the body slides a little to the outside of a drift and a spin turns the whole car
        if (k.spinT > 0) v.spinVis += dt * (k.spinT > 0.4 ? 13 : 7);
        else { const target = Math.ceil(v.spinVis / (Math.PI * 2) - 0.001) * Math.PI * 2; v.spinVis += (target - v.spinVis) * Math.min(1, dt * 9); }
        v.dyaw += ((k.drifting ? k.drifting * 0.2 : 0) - v.dyaw) * Math.min(1, dt * 9);
        g.position.set(k.x, k.y, k.z);
        M.brake(v.car, k.braking && k.grounded && !k.finished);
        if (k.human && v.car.userData.dmg > 0.5) G.Damage.smoke(this.core.fx, v.car, { x: k.x + (k.fwdX || 0) * 1.7, y: k.y + 1.0, z: k.z + (k.fwdZ || 0) * 1.7 }, dt);
        g.rotation.y = -(k.yaw + v.dyaw + v.spinVis);
        // slope of the road under the kart, or the climb through the air
        let pitch;
        if (k.grounded) { const a = tr.yAt(k.loc.f + 2), b = tr.yAt(k.loc.f - 2); pitch = Math.atan2(a - b, 4 * tr.ds); }
        else pitch = clamp(Math.atan2(k.vy, Math.max(8, k.fs)), -0.5, 0.45) * (k.gliding ? 0.6 : 1);
        v.pitch += (pitch - v.pitch) * Math.min(1, dt * 8);
        const roll = (k.lean || 0) * 1.4 + (k.drifting ? -k.drifting * 0.12 : 0) + (k.shockT > 0 ? Math.sin(this.t * 40) * 0.05 : 0);
        v.roll += (roll - v.roll) * Math.min(1, dt * 8);
        v.inner.rotation.set(v.pitch, 0, v.roll, 'YXZ');
        v.inner.position.y = (geom.r - geom.wy - 0.04) + (k.hop > 0 ? Math.sin(Math.min(1, k.hop / 0.18) * Math.PI) * 0.22 : 0) + (k.bump > 0 ? Math.sin(k.bump * 40) * 0.03 : 0);
        if (k.bump > 0) k.bump -= dt;
        // wheels
        const wheels = v.car.userData.wheels, spin = k.fs / geom.r;
        for (let i = 0; i < 4; i++) { wheels[i].userData.spin.rotation.x -= spin * dt; if (i < 2) wheels[i].rotation.y = -clamp(k.steerOut || 0, -1, 1) * 0.35; wheels[i].position.y = geom.wy + (k.grounded ? 0 : -0.08); }
        // shadow
        const ground = k.grounded ? k.y : tr.surface(k.loc).y, lift = Math.max(0, k.y - (ground > -1e3 ? ground : k.y));
        v.shadow.position.set(k.x, (ground > -1e3 ? ground : k.y) + 0.07, k.z); v.shadow.rotation.order = 'YXZ'; v.shadow.rotation.set(-Math.PI / 2, -k.yaw, 0);
        v.shadow.material.opacity = 0.6 * Math.max(0, 1 - lift / 14) * (k.fallT > 0 ? 0 : 1); v.shadow.visible = v.shadow.material.opacity > 0.01;
        // shield and invulnerability flicker
        v.bubble.visible = k.shieldT > 0 && (k.shieldT > 1.5 || Math.sin(this.t * 24) > 0); v.bubble.rotation.y += dt;
        g.visible = !(k.invulnT > 0 && k.fallT <= 0 && !k.shieldT && Math.sin(this.t * 30) > 0.2) && !(k.fallT > 0 && k.y < tr.yAt(k.loc.f) - 20);
        // chute
        if (v.chute) {
          const target = k.gliding ? 1 : 0;
          v.open += (k.gliding ? dt * 2.0 : -dt * 3.2) * 1; v.open = clamp(v.open, 0, 1);
          v.chute.update(dt, v.open, this.t);
          v.chute.root.rotation.z = -(k.lean || 0) * 2.2;
          if (v.open > 0.5 && Math.random() < dt * 40) fx.glow.emit(this.chuteTip(v), { color: v.chute.trail, size: 0.5, grow: -0.2, life: 0.8, alpha: 0.75, jitter: 0.6, vy: -0.4 });
        }
        // exhaust, drift smoke and sparks
        k.trailT = (k.trailT || 0) + dt;
        if (k.grounded && k.fs > 6 && (k.drifting || k.boosting) && Math.random() < 0.9) {
          const rear = this.tmp.set(k.x - Math.sin(k.yaw) * 1.6, k.y + 0.25, k.z + Math.cos(k.yaw) * 1.6);
          if (k.drifting) { fx.smoke(rear, 0); if (k.driftStage > 0) fx.glow.emit(rear, { color: STAGE[k.driftStage], size: 0.45, life: 0.3, alpha: 1, gravity: 8, jitter: 3.4, vy: 3 }); }
        }
        if (k.boosting && v.car.userData.nozzles) {
          v.car.updateMatrixWorld();
          for (const n of v.car.userData.nozzles) { const at = v.car.localToWorld(this.tmp.copy(n)); fx.flame(at, { x: -Math.sin(k.yaw) * -6, y: 0.5, z: Math.cos(k.yaw) * -6 }); }
        }
        if (k.grounded && k.fs > 12 && (k.surface === 'rough' || k.surface === 'slow') && Math.random() < 0.7) fx.dust(this.tmp.set(k.x, k.y + 0.4, k.z), 1, 3);
        if (k.starT > 0 && Math.random() < 0.8) fx.glow.emit({ x: k.x + (Math.random() - 0.5) * 2, y: k.y + 0.5 + Math.random() * 1.6, z: k.z + (Math.random() - 0.5) * 3 }, { color: [0xffd21f, 0xff4da6, 0x35e0ff][(Math.random() * 3) | 0], size: 0.5, life: 0.5, alpha: 1, jitter: 2, vy: 2 });
        if (k.railT > 0 && Math.random() < 0.9) fx.flame(this.tmp.set(k.x - Math.sin(k.yaw) * 1.8, k.y + 0.6, k.z + Math.cos(k.yaw) * 1.8), { x: -Math.sin(k.yaw) * -10, y: 0.5, z: Math.cos(k.yaw) * -10 });
      }
    }
    chuteTip(v) { const t = v.chute.tips[(Math.random() * v.chute.tips.length) | 0]; v.group.updateMatrixWorld(true); return v.chute.canopy.localToWorld(this.tmp.set(t[0], t[1], t[2])); }

    // ---------- camera ----------
    cameraSnap(first) { this.camYaw = this.player.yaw; this.cam(0.016, true); }
    camera(dt) { this.cam(dt, false); }
    cam(dt, snap) {
      const cam = this.core.camera, k = this.player, tr = this.track;
      if (this.state === 'intro' && !this.freeRoam) {
        const e = Math.min(1, this.stateT / 2.6), s = e * e * (3 - 2 * e), yaw = k.yaw;
        const a = yaw + Math.PI * (1 - s) * 0.95 + 0.4 * (1 - s);
        const r = 17 - s * 8, h = 3 + 4 * (1 - s) + s * 0.6;
        this.camPos.set(k.x + Math.sin(a) * r, k.y + h, k.z - Math.cos(a) * r);
        this.camLook.set(k.x + Math.sin(yaw) * 2 * s, k.y + 1.2, k.z - Math.cos(yaw) * 2 * s);
        cam.position.copy(this.camPos); cam.lookAt(this.camLook); cam.fov = 58 + s * 8; cam.updateProjectionMatrix(); this.camYaw = k.yaw;
        return;
      }
      const spd = Math.abs(k.fs), glide = k.gliding ? 1 : 0;
      // look along where the kart is really going (more so in a drift), but never swing about wildly
      const vel = Math.hypot(k.vx, k.vz) > 6 ? Math.atan2(k.vx, -k.vz) : k.yaw;
      let want = k.yaw + (k.drifting ? -k.drifting * 0.1 : 0);
      let d = want - this.camYaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
      this.camYaw += d * (snap ? 1 : 1 - Math.exp(-(k.spinT > 0 ? 2 : 5.5) * dt));
      this.dist = (this.dist || 8) + (((glide ? 12.5 : 8.6 + Math.min(2.4, spd * 0.045) + (k.boosting ? 1.2 : 0)) - (this.dist || 8)) * (snap ? 1 : 1 - Math.exp(-3 * dt)));
      this.high = (this.high || 3.3) + (((glide ? 5.6 : 3.6 + (k.grounded ? 0 : 0.6)) - (this.high || 3.3)) * (snap ? 1 : 1 - Math.exp(-3 * dt)));
      const sx = Math.sin(this.camYaw), sz = -Math.cos(this.camYaw);
      // the camera follows the car's height softly so hills and jumps feel big
      this.cy = (this.cy === undefined || snap) ? k.y : this.cy + (k.y - this.cy) * (1 - Math.exp(-(k.grounded ? 8 : 3.2) * dt));
      this.camPos.set(k.x - sx * this.dist, this.cy + this.high, k.z - sz * this.dist);
      const gh = tr.terrainHeight(this.camPos.x, this.camPos.z);
      if (gh > -1e3 && this.camPos.y < gh + 1.2) this.camPos.y = gh + 1.2;
      this.camLook.set(k.x + sx * (glide ? 9 : 7), this.cy + 1.4 + (glide ? -1.6 : 0), k.z + sz * (glide ? 9 : 7));
      this.shake *= Math.exp(-5 * dt);
      if (this.shake > 0.01) { const s = this.shake * 0.25; this.camPos.x += (Math.random() - 0.5) * s; this.camPos.y += (Math.random() - 0.5) * s; this.camPos.z += (Math.random() - 0.5) * s; }
      this.camRoll = (this.camRoll || 0) + ((k.drifting ? -k.drifting * 0.07 : 0) - (this.camRoll || 0)) * (1 - Math.exp(-6 * dt));
      if (this.state === 'done' && this.finCam !== undefined && !k.out) {
        // a trackside TV shot: swing round to the front quarter of the car and track it as it eases off
        this.finCam = Math.min(1, this.finCam + dt / 0.9); const e = this.finCam * this.finCam * (3 - 2 * this.finCam);
        const a = k.yaw + 0.75 + this.stateT * 0.16, r = 7.5, hx = k.x + Math.sin(a) * r, hz = k.z - Math.cos(a) * r;
        let hy = k.y + 2.2; const gh2 = tr.terrainHeight(hx, hz); if (gh2 > -1e3 && hy < gh2 + 1.2) hy = gh2 + 1.2;
        this.camPos.set(this.camPos.x + (hx - this.camPos.x) * e, this.camPos.y + (hy - this.camPos.y) * e, this.camPos.z + (hz - this.camPos.z) * e);
        this.camLook.set(this.camLook.x + (k.x - this.camLook.x) * e, this.camLook.y + (k.y + 0.9 - this.camLook.y) * e, this.camLook.z + (k.z - this.camLook.z) * e);
        this.camRoll *= 1 - e;
      }
      cam.position.copy(this.camPos); cam.lookAt(this.camLook); cam.rotateZ(this.camRoll);
      this.fovKick = (this.fovKick || 0) * Math.exp(-3.2 * dt);
      const fov = (62 + Math.min(24, spd * 0.3) + (k.boosting ? 11 : 0) + (k.drifting ? 3 + k.driftStage * 1.5 : 0) + this.fovKick + Math.sin(this.t * 2.2) * Math.min(1.2, spd * 0.012) + glide * 4) * Math.max(1, 0.5 / cam.aspect * 1.12);
      cam.fov += (fov - cam.fov) * (snap ? 1 : 1 - Math.exp(-4 * dt));
      cam.updateProjectionMatrix();
    }

    sound(dt) {
      const k = this.player, S = this.core.Sound;
      if (!k) return;
      const moving = this.state === 'race' || this.state === 'done';
      if (!moving && !this.warmed) this.warmed = S.warm(k.soundId || k.id);           // record the engine loops during the intro, never mid-race
      const snd = this.snd, want = moving ? Math.abs(k.fs) : 0;
      snd.v += (want - snd.v) * Math.min(1, dt * 7);                      // the engine follows the speed smoothly
      snd.g = k.grounded || k.airT < 0.3 ? 1 : 0;
      S.drive({
        car: k.soundId || k.id, theme: this.def.theme, weather: this.def.weather || 'day', dt: Math.min(dt, 0.05), mode: 'run', speed: snd.v, grounded: !!snd.g,
        boost: k.boosting && moving, spin: false, crashed: false, air: 0.6 + (k.gliding ? 0.4 : 0), slow: false,
        slip: k.grounded ? Math.max(Math.abs(k.drifting || 0) * 0.55, clamp((Math.abs(k.ls || 0) - 2.5) / 6, 0, 1), this.ctl && this.ctl.brake && Math.abs(k.fs) > 20 ? 0.35 : 0) : 0
      });
      if (k.roulette > 0) { this.rtn = (this.rtn || 0) - dt; if (this.rtn <= 0) { this.rtn = 0.085; this.rtick = (this.rtick || 0) + 1; S.play('tick', this.rtick); } }
      this.core.Music.update(this.core.muted ? null : this.traffic ? 'traffic' : this.lapRace ? 'lap' : 'race', this.state === 'race' ? (this.laps > 1 && k.lap + 1 >= this.laps ? 1 : 0.8) : 0.4);
    }

    dispose() {
      const scene = this.core.scene; this.core.rain.on = false;
      if (this.ghost) this.ghost.dispose();
      if (this.driven) G.Achievements.event('km', this.driven / 1000);
      if (this.dmgCar && this.player && this.core.save) G.Damage.store(this.core.save, this.player.id, this.dmgCar.userData.dmg || 0);
      for (const v of this.visual.values()) {
        scene.remove(v.group); scene.remove(v.shadow);
        M.dispose(v.car); if (v.chute) v.chute.dispose(); v.shadow.material.dispose(); v.shadow.geometry.dispose(); v.bubble.geometry.dispose(); v.bubble.material.dispose();
      }
      this.items.dispose();
      if (this.traffic) this.traffic.dispose();
      this.track.dispose();
      this.root.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { if (m.map) m.map.dispose(); m.dispose(); });
      });
      scene.remove(this.root);
      G.Textures.release(this.textures);
      this.core.Sound.drive({});
    }
  }

  const ordinal = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : n % 10 < 4 ? n % 10 : 0]);
  G.ordinal = ordinal;
  const UIcall = (name, ...a) => { const u = G.RaceUI; if (u && u[name]) u[name](...a); };
  G.Race = Race;
})(globalThis.G);
