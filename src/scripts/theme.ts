// The header's tools persist between pages (Page.astro), so this sets up once.

import { DAY } from './daylight';

type Mode = 'auto' | 'light' | 'dark';

const MODES: Mode[] = ['auto', 'light', 'dark'];
const NAMES: Record<Mode, string> = { auto: 'Auto', light: 'Light', dark: 'Dark' };
const KEY = 'theme'; // in localStorage; Page.astro reads it too
const LAP = 6.5; // radius of the sun's path, in viewBox units

const format = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/St_Johns',
  hour: 'numeric',
  minute: 'numeric',
  hourCycle: 'h23',
});

// 18.5 is 6:30 PM
const hoursNow = () => {
  const parts = format.formatToParts(new Date());
  const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return part('hour') + part('minute') / 60;
};

const isDay = (hours: number) => hours >= DAY.from && hours < DAY.to;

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
    return 'auto';
  }
};

const save = (mode: Mode) => {
  try {
    localStorage.setItem(KEY, mode);
  } catch {
    // storage is blocked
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
  setInterval(draw, 60_000); // Auto changes with the time

  draw();
  button.dataset.ready = '';
}
