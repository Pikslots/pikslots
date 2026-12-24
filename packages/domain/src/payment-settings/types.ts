/**
 * - `none`: no online payment
 * - `optional`: the customer chooses to pay now or later
 * - `required`: the booking is held until it is paid
 */
export type PaymentRequirement = 'none' | 'optional' | 'required';

export type PaymentAmountMode = 'full' | 'deposit';

export type DepositType = 'fixed' | 'percent';

/**
 * - `immediate`: the money is taken when the customer pays
 * - `on_completion`: the money is held, and the business captures it later
 */
export type CaptureMode = 'immediate' | 'on_completion';

/** Whether a payment covers the whole price or a deposit. */
export type PaymentKind = 'full' | 'deposit';
