// PC or phone: a mouse and keyboard get the PC layout (no on-screen buttons, bigger UI, key hints, sharper graphics).
// "Auto" follows what is being used: touching the screen switches to the phone layout, a mouse click or key press back to PC.
(function (G) {
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const forced = globalThis.RR_INPUT || new URLSearchParams(location.search).get('input');   // tests and links can pin it
  const P = G.Platform = {
    pref: 'auto', pc: forced ? forced === 'pc' : fine.matches, listeners: [],
    on(fn) { this.listeners.push(fn); },
    // pref: 'auto' | 'pc' | 'touch' (Settings → Controls)
    setPref(p) { this.pref = ['pc', 'touch'].includes(p) ? p : 'auto'; if (this.pref !== 'auto') this.set(this.pref === 'pc'); else if (!forced) this.set(fine.matches); },
    set(pc) {
      if (pc === this.pc) return;
      this.pc = pc; apply();
      for (const f of this.listeners) try { f(pc); } catch (e) { console.error(e); }
    }
  };
  function apply() { G.pc = P.pc; document.documentElement.classList.toggle('pc', P.pc); if (document.body) document.body.classList.toggle('pc', P.pc); }
  apply();
  if (!forced) {
    addEventListener('pointerdown', e => { if (P.pref !== 'auto') return; if (e.pointerType === 'touch') P.set(false); else if (e.pointerType === 'mouse' && fine.matches) P.set(true); }, true);
    addEventListener('keydown', e => { if (P.pref === 'auto' && !e.repeat && /^(Key[WASDE]|Arrow|Space|Escape)/.test(e.code)) P.set(true); }, true);
  }
})(globalThis.G);
