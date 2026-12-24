import { PAYMENT_SETTINGS_ENDPOINTS } from '@pikslots/shared';
import type {
	BaseErrorResponse,
	GetPaymentSettingsResponse,
	PaymentSettingsInput,
	PaymentSettingsResponse
} from '@pikslots/shared';
import { apiClient } from '$lib/http/axios.js';
import { mutationOptions, queryOptions } from '@tanstack/svelte-query';
import type { AxiosError } from 'axios';
import type { PikslotResponse } from '../common/common-models';

// ── The business's payment rules for the booking page ───────────

export const paymentSettingsKey = (businessId: string) => ['payment-settings', businessId];

export const getPaymentSettings = async (
	businessId: string
): Promise<GetPaymentSettingsResponse> => {
	const { data } = await apiClient.get<PikslotResponse<GetPaymentSettingsResponse>>(
		PAYMENT_SETTINGS_ENDPOINTS.GET_SETTINGS.replace(':id', businessId)
	);
	return data.data;
};

export const paymentSettingsQueryOptions = (businessId: string) =>
	queryOptions({
		queryKey: paymentSettingsKey(businessId),
		queryFn: () => getPaymentSettings(businessId),
		enabled: !!businessId
	});

export interface UpdatePaymentSettingsVariables {
	businessId: string;
	settings: PaymentSettingsInput;
}

export const updatePaymentSettingsMutationOptions = () =>
	mutationOptions<
		PaymentSettingsResponse,
		AxiosError<BaseErrorResponse>,
		UpdatePaymentSettingsVariables
	>({
		mutationKey: ['update-payment-settings'],
		mutationFn: async ({ businessId, settings }) => {
			const { data } = await apiClient.put<PikslotResponse<PaymentSettingsResponse>>(
				PAYMENT_SETTINGS_ENDPOINTS.UPDATE_SETTINGS.replace(':id', businessId),
				settings
			);
			return data.data;
		}
	});
