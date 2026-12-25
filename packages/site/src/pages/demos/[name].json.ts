/**
 * /demos/<name>.json: a recording's frame addresses and steps, for a FlowDemo with `loadOnShow`.
 * The steps' captions are the recorded English ones; the page holds their translations.
 */
import type { APIRoute } from 'astro';
import { demoFrameUrls, demoManifest, demoNames } from '@/lib/demos';

export const getStaticPaths = () => demoNames().map((name) => ({ params: { name } }));

export const GET: APIRoute = async ({ params }) => {
  const manifest = demoManifest(params.name!);
  const steps = manifest.steps.map(({ frame: _frame, ...step }) => step); // The frame files are in `frames`.
  return new Response(
    JSON.stringify({ frames: await demoFrameUrls(params.name!, manifest), steps }),
    { headers: { 'Content-Type': 'application/json' } },
  );
};
