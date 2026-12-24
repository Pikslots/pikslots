import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  err,
  IPaymentProviderRepository,
  IPaymentSettingsRepository,
  IStartBookingPaymentUseCase,
  ok,
} from '@pikslots/domain';
import type {
  CheckoutPayment,
  InfrastructureError,
  PaymentProviderRepository,
  PaymentContact,
  PaymentSettingsRepository,
  PaymentTarget,
  PublicBookingPaymentError,
  Result,
  StartBookingPaymentUseCase,
  ValidationError,
} from '@pikslots/domain';
import { PaymentTargetRepository } from '../repository/payment.target.repository';
import { receiptContactMissing } from './payment.receipt';
import { validation } from 'src/modules/payment-providers/usecases/payment.access';
import type {
  BookingPaymentPlan,
  BookingPayments,
} from './booking.payments.port';

const NO_PAYMENT: BookingPaymentPlan = { pay: false, required: false };

/**
 * What the public booking page uses to take a payment with a booking: decide
 * before anything is written, then start the payment once it is.
 */
@Injectable()
export class BookingPaymentsService implements BookingPayments {
  private readonly logger = new Logger(BookingPaymentsService.name);

  constructor(
    @Inject(IPaymentSettingsRepository)
    private readonly settings: PaymentSettingsRepository,
    @Inject(IPaymentProviderRepository)
    private readonly providers: PaymentProviderRepository,
    @Inject(IStartBookingPaymentUseCase)
    private readonly startPayment: StartBookingPaymentUseCase,
    private readonly targets: PaymentTargetRepository,
  ) {}

  /**
   * A business whose YooKassa connection stopped working takes bookings
   * without payment rather than none at all; the payment options endpoint
   * tells the booking page the same.
   */
  async plan(input: {
    businessId: string;
    payNow?: boolean;
    contact: { email?: string | null; phone?: string | null };
  }): Promise<
    Result<BookingPaymentPlan, ValidationError | InfrastructureError>
  > {
    const settings = await this.settings.findByBusiness(input.businessId);
    if (!settings.ok) return err(settings.error);
    if (!settings.value?.takesPayments) return ok(NO_PAYMENT);

    const required = settings.value.paymentRequirement === 'required';
    if (!required && input.payNow !== true) return ok(NO_PAYMENT);

    const provider = await this.providers.findActiveByBusiness(
      input.businessId,
    );
    if (!provider.ok) return err(provider.error);
    if (!provider.value?.isUsable) return ok(NO_PAYMENT);

    if (receiptContactMissing(settings.value, input.contact))
      return err(
        validation('Enter an email or a phone number for the payment receipt'),
      );
    return ok({ pay: true, required });
  }

  /** Call right after the booking or seat is saved, while the slot is held. */
  async markAwaitingPayment(
    target: PaymentTarget,
  ): Promise<Result<void, InfrastructureError>> {
    return this.targets.setPaymentStatus(target, 'pending');
  }

  /**
   * Starts the payment. When a required one can't be started, the booking or
   * seat is released, so the customer can try again from the start.
   */
  async start(input: {
    plan: BookingPaymentPlan;
    businessId: string;
    target: PaymentTarget;
    bookingRef: string;
    priceInMinorUnits: number;
    description: string;
    contact: PaymentContact;
    createdBy: string;
  }): Promise<
    Result<
      CheckoutPayment | null,
      PublicBookingPaymentError | InfrastructureError
    >
  > {
    if (!input.plan.pay) return ok(null);

    const started = await this.startPayment.execute({
      businessId: input.businessId,
      target: input.target,
      bookingRef: input.bookingRef,
      priceInMinorUnits: input.priceInMinorUnits,
      description: input.description,
      contact: input.contact,
      holdsSlot: input.plan.required,
      createdBy: input.createdBy,
    });
    if (started.ok) {
      // free service (nothing to pay): a required booking is confirmed as is
      if (!started.value && input.plan.required)
        await this.targets.setPaymentStatus(input.target, null);
      return ok(started.value);
    }

    if (input.plan.required) {
      const released = await this.targets.release(
        input.target,
        input.createdBy,
      );
      if (!released.ok)
        this.logger.error(
          `Failed to release ${input.bookingRef} after its payment couldn't start`,
        );
    } else {
      // optional: the booking stands, unpaid
      await this.targets.setPaymentStatus(input.target, null);
    }
    return err(started.error);
  }
}
