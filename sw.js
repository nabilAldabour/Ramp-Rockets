// Offline play. Written by a build script; the version changes whenever any file does.
const CACHE = 'ramp-rockets-9b247ebdbc11';
const ART = 'ramp-rockets-art-63603b83afac';
const FILES = [
 "fonts/fonts.css",
 "fonts/saira-latin-ext-wdth-italic.woff2",
 "fonts/saira-latin-ext-wdth-normal.woff2",
 "fonts/saira-latin-wdth-italic.woff2",
 "fonts/saira-latin-wdth-normal.woff2",
 "icons/apple-touch-icon.png",
 "icons/icon-192.png",
 "icons/icon-512.png",
 "icons/icon-maskable-512.png",
 "index.html",
 "js/achievements.js",
 "js/art.js",
 "js/audio.js",
 "js/board.js",
 "js/career.js",
 "js/carmodels.js",
 "js/cars1.js",
 "js/cars2.js",
 "js/cars3.js",
 "js/cars4.js",
 "js/cars5.js",
 "js/cityfun.js",
 "js/config.js",
 "js/damage.js",
 "js/dohadata.js",
 "js/dohalandmarks.js",
 "js/dohaplaces.js",
 "js/dohatraffic.js",
 "js/dohaworld.js",
 "js/effects.js",
 "js/enginesynth.js",
 "js/fullscreen.js",
 "js/game.js",
 "js/gamepad.js",
 "js/ghost.js",
 "js/ghostview.js",
 "js/haptics.js",
 "js/install.js",
 "js/land.js",
 "js/lapghost.js",
 "js/levels.js",
 "js/loft.js",
 "js/missions.js",
 "js/models.js",
 "js/music.js",
 "js/offline.js",
 "js/parts.js",
 "js/photo.js",
 "js/physics.js",
 "js/platform.js",
 "js/post.js",
 "js/race.js",
 "js/racechutes.js",
 "js/raceitems.js",
 "js/racekart.js",
 "js/racescenery.js",
 "js/racetrack.js",
 "js/racetracks.js",
 "js/raceui.js",
 "js/replay.js",
 "js/sky.js",
 "js/skydata.js",
 "js/surfaces.js",
 "js/textures.js",
 "js/themes.js",
 "js/themes2.js",
 "js/themes3.js",
 "js/thumbs.js",
 "js/tilt.js",
 "js/traffic.js",
 "js/tuning.js",
 "js/tutorial.js",
 "js/ui.js",
 "js/vehicle.js",
 "js/world.js",
 "js/world2.js",
 "lib/three.min.js",
 "manifest.webmanifest",
 "style.css",
 "thumb.jpg"
];
const LAZY = /\/assets\//;

self.addEventListener('install', e => {
  // 'reload' skips the browser's own cache, so a new version never keeps an old file
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('ramp-rockets-') && k !== CACHE && k !== ART).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  // the leaderboard always goes to the network
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/api/')) return;
  if (url.pathname.includes('/assets/')) {
    e.respondWith(caches.open(ART).then(async c => {
      const kept = await c.match(e.request, { ignoreSearch: true });
      if (kept) return kept;
      const got = await fetch(e.request);
      if (got.ok) c.put(e.request, got.clone());
      return got;
    }));
    return;
  }
  e.respondWith(caches.open(CACHE).then(async c => {
    const kept = await c.match(e.request.mode === 'navigate' ? 'index.html' : e.request, { ignoreSearch: true });
    if (kept) return kept;
    const got = await fetch(e.request);
    if (got.ok && LAZY.test(url.pathname)) c.put(e.request, got.clone());
    return got;
  }));
});
