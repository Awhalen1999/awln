import { ms } from './site';

const KEY = 'palette';
const PALETTES = ['Paper', 'Cobalt', 'Lime', 'Olive', 'Tomato', 'Ink', 'Sky', 'Gold', 'Lilac'];
const FAST = ms('--fast');

const wait = (time: number) => new Promise((done) => setTimeout(done, time));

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
  let busy = false;

  const draw = () => {
    document.documentElement.dataset.palette = palette.toLowerCase();
    button.setAttribute('aria-label', `Colours: ${palette}. Pick new ones at random`);
  };

  button.addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    const others = PALETTES.filter((name) => name !== palette);
    palette = others[Math.floor(Math.random() * others.length)] ?? 'Paper';
    save(palette);
    button.dataset.nod = '';
    button.dataset.shut = '';
    await wait(FAST);
    draw();
    await wait(200);
    delete button.dataset.nod;
    await wait(240);
    delete button.dataset.shut;
    await wait(FAST);
    busy = false;
  });
  document.addEventListener('astro:after-swap', draw);

  draw();
  button.dataset.ready = '';
}
