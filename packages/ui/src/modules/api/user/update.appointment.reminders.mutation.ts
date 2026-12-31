import { USER_ENDPOINTS } from '@pikslots/shared';
import { apiClient } from '$lib/http/axios.js';
import type {
	UpdateAppointmentRemindersInput,
	UpdateAppointmentRemindersResult
} from './models/user-model';
import type { PikslotResponse } from '../common/common-models';

export const updateAppointmentReminders = async (
	input: UpdateAppointmentRemindersInput
): Promise<UpdateAppointmentRemindersResult> => {
	const { data } = await apiClient.patch<PikslotResponse<UpdateAppointmentRemindersResult>>(
		USER_ENDPOINTS.UPDATE_APPOINTMENT_REMINDERS,
		input
	);
	return data.data;
};
