// Car bodies, set 5: newer Lap garage cars built on the set-3 bodies with their own proportions and kit.
// Each body is built for a geometry stretched the other way, then the whole body is scaled, so the wheel arches
// land exactly over the car's own wheels.
(function (G) {
  const K = G.CarKit;
  function variant(base, scale, after) {
    return (b, m, g) => {
      const [sx, sy, sz] = scale, g2 = Object.assign({}, g, { ws: g.ws / sz, track: g.track / sx, wy: g.wy / sy, r: g.r / sy });
      const at = K.STYLES[base](b, m, g2);
      b.scale.set(sx, sy, sz);
      if (after) after(b, m, at);
      return at;
    };
  }
  // Tempo R4: rally hatch, taller and wider than the Corvo, vented bonnet and a sponsor livery
  K.STYLES.tempo = variant('kite', [1.05, 1.05, 1.02], (b, m, at) => { at.stockHood = 'vents'; at.stockWing = at.stockWing || 'lip'; at.stockDecal = 'sponsor'; });
  // Mirage RS: wide-body track coupe, longer and lower than the Sable, with a big wing
  K.STYLES.mirage = variant('sable', [1.05, 0.93, 1.06], (b, m, at) => { at.stockWing = 'gt'; at.stockDecal = 'swoosh'; });
  // Ronin GT-R: muscular super saloon, wider and lower than the Arden, GT wing and vented bonnet
  K.STYLES.ronin = variant('arden', [1.05, 0.95, 1.0], (b, m, at) => { at.stockWing = 'gt'; at.stockHood = 'vents'; });
})(globalThis.G);
