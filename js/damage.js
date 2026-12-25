// Car damage: dents pressed into the body where it was hit, scuffed and dulled paint, and smoke once it is badly hurt.
// Damage (0..1) is kept per car in save.race.dmg and repaired in the garage. Works on any car model: the body meshes
// get their own copy of geometry and materials the first time they are hurt, so other cars of the same model stay clean.
(function (G) {
  const T = THREE, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const tmp = new T.Vector3(), inv = new T.Matrix4();

  function own(car) {
    if (car.userData.dmgOwn) return car.userData.dmgOwn;
    const parts = [], body = car.userData.body || car, swap = new Map();
    body.traverse(o => {
      if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
      o.geometry = o.geometry.clone();
      const mats = (Array.isArray(o.material) ? o.material : [o.material]).map(m => {
        const c = m.clone(); c.userData.base = { color: m.color ? m.color.clone() : null, rough: m.roughness, clear: m.clearcoat }; swap.set(m, c); return c;
      });
      o.material = Array.isArray(o.material) ? mats : mats[0];
      parts.push(o);
    });
    car.userData.dmgOwn = parts; car.userData.dmg = 0;
    const L = car.userData.lamps; if (L) for (const l of L.mats) l.mt = swap.get(l.mt) || l.mt;   // brake lights follow the copied lenses
    return parts;
  }
  const D = G.Damage = {
    // hit: point in world space (or null for a random spot), amount 0..1 of a full wreck
    hit(car, point, amount) {
      if (!car || amount <= 0) return 0;
      const parts = own(car);
      car.updateMatrixWorld(true);
      const box = new T.Box3().setFromObject(car.userData.body || car), size = box.getSize(new T.Vector3()), centre = box.getCenter(new T.Vector3());
      if (!point) {                         // a random corner, side or end of the car
        const side = Math.random() < 0.5, s = Math.random() < 0.5 ? -1 : 1;
        point = side ? new T.Vector3(centre.x + s * size.x * 0.5, centre.y + (Math.random() - 0.2) * size.y * 0.35, centre.z + (Math.random() - 0.5) * size.z * 0.8)
          : new T.Vector3(centre.x + (Math.random() - 0.5) * size.x * 0.8, centre.y + (Math.random() - 0.2) * size.y * 0.35, centre.z + s * size.z * 0.5);
      }
      const R = 0.6 + amount * 1.6, depth = 0.07 + amount * 0.55;
      for (const o of parts) {
        inv.copy(o.matrixWorld).invert();
        const local = tmp.copy(point).applyMatrix4(inv), sc = o.matrixWorld.getMaxScaleOnAxis() || 1, r = R / sc, dp = depth / sc;
        const bs = o.geometry.boundingSphere || (o.geometry.computeBoundingSphere(), o.geometry.boundingSphere);
        if (bs && bs.center.distanceTo(local) > bs.radius + r) continue;         // this part is nowhere near the hit
        const pos = o.geometry.attributes.position; let moved = false;
        // push the vertices near the hit in towards the middle of the car
        const cx = 0, cy = local.y * 0.3, cz = 0;
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), d = Math.hypot(x - local.x, y - local.y, z - local.z);
          if (d > r) continue;
          const f = Math.pow(1 - d / r, 2) * dp * (0.75 + 0.5 * Math.sin(i * 12.9898) * 0.5);
          const nx = cx - x, ny = cy - y, nz = cz - z, nl = Math.hypot(nx, ny, nz) || 1;
          pos.setXYZ(i, x + nx / nl * f, y + ny / nl * f, z + nz / nl * f); moved = true;
        }
        if (moved) { pos.needsUpdate = true; o.geometry.computeVertexNormals(); o.geometry.computeBoundingSphere(); }
      }
      D.set(car, (car.userData.dmg || 0) + amount);
      return car.userData.dmg;
    },
    // scuffed, dull paint grows with the damage level
    set(car, level) {
      const parts = own(car); level = clamp(level, 0, 1); car.userData.dmg = level;
      const grime = new T.Color(0x3b3430);
      for (const o of parts) for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        const b = m.userData.base; if (!b || m.transparent || (m.emissive && m.emissive.getHex() !== 0 && m.emissiveIntensity > 0.2)) continue;   // leave glass and lamps alone
        if (b.color && m.color) m.color.copy(b.color).lerp(grime, level * 0.5);
        if (b.rough !== undefined) m.roughness = clamp(b.rough + level * 0.6, 0, 1);
        if (b.clear !== undefined && m.clearcoat !== undefined) m.clearcoat = b.clear * (1 - level * 0.8);
      }
    },
    // a car loaded with damage it took in earlier races: dents spread round the body
    restore(car, level) {
      if (!car || !(level > 0.02)) return;
      let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      car.updateMatrixWorld(true);
      const box = new T.Box3().setFromObject(car.userData.body || car), size = box.getSize(new T.Vector3()), c = box.getCenter(new T.Vector3());
      const n = Math.ceil(level * 7);
      for (let i = 0; i < n; i++) {
        const p = new T.Vector3(c.x + (rnd() - 0.5) * size.x, c.y + (rnd() - 0.3) * size.y * 0.4, c.z + (rnd() < 0.5 ? -1 : 1) * size.z * (0.3 + rnd() * 0.2));
        D.hit(car, p, level / n * 0.9);
      }
      D.set(car, level);
    },
    // badly hurt cars smoke from the bonnet
    smoke(fx, car, at, dt) {
      const lv = car && car.userData.dmg || 0;
      if (lv < 0.5 || !fx) return;
      car.userData.smokeT = (car.userData.smokeT || 0) - dt;
      if (car.userData.smokeT <= 0) { car.userData.smokeT = 0.12 / lv; fx.smoke(at, 0); }
    },
    // save.race.dmg: { carId: level }
    level(save, id) { const d = save.race && save.race.dmg; return d && d[id] > 0 ? d[id] : 0; },
    store(save, id, level) { if (!save.race) return; save.race.dmg = save.race.dmg || {}; save.race.dmg[id] = Math.round(clamp(level, 0, 1) * 100) / 100; if (!save.race.dmg[id]) delete save.race.dmg[id]; },
    repairCost(level) { return Math.round(level * 400 / 10) * 10; }
  };
})(globalThis.G);
