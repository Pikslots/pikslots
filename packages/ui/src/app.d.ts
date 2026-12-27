// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
import type { RawRuntimeConfig } from '$lib/config/runtime-config';

declare global {
	interface ImportMetaEnv {
		readonly VITE_API_URL?: string;
		readonly VITE_APP_ROOT_DOMAIN?: string;
		readonly VITE_APP_HTTPS_ENABLED?: string;
		readonly VITE_FACEBOOK_APP_ID?: string;
	}

	interface Window {
		__PIKSLOTS__?: RawRuntimeConfig; // set by /config.js, see $lib/config/runtime-config
	}

	namespace App {
		// interface Error {}
		// interface Locals {}
		// interface PageData {}
		// interface PageState {}
		// interface Platform {}
	}
}

export {};
