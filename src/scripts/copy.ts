// A link with data-copy copies that text instead of following its href, and is marked data-copied for a moment for its
// page to show (Connect's tick). Its status child says so to screen readers. Without the clipboard, the link works as a link.

import { eachPage, ms } from './site';

const SHOWN = 1500; // ms the note stays

eachPage(() => {
  const links = document.querySelectorAll<HTMLAnchorElement>('a[data-copy]');
  if (!links.length) return;
  const controller = new AbortController();
  const timers: number[] = [];

  for (const link of links) {
    const note = link.querySelector<HTMLElement>('[role=status]');
    link.addEventListener(
      'click',
      (event) => {
        if (!navigator.clipboard) return;
        event.preventDefault();
        navigator.clipboard.writeText(link.dataset.copy ?? '').then(
          () => {
            if (note) note.textContent = 'Copied';
            link.dataset.copied = '';
            timers.forEach(clearTimeout);
            timers.length = 0;
            timers.push(
              window.setTimeout(() => delete link.dataset.copied, SHOWN),
              // once it has faded
              window.setTimeout(() => {
                if (note) note.textContent = '';
              }, SHOWN + ms('--base')),
            );
          },
          () => (location.href = link.href),
        );
      },
      { signal: controller.signal },
    );
  }

  return () => {
    controller.abort();
    timers.forEach(clearTimeout);
  };
});
