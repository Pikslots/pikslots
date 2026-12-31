import type {
	BanUserInput,
	BanUserResponse,
	DeleteUserResponse,
	UnbanUserResponse,
	ResendInviteResponse,
	GetUsersByRoleInput,
	InviteUserInput,
	InviteUserResponse,
	LoginUserInput,
	LoginUserResponse,
	LogoutUserResponse,
	UpdateUserAvatarInput,
	UpdateUserAvatarResponse,
	UpdateUserProfileInput,
	UpdateUserProfileResponse,
	UpdateUserWorkingHoursInput,
	UpdateUserWorkingHoursResponse,
	UpdateNotificationPreferencesInput as SharedUpdateNotificationPreferencesInput,
	UpdateNotificationPreferencesResponse,
	UpdateAppointmentRemindersInput as SharedUpdateAppointmentRemindersInput,
	UpdateAppointmentRemindersResponse,
	UserSummary
} from '@pikslots/shared';

export type UserProfileModel = UserSummary;
export type UserInviteInput = InviteUserInput;
export type UserInviteResult = InviteUserResponse;
export type UserLoginInput = LoginUserInput;
export type UserLoginResult = LoginUserResponse;
export type UserLogoutResult = LogoutUserResponse;
export type UserByRoleInput = GetUsersByRoleInput;
export type UserByRoleResult = UserSummary[];
export type UserModel = UserSummary;
export type BusinessUserModel = UserSummary;
export type BusinessUsersResult = UserSummary[];
export type UpdateWorkingHoursInput = UpdateUserWorkingHoursInput & { userId: string };
export type UpdateWorkingHoursResult = UpdateUserWorkingHoursResponse;
export type UpdateAvatarInput = UpdateUserAvatarInput & { userId: string };
export type UpdateAvatarResult = UpdateUserAvatarResponse;
export type UpdateProfileInput = UpdateUserProfileInput;
export type UpdateProfileResult = UpdateUserProfileResponse;
export type UpdateNotificationPreferencesInput = SharedUpdateNotificationPreferencesInput;
export type UpdateNotificationPreferencesResult = UpdateNotificationPreferencesResponse;
export type UpdateAppointmentRemindersInput = SharedUpdateAppointmentRemindersInput;
export type UpdateAppointmentRemindersResult = UpdateAppointmentRemindersResponse;
export type BanUserModelInput = BanUserInput & { userId: string };
export type BanUserResult = BanUserResponse;
export type UnbanUserInput = { userId: string };
export type UnbanUserResult = UnbanUserResponse;
export type ResendInviteInput = { userId: string };
export type ResendInviteResult = ResendInviteResponse;
export type DeleteUserInput = { userId: string };
export type DeleteUserResult = DeleteUserResponse;
