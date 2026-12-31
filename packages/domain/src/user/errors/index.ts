import type { ErrorShape } from '../../shared';
import type { UserStatus } from '../types';

/** A user with the same email or username already exists. @example { kind: 'user_already_exists', message: 'Email already registered', timestamp, field: 'email' } */
export type UserAlreadyExistsError = ErrorShape & {
  kind: 'user_already_exists';
  field: 'email' | 'username';
};

/** No user was found for the given lookup value. @example { kind: 'user_not_found', message: 'User not found by id', timestamp, by: 'id', value: 'f47ac10b-...' } */
export type UserNotFoundError = ErrorShape & {
  kind: 'user_not_found';
  by: 'id' | 'email' | 'username' | 'email or username';
  value: string;
};

/** User account has been suspended by an admin. Access should be blocked until the suspension is lifted. @example { kind: 'user_suspended', message: 'Account suspended: repeated policy violations', timestamp, reason: 'repeated policy violations' } */
export type UserSuspendedError = ErrorShape & {
  kind: 'user_suspended';
  reason: string | null;
};

/** User account exists but is not yet active (e.g. pending email verification). @example { kind: 'user_inactive', message: 'Account is not active', timestamp, status: 'pending_verification' } */
export type UserInactiveError = ErrorShape & {
  kind: 'user_inactive';
  status: 'inactive';
};

// User is invited hence please login via invite link sent to your email
export type UserInvitedError = ErrorShape & {
  kind: 'user_invited';
  status: 'invited';
};

/**
 * The inviter does not have permission to assign the requested role.
 *
 * Allowed invite permissions per role:
 *   Platform Owner → Business Owner, Admin, Enhanced, Standard, No Access
 *   Business Owner → Admin, Enhanced, Standard, No Access
 *   Admin          → Enhanced, Standard, No Access
 *   Enhanced / Standard / No Access → cannot invite
 *
 * @example { kind: 'inviter_not_authorized', message: 'You are not allowed to invite users with role Admin', timestamp, inviterRole: 'Standard', attemptedRole: 'Admin' }
 */
export type InviterNotAuthorizedError = ErrorShape & {
  kind: 'inviter_not_authorized';
  inviterRole: string;
  attemptedRole: string;
};

/**
 * The caller does not have permission to query users of the requested role.
 *
 * Allowed query permissions per role:
 *   Platform Owner → Business Owner, Admin, Enhanced, Standard, No Access
 *   Business Owner → Admin, Enhanced, Standard, No Access
 *   Admin          → Enhanced, Standard, No Access
 *   Enhanced / Standard / No Access → cannot query
 *
 * @example { kind: 'role_query_not_authorized', message: 'You are not allowed to query users with role Business Owner', timestamp, callerRole: 'Standard', queriedRole: 'Business Owner' }
 */
export type RoleQueryNotAuthorizedError = ErrorShape & {
  kind: 'role_query_not_authorized';
  callerRole: string;
  queriedRole: string;
};

/**
 * The caller does not have permission to update working hours for the target user.
 *
 * Rules:
 *   Platform Owner → can update any user
 *   Business Owner → can update Admin, Enhanced, Standard, No Access (same business only)
 *   Admin          → can update Enhanced, Standard, No Access (same business only)
 *   Enhanced / Standard → can only update their own
 *   No Access → cannot update anyone
 */
export type WorkingHoursUpdateNotAuthorizedError = ErrorShape & {
  kind: 'working_hours_update_not_authorized';
  updaterRole: string;
  targetRole: string;
};

/**
 * The caller does not have permission to ban or delete the target user.
 * See User.canManageUser for the rules.
 */
export type UserManagementNotAuthorizedError = ErrorShape & {
  kind: 'user_management_not_authorized';
  callerRole: string;
  targetRole: string;
};

/** Only a suspended user can be unbanned. */
export type UserNotSuspendedError = ErrorShape & {
  kind: 'user_not_suspended';
  status: UserStatus;
};

/** User account has role 'No Access' and is not permitted to log in. */
export type UserNoAccessError = ErrorShape & { kind: 'user_no_access' };

/** The OTP provided does not match or has expired. */
export type InvalidOtpError = ErrorShape & { kind: 'invalid_otp' };

/** Too many wrong OTP guesses — the OTP has been invalidated and a new one must be requested. */
export type TooManyOtpAttemptsError = ErrorShape & { kind: 'too_many_otp_attempts' };

/** The password reset token is missing, expired, or has already been used. */
export type InvalidResetTokenError = ErrorShape & { kind: 'invalid_reset_token' };

/** The current password typed to confirm a password change is wrong. The session itself is still valid. */
export type IncorrectPasswordError = ErrorShape & { kind: 'incorrect_password' };

/** The new password is the one already in use. */
export type PasswordUnchangedError = ErrorShape & { kind: 'password_unchanged' };

/** The invite has already been accepted — the user is no longer in 'invited' status. */
export type InviteAlreadyAcceptedError = ErrorShape & {
  kind: 'invite_already_accepted';
  status: UserStatus;
};

/** The invite link was replaced by a newer one (see User.inviteTokenId), so only the newest email works. */
export type InviteLinkReplacedError = ErrorShape & { kind: 'invite_link_replaced' };
