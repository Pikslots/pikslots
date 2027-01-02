/**
 * Single source of truth for site-wide settings: name, links and navigation.
 * Change a value here and every page, meta tag, JSON-LD block and llms.txt picks it up.
 * Texts (tagline, descriptions, menu labels) are in src/i18n/locales/*.json.
 */

const GITHUB_REPO = 'https://github.com/Pikslots/pikslots';
/** The developer documentation (packages/docs). Links without a language code open in the visitor's language. */
const DOCS_URL = 'https://docs.pikslots.com';

export const site = {
  name: 'Pikslots',
  license: 'MIT',
  links: {
    github: GITHUB_REPO,
    facebook: 'https://www.facebook.com/people/pikslots/61598124441218/', // leave empty to hide it
    linkedin: 'https://www.linkedin.com/company/pikslots', // leave empty to hide it
    docs: DOCS_URL,
    docsArchitecture: `${DOCS_URL}/docs/architecture/overview`,
    docsDeployment: `${DOCS_URL}/docs/self-hosting/overview`,
    docsUmami: `${DOCS_URL}/docs/integrations/umami`,
    docsYookassa: `${DOCS_URL}/docs/integrations/yookassa`,
    apiReference: `${DOCS_URL}/reference`,
    knownLimitations: `${DOCS_URL}/docs/reference/known-limitations`,
    issues: `${GITHUB_REPO}/issues`,
    license: 'https://opensource.org/licenses/MIT',
    contributing: `${DOCS_URL}/docs/guides/contributing`,
    /** Setup instructions live in the docs, not on this site. */
    quickStart: `${DOCS_URL}/docs/get-started/quick-start`, // developer setup: runs the code on your machine
    getStarted: `${DOCS_URL}/docs/self-hosting/install`, // installs pikslots with Docker Compose; linked from /demo/ and llms-full.txt
    /**
     * URL of a hosted dashboard, e.g. 'https://app.pikslots.com'.
     * Leave empty to hide the "Sign in" link in the header.
     */
    app: '',
  },
  /**
   * The public demo: a pikslots dashboard anyone can sign in to with one shared account. All its
   * data is deleted every `resetHours` hours. Shown on /demo/, which every main call-to-action button opens.
   */
  demo: {
    url: 'https://app.pikslots.com',
    email: 'demo@pikslots.com',
    password: 'pikslots',
    resetHours: 24,
  },
  /**
   * Umami analytics. The script is only added to production builds, and it only reports visits on
   * `domains`. The events it records are
   * listed in src/scripts/analytics.ts. Leave `websiteId` empty to switch analytics off.
   */
  analytics: {
    src: 'https://analytics.afaqjaved.com/script.js',
    websiteId: '50038c6f-3d7d-4cfd-abdd-4c7139f00ab3',
    domains: 'pikslots.com', // Umami ignores visits on any other host, such as a production build previewed on localhost.
  },
} as const;

export interface SocialLink {
  network: 'linkedin' | 'facebook'; // picks the icon in SocialIcon.astro
  label: string;
  href: string;
}

const SOCIAL_LINKS: SocialLink[] = [
  { network: 'linkedin', label: 'LinkedIn', href: site.links.linkedin },
  { network: 'facebook', label: 'Facebook', href: site.links.facebook },
];

/** Social profiles shown as icons in the footer, in this order. Empty links are left out. */
export const socialLinks = SOCIAL_LINKS.filter((link) => link.href !== '');

export interface NavItem {
  /** Translation key of the label, e.g. "nav.features". */
  key: string;
  /** Path in the default language. Components put it into the page's language. */
  href: string;
}

export const mainNav: NavItem[] = [
  { key: 'nav.features', href: '/features/' },
  { key: 'nav.solutions', href: '/for/' },
  { key: 'nav.compare', href: '/compare/' },
  { key: 'nav.integrations', href: '/integrations/' },
  { key: 'nav.openSource', href: '/open-source/' },
  { key: 'nav.contributors', href: '/contributors/' },
  { key: 'nav.faq', href: '/faq/' },
];

/** Builds an absolute URL on the configured site origin. */
export function absoluteUrl(path: string): string {
  return new URL(path, import.meta.env.SITE).toString();
}
