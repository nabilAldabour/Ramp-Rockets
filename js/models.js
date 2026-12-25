// Procedural 3D models and canvas textures. World mapping: x = sideways, y = up, z = -distance.
(function (G) {
  const T = THREE;
  const M = G.Models = {};

  M.canvasTexture = function (w, h, draw, repeatX, repeatY) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
    if (repeatX) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(repeatX, repeatY); }
    return t;
  };

  const std = (color, rough, metal, extra) =>
    new T.MeshStandardMaterial(Object.assign({ color, roughness: rough, metalness: metal || 0 }, extra));
  M.std = std;
  // a lamp or neon tube: brighter than white, so the bloom effect makes it shine
  M.glow = (color, power, extra) => {
    const m = new T.MeshBasicMaterial(Object.assign({ color }, extra));
    m.color.multiplyScalar(power);
    return m;
  };

  function mesh(geo, mat, parent, x, y, z, shadow) {
    const m = new T.Mesh(geo, mat);
    m.position.set(x || 0, y || 0, z || 0);
    if (shadow !== false) m.castShadow = true;
    if (parent) parent.add(m);
    return m;
  }
  M.mesh = mesh;

  M.dispose = function (obj) {
    obj.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) [].concat(o.material).forEach(m => { if (m.map) m.map.dispose(); m.dispose(); });
    });
    if (obj.parent) obj.parent.remove(obj);
  };

  // Reflection map for glossy paint and chrome.
  M.environment = function (renderer) {
    const scene = new T.Scene();
    const sky = new T.SphereGeometry(40, 24, 12), cols = [], p = sky.attributes.position, c = new T.Color();
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) / 40;
      if (y > 0) c.set(0xdcecff).lerp(new T.Color(0x3f78c8), y); else c.set(0x6d675c).lerp(new T.Color(0x25231f), -y);
      cols.push(c.r, c.g, c.b);
    }
    sky.setAttribute('color', new T.Float32BufferAttribute(cols, 3));
    scene.add(new T.Mesh(sky, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide })));
    // softboxes: long bright strips that draw crisp highlights along the paintwork
    for (const [x, y, z, w, h, k] of [[20, 18, 5, 16, 5, 4], [-22, 14, -10, 16, 5, 3.5], [0, 30, 0, 12, 30, 2.2], [26, 5, -12, 30, 1.2, 3], [-26, 6, 12, 30, 1.4, 3], [0, 9, 30, 26, 2, 2.4]]) {
      const l = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(k, k, k), side: T.DoubleSide }));
      l.position.set(x, y, z); l.lookAt(0, 0, 0); scene.add(l);
    }
    const pm = new T.PMREMGenerator(renderer), tex = pm.fromScene(scene, 0.02).texture;
    pm.dispose();
    return tex;
  };

  // The showroom: a dark stage with a lit turntable, light beams and ramp-angle neon.
  M.garage = function () {
    const g = new T.Group();
    const floorTex = M.canvasTexture(256, 256, (x) => {
      x.fillStyle = '#141a2c'; x.fillRect(0, 0, 256, 256);
      x.strokeStyle = '#202329'; x.lineWidth = 3; x.strokeRect(0, 0, 256, 256);
      for (let i = 0; i < 500; i++) { x.fillStyle = `rgba(255,255,255,${Math.random() * 0.035})`; x.fillRect(Math.random() * 256, Math.random() * 256, 3, 3); }
    }, 14, 14);
    const floor = mesh(new T.PlaneGeometry(60, 60), std(0xffffff, 0.32, 0.55, { map: floorTex }), g, 0, -0.35, 0, false);
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
    // soft light effects are painted once and added on top of the scene
    const light = (w, h, tex, color, opacity) => new T.Mesh(new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({ map: tex, color, transparent: true, opacity, blending: T.AdditiveBlending, depthWrite: false, fog: false }));
    const pool = M.canvasTexture(128, 128, x => {
      const f = x.createRadialGradient(64, 64, 20, 64, 64, 64);
      f.addColorStop(0, 'rgba(255,255,255,0)'); f.addColorStop(0.5, 'rgba(255,255,255,.55)'); f.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = f; x.fillRect(0, 0, 128, 128);
    });
    const halo = light(15, 15, pool, 0xbfc6d2, 0.28); halo.rotation.x = -Math.PI / 2; halo.position.y = -0.33; g.add(halo);
    const beam = M.canvasTexture(64, 256, x => {
      for (let i = 0; i < 64; i++) {
        const side = Math.sin(Math.PI * (i + 0.5) / 64);
        const f = x.createLinearGradient(0, 0, 0, 256);
        f.addColorStop(0, `rgba(255,255,255,${0.75 * side * side})`); f.addColorStop(1, 'rgba(255,255,255,0)');
        x.fillStyle = f; x.fillRect(i, 0, 1, 256);
      }
    });
    for (const [x, tilt, color] of [[-7.2, 0.38, 0xffe2c0], [-2.6, 0.14, 0xffffff], [2.6, -0.14, 0xffffff], [7.2, -0.38, 0xffe2c0]]) {
      const l = light(2.8, 13, beam, color, 0.2); l.position.set(x, 5.6, -8.5); l.rotation.z = tilt; g.add(l);
    }
    const pad = mesh(new T.CylinderGeometry(3.7, 4.0, 0.3, 64), std(0x1a2136, 0.22, 0.85), g, 0, -0.2, 0, false);
    pad.receiveShadow = true;
    const glow = (color) => M.glow(color, 2.4);
    for (const [r, thick, y, color] of [[3.74, 0.03, -0.04, 0xf2f4f8], [4.04, 0.02, -0.31, 0xf2a93b], [2.75, 0.012, -0.045, 0x3a3e46]]) {
      const ring = mesh(new T.TorusGeometry(r, thick, 8, 96), glow(color), g, 0, y, 0, false);
      ring.rotation.x = Math.PI / 2;
    }
    const wallMat = std(0x0e1426, 0.9);
    mesh(new T.BoxGeometry(40, 14, 0.5), wallMat, g, 0, 6, -12, false);
    for (const x of [-13, 13]) mesh(new T.BoxGeometry(0.5, 14, 30), wallMat, g, x, 6, 0, false);
    for (let i = -4; i <= 4; i++) {
      const slash = mesh(new T.BoxGeometry(0.14, 7, 0.1), glow(i % 2 ? 0x4a4f58 : 0x8a8f98), g, i * 2.9, 4.2, -11.7, false);
      slash.rotation.z = -0.42;
    }
    const shell = std(0x1c1f25, 0.3, 0.75), steel = std(0x8391ad, 0.3, 0.9), black = std(0x0b0d12, 0.9);
    for (const x of [-8.5, 8.5]) {
      mesh(new T.BoxGeometry(3.4, 2.2, 1.4), shell, g, x, 0.75, -9);
      for (let i = 0; i < 4; i++) mesh(new T.BoxGeometry(2.9, 0.08, 0.08), steel, g, x, 0.1 + i * 0.45, -8.25, false);
      for (let i = 0; i < 4; i++) {
        const t = mesh(new T.TorusGeometry(0.55, 0.24, 10, 22), black, g, x * 1.25, -0.1 + i * 0.46, -4.5);
        t.rotation.x = Math.PI / 2;
      }
    }
    return g;
  };
})(globalThis.G);
