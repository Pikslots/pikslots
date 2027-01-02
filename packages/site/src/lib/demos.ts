/**
 * The frame recordings in src/assets/<name>/ (light/NN.webp, dark/NN.webp, manifest.json),
 * played by FlowDemo. Each is made by a script in scripts/, e.g. scripts/capture-branding-demo.mjs.
 *
 * Their texts are in src/i18n/locales/*.json under "demos.<name>": `alt`, one label per phase
 * under `phases` ("1", "2", ...), and under `captions` each English caption from the manifest
 * with its translation. The Umami recording keeps its texts under "integrations.umami".
 */
import type { T } from '@/i18n';

export interface DemoStep {
  frame: string;
  phase: number;
  caption: string;
  hold: number;
  click: { x: number; y: number; w: number; h: number } | null;
  address?: string; // Address bar text while this frame shows.
}

export interface DemoManifest {
  width: number;
  height: number;
  steps: DemoStep[];
}

const manifests = import.meta.glob<{ default: DemoManifest }>('/src/assets/*-demo/manifest.json', {
  eager: true,
});

export function demoManifest(name: string): DemoManifest {
  const manifest = manifests[`/src/assets/${name}/manifest.json`];
  if (!manifest) throw new Error(`Missing recording: src/assets/${name}/manifest.json`);
  return manifest.default;
}

/** Whether a recording has been made, for a page that shows one only once it exists. */
export const hasDemo = (name: string) => `/src/assets/${name}/manifest.json` in manifests;

/** The phase numbers a recording goes through, in order. */
export const demoPhases = (manifest: DemoManifest) =>
  [...new Set(manifest.steps.map((step) => step.phase))].sort((a, b) => a - b);

/** The texts of a recording, in the page's language. */
export function demoTexts(t: T, name: string) {
  const manifest = demoManifest(name);
  const key = (rest: string) => `demos.${name}.${rest}`;
  return {
    manifest,
    alt: t(key('alt')),
    phases: demoPhases(manifest).map((phase) => t(key(`phases.${phase}`))),
    caption: (english: string) => t(key(`captions.${english}`), { defaultValue: english }),
    address: manifest.steps[0].address ?? 'app.pikslots.com/home',
  };
}

/** The id of the DemoDialog for a hash. A card that opens it sets it as `aria-controls`. */
export const demoDialogId = (hash: string) => `demo-dialog-${hash}`;

type Theme = 'light' | 'dark';

const frameFiles = import.meta.glob<{ default: ImageMetadata }>('/src/assets/*-demo/*/*.webp', {
  eager: true,
});

/** A recorded frame, as an image for astro:assets. */
export function demoFrame(name: string, theme: Theme, frame: string): ImageMetadata {
  const file = frameFiles[`/src/assets/${name}/${theme}/${frame}.webp`];
  if (!file) throw new Error(`Missing demo frame: src/assets/${name}/${theme}/${frame}.webp`);
  return file.default;
}

/** Two sizes of every frame: FlowDemo picks the one that fits the screen. */
const FRAME_WIDTHS = { small: 900, large: 1600 } as const;

/** The addresses of every frame of a recording, per theme and size, in step order. */
export async function demoFrameUrls(name: string, manifest: DemoManifest) {
  const { getImage } = await import('astro:assets');
  const urls = (theme: Theme, width: number) =>
    Promise.all(
      manifest.steps.map(
        async (step) =>
          (
            await getImage({
              src: demoFrame(name, theme, step.frame),
              width,
              format: 'webp',
              quality: 80,
            })
          ).src,
      ),
    );
  return {
    light: {
      small: await urls('light', FRAME_WIDTHS.small),
      large: await urls('light', FRAME_WIDTHS.large),
    },
    dark: {
      small: await urls('dark', FRAME_WIDTHS.small),
      large: await urls('dark', FRAME_WIDTHS.large),
    },
  };
}

/** All recordings, by folder name. */
export const demoNames = () => Object.keys(manifests).map((path) => path.split('/').at(-2)!);

/** Where a recording's frames and steps are served, for a FlowDemo that loads them on demand. */
export const demoDataUrl = (name: string) => `/demos/${name}.json`;
