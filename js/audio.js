// Playback of all sound through Web Audio. Everything is generated in the browser (see enginesynth.js),
// so there are no audio files to download.
(function (G) {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  const S = G.Synth, RATE = 24000;
  let ac, master, meter, noise, world, muffle, send, wet, loops, music, voice = null, muted = false, crank = 0, place = '', frame = 0;
  let crowd = null, cheer = 0, rain = null;
  const last = {}, buffers = {}, cars = {};

  const gain = (value, to) => { const g = ac.createGain(); g.gain.value = value; g.connect(to || world); return g; };
  const filter = (type, freq, q, to) => {
    const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; f.connect(to); return f;
  };
  const toBuffer = (data, rate) => { const b = ac.createBuffer(1, data.length, rate || RATE); b.getChannelData(0).set(data); return b; };
  const sample = name => buffers[name] || (buffers[name] = toBuffer(S[name](RATE)));
  const loop = (buffer, to, rate) => {
    const s = ac.createBufferSource(); s.buffer = buffer; s.loop = true; s.playbackRate.value = rate || 1; s.connect(to);
    s.start(0, Math.random() * buffer.duration); return s;
  };
  const set = (param, v, k) => param.setTargetAtTime(v, ac.currentTime, k || 0.05);

  function build() {
    ac = new Ctx();
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.18;
    meter = ac.createAnalyser(); meter.fftSize = 2048;
    comp.connect(meter); meter.connect(ac.destination);
    master = gain(muted ? 0 : 0.85, comp);
    music = gain(1, master);
    // everything from the track goes through `world`, which can be muffled and given an echo
    muffle = filter('lowpass', 18000, 0.5, master);
    world = ac.createGain(); world.connect(muffle);
    wet = ac.createConvolver(); const wetGain = gain(1, master); wet.connect(wetGain);
    send = ac.createGain(); send.gain.value = 0; world.connect(send); send.connect(wet);

    noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const hiss = (type, freq, q) => { const g = gain(0), f = filter(type, freq, q, g); loop(noise, f, 0.9 + Math.random() * 0.2); return { g, f }; };
    const tone = (type, freq) => { const g = gain(0), o = ac.createOscillator(); o.type = type; o.frequency.value = freq; o.connect(g); o.start(); return { g, o }; };
    const record = name => { const g = gain(0), s = loop(sample(name), g); return { g, s }; };
    loops = {
      roll: hiss('lowpass', 160, 0.8), tread: hiss('bandpass', 900, 0.7), dirt: record('gravel'), squeal: record('squeal'),
      wind: hiss('bandpass', 380, 0.6), whistle: hiss('bandpass', 1500, 3.5), nitro: hiss('highpass', 2100, 0.7), blast: hiss('lowpass', 420, 2.5),
      turbo: tone('sine', 2000), blower: tone('triangle', 800), blower2: tone('sine', 1600)
    };
  }

  // ---------- engine voice ----------
  function makeVoice(id) {
    if (voice) {
      const old = voice;
      set(old.out.gain, 0, 0.03);
      setTimeout(() => { old.layers.forEach(l => l.source.stop()); old.out.disconnect(); }, 200);
    }
    const out = gain(0), shaper = filter('lowshelf', 140, 0.7, out);
    shaper.gain.value = 3;
    voice = { id, out, input: shaper, layers: [], train: new G.Drivetrain(id), todo: [] };
    for (const load of [0, 1]) S.POINTS.forEach((p, i) => voice.todo.push({ load, p, i }));
    voice.todo.sort((a, b) => a.p - b.p);                  // idle first, it is heard first
  }
  // Loops are rendered a few per frame so the game never stalls, then kept for the next visit.
  function render(count) {
    const bank = cars[voice.id] || (cars[voice.id] = {});
    while (count > 0 && voice.todo.length) {
      const { load, p, i } = voice.todo.shift(), key = load + ':' + i;
      if (!bank[key]) { bank[key] = toBuffer(S.engineLoop(voice.id, p, load, RATE)); count--; }
      const g = gain(0, voice.input);
      voice.layers.push({ load, i, gain: g, source: loop(bank[key], g) });
    }
  }

  // ---------- one-off sounds ----------
  function tone(freq, dur, o) {
    o = o || {};
    const t = ac.currentTime + (o.at || 0), osc = ac.createOscillator(), g = gain(0, o.ui ? master : world);
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.vol || 0.2, t + (o.attack || 0.008));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); osc.start(t); osc.stop(t + dur + 0.05);
    osc.onended = () => g.disconnect();
  }
  function burst(dur, o) {
    const t = ac.currentTime + (o.at || 0), src = ac.createBufferSource(), g = gain(0, world);
    const f = filter(o.type || 'lowpass', o.freq, o.q || 1, g);
    if (o.to) { f.frequency.setValueAtTime(o.freq, t); f.frequency.exponentialRampToValueAtTime(o.to, t + dur); }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.vol, t + (o.attack || 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.buffer = noise; src.connect(f);
    src.start(t, Math.random()); src.stop(t + dur + 0.05);
    src.onended = () => g.disconnect();
  }
  function hit(name, vol, rate, at) {
    const src = ac.createBufferSource(), g = gain(vol, world);
    src.buffer = sample(name); src.playbackRate.value = rate * (0.92 + Math.random() * 0.16);
    src.connect(g); src.start(ac.currentTime + (at || 0));
    src.onended = () => g.disconnect();
  }
  const notes = (list, gap, dur, type, vol) => list.forEach((f, i) => tone(f, dur, { at: i * gap, type, vol, ui: true }));

  // what each obstacle is made of
  const SMASH = { brick: ['stone', 1.1], rock: ['stone', 0.75], crate: ['wood', 1], log: ['wood', 0.7], barrel: ['metal', 1.15], container: ['metal', 0.6], car: ['metal', 0.9] };

  // backfire through the exhaust
  function pop(vol) { burst(0.07, { freq: 1800, to: 300, vol: vol * 1.4, attack: 0.002 }); tone(95, 0.09, { to: 45, vol: vol * 0.8, attack: 0.002 }); }
  function blowoff(vol) {
    for (let i = 0; i < 4; i++) burst(0.1 + i * 0.015, { type: 'bandpass', freq: 3600 - i * 520, q: 1.4, vol: vol * (1 - i * 0.2), at: i * 0.055, attack: 0.012 });
  }

  const SOUNDS = {
    click: () => tone(520, 0.07, { type: 'triangle', to: 760, vol: 0.18, ui: true }),
    buy: () => notes([523, 659, 784, 1047], 0.07, 0.18, 'square', 0.1),
    coin: () => { tone(988, 0.08, { type: 'square', vol: 0.08, ui: true }); tone(1319, 0.22, { at: 0.06, type: 'square', vol: 0.08, ui: true }); },
    ring: () => { burst(0.9, { type: 'bandpass', freq: 260, to: 1900, vol: 0.7, attack: 0.1 }); burst(0.6, { freq: 500, vol: 0.5 }); notes([659, 831, 988], 0.05, 0.4, 'triangle', 0.12); },
    pad: () => { tone(180, 0.45, { type: 'sawtooth', to: 1100, vol: 0.14 }); burst(0.5, { type: 'bandpass', freq: 600, to: 3000, vol: 0.35 }); },
    launch: () => { burst(0.55, { freq: 1600, to: 160, vol: 0.45 }); hit('stone', 0.2, 0.7); },
    perfect: () => { SOUNDS.launch(); notes([784, 988, 1175, 1568], 0.06, 0.25, 'triangle', 0.16); },
    takeoff: () => { burst(1.1, { type: 'bandpass', freq: 180, to: 1500, vol: 0.5, attack: 0.15 }); hit('metal', 0.1, 0.55); },
    // landing: weight hitting the springs, bodywork rattling, tyres or loose ground
    land: (p) => {
      const v = Math.min(1, 0.2 + p / 20);
      tone(92, 0.3, { to: 32, vol: 0.9 * v, attack: 0.003 });
      burst(0.22, { freq: 620, to: 90, vol: 0.8 * v });
      hit('stone', 0.55 * v, 0.6);
      hit('metal', 0.18 * v * v, 1.35, 0.03);
      for (let i = 1; i < 4; i++) burst(0.05, { type: 'bandpass', freq: 380 + i * 240, q: 4, vol: 0.28 * v / i, at: i * 0.07 });
      if (place === 'tarmac') { tone(1180, 0.16, { type: 'sawtooth', to: 760, vol: 0.05 * v }); burst(0.18, { type: 'bandpass', freq: 1100, q: 5, vol: 0.5 * v }); }
      else burst(0.5, { type: place === 'snow' ? 'highpass' : 'bandpass', freq: place === 'snow' ? 1800 : 1300, q: 0.7, vol: 0.45 * v, attack: 0.03 });
    },
    smash: (speed, kind) => {
      const [name, rate] = SMASH[kind] || SMASH.crate, v = Math.min(1, 0.35 + (speed || 10) / 50);
      hit(name, 1.5 * v, rate); hit(name, 0.7 * v, rate * 1.5, 0.07); hit(name, 0.4 * v, rate * 0.8, 0.19);
      burst(0.16, { freq: 1400, to: 200, vol: 0.5 * v });
    },
    crash: () => {
      tone(80, 0.7, { to: 24, vol: 0.9, attack: 0.003 });
      burst(0.5, { freq: 4200, to: 180, vol: 0.9 });
      hit('metal', 1.6, 0.75); hit('glass', 1.1, 1, 0.05); hit('metal', 0.9, 1.2, 0.16); hit('stone', 0.8, 0.8, 0.28);
      hit('metal', 0.5, 0.9, 0.5); hit('glass', 0.4, 1.3, 0.45); hit('metal', 0.25, 1.5, 0.78);
      burst(1.4, { type: 'bandpass', freq: 800, to: 250, vol: 0.3, attack: 0.1 });
    },
    flip: () => notes([587, 880, 1175], 0.08, 0.2, 'square', 0.1),
    finish: () => notes([392, 523, 659], 0.11, 0.3, 'triangle', 0.18),
    vent: () => burst(1.2, { type: 'highpass', freq: 700, to: 3200, vol: 0.5, attack: 0.08 }),
    // something big went past very close
    near: () => { burst(0.34, { type: 'bandpass', freq: 2400, to: 340, q: 1.6, vol: 0.75, attack: 0.05 }); tone(880, 0.12, { at: 0.08, type: 'triangle', to: 1320, vol: 0.09, ui: true }); },
    combo: (n) => tone(440 * Math.pow(2, Math.min(5, n || 2) / 6), 0.14, { type: 'square', to: 660 * Math.pow(2, Math.min(5, n || 2) / 6), vol: 0.07, ui: true }),
    mission: () => notes([659, 880, 1109, 1319], 0.075, 0.28, 'triangle', 0.17),
    thunder: () => { burst(2.6, { freq: 520, to: 45, vol: 1.1, attack: 0.02 }); burst(1.8, { freq: 190, to: 40, vol: 0.9, at: 0.5, attack: 0.25 }); burst(0.14, { type: 'highpass', freq: 1500, vol: 0.35 }); },
    record: () => notes([523, 659, 784, 1047, 784, 1047], 0.11, 0.3, 'square', 0.11),
    // kart racing
    beep: () => tone(440, 0.22, { type: 'square', vol: 0.16, ui: true }),
    go: () => { tone(880, 0.6, { type: 'square', vol: 0.18, ui: true }); notes([659, 880, 1319], 0.07, 0.3, 'triangle', 0.14); },
    lucky: () => { notes([523, 659, 784, 1047, 1319, 1568], 0.045, 0.3, 'triangle', 0.17); tone(180, 0.25, { type: 'sine', to: 720, vol: 0.14, ui: true }); burst(0.25, { type: 'highpass', freq: 5000, vol: 0.12 }); },
    tick: (n) => tone(520 * Math.pow(2, Math.min(12, n || 0) / 12), 0.05, { type: 'square', vol: 0.07, ui: true }),
    reveal: () => { notes([659, 784, 988, 1319, 1568, 1976], 0.055, 0.4, 'square', 0.1); notes([392, 523, 659], 0.09, 0.4, 'triangle', 0.14); },
    roll: () => notes([700, 900, 1100, 900, 1300], 0.05, 0.12, 'square', 0.07),
    item: () => notes([784, 1047, 1319, 1568], 0.06, 0.25, 'triangle', 0.16),
    use: () => { tone(300, 0.14, { type: 'square', to: 620, vol: 0.12, ui: true }); burst(0.18, { type: 'bandpass', freq: 900, to: 2400, vol: 0.3 }); },
    whoosh: () => burst(0.55, { type: 'bandpass', freq: 400, to: 2600, q: 0.8, vol: 0.5, attack: 0.08 }),
    siren: (v) => { const f = v === undefined ? 1 : v; tone(960, 0.42, { type: 'triangle', to: 1320, vol: 0.06 * f, attack: 0.02 }); },
    horn: (far) => { const f = 1 - (far || 0) * 0.6; tone(415, 0.5, { type: 'sawtooth', vol: 0.09 * f, attack: 0.02 }); tone(523, 0.5, { type: 'sawtooth', vol: 0.07 * f, attack: 0.02 }); },
    skid: () => burst(0.35, { type: 'bandpass', freq: 2200, q: 3, vol: 0.2, attack: 0.04 }),
    near: () => { burst(0.4, { type: 'bandpass', freq: 3000, to: 500, q: 1.2, vol: 0.5, attack: 0.04 }); tone(1100, 0.14, { at: 0.04, type: 'triangle', to: 1700, vol: 0.09, ui: true }); },
    lead: () => { notes([523, 659, 784, 1047, 1319], 0.06, 0.4, 'square', 0.1); notes([392, 523, 659, 784], 0.07, 0.45, 'triangle', 0.15); burst(0.3, { type: 'highpass', freq: 4500, vol: 0.14 }); },
    mini: () => tone(1200, 0.08, { type: 'square', to: 1700, vol: 0.08, ui: true }),
    chute: () => { burst(0.5, { type: 'highpass', freq: 600, to: 2500, vol: 0.5, attack: 0.05 }); tone(150, 0.35, { to: 70, vol: 0.5, attack: 0.01 }); hit('stone', 0.15, 1.4, 0.05); },
    lap: () => notes([659, 784, 988], 0.07, 0.25, 'triangle', 0.15),
    final: () => notes([784, 988, 1175, 988, 1175, 1568], 0.08, 0.3, 'square', 0.1),
    bump: () => { hit('metal', 0.5, 1.2); burst(0.1, { freq: 900, to: 200, vol: 0.4 }); },
    splat: () => { burst(0.4, { type: 'lowpass', freq: 1400, to: 200, vol: 0.5 }); tone(260, 0.3, { type: 'sawtooth', to: 80, vol: 0.12 }); },
    shock: () => { tone(1500, 0.6, { type: 'sawtooth', to: 120, vol: 0.18 }); burst(0.6, { type: 'highpass', freq: 2000, vol: 0.4 }); },
    boom: () => { tone(90, 0.5, { to: 30, vol: 0.8, attack: 0.003 }); burst(0.5, { freq: 3000, to: 160, vol: 0.8 }); hit('stone', 0.6, 0.7); },
    pop: () => pop(0.5),
    shield: () => notes([523, 784, 1047], 0.08, 0.3, 'sine', 0.14)
  };

  // echo of each kind of place: [seconds, brightness, amount]
  const ECHO = { boss: [1.6, 3600, 0.28], stadium: [1.5, 3800, 0.26], desert: [0.35, 2500, 0.05], mountains: [2.2, 2800, 0.18], city: [0.9, 5200, 0.24], industrial: [1.7, 3400, 0.3], jungle: [0.6, 1700, 0.14], volcano: [1.8, 2000, 0.18], moon: [0.1, 800, 0], arctic: [2.4, 2600, 0.2], coast: [0.8, 3200, 0.1], crystal: [2.0, 3000, 0.22] };
  const GROUND = { boss: 'tarmac', stadium: 'tarmac', city: 'tarmac', industrial: 'tarmac', desert: 'loose', jungle: 'loose', volcano: 'loose', moon: 'loose', mountains: 'snow', arctic: 'snow', coast: 'loose', crystal: 'loose' };
  let echoOf = '';
  function setPlace(theme) {
    if (theme === echoOf) return;
    echoOf = theme; const base = (G.THEME_BASE || {})[theme]; place = theme === 'carrier' ? 'tarmac' : GROUND[theme] || GROUND[base] || 'tarmac';
    const [seconds, tint, amount] = ECHO[theme] || ECHO[base] || ECHO.stadium;
    const rate = ac.sampleRate, b = ac.createBuffer(2, Math.round(rate * seconds), rate);
    for (let c = 0; c < 2; c++) b.getChannelData(c).set(S.impulse(rate, seconds, tint, c));
    wet.buffer = b;
    set(send.gain, amount, 0.1);
    set(muffle.frequency, theme === 'moon' ? 1700 : 18000, 0.1);       // thin air: heard through the hull
  }

  // The stadium crowd stays silent until something big happens, then cheers for a moment. A constant murmur
  // from generated sound comes across as hiss.
  function ambience(d, dt) {
    const stands = d.theme === 'stadium' || d.theme === 'boss';
    if (stands && !crowd) crowd = (() => { const g = gain(0); loop(sample('crowd'), g); return g; })();
    cheer = Math.max(0, cheer - dt * 0.4);
    if (crowd) set(crowd.gain, stands ? cheer * 0.6 : 0, 0.15);
    const wet = d.weather === 'rain';
    if (wet && !rain) { rain = gain(0, master); loop(sample('rain'), rain); }
    if (rain) set(rain.gain, wet && !muted ? 0.38 : 0, 0.3);
  }

  function silence(d) {
    ambience(d || {}, d && d.dt || 0);
    if (voice) set(voice.out.gain, 0, 0.08);
    for (const k in loops) set(loops[k].g.gain, 0, 0.08);
  }

  G.Audio = {
    // Browsers only allow audio after a tap or key press, so this runs on every one.
    unlock() {
      if (!Ctx) return;
      try {
        if (!ac) build();
        if (ac.state !== 'running' && !document.hidden) ac.resume().catch(() => {});
      } catch (e) { ac = undefined; }
    },
    play(name, amount, kind) {
      if (!ac || muted || ac.state !== 'running') return;
      const now = ac.currentTime;
      if (now - (last[name] || -1) < 0.06) return;      // avoid stacking identical hits
      last[name] = now;
      SOUNDS[name](amount || 0, kind);
    },
    // A new round: crank the engine (or power up) before it settles into idle.
    start(car) {
      crank = 0;
      if (voice) voice.train.reset();
      if (!ac || muted) return;
      const e = S.ENGINES[car];
      crank = e.type === 'piston' ? 0.58 : 0.2;
      if (e.type === 'piston') hit('starter', 0.9, e.clatter ? 0.78 : 1);
      else if (e.type === 'turbine') burst(1.4, { type: 'bandpass', freq: 250, to: 2600, q: 2, vol: 0.35, attack: 0.5 });
      else { tone(440, 0.12, { type: 'triangle', vol: 0.14 }); tone(880, 0.25, { at: 0.12, type: 'triangle', vol: 0.14 }); }
    },
    // Records a car's engine ahead of time (called from the menus, a little each frame).
    prepare(car) {
      if (!loops || muted) return;
      if (!voice || voice.id !== car) { makeVoice(car); set(voice.out.gain, 0, 0.01); }
      if (++frame % 4 === 0) render(1);
    },
    // Renders the loops for a car while nothing else is happening (race intro), one per call, so no hitch lands mid-race.
    warm(car) {
      if (!loops || muted || !car) return true;
      if (!voice || voice.id !== car) { makeVoice(car); set(voice.out.gain, 0, 0.01); }
      if (voice.todo.length) render(1);
      return !voice.todo.length;
    },
    // Called every frame. d: {car, theme, dt, mode: 'ready'|'run', charge, speed, ramp, grounded, boost, spin,
    // crashed, air (density), slow}. Anything without a car is silence.
    drive(d) {
      if (!loops || !d) return;
      if (!d.car || muted) return silence(muted ? null : d);
      setPlace(d.theme);
      ambience(d, Math.min(0.1, d.dt || 1 / 60));
      if (!voice || voice.id !== d.car) makeVoice(d.car);
      if (voice.todo.length && ++frame % 2 === 0 || !voice.layers.length) render(1);
      const e = S.ENGINES[d.car], dt = Math.min(0.1, d.dt || 1 / 60);
      const r = voice.train.update(dt, d), slow = d.slow ? 0.72 : 1;
      let on = r.running ? e.vol : 0;
      if (crank > 0) { crank -= dt; on = 0; if (crank <= 0 && e.type === 'piston') voice.train.rpm = e.idle * 2.1; }
      const mix = S.blend(d.car, r.rpm);
      const full = Math.sin(r.load * Math.PI / 2), shut = Math.cos(r.load * Math.PI / 2);
      for (const l of voice.layers) {
        set(l.gain.gain, mix.weight[l.i] * (l.load ? full : shut), 0.025);
        set(l.source.playbackRate, mix.rate[l.i] * slow, 0.025);
      }
      // revs without a loop yet are covered by the nearest one that is ready
      const ready = voice.layers.reduce((a, l) => a + mix.weight[l.i] * (l.load ? full : shut), 0);
      if (ready < 0.4 && voice.layers.length) set(voice.layers[voice.layers.length - 1].gain.gain, 0.7, 0.025);
      set(voice.out.gain, on * (0.55 + 0.3 * r.norm + 0.25 * r.load) * 0.95, 0.04);

      set(loops.turbo.o.frequency, (1500 + 5200 * r.spool) * slow);
      set(loops.turbo.g.gain, on && e.turbo ? e.turbo * r.spool * r.spool * 0.035 : 0, 0.08);
      const crankHz = r.rpm / 60 * slow;
      set(loops.blower.o.frequency, crankHz * 11.3); set(loops.blower2.o.frequency, crankHz * 22.7);
      const whine = on && e.blower ? (0.15 + 0.85 * r.load) * r.norm : 0;
      set(loops.blower.g.gain, whine * 0.055); set(loops.blower2.g.gain, whine * 0.018);

      for (const name of r.events) {
        if (!on) break;
        if (name === 'limiter') pop(0.18);
        if (name === 'pop') pop(0.1 + Math.random() * 0.2);
        if (name === 'shift') { burst(0.07, { type: 'bandpass', freq: 700, q: 2, vol: 0.35 }); if (e.rough > 0.45) pop(0.14); }
        if (name === 'blowoff') blowoff(0.22 * e.turbo);
        if (name === 'release') { pop(0.28); pop(0.14); if (e.turbo) blowoff(0.2 * e.turbo); }
      }

      const run = d.mode === 'run', v = d.speed || 0, ground = run && d.grounded && !d.ramp ? Math.min(1, v / 32) : run && d.ramp ? Math.min(1, v / 50) : 0;
      const loose = place !== 'tarmac' && !d.ramp;
      set(loops.roll.g.gain, ground * 0.75); set(loops.roll.f.frequency, 90 + v * 5);
      set(loops.tread.g.gain, ground * (loose ? 0 : 0.11)); set(loops.tread.f.frequency, 500 + v * 22);
      const sliding0 = d.mode === 'ready' ? ((d.charge || 0) > 0.2 ? (d.charge || 0) : 0) : d.spin ? 0.8 : d.crashed && d.grounded && v > 3 ? 0.6 : 0;
      const sliding = Math.max(sliding0, d.grounded && v > 6 ? Math.min(1, d.slip || 0) : 0);   // tyres squeal when the car slides
      set(loops.squeal.g.gain, loose ? 0 : sliding * 0.5, 0.05); set(loops.squeal.s.playbackRate, (0.85 + 0.25 * sliding) * slow);
      set(loops.dirt.g.gain, loose ? Math.max(ground * 0.65, sliding * 0.55) : d.crashed && v > 3 ? 0.5 : 0, 0.06);
      set(loops.dirt.s.playbackRate, (place === 'snow' ? 1.5 : 0.7 + Math.min(1, v / 40) * 0.5) * slow);

      // wind rises with the square of speed and gusts
      const air = d.air === undefined ? 1 : d.air, k = Math.min(1, v / 55), gust = 1 + 0.18 * Math.sin(ac.currentTime * 2.3) + 0.12 * Math.sin(ac.currentTime * 5.9);
      const wind = run ? k * k * air * (d.grounded ? 0.55 : 1) : 0;
      set(loops.wind.g.gain, wind * 0.85 * gust, 0.12); set(loops.wind.f.frequency, 220 + 700 * k * gust, 0.12);
      set(loops.whistle.g.gain, wind * wind * 0.13 * gust, 0.12); set(loops.whistle.f.frequency, 1100 + 1300 * k * gust, 0.12);
      const boost = run && d.boost ? 1 : 0;
      set(loops.nitro.g.gain, boost * 0.17, 0.02); set(loops.blast.g.gain, boost * (0.7 + Math.random() * 0.35), 0.02);
      this.engine = r;
    },
    // The crowd reacts. 0..1
    cheer(amount) { cheer = Math.max(cheer, amount); },
    // Context and output used by the music player.
    bus() { return ac && ac.state === 'running' ? { ac, out: music } : null; },
    setMuted(m) {
      muted = m;
      if (master) set(master.gain, m ? 0 : 0.85, 0.02);
    },
    suspend(hidden) {
      if (!ac) return;
      (hidden ? ac.suspend() : ac.resume()).catch(() => {});
    },
    // Current output loudness, used by tests.
    level() {
      if (!meter) return 0;
      const d = new Float32Array(meter.fftSize); meter.getFloatTimeDomainData(d);
      return Math.sqrt(d.reduce((a, v) => a + v * v, 0) / d.length);
    },
    meter: () => meter,
    // How loud the crowd and rain are set, used by tests.
    ambient: () => ({ crowd: crowd ? crowd.gain.value : 0, rain: rain ? rain.gain.value : 0 }),
    loaded: () => voice ? voice.layers.length : 0,
    state: () => ac ? ac.state : 'off'
  };
})(globalThis.G);
