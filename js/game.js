// Game flow, controls, camera and the main loop.
(function (G) {
  const T = THREE, UI = G.UI, Sound = G.Audio, Music = G.Music, Haptics = G.Haptics, Tilt = G.Tilt, $ = UI.$;
  const app = $('app'), canvas = $('view');
  let renderer;
  try { renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); }
  catch (e) { $('nogl').hidden = false; return; }

  const save = G.Save.load();
  G.Platform.setPref(save.input);
  G.Achievements.init(save, () => G.Save.write(save), (t, k) => UI.toast(t, k));
  Object.defineProperty(G, 'plateText', { get: () => (save.nickname || 'RAMP 1').toUpperCase().replace(/[^A-Z0-9 ]/g, '').slice(0, 9) || 'RAMP 1' });   // the 'Your name' number plate
  let level = G.level(save.level), world = null;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const envMap = G.Models.environment(renderer);
  G.Thumbs.init(renderer, envMap);
  const camera = new T.PerspectiveCamera(62, 0.5, 0.3, 1600);

  G.Surfaces.anisotropy = G.Textures.anisotropy = Math.min(12, renderer.capabilities.getMaxAnisotropy());
  const post = new G.Post(renderer);

  function lights(scene, hemi, sun) {
    const sky = new T.HemisphereLight(0xdceeff, 0x55603a, hemi);
    scene.add(sky);
    const d = new T.DirectionalLight(0xfff1d6, sun);
    d.castShadow = true; d.shadow.mapSize.set(1024, 1024);
    Object.assign(d.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 170 });
    d.shadow.bias = -0.0004; d.shadow.normalBias = 0.045; d.shadow.radius = 2;
    scene.add(d, d.target);
    d.userData.sky = sky;
    return d;
  }

  // Track scene
  const track = new T.Scene();
  const sun = lights(track, 0.45, 3);
  const sky = new G.Sky(renderer, track);          // also lights the track and fills its reflections
  // a soft light from behind the camera, so the side of the car we look at never goes flat
  const fill = new T.DirectionalLight(0xbcd2ff, 0.6);
  fill.position.set(-0.35, 0.5, 1); track.add(fill);
  const trackLook = { sunDir: sky.sunDir, sunColor: new T.Color(), flare: 0, rays: 0, haze: 0, bloom: 0.6, threshold: 1.2, grade: null, rush: 0, time: 0 };
  const fx = new G.Effects(track);
  const rain = new G.Rain(track);
  const ghost = new G.GhostView(track);
  // always in the scene (switched off by day), so the weather never makes the shaders rebuild
  const headlight = new T.SpotLight(0xfff0cf, 0, 85, 0.52, 0.65, 1.3);
  track.add(headlight, headlight.target);

  // Garage scene
  const garage = new T.Scene();
  garage.environment = envMap;
  garage.background = new T.Color(0x0a1020);
  garage.fog = new T.Fog(0x0a1020, 15, 30);
  const gSun = lights(garage, 0.6, 1.9);
  gSun.position.set(5, 10, 6);
  // coloured rim lights from behind outline the car
  for (const [color, x] of [[0xffd2a0, -8], [0xd6e4ff, 8]]) {    // warm and cool studio rims
    const rim = new T.DirectionalLight(color, 1.3);
    rim.position.set(x, 3.5, -5); garage.add(rim);
  }
  garage.add(G.Models.garage());
  const turntable = new T.Group(); garage.add(turntable);
  const garageLook = { sunDir: new T.Vector3(0, 1, 0), sunColor: new T.Color(0), flare: 0, rays: 0, haze: 0, bloom: 0.55, threshold: 1.15, grade: { saturation: 1.07, contrast: 1.06, tint: '#ffffff' }, rush: 0, time: 0 };

  // the soft dark patch right under a car, which sits it firmly on the ground
  const blobMap = G.Models.canvasTexture(128, 128, (x) => {
    // a soft-edged oval drawn with a gradient (iPhones cannot blur a canvas)
    x.fillStyle = '#000'; x.fillRect(0, 0, 128, 128);
    const g = x.createRadialGradient(64, 64, 12, 64, 64, 62);
    g.addColorStop(0, '#fff'); g.addColorStop(0.35, '#f4f4f4'); g.addColorStop(0.65, '#8a8a8a'); g.addColorStop(0.85, '#222'); g.addColorStop(1, '#000');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  });
  function blob() {
    const m = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ color: 0x000000, alphaMap: blobMap, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }));
    m.rotation.x = -Math.PI / 2;
    return m;
  }
  const underCar = blob(), underShow = blob();
  track.add(underCar); turntable.add(underShow);
  const footprint = car => { const b = new T.Box3().setFromObject(car), s = b.getSize(new T.Vector3()); return [s.x * 1.12, s.z * 1.1]; };

  // ---------- graphics setting ----------
  // Auto starts high and steps down on phones that cannot keep up.
  const STEPS = [['high', 1], ['high', 0.9], ['high', 0.8], ['medium', 0.9], ['medium', 0.78], ['low', 1], ['low', 0.85], ['low', 0.7]];
  // only clearly modest phones begin lower; every other phone is judged by how fast it really draws
  const firstStep = (navigator.hardwareConcurrency || 8) < 4 || (navigator.deviceMemory || 8) <= 3 ? 3 : 0;
  let step = firstStep;
  let quality = null;
  const STYLE_IDS = ['anime', 'cartoon', 'realistic'];
  function applyGraphics() {
    const style = STYLE_IDS.includes(save.graphics) ? save.graphics : 'realistic';
    // quality: Auto starts at High and steps down when the device struggles; Low, Medium and High stay put
    const auto = !['low', 'medium', 'high'].includes(save.gfxLevel);
    const level = auto ? (step >= 5 ? 'low' : step >= 3 ? 'medium' : 'high') : save.gfxLevel;
    const set = G.GFX[style];
    quality = !post.supported ? G.QUALITY.low : style === 'realistic' && level === 'high' && G.pc ? set.pc : set[level];
    G.gfxNow = { style, level, auto };
    G.maxPixels = G.pc && level === 'high' ? 8.4e6 : level === 'low' ? 1.6e6 : 3.4e6;      // a PC draws the effects at full monitor resolution
    G.detail = quality.detail; G.textureSize = quality.detail ? 512 : 256;
    G.Textures.max = quality.detail ? 2048 : 1024; G.Textures.anisotropy = Math.min(G.Surfaces.anisotropy, quality.detail ? (G.pc ? 16 : 8) : 3); G.Land.blend = quality.post;
    const screenRatio = window.devicePixelRatio || 1;
    // Ultra also supersamples on screens that are not very sharp themselves
    const ratio = Math.min(style === 'realistic' && level === 'high' ? Math.max(screenRatio, G.pc ? 1.5 : 1.6) : screenRatio, quality.scale) * (auto ? STEPS[step][1] : 1);
    renderer.setPixelRatio(Math.max(0.75, ratio));
    for (const light of [sun, gSun]) {
      if (light.shadow.mapSize.x === quality.shadow) continue;
      light.shadow.mapSize.set(quality.shadow, quality.shadow);
      if (light.shadow.map) { light.shadow.map.dispose(); light.shadow.map = null; }
    }
    if (quality.post) post.configure(quality); else post.release();
  }

  let trackCar, garageCar, sim;
  let screen = 'menu', time = 0, phaseT = 0, acc = 0, slow = 0, shake = 0;
  let charge = 0, charging = false, chargeT = 0, spin = 2.5, spinVel = 0, flipShown = false;
  let width = 1, height = 1;
  const camPos = new T.Vector3(), camLook = new T.Vector3(), tmp = new T.Vector3();
  const input = { pitch: 0, boost: false, steer: 0 };
  const recorder = new G.Recorder(), replay = new G.CrashReplay(), tutorial = new G.Tutorial();
  let noted = 0;               // events of this frame already written into the recording
  let runMissions = [], pending = null, passed = false, ghostAt = null, replayT = 0;
  let exposure = 1.05, skyLight = 1, bolt = 8, flash = 0, thunder = 0;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  const carId = () => G.level(save.level).car;       // every level has its own car
  const mine = id => G.Save.car(save, id || carId());
  const paintColor = id => G.PAINTS.find(p => p.id === mine(id).paint).color;
  let preview = null;          // car being looked at in the garage
  let trying = null;           // visual part shown on the garage car before it is bought
  let showAngle = null;        // turntable angle that shows the part just picked
  // turntable angle that faces each kind of part towards the camera
  const PART_VIEW = { wing: 0.55, rear: 0.35, hood: 2.55, front: 2.55, skirts: 1.55, rims: 1.4, rimColor: 1.4, roof: 2.2, decals: 1.75, tint: 2.1, neon: 1.9 };
  function buildCars() {
    if (trackCar) G.Models.dispose(trackCar);
    if (garageCar) G.Models.dispose(garageCar);
    const own = carId();
    trackCar = G.Models.car(own, paintColor(own), mine(own).upgrades, mine(own).style); track.add(trackCar);
    underCar.scale.set(...footprint(trackCar), 1);
    const id = preview || own, geom = G.car(id).geom;
    const style = trying && id === own ? { ...mine(id).style, [trying.slot]: trying.option } : mine(id).style;
    garageCar = G.Models.car(id, paintColor(id), mine(id).upgrades, style);
    underShow.scale.set(...footprint(garageCar), 1); underShow.position.y = -0.043;
    turntable.add(garageCar);
    garageCar.position.y = geom.r - geom.wy - 0.14;
  }

  function loadLevel() {
    level = G.level(save.level);
    for (const id of ['hud', 'results', 'replay', 'coach']) G.applyTint(document.getElementById(id), level.theme);
    const weather = G.weatherFor(level, save.weather);
    if (world && world.level === level && world.weather === weather && world.detail === G.detail && world.fine === G.Land.blend && world.sharp === G.Textures.max) return;
    if (world) world.dispose();
    const look = sky.set(level.theme, weather);
    world = new G.World(track, level, weather, look);
    // nothing past the end of the fog can be seen, so it is not drawn at all (also sharpens depth)
    camera.far = Math.max(450, look.fog[1] * 1.1); camera.updateProjectionMatrix();
    const th = world.theme;
    sun.userData.sky.color.set(th.hemi[0]); sun.userData.sky.groundColor.set(th.hemi[1]); sun.userData.sky.intensity = skyLight = th.hemi[2] * (look.ambient || 0.4);
    sun.color.set(look.light[0]); sun.intensity = look.light[1];
    // the soft light from behind keeps the car readable against a low sun
    fill.color.set(look.fill ? look.fill[0] : '#bcd2ff'); fill.intensity = look.fill ? look.fill[1] : sky.dark ? 0.5 : 1.1;
    const clear = !look.overcast, moon = !!look.moon;
    trackLook.sunColor.set(look.sun);
    trackLook.flare = !clear ? 0 : moon ? 0.25 : level.theme === 'city' || level.theme === 'volcano' ? 0.75 : 1;
    trackLook.rays = !clear ? 0 : moon ? 0.1 : level.theme === 'moon' ? 0.07 : 0.12;
    trackLook.haze = 0.055 * (look.haze === undefined ? 1 : look.haze);
    trackLook.bloom = sky.dark ? 0.7 : 0.42; trackLook.threshold = sky.dark ? 1.1 : 1.6;
    trackLook.grade = look.grade; trackLook.ssr = 1;
    fx.dustColors = th.dust;
    rain.on = weather === 'rain';
    headlight.intensity = th.dark ? 560 : weather === 'rain' ? 150 : 0;
    // after dark the camera is stopped down, except where the place is already dim
    exposure = !th.dark ? 0.94 * (look.exposure || 1) : level.theme === 'boss' ? 0.95 : level.theme === 'moon' ? 1.05 : 0.95;
    bolt = 4 + Math.random() * 6; flash = thunder = 0; $('flash').style.opacity = 0;
  }


  // ---------- racing ----------
  let race = null, paused = false, backTo = 'menu';
  const from = () => { if (screen === 'home' || screen === 'menu') backTo = screen; };
  const raceCore = {
    scene: track, camera, fx, Sound, Music, Haptics, blobMap, get muted() { return save.muted; }, get save() { return save; }, write: () => G.Save.write(save), get rain() { return rain; }, get headlight() { return headlight; },
    // sky, lights and fog for a race circuit (the same recipe as a level)
    look(themeName, weather) {
      const look = sky.set(themeName, weather), th = G.themeFor(themeName, weather);
      camera.far = Math.max(450, look.fog[1] * 1.1); camera.updateProjectionMatrix();
      sun.userData.sky.color.set(th.hemi[0]); sun.userData.sky.groundColor.set(th.hemi[1]); sun.userData.sky.intensity = skyLight = th.hemi[2] * (look.ambient || 0.4);
      sun.color.set(look.light[0]); sun.intensity = look.light[1];
      fill.color.set(look.fill ? look.fill[0] : '#bcd2ff'); fill.intensity = look.fill ? look.fill[1] : sky.dark ? 0.5 : 1.1;
      const clear = !look.overcast, moon = !!look.moon;
      trackLook.sunColor.set(look.sun);
      trackLook.flare = !clear ? 0 : moon ? 0.25 : themeName === 'city' || themeName === 'volcano' ? 0.75 : 1;
      trackLook.rays = !clear ? 0 : moon ? 0.1 : 0.12;
      trackLook.haze = 0.055 * (look.haze === undefined ? 1 : look.haze);
      trackLook.bloom = sky.dark ? 0.7 : 0.42; trackLook.threshold = sky.dark ? 1.1 : 1.6;
      trackLook.grade = look.grade; trackLook.rush = 0; trackLook.ssr = 1;
      fx.dustColors = th.dust; rain.on = false; headlight.intensity = 0;
      exposure = !th.dark ? 0.94 * (look.exposure || 1) : 0.95;
      return look;
    },
    tune(o) { Object.assign(trackLook, o); },
    get lights() { return { sun, fill, sky: sun.userData.sky }; }
  };
  function startRace(opts) {
    if (race) { race.dispose(); race = null; }
    if (world) { world.dispose(); world = null; }
    trackCar.visible = false; underCar.visible = false; ghost.hide(); fx.clear(); releaseAll(); paused = false;
    Sound.start(opts.field[0].id);
    screen = 'racing'; UI.screen('racing');
    race = opts.mode === 'city' ? new G.CityWorld(raceCore, opts) : new G.Race(raceCore, opts);
    G.RaceUI.begin(race);
    resize();
    return race;
  }
  function stopRace() {
    if (race) { race.dispose(); race = null; }
    paused = false; fx.clear(); trackCar.visible = true; underCar.visible = true;
    screen = 'race'; UI.screen('race'); releaseAll();
    newRun(); resize();
  }
  const raceKeys = () => {
    const r = G.RaceUI.ctl, tilt = Tilt.read();
    const key = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0);
    const pad = r.analog || (G.Pad.connected ? G.Pad.steer : 0);   // touch wheel/stick, or a controller's left stick
    return {
      steer: key || ((r.right ? 1 : 0) - (r.left ? 1 : 0)) || pad || (Tilt.active ? tilt.steer : 0),
      drift: r.drift || keys.has('Space') || keys.has('ShiftLeft'),
      brake: r.brake || keys.has('ArrowDown') || keys.has('KeyS'),
      gas: r.gas || keys.has('ArrowUp') || keys.has('KeyW'), pedalBrake: r.pedalBrake,
      item: G.RaceUI.pressed(),
      auto: !save.race || save.race.drift !== 'manual'
    };
  };
  function raceFrame(dt) {
    time += dt;
    if (!race) return;
    if (paused) { if (G.Photo.on) G.Photo.frame(); Sound.drive({}); return; }
    race.update(dt, raceKeys());
    fx.update(dt);
    if (race.rainOn) rain.update(dt, camera, Math.abs(race.player.fs || 0));
    const p = race.player, at = sun.target.position;
    const snap = v => Math.round(v / 2) * 2;
    at.set(snap(p.x), snap(p.y), snap(p.z));
    sun.position.copy(at).addScaledVector(sky.lightDir, 80);
  }

  // ---------- flow ----------
  function newRun() {
    loadLevel();
    sim = new G.Sim(level, G.stats(mine(level.car).upgrades, level.car), world.weather);
    world.spawn(sim.objects);
    recorder.reset(); noted = 0; runMissions = []; pending = null; passed = false; ghostAt = null;
    tutorial.stop();
    ghost.load(level.id, save.ghost);
    runBest = save.best[level.id] || 0;
    fx.clear(); releaseAll();
    charge = 0; charging = false; chargeT = 0; phaseT = 0; acc = 0; slow = 0; shake = 0; flipShown = false;
    $('toasts').innerHTML = '';
    UI.coach(null); UI.combo(1, 0);
    UI.hudMissions(G.Missions.list(level), G.Missions.done(save, level.id));
    poseCar(); cameraRig(1, true);
    Tilt.calibrate();                     // every round starts with the tilt centred
  }
  let upNext = null;           // level to move on to when leaving the results of a first win
  let runBest = 0;             // best distance when this round began, shown on the tape
  function selectLevel(id) {
    save.level = id; preview = trying = null; upNext = null; G.Save.write(save);
    buildCars(); newRun();
  }
  function moveOn() { if (screen === 'results' && upNext) selectLevel(upNext); }
  function applyTilt() {
    Tilt.sensitivity = save.sensitivity; Tilt.invert = save.invert;
    if (save.tilt) Tilt.enable(); else Tilt.disable();
  }
  function changeSetting(fn) { fn(); G.Save.write(save); UI.settings(save); }
  let cheatTaps = 0, cheatLast = 0;
  const handlers = {
    settings() { from(); screen = 'settings'; releaseAll(); applyTilt(); Tilt.calibrate(); UI.settings(save); UI.screen('settings'); resize(); },
    tilt() { changeSetting(() => { save.tilt = !save.tilt; applyTilt(); }); },
    autodrift() { changeSetting(() => { save.race.drift = save.race.drift === 'manual' ? 'auto' : 'manual'; }); },
    steer(id) { changeSetting(() => { save.race.steer = id; }); },
    input(v) { changeSetting(() => { save.input = v; }); G.Platform.setPref(v); },
    orient(v) { changeSetting(() => { save.orient = v; }); lockOrientation.done = true; lockOrientation(); setTimeout(resize, 60); setTimeout(resize, 400); },
    wheelDeg(v) { changeSetting(() => { save.race.wheelDeg = v; }); },
    invert() { changeSetting(() => { save.invert = !save.invert; Tilt.invert = save.invert; }); },
    sensitivity(i) { changeSetting(() => { save.sensitivity = i; Tilt.sensitivity = i; }); },
    center() { Tilt.calibrate(); },
    music() { changeSetting(() => { save.music = !save.music; Music.setEnabled(save.music); }); },
    vibrate() { changeSetting(() => { save.vibrate = !save.vibrate; Haptics.enabled = save.vibrate; }); Haptics.buzz('mission'); },
    ghost() { changeSetting(() => { save.ghost = !save.ghost; }); },
    gfxLevel(v) {
      changeSetting(() => { save.gfxLevel = ['low', 'medium', 'high'].includes(v) ? v : 'auto'; });
      step = firstStep; frames = 0; frameTime = 0; settle = 90;
      applyGraphics();
      if (world.detail !== G.detail) newRun();
      resize();
    },
    graphics(v) {
      if (!STYLE_IDS.includes(v)) return;
      changeSetting(() => { save.graphics = v; });
      step = firstStep; frames = 0; frameTime = 0; settle = 90;
      applyGraphics();
      if (world.detail !== G.detail) newRun();
      resize();
    },
    replays() { changeSetting(() => { save.replays = !save.replays; }); },
    tutorial() { save.tutorial = false; G.Save.write(save); handlers.play(); },
    skipTutorial() { tutorial.stop(); save.tutorial = true; G.Save.write(save); UI.coach(null, false); },
    skipReplay() { if (screen === 'replay') showResults(); },
    weather(id) {
      if (!G.weatherFor(level, id) || G.weatherFor(level, id) !== id) return;
      save.weather = id; G.Save.write(save); UI.menu(save); resize();
    },
    board() { from(); screen = 'board'; releaseAll(); UI.screen('board'); G.Board.open(save); resize(); },
    fullscreen() {
      changeSetting(() => { save.fullscreen = !save.fullscreen; });
      if (save.fullscreen) G.Screen.enter(); else G.Screen.exit();
    },
    // tapping the coins on the menu opens everything: all levels, cars, upgrades, paints and parts, and a full wallet
    cheat() {
      if (screen !== 'menu') return;
      // seven quick taps in a row (each within 1.5 seconds of the last)
      const now = performance.now();
      cheatTaps = now - cheatLast < 1500 ? cheatTaps + 1 : 1; cheatLast = now;
      if (cheatTaps < 7) return;
      cheatTaps = 0;
      save.coins = 9999999;
      for (const L of G.LEVELS) save.best[L.id] = Math.max(save.best[L.id] || 0, L.goal);
      for (const p of G.PAINTS) if (!save.owned.includes(p.id)) save.owned.push(p.id);
      for (const c of G.CARS) {
        const own = G.Save.car(save, c.id);
        for (const k in own.upgrades) own.upgrades[k] = G.MAX_LEVEL;
        for (const s of G.STYLE) for (const o of s.options) if (o.price > 0 && !own.parts.includes(s.id + ':' + o.id)) own.parts.push(s.id + ':' + o.id);
      }
      G.Save.write(save);
      UI.settings(save); UI.menu(save); UI.toast('EVERYTHING UNLOCKED', 'gold');
    },
    home() {
      moveOn(); screen = 'home'; releaseAll(); dropPreview(); UI.menu(save); $('modes').hidden = true; UI.screen('home'); resize();
    },
    openModes() { $('modes').hidden = false; Sound.play('click'); },
    closeModes() { $('modes').hidden = true; },
    back() { handlers[backTo](); },
    menu() {
      $('modes').hidden = true; moveOn(); screen = 'menu'; releaseAll(); dropPreview(); UI.menu(save); UI.screen('menu'); resize();
    },
    levels() { screen = 'levels'; releaseAll(); UI.levels(save); UI.screen('levels'); UI.showCurrent(); resize(); },
    level(id) {
      if (!G.unlocked(G.level(id), save.best)) return;
      selectLevel(id); handlers.menu();
    },
    next() {
      const n = G.LEVELS[G.LEVELS.indexOf(level) + 1];
      if (!n || !G.unlocked(n, save.best)) return;
      save.level = n.id; upNext = null; preview = trying = null; G.Save.write(save); buildCars(); handlers.play();
    },
    race() { $('modes').hidden = true; moveOn(); screen = 'race'; releaseAll(); G.RaceUI.open('hub'); UI.screen('race'); resize(); },
    // Traffic: a popup to pick the mode, then the map and options, the car, and a last "Ready?"
    traffic(mode) {
      if (!mode) { G.RaceUI.trafficPick(m => handlers.traffic(m)); return; }
      save.race.tmode = mode; G.Save.write(save);
      $('modes').hidden = true; moveOn(); screen = 'race'; releaseAll(); save.race.mode = 'traffic'; G.RaceUI.open('traffic'); UI.screen('race'); resize(); },
    garage() { from(); moveOn(); screen = 'garage'; releaseAll(); UI.shop(save, null); UI.screen('garage'); resize(); },
    play() {
      upNext = null; dropPreview(); if (save.tilt) Tilt.enable(); screen = 'ready'; newRun();
      if (!save.tutorial) tutorial.start();
      Sound.start(carId()); UI.screen('hud'); UI.phase('ready'); UI.power(0); UI.coach(tutorial.card(Tilt.active), tutorial.active); resize(); hud();
    },
    restart() { handlers.play(); },
    skip() {
      if (screen !== 'run') return;
      let guard = 0;                // the rest of the run plays out with nobody at the controls
      while (sim.state === 'run' && guard++ < 60000) { stepSim({}); events(true); }
      finish(true);
      poseCar(); world.follow(sim.s); cameraRig(1, true);
    },
    preview(id) { trying = showAngle = null; preview = id === carId() ? null : id; buildCars(); UI.shop(save, preview); },
    style(slot, option) {
      const car = mine();
      preview = null; showAngle = PART_VIEW[slot];
      if (G.Save.ownsPart(car, slot, option)) { car.style[slot] = option; trying = null; G.Save.write(save); }
      else trying = { slot, option };
      buildCars(); UI.shop(save, null, trying);
    },
    buyPart() {
      if (!trying) return;
      const car = mine(), { slot, option } = trying, part = G.Save.part(slot, option);
      if (G.Save.ownsPart(car, slot, option) || save.coins < part.price) return;
      save.coins -= part.price; car.parts.push(slot + ':' + option); car.style[slot] = option;
      trying = null; Sound.play('buy'); G.Save.write(save); buildCars(); UI.shop(save, null);
    },
    car(id) {
      const L = G.LEVELS.find(l => l.car === id);
      if (!L || !G.unlocked(L, save.best)) return;
      Sound.play('click'); selectLevel(L.id); UI.shop(save, null);
    },
    buy(id) {
      const up = mine().upgrades, lv = up[id], cost = G.COSTS[lv];
      if (lv >= G.MAX_LEVEL || save.coins < cost) return;
      save.coins -= cost; up[id]++; Sound.play('buy');
      preview = trying = null; G.Save.write(save); buildCars(); UI.shop(save, null);
    },
    sound() {
      save.muted = !save.muted; G.Save.write(save);
      Sound.setMuted(save.muted); UI.sound(save.muted); UI.settings(save); Sound.play('click');
    },
    paint(id) {
      const p = G.PAINTS.find(q => q.id === id);
      if (!save.owned.includes(id) && id !== G.car(carId()).paint) {
        if (save.coins < p.price) return;
        save.coins -= p.price; save.owned.push(id); Sound.play('buy');
      }
      mine().paint = id; preview = trying = null; G.Save.write(save); buildCars(); UI.shop(save, null);
    }
  };
  function dropPreview() {
    showAngle = null;
    if (preview || trying) { preview = trying = null; buildCars(); }
  }

  function launch() {
    charging = false;
    sim.launch(charge);
    screen = 'run'; phaseT = 0; releaseAll(); UI.phase('run');
    Tilt.calibrate();                     // the way the phone is held at launch counts as level
    if (save.tilt) UI.toast(Tilt.active ? 'TILT CENTRED' : 'NO TILT SIGNAL · USING TOUCH', 'small');
    Sound.play(charge >= 0.92 ? 'perfect' : 'launch');
    Haptics.buzz(charge >= 0.92 ? 'perfect' : 'takeoff');
    if (charge >= 0.92) UI.toast('PERFECT LAUNCH!', 'gold');
    else UI.toast(Math.round(charge * 100) + '% POWER');
  }

  // one physics step, written into the recording
  function stepSim(ctl) {
    sim.step(G.DT, ctl);
    while (noted < sim.events.length) recorder.note(sim, sim.events[noted++]);
    recorder.step(sim);
  }

  function checkMissions(final) {
    const fresh = G.Missions.check(save, sim, final);
    if (!fresh.length) return;
    runMissions.push(...fresh); G.Save.write(save);
    if (!final) for (const m of fresh) UI.toast(`MISSION DONE +${m.reward}`, 'gold');
    Sound.play('mission'); Haptics.buzz('mission');
  }

  function finish(skipped) {
    checkMissions(true);
    const firstWin = !G.won(level, save.best);
    const earned = sim.reward(firstWin), distance = Math.floor(sim.distance);
    const previous = save.best[level.id] || 0;
    const record = distance > previous, won = distance >= level.goal;
    save.coins += earned.total; save.runs++;
    if (record) save.best[level.id] = distance;
    // mission coins were paid the moment each one was done; list them with the rest
    const reward = {
      lines: [...runMissions.map(m => ['Mission: ' + m.text, m.reward]), ...earned.lines],
      total: earned.total + runMissions.reduce((a, m) => a + m.reward, 0)
    };
    if (tutorial.active) { tutorial.stop(); save.tutorial = true; }
    const dailyDone = G.RaceUI.dailyEvent('ramp', { distance, won });
    G.Achievements.event('km', distance / 1000);   // daily challenges count Ramp Rush runs too
    G.Save.write(save);
    G.Ghost.offer(level.id, level.car, distance, recorder);
    const after = G.LEVELS[G.LEVELS.indexOf(level) + 1];
    const next = after && G.won(level, save.best) ? after : null;
    upNext = won && firstWin && next ? next.id : null;
    pending = { dailyDone, reward, distance, record, won, goal: level.goal, previous, best: Math.max(previous, distance), coins: save.coins, crashed: sim.crashed, next, finale: won && !after };
    G.Board.submit(save);
    releaseAll(); $('toasts').innerHTML = ''; UI.coach(null); UI.combo(1, 0);
    // a wreck is shown again in slow motion before the results
    const objects = !skipped && save.replays && sim.crashed ? new G.Sim(level, sim.st, world.weather).objects : null;
    if (objects && replay.start(recorder, objects)) {
      screen = 'replay'; replayT = 0; shake = 0; slow = 0;
      world.spawn(objects);
      for (const o of replay.gone) clearAway(o);
      fx.clear(); ghost.hide();
      UI.screen('replay'); resize();
    } else showResults();
  }
  // rings, pads and vents stay where they are once used
  const clearAway = o => { if (!['ring', 'pad', 'vent'].includes(o.type)) world.remove(o); };

  function showResults() {
    if (screen === 'replay') {                  // put the track back as the run left it
      world.spawn(sim.objects);
      for (const o of sim.objects) if (o.hit) clearAway(o);
      fx.clear();
    }
    screen = 'results'; phaseT = 0; shake = 0; slow = 0;
    const r = pending;
    UI.results(r);
    UI.screen('results'); resize(); poseCar(); world.follow(sim.s); cameraRig(1, true); hud();
    Sound.play(r.won || r.record ? 'record' : 'finish');
    for (const c of r.dailyDone || []) UI.toast('Challenge: ' + c.text + ' +' + c.reward, 'gold');
    if (r.record) Haptics.buzz('record');
    if (r.won) Sound.cheer(1);
    if (r.won) for (let i = 0; i < 6; i++) fx.burst(tmp.set(sim.x + (i - 3), sim.y + 3, -sim.s), [0xffd21f, 0x35e0ff, 0xff4d6d][i % 3], 22, 12);
  }

  function replayStep(dt) {
    const r = replay.update(dt), f = r.frame, car = trackCar.position;
    const speed = Math.max(0, (f.s + car.z) / Math.max(r.step, 1e-4));       // from how far it just moved
    replayT += dt;
    car.set(f.x, f.y, -f.s);
    trackCar.rotation.set(f.th, 0, 0, 'YXZ');
    const wheels = trackCar.userData.wheels, squat = [f.c0, f.c1];
    for (let i = 0; i < 4; i++) {
      wheels[i].position.y = sim.st.geom.wy + Math.min(0.35, squat[i < 2 ? 0 : 1]);
      wheels[i].userData.spin.rotation.x -= Math.min(60, speed / sim.st.geom.r) * r.step;
    }
    for (const h of r.hits) {
      world.hit(h.obj, h.speed, h.x);
      Sound.play(h.obj.type === 'coin' ? 'coin' : 'smash', h.speed, h.obj.type);
      if (h.obj.type !== 'coin') { fx.dust(tmp.set(h.obj.x, h.obj.y, -h.obj.s), 5, 6); shake = Math.min(0.7, shake + 0.15); }
    }
    if (r.crash) {
      Sound.play('crash'); Haptics.buzz('crash'); shake = 0.9;
      fx.dust(car, 34, 9); fx.burst(car, 0xffb347, 60, 15);
    }
    if (speed > 5 && replay.t > replay.rec.crashAt && Math.random() < 0.7) fx.burst(car, 0xffc060, 3, 5);
    world.update(r.step, time, f.s);
    fx.update(r.step);
    // a slowly circling camera low down beside the wreck
    const a = 1.15 + replayT * 0.17, far = sim.st.geom.r > 0.6 ? 13 : 11;
    camera.position.set(car.x + Math.sin(a) * far, car.y + 2.6, car.z + Math.cos(a) * far);
    const behind = -camera.position.z;
    camera.position.y = Math.max(camera.position.y, sim.terrain.h(behind) + 1.5, 1);
    if (shake > 0.01) {
      camera.position.x += (Math.random() - 0.5) * shake * 0.6;
      camera.position.y += (Math.random() - 0.5) * shake * 0.6;
      shake *= Math.exp(-5 * dt);
    }
    camera.fov = 52; camera.updateProjectionMatrix(); camera.lookAt(car);
    aimSun(car);
    if (r.done) showResults();
  }

  function events(silent) {
    for (const e of sim.events) {
      const at = new T.Vector3(sim.x, sim.y, -sim.s);
      if (e.type === 'coin' || e.type === 'smash') {
        world.hit(e.obj, e.speed || 0, sim.x);
        if (silent) continue;
        Sound.play(e.type, e.speed, e.obj.type);
        if (e.type === 'smash') Haptics.buzz('smash');
        if (e.type === 'coin') { fx.burst(at.set(e.obj.x, e.obj.y, -e.obj.s), 0xffd21f, 10, 7, -sim.vs * 0.7); UI.toast('+8', 'gold small'); }
        else { fx.dust(at.set(e.obj.x, e.obj.y, -e.obj.s), 3, 6); shake = Math.min(0.6, shake + 0.1); }
      }
      if (silent) continue;
      if (e.type !== 'coin' && e.type !== 'smash' && e.type !== 'gust' && e.type !== 'zone') Sound.play(e.type, e.type === 'combo' ? e.mult : e.impact);
      Haptics.buzz(e.type, e.impact);
      if (e.type === 'near') UI.toast('NEAR MISS +25', 'cool small');
      if (e.flips) Sound.cheer(0.9);
      if (e.flips) Sound.play('flip');
      if (e.type === 'ring') { UI.toast('FIRE RING +50', 'hot'); fx.burst(at, 0xff7a14, 50, 16, -sim.vs * 0.8); }
      if (e.type === 'vent') UI.toast(world.theme.lift || 'STEAM LIFT!', world.theme.lava ? 'hot' : 'cool');
      if (e.type === 'gust') UI.toast(e.dir > 0 ? 'GUST  ▶' : '◀  GUST', 'cool small');
      if (e.type === 'zone') UI.toast('LOW GRAVITY', 'cool');
      if (e.type === 'pad') { UI.toast('SPEED PAD!', 'cool'); fx.burst(at, 0x35e0ff, 35, 12, -sim.vs * 0.6); }
      if (e.type === 'takeoff') { slow = 1.0; UI.toast(Math.round(e.speed * 3.6) + ' km/h TAKE-OFF'); }
      if (e.type === 'crash') { UI.toast('CRASH!', 'hot'); shake = 1; fx.dust(at, 30, 10); }
      if (e.type === 'land') {
        shake = Math.min(1, e.impact / 22);
        fx.dust(at.setY(Math.max(0.3, sim.y - 0.8)), Math.min(35, 6 + e.impact * 1.4 | 0), 4 + e.impact * 0.35);
        if (e.flips) UI.toast(`FLIP ×${e.flips} +${e.flips * 100}`, 'gold');
        if (e.clean) UI.toast('CLEAN LANDING +60', 'cool');
        else if (e.bounce === 1 && e.angle > 0.6) UI.toast('ROUGH LANDING');
        else if (e.bounce === 2) UI.toast('BOUNCE!');
      }
    }
    sim.events.length = 0; noted = 0;
  }

  // ---------- visuals ----------
  function poseCar() {
    trackCar.position.set(sim.x, sim.y, -sim.s);
    trackCar.rotation.set(sim.th, -sim.vx * 0.018, -sim.vx * 0.012, 'YXZ');
    const w = trackCar.userData.wheels;
    for (let i = 0; i < 4; i++) w[i].position.y = sim.st.geom.wy + Math.min(0.35, sim.comp[i < 2 ? 0 : 1]);
    const squat = (sim.comp[0] + sim.comp[1]) / 2;
    trackCar.userData.body.position.y = -Math.max(0, squat - 0.1) * 0.25;
  }

  const local = (v) => trackCar.localToWorld(tmp.copy(v));
  const front = new T.Vector3();
  function carEffects(dt) {
    const wheels = trackCar.userData.wheels, v = sim.speed();
    const radius = sim.st.geom.r;
    let roll = screen === 'ready' ? (charging ? charge * 45 : 0) : v / radius;
    if (sim.spinning) roll += 25;
    for (const w of wheels) w.userData.spin.rotation.x -= roll * dt;
    trackCar.updateMatrixWorld();
    if ((charging && screen === 'ready' && charge > 0.15) || (screen === 'run' && sim.spinning)) {
      for (const i of [2, 3]) if (Math.random() < 0.8) fx.smoke(local(wheels[i].position).add({ x: 0, y: -radius * 0.7, z: 0.3 }), 3);
    }
    if (screen === 'run' && sim.boosting) {
      for (const n of trackCar.userData.nozzles) for (let i = 0; i < 2; i++) {
        const at = local(n).clone();
        at.z += sim.vs * dt * i * 0.5; at.y -= sim.vy * dt * i * 0.5;
        fx.flame(at, { x: 0, y: sim.vy - Math.sin(sim.th) * 10, z: -sim.vs + Math.cos(sim.th) * 10 });
      }
    }
    if (screen === 'run' && sim.grounded && sim.s > 1 && v > 6 && Math.random() < v / 40) {
      for (const i of [2, 3]) fx.dust(local(wheels[i].position).add({ x: 0, y: -radius * 0.6, z: 0.2 }), 1, 2.5);
    }
    if (sim.crashed && v > 4 && Math.random() < 0.6) fx.burst(trackCar.position, 0xffc060, 3, 6, -v * 0.5);
    for (const o of sim.objects) if (o.type === 'vent' && Math.abs(o.s - sim.s) < 140 && Math.random() < 0.7)
      fx.steam(tmp.set(o.x + (Math.random() - 0.5) * 5, o.y + 0.5, -o.s + (Math.random() - 0.5) * 4), world.theme.steam);
    for (const o of sim.objects) if (o.type === 'ring' && Math.abs(o.s - sim.s) < 170) {
      for (let i = 0; i < 2; i++) {
        const a = Math.random() * Math.PI * 2;
        fx.ember(tmp.set(o.x + Math.cos(a) * o.r, o.y + Math.sin(a) * o.r, -o.s));
      }
    }
  }

  function soundscape(dt) {
    const weather = world.weather;
    if (screen === 'results' || screen === 'replay') return Sound.drive({ theme: level.theme, weather, dt });
    if (screen === 'ready') return Sound.drive({
      car: carId(), theme: level.theme, weather, dt, mode: 'ready', charge, speed: 0, grounded: true
    });
    if (screen !== 'run') return Sound.drive({});
    Sound.drive({
      car: carId(), theme: level.theme, weather, dt, mode: 'run', speed: sim.speed(), ramp: sim.s < 0.5,
      grounded: sim.grounded || sim.bodyContact, boost: sim.boosting, spin: sim.spinning, crashed: sim.crashed,
      air: level.air, slow: slow > 0
    });
  }

  function cameraRig(dt, snap) {
    const car = trackCar.position, off = new T.Vector3(), look = new T.Vector3();
    let fov = 62, rate = 4;
    if (screen === 'ready') {
      // opening sweep from the front quarter to behind the car
      const k = Math.min(1, phaseT / 2.4), e = k * k * (3 - 2 * k);
      const a = 2.5 * (1 - e), r = 9 + (1 - e) * 1.5 - charge * 1.2;
      off.set(Math.sin(a) * r, 2.2 + e * 2.2, Math.cos(a) * r);
      look.set(0, 0.2 - e * 1.15, -e * 9);       // keeps the car above the launch meter
      rate = 12;
    } else if (screen === 'run' && slow > 0) {
      off.set(14, 2, 4.5); look.set(0, 0, 0); fov = 56; rate = 5;
    } else if (screen === 'run') {
      const air = !sim.grounded && sim.s > 0;
      off.set(-sim.x * 0.25, air ? 4.6 : 3.9, air ? 11.5 : 9.5);
      look.set(0, air ? -0.8 : 0.3, -9);
      fov = 62 + Math.min(16, sim.speed() * 0.3) + (sim.boosting ? 6 : 0);
    } else {
      const a = 0.7 + phaseT * 0.25;
      off.set(Math.sin(a) * 12, 4.4, Math.cos(a) * 12); look.set(0, 0, 0); rate = 2.5;
    }
    const k = snap ? 1 : 1 - Math.exp(-rate * dt);
    camPos.lerp(off, k);
    camLook.lerp(look, snap ? 1 : 1 - Math.exp(-rate * (slow > 0 ? 3 : 1) * dt));
    camera.position.copy(car).addScaledVector(camPos, sim.st.geom.r > 0.6 ? 1.15 : 1);
    const behind = -camera.position.z;
    const floor = sim.terrain.h(behind) + 1.8;
    if (camera.position.y < floor && (behind > 0 || Math.abs(camera.position.x) < 5)) camera.position.y = floor;
    else if (camera.position.y < 1) camera.position.y = 1;
    if (shake > 0.01) {
      camera.position.x += (Math.random() - 0.5) * shake * 0.7;
      camera.position.y += (Math.random() - 0.5) * shake * 0.7;
      shake *= Math.exp(-6 * dt);
    }
    camera.fov += (fov - camera.fov) * (snap ? 1 : Math.min(1, dt * 4));
    camera.updateProjectionMatrix();
    camera.lookAt(tmp.copy(car).add(camLook));
    aimSun(car);
  }

  function aimSun(car) {
    // the shadow map moves in whole texels, which stops shadow edges crawling
    const texel = 44 / sun.shadow.mapSize.x, snap = v => Math.round(v / texel) * texel;
    sun.target.position.set(snap(car.x), snap(car.y), snap(car.z));
    sun.position.copy(sun.target.position).addScaledVector(sky.lightDir, 80);
  }

  function hud() {
    UI.controls(Tilt.active);
    UI.combo(screen === 'run' ? sim.combo.mult : 1, sim.comboLeft());
    UI.hud({
      ghost: screen === 'run' ? ghostAt : null,
      speed: screen === 'ready' ? 0 : sim.speed(), distance: sim.distance, fuel: sim.fuel,
      coins: screen === 'results' ? save.coins : save.coins + sim.tally.coins * 8,
      best: runBest, goal: level.goal,
      boost: screen === 'run' && sim.boosting, slow: screen === 'run' && slow > 0
    });
  }

  function music() {
    const driving = level.boss ? 'boss' : 'drive';
    if (save.muted) Music.update(null);
    else if (garageScreen()) Music.update('menu');
    else if (screen === 'results') Music.update('menu', 0.7);
    else Music.update(driving, screen === 'run' ? 0.75 : screen === 'replay' ? 0.3 : 0.45);
  }
  // a soft flash now and then in the rain, with the thunder arriving after it
  function storm(dt) {
    if (!rain.on) return;
    bolt -= dt;
    if (bolt <= 0) { bolt = 9 + Math.random() * 11; flash = 1; thunder = 0.5 + Math.random(); }
    if (thunder > 0 && (thunder -= dt) <= 0) Sound.play('thunder');
    flash = Math.max(0, flash - dt * 2.8);
    const light = calm.matches ? 0 : flash * flash;
    sun.userData.sky.intensity = skyLight + light * 2.2;
    $('flash').style.opacity = (light * 0.22).toFixed(3);
  }

  // ---------- input ----------
  const held = new Map();      // pointerId -> control name
  const touches = new Map();   // fingers on the open screen while driving: boost and swipe steering
  const keys = new Set();
  const BOOST_DELAY = 0.12;    // a finger that swipes sideways sooner than this only steers
  let drag = null;
  function releaseAll() {
    held.clear(); touches.clear(); keys.clear(); drag = null; charging = false;
    input.pitch = 0; input.boost = false; input.steer = 0;
    document.querySelectorAll('.ctl').forEach(b => b.classList.remove('down'));
  }
  function readInput() {
    const on = n => [...held.values()].includes(n);
    const up = on('up') || keys.has('ArrowUp') || keys.has('KeyW');
    const down = on('down') || keys.has('ArrowDown') || keys.has('KeyS');
    const tilting = Tilt.active, tilt = Tilt.read();
    let boost = keys.has('Space'), swipe = 0;
    for (const t of touches.values()) {
      if (!t.swipe && (tilting || t.held >= BOOST_DELAY)) boost = true;
      const dx = t.x - t.x0, v = Math.sign(dx) * Math.min(1, Math.max(0, Math.abs(dx) - 6) / 54);
      if (Math.abs(v) > Math.abs(swipe)) swipe = v;
    }
    input.pitch = up || down ? (up ? 1 : 0) - (down ? 1 : 0) : tilt.pitch;
    input.boost = boost;
    const keySteer = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0);
    input.steer = keySteer || (tilting ? tilt.steer : swipe);
    return input;
  }
  const startCharge = () => { if (screen === 'ready' && !charging) { charging = true; chargeT = 0; } };
  const endCharge = () => { if (screen === 'ready' && charging) launch(); };

  document.querySelectorAll('.ctl').forEach(b => {
    b.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation();
      try { b.setPointerCapture(e.pointerId); } catch (err) { /* pointer already gone */ }
      held.set(e.pointerId, b.dataset.ctl); b.classList.add('down');
    });
    const up = e => { held.delete(e.pointerId); b.classList.remove('down'); };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
  });
  canvas.addEventListener('pointerdown', e => {
    e.preventDefault();
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* pointer already gone */ }
    if (screen === 'run') touches.set(e.pointerId, { x0: e.clientX, x: e.clientX, held: 0, swipe: false });
    else if (screen !== 'racing') { if (screen === 'ready') startCharge(); drag = { id: e.pointerId, x: e.clientX }; }
  });
  canvas.addEventListener('pointermove', e => {
    const t = touches.get(e.pointerId);
    if (t) {
      t.x = e.clientX;
      if (!Tilt.active && t.held < BOOST_DELAY && Math.abs(t.x - t.x0) > 14) t.swipe = true;
      return;
    }
    if (!drag || drag.id !== e.pointerId) return;
    if (screen === 'garage' || screen === 'menu' || screen === 'home' || screen === 'race') {
      const dx = e.clientX - drag.x;
      spin += dx * 0.012; spinVel = dx * 0.012; drag.x = e.clientX;
    }
  });
  const dragEnd = e => {
    touches.delete(e.pointerId);
    if (!drag || drag.id !== e.pointerId) return;
    drag = null;
    if (e.type === 'pointerup') endCharge(); else charging = false;
  };
  canvas.addEventListener('pointerup', dragEnd);
  canvas.addEventListener('pointercancel', dragEnd);
  canvas.addEventListener('lostpointercapture', e => touches.delete(e.pointerId));
  window.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT') return;
    if (e.code === 'KeyR' && ['ready', 'run', 'results', 'replay'].includes(screen)) return handlers.restart();
    if (screen === 'racing') {
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
      if (!e.repeat && ['KeyE', 'KeyF', 'Enter', 'ShiftRight', 'ControlLeft'].includes(e.code)) G.RaceUI.ctl.item = true;
      if (e.code === 'Escape' && G.Photo.on) { G.Photo.close(); G.RaceUI.pauseShow(true); return; }
      if (e.code === 'Escape' || e.code === 'KeyP') { paused = !paused; G.RaceUI.pauseShow(paused); }
      keys.add(e.code); return;
    }
    if (e.code === 'Escape' && !e.repeat) { escape(); return; }
    if (screen !== 'ready' && screen !== 'run') return;
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    if (e.code === 'Space' && screen === 'ready') { if (!e.repeat) startCharge(); return; }
    keys.add(e.code);
  });
  // Esc closes the top popup, or goes back one screen
  function escape() {
    const vis = el => el && !el.hidden && el.offsetParent !== null;
    const pop = document.getElementById('daily-pop'); if (pop) { G.RaceUI.closeDaily(); return; }
    if (document.getElementById('profile-pop')) { G.Achievements.close(); return; }
    { const tp = document.getElementById('tf-pop'); if (tp) { tp.remove(); return; } }
    const confirm = document.querySelector('.rc-pop:not(#daily-pop) [data-act="nobuy"], .rc-pop:not(#daily-pop) [data-act="cancel"], .confirm:not([hidden]) .btn.dark');
    if (vis(confirm)) { confirm.click(); return; }
    if (vis($('modes'))) { $('mode-close').click(); return; }
    const back = { settings: 'btn-settings-back', levels: 'btn-levels-back', board: 'btn-board-back', garage: 'btn-back', race: 'rc-back', menu: 'btn-menu-home', ready: 'btn-home', run: 'btn-home', results: 'btn-res-menu', replay: 'btn-replay-skip' }[screen];
    const b = back && document.getElementById(back);
    if (vis(b)) b.click();
  }
  window.addEventListener('keyup', e => { keys.delete(e.code); if (e.code === 'Space') endCharge(); });
  window.addEventListener('blur', releaseAll);
  document.addEventListener('visibilitychange', () => { releaseAll(); Sound.suspend(document.hidden); });
  for (const type of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'])
    document.addEventListener(type, () => Sound.unlock(), true);
  document.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (b && !b.matches('.ctl, .btn-sound, .buy, .swatch, #btn-replay-skip')) Sound.play('click');
  });
  // Full screen from the first tap, and again from any button if the player has dropped out of it.
  document.addEventListener('click', e => {
    if (!save.fullscreen || !G.Screen.touch || e.target.closest('[data-i=install]')) return;   // the install dialog needs that tap
    if (e.target.closest('button') || garageScreen()) G.Screen.enter();
  });
  app.addEventListener('contextmenu', e => e.preventDefault());

  // ---------- sizing ----------
  // landscape: chosen in Settings, or "auto" follows how the phone is held
  function orientNow() {
    const o = G.pc ? 'auto' : save.orient || 'auto', land = o !== 'portrait' && innerWidth > innerHeight * 1.1;   // 'landscape' also locks the screen sideways where the browser allows it
    if (land !== G.landscape) { G.landscape = land; document.body.classList.toggle('land', land); }
    return land;
  }
  function lockOrientation() {
    const o = save.orient || 'auto';
    try { if (screen.orientation && screen.orientation.lock) { if (o === 'auto') screen.orientation.unlock(); else screen.orientation.lock(o === 'landscape' ? 'landscape' : 'portrait').catch(() => {}); } } catch (e) { /* not supported here */ }
  }
  addEventListener('pointerdown', () => { if (save.orient && save.orient !== 'auto' && !lockOrientation.done) { lockOrientation.done = true; lockOrientation(); } }, true);
  function resize() {
    const land = orientNow();
    width = app.clientWidth || 360; height = app.clientHeight || 640;
    // on a PC monitor the menus and HUD grow with the window instead of staying phone-sized
    const ui = G.pc && land ? Math.max(1, Math.min(2.2, width / 1060, height / 600)) : 1;
    document.documentElement.style.setProperty('--ui', ui.toFixed(3));
    camera.zoom = land ? 1.32 : 1;                         // a wide screen would make the same field of view look fish-eyed
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // In menu and garage, shift the picture up so the car sits above the panels.
    let shift = 0;
    if (screen === 'garage') shift = $('shop').offsetHeight / 2 - 20;
    if (screen === 'menu' || screen === 'home') {          // keep the car midway between the title and the buttons
      const head = document.querySelector('#' + screen + ' .menu-head');
      const top = head.offsetTop + head.offsetHeight, bottom = document.querySelector('#' + screen + ' .menu-bottom').offsetTop;
      if (bottom > top) shift = height / 2 - (top + bottom) / 2;
    }
    if (screen === 'race') shift = Math.min(height * 0.3, document.querySelector('#race .rc-panel').offsetHeight / 2 - 10);
    if (screen === 'results') {       // and above the results panel
      const card = document.querySelector('#results .card');
      shift = Math.min(height * 0.38, (height - card.offsetTop) / 2);
    }
    let shiftX = 0;
    if (land) {                       // side panels sit on the right: move the car into the free space on the left
      const box = el => el ? el.getBoundingClientRect() : { left: 0, width: 0 }, left0 = app.getBoundingClientRect().left;   // real on-screen sizes, also when the UI is scaled up
      if (screen === 'garage') { shift = 0; shiftX = box($('shop')).width / 2; }
      if (screen === 'menu' || screen === 'home') { shift = 0; shiftX = width * 0.16; }
      if (screen === 'race') { const p = box(document.querySelector('#race .rc-panel')), l = p.left - left0; shift = 0; shiftX = l > width * 0.3 ? (width - l) / 2 : 0; }
      if (screen === 'results') { shift = 0; shiftX = box(document.querySelector('#results .card')).width / 2; }
    }
    if (shift || shiftX) camera.setViewOffset(width, height, shiftX, shift, width, height); else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    fx.scale(height * renderer.getPixelRatio() * 0.75);
  }
  window.addEventListener('resize', resize);
  G.Platform.on(() => {                  // switched between mouse/keyboard and touch
    applyGraphics(); resize(); delete $('hud').dataset.controls; UI.controls(Tilt.active); releaseAll();
    if (G.RaceUI.platform) G.RaceUI.platform();
  });

  // ---------- loop ----------
  let last = performance.now();
  function tick(now) {
    requestAnimationFrame(tick);
    G.Pad.context = screen === 'racing' && !paused ? 'race' : screen === 'ready' || screen === 'run' ? 'ramp' : 'menu';
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    adapt(now - last);
    last = now;
    advance(dt);
    render();
  }
  function advance(dt) {
    if (screen === 'racing') { raceFrame(dt); return; }
    time += dt; phaseT += dt;
    const rush = screen === 'run' && !calm.matches ? Math.max(sim.boosting ? 0.75 : 0, Math.min(1, (sim.speed() - 48) / 36)) : 0;
    trackLook.rush += (rush - trackLook.rush) * Math.min(1, dt * 4);
    music();
    if (screen === 'settings') UI.tiltTest(Tilt.status, Tilt.read());
    if (garageScreen()) {
      if (drag) { spinVel *= 0.6; showAngle = null; }
      else if (showAngle !== null && screen === 'garage') {          // turn to show the chosen part, then hold
        spin += Math.atan2(Math.sin(showAngle - spin), Math.cos(showAngle - spin)) * (1 - Math.exp(-5 * dt)); spinVel = 0;
      } else { spin += spinVel + dt * 0.25; spinVel *= Math.exp(-5 * dt); }
      turntable.rotation.y = spin;
      soundscape(dt);
      Sound.prepare(carId());
      return;
    }
    if (screen === 'replay') { storm(dt); soundscape(dt); replayStep(dt); rain.update(dt * replay.rate(), camera, 0); return; }
    let coached = 1;
    if (screen === 'ready') {
      if (charging || keys.has('Space')) {
        charging = true; chargeT += dt;
        phaseT += dt * 4;                        // finish the camera sweep quickly
        const p = (chargeT / 1.25) % 2;          // sweeps up, then back down
        charge = p <= 1 ? p : 2 - p;
      } else charge = 0;
      UI.power(charge);
    }
    if (screen === 'run') {
      let scale = 1;
      for (const t of touches.values()) t.held += dt;
      const ctl = readInput();
      if (tutorial.active) {
        const t = tutorial.update(dt, { running: true, launched: sim.launched, cinematic: slow > 0, grounded: sim.s > 2 && (sim.grounded || sim.bodyContact), input: ctl });
        scale = coached = t.scale;
        if (t.done) { save.tutorial = true; G.Save.write(save); }
      }
      if (slow > 0) { slow -= dt; scale = Math.min(scale, 0.4); coached = scale; }
      acc += dt * scale;
      while (acc >= G.DT) { stepSim(ctl); acc -= G.DT; }
      events(false);
      checkMissions(false);
      if (sim.state === 'done') finish();
      if (screen === 'replay') return;
    }
    UI.coach(screen === 'ready' || screen === 'run' ? tutorial.card(Tilt.active) : null, tutorial.active);
    const vdt = screen === 'run' ? dt * coached : dt;
    poseCar();
    if (screen === 'run') {
      ghostAt = ghost.update(sim.time, trackCar.position);
      if (ghost.run && !passed && sim.distance > ghost.run.distance + 1) { passed = true; UI.toast('GHOST BEATEN!', 'cool'); }
    } else if (screen === 'results') ghost.hide();
    if (charging) trackCar.position.x += (Math.random() - 0.5) * charge * 0.05;
    carEffects(vdt);
    world.update(vdt, time, sim.s);
    fx.update(vdt);
    cameraRig(dt, false);
    storm(dt);
    rain.update(vdt, camera, screen === 'run' ? sim.speed() : 0);
    soundscape(dt);
    hud();
  }
  function garageScreen() { return ['home', 'menu', 'garage', 'levels', 'settings', 'board', 'race'].includes(screen); }
  function render() {
    if (screen === 'racing') { sky.update(time); draw(track, exposure, trackLook); return; }
    if (garageScreen()) {
      G.Thumbs.work();         // menu pictures are drawn first, then the screen over them
      const portraitPull = Math.max(1, 0.56 / camera.aspect);
      const tall = G.car(preview || carId()).geom.r > 0.6 ? 1.16 : 1;
      const d = (screen === 'garage' ? 13 : 12) * portraitPull * tall;
      camera.fov = 48;
      camera.position.set(0, d * 0.36, d * 0.93);
      camera.lookAt(0, 0.45, 0);
      camera.updateProjectionMatrix();
      draw(garage, 1.05, garageLook);
    } else {
      if (headlight.intensity) {
        trackCar.updateMatrixWorld();
        headlight.position.copy(local(front.set(0, 0.7, -2.2)));
        headlight.target.position.copy(local(front.set(0, -2.4, -24)));
      }
      shadowUnderCar();
      sky.update(time);
      draw(track, exposure, trackLook);
    }
  }
  function draw(scene, light, look) {
    renderer.toneMappingExposure = light;
    if (quality.post) { look.exposure = light; look.time = time; look.wet = rain.on; post.render(scene, camera, look); }
    else { renderer.setRenderTarget(null); renderer.render(scene, camera); }
  }
  function shadowUnderCar() {
    const at = trackCar.position, s = -at.z, h = sim.terrain.h, ground = h(s), geom = sim.st.geom;
    const lift = Math.max(0, at.y - ground - (geom.r - geom.wy));
    underCar.position.set(at.x, ground + 0.06, at.z);
    underCar.rotation.x = -Math.PI / 2 + Math.atan((h(s + 0.8) - h(s - 0.8)) / 1.6);
    underCar.material.opacity = 0.62 * Math.max(0, 1 - lift / 4);
    underCar.visible = trackCar.visible && underCar.material.opacity > 0.01;
  }
  // In Auto, step the graphics down while the phone cannot hold the frame rate.
  let frames = 0, frameTime = 0, settle = 150;
  function adapt(ms) {
    if (ms > 250 || document.hidden) return;
    if (settle > 0) { settle--; return; }          // the first frames of a level are always slow
    frames++; frameTime += ms;
    if (frames < 75) return;
    const avg = frameTime / frames; frames = 0; frameTime = 0;
    // aim for a steady 60: slower than about 50 frames a second means draw fewer pixels
    if (avg > 20 && step < STEPS.length - 1 && !['low', 'medium', 'high'].includes(save.gfxLevel)) {
      step += avg > 40 && step < STEPS.length - 2 ? 2 : 1;
      applyGraphics(); resize(); settle = 40;
    }
  }

  UI.init(handlers);
  G.RaceUI.init({
    save, write: () => G.Save.write(save), toast: (t, k) => UI.toast(t, k),
    coinsChanged: () => { UI.menu(save); const c = document.getElementById('rc-coins'); if (c) c.textContent = save.coins; }, menu: () => handlers.home(), startRace, stopRace, tilting: () => Tilt.active, alive: () => screen === 'racing',
    pause(b) { paused = b; G.RaceUI.pauseShow(b); if (!b) G.Photo.close(); }, core: () => raceCore,
    preview(id) { const want = id === carId() ? null : id; if (preview !== want || trying) { trying = null; preview = want; buildCars(); } }
  });
  $('rc-results').addEventListener('click', G.RaceUI.resultTap);
  G.Board.init(G.Save.write.bind(G.Save));
  Sound.setMuted(save.muted); UI.sound(save.muted);
  Music.setEnabled(save.music); Haptics.enabled = save.vibrate;
  if (document.fonts) document.fonts.ready.then(() => resize());     // text size moves the layout
  applyTilt();
  applyGraphics();
  buildCars();
  newRun();
  handlers.home();
  // the loading screen stays until the first level's photographs are in (or the connection proves slow)
  G.Textures.ready(9000).then(() => { $('loading').hidden = true; });
  requestAnimationFrame(tick);

  // Hooks used by automated tests.
  G.debug = {
    save, handlers, advance, render, renderer, camera, recorder, tutorial, replay, ghost, rain, headlight, post, sky, underCar, look: trackLook,
    get quality() { return quality; }, get step() { return step; }, adapt,
    get sim() { return sim; }, get screen() { return screen; }, get world() { return world; }, get race() { return race; }, startRace, stopRace, raceCore
  };
})(globalThis.G);
