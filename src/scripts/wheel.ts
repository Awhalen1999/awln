// The wheel: a ring of ticks you drag, fling or scroll; clicking a label zooms the camera onto the
// ring and the page for that stop focuses in underneath. Ticks are drawn on a canvas, labels and
// pages are real DOM. Everything is driven by one requestAnimationFrame loop that sleeps when idle.
import { createClick, type Kind } from './click';
import { createMeter } from './meter';

const TAU = Math.PI * 2;
const TICKS = 120; // one tick every 3°
const STEP = TAU / TICKS;
const GAP_ITEM = 4; // items sit 12° apart; sections share the rest of the ring

// Camera and wheel motion, fitted frame by frame to the reference recording (966×720 viewport):
//  zoom     overdamped spring ω 34, ζ 2, starting from rest
//  stretch  1 + 0·(zoom − lagged zoom): off, ticks keep their length through the zoom
//           (the recording fits 7.25, a ~3.5× peak; toned down to taste)
//  fling    exponential glide τ 0.26s toward the snapped projection (position + velocity·τ)
const ZOOM_W = 34, ZOOM_ZETA = 2, LAG = 0.11, STRETCH = 0, GLIDE = 0.26;
// Life: every tick is a bristle that leans against the spin and gets plucked by the needle.
const LEAN_W = 16, LEAN_ZETA = 0.28, LEAN_GAIN = 0.00025, LEAN_MAX = 0.25; // lean per px/s of tick speed
const PLUCK_W = 30, PLUCK_ZETA = 0.12;

type Stop = { el: HTMLElement; label: HTMLButtonElement; section: boolean; tick: number; angle: number; w: number; h: number };

const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const body = document.body;
const root = document.documentElement;
const wheel = document.querySelector<HTMLElement>('.wheel')!;
const canvas = wheel.querySelector('canvas')!;
const ctx = canvas.getContext('2d')!;
const labels = wheel.querySelector('.labels')!;
const click = createClick();

const wrap = (a: number) => ((a % TAU) + TAU * 1.5) % TAU - TAU / 2; // → [-π, π)
const mod = (k: number, n: number) => ((k % n) + n) % n;

// ---------- the ring, built from the pages in the DOM ----------
const articles = [...document.querySelectorAll<HTMLElement>('article')];
const sectionCount = articles.filter(a => a.dataset.kind === 'section').length;
const GAP_SECTION = (TICKS - (articles.length - sectionCount) * GAP_ITEM) / sectionCount;
let pos = 0;
const stops: Stop[] = articles.map((el, i) => {
  const section = el.dataset.kind === 'section';
  if (i) pos += section ? GAP_SECTION : GAP_ITEM;
  const tick = Math.round(pos);
  const label = document.createElement('button');
  label.type = 'button';
  label.className = section ? 'label' : 'label is-item';
  label.innerHTML = '<span class="name"></span><span class="meta"></span>';
  label.children[0].textContent = el.dataset.name ?? '';
  if (el.dataset.meta) label.children[1].textContent = el.dataset.meta; else label.children[1].remove();
  labels.append(label);
  return { el, label, section, tick, angle: tick * STEP, w: 0, h: 0 };
});
const stopAt = new Map(stops.map(s => [s.tick, s]));

// colours come from the CSS tokens, re-read when the theme flips
const css = getComputedStyle(root);
let ink = '', tickRgb = '', tickIn = '', tickOut = '';
function readColors() {
  ink = css.getPropertyValue('--ink').trim();
  tickRgb = css.getPropertyValue('--tick').trim();
  tickIn = css.getPropertyValue('--tick-in').trim();
  tickOut = css.getPropertyValue('--tick-out').trim();
}
readColors();

// ---------- state ----------
const s = {
  zt: 0, zf: 0, zv: 0, zs: 0, // zoom: target, value, velocity, lagged value
  rot: 0, rotT: 0, vel: 0,    // rotation (radians), its target, velocity
  glide: false, dragging: false, active: 0,
  lean: 0, leanV: 0,
};
const bend = new Float32Array(TICKS), bendV = new Float32Array(TICKS), flash = new Float32Array(TICKS);
const plucked = new Set<number>();
let omega = 0, prevRot = 0, spun = false, lastClick = -Infinity;
let vw = 0, vh = 0, dpr = 1, u = 1;

