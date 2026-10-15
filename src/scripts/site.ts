const tokens = getComputedStyle(document.documentElement);

export const token = (name: string) => tokens.getPropertyValue(name).trim();

// '160ms' as written, '.16s' once the build minifies it
export const ms = (name: string) => {
  const value = token(name);
  return Number.parseFloat(value) * (value.endsWith('ms') ? 1 : 1000);
};

// a cubic-bezier() token as its four numbers
export const bezier = (name: string): [number, number, number, number] => {
  const [x1 = 0, y1 = 0, x2 = 1, y2 = 1] = (token(name).match(/-?[\d.]+/g) ?? []).map(Number);
  return [x1, y1, x2, y2];
};

// ClientRouter swaps pages without a reload, so set up each page as it arrives and clean up the last one
export const eachPage = (setup: () => (() => void) | undefined) => {
  let cleanup: (() => void) | undefined;
  document.addEventListener('astro:page-load', () => {
    cleanup?.();
    cleanup = setup();
  });
};
