import { eachPage } from './site';

const INTENT = 50;
const HOLD = 1500;
const FOLLOW = 20;
const LEAN = 0.002;
const MAX_LEAN = 2.5;
const OFFSET = 16;
const MARGIN = 8;

eachPage(() => {
  const links = document.querySelectorAll<HTMLAnchorElement>('a[data-preview]');
  if (!links.length) return;

  const reduce = matchMedia('(prefers-reduced-motion: reduce)');

  const card = document.createElement('div');
  card.className = 'preview';
  card.setAttribute('aria-hidden', 'true');
  document.body.append(card);

  let width = 0;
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
    const t = reduce.matches ? 1 : 1 - Math.exp(-FOLLOW * dt);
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
    x = toX;
    y = toY;
    draw(0);
    show(0);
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
      if (event.pointerType !== 'mouse') return;
      load(link);
      pointerX = event.clientX;
      pointerY = event.clientY;
      timer = window.setTimeout(() => open(link, pointerX, pointerY), INTENT);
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

  return close;
});
