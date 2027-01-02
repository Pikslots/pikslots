import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  err,
  IBusinessRepository,
  IClassSessionRepository,
  ICustomerRepository,
  IPublicBookingPageRepository,
  ok,
  resolveCustomFieldAnswers,
  validateRequiredContactFields,
} from '@pikslots/domain';
import type {
  Business,
  BookingCustomerEvent,
  BookingTeamEvent,
  ClassSession,
  ClassSessionNotFoundError,
  ClassSessionRepository,
  Customer,
  BusinessRepository,
  CustomerRepository,
  InfrastructureError,
  OnlineBookingDisabledError,
  PublicBookingPageRepository,
  RegisterPublicClassBookingCommand,
  RegisterPublicClassBookingError,
  RegisterPublicClassBookingResult,
  RegisterPublicClassBookingUseCase,
  Result,
  TermsNotAcceptedError,
} from '@pikslots/domain';
import { bookingWindowRange } from '@pikslots/datetime';
import { Queue } from 'bullmq';
import {
  BOOKING_CUSTOMER_NOTIFICATION_QUEUE,
  BOOKING_TEAM_NOTIFICATION_QUEUE,
} from '../../../shared/queue/jobs/pikslot.events';
import type {
  BookingCustomerNotificationJobData,
  BookingTeamNotificationJobData,
} from '../../../shared/queue/jobs';
import {
  IBookingPayments,
  type BookingPayments,
} from '../../payment-transactions/services/booking.payments.port';
import { findOrCreatePublicCustomer } from './find.or.create.public.customer';

const sessionNotFound = (
  sessionId: string,
  message = 'Class session not found',
): ClassSessionNotFoundError => ({
  kind: 'class_session_not_found',
  by: 'id',
  value: sessionId,
  message,
  timestamp: new Date(),
});

@Injectable()
export class RegisterPublicClassBookingUseCaseImpl implements RegisterPublicClassBookingUseCase {
  private readonly logger = new Logger(
    RegisterPublicClassBookingUseCaseImpl.name,
  );

  constructor(
    @Inject(IBusinessRepository)
    private readonly businessRepository: BusinessRepository,
    @Inject(IClassSessionRepository)
    private readonly classSessionRepository: ClassSessionRepository,
    @Inject(IPublicBookingPageRepository)
    private readonly publicBookingPageRepository: PublicBookingPageRepository,
    @Inject(ICustomerRepository)
    private readonly customerRepository: CustomerRepository,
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
    command: RegisterPublicClassBookingCommand,
  ): Promise<
    Result<RegisterPublicClassBookingResult, RegisterPublicClassBookingError>
  > {
    // Checked first so a business that is not taking online bookings never
    // gets a customer record or a seat written for it.
    const businessResult = await this.businessRepository.findById(
      command.businessId,
    );
    if (!businessResult.ok)
      return err(businessResult.error as InfrastructureError);
    const business = businessResult.value;
    if (!business) return err(sessionNotFound(command.classSessionId));

    if (!business.onlineBookingEnabled) {
      return err<OnlineBookingDisabledError>({
        kind: 'online_booking_disabled',
        businessId: business.id,
        message: 'This business is not accepting online bookings',
        timestamp: new Date(),
      });
    }

    const requiredContact = validateRequiredContactFields(
      business.bookingContactFields,
      command.contact,
    );
    if (!requiredContact.ok) return err(requiredContact.error);

    // Checked before anything is written, against the business's own fields.
    // The answers are saved on the guest's seat, not on the customer, so a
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

    const sessionResult = await this.classSessionRepository.findById(
      command.classSessionId,
    );
    if (!sessionResult.ok) return err(sessionResult.error);
    const session = sessionResult.value;
    if (
      !session ||
      session.businessId !== business.id ||
      !session.classId ||
      session.isCancelled
    ) {
      return err(sessionNotFound(command.classSessionId));
    }

    // The class itself must still exist; hidden classes still book.
    const classResult =
      await this.publicBookingPageRepository.findClassByIdForBusiness(
        session.classId,
        business.id,
      );
    if (!classResult.ok) return err(classResult.error);
    if (!classResult.value) return err(sessionNotFound(session.id));

    if (!this.isInsideBookingWindow(business, session)) {
      return err(
        sessionNotFound(
          session.id,
          'This class session can no longer be booked',
        ),
      );
    }

    const customerResult = await findOrCreatePublicCustomer(
      this.customerRepository,
      business.id,
      command.contact,
    );
    if (!customerResult.ok) return err(customerResult.error);
    const customer = customerResult.value;

    const added = await this.classSessionRepository.addGuestIfSeatAvailable(
      session.id,
      customer.id,
      customer.id,
      answers.value,
      termsAcceptedAt,
    );
    if (!added.ok) return err(added.error);
    const { bookingRef } = added.value;

    const target = {
      kind: 'class_seat' as const,
      classSessionId: session.id,
      customerId: customer.id,
    };
    if (plan.value.required) {
      const marked = await this.payments.markAwaitingPayment(target);
      if (!marked.ok) return err(marked.error);
    }
    const payment = await this.payments.start({
      plan: plan.value,
      businessId: business.id,
      target,
      bookingRef,
      priceInMinorUnits: session.cost,
      description: session.title,
      contact: {
        firstName: command.contact.firstName,
        lastName: command.contact.lastName,
        email: command.contact.email?.trim() || null,
        phone: command.contact.phone?.trim() || null,
      },
      createdBy: customer.id,
    });
    if (!payment.ok) return err(payment.error);

    // A seat waiting for a required payment is confirmed once it's paid: the
    // payment module sends these then.
    if (!(payment.value && plan.value.required))
      await this.notify(business, session, customer, bookingRef, command);

    return ok({ bookingRef, session, payment: payment.value });
  }

