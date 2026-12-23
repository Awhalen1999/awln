import { eachPage, ms } from './site';

const FEED = 'https://changelog.awln.dev';
const FIRST = 6;
const SHOWN = 3;

type Release = { app: string; version: string; date: string; notes: string; pictures?: string[] };

const format = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Date(date).toLocaleDateString('en-US', { ...options, timeZone: 'UTC' });

const THIS_YEAR = String(new Date().getFullYear());

const listItem = (text: string) => Object.assign(document.createElement('li'), { textContent: text });

const load = (): Promise<Release[]> =>
  fetch(FEED)
    .then((response) => (response.ok ? response.json() : Promise.reject(response)))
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
  const viewer = changelog?.querySelector('dialog');
  const large = viewer?.querySelector('img');
  const caption = viewer?.querySelector('p');
  if (!changelog || !list || !template || !veil || !older || !viewer || !large || !caption) return;

  const names = new Map(
    [...document.querySelectorAll<HTMLElement>('.showcase .title[data-app]')].map((title) => [
      title.dataset.app,
      title.querySelector('h2') as HTMLElement,
    ]),
  );
  let items: HTMLElement[] = [];

  // The photo grows out of its place in the list, and goes back to it.
  const morph = (from: HTMLElement, to: HTMLElement, change: () => void) => {
    if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return change();
    from.style.viewTransitionName = 'photo';
    const transition = document.startViewTransition(() => {
      from.style.viewTransitionName = '';
      change();
      to.style.viewTransitionName = 'photo';
    });
    // A transition cut short by the next one rejects; there is nothing to do about it.
    transition.ready.catch(() => {});
    transition.finished.finally(() => {
      to.style.viewTransitionName = '';
    });
  };
  let opened: HTMLElement | undefined;
  const shut = () => {
    if (opened && viewer.open) morph(large, opened, () => viewer.close());
  };
  viewer.addEventListener('click', shut);
  viewer.addEventListener('cancel', (event) => {
    event.preventDefault();
    shut();
  });

  const release = ({ app, version, date, notes, pictures = [] }: Release, i: number) => {
    const item = template.cloneNode(true) as HTMLElement;
    const find = <T extends HTMLElement>(selector: string) => item.querySelector(selector) as T;
    const name = names.get(app) as HTMLElement;
    const title = name.textContent?.trim() ?? '';
    const [lead = '', ...changes] = notes
      .split('\n')
      .map((line) => line.trim().replace(/^- /, ''))
      .filter((line) => line && !line.endsWith(':'));
    const hidden = changes.length - SHOWN;

    item.inert = i >= FIRST;
    item.style.setProperty('--i', String(1 + Math.min(i, FIRST)));
    const logo = find<HTMLButtonElement>('.logo');
    (logo.firstElementChild as HTMLImageElement).src = (name.querySelector('img') as HTMLImageElement).src;
    logo.ariaLabel = `Show ${title}`;
    logo.dataset.app = app;
    find('.name').textContent = title;
    find('.version').textContent = version;
    find<HTMLTimeElement>('.date').dateTime = date;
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

    const photos = find('.photos');
    const photo = find('.photo');
    photo.remove();
    if (!pictures.length) photos.remove();
    for (const src of pictures) {
      const button = photo.cloneNode(true) as HTMLElement;
      const image = button.firstElementChild as HTMLImageElement;
      button.ariaLabel = `Open photo of ${title} ${version}`;
      image.src = src;
      image.addEventListener('error', () => {
        button.remove();
        if (!photos.childElementCount) photos.remove();
      });
      button.addEventListener('click', async () => {
        opened = button;
        large.src = src;
        large.alt = `${title} ${version}`;
        caption.textContent = lead;
        await large.decode().catch(() => {});
        morph(button, large, () => viewer.showModal());
      });
      photos.append(button);
    }
    return item;
  };

  const render = (feed: Release[]) => {
    const releases = feed.filter(({ app }) => names.has(app));
    items = releases.map(release);
    list.replaceChildren(...items);

    veil.inert = releases.length <= FIRST;
    older.addEventListener('click', () => {
      for (const item of items) item.inert = false;
      veil.inert = true;
      items[FIRST]?.querySelector<HTMLElement>('.logo')?.focus({ preventScroll: true });
    });
  };

  let here = true;
  feed ??= load();
  feed.then((releases) => here && render(releases));
  return () => {
    here = false;
  };
});

const FLICK = 8;
const PAUSE = 25;

