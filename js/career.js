// Lap career: championships of Lap races, each limited to a car class, with points, prize money and the same
// rivals all season. Rivals remember you: head-to-head records are kept across seasons in save.race.career.h2h.
(function (G) {
  const POINTS = [25, 18, 15, 12, 10, 8, 6, 4];
  // class: the highest class allowed. cc: rival skill. prize: money for 1st, 2nd, 3rd overall
  const SERIES = [
    { id: 'd-cup', name: 'Clubman Cup', cls: 'D', cap: 400, cc: 'easy', tracks: ['sunny', 'dune', 'glacier'], prize: [1500, 900, 600] },
    { id: 'c-series', name: 'Touring Series', cls: 'C', cap: 500, cc: 'normal', tracks: ['neon', 'iron', 'sunny', 'dune'], prize: [3000, 1800, 1100] },
    { id: 'b-series', name: 'Sports Trophy', cls: 'B', cap: 600, cc: 'normal', tracks: ['glacier', 'neon', 'iron', 'dune'], prize: [5000, 3000, 1800] },
    { id: 'a-champ', name: 'GT Championship', cls: 'A', cap: 700, cc: 'hard', tracks: ['sunny', 'iron', 'neon', 'glacier', 'dune'], prize: [9000, 5500, 3200] },
    { id: 's-masters', name: 'Masters', cls: 'S2', cap: 900, cc: 'hard', tracks: ['dune', 'glacier', 'sunny', 'neon', 'iron'], prize: [16000, 9000, 5000] }
  ];
  // the rivals' lines, by how the head-to-head stands
  const SAYS = {
    ahead: ['{n}: "Lucky last time. Not today."', '{n}: "I have your number now."', '{n}: "Watch your mirrors."'],
    behind: ['{n}: "You again? Try to keep up."', '{n}: "Same result as always, then."', '{n}: "I will see you at the finish. From the front."'],
    even: ['{n}: "One each. Let us settle it."', '{n}: "May the best driver win."']
  };

  const C = G.Career = {
    SERIES, POINTS,
    state(save) {
      const R = save.race, c = R.career = R.career && typeof R.career === 'object' ? R.career : {};
      c.done = c.done || {}; c.h2h = c.h2h || {};
      return c;
    },
    tracks(s) { const ids = (G.RACE_TRACKS || []).map(t => t.id); return s.tracks.filter(t => ids.includes(t)).concat(ids).slice(0, s.tracks.length); },
    unlocked(save, i) { if (i === 0) return true; const d = C.state(save).done[SERIES[i - 1].id]; return d > 0 && d <= 3; },
    allowed(carPi, s) { return carPi <= s.cap; },
    // the field for a round: the same rival names all season, each car tuned close to the class limit
    field(save, s, carId) {
      const T = G.Tuning, st = C.state(save), pi = T.perf(carId, T.fitted(save, carId)).pi;
      const field = G.makeLapField(save, carId, s.cc), target = Math.min(s.cap - 6, Math.max(pi, s.cap - 60) + 8);
      const pool = T.cars().filter(c => T.perf(c.id, {}).pi <= s.cap);
      const run = st.run && st.run.id === s.id ? st.run : null;
      field.forEach((f, i) => {
        if (f.human) return;
        if (run && run.names[i - 1]) f.name = run.names[i - 1];
        const car = run && run.cars[i - 1] && pool.some(c => c.id === run.cars[i - 1]) ? run.cars[i - 1] : pool.length ? pool[(i * 7 + s.id.length) % pool.length].id : f.id;
        f.id = car; f.tune = T.autoTune(car, target + ((i * 13) % 11) - 5);
      });
      if (!run) st.run = { id: s.id, round: 0, names: field.slice(1).map(f => f.name), cars: field.slice(1).map(f => f.id), pts: {} };
      return field;
    },
    // the main rival: the best-placed driver in the standings who is not you
    rival(save) {
      const st = C.state(save), run = st.run; if (!run) return null;
      const ranked = run.names.slice().sort((a, b) => (run.pts[b] || 0) - (run.pts[a] || 0));
      return ranked[0] || null;
    },
    taunt(save, name) {
      const h = C.state(save).h2h[name] || [0, 0], list = h[0] > h[1] ? SAYS.behind : h[1] > h[0] ? SAYS.ahead : SAYS.even;
      return list[(h[0] + h[1]) % list.length].replace('{n}', name);
    },
    // after a round: points, head-to-heads, and at the end the prize. Returns what the results screen shows
    record(save, s, res) {
      const st = C.state(save), run = st.run, you = save.nickname || 'You', add = {};
      res.list.forEach((k, i) => { const n = k.human ? you : k.def.name; run.pts[n] = (run.pts[n] || 0) + POINTS[i]; add[n] = POINTS[i]; });
      const youAt = res.list.findIndex(k => k.human);
      res.list.forEach((k, i) => { if (k.human) return; const h = st.h2h[k.def.name] = st.h2h[k.def.name] || [0, 0]; if (youAt < i) h[0]++; else h[1]++; });
      run.round++;
      const table = Object.entries(run.pts).sort((a, b) => b[1] - a[1]).map(([n, p], i) => ({ place: i + 1, name: n === you ? 'You' : n, pts: p, add: add[n], you: n === you }));
      const last = run.round >= s.tracks.length, info = [];
      let prize = 0, rank = 0;
      if (last) {
        rank = table.find(t => t.you).place; prize = s.prize[rank - 1] || 0;
        if (!st.done[s.id] || rank < st.done[s.id]) st.done[s.id] = rank;
        if (rank === 1 && G.Achievements) G.Achievements.event('title');
        info.push(rank === 1 ? s.name + ' champion!' : 'Season finished ' + G.ordinal(rank));
        if (prize) info.push('Prize money ' + prize.toLocaleString());
        st.run = null;
      }
      const riv = table.find(t => !t.you);
      if (riv && !last) info.push('Leader of the rivals: ' + riv.name + ' (' + riv.pts + ' pts)');
      return { table, last, prize, rank, info, round: run.round };
    },
    abandon(save) { C.state(save).run = null; }
  };
})(globalThis.G);
