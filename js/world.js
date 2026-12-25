// Builds a level's 3D world: ramp, ground, repeating scenery and interactive objects.
(function (G) {
  const T = THREE, M = G.Models, mesh = M.mesh, std = M.std, TILE = G.TILE;

  const ribbon = (length, from, step, fn, across) => {
    // fn(s) -> [[x, y], [x, y]] left and right edge at distance s
    const pos = [], uv = [], idx = [];
    const n = Math.ceil(length / step);
    for (let i = 0; i <= n; i++) {
      const s = from + length * i / n, [a, b] = fn(s);
      pos.push(a[0], a[1], -s, b[0], b[1], -s);
      uv.push(0, s / 8, across || 1, s / 8);
      if (i < n) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  };

  // road paint and the dark rubber left by earlier launches, on a clear 256 x 256 sheet
  const paintRoad = (x) => {
    for (const [at, w, a] of [[62, 22, 0.34], [100, 12, 0.22], [160, 12, 0.22], [194, 22, 0.34]]) {
      const g = x.createLinearGradient(at - w, 0, at + w, 0);
      g.addColorStop(0, 'rgba(8,8,10,0)'); g.addColorStop(0.5, `rgba(8,8,10,${a})`); g.addColorStop(1, 'rgba(8,8,10,0)');
      x.fillStyle = g; x.fillRect(at - w, 0, w * 2, 256);
    }
    x.fillStyle = '#d9dbd2'; x.fillRect(125, 20, 6, 100); x.fillRect(5, 0, 5, 256); x.fillRect(246, 0, 5, 256);
  };

  function buildRamp(root, level, h, theme, wet) {
    const sheet = M.canvasTexture(256, 256, paintRoad, 1, 1);
    if (G.Textures.scope) G.Textures.scope.push(sheet);
    const road = G.Land.road(sheet, wet);
    const stripes = M.canvasTexture(64, 256, (x) => {
      const c = '#' + new T.Color(theme.curb).getHexString();
      for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#e9e9e4' : c; x.fillRect(0, i * 32, 64, 32); }
    }, 1, 1);
    const curb = std(0xffffff, 0.42, 0.1, { side: T.DoubleSide, map: stripes });
    const under = std(0x30343c, 0.6, 0.55, Object.assign(G.Surfaces.detailSet(), { side: T.DoubleSide }));
    const from = level.ramp[0][0], len = -from;
    const add = (fn, mat) => { const m = new T.Mesh(ribbon(len, from, 1, fn), mat); m.receiveShadow = true; root.add(m); };
    add(s => [[-3.2, h(s)], [3.2, h(s)]], road);
    for (const x of [-3.45, 3.45]) {
      add(s => [[x - 0.25, h(s) + 0.28], [x + 0.25, h(s) + 0.28]], curb);
      add(s => [[x - 0.25 * Math.sign(x), h(s)], [x - 0.25 * Math.sign(x), h(s) + 0.28]], curb);
      add(s => [[x + 0.25 * Math.sign(x), h(s) - 0.7], [x + 0.25 * Math.sign(x), h(s) + 0.28]], curb);
    }
    add(s => [[-3.4, h(s) - 0.7], [3.4, h(s) - 0.7]], under);
    const steel = std(0x9aa5b1, 0.35, 0.85);
    for (let s = from + 4; s < -3; s += 11) {
      const height = h(s) - 0.7;
      for (const x of [-2.6, 2.6]) mesh(new T.CylinderGeometry(0.28, 0.34, height, 10), steel, root, x, height / 2, -s);
      mesh(new T.BoxGeometry(5.6, 0.25, 0.25), steel, root, 0, height * 0.6, -s);
    }
    mesh(new T.BoxGeometry(7.4, 0.35, 0.35), std(0xffd21f, 0.4, 0.3, { emissive: 0x7a5200 }), root, 0, h(0) - 0.2, 0);
  }

  function buildBumps(root, level, h, theme, wet) {
    const mat = G.Land.wrap(std(theme.bump, wet ? 0.45 : 0.95, 0, { side: T.DoubleSide }), theme.bumpSet[0], theme.bumpSet[1]);
    const lip = std(theme.curb, 0.6, 0.1, { side: T.DoubleSide });
    for (const b of level.bumps) {
      const wedge = b.type === 'wedge', w = wedge ? level.width : level.width + 3;
      const from = wedge ? b.s : b.s - b.len / 2, len = wedge ? b.len - 0.001 : b.len;
      const add = (fn, m, length, start) => { const o = new T.Mesh(ribbon(length || len, start === undefined ? from : start, 1, fn, w / 4), m); o.receiveShadow = true; root.add(o); };
      add(s => [[-w, h(s) + 0.02], [w, h(s) + 0.02]], mat);
      // kickers have straight sides, hills slope away to the ground
      for (const x of [-w, w]) add(s => wedge ? [[x, 0], [x, h(s) + 0.02]] : [[x + Math.sign(x) * h(s) * 2.2, -0.02], [x, h(s) + 0.02]], mat);
      if (wedge) {
        const end = b.s + len;
        mesh(new T.BoxGeometry(w * 2, b.h, 0.25), mat, root, 0, b.h / 2, -(end - 0.12));
        mesh(new T.BoxGeometry(w * 2 + 0.2, 0.22, 0.4), lip, root, 0, b.h, -(end - 0.2));
        for (const x of [-w, w]) add(s => [[x - 0.2, h(s) + 0.2], [x + 0.2, h(s) + 0.2]], lip);
      }
    }
  }

  // Low-gravity zones are fenced by glowing arches, so you can see where the air gets light.
  function buildZones(root, level) {
    const arch = (s, color) => {
      const g = new T.Group(); g.position.z = -s; root.add(g);
      const r = level.width + 8;
      mesh(new T.TorusGeometry(r, 0.45, 8, 48, Math.PI), M.glow(color, 3), g, 0, 0, 0, false);
      mesh(new T.TorusGeometry(r, 1.3, 8, 48, Math.PI), new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.16, blending: T.AdditiveBlending, depthWrite: false }), g, 0, 0, 0, false);
      for (const x of [-r, r]) mesh(new T.CylinderGeometry(0.7, 0.9, 5, 8), std(0x2a2040, 0.5, 0.5), g, x, 2.5, 0, false);
    };
    for (const z of level.zones || []) { arch(z.from, 0x35e0ff); arch(z.to, 0xff4fe0); }
  }

  // A far-away Earth that hangs in the moon's sky and travels with the car.
  function buildEarth(root) {
    const map = M.canvasTexture(512, 256, (x) => {
      x.fillStyle = '#1d5fc4'; x.fillRect(0, 0, 512, 256);
      const blob = (color, n, size) => {
        x.fillStyle = color;
        for (let i = 0; i < n; i++) { x.beginPath(); x.ellipse(Math.random() * 512, 30 + Math.random() * 196, size * (0.4 + Math.random()), size * (0.2 + Math.random() * 0.6), Math.random() * 3, 0, 7); x.fill(); }
      };
      blob('#3e9a52', 26, 28); blob('#b79a5c', 12, 14); blob('rgba(255,255,255,.55)', 60, 22);
      x.fillStyle = '#f4faff'; x.fillRect(0, 0, 512, 18); x.fillRect(0, 238, 512, 18);
    });
    const earth = mesh(new T.SphereGeometry(48, 36, 24), new T.MeshBasicMaterial({ map, fog: false }), root, -62, 108, -560, false);
    earth.rotation.z = 0.35;
    return earth;
  }

  function objectFactory(root, theme) {
    const tex = {
      crate: M.canvasTexture(128, 128, (x) => {
        x.fillStyle = '#b9803f'; x.fillRect(0, 0, 128, 128); x.strokeStyle = '#6d4720'; x.lineWidth = 12; x.strokeRect(6, 6, 116, 116);
        x.beginPath(); x.moveTo(12, 12); x.lineTo(116, 116); x.stroke();
      }),
      pad: M.canvasTexture(128, 128, (x) => {
        x.fillStyle = '#0c2d48'; x.fillRect(0, 0, 128, 128); x.fillStyle = '#35f0ff';
        for (let i = 0; i < 3; i++) { const y = 12 + i * 38; x.beginPath(); x.moveTo(14, y + 28); x.lineTo(64, y); x.lineTo(114, y + 28); x.lineTo(114, y + 40); x.lineTo(64, y + 14); x.lineTo(14, y + 40); x.fill(); }
      }),
      stripes: M.canvasTexture(256, 64, (x) => {
        x.fillStyle = '#f4f4f4'; x.fillRect(0, 0, 256, 64); x.fillStyle = '#e0301e';
        for (let i = -64; i < 256; i += 64) { x.beginPath(); x.moveTo(i, 64); x.lineTo(i + 32, 0); x.lineTo(i + 64, 0); x.lineTo(i + 32, 64); x.fill(); }
      }),
      ribs: M.canvasTexture(256, 128, (x) => {
        x.fillStyle = '#fff'; x.fillRect(0, 0, 256, 128);
        for (let i = 0; i < 256; i += 22) { x.fillStyle = '#b4b4b4'; x.fillRect(i, 6, 9, 116); }
        x.strokeStyle = '#666'; x.lineWidth = 10; x.strokeRect(3, 3, 250, 122);
      })
    };
    // a struck coin: sunk face and raised rim, so it catches the light in bands
    const coinGeo = new T.LatheGeometry([[0.001, -0.05], [0.5, -0.05], [0.6, -0.12], [0.8, -0.09], [0.8, 0.09], [0.6, 0.12], [0.5, 0.05], [0.001, 0.05]].map(p => new T.Vector2(p[0], p[1])), 24);
    coinGeo.rotateX(Math.PI / 2);
    const green = std(0x3b7d3e, 0.72), tyre = std(0x15171a, 0.9), glass = std(0x1d3550, 0.05, 0.95);
    const containerColors = [0xb83b28, 0x276aa6, 0xc9901a].map(c => std(c, 0.5, 0.5, { map: tex.ribs }));
    let colorIndex = 0;
    const shell = std(0x23262f, 0.28, 0.85), iron = std(0x666c8a, 0.26, 0.92, { flatShading: true }), warn = M.glow(0xff2f55, 3.5);
    const blur = new T.MeshBasicMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.35, depthWrite: false });
    const simple = {
      barrel: [new T.CylinderGeometry(0.65, 0.65, 1.55, 28), std(0xe0a312, 0.32, 0.72, G.Surfaces.detailSet())],
      crate: [new T.BoxGeometry(1.38, 1.38, 1.38), std(0xffffff, 0.8, 0, { map: tex.crate })],
      brick: [new T.BoxGeometry(1.9, 0.86, 0.9), std(0xa8452e, 0.85)],
      coin: [coinGeo, std(0xffc21c, 0.24, 1, { emissive: 0x4a2c00, flatShading: true })],
      rock: [G.Surfaces.rock(0.95, 9, 2), G.Land.wrap(std(0x7c7068, 0.95, 0, { flatShading: true }), 'granite', 2.2, { local: true })],
      barrier: [new T.BoxGeometry(3.0, 1.15, 0.6), std(0xffffff, 0.7, 0, { map: tex.stripes })]
    };

    const groups = {
      cactus(m) {
        mesh(new T.CapsuleGeometry(0.38, 2.0, 4, 10), green, m, 0, 0, 0);
        for (const [x, y] of [[-0.65, 0.1], [0.65, 0.5]]) {
          mesh(new T.CapsuleGeometry(0.2, 0.75, 4, 8), green, m, x, y + 0.25, 0);
          mesh(new T.CapsuleGeometry(0.18, 0.4, 4, 8), green, m, x / 2, y - 0.2, 0).rotation.z = Math.PI / 2;
        }
      },
      log(m) {
        const g = new T.CylinderGeometry(0.58, 0.58, 4.4, 14); g.rotateZ(Math.PI / 2);
        mesh(g, [std(0x6b4a2c, 1), std(0xd2a86c, 0.9), std(0xd2a86c, 0.9)], m);
        mesh(new T.BoxGeometry(3.6, 0.12, 0.5), std(0xf4f9ff, 0.8), m, 0, 0.56, 0);
      },
      cone(m) {
        mesh(new T.ConeGeometry(0.34, 0.9, 12), std(0xff6a10, 0.6), m, 0, 0.02, 0);
        mesh(new T.CylinderGeometry(0.17, 0.23, 0.2, 12), std(0xffffff, 0.6), m, 0, 0.02, 0);
        mesh(new T.BoxGeometry(0.85, 0.1, 0.85), std(0xff6a10, 0.6), m, 0, -0.4, 0);
      },
      taxi(m) {
        const paint = std(0xffc61a, 0.35, 0.5);
        mesh(new T.BoxGeometry(2.0, 0.65, 3.9), paint, m, 0, -0.1, 0);
        mesh(new T.BoxGeometry(1.8, 0.55, 2.0), glass, m, 0, 0.5, 0.15);
        mesh(new T.BoxGeometry(1.84, 0.1, 1.9), paint, m, 0, 0.8, 0.15);
        mesh(new T.BoxGeometry(0.7, 0.22, 0.35), std(0xffffff, 0.4, 0, { emissive: 0x888866 }), m, 0, 0.96, 0.15);
        for (const x of [-0.95, 0.95]) for (const z of [-1.25, 1.25]) {
          const w = new T.CylinderGeometry(0.4, 0.4, 0.3, 14); w.rotateZ(Math.PI / 2);
          mesh(w, tyre, m, x, -0.4, z);
        }
        for (const x of [-0.6, 0.6]) mesh(new T.BoxGeometry(0.45, 0.16, 0.06), M.glow(0xff2414, 3), m, x, 0, 1.96, false);
      },
      container(m) {
        mesh(new T.BoxGeometry(2.6, 2.58, 5.6), containerColors[colorIndex++ % 3], m);
      },
      vent(m) {
        mesh(new T.CylinderGeometry(3.4, 3.8, 0.3, 24), std(0x3a3d42, 0.5, 0.8), m, 0, 0.1, 0, false);
        for (let i = -2; i <= 2; i++) mesh(new T.BoxGeometry(5.6 - Math.abs(i) * 0.8, 0.08, 0.45), M.glow(theme.vent || 0x8ff0ff, 2.8), m, 0, 0.3, i * 1.15, false);
      },
      drone(m) {
        mesh(new T.BoxGeometry(1.15, 0.5, 1.15), shell, m, 0, 0, 0);
        for (const a of [0.785, -0.785]) mesh(new T.BoxGeometry(2.9, 0.14, 0.2), shell, m, 0, 0.1, 0).rotation.y = a;
        for (const x of [-1.05, 1.05]) for (const z of [-0.75, 0.75]) {
          mesh(new T.CylinderGeometry(0.62, 0.62, 0.04, 18), blur, m, x, 0.32, z, false);
          mesh(new T.CylinderGeometry(0.1, 0.1, 0.3, 8), shell, m, x, 0.17, z, false);
        }
        mesh(new T.SphereGeometry(0.2, 10, 8), warn, m, 0, -0.32, 0, false);
        mesh(new T.BoxGeometry(1.2, 0.1, 1.2), warn, m, 0, -0.05, 0, false);
      },
      fist(m) {
        mesh(new T.BoxGeometry(4.4, 4.2, 3.0), iron, m, 0, 0, -0.3);
        for (let i = 0; i < 4; i++) mesh(new T.BoxGeometry(0.96, 3.2, 0.9), iron, m, -1.62 + i * 1.08, -0.2, 1.4);
        mesh(new T.BoxGeometry(1.2, 2.2, 1.3), iron, m, 2.5, -0.6, 0.4);
        for (const y of [1.75, -2.0]) mesh(new T.BoxGeometry(4.5, 0.3, 3.1), warn, m, 0, y, -0.3, false);
      },
      ring(m, o) {
        mesh(new T.TorusGeometry(o.r, 0.28, 10, 48), std(0x40302a, 0.4, 0.8, { emissive: 0xff5a00, emissiveIntensity: 2.4 }), m);
        mesh(new T.TorusGeometry(o.r, 0.65, 10, 48), new T.MeshBasicMaterial({ color: 0xff8a10, transparent: true, opacity: 0.17, blending: T.AdditiveBlending, depthWrite: false }), m, 0, 0, 0, false);
        if (o.y - o.r > 0.5) for (const x of [-o.r - 0.5, o.r + 0.5]) mesh(new T.CylinderGeometry(0.14, 0.14, o.y, 8), std(0x9aa5b1, 0.4, 0.8), m, x, -o.y / 2, 0);
      }
    };

    return function (o) {
      let m;
      if (o.type === 'pad') {
        m = mesh(new T.PlaneGeometry(5.5, 6), M.glow(0xffffff, 1.9, { map: tex.pad, side: T.DoubleSide }), null, 0, 0, 0, false);
        m.rotation.x = -Math.PI / 2;
      } else if (simple[o.type]) m = mesh(...simple[o.type]);
      else { m = new T.Group(); groups[o.type](m, o); }
      m.position.set(o.x, o.type === 'pad' ? o.y + 0.08 : o.y, -o.s);
      root.add(m);
      return m;
    };
  }

  // glowing posts that mark the edges of the course after dark
  function buildLamps(tile, x) {
    const count = Math.round(G.TILE / 25), post = std(0x1a2236, 0.6, 0.5);
    for (const [geo, mat, y] of [[new T.CylinderGeometry(0.09, 0.12, 1.5, 6), post, 0.75],
      [new T.BoxGeometry(0.34, 0.5, 0.34), M.glow(0x8fe8ff, 6), 1.7]]) {
      const m = new T.InstancedMesh(geo, mat, count * 2), d = new T.Object3D();
      for (let i = 0; i < count * 2; i++) {
        d.position.set(i % 2 ? x : -x, y, -((i >> 1) + 0.5) * G.TILE / count); d.updateMatrix(); m.setMatrixAt(i, d.matrix);
      }
      m.computeBoundingSphere(); tile.add(m);
    }
  }

  class World {
    constructor(scene, level, weather, look) {
      this.scene = scene; this.level = level; this.weather = weather || 'day'; this.detail = G.detail;
      const theme = this.theme = G.themeFor(level.theme, this.weather);
      const root = this.root = new T.Group(); scene.add(root);
      const h = new G.Sim(level, G.stats(G.DEFAULT_UPGRADES(), level.car)).terrain.h;
      G.Themes.seed(7 + G.LEVELS.indexOf(level) * 31);

      // the sky itself is drawn by G.Sky; the haze takes its colour from the horizon so the two meet
      scene.fog = new T.Fog(look.air, look.fog[0], look.fog[1]);

      // photographed surfaces asked for while this level is built are handed back when it goes
      const wet = !!theme.wet;
      this.fine = G.Land.blend; this.sharp = G.Textures.max;
      G.Textures.scope = this.textures = [];
      const mat = G.Land.ground(theme.land, wet);

      // the ground travels with the car; its picture is fixed to the world, so it never appears to slide
      this.ground = mesh(new T.PlaneGeometry(960, 1600), mat, root, 0, -0.04, -500, false);
      this.ground.rotation.x = -Math.PI / 2; this.ground.receiveShadow = true;

      buildRamp(root, level, h, theme, wet);
      buildBumps(root, level, h, theme, wet);
      buildZones(root, level);
      if (theme.extra) theme.extra(root, level, h);

      const tile = new T.Group(); theme.tile(tile, theme);
      if (theme.dark) buildLamps(tile, level.width + 3.5);
      this.tiles = [tile, tile.clone(), tile.clone(), tile.clone(), tile.clone()];
      this.tiles.forEach(t => root.add(t));

      if (theme.space) this.planet = buildEarth(root);

      this.buildMarkers(root);
      this.make = objectFactory(root, theme);
      G.Textures.scope = null;
      this.items = new Map(); this.flying = [];
      this.follow(level.start);
    }

    buildMarkers(root) {
      const level = this.level, pole = std(0xc9d1da, 0.35, 0.8);
      this.markers = [];
      for (let s = 50; s <= 3000; s += s < 1000 ? 50 : 250) {
        const g = new T.Group(); g.position.z = -s;
        const tex = G.banner(s + ' m', '#16202f', '#ffd21f');
        for (const x of [-15.5, 15.5]) {
          mesh(new T.CylinderGeometry(0.12, 0.12, 2.4, 6), pole, g, x, 1.2, 0, false);
          mesh(new T.PlaneGeometry(4, 1), new T.MeshBasicMaterial({ map: tex }), g, x, 2.8, 0, false);
        }
        root.add(g); this.markers.push([s, g]);
      }
      const chk = M.canvasTexture(512, 64, (x) => {
        for (let a = 0; a < 16; a++) for (let b = 0; b < 2; b++) { x.fillStyle = (a + b) % 2 ? '#111' : '#fff'; x.fillRect(a * 32, b * 32, 32, 32); }
      });
      for (const x of [-16, 16]) mesh(new T.CylinderGeometry(0.5, 0.5, 15, 12), std(0xff9514, 0.4, 0.4), root, x, 7.5, -level.goal);
      mesh(new T.BoxGeometry(33, 2.2, 0.6), new T.MeshBasicMaterial({ map: chk }), root, 0, 15.5, -level.goal);
      mesh(new T.PlaneGeometry(13, 3.2), new T.MeshBasicMaterial({ map: G.banner('TARGET ' + level.goal + ' m', '#d9311f', '#fff') }), root, 0, 18.4, -level.goal, false);
    }

    // Keep scenery, ground and markers around distance s.
    follow(s) {
      const first = Math.floor((s - 150) / TILE);
      this.tiles.forEach((t, i) => {
        // each copy keeps its slot until it falls behind, then jumps ahead
        const n = this.tiles.length, k = first + ((i - first) % n + n) % n;
        t.position.z = -k * TILE;
        t.visible = k * TILE - s < 700;
      });
      this.ground.position.z = -(Math.round(s / 8) * 8) - 480;
      if (this.planet) this.planet.position.z = -s - 560;
      for (const [at, g] of this.markers) g.visible = at - s < 380 && at - s > -80;
    }

    // Place (or re-place) all interactive objects for a new run.
    spawn(objects) {
      for (const m of this.items.values()) this.root.remove(m);
      this.items.clear(); this.flying = [];
      objects.forEach(o => this.items.set(o, this.make(o)));
      this.arm(objects);
    }

    // arms reaching from the boss (or a gantry) to each swinging fist
    arm(objects) {
      if (!this.armGeo) {
        this.armGeo = new T.CylinderGeometry(0.75, 1.15, 1, 8); this.armGeo.translate(0, 0.5, 0);
        this.armMat = std(0x454a66, 0.45, 0.75, { flatShading: true });
        this.arms = new T.Group(); this.root.add(this.arms);
      }
      this.arms.clear();
      const boss = this.level.boss;
      let side = -1;
      this.links = objects.filter(o => o.type === 'fist').map(o => {
        const held = boss && Math.abs(o.s - boss.s) < 1;
        side = -side;
        const from = held ? new T.Vector3(side * 21, 38, -o.s - 3) : new T.Vector3(side * 5, 33, -o.s);
        const m = new T.Mesh(this.armGeo, this.armMat); m.position.copy(from); this.arms.add(m);
        return { o, m, from };
      });
      this.reach();
    }
    reach() {
      const to = new T.Vector3(), up = new T.Vector3(0, 1, 0);
      for (const { o, m, from } of this.links) {
        const item = this.items.get(o);
        m.visible = !!item && !o.hit;
        if (!m.visible) continue;
        to.copy(item.position).sub(from);
        m.scale.y = to.length();
        m.quaternion.setFromUnitVectors(up, to.normalize());
      }
    }

    // takes an obstacle off the track without any show
    remove(o) {
      const m = this.items.get(o);
      if (m) { this.root.remove(m); this.items.delete(o); }
    }

    hit(o, speed, carX) {
      const m = this.items.get(o);
      if (!m) return;
      if (o.type === 'coin') { m.visible = false; return; }
      if (o.type === 'ring' || o.type === 'pad' || o.type === 'vent') return;
      const heavy = o.type === 'container' || o.type === 'taxi' ? 0.45 : 1;
      this.flying.push({
        m, life: 6,
        v: new T.Vector3((o.x - carX) * 5 + (Math.random() - 0.5) * 8, (5 + Math.random() * 9) * heavy, -speed * (0.45 + Math.random() * 0.6)),
        w: new T.Vector3(Math.random() * 8 - 4, Math.random() * 8 - 4, Math.random() * 8 - 4).multiplyScalar(heavy)
      });
    }

    update(dt, time, s) {
      this.follow(s);
      for (const [o, m] of this.items) {
        // only draw objects near the car
        const ahead = -m.position.z - s;
        m.visible = ahead < (o.type === 'fist' ? 600 : 320) && ahead > -70 && !(o.type === 'coin' && o.hit);
        if (o.type === 'coin' && m.visible) m.rotation.y = time * 3 + o.s;
        if (o.move && !o.hit) m.position.x = o.x;
      }
      this.reach();
      for (const f of this.flying) {
        f.life -= dt;
        if (f.life <= 0) continue;
        f.v.y -= 20 * dt; f.m.position.addScaledVector(f.v, dt);
        f.m.rotation.x += f.w.x * dt; f.m.rotation.y += f.w.y * dt; f.m.rotation.z += f.w.z * dt;
        if (f.m.position.y < 0.55) {
          f.m.position.y = 0.55; f.v.y = Math.abs(f.v.y) * 0.35;
          f.v.x *= 0.9; f.v.z *= 0.9; f.w.multiplyScalar(0.85);
        }
      }
    }

    // Free graphics memory before another level is built.
    dispose() {
      const seen = new Set();
      const free = r => { if (r && !seen.has(r)) { seen.add(r); r.dispose(); } };
      this.root.traverse(o => {
        free(o.geometry);
        if (o.material) [].concat(o.material).forEach(m => { free(m.map); free(m.emissiveMap); free(m.normalMap); free(m.roughnessMap); free(m); });
        if (o.isInstancedMesh) o.dispose();
      });
      G.Textures.release(this.textures);
      this.scene.remove(this.root);
    }
  }
  G.World = World;
})(globalThis.G);
