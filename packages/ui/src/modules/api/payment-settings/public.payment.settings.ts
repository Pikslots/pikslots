import { PAYMENT_SETTINGS_ENDPOINTS } from '@pikslots/shared';
import type { PublicPaymentOptionsResponse } from '@pikslots/shared';
import { apiClient } from '$lib/http/axios.js';
import { queryOptions } from '@tanstack/svelte-query';
import type { PikslotResponse } from '../common/common-models';

/** Whether the booking page takes online payments, and how much. */
export const publicPaymentOptionsQueryOptions = (businessSlug: string) =>
	queryOptions({
		queryKey: ['public-payment-options', businessSlug],
		queryFn: async () => {
			const { data } = await apiClient.get<PikslotResponse<PublicPaymentOptionsResponse>>(
				PAYMENT_SETTINGS_ENDPOINTS.PUBLIC_OPTIONS.replace(':businessSlug', businessSlug)
			);
			return data.data;
		},
		enabled: !!businessSlug,
		staleTime: 60_000
	});
