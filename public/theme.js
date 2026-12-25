// Runs before the first paint so a page never flashes the wrong appearance.
(function () {
  var saved;
  try {
    saved = localStorage.getItem('runly-theme');
  } catch {
    /* Storage can be blocked. Follow the system instead. */
  }
  var night = saved ? saved === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  var today = new Date();
  // December, and until the decorations come down on January 6.
  if (today.getMonth() === 11 || (today.getMonth() === 0 && today.getDate() < 7))
    document.documentElement.dataset.season = 'christmas';
  document.documentElement.dataset.theme = night ? 'dark' : 'light';
})();
