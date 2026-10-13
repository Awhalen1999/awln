import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// One file per stop on the wheel. Files sort by name, so the ring order is the file order:
// sections are `NN-00-name.md`, their items `NN-MM-name.md`.
const stops = defineCollection({
  loader: glob({ base: './src/content/stops', pattern: '*.md' }),
  schema: ({ image }) => z.object({
    title: z.string(),
    kind: z.enum(['section', 'item']),
    meta: z.string().optional(), // an item's year, shown under its label and above its title
    media: z.boolean().default(false), // items with an image slot above the title
    heading: z.string().optional(), // the page's heading, when it isn't the label (About me → my name)
    photo: image().optional(), // a round photo above the heading
    tagline: z.string().optional(), // a line under the heading, like a role under a name; may hold a link
  }),
});

export const collections = { stops };
