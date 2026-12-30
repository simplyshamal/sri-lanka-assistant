import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { REGIONS, TYPES } from './lib/taxonomy';

// Entry ids look like "ru/sigiriya": the folder is the language.
const load = (name: string) => glob({ base: './src/content', pattern: `*/${name}/*.md`, generateId: ({ entry }) => entry.replace(`/${name}/`, '/').replace(/\.md$/, '') });

const places = defineCollection({
  loader: load('places'),
  schema: z.object({
    title: z.string(),
    tagline: z.string(),
    region: z.enum(REGIONS),
    types: z.array(z.enum(TYPES)).min(1),
    lat: z.number().min(5.8).max(9.9),
    lon: z.number().min(79.5).max(82),
    order: z.number(),
    time: z.string(),
    price: z.string(),
    near: z.array(z.string()),
  }),
});

const guides = defineCollection({
  loader: load('guides'),
  schema: z.object({
    title: z.string(),
    tagline: z.string(),
    icon: z.string(),
    order: z.number(),
    sources: z.array(z.tuple([z.string(), z.string()])),
    // Set only after comparing the facts in the article with sources.
    checked: z.coerce.date().optional(),
  }),
});

export const collections = { places, guides };
