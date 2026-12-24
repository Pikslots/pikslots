import { redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import type { PageLoad } from './$types';

// Payment providers moved to Integrations; old links (and their query) land there.
export const load: PageLoad = ({ url }) => {
	redirect(307, `${resolve('/home/integrations')}${url.search}`);
};
