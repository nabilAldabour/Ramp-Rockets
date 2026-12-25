// Install the game to the home screen. Android and desktop Chrome have their own install dialog, which a tap here
// opens; Safari on iPhone and iPad has none, so the popup shows the way in through the Share menu.
// Shown by itself once per visit on the home screen, never inside Claude's artifact page or the installed game.
(function (G) {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const android = /Android/.test(ua);
  // an app's own web view (Instagram, WhatsApp and the like) on iPhone has no Add to Home Screen
  const iosWebView = ios && !/Safari\//.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
  const iosOther = ios && /CriOS|FxiOS|EdgiOS/.test(ua);     // Chrome, Firefox or Edge on iPhone: Share sits by the address bar
  const framed = (() => { try { return window.top !== window.self; } catch (e) { return true; } })();
  const KEY = 'ramp-rockets-install', SNOOZE = 3 * 864e5;
  let deferred = null, shown = false, started = performance.now();

  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  const write = o => { try { localStorage.setItem(KEY, JSON.stringify(Object.assign(read(), o))); } catch (e) { /* private mode */ } };
  const installed = () => (G.Screen ? G.Screen.installed : matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches) || read().done;

  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; refresh(); });
  window.addEventListener('appinstalled', () => { deferred = null; write({ done: 1 }); close(); refresh(); });

  const ICON = {
    share: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M8 10H6a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1h-2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    add: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 8.5v7M8.5 12h7" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    menu: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5.5" r="1.9" fill="currentColor"/><circle cx="12" cy="12" r="1.9" fill="currentColor"/><circle cx="12" cy="18.5" r="1.9" fill="currentColor"/></svg>',
    x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>'
  };
  const step = (n, html) => `<li><i>${n}</i><span>${html}</span></li>`;

  function body() {
    if (deferred) return { steps: '', main: '<button class="btn primary" data-i="install"><span>Install</span></button>' };
    if (iosWebView) return { steps: `<ol class="in-steps">${step(1, 'Open this page in <b>Safari</b>: tap the menu of this app and choose <b>Open in browser</b>.')}${step(2, `Tap <b>Share</b> <em>${ICON.share}</em> and then <b>Add to Home Screen</b> <em>${ICON.add}</em>.`)}</ol>` };
    if (ios) return { steps: `<ol class="in-steps">${step(1, `Tap <b>Share</b> <em>${ICON.share}</em> ${iosOther ? 'next to the address bar' : 'in the toolbar'}.`)}${step(2, `Scroll down and tap <b>Add to Home Screen</b> <em>${ICON.add}</em>.`)}${step(3, 'Tap <b>Add</b>. The game appears on your home screen.')}</ol>` };
    return { steps: `<ol class="in-steps">${step(1, `Tap the browser menu <em>${ICON.menu}</em> at the top right.`)}${step(2, 'Tap <b>Install app</b> or <b>Add to Home screen</b>.')}${step(3, 'Tap <b>Install</b>. The game appears with your apps.')}</ol>` };
  }

  function render(el) {
    const b = body();
    el.innerHTML = `<div class="rc-popcard install-card" role="dialog" aria-modal="true" aria-labelledby="in-h">
      <button class="icon-btn in-x" data-i="close" aria-label="Close">${ICON.x}</button>
      <div class="in-top"><img src="icons/icon-192.png" alt="" width="64" height="64"><div><h3 id="in-h">Install Ramp Rockets</h3><p>Opens full screen from your home screen and plays offline.</p></div></div>
      ${b.steps}
      <div class="in-actions">${b.main || '<button class="btn primary" data-i="close"><span>Got it</span></button>'}<button class="btn dark" data-i="later"><span>Not now</span></button></div></div>`;
  }

  function open(auto) {
    if (installed() || framed) return false;
    close(); shown = true;
    const el = document.createElement('div'); el.className = 'rc-pop install-pop'; el.id = 'install-pop';
    render(el);
    el.addEventListener('click', async e => {
      const b = e.target.closest('[data-i]');
      if (!b) { if (e.target === el) { if (auto) write({ snooze: Date.now() }); close(); } return; }
      const act = b.dataset.i;
      if (act === 'install' && deferred) {
        const ev = deferred; deferred = null;
        try { await ev.prompt(); const c = await ev.userChoice; if (c && c.outcome === 'accepted') write({ done: 1 }); else write({ snooze: Date.now() }); } catch (err) { /* already used */ }
        close(); refresh(); return;
      }
      if (act === 'later' || auto) write({ snooze: Date.now() });   // a dismissed popup waits a few days
      close();
    });
    (document.getElementById('app') || document.body).append(el);
    return true;
  }
  function close() { const p = document.getElementById('install-pop'); if (p) p.remove(); }

  // the Settings row, and the popup if Chrome's install dialog became ready while it was open
  function refresh() {
    const row = document.getElementById('row-install');
    if (row) row.hidden = !G.Install.can;
    const p = document.getElementById('install-pop'); if (p) render(p);
  }

  // offered by itself on the home screen when nothing else is open
  function tick() {
    if (shown || !G.Install.can || navigator.webdriver) return;
    const s = read(); if (s.snooze && Date.now() - s.snooze < SNOOZE) return;
    if (document.body.dataset.screen !== 'home' || document.querySelector('.rc-pop, .modal.on, #tutorial.on')) return;
    if (!deferred && !ios && !android) return;                      // a computer without Chrome's dialog: Settings only
    if (!deferred && android && performance.now() - started < 6000) return;   // give Chrome time to offer its own dialog
    if (performance.now() - started < 2500) return;
    open(true);
  }
  setInterval(tick, 1200);

  document.addEventListener('click', e => { if (e.target.closest('#set-install')) open(false); });

  G.Install = {
    get can() { return !installed() && !framed && !!(deferred || ios || android); },
    get native() { return !!deferred; },
    open, close, refresh
  };
})(globalThis.G = globalThis.G || {});
