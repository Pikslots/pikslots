import type {
  CustomerNotFoundError,
  ServiceNotFoundError,
  UserNotFoundError,
} from '@pikslots/domain';

/**
 * Returned by register and edit when the customer, service or team member
 * named on a booking is not part of the booking's business. A record of
 * another business is reported the same way as one that doesn't exist.
 */
export function customerNotInBusiness(
  customerId: string,
): CustomerNotFoundError {
  return {
    kind: 'customer_not_found',
    by: 'id',
    value: customerId,
    message: 'Customer not found in this business',
    timestamp: new Date(),
  };
}

export function serviceNotInBusiness(serviceId: string): ServiceNotFoundError {
  return {
    kind: 'service_not_found',
    by: 'id',
    value: serviceId,
    message: 'Service not found in this business',
    timestamp: new Date(),
  };
}

export function teamMemberNotInBusiness(userId: string): UserNotFoundError {
  return {
    kind: 'user_not_found',
    by: 'id',
    value: userId,
    message: 'Team member not found in this business',
    timestamp: new Date(),
  };
}
