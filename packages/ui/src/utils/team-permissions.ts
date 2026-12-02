import type { UserRole } from '@pikslots/shared';

/** Mirrors User.canManageUser in @pikslots/domain — the API enforces it, this only hides the UI. */
const MANAGEABLE_ROLES: Record<UserRole, UserRole[]> = {
	'Platform Owner': ['Business Owner', 'Admin', 'Enhanced', 'Standard', 'No Access'],
	'Business Owner': ['Admin', 'Enhanced', 'Standard', 'No Access'],
	Admin: ['Enhanced', 'Standard', 'No Access'],
	Enhanced: [],
	Standard: [],
	'No Access': []
};

/** Whether the caller may suspend or delete the target team member. */
export function canManageTeamMember(
	caller: { userId: string; role: UserRole; businessId: string | null } | null | undefined,
	target: { id: string; role: UserRole; businessId: string | null }
): boolean {
	if (!caller || caller.userId === target.id) return false;
	if (!MANAGEABLE_ROLES[caller.role].includes(target.role)) return false;
	return (
		caller.role === 'Platform Owner' ||
		(caller.businessId !== null && caller.businessId === target.businessId)
	);
}
