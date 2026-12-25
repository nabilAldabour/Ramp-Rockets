// Tilt driving: turns the phone's orientation into pitch and steering values from -1 to 1.
(function (G) {
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const RAD = Math.PI / 180;
  const SENS = [0.7, 1, 1.45];       // low, normal, high

  // Phone angles (z, then x, then y rotation) as a quaternion [w, x, y, z].
  const mul = (a, b) => [
    a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3],
    a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
    a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1],
    a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0]];
  const turnAbout = (axis, deg) => { const q = [Math.cos(deg * RAD / 2), 0, 0, 0]; q[axis] = Math.sin(deg * RAD / 2); return q; };
  const orientation = (alpha, beta, gamma) => mul(mul(turnAbout(3, alpha), turnAbout(1, beta)), turnAbout(2, gamma));

  // How the phone has moved since `from`, measured about its own screen:
  // pitch = top edge coming towards you, roll = right edge dipping, or twisting like a steering wheel.
  // Measuring the change this way works whether the phone is held flat or upright.
  function movement(from, to, screenAngle) {
    let q = mul([from[0], -from[1], -from[2], -from[3]], to);
    if (q[0] < 0) q = q.map(v => -v);
    const len = Math.hypot(q[1], q[2], q[3]);
    const k = len < 1e-6 ? 2 : 2 * Math.atan2(len, q[0]) / len;
    let x = q[1] * k, y = q[2] * k;
    const z = q[3] * k;
    if (screenAngle === 90) [x, y] = [-y, x];
    else if (screenAngle === 270 || screenAngle === -90) [x, y] = [y, -x];
    else if (screenAngle === 180) [x, y] = [-x, -y];
    return { pitch: x, roll: y - z };
  }

  // ignore small wobbles, reach full strength at `full` degrees
  const shape = (rad, dead, full) => Math.sign(rad) * clamp((Math.abs(rad) / RAD - dead) / (full - dead), 0, 1);

  let raw = null, now = null, zero = null, listening = false, timer = 0;

  function onTilt(e) {
    if (!Number.isFinite(e.beta) || !Number.isFinite(e.gamma)) return;
    const q = raw = orientation(e.alpha || 0, e.beta, e.gamma);
    if (!zero) now = zero = q;              // first reading after a re-centre becomes level
    else {
      // light smoothing against sensor jitter
      const same = q[0] * now[0] + q[1] * now[1] + q[2] * now[2] + q[3] * now[3] < 0 ? -1 : 1;
      const mix = now.map((v, i) => v + (q[i] * same - v) * 0.45), n = Math.hypot(...mix);
      now = mix.map(v => v / n);
    }
    Tilt.status = 'ok';
  }

  function listen() {
    if (!listening) { window.addEventListener('deviceorientation', onTilt); listening = true; }
    if (Tilt.status === 'ok') return;
    Tilt.status = 'waiting';
    clearTimeout(timer);
    timer = setTimeout(() => { if (Tilt.status === 'waiting') Tilt.status = 'nodata'; }, 2000);
  }

  const Tilt = G.Tilt = {
    // 'off' | 'waiting' | 'ok' | 'nodata' | 'denied' | 'unsupported'
    status: 'off', wanted: false, sensitivity: 1, invert: false,

    // Call from a tap where possible: iPhones only ask for motion permission then.
    enable() {
      this.wanted = true;
      const E = window.DeviceOrientationEvent;
      if (!E) { this.status = 'unsupported'; return; }
      if (typeof E.requestPermission !== 'function') return listen();
      if (this.status === 'ok') return;
      let ask;
      try { ask = E.requestPermission(); } catch (err) { ask = Promise.reject(err); }
      ask.then(answer => {
        if (!this.wanted) return;
        if (answer === 'granted') listen(); else this.status = 'denied';
      }).catch(() => { if (this.wanted) this.status = 'denied'; });
    },

    disable() {
      this.wanted = false;
      window.removeEventListener('deviceorientation', onTilt);
      clearTimeout(timer);
      listening = false; raw = now = zero = null; this.status = 'off';
    },

    // The way the phone is held right now becomes "level". If the sensor has not
    // reported yet, its next reading is used instead.
    calibrate() { now = zero = raw; },

    get active() { return this.wanted && this.status === 'ok'; },

    // pitch: +1 is nose up. steer: +1 is right.
    read() {
      if (!this.active || !now || !zero) return { pitch: 0, steer: 0 };
      const k = SENS[this.sensitivity] || 1;
      const turn = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
      const m = movement(zero, now, turn);
      return {
        pitch: shape(m.pitch, 3.5, 3.5 + 18 / k) * (this.invert ? -1 : 1),
        steer: shape(m.roll, 2.5, 2.5 + 22 / k)
      };
    }
  };
  Tilt.movement = movement; Tilt.orientation = orientation;
})(globalThis.G);
