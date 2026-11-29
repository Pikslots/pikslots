import { USER_ENDPOINTS } from '@pikslots/shared';
import { apiClient } from '$lib/http/axios.js';
import { mutationOptions } from '@tanstack/svelte-query';
import type { AxiosError } from 'axios';
import type { ResetPasswordInput, ResetPasswordResponse } from '@pikslots/shared';
import type { PikslotErrorResponse, PikslotResponse } from '../common/common-models';

export const resetPassword = async (input: ResetPasswordInput): Promise<ResetPasswordResponse> => {
	const { data } = await apiClient.post<PikslotResponse<ResetPasswordResponse>>(
		USER_ENDPOINTS.RESET_PASSWORD,
		input
	);
	return data.data;
};

export const resetPasswordMutationOptions = () =>
	mutationOptions<ResetPasswordResponse, AxiosError<PikslotErrorResponse>, ResetPasswordInput>({
		mutationKey: ['forgot-password-reset'],
		mutationFn: resetPassword
	});
