// The leaderboard. Where it lives depends on where the game is running:
//   - on claude.ai: the page's shared database, with names from Claude profiles
//   - on a web host with netlify/functions/scores: that function and its database
//   - anywhere else (or offline): only your own best distances
// Nothing is shared until the player chooses to join. Other people's data is only ever set as text.
(function (G) {
  const API = 'api/scores', TOP = 20, WAIT = 10000;
  const $ = id => document.getElementById(id);
  let source = null, finding = null, save = null, level = null, ticket = 0, refused = false, queue = Promise.resolve();
  // which board: Ramp Rush distances, Lap race records, Traffic scores or City feats
  let cat = 'ramp', tab = null;
  const fmtLap = ms => { const t = ms / 1000, m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(3); };
  const CATS = {
    ramp: { name: 'Ramp Rush', tabs: () => G.LEVELS.map(L => [L.id, L.name]), unit: d => d + ' m', low: false },
    lap: { name: 'Lap records', tabs: () => G.RACE_TRACKS.map(t => [t.id, t.name]), unit: fmtLap, low: true },
    traffic: { name: 'Traffic', tabs: () => (G.HIGHWAYS || []).flatMap(h => [[h.id + ':attack', h.name + ' · Time attack'], [h.id + ':check', h.name + ' · Checkpoints']]), unit: v => v.toLocaleString(), low: false },
    city: { name: 'City', tabs: () => [['jump', 'Longest jump'], ['found', 'Collectibles'], ['cam', 'Fastest camera']], unit: (v, t) => t === 'jump' ? v + ' m' : t === 'cam' ? v + ' km/h' : v + ' / 30', low: false }
  };
  // a player's value on a board, from a saved doc ({ best, lap, tf, city }) or from this save
  function pick(data, c, t) {
    const n = x => Number.isFinite(x) && x > 0 && x < 1e9 ? Math.floor(x) : 0;
    if (c === 'ramp') return n(data.best && data.best[t]);
    if (c === 'lap') return n(data.lap && data.lap[t]);
    if (c === 'traffic') return n(data.tf && data.tf[t]);
    if (c === 'city') return n(data.city && data.city[t]);
    return 0;
  }
  function mineNow(s) {
    const R = s.race || {}, cams = Object.values(R.cityCams || {});
    return { best: s.best || {}, lap: R.lapBest || {}, tf: R.trafficBest || {}, city: { jump: R.cityJump || 0, found: (R.cityFound || []).length, cam: cams.length ? Math.max(...cams) : 0 } };
  }
  // ghosts: a best lap packed small enough to share (0.2 s steps, decimetres, deltas)
  function packGhost(g) {
    if (!g || !g.p) return null;
    const out = [], p = g.p; let last = [0, 0, 0, 0];
    for (let i = 0; i < p.length; i += 8) {
      const q = [Math.round(p[i] * 10), Math.round(p[i + 1] * 10), Math.round(p[i + 2] * 10), Math.round(p[i + 3] * 100)];
      out.push(q.map((v, j) => v - last[j]).join(' ')); last = q;
    }
    return g.t.toFixed(3) + '|' + g.car + '|' + out.join(';');
  }
  function unpackGhost(s) {
    try {
      const [t, car, body] = String(s).split('|'), p = []; let last = [0, 0, 0, 0], prev = null;
      for (const step of body.split(';')) {
        const q = step.split(' ').map(Number).map((v, j) => v + last[j]); last = q;
        const cur = [q[0] / 10, q[1] / 10, q[2] / 10, q[3] / 100];
        if (prev) { const dy = Math.atan2(Math.sin(cur[3] - prev[3]), Math.cos(cur[3] - prev[3])); p.push((prev[0] + cur[0]) / 2, (prev[1] + cur[1]) / 2, (prev[2] + cur[2]) / 2, prev[3] + dy / 2); }   // back to 0.1 s steps
        p.push(...cur); prev = cur;
      }
      return +t > 0 && p.length >= 8 ? { t: +t, car, p } : null;
    } catch (e) { return null; }
  }

  const limit = (promise, ms) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject({ code: 'timeout' }), ms || WAIT);
    promise.then(v => { clearTimeout(timer); resolve(v); }, e => { clearTimeout(timer); reject(e); });
  });
  // only known levels and sensible distances are ever sent or shown
  const bests = best => Object.fromEntries(G.LEVELS.map(L => [L.id, Math.floor(best[L.id])]).filter(([, d]) => d > 0 && d < 100000));
  const valid = d => Number.isFinite(d) && d > 0 && d < 100000;

  // ---------- claude.ai ----------
  async function claudeSource() {
    const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
    const id = db && user ? await user.id() : null;
    if (!id) return null;
    const mine = db.doc('scores/' + id);
    return {
      kind: 'claude',
      async list(levelId, c) {
        c = c || 'ramp';
        if (!this.cache || Date.now() - this.cache.at > 15000) this.cache = { at: Date.now(), snap: await limit(db.collection('scores').limit(500).get()) };
        const rows = [];
        for (const doc of this.cache.snap.docs) {
          const data = doc.data() || {}, d = pick(data, c, levelId);
          if (d > 0) rows.push({ id: doc.id, distance: d, me: doc.id === id, ghost: c === 'lap' && data.gh && data.gh[levelId] ? data.gh[levelId] : null });
        }
        rows.sort((a, b) => CATS[c].low ? a.distance - b.distance : b.distance - a.distance);
        const top = rows.slice(0, TOP), own = rows.findIndex(r => r.me);
        if (own >= TOP) top.push(Object.assign({}, rows[own], { rank: own + 1 }));
        // names are looked up fresh each time and never stored
        const people = top.length ? await limit(user.profiles(top.map(r => r.id))).catch(() => ({})) : {};
        return top.map((r, i) => ({ rank: r.rank || i + 1, distance: r.distance, me: r.me, ghost: r.ghost, name: (people[r.id] && people[r.id].name) || (r.me ? 'You' : 'Someone') }));
      },
      async post(data) {
        const old = await limit(mine.get()), prev = old.exists ? old.data() || {} : {}, had = prev.best || {};
        const best = bests(data.best);
        for (const k in best) if (valid(had[k])) best[k] = Math.max(best[k], Math.floor(had[k]));
        const merged = Object.assign({}, had, best);
        // the other modes: keep whichever is better, old or new
        const now = mineNow(data), keep = (a, b, low) => { const o = Object.assign({}, a || {}); for (const [k, v] of Object.entries(b || {})) if (v > 0 && v < 1e9 && (!(o[k] > 0) || (low ? v < o[k] : v > o[k]))) o[k] = Math.floor(v); return o; };
        const lap = keep(prev.lap, now.lap, true), tf = keep(prev.tf, now.tf, false), city = keep(prev.city, now.city, false);
        // share the ghost of each lap record that is this device's
        const gh = Object.assign({}, prev.gh || {});
        for (const t of Object.keys(now.lap)) { const g = G.LapGhost && G.LapGhost.load(t + ':lap'); if (g && Math.abs(g.t * 1000 - lap[t]) < 2) { const s = packGhost(g); if (s && s.length < 9000) gh[t] = s; } }
        const doc = { best: merged, lap, tf, city, gh, updated: Date.now() };
        const same = old.exists && JSON.stringify(Object.assign({}, doc, { updated: 0 })) === JSON.stringify(Object.assign({}, prev, { updated: 0 }));
        if (same) return;                                                                 // nothing new
        await limit(mine.set(doc)); this.cache = null;
      },
      async leave() { await limit(mine.delete()); }
    };
  }

  // ---------- web host ----------
  async function call(method, query, body) {
    const res = await limit(fetch(API + query, {
      method, cache: 'no-store', headers: body ? { 'content-type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined
    }), 8000);
    const type = res.headers.get('content-type') || '';
    if (!res.ok || !type.includes('json')) throw { code: 'unavailable', status: res.status };
    return res.json();
  }
  async function webSource() {
    if (!/^https?:$/.test(location.protocol)) return null;
    try { const hello = await call('GET', '?ping=1'); if (!hello || hello.board !== 'ramp-rockets') return null; } catch (e) { return null; }
    return {
      kind: 'web',
      async list(levelId, c) {
        if (c && c !== 'ramp') return null;                                // this host only keeps Ramp Rush distances
        const out = await call('GET', `?level=${encodeURIComponent(levelId)}&player=${encodeURIComponent(save.playerId)}`);
        return (Array.isArray(out.top) ? out.top : []).filter(r => valid(r.distance))
          .map(r => ({ rank: +r.rank || 0, name: String(r.name || 'Driver').slice(0, 16), distance: Math.floor(r.distance), me: r.me === true }));
      },
      post: data => call('POST', '', { player: data.playerId, name: data.nickname, best: bests(data.best) }),
      leave: () => call('DELETE', '', { player: save.playerId })
    };
  }

  // Looks for a shared board once; a failure to find one is tried again next time.
  function find() {
    if (source) return Promise.resolve(source);
    if (!finding) finding = (window.claude && window.claude.use ? claudeSource() : webSource())
      .catch(() => null).then(found => { source = found; finding = null; return found; });
    return finding;
  }

  // ---------- screen ----------
  const note = text => { $('board-note').textContent = text; };
  function rows(list, emptyText) {
    const ol = $('board-list');
    ol.textContent = '';
    if (!list.length) {
      const li = document.createElement('li'); li.className = 'empty'; li.textContent = emptyText; ol.append(li); return;
    }
    for (const r of list) {
      const li = document.createElement('li'), rank = document.createElement('i'), name = document.createElement('span'), d = document.createElement('b');
      if (r.me) li.className = 'me';
      rank.textContent = r.rank; name.textContent = r.name; d.textContent = CATS[cat].unit(r.distance, r.tab || tab);
      li.append(rank, name, d);
      if (r.ghost && !r.me) {                        // race against this player's best lap
        const g = document.createElement('button'); g.type = 'button'; g.className = 'mini ghost-btn'; g.textContent = 'Race ghost';
        g.addEventListener('click', () => {
          const data = unpackGhost(r.ghost); if (!data) return;
          G.LapGhost.friend = { track: tab, name: r.name, data };
          note('Next Lap race on this circuit: you race ' + r.name + '\u2019s ghost (' + fmtLap(data.t * 1000) + ').');
        });
        li.append(g); li.classList.add('has-ghost');
      }
      ol.append(li);
    }
  }
  // your own best distance on every level, for when there is nothing shared
  function ownBests() {
    const now = mineNow(save), list = CATS[cat].tabs().map(([id, name], i) => ({ rank: i + 1, name, tab: id, distance: pick(now, cat, id), me: id === tab })).filter(r => r.distance > 0);
    $('board-tabs').hidden = true;
    rows(list, 'Play this mode and your records appear here.');
  }
  function buildTabs() {
    const tabs = $('board-tabs'); tabs.textContent = '';
    const list = CATS[cat].tabs(); if (!list.some(([id]) => id === tab)) tab = cat === 'ramp' && level ? level : list[0] && list[0][0];
    for (const [id, name] of list) {
      const b = document.createElement('button');
      b.type = 'button'; b.dataset.level = id; b.textContent = name; b.setAttribute('role', 'tab');
      b.addEventListener('click', () => { tab = id; show(); });
      tabs.append(b);
    }
    for (const b of $('board-cats').children) { const on = b.dataset.cat === cat; b.classList.toggle('active', on); b.setAttribute('aria-selected', on); }
  }
  function controls() {
    const joined = save.board;
    $('board-name').hidden = !source || source.kind !== 'web';
    $('board-nick').value = $('board-nick').value || save.nickname;
    $('board-join').hidden = !source || joined || source.kind !== 'claude';
    $('board-leave').hidden = !source || !joined;
  }
  async function show() {
    const mine = ++ticket;
    for (const b of $('board-tabs').children) { const on = b.dataset.level === tab; b.classList.toggle('active', on); b.setAttribute('aria-selected', on); }
    note('Connecting to the leaderboard…'); rows([], 'Loading…');
    const found = await find();
    if (mine !== ticket) return;
    controls();
    if (!found) {
      note(navigator.onLine === false ? 'You are offline. These are your own records.' : 'No shared leaderboard can be reached here. These are your own records.');
      return ownBests();
    }
    $('board-tabs').hidden = false;
    try {
      if (save.board) await G.Board.submit(save);
      const list = await found.list(tab, cat);
      if (mine !== ticket) return;
      if (list === null) { note('This host only shares Ramp Rush distances. These are your own records.'); return ownBests(); }
      note(save.board && refused ? 'You can look at this board, but this view is not allowed to add to it.'
        : save.board ? 'You are on the board. Your best distances post automatically.'
        : found.kind === 'claude' ? 'Join to show your name and best distances to everyone who can open this game.'
          : 'Save a name to show it, with your best distances, to everyone who plays here.');
      rows(list, cat === 'ramp' ? 'No distances on this level yet. Be the first.' : 'No records here yet. Be the first.');
    } catch (e) {
      if (mine !== ticket) return;
      note('The leaderboard did not answer. These are your own records.');
      $('board-join').hidden = true;
      ownBests();
    }
  }

  const makeId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), v => v.toString(16).padStart(2, '0')).join('');

  G.Board = {
    // write: saves the game's settings
    init(write) {
      const cats = $('board-cats');
      for (const [id, c] of Object.entries(CATS)) {
        const b = document.createElement('button'); b.type = 'button'; b.dataset.cat = id; b.textContent = c.name; b.setAttribute('role', 'tab');
        b.addEventListener('click', () => { cat = id; tab = null; buildTabs(); show(); });
        cats.append(b);
      }
      $('board-name').addEventListener('submit', e => {
        e.preventDefault();
        const name = $('board-nick').value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 16);
        if (!name) { note('Type a name first.'); $('board-nick').focus(); return; }
        save.nickname = name; save.board = true; save.playerId = save.playerId || makeId();
        write(save); $('board-nick').blur(); show();
      });
      $('board-join').addEventListener('click', () => { save.board = true; write(save); show(); });
      $('board-leave').addEventListener('click', async () => {
        save.board = false; write(save);
        try { await queue; if (source) await source.leave(); } catch (e) { save.board = true; write(save); note('Could not remove your scores. Try again.'); return; }
        show();
      });
    },
    open(data, which) {
      save = data; level = data.level;
      if (which && CATS[which]) { cat = which; tab = null; }
      $('board-nick').value = data.nickname;
      buildTabs(); show();
      const on = [...$('board-tabs').children].find(b => b.dataset.level === tab);
      if (on) on.scrollIntoView({ block: 'nearest', inline: 'center' });
    },
    // Sends the player's bests, if they have joined. One write at a time; failures wait for the next try.
    submit(data) {
      save = data;
      if (!data.board) return Promise.resolve();
      queue = queue.then(find).then(found => found && data.board ? found.post(data) : null)
        .then(() => { refused = false; }, e => { refused = !!e && e.code === 'invalid_argument'; });
      return queue;
    },
    get kind() { return source ? source.kind : 'local'; },
    packGhost, unpackGhost
  };
})(globalThis.G);
