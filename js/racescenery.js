// Scenery for the race circuits: trees, rocks, towers and the start gantry, scattered by distance from the road.
(function (G) {
  const T = THREE, M = G.Models, mesh = M.mesh, std = M.std, glow = M.glow, S = G.Surfaces;
  const K = G.Themes.kit, many = K.many, rnd = K.rnd, pick = K.pick, side = K.side, wrap = G.Land.wrap;

  // random spots at least dMin and at most dMax from the road, with the ground height under each
  function spots(track, n, dMin, dMax, flat) {
    const out = [], N = track.N, edge = track.halfWidth + track.shoulder;
    for (let tries = 0; out.length < n && tries < n * 12; tries++) {
      const i = (rnd() * N) | 0, lat = (rnd() < 0.5 ? -1 : 1) * (edge + dMin + rnd() * (dMax - dMin));
      const rx = -track.tz[i], rz = track.tx[i], x = track.px[i] + rx * lat, z = track.pz[i] + rz * lat;
      const nr = track.near(x, z);
      if (nr && nr.d < edge + dMin - 1) continue;
      if (track.flags[nr ? nr.i : i] & 1) continue;
      out.push({ x, z, y: flat ? 0 : track.terrainHeight(x, z), i, s: rnd() });
    }
    return out;
  }
  const place = (list, fn) => (i, d) => { const p = list[i]; d.position.set(p.x, p.y, p.z); return fn ? fn(p, d, i) : undefined; };

  const broad = () => S.roughen(new T.IcosahedronGeometry(1, 2), 0.35, 2.2, 5);
  function broadleaf(root, track, n, near, far, tint) {
    const list = spots(track, n, near, far);
    many(root, new T.CylinderGeometry(0.4, 0.62, 4.6, 6), std(0x5b4128, 1), list.length, place(list, (p, d) => { d.position.y += 2.2; d.scale.set(1, 0.8 + p.s * 0.6, 1); }));
    many(root, broad(), std(0xffffff, 0.85, 0, { flatShading: true }), list.length, place(list, (p, d, i) => {
      d.position.y += 6.5 + p.s * 2.5; d.scale.set(3.2 + p.s * 2.4, 2.8 + p.s * 2.2, 3.2 + p.s * 2.4); d.rotation.y = i;
      return pick(tint || [0x2f7a34, 0x3b8a3a, 0x4a9a3c, 0x2a6e30]);
    }));
  }
  function pines(root, track, n, near, far, snow) {
    const list = spots(track, n, near, far);
    many(root, new T.CylinderGeometry(0.35, 0.55, 3, 6), std(0x5a4030, 1), list.length, place(list, (p, d) => { d.position.y += 1.5; d.scale.y = 0.8 + p.s * 0.8; }));
    const cols = snow ? [0xcfe0ea, 0xdfecf2, 0xbfd4de] : [0x183d28, 0x1f4a31, 0x27563a];
    [[4, 3.2, 3.8], [6.3, 2.6, 3.4], [8.4, 1.9, 3.0], [10.2, 1.2, 2.5]].forEach(([y, r, h], k) =>
      many(root, S.roughen(new T.ConeGeometry(r, h, 12, 3), 0.4, 2.6 / r, 7 + k, true), std(0xffffff, 0.9, 0, { flatShading: true }), list.length, place(list, (p, d, i) => {
        const k2 = 0.9 + p.s * 0.9; d.position.y += y * k2; d.scale.setScalar(k2); d.rotation.y = i * 2.4; return pick(cols);
      })));
  }
  function palms(root, track, n, near, far) {
    const list = spots(track, n, near, far);
    const trunk = std(0xb08850, 1, 0);
    many(root, new T.CylinderGeometry(0.3, 0.52, 1, 7), trunk, list.length, place(list, (p, d) => { const h = 8 + p.s * 6; d.position.y += h / 2; d.scale.y = h; d.rotation.z = (p.s - 0.5) * 0.25; }));
    const frond = new T.ConeGeometry(0.8, 5.2, 4); frond.translate(0, 2.6, 0);
    many(root, frond, std(0xffffff, 0.8, 0, { flatShading: true }), list.length * 7, (i, d) => {
      const p = list[(i / 7) | 0], a = (i % 7) / 7 * Math.PI * 2, h = 8 + p.s * 6;
      d.position.set(p.x - Math.sin((p.s - 0.5) * 0.25) * h / 2, p.y + h - 0.3, p.z); d.rotation.set(0, a, 1.7, 'YXZ'); d.scale.set(1, 1, 0.24);
      return pick([0x2c8a3c, 0x3fa347, 0x57b84a]);
    });
  }
  function rocks(root, track, n, near, far, mat, big, tint) {
    const list = spots(track, n, near, far);
    many(root, S.rock(1, 11, 2), mat, list.length, place(list, (p, d, i) => {
      const k = big * (0.5 + p.s * 1.5); d.position.y += k * 0.25; d.scale.set(k * 1.3, k * (0.6 + p.s * 0.5), k); d.rotation.set(p.s * 3, i, 0);
      return tint ? pick(tint) : undefined;
    }));
  }
  function cacti(root, track, n) {
    const list = spots(track, n, 4, 70), green = std(0x3a6e3a, 0.75);
    many(root, new T.CapsuleGeometry(0.55, 4, 4, 8), green, list.length, place(list, (p, d) => { const k = 1 + p.s; d.position.y += 2.6 * k; d.scale.setScalar(k); }));
    many(root, new T.CapsuleGeometry(0.34, 1.8, 4, 8), green, list.length * 2, (i, d) => {
      const p = list[i >> 1], s = i % 2 ? 1 : -1, k = 1 + p.s;
      d.position.set(p.x + s * 1.05 * k, p.y + (s > 0 ? 3.6 : 2.8) * k, p.z); d.scale.setScalar(k);
    });
  }
  // a ring of far hills or mountains so the horizon is never empty
  function backdrop(root, track, count, geo, mat, rMin, rMax, hMin, hMax, wide) {
    const c = track.bounds.getCenter(new T.Vector3()), sz = track.bounds.getSize(new T.Vector3()), R = Math.max(sz.x, sz.z) * 0.5;
    many(root, geo, mat, count, (i, d) => {
      const a = i / count * Math.PI * 2 + rnd(-0.1, 0.1), r = R + rnd(rMin, rMax), h = rnd(hMin, hMax), w = rnd(wide[0], wide[1]);
      d.position.set(c.x + Math.cos(a) * r * (sz.x / Math.max(sz.x, sz.z) + 0.25), track.def.envBase || 0, c.z + Math.sin(a) * r * (sz.z / Math.max(sz.x, sz.z) + 0.25) + 0);
      d.position.y += h / 2 - 3; d.scale.set(w, h, w); d.rotation.y = rnd(0, 6);
    });
  }

  function towers(root, track, n, near, far, hMin, hMax, palette) {
    const win = M.canvasTexture(256, 512, (x) => {
      x.fillStyle = '#000'; x.fillRect(0, 0, 256, 512);
      for (let r = 0; r < 32; r++) {
        const fl = Math.random() < 0.12;
        for (let c = 0; c < 12; c++) {
          const on = fl || Math.random() < 0.34; x.globalAlpha = on ? 0.45 + Math.random() * 0.55 : 1;
          x.fillStyle = on ? ['#ffc873', '#9fdcff', '#fff0cc', '#ffb0d8'][Math.random() * 4 | 0] : '#05070c'; x.fillRect(4 + c * 21, 4 + r * 16, 15, 9); x.globalAlpha = 1;
        }
      }
    });
    const mat = wrap(std(0xffffff, 0.2, 0.7, { emissive: 0xffffff, emissiveMap: win, emissiveIntensity: 1.5, envMapIntensity: 1.2 }), 'concrete', 5, { strength: 0.5 });
    const list = spots(track, n, near, far);
    many(root, new T.BoxGeometry(1, 1, 1), mat, list.length, place(list, (p, d, i) => {
      const h = hMin + p.s * (hMax - hMin); d.position.y += h / 2 - 1; d.scale.set(14 + (i % 5) * 3, h, 14 + (i % 3) * 4); d.rotation.y = (i % 4) * 0.2;
      return pick(palette);
    }));
  }
  function lamps(root, track, step, color, h) {
    const list = [], edge = track.halfWidth + track.shoulder - 3;
    for (let i = 0; i < track.N; i += step) for (const s of [-1, 1]) {
      if (track.flags[i] & 3) continue;
      const lat = s * (edge + 1.5);
      list.push({ x: track.px[i] - track.tz[i] * lat, z: track.pz[i] + track.tx[i] * lat, y: track.y[i] });
    }
    many(root, new T.CylinderGeometry(0.16, 0.22, h, 6), std(0x9aa0b0, 0.4, 0.8), list.length, place(list, (p, d) => { d.position.y += h / 2; }));
    many(root, new T.SphereGeometry(0.7, 10, 8), glow(color, 6), list.length, place(list, (p, d) => { d.position.y += h + 0.2; }));
  }

  // chevron boards on the outside of sharp bends
  function chevrons(root, track) {
    const tex = M.canvasTexture(128, 64, (x) => {
      x.fillStyle = '#121418'; x.fillRect(0, 0, 128, 64);
      x.fillStyle = '#ffcf1f';
      for (let k = 0; k < 2; k++) { x.beginPath(); x.moveTo(14 + k * 56, 8); x.lineTo(50 + k * 56, 32); x.lineTo(14 + k * 56, 56); x.lineTo(30 + k * 56, 56); x.lineTo(66 + k * 56, 32); x.lineTo(30 + k * 56, 8); x.closePath(); x.fill(); }
    });
    tex.colorSpace = T.SRGBColorSpace;
    const list = [], edge = track.halfWidth + track.shoulder;
    for (let i = 8; i < track.N; i += 5) {
      const k = track.kappa[i];
      if (Math.abs(k) < 1 / 85 || track.flags[i] & 3) continue;
      const lat = -Math.sign(k) * (edge + 0.7);
      list.push({ x: track.px[i] - track.tz[i] * lat, z: track.pz[i] + track.tx[i] * lat, y: track.y[i], yaw: Math.atan2(-track.tx[i], -track.tz[i]), flip: Math.sign(k) });
    }
    if (!list.length) return;
    many(root, new T.PlaneGeometry(4.2, 2.1), new T.MeshBasicMaterial({ map: tex, side: T.DoubleSide }), list.length, (i, d) => {
      const p = list[i]; d.position.set(p.x, p.y + 1.9, p.z); d.rotation.y = p.yaw + p.flip * 0.45; d.scale.x = p.flip;
    });
    many(root, new T.CylinderGeometry(0.08, 0.08, 2.4, 5), std(0x7a8088, 0.5, 0.6), list.length, (i, d) => d.position.set(list[i].x, list[i].y + 1.2, list[i].z) && undefined);
  }

  function gantry(root, track, theme) {
    const w = track.halfWidth + 3.4, y = track.y[0], i = 0, rx = -track.tz[i], rz = track.tx[i];
    const g = new T.Group(); g.position.set(track.px[i], y, track.pz[i]); g.rotation.y = Math.atan2(-track.tx[i], -track.tz[i]); root.add(g);
    const steel = std(0xc9d1da, 0.35, 0.85), dark = std(0x1d232d, 0.5, 0.5);
    for (const s of [-1, 1]) { mesh(new T.BoxGeometry(1.2, 11, 1.2), steel, g, s * w, 5.5, 0, false); mesh(new T.BoxGeometry(2, 0.5, 2), dark, g, s * w, 0.25, 0, false); }
    mesh(new T.BoxGeometry(w * 2 + 1.6, 2.2, 1.2), dark, g, 0, 11.2, 0, false);
    const chk = M.canvasTexture(512, 64, (x) => { for (let a = 0; a < 32; a++) for (let b = 0; b < 4; b++) { x.fillStyle = (a + b) % 2 ? '#111' : '#fff'; x.fillRect(a * 16, b * 16, 16, 16); } });
    chk.colorSpace = T.SRGBColorSpace;
    mesh(new T.PlaneGeometry(w * 2 - 1, 1.6), new T.MeshBasicMaterial({ map: chk }), g, 0, 9.2, 0.65, false);
    const sign = G.banner('START  ·  FINISH', '#c8202c', '#fff');
    mesh(new T.PlaneGeometry(w * 2 - 3, 2), new T.MeshBasicMaterial({ map: sign, side: T.DoubleSide }), g, 0, 11.2, 0.65, false);
    // the white start line itself
    const line = M.canvasTexture(256, 32, (x) => { for (let a = 0; a < 32; a++) for (let b = 0; b < 4; b++) { x.fillStyle = (a + b) % 2 ? '#101010' : '#f4f4f4'; x.fillRect(a * 8, b * 8, 8, 8); } });
    line.colorSpace = T.SRGBColorSpace;
    const lm = mesh(new T.PlaneGeometry(track.halfWidth * 2, 2.4), new T.MeshBasicMaterial({ map: line, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }), g, 0, 0.05, 0, false);
    lm.rotation.x = -Math.PI / 2;
    // a marshal's pole with a big chequered flag that the race waves
    const pole = mesh(new T.CylinderGeometry(0.09, 0.09, 6, 8), steel, g, -w - 1.8, 3, 1.4, false);
    const fg = new T.PlaneGeometry(3.2, 2.1, 16, 8); fg.translate(1.6, 0, 0);
    const ft = M.canvasTexture(128, 84, (x) => { for (let a = 0; a < 8; a++) for (let b = 0; b < 5; b++) { x.fillStyle = (a + b) % 2 ? '#111' : '#fafafa'; x.fillRect(a * 16, b * 16.8, 16, 16.8); } });
    ft.colorSpace = T.SRGBColorSpace;
    const flag = mesh(fg, new T.MeshStandardMaterial({ map: ft, side: T.DoubleSide, roughness: 0.8 }), g, -w - 1.8, 5.0, 1.4, false);
    flag.rotation.y = Math.PI; flag.userData.base = Float32Array.from(fg.attributes.position.array);
    track.flagMesh = flag;
  }

  // ---------- one builder per theme ----------
  const RECIPES = {
    stadium(root, track) {
      broadleaf(root, track, 150, 6, 90);
      rocks(root, track, 24, 8, 60, std(0x8d8a80, 0.95, 0, { flatShading: true }), 1.4);
      // grand stands on the start straight
      const concrete = wrap(std(0xa6a8aa, 0.9, 0), 'concrete', 6), palette = [0xd7392f, 0x2d62c9, 0xf2f2f2, 0xffc629];
      for (const s of [-1, 1]) for (let tier = 0; tier < 5; tier++) {
        const rows = 80, off = track.halfWidth + track.shoulder + 4 + tier * 2.6, hh = 1.6 + tier * 1.6;
        const list = [];
        for (let k = -34; k < 34; k++) { const i = (k + track.N) % track.N, lat = s * off; list.push({ x: track.px[i] - track.tz[i] * lat, z: track.pz[i] + track.tx[i] * lat, y: track.y[i], yaw: Math.atan2(track.tx[i], track.tz[i]) }); }
        many(root, new T.BoxGeometry(2.6, hh, 3.4), concrete, list.length, (i, d) => { const p = list[i]; d.position.set(p.x, p.y + hh / 2, p.z); d.rotation.y = p.yaw; });
        many(root, new T.BoxGeometry(1.0, 0.8, 1.2), std(0xffffff, 0.65), list.length * 2, (i, d) => {
          const p = list[i >> 1], o = (i % 2 ? 0.7 : -0.7); d.position.set(p.x + Math.cos(p.yaw) * o, p.y + hh + 0.4, p.z - Math.sin(p.yaw) * o); d.rotation.y = p.yaw; return pick(palette);
        });
      }
      backdrop(root, track, 14, S.peak(5, '#6b7d5a', '#c8d8c0', 0.2), std(0xffffff, 1, 0, { vertexColors: true, flatShading: true }), 260, 340, 70, 140, [180, 280]);
    },
    desert(root, track) {
      cacti(root, track, 130);
      const sand = wrap(std(0x8c4a2c, 1, 0, { flatShading: true }), 'sandstone', 4);
      rocks(root, track, 70, 4, 80, sand, 2.2);
      const mesaMat = wrap(std(0xffffff, 0.95, 0, { vertexColors: true, flatShading: true }), 'sandstone', 22);
      for (let k = 0; k < 2; k++) {
        const list = spots(track, 16, 40 + k * 40, 140 + k * 60);
        many(root, S.mesa(5 + k * 8, ['#8f432a', '#ab5c35', '#7a3624', '#b87248', '#9a4c2c']), mesaMat, list.length, place(list, (p, d) => {
          const h = 18 + p.s * 34; d.position.y += h / 2 - 2; d.scale.set(14 + p.s * 18, h, 14 + (1 - p.s) * 16); d.rotation.y = p.s * 6; return pick([0xffffff, 0xe8d0c0, 0xd8b8a0]);
        }));
      }
      const dune = wrap(std(G.Land.tone('sand', [1.08, 0.8, 0.52]), 1, 0), 'sand', 7), dl = spots(track, 30, 30, 160);
      many(root, new T.SphereGeometry(1, 30, 14), dune, dl.length, place(dl, (p, d) => { d.position.y -= 0.6; d.scale.set(14 + p.s * 14, 2 + p.s * 5, 18 + p.s * 14); d.rotation.y = p.s * 5; }));
      backdrop(root, track, 12, S.mesa(9, ['#7a3624', '#a85a35', '#8f432a']), mesaMat, 230, 320, 50, 90, [120, 200]);
      // oil derricks and signs
      const steel = std(0x4a4f56, 0.6, 0.6), dl2 = spots(track, 6, 25, 70);
      many(root, new T.ConeGeometry(2.2, 14, 4), steel, dl2.length, place(dl2, (p, d) => { d.position.y += 7; d.rotation.y = 0.78; }));
    },
    arctic(root, track) {
      pines(root, track, 170, 6, 110, true);
      const ice = std(0xa8d8f0, 0.1, 0.0, { flatShading: true, envMapIntensity: 1.5 });
      rocks(root, track, 80, 4, 90, ice, 2.4, [0xffffff, 0xcfeaff, 0x9fd0ee]);
      backdrop(root, track, 16, S.peak(11, '#7f93ad', '#f2f8ff', 0.3), std(0xffffff, 0.6, 0.05, { vertexColors: true, flatShading: true }), 260, 360, 90, 200, [180, 300]);
    },
    city(root, track) {
      towers(root, track, 120, 6, 70, 16, 80, [0x3a4470, 0x55406e, 0x2f4e6c, 0x5c4660]);
      towers(root, track, 70, 90, 200, 50, 130, [0x3a4470, 0x55406e, 0x2f4e6c]);
      lamps(root, track, 10, 0xffd48a, 8);
      // neon billboards
      const names = [['PULSE', '#e1147a'], ['ORBIT 9', '#0a6cff'], ['VOLT', '#7a2cff'], ['NIGHTFUEL', '#0b8f6a']];
      names.forEach(([text, bg], j) => {
        const list = spots(track, 8, 3, 26);
        many(root, new T.PlaneGeometry(14, 5), glow(0xffffff, 1.7, { map: G.banner(text, bg, '#fff') }), list.length, place(list, (p, d) => {
          d.position.y += 7 + j; const nr = track.near(p.x, p.z); d.rotation.y = nr ? Math.atan2(track.px[nr.i] - p.x, track.pz[nr.i] - p.z) : 0;
        }));
      });
    },
    industrial(root, track) {
      const metal = wrap(std(0xc6ccd0, 0.35, 0.75), 'corrugated', 6, { strength: 0.9 });
      const tl = spots(track, 22, 12, 80);
      many(root, new T.CylinderGeometry(1, 1, 1, 20), metal, tl.length, place(tl, (p, d) => { const h = 10 + p.s * 14, r = 6 + p.s * 4; d.position.y += h / 2; d.scale.set(r, h, r); return pick([0xffffff, 0xd8e0c8, 0xe8c8a8]); }));
      const box = wrap(std(0xffffff, 0.7, 0.3), 'corrugated', 3.2, { strength: 0.9 }), cl = spots(track, 90, 4, 60);
      many(root, new T.BoxGeometry(2.8, 2.7, 6.4), box, cl.length, place(cl, (p, d, i) => { d.position.y += 1.35 + (i % 4 === 0 ? 2.7 : 0); d.rotation.y = p.s * 3; return pick([0xc8402c, 0x2c6fb0, 0xe0a21c, 0x3c8a58, 0x8b8f96]); }));
      const rust = wrap(std(0x9a5231, 0.8, 0.3), 'granite', 6, { strength: 0.6 }), sl = spots(track, 10, 30, 110);
      many(root, new T.CylinderGeometry(2.6, 3.6, 1, 14), rust, sl.length, place(sl, (p, d) => { const h = 40 + p.s * 30; d.position.y += h / 2; d.scale.y = h; }));
      many(root, G.Surfaces.rock(1, 15), std(0xd6d4c8, 1, 0, { transparent: true, opacity: 0.34, depthWrite: false }), sl.length * 5, (i, d) => {
        const p = sl[i % sl.length], k = (i / sl.length) | 0, h = 40 + p.s * 30; d.position.set(p.x + k * 3.5, p.y + h + 3 + k * 4.5, p.z - k * 1.5); d.scale.setScalar(3 + k * 1.4);
      });
      const yellow = std(0xf2b51c, 0.5, 0.4), cr = spots(track, 8, 20, 50);
      cr.forEach(p => { mesh(new T.BoxGeometry(1.4, 34, 1.4), yellow, root, p.x, p.y + 17, p.z, false); mesh(new T.BoxGeometry(18, 1, 1), yellow, root, p.x + 7, p.y + 33, p.z, false); });
      lamps(root, track, 12, 0xfff0c0, 9);
    },
    jungle(root, track) {
      palms(root, track, 150, 5, 80);
      broadleaf(root, track, 70, 6, 90, [0x246b30, 0x338540, 0x1f5a2c]);
      const stone = wrap(std(0x7e7960, 1), 'mossrock', 7), moss = wrap(std(0x45622a, 1), 'jungle', 3);
      for (const p of spots(track, 3, 40, 80)) for (let k = 0; k < 5; k++) {
        const w = 32 - k * 6;
        mesh(new T.BoxGeometry(w, 4.4, w), stone, root, p.x, p.y + 2.2 + k * 4.4, p.z, false);
        mesh(new T.BoxGeometry(w + 0.4, 0.5, w + 0.4), moss, root, p.x, p.y + 4.4 + k * 4.4, p.z, false);
      }
      const cl = spots(track, 30, 7, 24);
      many(root, new T.CylinderGeometry(0.8, 0.95, 1, 8), stone, cl.length, place(cl, (p, d) => { const h = 2 + p.s * 6; d.position.y += h / 2; d.scale.y = h; }));
      const bl = spots(track, 120, 5, 50);
      many(root, S.roughen(new T.IcosahedronGeometry(1, 2), 0.7, 2.6, 4), std(0xffffff, 0.8, 0, { flatShading: true }), bl.length, place(bl, (p, d) => { d.position.y += 0.4; d.scale.set(1 + p.s * 2, 0.8 + p.s, 1 + p.s * 2); return pick([0x246b30, 0x338540, 0x4a9a38]); }));
      backdrop(root, track, 14, S.roughen(new T.IcosahedronGeometry(1, 3), 0.2, 1.4, 3), std(0x2a6a38, 1, 0, { flatShading: true }), 220, 320, 60, 120, [160, 260]);
    },
    volcano(root, track) {
      const rock = wrap(std(0x33241f, 0.92, 0, { flatShading: true }), 'basalt', 8, { strength: 0.8 });
      rocks(root, track, 110, 4, 90, rock, 2.6);
      const sp = spots(track, 44, 14, 110);
      many(root, S.roughen(new T.ConeGeometry(1, 1, 18, 10), 0.8, 3.4, 8, true), rock, sp.length, place(sp, (p, d) => { const h = 10 + p.s * 24; d.position.y += h / 2 - 1; d.scale.set(2.5 + p.s * 3, h, 2.5 + p.s * 3); d.rotation.y = p.s * 6; }));
      const lava = glow(0xff5a0a, 2.4), ll = spots(track, 30, 8, 60, true);
      many(root, new T.CircleGeometry(1, 28).rotateX(-Math.PI / 2), lava, ll.length, (i, d) => {
        const p = ll[i]; d.position.set(p.x, track.terrainHeight(p.x, p.z) + 0.08, p.z); d.scale.set(4 + p.s * 6, 1, 5 + p.s * 8); d.rotation.y = p.s * 5;
      });
      const glass = std(0x0b090c, 0.06, 0.4, { flatShading: true, envMapIntensity: 1.6 }), gl = spots(track, 80, 6, 70);
      many(root, new T.ConeGeometry(0.6, 1, 5), glass, gl.length, place(gl, (p, d) => { const h = 1.2 + p.s * 4; d.position.y += h / 2; d.scale.set(0.6 + p.s, h, 0.6 + p.s); }));
      const el = spots(track, 240, 4, 60, true);
      many(root, new T.OctahedronGeometry(0.13, 0), glow(0xffa030, 6), el.length, (i, d) => { const p = el[i]; d.position.set(p.x, track.terrainHeight(p.x, p.z) + 1 + p.s * 24, p.z); d.scale.y = 1 + p.s * 2; });
      backdrop(root, track, 8, S.roughen(lathe(), 0.2, 0.1, 12, true), rock, 240, 330, 90, 150, [200, 300]);
    },
    moon(root, track) {
      const dust = wrap(std(0x6c7078, 1, 0, { flatShading: true }), 'moon', 9);
      rocks(root, track, 120, 4, 90, dust, 1.8);
      const cl = spots(track, 34, 25, 130, true);
      many(root, S.roughen(K.lathe([[1.5, 0], [1.3, 0.16], [1.15, 0.28], [0.95, 0.24], [0.7, 0.02]], 40), 0.2, 3, 2, true), dust, cl.length, (i, d) => {
        const p = cl[i], r = 5 + p.s * 14; d.position.set(p.x, track.terrainHeight(p.x, p.z) + 0.05, p.z); d.scale.set(r, r * 0.8, r);
      });
      const white = std(0xe8edf5, 0.3, 0.5), dl = spots(track, 5, 25, 70);
      dl.forEach(p => { mesh(new T.SphereGeometry(9, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2), white, root, p.x, p.y, p.z, false); mesh(new T.TorusGeometry(9.1, 0.35, 8, 40).rotateX(Math.PI / 2), glow(0x35e0ff, 4), root, p.x, p.y + 0.4, p.z, false); });
      lamps(root, track, 14, 0x8ff0ff, 6);
      backdrop(root, track, 16, S.roughen(new T.ConeGeometry(1, 1, 40, 14), 0.5, 2.8, 19, true), dust, 260, 380, 40, 90, [130, 220]);
    },
    coast(root, track) {
      // open sea; the land is below it everywhere but under the road
      const sea = std(0x07586e, 0.18, 0.0, { envMapIntensity: 0.7 });
      const w = mesh(new T.PlaneGeometry(8000, 8000), sea, root, track.bounds.getCenter(new T.Vector3()).x, -2.4, track.bounds.getCenter(new T.Vector3()).z, false); w.rotation.x = -Math.PI / 2; w.receiveShadow = true;
      palms(root, track, 70, 3, 22);
      const stone = wrap(std(0x6a645a, 0.95, 0, { flatShading: true }), 'granite', 6), rl = spots(track, 60, 22, 200, true);
      many(root, S.rock(1, 19, 2), stone, rl.length, (i, d) => { const p = rl[i], k = 3 + p.s * 9; d.position.set(p.x, -2 + k * 0.3, p.z); d.scale.set(k, k * (1 + p.s), k); d.rotation.y = p.s * 5; });
      const bl = spots(track, 30, 6, 18);
      many(root, S.roughen(new T.IcosahedronGeometry(1, 2), 0.7, 2.6, 4), std(0xffffff, 0.8, 0, { flatShading: true }), bl.length, place(bl, (p, d) => { d.position.y += 0.3; d.scale.set(1 + p.s * 1.5, 0.8 + p.s, 1 + p.s * 1.5); return pick([0x4a8a3a, 0x5b9a40]); }));
      // two lighthouses
      const stripe = M.canvasTexture(8, 64, (x) => { for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#d62b25' : '#f4f4f4'; x.fillRect(0, i * 8, 8, 8); } });
      stripe.colorSpace = T.SRGBColorSpace;
      for (const p of spots(track, 2, 30, 60)) {
        mesh(new T.CylinderGeometry(2.4, 3.6, 30, 16), new T.MeshStandardMaterial({ map: stripe, roughness: 0.6 }), root, p.x, p.y + 15, p.z, false);
        mesh(new T.SphereGeometry(2.4, 14, 10), glow(0xfff2b0, 3), root, p.x, p.y + 32, p.z, false);
      }
      backdrop(root, track, 10, S.roughen(new T.IcosahedronGeometry(1, 3), 0.2, 1.4, 7), std(0x4f6a4c, 1, 0, { flatShading: true }), 420, 520, 50, 110, [200, 320]);
    },
    crystal(root, track) {
      const body = std(0xffffff, 0.12, 0.2, { emissive: 0xffffff, emissiveIntensity: 1.0, flatShading: true, envMapIntensity: 1.6 }), cl = spots(track, 60, 5, 90);
      many(root, new T.OctahedronGeometry(1, 0), body, cl.length * 3, (i, d) => {
        const p = cl[(i / 3) | 0], k = i % 3, h = (3 + p.s * 9) * (1 - k * 0.28);
        d.position.set(p.x + (k - 1) * 2.2, p.y + h * 0.9, p.z + (k === 1 ? 1.4 : -0.6)); d.scale.set(1.4 - k * 0.2, h, 1.4 - k * 0.2); d.rotation.set((k - 1) * 0.28, p.s * 4, (1 - k) * 0.22);
        return pick([0xc264ff, 0x6ad0ff, 0xff7ad0, 0x8a7aff]);
      });
      const mesa = wrap(std(0xffffff, 0.8, 0, { vertexColors: true, flatShading: true }), 'granite', 14), ml = spots(track, 14, 45, 150);
      many(root, S.mesa(7, ['#3b2a5a', '#4a3470', '#2a1c48', '#5a3f86']), mesa, ml.length, place(ml, (p, d) => { const h = 20 + p.s * 40; d.position.y += h / 2 - 2; d.scale.set(14 + p.s * 16, h, 14 + (1 - p.s) * 14); d.rotation.y = p.s * 6; }));
      const fl = spots(track, 24, 12, 90);
      many(root, S.rock(1, 5, 2), std(0x4a3a6a, 0.8, 0, { flatShading: true }), fl.length, place(fl, (p, d) => { d.position.y += 16 + p.s * 18; const k = 2 + p.s * 3; d.scale.set(k, k * 0.7, k); d.rotation.y = p.s * 5; }));
      rocks(root, track, 50, 4, 80, std(0x4a3a6a, 0.85, 0, { flatShading: true }), 1.8);
      backdrop(root, track, 12, S.mesa(3, ['#2a1c48', '#3b2a5a']), mesa, 240, 340, 70, 140, [140, 240]);
    }
  };

  // ---------- playful extras on every circuit: rainbow arches, balloons, pennants, canyon walls at the jumps ----------
  const ROCK = { stadium: 0x8a7a68, desert: 0xb5532a, arctic: 0xcfe4f4, city: 0x5a4a8a, industrial: 0x6a6f76, jungle: 0x4a7a44, volcano: 0x2a1a18, moon: 0x7a8092, coast: 0xc8a878, crystal: 0x6a3aa8 };
  function fun(root, track, themeName) {
    const N = track.N, ds = track.ds, dir = i => ({ x: track.tx[i % N], z: track.tz[i % N] });
    const free = i => !(track.flags[((i % N) + N) % N] & (1 | 2 | 16)) ;
    // rainbow arches over the road
    const cols = [0xff3b5c, 0xff9a2e, 0xffe23a, 0x3be07a, 0x36b8ff, 0x8a5cff];
    const gapAt = i => track.gaps.some(g => { let d = i - g.a; if (d < -N / 2) d += N; if (d > N / 2) d -= N; return d > -60 && d < (g.b - g.a) + 40; });
    let made = 0;
    for (let k = 1; k <= 7; k++) {
      const i = Math.round(k / 7 * N) % N + 11;
      if (!free(i) || gapAt(i) || (i < 40 || i > N - 30)) continue;
      const R = track.wAt(i) + 3.5, g = new T.Group();
      g.position.set(track.px[i], track.y[i], track.pz[i]); g.rotation.y = Math.atan2(-track.tx[i], -track.tz[i]); root.add(g);
      cols.forEach((c, j) => { const m = new T.Mesh(new T.TorusGeometry(R - j * 0.95, 0.55, 8, 28, Math.PI), glow(c, 1.3)); g.add(m); });
      made++;
    }
    // pennant posts along the edges
    const posts = [], gold = [0xff3b5c, 0xffe23a, 0x36b8ff, 0x3be07a, 0xff9a2e];
    for (let i = 8; i < N - 8; i += 30) { if (!free(i) || gapAt(i)) continue; for (const sd of [-1, 1]) { const lat = sd * (track.wAt(i) + track.shoulder * 0.45 + 0.8), p = track.point(i, lat); posts.push({ x: p.x, y: track.y[i], z: p.z, sd, i }); } }
    many(root, new T.CylinderGeometry(0.1, 0.14, 5.2, 6), std(0xeef2f8, 0.5), posts.length, (i, d) => { const q = posts[i]; d.position.set(q.x, q.y + 2.6, q.z); });
    const flag = new T.ConeGeometry(0.9, 2.4, 3); flag.rotateZ(-Math.PI / 2); flag.translate(1.1, 0, 0);
    many(root, flag, std(0xffffff, 0.6, 0, { side: T.DoubleSide }), posts.length, (i, d) => { const q = posts[i], t = dir(q.i); d.position.set(q.x, q.y + 4.7, q.z); d.rotation.y = Math.atan2(-t.x, -t.z) + (q.sd > 0 ? 0 : Math.PI); return pick(gold); });
    // balloons floating beside the road
    const ls = spots(track, 46, 6, 55, false), bc = [0xff3b5c, 0xffe23a, 0x36b8ff, 0x3be07a, 0xff9a2e, 0xc264ff, 0xff7ad0];
    many(root, new T.SphereGeometry(1.5, 14, 10), std(0xffffff, 0.25, 0.1, { emissive: 0x222222 }), ls.length * 3, (i, d) => {
      const p = ls[(i / 3) | 0], k = i % 3;
      d.position.set(p.x + (k - 1) * 2.1, p.y + 9 + p.s * 12 + k * 1.4, p.z + (k === 1 ? 1.6 : 0)); d.scale.set(1, 1.22, 1);
      return pick(bc);
    });
    many(root, new T.CylinderGeometry(0.04, 0.04, 9, 3), std(0xffffff, 0.7), ls.length, (i, d) => { const p = ls[i]; d.position.set(p.x, p.y + 4.5, p.z); });
    // canyon walls and a JUMP banner at every cliff jump
    const rock = std(ROCK[themeName] || 0x8a7a68, 0.9, 0, { flatShading: true });
    track.gaps.forEach((g, gi) => {
      const mid = Math.round((g.a + g.b) / 2) % N, len = (g.b - g.a) * ds;
      for (const sd of [-1, 1]) for (let k = 0; k < 4; k++) {
        const i = (g.a - 14 + Math.round(k / 3 * (g.b - g.a + 28))) % N, lat = sd * (track.wAt(i) + 18 + rnd() * 8), p = track.point(i, lat), h = 26 + rnd() * 20;
        const m = mesh(S.rock(1, 21 + gi * 3 + k, 2), rock, root, p.x, track.y[i] + h * 0.18 - 4, p.z, false);
        m.scale.set(15 + rnd() * 6, h, 15 + rnd() * 6); m.rotation.y = rnd() * 6;
      }
      const i = (g.a - g.ramp - 4 + N) % N, g2 = new T.Group();
      g2.position.set(track.px[i], track.y[i], track.pz[i]); g2.rotation.y = Math.atan2(-track.tx[i], -track.tz[i]); root.add(g2);
      const w = track.wAt(i) + 3, steel = std(0xf2f4f8, 0.4, 0.6);
      for (const sd of [-1, 1]) mesh(new T.BoxGeometry(1, 9, 1), steel, g2, sd * w, 4.5, 0, false);
      const sign = G.banner('JUMP!  GLIDE!', '#ff3b8a', '#fff');
      mesh(new T.PlaneGeometry(w * 2 + 1, 3), new T.MeshBasicMaterial({ map: sign, side: T.DoubleSide }), g2, 0, 8.6, 0, false);
    });
  }
  function lathe() { return K.lathe([[70, 0], [54, 11], [38, 26], [25, 44], [15, 62], [11, 62], [10, 56]], 40); }

  // highways: concrete barriers, overhead signs and city blocks instead of kerbs, chevrons and a start gantry
  function highway(root, track) {
    const N = track.N, edge = track.halfWidth + 1.2, list = [];
    for (let i = 0; i < N; i += 2) for (const sd of [-1, 1]) {
      const lat = sd * edge; list.push({ x: track.px[i] - track.tz[i] * lat, z: track.pz[i] + track.tx[i] * lat, y: track.y[i], yaw: Math.atan2(track.tx[i], track.tz[i]) });
    }
    const wallGeo = new T.BoxGeometry(0.55, 1.05, track.ds * 2.05); wallGeo.translate(0, 0.52, 0);
    many(root, wallGeo, std(0xb4b6ba, 0.85, 0), list.length, place(list, (p, d) => { d.rotation.y = p.yaw; }));
    // overhead direction signs
    const sign = M.canvasTexture(512, 128, (x) => {
      x.fillStyle = '#0f6a3a'; x.fillRect(0, 0, 512, 128); x.strokeStyle = '#fff'; x.lineWidth = 5; x.strokeRect(6, 6, 500, 116);
      x.fillStyle = '#fff'; x.font = 'bold 46px Saira, Arial, sans-serif'; x.fillText('CITY CENTRE', 30, 62); x.font = 'bold 34px Saira, Arial, sans-serif'; x.fillText('HARBOUR  2 km   \u2191', 30, 108);
    });
    sign.colorSpace = T.SRGBColorSpace;
    const steel = std(0x8a9098, 0.4, 0.8), signMat = std(0xffffff, 0.6, 0, { map: sign, emissive: 0xffffff, emissiveMap: sign, emissiveIntensity: 0.35 });
    for (let i = 60; i < N - 60; i += Math.round(700 / track.ds)) {
      const g = new T.Group(); g.position.set(track.px[i], track.y[i], track.pz[i]); g.rotation.y = Math.atan2(track.tx[i], track.tz[i]); root.add(g);
      for (const sd of [-1, 1]) mesh(new T.BoxGeometry(0.35, 7.2, 0.35), steel, g, sd * (edge + 0.6), 3.6, 0, false);
      mesh(new T.BoxGeometry(edge * 2 + 1.4, 0.3, 0.3), steel, g, 0, 7.1, 0, false);
      const b = mesh(new T.PlaneGeometry(9, 2.25), signMat, g, track.halfWidth * 0.4, 5.9, -0.2, false); b.rotation.y = Math.PI;
    }
    towers(root, track, 70, 22, 70, 30, 150, [0x9aa6bc, 0x7f8aa2, 0xb8c2d4, 0x6c768c]);
    lamps(root, track, Math.round(40 / track.ds), 0xffd9a0, 9);
  }

  G.buildRaceScenery = function (root, track, themeName) {
    G.Themes.seed(101 + track.N);
    const group = new T.Group(); root.add(group);
    if (track.def.highway) { (RECIPES[themeName] || RECIPES.stadium)(group, track); highway(group, track); return group; }
    (RECIPES[themeName === 'arctic' ? 'arctic' : themeName] || RECIPES.stadium)(group, track);
    chevrons(group, track);
    gantry(group, track, G.Themes[themeName]);
    fun(group, track, themeName);
    return group;
  };
})(globalThis.G);
