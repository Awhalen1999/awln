// Hovering or keyboard-focusing a link with data-preview="a.png b.png" shows those images, looping, in a card that
// follows the pointer. One card serves every link on the page; data-preview-shape="square" makes it square.

import { eachPage } from './site';

const INTENT = 50; // ms on a link before it opens, so passing over doesn't
const HOLD = 1500; // ms on each image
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
  document.body.append(card);

  let width = 0; // the card's size, which depends on the link's shape
  let height = 0;
  let x = 0;
  let y = 0;
  let toX = 0;
  let toY = 0;
  let pointerX = 0;
  let pointerY = 0;
  let frame = 0;
  let last = 0;
  let timer = 0;
  let loop = 0;
  let current: HTMLAnchorElement | null = null;
  let loaded = '';
  let images: HTMLImageElement[] = [];
  let shown = 0;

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
    show(0);
    // every frame decoded first, so a cut never lands on a blank one
    Promise.all(images.map((image) => image.decode()))
      .then(() => {
        if (current !== link) return;
        card.dataset.open = '';
        clearInterval(loop);
        if (!reduce.matches) loop = window.setInterval(() => show((shown + 1) % images.length), HOLD);
      })
      .catch(() => {});
  };

  const show = (i: number) => {
    for (const [j, image] of images.entries()) image.toggleAttribute('data-active', j === i);
    shown = i;
  };

  const close = () => {
    clearTimeout(timer);
    clearInterval(loop);
    current = null;
    delete card.dataset.open;
  };

  // on first touch, so they're ready by the time the card opens
  const load = (link: HTMLAnchorElement) => {
    const srcs = link.dataset.preview ?? '';
    if (srcs === loaded) return;
    loaded = srcs;
    images = srcs
      .trim()
      .split(/\s+/)
      .map((src) => Object.assign(document.createElement('img'), { src, alt: '' }));
    card.replaceChildren(...images);
    card.dataset.shape = link.dataset.previewShape ?? '';
    width = card.offsetWidth;
    height = card.offsetHeight;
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

  return close; // the card leaves with the page, but its loop would keep running
});
