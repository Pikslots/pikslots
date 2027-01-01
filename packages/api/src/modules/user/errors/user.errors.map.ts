import { HttpStatus } from '@nestjs/common';
import {
  type InfrastructureError,
  type InviteAlreadyAcceptedError,
  type InviteLinkReplacedError,
  type InvalidOtpError,
  type InviterNotAuthorizedError,
  type RoleQueryNotAuthorizedError,
  type UnauthenticatedError,
  type UnauthorizedError,
  type UserAlreadyExistsError,
  type UserNotFoundError,
  type HasUpcomingBookingsError,
  type UserNoAccessError,
  type UserSuspendedError,
  type UserManagementNotAuthorizedError,
  type UserNotSuspendedError,
  type UserInactiveError,
  type ValidationError,
  type WorkingHoursUpdateNotAuthorizedError,
  UserInvitedError,
  type BusinessNotFoundError,
  type SessionNotFound,
  type TooManyOtpAttemptsError,
  type InvalidResetTokenError,
  type IncorrectPasswordError,
  type PasswordUnchangedError,
} from '@pikslots/domain';
import { HasUpcomingBookingsResponse } from '../../booking/errors/has.upcoming.bookings.error';
import { PikslotsBaseErrorResponse } from '../../../shared/types/base.error.response';

type UserError =
  | UserAlreadyExistsError
  | InviterNotAuthorizedError
  | RoleQueryNotAuthorizedError
  | UnauthorizedError
  | UnauthenticatedError
  | UserNotFoundError
  | HasUpcomingBookingsError
  | UserInactiveError
  | UserNoAccessError
  | UserSuspendedError
  | UserManagementNotAuthorizedError
  | UserNotSuspendedError
  | UserInvitedError
  | WorkingHoursUpdateNotAuthorizedError
  | InvalidOtpError
  | InviteAlreadyAcceptedError
  | InviteLinkReplacedError
  | TooManyOtpAttemptsError
  | InvalidResetTokenError
  | IncorrectPasswordError
  | PasswordUnchangedError
  | InfrastructureError
  | ValidationError
  | BusinessNotFoundError
  | SessionNotFound;

const userErrorMap: Record<
  UserError['kind'],
  (error: UserError) => PikslotsBaseErrorResponse
> = {
  user_already_exists: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.CONFLICT),
  inviter_not_authorized: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.FORBIDDEN),
  role_query_not_authorized: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.FORBIDDEN),
  working_hours_update_not_authorized: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.FORBIDDEN),
  has_upcoming_bookings: (error) =>
    new HasUpcomingBookingsResponse(error as HasUpcomingBookingsError),
  user_not_found: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.NOT_FOUND),
  user_suspended: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.FORBIDDEN),
  user_management_not_authorized: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.FORBIDDEN),
  user_not_suspended: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.CONFLICT),
  user_invited: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.FORBIDDEN),
  user_inactive: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.FORBIDDEN),
  user_no_access: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.FORBIDDEN),
  unauthorized: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.FORBIDDEN),
  unauthenticated: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.UNAUTHORIZED),
  validation: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.BAD_REQUEST),
  invalid_otp: (error) =>
    new PikslotsBaseErrorResponse(
      error.message,
      HttpStatus.UNPROCESSABLE_ENTITY,
    ),
  too_many_otp_attempts: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.TOO_MANY_REQUESTS),
  invalid_reset_token: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.UNAUTHORIZED),
  incorrect_password: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.BAD_REQUEST), // not 401: the session is still valid
  password_unchanged: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.BAD_REQUEST),
  invite_already_accepted: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.CONFLICT),
  invite_link_replaced: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.GONE), // the invite page tells this status apart to show its "replaced" screen
  business_not_found: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.NOT_FOUND),
  session_not_found: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.UNAUTHORIZED),
  infrastructure: () =>
    new PikslotsBaseErrorResponse(
      'Something went wrong. Please try again later.',
      HttpStatus.INTERNAL_SERVER_ERROR,
    ),
};

export function mapUserError(error: UserError): PikslotsBaseErrorResponse {
  return userErrorMap[error.kind](error);
}
