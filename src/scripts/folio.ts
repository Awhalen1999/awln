// The Folio page's changelog: every release of the apps, newest first, read from the changelog worker
// so it's current without a rebuild. It's fetched once, as soon as any page of the site loads, and kept across page
// swaps, so by the time someone opens the Folio page it's already here and the page arrives whole.

import { eachPage, ms } from './site';

const FEED = 'https://changelog.awln.dev';
const FIRST = 6; // releases shown before "Show older"
const SHOWN = 3; // changes shown before "N more"

type Release = { app: string; version: string; date: string; notes: string };

// the feed's dates are plain days, so read them in UTC or they slip a day west of Greenwich
const format = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Date(date).toLocaleDateString('en-US', { ...options, timeZone: 'UTC' });

const THIS_YEAR = String(new Date().getFullYear());

const listItem = (text: string) => Object.assign(document.createElement('li'), { textContent: text });

// if the feed is down the changelog stays empty, and the next visit to the page tries again
const load = (): Promise<Release[]> =>
  fetch(FEED)
    .then((response) => response.json())
    .catch(() => {
      feed = undefined;
      return [];
    });
let feed: Promise<Release[]> | undefined = load();

eachPage(() => {
  const changelog = document.querySelector<HTMLElement>('.changelog');
  const list = changelog?.querySelector<HTMLElement>('.releases');
  const template = changelog?.querySelector('template')?.content.firstElementChild;
  const veil = changelog?.querySelector<HTMLElement>('.veil');
  const older = veil?.querySelector('button');
  if (!changelog || !list || !template || !veil || !older) return;

  // the showcase's titles carry each app's id, icon and name
  const names = new Map(
    [...document.querySelectorAll<HTMLElement>('.showcase .title[data-app]')].map((title) => [
      title.dataset.app,
      title.querySelector('h2') as HTMLElement,
    ]),
  );
  let items: HTMLElement[] = [];

  const release = ({ app, version, date, notes }: Release, i: number) => {
    const item = template.cloneNode(true) as HTMLElement;
    const find = <T extends HTMLElement>(selector: string) => item.querySelector(selector) as T;
    const name = names.get(app) as HTMLElement;
    const title = name.textContent?.trim() ?? '';
    // the first line leads and the rest are the changes, bulleted or not, minus headings like "In this release:"
    const [lead = '', ...changes] = notes
      .split('\n')
      .map((line) => line.trim().replace(/^- /, ''))
      .filter((line) => line && !line.endsWith(':'));
    const hidden = changes.length - SHOWN;

    item.inert = i >= FIRST;
    item.style.setProperty('--i', String(1 + Math.min(i, FIRST))); // after the switch
    // its icon opens the app (below)
    const logo = find<HTMLButtonElement>('.logo');
    (logo.firstElementChild as HTMLImageElement).src = (name.querySelector('img') as HTMLImageElement).src;
    logo.ariaLabel = `Show ${title}`;
    logo.dataset.app = app;
    find('.name').textContent = title;
    find('.version').textContent = version;
    find<HTMLTimeElement>('.date').dateTime = date;
    // the year only on releases from before this one
    find('.date').textContent = format(date, {
      month: 'short',
      day: 'numeric',
      year: date.startsWith(THIS_YEAR) ? undefined : 'numeric',
    });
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
    const releases = feed.filter(({ app }) => names.has(app));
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

  // unless the visitor has left the page before it arrives
  let here = true;
  feed ??= load();
  feed.then((releases) => here && render(releases));
  return () => {
    here = false;
  };
});

// Opening an app: the switch's laptop or a release's icon unfolds a row of dots under the switch and
// swaps the changelog for the showcase, the app's name and line over its device. One scroll, swipe or arrow key down
// moves it into place under the dots, and up moves it back (the CSS). The switch's list, the open app's dot, the Folio
// link or Escape goes back; another dot, a sideways swipe or the side arrow keys move between apps.
const SWIPE = 40; // px of scroll that counts as one move

eachPage(() => {
  const main = document.querySelector<HTMLElement>('main:has(> .apps)');
  const apps = main?.querySelector<HTMLElement>('.apps');
  const changelog = main?.querySelector<HTMLElement>('.changelog');
  const showcase = main?.querySelector<HTMLElement>('.showcase');
  const back = main?.querySelector<HTMLButtonElement>('.back');
  const row = apps?.querySelector<HTMLElement>(':scope > .fold');
  const [toList, toApps] = apps?.querySelectorAll<HTMLButtonElement>('.view') ?? [];
  if (!main || !apps || !row || !toList || !toApps || !changelog || !showcase || !back) return;

  const titles = [...showcase.querySelectorAll<HTMLElement>('.title')];
  const ids = titles.map((title) => title.dataset.app);
  const names = titles.map((title) => title.querySelector('h2')?.textContent?.trim());
  const dots = [...row.querySelectorAll<HTMLButtonElement>('.dot')];
  // each app's name and device, in order
  const slides = [showcase.querySelectorAll<HTMLElement>('.title'), showcase.querySelectorAll<HTMLElement>('.device')];
  const swap = ms('--base');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const controller = new AbortController();
  const { signal } = controller;
  let open = -1; // the app showing, or -1 for the changelog
  let placed = false; // the app moved up into place
  let timer = 0; // the changelog and the showcase trading places
  let rewind = 0; // moving back from in place before folding the dots out

  // how far down the page the switch starts, which is how far everything moves to be in place
  const measure = () => main.style.setProperty('--travel', `${apps.offsetTop}px`);
  addEventListener('resize', measure, { signal });
  const settle = (to: boolean) => {
    if (open < 0 || to === placed) return;
    clearTimeout(rewind); // moving back into place calls off a close on its way
    placed = to;
    measure();
    main.toggleAttribute('data-placed', placed);
  };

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
    clearTimeout(rewind);
    if (next === open || next < -1 || next >= names.length) return;
    const was = open;
    open = next;

    main.toggleAttribute('data-open', open >= 0);
    toList.ariaPressed = String(open < 0);
    toApps.ariaPressed = String(open >= 0);
    dots.forEach((dot, i) => {
      dot.toggleAttribute('aria-current', i === open);
      dot.ariaLabel = i === open ? 'Back to all apps' : `Show ${names[i]}`;
    });
    place();
    if (was >= 0 && open >= 0) return; // moving between apps: the names and devices slide

    // opening or closing: the dots unfold or fold away, and the changelog and the showcase trade places. Focus on its way
    // out with them moves to the open app's dot, or back to the switch's list
    const leaving = open < 0 ? showcase : changelog;
    const entering = open < 0 ? changelog : showcase;
    const lost = leaving.contains(document.activeElement) || row.contains(document.activeElement);
    row.inert = open < 0;
    if (lost) (open >= 0 ? dots[open] : toList)?.focus({ preventScroll: true });
    clearTimeout(timer);
    entering.hidden = true;
    entering.removeAttribute('data-leaving');
    leaving.dataset.leaving = '';
    if (open >= 0 && scrollY > 0) scrollTo({ top: 0, behavior: reduce.matches ? 'instant' : 'smooth' });
    timer = window.setTimeout(() => {
      leaving.hidden = true;
      leaving.removeAttribute('data-leaving');
      entering.hidden = false;
      if (open < 0) changelog.dataset.back = '';
    }, swap);
  };

  // the way out plays the way in backwards: from the app in place, it moves back down first, then the dots unfold
  const close = () => {
    if (open < 0) return;
    const was = placed;
    settle(false);
    if (was && !reduce.matches) rewind = window.setTimeout(() => go(-1), ms('--base'));
    else go(-1);
  };
  const step = (by: number) => {
    if (open >= 0) go(Math.min(names.length - 1, Math.max(0, open + by)));
  };

  toList.addEventListener('click', close, { signal });
  toApps.addEventListener(
    'click',
    () => {
      if (open < 0) go(0);
    },
    { signal },
  );
  // the releases arrive after this runs, so their icons are heard from the changelog
  changelog.addEventListener(
    'click',
    (event) => {
      const logo = (event.target as Element).closest<HTMLElement>('.logo');
      if (logo) go(ids.indexOf(logo.dataset.app));
    },
    { signal },
  );
  dots.forEach((dot, i) => {
    dot.addEventListener('click', () => (open === i ? close() : go(i)), { signal });
  });
  back.addEventListener('click', close, { signal });
  addEventListener(
    'keydown',
    (event) => {
      if (open < 0 || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === 'Escape') close();
      if (event.key === 'ArrowRight') step(1);
      if (event.key === 'ArrowLeft') step(-1);
      if (event.key === 'ArrowDown' || event.key === 'PageDown') settle(true);
      if (event.key === 'ArrowUp' || event.key === 'PageUp') settle(false);
    },
    { signal },
  );

  // one scroll makes one move: down into place, up out of it, sideways to the next app. Up and down only ever reach one
  // of two places, so they answer at once, a turn mid-scroll included. Sideways, the rest of a swipe's momentum is held
  // back so it can't carry on into another app, though a swipe the other way still goes through
  let dx = 0;
  let dy = 0;
  let last = 0;
  let held = 0; // the sideways direction being held back
  let holdUntil = 0;
  addEventListener(
    'wheel',
    ({ deltaX: x, deltaY: y, timeStamp: now }) => {
      if (open < 0) return;
      if (now - last > 200) dx = dy = 0;
      last = now;
      if (Math.abs(y) >= Math.abs(x)) {
        if (Math.sign(y) !== Math.sign(dy)) dy = 0;
        dy += y;
        if (Math.abs(dy) < SWIPE) return;
        settle(dy > 0);
        dy = 0;
        return;
      }
      if (Math.sign(x) === held && now < holdUntil) {
        holdUntil = now + 250;
        return;
      }
      if (Math.sign(x) !== Math.sign(dx)) dx = 0;
      dx += x;
      if (Math.abs(dx) < SWIPE) return;
      step(Math.sign(dx));
      held = Math.sign(dx);
      holdUntil = now + 250;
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
      if (Math.max(Math.abs(x), Math.abs(y)) < 50) return;
      if (Math.abs(x) > Math.abs(y)) step(x < 0 ? 1 : -1);
      else settle(y < 0);
    },
    { passive: true, signal },
  );

  return () => {
    controller.abort();
    clearTimeout(timer);
    clearTimeout(rewind);
  };
});
