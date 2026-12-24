import { redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import type { PageLoad } from './$types';

// Settings → Payments opens on its first page.
export const load: PageLoad = ({ url }) => {
	redirect(307, `${resolve('/home/settings/payments/booking-page-payments')}${url.search}`);
};
