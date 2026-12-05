import { USER_ENDPOINTS } from '@pikslots/shared';
import { apiClient } from '$lib/http/axios.js';
import { mutationOptions } from '@tanstack/svelte-query';
import type { AxiosError } from 'axios';
import type { ForgotPasswordInput, ForgotPasswordResponse } from '@pikslots/shared';
import type { PikslotErrorResponse, PikslotResponse } from '../common/common-models';

export const forgotPassword = async (
	input: ForgotPasswordInput
): Promise<ForgotPasswordResponse> => {
	const { data } = await apiClient.post<PikslotResponse<ForgotPasswordResponse>>(
		USER_ENDPOINTS.FORGOT_PASSWORD,
		input
	);
	return data.data;
};

export const forgotPasswordMutationOptions = () =>
	mutationOptions<ForgotPasswordResponse, AxiosError<PikslotErrorResponse>, ForgotPasswordInput>({
		mutationKey: ['forgot-password-request-otp'],
		mutationFn: forgotPassword
	});
