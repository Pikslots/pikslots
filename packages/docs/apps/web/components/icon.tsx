import {
  Bell, Blocks, BookOpen, Boxes, Braces, Building2, Cable, CalendarCheck, CalendarDays, Clock, Cloud, CodeXml, Cog,
  Container, Cpu, Database, FileText, FlaskConical, FolderTree, GitBranch, Globe, HardDrive, KeyRound, Languages,
  Layers, LayoutDashboard, LifeBuoy, ListChecks, Lock, Mail, Monitor, Network, Package, Palette, Plug, Radio, Rocket, Route,
  Server, ShieldCheck, Smartphone, Star, Store, Table2, Terminal, Timer, UserRound, Users, Workflow, Zap,
  type LucideIcon,
} from "lucide-react"

/** Icons MDX pages can name: `<Card icon="database" />`. Add to this list to use a new one. */
const ICONS: Record<string, LucideIcon> = {
  bell: Bell, blocks: Blocks, book: BookOpen, boxes: Boxes, braces: Braces, building: Building2, cable: Cable,
  "calendar-check": CalendarCheck, calendar: CalendarDays, clock: Clock, cloud: Cloud, code: CodeXml, cog: Cog,
  container: Container, cpu: Cpu, database: Database, file: FileText, flask: FlaskConical, folder: FolderTree,
  git: GitBranch, globe: Globe, help: LifeBuoy, storage: HardDrive, key: KeyRound, languages: Languages, layers: Layers,
  dashboard: LayoutDashboard, checklist: ListChecks, lock: Lock, mail: Mail, monitor: Monitor, network: Network,
  package: Package, palette: Palette, plug: Plug, radio: Radio, rocket: Rocket, route: Route, server: Server,
  shield: ShieldCheck, phone: Smartphone, star: Star, store: Store, table: Table2, terminal: Terminal, timer: Timer,
  user: UserRound, users: Users, workflow: Workflow, zap: Zap,
}

export function Icon({ name, className }: { name?: string; className?: string }) {
  const Component = name === undefined ? undefined : ICONS[name]
  return Component === undefined ? null : <Component className={className} aria-hidden />
}
