// The work list. One glass springs to whichever project is hovered, drifting and tilting a little
// toward the pointer, while that project's preview crossfades in beside the list. Hover screens only; anywhere else
// it's a plain list of links.

import { animate, MotionGlobalConfig } from 'motion';
import { eachPage } from './site';

const RECT = { type: 'spring', duration: 0.72, bounce: 0.22 } as const;
const FADE = { duration: 0.8 };
const TILT = { type: 'spring', duration: 0.45, bounce: 0.06 } as const;
const DRIFT = { type: 'spring', duration: 0.6, bounce: 0.15 } as const;
const SETTLE = { type: 'spring', duration: 0.6, bounce: 0 } as const; // the text, and the preview's image
const CAPTION_IN = { type: 'spring', stiffness: 100, damping: 20, mass: 1, delay: 0.38 } as const; // image 98% in
const CAPTION_OUT = { duration: 0.16 };
const SHOT_IN = { opacity: 1, filter: 'blur(0px)', scale: 1 };
const SHOT_OUT = { opacity: 0, filter: 'blur(10px)', scale: 0.97 };
const LINGER = 500; // ms after the pointer leaves a project before the glass and preview go
const DRIFT_X = 12; // px at the project's edge
const DRIFT_Y = 8;
const TEXT_SHARE = 0.18; // of the glass's drift

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
MotionGlobalConfig.skipAnimations = reduce;

const clamp = (value: number, min = -1, max = 1) => Math.min(max, Math.max(min, value));
const soften = (value: number) => Math.sign(value) * (1 - Math.sqrt(1 - Math.abs(value))); // eases off toward ±1

eachPage(() => {
  const list = document.querySelector<HTMLElement>('.projects');
  const glass = list?.querySelector<HTMLElement>('.glass');
  const showcase = document.querySelector<HTMLElement>('.showcase');
  if (!list || !glass || !showcase || !matchMedia('(any-hover: hover)').matches) return;

  const projects = [...list.querySelectorAll<HTMLElement>('.project')];
  const shots = [...showcase.querySelectorAll<HTMLElement>('.shot')];
  let active: number | null = null; // the project the glass and preview are showing
  let last = 0; // the project the glass was last on; the tilt is measured against it
  let timer = 0;

  animate(shots, SHOT_OUT, { duration: 0 });

  const place = (i: number) => {
    const project = projects[i];
    if (!project) return;
    const { offsetTop: top, offsetLeft: left, offsetWidth: width, offsetHeight: height } = project;
    animate(glass, { top, left, width, height }, RECT);
  };

  const shiftText = (i: number | null, x = 0, y = 0) => {
    const text = i === null ? null : projects[i]?.querySelector('.text');
    if (text) animate(text, { x, y }, SETTLE);
  };

  const show = (i: number) => {
    const shot = shots[i];
    if (!shot) return;
    animate(shot, SHOT_IN, SETTLE);
    const caption = shot.querySelector('figcaption');
    if (caption) animate(caption, { opacity: [0, 1], y: [4, 0] }, CAPTION_IN);
  };

  const hide = (i: number | null) => {
    const shot = i === null ? null : shots[i];
    if (!shot) return;
    animate(shot, SHOT_OUT, SETTLE);
    const caption = shot.querySelector('figcaption');
    if (caption) animate(caption, { opacity: 0, y: 2 }, CAPTION_OUT);
  };

  // level with the top of the list, or centred on screen once the list has scrolled up past that
  const position = () => {
    const image = active === null ? null : shots[active]?.querySelector('img');
    const listTop = projects[0]?.getBoundingClientRect().top ?? 0;
    if (image) showcase.style.top = `${Math.max(listTop, (innerHeight - image.offsetHeight) / 2)}px`;
  };

  const enter = (i: number) => {
    clearTimeout(timer);
    if (i === active) return;
    hide(active);
    shiftText(active);
    active = last = i;
    place(i);
    animate(glass, { opacity: 1 }, FADE);
    show(i);
    position();
  };

  const leave = () => {
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      animate(glass, { opacity: 0 }, FADE);
      hide(active);
      shiftText(active);
      active = null;
    }, LINGER);
  };

  const lean = (event: PointerEvent) => {
    const project = projects[last];
    if (event.pointerType !== 'mouse' || !project) return;
    const box = list.getBoundingClientRect();
    const width = project.offsetWidth;
    const height = project.offsetHeight;
    // -1 to 1, from the project's centre to its edges
    const across = clamp((event.clientX - box.left - project.offsetLeft - width / 2) / (width / 2));
    const down = clamp((event.clientY - box.top - project.offsetTop - height / 2) / (height / 2));
    const tilt = Math.min(1.6, 0.7 + 0.18 * Math.max(1, width / height)); // deg; wider projects tilt further
    const x = DRIFT_X * soften(across);
    const y = DRIFT_Y * soften(down);
    glass.style.transformOrigin = `${50 + 20 * across}% ${50 + 20 * down}%`;
    animate(glass, { rotateX: -tilt * down, rotateY: 0.8 * across }, TILT);
    animate(glass, { x, y }, DRIFT);
    shiftText(active, x * TEXT_SHARE, y * TEXT_SHARE);
  };

  const rest = () => {
    animate(glass, { rotateX: 0, rotateY: 0 }, TILT);
    animate(glass, { x: 0, y: 0 }, DRIFT);
    shiftText(active);
  };

  projects.forEach((project, i) => {
    project.addEventListener('pointerenter', (event) => {
      if (event.pointerType === 'mouse') enter(i);
    });
    project.addEventListener('pointerleave', leave);
    project.addEventListener('focus', () => {
      if (project.matches(':focus-visible')) enter(i);
    });
    project.addEventListener('blur', leave);
  });
  if (!reduce) {
    list.addEventListener('pointermove', lean);
    list.addEventListener('pointerleave', rest);
  }

  const controller = new AbortController();
  const { signal } = controller;
  addEventListener('scroll', position, { passive: true, signal });
  addEventListener(
    'resize',
    () => {
      if (active !== null) place(active);
      position();
    },
    { signal },
  );

  return () => {
    clearTimeout(timer);
    controller.abort();
  };
});
