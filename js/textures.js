// Photographed surfaces and skies (public domain, CC0: ambientCG and Poly Haven), fetched when a level needs them.
// Each set is three pictures: <name>_c colour, <name>_n relief, <name>_r shading (red) and gloss (green).
(function (G) {
  const T = THREE;
  // mean: the average colour of the photo, used while it loads and to tint it towards another colour
  const SETS = {
    grass: '#606d30', sand: '#9c8b6e', snow: '#dfeffc', asphalt: '#2b2b28', concrete: '#786e5b', jungle: '#91875d',
    ash: '#625549', moon: '#7f786e', cracked: '#32312e', ramp: '#727274', lava: '#4a383b', sandstone: '#7c5331',
    granite: '#4f4d46', basalt: '#101a1d', mossrock: '#6e5c34', corrugated: '#999b9e', bark: '#8a7951'
  };
  const files = new Map();           // path -> { image, waiting }
  let busy = 0, idle = [];
  const settle = () => { if (!busy) idle.splice(0).forEach(f => f()); };

  const X = G.Textures = {
    base: 'assets/',
    max: 2048,                       // widest picture sent to the graphics chip
    anisotropy: 8,
    scope: null,                     // textures made while this is a list are added to it
    sets: SETS,
    get pending() { return busy; },

    // Calls done(image) once the picture is here. A missing picture leaves the stand-in colour.
    load(path, done) {
      let f = files.get(path);
      if (f && f.image) return done(f.image);
      if (!f) {
        files.set(path, f = { image: null, waiting: [] }); busy++;
        const img = new Image();
        const fail = () => { files.delete(path); f.waiting.length = 0; busy--; settle(); };
        img.onload = () => {
          const use = () => { f.image = img; f.waiting.splice(0).forEach(fn => fn(img)); busy--; settle(); };
          if (img.decode) img.decode().then(use, use); else use();
        };
        img.onerror = fail;
        img.src = X.base + path;
      }
      f.waiting.push(done);
    },

    // resolves when nothing is left to fetch, or after ms
    ready(ms) {
      return new Promise(done => {
        if (!busy) return done();
        idle.push(done); setTimeout(done, ms || 8000);
      });
    },

    // pictures larger than this graphics setting needs are shrunk first
    fit(img) {
      const big = Math.max(img.width, img.height);
      if (big <= X.max) return img;
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * X.max / big); c.height = Math.round(img.height * X.max / big);
      const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height);
      return c;
    },

    // A tiling texture that shows the flat colour until its picture arrives.
    texture(path, flat, srgb) {
      const c = document.createElement('canvas'); c.width = c.height = 4;
      const x = c.getContext('2d'); x.fillStyle = flat; x.fillRect(0, 0, 4, 4);
      const t = new T.Texture(c);
      t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = X.anisotropy;
      if (srgb) t.colorSpace = T.SRGBColorSpace;
      t.needsUpdate = true;
      let dead = false;
      t.addEventListener('retire', () => { dead = true; t.dispose(); });
      if (X.scope) X.scope.push(t);
      X.load(path, img => {
        if (dead) return;
        t.dispose(); t.image = X.fit(img); t.needsUpdate = true;      // the new size needs new storage
      });
      return t;
    },

    // phones get lighter copies of the photographs (1024 px colour, 512 px gloss); PCs the full 2048 px set
    get dir() { return G.pc ? 'tex/' : 'tex-lo/'; },
    colour(name) { return X.texture(`${X.dir}${name}_c.webp`, SETS[name], true); },
    relief(name) { return X.texture(`${X.dir}${name}_n.webp`, '#8080ff'); },
    gloss(name) { return X.texture(`${X.dir}${name}_r.webp`, '#ffd800'); },
    glow(name) { return X.texture(`${X.dir}${name}_e.webp`, '#000000', true); },
    release(list) { list.forEach(t => { t.dispatchEvent({ type: 'retire' }); t.dispose(); }); }
  };
})(globalThis.G);
