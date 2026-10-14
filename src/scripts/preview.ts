// Hovering or keyboard-focusing a link with data-preview="video.mp4" shows that video in a card that follows the
// pointer. One card serves every link on the page.

import { eachPage } from './site';

const INTENT = 50; // ms on a link before it opens, so passing over doesn't
const FOLLOW = 20; // per second; lower trails further
const LEAN = 0.002; // deg per px/s
const MAX_LEAN = 2.5; // deg
const OFFSET = 16; // px from the pointer
const MARGIN = 8; // px from the window's edges

eachPage(() => {
  const links = document.querySelectorAll<HTMLAnchorElement>('a[data-preview]');
  if (!links.length) return;

  const reduce = matchMedia('(prefers-reduced-motion: reduce)');

  const card = document.createElement('div');
  card.className = 'preview';
  card.setAttribute('aria-hidden', 'true');
  const video = Object.assign(document.createElement('video'), { muted: true, loop: true, playsInline: true });
  card.append(video);
  document.body.append(card);
  const width = card.offsetWidth;
  const height = card.offsetHeight;

  let x = 0;
  let y = 0;
  let toX = 0;
  let toY = 0;
  let pointerX = 0;
  let pointerY = 0;
  let frame = 0;
  let last = 0;
  let timer = 0;
  let current: HTMLAnchorElement | null = null;

  // whichever side of the pointer has room, growing from the corner nearest it
  const aim = (px: number, py: number) => {
    const left = px + OFFSET + width > innerWidth - MARGIN;
    const up = py + OFFSET + height > innerHeight - MARGIN;
    toX = left ? px - OFFSET - width : px + OFFSET;
    toY = up ? py - OFFSET - height : py + OFFSET;
    card.style.transformOrigin = `${left ? '100%' : '0'} ${up ? '100%' : '0'}`;
  };

  const draw = (lean: number) => {
    card.style.translate = `${x}px ${y}px`;
    card.style.rotate = `${lean}deg`;
  };

  const step = (now: number) => {
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    const t = reduce.matches ? 1 : 1 - Math.exp(-FOLLOW * dt); // the same feel at 60Hz and 120Hz
    const dx = (toX - x) * t;
    x += dx;
    y += (toY - y) * t;
    draw(reduce.matches ? 0 : Math.max(-MAX_LEAN, Math.min(MAX_LEAN, (dx / dt) * LEAN)));
    frame = Math.abs(toX - x) + Math.abs(toY - y) > 0.1 ? requestAnimationFrame(step) : 0;
  };

  const move = () => {
    if (!frame) {
      last = performance.now();
      frame = requestAnimationFrame(step);
    }
  };

  const open = (link: HTMLAnchorElement, px: number, py: number) => {
    current = link;
    aim(px, py);
    x = toX; // appear in place, not slide over from where it last closed
    y = toY;
    draw(0);
    video.play().catch(() => {}); // a refused play still shows the first frame
    const show = () => {
      if (current !== link) return;
      card.dataset.open = '';
      video.dataset.active = '';
    };
    // wait for a frame, so it never flashes black
    if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) show();
    else video.addEventListener('loadeddata', show, { once: true });
  };

  const close = () => {
    clearTimeout(timer);
    current = null;
    delete card.dataset.open;
    video.pause();
  };

  // on first touch, so it's ready by the time the card opens
  const load = (link: HTMLAnchorElement) => {
    const src = link.dataset.preview;
    if (!src || video.getAttribute('src') === src) return;
    delete video.dataset.active; // so the new video settles in
    video.src = src;
  };

  for (const link of links) {
    link.addEventListener('pointerenter', (event) => {
      if (event.pointerType !== 'mouse') return; // touch and pen get the plain link
      load(link);
      pointerX = event.clientX;
      pointerY = event.clientY;
      timer = setTimeout(() => open(link, pointerX, pointerY), INTENT);
    });

    link.addEventListener('pointermove', (event) => {
      pointerX = event.clientX;
      pointerY = event.clientY;
      if (current !== link) return;
      aim(pointerX, pointerY);
      move();
    });

    link.addEventListener('pointerleave', close);

    link.addEventListener('focus', () => {
      if (!link.matches(':focus-visible')) return;
      load(link);
      const box = link.getBoundingClientRect();
      open(link, box.left, box.bottom);
    });
    link.addEventListener('blur', close);
  }

  return close; // the card leaves with the page, but its video would keep playing
});
