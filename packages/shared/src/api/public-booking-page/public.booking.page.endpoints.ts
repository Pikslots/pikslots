export const PUBLIC_BOOKING_PAGE_ENDPOINTS = {
  GET_PUBLIC_BOOKING_PAGE_DETAILS: '/public-booking-page/:businessSlug/booking-details',
  REGISTER: '/public-booking/register',
  GET_PUBLIC_CLASS_SESSIONS: '/public-booking-page/:businessSlug/classes/:classId',
  REGISTER_CLASS: '/public-booking/class-sessions/register',
  // the "Manage booking" link in a customer's booking emails
  CUSTOMER_MANAGE_BOOKING: '/public-booking/manage/:token',
  CUSTOMER_MANAGE_BOOKING_REQUEST_CODE: '/public-booking/manage/:token/code',
  CUSTOMER_MANAGE_BOOKING_CANCEL: '/public-booking/manage/:token/cancel',
  CUSTOMER_MANAGE_BOOKING_RESCHEDULE: '/public-booking/manage/:token/reschedule',
};
