# awln

The core of the site: a ring of ticks you drag, fling or scroll. Clicking a label zooms the camera onto the ring and that stop's page focuses in underneath. Everything else is placeholder.

**Stack:** Astro 7 + TypeScript (strict), plain CSS with tokens, Markdown content collections, Inter (variable) via Fontsource. Static output, so `dist/` runs on any host.

```sh
pnpm install
pnpm dev       # http://localhost:4321
pnpm build     # astro check (types) + static build to dist/
```

## Layout

```
src/content/stops/*.md   one file per stop; file order = ring order
src/content.config.ts    schema: title, kind (section | item), meta (an item's year), media
src/pages/index.astro    the page: wheel, pages, corner (sound, theme)
src/scripts/wheel.ts     the wheel: physics, drawing, input (canvas ticks, DOM labels)
src/scripts/click.ts     the picker click, synthesised once and replayed
src/styles/global.css    tokens and all styles
```

**Content.** Sections are `NN-00-name.md` and their items are `NN-MM-name.md`. Ticks are spaced automatically. Items sit 12° apart and sections share the rest of the ring, so adding or removing files just works.

**Motion.** The zoom spring, the tick stretch and the fling glide are fitted frame by frame to a reference recording; the constants are documented at the top of `wheel.ts`. Ticks behave like bristles: they lean against the spin and get plucked by the needle. The animation loop only runs while something moves. Everything else shares one vocabulary: things leave with a fast fade (.12s) and arrive by focusing in (.3s: fade, a 6px blur clearing, a few px of rise). A page waits for the wheel to land before it focuses in, whether you zoomed in or turned the dial while reading.

**Input.** Scroll is read one gesture at a time (a burst of wheel events, momentum included), and the gesture's first event fixes the device and the direction for the whole burst. A mouse wheel steps one stop per notch; a trackpad moves the wheel 1:1 and settles on the nearest stop. Zoomed in, vertical scroll always scrolls the page and only sideways turns the wheel, so reading never flips a page. Pinch, and ⌘/ctrl/alt with the arrow keys, are left to the browser.

**Reading.** As a page scrolls up over the dial, the wheel rolls back (up, smaller, softer, fainter; `--read`, set from scroll, drives it in CSS, so scrolling never redraws the canvas). Text scrolls plainly to the screen's edges. Everything keeps the same 24px (`--gap`) off the screen's edges. Hovers are minimal: buttons take the pointer, links in text firm their underline.

**Not done yet:** a phone layout (labels collide below ~700px wide), real content and media.
