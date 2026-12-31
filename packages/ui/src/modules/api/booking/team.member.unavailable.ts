import type {
	TeamMemberUnavailableErrorResponse,
	TeamMemberUnavailableReason
} from '@pikslots/shared';
import axios from 'axios';

/**
 * Why the team member is off at the booking's time, when that is what the API
 * refused the booking for; null for any other error. Staff can book such a
 * time anyway by sending the request again with `ignoreAvailability: true`.
 */
export function teamMemberUnavailableReasons(error: unknown): TeamMemberUnavailableReason[] | null {
	if (!axios.isAxiosError<TeamMemberUnavailableErrorResponse>(error)) return null;
	const body = error.response?.data;
	if (error.response?.status !== 409 || body?.kind !== 'team_member_unavailable') return null;
	return body.reasons ?? [];
}
