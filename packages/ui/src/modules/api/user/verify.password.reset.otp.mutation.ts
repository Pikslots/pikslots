import { USER_ENDPOINTS } from '@pikslots/shared';
import { apiClient } from '$lib/http/axios.js';
import { mutationOptions } from '@tanstack/svelte-query';
import type { AxiosError } from 'axios';
import type { VerifyPasswordResetOtpInput, VerifyPasswordResetOtpResponse } from '@pikslots/shared';
import type { PikslotErrorResponse, PikslotResponse } from '../common/common-models';

export const verifyPasswordResetOtp = async (
	input: VerifyPasswordResetOtpInput
): Promise<VerifyPasswordResetOtpResponse> => {
	const { data } = await apiClient.post<PikslotResponse<VerifyPasswordResetOtpResponse>>(
		USER_ENDPOINTS.VERIFY_PASSWORD_RESET_OTP,
		input
	);
	return data.data;
};

export const verifyPasswordResetOtpMutationOptions = () =>
	mutationOptions<
		VerifyPasswordResetOtpResponse,
		AxiosError<PikslotErrorResponse>,
		VerifyPasswordResetOtpInput
	>({
		mutationKey: ['forgot-password-verify-otp'],
		mutationFn: verifyPasswordResetOtp
	});
