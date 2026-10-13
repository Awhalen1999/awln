// My local time, wherever you're reading from: the date and a tiny clock in the corner, a liquid glass
// clock card on click, and a dot that's lit while I'm usually around (same zone and hours as the old site).
const ZONE = 'America/St_Johns';
const ONLINE_FROM = 9, ONLINE_UNTIL = 22; // hours, local

const clock = new Intl.DateTimeFormat('en-US', {
  timeZone: ZONE, month: 'short', day: 'numeric',
  hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23',
});
const when = document.querySelector<HTMLElement>('.when')!;
const trigger = when.querySelector('button')!;
const all = (sel: string) => document.querySelectorAll<Element>(sel);
const turn = (sel: string, deg: number) => all(sel).forEach(el => el.setAttribute('transform', `rotate(${deg.toFixed(2)})`));
const text = (sel: string, value: string) => all(sel).forEach(el => { el.textContent = value; });

function tick() {
  const p: Record<string, string> = {};
  for (const { type, value } of clock.formatToParts(new Date())) p[type] = value;
  const h = +p.hour % 24, m = +p.minute, s = +p.second;
  const online = h >= ONLINE_FROM && h < ONLINE_UNTIL;

  turn('.when .h', (h % 12) * 30 + m / 2);
  turn('.when .m', m * 6 + s / 10);
  turn('.when .s', s * 6);
  text('[data-date]', `${p.month} ${p.day}`);
  text('[data-time]', `${h % 12 || 12}:${String(m).padStart(2, '0')}`);
  text('[data-period]', h < 12 ? 'am' : 'pm');
  all('.dot').forEach(el => {
    (el as HTMLElement).dataset.online = String(online);
    if (el.getAttribute('role') === 'img') el.setAttribute('aria-label', online ? 'Online now' : 'Offline');
  });

  setTimeout(tick, 1000 - (Date.now() % 1000)); // land on the second, like a real clock
}
tick();

// Liquid glass: a displacement map for #lens that, within BEZEL px of the card's rounded edge, samples the backdrop from
// further in, hardest right at the edge (a circular bevel). Red and green carry x and y; 128 means stay put.
// ponytail: 'userAgentData' only exists in Chromium, the one engine that runs an SVG filter as a backdrop-filter.
// Swap for a real feature test if WebKit or Gecko ship it.
const card = when.querySelector<HTMLElement>('.card')!;
const lens = document.querySelector<SVGFEImageElement>('#lens feImage')!;
const BEZEL = 16, RADIUS = 24;
function refract() {
  const w = card.offsetWidth, h = card.offsetHeight;
  if (lens.getAttribute('width') === String(w) && lens.getAttribute('height') === String(h)) return;
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = canvas.getContext('2d')!, img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    // distance in from the rounded edge, and the outward normal there
    const px = x + .5 - w / 2, py = y + .5 - h / 2;
    const qx = Math.abs(px) - (w / 2 - RADIUS), qy = Math.abs(py) - (h / 2 - RADIUS);
    let nx = 0, ny = 0, d: number;
    if (qx > 0 && qy > 0) { const l = Math.hypot(qx, qy); nx = qx / l; ny = qy / l; d = RADIUS - l; }
    else if (qx > qy) { nx = 1; d = RADIUS - qx; } else { ny = 1; d = RADIUS - qy; }
    const t = Math.min(1, Math.max(0, 1 - d / BEZEL)), k = 1 - Math.sqrt(1 - t * t);
    const i = (y * w + x) * 4;
    img.data[i] = 128 - Math.sign(px) * nx * k * 127;
    img.data[i + 1] = 128 - Math.sign(py) * ny * k * 127;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  lens.setAttribute('href', canvas.toDataURL());
  lens.setAttribute('width', String(w));
  lens.setAttribute('height', String(h));
}
if ('userAgentData' in navigator) card.classList.add('lens');

// a click or tap opens the card; a click anywhere else, or Escape, closes it
const setOpen = (open: boolean) => {
  if (open && card.classList.contains('lens')) refract();
  when.classList.toggle('is-open', open);
  trigger.setAttribute('aria-expanded', String(open));
};
trigger.addEventListener('click', () => setOpen(!when.classList.contains('is-open')));
addEventListener('pointerdown', e => { if (!when.contains(e.target as Node)) setOpen(false); });
addEventListener('keydown', e => { if (e.key === 'Escape') setOpen(false); });
