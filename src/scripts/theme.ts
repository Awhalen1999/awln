import { DAY } from './daylight';

type Mode = 'auto' | 'light' | 'dark';

const MODES: Mode[] = ['auto', 'light', 'dark'];
const NAMES: Record<Mode, string> = { auto: 'Auto', light: 'Light', dark: 'Dark' };
const KEY = 'theme';
const LAP = 6.5;

const format = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/St_Johns',
  hour: 'numeric',
  minute: 'numeric',
  hourCycle: 'h23',
});

const hoursNow = () => {
  const parts = format.formatToParts(new Date());
  const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return part('hour') + part('minute') / 60;
};

const isDay = (hours: number) => hours >= DAY.from && hours < DAY.to;

const after = (mode: Mode) => MODES[(MODES.indexOf(mode) + 1) % MODES.length] ?? 'auto';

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
  } catch {}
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
  document.addEventListener('astro:after-swap', draw);
  setInterval(draw, 60_000);

  draw();
  button.dataset.ready = '';
}
