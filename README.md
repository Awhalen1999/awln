# awln

The core of the site: a ring of ticks you drag, fling or scroll. Clicking a label zooms the camera onto the ring and that stop's page focuses in underneath. Everything else is placeholder.

**Stack:** Astro 7 + TypeScript (strict), plain CSS with tokens, Markdown content collections, DM Mono via Fontsource. Static output, so `dist/` runs on any host.

```sh
pnpm install
pnpm dev       # http://localhost:4321
pnpm build     # astro check (types) + static build to dist/
```

## Layout

```
src/content/stops/*.md   one file per stop; file order = ring order
src/content.config.ts    schema: title, kind (section | item), meta, media
src/pages/index.astro    the page: wheel, pages, glass edges, dock
src/scripts/wheel.ts     the wheel: physics, drawing, input (canvas ticks, DOM labels)
src/scripts/click.ts     the picker click, synthesised once and replayed
src/styles/global.css    tokens and all styles
```

**Content.** Sections are `NN-00-name.md` and their items are `NN-MM-name.md`. Ticks are spaced automatically. Items sit 12° apart and sections share the rest of the ring, so adding or removing files just works.

**Motion.** The zoom spring, the tick stretch and the fling glide are fitted frame by frame to a reference recording; the constants are documented at the top of `wheel.ts`. Ticks behave like bristles: they lean against the spin and get plucked by the needle. The animation loop only runs while something moves.

**Glass.** While you read, the edges use a progressive blur: stacked `backdrop-filter` layers, each masked to a band nearer the edge, under a light tint. The dock is a single blurred, saturated pill with a specular rim.

**Not done yet:** a phone layout (labels collide below ~700px wide), dark mode, real content and media.
