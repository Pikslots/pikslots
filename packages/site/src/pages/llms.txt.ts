import type { APIRoute } from 'astro';
import { absoluteUrl, site, socialLinks } from '@/config/site';
import { getCapabilities } from '@/data/product';
import { useTranslations } from '@/i18n';
import {
  comparisonHref,
  featureHref,
  getComparisons,
  getFeatures,
  getIndustries,
  industryHref,
} from '@/lib/content';

/**
 * /llms.txt: a concise, Markdown index of the site for large language models (https://llmstxt.org).
 * It is generated from the same content collections as the pages, so it never goes stale.
 * It is written in English, the site's default language.
 */
export const GET: APIRoute = async () => {
  const t = useTranslations('en');
  const [features, industries, comparisons] = await Promise.all([
    getFeatures('en'),
    getIndustries('en'),
    getComparisons('en'),
  ]);

  const body = `# ${site.name}

> ${t('site.definition')}

Key facts:

- Pikslots is open source under the ${site.license} License and is self-hosted.
- One Pikslots setup can run many separate businesses (multi-tenant). Every business gets its own private workspace and a public booking page on its own subdomain, and never sees another business's data.
- Owners and staff manage bookings, services, classes, customers and settings from one dashboard.
- It is a TypeScript monorepo: NestJS API, SvelteKit UI, PostgreSQL, Redis and Zod contracts.
- Source code: ${site.links.github}
${socialLinks.map((link) => `- ${link.label}: ${link.href}\n`).join('')}
## Features

${features
  .map(
    (feature) =>
      `- [${feature.data.title}](${absoluteUrl(featureHref(feature))}): ${feature.data.summary}`,
  )
  .join('\n')}

## More features

${getCapabilities(t)
  .map(
    (capability) =>
      `- [${capability.title}](${absoluteUrl(`/features/#${capability.id}`)}): ${capability.description}`,
  )
  .join('\n')}

## Solutions

${industries
  .map(
    (industry) =>
      `- [${industry.data.name}](${absoluteUrl(industryHref(industry))}): ${industry.data.summary}`,
  )
  .join('\n')}

## Comparisons

${comparisons
  .map(
    (comparison) =>
      `- [${comparison.data.title}](${absoluteUrl(comparisonHref(comparison))}): ${comparison.data.summary}`,
  )
  .join('\n')}

## Project

- [Live demo](${absoluteUrl('/demo/')}): A live Pikslots dashboard at ${site.demo.url}. Sign in with ${site.demo.email} and the password ${site.demo.password}. It is a shared sandbox whose data is deleted every ${site.demo.resetHours} hours.
- [Integrations](${absoluteUrl('/integrations/')}): Umami analytics for the booking page and online payments through YooKassa are available; integrations with calendars, other payment providers (Stripe, Square and more), 1C, other analytics tools and messaging are planned.
- [Open source and self-hosting](${absoluteUrl('/open-source/')}): Architecture and tech stack. Setup instructions are in the documentation.
- [Contributors](${absoluteUrl('/contributors/')}): The founder, Afaq Javed, and the open-source contributors who build Pikslots.
- [Frequently asked questions](${absoluteUrl('/faq/')}): Short answers about the product, licensing, self-hosting and the code.
- [Documentation](${site.links.docs}): Developer documentation: quick start, architecture, backend and frontend guides, the REST API reference and the database schema. Its own index for LLMs is at ${site.links.docs}/llms.txt.
- [GitHub repository](${site.links.github}): Source code, issues and releases.

## Optional

- [Full content](${absoluteUrl('/llms-full.txt')}): Every feature page, the other features, every solution page and FAQ answer in one Markdown file.
`;

  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
