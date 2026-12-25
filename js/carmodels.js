// The nine car bodies. Each builder draws one car and returns where visual parts attach.
(function (G) {
  const T = THREE, M = G.Models, L = G.Loft, P = G.Parts, mesh = M.mesh, std = M.std;
  const PI = Math.PI;
  const { rbox, tube, bar, ball, cyl, line, fender, topRibbon, profile } = P;

  // z where the body first becomes at least |x| wide, coming from the front (end 0) or back (end 1)
  function edgeZ(s, x, y, back) {
    let z = back ? s.z1 : s.z0;
    for (let i = 0; i < 60 && s.sideX(z, y) < Math.abs(x) - 0.002; i++) z += back ? -0.012 : 0.012;
    return z;
  }
  // lamp set into the nose (dir -1) or tail (dir 1): dark surround plus a glowing lens
  // headlamps: chrome reflector, projector bulbs and an LED strip under a clear cover; tail and indicator lamps: glossy
  // coloured lens with a brighter light guide inside
  function lamp(p, mats, lens, x, y, z, w, h, dir) {
    const m = Math.min(w, h);
    rbox(p, mats.trim, w + 0.045, h + 0.045, 0.07, x, y, z - dir * 0.012, m * 0.45);
    if (lens === mats.head && mats.reflector) {
      rbox(p, mats.reflector, w, h, 0.03, x, y, z + dir * 0.018, m * 0.4);
      const n = Math.max(1, Math.min(3, Math.round(w / h))), r = Math.min(h * 0.3, w / n * 0.3);
      for (let i = 0; i < n; i++) {
        const px = x + (n > 1 ? (i / (n - 1) - 0.5) * (w - 2.6 * r) : 0), py = y + (h > 0.09 ? h * 0.08 : 0);
        cyl(p, mats.trim, r * 1.25, 0.012, px, py, z + dir * 0.034, 'z', false, undefined, 16);
        ball(p, mats.head, r, px, py, z + dir * 0.036, 1, 1, 0.45);
      }
      if (h > 0.06) rbox(p, mats.head, w * 0.86, Math.min(0.016, h * 0.18), 0.008, x, y - h / 2 + h * 0.16, z + dir * 0.036, 0.003);
      rbox(p, mats.lensGlass, w + 0.006, h + 0.006, 0.014, x, y, z + dir * 0.043, m * 0.42).renderOrder = 2;
    } else if ((lens === mats.tail || lens === mats.amber) && mats.tailLed) {
      rbox(p, lens, w, h, 0.05, x, y, z + dir * 0.012, m * 0.4);
      const wide = w >= h, len = (wide ? w : h) * 0.78;
      rbox(p, lens === mats.tail ? mats.tailLed : mats.amberLed, wide ? len : 0.014, wide ? 0.014 : len, 0.01, x, y, z + dir * 0.034, 0.004);
    } else rbox(p, lens, w, h, 0.05, x, y, z + dir * 0.012, m * 0.4);
  }
  function roundLamp(p, mats, x, y, z, r, dir) {
    cyl(p, mats.chrome, r * 1.22, 0.09, x, y, z, 'z', false, undefined, 24);
    const bowl = new T.CylinderGeometry(r * 1.04, r * 0.3, 0.05, 24, 1, true); bowl.rotateX(dir * PI / 2);
    if (!mats.bowl) { mats.bowl = (mats.reflector || mats.chrome).clone(); mats.bowl.side = T.BackSide; }
    mesh(bowl, mats.bowl, p, x, y, z + dir * 0.02, false);
    cyl(p, mats.well, r * 0.32, 0.01, x, y, z - dir * 0.004, 'z', false, undefined, 12);
    ball(p, mats.head, r * 0.26, x, y, z + dir * 0.02, 1, 1, 1);
    const ring = new T.TorusGeometry(r * 1.06, r * 0.08, 8, 28); mesh(ring, mats.chrome, p, x, y, z + dir * 0.046, false);
    if (mats.lensGlass) ball(p, mats.lensGlass, r * 1.04, x, y, z + dir * 0.044, 1, 1, 0.3).renderOrder = 2;
    else ball(p, mats.head, r * 0.92, x, y, z + dir * 0.04, 1, 1, 0.35);
  }
  let plateName = null;        // the car being built, so cars that share a body shape wear their own name
  let plateStyle = 'stock';    // the number plate the player chose (Style: Number plate)
  const PLATES = { stock: ['#f4f6f8', '#1b2230', null], euro: ['#f4f6f8', '#1b2230', '#1f4fb8'], yellow: ['#ffd23a', '#1b2230', null], maroon: ['#f4f6f8', '#1b2230', '#8a1538'], race: ['#121418', '#f4f6f8', null], custom: ['#f4f6f8', '#1b2230', null] };
  function plate(p, y, z, dir, text) {
    text = plateStyle === 'custom' && G.plateText ? G.plateText : plateName || text;
    const [bg, ink, band] = PLATES[plateStyle] || PLATES.stock;
    const tex = M.canvasTexture(256, 80, x => {
      x.fillStyle = bg; x.fillRect(0, 0, 256, 80);
      let left = 0; if (band) { x.fillStyle = band; x.fillRect(5, 5, 38, 70); left = 20; }
      x.strokeStyle = ink; x.lineWidth = 6; x.strokeRect(5, 5, 246, 70);
      x.fillStyle = ink; x.font = '900 ' + (text.length > 8 ? 38 : 50) + 'px "Barlow Condensed", "Arial Narrow", sans-serif';
      x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 128 + left, 43);
    });
    const m = mesh(new T.PlaneGeometry(0.46, 0.14), std(0xffffff, 0.4, 0.1, { map: tex }), p, 0, y, z + dir * 0.015, false);
    if (dir < 0) m.rotation.y = PI;
  }
  function mirror(p, mats, s, x, y, z) {
    bar(p, mats.trim, [[s * (x - 0.04), y - 0.04, z + 0.02], [s * (x + 0.12), y + 0.03, z]], 0.022);
    rbox(p, mats.paint, 0.24, 0.13, 0.12, s * (x + 0.2), y + 0.07, z, 0.055);
    rbox(p, mats.chrome, 0.19, 0.095, 0.012, s * (x + 0.2), y + 0.07, z + 0.062, 0.004);
  }
  // door outline and handle drawn on the body side
  function door(p, mats, body, z0, z1, y0, y1) {
    for (const s of [-1, 1]) {
      const pt = (z, y) => [s * (body.sideX(z, y) + 0.002), y, z], pts = [];
      for (let i = 0; i <= 5; i++) pts.push(pt(z0 + 0.05 * (1 - i / 5), y1 - (y1 - y0) * i / 5));
      for (let i = 1; i <= 8; i++) pts.push(pt(z0 + (z1 - z0) * i / 8, y0));
      for (let i = 1; i <= 5; i++) pts.push(pt(z1 + 0.03 * i / 5, y0 + (y1 - y0) * i / 5));
      line(p, mats.gap || mats.well, pts, 0.0045);
      const hz = z1 - 0.18, hy = y1 - 0.07;
      rbox(p, mats.chrome, 0.035, 0.035, 0.2, s * (body.sideX(hz, hy) + 0.014), hy, hz, 0.012);
    }
  }
  // shut line across the top at z
  function seam(p, mats, surf, z, w) {
    const pts = [];
    for (let i = -6; i <= 6; i++) { const x = w * i / 6; pts.push([x, surf.topY(z, x) + 0.003, z]); }
    line(p, mats.gap || mats.well, pts, 0.0045);
  }
  function seams(p, mats, surf, z0, z1, x) {
    for (const s of [-1, 1]) {
      const pts = [];
      for (let i = 0; i <= 10; i++) { const z = z0 + (z1 - z0) * i / 10; pts.push([s * x, surf.topY(z, s * x) + 0.003, z]); }
      line(p, mats.gap || mats.well, pts, 0.0045);
    }
  }
  function seat(p, mats, x, y, z, k) {
    rbox(p, mats.leather, 0.4 * k, 0.1, 0.38, x, y + 0.04, z - 0.14, 0.045);
    const back = rbox(p, mats.leather, 0.4 * k, 0.44 * k, 0.12, x, y + 0.24 * k, z + 0.1, 0.055); back.rotation.x = 0.22;
    rbox(p, mats.leather, 0.2 * k, 0.15 * k, 0.1, x, y + 0.5 * k, z + 0.16, 0.045);
  }
  function driver(p, mats, x, y, z, k) {
    rbox(p, mats.suit, 0.34 * k, 0.34 * k, 0.2, x, y + 0.2 * k, z + 0.02, 0.09);
    ball(p, mats.helmet || mats.accent, 0.15 * k, x, y + 0.47 * k, z, 1, 1.02, 1.05);
    rbox(p, mats.trim, 0.2 * k, 0.07 * k, 0.1, x, y + 0.47 * k, z - 0.115 * k, 0.025);
    for (const s of [-1, 1]) bar(p, mats.suit, [[x + s * 0.17 * k, y + 0.28 * k, z], [x + s * 0.17 * k, y + 0.16 * k, z - 0.18], [x + s * 0.08 * k, y + 0.2 * k, z - 0.36]], 0.045 * k);
    const wheel = mesh(new T.TorusGeometry(0.13 * k, 0.022, 8, 24), mats.well, p, x, y + 0.2 * k, z - 0.39, false); wheel.rotation.x = -0.35;
  }
  function cockpit(p, mats, body, z0, z1, w, seatZ, k, drop) {
    topRibbon(p, mats.well, body, z0, z1, -w, w, 0.006);
    const y = body.topY(seatZ, 0.3) - 0.02 - (drop || 0);
    seat(p, mats, -0.3, y, seatZ, k); seat(p, mats, 0.3, y, seatZ, k);
    driver(p, mats, -0.3, y, seatZ - 0.04, k);
    rbox(p, mats.trim, w * 1.8, 0.09, 0.2, 0, body.topY(z0 + 0.25, 0.3) + 0.02, z0 + 0.22, 0.04);
  }
  const arches = (g, y, r) => [{ z: -g.ws, y, r }, { z: g.ws, y, r }];
  const well = g => g.track - 0.28;

  const STYLES = {
    // Comet: long-hood muscle coupe
    coupe(b, m, g) {
      const body = L.body(b, { keys: [[-2.32, -0.14, 0.04, 0.86, 0.22, 0.70], [-2.1, -0.24, 0.11, 0.95, 0.33, 0.78], [-1.4, -0.26, 0.17, 0.99, 0.45, 0.80],
        [-0.7, -0.27, 0.18, 0.95, 0.46, 0.80], [0.2, -0.27, 0.19, 0.94, 0.46, 0.80], [1.3, -0.26, 0.24, 1.01, 0.50, 0.80], [1.9, -0.22, 0.25, 0.98, 0.52, 0.76], [2.32, -0.12, 0.19, 0.90, 0.45, 0.70]],
        arches: arches(g, -0.22, 0.57), inner: well(g), flare: 0.075, round: [0.22, 0.16] }, m.paint, m.well);
      const cab = L.cabin(b, body, { roof: [[-0.98, 0.45], [-0.45, 0.82], [-0.1, 0.95], [0.4, 0.98], [0.85, 0.9], [1.7, 0.5]], base: 0.76, top: 0.57, paintRoof: [-0.14, 0.8], pillar: [0.3, 0.4], solid: 1.02 }, m);
      cockpit(b, m, body, -0.9, 1.0, 0.72, 0.25, 0.86);
      // nose: full-width grille with twin round lamps
      rbox(b, m.trim, 1.34, 0.23, 0.07, 0, 0.07, -2.325, 0.08);
      for (let i = 0; i < 4; i++) rbox(b, m.steel, 0.58, 0.012, 0.02, 0, 0.005 + i * 0.043, -2.362, 0.004);
      for (const s of [-1, 1]) {
        for (const x of [0.4, 0.57]) roundLamp(b, m, s * x, 0.07, -2.335, 0.062, -1);
        lamp(b, m, m.amber, s * 0.6, -0.08, -2.325, 0.13, 0.04, -1);
      }
      rbox(b, m.carbon, 1.5, 0.07, 0.24, 0, -0.145, -2.2, 0.025);
      // tail
      rbox(b, m.trim, 1.36, 0.21, 0.06, 0, 0.25, 2.325, 0.06);
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) rbox(b, m.tail, 0.1, 0.15, 0.04, s * (0.3 + i * 0.135), 0.25, 2.355, 0.02);
      rbox(b, m.chrome, 1.56, 0.1, 0.18, 0, 0.0, 2.27, 0.045);
      rbox(b, m.carbon, 1.5, 0.1, 0.2, 0, -0.11, 2.2, 0.035);
      plate(b, 0.1, 2.37, 1, 'COMET');
      door(b, m, body, -0.78, 0.66, -0.17, 0.35);
      seams(b, m, body, -2.14, -1.02, 0.56); seam(b, m, body, -1.01, 0.72); seam(b, m, body, 1.8, 0.66);
      for (const s of [-1, 1]) {
        mirror(b, m, s, 0.82, 0.5, -0.72);
        for (let i = 0; i < 3; i++) rbox(b, m.well, 0.02, 0.15, 0.028, s * (body.sideX(0.74 + i * 0.07, 0.1) + 0.004), 0.1, 0.74 + i * 0.07, 0.008).rotation.x = -0.3;
        rbox(b, m.trim, 0.06, 0.08, 1.56, s * 0.93, -0.23, 0, 0.025);
      }
      return {
        surf: body, deck: { z: 2.3, w: 0.74, topY: body.topY }, hood: { z: -1.55, topY: body.topY }, roof: { z: 0.3, y: cab.topY(0.3) },
        skirt: { z0: -0.78, z1: 0.78, x: 0.95, y: -0.27 }, front: { z: -2.3, y: -0.16, w: 0.86 }, rear: { z: 2.32, y: -0.18, w: 0.74 },
        nozzles: [[-0.55, -0.11, 2.2], [0.55, -0.11, 2.2]],
        tops: [[body, -2.3, -1.01], [cab, -0.14, 0.8], [body, 1.72, 2.3]], side: { fn: body.sideX, z0: -0.8, z1: 0.82, y0: -0.16, y1: 0.33 },
        stockDecal: 'stripes', stockWing: 'lip'
      };
    },

    // Falcon GT: low mid-engined supercar
    wedge(b, m, g) {
      const body = L.body(b, { keys: [[-2.45, -0.18, -0.08, 0.84, 0.02, 0.66], [-2.1, -0.24, 0.03, 0.96, 0.2, 0.74], [-1.45, -0.25, 0.16, 1.02, 0.46, 0.76, -0.05],
        [-0.8, -0.26, 0.1, 0.93, 0.36, 0.76, 0.02], [0.3, -0.26, 0.1, 0.91, 0.36, 0.76], [1.2, -0.25, 0.26, 1.05, 0.5, 0.80, 0.02], [1.8, -0.22, 0.28, 1.04, 0.52, 0.80], [2.32, -0.08, 0.26, 0.97, 0.5, 0.78, 0.02]],
        arches: arches(g, -0.19, 0.55), inner: well(g), flare: 0.055, round: [0.34, 0.14], crown: 0.045 }, m.paint, m.well);
      const cab = L.cabin(b, body, { roof: [[-1.15, 0.36], [-0.55, 0.68], [0.0, 0.84], [0.45, 0.84], [1.1, 0.7], [1.75, 0.54]], base: 0.7, top: 0.46, paintRoof: [-0.02, 0.5], solid: 1.18, frame: 0.028 }, m);
      cockpit(b, m, body, -1.05, 1.0, 0.66, 0.2, 0.74);
      for (const s of [-1, 1]) {
        // swept LED headlights lying on the nose
        const x0 = s > 0 ? 0.46 : -0.74;
        topRibbon(b, m.trim, body, -2.27, -1.94, x0, x0 + 0.28, 0.008);
        for (const dz of [0, 0.1]) {
          const pts = [];
          for (let i = 0; i <= 5; i++) { const x = s * (0.49 + i * 0.044), z = -2.24 + dz + i * 0.03; pts.push([x, body.topY(z, x) + 0.018, z]); }
          line(b, m.head, pts, 0.015);
        }
        // air intakes behind the doors
        P.sidePatch(b, m.well, body.sideX, 0.48, 0.9, -0.14, 0.2, s);
        const lip = [];
        for (let i = 0; i <= 6; i++) { const y = -0.15 + i * 0.062, z = 0.46 - i * 0.012; lip.push([s * (body.sideX(z, y) + 0.02), y, z]); }
        line(b, m.paint, lip, 0.028);
        for (let i = 0; i < 2; i++) rbox(b, m.carbon, 0.035, 0.022, 0.4, s * (body.sideX(0.7, -0.04 + i * 0.12) + 0.025), -0.04 + i * 0.12, 0.7, 0.008);
        mirror(b, m, s, 0.82, 0.44, -0.78);
        rbox(b, m.carbon, 0.1, 0.07, 1.6, s * 0.9, -0.24, 0, 0.025);
        lamp(b, m, m.trim, s * 0.62, -0.1, edgeZ(body, 0.62, -0.1) + 0.02, 0.34, 0.08, -1);
      }
      rbox(b, m.trim, 0.8, 0.1, 0.06, 0, -0.1, -2.44, 0.03);
      rbox(b, m.carbon, 1.5, 0.04, 0.3, 0, -0.205, -2.28, 0.015);
      rbox(b, m.trim, 1.54, 0.34, 0.06, 0, 0.22, 2.325, 0.09);
      rbox(b, m.tail, 1.46, 0.045, 0.04, 0, 0.35, 2.36, 0.015);
      for (const s of [-1, 1]) rbox(b, m.tail, 0.26, 0.05, 0.04, s * 0.58, 0.27, 2.36, 0.015);
      for (let i = -2; i <= 2; i++) profile(b, m.carbon, [[2.0, -0.2], [2.36, -0.12], [2.36, 0.02], [2.0, -0.1]], 0.025, 0.008, i * 0.25);
      rbox(b, m.carbon, 1.55, 0.035, 0.45, 0, -0.1, 2.14, 0.012).rotation.x = -0.18;
      for (let i = 0; i < 5; i++) rbox(b, m.trim, 0.9 - i * 0.04, 0.02, 0.05, 0, cab.topY(1.18 + i * 0.12) + 0.012, 1.18 + i * 0.12, 0.008);
      plate(b, 0.16, 2.37, 1, 'FALCON');
      door(b, m, body, -0.82, 0.38, -0.17, 0.27);
      seams(b, m, body, -2.2, -1.2, 0.4); seam(b, m, body, 1.85, 0.7);
      return {
        surf: body, deck: { z: 2.3, w: 0.82, topY: body.topY }, hood: { z: 1.78, topY: body.topY }, roof: { z: 0.25, y: cab.topY(0.25) },
        skirt: { z0: -0.84, z1: 0.84, x: 0.93, y: -0.27 }, front: { z: -2.43, y: -0.19, w: 0.88 }, rear: { z: 2.32, y: -0.17, w: 0.76 },
        nozzles: [[-0.38, 0.1, 2.22], [0.38, 0.1, 2.22]],
        tops: [[body, -2.42, -1.18], [cab, -0.02, 0.5], [body, 1.8, 2.3]], side: { fn: body.sideX, z0: -0.84, z1: 0.4, y0: -0.15, y1: 0.27 },
        stockWing: 'lip'
      };
    },

    // Bison XL: lifted pickup
    truck(b, m, g) {
      const body = L.body(b, { keys: [[-2.5, -0.12, 0.34, 1.02, 0.62, 0.9], [-2.28, -0.2, 0.38, 1.08, 0.68, 0.93], [-1.0, -0.22, 0.42, 1.08, 0.72, 0.95], [-0.7, -0.22, 0.42, 1.08, 0.68, 0.96], [2.5, -0.15, 0.4, 1.07, 0.66, 0.96]],
        arches: arches(g, -0.3, 0.84), inner: g.track - 0.4, flare: 0.04, round: [0.16, 0.1], crown: 0.04, sharp: 0.55 }, m.paint, m.well);
      const cab = L.cabin(b, body, { roof: [[-1.08, 0.68], [-0.74, 1.24], [-0.5, 1.39], [0.45, 1.41], [0.7, 1.33], [0.78, 0.66]], base: 0.94, top: 0.82, paintRoof: [-0.56, 0.56], pillar: [-0.02, 0.1], sharp: 0.5, frame: 0.045, crown: 0.035 }, m);
      cockpit(b, m, body, -1.0, 0.72, 0.86, 0.22, 0.95);
      // open load bed
      for (const s of [-1, 1]) {
        rbox(b, m.paint, 0.15, 0.32, 1.62, s * 0.92, 0.8, 1.64, 0.05);
        rbox(b, m.trim, 0.18, 0.045, 1.62, s * 0.92, 0.975, 1.64, 0.018);
        lamp(b, m, m.tail, s * 0.92, 0.7, 2.49, 0.1, 0.34, 1);
      }
      rbox(b, m.paint, 1.7, 0.32, 0.13, 0, 0.8, 2.41, 0.045);
      rbox(b, m.trim, 1.72, 0.045, 0.16, 0, 0.975, 2.41, 0.018);
      topRibbon(b, m.carbon, body, 0.84, 2.34, -0.84, 0.84, 0.008);
      for (let x = -0.7; x < 0.75; x += 0.2) rbox(b, m.trim, 0.05, 0.02, 1.46, x, 0.71, 1.6, 0.008);
      rbox(b, m.chrome, 0.4, 0.06, 0.03, 0, 0.82, 2.49, 0.015);
      // chrome face
      rbox(b, m.chrome, 1.4, 0.46, 0.08, 0, 0.36, -2.49, 0.1);
      rbox(b, m.well, 1.26, 0.35, 0.05, 0, 0.36, -2.52, 0.06);
      for (let i = 0; i < 4; i++) rbox(b, m.chrome, 1.24, 0.028, 0.03, 0, 0.235 + i * 0.083, -2.545, 0.01);
      rbox(b, m.chrome, 0.16, 0.12, 0.04, 0, 0.36, -2.56, 0.05);
      for (const s of [-1, 1]) {
        lamp(b, m, m.head, s * 0.84, 0.43, -2.49, 0.18, 0.17, -1);
        lamp(b, m, m.amber, s * 0.84, 0.25, -2.49, 0.18, 0.07, -1);
      }
      rbox(b, m.chrome, 2.18, 0.24, 0.3, 0, -0.04, -2.48, 0.1);
      rbox(b, m.well, 0.9, 0.09, 0.04, 0, -0.07, -2.63, 0.025);
      for (const s of [-1, 1]) roundLamp(b, m, s * 0.76, -0.04, -2.6, 0.055, -1);
      rbox(b, m.chrome, 2.12, 0.2, 0.26, 0, -0.02, 2.46, 0.08);
      plate(b, 0.3, 2.51, 1, 'BISON');
      for (const x of [-0.6, -0.3, 0, 0.3, 0.6]) rbox(b, m.amber, 0.11, 0.045, 0.08, x, cab.topY(-0.5, x) + 0.02, -0.5, 0.018);
      for (const s of [-1, 1]) {
        for (const z of [-g.ws, g.ws]) fender(b, m.flare, s, z, -0.3, 0.83, 1.0, 1.43, 0.22, PI - 0.22);
        bar(b, m.chrome, [[s * 1.18, -0.28, -0.74], [s * 1.18, -0.28, 0.74]], 0.075);
        for (const z of [-0.5, 0.5]) tube(b, m.well, [s * 1.18, -0.28, z], [s * 0.85, -0.2, z], 0.04);
        mirror(b, m, s, 1.04, 0.82, -0.86);
        tube(b, m.chrome, [s * 0.78, 0.68, 0.93], [s * 0.78, 1.62, 0.93], 0.095);
        tube(b, m.steel, [s * 0.78, 0.9, 0.93], [s * 0.78, 1.3, 0.93], 0.115);
        cyl(b, m.well, 0.078, 0.02, s * 0.78, 1.625, 0.93, 'y');
      }
      door(b, m, body, -0.86, 0.6, -0.12, 0.62);
      seams(b, m, body, -2.32, -1.14, 0.66); seam(b, m, body, -1.14, 0.82);
      return {
        surf: body, deck: { z: 2.47, w: 0.92, chord: 0.14, topY: () => 0.97 }, hood: { z: -1.72, topY: body.topY }, roof: { z: -0.2, y: cab.topY(-0.2) },
        skirt: { z0: -0.74, z1: 0.74, x: 1.1, y: -0.2 }, front: { z: -2.6, y: -0.14, w: 1.04 }, rear: { z: 2.52, y: -0.16, w: 0.9 },
        nozzles: [[-0.62, -0.18, 2.38], [0.62, -0.18, 2.38]],
        tops: [[body, -2.48, -1.14], [cab, -0.56, 0.56]], side: { fn: body.sideX, z0: -0.84, z1: 0.66, y0: -0.04, y1: 0.55 }
      };
    },

    // Raptor 4x4: open-top trail jeep
    jeep(b, m, g) {
      const body = L.body(b, { keys: [[-2.08, -0.14, 0.28, 0.8, 0.52, 0.7], [-1.9, -0.22, 0.3, 0.83, 0.58, 0.72], [-0.7, -0.24, 0.32, 0.89, 0.62, 0.8], [-0.45, -0.24, 0.32, 0.93, 0.58, 0.86], [2.1, -0.18, 0.32, 0.93, 0.56, 0.86]],
        arches: arches(g, -0.25, 0.73), inner: g.track - 0.36, flare: 0, round: [0.1, 0.08], crown: 0.025, sharp: 0.75 }, m.paint, m.well);
      cockpit(b, m, body, -0.5, 1.92, 0.78, 0.2, 1);
      seat(b, m, -0.3, body.topY(1.2, 0.3) - 0.02, 1.2, 0.9); seat(b, m, 0.3, body.topY(1.2, 0.3) - 0.02, 1.2, 0.9);
      // windscreen frame
      const glass = mesh(new T.BoxGeometry(1.56, 0.52, 0.025), m.glass, b, 0, 0.92, -0.52, false); glass.rotation.x = 0.16; glass.renderOrder = 2;
      bar(b, m.paint, [[-0.82, 0.6, -0.57], [-0.8, 1.2, -0.47], [-0.72, 1.24, -0.46], [0.72, 1.24, -0.46], [0.8, 1.2, -0.47], [0.82, 0.6, -0.57]], 0.052, 0.02);
      bar(b, m.paint, [[-0.8, 0.64, -0.56], [0.8, 0.64, -0.56]], 0.04);
      for (const s of [-1, 1]) {
        tube(b, m.well, [s * 0.35, 0.67, -0.585], [s * 0.05, 0.9, -0.54], 0.009);
        bar(b, m.cage, [[s * 0.8, 1.22, -0.45], [s * 0.8, 1.3, 0.2], [s * 0.8, 1.31, 1.05], [s * 0.8, 1.18, 1.35], [s * 0.82, 0.55, 1.88]], 0.062, 0.05);
        bar(b, m.cage, [[s * 0.82, 0.55, 0.52], [s * 0.8, 1.3, 0.45]], 0.062);
        for (const z of [-g.ws, g.ws]) fender(b, m.flare, s, z, -0.25, 0.73, 0.82, 1.38, 0.38, PI - 0.38);
        rbox(b, m.flare, 0.34, 0.07, 1.06, s * 1.02, -0.28, 0, 0.025);
        mirror(b, m, s, 0.9, 0.7, -0.62);
        for (const z of [-0.42, 0.62]) rbox(b, m.trim, 0.03, 0.09, 0.07, s * (body.sideX(z, 0.4) + 0.01), 0.4, z, 0.012);
        roundLamp(b, m, s * 0.54, 0.3, -2.08, 0.11, -1);
        lamp(b, m, m.amber, s * 0.76, 0.3, edgeZ(body, 0.76, 0.3) + 0.01, 0.07, 0.1, -1);
        lamp(b, m, m.tail, s * 0.72, 0.28, 2.1, 0.13, 0.26, 1);
        for (let i = 0; i < 2; i++) rbox(b, m.trim, 0.07, 0.025, 0.16, s * 0.62, body.topY(-1.9 + i * 1.2, 0.62) + 0.012, -1.9 + i * 1.2, 0.008);
      }
      for (const z of [0.45, 1.05]) bar(b, m.cage, [[-0.8, 1.31, z], [0.8, 1.31, z]], 0.058);
      for (let i = -3; i <= 3; i++) rbox(b, m.well, 0.07, 0.28, 0.04, i * 0.105, 0.28, -2.09, 0.03);
      for (let i = -4; i <= 3; i++) rbox(b, m.chrome, 0.018, 0.3, 0.03, i * 0.105 + 0.052, 0.28, -2.088, 0.007);
      rbox(b, m.carbon, 1.96, 0.18, 0.24, 0, -0.07, -2.14, 0.07);
      rbox(b, m.steel, 0.85, 0.04, 0.3, 0, -0.2, -2.06, 0.015).rotation.x = 0.45;
      for (const s of [-1, 1]) mesh(new T.TorusGeometry(0.07, 0.024, 8, 18), m.accent, b, s * 0.55, -0.08, -2.28).rotation.y = PI / 2;
      rbox(b, m.carbon, 1.9, 0.16, 0.2, 0, -0.07, 2.12, 0.06);
      mesh(new T.TorusGeometry(0.34, 0.17, 14, 32), m.tyre, b, 0, 0.45, 2.28);
      cyl(b, m.steel, 0.22, 0.14, 0, 0.45, 2.3, 'z'); cyl(b, m.chrome, 0.07, 0.2, 0, 0.45, 2.34, 'z');
      plate(b, -0.06, 2.22, 1, 'RAPTOR');
      door(b, m, body, -0.45, 0.62, -0.14, 0.52);
      seams(b, m, body, -1.95, -0.75, 0.46); seam(b, m, body, -0.7, 0.74);
      return {
        surf: body, deck: { z: 2.08, w: 0.82, topY: body.topY }, hood: { z: -1.35, topY: body.topY }, roof: { z: 0.72, y: 1.34 },
        skirt: { z0: -0.62, z1: 0.62, x: 0.96, y: -0.2 }, front: { z: -2.22, y: -0.13, w: 0.94 }, rear: { z: 2.18, y: -0.16, w: 0.82 },
        nozzles: [[-0.62, -0.17, 2.06], [0.62, -0.17, 2.06]],
        tops: [[body, -2.06, -0.72]], side: { fn: body.sideX, z0: -0.5, z1: 0.62, y0: -0.08, y1: 0.46 }
      };
    },

    // Inferno: chopped hot rod with open front wheels
    hotrod(b, m, g) {
      const body = L.body(b, { keys: [[-2.4, -0.18, 0.03, 0.37, 0.25, 0.28], [-1.6, -0.2, 0.07, 0.46, 0.33, 0.35], [-0.5, -0.22, 0.1, 0.58, 0.42, 0.46], [0.25, -0.24, 0.16, 0.95, 0.47, 0.76], [1.65, -0.23, 0.25, 1.0, 0.52, 0.78], [2.37, -0.06, 0.2, 0.82, 0.4, 0.62]],
        arches: [{ z: g.ws, y: -0.2, r: 0.63 }], inner: g.track - 0.4, flare: 0.07, round: [0.12, 0.3], crown: 0.075 }, m.paint, m.well);
      const cab = L.cabin(b, body, { roof: [[-0.18, 0.46], [0.16, 0.94], [0.45, 1.06], [1.1, 1.05], [1.45, 0.9], [1.82, 0.5]], base: 0.7, top: 0.56, paintRoof: [0.36, 1.36], solid: 1.2, frame: 0.038 }, m);
      cockpit(b, m, body, -0.1, 1.2, 0.64, 0.75, 0.88);
      rbox(b, m.chrome, 0.7, 0.52, 0.1, 0, 0.06, -2.41, 0.15);
      rbox(b, m.well, 0.58, 0.42, 0.05, 0, 0.06, -2.455, 0.11);
      for (let i = -5; i <= 5; i++) rbox(b, m.chrome, 0.016, 0.4 - Math.abs(i) * 0.012, 0.025, i * 0.05, 0.06, -2.485, 0.006);
      ball(b, m.chrome, 0.035, 0, 0.36, -2.4);
      const axle = g.wy + 0.1;
      bar(b, m.chrome, [[-g.track + 0.1, axle, -g.ws], [-0.4, axle - 0.1, -g.ws], [0.4, axle - 0.1, -g.ws], [g.track - 0.1, axle, -g.ws]], 0.055);
      for (const s of [-1, 1]) {
        bar(b, m.chrome, [[s * 0.8, axle, -g.ws], [s * 0.5, -0.12, -0.5]], 0.035);
        tube(b, m.chrome, [s * 0.42, 0.1, -1.95], [s * 0.7, 0.24, -2.02], 0.025);
        ball(b, m.chrome, 0.15, s * 0.74, 0.26, -1.98, 1, 1, 1.35);
        ball(b, m.head, 0.118, s * 0.74, 0.26, -2.14, 1, 1, 0.45);
        for (let i = 0; i < 4; i++) {
          const z = -1.62 + i * 0.27;
          bar(b, m.chrome, [[s * 0.42, 0.2, z], [s * 0.68, 0.2, z + 0.04], [s * 0.78, 0.02, z + 0.16], [s * 0.86, -0.14, z + 0.34]], 0.058, 0.02);
        }
        bar(b, m.chrome, [[s * 0.86, -0.15, -1.3], [s * 0.9, -0.17, -0.5], [s * 1.0, -0.18, 0.2], [s * 1.0, -0.18, 0.86]], 0.1, 0.05);
        cyl(b, m.well, 0.075, 0.03, s * 1.0, -0.18, 0.955, 'z');
        lamp(b, m, m.tail, s * 0.46, 0.24, edgeZ(body, 0.46, 0.24, true) - 0.01, 0.2, 0.1, 1);
        mirror(b, m, s, 0.76, 0.56, 0.0);
        for (let i = 0; i < 6; i++) rbox(b, m.well, 0.02, 0.12, 0.03, s * (body.sideX(-1.9 + i * 0.1, 0.2) + 0.004), 0.17, -1.9 + i * 0.1, 0.008).rotation.x = -0.35;
      }
      rbox(b, m.chrome, 1.28, 0.09, 0.14, 0, -0.07, 2.35, 0.04);
      plate(b, 0.08, 2.375, 1, 'INFERNO');
      door(b, m, body, 0.2, 0.98, -0.16, 0.36);
      seams(b, m, body, -2.28, -0.4, 0.2); seam(b, m, body, 1.9, 0.62);
      return {
        surf: body, deck: { z: 2.32, w: 0.68, topY: body.topY }, hood: { z: -1.08, topY: body.topY }, roof: { z: 0.78, y: cab.topY(0.78) },
        skirt: { z0: -0.06, z1: 1.0, x: 0.95, y: -0.25 }, front: { z: -2.42, y: -0.18, w: 0.5 }, rear: { z: 2.37, y: -0.12, w: 0.7 },
        nozzles: [[-0.48, -0.08, 2.24], [0.48, -0.08, 2.24]],
        tops: [[body, -2.36, -0.22], [cab, 0.36, 1.36], [body, 1.85, 2.34]], side: { fn: body.sideX, z0: -2.15, z1: 0.35, y0: -0.16, y1: 0.34 },
        stockDecal: 'flames', stockHood: 'blower', number: { z0: 0.35, z1: 0.9, y0: -0.05, y1: 0.35 }
      };
    },

    // Starjet: rocket-powered prototype
    jet(b, m, g) {
      const body = L.body(b, { keys: [[-2.8, 0.03, 0.07, 0.04, 0.11, 0.025], [-2.2, -0.09, 0.07, 0.31, 0.24, 0.2], [-1.2, -0.2, 0.08, 0.55, 0.39, 0.38], [0.0, -0.22, 0.1, 0.66, 0.46, 0.45], [1.2, -0.2, 0.13, 0.68, 0.5, 0.46], [2.35, -0.1, 0.15, 0.52, 0.42, 0.36]],
        flare: 0, round: [0, 0.16], crown: 0.1, inner: 0.3 }, m.paint, m.carbon);
      const cab = L.cabin(b, body, { roof: [[-1.45, 0.38], [-0.9, 0.7], [-0.3, 0.88], [0.35, 0.84], [1.25, 0.58]], base: 0.4, top: 0.26, crown: 0.09, frame: 0.024 }, m);
      topRibbon(b, m.well, body, -1.35, 1.1, -0.38, 0.38, 0.006);
      const yb = body.topY(-0.2, 0) - 0.14;
      seat(b, m, 0, yb, -0.1, 0.8); driver(b, m, 0, yb, -0.16, 0.8);
      tube(b, m.chrome, [0, 0.08, -3.1], [0, 0.07, -2.75], 0.008, 0.025);
      const axle = g.wy + 0.1;
      for (const s of [-1, 1]) {
        // engine pods with open intakes
        const pod = new T.LatheGeometry([[0.001, -0.62], [0.17, -0.62], [0.215, -0.74], [0.25, -0.72], [0.285, -0.5], [0.28, 0.2], [0.23, 0.72], [0.16, 0.95], [0.001, 0.98]].map(p => new T.Vector2(p[0], p[1])), 28);
        pod.rotateX(PI / 2); mesh(pod, m.paint, b, s * 0.75, 0.02, 0.15);
        mesh(new T.TorusGeometry(0.232, 0.024, 10, 28), m.chrome, b, s * 0.75, 0.02, -0.58);
        cyl(b, m.well, 0.19, 0.04, s * 0.75, 0.02, -0.49, 'z');
        ball(b, m.chrome, 0.07, s * 0.75, 0.02, -0.52, 1, 1, 2);
        cyl(b, m.glow, 0.1, 0.03, s * 0.75, 0.02, 1.13, 'z');
        for (const z of [-g.ws, g.ws]) {
          for (const [x, y, dz] of [[0.4, 0.12, -0.25], [0.4, -0.14, 0.25]]) tube(b, m.chrome, [s * x, y, z + dz], [s * (g.track - 0.22), axle, z], 0.035);
          fender(b, m.paint, s, z, axle, g.r + 0.09, 0.85, 1.35, 0.5, PI - 0.62);
          tube(b, m.carbon, [s * 0.4, 0.2, z], [s * 0.9, axle + g.r + 0.1, z], 0.028);
        }
        const fin = new T.Group(); fin.position.set(s * 0.4, 0.34, 0); fin.rotation.z = -s * 0.42; b.add(fin);
        profile(fin, m.paint, [[1.15, 0], [1.95, 0.86], [2.42, 0.9], [2.28, 0.02]], 0.06, 0.022);
        profile(fin, m.accent, [[1.93, 0.8], [2.0, 0.87], [2.41, 0.9], [2.4, 0.82]], 0.075, 0.018);
        const wing = new T.Shape(); wing.moveTo(0, -0.55); wing.lineTo(0.72, 0.28); wing.lineTo(0.72, 0.6); wing.lineTo(0, 0.45);
        const wg = new T.ExtrudeGeometry(wing, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 2 });
        wg.rotateX(PI / 2); if (s < 0) { wg.rotateZ(PI); wg.translate(0, -0.04, 0); }
        const wm = mesh(wg, m.paint, b, s * 0.52, 0.12, 1.65); if (s < 0) wm.material.side = T.DoubleSide;
        rbox(b, m.tail, 0.04, 0.05, 0.28, s * 1.25, 0.1, 2.08, 0.014);
        const led = [];
        for (let i = 0; i <= 5; i++) { const z = -2.35 + i * 0.12; led.push([s * (body.sideX(z, 0.09) + 0.006), 0.09, z]); }
        line(b, m.head, led, 0.018);
      }
      const bell = new T.LatheGeometry([[0.27, 0], [0.31, 0.12], [0.36, 0.3], [0.43, 0.5], [0.45, 0.52]].map(p => new T.Vector2(p[0], p[1])), 36);
      bell.rotateX(PI / 2); mesh(bell, std(0x8d96a3, 0.25, 1, { side: T.DoubleSide }), b, 0, 0.14, 2.26);
      for (const [z, r] of [[2.4, 0.33], [2.56, 0.39]]) mesh(new T.TorusGeometry(r, 0.022, 8, 36), m.chrome, b, 0, 0.14, z);
      mesh(new T.CircleGeometry(0.27, 24), m.glow, b, 0, 0.14, 2.37, false);
      seams(b, m, body, 1.3, 2.2, 0.2); seam(b, m, body, -1.55, 0.35); seam(b, m, body, 1.35, 0.4);
      return {
        surf: body, deck: { z: 2.25, w: 0.5, topY: body.topY }, hood: { z: 1.62, topY: body.topY }, roof: { z: -0.15, y: cab.topY(-0.15) },
        skirt: { z0: -0.75, z1: 0.9, x: 0.66, y: -0.24 }, front: { z: -2.2, y: -0.14, w: 0.5 }, rear: { z: 2.32, y: -0.16, w: 0.5 },
        nozzles: [[0, 0.14, 2.62]], jet: true,
        tops: [[body, -2.7, -1.5], [body, 1.3, 2.3]], side: { fn: body.sideX, z0: -1.75, z1: -0.8, y0: -0.1, y1: 0.28 }
      };
    },

    // Dune Hopper: tube-frame buggy
    buggy(b, m, g) {
      const spec = keys => ({ keys, flare: 0, round: [0.12, 0.12], inner: 0.3, crown: 0.04 });
      const nose = L.body(b, spec([[-2.05, -0.08, 0.0, 0.36, 0.1, 0.26], [-1.5, -0.16, 0.09, 0.62, 0.3, 0.46], [-0.7, -0.18, 0.13, 0.74, 0.46, 0.54]]), m.paint, m.carbon);
      const tub = L.body(b, spec([[-0.8, -0.19, 0.04, 0.76, 0.14, 0.66], [1.0, -0.19, 0.04, 0.76, 0.14, 0.66]]), m.paint, m.carbon);
      const tail = L.body(b, spec([[0.85, -0.16, 0.12, 0.74, 0.38, 0.56], [1.6, -0.15, 0.16, 0.7, 0.46, 0.5], [2.05, -0.06, 0.14, 0.55, 0.34, 0.4]]), m.paint, m.carbon);
      topRibbon(b, m.well, tub, -0.72, 0.84, -0.64, 0.64, 0.006);
      seat(b, m, -0.32, 0.2, 0.42, 1.05); seat(b, m, 0.32, 0.2, 0.42, 1.05); driver(b, m, -0.32, 0.24, 0.38, 1.1);
      rbox(b, m.trim, 1.1, 0.08, 0.18, 0, 0.44, -0.62, 0.035);
      const axle = g.wy + 0.1;
      for (const s of [-1, 1]) {
        bar(b, m.cage, [[s * 0.7, 0.04, -0.86], [s * 0.66, 0.46, -0.72], [s * 0.56, 1.16, -0.18], [s * 0.56, 1.2, 0.82], [s * 0.6, 0.88, 1.14], [s * 0.66, 0.4, 1.8], [s * 0.6, 0.1, 2.08]], 0.052, 0.06);
        bar(b, m.cage, [[s * 0.68, 0.08, 0.8], [s * 0.56, 1.2, 0.82]], 0.045);
        bar(b, m.cage, [[s * 0.68, 0.1, -0.7], [s * 0.6, 0.76, 0.8]], 0.032);
        bar(b, m.cage, [[s * 0.72, -0.14, -0.9], [s * 0.96, -0.2, -0.6], [s * 0.96, -0.2, 0.7], [s * 0.72, -0.14, 0.95]], 0.052, 0.05);
        for (const z of [-g.ws, g.ws]) {
          for (const [y, dz] of [[0.0, -0.28], [0.0, 0.28], [-0.2, 0]]) tube(b, y < -0.1 ? m.steel : m.cage, [s * 0.42, y, z + dz], [s * (g.track - 0.24), axle, z], 0.032);
          fender(b, m.paint, s, z, axle + 0.08, g.r + 0.12, 0.88, 1.36, 0.5, PI - 0.5);
          tube(b, m.cage, [s * 0.55, 0.22, z], [s * 0.92, axle + g.r + 0.2, z], 0.028);
        }
        roundLamp(b, m, s * 0.34, 0.2, -1.86, 0.095, -1);
        lamp(b, m, m.tail, s * 0.34, 0.2, 2.045, 0.18, 0.09, 1);
        for (let i = 0; i < 3; i++) cyl(b, m.steel, 0.09, 0.18, s * 0.2, 0.46 + 0.012, 1.22 + i * 0.2, 'y', false, undefined, 14);
        bar(b, m.steel, [[s * 0.28, 0.42, 1.2], [s * 0.5, 0.34, 1.5], [s * 0.45, 0.08, 2.0]], 0.045);
      }
      for (const [y, z] of [[1.16, -0.18], [1.2, 0.82], [0.4, 1.8]]) bar(b, m.cage, [[-0.58, y, z], [0.58, y, z]], 0.048);
      const roofPanel = L.body(b, { keys: [[-0.2, 1.17, 1.19, 0.55, 1.22, 0.5], [0.82, 1.2, 1.22, 0.55, 1.26, 0.5]], flare: 0, round: [0.18, 0.1], inner: 0.2, crown: 0.045 }, m.paint, m.carbon);
      for (const x of [-0.36, -0.12, 0.12, 0.36]) roundLamp(b, m, x, 1.24, -0.19, 0.075, -1);
      bar(b, m.chrome, [[-0.62, -0.02, -1.95], [-0.45, -0.08, -2.16], [0.45, -0.08, -2.16], [0.62, -0.02, -1.95]], 0.052);
      tube(b, m.chrome, [-0.5, 1.2, 0.84], [-0.52, 2.15, 1.0], 0.008);
      mesh(new T.PlaneGeometry(0.3, 0.17), std(0xff6a1a, 0.7, 0, { side: T.DoubleSide }), b, -0.52, 2.06, 1.15, false).rotation.y = PI / 2;
      plate(b, 0.04, 2.06, 1, 'HOPPER');
      seams(b, m, nose, -1.85, -0.85, 0.22);
      return {
        surf: tail, deck: { z: 2.02, w: 0.62, topY: tail.topY }, hood: { z: 1.45, topY: tail.topY }, roof: { z: 0.34, y: roofPanel.topY(0.34) },
        skirt: { z0: -0.72, z1: 0.76, x: 0.8, y: -0.2 }, front: { z: -2.1, y: -0.12, w: 0.6 }, rear: { z: 2.05, y: -0.12, w: 0.55 },
        nozzles: [[-0.3, 0.02, 2.05], [0.3, 0.02, 2.05]],
        tops: [[nose, -2.02, -0.74], [roofPanel, -0.18, 0.8], [tail, 0.9, 2.0]], side: { fn: tub.sideX, z0: -0.7, z1: 0.9, y0: -0.16, y1: 0.12 }
      };
    },

    // Titan V12: twin-jet dragster with a needle nose
    dragster(b, m, g) {
      const body = L.body(b, { keys: [[-3.15, -0.12, -0.02, 0.22, 0.04, 0.16], [-2.4, -0.2, 0.02, 0.38, 0.14, 0.28], [-1.4, -0.23, 0.07, 0.5, 0.27, 0.38], [-0.4, -0.24, 0.12, 0.74, 0.4, 0.58], [0.8, -0.24, 0.16, 0.8, 0.5, 0.64], [1.9, -0.22, 0.24, 0.76, 0.5, 0.6], [2.6, -0.12, 0.2, 0.6, 0.38, 0.45]],
        flare: 0, round: [0.14, 0.2], crown: 0.08, inner: 0.3 }, m.paint, m.carbon);
      const cab = L.cabin(b, body, { roof: [[-0.85, 0.38], [-0.4, 0.74], [0.05, 0.94], [0.55, 0.96], [1.15, 0.74], [1.5, 0.54]], base: 0.52, top: 0.34, paintRoof: [0.2, 0.62], crown: 0.07, frame: 0.032 }, m);
      cockpit(b, m, body, -0.75, 1.0, 0.46, 0.35, 0.76);
      const axle = g.wy + 0.1;
      for (const s of [-1, 1]) {
        // jet turbines riding over the rear wheels' inner side
        const pod = new T.LatheGeometry([[0.001, -0.9], [0.18, -0.9], [0.27, -1.02], [0.31, -0.98], [0.34, -0.7], [0.33, 0.35], [0.27, 0.8], [0.19, 1.0], [0.001, 1.02]].map(p => new T.Vector2(p[0], p[1])), 28);
        pod.rotateX(PI / 2); mesh(pod, m.steel, b, s * 0.5, 0.58, 1.55);
        mesh(new T.TorusGeometry(0.29, 0.03, 10, 28), m.accent, b, s * 0.5, 0.58, 0.56);
        cyl(b, m.well, 0.23, 0.04, s * 0.5, 0.58, 0.66, 'z');
        ball(b, m.chrome, 0.09, s * 0.5, 0.58, 0.62, 1, 1, 2);
        cyl(b, m.glow, 0.13, 0.03, s * 0.5, 0.58, 2.58, 'z');
        tube(b, m.carbon, [s * 0.34, 0.2, 1.55], [s * 0.48, 0.34, 1.55], 0.07);
        // open front wheels on slim arms, with a blade fender over each
        for (const z of [-g.ws, g.ws]) {
          for (const dz of [-0.24, 0.24]) tube(b, m.chrome, [s * 0.34, -0.04, z + dz], [s * (g.track - 0.24), axle, z], 0.032);
          fender(b, m.carbon, s, z, axle, g.r + 0.08, 0.86, 1.4, 0.7, PI - 0.9);
        }
        // exposed headers sweeping back along the nose
        for (let i = 0; i < 6; i++) {
          const z = -1.35 + i * 0.17, x = body.sideX(z, 0.1);
          bar(b, m.chrome, [[s * (x - 0.05), 0.14, z], [s * (x + 0.14), 0.15, z + 0.05], [s * (x + 0.24), 0.04, z + 0.2]], 0.04, 0.018);
        }
        // swept side pods and light strips
        rbox(b, m.paint, 0.26, 0.2, 1.7, s * 0.82, -0.08, 0.05, 0.09);
        rbox(b, m.head, 0.03, 0.025, 1.2, s * 0.955, -0.04, 0.05, 0.008);
        lamp(b, m, m.head, s * 0.15, -0.04, -3.1, 0.1, 0.05, -1);
        lamp(b, m, m.tail, s * 0.38, 0.08, edgeZ(body, 0.38, 0.08, true) - 0.01, 0.16, 0.08, 1);
        // tall tail fins carrying the wing end plates
        const fin = new T.Group(); fin.position.set(s * 0.9, 0.2, 0); b.add(fin);
        profile(fin, m.paint, [[1.75, 0], [2.4, 0.92], [3.0, 0.94], [2.75, 0.05]], 0.06, 0.02);
        profile(fin, m.accent, [[2.38, 0.86], [2.43, 0.93], [3.0, 0.94], [2.98, 0.87]], 0.075, 0.016);
        mirror(b, m, s, 0.58, 0.56, -0.5);
      }
      rbox(b, m.carbon, 1.5, 0.05, 0.34, 0, -0.19, -3.0, 0.018);
      rbox(b, m.paint, 1.86, 0.055, 0.3, 0, 0.98, 2.72, 0.02);
      plate(b, -0.04, 2.62, 1, 'TITAN');
      seams(b, m, body, -2.9, -1.0, 0.14); seam(b, m, body, -0.95, 0.5);
      return {
        surf: body, deck: { z: 2.5, w: 0.56, topY: body.topY }, hood: { z: -1.7, topY: body.topY }, roof: { z: 0.4, y: cab.topY(0.4) },
        skirt: { z0: -0.8, z1: 0.9, x: 0.94, y: -0.22 }, front: { z: -3.0, y: -0.16, w: 0.5 }, rear: { z: 2.6, y: -0.15, w: 0.55 },
        nozzles: [[-0.5, 0.58, 2.66], [0.5, 0.58, 2.66]],
        tops: [[body, -3.1, -0.9], [cab, 0.2, 0.62], [body, 1.5, 2.5]], side: { fn: body.sideX, z0: -0.3, z1: 0.8, y0: -0.1, y1: 0.36 },
        stockDecal: 'flames', stockWing: 'none'
      };
    },

    // Lunar One: pressurised moon rover
    rover(b, m, g) {
      const body = L.body(b, { keys: [[-1.85, -0.17, -0.04, 0.64, 0.1, 0.5], [-1.35, -0.22, 0.02, 0.84, 0.2, 0.68], [1.6, -0.22, 0.02, 0.86, 0.2, 0.7], [2.0, -0.13, 0.02, 0.72, 0.16, 0.56]],
        flare: 0, round: [0.2, 0.18], inner: 0.3, crown: 0.025, sharp: 0.5 }, m.paint, m.carbon);
      const module = L.body(b, { keys: [[0.42, 0.14, 0.24, 0.58, 0.46, 0.42], [0.75, 0.14, 0.3, 0.7, 0.6, 0.52], [1.5, 0.14, 0.3, 0.7, 0.6, 0.52], [1.82, 0.14, 0.22, 0.55, 0.38, 0.4]],
        flare: 0, round: [0.15, 0.15], inner: 0.2, crown: 0.07, sharp: 0.3 }, m.foil, m.carbon);
      const yb = 0.22;
      seat(b, m, 0, yb, -0.34, 0.95); driver(b, m, 0, yb + 0.02, -0.4, 1.05);
      const dome = mesh(new T.SphereGeometry(0.68, 40, 24, 0, PI * 2, 0, PI * 0.58), m.glass, b, 0, 0.42, -0.45, false); dome.scale.set(1, 1.0, 1.1); dome.renderOrder = 2;
      const ring = mesh(new T.TorusGeometry(0.66, 0.065, 12, 48), m.chrome, b, 0, 0.24, -0.45); ring.rotation.x = PI / 2; ring.scale.y = 1.1;
      cyl(b, m.carbon, 0.64, 0.08, 0, 0.19, -0.45, 'y');
      const arch = [];
      for (let i = 0; i <= 12; i++) { const a = -1.25 + i / 12 * 2.5; arch.push([Math.sin(a) * 0.685, 0.42 + Math.cos(a) * 0.685, -0.45]); }
      bar(b, m.chrome, arch, 0.025);
      const cells = M.canvasTexture(128, 256, x => {
        x.fillStyle = '#b8c2cf'; x.fillRect(0, 0, 128, 256);
        for (let i = 0; i < 4; i++) for (let j = 0; j < 8; j++) {
          const gr = x.createLinearGradient(i * 32, j * 32, i * 32 + 30, j * 32 + 30); gr.addColorStop(0, '#1b3f86'); gr.addColorStop(1, '#0a1c46');
          x.fillStyle = gr; x.fillRect(i * 32 + 2, j * 32 + 2, 28, 28);
        }
      });
      const panel = std(0xffffff, 0.18, 0.55, { map: cells }), axle = g.wy + 0.1;
      for (const s of [-1, 1]) {
        const wingGroup = new T.Group(); wingGroup.position.set(s * 1.04, 0.74, 1.12); wingGroup.rotation.z = s * 0.18; b.add(wingGroup);
        rbox(wingGroup, m.chrome, 0.78, 0.04, 1.45, 0, 0, 0, 0.012);
        mesh(new T.PlaneGeometry(0.74, 1.4), panel, wingGroup, 0, 0.026, 0, false).rotation.x = -PI / 2;
        tube(b, m.chrome, [s * 0.6, 0.4, 1.1], [s * 0.95, 0.71, 1.1], 0.045);
        for (const z of [-g.ws, g.ws]) {
          bar(b, m.cage, [[s * 0.6, 0.02, z * 0.55], [s * 0.82, 0.14, z * 0.82], [s * (g.track - 0.25), axle, z]], 0.065, 0.05);
          ball(b, m.steel, 0.11, s * 0.74, 0.07, z * 0.7);
          fender(b, m.paint, s, z, axle + 0.04, g.r + 0.12, 0.9, 1.42, 0.55, PI - 0.55);
          tube(b, m.cage, [s * 0.7, 0.2, z * 0.9], [s * 0.95, axle + g.r + 0.16, z], 0.025);
        }
        lamp(b, m, m.head, s * 0.4, -0.02, edgeZ(body, 0.4, -0.02) - 0.005, 0.28, 0.08, -1);
        lamp(b, m, m.tail, s * 0.4, 0.0, edgeZ(body, 0.4, 0.0, true) + 0.005, 0.22, 0.07, 1);
        cyl(b, m.foil, 0.13, 0.72, s * 0.78, 0.17, 0.35, 'z', false, undefined, 10);
        for (const z of [0.05, 0.65]) mesh(new T.TorusGeometry(0.132, 0.018, 8, 20), m.chrome, b, s * 0.78, 0.17, z);
      }
      tube(b, m.cage, [0.55, 0.5, 1.6], [0.6, 1.55, 1.68], 0.028);
      const dish = mesh(new T.SphereGeometry(0.34, 28, 10, 0, PI * 2, 0, PI / 2.7), std(0xeef2f7, 0.28, 0.5, { side: T.DoubleSide }), b, 0.6, 1.88, 1.6);
      dish.rotation.x = PI * 0.8;
      tube(b, m.chrome, [0.6, 1.58, 1.66], [0.6, 1.7, 1.45], 0.01);
      tube(b, m.chrome, [-0.55, 0.5, 1.6], [-0.62, 1.9, 1.75], 0.012);
      ball(b, m.tail, 0.055, -0.62, 1.93, 1.753);
      bar(b, m.chrome, [[-0.6, -0.12, -1.75], [-0.4, -0.17, -1.98], [0.4, -0.17, -1.98], [0.6, -0.12, -1.75]], 0.045);
      seams(b, m, body, -1.75, -1.2, 0.3);
      return {
        surf: body, deck: { z: 1.98, w: 0.62, topY: body.topY }, hood: { z: -1.42, topY: body.topY }, roof: { z: -0.45, y: 1.1 },
        skirt: { z0: -0.85, z1: 0.9, x: 0.84, y: -0.23 }, front: { z: -1.9, y: -0.17, w: 0.62 }, rear: { z: 2.0, y: -0.17, w: 0.62 },
        nozzles: [[-0.3, -0.05, 1.98], [0.3, -0.05, 1.98]],
        tops: [[body, -1.82, -1.18], [module, 0.5, 1.75]], side: { fn: body.sideX, z0: -0.9, z1: 0.9, y0: -0.16, y1: 0.12 }
      };
    }
  };

  // ---------- detail helpers for the realistic cars ----------
  // a recessed grille: dark surround, black mesh, thin slats in front
  function grille(p, mats, w, h, x, y, z, dir, rows, cols, slat) {
    rbox(p, mats.trim, w + 0.05, h + 0.05, 0.07, x, y, z - dir * 0.012, Math.min(w, h) * 0.32);
    rbox(p, mats.well, w, h, 0.05, x, y, z + dir * 0.004, Math.min(w, h) * 0.28);
    for (let i = 0; i < rows; i++) rbox(p, slat || mats.carbon, w * 0.94, 0.014, 0.02, x, y - h / 2 + (i + 0.5) * h / rows, z + dir * 0.03, 0.005);
    for (let i = 0; i < (cols || 0); i++) rbox(p, slat || mats.carbon, 0.012, h * 0.92, 0.02, x - w / 2 + (i + 0.5) * w / cols, y, z + dir * 0.028, 0.004);
  }
  // LED strip that follows the nose or deck surface across x0..x1 at a fixed z
  function topLed(p, mat, surf, z, x0, x1, r) {
    const pts = [];
    for (let i = 0; i <= 8; i++) { const x = x0 + (x1 - x0) * i / 8; pts.push([x, surf.topY(z, x) + 0.012, z]); }
    line(p, mat, pts, r || 0.014);
  }
  // lamp unit lying on a sloped nose: dark housing following the surface with a lit edge
  function noseLamp(p, mats, surf, s, xIn, xOut, z0, z1, sweep) {
    const a = s > 0 ? xIn : -xOut, b = s > 0 ? xOut : -xIn;
    topRibbon(p, mats.trim, surf, z0, z1, a, b, 0.007);
    topRibbon(p, mats.reflector || mats.lens || (mats.lens = std(0xc9d2dc, 0.08, 0.85, { emissive: 0x2a2e33 })), surf, z0 + 0.025, z1 - 0.025, a + 0.025, b - 0.025, 0.012);
    const pts = [];
    for (let i = 0; i <= 6; i++) { const x = s * (xIn + (xOut - xIn) * i / 6), z = z0 + 0.03 + (sweep || 0) * i / 6; pts.push([x, surf.topY(z, x) + 0.017, z]); }
    line(p, mats.head, pts, 0.016);
    ball(p, mats.head, 0.045, s * (xIn + (xOut - xIn) * 0.35), surf.topY(z1 - 0.07, s * (xIn + (xOut - xIn) * 0.35)) + 0.01, z1 - 0.07, 1, 0.45, 1);
    if (mats.lensGlass) topRibbon(p, mats.lensGlass, surf, z0 + 0.012, z1 - 0.012, a + 0.012, b - 0.012, 0.026).renderOrder = 2;
  }
  // diffuser fins under the tail
  // y is the underside of the tail; the fins hang no lower than it
  function diffuser(p, mats, z, y, w, n) {
    rbox(p, mats.carbon, w * 2, 0.03, 0.4, 0, y + 0.01, z - 0.18, 0.01).rotation.x = -0.16;
    for (let i = 0; i <= n; i++) profile(p, mats.carbon, [[z - 0.36, y + 0.02], [z, y - 0.0], [z, y + 0.12], [z - 0.36, y + 0.06]], 0.018, 0.005, -w + i * 2 * w / n);
  }
  // side sill between the wheels
  function sill(p, mat, s, z0, z1, x, y) { rbox(p, mat, 0.07, 0.07, z1 - z0, s * x, y, (z0 + z1) / 2, 0.025); }
  function handle(p, mats, body, s, z, y) { rbox(p, mats.trim, 0.03, 0.03, 0.17, s * (body.sideX(z, y) + 0.012), y, z, 0.012); }

  // ---------- Season two: three new Ramp Rush machines ----------
  // Halden R4: compact four-wheel-drive rally hatch with flared arches, a roof light pod and mud flaps
  STYLES.yeti = (b, m, g) => {
    const body = L.body(b, { keys: [[-2.0, -0.16, 0.06, 0.84, 0.2, 0.66], [-1.82, -0.25, 0.12, 0.93, 0.31, 0.76], [-1.05, -0.27, 0.2, 0.95, 0.41, 0.8], [-0.4, -0.27, 0.23, 0.94, 0.45, 0.82],
      [0.7, -0.27, 0.25, 0.94, 0.47, 0.83], [1.55, -0.26, 0.27, 0.95, 0.48, 0.82], [1.98, -0.18, 0.25, 0.9, 0.46, 0.76]],
      arches: arches(g, -0.2, 0.55), inner: well(g), flare: 0.12, round: [0.2, 0.1], crown: 0.035, sharp: 0.3 }, m.paint, m.well);
    const cab = L.cabin(b, body, { roof: [[-1.0, 0.42], [-0.45, 0.86], [0.0, 0.98], [1.2, 0.99], [1.72, 0.9], [1.95, 0.5]], base: 0.8, top: 0.67, paintRoof: [-0.2, 1.6], pillar: [0.3, 0.42], solid: 1.36, frame: 0.032, crown: 0.03 }, m);
    cockpit(b, m, body, -0.95, 1.2, 0.74, 0.25, 0.86, 0.1);
    const orange = std(0xe86a12, 0.45, 0.1), lens = M.glow(0xfff4dc, 1.4);
    // face: hexagonal grille, lamps, skid plate, tow hook
    grille(b, m, 1.0, 0.22, 0, 0.0, -2.0, -1, 4, 9);
    for (const s of [-1, 1]) {
      lamp(b, m, m.head, s * 0.6, 0.15, edgeZ(body, 0.6, 0.15) + 0.03, 0.3, 0.1, -1);
      roundLamp(b, m, s * 0.58, -0.15, edgeZ(body, 0.58, -0.15) + 0.02, 0.05, -1);
    }
    rbox(b, m.steel, 1.5, 0.04, 0.5, 0, -0.28, -1.86, 0.02).rotation.x = 0.35;
    rbox(b, orange, 0.06, 0.12, 0.08, 0.4, -0.2, -2.06, 0.02);
    // bonnet louvres and a roof scoop
    for (let i = 0; i < 4; i++) rbox(b, m.well, 0.5, 0.012, 0.035, 0, body.topY(-1.4 + i * 0.08, 0) + 0.008, -1.4 + i * 0.08, 0.006);
    rbox(b, m.paint, 0.36, 0.09, 0.3, 0, cab.topY(0.3) + 0.04, 0.3, 0.04); rbox(b, m.well, 0.3, 0.06, 0.04, 0, cab.topY(0.3) + 0.04, 0.15, 0.02);
    // roof light pod
    rbox(b, m.carbon, 1.2, 0.17, 0.22, 0, cab.topY(-0.2) + 0.12, -0.2, 0.06);
    for (const x of [-0.42, -0.14, 0.14, 0.42]) { cyl(b, m.chrome, 0.075, 0.05, x, cab.topY(-0.2) + 0.12, -0.33, 'z'); cyl(b, lens, 0.062, 0.02, x, cab.topY(-0.2) + 0.12, -0.36, 'z'); }
    // roof spoiler over the hatch
    rbox(b, m.carbon, 1.36, 0.04, 0.34, 0, cab.topY(1.62) + 0.06, 1.72, 0.015).rotation.x = 0.12;
    for (const s of [-1, 1]) rbox(b, m.carbon, 0.03, 0.12, 0.3, s * 0.66, cab.topY(1.62) + 0.02, 1.7, 0.01);
    // tail
    for (const s of [-1, 1]) {
      lamp(b, m, m.tail, s * 0.7, 0.3, edgeZ(body, 0.7, 0.3, true) - 0.02, 0.14, 0.2, 1);
      mirror(b, m, s, 0.86, 0.5, -0.86);
      sill(b, m.carbon, s, -0.75, 0.75, 0.97, -0.26);
      for (const z of [-g.ws + 0.5, g.ws + 0.5]) {                                    // mud flaps behind each wheel
        rbox(b, m.well, 0.34, 0.34, 0.025, s * 0.98, -0.42, z, 0.01);
        rbox(b, orange, 0.32, 0.06, 0.03, s * 0.98, -0.56, z, 0.008);
      }
      handle(b, m, body, s, 0.38, 0.32);
    }
    rbox(b, m.trim, 1.3, 0.16, 0.06, 0, 0.05, 1.99, 0.04);
    rbox(b, m.carbon, 1.7, 0.14, 0.18, 0, -0.17, 1.92, 0.05);
    plate(b, 0.07, 2.01, 1, 'HALDEN');
    door(b, m, body, -0.7, 0.55, -0.18, 0.4);
    seams(b, m, body, -1.95, -1.02, 0.6); seam(b, m, body, -1.0, 0.76);
    return {
      surf: body, deck: { z: 1.72, w: 0.68, chord: 0.2, topY: () => cab.topY(1.62) + 0.05 }, hood: { z: -1.5, topY: body.topY }, roof: { z: 0.7, y: cab.topY(0.7) },
      skirt: { z0: -0.75, z1: 0.75, x: 0.98, y: -0.27 }, front: { z: -2.0, y: -0.18, w: 0.86 }, rear: { z: 1.98, y: -0.2, w: 0.82 },
      nozzles: [[0.55, -0.22, 1.9]],
      tops: [[body, -1.98, -1.02], [cab, -0.2, 1.6]], side: { fn: body.sideX, z0: -0.7, z1: 0.6, y0: -0.12, y1: 0.36 },
      stockWing: 'none'
    };
  };

  // Aurelio GT: long-bonnet grand tourer with a fastback tail and side gills
  STYLES.tempest = (b, m, g) => {
    const body = L.body(b, { keys: [[-2.5, -0.17, -0.04, 0.82, 0.1, 0.62], [-2.25, -0.26, 0.05, 0.94, 0.24, 0.74], [-1.6, -0.28, 0.13, 0.98, 0.32, 0.8], [-0.6, -0.29, 0.15, 0.95, 0.35, 0.82],
      [0.5, -0.29, 0.17, 0.96, 0.37, 0.82], [1.45, -0.28, 0.22, 1.0, 0.42, 0.82], [2.1, -0.24, 0.24, 0.97, 0.43, 0.78], [2.45, -0.12, 0.2, 0.88, 0.38, 0.68]],
      arches: arches(g, -0.19, 0.51), inner: well(g), flare: 0.07, round: [0.3, 0.22], crown: 0.05 }, m.paint, m.well);
    const cab = L.cabin(b, body, { roof: [[-0.8, 0.34], [-0.28, 0.7], [0.15, 0.81], [0.6, 0.8], [1.3, 0.62], [2.05, 0.42]], base: 0.74, top: 0.55, paintRoof: [0.02, 0.8], solid: 1.3, frame: 0.028, crown: 0.045 }, m);
    cockpit(b, m, body, -0.7, 1.1, 0.68, 0.45, 0.8, 0.16);
    // wide oval grille with chrome surround and horizontal bars
    rbox(b, m.chrome, 1.0, 0.25, 0.08, 0, -0.04, edgeZ(body, 0.5, -0.04) + 0.03, 0.11);
    grille(b, m, 0.92, 0.18, 0, -0.04, edgeZ(body, 0.5, -0.04) + 0.01, -1, 5, 0, m.chrome);
    for (const s of [-1, 1]) {
      noseLamp(b, m, body, s, 0.44, 0.82, -2.38, -2.2, 0.1);
      lamp(b, m, m.amber, s * 0.82, -0.1, edgeZ(body, 0.82, -0.1) + 0.02, 0.08, 0.035, -1);
      // side gills behind the front wheels
      for (let i = 0; i < 3; i++) rbox(b, m.chrome, 0.02, 0.02, 0.26, s * (body.sideX(-0.82, 0.02 + i * 0.07) + 0.008), 0.02 + i * 0.07, -0.82 - i * 0.02, 0.006);
      P.sidePatch(b, m.well, body.sideX, -0.98, -0.66, -0.02, 0.2, s);
      mirror(b, m, s, 0.86, 0.38, -0.6);
      sill(b, m.trim, s, -0.8, 0.8, 0.97, -0.25);
      handle(b, m, body, s, 0.5, 0.26);
      lamp(b, m, m.tail, s * 0.58, 0.25, edgeZ(body, 0.58, 0.25, true) - 0.01, 0.34, 0.05, 1);
    }
    rbox(b, m.tail, 0.5, 0.025, 0.03, 0, 0.25, 2.46, 0.01);
    // ducktail lip and diffuser
    const lip = []; for (let i = 0; i <= 8; i++) { const x = -0.72 + i * 0.18; lip.push([x, body.topY(2.3, x) + 0.025, 2.3]); }
    line(b, m.paint, lip, 0.03);
    diffuser(b, m, 2.4, -0.14, 0.6, 5);
    for (let i = 0; i < 4; i++) rbox(b, m.well, 0.7, 0.012, 0.04, 0, body.topY(-1.7 + i * 0.09, 0) + 0.008, -1.7 + i * 0.09, 0.006);
    plate(b, 0.08, 2.43, 1, 'AURELIO');
    door(b, m, body, -0.55, 0.62, -0.18, 0.3);
    seams(b, m, body, -2.4, -0.95, 0.5); seam(b, m, body, 2.0, 0.66);
    return {
      surf: body, deck: { z: 2.35, w: 0.7, topY: body.topY }, hood: { z: -1.45, topY: body.topY }, roof: { z: 0.4, y: cab.topY(0.4) },
      skirt: { z0: -0.85, z1: 0.85, x: 0.99, y: -0.28 }, front: { z: -2.48, y: -0.2, w: 0.84 }, rear: { z: 2.45, y: -0.18, w: 0.72 },
      nozzles: [[-0.42, -0.17, 2.3], [0.42, -0.17, 2.3]],
      tops: [[body, -2.45, -0.95], [cab, 0.02, 0.8], [body, 2.0, 2.4]], side: { fn: body.sideX, z0: -0.6, z1: 0.6, y0: -0.16, y1: 0.24 },
      stockWing: 'none'
    };
  };

  // Lumen E: low electric hypercar with full-width light bars, a teardrop canopy and aero blades
  STYLES.prism = (b, m, g) => {
    const body = L.body(b, { keys: [[-2.45, -0.21, -0.12, 0.8, -0.04, 0.56], [-2.15, -0.27, -0.03, 0.97, 0.12, 0.74], [-1.45, -0.28, 0.06, 1.02, 0.28, 0.76, 0.0], [-0.75, -0.29, 0.03, 0.94, 0.18, 0.76],
      [0.4, -0.29, 0.05, 0.96, 0.22, 0.78], [1.4, -0.28, 0.2, 1.06, 0.41, 0.84], [2.0, -0.25, 0.22, 1.03, 0.42, 0.82], [2.4, -0.14, 0.2, 0.94, 0.38, 0.76]],
      arches: arches(g, -0.17, 0.5), inner: well(g), flare: 0.08, round: [0.38, 0.18], crown: 0.04 }, m.paint, m.well);
    const cab = L.cabin(b, body, { roof: [[-1.3, 0.2], [-0.7, 0.58], [-0.1, 0.72], [0.45, 0.71], [1.15, 0.52], [1.8, 0.4]], base: 0.66, top: 0.44, paintRoof: [-0.05, 0.62], solid: 1.05, frame: 0.024, crown: 0.05 }, m);
    cockpit(b, m, body, -1.15, 0.95, 0.6, 0.1, 0.76, 0.18);
    const white = M.glow(0xeaf6ff, 2.6), ice = M.glow(0x5fd8ff, 2.2);
    // full-width front light bar and a hairline accent below it
    topLed(b, white, body, -2.32, -0.74, 0.74, 0.024);
    topLed(b, ice, body, -2.2, -0.7, 0.7, 0.007);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) rbox(b, white, 0.12, 0.012, 0.03, s * (0.6 + i * 0.05), -0.02 - i * 0.03, edgeZ(body, 0.65, -0.05) + 0.03, 0.004);
      P.sidePatch(b, m.well, body.sideX, 0.35, 0.95, -0.16, 0.16, s);                // side air channel
      rbox(b, m.carbon, 0.05, 0.03, 0.72, s * (body.sideX(0.65, 0.0) + 0.03), 0.0, 0.65, 0.01);
      mirror(b, m, s, 0.72, 0.36, -0.72);
      sill(b, m.carbon, s, -0.85, 0.85, 0.98, -0.27);
    }
    rbox(b, m.well, 1.1, 0.11, 0.05, 0, -0.15, -2.42, 0.04);
    rbox(b, m.carbon, 1.5, 0.03, 0.32, 0, -0.27, -2.22, 0.012);                       // splitter
    // rear: light bar across the tail, a small ducktail and a deep diffuser
    rbox(b, m.trim, 1.6, 0.12, 0.05, 0, 0.26, 2.39, 0.04);
    rbox(b, m.tail, 1.56, 0.03, 0.04, 0, 0.27, 2.415, 0.01);
    topLed(b, M.glow(0xff2a2a, 2.4), body, 2.32, -0.74, 0.74, 0.01);
    diffuser(b, m, 2.36, -0.16, 0.7, 6);
    for (let i = 0; i < 6; i++) rbox(b, m.trim, 0.8 - i * 0.05, 0.018, 0.05, 0, cab.topY(1.2 + i * 0.1) + 0.01, 1.2 + i * 0.1, 0.006);
    plate(b, 0.08, 2.42, 1, 'LUMEN');
    door(b, m, body, -0.95, 0.35, -0.18, 0.18);
    seams(b, m, body, -2.3, -1.25, 0.42); seam(b, m, body, 1.9, 0.72);
    return {
      surf: body, deck: { z: 2.3, w: 0.8, topY: body.topY }, hood: { z: 1.75, topY: body.topY }, roof: { z: 0.2, y: cab.topY(0.2) },
      skirt: { z0: -0.85, z1: 0.85, x: 0.99, y: -0.28 }, front: { z: -2.43, y: -0.2, w: 0.86 }, rear: { z: 2.4, y: -0.18, w: 0.78 },
      nozzles: [[-0.2, -0.33, 1.5], [0.2, -0.33, 1.5]],
      tops: [[body, -2.4, -1.25], [cab, -0.05, 0.62], [body, 1.85, 2.38]], side: { fn: body.sideX, z0: -0.9, z1: 0.3, y0: -0.16, y1: 0.18 },
      stockWing: 'none'
    };
  };

  // ---------- Lap Race roster: realistic road and race cars ----------
  // Corvo HT: front-drive hot hatch
  STYLES.kite = (b, m, g) => {
    const body = L.body(b, { keys: [[-2.0, -0.3, -0.03, 0.84, 0.1, 0.66], [-1.83, -0.38, 0.05, 0.91, 0.22, 0.75], [-1.2, -0.4, 0.12, 0.93, 0.3, 0.79], [-0.5, -0.4, 0.15, 0.92, 0.33, 0.8],
      [0.7, -0.4, 0.17, 0.93, 0.35, 0.8], [1.5, -0.39, 0.19, 0.94, 0.36, 0.79], [1.94, -0.32, 0.18, 0.89, 0.34, 0.74]],
      arches: arches(g, -0.22, 0.42), inner: well(g), flare: 0.05, round: [0.22, 0.1], crown: 0.035, sharp: 0.2 }, m.paint, m.well);
    const cab = L.cabin(b, body, { roof: [[-0.95, 0.31], [-0.42, 0.66], [0.02, 0.77], [0.95, 0.77], [1.45, 0.69], [1.92, 0.38]], base: 0.78, top: 0.62, paintRoof: [-0.15, 1.3], pillar: [0.36, 0.48], solid: 1.28, frame: 0.03 }, m);
    cockpit(b, m, body, -0.9, 1.1, 0.72, 0.3, 0.8, 0.16);
    grille(b, m, 0.9, 0.1, 0, 0.0, edgeZ(body, 0.45, 0.0) + 0.02, -1, 3, 0);
    grille(b, m, 1.2, 0.17, 0, -0.24, edgeZ(body, 0.6, -0.24) + 0.02, -1, 3, 12);
    rbox(b, std(0xd8141a, 0.4, 0.1), 0.86, 0.016, 0.02, 0, 0.063, edgeZ(body, 0.43, 0.06) - 0.005, 0.006);   // red pinstripe
    for (const s of [-1, 1]) {
      noseLamp(b, m, body, s, 0.4, 0.8, -1.95, -1.79, 0.07);
      lamp(b, m, m.tail, s * 0.66, 0.28, edgeZ(body, 0.66, 0.28, true) - 0.03, 0.26, 0.08, 1);
      mirror(b, m, s, 0.84, 0.42, -0.86);
      sill(b, m.carbon, s, -0.75, 0.75, 0.94, -0.38);
      handle(b, m, body, s, 0.3, 0.26);
    }
    rbox(b, m.carbon, 1.24, 0.035, 0.3, 0, cab.topY(1.45) + 0.03, 1.55, 0.012).rotation.x = 0.16;
    rbox(b, m.trim, 1.0, 0.11, 0.05, 0, 0.1, 1.97, 0.035);
    diffuser(b, m, 1.92, -0.32, 0.5, 4);
    plate(b, -0.05, 1.99, 1, 'CORVO');
    door(b, m, body, -0.85, 0.5, -0.3, 0.3);
    seams(b, m, body, -1.95, -1.05, 0.55); seam(b, m, body, -1.03, 0.74);
    return {
      surf: body, deck: { z: 1.55, w: 0.62, chord: 0.2, topY: () => cab.topY(1.45) + 0.04 }, hood: { z: -1.5, topY: body.topY }, roof: { z: 0.6, y: cab.topY(0.6) },
      skirt: { z0: -0.75, z1: 0.75, x: 0.95, y: -0.4 }, front: { z: -2.02, y: -0.32, w: 0.84 }, rear: { z: 1.96, y: -0.33, w: 0.8 },
      nozzles: [[-0.18, -0.33, 1.94], [0.18, -0.33, 1.94]],
      tops: [[body, -2.0, -1.05], [cab, -0.15, 1.3]], side: { fn: body.sideX, z0: -0.9, z1: 0.8, y0: -0.25, y1: 0.25 },
      stockWing: 'none'
    };
  };

  // Sable S2: light front-engine, rear-drive coupe
  STYLES.sable = (b, m, g) => {
    const body = L.body(b, { keys: [[-2.15, -0.31, -0.08, 0.82, 0.05, 0.62], [-1.95, -0.38, 0.02, 0.92, 0.19, 0.74], [-1.3, -0.41, 0.1, 0.96, 0.28, 0.8], [-0.5, -0.41, 0.12, 0.93, 0.31, 0.8],
      [0.5, -0.41, 0.14, 0.94, 0.33, 0.8], [1.35, -0.4, 0.2, 0.98, 0.38, 0.8], [1.85, -0.36, 0.22, 0.95, 0.4, 0.76], [2.1, -0.27, 0.19, 0.86, 0.36, 0.68]],
      arches: arches(g, -0.22, 0.42), inner: well(g), flare: 0.075, round: [0.3, 0.2], crown: 0.045 }, m.paint, m.well);
    const cab = L.cabin(b, body, { roof: [[-0.75, 0.3], [-0.25, 0.64], [0.15, 0.74], [0.55, 0.73], [1.15, 0.56], [1.75, 0.4]], base: 0.74, top: 0.56, paintRoof: [0.02, 0.72], solid: 1.15, frame: 0.028 }, m);
    cockpit(b, m, body, -0.68, 1.0, 0.68, 0.42, 0.8, 0.16);
    grille(b, m, 1.1, 0.16, 0, -0.2, edgeZ(body, 0.55, -0.2) + 0.02, -1, 2, 10);
    for (const s of [-1, 1]) {
      noseLamp(b, m, body, s, 0.42, 0.82, -2.06, -1.9, 0.1);
      roundLamp(b, m, s * 0.68, -0.2, edgeZ(body, 0.68, -0.2) + 0.01, 0.035, -1);
      lamp(b, m, m.tail, s * 0.56, 0.24, edgeZ(body, 0.56, 0.24, true) - 0.02, 0.3, 0.07, 1);
      P.sidePatch(b, m.well, body.sideX, -1.05, -0.85, 0.0, 0.14, s);
      mirror(b, m, s, 0.84, 0.36, -0.52);
      sill(b, m.carbon, s, -0.8, 0.8, 0.97, -0.39);
      handle(b, m, body, s, 0.42, 0.22);
    }
    const lip = []; for (let i = 0; i <= 8; i++) { const x = -0.62 + i * 0.155; lip.push([x, body.topY(1.98, x) + 0.03, 1.98]); }
    line(b, m.carbon, lip, 0.025);
    diffuser(b, m, 2.05, -0.28, 0.55, 4);
    plate(b, -0.03, 2.11, 1, 'SABLE');
    door(b, m, body, -0.55, 0.55, -0.3, 0.27);
    seams(b, m, body, -2.05, -0.82, 0.48); seam(b, m, body, 1.72, 0.64);
    return {
      surf: body, deck: { z: 1.98, w: 0.66, topY: body.topY }, hood: { z: -1.4, topY: body.topY }, roof: { z: 0.35, y: cab.topY(0.35) },
      skirt: { z0: -0.8, z1: 0.8, x: 0.98, y: -0.4 }, front: { z: -2.14, y: -0.33, w: 0.84 }, rear: { z: 2.1, y: -0.32, w: 0.72 },
      nozzles: [[-0.5, -0.3, 1.98], [0.5, -0.3, 1.98]],
      tops: [[body, -2.1, -0.82], [cab, 0.02, 0.72], [body, 1.72, 2.08]], side: { fn: body.sideX, z0: -0.55, z1: 0.6, y0: -0.25, y1: 0.18 },
      stockWing: 'none'
    };
  };

  // Arden S6: four-door sport saloon with a short boot and quad exhausts
  STYLES.arden = (b, m, g) => {
    const body = L.body(b, { keys: [[-2.42, -0.3, 0.02, 0.84, 0.14, 0.66], [-2.2, -0.39, 0.1, 0.95, 0.28, 0.78], [-1.4, -0.41, 0.18, 0.98, 0.36, 0.84], [-0.4, -0.42, 0.21, 0.97, 0.4, 0.86],
      [0.8, -0.42, 0.23, 0.97, 0.42, 0.86], [1.6, -0.41, 0.26, 0.98, 0.45, 0.84], [2.2, -0.37, 0.27, 0.95, 0.46, 0.8], [2.42, -0.28, 0.24, 0.86, 0.43, 0.72]],
      arches: arches(g, -0.21, 0.45), inner: well(g), flare: 0.06, round: [0.26, 0.18], crown: 0.04, sharp: 0.15 }, m.paint, m.well);
    const cab = L.cabin(b, body, { roof: [[-1.05, 0.42], [-0.5, 0.82], [-0.05, 0.92], [0.85, 0.91], [1.35, 0.78], [1.85, 0.47]], base: 0.8, top: 0.64, paintRoof: [-0.2, 1.05], pillar: [0.32, 0.44], solid: 1.55, frame: 0.03 }, m);
    cockpit(b, m, body, -1.0, 1.5, 0.74, 0.0, 0.84, 0.14);
    seat(b, m, -0.32, body.topY(0.95, 0.3) - 0.03, 0.95, 0.84); seat(b, m, 0.32, body.topY(0.95, 0.3) - 0.03, 0.95, 0.84);
    // twin-kidney style split grille, big lower intakes
    for (const s of [-1, 1]) grille(b, m, 0.32, 0.17, s * 0.19, 0.08, edgeZ(body, 0.35, 0.08) + 0.02, -1, 0, 7, m.chrome);
    grille(b, m, 1.3, 0.14, 0, -0.24, edgeZ(body, 0.65, -0.24) + 0.02, -1, 2, 14);
    for (const s of [-1, 1]) {
      lamp(b, m, m.head, s * 0.64, 0.12, edgeZ(body, 0.64, 0.12) + 0.03, 0.32, 0.09, -1);
      rbox(b, M.glow(0xeaf6ff, 1.8), 0.3, 0.012, 0.02, s * 0.64, 0.155, edgeZ(body, 0.64, 0.155) - 0.004, 0.004);
      lamp(b, m, m.tail, s * 0.64, 0.3, edgeZ(body, 0.64, 0.3, true) - 0.03, 0.3, 0.1, 1);
      P.sidePatch(b, m.well, body.sideX, -1.25, -1.12, 0.02, 0.14, s);
      mirror(b, m, s, 0.86, 0.46, -0.85);
      sill(b, m.carbon, s, -0.85, 0.85, 0.99, -0.4);
      handle(b, m, body, s, -0.35, 0.33); handle(b, m, body, s, 0.72, 0.34);
    }
    rbox(b, m.chrome, 0.7, 0.018, 0.02, 0, 0.3, 2.43, 0.006);
    const lip = []; for (let i = 0; i <= 8; i++) { const x = -0.7 + i * 0.175; lip.push([x, body.topY(2.33, x) + 0.022, 2.33]); }
    line(b, m.carbon, lip, 0.02);
    diffuser(b, m, 2.38, -0.29, 0.55, 4);
    plate(b, 0.04, 2.43, 1, 'ARDEN');
    door(b, m, body, -0.95, 0.15, -0.3, 0.38); door(b, m, body, 0.2, 1.15, -0.3, 0.38);
    seams(b, m, body, -2.32, -1.02, 0.58); seam(b, m, body, -1.0, 0.8); seam(b, m, body, 1.88, 0.74);
    return {
      surf: body, deck: { z: 2.32, w: 0.72, topY: body.topY }, hood: { z: -1.65, topY: body.topY }, roof: { z: 0.4, y: cab.topY(0.4) },
      skirt: { z0: -0.85, z1: 0.85, x: 1.0, y: -0.41 }, front: { z: -2.41, y: -0.32, w: 0.86 }, rear: { z: 2.42, y: -0.31, w: 0.8 },
      nozzles: [[-0.58, -0.3, 2.26], [-0.42, -0.3, 2.26], [0.42, -0.3, 2.26], [0.58, -0.3, 2.26]],
      tops: [[body, -2.38, -1.02], [cab, -0.2, 1.05], [body, 1.88, 2.4]], side: { fn: body.sideX, z0: -0.9, z1: 1.2, y0: -0.25, y1: 0.3 },
      stockWing: 'none'
    };
  };

  // Baron GT8: front-engine V8 grand tourer with a power bulge and wide hips
  STYLES.baron = (b, m, g) => {
    const body = L.body(b, { keys: [[-2.42, -0.3, -0.06, 0.84, 0.08, 0.64], [-2.18, -0.39, 0.04, 0.96, 0.22, 0.78], [-1.5, -0.41, 0.12, 1.0, 0.31, 0.83], [-0.6, -0.42, 0.13, 0.96, 0.33, 0.84],
      [0.4, -0.42, 0.15, 0.98, 0.35, 0.84], [1.3, -0.41, 0.21, 1.06, 0.41, 0.84], [1.95, -0.37, 0.23, 1.03, 0.42, 0.8], [2.32, -0.27, 0.2, 0.9, 0.38, 0.7]],
      arches: arches(g, -0.21, 0.45), inner: well(g), flare: 0.09, round: [0.32, 0.24], crown: 0.05 }, m.paint, m.well);
    const cab = L.cabin(b, body, { roof: [[-0.6, 0.32], [-0.1, 0.68], [0.3, 0.77], [0.7, 0.76], [1.3, 0.58], [2.0, 0.4]], base: 0.74, top: 0.55, paintRoof: [0.15, 0.82], solid: 1.4, frame: 0.028 }, m);
    cockpit(b, m, body, -0.55, 1.2, 0.68, 0.55, 0.8, 0.16);
    // power bulge with vents on the bonnet
    topRibbon(b, m.paint, body, -1.9, -0.75, -0.3, 0.3, 0.035);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) rbox(b, m.well, 0.2, 0.012, 0.03, s * 0.48, body.topY(-1.35 + i * 0.07, s * 0.48) + 0.006, -1.35 + i * 0.07, 0.005);
    grille(b, m, 0.95, 0.2, 0, -0.18, edgeZ(body, 0.48, -0.18) + 0.02, -1, 0, 0);
    for (let i = 0; i < 11; i++) for (let j = 0; j < 3; j++) rbox(b, m.chrome, 0.03, 0.03, 0.02, -0.4 + i * 0.08 + (j % 2) * 0.04, -0.25 + j * 0.065, edgeZ(body, 0.48, -0.18) - 0.012, 0.008);
    for (const s of [-1, 1]) {
      noseLamp(b, m, body, s, 0.46, 0.84, -2.3, -2.12, 0.14);
      P.sidePatch(b, m.well, body.sideX, -0.95, -0.7, -0.05, 0.16, s);
      for (let i = 0; i < 2; i++) rbox(b, m.chrome, 0.015, 0.015, 0.22, s * (body.sideX(-0.83, 0.0 + i * 0.1) + 0.012), 0.0 + i * 0.1, -0.83, 0.005);
      for (const x of [0.38, 0.62]) roundLamp(b, m, s * x, 0.25, edgeZ(body, x, 0.25, true) - 0.035, 0.065, 1);
      mirror(b, m, s, 0.86, 0.36, -0.45);
      sill(b, m.carbon, s, -0.85, 0.85, 1.0, -0.4);
      handle(b, m, body, s, 0.6, 0.22);
    }
    diffuser(b, m, 2.28, -0.28, 0.6, 5);
    rbox(b, m.carbon, 1.2, 0.035, 0.12, 0, body.topY(2.22, 0) + 0.03, 2.22, 0.012);
    plate(b, 0.06, 2.33, 1, 'BARON');
    door(b, m, body, -0.45, 0.85, -0.3, 0.27);
    seams(b, m, body, -2.32, -0.7, 0.58); seam(b, m, body, 1.95, 0.66);
    return {
      surf: body, deck: { z: 2.2, w: 0.7, topY: body.topY }, hood: { z: -1.5, topY: body.topY }, roof: { z: 0.5, y: cab.topY(0.5) },
      skirt: { z0: -0.85, z1: 0.85, x: 1.0, y: -0.41 }, front: { z: -2.41, y: -0.32, w: 0.86 }, rear: { z: 2.32, y: -0.3, w: 0.74 },
      nozzles: [[-0.62, -0.3, 2.14], [-0.48, -0.3, 2.14], [0.48, -0.3, 2.14], [0.62, -0.3, 2.14]],
      tops: [[body, -2.38, -0.7], [cab, 0.15, 0.82], [body, 2.0, 2.3]], side: { fn: body.sideX, z0: -0.5, z1: 0.8, y0: -0.25, y1: 0.2 },
      stockWing: 'none'
    };
  };

  // Vesper V10: mid-engine supercar with side intakes, a louvred engine cover and a fixed wing
  STYLES.vesper = (b, m, g) => {
    const body = L.body(b, { keys: [[-2.32, -0.32, -0.14, 0.82, -0.04, 0.58], [-2.05, -0.39, -0.05, 0.98, 0.12, 0.76], [-1.35, -0.42, 0.06, 1.02, 0.29, 0.78, 0.0], [-0.6, -0.43, 0.03, 0.95, 0.2, 0.78],
      [0.4, -0.43, 0.06, 0.98, 0.26, 0.8], [1.3, -0.42, 0.2, 1.08, 0.42, 0.86], [1.9, -0.39, 0.23, 1.05, 0.43, 0.84], [2.3, -0.3, 0.21, 0.96, 0.4, 0.78]],
      arches: arches(g, -0.21, 0.45), inner: well(g), flare: 0.08, round: [0.34, 0.16], crown: 0.04 }, m.paint, m.well);
    const cab = L.cabin(b, body, { roof: [[-1.2, 0.2], [-0.65, 0.56], [-0.15, 0.69], [0.35, 0.68], [0.95, 0.52], [1.7, 0.41]], base: 0.68, top: 0.46, paintRoof: [-0.1, 0.55], solid: 0.85, frame: 0.026 }, m);
    cockpit(b, m, body, -1.1, 0.8, 0.62, 0.05, 0.76, 0.18);
    const hex = std(0x0d0e10, 0.5, 0.3);
    grille(b, m, 1.2, 0.13, 0, -0.27, edgeZ(body, 0.6, -0.27) + 0.02, -1, 2, 16);
    for (const s of [-1, 1]) {
      noseLamp(b, m, body, s, 0.48, 0.86, -2.2, -2.04, 0.12);
      P.sidePatch(b, hex, body.sideX, 0.2, 0.9, -0.22, 0.14, s);                    // big side intake
      for (let i = 0; i < 3; i++) rbox(b, m.carbon, 0.03, 0.015, 0.62, s * (body.sideX(0.55, -0.12 + i * 0.1) + 0.012), -0.12 + i * 0.1, 0.55, 0.005);
      lamp(b, m, m.tail, s * 0.6, 0.3, edgeZ(body, 0.6, 0.3, true) - 0.02, 0.42, 0.045, 1);
      mirror(b, m, s, 0.74, 0.34, -0.7);
      sill(b, m.carbon, s, -0.85, 0.85, 1.0, -0.41);
      rbox(b, m.carbon, 0.05, 0.3, 0.5, s * 0.84, 0.66, 2.0, 0.015);                // wing end plates
      tube(b, m.carbon, [s * 0.4, 0.42, 2.0], [s * 0.42, 0.62, 2.04], 0.025);
    }
    rbox(b, m.carbon, 1.75, 0.035, 0.36, 0, 0.66, 2.02, 0.012).rotation.x = 0.1;
    for (let i = 0; i < 7; i++) rbox(b, m.trim, 0.86 - i * 0.04, 0.018, 0.05, 0, cab.topY(1.0 + i * 0.1) + 0.012, 1.0 + i * 0.1, 0.006);
    rbox(b, hex, 1.4, 0.14, 0.04, 0, 0.12, 2.3, 0.03);
    diffuser(b, m, 2.3, -0.3, 0.72, 6);
    plate(b, -0.08, 2.31, 1, 'VESPER');
    door(b, m, body, -0.95, 0.2, -0.32, 0.16);
    seams(b, m, body, -2.2, -1.2, 0.42); seam(b, m, body, 1.9, 0.72);
    return {
      surf: body, deck: { z: 2.0, w: 0.8, topY: body.topY }, hood: { z: 1.5, topY: body.topY }, roof: { z: 0.1, y: cab.topY(0.1) },
      skirt: { z0: -0.85, z1: 0.85, x: 1.0, y: -0.42 }, front: { z: -2.31, y: -0.34, w: 0.86 }, rear: { z: 2.3, y: -0.32, w: 0.8 },
      nozzles: [[-0.15, 0.12, 2.22], [0.15, 0.12, 2.22]],
      tops: [[body, -2.28, -1.2], [cab, -0.1, 0.55], [body, 1.9, 2.28]], side: { fn: body.sideX, z0: -0.95, z1: 0.15, y0: -0.25, y1: 0.12 },
      stockWing: 'none'
    };
  };

  // Race garage cars
  // Viper RS: low track coupe with a swan-neck GT wing, side scoops, a splitter and quad glowing exhausts
  STYLES.viper = (b, m, g) => {
    const r = STYLES.coupe(b, m, g);
    const hot = M.glow(0xff6a1a, 2.6), white = M.std(0xf4f4f4, 0.35, 0.2);
    rbox(b, m.carbon, 2.15, 0.05, 0.42, 0, 1.08, 2.05, 0.02);                 // wing
    rbox(b, m.paint, 2.0, 0.03, 0.22, 0, 1.12, 1.98, 0.012);
    for (const s of [-1, 1]) {
      rbox(b, m.carbon, 0.04, 0.32, 0.5, s * 1.08, 1.0, 2.05, 0.015);          // end plates
      tube(b, m.carbon, [s * 0.45, 0.62, 2.2], [s * 0.45, 1.06, 2.0], 0.03);   // swan necks
      rbox(b, m.carbon, 0.06, 0.22, 0.55, s * 1.02, 0.28, 0.75, 0.02);         // side scoops
      rbox(b, hot, 0.02, 0.12, 0.4, s * 1.05, 0.28, 0.75, 0.01);
      for (const x of [0.22, 0.42]) tube(b, hot, [s * x, -0.06, 2.22], [s * x, -0.06, 2.36], 0.06);
    }
    rbox(b, m.carbon, 2.0, 0.04, 0.3, 0, -0.2, -2.32, 0.012);                 // splitter
    rbox(b, white, 0.16, 0.02, 1.6, -0.2, 0.62, -1.4, 0.006); rbox(b, white, 0.16, 0.02, 1.6, 0.2, 0.62, -1.4, 0.006);
    return r;
  };
  // Mega Mauler: monster truck with a roll cage, a light bar, a bull bar and twin chrome stacks
  STYLES.mauler = (b, m, g) => {
    const r = STYLES.truck(b, m, g);
    const lamp = M.glow(0xfff2c0, 2.8), flame = M.glow(0xff7a1a, 2.2);
    for (const s of [-1, 1]) {
      bar(b, m.cage, [[s * 0.85, 1.42, -0.2], [s * 0.85, 1.75, 0.3], [s * 0.85, 1.75, 1.4], [s * 0.85, 1.0, 2.2]], 0.06);
      tube(b, m.chrome, [s * 0.75, 0.7, 0.7], [s * 0.75, 2.05, 0.7], 0.08);    // stacks
      tube(b, flame, [s * 0.75, 2.05, 0.7], [s * 0.75, 2.14, 0.7], 0.085);
      bar(b, m.steel, [[s * 0.95, -0.2, -2.6], [s * 0.95, 0.55, -2.65]], 0.06);
    }
    bar(b, m.cage, [[-0.85, 1.75, 0.3], [0.85, 1.75, 0.3]], 0.06);
    rbox(b, m.carbon, 1.7, 0.16, 0.16, 0, 1.86, 0.3, 0.03);
    for (const x of [-0.6, -0.2, 0.2, 0.6]) tube(b, lamp, [x, 1.86, 0.2], [x, 1.86, 0.17], 0.07);
    bar(b, m.steel, [[-0.95, 0.55, -2.65], [0.95, 0.55, -2.65]], 0.06);
    bar(b, m.steel, [[-0.95, 0.15, -2.65], [0.95, 0.15, -2.65]], 0.05);
    return r;
  };
  // Nebula Rocket: jet car with twin side rocket pods, a tall split tail and glowing blue nozzles
  STYLES.nebula = (b, m, g) => {
    const r = STYLES.jet(b, m, g);
    const blue = M.glow(0x4fb8ff, 3.0), pink = M.glow(0xff4fe0, 2.4);
    for (const s of [-1, 1]) {
      tube(b, m.paint, [s * 1.05, 0.35, -0.9], [s * 1.05, 0.35, 2.1], 0.2);     // rocket pods
      tube(b, m.carbon, [s * 1.05, 0.35, 2.1], [s * 1.05, 0.35, 2.35], 0.17);
      tube(b, blue, [s * 1.05, 0.35, 2.35], [s * 1.05, 0.35, 2.42], 0.14);
      const nose = mesh(new T.ConeGeometry(0.2, 0.5, 14), m.chrome, b, s * 1.05, 0.35, -1.15, false); nose.rotation.x = -Math.PI / 2;
      tube(b, m.carbon, [s * 0.7, 0.3, 0.4], [s * 1.0, 0.35, 0.4], 0.05);
      const fin = rbox(b, m.paint, 0.05, 0.7, 0.6, s * 0.35, 1.2, 2.0, 0.02); fin.rotation.z = s * 0.25;
      rbox(b, pink, 0.02, 0.6, 0.03, s * 0.38, 1.2, 2.3, 0.01).rotation.z = s * 0.25;
    }
    rbox(b, blue, 0.05, 0.03, 3.6, 0, 0.92, 0.2, 0.01);
    return r;
  };

  const TINTS = { stock: [0x14283a, 0.5], dark: [0x05080b, 0.86], amber: [0x8a4a0a, 0.55], blue: [0x1d77c9, 0.5] };
  const NEON = { cyan: 0x22e8ff, pink: 0xff2fb2, green: 0x4dff5a, purple: 0x9a4dff, orange: 0xff8a1a, red: 0xff2a2a, white: 0xf2f6ff };
  const SPRINGS = [0x777d86, 0x2fb457, 0x2f86e0, 0x8d4fe0, 0xf28a18, 0xf0272f];

  function materials(paintColor, up, style, light) {
    const [tint, opacity] = TINTS[style.tint] || TINTS.stock;
    const c = new T.Color(paintColor), lum = c.r * 0.21 + c.g * 0.72 + c.b * 0.07, pale = lum > 0.45;
    const phys = (o) => new T.MeshPhysicalMaterial(o);
    // metallic paint: a soft coloured highlight from the flake layer under a sharp, clear lacquer
    const paint = phys({ color: paintColor, roughness: pale ? 0.36 : 0.42, metalness: pale ? 0.25 : 0.5, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: pale ? 0.9 : 1.1 });
    const gap = std(c.clone().multiplyScalar(0.12), 0.8, 0);                       // panel gaps: shadowed paint, not ink lines
    const lensy = (color, emissive, k) => phys({ color, roughness: 0.25, metalness: 0, emissive, emissiveIntensity: k, clearcoat: 1, clearcoatRoughness: 0.02 });
    return {
      paint, gap,
      glass: phys({ color: tint, roughness: 0.03, metalness: 0.15, transparent: true, opacity: Math.min(0.92, opacity + 0.12), depthWrite: false, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 2.2 }),
      lensGlass: phys({ color: 0xffffff, roughness: 0.02, metalness: 0, transparent: true, opacity: 0.16, depthWrite: false, clearcoat: 1, clearcoatRoughness: 0.01, envMapIntensity: 2.5 }),
      reflector: std(0xd4dae1, 0.16, 1, { emissive: 0x2c2a24, emissiveIntensity: 1 }),
      carbon: phys({ color: 0x1a1c20, roughness: 0.42, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.08 }),
      trim: phys({ color: 0x0b0c0e, roughness: 0.45, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05 }),
      well: std(0x0b0c0e, 0.85, 0.1), flare: std(0x1d1f23, 0.78, 0),
      tyre: std(0x1e1f22, 0.84, 0), chrome: std(0xe6ecf2, 0.07, 1), steel: std(0x7d848e, 0.36, 0.92), cage: std(light ? 0xc8ced6 : 0x2c3036, 0.28, 0.85),
      head: std(0xf4f6f8, 0.15, 0, { emissive: 0xfff4dc, emissiveIntensity: 0.9 }),
      tail: lensy(0x6a0805, 0xe0140a, 0.55), tailLed: std(0xff6a5a, 0.3, 0, { emissive: 0xff2414, emissiveIntensity: 0.95 }),
      amber: lensy(0x8a4a05, 0xe07000, 0.45), amberLed: std(0xffc070, 0.3, 0, { emissive: 0xff8a10, emissiveIntensity: 0.85 }),
      glow: M.glow(0xff8a2a, 1.5),
      accent: std(0xe8471c, 0.3, 0.45),
      caliper: phys({ color: up.suspension ? SPRINGS[up.suspension] : 0xc81e18, roughness: 0.38, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.12 }),
      leather: std(0x2a2422, 0.68, 0.05), suit: std(0x222a38, 0.85, 0),
      helmet: phys({ color: 0xe6e8ec, roughness: 0.3, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05 }),
      foil: std(0xd9a520, 0.3, 0.95, { flatShading: true })
    };
  }

  // a coil spring around a damper
  function coil(parent, mats, color, x, y, z, height) {
    const pts = [];
    for (let i = 0; i <= 60; i++) { const a = i / 60 * PI * 9; pts.push(new T.Vector3(x + Math.cos(a) * 0.075, y + height * i / 60, z + Math.sin(a) * 0.075)); }
    mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 120, 0.019, 6), color, parent, 0, 0, 0, false);
    cyl(parent, mats.chrome, 0.032, height * 1.08, x, y + height / 2, z, 'y', false, undefined, 10);
  }

  M.car = function (carId, paintColor, up, styling) {
    const def = G.car(carId), g = def.geom, style = Object.assign(G.DEFAULT_STYLE(), styling);
    const car = new T.Group(), body = new T.Group(), chassis = new T.Group(); car.add(body, chassis);
    const m = materials(paintColor, up, style, def.style === 'rover');
    plateName = def.name.split(' ')[0].toUpperCase(); plateStyle = style.plate || 'stock';
    const at = STYLES[def.style](body, m, g);
    plateName = null;

    // hood: a chosen part wins; otherwise engine upgrades show up here
    const hood = style.hood !== 'stock' ? style.hood : at.stockHood || (up.engine >= 3 ? 'blower' : up.engine > 0 ? 'vents' : null);
    if (hood) P.hood(body, hood, at.hood, m, up.engine);
    // wing: a chosen part wins; otherwise weight upgrades add a carbon wing
    const wing = style.wing !== 'stock' ? style.wing : up.weight > 0 ? 'light' : at.stockWing;
    if (wing && wing !== 'none') P.wing(body, wing, at.deck, m, up.weight);
    if (style.skirts !== 'stock') P.skirts(body, style.skirts, at.skirt, m);
    if (style.front !== 'stock') P.front(body, style.front, at.front, m);
    if (style.rear === 'diffuser') P.diffuser(body, at.rear, m);
    if (style.roof !== 'stock') P.roof(body, style.roof, at.roof, m);

    const decal = style.decals !== 'stock' ? style.decals : at.stockDecal;
    if (decal && decal !== 'none') {
      const light = new T.Color(paintColor).getHSL({}).l > 0.55;
      const number = ['07', '21', '88', '44', '99', '13', '66', '01', '77', '12', '31', '5', '27', '9', '3', '17', '23', '11', '42', '8'][G.CARS.indexOf(def)] || '7';
      P.decals(body, decal, at, number, light ? 0x14161a : 0xf2f5f8, paintColor);
    }

    // exhausts: turbo upgrades make them bigger, the quad part doubles them
    const quad = style.rear === 'quad', spots = at.nozzles.slice();
    if (quad) for (const [x, y, z] of at.nozzles)
      if (at.jet) for (const s of [-1, 1]) spots.push([s * 0.34, -0.1, z - 0.3]);
      else spots.push([x + Math.sign(x) * (0.15 + up.turbo * 0.01), y, z]);
    const r = (quad ? 0.075 : 0.085) + up.turbo * 0.012;
    car.userData.nozzles = spots.map(([x, y, z], i) => {
      if (at.jet && i === 0) return new T.Vector3(x, y, z + 0.15);
      return P.exhaust(body, m, x, y, z, r);
    });
    if (at.jet) for (let i = 0; i < up.turbo; i++) mesh(new T.TorusGeometry(0.39 - i * 0.012, 0.016, 8, 36), m.accent, body, 0, 0.14, 2.32 - i * 0.13);

    if (up.air > 0) {                                              // winglets grow with air control
      const span = 0.14 + up.air * 0.045, s0 = at.skirt, z = s0.z1 - 0.14;
      for (const s of [-1, 1]) {
        const x = s * (s0.x + span / 2);
        rbox(body, m.carbon, span + 0.08, 0.028, 0.34, x, s0.y + 0.15, z, 0.01).rotation.z = s * 0.14;
        profile(body, std(0x35e0d0, 0.3, 0.7), [[z - 0.16, s0.y + 0.12], [z + 0.16, s0.y + 0.13], [z + 0.22, s0.y + 0.3], [z + 0.04, s0.y + 0.28]], 0.028, 0.008, x + s * (span / 2 + 0.035));
      }
    }
    if (NEON[style.neon]) P.neon(body, NEON[style.neon], at.skirt, g.wy + 0.13 - g.r);

    const wheels = [], spring = std(SPRINGS[up.suspension], 0.35, 0.6);
    // the new cars name their own tyre type and stock rims instead of borrowing another body
    const wdef = def.wheel ? Object.assign({}, def, { base: def.wheel }) : def;
    const wstyle = def.rims && style.rims === 'stock' ? Object.assign({}, style, { rims: def.rims }) : style;
    const base = def.wheel || def.base || def.style, tall = base === 'truck' || base === 'jeep' || base === 'rover' ? 0.46 : 0.34;
    for (let i = 0; i < 4; i++) {
      const front = i < 2, side = i % 2 ? 1 : -1;
      const w = P.wheel(wdef, up, wstyle, front, side, m);
      w.position.set(side * g.track, g.wy + 0.1, front ? -g.ws : g.ws);
      car.add(w); wheels.push(w);
      L.merge(w.userData.spin);
      const x = side * (g.track - w.userData.width / 2 - 0.1);
      coil(chassis, m, spring, x, g.wy + 0.02, (front ? -g.ws : g.ws) + 0.02, tall);
      tube(chassis, m.carbon, [side * 0.25, g.wy + 0.08, front ? -g.ws : g.ws], [side * (g.track - 0.12), g.wy + 0.1, front ? -g.ws : g.ws], 0.05);
    }
    L.merge(body); L.merge(chassis);
    car.userData.wheels = wheels;
    car.userData.body = body;
    // brake lights: every red glowing lens on this car (bodies draw their tail lamps with their own materials)
    const reds = new Set();
    car.traverse(o => {
      if (!o.isMesh) return;
      for (const mt of [].concat(o.material)) {
        if (!mt || !mt.emissive || mt.isMeshBasicMaterial) continue;
        const e = mt.emissive;
        if (e.r > 0.06 && e.g < e.r * 0.3 + 0.005 && e.b < e.r * 0.3 + 0.005 && mt.emissiveIntensity > 0.05) reds.add(mt);
      }
    });
    car.userData.lamps = { mats: [...reds].map(mt => ({ mt, base: mt.emissiveIntensity, col: mt.emissive.getHex() })), on: 0 };
    return car;
  };
  // brake lights: the tail lamps of this car glow bright red while it brakes (each car has its own lamp materials)
  M.brake = function (car, on) {
    const L = car && car.userData.lamps; if (!L) return;
    const want = on ? 1 : 0; if (L.on === want) return;
    L.on = want;
    for (const l of L.mats) { l.mt.emissiveIntensity = on ? Math.max(l.base * 9, 4) : l.base; l.mt.emissive.setHex(on ? 0xff1608 : l.col); }
  };
  // the builder kit, so the car files (cars1.js ... cars4.js) can add or replace body styles
  G.CarKit = { STYLES, edgeZ, lamp, roundLamp, plate, mirror, door, seam, seams, seat, driver, cockpit, arches, well, grille, topLed, noseLamp, diffuser, sill, handle,
    rbox, tube, bar, ball, cyl, line, fender, topRibbon, profile, L, M, P, T, mesh, std, coil };
})(globalThis.G);
