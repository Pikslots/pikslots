import { site } from "./site"

/** `@VERSION@` becomes the current release; `!@VERSION@` stays `@VERSION@`, for pages that explain the placeholder. */
const PLACEHOLDER = /!?@VERSION@/g

/** Puts the current release into a page's text. */
export function applyRelease(text: string): string {
  return text.replace(PLACEHOLDER, (match) => (match.startsWith("!") ? match.slice(1) : site.release))
}

interface MdastNode {
  type: string
  value?: string
  url?: string
  children?: MdastNode[]
}

function replace(node: MdastNode): void {
  if (typeof node.value === "string") node.value = applyRelease(node.value)
  if (typeof node.url === "string") node.url = applyRelease(node.url)
  node.children?.forEach(replace)
}

/**
 * Replaces `@VERSION@` with `site.release` before the page is rendered, in text, inline code, code blocks
 * and link URLs, so the image tags and links in code samples always name the current release.
 */
export function remarkRelease() {
  return (tree: MdastNode) => replace(tree)
}
