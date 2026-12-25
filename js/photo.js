// Photo mode: from the pause menu in any race, Traffic run or the City. The game stays frozen, the HUD hides,
// and you swing the camera round your car, zoom, tilt, pick a look and take a picture you can save.
(function (G) {
  const T = THREE, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const LOOKS = [['none', 'Natural', ''], ['vivid', 'Vivid', 'saturate(1.35) contrast(1.08)'], ['warm', 'Golden', 'sepia(.25) saturate(1.2) brightness(1.04)'], ['cool', 'Night blue', 'hue-rotate(-12deg) saturate(1.1) brightness(.95)'], ['mono', 'Black & white', 'grayscale(1) contrast(1.15)'], ['film', 'Film', 'sepia(.18) contrast(1.12) saturate(.85)']];
  let el = null, state = null;
  const P = G.Photo = {
    get on() { return !!state; },
    open(race, core) {
      if (state || !race || !race.player) return;
      const k = race.player, cam = core.camera;
      const yaw0 = Math.atan2(cam.position.x - k.x, cam.position.z - k.z);
      state = { race, core, yaw: yaw0, pitch: 0.28, dist: 7.5, fov: cam.fov, roll: 0, look: 'none', orig: { fov: cam.fov } };
      document.getElementById('app').classList.add('photo');
      el = document.createElement('div'); el.id = 'photo'; el.className = 'interactive';
      el.innerHTML = `<div class="ph-top"><b>Photo mode</b><span>Drag to move the camera · pinch or scroll to zoom</span><button class="btn dark mini" data-ph="close">Done</button></div>
        <div class="ph-bottom">
          <div class="ph-looks">${LOOKS.map(([id, n]) => `<button data-ph="look" data-v="${id}" class="${id === 'none' ? 'on' : ''}">${n}</button>`).join('')}</div>
          <label class="ph-slider"><span>Lens</span><input type="range" min="18" max="80" value="${Math.round(cam.fov)}" data-ph="fov"></label>
          <label class="ph-slider"><span>Tilt</span><input type="range" min="-20" max="20" value="0" data-ph="roll"></label>
          <button class="btn primary ph-shot" data-ph="shot"><span>Take photo</span></button>
        </div><div class="ph-preview" hidden></div>`;
      document.getElementById('app').append(el);
      el.addEventListener('click', onClick);
      el.addEventListener('input', e => { const t = e.target; if (t.dataset.ph === 'fov') state.fov = +t.value; if (t.dataset.ph === 'roll') state.roll = +t.value * Math.PI / 180; });
      // drag to orbit, pinch or wheel to zoom
      const pts = new Map(); let pinch = 0;
      el.addEventListener('pointerdown', e => { if (e.target.closest('button, input, .ph-preview')) return; pts.set(e.pointerId, [e.clientX, e.clientY]); try { el.setPointerCapture(e.pointerId); } catch (_) { } });
      el.addEventListener('pointermove', e => {
        if (!pts.has(e.pointerId) || !state) return;
        const [x, y] = pts.get(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
        if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) state.dist = clamp(state.dist * pinch / d, 2.5, 30); pinch = d; return; }
        state.yaw -= (e.clientX - x) * 0.008; state.pitch = clamp(state.pitch + (e.clientY - y) * 0.005, -0.05, 1.3);
      });
      const up = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch = 0; };
      el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
      el.addEventListener('wheel', e => { e.preventDefault(); state.dist = clamp(state.dist * (1 + Math.sign(e.deltaY) * 0.1), 2.5, 30); }, { passive: false });
    },
    // called every frame while the game is paused
    frame() {
      if (!state) return;
      const { race, core } = state, k = race.player, cam = core.camera;
      const tx = k.x, ty = (k.y || 0) + 0.7, tz = k.z, cp = Math.cos(state.pitch);
      cam.position.set(tx + Math.sin(state.yaw) * cp * state.dist, ty + Math.sin(state.pitch) * state.dist + 0.3, tz + Math.cos(state.yaw) * cp * state.dist);
      cam.up.set(Math.sin(state.roll) * Math.cos(state.yaw), Math.cos(state.roll), -Math.sin(state.roll) * Math.sin(state.yaw));
      cam.lookAt(tx, ty, tz); cam.fov = state.fov; cam.updateProjectionMatrix();
    },
    shot() {
      const canvas = document.getElementById('view') || document.querySelector('canvas');
      if (G.debug && G.debug.render) G.debug.render();                 // draw now so the picture can be read
      const filter = (LOOKS.find(l => l[0] === state.look) || LOOKS[0])[2];
      const out = document.createElement('canvas'); out.width = canvas.width; out.height = canvas.height;
      const x = out.getContext('2d'); if (filter) x.filter = filter; x.drawImage(canvas, 0, 0);
      x.filter = 'none'; x.font = `600 ${Math.round(out.height * 0.022)}px Saira, sans-serif`; x.fillStyle = 'rgba(255,255,255,.7)'; x.textAlign = 'right';
      x.fillText('RAMP ROCKETS', out.width - out.height * 0.03, out.height * 0.96);
      let url = ''; try { url = out.toDataURL('image/jpeg', 0.92); } catch (e) { return; }
      // a download where the browser allows it, and always a preview to long-press or right-click
      try { const a = document.createElement('a'); a.href = url; a.download = 'ramp-rockets-photo.jpg'; document.body.append(a); a.click(); a.remove(); } catch (e) { /* blocked */ }
      const pv = el.querySelector('.ph-preview');
      pv.innerHTML = `<img alt="Your photo" src="${url}"><p>Saved to your downloads if your browser allows it. You can also long-press or right-click the picture to save it.</p><button class="btn dark mini" data-ph="back">Back</button>`;
      pv.hidden = false;
      G.Audio && G.Audio.play('ring');
    },
    close() {
      if (!state) return;
      const cam = state.core.camera; cam.up.set(0, 1, 0); cam.fov = state.orig.fov; cam.updateProjectionMatrix();
      document.getElementById('view') && (document.getElementById('view').style.filter = '');
      document.getElementById('app').classList.remove('photo');
      if (el) el.remove(); el = null; state = null;
    }
  };
  function onClick(e) {
    const b = e.target.closest('[data-ph]'); if (!b || !state) return;
    const a = b.dataset.ph;
    if (a === 'close') { P.close(); G.RaceUI.pauseShow(true); }
    else if (a === 'look') { state.look = b.dataset.v; el.querySelectorAll('[data-ph=look]').forEach(x => x.classList.toggle('on', x === b)); const v = document.getElementById('view'); if (v) v.style.filter = (LOOKS.find(l => l[0] === state.look) || LOOKS[0])[2]; }
    else if (a === 'shot') P.shot();
    else if (a === 'back') el.querySelector('.ph-preview').hidden = true;
  }
})(globalThis.G);
