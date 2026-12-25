// Post-processing on top of the 3D picture, in the style of ReShade: ambient shading, bloom, sun rays,
// lens flare, film tone mapping, colour grading, sharpening and upscaling.
(function (G) {
  const T = THREE;

  // What each graphics setting turns on. scale: sharpest pixel ratio used; shadow: shadow map size.
  G.QUALITY = {
    low: { post: false, scale: 1.15, shadow: 1024, detail: false },
    medium: { post: true, scale: 1.5, shadow: 1024, detail: false, samples: 2, ao: 0, rays: false, bloom: 4 },
    high: { post: true, scale: 2, shadow: 2048, detail: true, samples: 4, ao: 10, rays: true, bloom: 5 },
    ultra: { post: true, scale: 3, shadow: 4096, detail: true, samples: 4, ao: 16, rays: true, bloom: 6 }
  };
  // the three art styles. style: 0 realistic, 1 anime (cel shading + ink lines), 2 cartoon (flat colour + bold lines)
  G.STYLES = {
    realistic: Object.assign({}, G.QUALITY.ultra, { style: 0, sharp: 0.16 }),
    realisticLite: Object.assign({}, G.QUALITY.high, { style: 0, sharp: 0.16 }),
    // PC: the full set with more ambient-shadow samples and wider light rays; resolution is raised in game.js
    realisticPC: Object.assign({}, G.QUALITY.ultra, { style: 0, sharp: 0.12, ao: 24, samples: 4, bloom: 7 }),
    anime: { post: true, scale: 2, shadow: 2048, detail: true, samples: 4, ao: 0, rays: true, bloom: 5, style: 1, bloomMul: 1.8, sat: 1.12, sharp: 0.04, line: 1.0 },
    cartoon: { post: true, scale: 2, shadow: 2048, detail: true, samples: 4, ao: 0, rays: false, bloom: 3, style: 2, bloomMul: 0.45, sat: 1.25, sharp: 0.0, line: 2.0 }
  };
  // Low / Medium / High for each art style. adapt: eye adaptation; ssr: reflection steps (0 = off); aerial: distance haze
  const R = { style: 0 }, A = { style: 1, bloomMul: 1.8, sat: 1.12, sharp: 0.04, line: 1.0 }, C = { style: 2, bloomMul: 0.45, sat: 1.25, sharp: 0.0, line: 2.0 };
  G.GFX = {
    realistic: {
      low: { post: false, scale: 1.15, shadow: 1024, detail: false },
      medium: Object.assign({ post: true, scale: 1.5, shadow: 2048, detail: true, samples: 2, ao: 8, rays: true, bloom: 4, sharp: 0.16, adapt: true, ssr: 12, aerial: 0.7, sat: 0.9, film: 0.6 }, R),
      high: Object.assign({ post: true, scale: 3, shadow: 4096, detail: true, samples: 4, ao: 16, rays: true, bloom: 6, sharp: 0.14, adapt: true, ssr: 24, aerial: 1, sat: 0.86, film: 1, bloomMul: 1.15 }, R),
      pc: Object.assign({ post: true, scale: 3, shadow: 4096, detail: true, samples: 4, ao: 24, rays: true, bloom: 7, sharp: 0.12, adapt: true, ssr: 40, aerial: 1, sat: 0.86, film: 1, bloomMul: 1.15 }, R)
    },
    anime: {
      low: Object.assign({ post: true, scale: 1, shadow: 1024, detail: false, samples: 0, ao: 0, rays: false, bloom: 3 }, A, { line: 0.9 }),
      medium: Object.assign({ post: true, scale: 1.5, shadow: 2048, detail: true, samples: 2, ao: 0, rays: true, bloom: 4 }, A),
      high: Object.assign({ post: true, scale: 2, shadow: 2048, detail: true, samples: 4, ao: 0, rays: true, bloom: 5 }, A)
    },
    cartoon: {
      low: Object.assign({ post: true, scale: 1, shadow: 1024, detail: false, samples: 0, ao: 0, rays: false, bloom: 2 }, C, { line: 1.6 }),
      medium: Object.assign({ post: true, scale: 1.5, shadow: 2048, detail: true, samples: 2, ao: 0, rays: false, bloom: 3 }, C),
      high: Object.assign({ post: true, scale: 2, shadow: 2048, detail: true, samples: 4, ao: 0, rays: false, bloom: 3 }, C)
    }
  };
  const MAX_PIXELS = 3.4e6;

  const vertex = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  // Phones read pictures at reduced precision unless told otherwise. For the depth picture that turns smooth
  // ground into steps, which the ambient shading then draws as horizontal stripes.
  const PRECISE = 'precision highp float;\nprecision highp sampler2D;\n';
  const pass = (fragment, uniforms, extra) => new T.ShaderMaterial(Object.assign({
    vertexShader: vertex, fragmentShader: PRECISE + 'varying vec2 vUv;\n' + fragment, depthTest: false, depthWrite: false,
    uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, v]) => [k, { value: v }]))
  }, extra));

  const VIEW = `uniform sampler2D tDepth; uniform mat4 projInv;
    vec3 viewAt(vec2 uv) { vec4 p = projInv * vec4(uv * 2.0 - 1.0, texture2D(tDepth, uv).x * 2.0 - 1.0, 1.0); return p.xyz / p.w; }`;

  // ambient occlusion: how much nearby surfaces shut out the sky, worked out from depth alone
  const AO = samples => `#define SAMPLES ${samples}
    ${VIEW}
    uniform vec2 size; uniform float focal;
    void main() {
      float d = texture2D(tDepth, vUv).x;
      if (d > 0.99999) { gl_FragColor = vec4(1.0, 1.0, 0.0, 1.0); return; }
      vec3 p = viewAt(vUv), n = normalize(cross(dFdx(p), dFdy(p)));
      float radius = 0.9, pixels = clamp(radius * focal * 0.5 * size.y / -p.z, 3.0, size.y * 0.09);
      float spin = fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))) * 6.2832, shut = 0.0;
      for (int i = 0; i < SAMPLES; i++) {
        float k = (float(i) + 0.5) / float(SAMPLES), a = spin + float(i) * 2.39996;
        vec3 v = viewAt(vUv + vec2(cos(a), sin(a)) * pixels * k / size) - p;
        float l = length(v);
        shut += max(dot(n, v) / (l + 0.001) - 0.12, 0.0) * clamp(1.0 - l * l / (radius * radius * 3.0), 0.0, 1.0);
      }
      float ao = clamp(1.0 - shut / float(SAMPLES) * 2.3, 0.0, 1.0);
      ao = mix(ao, 1.0, smoothstep(45.0, 90.0, -p.z));
      gl_FragColor = vec4(ao, clamp(-p.z / 100.0, 0.0, 1.0), 0.0, 1.0);
    }`;
  const AO_BLUR = `uniform sampler2D tMap; uniform vec2 texel;
    void main() {
      vec2 c = texture2D(tMap, vUv).rg; float sum = 0.0, total = 0.0;
      for (int x = -2; x <= 1; x++) for (int y = -2; y <= 1; y++) {
        vec2 s = texture2D(tMap, vUv + (vec2(float(x), float(y)) + 0.5) * texel).rg;
        float w = max(0.001, 1.0 - abs(s.g - c.g) * 90.0);
        sum += s.r * w; total += w;
      }
      gl_FragColor = vec4(sum / total, c.g, 0.0, 1.0);
    }`;

  const DOWN = `uniform sampler2D tMap; uniform vec2 texel; uniform float threshold;
    void main() {
      vec3 c = texture2D(tMap, vUv).rgb * 0.5;
      c += (texture2D(tMap, vUv + texel).rgb + texture2D(tMap, vUv - texel).rgb
          + texture2D(tMap, vUv + vec2(texel.x, -texel.y)).rgb + texture2D(tMap, vUv - vec2(texel.x, -texel.y)).rgb) * 0.125;
      if (threshold > 0.0) {
        c = min(c, vec3(24.0));
        float b = max(c.r, max(c.g, c.b)), soft = clamp(b - threshold + 0.45, 0.0, 0.9);
        c *= max(soft * soft / 1.8, b - threshold) / max(b, 0.0001);
      }
      gl_FragColor = vec4(c, 1.0);
    }`;
  const UP = `uniform sampler2D tMap; uniform vec2 texel;
    void main() {
      vec3 c = texture2D(tMap, vUv).rgb * 4.0;
      c += (texture2D(tMap, vUv + vec2(texel.x, 0.0)).rgb + texture2D(tMap, vUv - vec2(texel.x, 0.0)).rgb
          + texture2D(tMap, vUv + vec2(0.0, texel.y)).rgb + texture2D(tMap, vUv - vec2(0.0, texel.y)).rgb) * 2.0;
      c += texture2D(tMap, vUv + texel).rgb + texture2D(tMap, vUv - texel).rgb
         + texture2D(tMap, vUv + vec2(texel.x, -texel.y)).rgb + texture2D(tMap, vUv - vec2(texel.x, -texel.y)).rgb;
      gl_FragColor = vec4(c / 16.0, 1.0);
    }`;

  // how much of the sun can be seen past the scenery and the car
  const SEEN = `uniform sampler2D tDepth; uniform vec2 sun, spread;
    void main() {
      float seen = 0.0;
      for (int i = 0; i < 24; i++) {
        float k = sqrt((float(i) + 0.5) / 24.0), a = float(i) * 2.39996;
        seen += step(0.99999, texture2D(tDepth, clamp(sun + vec2(cos(a), sin(a)) * k * spread, 0.0, 1.0)).x);
      }
      gl_FragColor = vec4(vec3(seen / 24.0), 1.0);
    }`;
  // shafts of light: bright sky smeared away from the sun, cut off wherever something stands in front
  const RAYS = `uniform sampler2D tMap, tDepth; uniform vec2 sun; uniform float aspect;
    void main() {
      vec2 uv = vUv, move = (sun - vUv) / 36.0;
      uv += move * fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584))));
      vec3 sum = vec3(0.0); float weight = 1.0;
      for (int i = 0; i < 36; i++) {
        vec2 q = clamp(uv, 0.0, 1.0);
        if (texture2D(tDepth, q).x > 0.99999) {
          float near = max(0.0, 1.0 - length((q - sun) * vec2(aspect, 1.0)) * 2.6);
          sum += max(min(texture2D(tMap, q).rgb, vec3(5.0)) - 0.55, 0.0) * near * near * weight;
        }
        weight *= 0.955; uv += move;
      }
      gl_FragColor = vec4(sum / 22.0, 1.0);
    }`;

  // eye adaptation: the average brightness of the picture (as a log), eased over time like an eye
  const LUM = `uniform sampler2D tMap; uniform vec2 texel;
    float lum(vec2 uv) { return log(dot(texture2D(tMap, uv).rgb, vec3(0.2126, 0.7152, 0.0722)) + 0.0001); }
    void main() { float s = 0.0; for (int i = 0; i < 4; i++) for (int j = 0; j < 4; j++) s += lum(vUv + (vec2(float(i), float(j)) - 1.5) * texel * 0.25); gl_FragColor = vec4(s / 16.0, 0.0, 0.0, 1.0); }`;
  const ADAPT = `uniform sampler2D tLum, tPrev; uniform float rate;
    void main() {
      float s = 0.0, wsum = 0.0;
      for (int i = 0; i < 8; i++) for (int j = 0; j < 8; j++) {
        vec2 uv = (vec2(float(i), float(j)) + 0.5) / 8.0; float w = 1.0 - 0.6 * length(uv - 0.5);     // the middle of the view counts most
        s += texture2D(tLum, uv).r * w; wsum += w;
      }
      float now = s / wsum; vec4 prev = texture2D(tPrev, vec2(0.5));
      gl_FragColor = vec4(prev.a < 0.5 ? now : mix(prev.r, now, rate), 0.0, 0.0, 1.0);
    }`;
  // screen-space reflections: march the reflected ray through the depth picture (wet roads, shiny floors)
  const SSR = `
    uniform mat4 proj; uniform mat3 viewToWorld; uniform float ssr, wet;
    vec3 reflection(vec3 p, vec2 uv, inout float weight) {
      vec3 dx = dFdx(p), dy = dFdy(p), n = normalize(cross(dx, dy));
      if (dot(n, p) > 0.0) n = -n;
      float up = (viewToWorld * n).y;
      weight = 0.0;
      if (up < 0.82 || SSR_STEPS == 0) return vec3(0.0);
      vec3 v = normalize(p), r = reflect(v, n);
      float fres = pow(1.0 - max(dot(-v, n), 0.0), 5.0);
      float strength = mix(0.04, 1.0, fres) * mix(0.18, 0.85, wet) * ssr * smoothstep(0.82, 0.95, up);
      if (strength < 0.01) return vec3(0.0);
      float len = 0.6 + length(p) * 0.03;
      vec3 q = p;
      for (int i = 0; i < SSR_STEPS; i++) {
        q += r * len; len *= 1.12;
        vec4 c = proj * vec4(q, 1.0); vec2 s = c.xy / c.w * 0.5 + 0.5;
        if (s.x < 0.0 || s.x > 1.0 || s.y < 0.0 || s.y > 1.0 || c.w < 0.0) break;
        float sceneZ = viewAt(s).z;
        if (q.z < sceneZ && q.z > sceneZ - len * 2.5) {
          vec2 edge = min(s, 1.0 - s);
          weight = strength * smoothstep(0.0, 0.12, min(edge.x, edge.y)) * (1.0 - float(i) / float(SSR_STEPS));
          return texture2D(tColor, s).rgb;
        }
      }
      return vec3(0.0);
    }`;
  const COMBINE = steps => `#define SSR_STEPS ${steps}
    uniform sampler2D tColor, tBloom, tRays, tAO, tSeen, tAdapt;
    uniform float adaptOn, aerial;
    ${VIEW}
    ${SSR}
    uniform vec2 sun; uniform vec3 sunColor, sunView, tint;
    uniform float aspect, exposure, bloom, rays, flare, haze, aoOn, saturation, contrast, fringe;
    vec3 film(vec3 c) {                       // ACES filmic curve, as used by the renderer itself
      const mat3 into = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
      const mat3 from = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
      c = into * (c / 0.6);
      vec3 a = c * (c + 0.0245786) - 0.000090537, b = c * (0.983729 * c + 0.4329510) + 0.238081;
      return clamp(from * (a / b), 0.0, 1.0);
    }
    float hexagon(vec2 p, float r) { p = abs(p); return max(p.x * 0.866 + p.y * 0.5, p.y) - r; }
    void main() {
      vec2 off = (vUv - 0.5) * dot(vUv - 0.5, vUv - 0.5) * fringe;
      vec3 c = vec3(texture2D(tColor, vUv - off).r, texture2D(tColor, vUv).g, texture2D(tColor, vUv + off).b);
      float d = texture2D(tDepth, vUv).x;
      vec3 p = viewAt(vUv);
      float rw = 0.0; vec3 rc = reflection(p, vUv, rw);
      if (d < 0.99999) {
        if (aoOn > 0.0) c *= mix(texture2D(tAO, vUv).r, 1.0, smoothstep(1.2, 3.5, max(c.r, max(c.g, c.b))));
        c = mix(c, rc, rw);
        // air between you and far things: a little paler, bluer and softer the further away
        float dist = length(p), k = (1.0 - exp(-max(dist - 30.0, 0.0) * 0.0035)) * aerial;
        float lum0 = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(c, mix(vec3(lum0), c, 0.75) * vec3(0.93, 0.98, 1.07) + vec3(0.012, 0.018, 0.03), k * 0.55);
        // distant air glows where one looks towards the sun
        float far = 1.0 - exp(-max(length(p) - 16.0, 0.0) * 0.004);
        c += sunColor * far * pow(max(dot(normalize(p), sunView), 0.0), 7.0) * haze;
      }
      c += texture2D(tBloom, vUv).rgb * bloom;
      c += texture2D(tRays, vUv).rgb * sunColor * rays;

      float seen = texture2D(tSeen, vec2(0.5)).r * flare;
      if (seen > 0.001) {
        vec2 q = (vUv - 0.5) * vec2(aspect, 1.0), s = (sun - 0.5) * vec2(aspect, 1.0), v = q - s;
        float l = length(v), a = atan(v.y, v.x);
        float star = pow(abs(sin(a * 4.0 + 0.4)), 26.0) * exp(-l * 9.0) * 0.5 + pow(abs(sin(a * 11.0 + 1.9)), 40.0) * exp(-l * 6.5) * 0.22;
        vec3 f = sunColor * (exp(-l * 13.0) * 0.55 + exp(-l * 3.2) * 0.07 + star);
        f += vec3(0.32, 0.55, 1.0) * exp(-abs(v.y) * 130.0) * exp(-abs(v.x) * 3.2) * 0.42;
        // reflections between the elements of the lens, strung out through the middle of the picture
        for (int i = 0; i < 6; i++) {
          float n = float(i);
          float at = -0.28 - n * 0.27 + step(3.5, n) * 0.12, r = 0.022 + 0.05 * fract(n * 0.618 + 0.21);
          vec2 g = q - s * at;
          float h = hexagon(g, r);
          vec3 hue = 0.5 + 0.5 * cos(6.2832 * (n * 0.17 + vec3(0.0, 0.33, 0.62)));
          f += hue * (smoothstep(0.006, -0.006, h) * (0.012 + 0.028 * smoothstep(-r, 0.0, h)));
        }
        float ring = length(q + s * 0.18) - 0.46;
        f += (0.5 + 0.5 * cos(vec3(0.0, 2.1, 4.2) + ring * 90.0)) * exp(-ring * ring * 900.0) * 0.045 * exp(-length(s) * 0.6);
        c += f * seen;
      }

      float eye = adaptOn > 0.5 ? clamp(pow(0.18 / exp(texture2D(tAdapt, vec2(0.5)).r), 0.25), 0.85, 1.2) : 1.0;    // eyes open up in shade, close down facing the sky
      c = film(c * exposure * eye);
      c = mix(c * 12.92, 1.055 * pow(c, vec3(0.41666)) - 0.055, step(0.0031308, c));
      float light = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(light), c, saturation);
      c = mix(c, c * c * (3.0 - 2.0 * c), clamp((contrast - 1.0) * 2.5, 0.0, 1.0));
      c = c * tint + vec3(-0.008, 0.002, 0.018) * (1.0 - light) * (1.0 - light);
      if (aerial > 0.0) {                       // print-film response: soft toe, firm mids, a little lifted black
        c = mix(c, c * c * (3.0 - 2.0 * c), 0.22 * aerial);
        c = c * (1.0 - 0.025 * aerial) + 0.018 * aerial;
      }
      if (aerial > 0.0) c += (vec3(0.02, 0.008, -0.012) * smoothstep(0.55, 1.0, light) + vec3(-0.01, 0.0, 0.014) * (1.0 - smoothstep(0.0, 0.35, light))) * aerial;   // warm highlights, cool shadows
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`;

  // sharpening that follows local contrast, which also restores detail when the picture is enlarged
  const FINISH = `uniform sampler2D tMap, tDepth; uniform mat4 projInv; uniform vec2 texel; uniform float sharp, rush, time, style, lineW;
    float zAt(vec2 uv) {
      float d = texture2D(tDepth, uv).x;
      if (d > 0.99999) return 1.0e4;
      vec4 p = projInv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
      return -p.z / p.w;
    }
    void main() {
      vec3 e = texture2D(tMap, vUv).rgb;
      vec3 a = texture2D(tMap, vUv + vec2(0.0, texel.y)).rgb, b = texture2D(tMap, vUv - vec2(texel.x, 0.0)).rgb;
      vec3 c = texture2D(tMap, vUv + vec2(texel.x, 0.0)).rgb, d = texture2D(tMap, vUv - vec2(0.0, texel.y)).rgb;
      vec3 low = min(e, min(min(a, b), min(c, d))), high = max(e, max(max(a, b), max(c, d)));
      vec3 w = -sqrt(clamp(min(low, 1.0 - high) / max(high, 0.001), 0.0, 1.0)) * sharp;
      vec3 col = clamp((e + (a + b + c + d) * w) / (1.0 + 4.0 * w), 0.0, 1.0);
      vec2 from = vUv - vec2(0.5, 0.52);
      float edge = dot(from, from);
      if (rush > 0.01) {                       // speed smears the edges of the view
        float k = rush * smoothstep(0.05, 0.4, edge);
        vec3 smear = col;
        for (int i = 1; i <= 5; i++) smear += texture2D(tMap, vUv - from * float(i) * 0.011 * rush).rgb;
        col = mix(col, smear / 6.0, k);
      }
      if (style > 0.5) {
        vec2 o = texel * lineW;
        float z = zAt(vUv), zl = zAt(vUv - vec2(o.x, 0.0)), zr = zAt(vUv + vec2(o.x, 0.0)), zu = zAt(vUv + vec2(0.0, o.y)), zd = zAt(vUv - vec2(0.0, o.y));
        float zc = max(z, 0.5);
        float rel = max(max(abs(zl - z), abs(zr - z)), max(abs(zu - z), abs(zd - z))) / zc;
        float crease = (abs(zl + zr - 2.0 * z) + abs(zu + zd - 2.0 * z)) / zc;
        float inkLine = style < 1.5
          ? max(smoothstep(0.02, 0.07, rel), smoothstep(0.08, 0.16, crease) * 0.4) * (1.0 - smoothstep(35.0, 110.0, z))   // anime: outlines, few creases
          : max(smoothstep(0.012, 0.05, rel), smoothstep(0.03, 0.09, crease) * 0.75) * (1.0 - smoothstep(60.0, 180.0, z));
        float L = dot(col, vec3(0.2126, 0.7152, 0.0722));
        bool sky = z > 9000.0;
        if (style < 1.5) {                                             // anime: clean painted surfaces, soft cel bands from the light, thin ink
          if (!sky) {
            // the bands follow the light, not the texture: work them out from a blurred copy so grain never breaks them up
            vec3 soft = e;
            for (int i = 0; i < 8; i++) {
              float an = float(i) * 0.7854 + 0.39;
              soft += texture2D(tMap, vUv + vec2(cos(an), sin(an)) * texel * 4.0).rgb;
              soft += texture2D(tMap, vUv + vec2(cos(an), sin(an)) * texel * 9.0).rgb;
            }
            soft /= 17.0;
            col = mix(col, soft, 0.45 + 0.45 * smoothstep(8.0, 45.0, z));        // paint over texture noise, more so far away
            float Ls = dot(soft, vec3(0.2126, 0.7152, 0.0722)), s = Ls * 3.0;
            float band = (floor(s) + smoothstep(0.3, 0.7, fract(s))) / 3.0;
            band = max(band, 0.24);
            col *= mix(1.0, band / max(Ls, 0.03), 0.8);
            col = mix(col, col * vec3(0.8, 0.84, 1.12), clamp(1.0 - band * 1.3, 0.0, 1.0) * 0.7);   // cool, bluish shade
            col += vec3(1.0, 0.94, 0.82) * smoothstep(0.85, 1.0, band) * 0.05;
            float g = dot(col, vec3(0.3333)); col = clamp(mix(vec3(g), col, 1.12), 0.0, 1.0);
          }
          col = mix(col, vec3(0.1, 0.07, 0.2), inkLine * 0.85);
        } else {                                                       // cartoon: flat colour, no texture detail, bold dark lines
          vec3 soft = e;
          for (int i = 0; i < 8; i++) {
            float an = float(i) * 0.7854;
            soft += texture2D(tMap, vUv + vec2(cos(an), sin(an)) * texel * 3.4).rgb;
          }
          soft /= 9.0;
          col = mix(col, soft, 0.45 + 0.5 * smoothstep(8.0, 22.0, z));     // flatten ground and wall texture into clean colour
          float g = dot(col, vec3(0.3333));
          col = clamp(mix(vec3(g), col, 1.2), 0.0, 1.0);
          if (!sky) {                                                    // soft light bands that keep the hue, so no blotchy patches
            float Lb = dot(col, vec3(0.2126, 0.7152, 0.0722)), sb = Lb * 5.0;
            float bb = (floor(sb) + smoothstep(0.3, 0.7, fract(sb))) / 5.0;
            col *= mix(1.0, max(bb, 0.12) / max(Lb, 0.03), 0.5);
          }
          col = mix(col, vec3(0.05, 0.03, 0.04), inkLine);
        }
      }
      float real = style < 0.5 ? 1.0 : 0.0;
      col *= 1.0 - smoothstep(0.12, 0.62, edge) * mix(0.12, 0.34, real);
      col += (fract(sin(dot(gl_FragCoord.xy + fract(time) * 61.7, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.018 * real;
      gl_FragColor = vec4(col, 1.0);
    }`;

  const BLACK = () => { const t = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); t.needsUpdate = true; return t; };

  G.Post = class {
    constructor(renderer) {
      this.renderer = renderer;
      const gl2 = renderer.capabilities.isWebGL2, ext = renderer.extensions;
      this.supported = gl2 && (ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float'));
      this.camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
      g.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
      this.quad = new T.Mesh(g); this.quad.frustumCulled = false;
      this.black = BLACK(); this.targets = null; this.config = null;
      const v2 = () => new T.Vector2(), m4 = () => new T.Matrix4(), v3 = () => new T.Vector3();
      this.m = {
        blur: pass(AO_BLUR, { tMap: null, texel: v2() }),
        down: pass(DOWN, { tMap: null, texel: v2(), threshold: 0 }),
        up: pass(UP, { tMap: null, texel: v2() }, { blending: T.AdditiveBlending, transparent: true }),
        seen: pass(SEEN, { tDepth: null, sun: v2(), spread: v2() }),
        rays: pass(RAYS, { tMap: null, tDepth: null, sun: v2(), aspect: 1 }),
        lum: pass(LUM, { tMap: null, texel: v2() }),
        adapt: pass(ADAPT, { tLum: null, tPrev: null, rate: 0.05 }),
        combine: pass(COMBINE(0), {
          tColor: null, tBloom: null, tRays: null, tAO: null, tSeen: null, tDepth: null, projInv: m4(), sun: v2(), sunColor: new T.Color(), sunView: v3(), tint: new T.Color(),
          aspect: 1, exposure: 1, bloom: 0.6, rays: 0, flare: 0, haze: 0, aoOn: 0, saturation: 1, contrast: 1, fringe: 0.006,
          tAdapt: null, adaptOn: 0, aerial: 0, proj: m4(), viewToWorld: new T.Matrix3(), ssr: 0, wet: 0
        }),
        finish: pass(FINISH, { tMap: null, tDepth: null, projInv: m4(), texel: v2(), sharp: 0.16, rush: 0, time: 0, style: 0, lineW: 1 })
      };
      this.size = v2(); this.tmp = v3(); this.forward = v3(); this.dirty = true;
    }

    configure(config) {
      if (this.config === config) return;
      this.config = config; this.dirty = true;
      if (this.m.ao) { this.m.ao.dispose(); this.m.ao = null; }
      if (config.ao) this.m.ao = pass(AO(config.ao), { tDepth: null, projInv: new T.Matrix4(), size: new T.Vector2(), focal: 1 });
      const steps = config.ssr || 0;
      if (this.ssrSteps !== steps) {                // the reflection loop length is built into the shader
        const old = this.m.combine, fresh = pass(COMBINE(steps), {});
        fresh.uniforms = old.uniforms; old.dispose(); this.m.combine = fresh; this.ssrSteps = steps;
      }
    }
    release() {
      if (!this.targets) return;
      const t = this.targets;
      [t.color, t.final, t.seen, t.ao, t.aoSoft, t.rays, t.lum, t.eyeA, t.eyeB, ...t.bloom].forEach(r => { if (r) { if (r.depthTexture) r.depthTexture.dispose(); r.dispose(); } });
      this.targets = null;
    }
    resize(w, h) {
      if (!this.dirty && this.size.x === w && this.size.y === h) return;
      this.release(); this.size.set(w, h); this.dirty = false;
      const c = this.config, half = T.HalfFloatType;
      const target = (tw, th, type, extra) => new T.WebGLRenderTarget(Math.max(1, tw | 0), Math.max(1, th | 0), Object.assign({ type, depthBuffer: false }, extra));
      const depth = new T.DepthTexture(w, h, T.UnsignedIntType);
      const bloom = [];
      for (let i = 0; i < c.bloom; i++) bloom.push(target(w >> (i + 1), h >> (i + 1), half));
      this.targets = {
        color: target(w, h, half, { depthBuffer: true, depthTexture: depth, samples: c.samples }), depth, bloom,
        final: target(w, h, T.UnsignedByteType), seen: target(1, 1, T.UnsignedByteType),
        ao: c.ao ? target(w / 2, h / 2, T.UnsignedByteType) : null, aoSoft: c.ao ? target(w / 2, h / 2, T.UnsignedByteType) : null,
        rays: c.rays ? target(w / 4, h / 4, half) : null,
        lum: c.adapt ? target(8, 8, half) : null, eyeA: c.adapt ? target(1, 1, half) : null, eyeB: c.adapt ? target(1, 1, half) : null
      };
    }

    draw(material, target) {
      this.quad.material = material;
      this.renderer.setRenderTarget(target);
      this.renderer.render(this.quad, this.camera);
    }

    // look: {exposure, sunDir, sunColor, flare, rays, haze, bloom, threshold, grade, rush, time}
    render(scene, camera, look) {
      const r = this.renderer, c = this.config, m = this.m;
      r.getDrawingBufferSize(this.tmp2 || (this.tmp2 = new T.Vector2()));
      const shrink = Math.min(1, Math.sqrt((G.maxPixels || MAX_PIXELS) / (this.tmp2.x * this.tmp2.y)));
      this.resize(Math.round(this.tmp2.x * shrink), Math.round(this.tmp2.y * shrink));
      const t = this.targets, w = this.size.x, h = this.size.y, aspect = w / h;
      r.setRenderTarget(t.color); r.render(scene, camera);

      // where the sun is on screen, and whether it is in front of us at all
      camera.getWorldDirection(this.forward);
      const ahead = this.forward.dot(look.sunDir);
      this.tmp.copy(look.sunDir).multiplyScalar(900).add(camera.position).project(camera);
      const sx = this.tmp.x * 0.5 + 0.5, sy = this.tmp.y * 0.5 + 0.5;
      const outside = Math.max(0, -sx, sx - 1, -sy, sy - 1);
      const near = ahead > 0.35 ? Math.max(0, 1 - outside * 4) * Math.min(1, (ahead - 0.35) * 4) : 0;

      let aoMap = this.black;
      if (m.ao) {
        const u = m.ao.uniforms;
        u.tDepth.value = t.depth; u.projInv.value.copy(camera.projectionMatrixInverse); u.size.value.set(t.ao.width, t.ao.height); u.focal.value = camera.projectionMatrix.elements[5];
        this.draw(m.ao, t.ao);
        m.blur.uniforms.tMap.value = t.ao.texture; m.blur.uniforms.texel.value.set(1 / t.ao.width, 1 / t.ao.height);
        this.draw(m.blur, t.aoSoft);
        aoMap = t.aoSoft.texture;
      }

      const d = m.down.uniforms;
      let source = t.color.texture, sw = w, sh = h;
      t.bloom.forEach((level, i) => {
        d.tMap.value = source; d.texel.value.set(1 / sw, 1 / sh); d.threshold.value = i ? 0 : look.threshold;
        this.draw(m.down, level);
        source = level.texture; sw = level.width; sh = level.height;
      });
      r.autoClear = false;
      for (let i = t.bloom.length - 2; i >= 0; i--) {
        const small = t.bloom[i + 1];
        m.up.uniforms.tMap.value = small.texture; m.up.uniforms.texel.value.set(1 / small.width, 1 / small.height);
        this.draw(m.up, t.bloom[i]);
      }
      r.autoClear = true;

      const seen = m.seen.uniforms;
      seen.tDepth.value = t.depth; seen.sun.value.set(sx, sy); seen.spread.value.set(0.022 / aspect, 0.022);
      this.draw(m.seen, t.seen);
      let rayMap = this.black;
      if (t.rays && near > 0 && look.rays > 0) {
        const u = m.rays.uniforms;
        u.tMap.value = t.color.texture; u.tDepth.value = t.depth; u.sun.value.set(sx, sy); u.aspect.value = aspect;
        this.draw(m.rays, t.rays);
        rayMap = t.rays.texture;
      }

      let eye = this.black;
      if (t.lum) {
        m.lum.uniforms.tMap.value = t.color.texture; m.lum.uniforms.texel.value.set(1 / 8, 1 / 8);
        this.draw(m.lum, t.lum);
        const now = performance.now(), dt = Math.min(0.25, ((now - (this.lastT || now)) / 1000)); this.lastT = now;
        const a = m.adapt.uniforms; a.tLum.value = t.lum.texture; a.tPrev.value = t.eyeA.texture; a.rate.value = 1 - Math.exp(-dt * 1.6);
        this.draw(m.adapt, t.eyeB);
        [t.eyeA, t.eyeB] = [t.eyeB, t.eyeA]; eye = t.eyeA.texture;
      }
      const u = m.combine.uniforms, grade = look.grade;
      u.tAdapt.value = eye; u.adaptOn.value = t.lum ? 1 : 0; u.aerial.value = c.aerial || 0;
      u.proj.value.copy(camera.projectionMatrix); u.viewToWorld.value.setFromMatrix4(camera.matrixWorld); u.ssr.value = c.ssr ? (look.ssr === undefined ? 1 : look.ssr) : 0; u.wet.value = look.wet ? 1 : 0;
      u.tColor.value = t.color.texture; u.tBloom.value = t.bloom[0].texture; u.tRays.value = rayMap; u.tAO.value = aoMap; u.tSeen.value = t.seen.texture; u.tDepth.value = t.depth;
      u.projInv.value.copy(camera.projectionMatrixInverse); u.sun.value.set(sx, sy); u.aspect.value = aspect;
      u.sunColor.value.copy(look.sunColor); u.sunView.value.copy(look.sunDir).transformDirection(camera.matrixWorldInverse);
      u.exposure.value = look.exposure; u.bloom.value = look.bloom / t.bloom.length * 2.2 * (c.bloomMul || 1);
      u.rays.value = look.rays * near; u.flare.value = look.flare * near; u.haze.value = look.haze; u.aoOn.value = m.ao ? 1 : 0;
      u.saturation.value = grade.saturation * (c.sat || 1); u.contrast.value = grade.contrast; u.tint.value.set(grade.tint).convertLinearToSRGB();
      this.draw(m.combine, t.final);

      const f = m.finish.uniforms;
      f.tMap.value = t.final.texture; f.tDepth.value = t.depth; f.projInv.value.copy(camera.projectionMatrixInverse); f.texel.value.set(1 / w, 1 / h); f.rush.value = look.rush || 0; f.time.value = look.time || 0;
      f.style.value = c.style || 0; f.sharp.value = c.sharp === undefined ? 0.16 : c.sharp; f.lineW.value = (c.line || 1) * Math.max(0.8, h / 760);
      this.draw(m.finish, null);
    }
  };
})(globalThis.G);
