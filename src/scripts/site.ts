const tokens = getComputedStyle(document.documentElement);

const token = (name: string) => tokens.getPropertyValue(name).trim();

export const ms = (name: string) => {
  const value = token(name);
  return Number.parseFloat(value) * (value.endsWith('ms') ? 1 : 1000);
};

export const bezier = (name: string): [number, number, number, number] => {
  const [x1 = 0, y1 = 0, x2 = 1, y2 = 1] = (token(name).match(/-?[\d.]+/g) ?? []).map(Number);
  return [x1, y1, x2, y2];
};

export const eachPage = (setup: () => (() => void) | undefined) => {
  let cleanup: (() => void) | undefined;
  document.addEventListener('astro:page-load', () => {
    cleanup?.();
    cleanup = setup();
  });
};
