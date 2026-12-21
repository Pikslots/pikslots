import { HttpStatus } from '@nestjs/common';
import {
  type FindPublicClassSessionsError,
  type PublicBookingPageDetailsNotFound,
  type RegisterPublicBookingError,
  type RegisterPublicClassBookingError,
} from '@pikslots/domain';
import { PikslotsBaseErrorResponse } from 'src/shared/types/base.error.response';

type PublicBookingPageError =
  | PublicBookingPageDetailsNotFound
  | RegisterPublicBookingError
  | FindPublicClassSessionsError
  | RegisterPublicClassBookingError;

/**
 * 409s from class booking carry their `kind`, so the page can tell
 * "this session just filled up" from "you've already booked it".
 */
export class ClassBookingConflictResponse extends PikslotsBaseErrorResponse {
  constructor(
    message: string,
    readonly kind: 'class_session_full' | 'already_joined_class_session',
  ) {
    super(message, HttpStatus.CONFLICT);
  }
}

const errorMap: Record<
  PublicBookingPageError['kind'],
  (error: PublicBookingPageError) => PikslotsBaseErrorResponse
> = {
  booking_page_not_found: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.NOT_FOUND),
  online_booking_disabled: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.FORBIDDEN),
  outside_scheduling_window: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.BAD_REQUEST),
  invalid_custom_field_answer: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.BAD_REQUEST),
  booking_conflict: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.CONFLICT),
  service_not_found: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.NOT_FOUND),
  customer_already_exists: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.CONFLICT),
  customer_not_found: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.NOT_FOUND),
  class_not_found: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.NOT_FOUND),
  class_session_not_found: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.NOT_FOUND),
  class_session_full: (error) =>
    new ClassBookingConflictResponse(error.message, 'class_session_full'),
  already_joined_class_session: (error) =>
    new ClassBookingConflictResponse(
      error.message,
      'already_joined_class_session',
    ),
  unauthorized: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.UNAUTHORIZED),
  infrastructure: () => {
    return new PikslotsBaseErrorResponse(
      'Something went wrong. Please try again later.',
      HttpStatus.INTERNAL_SERVER_ERROR,
    );
  },
};

export function mapPublicBookingPageError(
  error: PublicBookingPageError,
): PikslotsBaseErrorResponse {
  return errorMap[error.kind](error);
}
