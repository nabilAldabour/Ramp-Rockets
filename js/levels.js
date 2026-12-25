// Level data. A level = its car + ramp shape + ground features + objects + theme.
// To add a level, append another entry; it appears in level selection automatically.
//   goal:    distance needed to win. Winning unlocks the next level.
//   ramp:    [distance, height, slope] points: flat top, one dip, then up to the lip at distance 0.
//   bumps:   {s, len, h} is a smooth hill centred on s; {type:'wedge', s, len, h} is a kicker starting at s.
//   objects: y is height above the ground. `move` makes one sway from side to side.
//   weathers: the conditions on offer (all of G.WEATHER when left out).
(function (G) {
  const coins = (s0, y0, n, ds, rise, x) =>
    Array.from({ length: n }, (_, i) => ({ type: 'coin', s: s0 + i * ds, x: x || 0, y: y0 + Math.sin(Math.PI * i / (n - 1)) * rise }));
  // list entries are [x, y, extraDistance]
  const group = (type, s, list) => list.map(p => ({ type, s: s + (p[2] || 0), x: p[0], y: p[1] }));
  const wall = (s, rows, cols) => {
    const out = [], R = rows || 4, C = cols || 6;
    for (let r = 0; r < R; r++)
      for (let c = 0; c < C; c++)
        out.push({ type: 'brick', s, x: -(C - 1) + c * 2 + (r % 2) * 0.4, y: 0.45 + r * 0.9 });
    return out;
  };
  // an obstacle that sways from side to side: amp metres either way, speed in radians a second
  const mover = (type, s, x, y, amp, speed, phase) => ({ type, s, x, y, move: { amp, speed, phase: phase || 0 } });
  const ring = (s, y, x, r) => ({ type: 'ring', s, x: x || 0, y, r: r || 4.2 });
  const pad = (s, power, x) => ({ type: 'pad', s, x: x || 0, y: 0, power });
  const vent = (s, x, power) => ({ type: 'vent', s, x: x || 0, y: 0, power: power || 17 });
  // a spread of one obstacle type, alternating sides, to fill the far part of a course
  const field = (type, y, from, to, step) => {
    const lanes = [0, -3.5, 3, -1.5, 4.5, -5, 1.5], out = [];
    for (let s = from, i = 0; s < to; s += step, i++) out.push({ type, s, x: lanes[i % lanes.length], y });
    return out;
  };

  G.LEVELS = [
    {
      id: 'stadium', car: 'comet', name: 'Thunder Bowl', place: 'Stadium', theme: 'stadium', note: 'Brick walls and fire rings',
      card: 'linear-gradient(160deg,#8fcaf5 40%,#5fae32 41%)',
      start: -92, goal: 500, width: 13, reward: 1.6, air: 1, surface: { roll: 1, grip: 1 },
      ramp: [[-110, 36, 0], [-86, 36, 0], [-28, 5, 0], [0, 11, 0.43]],
      bumps: [{ s: 192, len: 26, h: 1.2 }, { s: 345, len: 30, h: 2.0 }, { s: 540, len: 34, h: 2.6 }, { s: 900, len: 40, h: 3 }],
      objects: [].concat(
        coins(14, 14, 7, 7, 6), [ring(66, 15.5)], coins(84, 9, 6, 8, 7, 3),
        group('barrel', 108, [[-5, 0.8], [5.5, 0.8], [1, 0.8, 26]]), [pad(148, 7, 4)], coins(165, 4, 7, 7, 8, -2),
        group('crate', 228, [[-1.2, 0.7], [0.4, 0.7], [-0.4, 2.1]]), wall(282), coins(296, 5, 7, 8, 5), [pad(326, 8, -5)],
        [ring(372, 8, 3)], group('barrel', 392, [[3, 0.8], [-3, 0.8], [0, 0.8, 8]]), wall(430), coins(470, 3, 8, 9, 5, 2),
        field('crate', 0.7, 520, 900, 46), [pad(640, 8, 4)], wall(720), coins(880, 3, 12, 12, 5)
      )
    },
    {
      id: 'desert', car: 'hopper', name: 'Scorpion Flats', place: 'Desert', theme: 'desert', note: 'Rolling dunes, cacti and soft sand',
      card: 'linear-gradient(160deg,#ffb36b 40%,#e2b066 41%)',
      start: -118, goal: 650, width: 14, reward: 1.4, air: 1, surface: { roll: 1.08, grip: 0.92 },
      ramp: [[-136, 40, 0], [-112, 40, 0], [-30, 5, 0], [0, 10, 0.4]],
      bumps: [{ s: 158, len: 36, h: 2.0 }, { s: 262, len: 44, h: 3.0 }, { s: 396, len: 38, h: 2.4 }, { type: 'wedge', s: 470, len: 14, h: 2.8 },
        { s: 590, len: 54, h: 3.8 }, { s: 740, len: 50, h: 4 }, { s: 930, len: 64, h: 4.6 }],
      objects: [].concat(
        coins(16, 15, 7, 7, 5), [ring(58, 15, 0)], coins(80, 10, 6, 8, 6, -4),
        group('cactus', 105, [[-7, 1.4], [6, 1.4, 12], [-3, 1.4, 30]]), [pad(130, 7, 4)], group('rock', 205, [[0, 0.7], [-5, 0.7, 10], [5, 0.7, 18]]),
        coins(220, 5, 8, 8, 8, 2), group('cactus', 305, [[-2, 1.4], [2, 1.4], [0, 1.4, 14]]), [pad(332, 8, -4)], [ring(425, 9, 2)],
        group('rock', 438, [[-4, 0.7], [4, 0.7]]), coins(488, 6, 8, 8, 6), field('cactus', 1.4, 520, 1000, 38),
        [pad(640, 9)], wall(672, 3, 5), coins(690, 4, 10, 10, 6, -2), group('rock', 800, [[0, 0.7], [3, 0.7, 6], [-3, 0.7, 12]]),
        [mover('rock', 372, 0, 0.7, 8, 1.7, 0.5), mover('drone', 575, 0, 7, 7, 1.4, 2)],
        coins(1010, 4, 12, 12, 5)
      )
    },
    {
      id: 'mountains', car: 'bison', name: 'Frostpeak Pass', place: 'Mountains', theme: 'mountains', note: 'Giant ski jump, thin air, icy hills',
      card: 'linear-gradient(160deg,#a8d4ff 40%,#eef5ff 41%)',
      start: -134, goal: 780, width: 12, reward: 1.4, air: 0.84, surface: { roll: 0.95, grip: 0.76 },
      ramp: [[-155, 52, 0], [-130, 52, 0], [-30, 6, 0], [0, 9.5, 0.33]],
      bumps: [{ s: 215, len: 76, h: 4.6 }, { s: 385, len: 96, h: 7 }, { s: 590, len: 84, h: 6 }, { s: 850, len: 120, h: 9 }, { s: 1120, len: 130, h: 10 }],
      objects: [].concat(
        coins(18, 14, 7, 8, 4), [ring(72, 13, 0)], coins(95, 8, 6, 9, 5, 3), group('log', 135, [[-5, 0.6], [5, 0.6, 24]]),
        [pad(158, 7, -3)], group('rock', 270, [[2, 0.7], [-4, 0.7, 10]]), coins(285, 6, 8, 9, 8, -2), [ring(315, 12, -2)],
        group('log', 455, [[0, 0.6], [0, 1.8, 0], [-4, 0.6, 14]]), [pad(488, 8, 3)], coins(505, 5, 8, 9, 7),
        field('rock', 0.7, 540, 1100, 44), wall(735, 3, 5), coins(760, 5, 10, 11, 7, 2),
        coins(1010, 5, 12, 12, 6, -2), field('log', 0.6, 1180, 1500, 50),
        [mover('drone', 232, 0, 9, 6, 1.5, 1), mover('drone', 420, 0, 8, 7, 1.7, 3.5), mover('drone', 668, 0, 7, 7, 1.9, 0)]
      )
    },
    {
      id: 'city', car: 'falcon', name: 'Neon Heights', place: 'City', theme: 'city', note: 'Rooftop launch, street kickers, traffic',
      card: 'linear-gradient(160deg,#43286e 40%,#e8648a 55%,#2a2e3a 56%)',
      start: -96, goal: 820, width: 11, reward: 1.4, air: 1, surface: { roll: 0.95, grip: 1.05 },
      ramp: [[-114, 42, 0], [-90, 42, 0], [-30, 16, 0], [0, 22, 0.48]],
      bumps: [{ type: 'wedge', s: 190, len: 13, h: 2.4 }, { type: 'wedge', s: 350, len: 15, h: 3 }, { type: 'wedge', s: 520, len: 16, h: 3.2 },
        { type: 'wedge', s: 760, len: 18, h: 3.6 }],
      objects: [].concat(
        coins(14, 26, 7, 8, 5), [ring(55, 28, 0), ring(110, 20, 3)], coins(125, 8, 6, 8, 5, 3),
        group('cone', 150, [[-4, 0.45], [-2, 0.45, 3], [2, 0.45, 6], [4, 0.45, 9]]), group('taxi', 245, [[-5, 0.8], [3, 0.8, 16]]),
        [pad(172, 7, -4)], coins(212, 6, 7, 8, 7), group('barrier', 300, [[-1.6, 0.6], [1.6, 0.6]]), [pad(330, 8, 4)], [ring(385, 10, 0)],
        group('taxi', 430, [[0, 0.8], [-4, 0.8, 8], [4, 0.8, 8]]), coins(455, 4, 8, 7, 5, -3), [pad(500, 9, -3)], coins(540, 8, 8, 9, 6),
        group('cone', 610, [[-3, 0.45], [-1, 0.45], [1, 0.45], [3, 0.45]]), wall(650, 3, 5), field('taxi', 0.8, 690, 1200, 56),
        coins(815, 6, 10, 10, 6, 2), coins(990, 4, 12, 12, 5),
        [mover('taxi', 368, 0, 0.8, 7, 1.3, 1), mover('drone', 475, 0, 9, 7, 1.8, 0), mover('taxi', 585, 0, 0.8, 7.5, 1.5, 4), mover('drone', 715, 0, 8, 7, 2, 2)]
      )
    },
    {
      id: 'industrial', car: 'starjet', name: 'Ironworks', place: 'Industrial', theme: 'industrial', note: 'Steam updrafts and steel containers',
      card: 'linear-gradient(160deg,#9aa79a 40%,#6b6d70 41%,#f2b51c 75%,#6b6d70 76%)',
      start: -100, goal: 1100, width: 12, reward: 1.4, air: 1, surface: { roll: 1, grip: 1 },
      ramp: [[-118, 36, 0], [-94, 36, 0], [-30, 5, 0], [0, 14, 0.55]],
      bumps: [{ type: 'wedge', s: 285, len: 14, h: 3 }, { type: 'wedge', s: 560, len: 16, h: 3.5 }, { s: 700, len: 36, h: 2 }, { type: 'wedge', s: 900, len: 18, h: 4 }],
      objects: [].concat(
        coins(16, 20, 7, 8, 6), [ring(62, 24, 0)], coins(85, 14, 6, 8, 5, -3), group('container', 128, [[-6, 1.3], [6, 1.3, 10]]),
        [vent(150)], coins(150, 8, 6, 6, 10), group('barrel', 200, [[-2, 0.8], [0, 0.8], [2, 0.8], [-1, 2.3], [1, 2.3]]),
        [pad(235, 8, 4)], [vent(345, 3)], coins(335, 9, 7, 7, 9, 2), group('container', 405, [[-3.3, 1.3], [3.3, 1.3], [-3.3, 3.9], [3.3, 3.9]]),
        [pad(452, 8, -4), vent(495, -4)], [ring(525, 13, -3)], coins(580, 7, 8, 9, 6), group('crate', 640, [[-1.4, 0.7], [0, 0.7], [1.4, 0.7], [-0.7, 2.1], [0.7, 2.1]]),
        [vent(675, 4)], field('barrel', 0.8, 720, 1300, 36), group('container', 860, [[-4, 1.3], [4, 1.3, 14]]), coins(1025, 6, 12, 12, 6, 2), wall(1180, 4, 6),
        [mover('container', 308, 0, 8.5, 7, 1.1, 0), mover('drone', 480, 0, 8, 8, 1.9, 1), mover('container', 610, 0, 1.3, 8, 1.2, 2.5), mover('drone', 930, 0, 8, 8, 2.1, 4)]
      )
    },
    {
      id: 'jungle', car: 'raptor', name: 'Temple Run-up', place: 'Jungle', theme: 'jungle', note: 'Fallen trees, ruins and muddy ground',
      card: 'linear-gradient(160deg,#9fe0b0 35%,#1f6b3a 36%,#7a5a34 75%,#1f6b3a 76%)',
      start: -102, goal: 820, width: 11, reward: 1.6, air: 1, surface: { roll: 1.08, grip: 0.9 },
      ramp: [[-120, 38, 0], [-96, 38, 0], [-28, 6, 0], [0, 13, 0.5]],
      bumps: [{ s: 175, len: 34, h: 2.4 }, { type: 'wedge', s: 300, len: 14, h: 3 }, { s: 460, len: 46, h: 3.6 }, { type: 'wedge', s: 640, len: 16, h: 3.4 }, { s: 860, len: 56, h: 4.4 }],
      objects: [].concat(
        coins(16, 17, 7, 8, 5), [ring(64, 19, 0)], coins(88, 11, 6, 8, 5, 3), group('log', 130, [[-4, 0.6], [4, 0.6, 18]]),
        [pad(205, 8, -3)], group('rock', 245, [[0, 0.7], [3, 0.7, 5], [-3, 0.7, 9]]), [ring(350, 11, 2)], coins(365, 8, 8, 9, 6, -2),
        group('crate', 410, [[-1.4, 0.7], [0, 0.7], [1.4, 0.7], [0, 2.1]]), field('log', 0.6, 520, 1400, 52), field('rock', 0.7, 548, 1400, 76),
        [pad(580, 9, 4), pad(760, 9, -4)], coins(670, 8, 10, 10, 7), wall(720, 3, 5), coins(900, 5, 12, 12, 6, 2),
        [mover('log', 265, 0, 7.5, 7, 1.5, 2), mover('log', 440, 0, 6, 7, 1.7, 5), mover('drone', 615, 0, 8, 7, 2, 0.5), mover('log', 828, 0, 5, 7.5, 1.8, 3)]
      )
    },
    {
      id: 'volcano', car: 'inferno', name: 'Cinder Peak', place: 'Volcano', theme: 'volcano', note: 'Lava geysers and a huge drop',
      card: 'linear-gradient(160deg,#4a0f12 35%,#ff6a1a 55%,#241a1a 56%)',
      start: -122, goal: 1000, width: 11, reward: 1.6, air: 1, surface: { roll: 1.04, grip: 0.95 },
      ramp: [[-140, 48, 0], [-116, 48, 0], [-34, 8, 0], [0, 17, 0.5]],
      bumps: [{ s: 200, len: 50, h: 3.5 }, { type: 'wedge', s: 330, len: 16, h: 3.4 }, { s: 500, len: 60, h: 5 }, { type: 'wedge', s: 700, len: 18, h: 4 }, { s: 940, len: 80, h: 6 }],
      objects: [].concat(
        coins(18, 22, 7, 8, 6), [ring(70, 25, 0)], group('rock', 145, [[-4, 0.7], [4, 0.7, 14]]), [vent(165, 0, 18)], coins(165, 10, 6, 7, 10),
        group('rock', 260, [[0, 0.7], [-2.5, 0.7, 6], [2.5, 0.7, 12]]), [vent(390, 3, 18), ring(430, 16, 2)], coins(395, 11, 7, 8, 7, 2),
        field('rock', 0.7, 470, 1600, 34), [pad(610, 9, -3), vent(640, -4, 18)], group('barrel', 780, [[-2, 0.8], [0, 0.8], [2, 0.8], [0, 2.3]]),
        [vent(830, 0, 18)], coins(860, 12, 10, 10, 8), wall(980, 4, 5), coins(1100, 5, 12, 12, 6, -2),
        [mover('rock', 305, 0, 0.9, 8, 1.8, 1), mover('drone', 490, 0, 9, 7, 2, 3), mover('rock', 560, 0, 0.9, 8.5, 2, 0), mover('drone', 735, 0, 9, 7.5, 2.2, 5)]
      )
    },
    {
      id: 'moon', car: 'lunar', name: 'Crater Base', place: 'Moon', theme: 'moon', note: 'Low gravity: huge, floaty jumps',
      card: 'linear-gradient(160deg,#05060c 45%,#9aa0ab 46%,#5c616c)',
      start: -110, goal: 1450, width: 12, reward: 1.5, air: 0.1, gravity: 4.2, time: 150, surface: { roll: 1.25, grip: 1 },
      ramp: [[-130, 36, 0], [-104, 36, 0], [-30, 6, 0], [0, 11, 0.4]],
      bumps: [{ s: 230, len: 60, h: 3 }, { type: 'wedge', s: 420, len: 18, h: 2.6 }, { s: 640, len: 80, h: 4.4 }, { s: 920, len: 90, h: 5 }, { s: 1300, len: 100, h: 6 }],
      objects: [].concat(
        coins(20, 18, 8, 12, 10), [ring(90, 22, 0), ring(190, 22, 2)], coins(230, 14, 8, 12, 8, -3), group('rock', 300, [[-4, 0.7], [4, 0.7, 20]]),
        [pad(360, 6, 0)], group('crate', 520, [[-1.4, 0.7], [0, 0.7], [1.4, 0.7], [0, 2.1]]), coins(540, 10, 10, 14, 8, 2),
        field('rock', 0.7, 600, 2200, 48), group('container', 760, [[-4, 1.3], [4, 1.3, 16]]), coins(800, 10, 10, 14, 8), wall(1150, 3, 5),
        [mover('drone', 450, 0, 14, 8, 0.9, 0), mover('drone', 700, 0, 12, 8, 1.1, 2), mover('drone', 1020, 0, 11, 8, 1.3, 4)]
      ),
      weathers: ['day', 'night']
    },
    // The final boss: the Colossus stands across the track and swings its fists through your path.
    {
      id: 'titan', car: 'titan', name: 'Colossus', place: 'Final boss', theme: 'boss', note: 'Get past the giant\'s swinging fists',
      card: 'linear-gradient(160deg,#12041f 40%,#b0153c 55%,#1c1c2a 56%)',
      start: -130, goal: 1600, width: 13, reward: 2, air: 1, surface: { roll: 1, grip: 1 }, boss: { s: 560 },
      ramp: [[-150, 56, 0], [-124, 56, 0], [-36, 9, 0], [0, 19, 0.5]],
      bumps: [{ s: 250, len: 50, h: 3 }, { type: 'wedge', s: 410, len: 16, h: 3.4 }, { type: 'wedge', s: 720, len: 18, h: 3.6 }, { s: 960, len: 70, h: 5 }, { s: 1400, len: 90, h: 6 }],
      objects: [].concat(
        coins(18, 24, 7, 8, 6), [ring(72, 27, 0)], coins(95, 18, 6, 9, 5, -3), [pad(175, 8, 4), vent(210, -4, 18)], [ring(300, 18, 2)],
        coins(320, 10, 8, 9, 7, -2), [mover('drone', 380, 0, 10, 8, 1.8, 0), mover('drone', 450, 0, 8, 8, 2.1, 3)], [pad(470, 9, -3)],
        // the Colossus
        [mover('fist', 560, 0, 3, 9.5, 1.5, 0), mover('fist', 560, 0, 11.5, 9.5, 1.5, Math.PI)],
        [ring(640, 10, 0)], coins(660, 8, 8, 9, 7, 3), [mover('drone', 760, 0, 8, 9, 2.2, 1), mover('drone', 840, 0, 6, 9, 2.4, 4), mover('drone', 905, 0, 10, 9, 2, 2)],
        [vent(790, 3, 18), pad(870, 9, 0)], [mover('fist', 1060, 0, 2.5, 10, 1.7, 1.2)], coins(1090, 6, 10, 10, 7), [vent(1150, -3, 18), ring(1200, 14, -2)],
        field('barrel', 0.8, 1010, 1900, 50), wall(1330, 4, 6), coins(1450, 5, 12, 12, 6, 2), [pad(1500, 9, 3)]
      ),
      weathers: ['night', 'rain']
    },
    // Season two: places built around one special idea each.
    {
      id: 'glacier', car: 'yeti', name: 'Glacier Slide', place: 'Frozen lake', theme: 'arctic', note: 'Ice: little grip, but nothing slows you down',
      card: 'linear-gradient(160deg,#9fd0f2 40%,#e8f4ff 41%,#bcd8ee 75%)',
      start: -128, goal: 1400, width: 12, reward: 1.7, air: 1, surface: { roll: 0.55, grip: 0.46 },
      ramp: [[-146, 46, 0], [-122, 46, 0], [-32, 7, 0], [0, 16, 0.5]],
      bumps: [{ s: 220, len: 60, h: 4 }, { type: 'wedge', s: 380, len: 16, h: 3.4 }, { s: 560, len: 70, h: 5.5 }, { type: 'wedge', s: 780, len: 18, h: 4 }, { s: 990, len: 90, h: 7 }, { s: 1280, len: 100, h: 8 }],
      objects: [].concat(
        coins(18, 22, 7, 8, 6), [ring(68, 25, 0)], coins(92, 14, 6, 8, 6, 3), group('rock', 140, [[-4, 0.7], [4, 0.7, 12]]), [pad(175, 8, -3)],
        group('rock', 280, [[0, 0.7], [-3.5, 0.7, 6], [3.5, 0.7, 12]]), coins(300, 7, 8, 9, 8, -2), [ring(335, 14, 2)], group('barrel', 440, [[-2, 0.8], [2, 0.8]]),
        [pad(470, 9, 3)], coins(500, 6, 8, 9, 6), field('rock', 0.7, 520, 1700, 40), group('crate', 700, [[-1.4, 0.7], [0, 0.7], [1.4, 0.7], [0, 2.1]]),
        [pad(740, 9, -3)], wall(900, 3, 5), coins(930, 8, 10, 10, 7, 2), [ring(1060, 16, 0)], coins(1180, 5, 12, 12, 6, -2),
        [mover('rock', 250, 0, 0.9, 8, 1.6, 0), mover('drone', 430, 0, 9, 7, 1.7, 2), mover('rock', 640, 0, 0.9, 8.5, 1.9, 3), mover('drone', 860, 0, 8, 8, 2, 1)]
      ),
      weathers: ['day', 'night']
    },
    {
      id: 'coast', car: 'tempest', name: 'Typhoon Coast', place: 'Storm coast', theme: 'coast', note: 'Crosswind gusts shove you sideways in the air',
      card: 'linear-gradient(160deg,#7fa6c4 40%,#2a7d98 41%,#e0c898 70%)',
      start: -112, goal: 1250, width: 12, reward: 1.7, air: 1, surface: { roll: 1.02, grip: 1 }, wind: { force: 7, period: 6.2, phase: 0.8 },
      ramp: [[-130, 40, 0], [-106, 40, 0], [-30, 6, 0], [0, 14, 0.5]],
      bumps: [{ s: 190, len: 40, h: 3 }, { type: 'wedge', s: 340, len: 15, h: 3.2 }, { s: 520, len: 56, h: 4.4 }, { type: 'wedge', s: 720, len: 18, h: 3.8 }, { s: 920, len: 70, h: 5.5 }, { s: 1180, len: 90, h: 6.5 }],
      objects: [].concat(
        coins(16, 20, 7, 8, 6), [ring(64, 22, 0)], coins(88, 12, 6, 8, 5, 3), group('barrel', 130, [[-4, 0.8], [4, 0.8, 14]]), [pad(165, 8, -3)],
        group('crate', 245, [[-1.4, 0.7], [0, 0.7], [1.4, 0.7]]), coins(262, 6, 8, 9, 7, -2), [ring(300, 12, 3)], group('container', 410, [[-4.5, 1.3], [4.5, 1.3, 12]]),
        [pad(445, 9, 4)], coins(470, 6, 8, 9, 6), field('barrel', 0.8, 500, 1400, 38), wall(640, 3, 5), [pad(690, 9, -4)], coins(760, 8, 10, 10, 7, 2),
        [ring(850, 14, -3)], group('taxi', 880, [[0, 0.8], [-4, 0.8, 10]]), coins(1000, 6, 12, 12, 6), [ring(1110, 14, 2)], coins(1250, 5, 10, 12, 6, -2),
        [mover('drone', 215, 0, 9, 7, 1.7, 0), mover('barrel', 380, 0, 0.8, 8, 1.6, 2), mover('drone', 560, 0, 8, 8, 1.9, 4), mover('drone', 800, 0, 9, 8, 2.1, 1), mover('drone', 960, 0, 8, 8, 2.2, 3)]
      ),
      weathers: ['day', 'night', 'rain']
    },
    {
      id: 'crystal', car: 'prism', name: 'Prism Canyon', place: 'Crystal canyon', theme: 'crystal', note: 'Glowing gates switch gravity low: fly far',
      card: 'linear-gradient(160deg,#2a1450 35%,#c05cd8 55%,#3a2a58 56%)',
      start: -116, goal: 2100, width: 12, reward: 1.8, air: 1, surface: { roll: 1.05, grip: 0.98 },
      zones: [{ from: 230, to: 470, g: 4.3 }, { from: 620, to: 930, g: 4.3 }, { from: 1090, to: 1460, g: 3.9 }],
      ramp: [[-134, 42, 0], [-110, 42, 0], [-32, 7, 0], [0, 15, 0.5]],
      bumps: [{ s: 190, len: 44, h: 3.4 }, { type: 'wedge', s: 330, len: 16, h: 3 }, { s: 520, len: 60, h: 4.6 }, { type: 'wedge', s: 700, len: 18, h: 3.6 }, { s: 960, len: 80, h: 6 }, { s: 1250, len: 100, h: 7 }],
      objects: [].concat(
        coins(18, 20, 7, 8, 6), [ring(70, 22, 0)], coins(96, 12, 6, 8, 5, -3), group('rock', 135, [[-4, 0.7], [4, 0.7, 14]]), [pad(168, 8, 3)],
        coins(250, 14, 9, 12, 10, 2), [ring(300, 24, 0), ring(400, 26, -3)], group('crate', 560, [[-1.4, 0.7], [0, 0.7], [1.4, 0.7], [0, 2.1]]),
        [pad(590, 9, 4)], coins(650, 16, 10, 14, 12), [ring(760, 26, 2), ring(860, 24, -2)], field('rock', 0.7, 500, 2300, 44), wall(980, 3, 5),
        coins(1110, 18, 12, 14, 12, -2), [ring(1220, 28, 0), ring(1330, 26, 3)], coins(1400, 10, 8, 14, 8), coins(1900, 12, 10, 14, 10), [ring(1700, 26, 0), ring(1950, 26, 2)],
        [mover('rock', 360, 0, 0.9, 8, 1.7, 1), mover('drone', 540, 0, 10, 8, 1.9, 0), mover('drone', 740, 0, 14, 9, 2, 3), mover('rock', 1000, 0, 0.9, 8.5, 2, 2), mover('drone', 1200, 0, 16, 9, 2.1, 5)]
      ),
      weathers: ['day', 'night']
    }
  ];
  G.level = id => G.LEVELS.find(l => l.id === id) || G.LEVELS[0];
  // the weather a level is driven in, given what the player picked
  G.weatherFor = (level, wanted) => {
    const list = level.weathers || Object.keys(G.WEATHER);
    return list.includes(wanted) ? wanted : list[0];
  };
  G.won = (level, best) => (best[level.id] || 0) >= level.goal;
  // A level opens once the one before it has been won.
  G.unlocked = (level, best) => {
    const i = G.LEVELS.indexOf(level);
    return i <= 0 || G.won(G.LEVELS[i - 1], best);
  };
})(globalThis.G = globalThis.G || {});
