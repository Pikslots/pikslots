import {
  BookingFieldErrorResponse,
  mapPublicBookingPageError,
} from './public.booking.page.errors.map';

describe('mapPublicBookingPageError', () => {
  it('maps missing_required_contact_field to a 400 with field', () => {
    const response = mapPublicBookingPageError({
      kind: 'missing_required_contact_field',
      field: 'phone',
      message: 'Phone is required',
      timestamp: new Date(),
    });

    expect(response).toBeInstanceOf(BookingFieldErrorResponse);
    expect(response.statusCode).toBe(400);
    expect(response.message).toBe('Phone is required');
    expect((response as BookingFieldErrorResponse).field).toBe('phone');
  });

  it('maps invalid_custom_field_answer to a 400 with label as field', () => {
    const response = mapPublicBookingPageError({
      kind: 'invalid_custom_field_answer',
      label: 'Hair type',
      reason: 'not_an_option',
      message: '"Hair type" must be one of its options',
      timestamp: new Date(),
    });

    expect(response).toBeInstanceOf(BookingFieldErrorResponse);
    expect(response.statusCode).toBe(400);
    expect((response as BookingFieldErrorResponse).field).toBe('Hair type');
  });

  it('maps terms_not_accepted to a 400 with field termsAccepted', () => {
    const response = mapPublicBookingPageError({
      kind: 'terms_not_accepted',
      message: 'You must accept the terms and conditions to book',
      timestamp: new Date(),
    });

    expect(response).toBeInstanceOf(BookingFieldErrorResponse);
    expect(response.statusCode).toBe(400);
    expect((response as BookingFieldErrorResponse).field).toBe('termsAccepted');
  });
});
