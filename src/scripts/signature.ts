import { eachPage } from './site';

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
    // storage is blocked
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
