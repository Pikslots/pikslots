import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable } from '@nestjs/common';
import {
  Booking,
  BookingConflictError,
  type BookingCustomerEvent,
  type BookingRepository,
  type BookingTeamEvent,
  type CustomerRepository,
  err,
  IBusinessRepository,
  IBookingRepository,
  ICustomerRepository,
  IServiceRepository,
  IUserRepository,
  type Business,
  type BusinessRepository,
  type InfrastructureError,
  type OnlineBookingDisabledError,
  type OutsideBookingWindowError,
  type RegisterPublicBookingCommand,
  type RegisterPublicBookingError,
  type RegisterPublicBookingResult,
  type RegisterPublicBookingUseCase,
  ok,
  type Result,
  resolveCustomFieldAnswers,
  type ServiceNotFoundError,
  type ServiceRepository,
  type TermsNotAcceptedError,
  type UnauthorizedError,
  type UserRepository,
  validateRequiredContactFields,
} from '@pikslots/domain';
import { bookingWindowRange } from '@pikslots/datetime';
import { Queue } from 'bullmq';
import { v7 as uuidv7 } from 'uuid';
import {
  BOOKING_CUSTOMER_NOTIFICATION_QUEUE,
  BOOKING_TEAM_NOTIFICATION_QUEUE,
} from '../../../shared/queue/jobs/pikslot.events';
import {
  toBookingCustomerNotificationSnapshot,
  toBookingTeamNotificationSnapshot,
  type BookingCustomerNotificationJobData,
  type BookingTeamNotificationJobData,
} from '../../../shared/queue/jobs';
import {
  IBookingPayments,
  type BookingPayments,
} from '../../payment-transactions/services/booking.payments.port';
import { findOrCreatePublicCustomer } from './find.or.create.public.customer';
import { TeamMemberAvailabilityService } from '../../user/services/team.member.availability.service';

@Injectable()
export class RegisterPublicBookingUseCaseImpl implements RegisterPublicBookingUseCase {
  constructor(
    @Inject(IBookingRepository)
    private readonly bookingRepository: BookingRepository,
    @Inject(ICustomerRepository)
    private readonly customerRepository: CustomerRepository,
    @Inject(IServiceRepository)
    private readonly serviceRepository: ServiceRepository,
    @Inject(IUserRepository)
    private readonly userRepository: UserRepository,
    private readonly teamMemberAvailability: TeamMemberAvailabilityService,
    @Inject(IBusinessRepository)
    private readonly businessRepository: BusinessRepository,
    @InjectQueue(BOOKING_TEAM_NOTIFICATION_QUEUE)
    private readonly teamNotificationQueue: Queue<
      BookingTeamNotificationJobData,
      void,
      BookingTeamEvent
    >,
    @InjectQueue(BOOKING_CUSTOMER_NOTIFICATION_QUEUE)
    private readonly customerNotificationQueue: Queue<
      BookingCustomerNotificationJobData,
      void,
      BookingCustomerEvent
    >,
    @Inject(IBookingPayments)
    private readonly payments: BookingPayments,
  ) {}

