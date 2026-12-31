import { convert } from 'html-to-text';
import type { HtmlToTextOptions } from 'html-to-text';

const OPTIONS: HtmlToTextOptions = {
  wordwrap: false, // mail clients wrap to their own width
  formatters: {
    // Something drawn with markup, such as the logo: written as its label, not as the pieces it is drawn from
    ariaLabel: (elem, _walk, builder) => {
      const label = (elem.attribs as Record<string, string | undefined>)[
        'aria-label'
      ];
      if (label) builder.addInline(label);
    },
    // A value that was replaced, struck through in the HTML: plain text can't strike it, so it says so
    previousValue: (elem, walk, builder) => {
      builder.addInline('Was: ');
      walk(elem.children, builder);
    },
  },
  selectors: [
    { selector: '[role="img"]', format: 'ariaLabel' },
    { selector: 'span.previous', format: 'previousValue' },
    {
      selector: 'table', // the details table: one row per line, heading then value
      format: 'dataTable',
      options: { uppercaseHeaderCells: false },
    },
    { selector: 'a', options: { hideLinkHrefIfSameAsText: true } },
  ],
};

/**
 * The plain-text version of an email, made from its HTML. Sent along with the
 * HTML so that mail servers and clients don't make their own, which spells
 * the logo out letter by letter.
 */
export function emailHtmlToText(html: string): string {
  return convert(html, OPTIONS);
}
