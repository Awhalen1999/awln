const TITLES = [
  'hey, where are you going?',
  'come back :(',
  'new tab? in this economy?',
  'even the favicon is sad now',
];

let title = document.title;

document.addEventListener('visibilitychange', () => {
  const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (icon) icon.href = document.hidden ? '/favicon-sad.png' : '/favicon-happy.png';
  if (document.hidden) {
    title = document.title;
    document.title = TITLES[Math.floor(Math.random() * TITLES.length)] ?? title;
  } else {
    document.title = title;
  }
});