eachPage(() => {
  const main = document.querySelector<HTMLElement>('main:has(> .apps)');
  const apps = main?.querySelector<HTMLElement>('.apps');
  const changelog = main?.querySelector<HTMLElement>('.changelog');
  const showcase = main?.querySelector<HTMLElement>('.showcase');
  const back = main?.querySelector<HTMLButtonElement>('.back');
  const row = apps?.querySelector<HTMLElement>(':scope > .fold');
  const [toApps, toList] = apps?.querySelectorAll<HTMLButtonElement>('.view') ?? [];
  const [left, right] = row?.querySelectorAll<HTMLButtonElement>('.step') ?? [];
  if (!main || !apps || !row || !toList || !toApps || !left || !right || !changelog || !showcase || !back) return;

  const titles = [...showcase.querySelectorAll<HTMLElement>('.title')];
  const ids = titles.map((title) => title.dataset.app);
  const names = titles.map((title) => title.querySelector('h2')?.textContent?.trim());
  const dots = [...row.querySelectorAll<HTMLButtonElement>('.dot')];
  const devices = [...showcase.querySelectorAll<HTMLElement>('.device')];
  const slides = [titles, devices];
  const videos = devices.map((device) => device.querySelector('video'));
  const swap = ms('--base');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const controller = new AbortController();
  const { signal } = controller;
  let open = 0;
  let placed = false;
  let timer = 0;
  let rewind = 0;

  const measure = () => main.style.setProperty('--travel', `${apps.offsetTop}px`);
  addEventListener('resize', measure, { signal });
  const settle = (to: boolean) => {
    if (open < 0 || to === placed) return;
    clearTimeout(rewind);
    getSelection()?.removeAllRanges();
    placed = to;
    measure();
    main.toggleAttribute('data-placed', placed);
  };

  const place = () => {
    for (const group of slides) {
      group.forEach((slide, i) => {
        slide.dataset.pos = i < open ? 'before' : i > open ? 'after' : 'current';
        slide.inert = i !== open;
      });
    }
    for (const [i, video] of videos.entries()) {
      if (!video || video === document.pictureInPictureElement) continue;
      if (i !== open || reduce.matches) {
        video.pause();
        continue;
      }
      video.currentTime = 0;
      video.play().catch(() => {});
    }
  };

  const go = (next: number) => {
    clearTimeout(rewind);
    if (next === open || next < -1 || next >= names.length) return;
    getSelection()?.removeAllRanges();
    const was = open;
    const focused = document.activeElement;
    open = next;

    main.toggleAttribute('data-open', open >= 0);
    toList.ariaPressed = String(open < 0);
    toApps.ariaPressed = String(open >= 0);
    dots.forEach((dot, i) => {
      dot.ariaCurrent = i === open ? 'true' : null;
      dot.ariaLabel = i === open ? 'Show changelog' : `Show ${names[i]}`;
    });
    left.disabled = open <= 0;
    right.disabled = open >= names.length - 1;
    place();
    if (focused?.matches(':disabled, [inert] *')) dots[open]?.focus({ preventScroll: true });
    if (was >= 0 && open >= 0) return;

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

  const close = () => {
    if (open < 0) return;
    const was = placed;
    settle(false);
    if (was && !reduce.matches) rewind = window.setTimeout(() => go(-1), swap);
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
  left.addEventListener('click', () => step(-1), { signal });
  right.addEventListener('click', () => step(1), { signal });
  back.addEventListener('click', () => settle(false), { signal });
  addEventListener(
    'keydown',
    (event) => {
      if (open < 0 || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === 'Escape') settle(false);
      if (event.key === 'ArrowRight') step(1);
      if (event.key === 'ArrowLeft') step(-1);
      if (event.key === 'ArrowDown' || event.key === 'PageDown') settle(true);
      if (event.key === 'ArrowUp' || event.key === 'PageUp') settle(false);
    },
    { signal },
  );

  for (const pop of showcase.querySelectorAll<HTMLButtonElement>('.pop')) {
    const video = pop.parentElement?.querySelector('video');
    if (!video || !document.pictureInPictureEnabled) {
      pop.remove();
      continue;
    }
    pop.addEventListener('click', () => video.requestPictureInPicture().catch(() => {}), { signal });
    video.addEventListener(
      'leavepictureinpicture',
      () => {
        if (videos.indexOf(video) === open && !reduce.matches) video.play().catch(() => {});
        else video.pause();
      },
      { signal },
    );
  }

  let last = 0;
  let moved = false;
  addEventListener(
    'wheel',
    ({ deltaX: x, deltaY: y, timeStamp: now }) => {
      if (open < 0) return;
      if (now - last > PAUSE) moved = false;
      last = now;
      if (moved || Math.max(Math.abs(x), Math.abs(y)) < FLICK) return;
      moved = true;
      if (Math.abs(x) > Math.abs(y)) step(Math.sign(x));
      else settle(y > 0);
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
