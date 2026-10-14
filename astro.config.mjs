// @ts-check
import { defineConfig } from 'astro/config';

// Static output: `pnpm build` writes plain files to dist/ that any host can serve. Links marked data-astro-prefetch
// (the section tabs) start loading on hover, so the click lands on a page that's already here.
export default defineConfig({ prefetch: true });
