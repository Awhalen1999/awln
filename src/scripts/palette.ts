// The colour switcher, after lydialeiwang.com: each click lands on a random pair, never the one showing. The header's
// tools persist between pages (Page.astro), so this sets up once.

import { ms } from './site';

const KEY = 'palette'; // in localStorage; Page.astro reads it too
// global.css has their colours. Paper is the site's own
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
  } catch {
    // storage is blocked
  }
};

const button = document.querySelector<HTMLButtonElement>('[data-palette-toggle]');

if (button) {
  let palette = load();
  let busy = false;

  const draw = () => {
    document.documentElement.dataset.palette = palette.toLowerCase();
    button.setAttribute('aria-label', `Colours: ${palette}. Pick new ones at random`);
  };

  // it nods and shuts its eyes, the colours change while they're shut, a beat, then it comes up and opens them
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
  document.addEventListener('astro:after-swap', draw); // the router gives <html> the new page's attributes

  draw();
  button.dataset.ready = '';
}
