// The signature writes itself the first time it scrolls into view in a visit, then shows signed on every page.
// It's also the way back to the top.

import { eachPage } from './site';

// storage can be off (private windows, blocked site data); then it writes every time
const signed = () => {
  try {
    return sessionStorage.getItem('signed') === '1';
  } catch {
    return false;
  }
};
const sign = () => {
  try {
    sessionStorage.setItem('signed', '1');
  } catch {
    // nothing to remember it with
  }
};

eachPage(() => {
  const signature = document.querySelector<SVGSVGElement>('.signature');
  if (!signature) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');

  signature.closest('button')?.addEventListener('click', () => {
    scrollTo({ top: 0, behavior: reduce.matches ? 'instant' : 'smooth' });
  });

  if (signed()) {
    signature.dataset.state = 'done';
    return;
  }
  signature.dataset.state = 'waiting';
  const observer = new IntersectionObserver(
    ([entry]) => {
      if (!entry?.isIntersecting) return;
      observer.disconnect();
      delete signature.dataset.state;
      sign();
    },
    { threshold: 1 },
  );
  observer.observe(signature);
  return () => observer.disconnect();
});
