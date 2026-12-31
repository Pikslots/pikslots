import { Inject, Injectable } from '@nestjs/common';
import { err, IUserRepository, ok } from '@pikslots/domain';
import type {
  CustomerFindBookingCommand,
  CustomerFindBookingUseCase,
  CustomerManageBookingError,
  CustomerManageBookingDetails,
  Result,
  UserRepository,
} from '@pikslots/domain';
import { CustomerManageBookingLoader } from './customer.manage.booking.loader';
import { maskEmail } from './mask.email';

/** What the "Manage booking" page shows, and which actions it offers. */
@Injectable()
export class CustomerFindBookingUseCaseImpl implements CustomerFindBookingUseCase {
  constructor(
    private readonly loader: CustomerManageBookingLoader,
    @Inject(IUserRepository)
    private readonly userRepository: UserRepository,
  ) {}

  async execute(
    command: CustomerFindBookingCommand,
  ): Promise<Result<CustomerManageBookingDetails, CustomerManageBookingError>> {
    const loaded = await this.loader.load(command.token);
    if (!loaded.ok) return err(loaded.error);
    const { booking, business, customer, customerEmail } = loaded.value;

    return ok({
      businessSlug: business.slug,
      businessName: business.name,
      bookingRef: booking.bookingId,
      serviceId: booking.serviceId,
      serviceTitle: booking.serviceSnapshot.title,
      durationInMins: booking.serviceSnapshot.durationInMins,
      userId: booking.userId,
      teamMemberName: await this.teamMemberName(booking.userId),
      bookingStartTime: booking.bookingStartTime,
      bookingEndTime: booking.bookingEndTime,
      status: booking.status,
      timeZone: business.locationDetails.timeZone,
      customerName: customer
        ? `${customer.name.firstName} ${customer.name.lastName}`.trim()
        : '',
      maskedEmail: customerEmail ? maskEmail(customerEmail) : '',
      reschedule: this.loader.actionState(loaded.value, 'reschedule'),
      cancel: this.loader.actionState(loaded.value, 'cancel'),
      cancellationPolicy: business.bookingPolicies.cancellationPolicy,
    });
  }

  private async teamMemberName(userId: string | null): Promise<string> {
    if (!userId) return '';
    const result = await this.userRepository.findById(userId);
    if (!result.ok || !result.value) return '';
    const { firstName, lastName } = result.value.name;
    return `${firstName} ${lastName}`.trim();
  }
}
