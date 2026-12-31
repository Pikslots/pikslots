import { HttpStatus } from '@nestjs/common';
import {
  type FindPublicClassSessionsError,
  type CustomerManageBookingError,
  type PublicBookingPageDetailsNotFound,
  type RegisterPublicBookingError,
  type RegisterPublicClassBookingError,
} from '@pikslots/domain';
import { PikslotsBaseErrorResponse } from '../../../shared/types/base.error.response';

type PublicBookingPageError =
  | PublicBookingPageDetailsNotFound
  | RegisterPublicBookingError
  | FindPublicClassSessionsError
  | RegisterPublicClassBookingError
  | CustomerManageBookingError;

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

/**
 * 400s for missing or invalid booking contact fields and required terms
 * acceptance carry `field` so callers know which input failed.
 */
export class BookingFieldErrorResponse extends PikslotsBaseErrorResponse {
  constructor(
    message: string,
    readonly field: string,
  ) {
    super(message, HttpStatus.BAD_REQUEST);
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
  outside_booking_window: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.BAD_REQUEST),
  missing_required_contact_field: (error) => {
    const e = error as Extract<
      PublicBookingPageError,
      { kind: 'missing_required_contact_field' }
    >;
    return new BookingFieldErrorResponse(e.message, e.field);
  },
  invalid_custom_field_answer: (error) => {
    const e = error as Extract<
      PublicBookingPageError,
      { kind: 'invalid_custom_field_answer' }
    >;
    return new BookingFieldErrorResponse(e.message, e.label);
  },
  terms_not_accepted: (error) =>
    new BookingFieldErrorResponse(error.message, 'termsAccepted'),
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
    new PikslotsBaseErrorResponse(error.message, HttpStatus.FORBIDDEN),
  validation: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.BAD_REQUEST),
  online_payments_unavailable: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.CONFLICT),
  // the business's YooKassa account refused us: nothing the customer can fix
  payment_provider_auth: () =>
    new PikslotsBaseErrorResponse(
      'Online payment is unavailable right now. Please try again later or contact the business.',
      HttpStatus.SERVICE_UNAVAILABLE,
    ),
  payment_provider_rejected: () =>
    new PikslotsBaseErrorResponse(
      'The payment could not be started. Please try again later or contact the business.',
      HttpStatus.BAD_GATEWAY,
    ),
  // 410: the link existed but can't be used any more; the page says why
  customer_manage_booking_link_invalid: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.GONE),
  customer_manage_booking_not_allowed: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.FORBIDDEN),
  customer_manage_booking_code_invalid: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.BAD_REQUEST),
  customer_manage_booking_code_too_soon: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.TOO_MANY_REQUESTS),
  customer_manage_booking_time_unavailable: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.CONFLICT),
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
