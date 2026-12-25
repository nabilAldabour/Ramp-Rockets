// The first-run tutorial: launch, boost, steer, nose, land. Time almost stops while each air move is tried.
// Pure logic, so it can be tested in node. (The card on screen is drawn by ui.js.)
(function (G) {
  // id, title, instruction (which depends on whether tilt driving is on)
  const STEPS = [
    ['launch', 'Rev and launch', () => 'Hold anywhere to rev. Let go in the green zone.'],
    ['boost', 'Boost', () => 'Press and hold anywhere on the screen.'],
    ['steer', 'Steer', tilt => tilt ? 'Lean your phone left or right.' : 'Swipe your finger left or right.'],
    ['nose', 'Control the nose', tilt => tilt ? 'Tip the top of your phone up or down.' : 'Hold Nose up or Nose down.'],
    ['land', 'Land it', () => 'Come down on your wheels with the nose slightly up.']
  ];
  const PRACTICE = 0.8, PATIENCE = 8;       // seconds of trying that pass a step, and of waiting before moving on

  G.Tutorial = class {
    constructor() { this.stop(); }
    start() { this.index = 0; this.t = this.held = 0; }
    stop() { this.index = -1; }
    get active() { return this.index >= 0; }
    get step() { return this.active ? STEPS[this.index][0] : null; }
    advance() { this.index++; this.t = this.held = 0; if (this.index >= STEPS.length) this.stop(); }
    // What the card should say: {id, title, text, number, of}, or null while there is nothing to show.
    card(tilt) {
      if (!this.active || this.waiting) return null;
      const [id, title, text] = STEPS[this.index];
      return { id, title, text: text(tilt), number: this.index + 1, of: STEPS.length };
    }
    // dt: real seconds. d: {running, launched, cinematic, grounded, input}.
    // Returns {scale: speed of the game, done: true once the tutorial has just finished}.
    update(dt, d) {
      this.waiting = false;
      if (!this.active) return { scale: 1, done: false };
      if (this.step === 'launch') {
        if (d.running) this.advance(); else return { scale: 1, done: false };
      }
      if (!d.launched || d.cinematic) { this.waiting = true; return { scale: 1, done: false }; }
      this.t += dt;
      if (this.step === 'land') {
        if ((d.grounded && this.t > 1.2) || this.t > 6) { this.stop(); return { scale: 1, done: true }; }
        return { scale: this.t < 1.5 ? 0.5 : 1, done: false };
      }
      if (d.grounded) { this.stop(); return { scale: 1, done: true }; }       // came down early
      const input = d.input;
      const trying = this.step === 'boost' ? input.boost : Math.abs(this.step === 'steer' ? input.steer : input.pitch) > 0.3;
      if (trying) this.held += dt;
      if (this.held >= PRACTICE || this.t > PATIENCE) { this.advance(); return { scale: 0.45, done: false }; }
      return { scale: trying ? 0.4 : 0.1, done: false };
    }
  };
})(globalThis.G = globalThis.G || {});