  private isInsideBookingWindow(
    business: Business,
    session: ClassSession,
  ): boolean {
    const window = bookingWindowRange(
      business.locationDetails.timeZone,
      business.bookingPolicies.leadTime,
      business.bookingPolicies.scheduleWindow,
    );
    const startsAt = new Date(session.startTime).getTime();
    return (
      startsAt >= new Date(window.start).getTime() &&
      startsAt < new Date(window.end).getTime()
    );
  }

  /** Queues the guest's confirmation email and the team's "new booking". Failures are logged, not returned. */
  private async notify(
    business: Business,
    session: ClassSession,
    customer: Customer,
    bookingRef: string,
    command: RegisterPublicClassBookingCommand,
  ): Promise<void> {
    // Only to the address the guest typed, never one already on file.
    const email = command.contact.email?.trim();
    if (email) {
      try {
        await this.customerNotificationQueue.add('booking_created', {
          event: 'booking_created',
          businessId: business.id,
          booking: {
            bookingRef,
            bookingStartTime: session.startTime,
            bookingEndTime: session.endTime,
            serviceTitle: session.title,
            price: session.cost,
            userId: session.userId,
            customerId: customer.id,
            isClass: true,
          },
          recipient: {
            email,
            firstName: command.contact.firstName,
            lastName: command.contact.lastName,
          },
        });
      } catch (cause) {
        this.logger.warn(
          `failed to queue the confirmation email for class booking ${bookingRef}: ${String(cause)}`,
        );
      }
    }

    try {
      await this.teamNotificationQueue.add('booking_created', {
        event: 'booking_created',
        businessId: business.id,
        actorUserId: null, // booked by a customer on the public page
        booking: {
          id: session.id,
          isClass: true,
          bookingId: bookingRef,
          bookingStartTime: session.startTime,
          bookingEndTime: session.endTime,
          serviceTitle: session.title,
          userId: session.userId,
          customerId: customer.id,
        },
      });
    } catch (cause) {
      this.logger.warn(
        `failed to queue team notification for class booking ${bookingRef}: ${String(cause)}`,
      );
    }
  }
}
