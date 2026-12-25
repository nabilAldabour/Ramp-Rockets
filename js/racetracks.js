// The circuits. Shapes are loops of the polarLoop kind; features are placed by fraction of the lap.
(function (G) {
  const S = 0.82, AMP = 1.12;
  const L = (R, aspect, h, n, turn) => G.polarLoop(R * S, aspect, h.map(q => [q[0] * AMP, q[1], q[2]]), n, turn);
  const box = (at, n, lat) => ({ at, n: n || 4, lat: lat || 0 });
  G.RACE_TRACKS = [
    { id: 'sunny', name: 'Sunny Speedway', place: 'Stadium park', theme: 'stadium', weather: 'day', laps: 3, width: 20, road: { set: 'asphalt', tint: 0xff9c88, size: 8 },
      pts: L(250, 1.6, [[0.07, 3, 0.5], [0.045, 5, 1.2]], 36), cup: 0, mood: 'Wide and friendly',
      boxes: [box(0.12), box(0.34), box(0.56), box(0.78)], pads: [{ at: 0.2, lat: 0 }, { at: 0.5, lat: 4 }], hops: [{ at: 0.4, rise: 2 }], gaps: [{ at: 0.67, len: 64, drop: -5 }],
      hills: [{ at: 0.3, len: 150, rise: 5 }], envAmp: 3 },
    { id: 'dune', name: 'Scorpion Canyon', place: 'Desert', theme: 'desert', weather: 'day', laps: 3, width: 18, road: { set: 'asphalt', tint: 0xf0b878, size: 8 },
      pts: L(270, 1.25, [[0.14, 2, 0.5], [0.09, 3, 1.7], [0.045, 5, 0.3]], 40), cup: 0, mood: 'Cliff jump over the canyon',
      boxes: [box(0.1), box(0.3), box(0.5), box(0.7), box(0.9)], pads: [{ at: 0.18, lat: -3 }, { at: 0.86, lat: 3 }],
      gaps: [{ at: 0.76, len: 70 }], hills: [{ at: 0.52, len: 180, rise: 7 }], envAmp: 12, kerb: '#c2561c' },
    { id: 'glacier', name: 'Glacier Run', place: 'Frozen valley', theme: 'arctic', weather: 'day', laps: 3, width: 18, road: { set: 'asphalt', tint: 0xa8d8ff, size: 8 },
      pts: L(290, 1.1, [[0.16, 3, 0], [0.08, 4, 1], [0.04, 7, 0.5]], 44), cup: 0, mood: 'Ice patches and a long glide',
      boxes: [box(0.08), box(0.28), box(0.52), box(0.74)], pads: [{ at: 0.45 }, { at: 0.9 }],
      ice: [[0.3, 0.38], [0.55, 0.62]], gaps: [{ at: 0.11, len: 80, drop: -12 }], envAmp: 9, kerb: '#1c7acc', wallStripe: '#1c7acc' },
    { id: 'neon', name: 'Neon Rush', place: 'Downtown at dusk', theme: 'city', weather: 'day', laps: 3, width: 18, road: { set: 'asphalt', tint: 0xb48cff, size: 8 },
      pts: L(260, 1.2, [[0.12, 2, 1.0], [0.1, 4, 0.2], [0.05, 6, 1.4]], 44), cup: 1, mood: 'Tight blocks, boost lanes',
      boxes: [box(0.06), box(0.25), box(0.45), box(0.65), box(0.85)], pads: [{ at: 0.15 }, { at: 0.5, lat: -3 }, { at: 0.75, lat: 3 }],
      hops: [{ at: 0.35, rise: 2.4 }], gaps: [{ at: 0.58, len: 66, drop: -6 }], envAmp: 2, kerb: '#e11b8a', wallStripe: '#25e8ff' },
    { id: 'iron', name: 'Ironworks Loop', place: 'Factory yard', theme: 'industrial', weather: 'day', laps: 3, width: 17,
      pts: L(240, 1.0, [[0.16, 4, 0.3], [0.09, 2, 2.0], [0.03, 7, 0]], 44), cup: 1, mood: 'Hairpins and cranes',
      boxes: [box(0.18), box(0.35), box(0.55), box(0.8)], pads: [{ at: 0.27 }, { at: 0.65 }], hops: [{ at: 0.45, rise: 2.5 }], gaps: [{ at: 0.09, len: 62, drop: -6 }],
      envAmp: 2, kerb: '#f2c014', wallStripe: '#f2c014' },
    { id: 'jungle', name: 'Temple Rush', place: 'Jungle ruins', theme: 'jungle', weather: 'day', laps: 3, width: 18, road: { set: 'asphalt', tint: 0xd8a878, size: 8 },
      pts: L(260, 1.15, [[0.15, 3, 1.0], [0.1, 5, 0.2], [0.04, 2, 2.2]], 44), cup: 1, mood: 'Mud pits and a river jump',
      boxes: [box(0.08), box(0.3), box(0.5), box(0.62), box(0.9)], pads: [{ at: 0.2 }, { at: 0.55, lat: -3 }],
      slow: [[0.1, 0.16], [0.82, 0.88]], gaps: [{ at: 0.71, len: 70, drop: -9 }], hills: [{ at: 0.42, len: 120, rise: 5 }], envAmp: 8, kerb: '#e8a417' },
    { id: 'magma', name: 'Magma Circuit', place: 'Volcano', theme: 'volcano', weather: 'day', laps: 3, width: 18,
      pts: L(280, 1.3, [[0.12, 2, 0.8], [0.1, 4, 0.5], [0.05, 3, 2]], 44), cup: 2, mood: 'Lava on both sides',
      boxes: [box(0.1), box(0.3), box(0.52), box(0.75)], pads: [{ at: 0.2 }, { at: 0.45, lat: 3 }],
      open: [[0.5, 0.58]], gaps: [{ at: 0.66, len: 85, drop: -10 }], envAmp: 10, kerb: '#ff4a12', wallStripe: '#ff4a12' },
    { id: 'moon', name: 'Moonbase Orbit', place: 'Lunar surface', theme: 'moon', weather: 'day', laps: 3, width: 20, gravity: 12,
      pts: L(300, 1.0, [[0.13, 3, 0.6], [0.07, 5, 1.6], [0.04, 2, 0]], 44), cup: 2, mood: 'Low gravity, huge air',
      boxes: [box(0.03), box(0.35), box(0.5), box(0.72), box(0.9)], pads: [{ at: 0.2 }, { at: 0.62 }],
      hops: [{ at: 0.45, rise: 3 }, { at: 0.82, rise: 3 }], gaps: [{ at: 0.09, len: 120, drop: -14, rise: 6 }], envAmp: 8, kerb: '#35e0ff', wallStripe: '#35e0ff' },
    { id: 'coast', name: 'Typhoon Coast', place: 'Cliff road', theme: 'coast', weather: 'day', laps: 3, width: 18,
      pts: L(310, 1.4, [[0.1, 2, 1.3], [0.08, 3, 0.2], [0.04, 6, 1]], 48), cup: 2, mood: 'Cliff edge and a sea jump',
      boxes: [box(0.08), box(0.28), box(0.5), box(0.7), box(0.88)], pads: [{ at: 0.18 }, { at: 0.6 }],
      open: [[0.78, 0.86]], gaps: [{ at: 0.10, len: 90, drop: -8 }], envBase: -6, envAmp: 3, rolling: [2, 3], kerb: '#ffffff' },
    { id: 'crystal', name: 'Prism Canyon', place: 'Crystal canyon', theme: 'crystal', weather: 'day', laps: 3, width: 17,
      pts: L(280, 1.15, [[0.17, 3, 0.9], [0.1, 2, 1.5], [0.05, 6, 0.7]], 48), cup: 2, mood: 'Narrow road, two glides',
      boxes: [box(0.06), box(0.24), box(0.46), box(0.64), box(0.86)], pads: [{ at: 0.21 }, { at: 0.55, lat: -3 }, { at: 0.97 }],
      hops: [{ at: 0.33, rise: 2.5 }], gaps: [{ at: 0.12, len: 70 }, { at: 0.77, len: 80, drop: -10 }], widths: [[0.4, 0.5, 0.78]], envAmp: 12, kerb: '#c264ff', wallStripe: '#c264ff' },
    { id: 'starlit', name: 'Starlit Dunes', place: 'Desert at night', theme: 'desert', weather: 'night', laps: 3, width: 19, road: { set: 'asphalt', tint: 0xb8a0ff, size: 8 },
      pts: L(265, 1.35, [[0.13, 3, 0.2], [0.08, 4, 1.4], [0.04, 6, 0.6]], 44), cup: 3, mood: 'Moonlit sand and a dune hop',
      boxes: [box(0.08), box(0.27), box(0.48), box(0.68), box(0.88)], pads: [{ at: 0.18 }, { at: 0.58, lat: 3 }, { at: 0.8, lat: -3 }],
      hops: [{ at: 0.38, rise: 2.4 }], gaps: [{ at: 0.72, len: 64, drop: -6 }], hills: [{ at: 0.5, len: 150, rise: 6 }], envAmp: 10, kerb: '#7a5cff' },
    { id: 'monsoon', name: 'Monsoon Temple', place: 'Jungle in the rain', theme: 'jungle', weather: 'rain', laps: 3, width: 18, road: { set: 'asphalt', tint: 0x9ac0a0, size: 8 },
      pts: L(255, 1.1, [[0.14, 2, 1.1], [0.1, 5, 0.3], [0.05, 3, 1.9]], 44), cup: 3, mood: 'Slippery roads, puddle splashes',
      boxes: [box(0.07), box(0.26), box(0.46), box(0.66), box(0.9)], pads: [{ at: 0.16 }, { at: 0.52 }, { at: 0.8, lat: 3 }],
      slow: [[0.3, 0.36]], gaps: [{ at: 0.6, len: 62, drop: -7 }], hops: [{ at: 0.4, rise: 2.2 }], envAmp: 6, kerb: '#58d68d' },
    { id: 'aurora', name: 'Aurora Pass', place: 'Frozen peaks at night', theme: 'arctic', weather: 'night', laps: 3, width: 18, road: { set: 'asphalt', tint: 0x9ad0ff, size: 8 },
      pts: L(285, 1.2, [[0.15, 3, 0.4], [0.09, 4, 1.2], [0.04, 7, 0.1]], 48), cup: 3, mood: 'Ice under the northern lights',
      boxes: [box(0.06), box(0.24), box(0.44), box(0.64), box(0.86)], pads: [{ at: 0.14 }, { at: 0.5 }, { at: 0.94 }],
      ice: [[0.28, 0.36], [0.7, 0.78]], gaps: [{ at: 0.55, len: 70, drop: -9 }], envAmp: 9, kerb: '#35e0b0', wallStripe: '#35e0b0' },
    { id: 'citynight', name: 'Neon Nights', place: 'Downtown after dark', theme: 'city', weather: 'night', laps: 3, width: 19, road: { set: 'asphalt', tint: 0x9c7cff, size: 8 },
      pts: L(240, 1.3, [[0.11, 2, 0.4], [0.09, 4, 1.6], [0.05, 5, 0.9]], 48), cup: 4, mood: 'Long boulevards under the lights',
      boxes: [box(0.07), box(0.26), box(0.46), box(0.66), box(0.87)], pads: [{ at: 0.16 }, { at: 0.4, lat: 3 }, { at: 0.76, lat: -3 }],
      hops: [{ at: 0.3, rise: 2.2 }], gaps: [{ at: 0.55, len: 66, drop: -6 }], envAmp: 2, kerb: '#ff2fb2', wallStripe: '#22e8ff' },
    { id: 'stormyard', name: 'Storm Foundry', place: 'Factory in the rain', theme: 'industrial', weather: 'rain', laps: 3, width: 18,
      pts: L(250, 1.05, [[0.15, 3, 0.9], [0.1, 2, 0.1], [0.04, 6, 1.3]], 44), cup: 4, mood: 'Wet hairpins and a crane jump',
      boxes: [box(0.1), box(0.3), box(0.5), box(0.72), box(0.9)], pads: [{ at: 0.2 }, { at: 0.6, lat: -3 }],
      slow: [[0.4, 0.45]], hops: [{ at: 0.82, rise: 2.4 }], gaps: [{ at: 0.66, len: 64, drop: -7 }], envAmp: 2, kerb: '#f2c014', wallStripe: '#f2c014' },
    { id: 'lavanight', name: 'Ember Peak', place: 'Volcano at night', theme: 'volcano', weather: 'night', laps: 3, width: 18,
      pts: L(262, 1.2, [[0.13, 3, 1.2], [0.08, 2, 0.4], [0.05, 5, 1.8]], 48), cup: 4, mood: 'Glowing lava and a huge night glide',
      boxes: [box(0.06), box(0.25), box(0.45), box(0.64), box(0.84)], pads: [{ at: 0.15 }, { at: 0.5, lat: 3 }, { at: 0.92 }],
      open: [[0.32, 0.4]], gaps: [{ at: 0.72, len: 90, drop: -10 }], envAmp: 10, kerb: '#ff4a12', wallStripe: '#ff4a12' }
  ];
  G.RACE_CUPS = [
    { id: 'sprint', name: 'Sprint Cup', tracks: ['sunny', 'dune', 'glacier'], icon: 'S' },
    { id: 'city', name: 'Rally Cup', tracks: ['neon', 'iron', 'jungle'], icon: 'R' },
    { id: 'galaxy', name: 'Inferno Cup', tracks: ['magma', 'moon', 'coast', 'crystal'], icon: 'I' },
    { id: 'midnight', name: 'Midnight Cup', tracks: ['starlit', 'monsoon', 'aurora'], icon: 'M' },
    { id: 'legend', name: 'Legend Cup', tracks: ['citynight', 'stormyard', 'lavanight'], icon: 'L' }
  ];
  // Traffic mode highways: wide one-way loops with lanes, no boxes, pads or jumps
  G.HIGHWAYS = [
    { id: 'harbour', name: 'Harbour Loop', place: 'Downtown expressway at night', theme: 'city', weather: 'night', laps: 99, width: 22, lanes: 4, traffic: 34, shoulder: 6,
      road: { set: 'asphalt', tint: 0x9a9aa4, size: 8 }, pts: L(560, 1.5, [[0.06, 2, 0.4], [0.04, 3, 1.6], [0.025, 5, 0.9]], 72), mood: 'Four lanes, long sweepers, city lights',
      boxes: [], pads: [], gaps: [], hops: [], envAmp: 2, kerb: '#8a8f98', highway: true },
    { id: 'coastway', name: 'Coastal Expressway', place: 'Seaside highway at dusk', theme: 'coast', weather: 'night', laps: 99, width: 22, lanes: 4, traffic: 36, shoulder: 6,
      road: { set: 'asphalt', tint: 0xa0a0a8, size: 8 }, pts: L(600, 1.7, [[0.05, 2, 1.2], [0.05, 3, 0.2], [0.02, 6, 0.4]], 72), mood: 'Fast and open, trucks in every lane',
      boxes: [], pads: [], gaps: [], hops: [], envAmp: 4, kerb: '#8a8f98', highway: true }
  ];
  G.raceTrack = id => G.RACE_TRACKS.find(t => t.id === id) || G.HIGHWAYS.find(t => t.id === id);
})(globalThis.G);
