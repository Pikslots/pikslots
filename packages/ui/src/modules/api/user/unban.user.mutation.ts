import { USER_ENDPOINTS } from '@pikslots/shared';
import { apiClient } from '$lib/http/axios.js';
import { mutationOptions } from '@tanstack/svelte-query';
import type { AxiosError } from 'axios';
import type { PikslotErrorResponse, PikslotResponse } from '../common/common-models';
import type { UnbanUserInput, UnbanUserResult } from './models/user-model';

export const unbanUser = async ({ userId }: UnbanUserInput): Promise<UnbanUserResult> => {
	const { data } = await apiClient.patch<PikslotResponse<UnbanUserResult>>(
		USER_ENDPOINTS.UNBAN_USER.replace(':userId', userId)
	);
	return data.data;
};

export const unbanUserMutationOptions = () =>
	mutationOptions<UnbanUserResult, AxiosError<PikslotErrorResponse>, UnbanUserInput>({
		mutationKey: ['user', 'unban'],
		mutationFn: unbanUser
	});
