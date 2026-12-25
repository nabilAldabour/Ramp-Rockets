// Realistic car physics for open-world driving: a two-axle ("bicycle") model with real mass, real power, tyre grip
// that saturates, weight transfer, aerodynamic drag and downforce, front-wheel steering, front/rear/all-wheel drive,
// plus the driver aids every modern car has (traction control, stability control, ABS).
// The City is life size, so it runs in real units: metres, seconds, newtons. The HUD shows the true km/h.
(function (G) {
  const g = 9.81, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  // tyre: sideways force for a slip angle. Rises steeply, peaks near 8 degrees, then falls away a little
  const tyre = (alpha, Fz, mu, B) => mu * Fz * Math.sin(1.4 * Math.atan(B * alpha));

  class Vehicle {
    // fig: tuning figures { hp, kg, drive, mu, handle, brake, down, drag }; topShown: the car's top speed as the
    // racing modes show it (world units x 1.9 = metres a second)
    constructor(fig, topShown, geom) {
      const m = this.m = fig.kg;
      this.drive = fig.drive || 'RWD';
      this.L = 2 * ((geom && geom.ws) || 1.35);                                          // wheelbase, as drawn
      const front = this.drive === 'FWD' ? 0.61 : this.drive === 'AWD' ? 0.5 : 0.52;    // share of the weight on the front wheels
      this.b = this.L * front; this.a = this.L - this.b;                                 // centre of mass to front axle (a) and rear axle (b)
      this.h = 0.5; this.Iz = m * this.a * this.b * 1.1;
      this.mu = (fig.mu || 1) * (0.94 + 0.06 * (fig.handle || 1)) * 1.12;   // a touch more grip than stock road tyres
      this.P = (fig.hp || 200) * 745.7 * 0.86;                                          // power at the wheels, watts
      this.vtop = topShown * 1.9;                                                        // metres a second
      this.rr = 0.012 * m * g;                                                           // rolling resistance
      this.kDrag = Math.max(0.2, (this.P / this.vtop - this.rr) / (this.vtop * this.vtop));
      this.kDown = (fig.down || 0) * 14;
      this.brakeMax = (fig.brake || 1) * 1.1 * m * g;
      this.ax = 0; this.FyfPrev = 0; this.FyrPrev = 0; this.delta = 0;
    }
    // k: the car ({ x, z, yaw, fs, ls, r }). input: { steer -1..1, gas 0..1, brake, surface, wet }
    step(k, input, dt) {
      const n = 4, h = dt / n;
      for (let i = 0; i < n; i++) this.sub(k, input, h);
    }
    sub(k, inp, dt) {
      const m = this.m, L = this.L, a = this.a, b = this.b;
      let vx = k.fs, vy = k.ls, r = k.r || 0;
      const speed = Math.hypot(vx, vy);
      const grass = inp.surface === 'grass';
      const mu = this.mu * (grass ? 0.6 : 1) * (inp.wet ? 0.8 : 1);
      // steering: full lock at parking speed, less as speed builds (like a real steering rack and a real driver)
      const lock = 0.55 / (1 + Math.pow(Math.max(0, vx) / 30, 2) * 1.6);
      this.delta += (inp.steer * lock - this.delta) * Math.min(1, dt * 20);
      const d = this.delta;
      // donuts: full lock and full throttle at low speed overpower the rear tyres; the aids step aside and the tail swings round
      // it starts only from (nearly) standing still, under 15 km/h, and keeps going while you hold lock and throttle
      const wantDonut = Math.abs(inp.steer) > 0.8 && (inp.gas || 0) > 0.9 && !grass && (this.donut > 0.05 ? vx < 22 : vx < 4.2);
      this.donut = clamp((this.donut || 0) + (wantDonut ? dt * 3 : -dt * 2.5), 0, 1);
      const dn = this.donut;
      // loads on each axle: static share, weight moving forward under braking and back under power, and downforce
      const down = this.kDown * vx * vx;
      const Fzf = Math.max(0, m * g * b / L - m * this.ax * this.h / L + down * 0.45);
      const Fzr = Math.max(0, m * g * a / L + m * this.ax * this.h / L + down * 0.55);
      const capF = mu * Fzf, capR = mu * Fzr;
      // what each tyre has left for driving and braking after the cornering it is doing (the friction circle)
      const leftF = capF * Math.sqrt(Math.max(0.12, 1 - (this.FyfPrev / (capF || 1)) ** 2));
      const leftR = capR * Math.sqrt(Math.max(0.12, 1 - (this.FyrPrev / (capR || 1)) ** 2));
      // engine (with traction control: never more than the tyres can take) and brakes (with ABS)
      let Fxf = 0, Fxr = 0;
      const gas = inp.gas || 0;
      if (gas > 0 && vx > -0.5) {
        const F = this.P / Math.max(vx, 3) * gas;
        const share = this.drive === 'FWD' ? 1 : this.drive === 'RWD' ? 0 : 0.42;
        Fxf = Math.min(F * share, leftF * 0.92); Fxr = Math.min(F * (1 - share), leftR * 0.92);
      } else if (gas > 0) Fxf = Fxr = 0.3 * m * g * 0.5;                                // rolling back: the throttle pulls forward
      if (inp.brake) {
        if (vx > 0.4) { Fxf -= Math.min(this.brakeMax * 0.66, leftF * 0.95); Fxr -= Math.min(this.brakeMax * 0.34, leftR * 0.95); }
        else if (vx > -6) { const R = m * g * 0.3; if (this.drive === 'FWD') Fxf -= R; else Fxr -= R; }   // reverse gear
      }
      if (!gas && !inp.brake && Math.abs(vx) > 0.3) { const e = Math.sign(vx) * Math.min(m * g * 0.04, leftR * 0.5); if (this.drive === 'FWD') Fxf -= e; else Fxr -= e; }   // engine braking
      const latF = Math.sqrt(Math.max(0.15, 1 - (Fxf / (capF || 1)) ** 2)), latR = Math.sqrt(Math.max(0.15, 1 - (Fxr / (capR || 1)) ** 2));
      // slip angles and cornering forces (y points to the car's right; r > 0 turns right)
      const vxs = Math.max(Math.abs(vx), 1.5);
      const af = Math.atan2(vy + a * r, vxs) - d * Math.sign(vx || 1);
      const ar = Math.atan2(vy - b * r, vxs);
      const Fyf = -tyre(af, Fzf, mu, 9) * latF, Fyr = -tyre(ar, Fzr, mu * 1.05, 11) * latR;   // grippier rears: a stable road-car set-up
      this.FyfPrev = Fyf; this.FyrPrev = Fyr;
      // drag and rolling resistance
      const drag = this.kDrag * vx * Math.abs(vx) + (Math.abs(vx) > 0.2 ? Math.sign(vx) * this.rr * (grass ? 5 : 1) : 0);
      // all the forces in the car's frame
      const cd = Math.cos(d), sd = Math.sin(d);
      const Fx = Fxf * cd - Fyf * sd + Fxr - drag;
      const Fy = Fxf * sd + Fyf * cd + Fyr;
      const Mz = a * (Fxf * sd + Fyf * cd) - b * Fyr;
      // stability control: when the car rotates faster than its path bends (a slide starting), it is nudged back into line
      let esc = 0;
      if (vx > 6 && dn < 0.2) {
        const excess = r - Fy / (m * vx);
        if (Math.abs(excess) > 0.08) esc = -this.Iz * 20 * (excess - Math.sign(excess) * 0.08);
      }
      vx += (Fx / m + vy * r) * dt; vy += (Fy / m - vx * r) * dt; r += (Mz + esc) / this.Iz * dt;
      const beta = Math.atan2(vy, Math.max(vx, 1));
      if (vx > 6 && dn < 0.2 && Math.abs(beta) > 0.12) vy -= (vy - Math.tan(Math.sign(beta) * 0.12) * vx) * Math.min(1, dt * 3);
      this.ax += (Fx / m - this.ax) * Math.min(1, dt * 8);
      // at walking pace the tyre forces are not trustworthy: blend to pure rolling geometry, where the rear wheels
      // follow their own track and the front wheels lead the car round
      const slow = clamp((5 - speed) / 5, 0, 1) * (1 - dn);
      if (slow > 0) {
        const rk = vx * Math.tan(d) / L;
        r += (rk - r) * slow; vy += (b * rk - vy) * slow;
      }
      if (Math.abs(vx) < 0.15 && !gas && !inp.brake) vx = 0;
      if (dn > 0) {
        // the spinning rear wheels push the tail round the front ones: the car pivots near its front axle
        const s = Math.sign(inp.steer), k2 = Math.min(1, dt * 3.5) * dn;
        r += (s * 2.3 - r) * k2; vx += (3.5 - vx) * k2 * 0.6; vy += (-r * a * 0.9 - vy) * k2;
      }
      k.yaw += r * dt;
      const fx = Math.sin(k.yaw), fz = -Math.cos(k.yaw), rx = Math.cos(k.yaw), rz = Math.sin(k.yaw);
      k.x += (fx * vx + rx * vy) * dt; k.z += (fz * vx + rz * vy) * dt;
      k.fs = vx; k.ls = vy; k.r = r;
      this.slip = Math.max(Math.abs(af), Math.abs(ar), dn * 0.4); k.steerOut = d / 0.55;
    }
  }
  Vehicle.KMH = 3.6;
  G.Vehicle = Vehicle;
})(globalThis.G);
