import { ms } from './site';

const KEY = 'palette';
const PALETTES = ['Paper', 'Cobalt', 'Lime', 'Olive', 'Tomato', 'Ink', 'Sky', 'Gold', 'Lilac'];
const FAST = ms('--fast');

const load = () => {
  try {
    const saved = localStorage.getItem(KEY);
    return PALETTES.find((name) => name.toLowerCase() === saved) ?? 'Paper';
  } catch {
    return 'Paper';
  }
};

const save = (name: string) => {
  try {
    localStorage.setItem(KEY, name.toLowerCase());
  } catch {}
};

const button = document.querySelector<HTMLButtonElement>('[data-palette-toggle]');

if (button) {
  let palette = load();
  let timers: number[] = [];

  const draw = () => {
    document.documentElement.dataset.palette = palette.toLowerCase();
    button.setAttribute('aria-label', `Colours: ${palette}. Pick new ones at random`);
  };

  button.addEventListener('click', () => {
    const others = PALETTES.filter((name) => name.toLowerCase() !== document.documentElement.dataset.palette);
    palette = others[Math.floor(Math.random() * others.length)] ?? 'Paper';
    save(palette);
    const shut = button.hasAttribute('data-shut');
    button.dataset.nod = '';
    button.dataset.shut = '';
    timers.forEach(clearTimeout);
    timers = [
      window.setTimeout(draw, shut ? 0 : FAST),
      window.setTimeout(() => delete button.dataset.nod, FAST + 200),
      window.setTimeout(() => delete button.dataset.shut, FAST + 440),
    ];
  });
  document.addEventListener('astro:after-swap', draw);

  draw();
  button.dataset.ready = '';
}
