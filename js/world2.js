// Ramp Rush world 2: three new places (a red-rock canyon, an aircraft carrier at sea, a snow peak) and twelve
// levels after Prism Canyon, ending with a boss: the Iron Leviathan on the carrier's deck.
(function (G) {
  const T = THREE, M = G.Models, mesh = M.mesh, std = M.std, glow = M.glow;
  const { many, side, along, rnd, pick } = G.Themes.kit, TILE = G.TILE, wrap = G.Land.wrap;
  // tables elsewhere (card colours, sounds, level art) fall back to the place each one is built from
  G.THEME_BASE = Object.assign(G.THEME_BASE || {}, { canyon: 'desert', carrier: 'coast', peak: 'mountains' });

  // ---------- places ----------
  const desert = G.Themes.desert, mountains = G.Themes.mountains, coast = G.Themes.coast;
  G.Themes.canyon = Object.assign({}, desert, {
    sky: ['#8a2c1c', '#ffa860'], fog: 0xc8734a, hemi: [0xffd8b8, 0x7a3a20, 0.85], sun: [0xffc080, 2.2], curb: 0xe0501c, bump: 0xa8562e,
    tile(root, theme) {
      desert.tile(root, theme);
      // sheer canyon walls close to the track
      const layers = wrap(std(0xffffff, 0.95, 0, { vertexColors: true, flatShading: true }), 'sandstone', 22);
      many(root, G.Surfaces.mesa(9, ['#7a2e1c', '#9a4426', '#6a2616', '#b05a32', '#8a3a20']), layers, 10, (i, d) => {
        const h = rnd(55, 95);
        d.position.set(side(i) * rnd(46, 62), h / 2 - 1, along(i, 10)); d.scale.set(rnd(18, 30), h, rnd(26, 44)); d.rotation.y = rnd(0, 6);
        return pick([0xffffff, 0xf0d8c8, 0xe0c0a8]);
      });
      // a natural stone arch over the course now and then
      const arch = std(0x9a4628, 0.95, 0, { flatShading: true });
      const a = mesh(new T.TorusGeometry(26, 5, 6, 14, Math.PI), arch, root, 0, -2, -TILE * 0.55, false); a.scale.set(1, 1.3, 1);
    }
  });
  G.Themes.peak = Object.assign({}, mountains, {
    sky: ['#2a4f9a', '#f2d0c0'], fog: 0xd8dcec, hemi: [0xf2f4ff, 0x6a7890, 1.0], sun: [0xffe0c8, 2.0], curb: 0xff3a5a,
    tile(root, theme) {
      mountains.tile(root, theme);
      const stone = wrap(std(0xffffff, 0.85, 0, { vertexColors: true, flatShading: true }), 'granite', 24, { keep: 0.85 });
      many(root, G.Surfaces.peak(41, '#55607a', '#ffffff', 0.38), stone, 6, (i, d) => {
        const h = rnd(70, 140), r = rnd(30, 55);
        d.position.set(side(i) * rnd(70, 100), h / 2 - 3, along(i, 6)); d.scale.set(r, h, r); d.rotation.y = rnd(0, 6);
      });
      // ski-lift pylons climbing the slope
      const steel = std(0x6a7280, 0.45, 0.8);
      many(root, new T.BoxGeometry(0.8, 22, 0.8), steel, 8, (i, d) => { d.position.set(side(i) * 34, 11, along(i, 8)); });
      many(root, new T.BoxGeometry(9, 0.6, 0.6), steel, 8, (i, d) => { d.position.set(side(i) * 34, 22, along(i, 8)); });
    }
  });
  G.Themes.carrier = Object.assign({}, coast, {
    sky: ['#4a74a0', '#d2e0ec'], fog: 0x9cb2c6, hemi: [0xdce8f4, 0x5a6470, 1.0], sun: [0xfff0d8, 2.0], curb: 0xffd21a, bump: 0x5a6068,
    dust: [0xb0b4ba, 0x8a8e94],
    land: { set: 'asphalt', size: 7, tint: [0.62, 0.66, 0.72], lanes: true, matte: 0.3 },
    bumpSet: ['asphalt', 4],
    tile(root, theme) {
      const DECK = 21;
      const sea = std(theme.wet ? 0x26404e : 0x0a4a66, 0.2, 0.0, { envMapIntensity: 0.6 });
      const hull = std(0x4c5560, 0.6, 0.4), deckEdge = std(0x2c3036, 0.8, 0.2), paint = std(0xf2f2ee, 0.6), yellow = std(0xffd21a, 0.6);
      for (const s of [-1, 1]) {
        const w = mesh(new T.PlaneGeometry(800, TILE), sea, root, s * (DECK + 400), -14, -TILE / 2, false); w.rotation.x = -Math.PI / 2;
        mesh(new T.BoxGeometry(1.2, 15, TILE), hull, root, s * (DECK + 0.6), -7, -TILE / 2, false);           // the ship's side
        mesh(new T.BoxGeometry(0.6, 0.5, TILE), deckEdge, root, s * (DECK - 0.3), 0.25, -TILE / 2, false);
        mesh(new T.BoxGeometry(0.25, 0.03, TILE), yellow, root, s * 14.5, 0.03, -TILE / 2, false);
      }
      // the island: the carrier's tower, once a tile on the right
      const tower = new T.Group(); tower.position.set(DECK - 6, 0, -TILE * 0.4); root.add(tower);
      mesh(new T.BoxGeometry(8, 16, 30), hull, tower, 0, 8, 0);
      mesh(new T.BoxGeometry(6, 6, 18), std(0x59626e, 0.6, 0.4), tower, 0, 19, -2);
      mesh(new T.BoxGeometry(0.4, 14, 0.4), std(0x9aa2ac, 0.4, 0.8), tower, 0, 29, -4);
      mesh(new T.BoxGeometry(6.2, 1.2, 18.2), std(0x101820, 0.2, 0.6), tower, 0, 17, -2);                     // bridge windows
      mesh(new T.PlaneGeometry(10, 3), new T.MeshBasicMaterial({ map: G.banner('77', '#4c5560', '#ffffff') }), tower, -4.02, 10, 0, false).rotation.y = -Math.PI / 2;
      // parked jets beside the runway
      const jetMat = std(0x7a8490, 0.5, 0.5), canopy = std(0x1a2a3a, 0.1, 0.8);
      const jet = (x, z, yaw) => {
        const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = yaw; root.add(g);
        mesh(new T.CylinderGeometry(0.7, 0.9, 13, 10).rotateX(Math.PI / 2), jetMat, g, 0, 1.7, 0);
        mesh(new T.ConeGeometry(0.7, 3, 10).rotateX(-Math.PI / 2), jetMat, g, 0, 1.7, -8);
        mesh(new T.BoxGeometry(10, 0.15, 4), jetMat, g, 0, 1.6, 1.5);
        mesh(new T.BoxGeometry(0.15, 3, 2.4), jetMat, g, 0, 3.2, 5.4);
        mesh(new T.SphereGeometry(0.75, 10, 8).scale(1, 0.7, 2.2), canopy, g, 0, 2.5, -3.2);
      };
      for (let i = 0; i < 4; i++) jet(side(i) * 17.5, along(i, 4), side(i) * 0.6);
      // deck lights along the edges
      many(root, new T.BoxGeometry(0.3, 0.12, 0.3), glow(0x7ab8ff, 2), 40, (i, d) => d.position.set(side(i) * (DECK - 1.2), 0.08, along(i, 20)) && undefined);
    },
    // the boss: a crane-mech towering over the deck, and gantries carrying the other arms
    extra(root, level) {
      if (!level.boss) return;
      const armour = std(0x4a5262, 0.4, 0.8, { flatShading: true }), dark = std(0x22262e, 0.55, 0.7, { flatShading: true });
      const red = glow(0xff3a2a, 3), hot = glow(0x5ad8ff, 5);
      const g = new T.Group(); g.position.z = -level.boss.s - 4; root.add(g);
      const box = (w, h, d, mat, x, y, z) => mesh(new T.BoxGeometry(w, h, d), mat, g, x, y, z || 0, false);
      for (const s of [-1, 1]) { box(6, 30, 6, armour, s * 20, 15); box(7, 2, 7, red, s * 20, 22); box(8, 4, 8, dark, s * 20, 31); }
      box(48, 6, 8, dark, 0, 34); box(26, 12, 12, armour, 0, 42); box(14, 8, 10, dark, 0, 52);
      for (const s of [-1, 1]) box(3.2, 1.2, 0.4, hot, s * 3.4, 53, 5.1);
      box(30, 1, 12.4, red, 0, 38);
      mesh(new T.PlaneGeometry(24, 4.4), new T.MeshBasicMaterial({ map: G.banner('LEVIATHAN', '#22262e', '#5ad8ff') }), g, 0, 34, 4.1, false);
      for (const s of new Set(level.objects.filter(o => o.type === 'fist' && Math.abs(o.s - level.boss.s) > 1).map(o => o.s))) {
        const frame = new T.Group(); frame.position.z = -s; root.add(frame);
        for (const x of [-18, 18]) mesh(new T.BoxGeometry(2, 30, 2), armour, frame, x, 15, 0, false);
        mesh(new T.BoxGeometry(40, 3, 3), dark, frame, 0, 30, 0, false);
      }
    }
  });

  // ---------- levels ----------
  const coins = (s0, y0, n, ds, rise, x) => Array.from({ length: n }, (_, i) => ({ type: 'coin', s: s0 + i * ds, x: x || 0, y: y0 + Math.sin(Math.PI * i / (n - 1)) * rise }));
  const group = (type, s, list) => list.map(p => ({ type, s: s + (p[2] || 0), x: p[0], y: p[1] }));
  const wall = (s, rows, cols) => { const out = []; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out.push({ type: 'brick', s, x: -(cols - 1) + c * 2 + (r % 2) * 0.4, y: 0.45 + r * 0.9 }); return out; };
  const mover = (type, s, x, y, amp, speed, phase) => ({ type, s, x, y, move: { amp, speed, phase: phase || 0 } });
  const ring = (s, y, x, r) => ({ type: 'ring', s, x: x || 0, y, r: r || 4.2 });
  const pad = (s, power, x) => ({ type: 'pad', s, x: x || 0, y: 0, power });
  const vent = (s, x, power) => ({ type: 'vent', s, x: x || 0, y: 0, power: power || 17 });
  const field = (type, y, from, to, step) => { const lanes = [0, -3.5, 3, -1.5, 4.5, -5, 1.5], out = []; for (let s = from, i = 0; s < to; s += step, i++) out.push({ type, s, x: lanes[i % lanes.length], y }); return out; };
  // a course: launch ramp, bumps and objects spread over its length. k: 0..1 how hard
  function course(goal, k, theme, extras) {
    const H = 44 + k * 14, L = goal + 500;
    const bumps = [], objects = [];
    for (let s = 200, i = 0; s < L; s += 170 + i * 8, i++) bumps.push(i % 3 === 1 ? { type: 'wedge', s, len: 16 + k * 4, h: 3 + k * 1.2 } : { s, len: 40 + i * 6, h: 3 + Math.min(5, i * 0.6) + k * 1.5 });
    const block = { canyon: 'rock', peak: 'rock', carrier: 'crate' }[theme] || 'crate';
    objects.push(...coins(18, 22, 7, 8, 6), ring(68, 24, 0));
    for (let s = 120, i = 0; s < L; s += 115, i++) {
      const x = [0, -3, 3, -4.5, 4.5][i % 5];
      if (i % 4 === 0) objects.push(pad(s, 8 + (i % 2), x));
      if (i % 3 === 1) objects.push(ring(s + 30, 12 + (i % 4) * 3, -x));
      objects.push(...coins(s + 10, 7 + (i % 3) * 3, 7, 9, 6 + (i % 2) * 2, x * 0.5));
      if (i % 5 === 2) objects.push(...wall(s + 60, 3, 5));
      else objects.push(...group(block, s + 60, [[-x || 2, 0.7], [x || -2, 0.7, 10]]));
      if (i % 2) objects.push(mover('drone', s + 85, 0, 8 + (i % 3) * 2, 7 + k * 2, 1.6 + k * 0.8 + (i % 3) * 0.2, i));
    }
    objects.push(...field(block === 'crate' ? 'barrel' : 'rock', 0.75, L * 0.55, L + 300, 48 - k * 10));
    if (extras) objects.push(...extras);
    return { start: -110 - k * 20, ramp: [[-130 - k * 20, H, 0], [-106 - k * 20, H, 0], [-32, 7, 0], [0, 15 + k * 4, 0.5]], bumps, objects };
  }
  const L = (o, k, extras) => Object.assign({ width: 12, air: 1, surface: { roll: 1, grip: 1 } }, course(o.goal, k, o.theme, extras), o);
  const W2 = [
    L({ id: 'redrock', car: 'hopper', name: 'Red Rock Run', place: 'Red canyon', theme: 'canyon', note: 'World 2 begins: a fast run between canyon walls', card: 'linear-gradient(160deg,#b0402a 38%,#ffa860 50%,#7a2e1c 51%)', goal: 1500, reward: 1.9, weathers: ['day', 'night'] }, 0.1),
    L({ id: 'mesa', car: 'raptor', name: 'Mesa Leap', place: 'Red canyon', theme: 'canyon', note: 'Desert wind gusts across the mesas', card: 'linear-gradient(160deg,#9a3420 38%,#ffb070 52%,#6a2616 53%)', goal: 1600, reward: 1.9, wind: { force: 6, period: 5.6, phase: 0.3 }, weathers: ['day', 'night'] }, 0.2),
    L({ id: 'deck', car: 'falcon', name: 'Flight Deck', place: 'Aircraft carrier', theme: 'carrier', note: 'Steam catapults all down the runway', card: 'linear-gradient(160deg,#4a74a0 38%,#9cb2c6 50%,#4c5560 51%)', goal: 1650, reward: 1.95, weathers: ['day', 'night', 'rain'] }, 0.25, [pad(260, 10, 0), pad(520, 10, 3), pad(780, 10, -3), pad(1040, 10, 0)]),
    L({ id: 'summit', car: 'yeti', name: 'Summit Drop', place: 'Snow peak', theme: 'peak', note: 'Packed snow: grippy at first, slick near the top', card: 'linear-gradient(160deg,#2a4f9a 38%,#f2d0c0 50%,#e8eef8 51%)', goal: 1750, reward: 2, surface: { roll: 0.8, grip: 0.7 }, weathers: ['day', 'night'] }, 0.3),
    L({ id: 'gulch', car: 'bison', name: 'Dust Devil Gulch', place: 'Red canyon', theme: 'canyon', note: 'Thermal vents and whirling gusts', card: 'linear-gradient(160deg,#7a2a18 38%,#ff9a50 52%,#5a2010 53%)', goal: 1800, reward: 2, wind: { force: 8, period: 4.4, phase: 1.4 }, weathers: ['day', 'night'] }, 0.4, [vent(300, -3, 18), vent(560, 3, 18), vent(900, 0, 19), vent(1250, -4, 19)]),
    L({ id: 'catapult', car: 'starjet', name: 'Catapult Launch', place: 'Aircraft carrier', theme: 'carrier', note: 'The biggest ramp yet, straight off the bow', card: 'linear-gradient(160deg,#3a6490 38%,#bcd0e0 50%,#3c4550 51%)', goal: 2000, reward: 2.05, weathers: ['day', 'rain'] }, 0.55),
    L({ id: 'avalanche', car: 'bison', name: 'Avalanche Alley', place: 'Snow peak', theme: 'peak', note: 'Boulders roll across the slope', card: 'linear-gradient(160deg,#3a5a9a 38%,#e0e8f8 50%,#c8d4e8 51%)', goal: 1900, reward: 2.05, weathers: ['day', 'night'] }, 0.5, [mover('rock', 300, 0, 0.9, 8, 2, 0), mover('rock', 420, 0, 0.9, 8, 2.3, 2), mover('rock', 640, 0, 0.9, 9, 2.1, 1), mover('rock', 860, 0, 0.9, 9, 2.5, 3), mover('rock', 1100, 0, 0.9, 9, 2.4, 4)]),
    L({ id: 'stormdeck', car: 'tempest', name: 'Storm Deck', place: 'Aircraft carrier', theme: 'carrier', note: 'A gale across the deck: steer into the wind', card: 'linear-gradient(160deg,#2a4058 38%,#7a90a4 50%,#2c3238 51%)', goal: 1950, reward: 2.1, wind: { force: 9, period: 5, phase: 2 }, weathers: ['rain', 'night'] }, 0.6),
    L({ id: 'thinair', car: 'prism', name: 'Thin Air', place: 'Snow peak', theme: 'peak', note: 'Up here the air is thin: long, floaty flights', card: 'linear-gradient(160deg,#1a3a8a 38%,#d8c8f0 52%,#eef2fa 53%)', goal: 2400, reward: 2.15, zones: [{ from: 250, to: 520, g: 5 }, { from: 700, to: 1050, g: 4.6 }, { from: 1250, to: 1600, g: 4.3 }], weathers: ['day', 'night'] }, 0.6),
    L({ id: 'sunset-canyon', car: 'inferno', name: 'Canyon Sunset', place: 'Red canyon', theme: 'canyon', note: 'Narrow lines, big rings, no room for error', card: 'linear-gradient(160deg,#5a1a30 38%,#ff7a40 50%,#4a1a10 51%)', goal: 2100, reward: 2.2, width: 11, weathers: ['day', 'night'] }, 0.75),
    L({ id: 'iceberg', car: 'yeti', name: 'Iceberg Bay', place: 'Frozen sea', theme: 'arctic', note: 'Glassy ice and a crosswind off the sea', card: 'linear-gradient(160deg,#4f86d0 38%,#cfe6ff 50%,#9fd0ee 51%)', goal: 2150, reward: 2.2, surface: { roll: 0.55, grip: 0.5 }, wind: { force: 6, period: 6, phase: 0.6 }, weathers: ['day', 'night'] }, 0.8),
    L({ id: 'leviathan', car: 'titan', name: 'Iron Leviathan', place: 'Final boss, world 2', theme: 'carrier', note: 'A war machine guards the deck: get past its arms', card: 'linear-gradient(160deg,#0a1420 38%,#2a6a9a 52%,#1a1e24 53%)', goal: 2300, reward: 2.4, boss: { s: 620 }, weathers: ['night', 'rain'] }, 0.9,
      [mover('fist', 620, 0, 3, 9.5, 1.6, 0), mover('fist', 620, 0, 11.5, 9.5, 1.6, Math.PI), mover('fist', 1150, 0, 2.5, 10, 1.8, 1.2), mover('fist', 1650, 0, 3, 10, 2, 0.4), mover('fist', 1650, 0, 11, 10, 2, 3.5)])
  ];
  G.LEVELS.push(...W2);
  G.WORLD2 = W2[0].id;
  Object.assign(G.MISSIONS, {
    redrock: [['coins', 12], ['clean', 1], ['noboost', 600]],
    mesa: [['rings', 2], ['near', 6], ['nocoins', 1]],
    deck: [['speed', 260], ['rings', 2], ['combo', 5]],
    summit: [['flips', 2], ['smash', 8], ['safe']],
    gulch: [['air', 20], ['near', 8], ['pacifist', 1]],
    catapult: [['distance', 2200], ['speed', 300], ['clean', 1]],
    avalanche: [['near', 10], ['flips', 3], ['safe']],
    stormdeck: [['rings', 3], ['coins', 15], ['pacifist', 1]],
    thinair: [['air', 45], ['rings', 4], ['flips', 5]],
    'sunset-canyon': [['combo', 6], ['nocoins', 1], ['safe']],
    iceberg: [['speed', 280], ['near', 10], ['clean', 1]],
    leviathan: [['rings', 3], ['near', 12], ['safe']]
  });
})(globalThis.G);
