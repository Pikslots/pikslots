import type { APIRoute } from 'astro';
import { absoluteUrl, site } from '@/config/site';
import { getFaqs } from '@/data/faqs';
import { getCapabilities, getPackages, stack } from '@/data/product';
import { useTranslations } from '@/i18n';
import { featureHref, getFeatures, getIndustries, industryHref } from '@/lib/content';

/** Pushes Markdown headings in content bodies down so they nest under the page heading. */
const demote = (markdown: string | undefined) => (markdown ?? '').trim().replace(/^#/gm, '##');

/**
 * /llms-full.txt: the complete site content as one Markdown document, for language models that
 * want everything in a single request.
 */
export const GET: APIRoute = async () => {
  const t = useTranslations('en');
  const [features, industries] = await Promise.all([getFeatures('en'), getIndustries('en')]);
  const faqs = getFaqs(t);

  const featureSections = features.map(
    (feature) => `## ${feature.data.title}

Source: ${absoluteUrl(featureHref(feature))}

${feature.data.summary}

${feature.data.highlights.map((item) => `- **${item.title}:** ${item.text}`).join('\n')}

${demote(feature.body)}`,
  );

  const industrySections = industries.map(
    (industry) => `## ${industry.data.title}

Source: ${absoluteUrl(industryHref(industry))}

${industry.data.summary}

Suited to: ${industry.data.examples.join(', ')}.

${industry.data.solutions.map((item) => `- **${item.title}:** ${item.text}`).join('\n')}

${demote(industry.body)}`,
  );

  const body = `# ${site.name}

> ${t('site.definition')}

Website: ${absoluteUrl('/')}
Source code: ${site.links.github}
License: ${site.license}

---

# Features

${featureSections.join('\n\n---\n\n')}

---

# More features

${getCapabilities(t)
  .map(
    (capability) => `## ${capability.title}

Source: ${absoluteUrl(`/features/#${capability.id}`)}

${capability.description}

${capability.points.map((point) => `- ${point.text}`).join('\n')}`,
  )
  .join('\n\n')}

---

# Solutions

${industrySections.join('\n\n---\n\n')}

---

# Open source and self-hosting

Source: ${absoluteUrl('/open-source/')}

## Running it yourself

Setup, configuration and deployment are covered in the documentation: ${site.links.quickStart}

## Packages

${getPackages(t)
  .map((pkg) => `- \`${pkg.name}\`: ${pkg.text}`)
  .join('\n')}

## Tech stack

${Object.entries(stack)
  .map(([group, items]) => `- **${group}:** ${items.join(', ')}`)
  .join('\n')}

---

# Frequently asked questions

${faqs.map((faq) => `## ${faq.question}\n\n${faq.answer}`).join('\n\n')}
`;

  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