function geometry(z: number) {
  const R0 = 185 * u, R1 = Math.max(1132 * u, vw * 0.62);
  const cy0 = vh / 2;          // overview: centred
  const cy1 = 159 * u + R1;    // zoomed: the ring's inner edge sits 22% down the viewport
  return { cx: vw / 2, cy: cy0 + (cy1 - cy0) * z, R: R0 + (R1 - R0) * z };
}

function resize() {
  // the layout viewport, so a classic scrollbar (a mouse on macOS) never squeezes the canvas
  vw = root.clientWidth; vh = root.clientHeight; dpr = devicePixelRatio || 1;
  // one uniform scale, 1 = the reference viewport. Phones need their own layout pass.
  u = Math.min(Math.max(Math.min(vh / 720, vw / 966), 0.85), 1.6);
  root.style.setProperty('--u', String(u));
  canvas.width = Math.round(vw * dpr);
  canvas.height = Math.round(vh * dpr);
  for (const st of stops) { st.w = st.label.offsetWidth; st.h = st.label.offsetHeight; }
  draw();
  read();
}

// ---------- physics ----------
function step(dt: number) {
  if (reduce.matches) {
    s.zf = s.zs = s.zt; s.zv = 0; s.lean = s.leanV = 0;
    if (!s.dragging) { s.rot = s.rotT; s.vel = 0; }
    return;
  }
  const spring = !s.dragging && !s.glide;
  const leanTarget = Math.max(-LEAN_MAX, Math.min(LEAN_MAX, omega * geometry(s.zf).R * LEAN_GAIN));
  for (let t = dt; t > 0; t -= 1 / 240) { // fixed substeps keep the stiff springs stable at any frame rate
    const h = Math.min(t, 1 / 240);
    s.zv += (ZOOM_W * ZOOM_W * (s.zt - s.zf) - 2 * ZOOM_ZETA * ZOOM_W * s.zv) * h;
    s.zf += s.zv * h;
    s.zs += (s.zf - s.zs) / LAG * h;
    if (spring) { // clicks and keys turn the wheel like the zoom moves: a spring from rest
      s.vel += (ZOOM_W * ZOOM_W * (s.rotT - s.rot) - 2 * ZOOM_ZETA * ZOOM_W * s.vel) * h;
      s.rot += s.vel * h;
    }
    s.leanV += (LEAN_W * LEAN_W * (leanTarget - s.lean) - 2 * LEAN_ZETA * LEAN_W * s.leanV) * h;
    s.lean += s.leanV * h;
    for (const k of plucked) {
      bendV[k] += (-PLUCK_W * PLUCK_W * bend[k] - 2 * PLUCK_ZETA * PLUCK_W * bendV[k]) * h;
      bend[k] += bendV[k] * h;
    }
  }
  if (s.glide) s.rot = s.rotT + (s.rot - s.rotT) * Math.exp(-dt / GLIDE);
  for (const k of plucked) {
    flash[k] = Math.max(0, flash[k] - dt * 3);
    if (!flash[k] && Math.abs(bend[k]) < 1e-3 && Math.abs(bendV[k]) < 1e-2) { bend[k] = bendV[k] = 0; plucked.delete(k); }
  }
}

// the needle plucks, and clicks, every tick that passes under it
function crossings(prev: number, cur: number) {
  const a = Math.floor(prev / STEP + 1e-9), b = Math.floor(cur / STEP + 1e-9);
  if (a === b) return;
  const dir = Math.sign(b - a), n = Math.min(Math.abs(b - a), TICKS);
  const speed = Math.abs(omega) * geometry(s.zf).R; // px/s at the ring
  for (let i = 0; i < n; i++) {
    const k = mod(dir > 0 ? a + 1 + i : a - i, TICKS);
    if (!reduce.matches) {
      bendV[k] += dir * Math.min(3 + speed * 0.004, 10);
      flash[k] = 1;
      plucked.add(k);
    }
    const now = performance.now();
    if (now - lastClick < 16) continue; // past ~60/s a fling becomes a soft ratchet, not a buzz
    lastClick = now;
    const ease = Math.max(0.45, Math.min(1, 1.2 - speed / 3000)); // fast spins tick softer
    sound(stopAt.has(k) ? 'detent' : 'tick', (stopAt.has(k) ? 0.1 : 0.06) * ease);
  }
  spun = true;
}

