import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// One file per stop on the wheel. Files sort by name, so the ring order is the file order:
// sections are `NN-00-name.md`, their items `NN-MM-name.md`.
const stops = defineCollection({
  loader: glob({ base: './src/content/stops', pattern: '*.md' }),
  schema: z.object({
    title: z.string(),
    kind: z.enum(['section', 'item']),
    meta: z.string().optional(), // an item's year, shown under its label and above its title
    media: z.boolean().default(false), // items with an image slot above the title
  }),
});

export const collections = { stops };
