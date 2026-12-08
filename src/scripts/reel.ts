import { eachPage } from './site';

const HOLD = 3000;

eachPage(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const loops = [...document.querySelectorAll<HTMLElement>('.reel')].map((reel) => {
    const slides = reel.querySelectorAll('img');
    let shown = 0;
    return window.setInterval(() => {
      if (reel.ariaExpanded === 'true') return;
      shown = (shown + 1) % slides.length;
      for (const [i, slide] of slides.entries()) slide.toggleAttribute('data-active', i === shown);
    }, HOLD);
  });

  return () => loops.forEach(clearInterval);
});
