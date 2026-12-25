// The landmarks of Doha and Lusail, built from simple shapes at their real size.
// build(root) adds them to the world and returns what the car can hit: circles {x,z,r} and boxes {x,z,hx,hz,c,s}.
(function (G) {
  const T = THREE;
  const tex = (w, h, draw) => { const t = G.Models.canvasTexture(w, h, draw); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; t.colorSpace = T.SRGBColorSpace; return t; };
  let lit = [];            // materials that glow after dark, with their night strength
  const glow = (m, night) => { lit.push([m, night]); return m; };

  // ---------- facade pictures ----------
  function textures() {
    if (textures.c) return textures.c;
    const grid = (bg, line, win, lw, cols, rows, onP) => tex(256, 256, x => {
      x.fillStyle = bg; x.fillRect(0, 0, 256, 256);
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const on = Math.random() < onP; x.fillStyle = on ? win : line; x.fillRect(c * 256 / cols + lw, r * 256 / rows + lw, 256 / cols - lw * 2, 256 / rows - lw * 2); }
    });
    const c = textures.c = {
      glass: grid('#1b2533', '#26344a', '#ffe1a8', 3, 8, 8, 0.4),
      blue: grid('#123048', '#1d4a6a', '#cfe6ff', 2, 10, 12, 0.35),
      // Doha Tower: a lattice of crossing diagonals over glass
      lattice: tex(256, 256, x => { x.fillStyle = '#18283a'; x.fillRect(0, 0, 256, 256); x.strokeStyle = '#c8ccd0'; x.lineWidth = 7; for (let k = -256; k < 512; k += 32) { x.beginPath(); x.moveTo(k, 0); x.lineTo(k + 256, 256); x.stroke(); x.beginPath(); x.moveTo(k, 256); x.lineTo(k + 256, 0); x.stroke(); } }),
      // Lusail Towers: vertical aluminium fins
      fins: tex(256, 256, x => { x.fillStyle = '#25303c'; x.fillRect(0, 0, 256, 256); for (let k = 0; k < 256; k += 16) { x.fillStyle = '#c9d0d6'; x.fillRect(k, 0, 6, 256); } for (let r = 0; r < 256; r += 32) { x.fillStyle = '#ffe6b8'; for (let k = 6; k < 256; k += 16) if (Math.random() < 0.3) x.fillRect(k + 1, r + 4, 8, 20); } }),
      // Lusail Stadium: a golden skin of triangles
      gold: tex(256, 256, x => { x.fillStyle = '#b48a2c'; x.fillRect(0, 0, 256, 256); x.strokeStyle = '#f0d27a'; x.lineWidth = 3; for (let r = 0; r < 256; r += 32) for (let k = -32; k < 288; k += 32) { x.beginPath(); x.moveTo(k + (r / 32 % 2) * 16, r); x.lineTo(k + 16 + (r / 32 % 2) * 16, r + 32); x.lineTo(k - 16 + (r / 32 % 2) * 16, r + 32); x.closePath(); x.stroke(); } }),
      // stone: arcades and small windows
      arcade: tex(256, 128, x => { x.fillStyle = '#d8c39a'; x.fillRect(0, 0, 256, 128); x.fillStyle = '#6a4a2a'; for (let k = 8; k < 256; k += 32) { x.beginPath(); x.moveTo(k, 120); x.lineTo(k, 70); x.arc(k + 10, 70, 10, Math.PI, 0); x.lineTo(k + 20, 120); x.fill(); x.fillRect(k + 4, 20, 12, 22); } }),
      cream: tex(256, 128, x => { x.fillStyle = '#efe4cc'; x.fillRect(0, 0, 256, 128); x.fillStyle = '#8a7a5a'; for (let k = 6; k < 256; k += 24) for (const y of [14, 54, 94]) { x.fillRect(k, y, 12, 26); } x.fillStyle = '#d4c6a6'; x.fillRect(0, 44, 256, 4); x.fillRect(0, 84, 256, 4); }),
      mud: tex(128, 128, x => { x.fillStyle = '#b48c5c'; x.fillRect(0, 0, 128, 128); x.fillStyle = '#4a3420'; for (let k = 10; k < 128; k += 40) x.fillRect(k, 60, 14, 26); x.fillStyle = '#9a7448'; for (let k = 0; k < 128; k += 12) x.fillRect(k, 4, 6, 6); })
    };
    return c;
  }
  const std = (o) => new T.MeshStandardMaterial(o);
  const facade = (map, rep, opts) => { const m = map.clone(); m.needsUpdate = true; if (rep) m.repeat.set(rep[0], rep[1]); return std(Object.assign({ map: m, roughness: 0.3, metalness: 0.45, emissive: 0xffffff, emissiveMap: m, emissiveIntensity: 1 }, opts || {})); };

  // a lathe: a shape spun round the vertical axis; profile [[radius, height], ...]
  const lathe = (profile, seg) => new T.LatheGeometry(profile.map(([r, y]) => new T.Vector2(r, y)), seg || 32);
  function add(g, geo, mat, x, y, z) { const m = new T.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); g.add(m); return m; }

  // ---------- the buildings ----------
  const B = {
    torch(g, l, tx) {   // Aspire Tower: a slim concrete shaft carrying the torch cup and the flame mast
      const conc = std({ color: 0xc9ccd2, roughness: 0.6, metalness: 0.2 });
      const glassM = facade(tx.blue, [6, 20]); glow(glassM, 1.1);
      add(g, lathe([[0, 0], [19, 0], [17, 30], [14, 90], [12.5, 200], [12, 228], [0, 228]], 28), glassM);
      add(g, lathe([[0, 226], [13, 226], [24, 238], [27, 252], [22, 262], [0, 262]], 28), conc);       // the cup
      const flame = glow(std({ color: 0x331000, emissive: 0xff7a1a, emissiveIntensity: 0.6, roughness: 0.6 }), 4.5);
      add(g, lathe([[0, 262], [9, 262], [7, 276], [3, 290], [0, 300]], 16), flame);
      add(g, new T.CylinderGeometry(0.6, 0.6, 40, 6), conc, 0, 290, 0);
      return [{ r: 20 }];
    },
    khalifa(g) {        // Khalifa International Stadium: an oval bowl under its great arch
      const white = std({ color: 0xe9ecf0, roughness: 0.5, metalness: 0.2 }), seats = std({ color: 0x7a1a32, roughness: 0.8 });
      const bowl = add(g, new T.CylinderGeometry(118, 112, 30, 48, 1, true), white, 0, 15, 0); bowl.scale.z = 0.78; bowl.material = white.clone(); bowl.material.side = T.DoubleSide;
      const tier = add(g, new T.CylinderGeometry(108, 62, 28, 40, 1, true), seats, 0, 14, 0); tier.scale.z = 0.78; tier.material.side = T.DoubleSide;
      add(g, new T.CylinderGeometry(62, 62, 0.3, 32), std({ color: 0x2f7a32, roughness: 0.9 }), 0, 0.3, 0).scale.z = 0.7;
      const roof = add(g, new T.TorusGeometry(108, 6, 6, 48), white, 0, 31, 0); roof.rotation.x = Math.PI / 2; roof.scale.y = 0.78;
      for (const s of [-1, 1]) { const arch = add(g, new T.TorusGeometry(150, 3.2, 8, 40, Math.PI), std({ color: 0xf4f6f8, roughness: 0.35, metalness: 0.6 }), 0, 0, s * 28); arch.rotation.z = 0; }
      const fl = glow(std({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.2 }), 3);
      for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; add(g, new T.BoxGeometry(8, 2, 2), fl, Math.cos(a) * 112, 33, Math.sin(a) * 88); }
      return [{ r: 118 }];
    },
    villaggio(g, l, tx) {   // Villaggio: a long Venetian street of a mall with a bell tower at the door
      const wall = facade(tx.arcade, [l.w / 30, 1], { roughness: 0.85, metalness: 0 }); glow(wall, 0.5);
      add(g, new T.BoxGeometry(l.w, 22, l.d), [wall, wall, std({ color: 0xa4553a, roughness: 0.9 }), wall, wall, wall], 0, 11, 0);
      for (let k = -3; k <= 3; k++) add(g, new T.ConeGeometry(14, 10, 4), std({ color: 0x9c4a30, roughness: 0.9 }), k * 70, 27, 0).rotation.y = Math.PI / 4;
      const tower = std({ color: 0xc97c52, roughness: 0.85 });
      add(g, new T.BoxGeometry(12, 52, 12), tower, -l.w / 2 + 40, 26, l.d / 2 + 14);
      add(g, new T.ConeGeometry(9.5, 14, 4), std({ color: 0x5a6a5a, roughness: 0.7 }), -l.w / 2 + 40, 59, l.d / 2 + 14).rotation.y = Math.PI / 4;
      return [{ hx: l.w / 2, hz: l.d / 2 }, { x: -l.w / 2 + 40, z: l.d / 2 + 14, r: 9 }];
    },
    hyatt(g, l, tx) {
      const wall = facade(tx.cream, [l.w / 25, 1.2], { roughness: 0.85, metalness: 0 }); glow(wall, 0.5);
      add(g, new T.BoxGeometry(l.w, 16, l.d), wall, 0, 8, 0);
      add(g, new T.BoxGeometry(60, 26, 40), std({ color: 0x3a6ea8, roughness: 0.2, metalness: 0.6 }), 0, 13, l.d / 2);
      return [{ hx: l.w / 2, hz: l.d / 2 + 20 }];
    },
    vendome(g, l, tx) {     // Place Vendôme: Parisian stone, slate mansard roofs, a dome, and the canal with the fountain
      const stone = facade(tx.cream, [l.w / 22, 1.6], { roughness: 0.8, metalness: 0 }); glow(stone, 0.7);
      const slate = std({ color: 0x3e4a5a, roughness: 0.55, metalness: 0.3 });
      add(g, new T.BoxGeometry(l.w, 28, l.d), stone, 0, 14, 0);
      const roof = add(g, new T.CylinderGeometry(l.d / 2 - 14, l.d / 2, 12, 4, 1), slate, 0, 34, 0); roof.rotation.y = Math.PI / 4; roof.scale.set(l.w / l.d * 1.0, 1, 1);
      for (const s of [-1, 1]) { add(g, new T.BoxGeometry(70, 40, l.d + 10), stone, s * (l.w / 2 - 35), 20, 0); const p = add(g, new T.CylinderGeometry(22, 42, 16, 4), slate, s * (l.w / 2 - 35), 48, 0); p.rotation.y = Math.PI / 4; }
      add(g, new T.CylinderGeometry(30, 30, 18, 24), stone, 0, 46, 0);
      add(g, new T.SphereGeometry(30, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), std({ color: 0x5c7c8a, roughness: 0.35, metalness: 0.6 }), 0, 55, 0);
      add(g, new T.CylinderGeometry(2, 4, 14, 8), std({ color: 0xd8b45a, metalness: 0.9, roughness: 0.3 }), 0, 92, 0);
      // the canal in front, with the jets of the fountain
      const water = std({ color: 0x1a6a8a, roughness: 0.05, metalness: 0.3 });
      add(g, new T.BoxGeometry(l.w * 0.7, 0.4, 24), water, 0, 0.1, -l.d / 2 - 40);
      const jet = glow(std({ color: 0xffffff, emissive: 0x9ad8ff, emissiveIntensity: 0.4, transparent: true, opacity: 0.55 }), 2.5);
      for (let k = -8; k <= 8; k++) add(g, new T.CylinderGeometry(0.5, 1.4, 8 + (8 - Math.abs(k)) * 1.5, 8), jet, k * 22, 5, -l.d / 2 - 40);
      return [{ hx: l.w / 2, hz: l.d / 2 + 6 }, { z: -l.d / 2 - 40, hx: l.w * 0.35, hz: 12 }];
    },
    lusailtowers(g, l, tx) {   // four oval towers, each turning a quarter round as it rises
      const fins = facade(tx.fins, [4, 30], { roughness: 0.35, metalness: 0.7 }); glow(fins, 1);
      const out = [];
      (l.towers || [[-80, -80, 301], [80, -80, 301], [-80, 80, 216], [80, 80, 216]]).forEach(([x, z, h]) => {
        const a = h > 250 ? 30 : 25, b = h > 250 ? 20 : 16, n = 30, seg = 32, pos = [], uv = [], idx = [];
        for (let i = 0; i <= n; i++) {
          const y = h * i / n, tw = (i / n) * Math.PI / 2, taper = 1 - 0.12 * Math.pow(i / n, 2);
          for (let k = 0; k <= seg; k++) { const t = k / seg * Math.PI * 2, px = Math.cos(t) * a * taper, pz = Math.sin(t) * b * taper; pos.push(px * Math.cos(tw) - pz * Math.sin(tw), y, px * Math.sin(tw) + pz * Math.cos(tw)); uv.push(k / seg, i / n); }
        }
        for (let i = 0; i < n; i++) for (let k = 0; k < seg; k++) { const p = i * (seg + 1) + k, q = p + seg + 1; idx.push(p, q, p + 1, p + 1, q, q + 1); }
        const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
        add(g, geo, fins, x, 0, z);
        const cap = add(g, new T.CircleGeometry(1, 32), std({ color: 0x9aa4ae, roughness: 0.5 }), x, h, z); cap.rotation.x = -Math.PI / 2; cap.scale.set(a * 0.88, b * 0.88, 1); cap.rotation.z = Math.PI / 2;
        out.push({ x, z, r: a });
      });
      return out;
    },
    katara(g, l, tx) {     // Katara Towers: a crescent standing on a podium, open at the top
      const glassM = facade(tx.glass, [30, 12], { color: 0xd8c08a, metalness: 0.7, roughness: 0.25 }); glow(glassM, 1.2);
      const R1 = 106, R0 = 76, gap = 0.26, sh = new T.Shape();
      const a0 = Math.PI / 2 + gap, a1 = Math.PI / 2 - gap + Math.PI * 2;
      sh.absarc(0, 0, R1, a0, a1, false); sh.absarc(0, 0, R0, a1, a0, true);
      const geo = new T.ExtrudeGeometry(sh, { depth: 32, bevelEnabled: false, curveSegments: 48 }); geo.translate(0, 0, -16);
      const pos = geo.attributes.position, uv = geo.attributes.uv; for (let i = 0; i < pos.count; i++) uv.setXY(i, (Math.atan2(pos.getY(i), pos.getX(i)) + Math.PI) / (Math.PI * 2), pos.getZ(i) / 32);
      const m = add(g, geo, glassM, 0, 108, 0); m.rotation.y = Math.PI / 2;
      add(g, new T.BoxGeometry(60, 12, 250), std({ color: 0xcdb98e, roughness: 0.7 }), 0, 6, 0);
      return [{ hx: 30, hz: 125 }];
    },
    lusailstadium(g, l, tx) {   // Lusail Stadium: a golden bowl with an open roof
      const gold = facade(tx.gold, [24, 3], { roughness: 0.35, metalness: 0.85, color: 0xffe0a0 }); glow(gold, 0.6);
      const shell = add(g, lathe([[150, 0], [160, 18], [166, 40], [162, 58], [120, 62]], 64), gold); shell.material.side = T.DoubleSide;
      add(g, lathe([[60, 0.3], [150, 40]], 48), std({ color: 0x8a1a2a, roughness: 0.8, side: T.DoubleSide }));
      const pitch = add(g, new T.CircleGeometry(60, 32), std({ color: 0x2f7a32, roughness: 0.9 }), 0, 0.3, 0); pitch.rotation.x = -Math.PI / 2; pitch.scale.y = 1.4;
      return [{ r: 166 }];
    },
    dohatower(g, l, tx) {      // Doha Tower: a round tower wrapped in lattice, a domed top and a needle
      const lat = facade(tx.lattice, [10, 26], { roughness: 0.4, metalness: 0.6 }); lat.emissive.set(0x6aa8ff); glow(lat, 1.4);
      add(g, new T.CylinderGeometry(23, 25, 210, 40), lat, 0, 105, 0);
      add(g, new T.SphereGeometry(23, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), std({ color: 0x9aa8b8, roughness: 0.3, metalness: 0.7 }), 0, 210, 0);
      add(g, new T.CylinderGeometry(0.5, 1.6, 28, 8), std({ color: 0xc0c8d0, metalness: 0.9, roughness: 0.3 }), 0, 244, 0);
      return [{ r: 25 }];
    },
    tornado(g, l, tx) {        // Tornado Tower: a waisted hyperboloid that glows at night
      const m = facade(tx.blue, [12, 30], { color: 0x9ac8ff }); m.emissive.set(0x8a6aff); glow(m, 1.8);
      const prof = []; for (let i = 0; i <= 20; i++) { const y = 195 * i / 20, u = (y - 110) / 70; prof.push([19 * Math.sqrt(1 + u * u) * 0.86, y]); }
      prof.push([0, 195]); add(g, lathe([[0, 0]].concat(prof), 40), m);
      return [{ r: 26 }];
    },
    bidda(g, l, tx) {
      const m = facade(tx.glass, [5, 26]); glow(m, 1);
      add(g, new T.BoxGeometry(38, 190, 38), m, 0, 95, 0);
      add(g, new T.CylinderGeometry(0, 20, 22, 4), std({ color: 0x8a96a4, roughness: 0.4, metalness: 0.6 }), 0, 201, 0).rotation.y = Math.PI / 4;
      return [{ hx: 19, hz: 19 }];
    },
    palms(g, l, tx) {          // twin towers
      const m = facade(tx.blue, [6, 32]); glow(m, 1.1);
      for (const s of [-1, 1]) { add(g, new T.CylinderGeometry(20, 22, 230, 8), m, s * 40, 115, 0); add(g, new T.CylinderGeometry(0.4, 2, 30, 6), std({ color: 0xccd4dc, metalness: 0.8 }), s * 40, 245, 0); }
      return [{ x: -40, r: 22 }, { x: 40, r: 22 }];
    },
    sheraton(g, l, tx) {       // the pyramid at the tip of West Bay
      const m = facade(tx.blue, [10, 6], { color: 0xb8d0e0 }); glow(m, 0.9);
      add(g, new T.CylinderGeometry(26, 82, 48, 4, 1), m, 0, 24, 0).rotation.y = Math.PI / 4;
      return [{ hx: 58, hz: 58 }];
    },
    mia(g) {                   // Museum of Islamic Art: blocks stepping up to a faceted crown
      const st = std({ color: 0xece4d4, roughness: 0.7 });
      add(g, new T.BoxGeometry(80, 12, 80), st, 0, 6, 0);
      add(g, new T.BoxGeometry(56, 12, 56), st, 0, 18, 0);
      add(g, new T.BoxGeometry(40, 10, 40), st, 0, 29, 0).rotation.y = Math.PI / 4;
      add(g, new T.BoxGeometry(28, 10, 28), st, 0, 39, 0);
      add(g, new T.CylinderGeometry(6, 14, 10, 8), st, 0, 49, 0);
      const win = glow(std({ color: 0x223040, emissive: 0xffd9a0, emissiveIntensity: 0.1 }), 1.5); add(g, new T.BoxGeometry(14, 22, 1), win, 0, 22, -28.2);
      return [{ hx: 40, hz: 40 }];
    },
    souq(g, l, tx) {           // Souq Waqif: low mud-walled lanes and a minaret
      const mud = facade(tx.mud, [1, 1], { roughness: 0.95, metalness: 0 }); glow(mud, 0.6);
      const out = []; let s = 3; const r = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
      for (let i = -3; i <= 3; i++) for (let j = -2; j <= 2; j++) {
        if (r() < 0.25) continue;
        const w = 22 + r() * 12, d = 18 + r() * 10, h = 5 + r() * 6, x = i * 42, z = j * 40;
        const m = add(g, new T.BoxGeometry(w, h, d), mud, x, h / 2, z); m.material = mud; out.push({ x, z, hx: w / 2, hz: d / 2 });
      }
      add(g, new T.CylinderGeometry(3, 3.6, 34, 10), std({ color: 0xd6b88a, roughness: 0.9 }), 150, 17, -20); add(g, new T.ConeGeometry(3.4, 6, 10), std({ color: 0xc8a06a }), 150, 37, -20);
      out.push({ x: 150, z: -20, r: 4 });
      return out;
    },
    nmoq(g) {                  // National Museum: the desert rose, interlocking tilted discs
      const st = std({ color: 0xd9b991, roughness: 0.85, side: T.DoubleSide });
      let s = 9; const r = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
      for (let k = 0; k < 16; k++) { const R = 18 + r() * 26, m = add(g, new T.CylinderGeometry(R, R, 1.6, 24), st, (r() - 0.5) * 220, 6 + r() * 16, (r() - 0.5) * 120); m.rotation.set((r() - 0.5) * 1.8, r() * 3, (r() - 0.5) * 1.8); }
      return [{ hx: 120, hz: 70 }];
    },
    portoarabia(g, l, tx) {    // Porto Arabia: a ring of towers round a marina
      const m = facade(tx.cream, [3, 5], { roughness: 0.6, metalness: 0.1 }); glow(m, 0.8);
      const out = [];
      for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, x = Math.cos(a) * 230, z = Math.sin(a) * 230, h = 40 + (k % 3) * 14; const b = add(g, new T.BoxGeometry(34, h, 30), m, x, h / 2, z); b.rotation.y = -a; out.push({ x, z, r: 20 }); }
      const water = add(g, new T.CircleGeometry(170, 48), std({ color: 0x1a5a78, roughness: 0.06, metalness: 0.3 }), 0, 0.12, 0); water.rotation.x = -Math.PI / 2;
      out.push({ r: 168 });
      return out;
    }
  };

  // list: [{id, x, z, ...}] in world metres
  function build(root, list) {
    lit = [];
    const tx = textures(), cols = [], groups = [];
    for (const l of list) {
      const f = B[l.id]; if (!f) continue;
      const g = new T.Group(); g.position.set(l.x, 0, l.z); root.add(g); groups.push(g); g.userData.tall = ['torch', 'lusailtowers', 'katara', 'dohatower', 'tornado', 'bidda', 'palms', 'lusailstadium'].includes(l.id);
      for (const c of f(g, l, tx)) {
        const x = l.x + (c.x || 0), z = l.z + (c.z || 0);
        cols.push(c.r ? { x, z, r: c.r } : { x, z, hx: c.hx, hz: c.hz, c: 1, s: 0, box: true });
      }
    }
    return { cols, lit, groups };
  }
  G.DohaLandmarks = { build };
})(globalThis.G = globalThis.G || {});
