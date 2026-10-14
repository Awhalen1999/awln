// The tab indicator. Going to another tab, its front edge leads and its back edge catches up, so it stretches toward
// the new tab and settles.

import { ms, token } from './site';

const STRETCH = 0.2; // of the jump, centre to centre
const MAX_STRETCH = 80; // px
const FRONT = ms('--base');
const BACK = ms('--slow');

const [x1 = 0, y1 = 0, x2 = 1, y2 = 1] = (token('--ease-out').match(/-?[\d.]+/g) ?? []).map(Number);
const bezier = (t: number, a: number, b: number) => 3 * a * t * (1 - t) ** 2 + 3 * b * t ** 2 * (1 - t) + t ** 3;
const ease = (x: number) => {
  if (x >= 1) return 1;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (bezier(mid, x1, x2) < x) lo = mid;
    else hi = mid;
  }
  return bezier((lo + hi) / 2, y1, y2);
};

// how far the back edge trails, as a share of the jump; scaled so its peak is the stretch
const trail = (u: number) => ease(u) - ease((u * FRONT) / BACK);
let peak = 0;
for (let u = 0; u < BACK / FRONT; u += 0.001) peak = Math.max(peak, trail(u));

const nav = document.querySelector('nav');
const indicator = nav?.querySelector<HTMLElement>('.indicator');

if (nav && indicator) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const tabs = [...nav.querySelectorAll('a')];
  let current = tabs.find((tab) => tab.hasAttribute('aria-current'));
  let left = 0;
  let right = 0;
  let frame = 0;

  const draw = (l: number, r: number) => {
    left = l;
    right = r;
    indicator.style.translate = `${l}px`;
    indicator.style.width = `${r - l}px`;
  };

  const go = (tab: HTMLAnchorElement, animate: boolean) => {
    current = tab;
    for (const other of tabs) {
      if (other === tab) other.setAttribute('aria-current', 'page');
      else other.removeAttribute('aria-current');
    }
    cancelAnimationFrame(frame);
    const [l0, r0] = [left, right]; // from where it is, in case it's mid-move
    const l1 = tab.offsetLeft;
    const r1 = l1 + tab.offsetWidth;
    const jump = Math.abs((l1 + r1 - l0 - r0) / 2);
    if (!animate || !jump || reduce.matches) {
      draw(l1, r1);
      return;
    }
    const scale = Math.min(STRETCH * jump, MAX_STRETCH) / peak;
    const forward = l1 > l0;
    const start = performance.now();
    const step = (now: number) => {
      const u = (now - start) / FRONT;
      if (u >= BACK / FRONT) {
        draw(l1, r1);
        return;
      }
      const p = ease(u);
      const behind = scale * trail(u);
      draw(l0 + (l1 - l0) * p - (forward ? behind : 0), r0 + (r1 - r0) * p + (forward ? 0 : behind));
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  };

  const place = () => {
    if (current) go(current, false);
  };
  place();
  document.fonts.ready.then(place); // the font changes the tabs' widths
  addEventListener('resize', place);

  for (const tab of tabs) {
    tab.addEventListener('click', (event) => {
      if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return; // opens elsewhere
      if (tab !== current) go(tab, true);
    });
  }

  // back and forward: the nav persisted, so catch it up with the page
  document.addEventListener('astro:after-swap', () => {
    const path = location.pathname.replace(/(.)\/$/, '$1');
    const tab = tabs.find((t) => t.pathname === path);
    if (tab && tab !== current) go(tab, true);
  });
}
