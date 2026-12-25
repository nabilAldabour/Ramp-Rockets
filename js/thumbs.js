// Small pictures of the real 3D cars for menus. Each one is rendered once with the game's own
// renderer, copied into a 2D canvas and remembered until the car's looks change.
(function (G) {
  const T = THREE, W = 360, H = 220, cache = new Map(), queue = [];
  let renderer, scene, camera, lamp;

  function copy(from, to) {
    to.width = W; to.height = H;
    to.getContext('2d').drawImage(from, 0, 0);
    to.classList.add('ready');
  }

  // Aims the camera, then crops its view to the car as drawn, so every car fills its picture.
  function frame(car) {
    camera.clearViewOffset();
    camera.position.set(0, 5.2, 19); camera.lookAt(0, 0.4, 0);
    camera.updateMatrixWorld(); camera.updateProjectionMatrix();
    const v = new T.Vector3();
    let x0 = 1, x1 = -1, y0 = 1, y1 = -1;
    car.traverse(o => {
      const p = o.isMesh && o.geometry.attributes.position;
      if (!p) return;
      for (let i = 0; i < p.count; i += 2) {
        v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).project(camera);
        x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
      }
    });
    // the window to keep, in pixels of the uncropped picture
    const w = Math.max((x1 - x0) / 2 * W, (y1 - y0) / 2 * H * W / H) * 1.06, h = w * H / W;
    const cx = (x0 + x1 + 2) / 4 * W, cy = (2 - y0 - y1) / 4 * H;
    camera.setViewOffset(W, H, cx - w / 2, cy - h / 2, w, h);
    camera.updateProjectionMatrix();
  }

  function make(job) {
    const car = G.Models.car(job.id, job.color, job.upgrades, job.style), geom = G.car(job.id).geom;
    car.position.y = geom.r - geom.wy;
    car.rotation.y = -0.68 + Math.PI;           // front three-quarter view
    scene.add(car);
    car.updateMatrixWorld(true);
    frame(car);
    const pr = renderer.getPixelRatio(), view = renderer.domElement;
    const out = document.createElement('canvas'); out.width = W; out.height = H;
    const w = Math.min(W, view.width), h = Math.round(w * H / W);
    renderer.setScissorTest(true);
    renderer.setViewport(0, 0, w / pr, h / pr); renderer.setScissor(0, 0, w / pr, h / pr);
    renderer.setClearColor(0x000000, 0);
    renderer.render(scene, camera);
    const x = out.getContext('2d');
    const shade = x.createRadialGradient(W / 2, H * 0.8, 4, W / 2, H * 0.8, W * 0.42);
    shade.addColorStop(0, 'rgba(0,0,0,.6)'); shade.addColorStop(1, 'rgba(0,0,0,0)');
    x.save(); x.translate(0, H * 0.8); x.scale(1, 0.26); x.translate(0, -H * 0.8);
    x.fillStyle = shade; x.fillRect(0, 0, W, H * 2); x.restore();
    x.drawImage(view, 0, view.height - h, w, h, 0, 0, W, H);
    renderer.setScissorTest(false);
    const size = renderer.getSize(new T.Vector2());
    renderer.setViewport(0, 0, size.x, size.y); renderer.setScissor(0, 0, size.x, size.y);
    G.Models.dispose(car);
    return out;
  }

  G.Thumbs = {
    init(r, envMap) {
      renderer = r;
      scene = new T.Scene(); scene.environment = envMap;
      scene.add(new T.HemisphereLight(0xdceeff, 0x30364a, 1.1));
      lamp = new T.DirectionalLight(0xfff1d6, 2.2); lamp.position.set(4, 8, 7); scene.add(lamp);
      const rim = new T.DirectionalLight(0x5fd8ff, 1.6); rim.position.set(-7, 3, -5); scene.add(rim);
      camera = new T.PerspectiveCamera(22, W / H, 0.1, 100);
    },
    // Asks for a picture of this car in this canvas.
    request(canvas, id, color, upgrades, style) {
      const key = [id, color, JSON.stringify(upgrades), JSON.stringify(style)].join('|');
      const have = cache.get(key);
      if (have) return copy(have, canvas);
      queue.push({ canvas, key, id, color, upgrades: { ...upgrades }, style: { ...style } });
    },
    // Draws a few waiting pictures. Returns true if it used the screen, which then needs redrawing.
    work() {
      if (!renderer || !queue.length) return false;
      const start = performance.now();
      let drew = false;
      while (queue.length && performance.now() - start < 14) {
        const job = queue.shift();
        if (!job.canvas.isConnected) continue;
        let img = cache.get(job.key);
        if (!img) {
          img = make(job); drew = true; cache.set(job.key, img);
          if (cache.size > 40) cache.delete(cache.keys().next().value);
        }
        copy(img, job.canvas);
      }
      return drew;
    },
    get waiting() { return queue.length; }
  };
})(globalThis.G);
