/**
 * Queries for the content collections. Features, solutions and comparisons exist once per language, in
 * src/content/<collection>/<language>/<slug>.md, so every query takes the page's language.
 */
import { getCollection, type CollectionEntry } from 'astro:content';
import { defaultLocale, localizePath, locales, type Locale } from '@/i18n';

export type Feature = CollectionEntry<'features'>;
export type Industry = CollectionEntry<'industries'>;
export type Comparison = CollectionEntry<'comparisons'>;

type Entry = Feature | Industry | Comparison;

/** "ru/online-booking" -> "ru". The language is the folder the file sits in. */
const localeOf = (entry: Pick<Entry, 'id'>): Locale => {
  const folder = entry.id.split('/')[0] as Locale;
  return locales.includes(folder) ? folder : defaultLocale;
};

/** "ru/online-booking" -> "online-booking". Used in addresses; the same in every language. */
export const slugOf = (entry: Pick<Entry, 'id'>) => entry.id.split('/').pop()!;

const byOrder = <E extends { data: { order: number } }>(a: E, b: E) => a.data.order - b.data.order;

/**
 * The entries of a collection in one language. An entry that has not been translated yet is
 * shown in the default language instead of disappearing.
 */
function inLocale<E extends Entry>(entries: E[], locale: Locale): E[] {
  const fallback = entries.filter((entry) => localeOf(entry) === defaultLocale);
  const translated = entries.filter((entry) => localeOf(entry) === locale);
  return fallback
    .map((entry) => translated.find((other) => slugOf(other) === slugOf(entry)) ?? entry)
    .sort(byOrder);
}

export async function getFeatures(locale: Locale = defaultLocale): Promise<Feature[]> {
  return inLocale(await getCollection('features'), locale);
}

/** The features shown as rows on the home page, or as cards in the /features/ grid. */
export async function getFeaturesOn(
  placement: Feature['data']['placement'],
  locale: Locale = defaultLocale,
): Promise<Feature[]> {
  return (await getFeatures(locale)).filter((feature) => feature.data.placement === placement);
}

export async function getIndustries(locale: Locale = defaultLocale): Promise<Industry[]> {
  return inLocale(await getCollection('industries'), locale);
}

export async function getComparisons(locale: Locale = defaultLocale): Promise<Comparison[]> {
  return inLocale(await getCollection('comparisons'), locale);
}

export const featureHref = (feature: Pick<Feature, 'id'>) =>
  localizePath(`/features/${slugOf(feature)}/`, localeOf(feature));

export const industryHref = (industry: Pick<Industry, 'id'>) =>
  localizePath(`/for/${slugOf(industry)}/`, localeOf(industry));

export const comparisonHref = (comparison: Pick<Comparison, 'id'>) =>
  localizePath(`/compare/${slugOf(comparison)}/`, localeOf(comparison));
