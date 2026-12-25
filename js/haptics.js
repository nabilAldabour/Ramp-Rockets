// Vibration for impacts and rewards. Works on Android browsers; iPhones do not offer it to web pages.
(function (G) {
  const PATTERNS = {
    crash: [90, 50, 160], smash: 18, ring: 25, near: 12, takeoff: 18, pad: 20,
    perfect: [20, 40, 35], mission: [30, 60, 30], record: [40, 60, 40, 60, 80], tap: 12
  };
  let last = 0;
  G.Haptics = {
    enabled: true,
    get supported() { return typeof navigator.vibrate === 'function'; },
    // amount: landing impact in m/s
    vibrate(ms) { if (this.enabled && this.supported) try { navigator.vibrate(ms); } catch (e) { /* ignore */ } },
    buzz(name, amount) {
      let pattern = PATTERNS[name];
      if (name === 'land') pattern = amount > 5 ? Math.round(Math.min(90, 8 + amount * 3)) : null;
      if (pattern && G.Pad && G.Pad.connected && this.enabled) {          // a controller rumbles instead
        const ms = Array.isArray(pattern) ? pattern.reduce((a, b) => a + b, 0) : pattern;
        G.Pad.rumble(ms, name === 'crash' ? 1 : name === 'land' ? Math.min(1, amount / 20) : 0.35);
      }
      if (!this.enabled || !this.supported) return false;
      if (!pattern) return false;
      const now = performance.now(), heavy = name === 'crash' || name === 'mission';
      if (now - last < 90 && !heavy) return false;       // a wall of bricks is one buzz
      last = now;
      try { return navigator.vibrate(pattern); } catch (e) { return false; }
    }
  };
})(globalThis.G);
