// Pooled particle systems for smoke, dust, flames and sparks.
(function (G) {
  const T = THREE;

  class Pool {
    constructor(scene, max, additive) {
      this.max = max; this.next = 0;
      this.p = Array.from({ length: max }, () => ({ life: 0, v: new T.Vector3() }));
      const g = new T.BufferGeometry();
      const attr = (name, n) => { const a = new T.BufferAttribute(new Float32Array(max * n), n); a.setUsage(T.DynamicDrawUsage); g.setAttribute(name, a); return a; };
      this.pos = attr('position', 3); this.col = attr('tint', 3); this.size = attr('size', 1); this.alpha = attr('alpha', 1);
      this.material = new T.ShaderMaterial({
        transparent: true, depthWrite: false, blending: additive ? T.AdditiveBlending : T.NormalBlending,
        uniforms: { scale: { value: 600 }, power: { value: additive ? 3.2 : 1 } },
        vertexShader: `attribute float size; attribute float alpha; attribute vec3 tint; uniform float scale;
          varying float vA; varying vec3 vC;
          void main(){ vA=alpha; vC=tint; vec4 mv=modelViewMatrix*vec4(position,1.0);
          gl_PointSize=min(size*scale/max(1.0,-mv.z), 520.0); gl_Position=projectionMatrix*mv; }`,
        fragmentShader: `uniform float power; varying float vA; varying vec3 vC;
          void main(){ float d=length(gl_PointCoord-0.5)*2.0; float a=vA*smoothstep(1.0,0.15,d);
          if(a<0.01) discard; gl_FragColor=vec4(vC*power,a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          }`
      });
      this.points = new T.Points(g, this.material);
      this.points.frustumCulled = false; scene.add(this.points);
    }

    emit(at, o) {
      const i = this.next; this.next = (i + 1) % this.max;
      const p = this.p[i], j = o.jitter === undefined ? 1 : o.jitter, r = () => (Math.random() - 0.5) * j;
      p.life = p.total = o.life * (0.7 + Math.random() * 0.6);
      p.size = o.size; p.grow = o.grow || 0; p.alpha = o.alpha; p.gravity = o.gravity || 0;
      p.v.set(r() + (o.vx || 0), r() + (o.vy || 0), r() + (o.vz || 0));
      this.pos.setXYZ(i, at.x + r() * 0.15, at.y + r() * 0.15, at.z + r() * 0.15);
      const c = new T.Color(o.color); this.col.setXYZ(i, c.r, c.g, c.b);
    }

    clear() { this.p.forEach((p, i) => { p.life = 0; this.alpha.setX(i, 0); }); this.alpha.needsUpdate = true; }

    update(dt) {
      for (let i = 0; i < this.max; i++) {
        const p = this.p[i];
        if (p.life <= 0) { this.alpha.setX(i, 0); this.size.setX(i, 0); continue; }
        p.life -= dt;
        const k = Math.max(0, p.life / p.total);
        p.v.y -= p.gravity * dt; p.v.multiplyScalar(1 - 1.2 * dt);
        this.pos.setXYZ(i, this.pos.getX(i) + p.v.x * dt, this.pos.getY(i) + p.v.y * dt, this.pos.getZ(i) + p.v.z * dt);
        this.size.setX(i, p.size + p.grow * (1 - k));
        this.alpha.setX(i, p.alpha * k);
      }
      this.pos.needsUpdate = this.col.needsUpdate = this.size.needsUpdate = this.alpha.needsUpdate = true;
    }
  }

  // Falling rain, drawn as short streaks in a box that travels with the camera.
  const DROPS = 650, BOX = { x: 44, y: 24, z: 56 };
  G.Rain = class {
    constructor(scene) {
      this.at = Float32Array.from({ length: DROPS * 3 }, () => Math.random());
      const g = new T.BufferGeometry();
      this.pos = new T.BufferAttribute(new Float32Array(DROPS * 6), 3); this.pos.setUsage(T.DynamicDrawUsage);
      g.setAttribute('position', this.pos);
      this.lines = new T.LineSegments(g, new T.LineBasicMaterial({ color: 0xc4d8f0, transparent: true, opacity: 0.38, depthWrite: false }));
      this.lines.frustumCulled = false; this.lines.visible = false; scene.add(this.lines);
    }
    set on(v) { this.lines.visible = v; }
    get on() { return this.lines.visible; }
    // speed: how fast the camera is travelling forwards, which slants the streaks
    update(dt, camera, speed) {
      if (!this.lines.visible) return;
      const a = this.at, p = this.pos.array, wrap = v => v - Math.floor(v), c = camera.position;
      for (let i = 0; i < DROPS; i++) {
        const j = i * 3;
        a[j + 1] = wrap(a[j + 1] - dt * 32 / BOX.y);
        a[j + 2] = wrap(a[j + 2] + dt * speed / BOX.z);
        const x = c.x + (a[j] - 0.5) * BOX.x, y = c.y + (a[j + 1] - 0.4) * BOX.y, z = c.z + (a[j + 2] - 0.85) * BOX.z;
        p.set([x, y, z, x, y + 0.9, z - Math.min(50, speed) * 0.028], i * 6);
      }
      this.pos.needsUpdate = true;
    }
  };

  G.Effects = class {
    constructor(scene) {
      this.soft = new Pool(scene, 320, false);
      this.glow = new Pool(scene, 320, true);
    }
    smoke(at, vz) { this.soft.emit(at, { color: 0xe6e8ec, size: 0.6, grow: 2.6, life: 0.9, alpha: 0.45, vy: 0.9, vz: vz || 0, jitter: 1.6 }); }
    dust(at, n, power) {
      const c = this.dustColors || [0xc99a68, 0xa9b06c];
      for (let i = 0; i < n; i++) this.soft.emit(at, { color: c[Math.random() < 0.5 ? 0 : 1], size: 0.7, grow: 3, life: 1.1, alpha: 0.55, vy: power * 0.15, jitter: power });
    }
    flame(at, vel) {
      this.glow.emit(at, { color: 0xff7a14, size: 0.85, grow: -0.5, life: 0.22, alpha: 0.95, vx: vel.x, vy: vel.y, vz: vel.z, jitter: 1 });
      this.glow.emit(at, { color: 0x5fc8ff, size: 0.4, grow: -0.2, life: 0.1, alpha: 0.9, vx: vel.x, vy: vel.y, vz: vel.z, jitter: 0.4 });
    }
    ember(at) { this.glow.emit(at, { color: Math.random() < 0.5 ? 0xff5a00 : 0xffb000, size: 1.0, grow: -0.6, life: 0.45, alpha: 0.7, vy: 2.2, jitter: 1 }); }
    burst(at, color, n, speed, vz) {
      for (let i = 0; i < n; i++) this.glow.emit(at, { color, size: 0.35, life: 0.7, alpha: 1, gravity: 9, vz: vz || 0, jitter: speed });
    }
    steam(at, color) { this.soft.emit(at, { color: color || 0xf4fbff, size: 1.2, grow: 3.5, life: 1.2, alpha: 0.35, vy: 12, jitter: 3 }); }
    scale(v) { this.soft.material.uniforms.scale.value = v; this.glow.material.uniforms.scale.value = v; }
    clear() { this.soft.clear(); this.glow.clear(); }
    update(dt) { this.soft.update(dt); this.glow.update(dt); }
  };
})(globalThis.G);
