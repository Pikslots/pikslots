/**
 * Short, structured product facts used by home page sections and the open-source page.
 * Longer copy belongs in src/content. The texts themselves are in src/i18n/locales/*.json;
 * each list here is a function of `t`, the translate function for the page's language.
 */

import { site } from '@/config/site';
import type { T } from '@/i18n';

export interface Capability {
  icon: string;
  title: string;
  text: string;
}

/**
 * A capability tile in the /features/ grid. Its card opens a dialog with its recording.
 * Texts are under "capabilities.items.<id>": `title`, `text` (the card's one line),
 * `description` (two or three sentences for the dialog) and `points.<key>` (three key points).
 * The recording's own texts are under "demos.<demo>" (see src/lib/demos.ts).
 */
export interface GridCapability extends Capability {
  id: string;
  description: string;
  points: { icon: string; text: string }[];
  demo: string; // Folder in src/assets holding its recording, e.g. "services-demo".
  href?: string; // Where "Read more" goes, when there is a page about it.
}

interface CapabilityEntry {
  id: string;
  demo: string;
  icon: string;
  points: [icon: string, key: string][];
  href?: string;
}

const capabilities: CapabilityEntry[] = [
  {
    id: 'services',
    demo: 'services-demo',
    icon: 'layers',
    points: [
      ['folder-tree', 'groups'],
      ['clock', 'duration'],
      ['user-check', 'staff'],
    ],
  },
  {
    id: 'customers',
    demo: 'customer-list-demo',
    icon: 'contact',
    points: [
      ['search', 'find'],
      ['history', 'history'],
      ['notebook-pen', 'notes'],
    ],
  },
  {
    id: 'dashboard',
    demo: 'dashboard-demo',
    icon: 'layout-dashboard',
    points: [
      ['calendar-days', 'today'],
      ['calendar-range', 'week'],
      ['mouse-pointer-click', 'open'],
    ],
  },
  {
    id: 'onboarding',
    demo: 'onboarding-demo',
    icon: 'rocket',
    points: [
      ['list-ordered', 'steps'],
      ['settings-2', 'defaults'],
      ['globe', 'live'],
    ],
  },
  {
    id: 'localisation',
    demo: 'localisation-demo',
    icon: 'languages',
    points: [
      ['languages', 'language'],
      ['clock', 'clock'],
      ['calendar', 'weekStart'],
    ],
  },
  {
    id: 'search',
    demo: 'quick-search-demo',
    icon: 'search',
    points: [
      ['keyboard', 'shortcut'],
      ['users', 'everything'],
      ['corner-down-left', 'jump'],
    ],
  },
  {
    id: 'share',
    demo: 'share-booking-page-demo',
    icon: 'share-2',
    points: [
      ['send', 'channels'],
      ['link', 'copy'],
      ['code', 'embed'],
    ],
  },
  {
    id: 'audit',
    demo: 'audit-logs-demo',
    icon: 'scroll-text',
    points: [
      ['user-round-pen', 'who'],
      ['git-compare', 'what'],
      ['archive-restore', 'softDelete'],
    ],
  },
  {
    id: 'signIn',
    demo: 'sign-in-demo',
    icon: 'key-round',
    points: [
      ['key-round', 'tokens'],
      ['mail', 'reset'],
      ['monitor-smartphone', 'sessions'],
    ],
  },
  {
    id: 'storage',
    demo: 'storage-demo',
    icon: 'hard-drive',
    points: [
      ['image', 'images'],
      ['server', 'anyS3'],
      ['globe', 'served'],
    ],
  },
  {
    id: 'api',
    demo: 'api-demo',
    icon: 'book-open',
    points: [
      ['file-code', 'openapi'],
      ['play', 'tryIt'],
      ['shield-check', 'auth'],
    ],
    href: site.links.apiReference,
  },
];

/** The capability tiles in the /features/ grid, after the feature pages. */
export const getCapabilities = (t: T): GridCapability[] =>
  capabilities.map((entry) => {
    const key = (rest: string) => t(`capabilities.items.${entry.id}.${rest}`);
    return {
      id: entry.id,
      icon: entry.icon,
      title: key('title'),
      text: key('text'),
      description: key('description'),
      points: entry.points.map(([icon, point]) => ({ icon, text: key(`points.${point}`) })),
      demo: entry.demo,
      href: entry.href,
    };
  });

export interface Step {
  title: string;
  text: string;
}

export const getSteps = (t: T): Step[] => [
  {
    title: t('howItWorks.steps.setup.title'),
    text: t('howItWorks.steps.setup.text'),
  },
  {
    title: t('howItWorks.steps.share.title'),
    text: t('howItWorks.steps.share.text'),
  },
  {
    title: t('howItWorks.steps.run.title'),
    text: t('howItWorks.steps.run.text'),
  },
];

export const stack = {
  Backend: ['NestJS 11', 'PostgreSQL + Kysely', 'Redis + BullMQ', 'Socket.IO', 'JWT + bcrypt'],
  Frontend: [
    'SvelteKit',
    'Tailwind CSS v4',
    'shadcn-svelte',
    'TanStack Query',
    'Superforms + Zod',
    'FullCalendar',
  ],
  Infrastructure: [
    'Nx monorepo',
    'Bun workspaces',
    'Docker Compose',
    'GitHub Actions',
    'Vitest · Jest · Playwright',
  ],
} as const;

export const getPackages = (t: T) => [
  {
    name: 'packages/api',
    text: t('openSource.packageList.api'),
  },
  {
    name: 'packages/ui',
    text: t('openSource.packageList.ui'),
  },
  {
    name: 'packages/domain',
    text: t('openSource.packageList.domain'),
  },
  {
    name: 'packages/shared',
    text: t('openSource.packageList.shared'),
  },
  {
    name: 'packages/datetime',
    text: t('openSource.packageList.datetime'),
  },
];

export const getPrinciples = (t: T): Capability[] => [
  {
    icon: 'workflow',
    title: t('openSource.principles.useCase.title'),
    text: t('openSource.principles.useCase.text'),
  },
  {
    icon: 'database',
    title: t('openSource.principles.repository.title'),
    text: t('openSource.principles.repository.text'),
  },
  {
    icon: 'shield-check',
    title: t('openSource.principles.validate.title'),
    text: t('openSource.principles.validate.text'),
  },
  {
    icon: 'building-2',
    title: t('openSource.principles.multiTenant.title'),
    text: t('openSource.principles.multiTenant.text'),
  },
];
