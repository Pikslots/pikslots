import { HttpStatus } from '@nestjs/common';
import type {
  BookingConflictError,
  BookingNotFoundError,
  CustomerNotFoundError,
  InfrastructureError,
  ServiceNotFoundError,
  TeamMemberUnavailableError,
  TeamMemberUnavailableReason,
  UnauthorizedError,
  UserNotFoundError,
} from '@pikslots/domain';
import { PikslotsBaseErrorResponse } from '../../../shared/types/base.error.response';

type BookingError =
  | BookingNotFoundError
  | BookingConflictError
  | TeamMemberUnavailableError
  | ServiceNotFoundError
  | CustomerNotFoundError
  | UserNotFoundError
  | UnauthorizedError
  | InfrastructureError;

/**
 * A 409 like a booking conflict, but one staff can override: `kind` tells the
 * dashboard to ask "Book anyway?", and `reasons` what to say.
 */
export class TeamMemberUnavailableResponse extends PikslotsBaseErrorResponse {
  readonly kind = 'team_member_unavailable';

  constructor(
    message: string,
    readonly reasons: TeamMemberUnavailableReason[],
  ) {
    super(message, HttpStatus.CONFLICT);
  }
}

const bookingErrorMap: Record<
  BookingError['kind'],
  (error: BookingError) => PikslotsBaseErrorResponse
> = {
  booking_not_found: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.NOT_FOUND),
  service_not_found: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.NOT_FOUND),
  customer_not_found: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.NOT_FOUND),
  user_not_found: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.NOT_FOUND),
  booking_conflict: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.CONFLICT),
  team_member_unavailable: (error) =>
    new TeamMemberUnavailableResponse(
      error.message,
      (error as TeamMemberUnavailableError).reasons,
    ),
  unauthorized: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.FORBIDDEN),
  infrastructure: () =>
    new PikslotsBaseErrorResponse(
      'Something went wrong. Please try again later.',
      HttpStatus.INTERNAL_SERVER_ERROR,
    ),
};

export function mapBookingError(
  error: BookingError,
): PikslotsBaseErrorResponse {
  return bookingErrorMap[error.kind](error);
}
