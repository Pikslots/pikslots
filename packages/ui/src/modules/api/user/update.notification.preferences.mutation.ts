import { USER_ENDPOINTS } from '@pikslots/shared';
import { apiClient } from '$lib/http/axios.js';
import type {
	UpdateNotificationPreferencesInput,
	UpdateNotificationPreferencesResult
} from './models/user-model';
import type { PikslotResponse } from '../common/common-models';

export const updateNotificationPreferences = async (
	input: UpdateNotificationPreferencesInput
): Promise<UpdateNotificationPreferencesResult> => {
	const { data } = await apiClient.patch<PikslotResponse<UpdateNotificationPreferencesResult>>(
		USER_ENDPOINTS.UPDATE_NOTIFICATION_PREFERENCES,
		input
	);
	return data.data;
};
