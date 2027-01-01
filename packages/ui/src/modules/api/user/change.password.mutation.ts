import { USER_ENDPOINTS } from '@pikslots/shared';
import { apiClient } from '$lib/http/axios.js';
import { mutationOptions } from '@tanstack/svelte-query';
import type { AxiosError } from 'axios';
import type { ChangePasswordInput, ChangePasswordResponse } from '@pikslots/shared';
import type { PikslotErrorResponse, PikslotResponse } from '../common/common-models';

export const changePassword = async (
	input: ChangePasswordInput
): Promise<ChangePasswordResponse> => {
	const { data } = await apiClient.post<PikslotResponse<ChangePasswordResponse>>(
		USER_ENDPOINTS.CHANGE_PASSWORD,
		input
	);
	return data.data;
};

export const changePasswordMutationOptions = () =>
	mutationOptions<ChangePasswordResponse, AxiosError<PikslotErrorResponse>, ChangePasswordInput>({
		mutationKey: ['change-password'],
		mutationFn: changePassword
	});
