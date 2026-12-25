// The ghost: a see-through car that drives your best jump of the level again, beside you.
(function (G) {
  const T = THREE, OPACITY = 0.34;

  G.GhostView = class {
    constructor(scene) {
      this.scene = scene; this.car = this.id = this.run = null;
      this.material = new T.MeshBasicMaterial({ color: 0x7ee8ff, transparent: true, opacity: OPACITY, depthWrite: false });
    }
    // Picks up the recording for a level. show: false switches the ghost off.
    load(level, show) {
      this.run = show ? G.Ghost.get(level) : null;
      if (this.run && !G.CARS.some(c => c.id === this.run.car)) this.run = null;
      if (this.run && this.id !== this.run.car) {
        if (this.car) { this.scene.remove(this.car); G.Models.dispose(this.car); }
        this.id = this.run.car;
        this.car = G.Models.car(this.id, 0x7ee8ff, G.DEFAULT_UPGRADES(), G.DEFAULT_STYLE());
        this.car.traverse(o => {
          o.castShadow = o.receiveShadow = false;
          if (o.isMesh) o.material = this.material;
          else if (o.isSprite || o.isPoints || o.isLight) o.visible = false;
        });
        this.scene.add(this.car);
      }
      this.hide();
    }
    hide() { if (this.car) this.car.visible = false; }
    // Puts the ghost where it was `time` seconds after launch. Returns its distance, or null without a ghost.
    update(time, player) {
      if (!this.run) return null;
      const f = this.run.at(time);
      this.car.position.set(f.x, f.y, -f.s);
      this.car.rotation.set(f.th, 0, 0, 'YXZ');
      // fades out when it would cover your own car
      const near = Math.max(0, Math.min(1, (this.car.position.distanceTo(player) - 1.5) / 7));
      this.material.opacity = OPACITY * near;
      this.car.visible = near > 0.03;
      return f.s;
    }
  };
})(globalThis.G);
