import { PAYMENT_PROVIDER_ENDPOINTS } from '@pikslots/shared';
import type {
	BaseErrorResponse,
	ConnectYooKassaApiKeyInput,
	PaymentProviderResponse,
	PaymentProviderSetupResponse,
	StartOAuthConnectResponse
} from '@pikslots/shared';
import { apiClient } from '$lib/http/axios.js';
import { mutationOptions, queryOptions } from '@tanstack/svelte-query';
import type { AxiosError } from 'axios';
import type { PikslotResponse } from '../common/common-models';

// ── The YooKassa provider: connection, OAuth and webhook setup ──

export const paymentProviderSetupKey = (businessId: string) => [
	'payment-provider-setup',
	businessId
];

export const getPaymentProviderSetup = async (
	businessId: string
): Promise<PaymentProviderSetupResponse> => {
	const { data } = await apiClient.get<PikslotResponse<PaymentProviderSetupResponse>>(
		PAYMENT_PROVIDER_ENDPOINTS.GET_SETUP.replace(':id', businessId)
	);
	return data.data;
};

export const paymentProviderSetupQueryOptions = (businessId: string) =>
	queryOptions({
		queryKey: paymentProviderSetupKey(businessId),
		queryFn: () => getPaymentProviderSetup(businessId),
		enabled: !!businessId
	});

export interface ConnectYooKassaVariables extends ConnectYooKassaApiKeyInput {
	businessId: string;
}

export const connectYooKassaApiKeyMutationOptions = () =>
	mutationOptions<PaymentProviderResponse, AxiosError<BaseErrorResponse>, ConnectYooKassaVariables>(
		{
			mutationKey: ['connect-yookassa-api-key'],
			mutationFn: async ({ businessId, shopId, secretKey }) => {
				const { data } = await apiClient.post<PikslotResponse<PaymentProviderResponse>>(
					PAYMENT_PROVIDER_ENDPOINTS.CONNECT_API_KEY.replace(':id', businessId),
					{ shopId, secretKey } satisfies ConnectYooKassaApiKeyInput
				);
				return data.data;
			}
		}
	);

export const disconnectYooKassaMutationOptions = () =>
	mutationOptions<unknown, AxiosError<BaseErrorResponse>, string>({
		mutationKey: ['disconnect-yookassa'],
		mutationFn: async (businessId) => {
			const { data } = await apiClient.delete<PikslotResponse<unknown>>(
				PAYMENT_PROVIDER_ENDPOINTS.DISCONNECT.replace(':id', businessId)
			);
			return data.data;
		}
	});

/** "Connect YooKassa": the caller sends the browser to `authorizeUrl`. */
export const startYooKassaOAuthMutationOptions = () =>
	mutationOptions<StartOAuthConnectResponse, AxiosError<BaseErrorResponse>, string>({
		mutationKey: ['start-yookassa-oauth'],
		mutationFn: async (businessId) => {
			const { data } = await apiClient.get<PikslotResponse<StartOAuthConnectResponse>>(
				PAYMENT_PROVIDER_ENDPOINTS.OAUTH_START.replace(':id', businessId)
			);
			return data.data;
		}
	});
