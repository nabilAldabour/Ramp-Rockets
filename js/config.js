// Cars, upgrades and paint. Levels live in levels.js.
(function (G) {
  G.TITLE = 'RAMP ROCKETS';
  G.MAX_LEVEL = 5;
  G.COSTS = [250, 500, 850, 1300, 2000];

  // geom: wheel radius r, half wheelbase ws, axle height wy, half track, spring travel,
  // rotational inertia, hit box [length, width, height] halves, and body contact points
  // [forward, up, friction, isRoof].
  // mod: multipliers on the upgrade stats (tol is added in m/s).
  const mods = o => Object.assign({ force: 1, power: 1, boost: 1, boostTime: 1, grip: 1, roll: 1, damp: 1, tol: 0, mass: 1, cda: 1, lift: 1, air: 1 }, o);
  G.CARS = [
    { id: 'comet', name: 'Comet', style: 'coupe', tune: 1, paint: 'lagoon',
      trait: 'Balanced muscle coupe',
      mod: mods({}),
      geom: { r: 0.48, ws: 1.4, wy: -0.35, track: 1.02, travel: 0.5, inertia: 2.4, hit: [2.2, 0.9, 0.6],
        body: [[2.3, -0.12, 0.2], [2.25, 0.28, 0.35], [-2.3, -0.08, 0.2], [-2.28, 0.42, 0.35], [0.35, 0.95, 0.5, true], [-0.95, 0.95, 0.5, true]] } },
    { id: 'hopper', name: 'Dune Hopper', style: 'buggy', tune: 1.25, paint: 'solar',
      trait: 'Light, huge suspension, shrugs off hard landings',
      mod: mods({ force: 1.05, power: 1.05, grip: 1.15, roll: 0.9, damp: 1.35, tol: 4, mass: 0.82, cda: 1.08, air: 1.2 }),
      geom: { r: 0.55, ws: 1.35, wy: -0.35, track: 1.14, travel: 0.65, inertia: 2.2, hit: [2.0, 1.0, 0.7],
        body: [[2.0, -0.05, 0.2], [1.9, 0.3, 0.35], [-2.0, -0.05, 0.2], [-2.0, 0.6, 0.35], [0.2, 1.2, 0.5, true], [-0.95, 1.2, 0.5, true]] } },
    { id: 'bison', name: 'Bison XL', style: 'truck', tune: 0.72, paint: 'ember',
      trait: 'Heavy monster truck that plows through obstacles',
      mod: mods({ force: 1.55, power: 1.5, boost: 1.5, grip: 1.15, roll: 0.9, damp: 1.25, tol: 3, mass: 1.35, cda: 1.12, lift: 1.25 }),
      geom: { r: 0.7, ws: 1.6, wy: -0.45, track: 1.22, travel: 0.65, inertia: 2.9, hit: [2.5, 1.2, 0.95],
        body: [[2.5, -0.1, 0.2], [2.5, 0.5, 0.35], [-2.5, -0.1, 0.2], [-2.5, 0.55, 0.35], [0.75, 1.4, 0.5, true], [-0.5, 1.4, 0.5, true]] } },
    { id: 'falcon', name: 'Falcon GT', style: 'wedge', tune: 1.4, paint: 'violet',
      trait: 'Slippery supercar: very fast, glides well',
      mod: mods({ force: 1.35, power: 1.5, grip: 1.2, roll: 0.82, tol: 1, mass: 0.9, cda: 0.7, lift: 1.25, boostTime: 1.1 }),
      geom: { r: 0.46, ws: 1.45, wy: -0.3, track: 1.06, travel: 0.5, inertia: 2.3, hit: [2.3, 0.95, 0.55],
        body: [[2.45, -0.12, 0.2], [2.3, 0.12, 0.35], [-2.3, -0.08, 0.2], [-2.3, 0.55, 0.35], [0.2, 0.82, 0.5, true], [-0.85, 0.82, 0.5, true]] } },
    { id: 'starjet', name: 'Starjet', style: 'jet', tune: 1.7, paint: 'pearl',
      trait: 'Rocket prototype with giant boost and lift',
      mod: mods({ force: 1.4, power: 1.5, boost: 1.35, boostTime: 1.25, grip: 1.15, roll: 0.85, damp: 1.15, tol: 3, mass: 0.87, cda: 0.72, lift: 1.3, air: 1.3 }),
      geom: { r: 0.46, ws: 1.55, wy: -0.32, track: 1.08, travel: 0.55, inertia: 2.4, hit: [2.6, 0.95, 0.6],
        body: [[2.8, -0.05, 0.2], [2.5, 0.2, 0.3], [-2.45, -0.08, 0.2], [-2.45, 0.9, 0.35], [0.0, 0.88, 0.5, true], [-1.1, 0.88, 0.5, true]] } },
    { id: 'raptor', name: 'Raptor 4x4', style: 'jeep', tune: 0.9, paint: 'moss',
      trait: 'Grippy trail jeep with tough springs',
      mod: mods({ force: 1.35, power: 1.35, boost: 1.2, grip: 1.25, roll: 0.9, damp: 1.2, tol: 3, mass: 1.05 }),
      geom: { r: 0.6, ws: 1.35, wy: -0.4, track: 1.12, travel: 0.6, inertia: 2.5, hit: [2.1, 1.05, 0.8],
        body: [[2.1, -0.08, 0.2], [2.05, 0.4, 0.35], [-2.1, -0.08, 0.2], [-2.1, 0.55, 0.35], [0.35, 1.3, 0.5, true], [-1.1, 1.3, 0.5, true]] } },
    { id: 'inferno', name: 'Inferno', style: 'hotrod', tune: 0.62, paint: 'onyx',
      trait: 'Supercharged hot rod with brutal power',
      mod: mods({ force: 1.7, power: 1.7, boost: 1.4, grip: 1.2, roll: 0.85, damp: 1.15, tol: 2, cda: 0.8, lift: 1.1 }),
      geom: { r: 0.52, ws: 1.65, wy: -0.32, track: 1.1, travel: 0.55, inertia: 2.5, hit: [2.5, 1.0, 0.65],
        body: [[2.55, -0.1, 0.2], [2.45, 0.2, 0.35], [-2.35, -0.1, 0.2], [-2.35, 0.55, 0.35], [-0.3, 1.05, 0.5, true], [-1.35, 1.05, 0.5, true]] } },
    { id: 'lunar', name: 'Lunar One', style: 'rover', tune: 2.0, paint: 'solar',
      trait: 'Moon rover built for low gravity',
      mod: mods({ force: 1.2, power: 1.2, boost: 1.1, grip: 1.4, roll: 0.8, damp: 1.3, tol: 4, mass: 0.85, cda: 0.9, air: 1.3 }),
      geom: { r: 0.56, ws: 1.5, wy: -0.35, track: 1.18, travel: 0.7, inertia: 2.4, hit: [2.2, 1.15, 0.75],
        body: [[2.2, -0.08, 0.2], [2.1, 0.35, 0.35], [-2.2, -0.08, 0.2], [-2.2, 0.5, 0.35], [0.4, 1.2, 0.5, true], [-1.0, 1.2, 0.5, true]] } },
    { id: 'titan', name: 'Titan V12', style: 'dragster', tune: 2.4, paint: 'maroon',
      trait: 'Twin-jet dragster, built to beat the Colossus',
      mod: mods({ force: 1.9, power: 1.9, boost: 1.6, boostTime: 1.35, grip: 1.4, roll: 0.78, damp: 1.35, tol: 5, mass: 1.1, cda: 0.7, lift: 1.35, air: 1.35 }),
      geom: { r: 0.55, ws: 1.9, wy: -0.32, track: 1.14, travel: 0.6, inertia: 2.7, hit: [2.8, 1.05, 0.7],
        body: [[3.0, -0.08, 0.2], [2.7, 0.2, 0.3], [-2.6, -0.08, 0.2], [-2.55, 0.75, 0.35], [-0.3, 0.98, 0.5, true], [-1.2, 0.98, 0.5, true]] } },
    { id: 'yeti', name: 'Halden R4', style: 'yeti', wheel: 'buggy', rims: 'beadlock', tune: 1.1, paint: 'pearl',
      trait: 'Studded four-wheel-drive rally hatch: grips where others slide',
      mod: mods({ force: 1.45, power: 1.4, boost: 1.25, grip: 1.6, roll: 0.7, damp: 1.25, tol: 4, mass: 1.05, lift: 1.1 }),
      geom: { r: 0.44, ws: 1.28, wy: -0.34, track: 1.0, travel: 0.6, inertia: 2.4, hit: [2.0, 1.04, 0.62],
        body: [[2.0, -0.14, 0.2], [1.95, 0.3, 0.35], [-1.98, -0.14, 0.2], [-1.95, 0.48, 0.35], [0.3, 1.02, 0.5, true], [-1.2, 1.0, 0.5, true]] } },
    { id: 'tempest', name: 'Aurelio GT', style: 'tempest', wheel: 'wedge', rims: 'mesh', tune: 1.5, paint: 'lagoon',
      trait: 'Long-bonnet grand tourer that holds its line in crosswinds',
      mod: mods({ force: 1.5, power: 1.6, boost: 1.4, boostTime: 1.2, grip: 1.3, roll: 0.82, damp: 1.2, tol: 3, mass: 1.15, cda: 0.74, lift: 1.1, air: 1.5 }),
      geom: { r: 0.42, ws: 1.55, wy: -0.32, track: 1.0, travel: 0.55, inertia: 2.5, hit: [2.45, 0.98, 0.55],
        body: [[2.5, -0.12, 0.2], [2.4, 0.1, 0.35], [-2.45, -0.1, 0.2], [-2.4, 0.42, 0.35], [0.2, 0.82, 0.5, true], [-1.0, 0.78, 0.5, true]] } },
    { id: 'prism', name: 'Lumen E', style: 'prism', wheel: 'wedge', rims: 'blade', tune: 1.6, paint: 'violet',
      trait: 'Featherweight electric hypercar with instant torque',
      mod: mods({ force: 1.7, power: 1.7, boost: 1.5, boostTime: 1.3, grip: 1.3, roll: 0.82, damp: 1.4, tol: 5, mass: 0.8, cda: 0.8, lift: 1.3, air: 1.6 }),
      geom: { r: 0.42, ws: 1.5, wy: -0.3, track: 1.02, travel: 0.6, inertia: 2.3, hit: [2.4, 1.0, 0.5],
        body: [[2.45, -0.14, 0.2], [2.2, 0.1, 0.35], [-2.4, -0.1, 0.2], [-2.35, 0.42, 0.35], [0.6, 0.72, 0.5, true], [-0.4, 0.72, 0.5, true]] } },
    // race garage cars: bought with coins in the race menu, not tied to a Ramp Rush level
    { id: 'viper', name: 'Viper RS', style: 'viper', base: 'coupe', tune: 1.5, paint: 'ember', race: true, price: 3000,
      trait: 'Track-day coupe with a huge wing: sharp turn-in, great drifts',
      mod: mods({ force: 1.5, power: 1.55, boost: 1.3, boostTime: 1.15, grip: 1.45, roll: 0.8, damp: 1.2, tol: 2, mass: 0.95, cda: 0.75, lift: 1.1, air: 1.3 }),
      geom: { r: 0.48, ws: 1.4, wy: -0.35, track: 1.06, travel: 0.48, inertia: 2.4, hit: [2.2, 0.92, 0.6],
        body: [[2.3, -0.12, 0.2], [2.25, 0.28, 0.35], [-2.3, -0.08, 0.2], [-2.28, 0.42, 0.35], [0.35, 0.95, 0.5, true], [-0.95, 0.95, 0.5, true]] } },
    { id: 'mauler', name: 'Mega Mauler', style: 'mauler', base: 'truck', tune: 1.2, paint: 'solar', race: true, price: 4500,
      trait: 'Giant-wheel monster truck: barges rivals aside, never spins',
      mod: mods({ force: 1.8, power: 1.7, boost: 1.5, boostTime: 1.2, grip: 1.3, roll: 0.85, damp: 1.4, tol: 5, mass: 1.45, cda: 1.05, lift: 1.25, air: 1.2 }),
      geom: { r: 0.86, ws: 1.62, wy: -0.55, track: 1.3, travel: 0.75, inertia: 3.0, hit: [2.5, 1.25, 1.05],
        body: [[2.5, -0.1, 0.2], [2.5, 0.5, 0.35], [-2.5, -0.1, 0.2], [-2.5, 0.55, 0.35], [0.75, 1.4, 0.5, true], [-0.5, 1.4, 0.5, true]] } },
    { id: 'nebula', name: 'Nebula Rocket', style: 'nebula', base: 'jet', tune: 2.2, paint: 'violet', race: true, price: 6000,
      trait: 'Twin-rocket prototype: the fastest thing on four wheels',
      mod: mods({ force: 1.75, power: 1.95, boost: 1.6, boostTime: 1.35, grip: 1.3, roll: 0.78, damp: 1.25, tol: 3, mass: 0.85, cda: 0.66, lift: 1.4, air: 1.6 }),
      geom: { r: 0.46, ws: 1.55, wy: -0.32, track: 1.1, travel: 0.55, inertia: 2.4, hit: [2.6, 0.97, 0.6],
        body: [[2.8, -0.05, 0.2], [2.5, 0.2, 0.3], [-2.45, -0.08, 0.2], [-2.45, 0.9, 0.35], [0.0, 0.88, 0.5, true], [-1.1, 0.88, 0.5, true]] } },
    // Lap Race roster: realistic road and race cars, used only in Lap Race
    { id: 'kite', name: 'Corvo HT', style: 'kite', wheel: 'wedge', rims: 'five', tune: 1, paint: 'pearl', lap: true, price: 0, cls: 'D', drive: 'FWD', engine: '2.0L I4 turbo', hp: 245, kg: 1290,
      trait: 'Front-drive hot hatch: forgiving, nimble and quick out of slow corners',
      mod: mods({ force: 1.2, power: 1.2, boost: 1.1, grip: 1.2, roll: 0.9, damp: 1.1, tol: 1, mass: 0.95, cda: 0.92 }),
      geom: { r: 0.36, ws: 1.28, wy: -0.34, track: 0.8, travel: 0.42, inertia: 2.2, hit: [2.0, 0.93, 0.52],
        body: [[2.0, -0.3, 0.2], [1.95, 0.15, 0.35], [-1.92, -0.3, 0.2], [-1.9, 0.34, 0.35], [0.3, 0.78, 0.5, true], [-1.0, 0.78, 0.5, true]] } },
    { id: 'sable', name: 'Sable S2', style: 'sable', wheel: 'wedge', rims: 'mesh', tune: 1.1, paint: 'ember', lap: true, price: 2500, cls: 'C', drive: 'RWD', engine: '2.4L flat-4', hp: 232, kg: 1180,
      trait: 'Light rear-drive coupe: balanced, playful and easy to slide',
      mod: mods({ force: 1.32, power: 1.32, boost: 1.15, grip: 1.28, roll: 0.85, damp: 1.15, tol: 1, mass: 0.86, cda: 0.85 }),
      geom: { r: 0.36, ws: 1.33, wy: -0.34, track: 0.84, travel: 0.4, inertia: 2.2, hit: [2.12, 0.97, 0.48],
        body: [[2.12, -0.3, 0.2], [2.0, 0.12, 0.35], [-2.08, -0.3, 0.2], [-2.0, 0.34, 0.35], [-0.1, 0.74, 0.5, true], [-0.9, 0.7, 0.5, true]] } },
    { id: 'arden', name: 'Arden S6', style: 'arden', wheel: 'wedge', rims: 'twin', tune: 1.2, paint: 'onyx', lap: true, price: 5000, cls: 'B', drive: 'RWD', engine: '3.0L I6 twin-turbo', hp: 480, kg: 1720,
      trait: 'Four-door sport saloon: huge mid-range torque and stable at speed',
      mod: mods({ force: 1.5, power: 1.52, boost: 1.25, grip: 1.3, roll: 0.86, damp: 1.2, tol: 2, mass: 1.12, cda: 0.88 }),
      geom: { r: 0.38, ws: 1.5, wy: -0.34, track: 0.86, travel: 0.42, inertia: 2.5, hit: [2.42, 0.99, 0.56],
        body: [[2.42, -0.3, 0.2], [2.3, 0.2, 0.35], [-2.42, -0.3, 0.2], [-2.3, 0.4, 0.35], [0.3, 0.92, 0.5, true], [-1.0, 0.9, 0.5, true]] } },
    { id: 'baron', name: 'Baron GT8', style: 'baron', wheel: 'wedge', rims: 'five', tune: 1.35, paint: 'maroon', lap: true, price: 9000, cls: 'A', drive: 'RWD', engine: '5.2L V8', hp: 620, kg: 1640,
      trait: 'Front-engine V8 grand tourer: brutal power, needs a careful right foot',
      mod: mods({ force: 1.66, power: 1.72, boost: 1.3, boostTime: 1.1, grip: 1.36, roll: 0.82, damp: 1.2, tol: 2, mass: 1.05, cda: 0.8 }),
      geom: { r: 0.38, ws: 1.5, wy: -0.34, track: 0.88, travel: 0.4, inertia: 2.5, hit: [2.4, 1.02, 0.5],
        body: [[2.32, -0.3, 0.2], [2.2, 0.15, 0.35], [-2.42, -0.3, 0.2], [-2.3, 0.3, 0.35], [-0.3, 0.77, 0.5, true], [-1.0, 0.72, 0.5, true]] } },
    { id: 'vesper', name: 'Vesper V10', style: 'vesper', wheel: 'wedge', rims: 'blade', tune: 1.5, paint: 'solar', lap: true, price: 16000, cls: 'S', drive: 'AWD', engine: '5.2L V10', hp: 780, kg: 1420,
      trait: 'Mid-engine all-wheel-drive supercar: savage grip and a 9000 rpm scream',
      mod: mods({ force: 1.85, power: 1.92, boost: 1.4, boostTime: 1.15, grip: 1.52, roll: 0.78, damp: 1.25, tol: 2, mass: 0.92, cda: 0.7, lift: 1.1 }),
      geom: { r: 0.38, ws: 1.42, wy: -0.34, track: 0.9, travel: 0.38, inertia: 2.4, hit: [2.32, 1.04, 0.46],
        body: [[2.3, -0.3, 0.2], [2.25, 0.2, 0.35], [-2.3, -0.3, 0.2], [-2.2, 0.15, 0.35], [0.6, 0.69, 0.5, true], [-0.3, 0.68, 0.5, true]] } },
    // newer Lap garage cars (cars5.js): each a variant body with its own proportions, kit and engine
    { id: 'tempo', name: 'Tempo R4', style: 'tempo', wheel: 'wedge', rims: 'beadlock', tune: 1.12, paint: 'lagoon', lap: true, price: 3500, cls: 'C', drive: 'AWD', engine: '2.0L I4 turbo, rally spec', hp: 320, kg: 1380,
      trait: 'Rally-bred hatch: all-wheel drive, tall and tough, loves a loose corner',
      mod: mods({ force: 1.4, power: 1.4, boost: 1.18, grip: 1.34, roll: 0.9, damp: 1.1, tol: 2, mass: 1.0, cda: 0.95 }),
      geom: { r: 0.37, ws: 1.3, wy: -0.31, track: 0.84, travel: 0.48, inertia: 2.25, hit: [2.05, 0.98, 0.56],
        body: [[2.05, -0.27, 0.2], [2.0, 0.18, 0.35], [-1.98, -0.27, 0.2], [-1.95, 0.37, 0.35], [0.3, 0.82, 0.5, true], [-1.0, 0.82, 0.5, true]] } },
    { id: 'mirage', name: 'Mirage RS', style: 'mirage', wheel: 'wedge', rims: 'mesh', tune: 1.25, paint: 'violet', lap: true, price: 6500, cls: 'B', drive: 'RWD', engine: '3.0L flat-6, 9,000 rpm', hp: 415, kg: 1340,
      trait: 'Wide-body track coupe: low, light and sharp, rewards a smooth line',
      mod: mods({ force: 1.6, power: 1.62, boost: 1.28, grip: 1.42, roll: 0.8, damp: 1.25, tol: 1, mass: 0.9, cda: 0.8 }),
      geom: { r: 0.37, ws: 1.41, wy: -0.33, track: 0.88, travel: 0.36, inertia: 2.3, hit: [2.24, 1.01, 0.45],
        body: [[2.24, -0.3, 0.2], [2.1, 0.1, 0.35], [-2.2, -0.3, 0.2], [-2.1, 0.3, 0.35], [-0.1, 0.68, 0.5, true], [-0.9, 0.65, 0.5, true]] } },
    { id: 'ronin', name: 'Ronin GT-R', style: 'ronin', wheel: 'wedge', rims: 'twin', tune: 1.4, paint: 'onyx', lap: true, price: 11000, cls: 'A', drive: 'AWD', engine: '3.8L V6 twin-turbo', hp: 565, kg: 1740,
      trait: 'All-wheel-drive super saloon: launches like a rocket, grips like glue',
      mod: mods({ force: 1.74, power: 1.8, boost: 1.34, boostTime: 1.1, grip: 1.46, roll: 0.84, damp: 1.22, tol: 2, mass: 1.1, cda: 0.84 }),
      geom: { r: 0.38, ws: 1.5, wy: -0.34, track: 0.9, travel: 0.4, inertia: 2.5, hit: [2.42, 1.04, 0.53],
        body: [[2.42, -0.3, 0.2], [2.3, 0.2, 0.35], [-2.42, -0.3, 0.2], [-2.3, 0.38, 0.35], [0.3, 0.87, 0.5, true], [-1.0, 0.85, 0.5, true]] } }
  ];
  G.car = id => G.CARS.find(c => c.id === id) || G.CARS[0];

  G.UPGRADES = [
    { id: 'engine', name: 'Engine', icon: 'E', desc: 'More power and acceleration',
      stat: s => (s.force / 1000).toFixed(1) + ' kN' },
    { id: 'turbo', name: 'Turbo', icon: 'T', desc: 'Stronger, longer boost',
      stat: s => (s.turboForce / 1000).toFixed(1) + ' kN · ' + s.turboTime.toFixed(1) + ' s' },
    { id: 'wheels', name: 'Wheels', icon: 'W', desc: 'Grip, steering, less rolling drag',
      stat: s => 'grip ' + s.grip.toFixed(2) },
    { id: 'suspension', name: 'Suspension', icon: 'S', desc: 'Softer bounce, safer landings',
      stat: s => 'safe drop ' + Math.round(s.tolerance * 3.6) + ' km/h' },
    { id: 'weight', name: 'Weight', icon: 'K', desc: 'Lighter, faster, better glide',
      stat: s => Math.round(s.mass) + ' kg' },
    { id: 'air', name: 'Air Control', icon: 'A', desc: 'Faster pitching and steering in the air, less wobble',
      stat: s => 'pitch ' + s.airTorque.toFixed(1) + ' · steer ' + s.airSteer.toFixed(1) }
  ];

  // Turns upgrade levels (0..5) and a car into the numbers the physics uses.
  G.stats = function (u, carId) {
    const car = G.car(carId), m = car.mod;
    return {
      force: (4200 + 1100 * u.engine) * m.force,            // N, peak engine force
      power: (100000 + 40000 * u.engine) * m.power,         // W, limits force at speed
      turboForce: (5000 + 1500 * u.turbo) * m.boost,        // N
      turboTime: (0.9 + 0.35 * u.turbo) * m.boostTime,      // s of boost per run
      grip: (0.55 + 0.1 * u.wheels) * m.grip,               // tyre friction coefficient
      roll: (0.46 - 0.034 * u.wheels) * m.roll,             // rolling drag off the ramp
      damp: (4.5 + 2.2 * u.suspension) * m.damp,            // shock damping per kg
      tolerance: 7 + 2.4 * u.suspension + m.tol,            // m/s impact absorbed without penalty
      mass: (1400 - 75 * u.weight) * m.mass,                // kg
      cda: (0.95 - 0.05 * u.weight) * m.cda,                // drag area
      lift: (3.0 + 0.35 * u.weight) * m.lift,               // lift area
      airTorque: (3.0 + 0.3 * u.weight + 0.5 * u.air) * m.air,   // rad/s² of mid-air rotation
      airSteer: (6 + 1.2 * u.air) * m.air,                  // m/s sideways in the air
      airResponse: 1.4 + 0.45 * u.air,                      // how quickly air steering reacts
      airSettle: 0.22 * u.air,                              // stops unwanted spin when pitch is released
      geom: car.geom
    };
  };

  G.PAINTS = [
    { id: 'lagoon', name: 'Lagoon', color: 0x0b8f9c, price: 0 },
    { id: 'ember', name: 'Ember', color: 0xd9311f, price: 100 },
    { id: 'solar', name: 'Solar', color: 0xf2a900, price: 100 },
    { id: 'maroon', name: 'Maroon', color: 0x7a1233, price: 150 },
    { id: 'violet', name: 'Violet', color: 0x5a2bd1, price: 150 },
    { id: 'pearl', name: 'Pearl', color: 0xe8ecf2, price: 200 },
    { id: 'onyx', name: 'Onyx', color: 0x17191f, price: 250 },
    { id: 'moss', name: 'Moss', color: 0x3d7a2a, price: 150 }
  ];

  // Visual parts. They change how a car looks, not how it drives.
  // Each option is [id, name, price]; the first one is what the car comes with.
  const opts = list => list.map(([id, name, price]) => ({ id, name, price }));
  G.STYLE = [
    { id: 'wing', name: 'Rear wing', options: opts([['stock', 'Stock', 0], ['none', 'No wing', 0], ['lip', 'Lip spoiler', 150], ['gt', 'GT wing', 400], ['drag', 'Twin-deck wing', 600]]) },
    { id: 'hood', name: 'Hood', options: opts([['stock', 'Stock', 0], ['scoop', 'Ram scoop', 250], ['vents', 'Heat vents', 300], ['blower', 'Blower', 500]]) },
    { id: 'skirts', name: 'Side skirts', options: opts([['stock', 'Stock', 0], ['sport', 'Sport', 200], ['aero', 'Aero blades', 350]]) },
    { id: 'front', name: 'Front bumper', options: opts([['stock', 'Stock', 0], ['splitter', 'Splitter', 250], ['bullbar', 'Bull bar', 250]]) },
    { id: 'rear', name: 'Rear end', options: opts([['stock', 'Stock', 0], ['diffuser', 'Diffuser', 250], ['quad', 'Quad exhaust', 300]]) },
    { id: 'rims', name: 'Rims', options: opts([['stock', 'Stock', 0], ['five', 'Five spoke', 200], ['mesh', 'Race mesh', 300], ['blade', 'Turbine', 350], ['dish', 'Deep dish', 400], ['twin', 'Twin spoke', 300], ['wire', 'Wire', 450], ['steel', 'Steelies', 150], ['beadlock', 'Beadlock', 350]]) },
    { id: 'rimColor', name: 'Rim colour', options: opts([['stock', 'Stock', 0], ['black', 'Black', 100], ['gold', 'Gold', 150], ['red', 'Red', 100], ['cyan', 'Cyan', 150], ['white', 'White', 100], ['bronze', 'Bronze', 200], ['purple', 'Purple', 150]]) },
    { id: 'roof', name: 'Roof', options: opts([['stock', 'Stock', 0], ['scoop', 'Air scoop', 200], ['lightbar', 'Light bar', 300]]) },
    { id: 'decals', name: 'Decals', options: opts([['stock', 'Stock', 0], ['none', 'Clean', 0], ['stripes', 'Racing stripes', 150], ['flames', 'Flames', 300], ['number', 'Race number', 200], ['swoosh', 'Speed swoosh', 350], ['chequer', 'Chequered', 300], ['sponsor', 'Sponsor livery', 450], ['camo', 'Camo', 400], ['twotone', 'Two-tone', 250]]) },
    { id: 'tint', name: 'Window tint', options: opts([['stock', 'Stock', 0], ['dark', 'Limo black', 100], ['amber', 'Amber', 150], ['blue', 'Ice blue', 150]]) },
    { id: 'neon', name: 'Underglow', options: opts([['stock', 'Off', 0], ['cyan', 'Cyan', 300], ['pink', 'Pink', 300], ['green', 'Green', 300], ['purple', 'Purple', 300], ['orange', 'Orange', 300], ['red', 'Red', 300], ['white', 'White', 300]]) },
    { id: 'plate', name: 'Number plate', options: opts([['stock', 'Standard', 0], ['custom', 'Your name', 200], ['euro', 'Euro', 100], ['yellow', 'Yellow', 100], ['maroon', 'Maroon', 150], ['race', 'Race black', 150]]) }
  ];
  G.DEFAULT_STYLE = () => Object.fromEntries(G.STYLE.map(s => [s.id, 'stock']));

  // Conditions a level can be driven in. grip and roll change how the car drives; reward multiplies the coins.
  G.WEATHER = {
    day: { name: 'Day', grip: 1, roll: 1, reward: 1 },
    night: { name: 'Night', grip: 1, roll: 1, reward: 1.15 },
    rain: { name: 'Rain', grip: 0.72, roll: 1.07, reward: 1.25 }
  };

  G.DEFAULT_UPGRADES = () => ({ engine: 0, turbo: 0, wheels: 0, suspension: 0, weight: 0, air: 0 });
})(globalThis.G = globalThis.G || {});

