/**
 * Content collections: the long-form pages (features and solutions), written in Markdown and
 * validated by the schemas below. Each collection has one folder per language:
 *
 *   src/content/features/en/online-booking.md
 *   src/content/features/ru/online-booking.md
 *
 * The file name is the page's address and must be the same in every language. Short interface
 * texts are not here; they are in src/i18n/locales/*.json.
 */
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const point = z.object({
  /** Lucide icon name, e.g. "calendar-check". See https://lucide.dev/icons */
  icon: z.string().optional(),
  title: z.string(),
  text: z.string(),
});

const features = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/features' }),
  schema: ({ image }) =>
    z.object({
      /** Page H1 and card title. */
      title: z.string(),
      /** Short label for navigation and chips. */
      label: z.string(),
      /** One-line benefit statement shown under the title. */
      tagline: z.string(),
      /** Meta description, under ~160 characters. */
      description: z.string().max(170),
      /** Answer-first summary: what this feature is, in two or three plain sentences. */
      summary: z.string(),
      icon: z.string(),
      order: z.number(), // Position among the features with the same `placement`.
      placement: z.enum(['home', 'grid']), // "home": a feature row on the home page. "grid": a card in the /features/ grid.
      demo: z.string().optional(), // Folder in src/assets holding its recording, e.g. "branding-demo". Played in the grid dialog.
      /** Product imagery. See src/components/ui/FeatureVisual.astro for the layouts. */
      visual: z.object({
        layout: z.enum(['cards', 'window']),
        image: image(),
        /** The same screen in dark mode, shown when the site is in dark mode. */
        imageDark: image().optional(),
        alt: z.string(),
        /** Address shown in the browser frame ("window" layout). */
        url: z.string().optional(),
        /** A second, smaller screenshot layered over the first. */
        inset: image().optional(),
        insetDark: image().optional(),
        insetAlt: z.string().optional(),
        /** A small floating chip that points out one thing. */
        callout: z.object({ icon: z.string(), title: z.string(), text: z.string() }).optional(),
      }),
      highlights: z.array(point).min(3),
    }),
});

const industries = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/industries' }),
  schema: z.object({
    /** Short name, e.g. "Salons & barbershops". */
    name: z.string(),
    /** Page H1. */
    title: z.string(),
    /** Meta description, under ~160 characters. */
    description: z.string().max(170),
    /** Answer-first summary shown under the H1. */
    summary: z.string(),
    icon: z.string(),
    order: z.number(),
    /** Kinds of businesses this page speaks to. */
    examples: z.array(z.string()),
    challenges: z.array(point).min(2),
    solutions: z.array(point).min(3),
    /** Features to link from this page, by file name (e.g. "online-booking"). */
    features: z.array(z.string()),
  }),
});

export const collections = { features, industries };
