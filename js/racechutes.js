// Glider skins: the canopy that opens when a kart leaves a cliff ramp. Each has its own shape, pattern and sparkle.
(function (G) {
  const T = THREE, M = G.Models;
  const LIST = [
    { id: 'classic', name: 'Classic Chute', price: 0, shape: 'foil', trail: 0xffffff, note: 'Red and white panels' },
    { id: 'sunburst', name: 'Sunburst', price: 450, shape: 'dome', trail: 0xffc23a, note: 'A round canopy that glows at dawn' },
    { id: 'rainbow', name: 'Prism Foil', price: 750, shape: 'foil', trail: 0xff7ad0, note: 'Seven colours, leaves a spectrum trail' },
    { id: 'camo', name: 'Jungle Delta', price: 650, shape: 'delta', trail: 0x9ed64a, note: 'A hang glider in camouflage' },
    { id: 'neon', name: 'Neon Grid', price: 1300, shape: 'delta', trail: 0x35f0ff, note: 'Light lines that burn in the dark' },
    { id: 'galaxy', name: 'Galaxy Dome', price: 1600, shape: 'dome', trail: 0xb28cff, note: 'Stars drift across the fabric' },
    { id: 'dragon', name: 'Dragon Wings', price: 2400, shape: 'bat', trail: 0xff5a30, note: 'Leathery wings that shed embers' },
    { id: 'butterfly', name: 'Monarch Wings', price: 2800, shape: 'butterfly', trail: 0xffa030, note: 'Flaps while you glide' },
    { id: 'candy', name: 'Candy Swirl', price: 900, shape: 'dome', trail: 0xff8ad0, note: 'Pink and white swirls, sweet sparkles' },
    { id: 'ocean', name: 'Wave Rider', price: 1100, shape: 'foil', trail: 0x5ad8ff, note: 'Deep blue waves with white foam' },
    { id: 'pixel', name: 'Pixel Delta', price: 1900, shape: 'delta', trail: 0x7aff6a, note: 'Retro blocks in arcade colours' },
    { id: 'royal', name: 'Royal Gold', price: 3600, shape: 'foil', trail: 0xffe27a, note: 'Gold fabric with a golden shower' }
  ];
  const tex = (draw, w, h) => { const t = M.canvasTexture(w || 256, h || 128, draw); t.wrapS = t.wrapT = T.RepeatWrapping; return t; };
  const stars = (x, n, w, h, c) => { for (let i = 0; i < n; i++) { x.fillStyle = c || '#fff'; x.globalAlpha = 0.4 + Math.random() * 0.6; x.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2); } x.globalAlpha = 1; };

  const SKIN = {
    classic: () => ({ map: tex((x, w, h) => { for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#f4f4f4' : '#d62b25'; x.fillRect(i * w / 8, 0, w / 8, h); } x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(0, 0, w, 6); }), rough: 0.7 }),
    sunburst: () => ({ map: tex((x, w, h) => { for (let i = 0; i < 12; i++) { x.fillStyle = ['#ff7a1a', '#ffc23a', '#ff4a1a', '#ffe27a'][i % 4]; x.fillRect(i * w / 12, 0, w / 12, h); } }), emissive: 0xff8a2a, emissiveIntensity: 0.28, rough: 0.6 }),
    rainbow: () => ({ map: tex((x, w, h) => { const g = x.createLinearGradient(0, 0, w, 0); ['#ff3b5c', '#ff9a2e', '#ffe23a', '#3be07a', '#36b8ff', '#8a5cff', '#ff3b5c'].forEach((c, i, a) => g.addColorStop(i / (a.length - 1), c)); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(255,255,255,.16)'; for (let i = 0; i < 16; i++) x.fillRect(i * w / 16, 0, 2, h); }), emissive: 0xffffff, emissiveIntensity: 0.1, rough: 0.5 }),
    camo: () => ({ map: tex((x, w, h) => { x.fillStyle = '#4a5a2c'; x.fillRect(0, 0, w, h); for (let i = 0; i < 70; i++) { x.fillStyle = ['#2f3b1c', '#7a7a42', '#1f2814', '#5f6b36'][i % 4]; x.beginPath(); x.ellipse(Math.random() * w, Math.random() * h, 8 + Math.random() * 22, 5 + Math.random() * 12, Math.random() * 3, 0, 7); x.fill(); } }), rough: 0.85 }),
    neon: () => { const m = tex((x, w, h) => { x.fillStyle = '#05080f'; x.fillRect(0, 0, w, h); x.strokeStyle = '#35f0ff'; x.lineWidth = 3; for (let i = 0; i <= 8; i++) { x.beginPath(); x.moveTo(i * w / 8, 0); x.lineTo(i * w / 8, h); x.stroke(); } for (let j = 0; j <= 4; j++) { x.beginPath(); x.moveTo(0, j * h / 4); x.lineTo(w, j * h / 4); x.stroke(); } x.strokeStyle = '#ff3bd0'; x.lineWidth = 5; x.strokeRect(2, 2, w - 4, h - 4); }); return { map: m, emissiveMap: m, emissive: 0xffffff, emissiveIntensity: 1.6, rough: 0.4 }; },
    galaxy: () => { const m = tex((x, w, h) => { const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#1a0c4a'); g.addColorStop(0.5, '#5a2aa0'); g.addColorStop(1, '#0e1a5a'); x.fillStyle = g; x.fillRect(0, 0, w, h); for (let i = 0; i < 4; i++) { x.fillStyle = `rgba(255,120,220,.${2 + i})`; x.beginPath(); x.ellipse(Math.random() * w, Math.random() * h, 40, 18, Math.random() * 3, 0, 7); x.fill(); } stars(x, 160, w, h); }, 512, 256); return { map: m, emissive: 0x5a3aff, emissiveIntensity: 0.4, rough: 0.5 }; },
    dragon: () => ({ map: tex((x, w, h) => { const g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#3a0a0e'); g.addColorStop(1, '#a8231a'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.strokeStyle = 'rgba(255,170,90,.55)'; x.lineWidth = 2.4; for (let i = 0; i < 7; i++) { x.beginPath(); x.moveTo(w * 0.04, h * 0.5); x.quadraticCurveTo(w * (0.3 + i * 0.1), h * (0.1 + i * 0.13), w * (0.5 + i * 0.07), i * h / 6); x.stroke(); } }), emissive: 0xff3a10, emissiveIntensity: 0.2, rough: 0.55 }),
    butterfly: () => ({ map: tex((x, w, h) => { x.fillStyle = '#ff9a1c'; x.fillRect(0, 0, w, h); x.strokeStyle = '#1a0e08'; x.lineWidth = 6; for (let i = 0; i < 6; i++) { x.beginPath(); x.moveTo(w * 0.05, h * 0.5); x.lineTo(w * (0.5 + i * 0.1), h * i / 5); x.stroke(); } x.strokeRect(3, 3, w - 6, h - 6); x.fillStyle = '#fff'; for (let i = 0; i < 9; i++) { x.beginPath(); x.arc(w * (0.35 + (i % 3) * 0.2), h * (0.15 + Math.floor(i / 3) * 0.3), 5, 0, 7); x.fill(); } }), emissive: 0xff7a10, emissiveIntensity: 0.18, rough: 0.6 }),
    candy: () => ({ map: tex((x, w, h) => { for (let i = 0; i < 12; i++) { x.fillStyle = i % 2 ? '#ffffff' : '#ff6fb8'; x.beginPath(); x.moveTo(w / 2, h); x.lineTo(i * w / 12, 0); x.lineTo((i + 1) * w / 12, 0); x.fill(); } x.fillStyle = '#ffffff55'; x.fillRect(0, h * 0.45, w, 6); }), emissive: 0xff7ac0, emissiveIntensity: 0.18, rough: 0.5 }),
    ocean: () => ({ map: tex((x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#2fd0ff'); g.addColorStop(1, '#0a3a9a'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.strokeStyle = '#ffffffcc'; x.lineWidth = 4; for (let r = 0; r < 4; r++) { x.beginPath(); for (let i = 0; i <= w; i += 8) x.lineTo(i, h * (0.15 + r * 0.22) + Math.sin(i / 14 + r) * 7); x.stroke(); } }), emissive: 0x2a9aff, emissiveIntensity: 0.15, rough: 0.45 }),
    pixel: () => ({ map: tex((x, w, h) => { const c = ['#ff3b3b', '#ffd23a', '#3be07a', '#36b8ff', '#c25cff', '#ffffff']; const s = 16; for (let i = 0; i < w / s; i++) for (let j = 0; j < h / s; j++) { x.fillStyle = c[(i * 7 + j * 3 + (i ^ j)) % c.length]; x.fillRect(i * s, j * s, s, s); } }), emissive: 0xffffff, emissiveIntensity: 0.12, rough: 0.6 }),
    royal: () => ({ map: tex((x, w, h) => { x.fillStyle = '#d9a520'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff2b0'; for (let i = 0; i < 8; i++) { x.beginPath(); x.moveTo(i * w / 8 + w / 16, 6); x.lineTo(i * w / 8 + w / 8 - 8, h / 2); x.lineTo(i * w / 8 + w / 16, h - 6); x.lineTo(i * w / 8 + 8, h / 2); x.closePath(); x.fill(); } x.fillStyle = '#7a2a8a'; x.fillRect(0, 0, w, 7); x.fillRect(0, h - 7, w, 7); }), metal: 0.7, rough: 0.25, emissive: 0xffc23a, emissiveIntensity: 0.18 })
  };

  function material(id) {
    const s = SKIN[id]();
    return new T.MeshStandardMaterial({ map: s.map, emissiveMap: s.emissiveMap || null, emissive: s.emissive || 0x000000, emissiveIntensity: s.emissiveIntensity || 0, roughness: s.rough === undefined ? 0.7 : s.rough, metalness: s.metal || 0, side: T.DoubleSide });
  }

  // shapes: each returns meshes centred on (0,0,0) for a canopy that spans about 9 m
  function foil(mat) {
    const w = 10, d = 5.2, g = new T.PlaneGeometry(w, d, 28, 8); g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), u = x / (w / 2), v = z / (d / 2);
      p.setY(i, 1.7 * (1 - u * u) + 0.55 * (1 - v * v) - 0.35 * v);
      p.setZ(i, z * (1 - 0.1 * u * u));
    }
    g.computeVertexNormals();
    const top = new T.Mesh(g, mat); top.castShadow = true;
    return { meshes: [top], tips: [[-4.6, 0.2, 0.5], [4.6, 0.2, 0.5]], anchors: [[-3.4, 1.1, 2], [3.4, 1.1, 2], [-3.4, 1.1, -1.8], [3.4, 1.1, -1.8]] };
  }
  function dome(mat) {
    const g = new T.SphereGeometry(5, 32, 14, 0, Math.PI * 2, 0, Math.PI * 0.47); g.scale(1, 0.55, 1);
    const m = new T.Mesh(g, mat); m.castShadow = true;
    return { meshes: [m], tips: [[-4.6, 0.3, 0], [4.6, 0.3, 0]], anchors: [[-3.6, 0.3, 3], [3.6, 0.3, 3], [-3.6, 0.3, -3], [3.6, 0.3, -3]] };
  }
  function delta(mat) {
    const v = [0, 0.7, -5.2, -6, -0.5, 2.8, 0, 0.1, 1.6, 6, -0.5, 2.8, 0, 0.7, -5.2, 0, 0.1, 1.6], uv = [0.5, 0, 0, 1, 0.5, 0.8, 1, 1, 0.5, 0, 0.5, 0.8];
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute([0, 0.7, -5.2, -6, -0.5, 2.8, 0, 0.1, 1.6, 0, 0.7, -5.2, 0, 0.1, 1.6, 6, -0.5, 2.8], 3));
    g.setAttribute('uv', new T.Float32BufferAttribute([0.5, 0, 0, 1, 0.5, 0.8, 0.5, 0, 0.5, 0.8, 1, 1], 2)); g.computeVertexNormals();
    const m = new T.Mesh(g, mat); m.castShadow = true;
    const bar = new T.Mesh(new T.CylinderGeometry(0.07, 0.07, 6.4, 6), M.std(0xd0d6de, 0.3, 0.9)); bar.rotation.z = Math.PI / 2; bar.position.set(0, -0.15, -0.2);
    return { meshes: [m, bar], tips: [[-6, -0.5, 2.8], [6, -0.5, 2.8]], anchors: [[-1.3, -0.1, -0.2], [1.3, -0.1, -0.2], [-1.3, -0.1, -0.2], [1.3, -0.1, -0.2]] };
  }
  function wingShape(scallops) {
    const s = new T.Shape(); s.moveTo(0, 0); s.lineTo(1.2, 1.5); s.lineTo(4.4, 2.5); s.lineTo(7.6, 1.0);
    for (let i = 0; i < scallops; i++) { const t = i / scallops, x1 = 7.6 - (i + 0.5) * 7.4 / scallops, x2 = 7.6 - (i + 1) * 7.4 / scallops; s.quadraticCurveTo(x1, -2.2 - (i % 2) * 0.4, x2, -0.8 - t * 0.2); }
    s.lineTo(0, 0); return s;
  }
  function bat(mat) {
    const meshes = [];
    for (const side of [-1, 1]) {
      const g = new T.ShapeGeometry(wingShape(4), 10); g.rotateX(-Math.PI / 2);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setY(i, 0.9 + Math.pow(x / 7.6, 1.4) * 1.2 - Math.abs(p.getZ(i)) * 0.05); p.setX(i, side * x); }
      const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) * side / 8 * 1, 0.5 + p.getZ(i) / 5);
      g.computeVertexNormals(); const m = new T.Mesh(g, mat); m.castShadow = true; meshes.push(m);
    }
    const bone = M.std(0x2a0c0e, 0.5, 0.3);
    for (const side of [-1, 1]) { const b = new T.Mesh(new T.CylinderGeometry(0.06, 0.1, 7.6, 6), bone); b.rotation.z = Math.PI / 2 - side * 0.12; b.position.set(side * 3.8, 1.4, -1.3); meshes.push(b); }
    return { meshes, tips: [[-7.2, 2, 0.5], [7.2, 2, 0.5]], anchors: [[-0.9, 0.1, 0.3], [0.9, 0.1, 0.3], [-0.9, 0.1, 0.3], [0.9, 0.1, 0.3]], flap: true };
  }
  function butterfly(mat) {
    const meshes = [], pivots = [];
    for (const side of [-1, 1]) {
      const s = new T.Shape(); s.moveTo(0, 0); s.bezierCurveTo(1, 4.2, 5.4, 4.8, 6.6, 2.6); s.bezierCurveTo(7.2, 0.6, 5.2, -1.2, 2.8, -0.9); s.bezierCurveTo(4.6, -2.8, 4.4, -4.8, 2.2, -4.6); s.bezierCurveTo(0.6, -4.2, 0, -2, 0, 0);
      const g = new T.ShapeGeometry(s, 12); g.rotateX(-Math.PI / 2); g.scale(side, 1, 1);
      const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, Math.abs(p.getX(i)) / 7.2, 0.5 + p.getZ(i) / 10);
      const m = new T.Mesh(g, mat); m.castShadow = true; const pv = new T.Group(); pv.add(m); pv.position.set(0, 1.3, 0); pv.userData.side = side; meshes.push(pv); pivots.push(pv);
    }
    const body = new T.Mesh(new T.CapsuleGeometry(0.28, 2.2, 4, 8), M.std(0x1a0e08, 0.6)); body.rotation.x = Math.PI / 2; body.position.set(0, 1.3, -0.4); meshes.push(body);
    return { meshes, tips: [[-6.6, 1.5, 0], [6.6, 1.5, 0]], anchors: [[-0.5, 1.2, 0], [0.5, 1.2, 0], [-0.5, 1.2, 0], [0.5, 1.2, 0]], flap: pivots };
  }
  const SHAPES = { foil, dome, delta, bat, butterfly };

  // builds a canopy (closed at scale 0) that sits above the kart; update(dt, open01, time, speed)
  function build(id) {
    const def = LIST.find(c => c.id === id) || LIST[0], mat = material(def.id), made = SHAPES[def.shape](mat);
    const root = new T.Group(), canopy = new T.Group(); root.add(canopy);
    for (const m of made.meshes) canopy.add(m);
    canopy.position.set(0, 6.2, 1.2);
    // the lines down to the kart
    const pos = [];
    const kartAnchors = [[-0.9, 1.0, 0.2], [0.9, 1.0, 0.2], [-0.9, 1.0, 1.2], [0.9, 1.0, 1.2]];
    made.anchors.forEach((a, i) => { const k = kartAnchors[i]; pos.push(a[0], 6.2 + a[1], 1.2 + a[2], k[0], k[1], k[2]); });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    const lines = new T.LineSegments(g, new T.LineBasicMaterial({ color: 0xe8eaf0, transparent: true, opacity: 0.85 })); root.add(lines);
    root.visible = false;
    const api = {
      def, root, canopy, tips: made.tips, trail: def.trail,
      update(dt, open, time) {
        root.visible = open > 0.02;
        if (!root.visible) return;
        const e = open < 1 ? 1 - Math.pow(1 - open, 3) * (1 + 0.8 * Math.cos(open * 9)) : 1;
        canopy.scale.set(e, Math.max(0.05, e), e); lines.scale.setScalar(1);
        canopy.rotation.z = Math.sin(time * 1.7) * 0.05; canopy.rotation.x = Math.sin(time * 1.3 + 1) * 0.03;
        canopy.position.y = 6.2 + Math.sin(time * 2.1) * 0.12;
        if (made.flap === true) { made.meshes[0].rotation.z = Math.sin(time * 3.4) * 0.07; made.meshes[1].rotation.z = -Math.sin(time * 3.4) * 0.07; }
        else if (made.flap) for (const pv of made.flap) pv.rotation.z = pv.userData.side * (0.28 + Math.sin(time * 5.5) * 0.4);
      },
      dispose() { root.traverse(o => { if (o.geometry) o.geometry.dispose(); }); mat.map && mat.map.dispose(); mat.dispose(); }
    };
    return api;
  }
  // a flat picture of a skin for the shop: its fabric cut to the outline of its shape
  function swatch(id, canvas) {
    const def = LIST.find(c => c.id === id) || LIST[0], mat = material(def.id), W = canvas.width = 180, H = canvas.height = 110, x = canvas.getContext('2d');
    x.clearRect(0, 0, W, H); x.save(); x.beginPath();
    const s = def.shape;
    if (s === 'dome') { x.moveTo(14, 70); x.bezierCurveTo(14, 8, 166, 8, 166, 70); x.quadraticCurveTo(140, 60, 90, 78); x.quadraticCurveTo(40, 60, 14, 70); }
    else if (s === 'delta') { x.moveTo(90, 8); x.lineTo(172, 76); x.quadraticCurveTo(90, 56, 8, 76); x.closePath(); }
    else if (s === 'bat') { x.moveTo(90, 26); x.quadraticCurveTo(120, 4, 172, 22); x.lineTo(150, 40); x.lineTo(160, 62); x.lineTo(132, 54); x.lineTo(112, 74); x.lineTo(90, 52); x.lineTo(68, 74); x.lineTo(48, 54); x.lineTo(20, 62); x.lineTo(30, 40); x.lineTo(8, 22); x.quadraticCurveTo(60, 4, 90, 26); }
    else if (s === 'butterfly') { x.moveTo(90, 44); x.bezierCurveTo(120, -6, 176, 4, 170, 42); x.bezierCurveTo(166, 60, 120, 56, 90, 48); x.bezierCurveTo(120, 52, 160, 74, 146, 92); x.bezierCurveTo(124, 100, 98, 70, 90, 52); x.bezierCurveTo(82, 70, 56, 100, 34, 92); x.bezierCurveTo(20, 74, 60, 52, 90, 48); x.bezierCurveTo(60, 56, 14, 60, 10, 42); x.bezierCurveTo(4, 4, 60, -6, 90, 44); }
    else { x.moveTo(10, 62); x.bezierCurveTo(30, 6, 150, 6, 170, 62); x.quadraticCurveTo(90, 44, 10, 62); }
    x.clip();
    if (mat.map && mat.map.image) x.drawImage(mat.map.image, 0, 0, W, H); else { x.fillStyle = '#ccc'; x.fillRect(0, 0, W, H); }
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(255,255,255,.25)'); g.addColorStop(0.6, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.35)');
    x.fillStyle = g; x.fillRect(0, 0, W, H); x.restore();
    x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 1.4; x.beginPath();
    for (const a of [[40, 66], [90, 74], [140, 66]]) { x.moveTo(a[0], a[1]); x.lineTo(90, 104); }
    x.stroke();
    x.fillStyle = '#e9edf5'; x.fillRect(82, 100, 16, 8);
    mat.map && mat.map.dispose(); mat.dispose();
  }
  G.RaceChutes = { list: LIST, build, swatch, get: id => LIST.find(c => c.id === id) || LIST[0] };
})(globalThis.G);
