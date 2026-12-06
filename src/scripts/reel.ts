import { eachPage } from './site';

const HOLD = 3000;

eachPage(() => {
  const reel = document.querySelector<HTMLElement>('.reel');
  const slides = reel?.querySelectorAll('img');
  if (!reel || !slides || slides.length < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  let shown = 0;
  const loop = window.setInterval(() => {
    if (reel.ariaExpanded === 'true') return;
    shown = (shown + 1) % slides.length;
    for (const [i, slide] of slides.entries()) slide.toggleAttribute('data-active', i === shown);
  }, HOLD);

  return () => clearInterval(loop);
});
