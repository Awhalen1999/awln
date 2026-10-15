// The theme toggle, right of the clock. Clicking it goes Auto → Light → Dark → Auto, and the choice is remembered.
// Auto is light by day in St. John's and dark by night (daylight.ts).
//
// The icon is a sun over a horizon. Light pins it overhead and Dark as far below. Auto puts it where the sun is now
// on its daily lap: up from the left at sunrise, over the top, down to the right at sunset, then round under the
// line through the night.
//
// Page.astro sets the theme before the first paint; this keeps it right from then on. The header's tools persist
// between pages (Page.astro), so this sets up once.

import { DAY } from './daylight';

type Mode = 'auto' | 'light' | 'dark';

const MODES: Mode[] = ['auto', 'light', 'dark'];
const NAMES: Record<Mode, string> = { auto: 'Auto', light: 'Light', dark: 'Dark' };
const KEY = 'theme'; // in localStorage; Page.astro reads it too
const LAP = 6.5; // the radius of the sun's lap around the icon's centre, in the icon's units

const format = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/St_Johns',
  hour: 'numeric',
  minute: 'numeric',
  hourCycle: 'h23',
});

// the time in St. John's, in hours: 18.5 is 6:30 PM
const hoursNow = () => {
  const parts = format.formatToParts(new Date());
  const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return part('hour') + part('minute') / 60;
};

const isDay = (hours: number) => hours >= DAY.from && hours < DAY.to;

// the next mode round the cycle
const after = (mode: Mode) => MODES[(MODES.indexOf(mode) + 1) % MODES.length] ?? 'auto';

// how far round its lap the sun is, in turns: 0 rising on the left, ¼ overhead, ½ setting on the right, ¾ underneath
const lap = (hours: number) => {
  const day = DAY.to - DAY.from;
  if (isDay(hours)) return (hours - DAY.from) / day / 2;
  return 0.5 + ((hours - DAY.to + 24) % 24) / (24 - day) / 2;
};

const load = (): Mode => {
  try {
    const saved = localStorage.getItem(KEY);
    return MODES.find((mode) => mode === saved) ?? 'auto';
  } catch {
    return 'auto'; // storage is blocked
  }
};

const save = (mode: Mode) => {
  try {
    localStorage.setItem(KEY, mode);
  } catch {
    // storage is blocked, so the choice lasts until the page reloads
  }
};

const button = document.querySelector<HTMLButtonElement>('[data-theme-toggle]');
const sun = button?.querySelector<SVGCircleElement>('.sun');

if (button && sun) {
  let mode = load();

  const draw = () => {
    const hours = hoursNow();
    const day = isDay(hours);
    const light = mode === 'light' || (mode === 'auto' && day);
    document.documentElement.dataset.theme = light ? 'light' : 'dark';

    const turn = mode === 'light' ? 0.25 : mode === 'dark' ? 0.75 : lap(hours);
    const angle = turn * 2 * Math.PI;
    const x = 10 - LAP * Math.cos(angle);
    const y = 10 - LAP * Math.sin(angle);
    sun.style.translate = `${x.toFixed(2)}px ${y.toFixed(2)}px`;
    button.dataset.arc = mode === 'auto' ? (day ? 'day' : 'night') : '';
    button.setAttribute('aria-label', `Theme: ${NAMES[mode]}. Switch to ${NAMES[after(mode)]}`);
  };

  button.addEventListener('click', () => {
    mode = after(mode);
    save(mode);
    draw();
  });
  document.addEventListener('astro:after-swap', draw); // the router gives <html> the new page's attributes, theme and all
  setInterval(draw, 60_000); // so Auto turns over at sunrise and sunset, and the sun keeps moving

  draw();
  button.dataset.ready = '';
}
