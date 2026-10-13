// The sound toggle is a tiny level meter made of the wheel's ticks: while sound is on, every click the
// wheel actually plays kicks them; muted, they lie flat and nothing moves. Same springs as the bristles.
const X = [3, 7, 11, 15, 19];          // tick positions in the 22px box
const REST_ON = [5, 8, 11, 8, 5];      // heights at rest, px
const REST_OFF = X.map(() => 1.5);     // muted: dots
const W = 38, ZETA = 0.22, MAX = 20;   // underdamped, so a kick rings for a moment

export function createMeter(svg: SVGSVGElement, on: boolean, reduce: MediaQueryList) {
  const lines = X.map(x => {
    const l = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    l.setAttribute('x1', String(x));
    l.setAttribute('x2', String(x));
    svg.append(l);
    return l;
  });
  let rest = on ? REST_ON : REST_OFF;
  const h = Float32Array.from(rest), v = new Float32Array(X.length);
  let raf = 0, last = 0;

  const draw = () => lines.forEach((l, i) => {
    const half = Math.min(Math.max(h[i], 1.5), MAX) / 2;
    l.setAttribute('y1', (11 - half).toFixed(2));
    l.setAttribute('y2', (11 + half).toFixed(2));
  });
  const frame = (now: number) => {
    const dt = Math.min((now - last) / 1000, 1 / 20);
    last = now;
    for (let t = dt; t > 0; t -= 1 / 240) {
      const s = Math.min(t, 1 / 240);
      for (let i = 0; i < h.length; i++) {
        v[i] += (W * W * (rest[i] - h[i]) - 2 * ZETA * W * v[i]) * s;
        h[i] += v[i] * s;
      }
    }
    draw();
    const moving = rest.some((r, i) => Math.abs(h[i] - r) > 0.01 || Math.abs(v[i]) > 0.1);
    raf = moving ? requestAnimationFrame(frame) : 0;
  };
  const wake = () => {
    if (raf) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  };
  draw();

  return {
    set(next: boolean) {
      rest = next ? REST_ON : REST_OFF;
      if (reduce.matches) { h.set(rest); v.fill(0); draw(); } else wake();
    },
    // one click: a random tick takes the hit, its neighbours half of it (px/s)
    pluck(strength: number) {
      if (reduce.matches) return;
      const k = Math.floor(Math.random() * X.length);
      for (let i = 0; i < v.length; i++) v[i] += strength * Math.max(0, 1 - Math.abs(i - k) * 0.5);
      wake();
    },
  };
}