  async execute(
    command: RegisterPublicBookingCommand,
  ): Promise<Result<RegisterPublicBookingResult, RegisterPublicBookingError>> {
    // Checked first so a business that is not taking online bookings never
    // gets a customer record or a booking written for it.
    const businessResult = await this.businessRepository.findById(
      command.businessId,
    );
    if (!businessResult.ok)
      return err(businessResult.error as InfrastructureError);
    if (!businessResult.value)
      return err({
        kind: 'infrastructure',
        message: 'something went wrong!!',
        cause: 'business not found',
        timestamp: new Date(),
      });

    const business = businessResult.value;

    if (!business.onlineBookingEnabled) {
      return err<OnlineBookingDisabledError>({
        kind: 'online_booking_disabled',
        businessId: business.id,
        message: 'This business is not accepting online bookings',
        timestamp: new Date(),
      });
    }

    // The public page only offers slots inside the booking window, so a start
    // outside it can only come from a direct API call.
    if (!this.isInsideBookingWindow(business, command.bookingStartTime)) {
      return err<OutsideBookingWindowError>({
        kind: 'outside_booking_window',
        message: 'This time can no longer be booked',
        timestamp: new Date(),
      });
    }

    const requiredContact = validateRequiredContactFields(
      business.bookingContactFields,
      command.contact,
    );
    if (!requiredContact.ok) return err(requiredContact.error);

    // Checked before anything is written, against the business's own fields.
    // The answers are saved on this booking, not on the customer, so a
    // returning customer's new answers are kept too.
    const answers = resolveCustomFieldAnswers(
      business.bookingContactFields.customFields,
      command.contact.customFields,
    );
    if (!answers.ok) return err(answers.error);

    const termsRequired =
      business.bookingLabelOverrides.termsAndConditions.requireTermsAcceptance;
    if (termsRequired && command.termsAccepted !== true) {
      return err<TermsNotAcceptedError>({
        kind: 'terms_not_accepted',
        message: 'You must accept the terms and conditions to book',
        timestamp: new Date(),
      });
    }
    const termsAcceptedAt = termsRequired ? new Date() : null;

    // decided before anything is written: a missing receipt contact stops here
    const plan = await this.payments.plan({
      businessId: business.id,
      payNow: command.payNow,
      contact: command.contact,
    });
    if (!plan.ok) return err(plan.error);

    const serviceResult = await this.serviceRepository.findById(
      command.serviceId,
    );
    if (!serviceResult.ok) return err(serviceResult.error);

    const service = serviceResult.value;
    if (!service || service.businessId !== command.businessId) {
      return err<ServiceNotFoundError>({
        kind: 'service_not_found',
        by: 'id',
        value: command.serviceId,
        message: 'Service not found',
        timestamp: new Date(),
      });
    }

    const userResult = await this.userRepository.findById(command.userId);

    if (!userResult.ok) {
      return err(userResult.error as InfrastructureError);
    }

    const user = userResult.value;
    if (!user || user.businessId !== command.businessId) {
      return err<UnauthorizedError>({
        kind: 'unauthorized',
        message: 'Cannot assign booking to this team member',
        timestamp: new Date(),
      });
    }

    // The page only offers times inside the team member's working hours and
    // outside their breaks and time off. Checked before the customer is saved,
    // so a refused time leaves nothing behind.
    const unavailable =
      await this.teamMemberAvailability.findUnavailableReasons({
        userId: command.userId,
        businessId: command.businessId,
        startTime: command.bookingStartTime,
        endTime: command.bookingEndTime,
        timeZone: business.locationDetails.timeZone,
      });
    if (!unavailable.ok) return err(unavailable.error);
    if (unavailable.value.length > 0) {
      return err<BookingConflictError>({
        kind: 'booking_conflict',
        message: 'This time is not available. Please pick another one.',
        timestamp: new Date(),
        startTime: command.bookingStartTime,
        endTime: command.bookingEndTime,
      });
    }

    const customerResult = await findOrCreatePublicCustomer(
      this.customerRepository,
      command.businessId,
      command.contact,
    );

    if (!customerResult.ok) return err(customerResult.error);

    const customer = customerResult.value;

    const conflict = await this.bookingRepository.hasConflict(
      command.businessId,
      command.userId,
      command.bookingStartTime,
      command.bookingEndTime,
    );

    if (!conflict.ok) return err(conflict.error);

    if (conflict.value) {
      return err<BookingConflictError>({
        kind: 'booking_conflict',
        message: 'This team member already has a booking or class at this time',
        timestamp: new Date(),
        startTime: command.bookingStartTime,
        endTime: command.bookingEndTime,
      });
    }

    const id = uuidv7();
    const booking = Booking.create({
      id,
      bookingId: Booking.createUniqueBookingId(id),
      bookingStartTime: command.bookingStartTime,
      bookingEndTime: command.bookingEndTime,
      businessId: command.businessId,
      serviceId: command.serviceId,
      userId: command.userId,
      serviceSnapshot: {
        title: service.title,
        durationInMins: service.durationInMins,
        cost: service.cost,
        colorCode: service.colorCode,
      },
      customerId: customer.id,
      createdBy: customer.id,
      label: 'confirmed',
      notes: null,
      customFieldAnswers: answers.value,
      termsAcceptedAt,
    });

    const saved = await this.bookingRepository.save(booking);
    if (!saved.ok) return err(saved.error);

    const target = { kind: 'booking' as const, bookingId: booking.id };
    if (plan.value.required) {
      const marked = await this.payments.markAwaitingPayment(target);
      if (!marked.ok) return err(marked.error);
    }
    const payment = await this.payments.start({
      plan: plan.value,
      businessId: booking.businessId,
      target,
      bookingRef: booking.bookingId,
      priceInMinorUnits: service.cost,
      description: service.title,
      contact: {
        firstName: command.contact.firstName,
        lastName: command.contact.lastName,
        email: command.contact.email?.trim() || null,
        phone: command.contact.phone?.trim() || null,
      },
      createdBy: customer.id,
    });
    if (!payment.ok) return err(payment.error);

    // A booking waiting for a required payment is confirmed once it's paid:
    // the payment module sends these then.
    if (payment.value && plan.value.required)
      return ok({ booking, payment: payment.value });

    // Only to the address the guest typed, never one already on file.
    const customerEmail = command.contact.email?.trim();
    if (customerEmail) {
      await this.customerNotificationQueue.add('booking_created', {
        event: 'booking_created',
        businessId: booking.businessId,
        booking: toBookingCustomerNotificationSnapshot(booking),
        recipient: {
          email: customerEmail,
          firstName: command.contact.firstName,
          lastName: command.contact.lastName,
        },
      });
    }

    await this.teamNotificationQueue.add('booking_created', {
      event: 'booking_created',
      businessId: booking.businessId,
      actorUserId: null, // booked by a customer on the public page
      booking: toBookingTeamNotificationSnapshot(booking),
    });

    return ok({ booking, payment: payment.value });
  }

  /** From now plus the lead time up to the end of the scheduling window. */
  private isInsideBookingWindow(
    business: Business,
    bookingStartTime: string,
  ): boolean {
    const window = bookingWindowRange(
      business.locationDetails.timeZone,
      business.bookingPolicies.leadTime,
      business.bookingPolicies.scheduleWindow,
    );
    const startsAt = new Date(bookingStartTime).getTime();
    return (
      startsAt >= new Date(window.start).getTime() &&
      startsAt < new Date(window.end).getTime()
    );
  }
}
