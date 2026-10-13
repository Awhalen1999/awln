# awln

My site: one page, about me. After [grizz.fyi](https://grizz.fyi) and [nelson.co](https://nelson.co): one typeface, one reading size, a 4px spacing scale.

**Stack:** Astro 7 + TypeScript (strict), plain CSS with tokens, Inter (variable) via Fontsource. Static output, so `dist/` runs on any host.

```sh
pnpm install
pnpm dev       # http://localhost:4321
pnpm build     # astro check (types) + static build to dist/
```

## Layout

```
src/pages/index.astro    the page: signature, theme toggle, photo, name, tagline, then the about text
src/content/about.md     the about text
src/scripts/theme.ts     the light/dark toggle
src/scripts/preview.ts   the card that trails the pointer over anything with data-preview
src/styles/global.css    tokens and all styles
```

**Tokens.** Every colour, size and gap comes from the block at the top of `global.css`. Text is 15px throughout; the name steps up in weight, not size, and asides (`*like this*`) step down to 13px. Space runs on a 4px scale where each step has one job: 4 ties a line to the line under it, 24 holds things off the screen's edges, 32 separates blocks, 96 sits above and below the page.

**Links.** After grizz.fyi: the text's own colour on a 1px underline of that colour at 32%, firming to 56% under the pointer.

**Previews.** `<a data-preview="/previews/thing.mp4">` shows that image or video (`.mp4`, `.webm`, `.mov`) in a card that trails the pointer, eases after it and leans into sideways moves. Files live in `public/previews/`.
