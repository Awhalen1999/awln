// Click to zoom, copied from grizz.fyi. Press a card and it sinks to 97%; let go and it glides to the middle of
// the screen over a dimmed, lightly blurred page. Press it again to sink it, let go and it glides home. Drift off
// a card while pressing and it settles back. The card itself moves (it isn't copied), so a video keeps playing.
//
// Markup: <button data-zoom><span class="zoom-card">…media…</span></button>
// Two additions to Grizz's: Escape closes it, and Enter or Space work it from the keyboard.

// the curve and the speeds are the motion tokens in global.css, so this script and the CSS never disagree
const tokens = getComputedStyle(document.documentElement);
const ms = (name: string) => {
  const value = tokens.getPropertyValue(name).trim(); // '160ms' as written, '.16s' once the build minifies it
  return Number.parseFloat(value) * (value.endsWith('ms') ? 1 : 1000);
};
const EASE = 'var(--ease-out)';
const PRESS = ms('--fast'); // to sink, on plain 'ease'
const OPEN = ms('--slow');
const CLOSE = ms('--base');
const RESIZE = ms('--fast'); // to re-centre if the window changes while open
const PRESSED = 0.97; // size while pressed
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

const triggers = document.querySelectorAll<HTMLElement>('[data-zoom]');

if (triggers.length) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const root = document.documentElement;

  const backdrop = document.createElement('div');
  backdrop.className = 'zoom-backdrop';
  document.body.append(backdrop);

  let state: State = 'idle';
  let trigger: HTMLElement | null = null; // the button that stays in the page, holding the card's place
  let card: HTMLElement | null = null; // the card that moves
  let pressedAt = 0;
  let startX = 0;
  let startY = 0;
  let moved = false;
  let timer = 0;

  const px = (n: number) => Math.round(n * devicePixelRatio) / devicePixelRatio; // land on whole device pixels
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

  // move the card to a box, animating over ms (0 jumps)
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

  // nothing scrolls while a card is out
  const hold = (event: Event) => event.preventDefault();
  const holdKeys = (event: KeyboardEvent) => {
    if (SCROLL_KEYS.has(event.key)) event.preventDefault();
  };
  const lock = (on: boolean) => {
    const method = on ? addEventListener : removeEventListener;
    method('wheel', hold, { passive: false });
    method('touchmove', hold, { passive: false });
    method('keydown', holdKeys);
  };

  // pin the card exactly where it sits, so it can leave the page's flow without jumping
  const pin = (from: HTMLElement) => {
    const el = from.firstElementChild;
    if (!(el instanceof HTMLElement)) return false;
    trigger = from;
    card = el;
    const box = boxOf(el);
    el.classList.add('zoomed');
    go(box, 0, EASE);
    el.getBoundingClientRect(); // commit the pinned box before anything animates
    lock(true);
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

  // let go: finish sinking if the press was quick, then glide to the middle
  const open = () => {
    if (!trigger || !card) return;
    state = 'opening';
    const home = boxOf(trigger);
    backdrop.dataset.open = '';
    root.classList.add('zoom-active');
    trigger.setAttribute('aria-expanded', 'true');
    const glide = () => {
      if (state !== 'opening' || !card) return;
      const box = centred(home);
      card.style.setProperty('--zoom-border-width', `${Math.max(1, box.width / home.width)}px`); // the hairline grows with it
      go(box, OPEN, EASE);
      timer = window.setTimeout(() => {
        if (state === 'opening') state = 'open';
      }, time(OPEN));
    };
    const rest = pressedAt ? Math.max(0, PRESS - (performance.now() - pressedAt)) : 0;
    if (rest > 0) {
      go(sunk(home), rest, 'ease');
      timer = window.setTimeout(glide, time(rest));
    } else glide();
  };

  // pressing an open card sinks it in place, ready to go home on release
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
    lock(false);
  };

  // glide home into the slot, then let go of everything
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
      if (off) close(); // dragged off the card: settle back
    });

    el.addEventListener('pointerup', () => {
      if (state === 'pressing') (moved ? close : open)();
    });
    el.addEventListener('pointercancel', () => {
      if (state === 'pressing') close();
    });

    // the keyboard gets the same zoom without the press (pointer clicks have detail > 0 and are handled above)
    el.addEventListener('click', (event) => {
      if (event.detail !== 0) return;
      if (state === 'idle' && pin(el)) open();
      else if (state === 'open') close();
    });
  }

  // while open, any press sinks the card and its release sends it home
  addEventListener('pointerdown', () => {
    if (state === 'open') sinkOpen();
  });
  addEventListener('pointerup', () => {
    if (state === 'closePressing') close();
  });
  addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && state !== 'idle' && state !== 'closing') close();
  });
  addEventListener('resize', () => {
    if (state !== 'open' || !trigger || !card) return;
    const home = boxOf(trigger);
    const box = centred(home);
    card.style.setProperty('--zoom-border-width', `${Math.max(1, box.width / home.width)}px`);
    go(box, RESIZE, EASE);
  });
}
