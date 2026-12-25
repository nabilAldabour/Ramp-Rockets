// The slow-motion replay of a crash, worked out from the recording of the run.
// Pure logic, so it can be tested in node. (Camera and effects are up to game.js.)
(function (G) {
  const BEFORE = 1.3, AFTER = 1.1;

  G.CrashReplay = class {
    // objects: a fresh set of the level's obstacles. Returns false when there is nothing worth showing.
    start(recorder, objects) {
      const at = recorder.crashAt;
      if (at === null || recorder.frames.length < 15) return false;
      this.rec = recorder; this.objects = objects; this.next = 0; this.crashShown = false;
      this.from = Math.max(0, at - BEFORE); this.to = Math.min(recorder.length, at + AFTER); this.t = this.from;
      this.gone = this.due().map(h => h.obj);          // knocked away before the replay begins
      this.move();
      return true;
    }
    // hits that have happened by now and have not been handed out yet
    due() {
      const out = [];
      for (const hits = this.rec.hits; this.next < hits.length && hits[this.next].t <= this.t; this.next++) {
        const h = hits[this.next], obj = this.objects[h.i];
        if (!obj) continue;
        obj.hit = true; out.push({ obj, speed: h.speed, x: h.x });
      }
      return out;
    }
    move() {
      for (const o of this.objects)
        if (o.move && !o.hit) o.x = o.x0 + o.move.amp * Math.sin(this.t * o.move.speed + (o.move.phase || 0));
    }
    // slowest around the moment of impact
    rate() { const d = this.t - this.rec.crashAt; return d < -0.45 ? 0.7 : d < 0.4 ? 0.28 : 0.6; }
    // dt: real seconds. Returns {frame, hits, crash, step (replayed seconds), done}.
    update(dt) {
      const step = dt * this.rate();
      this.t += step;
      const hits = this.due();
      this.move();
      const crash = !this.crashShown && this.t >= this.rec.crashAt;
      if (crash) this.crashShown = true;
      return { frame: this.rec.at(this.t), hits, crash, step, done: this.t >= this.to };
    }
  };
})(globalThis.G = globalThis.G || {});
