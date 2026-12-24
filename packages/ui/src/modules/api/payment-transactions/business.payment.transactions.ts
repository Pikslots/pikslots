import { PAYMENT_TRANSACTION_ENDPOINTS } from '@pikslots/shared';
import type {
	BaseErrorResponse,
	FindBusinessPaymentTransactionsQuery,
	FindBusinessPaymentTransactionsResponse,
	FindTargetPaymentTransactionResponse,
	PaymentTransactionResponse,
	RefundPaymentTransactionInput
} from '@pikslots/shared';
import { apiClient } from '$lib/http/axios.js';
import { infiniteQueryOptions, mutationOptions, queryOptions } from '@tanstack/svelte-query';
import type { AxiosError } from 'axios';
import type { PikslotResponse } from '../common/common-models';

// ── Transactions ────────────────────────────────────────────────

/** Every query of a business's payments starts with this key, for invalidation. */
export const businessPaymentsKey = (businessId: string) => ['business-payments', businessId];

export type BusinessPaymentsFilter = Pick<
	FindBusinessPaymentTransactionsQuery,
	'status' | 'from' | 'to'
>;

export const getBusinessPayments = async (
	businessId: string,
	filter: BusinessPaymentsFilter,
	cursor: string | null
): Promise<FindBusinessPaymentTransactionsResponse> => {
	const params: FindBusinessPaymentTransactionsQuery = {
		status: filter.status,
		from: filter.from,
		to: filter.to,
		cursor: cursor ?? undefined
	};
	const { data } = await apiClient.get<PikslotResponse<FindBusinessPaymentTransactionsResponse>>(
		PAYMENT_TRANSACTION_ENDPOINTS.FIND_BY_BUSINESS.replace(':id', businessId),
		{ params }
	);
	return data.data;
};

/** Settings → Payments history, newest first, a page at a time. */
export const businessPaymentsQueryOptions = (businessId: string, filter: BusinessPaymentsFilter) =>
	infiniteQueryOptions({
		queryKey: [
			...businessPaymentsKey(businessId),
			filter.status ?? 'all',
			filter.from ?? '',
			filter.to ?? ''
		],
		queryFn: ({ pageParam }) => getBusinessPayments(businessId, filter, pageParam),
		initialPageParam: null as string | null,
		getNextPageParam: (last) => last.nextCursor
	});

// ── A booking's payment ─────────────────────────────────────────

/** Every query of a single booking's or seat's payment starts with this key. */
export const targetPaymentKey = (businessId: string) => ['target-payment', businessId];

export const bookingPaymentQueryOptions = (businessId: string, bookingId: string) =>
	queryOptions({
		queryKey: [...targetPaymentKey(businessId), 'booking', bookingId],
		queryFn: async () => {
			const { data } = await apiClient.get<PikslotResponse<FindTargetPaymentTransactionResponse>>(
				PAYMENT_TRANSACTION_ENDPOINTS.FIND_FOR_BOOKING.replace(':id', businessId).replace(
					':bookingId',
					bookingId
				)
			);
			return data.data ?? null;
		},
		enabled: !!businessId && !!bookingId
	});

export const classSeatPaymentQueryOptions = (
	businessId: string,
	classSessionId: string,
	customerId: string
) =>
	queryOptions({
		queryKey: [...targetPaymentKey(businessId), 'class-seat', classSessionId, customerId],
		queryFn: async () => {
			const { data } = await apiClient.get<PikslotResponse<FindTargetPaymentTransactionResponse>>(
				PAYMENT_TRANSACTION_ENDPOINTS.FIND_FOR_CLASS_SEAT.replace(':id', businessId)
					.replace(':classSessionId', classSessionId)
					.replace(':customerId', customerId)
			);
			return data.data ?? null;
		},
		enabled: !!businessId && !!classSessionId && !!customerId
	});

export const capturePaymentMutationOptions = () =>
	mutationOptions<PaymentTransactionResponse, AxiosError<BaseErrorResponse>, string>({
		mutationKey: ['capture-payment'],
		mutationFn: async (transactionId) => {
			const { data } = await apiClient.post<PikslotResponse<PaymentTransactionResponse>>(
				PAYMENT_TRANSACTION_ENDPOINTS.CAPTURE.replace(':transactionId', transactionId)
			);
			return data.data;
		}
	});

export const cancelPaymentMutationOptions = () =>
	mutationOptions<PaymentTransactionResponse, AxiosError<BaseErrorResponse>, string>({
		mutationKey: ['cancel-payment'],
		mutationFn: async (transactionId) => {
			const { data } = await apiClient.post<PikslotResponse<PaymentTransactionResponse>>(
				PAYMENT_TRANSACTION_ENDPOINTS.CANCEL.replace(':transactionId', transactionId)
			);
			return data.data;
		}
	});

export interface RefundPaymentVariables extends RefundPaymentTransactionInput {
	transactionId: string;
}

export const refundPaymentMutationOptions = () =>
	mutationOptions<
		PaymentTransactionResponse,
		AxiosError<BaseErrorResponse>,
		RefundPaymentVariables
	>({
		mutationKey: ['refund-payment'],
		mutationFn: async ({ transactionId, amount, reason }) => {
			const { data } = await apiClient.post<PikslotResponse<PaymentTransactionResponse>>(
				PAYMENT_TRANSACTION_ENDPOINTS.REFUND.replace(':transactionId', transactionId),
				{ amount, reason } satisfies RefundPaymentTransactionInput
			);
			return data.data;
		}
	});
