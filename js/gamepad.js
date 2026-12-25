// Controllers (Xbox, PlayStation and most others through the browser's Gamepad API).
// Buttons are turned into the same key presses the keyboard makes, so every screen works with no extra code;
// the left stick also gives smooth analog steering in races. Rumble follows the phone vibration events.
(function (G) {
  const DEAD = 0.18, keyDown = new Set();
  const Pad = G.Pad = { connected: false, steer: 0, gas: 0, brake: 0, context: 'menu' };
  const send = (code, down) => {
    if (down === keyDown.has(code)) return;
    if (down) keyDown.add(code); else keyDown.delete(code);
    const key = code === 'Space' ? ' ' : code.startsWith('Key') ? code.slice(3).toLowerCase() : code;
    window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key, bubbles: true }));
  };
  // menus: the d-pad or stick moves between buttons, A presses, B goes back
  let navT = 0;
  function focusables() {
    const pop = document.getElementById('daily-pop') || document.querySelector('.rc-pop:not([hidden])');
    const root = pop || document.querySelector('.screen.on') || document.body;
    return [...root.querySelectorAll('button, [data-act], [tabindex="0"]')].filter(el => !el.disabled && el.offsetParent !== null && el.getBoundingClientRect().width > 0);
  }
  function move(dx, dy) {
    const list = focusables(); if (!list.length) return;
    const cur = document.activeElement, i = list.indexOf(cur);
    if (i < 0) { list[0].focus(); return; }
    // the nearest button in the pushed direction
    const r0 = cur.getBoundingClientRect(), cx = r0.left + r0.width / 2, cy = r0.top + r0.height / 2;
    let best = null, bestD = 1e9;
    for (const el of list) {
      if (el === cur) continue;
      const r = el.getBoundingClientRect(), x = r.left + r.width / 2 - cx, y = r.top + r.height / 2 - cy;
      const along = x * dx + y * dy, side = Math.abs(x * dy - y * dx);
      if (along <= 4) continue;
      const d = along + side * 2.2; if (d < bestD) { bestD = d; best = el; }
    }
    if (best) { best.focus(); best.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  }
  const prev = {};
  const edge = (id, on) => { const was = prev[id]; prev[id] = on; return on && !was; };
  function poll() {
    requestAnimationFrame(poll);
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = [...pads].find(p => p && p.connected);
    Pad.connected = !!gp; Pad.gp = gp;
    if (!gp) { Pad.steer = 0; for (const c of [...keyDown]) send(c, false); return; }
    const b = i => gp.buttons[i] ? gp.buttons[i].value || (gp.buttons[i].pressed ? 1 : 0) : 0;
    const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
    const sx = Math.abs(ax) < DEAD ? 0 : (ax - Math.sign(ax) * DEAD) / (1 - DEAD);
    const left = b(14) > 0.5 || ax < -0.5, right = b(15) > 0.5 || ax > 0.5, up = b(12) > 0.5 || ay < -0.5, down = b(13) > 0.5 || ay > 0.5;
    const A = b(0) > 0.5, B = b(1) > 0.5, X = b(2) > 0.5, Y = b(3) > 0.5, RB = b(5) > 0.5, LT = b(6), RT = b(7), start = b(9) > 0.5, back = b(8) > 0.5;
    if (A || B || X || Y || start || Math.abs(ax) > 0.5 || Math.abs(ay) > 0.5 || RT > 0.2) { if (G.Platform && !G.pc) G.Platform.set(true); }
    const ctx = Pad.context;
    if (ctx === 'race') {                 // Grand Prix, Traffic, City
      Pad.steer = Math.abs(b(14) - b(15)) > 0.5 ? b(15) - b(14) : sx; Pad.gas = RT; Pad.brake = LT;
      send('KeyW', RT > 0.25); send('KeyS', LT > 0.25);
      send('Space', A || RB); send('KeyE', X || B || Y);
      send('KeyA', false); send('KeyD', false);
      if (edge('start', start || back)) { send('Escape', true); send('Escape', false); }
    } else if (ctx === 'ramp') {          // Ramp Rush: A or RT revs and boosts, the stick tips the nose and steers
      Pad.steer = 0;
      send('Space', A || RT > 0.4); send('KeyW', up); send('KeyS', down); send('KeyA', left); send('KeyD', right);
      if (edge('y', Y)) { send('KeyR', true); send('KeyR', false); }
      if (edge('start', start || back || B)) { send('Escape', true); send('Escape', false); }
    } else {                              // menus
      Pad.steer = 0; for (const c of [...keyDown]) send(c, false);
      const now = performance.now(), dir = left ? [-1, 0] : right ? [1, 0] : up ? [0, -1] : down ? [0, 1] : null;
      if (dir && now > navT) { navT = now + (prev.held ? 140 : 320); prev.held = true; move(dir[0], dir[1]); } else if (!dir) { prev.held = false; navT = 0; }
      if (edge('a', A)) { const el = document.activeElement; if (el && el !== document.body && el.click) el.click(); else { const l = focusables(); if (l[0]) l[0].focus(); } }
      if (edge('b', B || back)) { send('Escape', true); send('Escape', false); }
      if (edge('start', start)) { const p = document.querySelector('.screen.on .btn.primary, .screen.on .primary'); if (p) p.click(); }
    }
    for (const id of ['a', 'b', 'y', 'start']) if (!{ a: A, b: B || back, y: Y, start: start || back }[id]) prev[id] = false;
  }
  // rumble: the same moments that buzz a phone
  Pad.rumble = (ms, strong) => {
    const gp = Pad.gp, act = gp && gp.vibrationActuator;
    if (!act || !act.playEffect) return;
    try { act.playEffect('dual-rumble', { duration: Math.min(600, ms), strongMagnitude: strong, weakMagnitude: Math.min(1, strong + 0.25) }); } catch (e) { /* not supported */ }
  };
  addEventListener('gamepadconnected', () => { if (G.UI && G.UI.toast) G.UI.toast('Controller connected', 'gold'); });
  if (navigator.getGamepads) requestAnimationFrame(poll);
})(globalThis.G);
