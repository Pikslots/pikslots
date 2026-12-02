import { USER_ENDPOINTS } from '@pikslots/shared';
import { apiClient } from '$lib/http/axios.js';
import { mutationOptions } from '@tanstack/svelte-query';
import type { AxiosError } from 'axios';
import type { PikslotErrorResponse, PikslotResponse } from '../common/common-models';
import type { BanUserModelInput, BanUserResult } from './models/user-model';

export const banUser = async ({ userId, ...body }: BanUserModelInput): Promise<BanUserResult> => {
	const { data } = await apiClient.patch<PikslotResponse<BanUserResult>>(
		USER_ENDPOINTS.BAN_USER.replace(':userId', userId),
		body
	);
	return data.data;
};

export const banUserMutationOptions = () =>
	mutationOptions<BanUserResult, AxiosError<PikslotErrorResponse>, BanUserModelInput>({
		mutationKey: ['user', 'ban'],
		mutationFn: banUser
	});
