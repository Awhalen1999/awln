// Click to zoom, after grizz.fyi. Pressing sinks the card, releasing glides it to the centre; press and release again
// to send it home. The card itself moves, so a video keeps playing. Escape and the keyboard work too.
//
// Markup: <button data-zoom><span class="zoom-card">…media…</span></button>

import { eachPage, ms } from './site';

const EASE = 'var(--ease-out)';
const PRESS = ms('--fast'); // on plain 'ease'
const OPEN = ms('--slow');
const CLOSE = ms('--base');
const RESIZE = ms('--fast');
const PRESSED = 0.97; // scale
const SLOP = 8; // px a press can drift and still count as a click
const SIZE = 0.7; // of the window, each way
const SCROLL_KEYS = new Set([
  ' ',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'End',
  'Home',
  'PageDown',
  'PageUp',
]);

type Box = { top: number; left: number; width: number; height: number };
type State = 'idle' | 'pressing' | 'opening' | 'open' | 'closePressing' | 'closing';

eachPage(() => {
  const triggers = document.querySelectorAll<HTMLElement>('[data-zoom]');
  if (!triggers.length) return;

  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const root = document.documentElement;

  const backdrop = document.createElement('div');
  backdrop.className = 'zoom-backdrop';
  document.body.append(backdrop);

  let state: State = 'idle';
  let trigger: HTMLElement | null = null; // stays in the page, holding the card's place
  let card: HTMLElement | null = null;
  let pressedAt = 0;
  let startX = 0;
  let startY = 0;
  let moved = false;
  let timer = 0;

  const px = (n: number) => Math.round(n * devicePixelRatio) / devicePixelRatio; // whole device pixels
  const time = (ms: number) => (reduce.matches ? 0 : ms);
  const boxOf = (el: Element): Box => {
    const { top, left, width, height } = el.getBoundingClientRect();
    return { top, left, width, height };
  };
  const sunk = (box: Box): Box => {
    const width = box.width * PRESSED;
    const height = box.height * PRESSED;
    return { top: box.top + (box.height - height) / 2, left: box.left + (box.width - width) / 2, width, height };
  };
  const centred = (box: Box): Box => {
    const ratio = box.width / box.height;
    const width = px(Math.min(innerWidth * SIZE, innerHeight * SIZE * ratio));
    const height = px(width / ratio);
    return { top: px((innerHeight - height) / 2), left: px((innerWidth - width) / 2), width, height };
  };

  const go = (box: Box, ms: number, ease: string) => {
    if (!card) return;
    const t = time(ms);
    card.style.transition = t
      ? ['top', 'left', 'width', 'height', 'transform'].map((p) => `${p} ${t}ms ${ease}`).join(', ')
      : 'none';
    card.style.top = `${px(box.top)}px`;
    card.style.left = `${px(box.left)}px`;
    card.style.width = `${px(box.width)}px`;
    card.style.height = `${px(box.height)}px`;
  };

  const grow = (home: Box, ms: number) => {
    if (!card) return;
    const box = centred(home);
    card.style.setProperty('--zoom-border-width', `${Math.max(1, box.width / home.width)}px`);
    go(box, ms, EASE);
  };

  const pin = (from: HTMLElement) => {
    const el = from.firstElementChild;
    if (!(el instanceof HTMLElement)) return false;
    trigger = from;
    card = el;
    const box = boxOf(el);
    el.classList.add('zoomed');
    go(box, 0, EASE);
    el.getBoundingClientRect(); // commit the pinned box before anything animates
    listen(true);
    return true;
  };

  const press = (from: HTMLElement, event: PointerEvent) => {
    if (!pin(from) || !card) return;
    state = 'pressing';
    pressedAt = performance.now();
    startX = event.clientX;
    startY = event.clientY;
    moved = false;
    go(sunk(boxOf(card)), PRESS, 'ease');
  };

  const open = () => {
    if (!trigger) return;
    state = 'opening';
    const home = boxOf(trigger);
    backdrop.dataset.open = '';
    root.classList.add('zoom-active');
    trigger.setAttribute('aria-expanded', 'true');
    const glide = () => {
      if (state !== 'opening') return;
      grow(home, OPEN);
      timer = window.setTimeout(() => {
        if (state === 'opening') state = 'open';
      }, time(OPEN));
    };
    // a quick press finishes sinking first
    const rest = pressedAt ? Math.max(0, PRESS - (performance.now() - pressedAt)) : 0;
    if (rest > 0) {
      go(sunk(home), rest, 'ease');
      timer = window.setTimeout(glide, time(rest));
    } else glide();
  };

  const sinkOpen = () => {
    if (!card) return;
    state = 'closePressing';
    card.style.transformOrigin = 'center';
    card.style.transition = `transform ${time(PRESS)}ms ease`;
    card.style.transform = `scale(${PRESSED})`;
  };

  const reset = () => {
    card?.classList.remove('zoomed');
    card?.removeAttribute('style');
    trigger = card = null;
    pressedAt = 0;
    state = 'idle';
    listen(false);
  };

  const close = () => {
    if (!trigger || !card) return;
    clearTimeout(timer);
    state = 'closing';
    go(boxOf(trigger), CLOSE, EASE);
    card.style.transform = 'scale(1)';
    card.style.setProperty('--zoom-border-width', '1px');
    delete backdrop.dataset.open;
    root.classList.remove('zoom-active');
    trigger.setAttribute('aria-expanded', 'false');
    timer = window.setTimeout(reset, time(CLOSE));
  };

  // while a card is out: nothing scrolls, any press sinks it and its release sends it home
  const block = (event: Event) => event.preventDefault();
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && state !== 'closing') close();
    else if (SCROLL_KEYS.has(event.key)) event.preventDefault();
  };
  const onDown = () => {
    if (state === 'open') sinkOpen();
  };
  const onUp = () => {
    if (state === 'closePressing') close();
  };
  const onResize = () => {
    if (state === 'open' && trigger) grow(boxOf(trigger), RESIZE);
  };
  const listen = (on: boolean) => {
    const method = on ? addEventListener : removeEventListener;
    method('wheel', block, { passive: false });
    method('touchmove', block, { passive: false });
    method('keydown', onKey);
    method('pointerdown', onDown);
    method('pointerup', onUp);
    method('resize', onResize);
  };

  for (const el of triggers) {
    el.setAttribute('aria-expanded', 'false');

    el.addEventListener('pointerdown', (event) => {
      if (state !== 'idle' || event.button !== 0) return;
      press(el, event);
      el.setPointerCapture(event.pointerId);
    });

    el.addEventListener('pointermove', (event) => {
      if (state !== 'pressing') return;
      moved ||= Math.hypot(event.clientX - startX, event.clientY - startY) > SLOP;
      const r = el.getBoundingClientRect();
      const off =
        event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom;
      if (off) close();
    });

    el.addEventListener('pointerup', () => {
      if (state === 'pressing') (moved ? close : open)();
    });
    el.addEventListener('pointercancel', () => {
      if (state === 'pressing') close();
    });

    // keyboard clicks only (detail 0); pointer clicks are handled above
    el.addEventListener('click', (event) => {
      if (event.detail !== 0) return;
      if (state === 'idle' && pin(el)) open();
      else if (state === 'open') close();
    });
  }

  return () => listen(false);
});
