// The signature writes itself, stroke by stroke, when it scrolls into view. Without this script it simply writes
// itself on load.

const signature = document.querySelector<SVGSVGElement>('.signature');

if (signature) {
  signature.dataset.state = 'waiting';
  new IntersectionObserver(
    ([entry], observer) => {
      if (!entry?.isIntersecting) return;
      observer.disconnect();
      delete signature.dataset.state; // let the strokes run
    },
    { threshold: 1 },
  ).observe(signature);
}
