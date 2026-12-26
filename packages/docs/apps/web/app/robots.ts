import type { MetadataRoute } from "next"
import { site } from "@/lib/site"

export const dynamic = "force-static" // Built once at build time: the site is a static export, written to out/robots.txt.

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: `${site.url}/sitemap.xml`, // site.url, so a DOCS_URL override points at its own sitemap.
  }
}
