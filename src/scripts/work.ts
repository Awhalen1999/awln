// The Work page's changelog: every release of the apps in the hand, newest first, read from the changelog worker
// so it's current without a rebuild.

import { eachPage, ms } from './site';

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

  const release = ({ app, version, date, notes }: Release, i: number, all: Release[]) => {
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
    // the year only on the newest release and where it turns over
    if (all[i - 1]?.date.slice(0, 4) !== date.slice(0, 4)) find('.year').textContent = date.slice(0, 4);
    find('.day').textContent = format(date, { month: 'short', day: 'numeric' });
    find('.lead').textContent = lead;

    const shown = find('.changes');
    const rest = find('.rest');
    const more = find<HTMLButtonElement>('.more');
    const label = more.querySelector('span') as HTMLElement;
    shown.append(...changes.slice(0, SHOWN).map(listItem));
    rest.querySelector('ul')?.append(...changes.slice(SHOWN).map(listItem));
    if (!changes.length) shown.remove();
    if (hidden > 0) {
      label.textContent = `Show ${hidden} more`;
      more.addEventListener('click', () => {
        rest.inert = !rest.inert;
        more.ariaExpanded = String(!rest.inert);
        label.textContent = rest.inert ? `Show ${hidden} more` : 'Show less';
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

// Opening an app: clicking a card folds the hand into a row of dots and swaps the changelog for the showcase, the app's
// name and line over its device. Scrolling snaps it into place under the dots (the CSS). The open app's dot, the Work
// link or Escape goes back; another dot, a sideways swipe or the arrow keys move between apps.
const SWIPE = 40; // px of sideways scroll that moves one app
const PIN = 88; // px from the top of the window where the app's name and devices stop, fully come forward

eachPage(() => {
  const main = document.querySelector<HTMLElement>('main:has(> .hand)');
  const timeline = main?.querySelector<HTMLElement>('.timeline');
  const showcase = main?.querySelector<HTMLElement>('.showcase');
  const back = main?.querySelector<HTMLButtonElement>('.back');
  if (!main || !timeline || !showcase || !back) return;

  const cards = [...main.querySelectorAll<HTMLButtonElement>('.card')];
  const icons = cards.map((card) => card.querySelector('img') as HTMLImageElement);
  // each app's name and device, in the hand's order
  const slides = [showcase.querySelectorAll<HTMLElement>('.title'), showcase.querySelectorAll<HTMLElement>('.device')];
  const swap = ms('--base');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const controller = new AbortController();
  const { signal } = controller;
  let open = -1; // the app showing, or -1 for the changelog
  let timer = 0; // the changelog and the showcase trading places
  let closing = false; // scrolling back to the top before folding the dots out
  let rewind = 0;

  // the depth: how far the page has come from the top to the app in place, 0 to 1 (see the CSS)
  const root = document.documentElement;
  let frame = 0;
  const depth = () => {
    frame = 0;
    const p = open < 0 || showcase.hidden ? 0 : Math.min(1, scrollY / Math.max(1, showcase.offsetTop - PIN));
    if (p > 0) root.style.setProperty('--p', p.toFixed(4));
    else root.style.removeProperty('--p');
  };
  const queue = () => {
    frame ||= requestAnimationFrame(depth);
  };
  addEventListener('scroll', queue, { passive: true, signal });
  addEventListener('resize', queue, { signal });

  // the open app's name and device in place, the others waiting either side of it
  const place = () => {
    for (const group of slides) {
      group.forEach((slide, i) => {
        slide.dataset.pos = i < open ? 'before' : i > open ? 'after' : 'current';
        slide.inert = i !== open;
      });
    }
  };

  const go = (next: number) => {
    closing = false;
    clearTimeout(rewind);
    if (next === open || next < -1 || next >= cards.length) return;
    const was = open;
    open = next;

    main.toggleAttribute('data-open', open >= 0);
    cards.forEach((card, i) => {
      card.toggleAttribute('aria-current', i === open);
      card.ariaLabel = open < 0 ? null : i === open ? 'Back to all apps' : `Show ${icons[i]?.alt}`;
    });
    place();
    if (was >= 0 && open >= 0) return; // moving between apps: the names and devices slide

    // opening or closing: the changelog and the showcase trade places
    const leaving = open < 0 ? showcase : timeline;
    const entering = open < 0 ? timeline : showcase;
    clearTimeout(timer);
    entering.hidden = true;
    entering.removeAttribute('data-leaving');
    leaving.dataset.leaving = '';
    if (open >= 0 && scrollY > 0) scrollTo({ top: 0, behavior: reduce.matches ? 'auto' : 'smooth' });
    timer = window.setTimeout(() => {
      leaving.hidden = true;
      leaving.removeAttribute('data-leaving');
      entering.hidden = false;
      if (open < 0) timeline.dataset.back = '';
      queue();
    }, swap);
  };

  // the way out plays the way in backwards: from the app in place, the page scrolls back to the top first, then the
  // dots unfold
  const finish = () => {
    clearTimeout(rewind);
    if (closing) go(-1);
  };
  const close = () => {
    if (open < 0) return;
    if (scrollY < 1 || reduce.matches) {
      if (scrollY > 0) scrollTo({ top: 0 });
      go(-1);
      return;
    }
    closing = true;
    addEventListener('scrollend', finish, { once: true, signal });
    rewind = window.setTimeout(finish, 600); // for browsers without scrollend
    scrollTo({ top: 0, behavior: 'smooth' });
  };
  const step = (by: number) => {
    if (open >= 0) go(Math.min(cards.length - 1, Math.max(0, open + by)));
  };

  cards.forEach((card, i) => {
    card.addEventListener('click', () => (open === i ? close() : go(i)), { signal });
  });
  back.addEventListener('click', close, { signal });
  addEventListener(
    'keydown',
    (event) => {
      if (open < 0 || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === 'Escape') close();
      if (event.key === 'ArrowRight') step(1);
      if (event.key === 'ArrowLeft') step(-1);
    },
    { signal },
  );

  // one sideways swipe moves one app; the rest of its momentum can't carry on into the next
  let dx = 0;
  let last = 0;
  let lockUntil = 0;
  addEventListener(
    'wheel',
    (event) => {
      if (open < 0 || Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
      const now = event.timeStamp;
      if (now - last > 200) dx = 0;
      last = now;
      if (now < lockUntil) {
        lockUntil = now + 250;
        return;
      }
      dx += event.deltaX;
      if (Math.abs(dx) < SWIPE) return;
      lockUntil = now + 250;
      step(Math.sign(dx));
      dx = 0;
    },
    { passive: true, signal },
  );
  let touch: { x: number; y: number } | null = null;
  addEventListener(
    'touchstart',
    (event) => {
      const t = event.touches[0];
      touch = open >= 0 && t ? { x: t.clientX, y: t.clientY } : null;
    },
    { passive: true, signal },
  );
  addEventListener(
    'touchend',
    (event) => {
      const t = event.changedTouches[0];
      if (!touch || !t) return;
      const x = t.clientX - touch.x;
      const y = t.clientY - touch.y;
      touch = null;
      if (Math.abs(x) > 50 && Math.abs(x) > Math.abs(y)) step(x < 0 ? 1 : -1);
    },
    { passive: true, signal },
  );

  return () => {
    controller.abort();
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    root.style.removeProperty('--p');
  };
});
