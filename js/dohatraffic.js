// Doha traffic: cars that drive the real road network. Each car keeps to a lane, picks its way at every junction
// (mostly straight on, sometimes turning, rarely down a side street), moves into the right lane before a turn with
// its indicator on, follows the car in front with a safe gap, stops at red lights and stop lines, gives way at
// junctions and roundabouts when it is on the smaller road, brakes for you and sounds its horn if you block it.
// Cars appear out of sight round the player and are taken away once far behind.
(function (G) {
  const T = THREE, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const Q = () => G.DohaData.Q;
  const LANE = 3.4;
  let seed = 3; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const ang = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

  // traffic lights: each controller runs two phases (the two directions across the junction)
  const CYCLE = 62, GREEN = 26, AMBER = 3;
  function lightState(w, ctrl, group, t) {
    const off = w.ctrlOff[ctrl] || 0, p = ((t + off) % CYCLE + CYCLE) % CYCLE, q = group ? (p + CYCLE / 2) % CYCLE : p;
    return q < GREEN ? 'g' : q < GREEN + AMBER ? 'a' : 'r';
  }

  class DohaTraffic {
    constructor(world, count) {
      this.w = world; this.D = world.D; this.cars = []; this.t = 0; this.grid = new Map();
      const kinds = G.TrafficKit.KINDS, pool = [];
      for (const k of kinds) for (let i = 0; i < (k.id === 'bus' ? 1 : k.id === 'truck' ? 2 : k.w + 1); i++) pool.push(k);
      // every car of a kind is one instance of one mesh (its paint is the instance colour), and the lamps of all
      // cars of a kind another: a dozen draw calls for all the traffic
      const KM = G.TrafficKit.materials ? G.TrafficKit.materials() : null;
      this.kinds = new Map();
      const paints = [0xf2f2f2, 0xe8e8e8, 0x1c1f26, 0x8a9099, 0xb0b6be, 0x2a3e66, 0x6b1a1e, 0xd8dce2, 0x3a3a3a, 0x9a7a4a, 0x1e4b8a, 0xffffff];
      for (let n = 0; n < count; n++) {
        const kind = pool[(rnd() * pool.length) | 0];
        this.cars.push({ kind, paint: new T.Color(paints[(rnd() * paints.length) | 0]), on: false, e: -1, dir: 1, s: 0, v: 0, lane: 0, laneF: 0, want: 0, ind: 0, wait: 0, honkT: 0, x: 0, y: 0, z: 0, yaw: 0, turn: null, next: null, hit: 0, passed: false, vmax: 14 });
      }
      this.bodyM = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.38, metalness: 0.45, vertexColors: true });
      this.lampM = new T.MeshBasicMaterial({ color: 0xffffff, vertexColors: true });
      for (const kind of new Set(this.cars.map(c => c.kind))) {
        const n = this.cars.filter(c => c.kind === kind).length, g = G.TrafficKit.vehicle(kind, this.white || (this.white = new T.MeshStandardMaterial({ color: 0xffffff })));
        g.updateMatrixWorld(true);
        const body = { pos: [], nor: [], col: [] }, lamp = { pos: [], nor: [], col: [] }, v = new T.Vector3(), nn = new T.Vector3(), nm = new T.Matrix3();
        const blink = new Set(g.userData.blink || []);
        g.traverse(m => {
          if (!m.isMesh || blink.has(m)) return;
          const mat = m.material, emis = mat.emissive && mat.emissiveIntensity > 1;
          const col = mat === this.white ? [1, 1, 1] : emis ? [mat.emissive.r, mat.emissive.g, mat.emissive.b] : [mat.color.r, mat.color.g, mat.color.b];
          const into = emis ? lamp : body, geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry, P = geo.attributes.position, N = geo.attributes.normal; nm.getNormalMatrix(m.matrixWorld);
          for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); nn.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); into.pos.push(v.x, v.y, v.z); into.nor.push(nn.x, nn.y, nn.z); into.col.push(...col); }
          if (geo !== m.geometry) geo.dispose();
        });
        const make = (d, mat) => { const bg = new T.BufferGeometry(); bg.setAttribute('position', new T.Float32BufferAttribute(d.pos, 3)); bg.setAttribute('normal', new T.Float32BufferAttribute(d.nor, 3)); bg.setAttribute('color', new T.Float32BufferAttribute(d.col, 3)); const im = new T.InstancedMesh(bg, mat, n); im.count = 0; im.frustumCulled = false; world.root.add(im); return im; };
        const ly = 0.32 + (kind.box ? 0.45 : (kind.h - 0.32) * 0.48 * 0.62) + (kind.bus || kind.box ? 0.2 : 0);
        this.kinds.set(kind, { body: make(body, this.bodyM), lamp: make(lamp, this.lampM), ly });
      }
      // brake lights and turn signals: small lit boxes, placed each frame on the cars that show them
      this.brakeM = new T.MeshBasicMaterial({ color: new T.Color(0xff2014).multiplyScalar(3) });
      this.blinkM = new T.MeshBasicMaterial({ color: new T.Color(0xffa010).multiplyScalar(3) });
      this.brakeI = new T.InstancedMesh(new T.BoxGeometry(0.44, 0.17, 0.06), this.brakeM, count * 2); this.brakeI.count = 0; this.brakeI.frustumCulled = false;
      this.blinkI = new T.InstancedMesh(new T.BoxGeometry(0.17, 0.13, 0.09), this.blinkM, count * 2); this.blinkI.count = 0; this.blinkI.frustumCulled = false;
      world.root.add(this.brakeI, this.blinkI);
      this.d = new T.Object3D(); this.m4 = new T.Matrix4(); this.v3 = new T.Vector3();
      this.tmp = {}; this.tmp2 = {};
    }
    // lanes this car's direction has on edge e
    lanesOf(e, dir) { const E = this.D.e; return dir > 0 ? E.lf[e] : E.lb[e]; }
    // the centre of lane (0 = rightmost) on edge e going dir at distance s (measured in the direction of travel)
    lanePos(e, dir, s, laneF, out) {
      const D = this.D, E = D.e, L = E.len[e];
      Q().at(D, e, dir > 0 ? s : L - s, out);
      if (dir < 0) { out.tx = -out.tx; out.tz = -out.tz; out.gy = -out.gy; }
      const n = this.lanesOf(e, dir), oneway = E.fl[e] & 1, lw = Math.min(LANE, E.w[e] / Math.max(1, E.lf[e] + E.lb[e]));
      const off = oneway ? ((n - 1) / 2 - laneF) * lw : (n - 0.5 - laneF) * lw;
      out.x += -out.tz * off; out.z += out.tx * off;
      return out;
    }
    // choose where to go after edge e (travelling dir): the outgoing edges of its end vertex, weighted
    pick(e, dir) {
      const D = this.D, E = D.e, v = dir > 0 ? E.v1[e] : E.v0[e], o = D.out, myR = Q().rank(E.cls[e]);
      const end = this.lanePos(e, dir, E.len[e] - 0.5, 0, this.tmp), inA = Math.atan2(end.tx, -end.tz);
      let tot = 0; const opts = [];
      for (let k = o.off[v]; k < o.off[v + 1]; k++) {
        const code = o.list[k], ne = Math.abs(code) - 1, nd = code > 0 ? 1 : -1;
        if (ne === e && nd === -dir) continue;
        const st = this.lanePos(ne, nd, 0.5, 0, this.tmp2), a = ang(Math.atan2(st.tx, -st.tz), inA);
        const r = Q().rank(E.cls[ne]);
        let wgt = Math.abs(a) < 0.45 ? 5 : a > 0 ? 1.6 : 1.1;        // straight on, right, left
        if (Math.abs(a) > 2.6) wgt = 0.05;
        wgt *= r <= myR ? 1.2 : r === myR + 1 ? 0.6 : 0.15;          // keep to roads as big as this one
        if (E.len[ne] < 15 && D.deg[nd > 0 ? E.v1[ne] : E.v0[ne]] === 1) wgt *= 0.1;
        opts.push([ne, nd, wgt, a]); tot += wgt;
      }
      if (!opts.length) return { e, dir: -dir, a: Math.PI };          // dead end: turn round
      let r = rnd() * tot; for (const op of opts) { r -= op[2]; if (r <= 0) return { e: op[0], dir: op[1], a: op[3] }; }
      const op = opts[opts.length - 1]; return { e: op[0], dir: op[1], a: op[3] };
    }
    // put a car on a road between minD and maxD from the player
    spawn(c, k, minD, maxD) {
      const D = this.D, E = D.e, o = {};
      for (let tries = 0; tries < 10; tries++) {
        const a = rnd() * Math.PI * 2, r = minD + rnd() * (maxD - minD), x = k.x + Math.cos(a) * r, z = k.z + Math.sin(a) * r;
        let best = -1;
        Q().near(D, x, z, p => { const e = D.segEdge[p]; if (best < 0 && E.lf[e] > 0 && E.cls[e] !== 7) best = e; });
        if (best < 0) continue;
        const e = best, rk = Q().rank(E.cls[e]);
        if (rnd() > [1, 1, 0.9, 0.75, 0.45, 0.18, 0.1][rk]) continue;      // more on the big roads
        const dir = E.fl[e] & 1 || rnd() < 0.5 ? 1 : -1;
        if (this.lanesOf(e, dir) < 1) continue;
        const s = rnd() * E.len[e];
        this.lanePos(e, dir, s, 0, o);
        if (this.cars.some(q => q.on && Math.hypot(q.x - o.x, q.z - o.z) < 14) || Math.hypot(o.x - k.x, o.z - k.z) < minD * 0.8) continue;
        const n = this.lanesOf(e, dir);
        Object.assign(c, { on: true, e, dir, s, lane: (rnd() * n) | 0, turn: null, hit: 0, passed: false, wait: 0, ind: 0, honkT: 0 });
        c.laneF = c.lane; c.want = c.lane; c.vmax = E.ms[e] / 3.6 * (0.82 + rnd() * 0.22); c.v = c.vmax * 0.8;
        this.lanePos(e, dir, s, c.lane, o); c.x = o.x; c.y = o.y; c.z = o.z; c.yaw = Math.atan2(o.tx, -o.tz); c.pitch = 0;
        c.next = this.pick(e, dir); this.plan(c);
        return true;
      }
      return false;
    }
    // which lane to be in for the coming turn
    plan(c) {
      const n = this.lanesOf(c.e, c.dir); if (n <= 1) { c.want = 0; return; }
      const a = c.next ? c.next.a : 0;
      c.want = a > 0.5 ? 0 : a < -0.5 ? n - 1 : clamp(c.lane, 0, n - 1);
    }
    // the light ahead of a car on this edge, if red or amber: distance to the stop line
    lightAhead(c) {
      const D = this.D, w = this.w, list = D.sigByEdge.get(c.e); if (!list) return 1e9;
      let best = 1e9;
      for (const k of list) {
        const mask = D.sig[k * 6 + 4], ss = D.sig[k * 6 + 3], L = D.e.len[c.e];
        if (!(mask & (c.dir > 0 ? 1 : 2))) continue;
        const along = c.dir > 0 ? ss : L - ss, d = along - c.s - 2.5;
        if (d < -2 || d > 80) continue;
        const st = lightState(w, D.sig[k * 6 + 5], w.sigGroup[k * 2 + (c.dir > 0 ? 0 : 1)], this.t);
        if (st === 'r' || (st === 'a' && d > c.v * 1.2)) best = Math.min(best, Math.max(0, d));
      }
      return best;
    }
    update(dt, k) {
      this.t += dt;
      const D = this.D, E = D.e, w = this.w, p = this.tmp;
      // file the cars by area for the look-ahead
      const grid = this.grid; grid.clear();
      for (const c of this.cars) if (c.on) { const key = Math.floor(c.x / 40) * 100003 + Math.floor(c.z / 40); (grid.get(key) || grid.set(key, []).get(key)).push(c); }
      let respawn = 0;
      for (const c of this.cars) {
        c.show = false;
        if (!c.on) { if (respawn < 2) { respawn++; this.spawn(c, k, 260, 650); } continue; }
        const far = Math.hypot(c.x - k.x, c.z - k.z);
        if (far > 850) { c.on = false; continue; }
        // what's ahead: the nearest car (or the player) in a narrow cone, a red light, a junction to give way at
        const hx = Math.sin(c.yaw), hz = -Math.cos(c.yaw);
        let gap = 1e9, lead = null;
        const look = (o, ox, oz, oyaw, olen) => {
          const dx = ox - c.x, dz = oz - c.z, fwd = dx * hx + dz * hz; if (fwd <= 0 || fwd > 55) return;
          const lat = Math.abs(dx * -hz + dz * hx); if (lat > 1.9) return;
          if (Math.cos(oyaw - c.yaw) < -0.3 && fwd > 12) return;                 // oncoming, not in our way yet
          const g = fwd - (olen + c.kind.len) / 2; if (g < gap) { gap = g; lead = o; }
        };
        const ci = Math.floor(c.x / 40), cj = Math.floor(c.z / 40);
        for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) { const l = grid.get(i * 100003 + j); if (l) for (const o of l) if (o !== c) look(o, o.x, o.z, o.yaw, o.kind.len); }
        if ((k.y || 0) - c.y < 3 && (k.y || 0) - c.y > -3) look(k, k.x, k.z, k.yaw, 4.6);
        const leadV = lead === k ? Math.abs(k.fs) : lead ? lead.v : 0;
        // traffic lights and giving way are stop lines ahead
        let stop = c.turn ? 1e9 : this.lightAhead(c);
        const L = E.len[c.e], toEnd = L - c.s;
        if (!c.turn && c.next && toEnd < 30) {
          const v = c.dir > 0 ? E.v1[c.e] : E.v0[c.e], minor = Q().rank(E.cls[c.e]) > D.vcls[v], intoRound = (E.fl[c.next.e] & 8) && !(E.fl[c.e] & 8);
          const lit = D.sigByEdge.has(c.e);
          if (!lit && D.deg[v] >= 3 && (minor || intoRound || (c.next.a < -0.5 && D.deg[v] >= 4))) {
            const vx = D.vtx[v * 3], vz = D.vtx[v * 3 + 2];
            let busy = false;
            for (let i = Math.floor(vx / 40) - 1; i <= Math.floor(vx / 40) + 1 && !busy; i++) for (let j = Math.floor(vz / 40) - 1; j <= Math.floor(vz / 40) + 1 && !busy; j++) {
              const l = grid.get(i * 100003 + j); if (l) for (const o of l) { if (o === c || o.e === c.e || o.v < 2) continue; if (Math.hypot(o.x - vx, o.z - vz) < (intoRound ? 22 : 18)) { busy = true; break; } }
            }
            if (Math.hypot(k.x - vx, k.z - vz) < 15 && Math.abs(k.fs) > 2) busy = true;
            if (busy && c.wait < 6) { stop = Math.min(stop, Math.max(0, toEnd - 4)); c.wait += dt; } else if (!busy) c.wait = 0;
          }
        }
        // speed for the bend or turn ahead
        let vmax = c.vmax;
        if (c.turn) vmax = Math.min(vmax, c.turn.vmax);
        else if (c.next && toEnd < 45) { const a = Math.abs(c.next.a); if (a > 0.3) vmax = Math.min(vmax, Math.max(c.turnV || 6, Math.sqrt(3.2 * Math.max(6, 12 / Math.max(0.3, a))) + toEnd * 0.25)); }
        // intelligent driver model
        const a0 = c.kind.len > 7 ? 1.2 : 2.2, b = 3, s0 = 2.4, Th = 1.3;
        let acc = a0 * (1 - Math.pow(Math.max(0, c.v) / Math.max(1, vmax), 4));
        const sStar = (lg, lv) => s0 + Math.max(0, c.v * Th + c.v * (c.v - lv) / (2 * Math.sqrt(a0 * b)));
        if (gap < 60) acc -= a0 * Math.pow(sStar(gap, leadV) / Math.max(0.3, gap), 2);
        if (stop < 80) acc = Math.min(acc, -a0 * Math.pow(sStar(stop, 0) / Math.max(0.3, stop), 2) + a0 * 0.2);
        acc = clamp(acc, -8, a0);
        if (c.hit > 0) { c.hit -= dt; acc = -6; }
        c.v = Math.max(0, c.v + acc * dt);
        c.braking = acc < -1.2 || (c.v < 0.5 && (gap < 10 || stop < 10));
        // blocked by the player: wait, then the horn
        if (lead === k && c.v < 1 && gap < 8) { c.honkT += dt; if (c.honkT > 2.5) { c.honkT = -4; if (far < 60) w.core.Sound.play('horn'); } } else if (c.honkT > 0) c.honkT = 0;
        // change lanes: for the turn ahead, or to get round a slow car
        const n = c.turn ? 1 : this.lanesOf(c.e, c.dir);
        if (!c.turn && n > 1) {
          if (c.want === c.lane && lead && lead !== k && gap < 25 && leadV < c.vmax * 0.7 && toEnd > 80 && rnd() < dt * 0.5) { const t2 = c.lane + (rnd() < 0.5 ? 1 : -1); if (t2 >= 0 && t2 < n) c.want = t2; }
          if (c.want !== c.lane && toEnd > 12) {
            // only if the lane beside is clear
            let clear = true; for (const o of this.cars) if (o !== c && o.on && o.e === c.e && o.dir === c.dir && Math.round(o.laneF) === c.want && Math.abs(o.s - c.s) < 14) { clear = false; break; }
            if (clear) { c.lane = c.want; }
          }
          c.laneF += clamp(c.lane - c.laneF, -dt * 0.45, dt * 0.45);
        }
        c.ind = c.lane !== c.laneF ? (c.lane < c.laneF ? 1 : -1) : (c.next && toEnd < 50 && Math.abs(c.next.a) > 0.5 && !c.turn ? (c.next.a > 0 ? 1 : -1) : c.turn && Math.abs(c.turn.a) > 0.5 ? (c.turn.a > 0 ? 1 : -1) : 0);
        // move
        let ds = c.v * dt;
        if (c.turn) {
          const t = c.turn; t.u += ds / t.len;
          if (t.u >= 1) { c.e = t.e; c.dir = t.dir; c.s = t.s1; c.lane = c.laneF = t.lane; c.turn = null; c.next = this.pick(c.e, c.dir); c.turnV = null; this.plan(c); c.wait = 0; }
          else {
            const u = t.u, m = 1 - u;
            c.x = m * m * t.p0[0] + 2 * m * u * t.p1[0] + u * u * t.p2[0]; c.z = m * m * t.p0[2] + 2 * m * u * t.p1[2] + u * u * t.p2[2]; c.y = t.p0[1] + (t.p2[1] - t.p0[1]) * u;
            const dx = 2 * m * (t.p1[0] - t.p0[0]) + 2 * u * (t.p2[0] - t.p1[0]), dz = 2 * m * (t.p1[2] - t.p0[2]) + 2 * u * (t.p2[2] - t.p1[2]);
            c.yaw = Math.atan2(dx, -dz); c.pitch = 0;
          }
        }
        if (!c.turn) {
          c.s += ds;
          const din = Math.min(7, E.len[c.e] * 0.4);
          if (c.s >= E.len[c.e] - din) {
            // into the junction: a curve from this lane to the lane on the next road
            const nx = c.next || this.pick(c.e, c.dir), n2 = this.lanesOf(nx.e, nx.dir), lane2 = nx.a > 0.5 ? 0 : nx.a < -0.5 ? n2 - 1 : clamp(Math.round(c.laneF), 0, n2 - 1);
            const dout = Math.min(7, E.len[nx.e] * 0.4);
            const P0 = this.lanePos(c.e, c.dir, c.s, c.laneF, {}), P2 = this.lanePos(nx.e, nx.dir, dout, lane2, {});
            const d02 = Math.hypot(P2.x - P0.x, P2.z - P0.z), kk = Math.max(1, d02 * 0.45);
            const p1 = [(P0.x + P0.tx * kk + P2.x - P2.tx * kk) / 2, 0, (P0.z + P0.tz * kk + P2.z - P2.tz * kk) / 2];
            const len = Math.max(1, d02 * (1 + Math.abs(nx.a) * 0.18)), a = nx.a, R = len / Math.max(0.2, Math.abs(a));
            c.turn = { p0: [P0.x, P0.y, P0.z], p1, p2: [P2.x, P2.y, P2.z], u: 0, len, e: nx.e, dir: nx.dir, s1: dout, lane: lane2, a, vmax: Math.abs(a) > 0.3 ? clamp(Math.sqrt(3.2 * R), 4, 25) : 40 };
            c.turnV = c.turn.vmax;
          } else {
            this.lanePos(c.e, c.dir, c.s, c.laneF, p);
            c.x = p.x; c.y = p.y; c.z = p.z; c.yaw = Math.atan2(p.tx, -p.tz); c.pitch = Math.atan(p.gy || 0);
          }
        }
        c.show = far < 560;
      }
      this.draw3d();
    }
    // place every visible car in its kind's instanced meshes, and the lit brake lights and indicators
    draw3d() {
      const d = this.d, blink = Math.floor(this.t * 2.6) % 2 === 0;
      for (const K of this.kinds.values()) { K.body.count = 0; K.lamp.count = 0; }
      let nb = 0, ns = 0;
      for (const c of this.cars) {
        if (!c.on || !c.show) continue;
        const K = this.kinds.get(c.kind);
        d.position.set(c.x, c.y, c.z); d.rotation.set(-(c.pitch || 0), -c.yaw, 0, 'YXZ'); d.scale.set(1, 1, 1); d.updateMatrix();
        K.body.setMatrixAt(K.body.count, d.matrix); K.body.setColorAt(K.body.count, c.paint); K.body.count++;
        K.lamp.setMatrixAt(K.lamp.count++, d.matrix);
        const kd = c.kind, put = (im, i, lx, lz) => { this.v3.set(lx, K.ly, lz).applyMatrix4(d.matrix); this.m4.compose(this.v3, d.quaternion, d.scale); im.setMatrixAt(i, this.m4); };
        if (c.braking) for (const s of [-1, 1]) put(this.brakeI, nb++, s * kd.wid * 0.36, kd.len / 2 + 0.05);
        if (c.ind && blink) { const s = c.ind > 0 ? 1 : -1; put(this.blinkI, ns++, s * kd.wid * 0.47, kd.len / 2 + 0.06); put(this.blinkI, ns++, s * kd.wid * 0.47, -kd.len / 2 - 0.06); }
      }
      for (const K of this.kinds.values()) { K.body.instanceMatrix.needsUpdate = true; if (K.body.instanceColor) K.body.instanceColor.needsUpdate = true; K.lamp.instanceMatrix.needsUpdate = true; }
      this.brakeI.count = nb; this.blinkI.count = ns; this.brakeI.instanceMatrix.needsUpdate = true; this.blinkI.instanceMatrix.needsUpdate = true;
    }
    lights(k) { this.lampM.color.setScalar(k); }
    // for the minimap
    draw(x, mini) { x.fillStyle = 'rgba(220,225,240,.85)'; for (const c of this.cars) if (c.on) x.fillRect(c.x * mini.sc + mini.ox - 1.2, c.z * mini.sc + mini.oy - 1.2, 2.4, 2.4); }
  }
  DohaTraffic.lightState = lightState;
  G.DohaTraffic = DohaTraffic;
})(globalThis.G = globalThis.G || {});
