// The header clock, in St. John's time. Clicking it opens a card below it with whether I'm likely online, the full
// dial and the 24-hour time; clicking either again, anywhere else, or pressing Escape closes it. The header's tools
// persist between pages (Page.astro), so this sets up once.

const ONLINE = { from: 8, to: 23 }; // the hours I'm usually up, St. John's time
const format = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/St_Johns',
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

const clock = document.querySelector<HTMLElement>('[data-clock]');
const trigger = clock?.querySelector<HTMLButtonElement>('.trigger');
const card = clock?.querySelector<HTMLButtonElement>('.card');

if (clock && trigger && card) {
  const date = clock.querySelector('[data-date]');
  const status = clock.querySelector('[data-status]');
  const digits = clock.querySelector('[data-digits]');

  const tick = () => {
    const parts = format.formatToParts(new Date());
    const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? '';
    const hour = Number(part('hour'));
    const minute = Number(part('minute'));
    const second = Number(part('second'));
    clock.style.setProperty('--hour', `${(hour % 12) * 30 + minute / 2}deg`);
    clock.style.setProperty('--minute', `${minute * 6 + second / 10}deg`);
    clock.style.setProperty('--second', `${second * 6}deg`);

    const day = `${part('month')} ${part('day')}`;
    const time = `${part('hour')}:${part('minute')}`; // '09:05'
    const online = hour >= ONLINE.from && hour < ONLINE.to;
    if (date) date.textContent = day;
    if (status) status.textContent = online ? 'Online' : 'Offline';
    if (digits) digits.textContent = time;
    clock.toggleAttribute('data-online', online);
    trigger.setAttribute('aria-label', `Open clock, ${day}, ${time} in St. John's`);
    card.setAttribute('aria-label', `Close clock, ${day}, ${time} in St. John's, ${online ? 'online' : 'offline'}`);

    setTimeout(tick, 1000 - (Date.now() % 1000)); // on the second
  };

  const show = (open: boolean) => {
    const refocus = open || card.contains(document.activeElement);
    clock.toggleAttribute('data-open', open);
    trigger.setAttribute('aria-expanded', String(open));
    if (refocus) (open ? card : trigger).focus();
  };

  trigger.addEventListener('click', () => show(!clock.hasAttribute('data-open')));
  card.addEventListener('click', () => show(false));
  document.addEventListener('pointerdown', (event) => {
    if (!clock.hasAttribute('data-open')) return;
    if (event.target instanceof Node && clock.contains(event.target)) return;
    show(false);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && clock.hasAttribute('data-open')) show(false);
  });

  tick();
  clock.dataset.ready = '';
}
