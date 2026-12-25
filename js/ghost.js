// Recording a run, for the crash replay and for the ghost of your best jump.
// Pure logic, so it can be tested in node. (How the ghost car looks is up to game.js.)
(function (G) {
  const KEY = 'ramprockets.ghost.v1', RATE = 30;
  // frame fields, and how finely each is stored in a ghost: [name, steps per unit]
  const KEPT = [['s', 8], ['x', 100], ['y', 50], ['th', 400]];

  G.Recorder = class {
    constructor() { this.reset(); }
    reset() { this.frames = []; this.hits = []; this.crashAt = null; this.stopped = false; }
    // Call after every physics step.
    step(sim) {
      if (this.stopped) return;
      if (sim.state === 'done') this.stopped = true;
      else if (sim.time * RATE < this.frames.length) return;
      this.frames.push({ s: sim.s, x: sim.x, y: sim.y, th: sim.th, c0: sim.comp[0], c1: sim.comp[1] });
    }
    // Remembers when things were hit, so a replay can show it again.
    note(sim, e) {
      if (e.type === 'crash' && this.crashAt === null) this.crashAt = sim.time;
      if (e.type === 'coin' || e.type === 'smash') this.hits.push({ t: sim.time, i: sim.objects.indexOf(e.obj), speed: e.speed || 0, x: sim.x });
    }
    get length() { return this.frames.length / RATE; }
    at(time) { return between(this.frames, time * RATE); }
  };

  // the frame at (fractional) position p, blended from its neighbours
  function between(frames, p) {
    const last = frames.length - 1, i = Math.max(0, Math.min(last, Math.floor(p))), j = Math.min(last, i + 1);
    const k = Math.max(0, Math.min(1, p - i)), a = frames[i], b = frames[j], out = {};
    for (const key in a) out[key] = a[key] + (b[key] - a[key]) * k;
    return out;
  }

  const clamp16 = v => Math.max(-32767, Math.min(32767, Math.round(v)));
  // every second frame, as 16 bit numbers in base64
  function pack(frames) {
    const n = Math.ceil(frames.length / 2), data = new Int16Array(n * KEPT.length);
    for (let i = 0; i < n; i++) KEPT.forEach(([k, q], j) => { data[i * KEPT.length + j] = clamp16(frames[i * 2][k] * q); });
    const bytes = new Uint8Array(data.buffer);
    let text = '';
    for (let i = 0; i < bytes.length; i++) text += String.fromCharCode(bytes[i]);
    return btoa(text);
  }
  function unpack(text) {
    const raw = atob(text), bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    const data = new Int16Array(bytes.buffer, 0, Math.floor(bytes.length / 2)), frames = [];
    for (let i = 0; i + KEPT.length <= data.length; i += KEPT.length)
      frames.push(Object.fromEntries(KEPT.map(([k, q], j) => [k, data[i + j] / q])));
    return frames;
  }

  let all = null;
  const read = () => {
    if (all) return all;
    try { all = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { all = {}; }
    if (typeof all !== 'object') all = {};
    return all;
  };

  G.Ghost = {
    // The best recorded run of a level: {distance, car, length (s), at(time)} or null.
    get(level) {
      const g = read()[level];
      if (!g || !Number.isFinite(g.d) || typeof g.f !== 'string') return null;
      let frames;
      try { frames = unpack(g.f); } catch (e) { return null; }
      if (frames.length < 2) return null;
      const rate = RATE / 2;
      return { distance: g.d, car: g.car, length: (frames.length - 1) / rate, at: t => between(frames, t * rate) };
    },
    // Keeps this run if it went further than the one already stored.
    offer(level, car, distance, recorder) {
      const old = read()[level];
      if (recorder.frames.length < 4 || (old && old.d >= distance)) return false;
      all[level] = { d: Math.floor(distance), car, f: pack(recorder.frames) };
      try { localStorage.setItem(KEY, JSON.stringify(all)); } catch (e) { /* storage full or blocked: kept until reload */ }
      return true;
    },
    clear() { all = null; }
  };
})(globalThis.G = globalThis.G || {});
