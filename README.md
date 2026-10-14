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
src/layouts/Page.astro   every page: photo, name, tagline, the section tabs, then the section
src/pages/              the sections: index.astro (About), projects.astro, contact.astro
src/content/about.md     the about text
src/scripts/glass.ts     liquid glass: the lens at the rim of every .glass panel (Chromium)
src/components/PlayableName.astro  my name as a banjo, with a speaker to turn it on (not in use yet)
src/scripts/name.ts      the banjo: each letter a plucked string, Enter strums it
src/scripts/preview.ts   the card that trails the pointer over anything with data-preview
src/styles/global.css    tokens and all styles
```

**Tokens.** Every colour, size and gap comes from the block at the top of `global.css`. Text is 15px Inter throughout; the name steps up in weight, not size, and asides (`*like this*`) step down to 13px. Space runs on a 4px scale where each step has one job: 4 ties a line to the line under it, 24 holds things off the screen's edges, 32 separates blocks, 96 sits above and below the page. Two widths, after Gavin Nelson's, both centred: text sits in a 608px column (`--col`), and anything with `class="wide"` breaks out to 832px (`--wide`) for media and grids.

**Glass.** Any element with `class="glass"` is frosted paper: a 60% tint of the page over an 8px blur, glints on the rim, a soft lift (`--glass`, `--glass-edge`). In Chromium, `glass.ts` also bends whatever's behind its rim like a convex lens, with a displacement map built for that panel's size and corner radius.

**Links.** After grizz.fyi: the text's own colour on a 1px underline of that colour at 32%, firming to 56% under the pointer.

**Previews.** `<a data-preview="/previews/thing.mp4">` shows that image or video (`.mp4`, `.webm`, `.mov`) in a card that trails the pointer, eases after it and leans into sideways moves. Files live in `public/previews/`.
