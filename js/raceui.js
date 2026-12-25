// Race screens: the hub, setup pages, the in-race HUD with its touch controls, and the results.
(function (G) {
  const $ = id => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const fmt = t => { if (!(t > 0)) return '--:--.---'; const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(3); };
  const hex = n => '#' + (n >>> 0).toString(16).padStart(6, '0');
  const coin = n => `<span class="coin"></span>${n}`;
  const CCS = [['easy', '50cc', 'Relaxed rivals'], ['normal', '100cc', 'A fair fight'], ['hard', '150cc', 'Fast and fierce']];
  const mapCache = new Map();
  const trackOf = id => { if (!mapCache.has(id)) mapCache.set(id, new G.RaceTrack(G.raceTrack(id))); return mapCache.get(id); };

  let env, save, S, root, hud, ctl, race = null, cupRun = null, careerRun = null, last = {}, mini = null, miniBase = null, lastMini = 0;

  // draws a lap as a thick line into a canvas; returns the transform so dots can be placed on it
  function drawMap(canvas, tr, opt) {
    const W = canvas.width, H = canvas.height, x = canvas.getContext('2d'), pad = opt.pad || 8;
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < tr.N; i++) { x0 = Math.min(x0, tr.px[i]); x1 = Math.max(x1, tr.px[i]); z0 = Math.min(z0, tr.pz[i]); z1 = Math.max(z1, tr.pz[i]); }
    const sc = Math.min((W - pad * 2) / (x1 - x0), (H - pad * 2) / (z1 - z0)), ox = (W - (x1 - x0) * sc) / 2 - x0 * sc, oy = (H - (z1 - z0) * sc) / 2 - z0 * sc;
    const P = i => [tr.px[i % tr.N] * sc + ox, tr.pz[i % tr.N] * sc + oy];
    x.clearRect(0, 0, W, H); x.lineJoin = x.lineCap = 'round';
    const path = () => { x.beginPath(); for (let i = 0; i <= tr.N; i += 2) { const p = P(i); i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]); } x.closePath(); };
    path(); x.strokeStyle = 'rgba(0,0,0,.55)'; x.lineWidth = opt.w + 4; x.stroke();
    path(); x.strokeStyle = opt.color || '#e8eefc'; x.lineWidth = opt.w; x.stroke();
    // gaps in colour
    x.strokeStyle = '#38d9ff'; x.lineWidth = opt.w;
    for (const g of tr.gaps) { x.beginPath(); for (let i = g.a; i <= g.b; i += 1) { const p = P(i); i === g.a ? x.moveTo(p[0], p[1]) : x.lineTo(p[0], p[1]); } x.stroke(); }
    const s = P(0); x.fillStyle = '#fff'; x.beginPath(); x.arc(s[0], s[1], opt.w * 0.8, 0, 7); x.fill();
    return { sc, ox, oy };
  }


  // ---------- scenic pictures: one colour world per circuit ----------
  const WORLD = {
    stadium: { sky: ['#2f8fe6', '#bfe6ff'], sun: [0.78, 0.26, 0.09, '#fff6c8'], far: '#6c8fb8', near: '#3a5f86', ground: ['#4fae45', '#2b7a2e'], shape: 'stands', accent: '#ffd23f' },
    desert: { sky: ['#e8742a', '#ffd9a0'], sun: [0.25, 0.3, 0.11, '#fff0b8'], far: '#b5532a', near: '#8d3a1c', ground: ['#e9b36a', '#c07a3a'], shape: 'mesa', accent: '#ff7a2e' },
    arctic: { sky: ['#5aa9e8', '#e9f6ff'], sun: [0.7, 0.3, 0.07, '#ffffff'], far: '#a9cde8', near: '#e8f4ff', ground: ['#f4fbff', '#bcd9ee'], shape: 'pines', accent: '#38d9ff' },
    city: { sky: ['#1a0f4a', '#d6389a'], sun: [0.5, 0.42, 0.14, '#ffb0e0'], far: '#2a1860', near: '#0d0a2c', ground: ['#2b2060', '#120c34'], shape: 'towers', accent: '#ff3fb4', stars: 1 },
    industrial: { sky: ['#6a7480', '#e6d9a8'], sun: [0.3, 0.34, 0.08, '#fff2c0'], far: '#59626e', near: '#363c46', ground: ['#8a8f96', '#5a5f66'], shape: 'stacks', accent: '#f2c014' },
    jungle: { sky: ['#1f7a52', '#c7f0a8'], sun: [0.72, 0.24, 0.08, '#fffbc8'], far: '#2a6b3a', near: '#0f3f24', ground: ['#4a8f2a', '#2a5a1a'], shape: 'palms', accent: '#8be04a' },
    volcano: { sky: ['#2a0a0a', '#ff6a1f'], sun: [0.5, 0.5, 0.16, '#ffb040'], far: '#3a1410', near: '#1a0a08', ground: ['#4a1a10', '#220a06'], shape: 'cones', accent: '#ff5a1a', glow: 1 },
    moon: { sky: ['#02030a', '#1a2448'], sun: [0.78, 0.22, 0.1, '#cfe6ff'], far: '#58607a', near: '#2c3144', ground: ['#9097a8', '#5a6074'], shape: 'craters', accent: '#35e0ff', stars: 1 },
    coast: { sky: ['#2a9ad8', '#f6f0d4'], sun: [0.25, 0.28, 0.1, '#fff8d0'], far: '#2a82b8', near: '#1a5f90', ground: ['#e6d29a', '#4aaed0'], shape: 'sea', accent: '#ffffff' },
    crystal: { sky: ['#3a1670', '#ff8ad8'], sun: [0.5, 0.36, 0.12, '#ffe0ff'], far: '#7a3cc0', near: '#4a1c88', ground: ['#a85ad8', '#5a2a98'], shape: 'crystals', accent: '#c264ff', stars: 1 }
  };
  const rng = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  function scenic(canvas, theme, o) {
    o = o || {};
    const w = WORLD[theme] || WORLD.stadium, W = canvas.width, H = canvas.height, x = canvas.getContext('2d'), r = rng(7 + theme.length * 31 + (o.seed || 0));
    const hz = H * 0.62;
    let g = x.createLinearGradient(0, 0, 0, hz); g.addColorStop(0, w.sky[0]); g.addColorStop(1, w.sky[1]); x.fillStyle = g; x.fillRect(0, 0, W, H);
    if (w.stars) { x.fillStyle = '#fff'; for (let i = 0; i < W / 5; i++) { x.globalAlpha = 0.3 + r() * 0.7; x.fillRect(r() * W, r() * hz * 0.8, 1.5, 1.5); } x.globalAlpha = 1; }
    const sx = w.sun[0] * W, sy = w.sun[1] * H + (w.glow ? 0.1 * H : 0), sr = w.sun[2] * H * 1.7;
    g = x.createRadialGradient(sx, sy, 0, sx, sy, sr * 3); g.addColorStop(0, w.sun[3]); g.addColorStop(0.18, w.sun[3] + 'cc'); g.addColorStop(1, w.sun[3] + '00'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.fillStyle = w.sun[3]; x.beginPath(); x.arc(sx, sy, sr * 0.45, 0, 7); x.fill();
    const layer = (col, base, amp, f) => { x.fillStyle = col; x.beginPath(); x.moveTo(0, hz + 2); for (let i = 0; i <= 40; i++) { const t = i / 40; x.lineTo(t * W, base - f(t, i) * amp); } x.lineTo(W, hz + 2); x.closePath(); x.fill(); };
    const shapes = {
      stands: [(t, i) => 0.5 + 0.2 * Math.sin(t * 9) + (i % 4 < 2 ? 0.25 : 0), (t, i) => 0.25 + (i % 6 < 3 ? 0.2 : 0.05)],
      mesa: [(t, i) => { const q = (t * 4) % 1; return q < 0.15 || q > 0.85 ? 0.1 : 0.75 + 0.1 * Math.sin(i); }, (t) => 0.2 + 0.35 * Math.abs(Math.sin(t * 6.3))],
      pines: [(t) => 0.45 + 0.25 * Math.sin(t * 7), (t, i) => 0.25 + (i % 2 ? 0.45 : 0.1)],
      towers: [(t, i) => 0.2 + ((i * 37) % 11) / 11 * 0.8, (t, i) => 0.1 + ((i * 53) % 7) / 7 * 0.7],
      stacks: [(t, i) => (i % 5 === 2 ? 1 : 0.25 + ((i * 17) % 5) / 12), (t, i) => 0.1 + ((i * 29) % 4) / 7],
      palms: [(t) => 0.4 + 0.25 * Math.sin(t * 8) + 0.1 * Math.sin(t * 21), (t, i) => 0.3 + (i % 3 === 0 ? 0.55 : 0.05)],
      cones: [(t) => Math.pow(Math.abs(Math.sin(t * 3.4)), 0.7) * 1.1, (t) => 0.15 + 0.2 * Math.abs(Math.sin(t * 9))],
      craters: [(t) => 0.3 + 0.35 * Math.abs(Math.sin(t * 4.4)), (t) => 0.1 + 0.1 * Math.sin(t * 13)],
      sea: [(t) => 0.12 + 0.06 * Math.sin(t * 8), (t) => 0.5 * Math.pow(Math.max(0, Math.sin(t * 5 + 1)), 3)],
      crystals: [(t, i) => 0.2 + ((i * 41) % 9) / 9 * 0.9, (t, i) => 0.1 + ((i * 23) % 6) / 6 * 0.6]
    }[w.shape];
    layer(w.far, hz - 2, H * 0.34, shapes[0]);
    if (w.shape === 'towers') { x.fillStyle = w.accent; for (let i = 0; i < 90; i++) { x.globalAlpha = r() * 0.8; x.fillRect(r() * W, hz - r() * H * 0.3, 2, 2); } x.globalAlpha = 1; }
    layer(w.near, hz + 2, H * 0.22, shapes[1]);
    g = x.createLinearGradient(0, hz, 0, H); g.addColorStop(0, w.ground[0]); g.addColorStop(1, w.ground[1]); x.fillStyle = g; x.fillRect(0, hz, W, H - hz);
    if (w.shape === 'sea') { g = x.createLinearGradient(0, hz, 0, hz + (H - hz) * 0.5); g.addColorStop(0, '#3ec2e8'); g.addColorStop(1, '#2a82b8'); x.fillStyle = g; x.fillRect(0, hz, W, (H - hz) * 0.5); }
    if (w.glow) { g = x.createLinearGradient(0, hz, 0, H); g.addColorStop(0, '#ff6a1f88'); g.addColorStop(1, '#ff6a1f00'); x.fillStyle = g; x.fillRect(0, hz, W, H - hz); }
    // road in perspective, with the accent colour on the kerbs
    const rw0 = W * 0.06, rw1 = W * 0.5, cx = W * (o.road || 0.5);
    for (const [k, c] of [[1.22, w.accent], [1, '#2b2f3a']]) { x.fillStyle = c; x.beginPath(); x.moveTo(cx - rw0 * k, hz); x.lineTo(cx + rw0 * k, hz); x.lineTo(cx + rw1 * k, H); x.lineTo(cx - rw1 * k, H); x.closePath(); x.fill(); }
    x.strokeStyle = '#ffffffcc'; x.lineWidth = Math.max(1.5, W / 90); x.setLineDash([H * 0.07, H * 0.06]); x.beginPath(); x.moveTo(cx, hz); x.lineTo(cx, H); x.stroke(); x.setLineDash([]);
    g = x.createLinearGradient(0, hz - 6, 0, hz + 10); g.addColorStop(0, w.sky[1] + '00'); g.addColorStop(0.5, w.sky[1] + '66'); g.addColorStop(1, w.sky[1] + '00'); x.fillStyle = g; x.fillRect(0, hz - 6, W, 16);   // haze at the horizon
    return w;
  }
  const accentOf = id => (WORLD[G.raceTrack(id).theme] || WORLD.stadium).accent;

  function ownedCars() { return G.ownedCars(save); }
  function carBars(id) {
    const up = G.Save.car(save, id).upgrades, k = G.kartStats(id, up, 'hard');
    if (!carBars.max) {
      const m = { speed: 0, accel: 0, turn: 0, glide: 0 };
      for (const c of G.CARS) { const q = G.kartStats(c.id, { engine: 5, turbo: 5, wheels: 5, suspension: 5, weight: 5, air: 5 }, 'hard'); m.speed = Math.max(m.speed, q.top); m.accel = Math.max(m.accel, q.accel); m.turn = Math.max(m.turn, q.turn); m.glide = Math.max(m.glide, 1 / q.sink); }
      carBars.max = m;
    }
    const m = carBars.max, rows = [['Speed', k.top / m.speed], ['Pickup', k.accel / m.accel], ['Handling', k.turn / m.turn], ['Glide', (1 / k.sink) / m.glide]];
    return rows.map(([l, v]) => `<span class="bar"><s>${l}</s><i><u style="width:${Math.round(clamp(v, 0.08, 1) * 100)}%"></u></i></span>`).join('');
  }

  // ---------- daily challenges and the login streak ----------
  // add(res, R) says how much a finished race counts toward the challenge
  const CHALLENGES = [
    { id: 'win', text: 'Win a race', goal: 1, reward: 300, add: (res, R) => res.player.place === 1 && R.mode !== 'time' ? 1 : 0 },
    { id: 'podium', text: 'Finish on the podium twice', goal: 2, reward: 250, add: (res, R) => res.player.place <= 3 && R.mode !== 'time' ? 1 : 0 },
    { id: 'near', text: 'Get 8 near misses', goal: 8, reward: 200, add: res => res.stats.near },
    { id: 'overtake', text: 'Overtake 15 racers', goal: 15, reward: 200, add: res => res.stats.overtakes },
    { id: 'items', text: 'Use 10 gadgets', goal: 10, reward: 200, add: res => res.stats.items },
    { id: 'boosts', text: 'Fire 12 drift boosts', goal: 12, reward: 250, add: res => res.stats.boosts },
    { id: 'glides', text: 'Glide over 5 cliffs', goal: 5, reward: 200, add: res => res.stats.glides },
    { id: 'lap', text: 'Finish a Lap Race in the top 3', goal: 1, reward: 300, add: (res, R) => R.mode === 'lap' && res.player.place <= 3 ? 1 : 0 },
    { id: 'hard', text: 'Finish a 150cc race', goal: 1, reward: 250, add: res => res.cc === 'hard' && res.player.finished ? 1 : 0 },
    { id: 'races', text: 'Play 3 races', goal: 3, reward: 150, add: () => 1 },
    { id: 'night', text: 'Race on a night circuit', goal: 1, reward: 150, add: res => res.night ? 1 : 0 },
    { id: 'cup', text: 'Finish a Grand Prix cup', goal: 1, reward: 400, add: (res, R, cupLast) => cupLast ? 1 : 0 }
  ].map(c => Object.assign({ kind: 'race' }, c)).concat([
    // Ramp Rush: ev = { distance, won }
    { kind: 'ramp', id: 'rampwin', text: 'Clear a Ramp Rush level', goal: 1, reward: 250, add: ev => ev.won ? 1 : 0 },
    { kind: 'ramp', id: 'ramp300', text: 'Fly 300 m in one Ramp Rush run', goal: 1, reward: 200, add: ev => ev.distance >= 300 ? 1 : 0 },
    { kind: 'ramp', id: 'ramps', text: 'Play 5 Ramp Rush runs', goal: 5, reward: 150, add: () => 1 },
    { kind: 'ramp', id: 'rampkm', text: 'Fly 1,500 m in total in Ramp Rush', goal: 1500, reward: 200, add: ev => Math.round(ev.distance) },
    // Traffic: ev = { score, near }
    { kind: 'traffic', id: 'tfscore', text: 'Score 15,000 in one Traffic run', goal: 1, reward: 250, add: ev => ev.score >= 15000 ? 1 : 0 },
    { kind: 'traffic', id: 'tfnear', text: 'Get 25 near misses in Traffic', goal: 25, reward: 200, add: ev => ev.near },
    { kind: 'traffic', id: 'tfruns', text: 'Play 2 Traffic runs', goal: 2, reward: 150, add: () => 1 }
  ]);
  const STREAK = [100, 150, 200, 250, 350, 500, 1000];
  const dayKey = t => { const d = new Date(t); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
  function daily() {
    const R = save.race, today = dayKey(Date.now());
    if (!R.daily || R.daily.day !== today || R.daily.v !== 2) {
      // one challenge from each part of the game: Ramp Rush, Grand Prix and Traffic
      let h = 7; for (const ch of today) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
      const ids = ['ramp', 'race', 'traffic'].map(kind => { const pool = CHALLENGES.filter(c => c.kind === kind); h = (h * 1103515245 + 12345) >>> 0; return pool[h % pool.length].id; });
      const old = R.daily || {}, same = old.day === today;
      R.daily = { v: 2, day: today, ids, prog: Object.fromEntries(ids.map(id => [id, same && old.prog && old.prog[id] || 0])), done: same ? (old.done || []).filter(id => ids.includes(id)) : [], loginDay: old.loginDay || '', streak: old.streak || 0 };
    }
    return R.daily;
  }
  function loginPending() { return daily().loginDay !== dayKey(Date.now()); }
  function claimLogin() {
    const D = daily(), today = dayKey(Date.now()); if (D.loginDay === today) return null;
    D.streak = D.loginDay === dayKey(Date.now() - 864e5) ? D.streak % 7 + 1 : 1; D.loginDay = today;
    let coins = STREAK[D.streak - 1], gift = '';
    if (D.streak === 7) {                    // the seventh day also hands over a chute you do not have yet
      const free = G.RaceChutes.list.filter(c => !save.race.chutes.includes(c.id));
      if (free.length) { const c = free[(Math.random() * free.length) | 0]; save.race.chutes.push(c.id); gift = c.name; }
    }
    save.coins += coins; env.write();
    return { coins, gift, day: D.streak };
  }
  // counts a finished race toward today's challenges; returns the ones just completed
  function progress(res, cupLast, kind) {
    const D = daily(), R = save.race, fresh = [];
    for (const id of D.ids) {
      const c = CHALLENGES.find(q => q.id === id); if (!c || D.done.includes(id) || c.kind !== (kind || 'race')) continue;
      D.prog[id] = Math.min(c.goal, (D.prog[id] || 0) + (c.add(res, R, cupLast) || 0));
      if (D.prog[id] >= c.goal) { D.done.push(id); save.coins += c.reward; fresh.push(c); }
    }
    if (fresh.length && D.done.length === D.ids.length) { save.coins += 300; fresh.push({ text: 'All three done, bonus', reward: 300 }); }
    if (fresh.length) dailyBadge();
    return fresh;
  }
  const KIND = { ramp: 'Ramp Rush', race: 'Grand Prix', traffic: 'Traffic' };
  function dailyHtml() {
    const D = daily();
    const rows = D.ids.map(id => { const c = CHALLENGES.find(q => q.id === id), n = D.prog[id] || 0, ok = D.done.includes(id);
      return `<li class="${ok ? 'ok' : ''}"><span class="t"><small class="k ${c.kind}">${KIND[c.kind]}</small><b>${c.text}</b><i class="bar"><i style="width:${Math.round(n / c.goal * 100)}%"></i></i></span><em>${ok ? '✓' : coin(c.reward)}</em></li>`; }).join('');
    const days = STREAK.map((c, i) => `<i class="${i < (D.loginDay === dayKey(Date.now()) ? D.streak : D.loginDay === dayKey(Date.now() - 864e5) ? D.streak % 7 : 0) ? 'got' : ''}${i === 6 ? ' big' : ''}"><small>Day ${i + 1}</small>${c}</i>`).join('');
    return `<div class="rc-daily"><div class="rc-dh"><b>Today's challenges</b><span>New ones every day · all three +300</span></div><ul>${rows}</ul>
      <div class="rc-dh"><b>Daily streak</b><span>Play every day. Day 7 adds a free glider chute</span></div><div class="rc-streak">${days}</div></div>`;
  }
  // ---------- Traffic: pick a mode first, in a popup ----------
  function trafficPick(done) {
    const old = document.getElementById('tf-pop'); if (old) old.remove();
    const TM = [['attack', 'Time attack', 'Three minutes. Near misses build a multiplier up to x10, crashes cost a quarter of your score.', '\u23f1'],
      ['check', 'Checkpoint rush', 'Start with 45 seconds. Every gate adds time, crashes take 4 seconds away.', '\u2691'],
      ['free', 'Free roam', 'Doha and Lusail at real size. No clock: start in a garage on the Corniche and cruise, chase or explore.', '\u2302']];
    const el = document.createElement('div'); el.className = 'rc-pop tf-pop'; el.id = 'tf-pop';
    el.innerHTML = `<div class="rc-popcard tf-popcard" role="dialog" aria-modal="true" aria-labelledby="tfp-h">
      <div class="dp-top"><h3 id="tfp-h">Traffic: choose a mode</h3><button class="icon-btn dp-x" data-t="close" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg></button></div>
      ${TM.map(([id, n, d, ic]) => `<button class="tf-mode tfp-${id}" data-t="${id}"><i aria-hidden="true">${ic}</i><span><b>${n}</b><span>${d}</span></span></button>`).join('')}</div>`;
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-t]');
      if (!b) { if (e.target === el) el.remove(); return; }
      G.Audio.play('click'); el.remove();
      if (b.dataset.t !== 'close') done(b.dataset.t);
    });
    (document.getElementById('app') || document.body).append(el);
    const first = el.querySelector('.tf-mode'); if (first && G.pc) first.focus();
  }
  // ---------- the daily popup, opened from the calendar button on every screen ----------
  function dailyBadge() {
    const due = loginPending(), D = daily(), left = D.ids.length - D.done.length;
    for (const b of document.querySelectorAll('.btn-daily')) { b.classList.toggle('due', due); b.dataset.left = left; }
  }
  function openDaily() {
    closeDaily();
    const D = daily(), due = loginPending(), next = D.loginDay === dayKey(Date.now() - 864e5) ? D.streak % 7 + 1 : 1;
    const el = document.createElement('div'); el.className = 'rc-pop daily-pop'; el.id = 'daily-pop';
    el.innerHTML = `<div class="rc-popcard daily-card" role="dialog" aria-modal="true" aria-labelledby="daily-h">
      <div class="dp-top"><h3 id="daily-h">Daily</h3><button class="icon-btn dp-x" data-d="close" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg></button></div>
      ${due ? `<div class="dp-claim"><span><b>Day ${next} reward</b>${next === 7 ? '<small>+ a free glider chute</small>' : '<small>Come back tomorrow for more</small>'}</span><span class="rc-popcoin">${coin(STREAK[next - 1])}</span><button class="btn primary" data-d="collect"><span>Collect</span></button></div>` : ''}
      ${dailyHtml()}</div>`;
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-d]');
      if (!b) { if (e.target === el) closeDaily(); return; }
      if (b.dataset.d === 'close') { closeDaily(); return; }
      if (b.dataset.d === 'collect') {
        const got = claimLogin();
        if (got) { G.Audio.play('buy'); env.toast('+' + got.coins + ' coins' + (got.gift ? ' and ' + got.gift : ''), 'gold'); env.coinsChanged && env.coinsChanged(); }
        openDaily(); dailyBadge();
      }
    });
    (document.getElementById('app') || document.body).append(el);
  }
  function closeDaily() { const p = document.getElementById('daily-pop'); if (p) p.remove(); }



  // ---------- Lap Race garage and tuning ----------
  const TN = () => G.Tuning;
  const lapLike = () => save.race.mode === 'lap' || save.race.mode === 'traffic';
  const clsBadge = (pi) => { const c = TN().classOf(pi); return `<span class="pi" style="--k:${TN().CLASS_COLOR[c]}"><i>${c}</i><b>${pi}</b></span>`; };
  const lapOwned = () => TN().cars().filter(c => TN().owned(save, c.id));
  function lapCar() { const R = save.race, own = lapOwned(); if (!own.some(c => c.id === R.lapCar)) R.lapCar = own[0] ? own[0].id : ''; return R.lapCar; }
  const RATING = [['speed', 'Speed'], ['handling', 'Handling'], ['accel', 'Acceleration'], ['launch', 'Launch'], ['braking', 'Braking']];
  function ratingBars(p, q) {
    return RATING.map(([k, n]) => { const a = p.r[k], b = q ? q.r[k] : a, d = b - a;
      return `<div class="rt"><s>${n}</s><i><u style="width:${Math.min(a, b) * 10}%"></u>${d > 0.05 ? `<u class="up" style="left:${a * 10}%;width:${d * 10}%"></u>` : d < -0.05 ? `<u class="dn" style="left:${b * 10}%;width:${-d * 10}%"></u>` : ''}</i><b>${b.toFixed(1)}</b></div>`; }).join('');
  }
  // a damaged car: how bad, and a button to fix it
  function repairRow(id) {
    const lv = G.Damage.level(save, id); if (!lv) return '';
    const cost = G.Damage.repairCost(lv), car = G.car(id);
    return `<button class="rc-row repair" data-act="repair" data-v="${id}"><span class="rc-rtext"><b>${car ? car.name : 'Car'} is damaged: ${Math.round(lv * 100)}%</b><small>Dents cost a little top speed. Repair for ${cost} coins</small></span><span class="rc-buy"><span class="coin"></span>${cost}</span></button>`;
  }
  function lapCarsPage() {
    const T = TN(), R = save.race, cur = lapCar();
    const row = c => {
      const own = T.owned(save, c.id), p = T.perf(c.id, own ? T.fitted(save, c.id) : {});
      return `<button class="rc-item car lapcar ${cur === c.id && own ? 'on' : ''} ${own ? '' : 'locked'}" data-act="${own ? 'lapcar' : 'buylap'}" data-v="${c.id}"><canvas data-car="${c.id}"></canvas>
        <span class="rc-rtext"><b>${c.name}</b><span>${c.engine || ''} · ${p.fig.hp} hp · ${p.fig.kg} kg · ${p.fig.drive}</span>${own ? `<small>${Object.keys(T.fitted(save, c.id)).length} parts fitted</small>` : `<em class="rc-price ${save.coins < c.price ? 'poor' : ''}">${coin(c.price)}</em>`}</span>${clsBadge(p.pi)}</button>`;
    };
    const own = T.cars().filter(c => T.owned(save, c.id)), shop = T.cars().filter(c => !T.owned(save, c.id));
    return `${repairRow(cur)}<div class="rc-sec"><h3>Lap garage</h3><p class="rc-note">Road and track cars built for real racing. Rivals are tuned to your car's performance index.</p></div>
      <div class="rc-list">${own.map(row).join('')}</div>${shop.length ? `<div class="rc-sec"><h3>Dealership</h3></div><div class="rc-list">${shop.map(row).join('')}</div>` : ''}`;
  }
  function tunePage() {
    const T = TN(), id = lapCar(), car = G.car(id), fit = T.fitted(save, id), p = T.perf(id, fit);
    let q = null, sel = S.tsel && T.PARTS[S.tsel.pid] ? S.tsel : null;
    if (sel) { const f2 = Object.assign({}, fit); if (sel.tier) f2[sel.pid] = sel.tier; else delete f2[sel.pid]; q = T.perf(id, f2); }
    const shown = q || p;
    const head = `<div class="tn-head"><div class="tn-name"><small>${car.engine || ''} · ${shown.fig.drive}</small><b>${car.name}</b></div>${q && q.pi !== p.pi ? `<span class="tn-delta">${clsBadge(p.pi)}<em>→</em>${clsBadge(q.pi)}</span>` : clsBadge(p.pi)}</div>
      <div class="tn-figs"><span><b>${shown.fig.hp}</b>hp</span><span><b>${shown.fig.kg}</b>kg</span><span><b>${(shown.fig.hp / shown.fig.kg * 1000 / 1.36).toFixed(0)}</b>W/kg</span><span><b>${Math.round(shown.st.top * 3.6 * 1.9)}</b>km/h</span></div>
      <div class="tn-rt">${ratingBars(p, q)}</div>`;
    if (!S.tcat) {
      const secs = T.SECTIONS.map(s => { const n = s.parts.filter(pt => fit[pt.id]).length;
        return `<button class="rc-row tn-sec" data-act="tcat" data-v="${s.id}"><span class="rc-rtext"><b>${s.name}</b><span>${s.note}</span></span><em class="tn-count">${n ? n + ' / ' + s.parts.length : 'Stock'}</em><i class="rc-go">›</i></button>`; }).join('');
      return `${head}<div class="rc-sec"><h3>Upgrades</h3></div><div class="rc-list">${secs}</div>
        <button class="btn primary big rc-start" data-act="goon"><span>${save.race.mode === 'traffic' ? 'Back to highway' : 'Start race'}</span></button>`;
    }
    const sec = T.SECTIONS.find(s => s.id === S.tcat);
    const parts = sec.parts.map(pt => {
      const cur = fit[pt.id] || 0, pick = sel && sel.pid === pt.id ? sel.tier : -1;
      const tiers = pt.tiers.map((t, i) => { const own = T.hasTier(save, id, pt.id, i), needs = t[2].needs && !fit[t[2].needs];
        return `<button class="tn-tier ${i === cur ? 'fit' : ''} ${i === pick ? 'pick' : ''}" data-act="tier" data-v="${pt.id}:${i}" ${needs ? 'disabled' : ''}><b>${t[0]}</b><small>${i === cur ? 'Fitted' : own ? 'Owned' : coin(t[1])}</small></button>`; }).join('');
      let action = '';
      if (pick >= 0 && pick !== cur) { const own = T.hasTier(save, id, pt.id, pick), price = pt.tiers[pick][1], dpi = q ? q.pi - p.pi : 0, dtxt = `<small>PI ${dpi >= 0 ? '+' : ''}${dpi}</small>`;
        action = `<button class="btn ${own || save.coins >= price ? 'primary' : ''} tn-fit" data-act="fitpart" ${!own && save.coins < price ? 'disabled' : ''}><span>${own ? (pick ? 'Fit part' : 'Back to stock') : save.coins >= price ? 'Buy and fit · ' + price : 'Not enough coins'}</span>${dtxt}</button>`; }
      return `<div class="tn-part ${pick >= 0 ? 'open' : ''}"><div class="tn-ph"><b>${pt.name}</b><span>${pt.note}</span></div><div class="tn-tiers">${tiers}</div>${action}</div>`;
    }).join('');
    return `${head}<div class="rc-sec"><h3>${sec.name}</h3><p class="rc-note">Tap a part to preview it. The bars and the PI show the change before you buy.</p></div><div class="tn-parts">${parts}</div>`;
  }

  // asks before spending coins on a car
  function confirmBuy(c, ok) {
    const old = $('rc-pop'); if (old) old.remove();
    const poor = save.coins < c.price, pi = c.lap ? TN().perf(c.id, {}).pi : 0;
    const el = document.createElement('div'); el.className = 'rc-pop buy'; el.id = 'rc-pop';
    el.innerHTML = `<div class="rc-popcard"><h3>Buy this car?</h3><p class="buyname">${c.name}</p>${c.lap ? `<p>${c.engine} · ${c.hp} hp · ${c.drive}</p><div class="buypi">${clsBadge(pi)}</div>` : `<p>${c.trait || ''}</p>`}
      <div class="rc-popcoin">${coin(c.price)}</div><p>${poor ? 'You need ' + (c.price - save.coins) + ' more coins.' : 'You will have ' + (save.coins - c.price) + ' coins left.'}</p>
      <div class="popbtns"><button class="btn" data-act="cancelbuy"><span>Cancel</span></button><button class="btn primary" data-act="${ok}" data-v="${c.id}" ${poor ? 'disabled' : ''}><span>Buy</span></button></div></div>`;
    el.addEventListener('click', e => { if (e.target === el) onTap({ target: el.querySelector('[data-act=cancelbuy]') }); else onTap(e); });
    $('race').appendChild(el);
  }

  // steering method and wheel rotation, shown on the race and traffic setup pages
  const STEERS = [['stick', 'Joystick'], ['arrows', 'Arrows'], ['wheel', 'Wheel']], DEGS = [180, 360, 540, 720, 900];
  function controlsHtml() {
    const R = save.race, s = R.steer || 'stick', d = R.wheelDeg || 540;
    return `<div class="rc-sec touch-only"><h3>Steering</h3><div class="rc-seg">${STEERS.map(([id, n]) => `<button data-act="steer" data-v="${id}" class="${s === id ? 'on' : ''}"><b>${n}</b></button>`).join('')}</div>
      ${s === 'wheel' ? `<p class="rc-note">Wheel rotation, lock to lock</p><div class="rc-seg">${DEGS.map(v => `<button data-act="wdeg" data-v="${v}" class="${d === v ? 'on' : ''}"><b>${v}°</b></button>`).join('')}</div>` : ''}</div>`;
  }

  // ---------- pages ----------
  const MODE_ICON = { gp: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3M12 14v4M8 20h8"/></svg>`, single: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4"/><path d="M5 4h13l-2 4 2 4H5"/></svg>`, time: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 13V9M10 2h4M19 6l1.5-1.5"/></svg>`, elim: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/></svg>`};
  const flow = {
    next: { mode: () => save.race.mode === 'time' ? 'tracks' : 'engine', engine: () => G.RACE_MODES[save.race.mode].cup ? 'cups' : 'tracks', tracks: () => 'cars', cups: () => 'cars', cars: () => 'upgrade', upgrade: () => 'chutes' },
    prev: { tfcars: () => 'traffic', tfready: () => 'tfcars', career: () => 'hub', mode: () => 'hub', engine: () => save.race.mode === 'lap' ? 'hub' : 'mode', tracks: () => save.race.mode === 'time' ? 'mode' : 'engine', cups: () => 'engine', cars: () => S.career && save.race.mode === 'lap' ? 'career' : save.race.mode === 'traffic' ? 'traffic' : G.RACE_MODES[save.race.mode].cup ? 'cups' : 'tracks', upgrade: () => 'cars', chutes: () => 'upgrade', traffic: () => 'hub' }
  };
  const CC_IC = Object.values({ easy: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 17a8 8 0 1 1 16 0"/><path d="M6 15v2"/></svg>`, normal: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 17a8 8 0 1 1 16 0"/><path d="M6 15v2"/><path d="M10 13v4"/></svg>`, hard: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 17a8 8 0 1 1 16 0"/><path d="M6 15v2"/><path d="M10 13v4"/><path d="M14 11v6"/></svg>` });
  const pages = {
    mode() {
      const R = save.race;
      return `<div class="rc-sec"><h3>Select your play mode</h3></div><div class="rc-choices">${Object.entries(G.RACE_MODES).filter(([, m]) => !m.lap).map(([id, m]) => `<button class="rc-choice ${R.mode === id ? 'on' : ''}" data-act="mode" data-v="${id}"><span class="ic">${MODE_ICON[id] || '★'}</span><span class="tx"><b>${m.name}</b><span>${m.note}</span></span></button>`).join('')}</div>`;
    },
    engine() {
      if (save.race.mode === 'lap') {
        const R = save.race, L = [['easy', 'Rookie', 'Rivals brake early and leave gaps'], ['normal', 'Pro', 'Tidy, quick rivals'], ['hard', 'Elite', 'Rivals on the limit every lap']];
        return `<div class="rc-sec"><h3>Rival skill</h3><p class="rc-note">Every rival is tuned to your car's PI. Skill sets how hard they push.</p></div><div class="rc-choices">${L.map(([id, n, t], i) => `<button class="rc-choice ${R.cc === id ? 'on' : ''}" data-act="cc" data-v="${id}"><span class="ic">${CC_IC[i]}</span><span class="tx"><b>${n}</b><span>${t}</span></span></button>`).join('')}</div>${controlsHtml()}`;
      }
      const R = save.race, ic = { easy: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 17a8 8 0 1 1 16 0"/><path d="M6 15v2"/></svg>`, normal: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 17a8 8 0 1 1 16 0"/><path d="M6 15v2"/><path d="M10 13v4"/></svg>`, hard: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 17a8 8 0 1 1 16 0"/><path d="M6 15v2"/><path d="M10 13v4"/><path d="M14 11v6"/></svg>` };
      return `<div class="rc-sec"><h3>Select your engine power</h3></div><div class="rc-choices">${CCS.map(([id, n, t]) => `<button class="rc-choice ${R.cc === id ? 'on' : ''}" data-act="cc" data-v="${id}"><span class="ic">${ic[id]}</span><span class="tx"><b>${n}</b><span>${t}</span></span></button>`).join('')}</div>
      <div class="rc-sec"><h3>Drifting</h3><div class="rc-seg"><button data-act="drift" data-v="auto" class="${R.drift !== 'manual' ? 'on' : ''}"><b>Auto</b><small>Easy, just steer</small></button><button data-act="drift" data-v="manual" class="${R.drift === 'manual' ? 'on' : ''}"><b>Manual</b><small>Hold the button</small></button></div></div>${controlsHtml()}`;
    },
    upgrade() {
      if (lapLike()) return tunePage();
      const R = save.race, car = G.car(R.car), mine = G.Save.car(save, car.id);
      const rows = G.UPGRADES.map(u => {
        const lv = mine.upgrades[u.id], max = lv >= G.MAX_LEVEL, cost = G.COSTS[lv];
        const pips = Array.from({ length: G.MAX_LEVEL }, (_, i) => `<i class="${i < lv ? 'f' : ''}"></i>`).join('');
        return `<div class="rc-up"><span class="n"><b>${u.name}</b><span class="pips">${pips}</span></span><button data-act="up" data-v="${u.id}" ${max || save.coins < cost ? 'disabled' : ''}>${max ? 'Max' : coin(cost)}</button></div>`;
      }).join('');
      return `<div class="rc-sec"><h3>Upgrade your ${car.name}?</h3><p class="rc-note">Spend coins to make it faster, or just continue.</p></div><div class="rc-ups">${rows}</div>
      <button class="btn primary big rc-start" data-act="goon"><span>${R.mode === 'lap' ? 'Start race' : 'Continue'}</span><i class="chevrons" aria-hidden="true"></i></button>`;
    },
    traffic() {
      if ((save.race.tmode || 'attack') === 'free' && G.DohaData && !G.DohaData.ready) G.DohaData.load().catch(() => {});
      const R = save.race, T = TN(), id = lapCar(), car = G.car(id), p = T.perf(id, T.fitted(save, id)), best = R.trafficBest || {};
      S.hw = S.hw || G.HIGHWAYS[0].id; const tm = R.tmode || 'attack';
      const TM = [['attack', 'Time attack', 'Three minutes. Near misses build a multiplier up to x10, crashes cost a quarter of your score.'],
        ['check', 'Checkpoint rush', 'Start with 45 seconds. Every gate adds time, crashes take 4 seconds away.'],
        ['free', 'Free roam', 'No clock. Drive Doha and Lusail with gas and brake pedals: real roads, traffic lights and speed radars.']];
      const modes = `<div class="tf-modes">${TM.map(([id, n, d]) => `<button class="tf-mode ${tm === id ? 'on' : ''}" data-act="tmode" data-v="${id}"><b>${n}</b><span>${d}</span></button>`).join('')}</div>`;
      const bkey = h => h + ':' + tm;
      const hws = G.HIGHWAYS.map(h => `<button class="rc-item track ${S.hw === h.id ? 'on' : ''}" data-act="hw" data-v="${h.id}"><span class="rc-thumb"><canvas width="132" height="88" data-scn="${h.id}"></canvas></span><span class="rc-rtext"><b>${h.name}</b><span>${h.place} · ${h.mood}</span><small>${tm === 'free' ? 'Cruise' : best[bkey(h.id)] ? 'Best ' + best[bkey(h.id)].toLocaleString() + ' pts' : 'No score yet'}</small></span></button>`).join('');
      const cityCard = `<button class="rc-item track on city" data-act="hw" data-v="city"><span class="rc-thumb city-thumb"><svg viewBox="0 0 132 88" aria-hidden="true"><rect width="132" height="88" fill="#0d1428"/><rect x="8" y="8" width="116" height="72" rx="18" fill="none" stroke="#e8eefc" stroke-width="4"/><path d="M8 44h116M66 8v72" stroke="#e8eefc" stroke-width="3"/><path d="M30 26h72M30 62h72M42 18v52M90 18v52" stroke="#7f8cb0" stroke-width="1.5"/><g fill="#ffd38a"><rect x="46" y="22" width="6" height="16"/><rect x="74" y="28" width="8" height="10"/><rect x="46" y="50" width="10" height="8"/><rect x="74" y="48" width="6" height="12"/></g></svg></span><span class="rc-rtext"><b>Doha & Lusail</b><span>Every real road, tunnel and flyover, from OpenStreetMap at life size</span><small>Free roam map</small></span></button>`;
      const starts = G.DohaPlaces ? G.DohaPlaces.STARTS : [], cs = R.cityStart || 'corniche';
      const startList = `<div class="rc-sec"><h3>Start at</h3></div><div class="tf-starts">${starts.map(st => `<button class="tf-start ${cs === st.id ? 'on' : ''}" data-act="cstart" data-v="${st.id}"><b>${st.name}</b><span>${st.note}</span></button>`).join('')}</div>`;
      const tmName = TM.find(m => m[0] === tm)[1];
      return `<div class="tf-cols"><div class="tf-col"><button class="tf-chip" data-act="tfpick"><span>Mode</span><b>${tmName}</b><i>Change</i></button>
      <div class="rc-sec"><h3>Select your map</h3></div><div class="rc-list">${tm === 'free' ? cityCard : hws}</div>${tm === 'free' ? startList : ''}</div><div class="tf-col">
      ${tm === 'free' ? `<div class="rc-sec"><h3>Time of day</h3><div class="rc-seg">${[['day', 'Day'], ['sunset', 'Sunset'], ['night', 'Night'], ['dynamic', 'Dynamic']].map(([id, n]) => `<button data-act="ctime" data-v="${id}" class="${(R.cityTime || 'night') === id ? 'on' : ''}"><b>${n}</b></button>`).join('')}</div>
        <h3 style="margin-top:10px">Weather</h3><div class="rc-seg">${[['clear', 'Clear'], ['rain', 'Rain'], ['dynamic', 'Dynamic']].map(([id, n]) => `<button data-act="cweather" data-v="${id}" class="${(R.cityWeather || 'clear') === id ? 'on' : ''}"><b>${n}</b></button>`).join('')}</div>
        <p class="rc-note">Dynamic: the sky moves from day to sunset to night as you drive, or the rain comes and goes.</p></div>` : ''}
      ${controlsHtml()}
      <button class="btn primary big rc-start" data-act="tfnext"><span>Next: select your car</span></button></div></div>`;
    },
    // step 3: the car
    tfcars() {
      const T = TN(), cur = lapCar(), own = T.cars().filter(c => T.owned(save, c.id));
      const row = c => { const p = T.perf(c.id, T.fitted(save, c.id));
        return `<button class="rc-item car lapcar ${cur === c.id ? 'on' : ''}" data-act="tfsel" data-v="${c.id}"><canvas data-car="${c.id}"></canvas><span class="rc-rtext"><b>${c.name}</b><span>${p.fig.hp} hp · ${p.fig.kg} kg · ${p.fig.drive}</span><small>${c.engine || ''}</small></span>${clsBadge(p.pi)}</button>`; };
      return `<div class="rc-sec"><h3>Select your car</h3><p class="rc-note">Your Lap garage cars, with their tuning. Buy or tune cars in Grand Prix, Lap Race.</p></div>
        ${repairRow(cur)}<div class="rc-list">${own.map(row).join('')}</div>
        <button class="btn primary big rc-start" data-act="tfready"><span>Next</span></button>`;
    },
    // step 4: ready to go?
    tfready() {
      const R = save.race, T = TN(), id = lapCar(), car = G.car(id), p = T.perf(id, T.fitted(save, id)), tm = R.tmode || 'attack';
      const free = tm === 'free', hw = free ? null : G.HIGHWAYS.find(h => h.id === S.hw) || G.HIGHWAYS[0];
      const cap = s => s[0].toUpperCase() + s.slice(1);
      const rows = [['Mode', { attack: 'Time attack', check: 'Checkpoint rush', free: 'Free roam' }[tm]], ['Map', free ? 'Doha & Lusail' : hw.name],
        ...(free ? [['Start at', ((G.DohaPlaces.STARTS.find(s => s.id === (R.cityStart || 'corniche')) || {}).name || 'Corniche')], ['Time of day', cap(R.cityTime || 'night')], ['Weather', cap(R.cityWeather || 'clear')]] : []), ['Car', car.name + ' · ' + p.fig.hp + ' hp'],
        ['Steering', { stick: 'Joystick', arrows: 'Arrows', wheel: 'Steering wheel' }[R.steer || 'stick']]];
      const best = !free && (R.trafficBest || {})[hw.id + ':' + tm];
      return `<div class="tf-ready"><h2>Ready to go?</h2>
        <dl>${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
        ${best ? `<p class="rc-note">Your best here: ${best.toLocaleString()}</p>` : ''}
        <button class="btn primary big rc-start ready-go" data-act="tfgo"><span>Ready</span></button>${free ? '<p class="rc-note osm-credit">Map data © OpenStreetMap contributors</p>' : ''}</div>`;
    },
    career() {
      const C = G.Career, st = C.state(save), T = TN(), id = lapCar(), car = G.car(id), p = T.perf(id, T.fitted(save, id));
      S.series = S.series || (st.run && st.run.id) || C.SERIES[0].id;
      const s = C.SERIES.find(x => x.id === S.series) || C.SERIES[0], i = C.SERIES.indexOf(s), open = C.unlocked(save, i), ok = C.allowed(p.pi, s);
      const run = st.run && st.run.id === s.id ? st.run : null, other = st.run && st.run.id !== s.id ? C.SERIES.find(x => x.id === st.run.id) : null;
      const cards = C.SERIES.map((x, n) => { const u = C.unlocked(save, n), d = st.done[x.id];
        return `<button class="rc-item series ${x.id === s.id ? 'on' : ''} ${u ? '' : 'locked'}" data-act="series" data-v="${x.id}"><span class="pi" style="--k:${T.CLASS_COLOR[x.cls]}"><i>${x.cls}</i><b>${x.cap}</b></span><span class="rc-rtext"><b>${x.name}</b><span>${x.tracks.length} rounds · ${x.cc === 'easy' ? 'Rookie' : x.cc === 'hard' ? 'Elite' : 'Pro'} rivals · 1st prize ${x.prize[0].toLocaleString()}</span><small>${!u ? 'Finish top 3 in the ' + C.SERIES[n - 1].name + ' to unlock' : st.run && st.run.id === x.id ? 'Round ' + (st.run.round + 1) + ' of ' + x.tracks.length + ' next' : d ? 'Best finish: ' + G.ordinal(d) : 'Not raced yet'}</small></span></button>`; }).join('');
      const standings = run ? Object.entries(run.pts).sort((a, b) => b[1] - a[1]) : [];
      const you = save.nickname || 'You';
      const table = run && standings.length ? `<ol class="rr-table career-table">${standings.map(([n, pts], k) => { const h = st.h2h[n]; return `<li class="${n === you ? 'me' : ''}"><b>${k + 1}</b><span>${n === you ? 'You' : n}${n !== you && h ? `<small>${h[0] > h[1] ? 'You lead' : h[1] > h[0] ? 'Leads you' : 'Level'} ${h[0]}\u2013${h[1]}</small>` : ''}</span><em>${pts}</em></li>`; }).join('')}</ol>` : '';
      const rival = run && C.rival(save);
      const next = run ? run.round : 0, track = G.raceTrack(s.tracks[next]);
      return `<div class="tf-cols"><div class="tf-col"><div class="rc-sec"><h3>Championships</h3><p class="rc-note">Each series takes cars up to one class. Points every round: ${C.POINTS.slice(0, 3).join(', ')} and down. The top three share the prize money.</p></div>
        <div class="rc-list">${cards}</div></div><div class="tf-col">
        ${open ? `<div class="rc-sec"><h3>${s.name}${run ? ' · standings' : ''}</h3><p class="rc-note">Rounds: ${s.tracks.map((t, n) => (n === next && run ? '<b>' : '') + G.raceTrack(t).name + (n === next && run ? '</b>' : '')).join(' \u2192 ')}</p></div>
        ${table}${rival ? `<p class="rc-note rival-line">${C.taunt(save, rival)}</p>` : ''}
        <div class="rc-sec"><h3>Your car</h3></div>${repairRow(id)}
        <button class="rc-row ${ok ? '' : 'bad'}" data-act="ccar"><canvas data-car="${id}"></canvas><span class="rc-rtext"><b>${car.name}</b><span>${ok ? 'Allowed in this series' : 'Too fast for this series: class ' + p.cls + ', the limit is ' + s.cls + '. Pick another car or change its tuning'}</span><small>Tap to change car or tune</small></span>${clsBadge(p.pi)}</button>
        ${other ? `<p class="rc-note">Starting this series ends your ${other.name} season.</p>` : ''}
        <button class="btn primary big rc-start" data-act="crace" ${ok ? '' : 'disabled'}><span>${run ? 'Race round ' + (next + 1) + ': ' + track.name : 'Start the season'}</span></button>
        ${run ? '<button class="btn dark rc-quit" data-act="cquit"><span>Give up this season</span></button>' : ''}` : ''}</div></div>`;
    },
    hub() {
      const R = save.race, recs = Object.keys(R.lapBest || {}).length;
      const flag = Array.from({ length: 12 }, (_, n) => `<rect x="${78 + (n % 4) * 7}" y="${14 + Math.floor(n / 4) * 7}" width="7" height="7" fill="${(n + Math.floor(n / 4)) % 2 ? '#15171c' : '#fff'}"/>`).join('');
      return `<div class="rc-modes">
      <button class="rc-mode gadget" data-act="gadget"><span class="art"><svg viewBox="0 0 120 80" aria-hidden="true"><defs><linearGradient id="rcg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff7a1a"/><stop offset="1" stop-color="#ffcb3d"/></linearGradient></defs><rect x="14" y="22" width="34" height="34" rx="7" fill="url(#rcg)" stroke="#fff" stroke-width="3.4" transform="rotate(-10 31 39)"/><text x="31" y="49" font-size="27" font-weight="900" text-anchor="middle" fill="#fff" transform="rotate(-10 31 39)">?</text><path d="M64 70 78 44l28-5-6 22z" fill="#38d9ff" stroke="#fff" stroke-width="3" stroke-linejoin="round"/><path d="M66 26q22-22 46-4-24-4-46 4z" fill="#ff4663" stroke="#fff" stroke-width="2.6"/></svg></span>
        <b>Gadget Race</b><span class="d">Lucky boxes, nitro drifts and cliff glides</span><em>${R.played} races · ${R.wins} wins</em><i class="go">Play</i></button>
      <button class="rc-mode lap" data-act="lap"><span class="art"><svg viewBox="0 0 120 80" aria-hidden="true"><path d="M22 58C10 32 40 16 66 22s44 12 30 32-56 14-74 4z" fill="none" stroke="#0b3a2a" stroke-width="13" stroke-linecap="round"/><path d="M22 58C10 32 40 16 66 22s44 12 30 32-56 14-74 4z" fill="none" stroke="#ffd23a" stroke-width="3" stroke-dasharray="7 6"/><path d="M76 12v44" stroke="#fff" stroke-width="3" stroke-linecap="round"/>${flag}<rect x="78" y="14" width="28" height="21" fill="none" stroke="#fff" stroke-width="1.5"/></svg></span>
        <b>Lap Race</b><span class="d">Pure racing with start lights and a chequered flag</span><em>${recs ? recs + ' lap record' + (recs > 1 ? 's' : '') : 'No lap records yet'}</em><i class="go">Play</i></button>
      <button class="rc-mode career" data-act="career"><span class="art"><svg viewBox="0 0 120 80" aria-hidden="true"><path d="M40 18h40v14a20 20 0 0 1-40 0z" fill="#ffcf5a"/><path d="M40 22H28a10 10 0 0 0 12 14M80 22h12a10 10 0 0 1-12 14" fill="none" stroke="#ffcf5a" stroke-width="5"/><rect x="54" y="50" width="12" height="10" fill="#e9b13c"/><rect x="44" y="60" width="32" height="8" rx="2" fill="#c98f22"/></svg></span>
        <b>Lap Career</b><span class="d">Championships by car class, prize money and rivals who remember you</span><em>${(() => { const st = G.Career.state(save), won = Object.values(st.done).filter(v => v === 1).length; return st.run ? 'Season in progress' : won + ' title' + (won === 1 ? '' : 's'); })()}</em><i class="go">Play</i></button>
      </div>`;
    },
    setup() {
      const R = save.race, car = G.car(R.car), mode = G.RACE_MODES[R.mode], chute = G.RaceChutes.get(R.chute);
      const cup = G.RACE_CUPS.find(c => c.id === S.cup) || G.RACE_CUPS[0], trk = G.raceTrack(S.track);
      const course = mode.cup ? `<b>${cup.name}</b><span>${cup.tracks.length} races · ${cup.tracks.map(t => G.raceTrack(t).name).join(', ')}</span>` : `<b>${trk.name}</b><span>${trk.place} · ${trk.mood}</span>`;
      return `<div class="rc-sec"><h3>Mode</h3><div class="rc-seg modes">${Object.entries(G.RACE_MODES).map(([id, m]) => `<button data-act="mode" data-v="${id}" class="${R.mode === id ? 'on' : ''}">${m.name}</button>`).join('')}</div><p class="rc-note">${mode.note}</p></div>
      ${R.mode === 'time' ? '' : `<div class="rc-sec"><h3>Engine class</h3><div class="rc-seg">${CCS.map(([id, n, t]) => `<button data-act="cc" data-v="${id}" class="${R.cc === id ? 'on' : ''}"><b>${n}</b><small>${t}</small></button>`).join('')}</div></div>`}
      <div class="rc-sec"><h3>Drifting</h3><div class="rc-seg"><button data-act="drift" data-v="auto" class="${R.drift !== 'manual' ? 'on' : ''}"><b>Auto</b><small>Easy, just steer</small></button><button data-act="drift" data-v="manual" class="${R.drift === 'manual' ? 'on' : ''}"><b>Manual</b><small>Hold the button</small></button></div></div>
      <button class="rc-row" data-act="${mode.cup ? 'cups' : 'tracks'}"><span class="rc-thumb"><canvas id="rc-mini-s" width="132" height="88"></canvas><canvas id="rc-mini" class="mini" width="64" height="44"></canvas></span><span class="rc-rtext"><small>${mode.cup ? 'Cup' : 'Circuit'}</small>${course}</span><i class="rc-go">›</i></button>
      <button class="rc-row" data-act="cars"><canvas id="rc-carpic"></canvas><span class="rc-rtext"><small>Your car</small><b>${car.name}</b><span class="bars">${carBars(car.id)}</span></span><i class="rc-go">›</i></button>
      <button class="rc-row" data-act="chutes"><canvas id="rc-chutepic"></canvas><span class="rc-rtext"><small>Glider chute</small><b>${chute.name}</b><span>${chute.note}</span></span><i class="rc-go">›</i></button>
      <button class="btn primary big rc-start" data-act="start"><span>Start race</span><i class="chevrons" aria-hidden="true"></i></button>`;
    },
    tracks() {
      S.sel = S.sel || S.track;
      return `${save.race.mode === 'lap' ? '<p class="rc-note lapnote">Lap Race: the jumps are closed, no lucky boxes or boost pads.</p>' : ''}<div class="rc-hero" id="rc-hero"><canvas id="rc-hero-art" width="420" height="200"></canvas><canvas id="rc-hero-map" width="150" height="110"></canvas><div class="rc-hero-info" id="rc-hero-info"></div></div>
      <div class="rc-list">${G.RACE_TRACKS.map(t => {
        const best = save.race.best[t.id], cup = G.RACE_CUPS.find(c => c.tracks.includes(t.id));
        return `<button class="rc-item track ${S.sel === t.id ? 'on' : ''}" style="--c:${accentOf(t.id)}" data-act="sel" data-v="${t.id}"><span class="rc-thumb"><canvas width="132" height="88" data-scn="${t.id}"></canvas><canvas class="mini" width="64" height="44" data-map="${t.id}"></canvas></span><span class="rc-rtext"><b>${t.name}</b><span>${t.place} · ${t.mood}</span><small>${cup ? cup.name : ''}${best ? ' · Best ' + fmt(best / 1000) : ''}</small></span></button>`;
      }).join('')}</div>
      <div class="rc-sec"><h3>Conditions</h3><div class="rc-seg cond-seg">${[['day', 'Day', ''], ['night', 'Night', '+15%'], ['rain', 'Rain', '+25%']].map(([id, n, b]) => `<button data-act="cond" data-v="${id}" class="${(save.race.cond || 'day') === id ? 'on' : ''}"><b>${n}</b>${b ? `<small>${b} coins</small>` : '<small>Clear skies</small>'}</button>`).join('')}</div></div>
      ${['lap', 'time'].includes(save.race.mode) ? `<div class="rc-sec"><h3>Ghost</h3><p class="rc-note">${(() => { const f = G.LapGhost.friend; if (f && save.race.mode === 'lap' && f.track === (S.sel || S.track)) return 'You will race ' + f.name + '\u2019s ghost here: ' + fmt(f.data.t) + '.'; const b = G.LapGhost.best((S.sel || S.track) + ':' + (save.race.mode === 'lap' ? 'lap' : 'time')); return b ? 'Your best lap here: ' + fmt(b) + '. A see-through car replays it every lap.' : 'Set a lap here and a see-through car will replay your best one.'; })()}</p><div class="rc-seg"><button data-act="ghost" data-v="on" class="${save.race.ghost !== false ? 'on' : ''}"><b>On</b><small>Race your best lap</small></button><button data-act="ghost" data-v="off" class="${save.race.ghost === false ? 'on' : ''}"><b>Off</b><small>No ghost</small></button></div></div>` : ''}
      <button class="btn primary big rc-start" data-act="pick"><span>Select circuit</span></button>`;
    },
    cups() {
      S.selCup = S.selCup || S.cup;
      return `<div class="rc-hero cuphero" id="rc-hero"><div class="rc-strips" id="rc-strips"></div><div class="rc-hero-info" id="rc-hero-info"></div></div>
      <div class="rc-list">${G.RACE_CUPS.map(c => {
        const rank = save.race.cups[c.id + ':' + save.race.cc];
        return `<button class="rc-item cup ${S.selCup === c.id ? 'on' : ''}" style="--c:${accentOf(c.tracks[0])}" data-act="selcup" data-v="${c.id}"><span class="rc-trophy ${rank ? 'r' + rank : ''}">${rank ? G.ordinal(rank) : '★'}</span><span class="rc-rtext"><b>${c.name}</b><span>${c.tracks.map(t => G.raceTrack(t).name).join(' · ')}</span><small>${rank ? 'Best finish ' + G.ordinal(rank) + ' at ' + G.RACE_CC[save.race.cc].name : 'Not won yet'}</small></span></button>`;
      }).join('')}</div>
      <button class="btn primary big rc-start" data-act="pickcup"><span>Select cup</span></button>`;
    },
    cars() {
      if (lapLike()) return lapCarsPage();
      const own = ownedCars(), all = G.CARS.filter(c => !c.race).length + own.filter(c => c.race).length;
      return `${repairRow(save.race.car)}<div class="rc-sec"><h3>Choose a car</h3><p class="rc-note">${own.length} of ${all} unlocked. Your garage upgrades and paint come with you.</p></div><div class="rc-list">${own.map(c => {
        const mine = G.Save.car(save, c.id), lv = Object.values(mine.upgrades).reduce((a, b) => a + b, 0);
        return `<button class="rc-item car ${save.race.car === c.id ? 'on' : ''}" data-act="car" data-v="${c.id}"><canvas data-car="${c.id}"></canvas><span class="rc-rtext"><b>${c.name}</b><span>${c.trait} · upgrades ${lv}</span><span class="bars">${carBars(c.id)}</span></span></button>`;
      }).join('')}</div>${G.CARS.some(c => c.race && !own.includes(c)) ? `<div class="rc-sec"><h3>Race garage</h3><p class="rc-note">Race-only cars. Buy once, keep forever.</p></div><div class="rc-list">${G.CARS.filter(c => c.race && !own.includes(c)).map(c => `<button class="rc-item car locked" data-act="buycar" data-v="${c.id}"><canvas data-car="${c.id}"></canvas><span class="rc-rtext"><b>${c.name}</b><span>${c.trait}</span><span class="bars">${carBars(c.id)}</span><em class="rc-price ${save.coins < c.price ? 'poor' : ''}">${coin(c.price)}</em></span></button>`).join('')}</div>` : ''}`;
    },
    chutes() {
      const R = save.race;
      return `<div class="rc-sec"><h3>Glider chutes</h3><p class="rc-note">Opens when you leave a cliff ramp. Looks only, every chute glides the same.</p></div><div class="rc-list">${G.RaceChutes.list.map(c => {
        const own = R.chutes.includes(c.id), on = R.chute === c.id;
        return `<button class="rc-item chute ${on ? 'on' : ''}" data-act="${own ? 'chute' : 'buy'}" data-v="${c.id}"><canvas data-chute="${c.id}"></canvas><span class="rc-rtext"><b>${c.name}</b><span>${c.note}</span><small>${on ? 'Equipped' : own ? 'Tap to equip' : ''}</small></span>${own ? '' : `<span class="rc-price ${save.coins >= c.price ? '' : 'poor'}">${coin(c.price)}</span>`}</button>`;
      }).join('')}</div>
      <button class="btn primary big rc-start" data-act="start"><span>Start race</span><i class="chevrons" aria-hidden="true"></i></button>`;
    }
  };
  const TITLES = { career: 'Lap Career', traffic: 'Traffic', tfcars: 'Traffic', tfready: 'Traffic', hub: 'Race', mode: 'Play mode', engine: 'Engine power', tracks: 'Select map', cups: 'Select cup', cars: 'Your car', upgrade: 'Upgrades', chutes: 'Glider chute' };

  const LAP_TITLES = { engine: 'Rival skill', cars: 'Lap garage', upgrade: 'Tuning', traffic: 'Traffic' };
  function render() {
    const body = $('rc-body');
    body.innerHTML = pages[S.page]();
    body.scrollTop = 0;
    $('rc-title').textContent = lapLike() && LAP_TITLES[S.page] ? LAP_TITLES[S.page] : TITLES[S.page];
    $('rc-coins').textContent = save.coins;
    root.dataset.page = S.page;
    // pictures
    body.querySelectorAll('canvas[data-scn]').forEach(c => scenic(c, G.raceTrack(c.dataset.scn).theme, { road: 0.5 }));
    body.querySelectorAll('canvas[data-map]').forEach(c => drawMap(c, trackOf(c.dataset.map), { w: 3.4, pad: 5, color: accentOf(c.dataset.map) }));
    if (S.page === 'tracks') heroTrack(); else if (S.page === 'cups') heroCup();
    body.querySelectorAll('canvas[data-car]').forEach(c => { const id = c.dataset.car, m = G.Save.car(save, id); G.Thumbs.request(c, id, paintColor(id), m.upgrades, m.style); });
    body.querySelectorAll('canvas[data-chute]').forEach(c => G.RaceChutes.swatch(c.dataset.chute, c));
    env.preview(lapLike() && (S.page === 'cars' || S.page === 'upgrade' || S.page === 'traffic' || S.page === 'tfcars' || S.page === 'tfready') ? (S.page === 'cars' && S.look) || lapCar() : S.page === 'cars' ? S.look || save.race.car : save.race.car);
  }
  const paintColor = id => { const p = G.PAINTS.find(q => q.id === G.Save.car(save, id).paint); return p ? p.color : 0xffffff; };
  function heroTrack() {
    const body = $('rc-body'), t = G.raceTrack(S.sel), tr = trackOf(t.id), w = scenic($('rc-hero-art'), t.theme, { road: 0.5 });
    drawMap($('rc-hero-map'), tr, { w: 4.2, pad: 10, color: w.accent });
    const best = save.race.best[t.id], cup = G.RACE_CUPS.find(c => c.tracks.includes(t.id));
    $('rc-hero-info').innerHTML = `<b>${t.name}</b><span>${t.place} · ${t.mood}</span><em><i>${t.laps} laps</i><i>${(tr.length / 1000).toFixed(1)} km</i>${save.race.mode === 'lap' ? `<i>Jumps closed</i><i>${save.race.lapBest && save.race.lapBest[t.id] ? 'Record ' + fmt(save.race.lapBest[t.id] / 1000) : 'No lap record'}</i>` : `<i>${tr.gaps.length} glide jump${tr.gaps.length === 1 ? '' : 's'}</i><i>${tr.boxes.length} lucky boxes</i>`}${best ? '<i>Best ' + fmt(best / 1000) + '</i>' : ''}</em>`;
    $('rc-hero').style.setProperty('--c', w.accent);
    body.querySelectorAll('.rc-item').forEach(b => b.classList.toggle('on', b.dataset.v === S.sel));
  }
  function heroCup() {
    const c = G.RACE_CUPS.find(q => q.id === S.selCup);
    $('rc-strips').innerHTML = c.tracks.map(t => `<canvas width="150" height="170" data-strip="${t}"></canvas>`).join('');
    $('rc-strips').querySelectorAll('canvas').forEach((cv, i) => { const t = G.raceTrack(cv.dataset.strip); scenic(cv, t.theme, { road: 0.5, seed: i }); });
    $('rc-hero-info').innerHTML = `<b>${c.name}</b><span>${c.tracks.length} races, points for every finish</span><em>${c.tracks.map(t => `<i>${G.raceTrack(t).name}</i>`).join('')}</em>`;
    $('rc-hero').style.setProperty('--c', accentOf(c.tracks[0]));
    $('rc-body').querySelectorAll('.rc-item').forEach(b => b.classList.toggle('on', b.dataset.v === S.selCup));
  }
  function go(page) { S.page = page; render(); }

  function onTap(e) {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const act = b.dataset.act, v = b.dataset.v, R = save.race;
    G.Audio.play('click');
    if (act === 'hw') { S.hw = v; render(); return; }
    if (act === 'cstart') { R.cityStart = v; env.write(); const top = $('rc-body').scrollTop; render(); $('rc-body').scrollTop = top; return; }
    if (act === 'ctime' || act === 'cweather' || act === 'steer' || act === 'wdeg') {
      if (act === 'ctime') R.cityTime = v; else if (act === 'cweather') R.cityWeather = v; else if (act === 'steer') R.steer = v; else R.wheelDeg = +v;
      env.write(); const top = $('rc-body').scrollTop; render(); $('rc-body').scrollTop = top; return;
    }
    if (act === 'tmode') { R.tmode = v; env.write(); const top = $('rc-body').scrollTop; render(); $('rc-body').scrollTop = top; return; }
    if (act === 'tfcar') { R.mode = 'traffic'; go('cars'); return; }
    if (act === 'tfnext') { go('tfcars'); return; }
    if (act === 'tfsel') { R.lapCar = v; env.write(); const top = $('rc-body').scrollTop; render(); $('rc-body').scrollTop = top; return; }
    if (act === 'tfready') { go('tfready'); return; }
    if (act === 'tfpick') { trafficPick(m => { R.tmode = m; env.write(); render(); }); return; }
    if (act === 'tfgo') {
      R.mode = 'traffic'; S.track = (R.tmode === 'free' ? null : S.hw && S.hw !== 'city' ? S.hw : null) || G.HIGHWAYS[0].id;
      if (R.tmode === 'free' && !G.DohaData.ready) {
        // Doha is a big map: fetch it first, showing how far along it is
        const lab = b.querySelector('span') || b; b.disabled = true; lab.textContent = 'Loading Doha… 0%';
        G.DohaData.load(f => { lab.textContent = 'Loading Doha… ' + Math.round(f * 100) + '%'; }).then(() => { b.disabled = false; lab.textContent = 'Ready'; if (S.page === 'tfready') begin(); })
          .catch(() => { b.disabled = false; lab.textContent = 'Could not load the map. Tap to try again'; });
        return;
      }
      begin(); return;
    }
    if (act === 'gadget') { S.career = false; go('mode'); }
    else if (act === 'lap') { R.mode = 'lap'; S.career = false; env.write(); go('engine'); }
    else if (act === 'career') { R.mode = 'lap'; S.career = true; env.write(); go('career'); }
    else if (act === 'series') { const n = G.Career.SERIES.findIndex(x => x.id === v); if (G.Career.unlocked(save, n)) { S.series = v; render(); } else env.toast('Finish top 3 in the previous series first', 'bad'); }
    else if (act === 'ccar') { S.career = true; go('cars'); }
    else if (act === 'cquit') { G.Career.abandon(save); env.write(); render(); }
    else if (act === 'crace') {
      const C = G.Career, s = C.SERIES.find(x => x.id === S.series), st = C.state(save);
      if (st.run && st.run.id !== s.id) C.abandon(save);
      const field = C.field(save, s, lapCar()), run = C.state(save).run;
      R.mode = 'lap'; R.cc = s.cc; S.track = s.tracks[run.round]; careerRun = { s }; cupRun = null; env.write();
      // the grid: reverse order of the standings, so the leaders start at the back
      const order = run.round ? field.map(f => -(run.pts[f.human ? (save.nickname || 'You') : f.name] || 0)) : null;
      const grid = order ? field.map((f, k) => k).sort((a, b) => order[b] - order[a]) : gridFor(field);
      race = startRace(S.track, field, order ? field.map((f, k) => grid.indexOf(k)) : grid);
      const rv = C.rival(save); if (rv) setTimeout(() => G.RaceUI.banner && G.RaceUI.banner(C.taunt(save, rv), 'cool', true), 2200);
    }
    else if (act === 'mode') { R.mode = v; env.write(); go(flow.next.mode()); }
    else if (act === 'drift') { R.drift = v; env.write(); render(); }
    else if (act === 'repair') {
      const lv = G.Damage.level(save, v), cost = G.Damage.repairCost(lv);
      if (save.coins < cost) { env.toast('Not enough coins to repair', 'bad'); return; }
      save.coins -= cost; G.Damage.store(save, v, 0); env.write(); G.Audio.play('buy'); env.toast('Repaired', 'gold'); env.coinsChanged && env.coinsChanged(); render();
    }
    else if (act === 'ghost') { R.ghost = v !== 'off'; env.write(); render(); }
    else if (act === 'cond') { R.cond = ['night', 'rain'].includes(v) ? v : 'day'; env.write(); render(); }
    else if (act === 'cc') { R.cc = v; env.write(); go(flow.next.engine()); }
    else if (act === 'up') { const mine = G.Save.car(save, R.car), lv = mine.upgrades[v], cost = G.COSTS[lv]; if (lv < G.MAX_LEVEL && save.coins >= cost) { save.coins -= cost; mine.upgrades[v] = lv + 1; env.write(); G.Audio.play('buy'); const top = $('rc-body').scrollTop; render(); $('rc-body').scrollTop = top; } }
    else if (act === 'goon') { if (R.mode === 'traffic') go('traffic'); else if (R.mode === 'lap') begin(); else go('chutes'); }
    else if (act === 'tracks' || act === 'cups' || act === 'cars' || act === 'chutes') go(act);
    else if (act === 'sel') { S.sel = v; heroTrack(); }
    else if (act === 'pick') { S.track = S.sel; go('cars'); }
    else if (act === 'selcup') { S.selCup = v; heroCup(); }
    else if (act === 'pickcup') { S.cup = S.selCup; go('cars'); }
    else if (act === 'car') { R.car = v; env.write(); go('upgrade'); }
    else if (act === 'okcar') {
      const p = $('rc-pop'); if (p) p.remove();
      const c = G.car(v);
      if (!c.race || R.garage.includes(v)) return;
      if (save.coins < c.price) { env.toast('Not enough coins: ' + c.price + ' needed', 'bad'); return; }
      save.coins -= c.price; R.garage.push(v); R.car = v; env.write(); G.Audio.play('buy'); env.toast(c.name + ' is yours!', 'gold'); go('upgrade');
    }
    else if (act === 'lapcar') { R.lapCar = v; S.tcat = null; S.tsel = null; env.write(); go('upgrade'); }
    else if (act === 'buylap' || act === 'buycar') {
      const c = G.car(v); if (TN().owned(save, v) || R.garage.includes(v)) return;
      S.look = v; env.preview(v);                                  // show the car on the stand while asking
      confirmBuy(c, act === 'buylap' ? 'oklap' : 'okcar'); return;
    }
    else if (act === 'cancelbuy') { const p = $('rc-pop'); if (p) p.remove(); S.look = null; env.preview(R.mode === 'lap' ? lapCar() : R.car); return; }
    else if (act === 'oklap') {
      const p = $('rc-pop'); if (p) p.remove();
      const c = G.car(v); if (!c.lap || TN().owned(save, v)) return;
      if (save.coins < c.price) { env.toast('Not enough coins: ' + c.price + ' needed', 'bad'); return; }
      save.coins -= c.price; (R.lapGarage = R.lapGarage || []).push(v); R.lapCar = v; S.tcat = null; S.tsel = null; env.write(); G.Audio.play('buy'); env.toast(c.name + ' is in your garage', 'gold'); go('upgrade');
    }
    else if (act === 'tcat') { S.tcat = v; S.tsel = null; render(); }
    else if (act === 'tier') { const [pid, t] = v.split(':'); const tier = +t, cur = TN().fitted(save, lapCar())[pid] || 0; S.tsel = tier === cur || (S.tsel && S.tsel.pid === pid && S.tsel.tier === tier) ? null : { pid, tier }; const top = $('rc-body').scrollTop; render(); $('rc-body').scrollTop = top; }
    else if (act === 'fitpart') {
      if (!S.tsel) return; const { pid, tier } = S.tsel, id = lapCar(), had = TN().hasTier(save, id, pid, tier);
      if (!TN().fit(save, id, pid, tier)) { env.toast('Not enough coins', 'bad'); return; }
      S.tsel = null; env.write(); G.Audio.play(had ? 'click' : 'buy'); env.toast(TN().PARTS[pid].tiers[tier][0] + ' ' + TN().PARTS[pid].name.toLowerCase() + (tier ? ' fitted' : ' back to stock'), 'gold');
      const top = $('rc-body').scrollTop; render(); $('rc-body').scrollTop = top;
    }
    else if (act === 'chute') { R.chute = v; env.write(); const top = $('rc-body').scrollTop; render(); $('rc-body').scrollTop = top; }
    else if (act === 'buy') {
      const c = G.RaceChutes.get(v);
      if (save.coins < c.price) { env.toast('Not enough coins', 'bad'); return; }
      save.coins -= c.price; R.chutes.push(v); R.chute = v; env.write(); G.Audio.play('buy'); env.toast(c.name + ' unlocked', 'gold'); render();
    } else if (act === 'start') begin();
  }

  // ---------- starting ----------
  const gridFor = field => { const arr = field.map((_, i) => i).slice(1).sort(() => Math.random() - 0.5); arr.splice(Math.min(6, arr.length), 0, 0); return field.map((_, i) => arr.indexOf(i)); };
  function begin() {
    const R = save.race;
    if (!ownedCars().some(c => c.id === R.car)) R.car = ownedCars()[0].id;
    S.tcat = null; S.tsel = null;
    if (R.mode === 'gp') {
      const cup = G.RACE_CUPS.find(c => c.id === S.cup);
      cupRun = { cup, idx: 0, field: G.makeField(save, R.car, R.cc), points: {}, cc: R.cc, results: [] };
      cupRun.field.forEach(f => { cupRun.points[f.name] = 0; });
      cupRun.order = gridFor(cupRun.field);
      race = startRace(cup.tracks[0], cupRun.field, cupRun.order);
    } else if (R.mode === 'traffic') {
      cupRun = null;
      const field = G.makeLapField(save, lapCar(), 'normal').slice(0, 1);
      race = R.tmode === 'free' ? env.startRace({ track: 'city', mode: 'city', field, start: [0], startAt: R.cityStart || 'corniche', time: R.cityTime || 'night', weather: R.cityWeather || 'clear', onFinish: finished }) : startRace(S.track, field, [0]);
    } else if (R.mode === 'lap') {
      cupRun = null;
      const field = G.makeLapField(save, lapCar(), R.cc);
      race = startRace(S.track, field, gridFor(field));
    } else {
      cupRun = null;
      const solo = R.mode === 'time', field = G.makeField(save, R.car, R.cc, solo);
      race = startRace(S.track, field, solo ? [0] : gridFor(field));
    }
  }
  function startRace(track, field, start) {
    const cond = save.race.mode === 'traffic' ? null : save.race.cond;    // Grand Prix: day, night or rain
    return env.startRace({ track, cc: save.race.cc, mode: save.race.mode, tmode: save.race.tmode || 'attack', field, start, weather: cond && cond !== 'day' ? cond : null, ghost: save.race.ghost !== false, onFinish: finished });
  }

  // ---------- HUD ----------
  const bannerQ = [];
  let bannerEl, countEl, keyRace = null;
  // PC: the keys for this mode, shown along the bottom instead of the touch buttons
  function keyBar(r) {
    keyRace = r; const el = $('rh-keys'); if (!el) return;
    const k = (keys, text) => `<span>${keys.map(x => `<kbd>${x}</kbd>`).join('')} ${text}</span>`;
    const free = r.mode === 'traffic' && r.freeRoam, items = r.mode !== 'lap' && r.mode !== 'traffic' && r.mode !== 'time';
    el.innerHTML = [
      free ? k(['W'], 'gas') : '', k(['S'], free ? 'brake / reverse' : 'brake'), k(['A', 'D'], 'steer'),
      !free && r.mode !== 'traffic' ? k(['Space'], 'drift') : '', items ? k(['E'], 'gadget') : '',
      r.city ? '<span><kbd>Mouse</kbd> drag to look</span>' : '', k(['Esc'], 'pause')].join('');
  }
  function buildHud() {
    hud.innerHTML = `
      <div class="rh-top">
        <div class="rh-place"><b id="rh-pos">8</b><span id="rh-of">/ 8</span></div>
        <div class="rh-center"><div class="rh-itembox"><button id="rh-item" class="rh-slot" aria-label="Use item"><span id="rh-icon"></span><i id="rh-uses"></i><kbd class="pc-only">E</kbd></button><p id="rh-itemhint"></p></div></div>
        <div class="rh-right"><div class="rh-lap"><b id="rh-lap">LAP 1/3</b><span id="rh-time">0:00.000</span></div><canvas id="rh-map" width="150" height="110"></canvas><button id="rh-pause" aria-label="Pause"><svg viewBox="0 0 24 24"><path d="M7 5h4v14H7zM13 5h4v14h-4z" fill="currentColor"/></svg></button></div>
      </div>
      <ol id="rh-board" aria-hidden="true"></ol>
      <p id="rh-elim" hidden></p>
      <div id="rh-lines"></div><div id="rh-tap"></div><div id="rh-arrows"><button id="rh-aleft" aria-label="Steer left"><svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></button><button id="rh-aright" aria-label="Steer right"><svg viewBox="0 0 24 24"><path d="m9 4 8 8-8 8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></button></div>
        <div id="rh-wheel" aria-label="Steering wheel"><svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="86" fill="none" stroke="#1c2233" stroke-width="22"/><circle cx="100" cy="100" r="86" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="2"/><path d="M100 100 L22 112 M100 100 L178 112 M100 100 L100 176" stroke="#1c2233" stroke-width="16" stroke-linecap="round"/><circle cx="100" cy="100" r="24" fill="#262d42" stroke="rgba(255,255,255,.2)" stroke-width="2"/><rect x="94" y="8" width="12" height="20" rx="3" fill="#f2a93b"/></svg><i id="rh-wdeg"></i></div>
        <div id="rh-pedals"><button id="rh-brk" aria-label="Brake"><svg viewBox="0 0 24 24"><rect x="4" y="7" width="16" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="2"/></svg><span>Brake</span></button><button id="rh-gas" aria-label="Gas"><svg viewBox="0 0 24 24"><rect x="7" y="3" width="10" height="18" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M10 7h4M10 11h4M10 15h4" stroke="currentColor" stroke-width="1.6"/></svg><span>Gas</span></button></div><div id="rh-tf"><b id="rh-tf-score">0</b><span id="rh-tf-mult">x1</span><i><u id="rh-tf-combo"></u></i></div><div id="rh-banner"></div><div id="rh-count"></div><div id="rh-lights"><i></i><i></i><i></i><i></i><i></i></div><p id="rh-gap"></p><div id="rh-cityinfo"></div><div id="rh-limit" aria-label="Speed limit"><b id="rh-limit-v"></b></div><div id="rh-flash"></div><div id="rh-hint"></div><div id="rh-keys" class="keys-hint pc-only" aria-hidden="true"></div>
      <div class="rh-meter" id="rh-drift"><i></i></div>
      <div class="rh-speed"><b id="rh-kmh">0</b><span>km/h</span></div>
      <div id="rh-stick" aria-label="Steering"><i class="base"></i><i class="knob"></i><span class="hint"><svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg><b>Slide to steer</b><svg viewBox="0 0 24 24"><path d="M9 4l8 8-8 8" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg></span></div>
      <div class="rh-pad right"><button id="rh-drift-btn" aria-label="Drift">DRIFT</button></div>
      <div id="rh-pausebox" hidden><div class="rc-pause"><h2>Paused</h2><button class="btn primary" data-p="resume"><span>Resume</span></button><button class="btn blue" data-p="photo"><span>Photo mode</span></button><button class="btn dark" data-p="restart"><span>Restart</span></button><button class="btn dark" data-p="quit"><span>Quit race</span></button></div></div>`;
    bannerEl = $('rh-banner'); countEl = $('rh-count');
    const hold = (el, on, off) => {
      el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); try { el.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ } el.classList.add('down'); on(); });
      for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, () => { el.classList.remove('down'); off(); });
    };
    stick($('rh-stick'));
    hold($('rh-drift-btn'), () => { ctl.drift = true; }, () => { ctl.drift = false; });
    hold($('rh-gas'), () => { ctl.gas = true; }, () => { ctl.gas = false; });
    hold($('rh-aleft'), () => { ctl.left = true; }, () => { ctl.left = false; });
    hold($('rh-aright'), () => { ctl.right = true; }, () => { ctl.right = false; });
    { // the steering wheel: turn it with a finger; it centres itself when you let go
      const el = $('rh-wheel'); let id = null, prev = 0;
      const ang = e => { const r = el.getBoundingClientRect(); return Math.atan2(e.clientX - (r.left + r.width / 2), -(e.clientY - (r.top + r.height / 2))) * 180 / Math.PI; };
      el.addEventListener('pointerdown', e => { e.preventDefault(); id = e.pointerId; prev = ang(e); ctl.wheelHeld = true; try { el.setPointerCapture(id); } catch (_) { } });
      el.addEventListener('pointermove', e => {
        if (e.pointerId !== id) return; const a = ang(e); let d = a - prev; while (d > 180) d -= 360; while (d < -180) d += 360; prev = a;
        const half = (save.race.wheelDeg || 540) / 2; ctl.wheelAng = clamp((ctl.wheelAng || 0) + d, -half, half);
      });
      const up = e => { if (e.pointerId !== id) return; id = null; ctl.wheelHeld = false; };
      el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    }
    hold($('rh-brk'), () => { ctl.pedalBrake = true; }, () => { ctl.pedalBrake = false; });
    hold($('rh-item'), () => { ctl.item = true; }, () => { });
    $('rh-tap').addEventListener('pointerdown', e => { e.preventDefault(); ctl.item = true; });
    { // city free roam: drag on the screen to turn the camera round the car
      const el = $('rh-tap'); let id = null, lx = 0, ly = 0;
      el.addEventListener('pointerdown', e => { if (!race || !race.city) return; id = e.pointerId; lx = e.clientX; ly = e.clientY; ctl.camHold = true; try { el.setPointerCapture(id); } catch (_) { } });
      el.addEventListener('pointermove', e => { if (e.pointerId !== id) return; ctl.camDX = (ctl.camDX || 0) + (e.clientX - lx); ctl.camDY = (ctl.camDY || 0) + (e.clientY - ly); lx = e.clientX; ly = e.clientY; });
      const up = e => { if (e.pointerId !== id) return; id = null; ctl.camHold = false; };
      el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    }
    $('rh-pause').addEventListener('click', () => env.pause(true));
    $('rh-pausebox').addEventListener('click', e => {
      const p = e.target.closest('[data-p]'); if (!p) return;
      if (p.dataset.p === 'resume') env.pause(false);
      else if (p.dataset.p === 'photo') { $('rh-pausebox').hidden = true; G.Photo.open(race, env.core()); }
      else if (p.dataset.p === 'restart') { env.pause(false); retry(); }
      else { env.pause(false); quit(); }
    });
  }
  // a floating thumb stick: it appears wherever the left thumb lands, and sliding sideways steers in proportion
  const pull = { dy: 0, since: 0 };
  function stick(el) {
    const base = el.querySelector('.base'), knob = el.querySelector('.knob'); let id = null, ox = 0, oy = 0, t0 = 0, x0 = 0, y0 = 0;
    const put = (x, y) => { const r = el.getBoundingClientRect(); ox = clamp(x - r.left, 56, r.width - 56); oy = clamp(y - r.top, 56, r.height - 56); base.style.left = knob.style.left = ox + 'px'; base.style.top = knob.style.top = oy + 'px'; knob.style.transform = ''; };
    const move = e => {
      const r = el.getBoundingClientRect(), dx = e.clientX - r.left - ox, v = clamp(dx / 46, -1, 1), m = Math.abs(v) < 0.07 ? 0 : (Math.abs(v) - 0.07) / 0.93;
      ctl.analog = Math.sign(v) * Math.pow(m, 1.15);
      const dy = e.clientY - r.top - oy; if (dy > 62 && pull.dy <= 62) pull.since = performance.now(); pull.dy = dy;
      knob.style.transform = `translate(${clamp(dx, -46, 46)}px, ${clamp(dy, -14, 40)}px)`;
    };
    el.addEventListener('pointerdown', e => {
      if (id !== null) return; e.preventDefault(); e.stopPropagation(); id = e.pointerId; try { el.setPointerCapture(id); } catch (x) { /* ignore */ }
      el.classList.add('down'); put(e.clientX, e.clientY); ctl.analog = 0; pull.dy = 0; t0 = performance.now(); x0 = e.clientX; y0 = e.clientY;
    });
    el.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
    const up = e => { if (e.pointerId !== id) return; id = null; ctl.analog = 0; pull.dy = 0; if (performance.now() - t0 < 230 && Math.hypot(e.clientX - x0, e.clientY - y0) < 14) ctl.item = true; el.classList.remove('down'); base.style.left = base.style.top = knob.style.left = knob.style.top = ''; knob.style.transform = ''; };
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, up);
  }
  function setText(id, v) { if (last[id] !== v) { last[id] = v; $(id).textContent = v; } }

  const UI = {
    ctl: null,
    openDaily, closeDaily, dailyBadge, trafficPick,
    platform() { if (keyRace) keyBar(keyRace); },
    dailyEvent(kind, ev) { const got = progress(ev, false, kind); if (got.length) env.write(); return got; },
    init(e) {
      env = e; save = env.save; ctl = this.ctl = { left: false, right: false, drift: false, brake: false, item: false, analog: 0 };
      S = { page: 'hub', track: 'sunny', cup: 'sprint', look: null };
      root = $('race'); hud = $('racehud');
      root.querySelector('.rc-body').addEventListener('click', onTap);
      $('rc-back').addEventListener('click', () => { G.Audio.play('click'); if (S.page === 'upgrade' && S.tcat) { S.tcat = null; S.tsel = null; render(); return; } if (S.page === 'hub' || S.page === 'traffic') env.menu(); else go(flow.prev[S.page] ? flow.prev[S.page]() : 'hub'); });
      buildHud();
    },
    open(page) {
      if (!ownedCars().some(c => c.id === save.race.car)) save.race.car = ownedCars()[0].id;
      S.page = page || 'hub'; render();
    },
    pressed() { const p = ctl.item; ctl.item = false; return p; },
    // ---- called by the race ----
    begin(r) {
      last = {}; race = r; bannerEl.innerHTML = ''; countEl.textContent = ''; $('rh-pausebox').hidden = true;
      G.applyTint(hud, r.def.theme); G.applyTint($('rc-results'), r.def.theme); G.applyTint($('race'), r.def.theme);
      hud.classList.toggle('tilt', !!env.tilting()); hud.classList.toggle('auto', save.race.drift !== 'manual');
      hud.classList.toggle('solo', r.mode === 'time' || r.mode === 'traffic'); hud.classList.toggle('lapmode', r.mode === 'lap' || r.mode === 'traffic'); hud.classList.toggle('trafficmode', r.mode === 'traffic'); hud.classList.toggle('pedals', !!r.freeRoam); ctl.gas = false; ctl.pedalBrake = false;
      $('rh-lights').className = r.mode === 'lap' ? 'on' : '';   // F1 lights for lap races; Traffic counts 3-2-1 setText('rh-gap', '');
      $('rh-elim').hidden = r.mode !== 'elim';
      miniBase = document.createElement('canvas'); miniBase.width = 150; miniBase.height = 110;
      mini = r.city ? r.drawMini(miniBase) : drawMap(miniBase, r.track, { w: 3.4, pad: 9, color: 'rgba(235,242,255,.95)' });
      hud.classList.toggle('citymode', !!r.city); ['stick', 'arrows', 'wheel'].forEach(s => hud.classList.toggle('steer-' + s, (save.race.steer || 'stick') === s)); ctl.left = ctl.right = false; ctl.wheelAng = 0; if (r.city) setTimeout(() => $('rh-hint').classList.remove('on'), 4500);
      miniBase.getContext('2d').globalAlpha = 1;
      keyBar(r);
      const hint = $('rh-hint');
      if (G.pc && r.mode === 'traffic' && r.freeRoam) hint.innerHTML = '<b>Doha free roam</b><span>W to drive, S to brake or reverse, A and D to steer. Drag the mouse to look around</span>'; else
      hint.innerHTML = r.mode === 'traffic' ? (r.freeRoam ? '<b>Doha free roam</b><span>Hold GAS to drive, BRAKE to slow down or reverse. Drag anywhere to look around</span>' : r.tmode === 'check' ? '<b>Checkpoint rush</b><span>Reach every gate before the clock runs out</span>' : '<b>Cut up the traffic</b><span>Pass cars close to build your multiplier. Do not crash</span>') : r.mode === 'lap' ? '<b>Lights out and away we go</b><span>Five red lights come on one by one. Go when they all switch off</span>' : save.race.played < 4 ? (save.race.drift === 'manual' ? (G.pc ? '<b>Hold Space in a corner</b>' : '<b>Hold DRIFT in a corner</b>') + '<span>Let go when the sparks turn blue, orange or purple for a boost</span>' : G.pc ? '<b>Just steer into the corners</b><span>The car drifts by itself. Press E to use items, S to brake</span>' : '<b>Just steer into the corners</b><span>The car drifts by itself. Tap the screen to use items, pull back to brake</span>') : '';
      hint.classList.toggle('on', !!hint.innerHTML);
      setText('rh-of', '/ ' + r.karts.length);
    },
    count(n) {
      if (race && race.mode === 'lap') {        // five red lights, then lights out
        const L = $('rh-lights');
        if (n === 0) { L.className = 'on out'; setTimeout(() => { L.className = ''; $('rh-hint').classList.remove('on'); }, 900); countEl.textContent = 'GO!'; countEl.className = 'on go'; setTimeout(() => { countEl.className = ''; }, 700); }
        return;
      }
      countEl.textContent = n > 0 ? String(n) : 'GO!';
      countEl.className = 'on ' + (n > 0 ? 'n' : 'go'); void countEl.offsetWidth;
      countEl.style.animation = 'none'; void countEl.offsetWidth; countEl.style.animation = '';
      if (n === 0) { setTimeout(() => { countEl.className = ''; $('rh-hint').classList.remove('on'); }, 800); }
    },
    banner(text, kind, small) {
      const b = document.createElement('div'); b.className = 'rb ' + (kind || '') + (small ? ' small' : ''); b.textContent = text;
      while (bannerEl.children.length > 2) bannerEl.firstChild.remove();
      bannerEl.appendChild(b); setTimeout(() => b.remove(), kind === 'first' ? 1000 : small ? 1100 : 1700);
    },
    hud(r) {
      hud.classList.toggle('auto', save.race.drift !== 'manual');
      if (last.fin !== (r.state === 'done')) { last.fin = r.state === 'done'; hud.classList.toggle('fin', last.fin); }
      const p = r.player; if (!p) return;
      if ((save.race.steer || 'stick') === 'wheel') {
        const half = (save.race.wheelDeg || 540) / 2, now2 = performance.now(), dt2 = Math.min(0.05, (now2 - (last.wt || now2)) / 1000); last.wt = now2;
        if (!ctl.wheelHeld) { const a = ctl.wheelAng || 0, step = 900 * dt2; ctl.wheelAng = Math.abs(a) < step ? 0 : a - Math.sign(a) * step; }
        ctl.analog = clamp((ctl.wheelAng || 0) / half, -1, 1);
        const w = $('rh-wheel').firstChild; w.style.transform = 'rotate(' + (ctl.wheelAng || 0).toFixed(1) + 'deg)';
        setText('rh-wdeg', Math.round(ctl.wheelAng || 0) + '°');
      }
      if (r.city) {
        setText('rh-lap', (p.prog * 2 / 1000).toFixed(1) + ' km'); setText('rh-time', Math.round(Math.abs(p.fs) * 3.6) + ' km/h');
        const tf = r.traffic;
        if (last.tfs !== tf.score) { last.tfs = tf.score; setText('rh-tf-score', tf.score.toLocaleString()); }
        const mt = 'x' + (tf.mult % 1 ? tf.mult.toFixed(1) : tf.mult); if (last.tfm !== mt) { last.tfm = mt; setText('rh-tf-mult', mt); $('rh-tf').classList.toggle('hot', tf.mult >= 3); }
        $('rh-tf-combo').style.width = (tf.mult > 1 ? clamp(tf.comboT / 6, 0, 1) * 100 : 0) + '%';
        if (r.fun) {
          const h = r.fun.hudLine(), txt = `<span class="ci-tok">◆ ${h.found}/${h.total}</span><span>Jump ${h.jump} m</span>` + (h.fines ? `<span class="ci-fine">${h.fines} radar ${h.fines === 1 ? 'fine' : 'fines'} · QR ${h.fineTotal.toLocaleString()}</span>` : '');
          if (last.ci !== txt) { last.ci = txt; $('rh-cityinfo').innerHTML = txt; }        }
        // the speed limit where you are, red when you're over it; the white flash of a radar
        const lim = r.limit || 0, lk = lim + (r.speeding ? 'x' : '');
        if (last.lim !== lk) { last.lim = lk; setText('rh-limit-v', lim ? String(lim) : ''); $('rh-limit').classList.toggle('on', !!lim); $('rh-limit').classList.toggle('over', !!r.speeding); }
        if (r.screenFlash) { r.screenFlash = 0; const f = $('rh-flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); }
        const now = performance.now();
        if (mini && now - lastMini > 60) {
          lastMini = now; const c = $('rh-map'), x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height); const mm = r.miniLive ? r.miniLive(x, c.width, c.height) : (x.drawImage(miniBase, 0, 0), mini); if (r.fun) r.fun.drawMini(x, mm);
          const px = p.x * mm.sc + mm.ox, py = p.z * mm.sc + mm.oy;
          x.save(); x.translate(px, py); x.rotate(p.yaw); x.beginPath(); x.moveTo(0, -7); x.lineTo(5, 5); x.lineTo(0, 2.5); x.lineTo(-5, 5); x.closePath(); x.fillStyle = '#ffbf4d'; x.fill(); x.lineWidth = 1.5; x.strokeStyle = '#000'; x.stroke(); x.restore();
        }
        return;
      }
      const showPlace = r.mode !== 'time';
      setText('rh-pos', showPlace ? String(p.finished && p.place ? p.place : p.place) : '');
      const lap = clamp(Math.floor(p.prog / r.track.N) + 1, 1, r.laps);
      if (r.traffic) { const tl = Math.max(0, r.timeLeft); setText('rh-lap', r.freeRoam ? (Math.max(0, p.prog) * r.track.ds / 1000).toFixed(1) + ' km' : Math.floor(tl / 60) + ':' + String(Math.floor(tl % 60)).padStart(2, '0')); setText('rh-time', Math.round(Math.abs(p.fs) * 3.6 * 1.9) + ' km/h'); }
      else {
        setText('rh-lap', r.mode === 'elim' ? 'LAP ' + Math.max(1, lap) : 'LAP ' + lap + '/' + r.laps);
        setText('rh-time', fmt(r.state === 'race' || r.state === 'done' ? r.t : 0));
      }
      { const sp = p.boosting ? 0.95 : clamp((Math.abs(p.fs) - 42) / 70, 0, 0.5); if (last.sp !== (sp * 20 | 0)) { last.sp = sp * 20 | 0; hud.style.setProperty('--sp', sp.toFixed(2)); } }
      setText('rh-kmh', String(Math.round(Math.abs(p.fs) * 3.6 * 1.5)));
      // item slot
      const slot = $('rh-item'), icon = $('rh-icon');
      let key = '';
      if (p.roulette > 0) { const items = G.RACE_ITEMS; const idx = Math.floor(r.t * 14 + performance.now() / 70) % items.length; key = 'r' + idx; if (last.icon !== key) { last.icon = key; icon.innerHTML = G.raceItemIcon(items[idx].id); } }
      else if (p.item) { key = p.item.id; if (last.icon !== key) { last.icon = key; icon.innerHTML = G.raceItemIcon(key); } }
      else if (last.icon !== '') { last.icon = ''; icon.innerHTML = ''; }
      if (p.roulette > 0 && !last.lk) { last.lk = 1; hud.classList.remove('lucky'); void hud.offsetWidth; hud.classList.add('lucky'); } else if (!(p.roulette > 0)) last.lk = 0;
      slot.classList.toggle('full', !!p.item && !(p.roulette > 0)); slot.classList.toggle('spin', p.roulette > 0);
      setText('rh-uses', p.item && p.item.uses > 1 ? '×' + p.item.uses : '');
      { const H = { nitro: 'Tap to get a boost!', nitro3: 'Tap for a boost! (3 left)', rocket: 'Tap to fire at the next racer!', bouncer: 'Tap to roll a bounce ball!', oil: 'Tap to oil them!', mine: 'Tap to drop a mine!', shield: 'Tap to raise your shield!', shockwave: 'Tap to shock everyone ahead!', overdrive: 'Tap to go unstoppable!', rail: 'Tap to ride the rocket rail!' };
        const t = p.roulette > 0 ? 'Rolling…' : p.item ? (p.item.id === 'nitro3' ? 'Tap for a boost! (' + p.item.uses + ' left)' : H[p.item.id] || 'Tap the screen to use') : '';
        const box = $('rh-itemhint'); if (last.hint !== t) { last.hint = t; box.textContent = t; box.parentNode.classList.toggle('has', !!p.item || p.roulette > 0); box.classList.toggle('go', !!p.item && !(p.roulette > 0)); } }
      // pulling the stick right back brakes (a firm pull held for a moment, so it never happens by accident)
      ctl.brake = pull.dy > 62 && performance.now() - pull.since > 260;
      // drift charge
      const dm = $('rh-drift'), st = p.drifting ? p.driftStage : 0;
      dm.className = 'rh-meter' + (p.drifting ? ' on s' + st : '');
      dm.firstChild.style.width = p.drifting ? Math.min(100, p.driftT / 2.5 * 100) + '%' : '0%';
      if (r.traffic) {
        const tf = r.traffic;
        if (last.tfs !== tf.score) { last.tfs = tf.score; setText('rh-tf-score', tf.score.toLocaleString()); }
        const mt = 'x' + (tf.mult % 1 ? tf.mult.toFixed(1) : tf.mult);
        if (last.tfm !== mt) { last.tfm = mt; setText('rh-tf-mult', mt); $('rh-tf').classList.toggle('hot', tf.mult >= 3); }
        $('rh-tf-combo').style.width = (tf.mult > 1 ? clamp(tf.comboT / 6, 0, 1) * 100 : 0) + '%';
      }
      if (r.mode === 'lap' || r.mode === 'traffic') {
        if (r.mode === 'lap' && (r.state === 'count' || r.state === 'intro')) { const lit = r.state === 'count' ? Math.min(5, Math.floor(r.stateT / 0.55) + 1) : 0; if (last.lit !== lit) { last.lit = lit; [...$('rh-lights').children].forEach((e, i) => e.classList.toggle('lit', i < lit)); } }
        if (r.state === 'race' && r.sorted && performance.now() - (last.gap || 0) > 400) {   // gap to the car ahead and behind, in seconds
          last.gap = performance.now(); const i = r.sorted.indexOf(p), v = Math.max(12, Math.abs(p.fs)), sec = q => Math.abs(q.prog - p.prog) * r.track.ds / v;
          const a = r.sorted[i - 1], b = r.sorted[i + 1];
          setText('rh-gap', (a ? a.def.name + ' ahead ' + sec(a).toFixed(1) + 's' : 'Leading') + (b ? '  ·  ' + b.def.name + ' behind ' + sec(b).toFixed(1) + 's' : ''));
        }
      }
      // leaderboard of the field
      if (r.sorted && (performance.now() - (last.board || 0) > 250)) {
        last.board = performance.now();
        const own = r.sorted.indexOf(p), from = clamp(own - 2, 0, Math.max(0, r.sorted.length - 5)), rows = r.sorted.slice(from, from + 5), lead = r.sorted[0];
        const gapOf = k => { if (r.mode !== 'lap' || k === lead) return ''; return '<em>+' + ((lead.prog - k.prog) * r.track.ds / Math.max(14, Math.abs(lead.fs))).toFixed(1) + '</em>'; };
        $('rh-board').innerHTML = rows.map((k, i) => `<li class="${k.human ? 'me' : ''}"><b>${from + i + 1}</b><i style="background:${hex(k.paint)}"></i><span>${k.human ? 'You' : k.def.name}</span>${gapOf(k)}</li>`).join('');
      }
      if (r.mode === 'elim') { const e = $('rh-elim'); const s = Math.max(0, Math.ceil(r.elimT)); const t = r.state === 'race' ? 'Next knock-out in ' + s + 's · ' + r.karts.filter(k => !k.out).length + ' left' : ''; if (last.elim !== t) { last.elim = t; e.textContent = t; } }
      // mini map
      const now = performance.now();
      if (mini && now - lastMini > 45) {
        lastMini = now;
        const c = $('rh-map'), x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height); x.drawImage(miniBase, 0, 0);
        const rank = [...r.karts].sort((a, b) => (a.human ? 1 : 0) - (b.human ? 1 : 0));
        for (const k of rank) { if (k.out) continue; const px = k.x * mini.sc + mini.ox, py = k.z * mini.sc + mini.oy; x.beginPath(); x.arc(px, py, k.human ? 5.2 : 3.2, 0, 7); x.fillStyle = k.human ? '#fff' : hex(k.paint); x.fill(); x.lineWidth = k.human ? 2.4 : 1.2; x.strokeStyle = k.human ? '#ff6a1f' : 'rgba(0,0,0,.7)'; x.stroke(); }
      }
    },
    end() { },
    pauseShow(on) { $('rh-pausebox').hidden = !on; },
    hudClear() { bannerEl.innerHTML = ''; countEl.className = ''; }
  };

  // ---------- results ----------
  function finished(res) {
    setTimeout(() => G.Board.submit(save), 1500);
    if (res && res.cond === 'rain' && res.player && res.player.place === 1) G.Achievements.event('rainwin');
    setTimeout(() => G.Achievements.check(), 2500);              // new records go to the online boards if you joined
    const R = save.race, you = res.player, place = you.place, cc = save.race.cc;
    if (!env.alive()) return;
    if (R.mode === 'traffic' && res.traffic) {
      const tf = res.traffic, key = S.track + ':' + (R.tmode || 'attack'), best = R.trafficBest = R.trafficBest || {}, old = best[key] || 0, record = tf.score > old;
      if (record) best[key] = tf.score;
      const reward = Math.round(tf.score / 40) + (record ? 150 : 0);
      R.played++; save.coins += reward;
      const doneTf = progress({ score: tf.score, near: tf.near }, false, 'traffic'); env.write();
      for (const c of doneTf) env.toast('Challenge: ' + c.text + ' +' + c.reward, 'gold');
      const el = $('rc-results');
      el.innerHTML = `<div class="rr-card tf-res"><p class="rr-sub">${G.raceTrack(S.track).name} · ${R.tmode === 'check' ? 'Checkpoint rush' : 'Time attack'}</p><h2>${record ? 'New best' : R.tmode === 'check' ? 'Out of time' : 'Time up'}</h2>
        <div class="tf-big"><b>${tf.score.toLocaleString()}</b><span>points</span></div>
        <div class="tf-stats"><span><b>${tf.near}</b>near misses</span><span><b>x${tf.mult}</b>best multiplier</span><span><b>${R.tmode === 'check' ? tf.cps : tf.crashes}</b>${R.tmode === 'check' ? 'checkpoints' : 'crashes'}</span></div>
        <p class="rr-sub">Best ${Math.max(old, tf.score).toLocaleString()} pts</p>
        <div class="rr-reward"><span class="coin"></span><b>+${reward}</b></div>
        <div class="rr-actions"><button class="btn primary" data-r="again"><span>Drive again</span></button><button class="btn dark" data-r="menu"><span>Traffic menu</span></button></div></div>`;
      el.hidden = false; el.dataset.next = ''; $('racehud').classList.add('over');
      return;
    }
    R.played++; if (place === 1 && R.mode !== 'time') R.wins++;
    const mult = { easy: 0.7, normal: 1, hard: 1.4 }[cc] || 1;
    let reward = R.mode === 'time' ? 40 : Math.round([160, 120, 90, 70, 55, 40, 30, 25][place - 1] * mult);
    let info = [];
    const condMul = { night: 1.15, rain: 1.25 }[res.cond] || 1;
    if (condMul > 1) { reward = Math.round(reward * condMul); info.push((res.cond === 'rain' ? 'Rain' : 'Night') + ' bonus +' + Math.round((condMul - 1) * 100) + '%'); }
    if (R.mode === 'lap') {
      reward = Math.round(reward * 1.15);
      const bl = res.best, ms = Math.round(bl * 1000); R.lapBest = R.lapBest || {};
      if (bl > 0 && (!R.lapBest[S.track] || ms < R.lapBest[S.track])) { R.lapBest[S.track] = ms; info.push('New lap record ' + fmt(bl)); reward += 60; }
      else if (bl > 0) info.push('Fastest lap ' + fmt(bl));
    }
    if (R.mode === 'time') {
      const ms = Math.round(res.time * 1000), old = R.best[S.track];
      if (!old || ms < old) { R.best[S.track] = ms; info.push('New best time'); reward += 80; }
    }
    let table, title = place === 1 ? 'Victory' : 'Race over', next = null, sub = '';
    if (careerRun) {
      const out = G.Career.record(save, careerRun.s, res);
      table = out.table; info.push(...out.info); reward += out.prize;
      sub = careerRun.s.name + ' · Round ' + out.round + ' of ' + careerRun.s.tracks.length;
      if (out.last) { title = out.rank === 1 ? 'Champion' : 'Season over'; careerRun = null; } else next = 'cnext';
      const doneC = progress(res, false); for (const c of doneC) info.push('Challenge: ' + c.text + ' +' + c.reward);
      save.coins += reward; env.write();
      showResults({ title, sub, table, reward, info, next, place, mode: R.mode, res, cup: true });
      return;
    }
    if (cupRun) {
      const pts = {}; res.list.forEach((k, i) => { cupRun.points[k.def.name] += G.RACE_POINTS[i]; pts[k.def.name] = G.RACE_POINTS[i]; });
      cupRun.results.push(place);
      const last = cupRun.idx + 1 >= cupRun.cup.tracks.length;
      const table2 = Object.entries(cupRun.points).sort((a, b) => b[1] - a[1]);
      table = table2.map(([n, p], i) => ({ place: i + 1, name: n, pts: p, add: pts[n], you: n === you.def.name }));
      sub = `${cupRun.cup.name} · Race ${cupRun.idx + 1} of ${cupRun.cup.tracks.length}`;
      if (last) {
        const rank = table.find(t => t.you).place; const key = cupRun.cup.id + ':' + cupRun.cc;
        if (!R.cups[key] || rank < R.cups[key]) R.cups[key] = rank;
        const bonus = [400, 260, 180, 0, 0, 0, 0, 0][rank - 1] * mult; reward += Math.round(bonus);
        title = rank === 1 ? 'Cup champion' : 'Cup finished'; info.push('Cup finish ' + G.ordinal(rank));
        next = null;
      } else next = 'next';
      // the next race starts you where the points say
      const sorted = table2.map(t => t[0]);
      cupRun.order = cupRun.field.map(f => sorted.indexOf(f.name));
    } else {
      table = res.list.map((k, i) => ({ place: i + 1, name: k.human ? 'You' : k.def.name, time: k.finished ? k.finishTime : 0, you: k.human, out: k.out }));
      if (R.mode === 'lap' && table[0] && table[0].time) table.forEach((t, i) => { if (i && t.time) t.gap = t.time - table[0].time; });
      sub = G.raceTrack(S.track).name + ' · ' + G.RACE_MODES[R.mode].name;
    }
    const doneNow = progress(res, !!(cupRun && cupRun.idx + 1 >= cupRun.cup.tracks.length));
    for (const c of doneNow) { info.push('Challenge: ' + c.text + ' +' + c.reward); }
    save.coins += reward; env.write();
    showResults({ title, sub, table, reward, info, next, place, mode: R.mode, res, cup: !!cupRun });
  }
  function showResults(d) {
    const el = $('rc-results');
    const rows = d.table.map(t => `<li class="${t.you ? 'me' : ''}"><b>${t.place}</b><span>${t.name}</span><em>${d.cup ? t.pts + (t.add ? ' <small>+' + t.add + '</small>' : '') : d.mode === 'time' ? '' : t.out ? 'Out' : t.gap ? '+' + t.gap.toFixed(3) : t.time ? fmt(t.time) : '—'}</em></li>`).join('');
    const timeInfo = d.mode === 'time' ? `<div class="rr-time"><span>Time</span><b>${fmt(d.res.time)}</b><span>Best lap</span><b>${fmt(d.res.best)}</b></div>` : '';
    el.innerHTML = `<div class="rr-card"><p class="rr-sub">${d.sub}</p><h2>${d.title}</h2>${d.mode === 'time' ? '' : `<div class="rr-place"><b>${G.ordinal(d.place)}</b><span>place</span></div>`}${timeInfo}
      <ol class="rr-table">${rows}</ol>
      <div class="rr-reward"><span class="coin"></span><b>+${d.reward}</b>${d.info.length ? `<em>${d.info.join(' · ')}</em>` : ''}</div>
      <div class="rr-actions">${d.next ? '<button class="btn primary" data-r="next"><span>Next race</span></button>' : '<button class="btn primary" data-r="again"><span>Race again</span></button>'}<button class="btn dark" data-r="menu"><span>Race menu</span></button></div></div>`;
    el.hidden = false; el.dataset.next = d.next || '';
    $('racehud').classList.add('over');
  }
  function retry() {
    const R = save.race;
    if (cupRun) race = startRace(cupRun.cup.tracks[cupRun.idx], cupRun.field, cupRun.order);
    else if (R.mode === 'traffic') { const field = G.makeLapField(save, lapCar(), 'normal').slice(0, 1); race = R.tmode === 'free' ? env.startRace({ track: 'city', mode: 'city', field, start: [0], startAt: R.cityStart || 'corniche', time: R.cityTime || 'night', weather: R.cityWeather || 'clear', onFinish: finished }) : startRace(S.track, field, [0]); }
    else if (R.mode === 'lap') { const field = G.makeLapField(save, lapCar(), R.cc); race = startRace(S.track, field, gridFor(field)); }
    else { const solo = R.mode === 'time', field = G.makeField(save, R.car, R.cc, solo); race = startRace(S.track, field, solo ? [0] : gridFor(field)); }
  }
  function quit() { G.Photo.close(); $('rc-results').hidden = true; $('racehud').classList.remove('over'); cupRun = null; const wasCareer = !!careerRun; careerRun = null; env.stopRace(); if (wasCareer) return UI.open('career'); UI.open(save.race.mode === 'traffic' ? 'traffic' : save.race.mode === 'lap' ? 'hub' : 'mode'); }
  function resultTap(e) {
    const b = e.target.closest('[data-r]'); if (!b) return;
    G.Audio.play('click'); $('rc-results').hidden = true; $('racehud').classList.remove('over');
    if (b.dataset.r === 'next' && $('rc-results').dataset.next === 'cnext') { S.series = careerRun ? careerRun.s.id : S.series; careerRun = null; env.stopRace(); UI.open('career'); return; }
    if (b.dataset.r === 'next') { cupRun.idx++; race = startRace(cupRun.cup.tracks[cupRun.idx], cupRun.field, cupRun.order); }
    else if (b.dataset.r === 'again' && S.career) { careerRun = null; env.stopRace(); UI.open('career'); }
    else if (b.dataset.r === 'again') { if (cupRun) cupRun = null; begin(); }
    else { cupRun = null; careerRun = null; env.stopRace(); UI.open(S.career ? 'career' : save.race.mode === 'traffic' ? 'traffic' : save.race.mode === 'lap' ? 'hub' : 'mode'); }
  }
  UI.resultTap = resultTap;
  UI.daily = daily; UI.progress = progress; UI.claimLogin = claimLogin;
  UI.fmt = fmt;
  G.RaceUI = UI;
})(globalThis.G);
