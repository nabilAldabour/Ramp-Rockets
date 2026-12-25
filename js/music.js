// Original music, played live by a tiny sequencer on Web Audio. No audio files.
(function (G) {
  // A track: tempo, four chords (one bar each, as semitones from A2 = 110 Hz) and 16-step patterns.
  // In the patterns '.' is silent. bass and lead digits pick a note of the bar's chord (4 = the root an octave up).
  const TRACKS = {
    menu: {
      bpm: 92, volume: 0.42, chords: [[0, 3, 7, 10], [-4, 0, 3, 7], [3, 7, 10, 14], [-2, 2, 5, 9]],
      kick: 'x.......x.x.....', snare: '....x.......x...', hat: '..x...x...x...x.',
      bass: '0.......0.....2.', arp: '0.1.2.3.4.3.2.1.', lead: '................', pad: 1
    },
    drive: {
      bpm: 132, volume: 0.24, chords: [[-5, -2, 2, 7], [-9, -5, -2, 3], [-7, -3, 0, 5], [-10, -7, -3, 2]],
      kick: 'x...x...x...x...', snare: '....x.......x..x', hat: 'x.x.x.x.x.x.x.xx',
      bass: '..0...0...0..40.', arp: '................', lead: '0..2..4...3.2...', pad: 0.5
    },
    race: {
      bpm: 142, volume: 0.27, chords: [[-9, -5, -2, 3], [-2, 2, 5, 10], [-12, -9, -5, 0], [-4, 0, 3, 8]],
      kick: 'x...x...x...x...', snare: '....x.......x..x', hat: '.x.x.x.x.x.x.x.x',
      bass: '0.0.0.2.0.0.4.2.', arp: '0.2.4.2.0.2.4.5.', lead: '4..5.7..5.4..2..', pad: 0.5
    },
    // Traffic: night-drive synthwave
    traffic: {
      bpm: 118, volume: 0.25, chords: [[-7, -3, 0, 5], [-11, -7, -4, 1], [-4, 0, 3, 8], [-9, -5, -2, 3]],
      kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...xx',
      bass: '0.00.00.0.00.00.', arp: '0.2.4.2.0.2.4.2.', lead: '4.......5...3...', pad: 0.9
    },
    // City free roam: slow and laid back
    city: {
      bpm: 88, volume: 0.22, chords: [[-5, -1, 2, 6], [-10, -6, -3, 1], [-8, -5, -1, 3], [-3, 0, 4, 7]],
      kick: 'x.......x..x....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.',
      bass: '0...0..2....0.4.', arp: '..0...2...1...3.', lead: '................', pad: 1
    },
    // Lap races: tight and tense
    lap: {
      bpm: 150, volume: 0.24, chords: [[-12, -9, -5, 0], [-14, -10, -7, -2], [-16, -12, -9, -4], [-11, -7, -4, 1]],
      kick: 'x...x...x...x...', snare: '....x.......x...', hat: 'xxxxxxxxxxxxxxxx',
      bass: '0000000000002222', arp: '................', lead: '0.......2.......', pad: 0.6
    },
    boss: {
      bpm: 144, volume: 0.27, chords: [[-7, -4, 0, 5], [-11, -7, -4, 1], [-14, -11, -7, -2], [-12, -8, -5, 0]],
      kick: 'x..x..x.x..x..x.', snare: '....x.......x.xx', hat: 'xxx.xxx.xxx.xxx.',
      bass: '0.00.00.0.00.04.', arp: '0242024202420242', lead: '4.......3...2...', pad: 0.7
    }
  };
  const freq = n => 110 * Math.pow(2, n / 12);
  let bus = null, gain, echo, noise, current = null, step = 0, next = 0, on = true;

  function build(ac, out) {
    gain = ac.createGain(); gain.gain.value = 0; gain.connect(out);
    // a short tempo echo gives the melody some space
    echo = ac.createDelay(1);
    const back = ac.createGain(), soft = ac.createBiquadFilter();
    back.gain.value = 0.34; soft.type = 'lowpass'; soft.frequency.value = 2400;
    echo.connect(soft); soft.connect(back); back.connect(echo); soft.connect(gain);
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }

  // one synth note with a quick attack and exponential tail
  function note(ac, type, f, t, dur, vol, o) {
    o = o || {};
    const osc = ac.createOscillator(), g = ac.createGain();
    osc.type = type; osc.frequency.setValueAtTime(f, t); osc.detune.value = o.detune || 0;
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + dur * 0.7);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + (o.attack || 0.006));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let end = g;
    if (o.cut) {
      const f1 = ac.createBiquadFilter(); f1.type = 'lowpass'; f1.Q.value = o.q || 1;
      f1.frequency.setValueAtTime(o.cut, t); f1.frequency.exponentialRampToValueAtTime(o.cut * (o.close || 0.3), t + dur);
      g.connect(f1); end = f1;
    }
    osc.connect(g); end.connect(gain); if (o.echo) end.connect(echo);
    osc.start(t); osc.stop(t + dur + 0.03);
    osc.onended = () => end.disconnect();
  }
  function hiss(ac, type, f, t, dur, vol) {
    const src = ac.createBufferSource(), filter = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = noise; filter.type = type; filter.frequency.value = f;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter); filter.connect(g); g.connect(gain);
    src.start(t, Math.random() * 0.7); src.stop(t + dur + 0.02);
    src.onended = () => g.disconnect();
  }

  function playStep(ac, track, n, t) {
    const i = n % 16, bar = Math.floor(n / 16), chord = track.chords[bar % 4], sixteenth = 15 / track.bpm;
    const pick = c => { const k = +c; return freq(k === 4 ? chord[0] + 12 : chord[k]); };
    if (track.kick[i] === 'x') note(ac, 'sine', 150, t, 0.22, 0.9, { to: 45, attack: 0.002 });
    if (track.snare[i] === 'x') { hiss(ac, 'highpass', 1400, t, 0.16, 0.34); note(ac, 'triangle', 190, t, 0.1, 0.25, { to: 120 }); }
    if (track.hat[i] === 'x') hiss(ac, 'highpass', 7000, t, i % 4 === 2 ? 0.07 : 0.035, 0.16);
    if (track.bass[i] !== '.') note(ac, 'sawtooth', pick(track.bass[i]) / 2, t, sixteenth * 2.2, 0.34, { cut: 900, q: 6, close: 0.2 });
    if (track.arp[i] !== '.') note(ac, 'triangle', pick(track.arp[i]) * 4, t, sixteenth * 1.8, 0.1, { echo: true });
    // the melody rests every fourth bar, and answers an octave up in the second half of the phrase
    if (track.lead[i] !== '.' && bar % 4 !== 3) note(ac, 'square', pick(track.lead[i]) * (bar % 8 < 4 ? 2 : 4), t, sixteenth * 2.6, 0.085, { cut: 3200, close: 0.5, echo: true });
    if (i === 0 && track.pad) for (const k of chord) for (const detune of [-7, 7])
      note(ac, 'sawtooth', freq(k) * 2, t, sixteenth * 17, 0.028 * track.pad, { attack: 0.35, detune, cut: 1500, close: 0.7 });
  }

  G.Music = {
    TRACKS,
    setEnabled(v) { on = v; },
    // Call every frame. name: 'menu', 'drive', 'boss' or null for silence; level scales the volume.
    update(name, level) {
      const link = G.Audio.bus();
      if (!link) return;
      const ac = link.ac;
      if (!bus) { bus = link; build(ac, link.out); }
      const track = on && name ? TRACKS[name] : null;
      gain.gain.setTargetAtTime(track ? track.volume * (level === undefined ? 1 : level) : 0, ac.currentTime, 0.25);
      if (!track) { current = null; return; }
      if (name !== current) {
        current = name; step = 0; next = ac.currentTime + 0.08;
        echo.delayTime.setValueAtTime(45 / track.bpm, ac.currentTime);
      }
      if (next < ac.currentTime - 0.2) next = ac.currentTime + 0.05;   // after a pause, carry on from now
      // schedule a little ahead so a busy frame never makes the beat stumble
      let guard = 0;
      while (next < ac.currentTime + 0.18 && guard++ < 8) { playStep(ac, track, step++, next); next += 15 / track.bpm; }
    },
    get playing() { return current; }
  };
})(globalThis.G);
