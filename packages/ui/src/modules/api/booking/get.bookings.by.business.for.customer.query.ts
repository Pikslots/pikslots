import { BOOKING_ENDPOINTS } from '@pikslots/shared';
import { apiClient } from '$lib/http/axios.js';
import { queryOptions } from '@tanstack/svelte-query';
import type { FindAllBookingsByBusinessForCustomerResponse } from '@pikslots/shared';
import type { PikslotResponse } from '../common/common-models';

export const getBookingsByBusinessForCustomer = async (
	businessId: string,
	customerId: string
): Promise<FindAllBookingsByBusinessForCustomerResponse> => {
	const url = BOOKING_ENDPOINTS.FIND_ALL_BY_BUSINESS_FOR_CUSTOMER.replace(
		':businessId',
		businessId
	).replace(':customerId', customerId);

	const { data } =
		await apiClient.get<PikslotResponse<FindAllBookingsByBusinessForCustomerResponse>>(url);

	return data.data;
};

export const getBookingsByBusinessForCustomerQueryOptions = (
	businessId: string,
	customerId: string
) =>
	queryOptions({
		queryKey: ['bookings-by-business-for-customer', businessId, customerId],
		queryFn: () => getBookingsByBusinessForCustomer(businessId, customerId),
		enabled: !!businessId && !!customerId
	});
