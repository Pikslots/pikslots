import { USER_ENDPOINTS } from '@pikslots/shared';
import { apiClient } from '$lib/http/axios.js';
import { mutationOptions } from '@tanstack/svelte-query';
import type { AxiosError } from 'axios';
import type { PikslotErrorResponse, PikslotResponse } from '../common/common-models';
import type { ResendInviteInput, ResendInviteResult } from './models/user-model';

export const resendInvite = async ({ userId }: ResendInviteInput): Promise<ResendInviteResult> => {
	const { data } = await apiClient.post<PikslotResponse<ResendInviteResult>>(
		USER_ENDPOINTS.RESEND_INVITE.replace(':userId', userId)
	);
	return data.data;
};

export const resendInviteMutationOptions = () =>
	mutationOptions<ResendInviteResult, AxiosError<PikslotErrorResponse>, ResendInviteInput>({
		mutationKey: ['user', 'resend-invite'],
		mutationFn: resendInvite
	});
