/**
 * The integrations shown on /integrations/, grouped by category.
 * Names and descriptions are in src/i18n/locales/*.json under "integrations.items.<id>", and
 * category titles under "integrations.categories.<id>".
 *
 * To add one: put its logo in src/assets/integrations/ as an SVG, add an entry below, then its
 * `name` and `text` to each locale file. Set `available: true` once it ships, which removes the
 * "Coming soon" badge.
 *
 * An available integration can also have `demo` (a recording in src/assets/<demo>/, played by
 * FlowDemo) and `docs` (its page in the documentation). With a recording the card opens a dialog
 * with both; with only `docs` it links to the documentation.
 */
import { site } from '@/config/site';
import type { T } from '@/i18n';

/** Brand logos, inlined at build time. */
const logos = import.meta.glob<string>('../assets/integrations/*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
});

const logo = (file: string): string => {
  const svg = logos[`../assets/integrations/${file}.svg`];
  if (!svg) throw new Error(`Missing integration logo "${file}.svg" in src/assets/integrations`);
  return svg;
};

interface Entry {
  id: string;
  /** File name in src/assets/integrations, without ".svg". */
  logo?: string;
  /** Lucide icon name, for integrations that have no brand logo. */
  icon?: string;
  /** Colour for single-colour logos, which are drawn in `currentColor`. */
  color?: string;
  available?: boolean;
  /** Folder in src/assets holding a recording of the integration, e.g. "umami-demo". */
  demo?: string;
  /** Its page in the documentation. */
  docs?: string;
}

const categories: { id: string; items: Entry[] }[] = [
  {
    id: 'calendars',
    items: [
      { id: 'googleCalendar', logo: 'google-calendar' },
      { id: 'outlookCalendar', logo: 'outlook-calendar' },
      { id: 'yandexCalendar', logo: 'yandex' },
      { id: 'appleCalendar', logo: 'apple', color: '#000000' },
    ],
  },
  {
    id: 'payments',
    items: [
      {
        id: 'yookassa',
        logo: 'yookassa',
        color: '#0070f0',
        available: true,
        docs: site.links.docsYookassa,
      },
      { id: 'stripe', logo: 'stripe' },
      { id: 'square', logo: 'square', color: '#000000' },
      { id: 'paypal', logo: 'paypal' },
      { id: 'tbank', logo: 'tbank', color: '#333333' },
      { id: 'sbp', logo: 'sbp', color: '#1d1346' },
      { id: 'sberpay', logo: 'sber', color: '#21a038' },
    ],
  },
  {
    id: 'accounting',
    items: [{ id: 'onec', logo: '1c' }],
  },
  {
    id: 'analytics',
    items: [
      { id: 'googleAnalytics', logo: 'google-analytics' },
      { id: 'yandexMetrica', logo: 'yandex' },
      {
        id: 'umami',
        logo: 'umami',
        color: '#000000',
        available: true,
        demo: 'umami-demo',
        docs: site.links.docsUmami,
      },
      { id: 'plausible', logo: 'plausible' },
    ],
  },
  {
    id: 'communication',
    items: [
      { id: 'telegram', logo: 'telegram' },
      { id: 'whatsapp', logo: 'whatsapp' },
      { id: 'zoom', logo: 'zoom' },
      { id: 'googleMeet', logo: 'google-meet' },
    ],
  },
  {
    id: 'automation',
    items: [
      { id: 'zapier', logo: 'zapier' },
      { id: 'webhooks', icon: 'webhook', color: '#c73a63' },
    ],
  },
];

export interface Integration {
  id: string;
  name: string;
  text: string;
  /** Inline SVG markup of the brand logo. */
  svg?: string;
  icon?: string;
  color?: string;
  available: boolean;
  demo?: string;
  docs?: string;
}

export interface IntegrationCategory {
  id: string;
  title: string;
  lead: string;
  items: Integration[];
}

export const getIntegrations = (t: T): IntegrationCategory[] =>
  categories.map((category) => ({
    id: category.id,
    title: t(`integrations.categories.${category.id}.title`),
    lead: t(`integrations.categories.${category.id}.lead`),
    items: category.items.map((item) => ({
      id: item.id,
      name: t(`integrations.items.${item.id}.name`),
      text: t(`integrations.items.${item.id}.text`),
      svg: item.logo ? logo(item.logo) : undefined,
      icon: item.icon,
      color: item.color,
      available: item.available ?? false,
      demo: item.demo,
      docs: item.docs,
    })),
  }));
