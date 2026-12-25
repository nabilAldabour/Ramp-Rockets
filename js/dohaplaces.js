// Places in Doha and Lusail the game knows by name: landmarks it draws itself, places it announces as you
// arrive, where you can start a drive, and where the collectibles and jumps are. All by real latitude/longitude.
(function (G) {
  // landmarks with hand-built models (the OpenStreetMap shapes there are left out of the map data)
  const MODELS = [
    { id: 'torch', name: 'Aspire Tower (The Torch)', at: [25.26252, 51.44475], h: 300 },
    { id: 'khalifa', name: 'Khalifa International Stadium', at: [25.26373, 51.44830] },
    { id: 'lusailstadium', name: 'Lusail Stadium', at: [25.42079, 51.49034] },
    { id: 'lusailtowers', name: 'Lusail Plaza Towers', at: [25.41755, 51.50613], towers: [[25.41833, 51.5067, 301], [25.41711, 51.50701, 301], [25.41805, 51.50525, 216], [25.41672, 51.5055, 216]] },
    { id: 'katara', name: 'Katara Towers', at: [25.38943, 51.53110] },
    { id: 'dohatower', name: 'Doha Tower', at: [25.31744, 51.52835] },
    { id: 'tornado', name: 'Tornado Tower', at: [25.31929, 51.52798] },
    { id: 'sheraton', name: 'Sheraton Grand Doha', at: [25.31933, 51.53678] },
    { id: 'mia', name: 'Museum of Islamic Art', at: [25.29562, 51.53929] },
    { id: 'nmoq', name: 'National Museum of Qatar', at: [25.28771, 51.54907] }
  ];
  // places drawn from the map data itself, announced when you pass
  const NAMED = [
    ['Villaggio Mall', 25.26007, 51.44297, 260], ['Hyatt Plaza', 25.25652, 51.43770, 160], ['Place Vendôme', 25.40420, 51.52052, 300],
    ['Porto Arabia, The Pearl', 25.36980, 51.54400, 420], ['Souq Waqif', 25.28847, 51.53351, 220], ['Palm Towers', 25.31832, 51.52670, 120],
    ['Al Bidda Tower', 25.31639, 51.52622, 90], ['Burj Al Mana', 25.31388, 51.52122, 90], ['City Center Doha', 25.32553, 51.53050, 180],
    ['Msheireb Downtown', 25.28647, 51.52668, 300], ['Hamad International Airport', 25.26598, 51.60903, 900], ['Doha Festival City', 25.38597, 51.44090, 350],
    ['Katara Cultural Village', 25.36000, 51.52500, 400], ['Ezdan Mall', 25.33292, 51.46237, 200], ['Gulf Mall', 25.33530, 51.46064, 160]
  ];
  const DISTRICTS = [
    ['West Bay', 25.3230, 51.5290, 1400], ['Lusail', 25.4150, 51.5050, 2600], ['Lusail Marina', 25.3870, 51.5260, 1100], ['The Pearl', 25.3720, 51.5470, 1500],
    ['Katara', 25.3600, 51.5240, 700], ['Corniche', 25.3010, 51.5220, 1100], ['Msheireb', 25.2860, 51.5260, 700], ['Al Sadd', 25.2840, 51.5050, 1500],
    ['Aspire Zone', 25.2630, 51.4460, 1000], ['Al Waab', 25.2600, 51.4720, 1800], ['Al Rayyan', 25.2900, 51.4300, 3000], ['Al Dafna', 25.3400, 51.5200, 1200],
    ['Al Markhiya', 25.3500, 51.4950, 1500], ['Al Gharrafa', 25.3350, 51.4650, 1800], ['Old Airport', 25.2650, 51.5600, 2000], ['Al Hilal', 25.2650, 51.5400, 1400],
    ['Duhail', 25.3600, 51.4750, 1500], ['Madinat Khalifa', 25.3150, 51.4800, 1600], ['Al Muntazah', 25.2770, 51.5250, 900], ['Bin Mahmoud', 25.2900, 51.5150, 700]
  ];
  // where a drive can start: the car is put on the nearest suitable road, in the right-hand lane
  const STARTS = [
    { id: 'corniche', name: 'Corniche', note: 'Al Corniche Street at Al Bidda', at: [25.3020, 51.5180], road: /Corniche/i },
    { id: 'aspire', name: 'Aspire Tower', note: 'Aspire Zone, beside the Torch', at: [25.2650, 51.4420], minor: true },
    { id: 'sheraton', name: 'Sheraton Grand', note: 'The tip of West Bay', at: [25.3180, 51.5345], road: /Corniche/i },
    { id: 'westbay', name: 'West Bay', note: 'Doha Tower and the towers of Dafna', at: [25.3195, 51.5270], minor: true },
    { id: 'mia', name: 'Museum of Islamic Art', note: 'Corniche, east end', at: [25.2940, 51.5380], road: /Corniche/i },
    { id: 'souq', name: 'Souq Waqif', note: 'Old Doha and Msheireb', at: [25.2870, 51.5300], minor: true },
    { id: 'katara', name: 'Katara', note: 'Katara Cultural Village', at: [25.3600, 51.5230], minor: true },
    { id: 'pearl', name: 'The Pearl', note: 'Porto Arabia', at: [25.3680, 51.5445], minor: true },
    { id: 'lusailmarina', name: 'Lusail Marina', note: 'Katara Towers', at: [25.3880, 51.5290], minor: true },
    { id: 'lusail', name: 'Lusail Boulevard', note: 'Lusail Plaza Towers', at: [25.4160, 51.5030], minor: true },
    { id: 'lusailstadium', name: 'Lusail Stadium', note: 'North of the stadium', at: [25.4250, 51.4900] },
    { id: 'vendome', name: 'Place Vendôme', note: 'Lusail', at: [25.4060, 51.5180], minor: true },
    { id: 'villaggio', name: 'Villaggio Mall', note: 'Al Waab Street', at: [25.2585, 51.4440] },
    { id: 'airport', name: 'Hamad International Airport', note: 'The airport road', at: [25.2600, 51.5880] }
  ];
  // collectibles: one near each of these places, on the roadside
  const TOKENS = [
    [25.26252, 51.44475], [25.26373, 51.44830], [25.42079, 51.49034], [25.41755, 51.50613], [25.38943, 51.53110], [25.31744, 51.52835], [25.31929, 51.52798],
    [25.31933, 51.53678], [25.29562, 51.53929], [25.28771, 51.54907], [25.26007, 51.44297], [25.25652, 51.43770], [25.40420, 51.52052], [25.36980, 51.54400],
    [25.28847, 51.53351], [25.31832, 51.52670], [25.31388, 51.52122], [25.32553, 51.53050], [25.28647, 51.52668], [25.26598, 51.60903], [25.38597, 51.44090],
    [25.36000, 51.52500], [25.33292, 51.46237], [25.33530, 51.46064], [25.3400, 51.5200], [25.3500, 51.4950], [25.2650, 51.5600], [25.3600, 51.4750],
    [25.2840, 51.5050], [25.3150, 51.4800]
  ];
  // jump ramps sit in big open car parks: [lat, lon, heading in degrees (0 = north), mega]
  const RAMPS = [[25.42150, 51.48330, 90, true], [25.29270, 51.54180, 90, false], [25.25925, 51.44418, 0, false]];
  G.DohaPlaces = { MODELS, NAMED, DISTRICTS, STARTS, TOKENS, RAMPS };
})(globalThis.G = globalThis.G || {});
