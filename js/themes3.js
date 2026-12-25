// Scenery pass for the original maps: each theme keeps its old tile and gets extra, more realistic set dressing.
(function (G) {
  const T = THREE, M = G.Models, mesh = M.mesh, std = M.std, glow = M.glow;
  const { many, side, along, rnd, pick, lathe } = G.Themes.kit, TILE = G.TILE;
  const wrap = G.Land.wrap;
  const more = (name, fn) => {
    const th = G.Themes[name], old = th.tile;
    th.tile = function (root, theme) { old.call(this, root, theme); fn(root, theme); };
  };

  // ---- Stadium: crash barriers, tyre walls, flags, roofs over the stands
  more('stadium', (root, theme) => {
    const jersey = wrap(std(0xd9dadc, 0.9), 'concrete', 3);
    const tyre = std(0x16171a, 0.85), white = std(0xf4f4f4, 0.6);
    for (const s of [-1, 1]) {
      mesh(new T.BoxGeometry(0.7, 0.9, TILE), jersey, root, s * 17.5, 0.45, -TILE / 2, false);
      mesh(new T.BoxGeometry(0.72, 0.18, TILE), std(0xff9514, 0.6), root, s * 17.5, 0.82, -TILE / 2, false);
    }
    many(root, new T.CylinderGeometry(0.55, 0.55, 0.42, 14), tyre, 160, (i, d) => {          // tyre stacks
      const k = i >> 1, st = Math.floor(k / 3), lvl = k % 3;
      d.position.set(side(i) * 19, 0.21 + lvl * 0.43, -(st + 0.5) * TILE / 54);
      return undefined;
    });
    many(root, new T.CylinderGeometry(0.06, 0.06, 7, 6), std(0xcfd5dc, 0.4, 0.8), 40, (i, d) => d.position.set(side(i) * 26.5, 3.5, along(i, 20)) && undefined);
    const flags = many(root, new T.PlaneGeometry(2.4, 1.4), new T.MeshStandardMaterial({ color: 0xffffff, side: T.DoubleSide, roughness: 0.8 }), 40, (i, d) => {
      d.position.set(side(i) * 26.5 + side(i) * -1.2, 6.2, along(i, 20)); d.rotation.y = rnd(-0.3, 0.3);
      return pick([0xd7392f, 0x2d62c9, 0xffc629, 0xffffff, 0x1b9b5a]);
    });
    for (const s of [-1, 1]) for (const z of [-60, -150, -250, -340]) {                       // roof over a block of stands
      mesh(new T.BoxGeometry(18, 0.5, 40), std(0xe9edf1, 0.5, 0.4), root, s * 49, 17.8, z, false).rotation.z = s * 0.12;
      for (const dz of [-17, 17]) mesh(new T.CylinderGeometry(0.28, 0.28, 18, 8), std(0xb9c2cc, 0.4, 0.8), root, s * 57, 9, z + dz, false);
    }
  });

  // ---- Desert: telegraph line, a natural arch, adobe ruins, tumbleweed, dead trees
  more('desert', (root) => {
    const wood = wrap(std(0x7a5a3a, 0.95), 'bark', 2.5), wire = new T.MeshBasicMaterial({ color: 0x1a1612 });
    for (let k = 0; k < 10; k++) {
      const z = -(k + 0.5) * TILE / 10, x = 17;
      mesh(new T.CylinderGeometry(0.16, 0.2, 9, 6), wood, root, x, 4.5, z, false);
      mesh(new T.BoxGeometry(3.2, 0.18, 0.18), wood, root, x, 8.3, z, false);
      if (k < 9) for (const dx of [-1.3, 0, 1.3]) {
        const seg = mesh(new T.BoxGeometry(0.03, 0.03, TILE / 10), wire, root, x + dx, 8.0, z - TILE / 20, false);
        seg.position.y = 7.9;
      }
    }
    const sand = wrap(std(0xffffff, 0.95, 0, { vertexColors: true, flatShading: true }), 'sandstone', 10);
    for (const [x, z, s] of [[-70, -120, 1], [85, -300, -1]]) {                               // wind-carved arches
      const arch = new T.TorusGeometry(10, 4.2, 10, 20, Math.PI);
      mesh(arch, wrap(std(0xb4693e, 0.95, 0, { flatShading: true }), 'sandstone', 8), root, x, 0, z, false).scale.set(1, 1.6, 1.8);
      mesh(new T.BoxGeometry(8, 3, 8), wrap(std(0xa05c36, 1), 'sandstone', 5), root, x - 10, 1.5, z, false);
      mesh(new T.BoxGeometry(8, 3, 8), wrap(std(0xa05c36, 1), 'sandstone', 5), root, x + 10, 1.5, z, false);
    }
    const adobe = wrap(std(0xd6b690, 1), 'sand', 3);
    for (const [x, z] of [[-34, -80], [-40, -210], [38, -330]]) {                              // ruined adobe huts
      mesh(new T.BoxGeometry(7, 3.6, 6), adobe, root, x, 1.8, z, false);
      mesh(new T.BoxGeometry(3, 2.4, 2), adobe, root, x + 4.5, 1.2, z + 3.4, false);
      mesh(new T.BoxGeometry(1.4, 2.4, 0.3), std(0x2b1d14, 1), root, x, 1.2, z + 3.08, false);
    }
    const ball = G.Surfaces.roughen(new T.IcosahedronGeometry(0.7, 2), 0.35, 3, 5);
    many(root, ball, std(0x6e5a34, 1, 0, { flatShading: true, envMapIntensity: 0.2 }), 18, (i, d) => {   // tumbleweed
      d.position.set(side(i) * rnd(15, 40), 0.55, rnd(-TILE, 0)); d.scale.set(rnd(0.7, 1.3), rnd(0.6, 1), rnd(0.7, 1.3));
      return pick([0x7a6438, 0x6a5630, 0x8a7444]);
    });
    const dead = std(0x3d2e22, 1);
    many(root, new T.CylinderGeometry(0.1, 0.28, 4.4, 5), dead, 22, (i, d) => {
      d.position.set(side(i) * rnd(20, 60), 2.1, rnd(-TILE, 0)); d.rotation.z = rnd(-0.2, 0.2); d.scale.y = rnd(0.7, 1.4);
    });
    many(root, new T.CylinderGeometry(0.06, 0.12, 2.4, 5), dead, 44, (i, d) => {
      d.position.set(side(i) * rnd(20, 60), 3.4, rnd(-TILE, 0)); d.rotation.z = side(i) * 0.9; d.rotation.y = rnd(0, 6);
    });
  });

  // ---- Mountains: ski-lift line, a log cabin, snow fences, snowy boulders
  more('mountains', (root) => {
    const steel = std(0xb0b8c2, 0.4, 0.8), bark = wrap(std(0x7c5836, 1), 'bark', 2.5), snow = wrap(std(0xf3f7ff, 0.7), 'snow', 4);
    for (const s of [-1, 1]) for (let k = 0; k < 6; k++) {
      const z = -(k + 0.5) * TILE / 6, x = s * 44;
      mesh(new T.CylinderGeometry(0.28, 0.4, 18, 8), steel, root, x, 9, z, false);
      mesh(new T.BoxGeometry(6, 0.4, 0.4), steel, root, x, 17.6, z, false);
      if (k < 5) for (const dx of [-2.6, 2.6]) mesh(new T.BoxGeometry(0.06, 0.06, TILE / 6), new T.MeshBasicMaterial({ color: 0x22262c }), root, x + dx, 17.3, z - TILE / 12, false);
    }
    many(root, new T.BoxGeometry(1.4, 1.8, 0.35), std(0xd23a2c, 0.5), 28, (i, d) => {          // chairs / gondola cabins
      d.position.set(side(i) * 44 + (i % 4 < 2 ? -2.6 : 2.6), 15.4, -(i >> 2) * TILE / 7 - rnd(0, 20)); return undefined;
    });
    for (const [x, z] of [[-38, -140], [40, -330]]) {                                            // alpine cabin
      mesh(new T.BoxGeometry(11, 5, 8), bark, root, x, 2.5, z, false);
      const roof = mesh(new T.ConeGeometry(8.4, 3.8, 4), snow, root, x, 6.9, z, false); roof.rotation.y = Math.PI / 4; roof.scale.set(1.18, 1, 0.86);
      mesh(new T.BoxGeometry(1.4, 3, 0.3), std(0x2b1d14, 1), root, x, 1.5, z + 4.1, false);
      mesh(new T.BoxGeometry(1.4, 1.2, 0.3), glow(0xffc873, 2), root, x + 3.2, 2.8, z + 4.1, false);
      mesh(new T.CylinderGeometry(0.5, 0.5, 3, 8), std(0x6b5a50, 1), root, x + 3, 7.5, z - 1, false);
    }
    for (let k = 0; k < 14; k++) for (const s of [-1, 1]) {                                      // snow fence
      mesh(new T.BoxGeometry(0.15, 1.3, 12), std(0x8a6a46, 1), root, s * 16, 0.65, -(k + 0.5) * TILE / 14, false);
    }
    many(root, G.Surfaces.rock(1, 41, 2), wrap(std(0xffffff, 0.9, 0, { flatShading: true }), 'granite', 6), 50, (i, d) => {
      d.position.set(side(i) * rnd(18, 60), 0.5, rnd(-TILE, 0)); d.scale.set(rnd(0.8, 3), rnd(0.7, 2.2), rnd(0.8, 3)); d.rotation.y = rnd(0, 6);
      return pick([0xcfd5de, 0xe8eef6, 0xb9c0cc]);
    });
  });

  // ---- Volcano: glowing fissures, obsidian shards, charred trees, rising embers
  more('volcano', (root) => {
    const lava = glow(0xff5a0a, 2.6), hot = glow(0xffc23a, 4);
    many(root, new T.BoxGeometry(0.7, 0.04, 1), lava, 60, (i, d) => {                          // cracks in the ground
      d.position.set(side(i) * rnd(15.5, 52), 0.03, rnd(-TILE, 0)); d.scale.set(rnd(0.5, 1.4), 1, rnd(3, 14)); d.rotation.y = rnd(-0.7, 0.7);
    });
    many(root, new T.BoxGeometry(0.22, 0.05, 1), hot, 60, (i, d) => {
      d.position.set(side(i) * rnd(15.5, 52), 0.04, rnd(-TILE, 0)); d.scale.set(1, 1, rnd(2, 8)); d.rotation.y = rnd(-0.7, 0.7);
    });
    const glass = std(0x0b090c, 0.06, 0.4, { flatShading: true, envMapIntensity: 1.6 });
    many(root, new T.ConeGeometry(0.6, 1, 5), glass, 90, (i, d) => {                           // obsidian
      const h = rnd(1.2, 5); d.position.set(side(i) * rnd(16, 55), h / 2, rnd(-TILE, 0)); d.scale.set(rnd(0.5, 1.4), h, rnd(0.5, 1.4)); d.rotation.set(rnd(-0.3, 0.3), rnd(0, 6), rnd(-0.3, 0.3));
    });
    const char = std(0x120d0b, 1, 0, { flatShading: true });
    many(root, new T.CylinderGeometry(0.12, 0.3, 1, 5), char, 36, (i, d) => {                  // burnt trees
      const h = rnd(3, 8); d.position.set(side(i) * rnd(24, 75), h / 2, rnd(-TILE, 0)); d.scale.y = h; d.rotation.z = rnd(-0.12, 0.12);
    });
    many(root, new T.CylinderGeometry(0.05, 0.1, 2.6, 4), char, 72, (i, d) => {
      d.position.set(side(i) * rnd(24, 75), rnd(3, 6), rnd(-TILE, 0)); d.rotation.z = rnd(0.7, 1.1) * side(i + 1); d.rotation.y = rnd(0, 6);
    });
    many(root, new T.OctahedronGeometry(0.12, 0), glow(0xffa030, 6), 220, (i, d) => {          // embers
      d.position.set(side(i) * rnd(8, 60), rnd(1, 28), rnd(-TILE, 0)); d.scale.set(1, rnd(1, 2.5), 1); d.rotation.set(rnd(0, 3), rnd(0, 3), 0);
    });
  });

  // ---- Moon: lander, radar dishes, flag, solar fields, Earth on the horizon
  more('moon', (root) => {
    const white = std(0xe8edf5, 0.3, 0.5), foil = std(0xd9a520, 0.22, 1), panel = std(0x1c2c55, 0.3, 0.6, { emissive: 0x0a1230, emissiveIntensity: 0.5 });
    for (const [x, z] of [[-30, -190], [34, -120]]) {                                      // lander
      mesh(new T.CylinderGeometry(2.4, 3.2, 3, 8), foil, root, x, 4.6, z, false);
      mesh(new T.CylinderGeometry(1.6, 2.4, 1.6, 8), white, root, x, 6.8, z, false);
      for (let k = 0; k < 4; k++) {
        const a = k * Math.PI / 2 + Math.PI / 4;
        const leg = mesh(new T.CylinderGeometry(0.1, 0.12, 6, 5), white, root, x + Math.cos(a) * 3.2, 2.5, z + Math.sin(a) * 3.2, false);
        leg.rotation.set(Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4);
        mesh(new T.CylinderGeometry(0.9, 1, 0.2, 10), white, root, x + Math.cos(a) * 4.4, 0.1, z + Math.sin(a) * 4.4, false);
      }
    }
    for (const [x, z] of [[-48, -50], [52, -230]]) {                                            // radar dishes
      mesh(new T.CylinderGeometry(0.5, 0.7, 7, 8), white, root, x, 3.5, z, false);
      const dish = mesh(new T.SphereGeometry(6, 20, 10, 0, Math.PI * 2, 0, 0.9), white, root, x, 8, z, false); dish.rotation.x = Math.PI + 0.55; dish.rotation.z = rnd(-0.4, 0.4);
      mesh(new T.CylinderGeometry(0.06, 0.06, 4.5, 5), white, root, x, 10.8, z + 1.8, false).rotation.x = 0.5;
    }
    many(root, new T.BoxGeometry(5, 0.12, 2.4), panel, 40, (i, d) => {                          // solar array
      const k = i >> 1; d.position.set(side(i) * (24 + (k % 3) * 5.6), 1.6, -Math.floor(k / 3) * 56 - 20 - (k % 3) * 3); d.rotation.x = -0.45;
    });
    many(root, new T.CylinderGeometry(0.05, 0.05, 1.7, 5), white, 40, (i, d) => {
      const k = i >> 1; d.position.set(side(i) * (24 + (k % 3) * 5.6), 0.8, -Math.floor(k / 3) * 56 - 20 - (k % 3) * 3);
    });
    const flagMat = new T.MeshBasicMaterial({ map: M.canvasTexture(64, 40, (x) => { x.fillStyle = '#e8edf5'; x.fillRect(0, 0, 64, 40); x.fillStyle = '#0b3d91'; x.fillRect(0, 0, 64, 20); x.fillStyle = '#e03030'; x.fillRect(0, 20, 64, 20); x.fillStyle = '#fff'; x.beginPath(); x.arc(20, 20, 9, 0, 7); x.fill(); }), side: T.DoubleSide });
    for (const [x, z] of [[-22, -100], [22, -320]]) {
      mesh(new T.CylinderGeometry(0.05, 0.05, 4, 5), white, root, x, 2, z, false);
      mesh(new T.PlaneGeometry(2.4, 1.5), flagMat, root, x + 1.2, 3.3, z, false);
    }
  });
})(globalThis.G);
