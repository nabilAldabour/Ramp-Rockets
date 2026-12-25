// Lap Race tuning: Forza-style part-by-part upgrades for the lap cars.
// Every car has a list of fitted parts. Parts change real figures (power, weight, grip, braking, handling,
// downforce), the figures give the car's performance index (PI) and class, and the same figures drive the kart
// physics in a lap race. Engine and exhaust parts also reshape the engine sound.
(function (G) {
  const T = G.Tuning = {};
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  // tier: [name, price, effect]. effect keys:
  //  hp: power fraction, acc: acceleration fraction, kg: weight change (kg) or kgPct (fraction of weight),
  //  mu: tyre grip added, handle: handling fraction, brake: braking fraction, down: downforce, drag: drag added,
  //  top: top speed fraction (gearing), snd: engine sound changes
  const P = (id, name, note, tiers, extra) => Object.assign({ id, name, note, tiers }, extra || {});
  T.SECTIONS = [
    { id: 'engine', name: 'Engine', note: 'Power, torque and how the engine breathes', icon: 'engine', parts: [
      P('filter', 'Air filter', 'Lets the engine breathe more air', [['Stock', 0, {}], ['Street', 150, { hp: 0.02, snd: { bright: 150 } }], ['Sport', 400, { hp: 0.04, snd: { bright: 300 } }], ['Race', 900, { hp: 0.06, snd: { bright: 500, vol: 0.03 } }]]),
      P('intake', 'Intake manifold', 'Smoother, shorter runners into each cylinder', [['Stock', 0, {}], ['Street', 300, { hp: 0.03 }], ['Sport', 800, { hp: 0.06, snd: { bright: 200 } }], ['Race', 1800, { hp: 0.09, snd: { bright: 400, vol: 0.04 } }]]),
      P('fuel', 'Fuel system', 'Bigger pump and injectors', [['Stock', 0, {}], ['Street', 250, { hp: 0.02 }], ['Sport', 600, { hp: 0.04 }], ['Race', 1400, { hp: 0.07 }]]),
      P('ignition', 'Ignition', 'Hotter spark and sharper timing', [['Stock', 0, {}], ['Street', 200, { hp: 0.02 }], ['Sport', 500, { hp: 0.03 }], ['Race', 1100, { hp: 0.05, snd: { rough: 0.05 } }]]),
      P('cams', 'Camshaft', 'More lift and duration: a lumpy idle and more revs', [['Stock', 0, {}], ['Street', 500, { hp: 0.04, snd: { lope: 0.05 } }], ['Sport', 1200, { hp: 0.07, snd: { lope: 0.12, red: 300 } }], ['Race', 2600, { hp: 0.11, snd: { lope: 0.22, red: 700, idle: 150 } }]]),
      P('valves', 'Valves', 'Lighter valves and stiffer springs', [['Stock', 0, {}], ['Street', 450, { hp: 0.03 }], ['Sport', 1000, { hp: 0.05, snd: { red: 200 } }], ['Race', 2200, { hp: 0.08, snd: { red: 500 } }]]),
      P('pistons', 'Pistons and compression', 'Forged pistons, higher compression', [['Stock', 0, {}], ['Street', 600, { hp: 0.04 }], ['Sport', 1400, { hp: 0.07, snd: { rough: 0.05 } }], ['Race', 3000, { hp: 0.11, snd: { rough: 0.1 } }]]),
      P('bore', 'Cylinders and displacement', 'Bored and stroked cylinders: more capacity, deeper note', [['Stock', 0, {}], ['Street', 1500, { hp: 0.06, kg: 8, snd: { deep: 0.06, vol: 0.04 } }], ['Sport', 3500, { hp: 0.12, kg: 15, snd: { deep: 0.12, vol: 0.07 } }], ['Race', 7000, { hp: 0.18, kg: 22, snd: { deep: 0.18, vol: 0.1 } }]]),
      P('induction', 'Forced induction', 'A turbo or a supercharger', [['Stock', 0, {}], ['Single turbo', 4000, { hp: 0.18, kg: 25, snd: { turbo: 0.6 } }], ['Supercharger', 5000, { hp: 0.22, kg: 30, snd: { blower: 0.8 } }], ['Twin turbo', 8000, { hp: 0.3, kg: 40, snd: { turbo: 1 } }]]),
      P('intercooler', 'Intercooler', 'Cooler charge air (needs forced induction)', [['Stock', 0, {}], ['Street', 400, { hp: 0.02, needs: 'induction' }], ['Sport', 900, { hp: 0.04, needs: 'induction' }], ['Race', 1800, { hp: 0.06, needs: 'induction' }]]),
      P('oil', 'Oil and cooling', 'Keeps power up lap after lap', [['Stock', 0, {}], ['Street', 300, { hp: 0.01 }], ['Race', 1000, { hp: 0.03, kg: -3 }]]),
      P('flywheel', 'Flywheel', 'Lighter flywheel: the engine spins up faster', [['Stock', 0, {}], ['Street', 300, { acc: 0.03 }], ['Sport', 700, { acc: 0.06, kg: -2 }], ['Race', 1500, { acc: 0.1, kg: -4 }]])
    ] },
    { id: 'exhaust', name: 'Exhaust', note: 'Headers, catalytic converter and muffler', icon: 'exhaust', parts: [
      P('headers', 'Headers', 'Tuned-length exhaust manifold', [['Stock', 0, {}], ['Street', 400, { hp: 0.03, snd: { rough: 0.05, bright: 200 } }], ['Sport', 900, { hp: 0.05, snd: { rough: 0.1, bright: 400 } }], ['Race', 1900, { hp: 0.08, snd: { rough: 0.15, bright: 700, vol: 0.06 } }]]),
      P('cat', 'Catalytic converter', 'High-flow or removed for the track', [['Stock', 0, {}], ['High-flow', 300, { hp: 0.02, snd: { vol: 0.05 } }], ['Race', 700, { hp: 0.04, snd: { vol: 0.12, rough: 0.1 } }]]),
      P('muffler', 'Muffler', 'From quiet to straight-through', [['Stock', 0, {}], ['Street', 300, { hp: 0.02, snd: { vol: 0.05, bright: 200 } }], ['Sport', 700, { hp: 0.03, snd: { vol: 0.12, bright: 500 } }], ['Straight pipe', 1500, { hp: 0.05, kg: -6, snd: { vol: 0.25, rough: 0.2, bright: 1200, pipe: -0.25 } }]])
    ] },
    { id: 'drivetrain', name: 'Drivetrain', note: 'Clutch, gearbox, driveline and differential', icon: 'gear', parts: [
      P('clutch', 'Clutch', 'Holds more torque, faster engagement', [['Stock', 0, {}], ['Street', 300, { acc: 0.02 }], ['Sport', 700, { acc: 0.04 }], ['Race', 1500, { acc: 0.06, kg: -2 }]]),
      P('gearbox', 'Transmission', 'Closer ratios and quicker shifts', [['Stock', 0, {}], ['Street', 800, { acc: 0.03 }], ['Sport 6-speed', 1800, { acc: 0.05, top: 0.02 }], ['Race sequential', 4000, { acc: 0.08, top: 0.03, kg: -5 }]]),
      P('driveline', 'Driveline', 'Lighter shafts and stronger joints', [['Stock', 0, {}], ['Street', 400, { acc: 0.01, kg: -5 }], ['Race', 1200, { acc: 0.02, kg: -12 }]]),
      P('diff', 'Differential', 'Puts power down out of corners', [['Stock', 0, {}], ['Street', 500, { handle: 0.04, acc: 0.01 }], ['Sport', 1200, { handle: 0.07, acc: 0.02 }], ['Race', 2400, { handle: 0.1, acc: 0.03 }]])
    ] },
    { id: 'suspension', name: 'Suspension', note: 'Springs, dampers, anti-roll bars and chassis', icon: 'spring', parts: [
      P('springs', 'Springs and dampers', 'Lower, stiffer, better controlled', [['Stock', 0, {}], ['Street lowering', 600, { handle: 0.06 }], ['Sport coilovers', 1500, { handle: 0.12 }], ['Race adjustable', 3200, { handle: 0.18, kg: -4 }]]),
      P('arb', 'Anti-roll bars', 'Less body roll through the bends', [['Stock', 0, {}], ['Street', 400, { handle: 0.04 }], ['Sport', 900, { handle: 0.07 }], ['Race', 1800, { handle: 0.1 }]]),
      P('chassis', 'Chassis reinforcement', 'Bracing and a roll cage: stiffer but heavier', [['Stock', 0, {}], ['Street bracing', 900, { handle: 0.03, kg: 5 }], ['Race roll cage', 3000, { handle: 0.07, kg: 18 }]])
    ] },
    { id: 'tyres', name: 'Tyres and rims', note: 'Compound, width and wheel weight', icon: 'tyre', parts: [
      P('compound', 'Tyre compound', 'The single biggest grip upgrade', [['Stock', 0, {}], ['Street', 300, { mu: 0.04 }], ['Sport', 900, { mu: 0.1 }], ['Semi-slick', 2200, { mu: 0.18 }], ['Slick', 4000, { mu: 0.28 }]]),
      P('front', 'Front tyre width', 'Wider fronts turn in harder', [['Stock', 0, {}], ['+10 mm', 300, { mu: 0.01, handle: 0.01 }], ['+20 mm', 600, { mu: 0.02, handle: 0.02 }], ['+30 mm', 900, { mu: 0.03, handle: 0.03 }]]),
      P('rear', 'Rear tyre width', 'Wider rears for traction', [['Stock', 0, {}], ['+10 mm', 300, { mu: 0.01, acc: 0.01 }], ['+20 mm', 600, { mu: 0.02, acc: 0.02 }], ['+30 mm', 900, { mu: 0.03, acc: 0.03 }]]),
      P('rims', 'Rims', 'Lighter wheels', [['Stock', 0, {}], ['Sport alloy', 600, { kg: -6 }], ['Forged', 1500, { kg: -12 }], ['Carbon', 3000, { kg: -18 }]])
    ] },
    { id: 'brakes', name: 'Brakes', note: 'Pads, calipers and rotors', icon: 'brake', parts: [
      P('brakes', 'Brakes', 'Stop later, carry more speed into the bend', [['Stock', 0, {}], ['Street pads', 400, { brake: 0.1 }], ['Sport', 1000, { brake: 0.2 }], ['Race calipers', 2200, { brake: 0.34, kg: -3 }], ['Carbon-ceramic', 4500, { brake: 0.45, kg: -8 }]])
    ] },
    { id: 'aero', name: 'Aero and body', note: 'Downforce and weight reduction', icon: 'wing', parts: [
      P('splitter', 'Front splitter', 'Downforce on the front axle', [['Stock', 0, {}], ['Sport', 900, { down: 0.04, drag: 0.004 }], ['Race', 2000, { down: 0.07, drag: 0.008 }]]),
      P('wing', 'Rear wing', 'Downforce on the rear axle', [['Stock', 0, {}], ['Sport', 1200, { down: 0.05, drag: 0.008 }], ['Race', 2600, { down: 0.1, drag: 0.016 }]]),
      P('weight', 'Weight reduction', 'Stripped interior, lighter panels', [['Stock', 0, {}], ['Street', 800, { kgPct: -0.03 }], ['Sport', 2000, { kgPct: -0.06 }], ['Race', 4500, { kgPct: -0.1 }]])
    ] }
  ];
  T.PARTS = {}; for (const s of T.SECTIONS) for (const p of s.parts) { p.section = s.id; T.PARTS[p.id] = p; }

  T.CLASSES = [['D', 400], ['C', 500], ['B', 600], ['A', 700], ['S1', 800], ['S2', 900], ['X', 999]];
  T.classOf = pi => (T.CLASSES.find(c => pi <= c[1]) || T.CLASSES[T.CLASSES.length - 1])[0];
  T.CLASS_COLOR = { D: '#4fb3ff', C: '#f5d33a', B: '#ff9f2e', A: '#ff4d4d', S1: '#b469ff', S2: '#4f7bff', X: '#3ce0c8' };

  T.cars = () => G.CARS.filter(c => c.lap);
  // the stock figures of a lap car
  // stock chassis by class when a car does not give its own: tyre grip, handling, braking
  const STOCK = { D: [0.88, 1, 1], C: [0.95, 1.08, 1.06], B: [1.0, 1.13, 1.16], A: [1.05, 1.19, 1.26], S: [1.12, 1.28, 1.4] };
  T.base = function (id) {
    const c = G.car(id), m = c.mod || {}, s = STOCK[c.cls] || STOCK.C;
    return { hp: c.hp || Math.round(150 * (m.power || 1)), kg: c.kg || Math.round(1300 * (m.mass || 1)), drive: c.drive || 'RWD', mu: c.mu || s[0], handle: c.handle || s[1], brake: c.brakeK || s[2], down: c.down || 0, drag: c.drag || 0.3 };
  };
  // fitted: { partId: tierIndex }
  T.figures = function (id, fitted) {
    const b = T.base(id), f = fitted || {};
    let hp = 0, acc = 0, kg = 0, kgPct = 0, mu = 0, handle = 0, brake = 0, down = 0, drag = 0, top = 0;
    for (const pid in f) {
      const p = T.PARTS[pid], t = p && p.tiers[f[pid]]; if (!t || !f[pid]) continue;
      const e = t[2]; if (e.needs && !f[e.needs]) continue;
      hp += e.hp || 0; acc += e.acc || 0; kg += e.kg || 0; kgPct += e.kgPct || 0; mu += e.mu || 0; handle += e.handle || 0;
      brake += e.brake || 0; down += e.down || 0; drag += e.drag || 0; top += e.top || 0;
    }
    const weight = Math.round((b.kg + kg) * (1 + kgPct));
    return { hp: Math.round(b.hp * (1 + hp)), kg: weight, drive: b.drive, mu: b.mu + mu, handle: b.handle * (1 + handle), brake: b.brake * (1 + brake), down, drag: b.drag + drag, acc, top };
  };
  // physics figures in game units, plus 0..10 ratings
  T.perf = function (id, fitted) {
    const f = T.figures(id, fitted), pw = f.hp / f.kg;                    // hp per kg
    const dragK = 1 + (f.drag - 0.3) * 3;
    const top = (24 + 15.5 * Math.pow(f.hp / 500, 0.42) / Math.pow(dragK, 0.5)) * (1 + f.top);
    const launch = f.drive === 'AWD' ? 1.1 : f.drive === 'FWD' ? 0.94 : 1;
    const accel = (4 + 26 * Math.pow(pw, 0.8)) * (1 + f.acc) * launch * (0.92 + 0.1 * Math.min(f.mu, 1.4));
    const grip = 6.6 + 8 * (f.mu - 0.85) + 20 * f.down + 3 * (f.handle - 1);
    const turn = (1.12 + 0.35 * (f.handle - 1) + 0.5 * f.down) * Math.sqrt(f.mu / 0.9);
    const brake = 34 * f.brake * (0.85 + 0.3 * (f.mu - 0.85)) * (1 + f.down);
    const r = {
      speed: clamp((top - 30) / 2, 0, 10), accel: clamp((accel - 8) / 2.2, 0, 10), launch: clamp((accel * launch - 8) / 2.1 + (f.drive === 'AWD' ? 1 : 0), 0, 10),
      handling: clamp(2 + (f.mu - 0.85) * 10 + (f.handle - 1) * 8 + f.down * 30, 0, 10), braking: clamp(1.5 + (f.brake - 1) * 8 + (f.mu - 0.85) * 5, 0, 10)
    };
    const x = (r.speed * 0.3 + r.accel * 0.25 + r.handling * 0.3 + r.braking * 0.15) / 10;
    const pi = Math.round(clamp(145 + 860 * Math.pow(x, 0.9), 100, 999));
    return { fig: f, st: { top, accel, grip, turn, brake, mass: f.kg / 1400 }, r, pi, cls: T.classOf(pi) };
  };

  // the kart stats used by a lap race
  T.kartStats = function (id, fitted) {
    const p = T.perf(id, fitted).st;
    return { top: p.top, accel: p.accel, turn: p.turn, grip: p.grip, brake: p.brake, boostMult: 1.15, boostLen: 0.8, mass: p.mass, rough: 0.55, sink: 2.4, glideTurn: 1, radius: 1.9 };
  };

  // engine and exhaust parts reshape the engine sound: a tuned copy of the car's engine is registered
  T.soundId = function (id, fitted) {
    const S = G.Synth, e = S && S.ENGINES[id]; if (!e) return id;
    const d = { vol: 0, bright: 0, rough: 0, lope: 0, red: 0, idle: 0, deep: 0, turbo: 0, blower: 0, pipe: 0 };
    let any = false;
    for (const pid in fitted || {}) {
      const p = T.PARTS[pid], t = p && p.tiers[fitted[pid]]; if (!t || !fitted[pid] || !t[2].snd) continue;
      for (const k in t[2].snd) { d[k] += t[2].snd[k]; any = true; }
    }
    if (!any) return id;
    const key = id + '~' + Object.keys(d).map(k => Math.round(d[k] * 100)).join('.');
    if (!S.ENGINES[key]) {
      const n = Object.assign({}, e);
      if (n.type === 'piston') {
        n.vol = (e.vol || 1) * (1 + d.vol);
        n.bright = (e.bright || 3000) + d.bright;
        n.rough = clamp((e.rough || 0.5) + d.rough, 0, 1.2);
        n.lope = clamp((e.lope || 0) + d.lope, 0, 0.5);
        n.red = e.red + d.red; n.idle = e.idle + d.idle;
        n.pipe = Math.max(0.5, (e.pipe || 1.2) * (1 + d.pipe + d.deep * 0.6));
        if (e.res) n.res = e.res.map(([f, g, q]) => [f * (1 - d.deep * 0.7), g + d.vol * 6, q]);
        if (d.turbo) n.turbo = Math.max(e.turbo || 0, d.turbo);
        if (d.blower) n.blower = Math.max(e.blower || 0, d.blower);
      } else { n.vol = (e.vol || 1) * (1 + d.vol); n.red = e.red * (1 + d.red / 8000); }
      S.ENGINES[key] = n;
    }
    return key;
  };

  // ---------- save data: save.race.lapCars = { id: { own: { part: [tiers] }, fit: { part: tier } } } ----------
  T.state = function (save, id) {
    const R = save.race; R.lapCars = R.lapCars || {};
    return R.lapCars[id] || (R.lapCars[id] = { own: {}, fit: {} });
  };
  T.owned = (save, id) => { const c = G.car(id); return c.price === 0 || (save.race.lapGarage || []).includes(id); };
  T.fitted = (save, id) => Object.assign({}, T.state(save, id).fit);
  T.hasTier = (save, id, pid, tier) => tier === 0 || (T.state(save, id).own[pid] || []).includes(tier);
  // buy (if needed) and fit a tier; returns false when it cannot be afforded
  T.fit = function (save, id, pid, tier) {
    const s = T.state(save, id), p = T.PARTS[pid], price = p.tiers[tier][1];
    if (!T.hasTier(save, id, pid, tier)) {
      if (save.coins < price) return false;
      save.coins -= price; (s.own[pid] = s.own[pid] || []).push(tier);
    }
    if (tier) s.fit[pid] = tier; else delete s.fit[pid];
    return true;
  };
  T.sanitize = function (raw) {
    const out = {};
    if (!raw || typeof raw !== 'object') return out;
    for (const c of T.cars()) {
      const r = raw[c.id]; if (!r || typeof r !== 'object') continue;
      const o = { own: {}, fit: {} };
      for (const pid in T.PARTS) {
        const n = T.PARTS[pid].tiers.length;
        if (r.own && Array.isArray(r.own[pid])) o.own[pid] = r.own[pid].filter(t => Number.isInteger(t) && t > 0 && t < n);
        const f = r.fit && r.fit[pid];
        if (Number.isInteger(f) && f > 0 && f < n && (o.own[pid] || []).includes(f)) o.fit[pid] = f;
      }
      out[c.id] = o;
    }
    return out;
  };

  // rivals: the other lap cars, upgraded part by part until they sit near the player's PI
  T.autoTune = function (id, targetPi, rnd) {
    const fit = {}, order = Object.keys(T.PARTS).sort(() => (rnd || Math.random)() - 0.5);
    let pi = T.perf(id, fit).pi;
    for (let pass = 0; pass < 5 && pi < targetPi - 12; pass++) {
      for (const pid of order) {
        const p = T.PARTS[pid], cur = fit[pid] || 0;
        if (cur + 1 >= p.tiers.length) continue;
        const next = Object.assign({}, fit, { [pid]: cur + 1 }), np = T.perf(id, next).pi;
        if (np > targetPi + 8) continue;
        Object.assign(fit, next); pi = np;
        if (pi >= targetPi - 12) break;
      }
    }
    return fit;
  };

  // total part value fitted, for the summary line
  T.spent = (id, fitted) => Object.keys(fitted || {}).reduce((a, pid) => a + ((T.PARTS[pid] && T.PARTS[pid].tiers[fitted[pid]] || [0, 0])[1]), 0);
})(globalThis.G = globalThis.G || {});
