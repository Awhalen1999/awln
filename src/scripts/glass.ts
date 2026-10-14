// Liquid glass. CSS makes every .glass panel frosted; where the browser can, this also makes it a lens: within BEZEL
// px of the panel's rounded edge the backdrop is sampled from further in, hardest right at the edge (a circular
// bevel), so whatever's behind the rim bends like it would through a convex lens. One displacement map per panel,
// rebuilt when its size changes; red and green carry x and y, and 128 means stay put.
// ponytail: 'userAgentData' only exists in Chromium, the one engine that runs an SVG filter as a backdrop-filter.
// Swap for a real feature test if WebKit or Gecko ship it.
const BEZEL = 16, SCALE = 24;
const NS = 'http://www.w3.org/2000/svg';

function map(w: number, h: number, radius: number) {
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = canvas.getContext('2d')!, img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    // distance in from the rounded edge, and the outward normal there
    const px = x + .5 - w / 2, py = y + .5 - h / 2;
    const qx = Math.abs(px) - (w / 2 - radius), qy = Math.abs(py) - (h / 2 - radius);
    let nx = 0, ny = 0, d: number;
    if (qx > 0 && qy > 0) { const l = Math.hypot(qx, qy); nx = qx / l; ny = qy / l; d = radius - l; }
    else if (qx > qy) { nx = 1; d = radius - qx; } else { ny = 1; d = radius - qy; }
    const t = Math.min(1, Math.max(0, 1 - d / BEZEL)), k = 1 - Math.sqrt(1 - t * t);
    const i = (y * w + x) * 4;
    img.data[i] = 128 - Math.sign(px) * nx * k * 127;
    img.data[i + 1] = 128 - Math.sign(py) * ny * k * 127;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL();
}

if ('userAgentData' in navigator) {
  const defs = document.createElementNS(NS, 'svg');
  defs.setAttribute('aria-hidden', 'true');
  defs.style.cssText = 'position: absolute; width: 0; height: 0';
  document.body.append(defs);

  document.querySelectorAll<HTMLElement>('.glass').forEach((panel, i) => {
    const filter = document.createElementNS(NS, 'filter');
    filter.id = `lens-${i}`;
    filter.setAttribute('color-interpolation-filters', 'sRGB');
    const image = document.createElementNS(NS, 'feImage');
    image.setAttribute('preserveAspectRatio', 'none');
    image.setAttribute('result', 'map');
    const shift = document.createElementNS(NS, 'feDisplacementMap');
    for (const [k, v] of [['in', 'SourceGraphic'], ['in2', 'map'], ['scale', String(SCALE)], ['xChannelSelector', 'R'], ['yChannelSelector', 'G']]) shift.setAttribute(k, v);
    filter.append(image, shift);
    defs.append(filter);

    new ResizeObserver(() => {
      const w = panel.offsetWidth, h = panel.offsetHeight;
      if (!w || !h) return;
      image.setAttribute('href', map(w, h, parseFloat(getComputedStyle(panel).borderTopLeftRadius)));
      image.setAttribute('width', String(w));
      image.setAttribute('height', String(h));
    }).observe(panel);
    panel.style.setProperty('--lens', `url(#${filter.id})`);
  });
}