// Per-world UI colours: [glass tint, panel dark, accent]. HUD controls and result pop-ups take these from the level.
(function (G) {
  const T = {
    stadium: ['#2f63d6', '#173a8c', '#ffd23f'], desert: ['#c4521c', '#7a2a0c', '#ffb02e'], arctic: ['#1f8ed0', '#0f4f86', '#bff3ff'],
    mountains: ['#3a7ad8', '#1d3f86', '#e6f6ff'], city: ['#a21fb4', '#5a0f78', '#ff3fb4'], industrial: ['#5a6878', '#2c3642', '#f2c014'],
    jungle: ['#1f9a52', '#0f5a2c', '#c6ff5a'], volcano: ['#c4301a', '#6a1208', '#ffb040'], moon: ['#3a4cb0', '#1a2468', '#7af0ff'],
    coast: ['#1a9ab8', '#0c5a78', '#fff1b0'], crystal: ['#9a3ad8', '#521a88', '#ff9ae6'], boss: ['#b01a3a', '#5a0a1e', '#ffd23f']
  };
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).join(',');
  G.applyTint = function (el, theme) {
    if (!el) return;
    const t = T[theme] || T[(G.THEME_BASE || {})[theme]] || T.stadium;
    el.style.setProperty('--glass', `rgba(${rgb(t[0])}, .68)`);
    el.style.setProperty('--glass-hi', `rgba(${rgb(t[2])}, .34)`);
    el.style.setProperty('--p1', t[0]); el.style.setProperty('--p2', t[1]); el.style.setProperty('--acc', t[2]);
  };
})(globalThis.G);
