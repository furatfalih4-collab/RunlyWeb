// Runs before the first paint so a page never flashes the wrong appearance.
(function () {
  var saved;
  try {
    saved = localStorage.getItem('runly-theme');
  } catch (error) {
    /* Storage can be blocked. Follow the system instead. */
  }
  var night = saved ? saved === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.dataset.theme = night ? 'dark' : 'light';
})();
