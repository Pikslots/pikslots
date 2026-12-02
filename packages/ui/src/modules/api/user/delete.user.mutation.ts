import { USER_ENDPOINTS } from '@pikslots/shared';
import { apiClient } from '$lib/http/axios.js';
import { mutationOptions } from '@tanstack/svelte-query';
import type { AxiosError } from 'axios';
import type { PikslotErrorResponse, PikslotResponse } from '../common/common-models';
import type { DeleteUserInput, DeleteUserResult } from './models/user-model';

export const deleteUser = async ({ userId }: DeleteUserInput): Promise<DeleteUserResult> => {
	const { data } = await apiClient.delete<PikslotResponse<DeleteUserResult>>(
		USER_ENDPOINTS.DELETE_USER.replace(':userId', userId)
	);
	return data.data;
};

export const deleteUserMutationOptions = () =>
	mutationOptions<DeleteUserResult, AxiosError<PikslotErrorResponse>, DeleteUserInput>({
		mutationKey: ['user', 'delete'],
		mutationFn: deleteUser
	});
