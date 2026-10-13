// The preview card, after grizz.fyi: hovering anything with data-preview (an image or video URL) shows it in a card
// that trails the pointer. A video plays muted and looped from the start, and pauses when the card goes. CSS eases the card after the pointer (a transition on translate); this only feeds it the
// pointer, and a tilt that leans into each sideways move and rights itself.
const card = document.querySelector<HTMLElement>('.preview')!;
const img = card.querySelector('img')!;
const video = card.querySelector('video')!;
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const DX = 12, DY = 16, MARGIN = 12; // px right of and below the pointer; px kept clear of the screen's edges
let active: HTMLElement | null = null;
let lastX = 0, lean = 0, tilt = 0, raf = 0;

function place(x: number, y: number) {
  const maxX = innerWidth - card.offsetWidth - MARGIN, maxY = innerHeight - card.offsetHeight - MARGIN;
  card.style.setProperty('--x', `${Math.min(Math.max(x + DX, MARGIN), maxX)}px`);
  card.style.setProperty('--y', `${Math.min(Math.max(y + DY, MARGIN), maxY)}px`);
}

// the lean fades each frame, and the tilt eases after it
function settle() {
  lean *= 0.84;
  tilt += (lean - tilt) * 0.18;
  if (Math.abs(lean) < 0.03 && Math.abs(tilt) < 0.03) { lean = tilt = 0; raf = 0; }
  else raf = requestAnimationFrame(settle);
  card.style.setProperty('--tilt', `${tilt.toFixed(2)}deg`);
}

function show(el: HTMLElement, e: PointerEvent) {
  active = el;
  const url = el.dataset.preview!, isVideo = /\.(mp4|webm|mov)$/i.test(url);
  card.classList.toggle('is-video', isVideo);
  if (!isVideo) img.src = url;
  else {
    if (video.getAttribute('src') !== url) video.src = url;
    video.currentTime = 0;
    video.play().catch(() => {}); // a video that can't play yet just shows nothing until it can
  }
  lastX = e.clientX;
  card.classList.add('is-snapping'); // the first placement lands on the pointer, not eased in from the last one
  place(e.clientX, e.clientY);
  card.classList.add('is-visible');
  requestAnimationFrame(() => card.classList.remove('is-snapping'));
}

function hide() {
  active = null;
  card.classList.remove('is-visible');
  video.pause();
  cancelAnimationFrame(raf);
  raf = lean = tilt = 0;
  card.style.setProperty('--tilt', '0deg');
}

for (const el of document.querySelectorAll<HTMLElement>('[data-preview]')) {
  el.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') show(el, e); });
  el.addEventListener('pointerleave', () => { if (active === el) hide(); });
}
addEventListener('pointermove', e => {
  if (!active) return;
  place(e.clientX, e.clientY);
  if (reduce.matches) return;
  lean = Math.max(-8, Math.min(8, (e.clientX - lastX) * 0.45)); // degrees, from sideways speed
  lastX = e.clientX;
  raf ||= requestAnimationFrame(settle);
});
addEventListener('scroll', () => { if (active) hide(); }, { passive: true }); // scrolling carries the word away
