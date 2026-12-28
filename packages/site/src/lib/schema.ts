/**
 * JSON-LD (schema.org) builders. Structured data is how search engines and AI answer engines
 * learn what Pikslots is, so every page passes the relevant objects to <BaseLayout schema={...}>.
 * Builders that contain text take `t`, so the data is in the same language as the page.
 */
import { absoluteUrl, site, socialLinks } from '@/config/site';
import { defaultLocale, localizePath, type Locale, type T } from '@/i18n';

type JsonLd = Record<string, unknown>;

const ORG_ID = absoluteUrl('/#organization');
const WEBSITE_ID = absoluteUrl('/#website');
const SOFTWARE_ID = absoluteUrl('/#software');

export function organizationSchema(t: T): JsonLd {
  return {
    '@type': 'Organization',
    '@id': ORG_ID,
    name: site.name,
    url: absoluteUrl('/'),
    logo: absoluteUrl('/favicon.svg'),
    description: t('site.definition'),
    sameAs: [site.links.github, ...socialLinks.map((link) => link.href)],
  };
}

export function websiteSchema(t: T, locale: Locale): JsonLd {
  return {
    '@type': 'WebSite',
    '@id': WEBSITE_ID,
    name: site.name,
    url: absoluteUrl(localizePath('/', locale)),
    description: t('site.description'),
    inLanguage: locale,
    publisher: { '@id': ORG_ID },
  };
}

export function softwareSchema(t: T, featureList: string[]): JsonLd {
  return {
    '@type': 'SoftwareApplication',
    '@id': SOFTWARE_ID,
    name: site.name,
    description: t('site.definition'),
    url: absoluteUrl('/'),
    applicationCategory: 'BusinessApplication',
    applicationSubCategory: 'Appointment scheduling software',
    operatingSystem: 'Web',
    license: site.links.license,
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    featureList: [t('seo.softwareFeature'), ...featureList],
    codeRepository: site.links.github,
    publisher: { '@id': ORG_ID },
  };
}

export function webPageSchema(page: {
  title: string;
  description: string;
  /** The page's address, already in its language ("/ru/features/"). */
  path: string;
  locale?: Locale;
}): JsonLd {
  return {
    '@type': 'WebPage',
    '@id': `${absoluteUrl(page.path)}#webpage`,
    url: absoluteUrl(page.path),
    name: page.title,
    description: page.description,
    inLanguage: page.locale ?? defaultLocale,
    isPartOf: { '@id': WEBSITE_ID },
    about: { '@id': SOFTWARE_ID },
  };
}

export interface Crumb {
  label: string;
  href: string;
}

export function breadcrumbSchema(crumbs: Crumb[]): JsonLd {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((crumb, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: crumb.label,
      item: absoluteUrl(crumb.href),
    })),
  };
}

export function faqSchema(items: { question: string; answer: string }[]): JsonLd {
  return {
    '@type': 'FAQPage',
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: { '@type': 'Answer', text: item.answer },
    })),
  };
}

/** Wraps several schema objects into one @graph document. */
export function toGraph(items: JsonLd[]): string {
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': items });
}
