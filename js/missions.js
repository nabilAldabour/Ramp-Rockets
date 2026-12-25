// Three missions for every level. Each pays out once. Pure logic, so it can be tested in node.
(function (G) {
  // [type, target]. Targets are single-run goals.
  G.MISSIONS = {
    stadium: [['coins', 8], ['flips', 1], ['noboost', 300]],
    desert: [['smash', 4], ['flips', 2], ['combo', 4]],
    mountains: [['rings', 1], ['near', 4], ['safe']],
    city: [['coins', 10], ['speed', 220], ['near', 5]],
    industrial: [['smash', 6], ['air', 15], ['combo', 4]],
    jungle: [['rings', 1], ['flips', 2], ['smash', 9]],
    volcano: [['near', 6], ['noboost', 420], ['safe']],
    moon: [['flips', 3], ['near', 10], ['distance', 2000]],
    titan: [['rings', 2], ['near', 6], ['safe']],
    glacier: [['coins', 12], ['near', 8], ['speed', 260]],
    coast: [['rings', 3], ['air', 22], ['smash', 8]],
    crystal: [['rings', 4], ['air', 40], ['flips', 4]]
  };
  // harder missions of later levels pay more
  const PAY = [150, 250, 400];

  const KINDS = {
    coins: [n => `Grab ${n} coins in one run`, s => s.tally.coins],
    flips: [n => n === 1 ? 'Do a flip' : `Do ${n} flips in one run`, s => s.tally.flips],
    rings: [n => n === 1 ? 'Fly through a fire ring' : `Fly through ${n} fire rings`, s => s.tally.rings],
    smash: [n => `Smash ${n} obstacles`, s => s.tally.smashed],
    near: [n => `Make ${n} near misses`, s => s.tally.near],
    combo: [n => `Reach a ×${n} combo`, s => s.tally.bestCombo],
    air: [n => `Stay airborne for ${n} seconds`, s => Math.floor(s.totalAir)],
    speed: [n => `Hit ${n} km/h`, s => Math.floor(s.tally.topSpeed * 3.6)],
    distance: [n => `Fly out to ${n} m`, s => Math.floor(s.distance)],
    noboost: [n => `Reach ${n} m without boosting`, s => s.tally.boostTime > 0 ? 0 : Math.floor(s.distance)],
    clean: [() => 'Land cleanly on all four wheels', s => s.tally.clean],
    // judged when the run is over
    nocoins: [() => 'Win without grabbing a single coin', (s, level, final) => final && s.tally.coins === 0 && s.distance >= level.goal && !s.crashed ? 1 : 0],
    pacifist: [() => 'Win without smashing anything', (s, level, final) => final && s.tally.smashed === 0 && s.distance >= level.goal ? 1 : 0],
    safe: [() => 'Win without wrecking the car', (s, level, final) => final && !s.crashed && s.distance >= level.goal ? 1 : 0]
  };

  G.Missions = {
    list(level) {
      const mult = 1 + G.LEVELS.indexOf(level) * 0.2;
      return (G.MISSIONS[level.id] || []).map(([type, target], i) => ({
        type, target: target || 1, text: KINDS[type][0](target), reward: Math.round(PAY[i] * mult / 10) * 10
      }));
    },
    // Which of a level's missions are done, as saved.
    done(save, id) {
      const d = save.missions[id];
      return [0, 1, 2].map(i => !!(d && d[i]));
    },
    count(save, id) { return this.done(save, id).filter(Boolean).length; },
    // Marks every mission this run has just completed and pays for it. Returns the new ones.
    check(save, sim, final) {
      const level = sim.level, done = this.done(save, level.id), fresh = [];
      this.list(level).forEach((m, i) => {
        if (done[i] || KINDS[m.type][1](sim, level, final) < m.target) return;
        done[i] = true; save.coins += m.reward; fresh.push(m);
      });
      if (fresh.length) save.missions[level.id] = done;
      return fresh;
    },
    // How far this run has got with mission m.
    progress(m, sim, final) { return Math.min(m.target, KINDS[m.type][1](sim, sim.level, final)); }
  };
})(globalThis.G = globalThis.G || {});
