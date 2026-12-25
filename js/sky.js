// The sky of each place, drawn by one shader: a photographed sky by day and in rain, and a made one with
// stars and a moon at night and in space. The same sky lights the world and shows up in reflections.
(function (G) {
  const T = THREE;

  // elevation and azimuth are in degrees; azimuth 0 is straight down the track, negative is to the left
  const LOOKS = {
    stadium: { photo: 'cumulus', gain: 0.95, vivid: 1.5, deep: 0.62, zenith: '#0b43a0', horizon: '#7fb0e0', sun: '#ffe0aa', up: 6, side: -10, clouds: 0.46, lit: '#ffffff', shade: '#7f97b8', fog: [180, 900], haze: 0.7, light: ['#fff0d6', 3.1], ground: '#3d5c2a', grade: { saturation: 1.08, contrast: 1.06, tint: '#fffaf2' } },
    desert: { photo: 'clearlow', tint: [1.1, 0.93, 0.78], gain: 0.85, vivid: 1.35, deep: 0.8, zenith: '#234c94', horizon: '#d99a68', sun: '#ffa848', up: 4.5, side: 9, clouds: 0.24, lit: '#ffe3c2', shade: '#b07a74', fog: [130, 760], light: ['#ffd29a', 3.4], ground: '#a5713c', grade: { saturation: 1.1, contrast: 1.07, tint: '#fff0dc' } },
    mountains: { photo: 'cirrus', gain: 0.72, tint: [0.82, 0.96, 1.18], vivid: 1.7, deep: 0.6, exposure: 0.86, zenith: '#0a3794', horizon: '#86afe2', sun: '#ffeed2', up: 6.5, side: -34, clouds: 0.36, lit: '#ffffff', shade: '#8da6cc', fog: [300, 1500], haze: 0.3, light: ['#fff4e4', 2.8], ground: '#b9c8dc', grade: { saturation: 1.02, contrast: 1.08, tint: '#f2f7ff' } },
    city: { photo: 'dusk', tint: [1.04, 0.84, 1.06], gain: 0.52, vivid: 1.9, deep: 0.45, exposure: 0.92, zenith: '#0c1036', horizon: '#a8486a', sun: '#ff7c38', up: 3.2, side: 7, clouds: 0.52, lit: '#ff9d86', shade: '#35265a', fog: [120, 700], light: ['#ff9d72', 2.1], ground: '#2a2735', grade: { saturation: 1.14, contrast: 1.08, tint: '#f8efff' } },
    industrial: { photo: 'broken', gain: 0.75, tint: [0.96, 1.0, 0.95], vivid: 0.95, deep: 0.8, exposure: 0.9, zenith: '#425a6a', horizon: '#9c9a82', sun: '#ffd690', up: 5, side: 26, clouds: 0.68, lit: '#efe8d2', shade: '#6c7270', fog: [150, 850], haze: 0.45, light: ['#ffe2b0', 2.4], ground: '#57554d', grade: { saturation: 0.94, contrast: 1.08, tint: '#fff6e4' } },
    jungle: { photo: 'mackerel', tint: [0.96, 1.04, 0.95], vivid: 1.35, deep: 0.75, zenith: '#0e5a90', horizon: '#8cb898', sun: '#ffeaa8', up: 6.5, side: 9, clouds: 0.56, lit: '#fbfff2', shade: '#6f9490', fog: [90, 620], light: ['#fff0c2', 2.9], ground: '#27451d', grade: { saturation: 1.1, contrast: 1.07, tint: '#f6fff0' } },
    volcano: { photo: 'storm', tint: [1.2, 0.62, 0.42], gain: 0.85, zenith: '#10050a', horizon: '#84300f', sun: '#ff5a1e', up: 4, side: -8, clouds: 0.8, lit: '#b84a24', shade: '#190a0e', fog: [140, 860], haze: 0.6, light: ['#ffa878', 2.5], fill: ['#c4ccf0', 2.8], ambient: 0.85, ground: '#2a1512', grade: { saturation: 1.0, contrast: 1.08, tint: '#fff2ea' } },
    arctic: { photo: 'cirrus', tint: [0.88, 0.98, 1.15], gain: 1.1, zenith: '#2a64b8', horizon: '#a8c8e8', sun: '#fff2dc', up: 8, side: -12, clouds: 0.3, lit: '#ffffff', shade: '#9ab0cc', fog: [200, 1100], haze: 0.6, light: ['#fff2e0', 2.8], ground: '#c8d8e8', grade: { saturation: 0.98, contrast: 1.08, tint: '#f0f6ff' } },
    coast: { photo: 'broken', tint: [0.84, 0.94, 1.08], gain: 0.95, zenith: '#34506e', horizon: '#8aa0b0', sun: '#ffe4b8', up: 9, side: 10, clouds: 0.8, lit: '#f4f4f0', shade: '#6a7e90', fog: [110, 720], haze: 0.7, light: ['#ffe6c0', 2.3], ground: '#7a8a96', grade: { saturation: 1.02, contrast: 1.08, tint: '#f4f8ff' } },
    crystal: { photo: 'dusk', tint: [0.95, 0.75, 1.25], gain: 0.95, zenith: '#1a0c3a', horizon: '#8a4a9a', sun: '#ffb0e0', up: 5, side: 8, clouds: 0.5, lit: '#e8a0e0', shade: '#2a1850', fog: [140, 820], haze: 0.8, light: ['#ffc0e8', 2.3], fill: ['#a8b4ff', 1.8], ambient: 0.8, ground: '#2a1840', grade: { saturation: 1.12, contrast: 1.08, tint: '#fff0ff' } },
    moon: { zenith: '#000002', horizon: '#04060d', sun: '#ffffff', up: 6, side: -10, clouds: 0, lit: '#000000', shade: '#000000', stars: 1, haze: 0.12, fog: [170, 900], light: ['#ffffff', 3.2], ground: '#4a4d55', grade: { saturation: 0.92, contrast: 1.14, tint: '#f4f8ff' } },
    boss: { photo: 'sunset', tint: [0.8, 0.5, 0.78], gain: 0.55, vivid: 1.15, deep: 0.5, exposure: 0.9, zenith: '#080316', horizon: '#5c102c', sun: '#ff647a', up: 3.5, side: 8, clouds: 0.64, lit: '#a8304c', shade: '#160a24', stars: 0.5, fog: [150, 720], light: ['#ffa08c', 2.2], ground: '#241a2e', grade: { saturation: 1.12, contrast: 1.1, tint: '#fff0f6' } }
  };
  const NIGHT = { zenith: '#00020a', horizon: '#172344', sun: '#bfd2ff', up: 7, side: -9, clouds: 0.3, lit: '#39507e', shade: '#070c1c', stars: 1, moon: true, haze: 0.45, fog: [110, 560], light: ['#a9c0ff', 0.95], ground: '#0c1222', grade: { saturation: 0.96, contrast: 1.08, tint: '#e8f0ff' } };
  const RAIN = { photo: 'overcast', gain: 0.8, tint: [0.9, 0.96, 1.05], zenith: '#2a343f', horizon: '#74818f', sun: '#cfd9e6', up: 24, side: -8, clouds: 1, lit: '#aab5c2', shade: '#333d4a', overcast: true, haze: 0.2, fog: [70, 450], light: ['#d8e2f0', 1.1], ground: '#2c323a', grade: { saturation: 0.86, contrast: 1.04, tint: '#eef4ff' } };

  G.lookFor = function (theme, weather) {
    const base = LOOKS[theme] || LOOKS[(G.THEME_BASE || {})[theme]] || LOOKS.stadium;
    if (weather === 'night') {
      if (theme === 'boss') return Object.assign({}, base, { photo: null, stars: 1, light: ['#c0a0e8', 1.2] });
      if (theme === 'moon') return Object.assign({}, base, { light: ['#8ea2d8', 0.9], sun: '#9db4ee' });
      return Object.assign({}, NIGHT, { ground: NIGHT.ground });
    }
    if (weather === 'rain') {
      return theme === 'boss' ? Object.assign({}, RAIN, { tint: [0.62, 0.42, 0.62], zenith: '#0c0a18', horizon: '#432238', lit: '#6a4260', shade: '#120c1a', light: ['#d8c8f0', 1.2] }) : RAIN;
    }
    return base;
  };

  const direction = (up, side) => {
    const e = up * Math.PI / 180, a = side * Math.PI / 180;
    return new T.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
  };

  const vertex = `varying vec3 vDir;
    void main() {
      vDir = position;
      vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
      gl_Position = p.xyww;                    // always at the far edge of the picture
    }`;
  const fragment = `uniform vec3 zenith, horizon, ground, sunColor, cloudLit, cloudShade, sunDir;
    uniform float clouds, stars, haze, disk, moon, time;
    uniform sampler2D noise, photo;
    uniform vec3 photoTint;
    uniform float usePhoto, turn, rows, cap, vivid, deep;
    varying vec3 vDir;
    float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    void main() {
      vec3 dir = normalize(vDir);
      float h = dir.y, mu = max(dot(dir, sunDir), 0.0);
      vec3 col = mix(horizon, zenith, pow(clamp(h * 1.6, 0.0, 1.0), 0.62));
      // light scattered towards the eye around the sun, strongest low down
      float low = exp(-max(h, 0.0) * 6.0);
      col += sunColor * haze * (pow(mu, 5.0) * 0.16 + pow(mu, 40.0) * 0.42 + pow(mu, 600.0) * 1.6);
      col += sunColor * haze * low * pow(mu, 2.0) * 0.14;
      col = mix(col, col * 1.12 + 0.015, exp(-abs(h) * 28.0) * 0.6);

      if (usePhoto > 0.5) {
        vec2 at = vec2(atan(dir.z, dir.x) / 6.2831853 + 0.5 + turn, 1.0 - (0.5 - asin(clamp(h, -1.0, 1.0)) / 3.14159265) / rows);
        vec3 e = pow(texture2D(photo, vec2(at.x, clamp(at.y, 0.001, 0.999))).rgb, vec3(2.2));
        col = min(e / max(1.0 - e, 0.02), vec3(cap)) * photoTint;
        // richer colour, darkening towards the top of the sky
        col = max(mix(vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))), col, vivid), 0.0) * mix(1.0, deep, smoothstep(0.02, 0.45, h));
        // glare around the sun, and the haze that meets the far ground
        col += sunColor * haze * (pow(mu, 90.0) * 0.12 + pow(mu, 900.0) * 0.8);
        col = mix(col, horizon, 1.0 - smoothstep(0.0, 0.045, h));
      }

      if (stars > 0.0 && h > 0.0) {
        vec3 cell = floor(dir * 260.0);
        float s = hash(cell);
        if (s > 0.9965) {
          float d = length(fract(dir * 260.0) - 0.5);
          float twinkle = 0.75 + 0.25 * sin(time * 2.0 + s * 400.0);
          col += vec3(0.85, 0.9, 1.0) * stars * twinkle * smoothstep(0.55, 0.05, d) * (s - 0.9965) * 900.0 * smoothstep(0.0, 0.12, h);
        }
      }

      float cover = 0.0;
      vec3 cloud = vec3(0.0);
      if (clouds > 0.0 && h > 0.0) {
        vec2 uv = dir.xz / (h + 0.14) * 0.2 + vec2(time * 0.0016, 0.0);
        float a = texture2D(noise, uv).r, b = texture2D(noise, uv * 2.7 + vec2(0.37, time * 0.001)).g;
        float body = a * 0.72 + b * 0.38;
        float edge = 1.02 - clouds * 0.78;
        cover = smoothstep(edge, edge + 0.24, body);
        vec2 toward = normalize(sunDir.xz - dir.xz + 0.0001) * 0.022;
        float further = texture2D(noise, uv + toward).r * 0.72 + texture2D(noise, (uv + toward) * 2.7 + vec2(0.37, time * 0.001)).g * 0.38;
        float lit = clamp(0.52 + (body - further) * 3.4 - (body - edge) * 0.55, 0.0, 1.0);
        cloud = mix(cloudShade, cloudLit, lit);
        cloud += sunColor * pow(mu, 14.0) * (1.0 - smoothstep(edge + 0.05, edge + 0.4, body)) * 1.1 * haze;
        cover *= smoothstep(0.005, 0.16, h);
        cloud = mix(horizon, cloud, smoothstep(0.0, 0.28, h));
      }

      // the sun or moon itself, far brighter than the sky so that it glares and blooms
      float size = mix(0.99993, 0.99975, moon);
      float body = smoothstep(size - 0.00004, size + 0.00001, dot(dir, sunDir));
      vec3 face = sunColor * disk;
      if (moon > 0.5) face *= 0.6 + 0.55 * texture2D(noise, dir.xy * 9.0).g;
      col = mix(col, face, body * (1.0 - usePhoto));
      col = mix(col, cloud, cover * 0.96 * (1.0 - usePhoto));
      if (h < 0.0) col = mix(col, ground, smoothstep(0.0, -0.09, h));
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;

  G.Sky = class {
    constructor(renderer, scene) {
      this.renderer = renderer; this.scene = scene;
      const v = () => ({ value: new T.Vector3() }), c = () => ({ value: new T.Color() }), f = () => ({ value: 0 });
      this.uniforms = {
        zenith: c(), horizon: c(), ground: c(), sunColor: c(), cloudLit: c(), cloudShade: c(), sunDir: v(),
        clouds: f(), stars: f(), haze: f(), disk: f(), moon: f(), time: f(), noise: { value: G.Surfaces.clouds() },
        photo: { value: null }, photoTint: v(), usePhoto: f(), turn: f(), vivid: f(), deep: f(), rows: { value: G.SKY_ROWS }, cap: { value: 40 }
      };
      this.photoKey = null;
      this.material = new T.ShaderMaterial({ uniforms: this.uniforms, vertexShader: vertex, fragmentShader: fragment, side: T.BackSide, depthWrite: false, fog: false });
      this.mesh = new T.Mesh(new T.SphereGeometry(10, 48, 24), this.material);
      this.mesh.frustumCulled = false; this.mesh.renderOrder = 100;
      scene.add(this.mesh);
      this.pmrem = new T.PMREMGenerator(renderer);
      this.environment = null;
      this.sunDir = new T.Vector3(); this.lightDir = new T.Vector3();
    }

    // Changes to the sky of this place and rebuilds the reflections to match.
    set(theme, weather) {
      const look = this.look = Object.assign({}, G.lookFor(theme, weather)), u = this.uniforms;
      const info = look.photo && G.SKIES[look.photo], tint = look.tint || [1, 1, 1], gain = look.gain || 1;
      if (info) {
        u.photoTint.value.fromArray(tint).multiplyScalar(gain);
        u.vivid.value = look.vivid || 1.1; u.deep.value = look.deep || 1;
        look.up = info.sunUp;
        look.haze = look.overcast ? 0 : look.haze === undefined ? 1 : look.haze;
        // the haze over the land is the colour of the air just above the horizon in the photo
        look.air = new T.Color().fromArray(info.horizon.map((c, i) => c * tint[i] * gain)).lerp(new T.Color(look.horizon), 0.45);
      } else look.air = new T.Color(look.horizon);
      u.zenith.value.set(look.zenith); u.horizon.value.copy(look.air); u.ground.value.set(look.ground);
      u.sunColor.value.set(look.sun); u.cloudLit.value.set(look.lit); u.cloudShade.value.set(look.shade);
      u.clouds.value = look.clouds; u.stars.value = look.stars || 0; u.haze.value = look.haze === undefined ? 1 : look.haze;
      u.moon.value = look.moon ? 1 : 0;
      this.sunDir.copy(direction(look.up, look.side)); u.sunDir.value.copy(this.sunDir);
      // shadows come from a higher sun than the one in view, so they stay short and readable
      this.lightDir.copy(direction(look.overcast ? 62 : Math.max(34, look.up + 27), look.side - 22));
      this.dark = weather === 'night' || theme === 'moon' || theme === 'boss';

      this.theme = theme; this.weather = weather;
      this.usePhoto(info ? look.photo : null);
      if (info) u.turn.value = info.sunX - (Math.atan2(this.sunDir.z, this.sunDir.x) / (Math.PI * 2) + 0.5);
      this.reflect();
      return look;
    }

    // Fetches the photographed sky; until it arrives the made sky stands in.
    usePhoto(key) {
      const u = this.uniforms;
      if (key !== this.photoKey) {
        if (u.photo.value) u.photo.value.dispose();
        u.photo.value = null; this.photoKey = key;
        if (key) G.Textures.load(`sky/${key}.webp`, img => {
          if (this.photoKey !== key || u.photo.value) return;
          const t = new T.Texture(img);
          t.wrapS = T.RepeatWrapping; t.generateMipmaps = false; t.minFilter = T.LinearFilter; t.needsUpdate = true;
          u.photo.value = t; u.usePhoto.value = 1;
          if (this.look) this.reflect();
        });
      }
      u.usePhoto.value = u.photo.value ? 1 : 0;
    }

    // reflections: the same sky without its blinding disk, plus lamps after dark
    reflect() {
      const u = this.uniforms, look = this.look, theme = this.theme, weather = this.weather;
      const env = new T.Scene(), dome = new T.Mesh(this.mesh.geometry, this.material);
      dome.frustumCulled = false; env.add(dome);
      u.disk.value = look.overcast ? 0 : 3; u.cap.value = 6;
      const lamps = [];
      if (weather !== 'day' || theme === 'boss' || theme === 'city') {
        const colors = theme === 'city' ? [0xff4fa8, 0x35e0ff, 0xffd9a0] : [0xfff2d8, 0xbfd8ff, 0xfff2d8];
        for (let i = 0; i < 9; i++) {
          const a = i / 9 * Math.PI * 2 + 0.3, m = new T.Mesh(new T.PlaneGeometry(3, 1.6), new T.MeshBasicMaterial({ color: new T.Color(colors[i % 3]).multiplyScalar(5), side: T.DoubleSide }));
          m.position.set(Math.sin(a) * 8, 1.6 + (i % 3) * 1.1, Math.cos(a) * 8); m.lookAt(0, 0, 0); env.add(m); lamps.push(m);
        }
      }
      const next = this.pmrem.fromScene(env, 0, 0.1, 100);
      lamps.forEach(m => { m.geometry.dispose(); m.material.dispose(); });
      if (this.environment) this.environment.dispose();
      this.environment = next; this.scene.environment = next.texture;
      u.disk.value = look.overcast ? 0 : look.moon ? 2.6 : 24; u.cap.value = 40;
    }
    update(time) { this.uniforms.time.value = time; }
  };
})(globalThis.G);
