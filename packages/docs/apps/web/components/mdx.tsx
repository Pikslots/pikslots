import type { ComponentProps } from "react"
import type { MDXComponents } from "@ariadocs/mdx"
import { CodeBlock, MethodBadge, Pre } from "@ariadocs/components"
import type { Locale } from "@/lib/i18n"
import { Erd } from "./diagrams/erd"
import { Flow, FlowStep } from "./diagrams/flow"
import { Diagram } from "./diagrams/frame"
import { PackageGraph } from "./diagrams/package-graph"
import { Ring } from "./diagrams/rings"
import { Actor, Message, Phase, Sequence } from "./diagrams/sequence"
import { Node, Tier, Tiers, Wire, Wires } from "./diagrams/tiers"
import { LiveDemo } from "./live-demo"
import { Badge, Callout, Cards, createCard, createLink, Endpoint, Step, Steps } from "./mdx-blocks"
import { Tab, Tabs } from "./tabs"

/**
 * Components available in MDX pages. Links and cards are bound to the page's
 * language, so pages write internal links without a language code.
 */
export function getMdxComponents(locale: Locale): MDXComponents {
  return {
    table: (props: ComponentProps<"table">) => (
      <div className="my-6 w-full overflow-x-auto">
        <table {...props} />
      </div>
    ),
    a: createLink(locale),
    pre: Pre,
    Callout,
    Cards,
    Card: createCard(locale),
    Steps,
    Step,
    Tabs,
    Tab,
    Endpoint,
    Badge,
    CodeBlock,
    MethodBadge,
    LiveDemo,
    // Diagrams
    Diagram,
    Tiers,
    Tier,
    Node,
    Wires,
    Wire,
    Sequence,
    Actor,
    Message,
    Phase,
    Flow,
    FlowStep,
    Ring,
    PackageGraph,
    Erd,
  } as unknown as MDXComponents
}
