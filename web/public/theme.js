// Runs before the first paint, so the page never flashes in the other theme. state/prefs.ts keeps the choice.
{
  let theme = null;
  try { theme = localStorage.getItem('sb:theme'); } catch { /* storage is blocked: follow the device */ }
  if (theme !== 'dark' && theme !== 'light') theme = matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  document.documentElement.dataset.theme = theme;
}
