// Season two scenery: a frozen lake, a storm coast with open sea, and a canyon of glowing crystal.
(function (G) {
  const T = THREE, M = G.Models, mesh = M.mesh, std = M.std, glow = M.glow;
  const { many, side, along, rnd, pick, tufts } = G.Themes.kit, TILE = G.TILE;
  const wrap = G.Land.wrap;

  // a striped tower for the lighthouse and the sails
  const stripes = (a, b, rows) => M.canvasTexture(8, 64, (x) => { for (let i = 0; i < rows; i++) { x.fillStyle = i % 2 ? b : a; x.fillRect(0, i * 64 / rows, 8, 64 / rows); } });

  G.Themes.arctic = {
    sky: ['#4f86d0', '#cfe6ff'], fog: 0xbcd4ee, hemi: [0xe6f2ff, 0x8aa4c4, 1.05], sun: [0xfff2e0, 1.9],
    dust: [0xffffff, 0xd6e8fa], curb: 0x20a8ff, bump: 0xcfe4f4,
    land: { set: 'snow', size: 7, tint: [0.7, 0.84, 1.0], macro: 0.2, rough: 0.5, bumpy: 0.5,
      layer: { set: 'granite', size: 11, tint: [0.9, 1.05, 1.25], scale: 0.0075, from: 0.68, to: 0.76, near: 24 } },
    bumpSet: ['snow', 5],
    tile(root) {
      // pack ice: glossy blue blocks heaped beside the track
      const ice = std(0xa8d8f0, 0.1, 0.0, { flatShading: true, envMapIntensity: 1.5 });
      many(root, G.Surfaces.rock(1, 31, 2), ice, 90, (i, d) => {
        d.position.set(side(i) * rnd(16, 60), 0.4, rnd(-TILE, 0)); d.scale.set(rnd(0.8, 3.4), rnd(0.8, 4), rnd(0.8, 3.2)); d.rotation.set(rnd(0, 3), rnd(0, 6), 0);
        return pick([0xffffff, 0xcfeaff, 0x9fd0ee]);
      });
      for (let k = 0; k < 3; k++)
        many(root, G.Surfaces.peak(11 + k * 5, '#7f93ad', '#f2f8ff', 0.3 + k * 0.08), wrap(std(0xffffff, 0.55, 0.05, { vertexColors: true, flatShading: true }), 'granite', 28, { keep: 0.9 }), 4, (i, d) => {
          const h = rnd(60, 150), r = rnd(55, 100);
          d.position.set(side(i + k) * rnd(130, 230), h / 2 - 2, along(i * 3 + k, 6)); d.scale.set(r, h, r); d.rotation.y = rnd(0, 6);
        });
      // a few hardy pines on the far shore
      const pines = Array.from({ length: 50 }, (_, i) => [side(i) * rnd(70, 125), rnd(-TILE, 0), rnd(1, 2)]);
      many(root, new T.CylinderGeometry(0.3, 0.45, 2, 6), std(0x5a4030, 1), pines.length, (i, d) => { const [x, z, k] = pines[i]; d.position.set(x, k, z); d.scale.setScalar(k); });
      for (const [y, r, h, color] of [[3.0, 2.3, 3.2, 0x1c4030], [4.5, 1.9, 2.9, 0x24503a], [5.9, 1.4, 2.6, 0xdcebe8]])
        many(root, G.Surfaces.roughen(new T.ConeGeometry(r, h, 14, 3), 0.5, 3.2 / r, y), std(color, 0.9, 0, { flatShading: true }), pines.length, (i, d) => { const [x, z, k] = pines[i]; d.position.set(x, y * k, z); d.scale.setScalar(k); d.rotation.y = i * 2.4; });
      // marker poles with reflective bands
      const pole = std(0xff7a18, 0.55);
      many(root, new T.CylinderGeometry(0.12, 0.12, 3.2, 6), pole, 32, (i, d) => d.position.set(side(i) * 14, 1.6, along(i, 16)) && undefined);
      many(root, new T.BoxGeometry(0.9, 0.5, 0.08), glow(0x35e0ff, 1.4), 32, (i, d) => d.position.set(side(i) * 14, 2.8, along(i, 16)) && undefined);
      // an ice-fishing hut now and then
      for (const [z, s] of [[-120, 1], [-300, -1]]) {
        mesh(new T.BoxGeometry(5, 3.2, 6), std(0xb8402c, 0.8), root, s * 32, 1.6, z, false);
        mesh(new T.BoxGeometry(5.4, 0.4, 6.4), std(0xe8e8e8, 0.7), root, s * 32, 3.4, z, false);
        mesh(new T.BoxGeometry(1, 2, 0.1), std(0x2a2018, 0.8), root, s * 32 - s * 0.01, 1.2, z + 3.06, false);
      }
    }
  };

  G.Themes.coast = {
    sky: ['#5e86a8', '#c4d6e2'], fog: 0x9ab0c0, hemi: [0xd4e4f0, 0x9a8460, 1.0], sun: [0xffe6c0, 1.8],
    dust: [0xe8d2a4, 0xc8b080], curb: 0xff5a30, bump: 0xd2b88a,
    land: { set: 'sand', size: 7, tint: [1.15, 1.0, 0.8], macro: 0.35, bumpy: 0.8,
      layer: { set: 'granite', size: 10, tint: [1.1, 1.0, 0.9], scale: 0.01, from: 0.72, to: 0.8, near: 20 } },
    bumpSet: ['sand', 5],
    tile(root, theme) {
      // open sea on both sides, with a line of surf where it meets the beach
      const sea = std(theme.wet ? 0x2a4a58 : 0x07586e, 0.22, 0.0, { envMapIntensity: 0.55 });
      const foam = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, depthWrite: false });
      for (const s of [-1, 1]) {
        const w = mesh(new T.PlaneGeometry(700, TILE), sea, root, s * (29 + 350), 0.4, -TILE / 2, false); w.rotation.x = -Math.PI / 2; w.receiveShadow = true;
        const f = mesh(new T.PlaneGeometry(3.4, TILE), foam, root, s * 29.6, 0.42, -TILE / 2, false); f.rotation.x = -Math.PI / 2;
      }
      // sea stacks and sail boats out on the water
      const rock = wrap(std(0xffffff, 0.95, 0, { vertexColors: true, flatShading: true }), 'sandstone', 20);
      many(root, G.Surfaces.mesa(41, ['#a88c68', '#c8aa80', '#8c7456', '#b89c74']), rock, 9, (i, d) => {
        const h = rnd(10, 34); d.position.set(side(i) * rnd(80, 190), h / 2 - 1, along(i, 5) + rnd(-12, 12)); d.scale.set(rnd(8, 18), h, rnd(8, 18)); d.rotation.y = rnd(0, 6);
        return pick([0xffffff, 0xe8dcc8]);
      });
      const hull = std(0xf4f4f0, 0.5, 0.1), sail = std(0xffffff, 0.8, 0, { side: T.DoubleSide, map: stripes('#ffffff', '#d8402c', 6) });
      for (let i = 0; i < 6; i++) {
        const b = new T.Group(); b.position.set(side(i) * rnd(48, 130), 0.1, along(i, 3) + rnd(-20, 20)); b.rotation.y = rnd(0, 3); root.add(b);
        mesh(new T.BoxGeometry(2.4, 1, 7), hull, b, 0, 0.4, 0, false);
        mesh(new T.CylinderGeometry(0.1, 0.1, 9, 6), std(0xcccccc, 0.4, 0.6), b, 0, 5, 0.4, false);
        mesh(new T.PlaneGeometry(0.1, 1), sail, b, 0, 5, 0, false);
        mesh(new T.BoxGeometry(0.05, 7, 4), sail, b, 0, 5.2, -1.3, false);
      }
      // palms bent by the wind, driftwood and dune grass
      const trunk = std(0x7c6244, 1), leaf = std(0xffffff, 0.8, 0, { flatShading: true });
      const palms = Array.from({ length: 26 }, (_, i) => [side(i) * rnd(17, 26), along(i, 13) + rnd(-8, 8), rnd(6, 11)]);
      many(root, new T.CylinderGeometry(0.22, 0.4, 1, 7), trunk, palms.length, (i, d) => { const [x, z, h] = palms[i]; d.position.set(x, h / 2, z); d.scale.y = h; d.rotation.z = -side(i) * 0.16; });
      const frond = new T.ConeGeometry(0.62, 4.2, 4); frond.translate(0, 2.1, 0);
      many(root, frond, leaf, palms.length * 6, (i, d) => {
        const [x, z, h] = palms[i / 6 | 0], a = (i % 6) / 6 * Math.PI * 2, s = side(i / 6 | 0);
        d.position.set(x - s * Math.sin(0.16) * h * 0.55, h - 0.2, z); d.rotation.set(0, a, 1.7, 'YXZ'); d.scale.set(1, 1, 0.22);
        return pick([0x3a8a40, 0x4c9c48, 0x6aae50]);
      });
      tufts(root, [0xb8aa66, 0x9c9050, 0xc8b878], 520, 8, 27, 0.7);
      many(root, G.Surfaces.rock(1, 5), wrap(std(0x8a8478, 0.95, 0, { flatShading: true }), 'granite', 3), 50, (i, d) => {
        d.position.set(side(i) * rnd(17, 28), 0.3, rnd(-TILE, 0)); d.scale.set(rnd(0.5, 2), rnd(0.4, 1.3), rnd(0.5, 2)); d.rotation.y = rnd(0, 6);
      });
      // lighthouses
      const bands = std(0xffffff, 0.6, 0.05, { map: stripes('#f4f4f0', '#d03a28', 8) });
      for (const [z, s] of [[-140, 1], [-340, -1]]) {
        const tower = mesh(new T.CylinderGeometry(2.2, 3.4, 30, 20), bands, root, s * 52, 15, z, false);
        mesh(new T.CylinderGeometry(3.4, 3.4, 0.6, 20), std(0x30363f, 0.5, 0.5), root, s * 52, 30.2, z, false);
        mesh(new T.CylinderGeometry(1.7, 1.7, 3, 14), glow(0xfff0b8, theme.dark ? 9 : 1.4), root, s * 52, 32, z, false);
        mesh(new T.ConeGeometry(2.4, 2.6, 14), std(0x2a2e36, 0.5, 0.5), root, s * 52, 34.8, z, false);
        tower.castShadow = false;
      }
    }
  };

  G.Themes.crystal = {
    sky: ['#2a1450', '#c06ad0'], fog: 0x6a3a82, hemi: [0xc8a8ff, 0x3a2650, 0.95], sun: [0xffc0e8, 1.7],
    dust: [0xc8a0e8, 0x9070c0], curb: 0xb35cff, bump: 0x5a4678, lift: 'CRYSTAL LIFT!', vent: 0xb35cff, steam: 0xd8a0ff, lava: false,
    land: { set: 'sand', size: 7, tint: [0.78, 0.55, 0.95], macro: 0.4, bumpy: 0.9,
      layer: { set: 'basalt', size: 9, tint: [1.4, 1.0, 1.7], scale: 0.009, from: 0.62, to: 0.72, near: 14 } },
    bumpSet: ['basalt', 4],
    tile(root, theme) {
      const mesaMat = wrap(std(0xffffff, 0.9, 0, { vertexColors: true, flatShading: true }), 'sandstone', 22);
      for (let k = 0; k < 2; k++)
        many(root, G.Surfaces.mesa(9 + k * 6, ['#5a3a78', '#7a4a94', '#44285e', '#8f5aa4', '#6a4088']), mesaMat, 7, (i, d) => {
          const h = rnd(24, 62); d.position.set(side(i + k) * rnd(70 + k * 36, 125 + k * 40), h / 2 - 1, along(i * 2 + k, 7)); d.scale.set(rnd(14, 30), h, rnd(14, 30)); d.rotation.y = rnd(0, 6);
        });
      // crystal clusters that light the canyon floor
      const night = !!theme.dark;
      const shard = new T.ConeGeometry(1, 1, 5, 1); shard.translate(0, 0.5, 0);
      const lit = glow(0xffffff, night ? 2.8 : 1.9, { transparent: true, opacity: 0.92 });
      const colors = [0x35e0ff, 0xff4fe0, 0xb35cff, 0x7a9cff, 0x9affd8];
      const clusters = Array.from({ length: 70 }, (_, i) => [side(i) * rnd(15, 55), rnd(-TILE, 0), rnd(1.5, 4.5)]);
      many(root, shard, lit, clusters.length * 4, (i, d) => {
        const [x, z, h] = clusters[i >> 2], k = i & 3;
        d.position.set(x + rnd(-1.2, 1.2), -0.1, z + rnd(-1.2, 1.2)); d.scale.set(h * 0.2 * rnd(0.7, 1.2), h * (k ? rnd(0.4, 0.8) : 1), h * 0.2 * rnd(0.7, 1.2));
        d.rotation.set(rnd(-0.35, 0.35), rnd(0, 6), rnd(-0.35, 0.35));
        return colors[(i >> 2) % colors.length];
      });
      many(root, shard, lit, 24, (i, d) => {                       // big spires far off
        const h = rnd(24, 60); d.position.set(side(i) * rnd(55, 120), -1, along(i, 12) + rnd(-10, 10)); d.scale.set(rnd(4, 8), h, rnd(4, 8));
        d.rotation.set(rnd(-0.12, 0.12), rnd(0, 6), rnd(-0.12, 0.12));
        return colors[i % colors.length];
      });
      many(root, G.Surfaces.rock(1, 8), wrap(std(0x4a3a60, 0.9, 0, { flatShading: true }), 'basalt', 6), 50, (i, d) => {
        d.position.set(side(i) * rnd(17, 50), 0.3, rnd(-TILE, 0)); d.scale.set(rnd(0.6, 2.4), rnd(0.5, 2), rnd(0.6, 2.4)); d.rotation.y = rnd(0, 6);
      });
      // floating stones
      many(root, G.Surfaces.rock(1, 12), wrap(std(0x5a4878, 0.8, 0.1, { flatShading: true }), 'basalt', 5), 24, (i, d) => {
        d.position.set(side(i) * rnd(30, 90), rnd(18, 55), along(i, 12) + rnd(-10, 10)); d.scale.set(rnd(1.5, 4.5), rnd(1, 3), rnd(1.5, 4.5)); d.rotation.set(rnd(0, 3), rnd(0, 6), 0);
      });
    }
  };
})(globalThis.G);
