import type { Result } from '../../shared';
import type { CustomerManageBookingError } from '../errors';
import type { CustomerManageBookingAction } from '../customer.manage.booking.policy';

export interface CustomerRequestBookingCodeCommand {
  token: string;
  action: CustomerManageBookingAction;
}

export interface CustomerRequestBookingCodeResult {
  maskedEmail: string;
}

export const ICustomerRequestBookingCodeUseCase = Symbol('ICustomerRequestBookingCodeUseCase');

export interface CustomerRequestBookingCodeUseCase {
  execute(
    command: CustomerRequestBookingCodeCommand,
  ): Promise<Result<CustomerRequestBookingCodeResult, CustomerManageBookingError>>;
}
