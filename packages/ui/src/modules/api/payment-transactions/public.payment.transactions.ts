import { PAYMENT_TRANSACTION_ENDPOINTS } from '@pikslots/shared';
import type {
	BaseErrorResponse,
	CheckoutPaymentResponse,
	PublicPaymentStatusResponse
} from '@pikslots/shared';
import { apiClient } from '$lib/http/axios.js';
import { mutationOptions } from '@tanstack/svelte-query';
import type { AxiosError } from 'axios';
import type { PikslotResponse } from '../common/common-models';

/** The server re-fetches the payment from YooKassa, so this is the source of truth. */
export const getPublicPaymentStatus = async (
	transactionId: string
): Promise<PublicPaymentStatusResponse> => {
	const { data } = await apiClient.get<PikslotResponse<PublicPaymentStatusResponse>>(
		PAYMENT_TRANSACTION_ENDPOINTS.PUBLIC_STATUS.replace(':transactionId', transactionId)
	);
	return data.data;
};

/** A new payment for the same booking, after the widget token expired. */
export const retryPublicPaymentMutationOptions = () =>
	mutationOptions<CheckoutPaymentResponse, AxiosError<BaseErrorResponse>, string>({
		mutationKey: ['retry-public-payment'],
		mutationFn: async (transactionId) => {
			const { data } = await apiClient.post<PikslotResponse<CheckoutPaymentResponse>>(
				PAYMENT_TRANSACTION_ENDPOINTS.PUBLIC_RETRY.replace(':transactionId', transactionId)
			);
			return data.data;
		}
	});