const settled = () => !s.dragging
  && Math.abs(s.zf - s.zt) < 1e-4 && Math.abs(s.zv) < 1e-3 && Math.abs(s.zs - s.zt) < 1e-4
  && Math.abs(s.rotT - s.rot) < 1e-5 && Math.abs(s.vel) < 1e-4
  && Math.abs(s.lean) < 1e-3 && Math.abs(s.leanV) < 1e-2 && Math.abs(omega) < 1e-3 && !plucked.size;

// ---------- drawing ----------
function draw() {
  const { cx, cy, R } = geometry(s.zf);
  const z = Math.min(Math.max(s.zf, 0), 1);
  const stretch = 1 + STRETCH * Math.abs(s.zf - s.zs);
  // zoomed in, the decor rests a little larger than in the overview (measured per element)
  const minor = 27 * u * (1 + 0.15 * z) * stretch, short = minor * 1.08;
  const major = 47 * u * (1 + 0.19 * z) * stretch, needleLen = 47 * u * (1 + 0.23 * z) * stretch;
  const m = (1 + 0.167 * z) * stretch;    // label scale
  const off = (92 + 6 * z) * u * stretch; // inner edge → label centre

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, vw, vh);
  ctx.lineWidth = 1;
  ctx.lineCap = 'round'; // square ends turn into jagged corners on diagonals

  // a tick is a bristle: rooted on the ring, its tip bent by the spin (lean) and the needle (pluck)
  const seg = (path: Path2D, k: number, a: number, len: number, stiff = 1) => {
    const ux = Math.sin(a), uy = -Math.cos(a);
    const x0 = cx + ux * R, y0 = cy + uy * R;
    const phi = (s.lean + bend[k]) * stiff;
    const x1 = x0 + Math.sin(a + phi) * len, y1 = y0 - Math.cos(a + phi) * len;
    if (Math.max(x0, x1) < -4 || Math.min(x0, x1) > vw + 4 || Math.max(y0, y1) < -4 || Math.min(y0, y1) > vh + 4) return;
    path.moveTo(x0, y0);
    if (Math.abs(phi) < 1e-3) path.lineTo(x1, y1);
    else path.quadraticCurveTo(x0 + ux * len * 0.55, y0 + uy * len * 0.55, x1, y1);
  };

  // minor ticks: one stroke; the radial gradient fades each from faint (inner end) to grey (outer end)
  const faint = new Path2D();
  for (let k = 0; k < TICKS; k++) if (!stopAt.has(k)) seg(faint, k, k * STEP - s.rot, minor);
  const g = ctx.createRadialGradient(cx, cy, R, cx, cy, R + minor);
  g.addColorStop(0, `rgb(${tickRgb} / ${tickIn})`);
  g.addColorStop(1, `rgb(${tickRgb} / ${tickOut})`);
  ctx.strokeStyle = g;
  ctx.stroke(faint);

  const active = stops[s.active];
  const marks = new Path2D();
  for (const st of stops) if (st !== active) seg(marks, st.tick, st.angle - s.rot, st.section ? major : short, st.section ? 0.6 : 0.8);
  ctx.strokeStyle = ink;
  ctx.stroke(marks);

  // a freshly plucked tick darkens for a moment
  for (const k of plucked) {
    if (!flash[k] || stopAt.has(k)) continue;
    const p = new Path2D();
    seg(p, k, k * STEP - s.rot, minor);
    ctx.globalAlpha = flash[k] * 0.7;
    ctx.stroke(p);
  }
  ctx.globalAlpha = 1;

  // the needle: the active (or projected) stop's tick, growing as the camera zooms in
  const needle = new Path2D(), base = active.section ? major : short;
  seg(needle, active.tick, active.angle - s.rot, base + (needleLen - base) * z, 0.5);
  ctx.stroke(needle);

  for (const st of stops) {
    const a = st.angle - s.rot, r = R + off;
    const x = cx + Math.sin(a) * r - st.w / 2;
    const y = cy - Math.cos(a) * r + 11 * u * m - st.h / 2;
    st.label.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) scale(${m.toFixed(4)})`;
  }
}

// ---------- loop: runs only while something moves ----------
let raf = 0, last = 0;
function kick() {
  if (raf) return;
  last = performance.now();
  raf = requestAnimationFrame(frame);
}
function frame(now: number) {
  const dt = Math.min(Math.max(now - last, 0) / 1000, 1 / 20);
  last = now;
  step(dt);
  if (dt > 0) omega += ((s.rot - prevRot) / dt - omega) * (1 - Math.exp(-dt / 0.05));
  crossings(prevRot, s.rot);
  prevRot = s.rot;
  if (spun && !s.dragging && Math.abs(s.rotT - s.rot) * geometry(s.zf).R < 2) { spun = false; sound('land', 0.1); }
  const done = settled();
  if (done) { s.zf = s.zs = s.zt; s.zv = 0; s.rot = s.rotT; s.vel = 0; s.glide = false; s.lean = s.leanV = omega = 0; }
  // turning the dial while reading: the page steps aside until the wheel lands, then the new one focuses in
  const turning = (s.dragging && (!drag || drag.moved)) || (s.glide && Math.abs(s.rotT - s.rot) * geometry(s.zf).R > 2);
  body.classList.toggle('is-turning', zoomed() && turning);
  draw();
  raf = done ? 0 : requestAnimationFrame(frame);
}

// ---------- navigation ----------
function setActive(i: number) {
  if (i === s.active) return;
  stops[s.active].el.classList.remove('is-active');
  stops[s.active].label.removeAttribute('aria-current');
  s.active = i;
  stops[i].el.classList.add('is-active');
  stops[i].label.setAttribute('aria-current', 'true');
  if (scrollY) scrollTo(0, 0);
}

function nearest(angle: number): [index: number, angle: number] {
  let best = 0, d = Infinity;
  stops.forEach((st, i) => {
    const di = wrap(st.angle - angle);
    if (Math.abs(di) < Math.abs(d)) { best = i; d = di; }
  });
  return [best, angle + d];
}

function goTo(i: number) {
  s.glide = false;
  s.rotT = s.rot + wrap(stops[i].angle - s.rot);
  setActive(i);
  kick();
}

const zoomed = () => body.classList.contains('is-zoomed');
let zoomTimer = 0;
function zoomIn() {
  clearTimeout(zoomTimer);
  const from = stops[s.active].tick;
  for (const st of stops) { // item labels fade in outward from the needle
    const steps = Math.abs(mod(st.tick - from + TICKS / 2, TICKS) - TICKS / 2) / GAP_ITEM;
    st.label.style.setProperty('--d', `${(steps * 0.04).toFixed(2)}s`);
  }
  body.classList.add('is-zoomed');
  s.zt = 1;
  kick();
}
function zoomOut() {
  if (!zoomed()) return;
  body.classList.remove('is-zoomed');
  clearTimeout(zoomTimer);
  // the page fades out first (.1s); only then jump back to the top, unseen, and pull the camera out
  zoomTimer = window.setTimeout(() => { scrollTo(0, 0); s.zt = 0; kick(); }, 100);
}

stops.forEach((st, i) => st.label.addEventListener('click', () => {
  if (!zoomed()) { goTo(i); zoomIn(); }
  else if (i === s.active) zoomOut();
  else goTo(i);
}));

// every page ends with its neighbours; following one turns the wheel
stops.forEach((st, i) => {
  const pager = document.createElement('nav');
  pager.className = 'pager';
  pager.setAttribute('aria-label', 'Neighbours');
  for (const stepBy of [-1, 1]) {
    const b = document.createElement('button');
    b.type = 'button';
    const name = stops[mod(i + stepBy, stops.length)].el.dataset.name;
    b.textContent = stepBy < 0 ? `← ${name}` : `${name} →`;
    b.addEventListener('click', () => goTo(mod(i + stepBy, stops.length)));
    pager.append(b);
  }
  st.el.append(pager);
});

addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return; // ⌘← and friends belong to the browser
  if (e.key === 'Escape') zoomOut();
  else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    e.preventDefault();
    goTo(mod(s.active + (e.key === 'ArrowRight' ? 1 : -1), stops.length));
  }
});

// ---------- input: drag and fling ----------
// While dragging, the needle shows where the momentum will land before the wheel gets there.
let drag: { x0: number; x: number; moved: boolean; samples: [time: number, rot: number][] } | null = null;
const velocity = () => {
  const samples = drag!.samples, a = samples[0], b = samples[samples.length - 1];
  return b[0] > a[0] ? (b[1] - a[1]) / ((b[0] - a[0]) / 1000) : 0;
};
canvas.addEventListener('pointerdown', e => {
  if (e.button) return;
  canvas.setPointerCapture(e.pointerId);
  drag = { x0: e.clientX, x: e.clientX, moved: false, samples: [[e.timeStamp, s.rot]] };
  s.dragging = true; s.glide = false; s.vel = 0;
  kick();
});
canvas.addEventListener('pointermove', e => {
  if (!drag) return;
  s.rot -= (e.clientX - drag.x) / (geometry(s.zf).R + 15 * u); // ticks follow the pointer
  s.rotT = s.rot;
  drag.x = e.clientX;
  if (Math.abs(e.clientX - drag.x0) > 3) drag.moved = true; // a click on the dial isn't a turn
  drag.samples.push([e.timeStamp, s.rot]);
  while (drag.samples.length > 2 && e.timeStamp - drag.samples[0][0] > 100) drag.samples.shift();
  setActive(nearest(s.rot + velocity() * GLIDE)[0]);
  kick();
});
const release = (e: PointerEvent) => {
  if (!drag) return;
  const paused = e.timeStamp - drag.samples[drag.samples.length - 1][0] > 80; // held still before letting go
  const [i, target] = nearest(s.rot + (paused ? 0 : velocity()) * GLIDE);
  drag = null;
  s.dragging = false; s.glide = true; s.vel = 0; s.rotT = target;
  setActive(i);
  kick();
};
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);

// ---------- input: scroll ----------
// One gesture at a time. A gesture is a burst of wheel events less than 200ms apart (so a trackpad's momentum
// belongs to the swipe that started it), and its first event decides, for the whole burst, the device and the
// direction. Deciding per event is what made it erratic: a fast trackpad swipe can report a mouse-sized step, and
// the tail of a vertical scroll often leans sideways for an event or two.
//  - mouse (a notched wheel): one stop per notch, on the same spring as clicks and keys
//  - trackpad: the wheel follows 1:1, like a drag (the OS supplies the momentum), then settles on the nearest stop;
//    a lone nudge still moves one stop (some browsers report a mouse notch as plain pixels)
//  - zoomed in, vertical gestures scroll the page, wherever the pointer is; only sideways ones turn the wheel
const gesture = { at: -Infinity, mouse: false, sideways: false, from: 0, events: 0, moved: 0 };
let wheelIdle = 0, lastNotch = 0;
wheel.addEventListener('wheel', e => {
  if (drag || e.ctrlKey) return; // ctrl: a pinch, the browser's
  if (e.timeStamp - gesture.at > 200) {
    gesture.sideways = Math.abs(e.deltaX) > Math.abs(e.deltaY);
    const legacy = (e as WheelEvent & { wheelDeltaX?: number; wheelDeltaY?: number })[gesture.sideways ? 'wheelDeltaX' : 'wheelDeltaY'];
    gesture.mouse = e.deltaMode !== 0 || (!!legacy && legacy % 120 === 0); // notches come in 120s; trackpads start small
    Object.assign(gesture, { from: s.active, events: 0, moved: 0 });
  }
  gesture.at = e.timeStamp;
  if (zoomed() && !gesture.sideways) return; // reading: the page's to scroll
  e.preventDefault();
  const d = gesture.sideways ? e.deltaX : e.deltaY;
  if (!d) return;
  if (gesture.mouse) {
    if (e.timeStamp - lastNotch > 40) { lastNotch = e.timeStamp; goTo(mod(s.active + Math.sign(d), stops.length)); }
    return;
  }
  gesture.events++;
  gesture.moved += d;
  s.dragging = true; s.glide = false;
  s.rot += d / (geometry(s.zf).R + 15 * u);
  s.rotT = s.rot;
  setActive(nearest(s.rot)[0]);
  kick();
  clearTimeout(wheelIdle);
  wheelIdle = window.setTimeout(() => {
    if (drag) return;
    s.dragging = false;
    const [i, target] = nearest(s.rot);
    if (i === gesture.from && gesture.events <= 2 && Math.abs(gesture.moved) >= 8) {
      goTo(mod(i + Math.sign(gesture.moved), stops.length));
      return;
    }
    s.glide = true; s.rotT = target;
    setActive(i);
    kick();
  }, 120);
}, { passive: false });

// ---------- corner: sound and theme ----------
const soundBtn = document.querySelector<HTMLButtonElement>('[data-sound]')!;
const meter = createMeter(soundBtn.querySelector('svg')!, click.on, reduce);
// every click that actually sounds also kicks the meter, harder for louder clicks
function sound(kind: Kind, volume: number) { if (click.play(kind, volume)) meter.pluck(volume * 2400); }
const syncSound = () => { soundBtn.setAttribute('aria-pressed', String(click.on)); meter.set(click.on); };
soundBtn.addEventListener('click', () => { click.toggle(); syncSound(); });
syncSound();

const themeBtn = document.querySelector<HTMLButtonElement>('[data-theme-toggle]')!;
const themeColor = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!;
const syncTheme = () => {
  themeBtn.setAttribute('aria-pressed', String(root.dataset.theme === 'dark'));
  readColors();
  themeColor.content = css.getPropertyValue('--bg').trim();
};
themeBtn.addEventListener('click', () => {
  const theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem('theme', theme); } catch {}
  const flip = () => { root.dataset.theme = theme; syncTheme(); draw(); };
  if (document.startViewTransition && !reduce.matches) document.startViewTransition(flip); // a soft crossfade
  else flip();
});
syncTheme();

document.querySelector('[data-back]')!.addEventListener('click', zoomOut);
// a link in a page to another page (#tools) turns the wheel there, like the pager does
document.addEventListener('click', e => {
  const href = (e.target as Element).closest('a')?.getAttribute('href');
  const i = href?.startsWith('#') ? stops.findIndex(st => st.el.id === href.slice(1)) : -1;
  if (i < 0) return;
  e.preventDefault();
  goTo(i);
});
addEventListener('pointerdown', () => click.unlock(), true);
addEventListener('keydown', () => click.unlock(), true);

// ---------- start ----------
// reading: as the page scrolls up over the dial, --read runs 0 → 1 across a quarter screen, and CSS rolls the
// wheel back. Scroll never touches the canvas.
const read = () => root.style.setProperty('--read', zoomed() ? Math.min(scrollY / (0.25 * vh), 1).toFixed(3) : '0');
addEventListener('scroll', read, { passive: true });
history.scrollRestoration = 'manual'; // every visit starts on the dial
addEventListener('resize', resize);
// moving the window to a screen with a different pixel density doesn't fire resize
let dprQuery: MediaQueryList | null = null;
const watchDpr = () => {
  dprQuery?.removeEventListener('change', onDpr);
  dprQuery = matchMedia(`(resolution: ${devicePixelRatio}dppx)`);
  dprQuery.addEventListener('change', onDpr);
};
const onDpr = () => { resize(); watchDpr(); };
watchDpr();
stops[0].el.classList.add('is-active');
stops[0].label.setAttribute('aria-current', 'true');
resize();
void document.fonts.ready.then(resize);
