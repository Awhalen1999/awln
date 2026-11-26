// The Work page's changelog: every release of the apps in the hand, newest first, read from the changelog worker
// so it's current without a rebuild.

import { eachPage } from './site';

const FEED = 'https://changelog.awln.dev';
const FIRST = 6; // releases shown before "Show older"
const SHOWN = 3; // changes shown before "N more"

type Release = { app: string; version: string; date: string; notes: string };

// the feed's dates are plain days, so read them in UTC or they slip a day west of Greenwich
const format = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Date(date).toLocaleDateString('en-US', { ...options, timeZone: 'UTC' });

const listItem = (text: string) => Object.assign(document.createElement('li'), { textContent: text });

eachPage(() => {
  const timeline = document.querySelector<HTMLElement>('.timeline');
  const list = timeline?.querySelector<HTMLElement>('.releases');
  const template = timeline?.querySelector('template')?.content.firstElementChild;
  const veil = timeline?.querySelector<HTMLElement>('.veil');
  const older = veil?.querySelector('button');
  if (!timeline || !list || !template || !veil || !older) return;

  // the hand's icons carry each app's id and name
  const icons = new Map(
    [...document.querySelectorAll<HTMLImageElement>('.hand img')].map((icon) => [icon.dataset.app, icon]),
  );
  const start = Number.parseFloat(getComputedStyle(timeline).getPropertyValue('--start'));
  let items: HTMLElement[] = [];

  const release = ({ app, version, date, notes }: Release, i: number) => {
    const item = template.cloneNode(true) as HTMLElement;
    const find = <T extends HTMLElement>(selector: string) => item.querySelector(selector) as T;
    const icon = icons.get(app) as HTMLImageElement;
    // the first line leads and the rest are the changes, bulleted or not, minus headings like "In this release:"
    const [lead = '', ...changes] = notes
      .split('\n')
      .map((line) => line.trim().replace(/^- /, ''))
      .filter((line) => line && !line.endsWith(':'));
    const hidden = changes.length - SHOWN;

    item.inert = i >= FIRST;
    item.style.setProperty('--i', String(icons.size + Math.min(i, FIRST)));
    find<HTMLImageElement>('.logo').src = icon.src;
    find('.name').textContent = icon.alt;
    find('.version').textContent = version;
    find<HTMLTimeElement>('.date').dateTime = date;
    find('.year').textContent = format(date, { year: 'numeric' });
    find('.day').textContent = format(date, { month: 'short', day: 'numeric' });
    find('.lead').textContent = lead;

    const shown = find('.changes');
    const rest = find('.rest');
    const more = find<HTMLButtonElement>('.more');
    shown.append(...changes.slice(0, SHOWN).map(listItem));
    rest.querySelector('ul')?.append(...changes.slice(SHOWN).map(listItem));
    if (!changes.length) shown.remove();
    if (hidden > 0) {
      more.textContent = `${hidden} more`;
      more.addEventListener('click', () => {
        rest.inert = !rest.inert;
        more.ariaExpanded = String(!rest.inert);
        more.textContent = rest.inert ? `${hidden} more` : 'Less';
      });
    } else {
      rest.remove();
      more.remove();
    }
    return item;
  };

  const render = (feed: Release[]) => {
    const releases = feed.filter(({ app }) => icons.has(app));
    items = releases.map(release);
    list.replaceChildren(...items);

    const behind = releases.length - FIRST;
    veil.inert = behind <= 0;
    older.textContent = `Show ${behind} older`;
    older.addEventListener('click', () => {
      for (const item of items) item.inert = false;
      veil.inert = true;
    });
  };

  // the line runs from the first dot to the last one showing, and darkens down to the middle of the window
  let frame = 0;
  const draw = () => {
    frame = 0;
    const middle = innerHeight / 2;
    const box = list.getBoundingClientRect();
    const last = items.findLast((item) => !item.inert);
    const end = last ? box.bottom - last.getBoundingClientRect().top - start : 0;
    const drawn = Math.min(1, Math.max(0, (middle - box.top - start) / Math.max(1, box.height - start - end)));
    list.style.setProperty('--end', `${end}px`);
    list.style.setProperty('--drawn', String(drawn));
    for (const item of items) item.toggleAttribute('data-lit', item.getBoundingClientRect().top + start <= middle);
  };
  const queue = () => {
    frame ||= requestAnimationFrame(draw);
  };

  const controller = new AbortController();
  const { signal } = controller;
  fetch(FEED, { signal })
    .then((response) => response.json())
    .then(render)
    .catch(() => {}); // the timeline stays empty if the feed is down
  addEventListener('scroll', queue, { passive: true, signal });
  addEventListener('resize', queue, { signal });
  const resizes = new ResizeObserver(queue); // releases arriving, and folds opening
  resizes.observe(list);

  return () => {
    controller.abort();
    resizes.disconnect();
    cancelAnimationFrame(frame);
  };
});
