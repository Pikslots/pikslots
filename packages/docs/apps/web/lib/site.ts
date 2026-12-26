/**
 * Site-wide settings. Texts (tagline, descriptions, labels) are in `dictionaries/<locale>.json`.
 */
const GITHUB_REPO = "https://github.com/Pikslots/pikslots"

export const site = {
  name: "Pikslots",
  /** Production origin, for absolute links (metadata, llms.txt). Override with DOCS_URL at build time. */
  url: (process.env.DOCS_URL ?? "https://docs.pikslots.com").replace(/\/+$/, ""),
  website: "https://pikslots.com",
  github: GITHUB_REPO,
  issues: `${GITHUB_REPO}/issues`,
  /** Where this app lives in the repository, for "Edit on GitHub" links. */
  editBase: `${GITHUB_REPO}/blob/main/packages/docs/apps/web`,
  license: "MIT",
  /**
   * Umami analytics. The script is only added to production builds. The events it records are
   * listed in lib/analytics.ts. Leave `websiteId` empty to switch analytics off.
   */
  analytics: {
    src: "https://analytics.afaqjaved.com/script.js",
    websiteId: "254fee82-984f-4dd0-85e0-83e57207d278",
    domains: "docs.pikslots.com", // Umami ignores visits on any other host, such as a production build served on localhost.
  },
}
