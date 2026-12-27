/**
 * Settings the frontend needs from the deployment. In the Docker image they come from
 * `/config.js`, which the container writes from its environment when it starts (see
 * `packages/ui/docker/40-pikslots-config.sh`), so one image works for any domain. In dev
 * that file is empty and the `VITE_*` values from the root `.env` are used instead.
 */
export interface RuntimeConfig {
	apiUrl: string; // the API's origin as the browser reaches it, used for REST and the websocket
	rootDomain: string; // the dashboard is app.<root>, a booking page is <slug>.<root>
	httpsEnabled: boolean; // generated booking-page links use https when true
	facebookAppId: string; // needed by Messenger's send dialog; the option is hidden when empty
}

/** What `/config.js` assigns to `window.__PIKSLOTS__`. Any key may be missing or empty. */
export type RawRuntimeConfig = { [K in keyof RuntimeConfig]?: unknown };

/** The build-time values, `import.meta.env` in the app. */
export interface BuildTimeEnv {
	VITE_API_URL?: string;
	VITE_APP_ROOT_DOMAIN?: string;
	VITE_APP_HTTPS_ENABLED?: string;
	VITE_FACEBOOK_APP_ID?: string;
}

const DEFAULT_ROOT_DOMAIN = 'localhost';

function nonEmptyString(value: unknown): string | undefined {
	return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
}

function booleanValue(value: unknown): boolean | undefined {
	if (typeof value === 'boolean') return value;
	if (value === 'true') return true;
	if (value === 'false') return false;
	return undefined;
}

/** Each setting comes from the runtime config when it is set there, then the build-time env, then a default. */
export function resolveRuntimeConfig(
	runtime: RawRuntimeConfig | undefined,
	env: BuildTimeEnv
): RuntimeConfig {
	return {
		apiUrl: nonEmptyString(runtime?.apiUrl) ?? nonEmptyString(env.VITE_API_URL) ?? '',
		rootDomain:
			nonEmptyString(runtime?.rootDomain) ??
			nonEmptyString(env.VITE_APP_ROOT_DOMAIN) ??
			DEFAULT_ROOT_DOMAIN,
		httpsEnabled:
			booleanValue(runtime?.httpsEnabled) ?? booleanValue(env.VITE_APP_HTTPS_ENABLED) ?? false,
		facebookAppId:
			nonEmptyString(runtime?.facebookAppId) ?? nonEmptyString(env.VITE_FACEBOOK_APP_ID) ?? ''
	};
}

let cached: RuntimeConfig | undefined;

/** The resolved settings. `/config.js` runs before the app, so they are fixed for the page's lifetime. */
export function runtimeConfig(): RuntimeConfig {
	if (!cached) {
		const runtime = typeof window !== 'undefined' ? window.__PIKSLOTS__ : undefined;
		cached = resolveRuntimeConfig(runtime, import.meta.env);
	}
	return cached;
}
