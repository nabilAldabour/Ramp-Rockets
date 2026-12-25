// Builds the car sounds from physical models. Pure maths with no browser APIs, so it can be tested in node.
//  - piston engines: one pressure pulse per cylinder firing, sent down the exhaust pipes of each bank
//  - turbine and electric drives: tuned whines plus filtered air noise
//  - impacts and tyres: resonators, clicks and shaped noise
(function (G) {
  const S = G.Synth = {};
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const random = seed => () => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };

  // idle/red: rev/min. banks: which exhaust pipe each firing goes to, in firing order.
  // pipe: exhaust length in metres. res: [frequency, gain in dB, sharpness] body resonances.
  S.ENGINES = {
    comet: { type: 'piston', banks: 'LRRLRLLR', idle: 750, red: 6500, pipe: 1.55, split: 1.09, res: [[92, 9, 2.2], [330, 6, 2.4], [1250, 3, 1.5]], bright: 3400, lope: 0.16, rough: 0.5, vol: 1 },
    hopper: { type: 'piston', banks: 'LLRR', idle: 950, red: 7200, pipe: 1.1, split: 1.42, late: 0.0015, res: [[130, 8, 2], [520, 6, 3], [1700, 4, 2]], bright: 3800, lope: 0.14, rough: 0.7, vol: 0.95 },
    bison: { type: 'piston', banks: 'LRRLRLLR', idle: 620, red: 4600, pipe: 2.6, split: 1.12, res: [[68, 10, 2.2], [210, 7, 2.5], [900, 4, 2]], bright: 2200, lope: 0.1, rough: 0.55, clatter: 0.75, turbo: 1, vol: 1.1 },
    falcon: { type: 'piston', banks: 'LRLRLRLRLR', idle: 1100, red: 8800, pipe: 0.85, split: 1.03, res: [[180, 5, 2], [820, 7, 2.5], [2600, 6, 2]], bright: 6200, lope: 0.03, rough: 0.4, turbo: 0.35, vol: 0.9 },
    starjet: { type: 'turbine', idle: 9000, red: 42000, vol: 0.8 },
    raptor: { type: 'piston', banks: 'LRLRLR', idle: 750, red: 6000, pipe: 1.9, split: 1.01, res: [[105, 7, 2], [420, 6, 2.2], [1500, 3, 2]], bright: 2900, lope: 0.04, rough: 0.35, vol: 1 },
    inferno: { type: 'piston', banks: 'LRRLRLLR', idle: 850, red: 6800, pipe: 1.15, split: 1.13, res: [[85, 10, 2.5], [270, 8, 3], [1800, 5, 1.8]], bright: 4800, lope: 0.34, rough: 0.85, blower: 1, vol: 1.1 },
    lunar: { type: 'electric', idle: 0, red: 14000, vol: 0.55 },
    titan: { type: 'piston', banks: 'LRLRLRLRLRLR', idle: 950, red: 8200, pipe: 1.0, split: 1.04, res: [[78, 10, 2.4], [300, 8, 2.6], [2100, 6, 1.8]], bright: 5400, lope: 0.18, rough: 0.75, blower: 0.8, vol: 1.1 }
    , yeti: { type: 'piston', banks: 'LRLR', idle: 950, red: 7800, pipe: 1.05, split: 1.02, res: [[150, 8, 2], [620, 7, 2.6], [2100, 5, 2]], bright: 4600, lope: 0.06, rough: 0.7, turbo: 0.7, vol: 1.0 }
    , tempest: { type: 'piston', banks: 'LRLRLRLRLRLR', idle: 850, red: 7600, pipe: 0.9, split: 1.05, res: [[150, 6, 2], [700, 7, 2.5], [2300, 6, 2]], bright: 5200, lope: 0.05, rough: 0.55, vol: 1.0 }
    , prism: { type: 'electric', idle: 0, red: 16000, vol: 0.55 }
  };
  // race garage cars borrow a related engine with their own name
  S.ENGINES.viper = Object.assign({}, S.ENGINES.falcon, { red: 9200 });
  S.ENGINES.mauler = Object.assign({}, S.ENGINES.bison, { idle: 580, red: 4300 });
  S.ENGINES.nebula = Object.assign({}, S.ENGINES.starjet, { red: 46000 });
  // Lap Race cars, each with its own engine character
  S.ENGINES.kite = Object.assign({}, S.ENGINES.falcon, { banks: 'LRLR', idle: 850, red: 6900, pipe: 1.25, split: 1.02, res: [[140, 7, 2], [560, 6, 2.5], [1900, 5, 2]], bright: 4200, lope: 0.03, rough: 0.45, turbo: 0.6, vol: 0.9 });
  S.ENGINES.sable = Object.assign({}, S.ENGINES.hopper, { idle: 820, red: 7500, pipe: 1.3, rough: 0.5, vol: 0.95 });
  S.ENGINES.arden = Object.assign({}, S.ENGINES.falcon, { banks: 'LRLRLR', idle: 720, red: 7200, pipe: 1.4, split: 1.02, res: [[110, 8, 2], [460, 7, 2.4], [1700, 5, 2]], bright: 4400, lope: 0.03, rough: 0.35, turbo: 0.5, vol: 1 });
  S.ENGINES.baron = Object.assign({}, S.ENGINES.comet, { idle: 700, red: 7100, pipe: 1.35, bright: 3900, lope: 0.12, rough: 0.55, vol: 1.05 });
  S.ENGINES.vesper = Object.assign({}, S.ENGINES.falcon, { idle: 1050, red: 8900, turbo: 0, vol: 1.05 });
  S.ENGINES.tempo = Object.assign({}, S.ENGINES.kite, { idle: 900, red: 7400, turbo: 0.95, rough: 0.6, pipe: 1.1, bright: 4600, vol: 0.95 });   // anti-lag crackle
  S.ENGINES.mirage = Object.assign({}, S.ENGINES.hopper, { banks: 'LRLRLR', idle: 950, red: 9000, pipe: 1.2, split: 1.2, bright: 5600, rough: 0.45, vol: 1 });
  S.ENGINES.ronin = Object.assign({}, S.ENGINES.arden, { idle: 800, red: 7000, pipe: 1.3, turbo: 0.85, bright: 4000, rough: 0.42, vol: 1.05 });
  S.POINTS = [0, 0.18, 0.42, 0.7, 1];                    // rev positions the loops are recorded at
  S.rpmAt = (e, p) => e.idle + (e.red - e.idle) * p;

  // ---------- filters ----------
  function biquad(type, freq, q, db, sr) {
    const w = TAU * clamp(freq, 10, sr * 0.45) / sr, c = Math.cos(w), a = Math.sin(w) / (2 * q), A = Math.pow(10, (db || 0) / 40);
    let b0, b1, b2, a0, a1, a2;
    if (type === 'lowpass') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; a0 = 1 + a; a1 = -2 * c; a2 = 1 - a; }
    else if (type === 'highpass') { b0 = (1 + c) / 2; b1 = -1 - c; b2 = b0; a0 = 1 + a; a1 = -2 * c; a2 = 1 - a; }
    else if (type === 'bandpass') { b0 = a; b1 = 0; b2 = -a; a0 = 1 + a; a1 = -2 * c; a2 = 1 - a; }
    else { b0 = 1 + a * A; b1 = -2 * c; b2 = 1 - a * A; a0 = 1 + a / A; a1 = -2 * c; a2 = 1 - a / A; }
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    return x => {
      const y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
      x2 = x1; x1 = x; y2 = y1; y1 = y; return y;
    };
  }
  // exhaust pipe: echoes bounce between the open end and the engine, losing treble each time
  function pipe(delay, feedback, damping) {
    const line = new Float32Array(Math.max(2, Math.round(delay)));
    let i = 0, low = 0;
    return x => {
      low += (line[i] - low) * damping;
      const y = x + feedback * low;
      line[i] = y; i = (i + 1) % line.length; return y;
    };
  }
  // Warms the filters up on the end of a repeating signal before recording it, so the loop has no seam.
  function settle(length, fn) {
    const out = new Float32Array(length);
    for (let n = -Math.min(length, 7000); n < length; n++) { const v = fn((n + length) % length); if (n >= 0) out[n] = v; }
    return out;
  }
  function level(data, rms, drive) {
    let sum = 0, mean = 0;
    for (const v of data) mean += v;
    mean /= data.length;
    for (let i = 0; i < data.length; i++) { data[i] -= mean; sum += data[i] * data[i]; }
    const k = 1 / (Math.sqrt(sum / data.length) || 1);
    let after = 0;
    for (let i = 0; i < data.length; i++) { data[i] = Math.tanh(data[i] * k * drive); after += data[i] * data[i]; }
    const g = rms / (Math.sqrt(after / data.length) || 1);
    let peak = 0;
    for (let i = 0; i < data.length; i++) { data[i] *= g; peak = Math.max(peak, Math.abs(data[i])); }
    if (peak > 0.97) for (let i = 0; i < data.length; i++) data[i] *= 0.97 / peak;
    return data;
  }
  const noiseTable = (n, rnd) => { const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = rnd() * 2 - 1; return a; };

  // ---------- engine loops ----------
  // One seamless loop of engine `id` at rev position p (0..1), on throttle (load 1) or off (load 0).
  S.engineLoop = function (id, p, load, sr) {
    const e = S.ENGINES[id], seed = Object.keys(S.ENGINES).indexOf(id) * 977 + Math.round(p * 100) * 13 + load;
    if (e.type !== 'piston') return whineLoop(e, p, load, sr, random(seed));
    const rnd = random(seed), rpm = S.rpmAt(e, p), n = e.banks.length;
    const cycle = 120 / rpm;                              // seconds for one four-stroke cycle
    const cycles = Math.max(8, Math.round(1.05 / cycle)), L = Math.round(cycles * cycle * sr);
    const firing = cycle / n * sr;                        // samples between firings
    const banks = { L: new Float32Array(L), R: new Float32Array(L) }, knock = new Float32Array(L);
    const noise = noiseTable(L, rnd), hiss = noiseTable(L, rnd);
    // every cylinder breathes a little differently; uneven cams are most obvious at idle
    const unequal = Array.from({ length: n }, () => (rnd() - 0.5) * 2);
    const lope = e.lope * (1 - p * 0.8) * (load ? 0.55 : 1);
    const width = Math.min(0.0019 * sr, firing * (load ? 0.2 : 0.3)) + 1;
    for (let c = 0; c < cycles; c++) for (let k = 0; k < n; k++) {
      const bank = e.banks[k], out = banks[bank];
      const at = (c * n + k) * L / (cycles * n) + (rnd() - 0.5) * firing * (0.025 + lope * 0.16) + (bank === 'R' && e.late ? e.late * sr : 0);
      const strength = 1 + unequal[k] * (0.09 + lope) + (rnd() - 0.5) * (0.1 + lope * (load ? 0.3 : 0.9));
      const from = Math.ceil(at), len = Math.ceil(width * 6);
      for (let i = 0; i < len; i++) {
        const t = (from + i - at) / width, j = ((from + i) % L + L) % L;
        // sharp pressure front, then a longer rarefaction, with turbulence while the gas rushes out
        const shape = t * Math.exp(1 - t) - 0.16 * Math.max(0, t - 1) * Math.exp(1 - (t - 1) / 1.8);
        out[j] += strength * shape * (1 + noise[j] * e.rough * (load ? 0.75 : 0.35));
      }
      if (e.clatter) {                                   // diesel combustion knock
        const f = 1900 + rnd() * 700, a = strength * (1.15 - p * 0.65) * (load ? 1 : 0.75);
        for (let i = 0; i < sr * 0.004; i++) {
          const j = ((from + i) % L + L) % L;
          knock[j] += a * Math.exp(-i / (sr * 0.0007)) * (Math.sin(TAU * f * i / sr) * 0.6 + noise[j] * 0.6);
        }
      }
      // valve gear ticking
      const tick = ((Math.round(at + firing * 0.5)) % L + L) % L;
      for (let i = 0; i < 24; i++) knock[(tick + i) % L] += noise[(tick + i * 7) % L] * Math.exp(-i / 5) * 0.07 * (e.clatter ? 2 : 1);
    }
    const base = e.pipe * 2 / 520 * sr;                    // round trip in hot exhaust gas
    const pipes = { L: pipe(base, -0.52, 0.55), R: pipe(base * e.split, -0.52, 0.5) };
    const cutoff = e.bright * (load ? 1 : 0.42) * (0.62 + 0.38 * p);
    const muffler = biquad('lowpass', cutoff, 0.8, 0, sr), muffler2 = biquad('lowpass', cutoff * 1.7, 0.6, 0, sr);
    const body = e.res.map(([f, db, q], i) => biquad('peak', f * (i ? 1 : 0.9 + 0.25 * p), q, db * (load ? 1 : 0.75), sr));
    const intake = biquad('bandpass', 520 + 1500 * p, 0.9, 0, sr), rumble = biquad('highpass', 32, 0.7, 0, sr);
    const air = biquad('highpass', 2400, 0.7, 0, sr);
    const f0 = cycles * n / L;                            // firing frequency in cycles per sample
    // phone speakers cannot play the deepest notes, so their overtones are brought forward
    const presence = biquad('highpass', 260, 0.7, 0, sr), soften = biquad('lowpass', Math.max(1500, cutoff), 0.7, 0, sr);
    const honk = biquad('peak', 480, 0.9, 6 - 3 * p, sr);
    let scale = 0;
    for (let i = 0; i < L; i++) scale = Math.max(scale, Math.abs(banks.L[i]), Math.abs(banks.R[i]));
    const data = settle(L, i => {
      let x = (pipes.L(banks.L[i] / scale) + pipes.R(banks.R[i] / scale) * 0.92);
      for (const f of body) x = f(x);
      x = muffler2(muffler(x));
      x = honk(x + soften(presence(Math.tanh(x * 1.6))) * (1.5 - p * 0.9));
      const breathe = intake(noise[i]) * (0.55 + 0.45 * Math.sin(TAU * f0 * i));
      return rumble(x + breathe * (load ? 0.1 + 0.3 * p : 0.02 + 0.05 * p) + air(knock[i] + hiss[i] * 0.004) * 0.28);
    });
    return level(data, load ? 0.23 : 0.15, load ? 1.15 + e.rough * 0.5 : 0.8);
  };

  function whineLoop(e, p, load, sr, rnd) {
    const L = sr, noise = noiseTable(L, rnd), jet = e.type === 'turbine';
    const q = f => Math.round(f);                         // whole cycles in a one second loop
    const base = jet ? 620 + 2300 * p : 150 + 720 * p;
    const parts = jet
      ? [[q(base), 0.3], [q(base * 1.505), 0.15], [q(base * 2.01), 0.08], [q(base * 0.5), 0.12]]
      : [[q(base), 0.5], [q(base * 2), 0.2 + load * 0.15], [q(base * 6.02), 0.05 + load * 0.14], [q(base * 9.5), load * 0.06], [q(3900 + 500 * p), 0.025]];
    const roar = biquad('bandpass', jet ? 260 + 900 * p : 700 + 900 * p, jet ? 0.6 : 0.8, 0, sr);
    const hissing = biquad('highpass', 3200, 0.7, 0, sr), fan = biquad('lowpass', 900, 0.7, 0, sr);
    const buzz = q(base * 0.23);
    const data = settle(L, i => {
      let x = 0;
      for (const [f, a] of parts) x += Math.sin(TAU * f * i / L + (f % 7)) * a * (0.86 + 0.14 * Math.sin(TAU * (3 + f % 5) * i / L));
      if (jet) {
        x += fan((buzz * i / L % 1) * 2 - 1) * 0.2;
        x += roar(noise[i]) * (load ? 2.4 : 0.9) + hissing(noise[(i * 3) % L]) * (load ? 0.3 : 0.08);
      } else x += roar(noise[i]) * (load ? 0.12 : 0.07);
      return x;
    });
    return level(data, load ? 0.19 : 0.12, 0.7);
  }

  // ---------- other recordings ----------
  // Rubber squealing on tarmac: several wavering tones from the tread blocks.
  S.squeal = function (sr) {
    const rnd = random(11), L = sr, noise = noiseTable(L, rnd), tones = [[870, 1], [1015, 0.8], [1330, 0.45], [1760, 0.25]];
    const phase = tones.map(() => 0), grit = biquad('bandpass', 1100, 2.5, 0, sr), wander = biquad('lowpass', 28, 0.7, 0, sr);
    return level(settle(L, i => {
      const w = wander(noise[i]) * 9;
      let x = 0;
      tones.forEach(([f, a], k) => { phase[k] += TAU * Math.round(f) / L; x += Math.sin(phase[k] + w * (1 + k * 0.4) + Math.sin(TAU * (17 + k * 6) * i / L) * 0.9) * a; });
      return x * 0.5 + grit(noise[(i * 5) % L]) * 1.4;
    }), 0.17, 0.9);
  };
  // Loose ground: stones and grains hitting the arches.
  S.gravel = function (sr) {
    const rnd = random(23), L = sr * 2, hits = new Float32Array(L), noise = noiseTable(L, rnd);
    for (let k = 0; k < 900; k++) {
      const at = Math.floor(rnd() * L), a = Math.pow(rnd(), 3), len = 20 + rnd() * 140;
      for (let i = 0; i < len; i++) hits[(at + i) % L] += noise[(at + i * 3) % L] * a * Math.exp(-i * 4 / len);
    }
    const body = biquad('bandpass', 1500, 0.6, 0, sr), low = biquad('lowpass', 260, 0.7, 0, sr);
    return level(settle(L, i => body(hits[i]) * 2.2 + low(noise[i]) * 0.5), 0.14, 0.9);
  };
  // Starter motor cranking the engine over.
  S.starter = function (sr) {
    const rnd = random(31), L = Math.round(sr * 0.62), tone = biquad('lowpass', 2100, 1.2, 0, sr);
    let ph = 0;
    const out = new Float32Array(L);
    for (let i = 0; i < L; i++) {
      const t = i / sr, compress = Math.pow(0.5 + 0.5 * Math.cos(TAU * 8.5 * t), 2);     // slows at each compression
      ph += (150 - 55 * compress) / sr;
      const gear = (ph % 1) * 2 - 1, whine = Math.sin(TAU * ph * 6.3);
      out[i] = tone(gear * 0.5 + whine * 0.3 + (rnd() - 0.5) * 0.35) * (0.55 + 0.6 * compress) * Math.min(1, t * 40, (L / sr - t) * 14);
    }
    return level(out, 0.16, 0.9);
  };
  // A struck object: ringing modes [frequency, decay seconds, strength] after a noisy hit.
  function strike(sr, seconds, modes, hit, hitDecay, hitCut, seed) {
    const rnd = random(seed), L = Math.round(sr * seconds), out = new Float32Array(L), cut = biquad('lowpass', hitCut, 0.7, 0, sr);
    for (let i = 0; i < L; i++) {
      const t = i / sr;
      let x = cut(rnd() * 2 - 1) * hit * Math.exp(-t / hitDecay);
      for (const [f, d, a] of modes) x += Math.sin(TAU * f * t) * a * Math.exp(-t / d);
      out[i] = x * Math.min(1, i / 30, (L - i) / 200);
    }
    return level(out, 0.12, 1);
  }
  S.metal = sr => strike(sr, 0.9, [[212, 0.22, 0.8], [347, 0.3, 0.7], [561, 0.18, 0.6], [893, 0.24, 0.5], [1418, 0.12, 0.35], [2290, 0.09, 0.25]], 1.6, 0.035, 5200, 41);
  S.wood = sr => strike(sr, 0.45, [[168, 0.06, 1], [391, 0.045, 0.8], [727, 0.03, 0.5]], 2.2, 0.03, 3200, 43);
  S.stone = sr => strike(sr, 0.5, [[97, 0.07, 0.7], [1210, 0.012, 0.4]], 2.6, 0.07, 1900, 47);
  S.glass = function (sr) {
    const rnd = random(53), L = Math.round(sr * 1.1), out = new Float32Array(L);
    for (let k = 0; k < 70; k++) {                        // shards landing one after another
      const at = Math.floor(Math.pow(rnd(), 1.8) * L * 0.75), f = 2600 + rnd() * 6400, d = (0.012 + rnd() * 0.05) * sr, a = 0.25 + rnd() * (k < 12 ? 1 : 0.4);
      for (let i = 0; i < d * 5 && at + i < L; i++) out[at + i] += Math.sin(TAU * f * i / sr) * a * Math.exp(-i / d);
    }
    for (let i = 0; i < sr * 0.05; i++) out[i] += (rnd() * 2 - 1) * 2 * Math.exp(-i / (sr * 0.012));
    return level(out, 0.09, 0.8);
  };
  // A stadium cheer: hundreds of voices as short vowel-like swells, scattered claps and the odd whistle.
  S.crowd = function (sr) {
    const rnd = random(67), L = sr * 6, voices = new Float32Array(L), claps = new Float32Array(L), noise = noiseTable(L, rnd);
    for (let k = 0; k < 520; k++) {
      const at = Math.floor(rnd() * L), len = Math.floor((0.18 + rnd() * 0.7) * sr), f = 170 + rnd() * 330, a = 0.15 + rnd() * rnd();
      const formant = biquad('bandpass', 520 + rnd() * 900, 3.5, 0, sr), bend = (rnd() - 0.4) * 0.35;
      let ph = rnd();
      for (let i = 0; i < len; i++) {
        const t = i / len;
        ph += f * (1 + bend * t) / sr;
        const x = formant((ph % 1) * 2 - 1 + noise[(at + i) % L] * 0.12);
        voices[(at + i) % L] += x * a * Math.sin(Math.PI * t);
      }
    }
    for (let k = 0; k < 260; k++) {
      const at = Math.floor(rnd() * L), a = rnd() * rnd();
      for (let i = 0; i < sr * 0.018; i++) claps[(at + i) % L] += noise[(at + i * 5) % L] * a * Math.exp(-i / (sr * 0.003));
    }
    for (let k = 0; k < 3; k++) {
      const at = Math.floor(rnd() * L), len = Math.floor(0.5 * sr), f = 2100 + rnd() * 700;
      let ph = 0;
      for (let i = 0; i < len; i++) { const t = i / len; ph += f * (1 + 0.12 * Math.sin(Math.PI * t)) / sr; claps[(at + i) % L] += Math.sin(TAU * ph) * 0.09 * Math.sin(Math.PI * t); }
    }
    const air = biquad('highpass', 900, 0.7, 0, sr);
    return level(settle(L, i => voices[i] * 0.9 + air(claps[i]) * 0.8), 0.13, 0.9);
  };
  // Steady rain: a soft wash with separate drops close by.
  S.rain = function (sr) {
    const rnd = random(79), L = sr * 3, drops = new Float32Array(L), noise = noiseTable(L, rnd);
    for (let k = 0; k < 1100; k++) {
      const at = Math.floor(rnd() * L), a = Math.pow(rnd(), 3), f = 1800 + rnd() * 5000, d = sr * (0.001 + rnd() * 0.004);
      for (let i = 0; i < d * 5; i++) drops[(at + i) % L] += Math.sin(TAU * f * i / sr) * a * Math.exp(-i / d);
    }
    const wash = biquad('bandpass', 2600, 0.4, 0, sr), low = biquad('lowpass', 420, 0.7, 0, sr);
    return level(settle(L, i => wash(noise[i]) * 1.1 + low(noise[(i * 3) % L]) * 0.5 + drops[i] * 1.5), 0.12, 0.9);
  };

  // Echo of a place: two channels of decaying noise.
  S.impulse = function (sr, seconds, tone, side) {
    const rnd = random(61 + side), L = Math.round(sr * seconds), out = new Float32Array(L), cut = biquad('lowpass', tone, 0.7, 0, sr);
    for (let i = 0; i < L; i++) out[i] = cut(rnd() * 2 - 1) * Math.pow(1 - i / L, 3) * (i < sr * 0.012 ? 0 : 1);
    return out;
  };

  // ---------- drivetrain: turns what the car is doing into revs and throttle ----------
  const GEARS = [15, 25, 35, 47, 63];                     // m/s at the red line in each gear
  G.Drivetrain = class {
    constructor(id) {
      this.id = id; this.e = S.ENGINES[id]; this.rnd = random(71);
      this.reset();
    }
    reset() {
      Object.assign(this, { rpm: this.e.idle, load: 0, gear: 0, shift: 0, cut: 0, spool: 0, runTime: 0, launchRpm: this.e.idle, airborne: false, boosted: 0, dead: false });
    }
    // s: {mode: 'ready'|'run', charge, speed, ramp, grounded, boost, spin, crashed}
    update(dt, s) {
      const e = this.e, range = e.red - e.idle, events = [], piston = e.type === 'piston';
      let target = e.idle, load = 0, up = 7, down = 3.4;
      if (s.mode === 'ready') {
        if (this.runTime) this.reset();
        const charge = s.charge || 0;
        target = e.idle + range * charge;
        load = charge < 0.02 ? 0 : target < this.rpm - range * 0.04 ? 0.15 : 0.55 + 0.45 * charge;
        if (piston && charge > 0.93) {                     // bouncing off the rev limiter
          this.cut -= dt;
          if (this.cut < -0.05) { this.cut = 0.05; events.push('limiter'); }
          if (this.cut > 0) { load = 0; target = e.red * 0.86; down = 12; }
          up = 16;
        }
        if (!piston) { up = 2.4; down = 1.6; }
        this.launchRpm = Math.max(e.idle + range * 0.25, this.rpm);
      } else {
        this.runTime += dt;
        if (s.crashed) { this.dead = true; target = 0; down = 4.5; }
        else if (!s.grounded) {                            // wheels spinning free in the air
          this.airborne = true;
          if (s.boost) { target = e.idle + range * 0.9; load = 0.8; up = 4; }
          else {
            target = e.idle + range * 0.2; down = 1.7;
            if (piston && this.rpm > e.idle + range * 0.5 && this.rnd() < dt * 8) events.push('pop');
          }
        } else if (!piston) {
          target = e.idle + range * clamp((s.speed || 0) / 62 + (s.boost ? 0.35 : 0), 0, 1);
          load = s.boost || s.ramp ? 1 : s.speed > 3 ? 0.35 : 0; up = 2.5; down = 1.5;
        } else {
          const speed = s.speed || 0, wheel = g => speed / GEARS[g] * e.red;
          if (this.airborne) {                             // touching down: pick the gear that fits
            this.airborne = false;
            this.gear = 0; while (this.gear < 4 && wheel(this.gear) > e.red * 0.75) this.gear++;
          }
          if (this.shift <= 0 && this.gear < 4 && wheel(this.gear) > e.red * 0.92) { this.gear++; this.shift = 0.16; events.push('shift'); }
          while (this.gear > 0 && wheel(this.gear) < e.red * 0.42) this.gear--;
          target = Math.max(e.idle, Math.min(e.red, wheel(this.gear)));
          if (s.ramp) target = Math.max(target, this.launchRpm - range * 0.35 * this.runTime);      // clutch slipping off the line
          if (speed < 2) target = e.idle;
          load = s.ramp || s.boost ? 1 : speed > 3 ? 0.2 : 0;
          if (s.spin) { target = Math.min(e.red, target + range * 0.25); load = 1; }
          up = 9; down = 7;
          if (this.shift > 0) { load = 0.05; down = 20; }
        }
        // turbo and exhaust react when the throttle shuts after boost
        if (s.boost && !s.crashed) this.boosted += dt;
        else { if (this.boosted > 0.25 && !s.crashed) events.push('release'); this.boosted = 0; }
      }
      this.shift -= dt;
      const k = 1 - Math.exp(-dt * (target > this.rpm ? up : down));
      this.rpm += (target - this.rpm) * k;
      this.load += (load - this.load) * (1 - Math.exp(-dt * 22));
      const norm = clamp((this.rpm - e.idle) / range, 0, 1);
      const boostTarget = this.load * (0.25 + 0.75 * norm);
      if (this.spool > 0.5 && boostTarget < this.spool - 0.45 && e.turbo) { events.push('blowoff'); this.spool *= 0.35; }
      this.spool += (boostTarget - this.spool) * (1 - Math.exp(-dt * (boostTarget > this.spool ? 2.6 : 3.5)));
      return { rpm: this.rpm, norm, load: this.load, spool: this.spool, gear: this.gear, running: !(this.dead && this.rpm < Math.max(e.idle * 0.5, e.red * 0.05)), events };
    }
  };

  // How much each recorded loop should sound at rev position `norm`: equal-power blend of two neighbours.
  S.blend = function (id, rpm) {
    const e = S.ENGINES[id], rpms = S.POINTS.map(p => S.rpmAt(e, p)), w = rpms.map(() => 0);
    if (rpm <= rpms[0]) w[0] = 1;
    else if (rpm >= rpms[rpms.length - 1]) w[w.length - 1] = 1;
    else {
      let i = 0; while (rpm > rpms[i + 1]) i++;
      const t = (rpm - rpms[i]) / (rpms[i + 1] - rpms[i]);
      w[i] = Math.cos(t * Math.PI / 2); w[i + 1] = Math.sin(t * Math.PI / 2);
    }
    // playback speed that puts each loop at the wanted revs (whines keep a floor at standstill)
    const rate = rpms.map((r, i) => e.type === 'piston' ? clamp(rpm / r, 0.4, 2.2) : clamp((rpm + (e.red - e.idle) * 0.25) / (r + (e.red - e.idle) * 0.25), 0.5, 1.8));
    return { weight: w, rate };
  };
})(globalThis.G = globalThis.G || {});
