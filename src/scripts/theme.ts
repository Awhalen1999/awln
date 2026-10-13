// The theme toggle: warm paper or dark, remembered. The first paint is already right (the inline script in
// <head>); this flips it, with a soft crossfade where the browser can.
const root = document.documentElement;
const button = document.querySelector<HTMLButtonElement>('[data-theme-toggle]')!;
const themeColor = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!;
const reduce = matchMedia('(prefers-reduced-motion: reduce)');

const sync = () => {
  button.setAttribute('aria-pressed', String(root.dataset.theme === 'dark'));
  themeColor.content = getComputedStyle(root).getPropertyValue('--bg').trim();
};
button.addEventListener('click', () => {
  const theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem('theme', theme); } catch {}
  const flip = () => { root.dataset.theme = theme; sync(); };
  if (document.startViewTransition && !reduce.matches) document.startViewTransition(flip);
  else flip();
});
sync();
