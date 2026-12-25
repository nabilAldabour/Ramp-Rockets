// Saved progress and all on-screen interface.
(function (G) {
  // v2 starts a new career (harder levels, one car each). The v1 save is only read, never changed.
  const KEY = 'ramprockets.save.v2', OLD = 'ramprockets.save.v1';
  const carSave = id => ({ upgrades: G.DEFAULT_UPGRADES(), paint: G.car(id).paint, style: G.DEFAULT_STYLE(), parts: [] });
  const findPart = (slot, option) => { const s = G.STYLE.find(x => x.id === slot); return s && s.options.find(o => o.id === option); };
  const ownsPart = (car, slot, option) => { const o = findPart(slot, option); return !!o && (o.price === 0 || car.parts.includes(slot + ':' + option)); };
  const fresh = () => ({ muted: false, music: true, vibrate: true, ghost: true, replays: true, tutorial: false, orient: 'auto', input: 'auto', gfxLevel: 'auto', ach: [], stats: {}, weather: 'day', graphics: 'realistic', fullscreen: true, tilt: false, sensitivity: 1, invert: false, coins: 0, level: 'stadium', cars: {}, owned: ['lagoon'], best: {}, missions: {}, runs: 0, board: false, nickname: '', playerId: '', race: { chute: 'classic', chutes: ['classic'], car: '', cc: 'normal', mode: 'gp', drift: 'auto', best: {}, lapBest: {}, cups: {}, played: 0, wins: 0, garage: [], lapCar: '', lapGarage: [], lapCars: {} } });
  const num = (v, max) => Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0;
  const paintOk = id => G.PAINTS.some(p => p.id === id);
  const read = key => { const r = JSON.parse(localStorage.getItem(key)); return r && typeof r === 'object' ? r : null; };
  G.Save = {
    ok: true,
    // Reads a save, ignoring anything invalid.
    load() {
      const d = fresh();
      try {
        const raw = read(KEY), from = raw || read(OLD);
        if (from) {                                   // sound setting and bought paints carry over
          d.muted = from.muted === true;
          if (Array.isArray(from.owned)) d.owned = [...new Set(['lagoon', ...from.owned.filter(paintOk)])];
        }
        if (raw) {
          d.coins = num(raw.coins, 1e9); d.runs = num(raw.runs, 1e9);
          d.tilt = raw.tilt === true; d.orient = ['auto', 'portrait', 'landscape'].includes(raw.orient) ? raw.orient : 'auto'; d.input = ['auto', 'pc', 'touch'].includes(raw.input) ? raw.input : 'auto';
    // achievements and running totals
    d.ach = Array.isArray(raw.ach) ? [...new Set(raw.ach.filter(a => typeof a === 'string' && /^[a-z0-9-]{2,20}$/.test(a)))] : [];
    d.stats = {}; if (raw.stats && typeof raw.stats === 'object') for (const k of ['km', 'near', 'titles', 'rainWins']) { const v = +raw.stats[k]; if (v > 0 && v < 1e8) d.stats[k] = k === 'km' ? Math.round(v * 100) / 100 : Math.round(v); } d.invert = raw.invert === true;
          d.fullscreen = raw.fullscreen !== false;
          if (['anime', 'cartoon', 'realistic'].includes(raw.graphics)) d.graphics = raw.graphics;
          d.gfxLevel = ['low', 'medium', 'high'].includes(raw.gfxLevel) ? raw.gfxLevel : 'auto';
          if ([0, 1, 2].includes(raw.sensitivity)) d.sensitivity = raw.sensitivity;
          for (const c of G.CARS) {
            const r = raw.cars && raw.cars[c.id];
            if (!r) continue;
            const own = this.car(d, c.id);
            for (const k in own.upgrades) own.upgrades[k] = num(r.upgrades && r.upgrades[k], G.MAX_LEVEL);
            if (paintOk(r.paint) && (d.owned.includes(r.paint) || r.paint === c.paint)) own.paint = r.paint;
            if (Array.isArray(r.parts)) own.parts = [...new Set(r.parts.filter(p => typeof p === 'string' && findPart(...p.split(':'))))];
            for (const s of G.STYLE) {
              const pick = r.style && r.style[s.id];
              if (ownsPart(own, s.id, pick)) own.style[s.id] = pick;
            }
          }
          for (const l of G.LEVELS) d.best[l.id] = num(raw.best && raw.best[l.id], 1e7);
          for (const l of G.LEVELS) {
            const m = raw.missions && raw.missions[l.id];
            if (Array.isArray(m)) d.missions[l.id] = [0, 1, 2].map(i => m[i] === true);
          }
          for (const k of ['music', 'vibrate', 'ghost', 'replays']) d[k] = raw[k] !== false;
          // players from before the tutorial existed already know how to drive
          d.tutorial = raw.tutorial === true || (raw.tutorial === undefined && d.runs > 0);
          if (Object.prototype.hasOwnProperty.call(G.WEATHER, raw.weather)) d.weather = raw.weather;
          d.board = raw.board === true;
          if (typeof raw.nickname === 'string') d.nickname = raw.nickname.slice(0, 16);
          if (typeof raw.playerId === 'string' && /^[a-z0-9]{12,40}$/.test(raw.playerId)) d.playerId = raw.playerId;
          if (G.LEVELS.some(l => l.id === raw.level) && G.unlocked(G.level(raw.level), d.best)) d.level = raw.level;
          const rr = raw.race;
          if (rr && typeof rr === 'object') {
            const R = d.race, skins = (G.RaceChutes ? G.RaceChutes.list : []).map(c => c.id);
            R.chutes = ['classic', ...(Array.isArray(rr.chutes) ? rr.chutes.filter(c => skins.includes(c) && c !== 'classic') : [])];
            if (R.chutes.includes(rr.chute)) R.chute = rr.chute;
            if (typeof rr.car === 'string' && G.CARS.some(c => c.id === rr.car)) R.car = rr.car;   // checked against owned cars when the race menu opens
            if (['easy', 'normal', 'hard'].includes(rr.cc)) R.cc = rr.cc;
            if (['gp', 'single', 'time', 'elim', 'lap', 'traffic'].includes(rr.mode)) R.mode = rr.mode;
            if (['attack', 'check', 'free'].includes(rr.tmode)) R.tmode = rr.tmode;
            if (['stick', 'arrows', 'wheel'].includes(rr.steer)) R.steer = rr.steer;
            if ([180, 360, 540, 720, 900].includes(rr.wheelDeg)) R.wheelDeg = rr.wheelDeg;
            if (['day', 'sunset', 'night', 'dynamic'].includes(rr.cityTime)) R.cityTime = rr.cityTime;
            if (['day', 'night', 'rain'].includes(rr.cond)) R.cond = rr.cond;
            if (rr.ghost === false) R.ghost = false;
            // Lap career: finishes per series, rival head-to-heads and the season in progress
            if (rr.career && typeof rr.career === 'object') {
              const c = rr.career, ids = (G.Career ? G.Career.SERIES : []).map(s => s.id), name = n => typeof n === 'string' && n.length < 24;
              R.career = { done: {}, h2h: {} };
              for (const [k, v] of Object.entries(c.done || {})) if (ids.includes(k) && v >= 1 && v <= 8) R.career.done[k] = Math.round(v);
              for (const [k, v] of Object.entries(c.h2h || {})) if (name(k) && Array.isArray(v) && v.length === 2) R.career.h2h[k] = v.map(x => Math.max(0, Math.min(999, x | 0)));
              const run = c.run;
              if (run && ids.includes(run.id) && Array.isArray(run.names) && run.names.every(name) && Array.isArray(run.cars) && run.round >= 0 && run.round < 8) {
                const pts = {}; for (const [k, v] of Object.entries(run.pts || {})) if (name(k) && v >= 0 && v < 1000) pts[k] = v | 0;
                R.career.run = { id: run.id, round: run.round | 0, names: run.names.slice(0, 7), cars: run.cars.filter(x => typeof x === 'string').slice(0, 7), pts };
              }
            }
            if (rr.dmg && typeof rr.dmg === 'object') { R.dmg = {}; for (const [k, v] of Object.entries(rr.dmg)) if (G.CARS.some(c => c.id === k) && v > 0 && v <= 1) R.dmg[k] = Math.round(v * 100) / 100; }
            // City progress: collectibles found, best camera speeds, best jump, chases
            if (Array.isArray(rr.cityFound)) R.cityFound = [...new Set(rr.cityFound.filter(i => Number.isInteger(i) && i >= 0 && i < 30))];
            if (rr.cityCams && typeof rr.cityCams === 'object') { R.cityCams = {}; for (const [k, v] of Object.entries(rr.cityCams)) if (/^[a-z-]{2,12}$/.test(k) && v > 0 && v < 1000) R.cityCams[k] = Math.round(v); }
            for (const f of ['cityJump', 'cityEscapes', 'cityBusts']) if (rr[f] > 0 && rr[f] < 1e6) R[f] = Math.round(rr[f]);
            if (['clear', 'rain', 'dynamic'].includes(rr.cityWeather)) R.cityWeather = rr.cityWeather;
            for (const t of G.RACE_TRACKS || []) { const b = rr.lapBest && rr.lapBest[t.id]; if (b > 0 && b < 1e7) R.lapBest[t.id] = Math.round(b); }
            if (rr.trafficBest && typeof rr.trafficBest === 'object') for (const h of G.HIGHWAYS || []) for (const m of ['attack', 'check']) { const k = h.id + ':' + m, b = rr.trafficBest[k]; if (b > 0 && b < 1e9) (R.trafficBest = R.trafficBest || {})[k] = Math.round(b); }
            if (G.Tuning) {
              R.lapCars = G.Tuning.sanitize(rr.lapCars);
              if (Array.isArray(rr.lapGarage)) R.lapGarage = G.CARS.filter(c => c.lap && rr.lapGarage.includes(c.id)).map(c => c.id);
              if (typeof rr.lapCar === 'string' && G.CARS.some(c => c.lap && c.id === rr.lapCar)) R.lapCar = rr.lapCar;
            }
            if (Array.isArray(rr.garage)) R.garage = G.CARS.filter(c => c.race && rr.garage.includes(c.id)).map(c => c.id);
            if (rr.drift === 'manual') R.drift = 'manual';
            for (const t of G.RACE_TRACKS || []) { const b = rr.best && rr.best[t.id]; if (b > 0 && b < 1e7) R.best[t.id] = Math.round(b); }
            for (const k in (rr.cups || {})) if (/^[a-z]+:[a-z]+$/.test(k) && rr.cups[k] >= 1 && rr.cups[k] <= 8) R.cups[k] = rr.cups[k] | 0;
            R.played = num(rr.played, 1e7); R.wins = num(rr.wins, 1e7);
            const dd = rr.daily;
            if (dd && typeof dd === 'object' && typeof dd.day === 'string') {
              const ids = Array.isArray(dd.ids) ? dd.ids.filter(x => typeof x === 'string' && /^[a-z0-9]{2,12}$/.test(x)).slice(0, 3) : [];
              const prog = {}; for (const id of ids) prog[id] = num(dd.prog && dd.prog[id], 100000);
              R.daily = { v: dd.v === 2 ? 2 : 1, day: dd.day.slice(0, 12), ids, prog, done: Array.isArray(dd.done) ? dd.done.filter(x => ids.includes(x)) : [], loginDay: typeof dd.loginDay === 'string' ? dd.loginDay.slice(0, 12) : '', streak: num(dd.streak, 7) };
              if (ids.length < 3) R.daily.day = '';
            }
          }
        }
      } catch (e) { this.ok = false; }
      return d;
    },
    // Upgrades and paint of one car, created the first time it is needed.
    car(d, id) { return d.cars[id] || (d.cars[id] = carSave(id)); },
    part: findPart, ownsPart,
    write(d) {
      try { localStorage.setItem(KEY, JSON.stringify(d)); this.ok = true; } catch (e) { this.ok = false; }
    }
  };

  const $ = id => document.getElementById(id);
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };

  const TABS = ['cars', 'upgrades', 'style', 'paint'];
  const hex = n => '#' + n.toString(16).padStart(6, '0');
  const paintHex = id => hex(G.PAINTS.find(p => p.id === id).color);
  const coinTag = n => `<span class="coin"></span>${n}`;
  // three diamonds, filled for finished missions
  const diamonds = done => `<span class="diamonds" aria-label="${done.filter(Boolean).length} of 3 missions done">${done.map(v => `<i class="${v ? 'f' : ''}"></i>`).join('')}</span>`;
  // a picture of a car as it is currently painted and styled
  function picture(d, id) {
    const c = el('canvas', 'thumb'), mine = G.Save.car(d, id);
    c.width = 360; c.height = 220; c.dataset.thumb = id; c.setAttribute('aria-hidden', 'true');
    c.later = () => G.Thumbs.request(c, id, G.PAINTS.find(p => p.id === mine.paint).color, mine.upgrades, mine.style);
    return c;
  }

  G.UI = {
    $, tab: 'upgrades',

    init(handlers) {
      this.h = handlers;
      const tap = (id, fn) => $(id).addEventListener('click', e => { e.currentTarget.blur(); fn(); });
      tap('btn-play', handlers.play); tap('btn-garage', handlers.garage); tap('btn-menu-home', handlers.home); tap('btn-home-play', handlers.openModes); tap('mode-ramp', handlers.menu); tap('mode-race', handlers.race); tap('mode-traffic', handlers.traffic); tap('mode-close', handlers.closeModes); tap('btn-home-garage', handlers.garage); tap('btn-home-board', handlers.board); tap('btn-home-settings', handlers.settings);
      tap('btn-back', handlers.back); tap('btn-garage-play', handlers.play);
      tap('btn-restart', handlers.restart); tap('btn-home', handlers.menu);
      tap('btn-skip', handlers.skip);
      tap('btn-retry', handlers.restart); tap('btn-res-garage', handlers.garage); tap('btn-res-menu', handlers.menu);
      for (const t of TABS)
        tap('tab-' + t, () => { this.tab = t; handlers.preview(null); });
      tap('btn-try-buy', handlers.buyPart);
      tap('menu-wallet', handlers.cheat); tap('home-wallet', handlers.cheat);
      tap('btn-level', handlers.levels); tap('btn-levels-back', handlers.menu); tap('btn-next', handlers.next);
      tap('btn-settings', handlers.settings); tap('btn-settings-back', handlers.back);
      tap('set-tilt', handlers.tilt); tap('set-invert', handlers.invert); tap('set-center', handlers.center);
      tap('set-sound', handlers.sound); tap('set-autodrift', handlers.autodrift);
      for (const id of ['stick', 'arrows', 'wheel']) tap('steer-' + id, () => handlers.steer(id));
      for (const id of ['auto', 'portrait', 'landscape']) tap('orient-' + id, () => handlers.orient(id));
      for (const id of ['auto', 'pc', 'touch']) tap('input-' + id, () => handlers.input(id));
      document.querySelectorAll('[data-wdeg]').forEach(b => b.addEventListener('click', () => handlers.wheelDeg(+b.dataset.wdeg)));
      tap('set-full', handlers.fullscreen);
      tap('set-music', handlers.music); tap('set-vibrate', handlers.vibrate);
      tap('set-ghost', handlers.ghost); tap('set-replays', handlers.replays); tap('set-tutorial', handlers.tutorial);
      tap('btn-replay-skip', handlers.skipReplay); tap('btn-coach-skip', handlers.skipTutorial);
      document.addEventListener('click', e => { if (e.target.closest('.btn-daily')) G.RaceUI.openDaily(); if (e.target.closest('.btn-profile')) G.Achievements.open(); });
      tap('btn-board', handlers.board); tap('btn-board-back', handlers.back);
      for (const id in G.WEATHER) tap('wx-' + id, () => handlers.weather(id));
      [0, 1, 2].forEach(i => tap('set-sens-' + i, () => handlers.sensitivity(i)));
      for (const q of ['anime', 'cartoon', 'realistic']) tap('gfx-' + q, () => handlers.graphics(q));
      for (const q of ['auto', 'low', 'medium', 'high']) tap('gfxq-' + q, () => handlers.gfxLevel(q));
      document.querySelectorAll('.btn-sound').forEach(b => b.addEventListener('click', () => { b.blur(); handlers.sound(); }));
      for (const t of TABS) $('tab-' + t).innerHTML = G.Art.icon(t) + `<span>${$('tab-' + t).textContent}</span>`;
      this.buildGauge();
    },

    sound(muted) {
      document.querySelectorAll('.btn-sound').forEach(b => {
        b.classList.toggle('off', muted);
        b.setAttribute('aria-label', muted ? 'Turn sound on' : 'Turn sound off');
      });
    },

    screen(name) {
      for (const s of ['home', 'menu', 'levels', 'settings', 'garage', 'hud', 'results', 'replay', 'board', 'race', 'racehud']) $(s).classList.toggle('on', s === name || (s === 'hud' && name === 'results') || (s === 'racehud' && name === 'racing'));
      document.body.dataset.screen = name;
    },

    menu(save) {
      const L = G.level(save.level), best = save.best[L.id] || 0, stars = G.Art.starCount(best, L.goal);
      const car = G.car(L.car).name;
      $('menu-coins').textContent = save.coins; $('home-coins').textContent = save.coins; if (G.RaceUI && G.RaceUI.dailyBadge && save.race) G.RaceUI.dailyBadge();
      $('menu-best').textContent = best + ' m';
      $('menu-level').textContent = L.name;
      $('menu-number').textContent = `Level ${G.LEVELS.indexOf(L) + 1} of ${G.LEVELS.length}, ${L.place}`;
      $('menu-goal').textContent = stars === 3 ? `All stars won in the ${car}`
        : stars ? `Next star at ${G.Art.starTarget(L.goal, stars)} m` : `Reach ${L.goal} m in the ${car}`;
      $('menu-stars').innerHTML = G.Art.stars(stars);
      $('menu-tape').innerHTML = G.Art.tape(best, L.goal);
      const art = $('menu-art');
      if (art.dataset.theme !== L.theme) { art.dataset.theme = L.theme; art.innerHTML = G.Art.scene(L.theme); }
      const done = G.Missions.done(save, L.id), count = done.filter(Boolean).length;
      $('menu-missions').innerHTML = diamonds(done) + (count === 3 ? 'All missions done' : `Missions ${count} of 3`);
      const wx = G.weatherFor(L, save.weather), offered = L.weathers || Object.keys(G.WEATHER);
      for (const id in G.WEATHER) {
        const b = $('wx-' + id), can = offered.includes(id), bonus = Math.round((G.WEATHER[id].reward - 1) * 100);
        b.disabled = !can; b.classList.toggle('active', wx === id); b.setAttribute('aria-pressed', wx === id);
        b.innerHTML = G.WEATHER[id].name + (bonus ? `<small>+${bonus}%</small>` : '');
      }
      $('save-warn').hidden = G.Save.ok;
    },

    levels(save) {
      const list = $('level-list');
      list.innerHTML = '';
      $('levels-coins').textContent = save.coins;
      const total = G.LEVELS.reduce((n, L) => n + G.Art.starCount(save.best[L.id] || 0, L.goal), 0);
      $('levels-stars').innerHTML = `${G.Art.star(true)}<b>${total}</b> of ${G.LEVELS.length * 3} stars`;
      G.LEVELS.forEach((L, i) => {
        const open = G.unlocked(L, save.best), best = save.best[L.id] || 0, prev = G.LEVELS[i - 1];
        const stars = G.Art.starCount(best, L.goal);
        const status = !open ? `Win ${prev.name} to unlock (${save.best[prev.id] || 0} of ${prev.goal} m)`
          : stars === 3 ? `All stars won, best ${best} m`
            : stars ? `Won, best ${best} m. Next star at ${G.Art.starTarget(L.goal, stars)} m`
              : `Reach ${L.goal} m to win, best ${best} m`;
        const b = el('button', 'level' + (save.level === L.id ? ' on' : '') + (stars ? ' won' : ''),
          `<span class="art">${G.Art.scene(L.theme)}<span class="num">${i + 1}</span>${open ? '' : `<span class="locked">${G.Art.icon('lock')}</span>`}</span>
           <span class="level-text"><span class="level-name"><b>${L.name}</b>${open ? G.Art.stars(stars) : ''}</span>
             <em>${L.note}. Car: ${G.car(L.car).name}</em>${open ? G.Art.tape(best, L.goal) : ''}<u>${status}</u>${open ? diamonds(G.Missions.done(save, L.id)) : ''}</span>`);
        if (open) b.querySelector('.art').append(picture(save, L.car));
        b.disabled = !open; b.dataset.level = L.id;
        if (save.level === L.id) b.setAttribute('aria-current', 'true');
        b.addEventListener('click', () => this.h.level(L.id));
        list.append(b);
        const c = b.querySelector('canvas'); if (c) c.later();
      });
    },

    // bring the selected level into view once the list is visible
    showCurrent() { const on = document.querySelector('.level.on'); if (on) on.scrollIntoView({ block: 'nearest' }); },

    // preview: a car being looked at; trying: a visual part shown before buying it
    shop(save, preview, trying) {
      if (save) this.data = save;
      if (preview !== undefined) this.viewing = preview;
      this.trying = trying || null;
      const d = this.data, list = $('shop-list'), car = G.car(G.level(d.level).car), mine = G.Save.car(d, car.id);
      const scroll = this.shown === this.tab ? list.scrollTop : 0;
      this.shown = this.tab;
      $('garage-coins').textContent = d.coins;
      $('car-name').textContent = G.car(this.viewing || car.id).name;
      for (const t of TABS) $('tab-' + t).classList.toggle('active', this.tab === t);
      list.innerHTML = ''; list.className = this.tab;
      const tried = this.tab === 'style' && this.trying, offer = tried && findPart(tried.slot, tried.option);
      $('style-buy').hidden = !offer;
      if (offer) {
        $('try-name').textContent = offer.name;
        $('try-slot').textContent = `Preview · ${G.STYLE.find(s => s.id === tried.slot).name} for ${car.name}`;
        const b = $('btn-try-buy'), poor = d.coins < offer.price;
        b.innerHTML = coinTag(offer.price); b.disabled = poor;
        b.setAttribute('aria-label', poor ? `Not enough coins for ${offer.name}` : `Buy ${offer.name} for ${offer.price} coins`);
      }
      if (this.tab === 'cars') {
        // bars compare fully upgraded cars
        const full = id => G.stats({ engine: 5, turbo: 5, wheels: 5, suspension: 5, weight: 5 }, id);
        const traits = [['Speed', s => s.power / s.cda], ['Boost', s => s.turboForce * s.turboTime / s.mass], ['Landing', s => s.tolerance], ['Strength', s => s.mass]];
        G.LEVELS.forEach((L, i) => {
          const c = G.car(L.car), open = G.unlocked(L, d.best), on = car.id === c.id;
          const row = el('div', 'row car' + ((this.viewing || car.id) === c.id ? ' viewing' : ''));
          const bars = traits.map(([label, f]) => {
            const max = Math.max(...G.CARS.map(o => f(full(o.id))));
            return `<span class="bar"><s>${label}</s><i><u style="width:${Math.round(f(full(c.id)) / max * 100)}%"></u></i></span>`;
          }).join('');
          const where = open ? `Level ${i + 1}, ${L.name}` : `Win level ${i} to unlock`;
          const info = el('button', 'info', `<b>${c.name}</b><em class="where">${where}</em><span class="trait">${c.trait}</span><span class="bars">${bars}</span>`);
          info.dataset.view = c.id; info.setAttribute('aria-label', 'Preview ' + c.name);
          info.addEventListener('click', () => this.h.preview(c.id));
          const b = el('button', 'buy use', on ? 'In use' : open ? 'Select' : G.Art.icon('lock') + 'Locked');
          b.dataset.car = c.id; b.disabled = on || !open;
          if (!open) b.classList.remove('use');
          if (on) row.classList.add('mine');
          b.addEventListener('click', () => this.h.car(c.id));
          const shot = el('div', 'shot'), canvas = picture(d, c.id);
          shot.style.setProperty('--glow', paintHex(G.Save.car(d, c.id).paint) + '88');
          shot.append(canvas); shot.addEventListener('click', () => info.click());
          if (!open) row.classList.add('closed');
          row.append(shot, info, b); list.append(row);
          canvas.later();
        });
      } else if (this.tab === 'upgrades') {
        list.append(el('p', 'note', `Upgrading the <b>${car.name}</b>, your level ${G.LEVELS.indexOf(G.level(d.level)) + 1} car. Each car is upgraded separately.`));
        for (const u of G.UPGRADES) {
          const lv = mine.upgrades[u.id], max = lv >= G.MAX_LEVEL, cost = G.COSTS[lv];
          const now = u.stat(G.stats(mine.upgrades, car.id));
          const next = max ? '' : u.stat(G.stats({ ...mine.upgrades, [u.id]: lv + 1 }, car.id));
          const row = el('div', 'row');
          const pips = Array.from({ length: G.MAX_LEVEL }, (_, i) => `<i class="${i < lv ? 'f' : !max && i === lv ? 'n' : ''}"></i>`).join('');
          row.append(el('div', 'badge badge-' + u.id, G.Art.icon(u.id)),
            el('div', 'info', `<b>${u.name} <small>Level ${lv + 1}</small></b><span>${u.desc}</span><span class="stat">${now}${max ? '' : ' <svg viewBox="0 0 24 24" aria-label="becomes"><path d="M4 12h15M13 6l6 6-6 6"/></svg> <em>' + next + '</em>'}</span><div class="pips" aria-hidden="true">${pips}</div>`));
          const b = el('button', 'buy', max ? 'Max' : coinTag(cost));
          b.dataset.upgrade = u.id; b.disabled = max || d.coins < cost;
          b.setAttribute('aria-label', max ? u.name + ' maxed' : `Upgrade ${u.name} for ${cost} coins`);
          b.addEventListener('click', () => this.h.buy(u.id));
          row.append(b); list.append(row);
        }
      } else if (this.tab === 'style') {
        list.append(el('p', 'note', `Looks only: parts for the <b>${car.name}</b> don't change how it drives. Tap any part to try it on.`));
        for (const s of G.STYLE) {
          const row = el('div', 'part'), chips = el('div', 'chips');
          row.append(el('b', '', s.name));
          for (const o of s.options) {
            const own = ownsPart(mine, s.id, o.id), on = mine.style[s.id] === o.id;
            const trial = !!tried && tried.slot === s.id && tried.option === o.id;
            const b = el('button', 'chip' + (on ? ' on' : '') + (trial ? ' trying' : ''),
              `<b>${o.name}</b><span>${on ? 'Fitted' : own ? 'Owned' : coinTag(o.price)}</span>`);
            b.dataset.slot = s.id; b.dataset.option = o.id; b.setAttribute('aria-pressed', on);
            b.addEventListener('click', () => this.h.style(s.id, o.id));
            chips.append(b);
          }
          row.append(chips); list.append(row);
        }
      } else {
        for (const p of G.PAINTS) {
          const own = d.owned.includes(p.id) || p.id === car.paint, on = mine.paint === p.id;
          const b = el('button', 'swatch' + (on ? ' on' : ''),
            `<i style="--c:${hex(p.color)}"></i><b>${p.name}</b><span>${on ? 'Equipped' : own ? 'Use' : coinTag(p.price)}</span>`);
          b.disabled = !own && d.coins < p.price; b.dataset.paint = p.id;
          b.addEventListener('click', () => this.h.paint(p.id));
          list.append(b);
        }
      }
      list.scrollTop = scroll;
      const chip = list.querySelector('.chip.trying');      // the buy bar must not hide the part being tried
      if (chip) list.scrollTop += Math.max(0, chip.getBoundingClientRect().bottom - list.getBoundingClientRect().bottom + 6);
    },

    settings(save) {
      const toggle = (id, on) => { const b = $(id); b.textContent = on ? 'ON' : 'OFF'; b.setAttribute('aria-checked', on); };
      for (const id of ['auto', 'pc', 'touch']) { const b = document.getElementById('input-' + id); if (b) b.classList.toggle('active', (save.input || 'auto') === id); }
      for (const id of ['auto', 'portrait', 'landscape']) { const b = document.getElementById('orient-' + id); if (b) b.classList.toggle('active', (save.orient || 'auto') === id); }
      if (save.race) { const st = save.race.steer || 'stick', dg = save.race.wheelDeg || 540;
        for (const id of ['stick', 'arrows', 'wheel']) { const b = document.getElementById('steer-' + id); if (b) b.classList.toggle('active', st === id); }
        document.querySelectorAll('[data-wdeg]').forEach(b => b.classList.toggle('active', +b.dataset.wdeg === dg));
        const wr = document.getElementById('wheel-row'); if (wr) wr.hidden = st !== 'wheel'; }
            toggle('set-tilt', save.tilt); toggle('set-invert', save.invert); toggle('set-sound', !save.muted); toggle('set-autodrift', !save.race || save.race.drift !== 'manual');
      toggle('set-full', save.fullscreen);
      toggle('set-music', save.music); toggle('set-ghost', save.ghost); toggle('set-replays', save.replays);
      toggle('set-vibrate', save.vibrate && G.Haptics.supported);
      $('set-vibrate').hidden = !G.Haptics.supported;
      if (!G.Haptics.supported) $('vibrate-help').textContent = 'This browser cannot vibrate. iPhones do not offer it to web games.';
      // Nothing to switch once installed. Where the browser has no full screen, explain the way in.
      $('row-full').hidden = G.Screen.installed;
      if (G.Install) G.Install.refresh();
      $('set-full').hidden = !G.Screen.supported;
      if (!G.Screen.supported) $('full-help').textContent = 'This browser cannot switch it on. Open the Share menu, choose Add to Home Screen, then start the game from its icon.';
      [0, 1, 2].forEach(i => $('set-sens-' + i).classList.toggle('active', save.sensitivity === i));
      for (const q of ['auto', 'low', 'medium', 'high']) { const b = $('gfxq-' + q); if (b) { const on = (save.gfxLevel || 'auto') === q; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on); } }
      { const n = G.gfxNow, el = $('gfx-now'); if (el && n) el.textContent = n.auto ? 'Auto is using ' + n.level[0].toUpperCase() + n.level.slice(1) + ' right now.' : ''; }
      for (const q of ['anime', 'cartoon', 'realistic']) { $('gfx-' + q).classList.toggle('active', save.graphics === q); $('gfx-' + q).setAttribute('aria-pressed', save.graphics === q); }
      $('tilt-options').hidden = !save.tilt;
    },

    // live sensor read-out on the settings screen
    tiltTest(status, t) {
      const text = {
        off: '', waiting: 'Looking for the motion sensor…', ok: 'Sensor working. Tilt your phone and watch the dot.',
        nodata: 'No tilt signal. This device, or the app showing the game, is blocking the motion sensor. Touch controls stay on.',
        denied: 'Motion access was refused, by you or by the app showing the game. Turn tilt off and on to ask again. Touch controls stay on.',
        unsupported: 'This browser has no motion sensor support. Touch controls stay on.'
      }[status];
      const line = $('tilt-status');
      if (line.textContent !== text) line.textContent = text;
      line.className = status;
      $('tilt-dot').style.left = (50 + t.steer * 43) + '%';
      $('tilt-dot').style.top = (50 - t.pitch * 40) + '%';
    },

    // which controls the driving screen shows
    controls(tilting) {
      const hud = $('hud'), mode = G.pc ? 'keys' : tilting ? 'tilt' : 'touch';
      if (hud.dataset.controls === mode) return;
      hud.dataset.controls = mode;
      document.querySelector('#hud .launch b').textContent = G.pc ? 'Hold Space to rev' : 'Hold to rev';
      $('steer-hint').innerHTML = G.pc ? '<b>Hold Space to boost</b>W and S tip the nose, A and D steer' : tilting ? '<b>Hold the screen to boost</b>Tilt to move the nose and steer'
        : '<b>Hold anywhere to boost</b>Swipe sideways to steer';
    },

    buildGauge() {
      const NS = 'http://www.w3.org/2000/svg', svg = $('gauge-ticks');
      const make = (tag, a) => { const n = document.createElementNS(NS, tag); for (const k in a) n.setAttribute(k, a[k]); svg.append(n); return n; };
      // the dial sweeps 270 degrees, from bottom left to bottom right
      for (let v = 0; v <= 240; v += 10) {
        const a = (v / 240 * 270 - 135) * Math.PI / 180, c = Math.sin(a), s = -Math.cos(a), major = v % 40 === 0;
        make('line', { x1: 100 + c * 72, y1: 100 + s * 72, x2: 100 + c * (major ? 63 : 68), y2: 100 + s * (major ? 63 : 68), class: major ? 'major' : '' });
        if (major && v % 80 === 0) make('text', { x: 100 + c * 51, y: 104 + s * 51 }).textContent = v;
      }
    },

    // Only touches the page when a value has changed, as this runs every frame.
    put(id, key, value, apply) {
      const k = id + key;
      this.last = this.last || {};
      if (this.last[k] === value) return;
      this.last[k] = value; apply($(id), value);
    },

    hud(d) {
      const text = (e, v) => { e.textContent = v; };
      const kmh = Math.round(d.speed * 3.6), part = Math.min(kmh, 245) / 240;
      this.put('needle', '', kmh, e => e.setAttribute('transform', `rotate(${part * 270 - 135} 100 100)`));
      this.put('speed-arc', '', kmh, e => { e.style.strokeDasharray = `${Math.min(1, part) * 100} 100`; e.style.opacity = kmh ? 1 : 0; });
      this.put('kmh', '', kmh, text);
      this.put('hud-dist', '', Math.floor(d.distance), text);
      this.put('hud-coins', '', d.coins, text);
      this.put('fuel', '', Math.round(d.fuel * 100), (e, v) => { e.style.strokeDasharray = `${v} 100`; e.style.opacity = v ? 1 : 0; });
      this.put('hud', 'low', d.fuel < 0.25, (e, v) => { e.dataset.low = v ? 1 : 0; });
      this.put('hud', 'boost', !!d.boost, (e, v) => { e.dataset.boost = v ? 1 : 0; });
      this.put('hud', 'slow', !!d.slow, (e, v) => { e.dataset.slow = v ? 1 : 0; });
      // the tape: how far you are, the three star distances and your best
      const m = Math.floor(d.distance), stars = G.Art.starCount(m, d.goal);
      this.put('hud-tape', '', [d.goal, d.best].join(), e => {
        e.innerHTML = G.Art.tape(0, d.goal) + (d.best ? `<span class="best-mark" style="left:${G.Art.at(d.best, d.goal)}%"></span>` : '') + '<span class="ghost-mark" hidden></span><span class="car-mark"></span>';
        this.last['hud-tapem'] = this.last['hud-tapeg'] = undefined;
      });
      this.put('hud-tape', 'g', d.ghost === null || d.ghost === undefined ? -1 : Math.max(0, Math.floor(d.ghost)), (e, v) => {
        const mark = e.querySelector('.ghost-mark');
        mark.hidden = v < 0; mark.style.left = G.Art.at(Math.max(0, v), d.goal) + '%';
      });
      this.put('hud-tape', 'm', m, e => {
        const at = G.Art.at(m, d.goal);
        e.querySelector('i').style.width = at + '%';
        e.querySelector('.car-mark').style.left = at + '%';
        e.querySelectorAll('s').forEach((n, i) => n.classList.toggle('hit', i < stars));
      });
      this.put('hud-best', '', [d.goal, d.best, stars].join(), e => {
        const next = stars === 3 ? 'All three stars' : stars ? `Next star ${G.Art.starTarget(d.goal, stars)} m` : `Goal ${d.goal} m`;
        e.innerHTML = `<span class="${stars ? 'hit' : ''}">${next}</span><span>Best ${d.best} m</span>`;
      });
    },

    // the three missions of the level, listed before launch
    hudMissions(list, done) {
      $('hud-missions').innerHTML = list.map((m, i) =>
        `<li class="${done[i] ? 'done' : ''}"><i></i><span>${m.text}</span><b>${done[i] ? 'Done' : coinTag(m.reward)}</b></li>`).join('');
    },
    combo(mult, left) {
      this.put('combo', 'on', mult > 1, (e, on) => { e.hidden = !on; });
      if (mult <= 1) return;
      this.put('combo-mult', '', mult, (e, v) => { e.textContent = '×' + v; });
      this.put('combo-time', '', Math.round(left * 50), (e, v) => { e.style.width = v * 2 + '%'; });
    },
    // the tutorial card; null hides it
    coach(card, active) {
      this.put('hud', 'tutorial', !!active, (e, v) => { e.classList.toggle('tutorial', v); });
      this.put('coach', '', card ? card.id + card.text : '', e => {
        e.hidden = !card;
        $('hud').dataset.coach = card ? card.id : '';
        if (!card) return;
        $('coach-title').textContent = card.title;
        $('coach-text').textContent = card.text;
        $('coach-dots').innerHTML = Array.from({ length: card.of }, (_, i) => `<i class="${i < card.number ? 'f' : ''}"></i>`).join('');
      });
    },

    // 'ready' shows the launch prompt, 'run' shows driving controls
    phase(p) { $('hud').dataset.phase = p; },
    power(v) {
      this.put('power-fill', '', Math.round(v * 200), e => { e.style.clipPath = `inset(0 ${100 - v * 100}% 0 0)`; });
      this.put('power-num', '', Math.round(v * 100), (e, n) => { e.textContent = n + '%'; });
      this.put('hud', 'perfect', v >= 0.92, (e, on) => { e.dataset.perfect = on ? 1 : 0; });
    },

    toast(text, kind) {
      const t = el('div', 'toast ' + (kind || ''), `<span>${text}</span>`);
      $('toasts').append(t);
      while ($('toasts').children.length > 3) $('toasts').firstChild.remove();
      setTimeout(() => t.remove(), 1300);
    },

    // The jump replayed on the distance tape: the car flies to where you came down.
    replay(r) {
      clearTimeout(this.replayTimer);
      const svg = $('res-jump'), A = G.Art, x0 = 40, x1 = 308, ground = 62;
      const px = m => x0 + Math.min(1, m / A.scale(r.goal)) * (x1 - x0);
      const end = Math.max(x0 + 8, px(r.distance)), mid = (x0 + end) / 2, top = ground - 22 - Math.min(1, r.distance / A.scale(r.goal)) * 66;
      const ticks = Array.from({ length: 28 }, (_, i) => `M${x0 + i * (x1 - x0) / 27} ${ground + 1}v${i % 9 ? 3 : 6}`).join('');
      const flags = [0, 1, 2].map(i => {
        const x = px(A.starTarget(r.goal, i));
        return `<g class="mark${i ? '' : ' goal'}" data-at="${A.starTarget(r.goal, i)}" transform="translate(${x} ${ground})"><path class="pole" d="M0 0V-${i ? 9 : 24}"/>${i ? '<circle cy="-11" r="3.400"/>' : '<path class="flag" d="M0 -24h13l-4 4.500 4 4.500H0z"/>'}</g>`;
      }).join('');
      const best = r.previous ? `<path class="previous" d="M${px(r.previous)} ${ground - 1}l-4-7h8z"/>` : '';
      svg.innerHTML = `<path class="ground" d="M4 ${ground}H316"/><path class="ticks" d="${ticks}"/>
        <path class="ramp" d="M4 ${ground - 30}Q14 ${ground} 24 ${ground - 4}Q33 ${ground - 8} ${x0} ${ground - 20}V${ground}H4z"/>
        ${flags}${best}<path class="arc" d=""/><circle class="spot" r="5.500"/>`;
      const arc = svg.querySelector('.arc'), spot = svg.querySelector('.spot'), marks = svg.querySelectorAll('.mark');
      const stars = [...$('res-stars').querySelectorAll('.star')];
      // a quadratic curve from the lip, over the top, down to the landing spot
      const a = [x0, ground - 20], c = [mid, top], b = [end, ground - 2];
      const still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      const start = performance.now(), TIME = 1100;
      const step = () => {
        const k = still ? 1 : Math.min(1, (performance.now() - start) / TIME), t = 1 - Math.pow(1 - k, 1.7);
        const q = [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t];
        const p = [q[0] + (c[0] + (b[0] - c[0]) * t - q[0]) * t, q[1] + (c[1] + (b[1] - c[1]) * t - q[1]) * t];
        arc.setAttribute('d', `M${a}Q${q} ${p}`);
        spot.setAttribute('cx', p[0]); spot.setAttribute('cy', p[1]);
        const m = k === 1 ? r.distance : Math.floor(r.distance * t);
        $('res-dist').textContent = m + ' m';
        marks.forEach(g => g.classList.toggle('hit', m >= +g.dataset.at));
        stars.forEach((s, i) => s.classList.toggle('on', m >= A.starTarget(r.goal, i)));
        if (k < 1) this.replayTimer = setTimeout(step, 16);
      };
      step();
    },

    results(r) {
      const stars = G.Art.starCount(r.distance, r.goal);
      $('res-title').textContent = r.won ? 'Level won!' : r.crashed ? 'Wrecked!' : r.record ? 'New record!' : 'Not far enough';
      document.querySelector('.card').dataset.state = r.won ? 'won' : r.crashed ? 'crashed' : r.record ? 'record' : 'short';
      $('res-stars').innerHTML = G.Art.stars(stars);
      $('res-best').textContent = r.won ? (r.record ? `Goal ${r.goal} m. A new best!` : `Goal ${r.goal} m, best ${r.best} m`) : `${r.goal - r.distance} m short of ${r.goal} m, best ${r.best} m`;
      $('res-lines').innerHTML = (r.reward.lines.length ? r.reward.lines : [['No bonuses this time', 0]])
        .map((l, i) => `<li style="--i:${i}"><span>${l[0]}</span><b>+${l[1]}</b></li>`).join('');
      $('res-total').textContent = '+' + r.reward.total;
      $('res-balance').textContent = r.coins;
      $('btn-next').hidden = !r.next;
      document.querySelector('.actions').classList.toggle('has-next', !!r.next);
      $('btn-retry').classList.toggle('go', !r.next);        // one main button at a time
      $('btn-retry').classList.toggle('dark', !!r.next);
      const note = $('res-note');
      note.hidden = !(r.next || r.finale);
      if (r.next) note.textContent = `Next: ${r.next.name}, driving the ${G.car(r.next.car).name}`;
      else if (r.finale) note.textContent = 'You beat the final level. You are the Ramp Rockets champion!';
      const list = document.querySelector('.breakdown');
      list.scrollTop = 0;
      const fade = () => list.classList.toggle('more', list.scrollHeight - list.scrollTop - list.clientHeight > 3);
      list.onscroll = fade; setTimeout(fade, 60);
      this.replay(r);
    }
  };
})(globalThis.G);
