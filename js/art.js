// Interface artwork: icons, level scenery, star ratings and the distance tape.
(function (G) {
  const A = G.Art = {};

  // ---------- icons (24 x 24, drawn with the current text colour) ----------
  const line = d => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>`;
  const ICONS = {
    engine: line('M4 10h3l2-3h7v3h3v-1h2v9h-2v-2h-2l-3 3H9l-2-3H4zM2 11v6M10 4h5M12.500 4v3'),
    turbo: '<path fill="currentColor" d="M13.500 2L5 13.500h5.500L9.500 22 19 9.500h-6z"/>',
    wheels: line('M12 3a9 9 0 100 18 9 9 0 000-18zM12 9.5a2.500 2.500 0 100 5 2.500 2.500 0 000-5zM12 3v6.500M12 14.500V21M3 12h6.500M14.500 12H21'),
    suspension: line('M12 2v3M7 6.500l10 2.500-10 3 10 3-10 3M12 19v3M8 2h8M8 22h8'),
    weight: line('M9 8a3 3 0 116 0M6 8h12l3 13H3zM9 15h6'),
    air: line('M2 8h11a3 3 0 10-3-3M2 12.500h17a3 3 0 11-3 3M2 17h8a2.500 2.500 0 11-2.500 2.500'),
    cars: line('M3 16v-4l2.500-1L8 6.500h8l2.500 4.500 2.500 1v4h-2M3 16h2M9 16h6M7 14.500a2 2 0 100 4 2 2 0 000-4zM17 14.500a2 2 0 100 4 2 2 0 000-4z'),
    upgrades: line('M12 20V8M6 13l6-6 6 6M6 7.500l6-6 6 6'),
    style: line('M2 7h20l-2 4H4zM7 11l-1 8M17 11l1 8M4 19h16'),
    paint: line('M12 3s7 7.500 7 12a7 7 0 01-14 0c0-4.500 7-12 7-12zM9 15.500a3 3 0 003 3'),
    lock: line('M6 11h12v9.500H6zM8.500 11V8a3.500 3.500 0 017 0v3M12 15v2'),
    next: line('M9 5l7 7-7 7'),
    back: line('M15 5l-7 7 7 7'),
    garage: line('M3 21V9l9-5.500L21 9v12M7 21v-8h10v8M7 17h10')
  };
  A.icon = name => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ''}</svg>`;

  // ---------- star rating: reach the goal, then 15% and 30% beyond it ----------
  A.STAR_AT = [1, 1.15, 1.3];
  A.starTarget = (goal, i) => Math.ceil(goal * A.STAR_AT[i] - 1e-6);
  A.starCount = (best, goal) => A.STAR_AT.filter((k, i) => best >= A.starTarget(goal, i)).length;
  const STAR = 'M12 1.800l3 6.600 7.200.800-5.400 4.800 1.500 7.100L12 17.500l-6.300 3.600 1.500-7.100L1.800 9.200 9 8.400z';
  A.star = on => `<svg class="star${on ? ' on' : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="${STAR}"/></svg>`;
  A.stars = n => `<span class="stars" role="img" aria-label="${n} of 3 stars">${[0, 1, 2].map(i => A.star(i < n)).join('')}</span>`;

  // ---------- distance tape ----------
  // The full length is a little past the third star, so every marker stays on screen.
  A.scale = goal => goal * 1.38;
  A.at = (m, goal) => Math.max(0, Math.min(100, m / A.scale(goal) * 100));
  A.tape = (value, goal, best) => {
    const notches = [0, 1, 2].map(i => {
      const m = A.starTarget(goal, i);
      return `<s class="${(best === undefined ? value : Math.max(value, best)) >= m ? 'hit' : ''}${i ? '' : ' goal'}" style="left:${A.at(m, goal)}%"></s>`;
    }).join('');
    return `<span class="tape" aria-hidden="true"><i style="width:${A.at(value, goal)}%"></i>${notches}</span>`;
  };

  // ---------- level scenery ----------
  const path = (d, fill, o) => `<path d="${d}" fill="${fill}"${o ? ` opacity="${o}"` : ''}/>`;
  const circle = (x, y, r, fill, o) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"${o ? ` opacity="${o}"` : ''}/>`;
  const rect = (x, y, w, h, fill, o) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"${o ? ` opacity="${o}"` : ''}/>`;
  const many = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
  const SCENES = {
    stadium: { sky: ['#123a7a', '#59b4f2'], draw: () =>
      path('M0 78Q160 40 320 78V120H0Z', '#1d3563') + path('M0 90Q160 62 320 90V120H0Z', '#2c4a84') +
      many(46, i => circle(5 + i * 7, 86 - Math.sin(i / 45 * Math.PI) * 17 + (i % 3) * 3, 1.3, ['#ffd23f', '#ff6a6a', '#ffffff'][i % 3], 0.8)) +
      [34, 150, 278].map(x => rect(x, 20, 3, 62, '#c9d8ee') + rect(x - 11, 11, 25, 12, '#eef6ff') + circle(x + 1.5, 17, 20, '#ffffff', 0.12)).join('') +
      path('M0 100Q160 88 320 100V120H0Z', '#3f9d34') + path('M0 111H320V120H0Z', '#2f7f28') },
    desert: { sky: ['#b8355f', '#ffb454'], draw: () =>
      circle(210, 52, 30, '#ffe7a3') +
      path('M0 80L26 80 34 52 70 52 80 80 130 82 142 66 168 66 176 82 320 78V120H0Z', '#8a3552', 0.75) +
      path('M0 96Q70 70 150 94T320 86V120H0Z', '#c86a3c') + path('M0 110Q100 90 190 108T320 104V120H0Z', '#e29a52') +
      [[28, 70], [292, 62]].map(([x, y]) => path(`M${x} ${y}h7v40h-7zM${x - 9} ${y + 8}h5v10h6v5h-11zM${x + 16} ${y + 3}h-5v15h-6v5h11z`, '#41203a')).join('') },
    mountains: { sky: ['#1d4f8f', '#b9e0ff'], draw: () =>
      path('M0 96L62 30 100 70 158 14 226 82 266 44 320 92V120H0Z', '#4b6f9e') +
      path('M47 46L62 30 77 46 68 43 61 51 55 43ZM139 35L158 14 178 35 167 32 159 43 150 32ZM253 58L266 44 280 57 271 55 265 62Z', '#fff') +
      path('M0 100Q90 82 170 101T320 96V120H0Z', '#e8f3ff') +
      many(9, i => { const x = [8, 24, 42, 120, 136, 232, 280, 296, 312][i], y = 86 + (i % 3) * 5; return path(`M${x} ${y - 20}l9 22h-18z`, '#1f4b55'); }) },
    city: { sky: ['#1c1147', '#e8648a'], draw: () =>
      circle(70, 48, 20, '#ffc2a8', 0.8) +
      many(15, i => { const h = 26 + ((i * 37) % 50); return rect(i * 22 - 4, 104 - h, 18, h, '#46245f'); }) +
      many(11, i => { const h = 18 + ((i * 53) % 58), x = i * 31 - 6; return rect(x, 112 - h, 23, h, '#170f33') +
        many(10, j => (j * 7 + i * 3) % 4 ? '' : rect(x + 4 + (j % 2) * 10, 117 - h + Math.floor(j / 2) * 9, 5, 4, j % 3 ? '#ffd76a' : '#4fe6ff')); }) +
      rect(0, 108, 320, 12, '#0c0a1d') + many(8, i => rect(i * 42 + 8, 113, 20, 2, '#ffd23f', 0.8)) },
    industrial: { sky: ['#2b2f3a', '#d99b58'], draw: () =>
      [[44, 34], [70, 50], [250, 26]].map(([x, y]) => circle(x + 10, y - 12, 13, '#efe3d5', 0.35) + circle(x + 25, y - 20, 17, '#efe3d5', 0.25) +
        path(`M${x} ${y}h11l3 78h-17z`, '#33303a') + rect(x, y + 8, 12, 6, '#d24b32')).join('') +
      path('M96 112V72l26 16V72l26 16V72l26 16V60h44v52Z', '#4a4048') + many(6, i => rect(104 + i * 19, 96, 8, 7, '#ffce6e')) +
      circle(292, 92, 22, '#5a4d52') + rect(270, 92, 44, 22, '#5a4d52') + rect(0, 106, 320, 14, '#25222a') +
      many(20, i => path(`M${i * 17} 106l8 0-8 8z`, '#f2b233', 0.85)) },
    jungle: { sky: ['#0f4d4a', '#c8ee9a'], draw: () =>
      path('M104 108V92h12V76h12V60h13V46h38v14h13v16h12v16h12v16Z', '#6d7550') + rect(153, 46, 14, 62, '#4d5539') +
      path('M0 98Q50 66 96 98T200 96 320 80V120H0Z', '#1f6b3a') +
      [[28, 52, 1], [292, 40, -1], [252, 70, 1]].map(([x, y, f]) => path(`M${x} ${y}q${9 * f} 30 ${2 * f} 62h${6 * f}q${5 * f} -34 ${-2 * f} -62z`, '#16311f') +
        path(`M${x + 2} ${y}q-18-14-30 2 16-6 30 3zM${x + 2} ${y}q16-18 32-4-18-3-32 9zM${x + 2} ${y}q-6-20-22-18 14 5 19 20zM${x + 2} ${y}q12 0 20 20-14-12-23-13z`, '#12452a')).join('') +
      path('M0 110Q80 94 160 110T320 106V120H0Z', '#0d3a25') },
    volcano: { sky: ['#1a0a14', '#c2321c'], draw: () =>
      circle(166, 30, 40, '#ff7a1f', 0.28) + circle(140, 18, 20, '#3a2430', 0.9) + circle(172, 10, 26, '#2b1a24', 0.9) +
      path('M70 110L142 38h46l74 72Z', '#2a1620') + path('M142 38h46l-6 9-9-4-6 22-8-17-6 36-4-38z', '#ffb020') +
      path('M0 100L40 76 80 108 130 92 190 112 260 82 320 102V120H0Z', '#180c12') +
      path('M10 116Q70 104 120 115T250 112 320 114V120H10Z', '#ff5a14') +
      many(14, i => circle(20 + (i * 71) % 290, 20 + (i * 29) % 60, 1.4, '#ffcf5a', 0.9)) },
    boss: { sky: ['#0d0620', '#b0153c'], draw: () =>
      [[44, 26, '#35e0ff'], [270, 34, '#ffd23f'], [238, 16, '#ff4d9a']].map(([x, y, c]) => many(10, i => { const a = i / 10 * 6.283; return path(`M${x + Math.cos(a) * 6} ${y + Math.sin(a) * 6}L${x + Math.cos(a) * 15} ${y + Math.sin(a) * 15}`, 'none') + circle(x + Math.cos(a) * 13, y + Math.sin(a) * 13, 1.6, c); })).join('') +
      path('M0 92Q160 68 320 92V120H0Z', '#24103a') +
      path('M118 112V76h16v36ZM190 112V76h16v36ZM110 76V44l16-10h72l16 10v32l-18-6H128ZM148 34V16l8 6h12l8-6v18Z', '#3d4166') +
      path('M92 52h22v30H92ZM210 52h22v30h-22Z', '#55598a') + rect(152, 24, 7, 4, '#ffd23f') + rect(165, 24, 7, 4, '#ffd23f') +
      circle(162, 52, 9, '#ffd23f') + circle(162, 52, 18, '#ff2f55', 0.35) + path('M110 66h104v5H110Z', '#ff2f55') +
      path('M0 108Q160 96 320 108V120H0Z', '#150a24') + many(11, i => rect(i * 30 + 6, 111, 14, 2, '#ff2f55', 0.9)) },
    arctic: { sky: ['#4f86d0', '#d8ecff'], draw: () =>
      path('M0 80L50 40 90 72 150 30 210 70 270 44 320 76V120H0Z', '#9fb6d0') + path('M150 30l-14 18 10-4 6 10 6-12 10 6z', '#fff') +
      path('M0 96Q160 84 320 96V120H0Z', '#e8f4ff') + path('M20 110l20-12 18 12zM230 112l26-14 20 14z', '#a8d8f0') +
      many(8, i => rect(14 + i * 40, 104 + (i % 3) * 4, 16, 2, '#cfe8f8', 0.8)) },
    coast: { sky: ['#6a8ca8', '#c8d8e4'], draw: () =>
      path('M0 74Q160 62 320 74V120H0Z', '#1b7a90') + path('M0 100Q160 90 320 100V120H0Z', '#e0c898') +
      path('M246 100V40h18v60Z', '#f4f4f0') + path('M246 56h18v8h-18zM246 76h18v8h-18z', '#d03a28') + rect(244, 34, 22, 6, '#2a2e36') + circle(255, 30, 5, '#fff0b8') +
      path('M60 98l20-30 4 30zM88 98l4-20 14 20z', '#fff') + path('M120 104q4-26 26-30-14 6-14 30z', '#4c9c48') },
    crystal: { sky: ['#2a1450', '#c06ad0'], draw: () =>
      path('M0 92L40 56 90 90 150 44 210 88 270 52 320 90V120H0Z', '#4a2a68') +
      [[60, 100, 14, 36, '#35e0ff'], [120, 104, 10, 28, '#ff4fe0'], [200, 100, 16, 42, '#b35cff'], [262, 106, 10, 26, '#35e0ff']].map(([x, y, w, h, c]) => path(`M${x - w / 2} ${y}L${x} ${y - h}L${x + w / 2} ${y}Z`, c)).join('') +
      path('M0 108Q160 96 320 108V120H0Z', '#2a1840') },
    moon: { sky: ['#01030c', '#1d2a55'], draw: () =>
      many(60, i => circle((i * 97) % 320, (i * 41) % 90, i % 7 ? 0.8 : 1.5, '#fff', 0.8)) +
      circle(62, 40, 24, '#2f7fe0') + path('M47 30q12-9 22 0 2 8-8 9-3 9-10 5zM66 52q11-6 16-2-5 11-14 12z', '#58c07a') + circle(70, 35, 24, '#01030c', 0.35) +
      path('M0 90Q70 70 150 88T320 76V120H0Z', '#6d7385') + path('M0 106Q110 88 210 104T320 98V120H0Z', '#9aa0b0') +
      [[48, 108, 16], [150, 112, 9], [262, 106, 22]].map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r / 3.4}" fill="#6a6f80"/>`).join('') }
  };
  let uid = 0;
  A.scene = theme => {
    const s = SCENES[theme] || SCENES[(G.THEME_BASE || {})[theme]] || SCENES.stadium, id = 'sky' + (uid++);
    return `<svg class="scene" viewBox="0 0 320 120" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s.sky[0]}"/><stop offset="1" stop-color="${s.sky[1]}"/></linearGradient></defs>
      <rect width="320" height="120" fill="url(#${id})"/>${s.draw()}</svg>`;
  };
})(globalThis.G);
