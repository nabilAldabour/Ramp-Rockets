// Lets the game open without a connection once it has been loaded, using sw.js.
// Claude's artifact pages manage their own loading, so nothing is registered there.
(function () {
  if (!('serviceWorker' in navigator) || window.claude) return;
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  if (location.protocol !== 'https:' && !local) return;
  window.addEventListener('load', () => {
    try { navigator.serviceWorker.register('sw.js').catch(() => {}); } catch (e) { /* not allowed here */ }
  });
})();
