import { PUBLIC_BOOKING_PAGE_ENDPOINTS } from '@pikslots/shared';
import type {
	BaseErrorResponse,
	CustomerCancelBookingInput,
	CustomerManageBookingResponse,
	CustomerManageBookingChangedResponse,
	CustomerRequestBookingCodeInput,
	CustomerRequestBookingCodeResponse,
	CustomerRescheduleBookingInput
} from '@pikslots/shared';
import { apiClient } from '$lib/http/axios.js';
import { mutationOptions, queryOptions } from '@tanstack/svelte-query';
import type { AxiosError } from 'axios';
import type { PikslotResponse } from '../common/common-models';

const withToken = (endpoint: string, token: string) =>
	endpoint.replace(':token', encodeURIComponent(token));

export const customerManageBookingKey = (token: string) => ['manage-booking', token];

/** The booking behind a "Manage booking" link. Fails with 410 when the link can't be used. */
export const customerManageBookingQueryOptions = (token: string) =>
	queryOptions<CustomerManageBookingResponse, AxiosError<BaseErrorResponse>>({
		queryKey: customerManageBookingKey(token),
		queryFn: async () => {
			const { data } = await apiClient.get<PikslotResponse<CustomerManageBookingResponse>>(
				withToken(PUBLIC_BOOKING_PAGE_ENDPOINTS.CUSTOMER_MANAGE_BOOKING, token)
			);
			return data.data;
		},
		retry: false
	});

export const customerRequestBookingCodeMutationOptions = (token: string) =>
	mutationOptions<
		CustomerRequestBookingCodeResponse,
		AxiosError<BaseErrorResponse>,
		CustomerRequestBookingCodeInput
	>({
		mutationKey: ['manage-booking-code', token],
		mutationFn: async (input) => {
			const { data } = await apiClient.post<PikslotResponse<CustomerRequestBookingCodeResponse>>(
				withToken(PUBLIC_BOOKING_PAGE_ENDPOINTS.CUSTOMER_MANAGE_BOOKING_REQUEST_CODE, token),
				input
			);
			return data.data;
		}
	});

export const customerCancelBookingMutationOptions = (token: string) =>
	mutationOptions<
		CustomerManageBookingChangedResponse,
		AxiosError<BaseErrorResponse>,
		CustomerCancelBookingInput
	>({
		mutationKey: ['manage-booking-cancel', token],
		mutationFn: async (input) => {
			const { data } = await apiClient.post<PikslotResponse<CustomerManageBookingChangedResponse>>(
				withToken(PUBLIC_BOOKING_PAGE_ENDPOINTS.CUSTOMER_MANAGE_BOOKING_CANCEL, token),
				input
			);
			return data.data;
		}
	});

export const customerRescheduleBookingMutationOptions = (token: string) =>
	mutationOptions<
		CustomerManageBookingChangedResponse,
		AxiosError<BaseErrorResponse>,
		CustomerRescheduleBookingInput
	>({
		mutationKey: ['manage-booking-reschedule', token],
		mutationFn: async (input) => {
			const { data } = await apiClient.post<PikslotResponse<CustomerManageBookingChangedResponse>>(
				withToken(PUBLIC_BOOKING_PAGE_ENDPOINTS.CUSTOMER_MANAGE_BOOKING_RESCHEDULE, token),
				input
			);
			return data.data;
		}
	});
