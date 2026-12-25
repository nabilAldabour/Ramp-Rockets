// Scenery. Each theme describes colours and builds one 400 m "tile" of decoration.
// The world repeats the tile around the car, so courses never run out of scenery.
(function (G) {
  const T = THREE, M = G.Models, mesh = M.mesh, std = M.std, glow = M.glow;
  const TILE = G.TILE = 400;
  let seed = 7;
  const rnd = (a, b) => { seed = (seed * 16807) % 2147483647; const r = seed / 2147483647; return a === undefined ? r : a + r * (b - a); };
  const pick = list => list[rnd() * list.length | 0];

  function banner(text, bg, fg) {
    return M.canvasTexture(512, 128, (x) => {
      x.fillStyle = bg; x.fillRect(0, 0, 512, 128);
      x.fillStyle = 'rgba(255,255,255,.18)';
      for (let i = -128; i < 512; i += 90) { x.beginPath(); x.moveTo(i, 128); x.lineTo(i + 60, 0); x.lineTo(i + 82, 0); x.lineTo(i + 22, 128); x.fill(); }
      x.fillStyle = fg; x.font = 'italic 900 70px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(text, 256, 68, 470);
    });
  }
  G.banner = banner;

  // Clumps of grass blades beside the track (left out on the lighter graphics settings).
  function tufts(root, colors, count, near, far, height) {
    if (!G.detail) return;
    const sheet = M.canvasTexture(128, 128, (x) => {
      for (let i = 0; i < 46; i++) {
        const base = 14 + Math.random() * 100, tip = base + (Math.random() - 0.5) * 60, top = 8 + Math.random() * 74, v = 150 + Math.random() * 105 | 0;
        x.fillStyle = `rgb(${v},${v},${v})`;
        x.beginPath(); x.moveTo(base - 3.2, 128); x.quadraticCurveTo(base - 1, 70, tip, top); x.quadraticCurveTo(base + 2, 74, base + 3.2, 128); x.fill();
      }
    });
    const pos = [], uv = [], normal = [], index = [];
    for (let k = 0; k < 3; k++) {
      const a = k / 3 * Math.PI, c = Math.cos(a) * 0.7, s = Math.sin(a) * 0.7, n = k * 4;
      pos.push(-c, 0, -s, c, 0, s, c, 1, s, -c, 1, -s);
      uv.push(0, 0, 1, 0, 1, 1, 0, 1);
      for (let i = 0; i < 4; i++) normal.push(0, 1, 0);           // lit like the ground they grow from
      index.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3)); g.setIndex(index);
    const mat = std(0xffffff, 1, 0, { map: sheet, alphaTest: 0.45, envMapIntensity: 0.6 });
    // the same normal on both faces, so no side goes black
    mat.side = T.DoubleSide;
    mat.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);');
    };
    mat.customProgramCacheKey = () => 'tuft';
    const clumps = many(root, g, mat, count, (i, d) => {
      const out = Math.pow(rnd(), 1.7);
      d.position.set(side(i) * (near + out * (far - near)), -0.05, rnd(-TILE, 0)); d.rotation.y = rnd(0, 6);
      const k = height * rnd(0.5, 1.4); d.scale.set(k * rnd(1, 1.6), k, k * rnd(1, 1.6));
      return pick(colors);
    });
    clumps.receiveShadow = true;
  }

  // Many copies of one shape in a single draw call. fn(i, dummy) positions each and may return a colour.
  function many(parent, geo, mat, count, fn) {
    const m = new T.InstancedMesh(geo, mat, count), d = new T.Object3D(), c = new T.Color();
    for (let i = 0; i < count; i++) {
      d.position.set(0, 0, 0); d.rotation.set(0, 0, 0); d.scale.set(1, 1, 1);
      const color = fn(i, d);
      d.updateMatrix(); m.setMatrixAt(i, d.matrix);
      if (color !== undefined) m.setColorAt(i, c.set(color));
    }
    m.computeBoundingSphere();         // so whole stretches of scenery that are off screen are skipped
    parent.add(m);
    return m;
  }
  const side = i => i % 2 ? 1 : -1;
  // even spacing along the tile for item i of n pairs
  const along = (i, n) => -((i >> 1) + 0.5) * TILE / n;

  G.Themes = {
    stadium: {
      sky: ['#5fa8ee', '#b9e0fb'], fog: 0xa9d6f8, hemi: [0xdceeff, 0x55603a, 0.95], sun: [0xfff1d6, 2.1],
      dust: [0xc99a68, 0xa9b06c], curb: 0xff9514, bump: 0x9c6a42, land: { set: 'grass', size: 4.5, tint: [0.58, 1.2, 0.6], stripes: true,
      layer: { set: 'sand', size: 5, tint: [0.62, 0.4, 0.25], scale: 0.011, from: 0.65, to: 0.74, near: 15 } },
    bumpSet: ['sand', 4],
    tile(root, theme) {
        const concrete = G.Land.wrap(std(0xa6a8aa, 0.9, 0), 'concrete', 6), wallMat = std(0x222d47, 0.45, 0.2), poleMat = std(0xc9d1da, 0.3, 0.9);
        const palette = [0xd7392f, 0xd7392f, 0x2d62c9, 0x2d62c9, 0xf2f2f2, 0xffc629];
        const rows = 7, per = 196;
        many(root, new T.BoxGeometry(1.1, 0.9, 1.5), std(0xffffff, 0.65), 2 * rows * per, (i, d) => {
          const s = side(i), tier = (i >> 1) % rows, k = (i >> 1) / rows | 0;
          d.position.set(s * (30.6 + tier * 3.1), 2.4 + tier * 1.9 + (rnd() > 0.6 ? 0.25 : 0), -(k + 0.5) * TILE / per);
          d.scale.set(1, rnd(0.6, 1.3), 0.85);
          return palette[rnd() > 0.7 ? (rnd() * 6 | 0) : (Math.floor(k / 22) % 2 ? 0 : 2)];
        });
        many(root, new T.IcosahedronGeometry(0.36, 0), std(0xffffff, 0.8), 2 * rows * per, (i, d) => {      // heads
          const s = side(i), tier = (i >> 1) % rows, k = (i >> 1) / rows | 0;
          d.position.set(s * (30.5 + tier * 3.1), 3.35 + tier * 1.9 + (rnd() > 0.6 ? 0.3 : 0), -(k + 0.5) * TILE / per + rnd(-0.2, 0.2));
          return pick([0xd9a47c, 0xb9805a, 0x8a5a3c, 0xe8bd96, 0x5c3b28]);
        });
        for (const s of [-1, 1]) {
          for (let tier = 0; tier < rows; tier++) {
            const y = 2 + tier * 1.9;
            mesh(new T.BoxGeometry(3.1, y, TILE), concrete, root, s * (31 + tier * 3.1), y / 2, -TILE / 2, false);
          }
          mesh(new T.BoxGeometry(0.6, 3, TILE), wallMat, root, s * 29, 1.5, -TILE / 2, false);
        }
        // original sponsor boards
        const ads = [['NITRO NOVA', '#c8202c', '#fff'], ['SKYHOP TYRES', '#13223f', '#ffd21f'], ['BOLT COLA', '#0b8f6a', '#fff'], ['APEX SPRINGS', '#f2a900', '#16181d']];
        ads.forEach((a, j) => many(root, new T.PlaneGeometry(11, 2.7), new T.MeshBasicMaterial({ map: banner(...a) }), 12, (i, d) => {
          const s = side(i), n = (i >> 1) * 4 + j;
          d.position.set(s * 28.6, 1.55, -(n + 0.5) * TILE / 24); d.rotation.y = -s * Math.PI / 2;
        }));
        const spTex = M.canvasTexture(256, 192, (x) => {
          x.fillStyle = '#23262c'; x.fillRect(0, 0, 256, 192);
          for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) for (const [rd, col] of [[38, '#8c939d'], [31, '#14161a'], [18, '#3b414a'], [7, '#b8bfc9']]) {
            x.fillStyle = col; x.beginPath(); x.arc(45 + c * 83, 50 + r * 92, rd, 0, 7); x.fill();
          }
        });
        many(root, new T.CylinderGeometry(0.25, 0.3, 13, 8), poleMat, 8, (i, d) => d.position.set(side(i) * 21, 6.5, along(i, 4)) && undefined);
        many(root, new T.BoxGeometry(5, 2.8, 0.8), new T.MeshBasicMaterial({ map: spTex }), 16, (i, d) => {
          const k = i >> 1;
          d.position.set(side(i) * 21, k % 2 ? 14 : 11, -((k >> 1) + 0.5) * 100); d.rotation.y = -side(i) * 0.35;
        });
        for (const z of [-100, -300]) for (const s of [-1, 1]) {
          mesh(new T.CylinderGeometry(0.6, 0.9, 38, 8), poleMat, root, s * 56, 19, z, false);
          mesh(new T.BoxGeometry(2, 5, 9), std(0x333a45, 0.6), root, s * 56, 39, z, false);
          mesh(new T.BoxGeometry(0.3, 3.8, 7.4), glow(0xfffbe0, theme && theme.dark ? 9 : 1.1), root, s * 54.9, 39, z, false);
        }
      },
      extra(root) {
        const flat = (geo, color, s, y) => {
          const m = mesh(geo, G.Land.wrap(std(color, 1), 'sand', 5), root, 0, y, -s, false); m.rotation.x = -Math.PI / 2; m.receiveShadow = true;
        };
        flat(new T.CircleGeometry(9, 40), 0x9a6438, 34, 0.0);
        flat(new T.RingGeometry(24, 28.5, 48), 0x9a6438, 70, 0.005);
        const concrete = G.Land.wrap(std(0xa6a8aa, 0.9, 0), 'concrete', 6);
        for (let tier = 0; tier < 7; tier++) {                      // stand behind the start
          const y = 2 + tier * 1.9, z = 170 + tier * 3.1;
          mesh(new T.BoxGeometry(110, y, 3.1), concrete, root, 0, y / 2, z, false);
          many(root, new T.BoxGeometry(1.4, 0.9, 1), std(0xffffff, 0.65), 55, (i, d) => {
            d.position.set(-53 + i * 1.96, y + 0.45, z - 0.5); return pick([0xd7392f, 0x2d62c9, 0xf2f2f2, 0xffc629]);
          });
        }
      }
    },

    desert: {
      sky: ['#e8784a', '#ffd79a'], fog: 0xf5c185, hemi: [0xffe8c8, 0x8a5a30, 0.9], sun: [0xffd9a0, 2.3],
      dust: [0xe0b273, 0xcf9455], curb: 0xb8442a, bump: 0xb98249, land: { set: 'sand', size: 7, tint: [1.08, 0.8, 0.52],
      layer: { set: 'sandstone', size: 9, tint: [1.25, 1.0, 0.8], scale: 0.0075, from: 0.6, to: 0.72, near: 13 } },
    bumpSet: ['sand', 5],
    tile(root) {
        const dune = G.Land.wrap(std(G.Land.tone('sand', G.Themes.desert.land.tint), 1, 0), 'sand', 7);
        many(root, new T.SphereGeometry(1, 40, 18), dune, 24, (i, d) => {
          d.position.set(side(i) * rnd(46, 82), -0.5, along(i, 12)); d.scale.set(rnd(10, 20), rnd(2, 7), rnd(12, 26));
        });
        const rock = G.Land.wrap(std(0x8c4a2c, 1, 0, { flatShading: true }), 'sandstone', 4);
        const layers = G.Land.wrap(std(0xffffff, 0.95, 0, { vertexColors: true, flatShading: true }), 'sandstone', 22);
        for (let k = 0; k < 2; k++)
          many(root, G.Surfaces.mesa(5 + k * 8, ['#8f432a', '#ab5c35', '#7a3624', '#b87248', '#9a4c2c']), layers, 7, (i, d) => {
            const h = rnd(18, 46);
            d.position.set(side(i + k) * rnd(75 + k * 35, 130 + k * 40), h / 2 - 1, along(i * 2 + k, 7)); d.scale.set(rnd(12, 28), h, rnd(12, 28)); d.rotation.y = rnd(0, 6);
            return pick([0xffffff, 0xe8d0c0, 0xd8b8a0]);
          });
        tufts(root, [0xb59a52, 0x96803e, 0xc4ab66], 420, 9, 44, 0.5);
        const green = std(0x3a6e3a, 0.75);
        const spots = Array.from({ length: 34 }, (_, i) => [side(i) * rnd(18, 46), along(i, 17) + rnd(-8, 8), rnd(0.7, 1.4)]);
        many(root, new T.CapsuleGeometry(0.45, 3.4, 4, 8), green, spots.length, (i, d) => { const [x, z, k] = spots[i]; d.position.set(x, 2 * k, z); d.scale.setScalar(k); });
        many(root, new T.CapsuleGeometry(0.28, 1.4, 4, 8), green, spots.length * 2, (i, d) => {
          const [x, z, k] = spots[i >> 1], s = side(i);
          d.position.set(x + s * 0.85 * k, (s > 0 ? 3 : 2.3) * k, z); d.scale.setScalar(k);
        });
        many(root, G.Surfaces.rock(1, 3), rock, 40, (i, d) => {
          d.position.set(side(i) * rnd(17, 55), 0.3, rnd(-TILE, 0)); d.scale.set(rnd(0.5, 2.4), rnd(0.4, 1.5), rnd(0.5, 2.2)); d.rotation.y = rnd(0, 6);
        });
      }
    },

    mountains: {
      sky: ['#3f7fd0', '#cfe8ff'], fog: 0xc4defa, hemi: [0xeaf4ff, 0x6d7f9a, 1.0], sun: [0xfff6e8, 1.9],
      dust: [0xffffff, 0xdcebff], curb: 0x2f7fd6, bump: 0xd3deee, land: { set: 'snow', size: 7, tint: [0.58, 0.64, 0.74], macro: 0.25,
      layer: { set: 'granite', size: 11, tint: [1.0, 1.05, 1.15], scale: 0.008, from: 0.64, to: 0.74, near: 22 } },
    bumpSet: ['snow', 5],
    tile(root) {
        const trees = Array.from({ length: 120 }, (_, i) => [side(i) * rnd(19, 70), rnd(-TILE, 0), rnd(0.7, 1.5)]);
        many(root, new T.CylinderGeometry(0.3, 0.45, 2, 6), std(0x6b4a30, 1), trees.length, (i, d) => { const [x, z, k] = trees[i]; d.position.set(x, k, z); d.scale.setScalar(k); });
        for (const [y, r, h, color] of [[3.0, 2.3, 3.2, 0x183d28], [4.3, 1.95, 2.9, 0x1f4a31], [5.6, 1.5, 2.6, 0x27563a], [6.9, 1.05, 2.2, 0x9fb8ae]])
          many(root, G.Surfaces.roughen(new T.ConeGeometry(r, h, 18, 4), 0.55, 3.2 / r, y), std(color, 0.92, 0, { flatShading: true }), trees.length, (i, d) => { const [x, z, k] = trees[i]; d.position.set(x, y * k, z); d.scale.setScalar(k); d.rotation.y = i * 2.4; });
        const stone = G.Land.wrap(std(0xffffff, 0.9, 0, { vertexColors: true, flatShading: true }), 'granite', 28, { keep: 0.8 });
        for (let k = 0; k < 3; k++)
          many(root, G.Surfaces.peak(3 + k * 7, '#4b566c', '#e8f0fc', 0.46 + k * 0.07), stone, 4, (i, d) => {
            const h = rnd(55, 130), r = rnd(50, 90);
            d.position.set(side(i + k) * rnd(125, 215), h / 2 - 2, along(i * 3 + k, 6)); d.scale.set(r, h, r); d.rotation.y = rnd(0, 6);
          });
        const orange = std(0xff7a18, 0.6);
        many(root, new T.CylinderGeometry(0.12, 0.12, 2.6, 6), orange, 32, (i, d) => d.position.set(side(i) * 14, 1.3, along(i, 16)) && undefined);
        many(root, new T.BoxGeometry(0.9, 0.5, 0.08), orange, 32, (i, d) => d.position.set(side(i) * 14, 2.4, along(i, 16)) && undefined);
      }
    },

    city: {
      sky: ['#1b1646', '#e46a86'], fog: 0x6e4476, hemi: [0xc9b8ff, 0x3a2a40, 0.85], sun: [0xffb08a, 1.5],
      dust: [0x9aa0ad, 0x777d8a], curb: 0x20e0ff, bump: 0x3a3e4a, land: { set: 'asphalt', size: 7, tint: [1.2, 1.2, 1.35], matte: 0.45, lanes: true },
    bumpSet: ['asphalt', 4],
    tile(root) {
        const windows = M.canvasTexture(256, 512, (x) => {
          x.fillStyle = '#000'; x.fillRect(0, 0, 256, 512);
          for (let r = 0; r < 32; r++) {
            const floor = Math.random() < 0.12;                     // whole floors left on
            for (let c = 0; c < 12; c++) {
              const on = floor || Math.random() < 0.32;
              x.globalAlpha = on ? 0.45 + Math.random() * 0.55 : 1;
              x.fillStyle = on ? ['#ffc873', '#9fdcff', '#fff0cc', '#ffb0d8'][floor ? r % 4 : Math.random() * 4 | 0] : '#05070c';
              x.fillRect(4 + c * 21, 4 + r * 16, 15, 9);
              if (on) { x.fillStyle = 'rgba(0,0,0,.45)'; x.fillRect(4 + c * 21, 4 + r * 16, 15, 2 + Math.random() * 4); }
              x.globalAlpha = 1;
            }
          }
        });
        const tower = G.Land.wrap(std(0xffffff, 0.16, 0.82, { emissive: 0xffffff, emissiveMap: windows, emissiveIntensity: 1.7, envMapIntensity: 1.3 }), 'concrete', 5, { strength: 0.6 });
        for (const [near, far, hMin, hMax] of [[31, 40, 12, 34], [55, 90, 30, 75]])
          many(root, new T.BoxGeometry(1, 1, 1), tower, 40, (i, d) => {
            const h = rnd(hMin, hMax);
            d.position.set(side(i) * rnd(near, far), h / 2, along(i, 20)); d.scale.set(rnd(10, 15), h, rnd(13, 18));
            return pick([0x3a4470, 0x55406e, 0x2f4e6c, 0x5c4660]);
          });
        for (const s of [-1, 1]) {
          mesh(new T.BoxGeometry(8, 0.3, TILE), G.Land.wrap(std(0x777b89, 0.9), 'concrete', 3), root, s * 19.5, 0.1, -TILE / 2, false);
          mesh(new T.BoxGeometry(0.4, 0.5, TILE), glow(s > 0 ? 0xff3fa0 : 0x25e8ff, 3), root, s * 15.3, 0.25, -TILE / 2, false);
        }
        many(root, new T.CylinderGeometry(0.14, 0.18, 8, 6), std(0x9aa0b0, 0.4, 0.8), 20, (i, d) => d.position.set(side(i) * 18, 4, along(i, 10)) && undefined);
        many(root, new T.SphereGeometry(0.55, 10, 8), glow(0xffd48a, 7), 20, (i, d) => d.position.set(side(i) * 17.4, 8.2, along(i, 10)) && undefined);
        [['PULSE', '#e1147a'], ['ORBIT 9', '#0a6cff'], ['VOLT', '#7a2cff'], ['NIGHTFUEL', '#0b8f6a']].forEach(([text, bg], j) =>
          many(root, new T.PlaneGeometry(12, 4), glow(0xffffff, 1.7, { map: banner(text, bg, '#fff') }), 2, (i, d) => {
            const s = side(i);
            d.position.set(s * 24.5, 7 + j, -(j * 100 + (i ? 20 : 70))); d.rotation.y = -s * Math.PI / 2;
          }));
      },
      extra(root, level, h) {
        const brick = G.Land.wrap(std(0x39304f, 0.8, 0), 'concrete', 4), edge = glow(0x25e8ff, 3);
        for (const [s, w] of [[-106, 15], [-90, 13]]) {           // rooftop the ramp starts from
          const top = h(s) - 1.6;
          mesh(new T.BoxGeometry(w, top, 14), brick, root, 0, top / 2, -s);
          mesh(new T.BoxGeometry(w + 0.3, 0.3, 14.3), edge, root, 0, top, -s, false);
        }
      }
    },

    industrial: {
      sky: ['#6f8078', '#c9cdb4'], fog: 0xb4baa6, hemi: [0xdfe6da, 0x4c483c, 0.95], sun: [0xffe6b8, 1.8],
      dust: [0x9d998c, 0x756f63], curb: 0xf2c014, bump: 0x5f5b54, land: { set: 'concrete', size: 8, tint: [0.78, 0.8, 0.8], seams: 8,
      layer: { set: 'asphalt', size: 7, tint: [1.5, 1.45, 1.4], scale: 0.009, from: 0.56, to: 0.64 } },
    bumpSet: ['concrete', 4],
    tile(root) {
        const metal = G.Land.wrap(std(0xc6ccd0, 0.35, 0.75), 'corrugated', 6, { strength: 0.9 });
        const rust = G.Land.wrap(std(0x9a5231, 0.8, 0.3), 'granite', 6, { strength: 0.6 });
        many(root, new T.CylinderGeometry(1, 1, 1, 20), metal, 12, (i, d) => {
          const h = rnd(10, 22), r = rnd(6, 10);
          d.position.set(side(i) * rnd(40, 58), h / 2, along(i, 6)); d.scale.set(r, h, r);
          return pick([0xffffff, 0xd8e0c8, 0xe8c8a8]);
        });
        const stacks = Array.from({ length: 8 }, (_, i) => [side(i) * rnd(75, 110), along(i, 4) + rnd(-20, 20), rnd(45, 70)]);
        many(root, new T.CylinderGeometry(2.6, 3.6, 1, 14), rust, 8, (i, d) => { const [x, z, h] = stacks[i]; d.position.set(x, h / 2, z); d.scale.y = h; });
        for (const k of [0.98, 0.82]) many(root, new T.CylinderGeometry(3, 3.1, 3, 14), std(0xf1efe6, 0.8), 8, (i, d) => { const [x, z, h] = stacks[i]; d.position.set(x, h * k, z); });
        many(root, G.Surfaces.rock(1, 15), std(0xd6d4c8, 1, 0, { transparent: true, opacity: 0.34, depthWrite: false }), 40, (i, d) => {
          const [x, z, h] = stacks[i % 8], k = i / 8 | 0;
          d.position.set(x + k * 3.5, h + 3 + k * 4.5, z - k * 1.5); d.scale.setScalar(3 + k * 1.4);
        });
        many(root, new T.BoxGeometry(2.8, 2.7, 6.4), G.Land.wrap(std(0xffffff, 0.7, 0.3), 'corrugated', 3.2, { strength: 0.9 }), 90, (i, d) => {
          const k = i >> 1;
          d.position.set(side(i) * (22 + (k % 3) * 3.1), 1.35 + (k % 5 === 0 ? 2.75 : 0), -(Math.floor(k / 3) + 0.5) * TILE / 15 + (k % 5 === 0 ? 0 : rnd(-6, 6)));
          if (k % 5 === 0) d.position.x = side(i) * 22;
          return pick([0xc8402c, 0x2c6fb0, 0xe0a21c, 0x3c8a58, 0x8b8f96]);
        });
        for (const z of [-90, -290]) for (const s of [-1, 1]) {   // cranes
          const yellow = std(0xf2b51c, 0.5, 0.4);
          mesh(new T.BoxGeometry(1.4, 34, 1.4), yellow, root, s * 34, 17, z, false);
          mesh(new T.BoxGeometry(18, 1, 1), yellow, root, s * 28, 33, z, false);
          mesh(new T.CylinderGeometry(0.08, 0.08, 12, 5), metal, root, s * 21, 27, z, false);
          mesh(new T.BoxGeometry(2.4, 1.6, 2.4), rust, root, s * 21, 20.5, z, false);
        }
        for (const s of [-1, 1]) {
          const pipe = mesh(new T.CylinderGeometry(0.8, 0.8, TILE, 12), std(0x5f8a72, 0.5, 0.5), root, s * 17.5, 1.4, -TILE / 2, false);
          pipe.rotation.x = Math.PI / 2;
        }
      }
    }
  };

  // Vertical-sided hill or crater wall lathed from a [radius, height] outline.
  const lathe = (points, segments) => new T.LatheGeometry(points.map(p => new T.Vector2(p[0], p[1])), segments || 12);

  G.Themes.jungle = {
    sky: ['#4fb6c8', '#d7f2c4'], fog: 0xa8d3a6, hemi: [0xe6ffd8, 0x2f4a22, 1.0], sun: [0xfff0c4, 1.9],
    dust: [0x8a6a42, 0x6d7a35], curb: 0xe8a417, bump: 0x5e4428, land: { set: 'jungle', size: 6, tint: [0.34, 0.42, 0.24], macro: 0.4,
      layer: { set: 'grass', size: 4, tint: [0.55, 0.95, 0.5], scale: 0.013, from: 0.34, to: 0.48 } },
    bumpSet: ['jungle', 4],
    tile(root) {
      const trunk = G.Land.wrap(std(0xb08850, 1), 'bark', 2.5), leaf = std(0xffffff, 0.8, 0, { flatShading: true });
      const palms = Array.from({ length: 64 }, (_, i) => [side(i) * rnd(21, 62), along(i, 32) + rnd(-6, 6), rnd(7, 14), rnd(-0.13, 0.13)]);
      many(root, new T.CylinderGeometry(0.28, 0.5, 1, 7), trunk, palms.length, (i, d) => {
        const [x, z, h, lean] = palms[i]; d.position.set(x, h / 2, z); d.scale.y = h; d.rotation.z = lean;
      });
      const frond = new T.ConeGeometry(0.7, 4.6, 4); frond.translate(0, 2.3, 0);
      many(root, frond, leaf, palms.length * 7, (i, d) => {
        const [x, z, h, lean] = palms[i / 7 | 0], a = (i % 7) / 7 * Math.PI * 2;
        d.position.set(x - Math.sin(lean) * h / 2, h - 0.2, z); d.rotation.set(0, a, 1.75, 'YXZ'); d.scale.set(1, 1, 0.22);
        return pick([0x2c8a3c, 0x3fa347, 0x57b84a]);
      });
      tufts(root, [0x3f8232, 0x55963a, 0x2c6226], 1100, 7.5, 34, 0.75);
      const bush = G.Surfaces.roughen(new T.IcosahedronGeometry(1, 3), 0.9, 2.6, 4);
      many(root, bush, leaf, 150, (i, d) => {
        d.position.set(side(i) * rnd(17, 48), 0.5, rnd(-TILE, 0)); d.scale.set(rnd(0.8, 2.4), rnd(0.6, 1.7), rnd(0.8, 2.4)); d.rotation.y = rnd(0, 6);
        return pick([0x246b30, 0x338540, 0x4a9a38]);
      });
      many(root, bush, leaf, 60, (i, d) => {         // thick canopy further out
        d.position.set(side(i) * rnd(70, 140), rnd(2, 9), along(i, 30) + rnd(-6, 6)); d.scale.set(rnd(9, 17), rnd(8, 18), rnd(9, 17));
        return pick([0x1f5a2c, 0x2a6e34, 0x35793a]);
      });
      const stone = G.Land.wrap(std(0x7e7960, 1), 'mossrock', 7), moss = G.Land.wrap(std(0x45622a, 1), 'jungle', 3);
      for (const [z, s] of [[-110, 1], [-310, -1]]) for (let k = 0; k < 5; k++) {      // step temples
        const w = 34 - k * 6;
        mesh(new T.BoxGeometry(w, 4.4, w), stone, root, s * 58, 2.2 + k * 4.4, z, false);
        mesh(new T.BoxGeometry(w + 0.4, 0.5, w + 0.4), moss, root, s * 58, 4.4 + k * 4.4, z, false);
      }
      many(root, new T.CylinderGeometry(0.8, 0.95, 1, 8), stone, 20, (i, d) => {      // broken columns
        const h = rnd(2, 8); d.position.set(side(i) * 16.5, h / 2, along(i, 10)); d.scale.y = h;
      });
    }
  };

  G.Themes.volcano = {
    sky: ['#1c0a12', '#c2451c'], fog: 0x7a2e1e, hemi: [0xffb998, 0x2a1210, 0.95], sun: [0xffa266, 1.9],
    dust: [0x6a5a55, 0x453a38], curb: 0xff4a12, bump: 0x4a3330, vent: 0xff7a14, steam: 0xff8a3a, lift: 'LAVA BLAST!', lava: true, land: { set: 'ash', size: 7, tint: [0.5, 0.42, 0.4],
      layer: { set: 'lava', size: 12, tint: [0.7, 0.62, 0.6], scale: 0.0065, from: 0.55, to: 0.64, near: 10, glow: 5 } },
    bumpSet: ['ash', 4],
    tile(root) {
      const rock = G.Land.wrap(std(0x33241f, 0.92, 0, { flatShading: true }), 'basalt', 8, { strength: 0.8 }), lava = glow(0xff5a0a, 2.2);
      const pool = new T.CircleGeometry(1, 40), rim = pool.attributes.position;       // ragged shores
      for (let i = 1; i < rim.count; i++) {
        const a = (i % 40) / 40 * Math.PI * 2, k = 0.8 + 0.2 * Math.sin(a * 3 + 1) + 0.14 * Math.sin(a * 7);
        rim.setXY(i, rim.getX(i) * k, rim.getY(i) * k);
      }
      pool.rotateX(-Math.PI / 2);
      many(root, G.Surfaces.rock(1, 6), rock, 80, (i, d) => {
        d.position.set(side(i) * rnd(18, 60), 0.4, rnd(-TILE, 0)); d.scale.set(rnd(0.6, 3), rnd(0.5, 3.4), rnd(0.6, 3)); d.rotation.set(rnd(0, 3), rnd(0, 6), 0);
      });
      many(root, G.Surfaces.roughen(new T.ConeGeometry(1, 1, 20, 12), 0.8, 3.4, 8, true), rock, 36, (i, d) => {        // basalt spires
        const h = rnd(8, 24); d.position.set(side(i) * rnd(34, 70), h / 2, along(i, 18) + rnd(-8, 8)); d.scale.set(rnd(2, 5), h, rnd(2, 5)); d.rotation.y = rnd(0, 6);
      });
      many(root, pool, lava, 28, (i, d) => {
        d.position.set(side(i) * rnd(20, 44), 0.02, along(i, 14) + rnd(-8, 8)); d.scale.set(rnd(3, 7), 1, rnd(4, 11)); d.rotation.y = rnd(0, 6);
      });
      for (const [z, s] of [[-90, 1], [-290, -1]]) {                         // volcanoes
        mesh(G.Surfaces.roughen(lathe([[70, 0], [54, 11], [38, 26], [25, 44], [15, 62], [11, 62], [10, 56]], 56), 0.24, 0.09, 12, true), rock, root, s * 140, -1, z, false);
        mesh(new T.CircleGeometry(11, 18).rotateX(-Math.PI / 2), lava, root, s * 140, 56, z, false);
        for (let k = 0; k < 3; k++) {
          const stream = mesh(new T.BoxGeometry(2.2, 0.6, 52), lava, root, s * 140 - s * 36, 24.5, z - 14 + k * 14, false);
          stream.rotation.set(0, Math.PI / 2, 0); stream.rotateX(0.88 * s);
          stream.visible = k === 1;
        }
      }
      many(root, G.Surfaces.rock(1, 21), new T.MeshBasicMaterial({ color: 0x241416, transparent: true, opacity: 0.5, depthWrite: false }), 24, (i, d) => {
        const v = i % 2, k = i >> 1;
        d.position.set((v ? 1 : -1) * 140 + k * 3, 68 + k * 6, (v ? -90 : -290) - k * 4); d.scale.setScalar(8 + k * 1.8);
      });
    }
  };

  G.Themes.moon = {
    sky: ['#010208', '#121a33'], fog: 0x0c1122, hemi: [0xaab8dd, 0x30323a, 0.75], sun: [0xffffff, 2.5],
    dust: [0xc4c7ce, 0x8d919b], curb: 0x35e0ff, bump: 0x8b8f99, vent: 0x8ff0ff, lift: 'THRUSTER LIFT!', space: true, land: { set: 'moon', size: 9, tint: [0.8, 0.84, 0.95], bumpy: 1.4 },
    bumpSet: ['moon', 5],
    tile(root) {
      const dust = G.Land.wrap(std(0x6c7078, 1, 0, { flatShading: true }), 'moon', 9), white = std(0xe8edf5, 0.3, 0.5), foil = std(0xd9a520, 0.22, 1);
      many(root, G.Surfaces.roughen(lathe([[1.5, 0], [1.3, 0.16], [1.15, 0.28], [0.95, 0.24], [0.7, 0.02]], 40), 0.2, 3, 2, true), dust, 34, (i, d) => {      // craters
        const r = rnd(3, 11); d.position.set(side(i) * rnd(30, 75), -0.05, along(i, 17) + rnd(-9, 9)); d.scale.set(r, r * rnd(0.6, 1.2), r);
      });
      many(root, G.Surfaces.rock(1, 17), dust, 90, (i, d) => {
        d.position.set(side(i) * rnd(17, 60), 0.2, rnd(-TILE, 0)); d.scale.set(rnd(0.4, 2.2), rnd(0.3, 1.5), rnd(0.4, 2.2)); d.rotation.set(rnd(0, 3), rnd(0, 6), 0);
      });
      many(root, G.Surfaces.roughen(new T.ConeGeometry(1, 1, 40, 14), 0.5, 2.8, 19, true), dust, 16, (i, d) => {
        const h = rnd(18, 42); d.position.set(side(i) * rnd(130, 200), h / 2 - 2, along(i, 8) + rnd(-14, 14)); d.scale.set(rnd(40, 70), h, rnd(40, 70));
      });
      for (const [z, s] of [[-80, -1], [-270, 1]]) {                         // base domes
        mesh(new T.SphereGeometry(9, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2), white, root, s * 36, 0, z, false);
        mesh(new T.SphereGeometry(5.5, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), white, root, s * 32, 0, z - 17, false);
        mesh(new T.CylinderGeometry(1.4, 1.4, 12, 12).rotateX(Math.PI / 2), foil, root, s * 34, 1.4, z - 10, false);
        mesh(new T.TorusGeometry(9.1, 0.35, 8, 40).rotateX(Math.PI / 2), glow(0x35e0ff, 4), root, s * 36, 0.4, z, false);
      }
      many(root, new T.CylinderGeometry(0.14, 0.14, 6, 6), white, 20, (i, d) => d.position.set(side(i) * 16, 3, along(i, 10)) && undefined);
      many(root, new T.SphereGeometry(0.45, 10, 8), glow(0x8ff0ff, 5), 20, (i, d) => d.position.set(side(i) * 16, 6.2, along(i, 10)) && undefined);
    }
  };

  // The final boss arena: the stadium after dark, with the Colossus standing across the track.
  const stadium = G.Themes.stadium;
  G.Themes.boss = {
    sky: ['#0d0620', '#8c1840'], fog: 0x3b1234, hemi: [0xd6b8ff, 0x35183a, 1.15], sun: [0xffb09a, 1.7],
    dust: [0x7a6a80, 0x504458], curb: 0xff2f55, bump: 0x4a3854, lift: 'POWER LIFT!', vent: 0xff3fa0, steam: 0xff7ac0, land: { set: 'cracked', size: 8, tint: [0.6, 0.55, 0.75], grid: 16 },
    bumpSet: ['cracked', 5],
    tile(root, theme) { stadium.tile(root, theme); },
    extra(root, level, h) {
      stadium.extra(root, level, h);
      const armour = std(0x5a5f7a, 0.4, 0.75, { flatShading: true }), dark = std(0x2a2c3e, 0.55, 0.7, { flatShading: true });
      const red = glow(0xff2f55, 2.8), hot = glow(0xffd23f, 5);
      const giant = new T.Group(); giant.position.z = -level.boss.s - 4; giant.scale.y = 0.74; root.add(giant);       // keeps its head on screen
      const box = (w, hh, d, mat, x, y, z) => mesh(new T.BoxGeometry(w, hh, d), mat, giant, x, y, z || 0, false);
      for (const s of [-1, 1]) {
        box(9, 3, 13, dark, s * 22, 1.5, 1);
        box(5, 17, 6, armour, s * 22, 11.5);
        box(6.6, 4, 7.4, dark, s * 22, 21);
        box(6, 14, 7, armour, s * 22.5, 29.5);
        for (const y of [8, 14]) box(5.2, 0.8, 6.2, red, s * 22, y);
        box(11, 9, 12, armour, s * 22, 53);                                 // shoulders
        box(11.4, 1.2, 12.4, red, s * 22, 49);
        mesh(new T.ConeGeometry(2.2, 8, 5), dark, giant, s * 24, 61, 0, false).rotation.z = -s * 0.35;
        mesh(new T.ConeGeometry(1.1, 6, 5), dark, giant, s * 4.6, 72, 0, false).rotation.z = -s * 0.5;
        box(2.6, 1.1, 0.4, hot, s * 2.4, 66, 4.8);                          // eyes
      }
      box(50, 6, 8, dark, 0, 38);
      box(32, 14, 10, armour, 0, 48);
      box(20, 5, 11, dark, 0, 57);
      box(10, 9, 9, armour, 0, 65); box(7, 2.2, 9.6, dark, 0, 61.6);
      mesh(new T.CircleGeometry(4.4, 6), hot, giant, 0, 48, 5.2, false);
      mesh(new T.TorusGeometry(5.4, 0.7, 6, 6), red, giant, 0, 48, 5.2, false);
      mesh(new T.PlaneGeometry(26, 4.6), new T.MeshBasicMaterial({ map: banner('COLOSSUS', '#b0153c', '#fff') }), giant, 0, 38, 4.2, false);
      // gantries that carry the other fists
      for (const s of new Set(level.objects.filter(o => o.type === 'fist' && Math.abs(o.s - level.boss.s) > 1).map(o => o.s))) {
        const frame = new T.Group(); frame.position.z = -s; root.add(frame);
        for (const x of [-20, 20]) mesh(new T.BoxGeometry(2, 34, 2), armour, frame, x, 17, 0, false);
        mesh(new T.BoxGeometry(44, 3, 3), dark, frame, 0, 34, 0, false);
        mesh(new T.BoxGeometry(40, 0.6, 3.2), red, frame, 0, 32.4, 0, false);
      }
      // fireworks hanging over the arena
      for (let i = 0; i < 14; i++) {
        const spark = new T.Group(); spark.position.set(side(i) * rnd(45, 90), rnd(38, 80), -rnd(60, 1500)); root.add(spark);
        const color = glow(pick([0xffd23f, 0x35e0ff, 0xff4d9a, 0x6dff8a]), 5);
        for (let k = 0; k < 22; k++) {
          const v = new T.Vector3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize();
          const bit = mesh(new T.BoxGeometry(0.28, 0.28, 2.4), color, spark, v.x * 5, v.y * 5, v.z * 5, false);
          bit.lookAt(spark.position.x + v.x * 20, spark.position.y + v.y * 20, spark.position.z + v.z * 20);
        }
      }
    }
  };

  // The colours of a level's theme as seen in the chosen weather.
  G.themeFor = (name, weather) => {
    const base = G.Themes[name];
    if (weather === 'night') {
      if (name === 'boss') return Object.assign({}, base, { stars: true, dark: true });
      if (name === 'moon') return Object.assign({}, base, { hemi: [0x5566a0, 0x14161e, 0.42], sun: [0x8ea2d8, 0.8], dark: true });
      return Object.assign({}, base, {
        sky: ['#02040e', '#1c2750'], fog: 0x101936, fogRange: [110, 520], hemi: [0x7f98e0, 0x161c2c, 0.7], sun: [0xa9c0ff, 0.85], stars: true, dark: true
      });
    }
    if (weather === 'rain') {
      const night = name === 'boss';
      return Object.assign({}, base, {
        sky: night ? ['#0c0a18', '#4a2440'] : ['#303a47', '#8390a0'], fog: night ? 0x2c1c30 : 0x74808e, fogRange: [70, 430],
        hemi: [0xcbd6e6, 0x343a44, night ? 1.05 : 0.85], sun: [0xd8e2f0, night ? 1.1 : 0.9], wet: true,
        dust: [0xc3d3e6, 0x93a6bd]
      });
    }
    return base;
  };

  G.Themes.seed = n => { seed = n; };
  G.Themes.kit = { many, side, along, rnd, pick, tufts, lathe };
})(globalThis.G);
