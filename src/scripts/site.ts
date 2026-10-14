const tokens = getComputedStyle(document.documentElement);

export const token = (name: string) => tokens.getPropertyValue(name).trim();

// '160ms' as written, '.16s' once the build minifies it
export const ms = (name: string) => {
  const value = token(name);
  return Number.parseFloat(value) * (value.endsWith('ms') ? 1 : 1000);
};

// ClientRouter swaps pages without a reload, so set up each page as it arrives and clean up the last one
export const eachPage = (setup: () => (() => void) | undefined) => {
  let cleanup: (() => void) | undefined;
  document.addEventListener('astro:page-load', () => {
    cleanup?.();
    cleanup = setup();
  });
};
