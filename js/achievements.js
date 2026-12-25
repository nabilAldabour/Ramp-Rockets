// Achievements and the player profile. Badges are worked out from what the save already records, plus a few
// running totals in save.stats (distance driven, near misses, jumps). New badges pay coins and show a toast.
(function (G) {
  const $ = id => document.getElementById(id);
  const R = s => s.race || {};
  const stars = s => G.LEVELS.reduce((a, L) => a + G.Art.starCount(s.best[L.id] || 0, L.goal), 0);
  const cleared = s => G.LEVELS.filter(L => (s.best[L.id] || 0) >= L.goal).length;
  const maxBest = s => Math.max(0, ...G.LEVELS.map(L => s.best[L.id] || 0));
  const camMax = s => { const v = Object.values(R(s).cityCams || {}); return v.length ? Math.max(...v) : 0; };
  const tfMax = s => { const v = Object.values(R(s).trafficBest || {}); return v.length ? Math.max(...v) : 0; };
  const cupWins = s => Object.values(R(s).cups || {}).filter(r => r === 1).length;
  const lapCars = s => G.Tuning ? G.Tuning.cars().filter(c => G.Tuning.owned(s, c.id)).length : 0;
  const st = s => s.stats || {};

  // id, group, name, what to do, test, reward
  const LIST = [
    ['first-flight', 'Ramp Rush', 'First flight', 'Clear your first Ramp Rush level', s => cleared(s) >= 1, 100],
    ['halfway', 'Ramp Rush', 'Halfway there', 'Clear 6 Ramp Rush levels', s => cleared(s) >= 6, 300],
    ['all-levels', 'Ramp Rush', 'Ramp master', 'Clear every Ramp Rush level', s => cleared(s) >= G.LEVELS.length, 1000],
    ['stars-18', 'Ramp Rush', 'Star collector', 'Win 18 stars', s => stars(s) >= 18, 300],
    ['stars-all', 'Ramp Rush', 'Every star', 'Win all the stars', s => stars(s) >= G.LEVELS.length * 3, 1500],
    ['km-flight', 'Ramp Rush', 'Kilometre flight', 'Fly 1,000 m in one run', s => maxBest(s) >= 1000, 500],
    ['first-race', 'Grand Prix', 'Lights out', 'Finish a race', s => (R(s).played || 0) >= 1, 100],
    ['first-win', 'Grand Prix', 'Winner', 'Win a race', s => (R(s).wins || 0) >= 1, 200],
    ['ten-wins', 'Grand Prix', 'Serial winner', 'Win 10 races', s => (R(s).wins || 0) >= 10, 600],
    ['cup', 'Grand Prix', 'Silverware', 'Win a cup', s => cupWins(s) >= 1, 400],
    ['lap-records', 'Grand Prix', 'Record setter', 'Set lap records on 5 circuits', s => Object.keys(R(s).lapBest || {}).length >= 5, 500],
    ['season', 'Grand Prix', 'Champion', 'Win a Lap career season', s => (st(s).titles || 0) >= 1, 1500],
    ['rain-win', 'Grand Prix', 'Rain master', 'Win a race in the rain', s => (st(s).rainWins || 0) >= 1, 300],
    ['tf-10k', 'Traffic', 'Threading the needle', 'Score 10,000 in Traffic', s => tfMax(s) >= 10000, 200],
    ['tf-50k', 'Traffic', 'Rush hour hero', 'Score 50,000 in Traffic', s => tfMax(s) >= 50000, 600],
    ['near-100', 'Traffic', 'Close shaves', '100 near misses in total', s => (st(s).near || 0) >= 100, 400],
    ['tokens-10', 'City', 'Treasure hunter', 'Find 10 City collectibles', s => (R(s).cityFound || []).length >= 10, 300],
    ['tokens-all', 'City', 'Every last one', 'Find all 30 City collectibles', s => (R(s).cityFound || []).length >= 30, 2000],
    ['jump-50', 'City', 'Air time', 'Jump 50 m in the City', s => (R(s).cityJump || 0) >= 50, 300],
    ['cam-250', 'City', 'Flash photo', 'Pass a speed camera at 250 km/h', s => camMax(s) >= 250, 400],
    ['radar-clean', 'City', 'Model driver', 'Pass 20 speed radars under the limit', s => (R(s).radarClean || 0) >= 20, 400],
    ['radar-fine', 'City', 'Smile for the camera', 'Get flashed by a speed radar', s => ((R(s).qatarFines || {}).count || 0) >= 1, 100],
    ['km-100', 'Career', 'Road trip', 'Drive 100 km in total', s => (st(s).km || 0) >= 100, 500],
    ['km-1000', 'Career', 'Million metres', 'Drive 1,000 km in total', s => (st(s).km || 0) >= 1000, 2500],
    ['garage-5', 'Career', 'Collector', 'Own 5 cars', s => G.ownedCars(s).length + lapCars(s) >= 5, 400],
    ['lap-garage-3', 'Career', 'Track day', 'Own 3 Lap garage cars', s => lapCars(s) >= 3, 500],
    ['tuner', 'Career', 'Tuner', 'Fit 10 tuning parts', s => Object.values(R(s).lapCars || {}).reduce((a, c) => a + Object.keys((c && c.fit) || {}).length, 0) >= 10, 400],
    ['rich', 'Career', 'Deep pockets', 'Hold 25,000 coins', s => (s.coins || 0) >= 25000, 500],
    ['streak-7', 'Career', 'Every day', 'Reach a 7-day streak', s => ((R(s).daily || {}).streak || 0) >= 7, 600]
  ].map(([id, group, name, how, test, reward]) => ({ id, group, name, how, test, reward }));

  let save = null, write = null, toast = null;
  const A = G.Achievements = {
    LIST,
    init(s, w, t) { save = s; write = w; toast = t; save.ach = Array.isArray(save.ach) ? save.ach : []; save.stats = save.stats || {}; },
    // running totals, and a check for new badges
    event(name, v) {
      if (!save) return;
      const S = save.stats;
      if (name === 'near') S.near = (S.near || 0) + (v || 1);
      if (name === 'km') S.km = Math.round(((S.km || 0) + v) * 100) / 100;
      if (name === 'title') S.titles = (S.titles || 0) + 1;
      if (name === 'rainwin') S.rainWins = (S.rainWins || 0) + 1;
      A.check();
    },
    check() {
      if (!save) return [];
      const got = [];
      for (const a of LIST) {
        if (save.ach.includes(a.id)) continue;
        let ok = false; try { ok = a.test(save); } catch (e) { ok = false; }
        if (ok) { save.ach.push(a.id); save.coins += a.reward; got.push(a); }
      }
      if (got.length) {
        write && write();
        got.forEach((a, i) => setTimeout(() => { toast && toast('★ ' + a.name + '  +' + a.reward, 'gold'); G.Audio && G.Audio.play('mission'); }, 600 + i * 1400));
        document.querySelectorAll('.btn-profile').forEach(b => b.classList.add('due'));
      }
      return got;
    },
    // the profile popup
    open() {
      A.close(); A.check();
      const s = save, S = s.stats || {}, done = s.ach.length;
      const name = s.nickname || 'Driver';
      const stat = (v, l) => `<div class="pf-stat"><b>${v}</b><span>${l}</span></div>`;
      const groups = [...new Set(LIST.map(a => a.group))];
      const el = document.createElement('div'); el.className = 'rc-pop profile-pop'; el.id = 'profile-pop';
      el.innerHTML = `<div class="rc-popcard profile-card" role="dialog" aria-modal="true" aria-labelledby="pf-h">
        <div class="dp-top"><div class="pf-id"><span class="pf-av">${name.slice(0, 1).toUpperCase()}</span><span><h3 id="pf-h">${name.replace(/[<>&]/g, '')}</h3><small>${done} of ${LIST.length} achievements</small></span></div><button class="icon-btn dp-x" data-p="close" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg></button></div>
        <div class="pf-bar"><i style="width:${Math.round(done / LIST.length * 100)}%"></i></div>
        <div class="pf-stats">
          ${stat((S.km || 0).toLocaleString(undefined, { maximumFractionDigits: 1 }) + ' km', 'Driven')}
          ${stat(stars(s) + ' / ' + G.LEVELS.length * 3, 'Ramp stars')}
          ${stat(Math.round(maxBest(s)) + ' m', 'Longest flight')}
          ${stat((R(s).wins || 0) + ' / ' + (R(s).played || 0), 'Wins / races')}
          ${stat(Object.keys(R(s).lapBest || {}).length, 'Lap records')}
          ${stat(tfMax(s).toLocaleString(), 'Best Traffic')}
          ${stat((R(s).cityFound || []).length + ' / 30', 'Collectibles')}
          ${stat(((R(s).qatarFines || {}).count || 0), 'Radar fines')}
          ${stat(G.ownedCars(s).length + lapCars(s), 'Cars owned')}
        </div>
        ${groups.map(g => `<h4>${g}</h4><div class="pf-badges">${LIST.filter(a => a.group === g).map(a => { const on = s.ach.includes(a.id); return `<div class="pf-badge ${on ? 'on' : ''}"><i aria-hidden="true">${on ? '★' : '☆'}</i><span><b>${a.name}</b><small>${a.how}</small></span><em>${on ? 'Done' : '+' + a.reward}</em></div>`; }).join('')}</div>`).join('')}
      </div>`;
      el.addEventListener('click', e => { if (e.target === el || e.target.closest('[data-p=close]')) A.close(); });
      ($('app') || document.body).append(el);
      document.querySelectorAll('.btn-profile').forEach(b => b.classList.remove('due'));
    },
    close() { const p = $('profile-pop'); if (p) p.remove(); }
  };
})(globalThis.G);
