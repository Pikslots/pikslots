import { ONBOARDING_ENDPOINTS } from '@pikslots/shared';
import type {
	BaseErrorResponse,
	OnboardingVerifyKeyInput,
	OnboardingVerifyKeyResponse
} from '@pikslots/shared';
import { apiClient } from '$lib/http/axios.js';
import { mutationOptions } from '@tanstack/svelte-query';
import type { AxiosError } from 'axios';
import type { PikslotResponse } from '../common/common-models';

export const verifyOnboardingKey = async (
	input: OnboardingVerifyKeyInput
): Promise<OnboardingVerifyKeyResponse> => {
	const { data } = await apiClient.post<PikslotResponse<OnboardingVerifyKeyResponse>>(
		ONBOARDING_ENDPOINTS.ONBOARDING_VERIFY_KEY,
		input
	);

	return data.data;
};

export const verifyOnboardingKeyMutationOptions = () =>
	mutationOptions<
		OnboardingVerifyKeyResponse,
		AxiosError<BaseErrorResponse>,
		OnboardingVerifyKeyInput
	>({
		mutationKey: ['verify-onboarding-key'],
		mutationFn: verifyOnboardingKey
	});
