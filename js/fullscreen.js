// Full screen. A browser only allows it in answer to a tap, so the game asks on the first one.
// A game added to the home screen already opens full screen through manifest.webmanifest.
(function (G) {
  const page = document.documentElement;
  const request = page.requestFullscreen || page.webkitRequestFullscreen;
  const active = () => !!(document.fullscreenElement || document.webkitFullscreenElement);

  // follows the Screen setting; "auto" leaves the phone free to turn (locking it re-triggers Chrome's exit notice)
  function lock() {
    const o = (G.debug && G.debug.save && G.debug.save.orient) || 'auto';
    if (o === 'auto') return;
    try { const p = screen.orientation.lock(o); if (p) p.catch(() => {}); } catch (e) { /* not available */ }
  }
  let asked = 0;

  G.Screen = {
    supported: !!request,
    // opened from the home screen
    get installed() {
      return navigator.standalone === true || (!active() && matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches);
    },
    touch: matchMedia('(pointer: coarse)').matches,
    active,
    enter() {
      if (!request || active() || this.installed) return;
      if (performance.now() - asked < 8000) return;   // one request at a time: each one makes Chrome show its notice again
      asked = performance.now();
      try {
        const p = request.call(page, { navigationUI: 'hide' });
        if (p) p.then(lock, () => {});          // a refusal leaves the game as it was
        else lock();
      } catch (e) { /* refused */ }
    },
    exit() {
      const leave = document.exitFullscreen || document.webkitExitFullscreen;
      if (!active() || !leave) return;
      try { const p = leave.call(document); if (p) p.catch(() => {}); } catch (e) { /* already out */ }
    }
  };
})(globalThis.G);
