// How the photographed surfaces are laid on the world: the ground (never visibly tiling, with a second
// material breaking through in patches, painted markings and rain puddles) and rocks and walls, which get
// the photo from three sides so it never stretches.
(function (G) {
  const T = THREE, X = () => G.Textures;
  const L = G.Land = { blend: true };

  const swap = (shader, chunk, code) => { shader.fragmentShader = shader.fragmentShader.replace(`#include <${chunk}>`, code); };

  const HEAD = `uniform sampler2D broad; uniform float tile, macro, matte; varying vec2 vLand;
    #ifdef LAYER
    uniform sampler2D layerMap, layerNormal, layerRough; uniform vec3 layerTint; uniform vec4 layerAt; uniform float layerTile;
    #ifdef LAYER_GLOW
    uniform sampler2D layerGlow; uniform float glowPower;
    #endif
    #endif
    float stripeAt(float d, float half_) { float w = fwidth(d); return 1.0 - smoothstep(half_ - w, half_ + w, abs(d)); }
`;

  // everything is worked out where the colour is read, then reused for gloss, relief and shading
  const COLOUR = `
    vec2 gu = vec2(vLand.x, -vLand.y) / tile;
    #ifdef LAND_BLEND
      // two shifted copies of the photo, swapped back and forth by slow noise, so no repeat shows
      vec2 gdx = dFdx(gu), gdy = dFdy(gu);
      float pick = texture2D(broad, vLand * 0.031).g * 7.0 + texture2D(broad, vLand * 0.009).r * 5.0, nth = floor(pick);
      vec2 offA = sin(vec2(3.0, 7.0) * nth), offB = sin(vec2(3.0, 7.0) * (nth + 1.0));
      float swapAB = smoothstep(0.25, 0.75, fract(pick));
      #define LAND(t) mix(textureGrad(t, gu + offA, gdx, gdy), textureGrad(t, gu + offB, gdx, gdy), swapAB)
    #else
      #define LAND(t) texture2D(t, gu)
    #endif
    #ifdef LAND_BLEND
      // only the colour is blended; relief and gloss take the first copy (four picture reads instead of six)
      vec3 photo = LAND(map).rgb, relief = textureGrad(normalMap, gu + offA, gdx, gdy).xyz, orm = textureGrad(roughnessMap, gu + offA, gdx, gdy).rgb;
    #else
      vec3 photo = LAND(map).rgb, relief = LAND(normalMap).xyz, orm = LAND(roughnessMap).rgb;
    #endif
    vec3 shineOut = vec3(0.0);
    float paint = 0.0, pool = 0.0;
    diffuseColor.rgb *= photo;
    #ifdef LAYER
      float seek = texture2D(broad, vLand * layerAt.x + 0.37).r * 0.7 + texture2D(broad, vLand * layerAt.x * 4.7).g * 0.3;
      float cover = smoothstep(layerAt.y, layerAt.z, seek) * smoothstep(layerAt.w, layerAt.w + 10.0, abs(vLand.x));
      vec2 lu = vec2(vLand.x, -vLand.y) / layerTile, ldx = dFdx(lu), ldy = dFdy(lu);
      // the second material is only read where it shows
      if (cover > 0.002) {
        vec3 over = textureGrad(layerMap, lu, ldx, ldy).rgb;
        cover = clamp(cover * 1.5 - 0.25 + (dot(over, vec3(1.6)) - 0.25) * cover * (1.0 - cover), 0.0, 1.0);   // ragged edges
        diffuseColor.rgb = mix(diffuseColor.rgb, over * layerTint, cover);
        orm = mix(orm, textureGrad(layerRough, lu, ldx, ldy).rgb, cover);
        relief = mix(relief, textureGrad(layerNormal, lu, ldx, ldy).xyz, cover);
        #ifdef LAYER_GLOW
          shineOut += textureGrad(layerGlow, lu, ldx, ldy).rgb * cover * glowPower * (0.55 + 0.9 * texture2D(broad, vLand * 0.047).g);
        #endif
      } else cover = 0.0;
    #endif
    diffuseColor.rgb *= 1.0 + macro * (texture2D(broad, vLand * 0.0046).r + 0.45 * texture2D(broad, vLand * 0.019).g - 0.72);
    #ifdef STRIPES
      float turn = vLand.y / 18.0, soft = fwidth(turn);
      float band = smoothstep(0.0, soft, fract(turn)) - smoothstep(0.5, 0.5 + soft, fract(turn));
      diffuseColor.rgb *= 0.84 + 0.32 * mix(band, 0.5, clamp(soft * 2.0, 0.0, 1.0));
    #endif
    #ifdef LANES
      float edge = stripeAt(abs(vLand.x) - 12.6, 0.14);
      float dash = stripeAt(abs(vLand.x) - 6.4, 0.11) * step(fract(vLand.y / 9.0), 0.45);
      float wear = clamp(0.35 + 2.2 * orm.g * texture2D(broad, vLand * 0.19).g, 0.0, 1.0);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.42, 0.05), edge * wear);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.55, 0.5), dash * wear);
      paint = max(edge, dash) * wear;
    #endif
    #if defined( SEAMS ) || defined( GRID )
      vec2 cell = abs(fract(vLand / SLAB + 0.5) - 0.5) * SLAB;
      float seam = max(stripeAt(cell.x, 0.05), stripeAt(cell.y, 0.05));
      #ifdef SEAMS
        diffuseColor.rgb *= 1.0 - 0.6 * seam;
      #else
        shineOut += vec3(1.0, 0.03, 0.09) * seam * 1.4 * smoothstep(0.35, 0.65, texture2D(broad, vLand * 0.006).r);
      #endif
    #endif
    #ifdef WET
      pool = smoothstep(0.57, 0.66, texture2D(broad, vLand * 0.019 + 0.61).r * 0.68 + texture2D(broad, vLand * 0.083).g * 0.32);
      diffuseColor.rgb *= mix(0.6, 0.42, pool);
    #endif
`;

  // a colour given as '#rrggbb' or as three multipliers
  const colour = c => Array.isArray(c) ? new T.Color().setRGB(c[0], c[1], c[2]) : new T.Color(c === undefined ? 0xffffff : c);
  // the colour a photo set shows once tinted, for plain things that should match the ground
  L.tone = (set, tint) => new T.Color(G.Textures.sets[set]).multiply(colour(tint));

  // spec: { set, size, tint, macro, layer: {set, size, tint, scale, from, to, near, glow}, stripes, lanes, seams, grid }
  L.ground = function (spec, wet) {
    const tx = X(), size = spec.size, repeat = t => { t.repeat.set(960 / size, 1600 / size); return t; };
    const rough = repeat(tx.gloss(spec.set));
    const mat = new T.MeshStandardMaterial({
      color: colour(spec.tint), roughness: spec.rough || 1, metalness: 0,
      map: repeat(tx.colour(spec.set)), normalMap: repeat(tx.relief(spec.set)), roughnessMap: rough, aoMap: rough
    });
    mat.normalScale.set(spec.bumpy || 1, spec.bumpy || 1);
    if (wet) mat.envMapIntensity = 0.7;
    const uniforms = { broad: { value: G.Surfaces.clouds() }, tile: { value: size }, macro: { value: spec.macro === undefined ? 0.55 : spec.macro },
      matte: { value: spec.matte === undefined ? 0.62 : spec.matte } };
    const defines = mat.defines;
    if (L.blend) defines.LAND_BLEND = '';
    const over = spec.layer;
    if (over) {
      defines.LAYER = '';
      Object.assign(uniforms, {
        layerMap: { value: tx.colour(over.set) }, layerNormal: { value: tx.relief(over.set) }, layerRough: { value: tx.gloss(over.set) },
        layerTint: { value: colour(over.tint) }, layerTile: { value: over.size },
        layerAt: { value: new T.Vector4(over.scale, over.from, over.to, over.near === undefined ? -20 : over.near) }
      });
      if (over.glow) { defines.LAYER_GLOW = ''; uniforms.layerGlow = { value: tx.glow(over.set) }; uniforms.glowPower = { value: over.glow }; }
    }
    if (spec.stripes) defines.STRIPES = '';
    if (spec.lanes) defines.LANES = '';
    if (spec.seams) { defines.SEAMS = ''; defines.SLAB = spec.seams.toFixed(1); }
    if (spec.grid) { defines.GRID = ''; defines.SLAB = spec.grid.toFixed(1); }
    if (wet) defines.WET = '';
    mat.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = 'varying vec2 vLand;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLand = (modelMatrix * vec4(transformed, 1.0)).xz;');
      shader.fragmentShader = HEAD + shader.fragmentShader;
      swap(shader, 'map_fragment', COLOUR);
      swap(shader, 'roughnessmap_fragment', `float roughnessFactor = max(roughness * orm.g, matte);
        roughnessFactor = mix(roughnessFactor, 0.55, paint);
        #ifdef WET
          roughnessFactor = mix(roughnessFactor * 0.6, 0.05, pool);
        #endif`);
      swap(shader, 'normal_fragment_maps', `vec3 mapN = relief * 2.0 - 1.0;
        mapN.xy *= normalScale * (1.0 - pool);
        normal = normalize(tbn * mapN);`);
      swap(shader, 'emissivemap_fragment', 'totalEmissiveRadiance += shineOut;');
      swap(shader, 'aomap_fragment', T.ShaderChunk.aomap_fragment.replace('texture2D( aoMap, vAoMapUv )', 'vec4(orm, 1.0)'));
    };
    mat.customProgramCacheKey = () => 'land';
    return mat;
  };

  // The launch ramp: worn asphalt with the rubber and lane paint of the sheet laid over it once across.
  L.road = function (sheet, wet) {
    const tx = X(), tile = t => { t.repeat.set(2, 2.5); return t; };
    const rough = tile(tx.gloss('ramp'));
    const mat = new T.MeshStandardMaterial({
      color: new T.Color().setScalar(wet ? 0.28 : 0.4), roughness: 1, metalness: 0, side: T.DoubleSide,
      map: tile(tx.colour('ramp')), normalMap: tile(tx.relief('ramp')), roughnessMap: rough, aoMap: rough
    });
    if (wet) mat.envMapIntensity = 0.55;
    mat.defines.ROAD = '';
    if (wet) mat.defines.WET = '';
    mat.onBeforeCompile = shader => {
      shader.uniforms.sheet = { value: sheet };
      shader.fragmentShader = 'uniform sampler2D sheet;\n' + shader.fragmentShader;
      swap(shader, 'map_fragment', `#include <map_fragment>
        vec4 laid = texture2D(sheet, vMapUv / vec2(2.0, 2.5));
        diffuseColor.rgb = mix(diffuseColor.rgb, laid.rgb, laid.a);`);
      swap(shader, 'roughnessmap_fragment', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.5, laid.r * laid.a);
        #ifdef WET
          roughnessFactor *= 0.55;
        #endif`);
    };
    mat.customProgramCacheKey = () => 'road';
    return mat;
  };

  // Lays a photo set over a plain or vertex-coloured material from three sides, measured in metres.
  // The material keeps its own colour; the photo adds the grain, cracks and relief.
  //   strength: how strongly the photo's light and dark shows   keep: leave pale parts (snow) smooth
  //   local: the picture moves with the object (for things that fly or sway)
  L.wrap = function (mat, set, size, opt) {
    const o = opt || {}, tx = X(), local = !!o.local, bent = !local && L.blend;
    const uniforms = {
      triMap: { value: tx.colour(set) }, triMean: { value: new T.Color(tx.sets[set]) }, triSize: { value: size },
      triStrength: { value: o.strength === undefined ? 1 : o.strength }, triKeep: { value: o.keep || 0 }
    };
    if (bent) uniforms.triNormal = { value: tx.relief(set) };
    mat.defines = Object.assign({}, mat.defines);
    if (local) mat.defines.TRI_LOCAL = '';
    if (bent) mat.defines.TRI_RELIEF = '';
    mat.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms);
      const share = 'varying vec3 vTri;\n#ifdef TRI_LOCAL\nvarying vec3 vTriN;\n#endif\n';
      shader.vertexShader = share + shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        vec4 tri = vec4(transformed, 1.0);
        #ifdef TRI_LOCAL
          vTriN = objectNormal;
        #else
          #ifdef USE_INSTANCING
            tri = instanceMatrix * tri;
          #endif
          tri = modelMatrix * tri;
        #endif
        vTri = tri.xyz;`);
      shader.fragmentShader = share + `uniform sampler2D triMap, triNormal; uniform vec3 triMean; uniform float triSize, triStrength, triKeep;\n` + shader.fragmentShader;
      swap(shader, 'normal_fragment_maps', `#include <normal_fragment_maps>
        {
          #ifdef TRI_LOCAL
            vec3 face = normalize(vTriN);
          #else
            vec3 face = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
          #endif
          vec3 w = pow(abs(face), vec3(5.0)); w /= w.x + w.y + w.z;
          vec3 at = vTri / triSize;
          vec3 c = texture2D(triMap, at.zy).rgb * w.x + texture2D(triMap, at.xz).rgb * w.y + texture2D(triMap, at.xy).rgb * w.z;
          float much = triStrength * (1.0 - triKeep * smoothstep(0.4, 0.75, dot(diffuseColor.rgb, vec3(0.333))));
          diffuseColor.rgb *= mix(vec3(1.0), min(c / max(triMean, vec3(0.004)), vec3(2.6)), much);
          #ifdef TRI_RELIEF
            vec3 nx = texture2D(triNormal, at.zy).xyz * 2.0 - 1.0, ny = texture2D(triNormal, at.xz).xyz * 2.0 - 1.0, nz = texture2D(triNormal, at.xy).xyz * 2.0 - 1.0;
            nx = vec3(nx.xy + face.zy, face.x); ny = vec3(ny.xy + face.xz, face.y); nz = vec3(nz.xy + face.xy, face.z);
            vec3 tilted = normalize(nx.zyx * w.x + ny.xzy * w.y + nz.xyz * w.z);
            normal = normalize((viewMatrix * vec4(tilted, 0.0)).xyz);
          #endif
        }`);
    };
    mat.customProgramCacheKey = () => 'wrap';
    return mat;
  };
})(globalThis.G);
